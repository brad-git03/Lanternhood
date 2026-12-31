import { getItemIconUrl } from '../game/assets';
import type { OverworldScene } from '../game/OverworldScene';
import {
  ARENA_CLASSES, ARENA_LIMIT_MS, ARENA_SIDES, ARENA_SLOTS, ARENA_STATS, arenaBaseStats, arenaBuildStats,
  arenaDamage, arenaReport, arenaSkills, arenaWeapons, createArenaBattle, runArenaBattle,
  type ArenaBattle, type ArenaBuild, type ArenaSetup, type ArenaSide, type ArenaStat,
} from '../sim/battleArena';
import { combatStatsPower } from '../sim/combatPower';
import { ELEMENT_LABELS } from '../sim/elements';
import { elementLabelHtml } from './elementPill';
import type { EncounterEvent, LiveClassId } from '../sim/encounter';
import { formatEquipStats, getEquipmentDef } from '../sim/equipment';
import { SKILL_BY_ID } from '../sim/skills';
import { isVerifiedAdmin, onAdminAccessChange } from './admin';
import { describeCombatEvent } from './hud';

const skillName = (id?: string) => (id && SKILL_BY_ID[id]?.name) || id || 'Basic attack';
const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`;
const statKeys = Object.keys(ARENA_STATS) as ArenaStat[];
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const fractionalStats = new Set<ArenaStat>(['range', 'moveSpeed', 'mpRegenPerSec']);
const defaults: Partial<Record<LiveClassId, string[]>> = {
  warden: ['warden-shielded-lunge', 'warden-trinity-severance', 'warden-oathblade-flurry'],
  wizard: ['wizard-firebolt', 'wizard-ignite', 'wizard-frost-nova'],
};

function logLine(event: EncounterEvent, nameOf: (id: string) => string): string {
  const t = seconds(event.t);
  switch (event.type) {
    case 'hit': {
      const flags = [
        event.critical ? 'CRIT' : '',
        event.blocked ? `${event.blocked} blocked` : '',
        event.elementPct === 0 ? 'Immune' : event.element && event.elementPct !== undefined
          ? `${ELEMENT_LABELS[event.element]} ${event.elementPct}%` : '',
      ].filter(Boolean);
      return [t, `${nameOf(event.attacker)} → ${nameOf(event.target)}`, skillName(event.skillId),
        `${event.hpLost} HP lost · ${event.hpAfter} HP left`, ...flags].join(' · ');
    }
    case 'bleed-tick':
      return `${t} · ${nameOf(event.source)} → ${nameOf(event.target)} · ${skillName(event.skillId)} tick · ${event.damage} HP lost · ${event.hpAfter} HP left`;
    case 'dodge':
      return `${t} · ${nameOf(event.target)} dodges ${nameOf(event.attacker)}’s ${skillName(event.skillId)}`;
    case 'heal':
      return `${t} · ${nameOf(event.source)} heals ${nameOf(event.target)} · ${skillName(event.skillId)} · +${event.amount} HP · ${event.hpAfter} HP left`;
    case 'attack-start':
    case 'cast-release':
    case 'projectile-expire':
    case 'skill-cast':
      return '';
    default:
      return describeCombatEvent(event, nameOf);
  }
}

function downloadReport(filename: string, data: unknown): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function createFighterEditor(classId: LiveClassId, spawn: number, onChange: () => void, onRemove: () => void) {
  const element = document.createElement('details');
  element.className = 'arena-fighter-editor';
  element.innerHTML = `
    <summary></summary><div class="arena-fighter-fields">
      <label>Character <select data-class>${ARENA_CLASSES.map(({ id, name }) => `<option value="${id}">${name}</option>`).join('')}</select></label>
      <label>Weapon <select data-weapon></select></label>
      <div class="arena-weapon-info"><img width="24" height="24" alt="" hidden><small></small></div>
      <label>Starting position <select data-slot>${ARENA_SLOTS.map(({ label }, i) => `<option value="${i}">${label}</option>`).join('')}</select></label>
      ${[1, 2, 3].map((i) => `<label>Active skill ${i} <select data-skill></select></label>`).join('')}
      <small data-skill-info></small>
      <details class="arena-stat-editor"><summary>Edit Stats <small data-stat-preview></small></summary>
        <div>${statKeys.map((key) => {
          const { label, min, max } = ARENA_STATS[key];
          return `<div class="arena-stat-field">
            <label>${label}<input type="number" data-stat="${key}" min="${min}" max="${max}" step="any"></label>
            <div class="arena-stat-buttons">
              <button type="button" data-adjust="${key}" data-direction="-1" aria-label="Decrease ${label}">−</button>
              <button type="button" data-adjust="${key}" data-direction="1" aria-label="Increase ${label}">+</button>
            </div>
          </div>`;
        }).join('')}</div>
        <button type="button" data-reset>Reset stats</button>
      </details>
      <button type="button" data-remove>Remove character</button>
    </div>`;
  const input = (key: string) => element.querySelector<HTMLSelectElement>(`[data-${key}]`)!;
  const selectedClass = () => input('class').value as LiveClassId;
  const selectedSlots = [...element.querySelectorAll<HTMLSelectElement>('[data-skill]')];
  const overrides = [...element.querySelectorAll<HTMLInputElement>('[data-stat]')];
  const build = (): ArenaBuild => ({
    classId: selectedClass(),
    weaponId: input('weapon').value,
    slot: Number(input('slot').value),
    activeSkills: selectedSlots.map(({ value }) => value),
    overrides: Object.fromEntries(overrides.filter(({ value }) => value !== '')
      .map((field) => [field.dataset.stat, field.valueAsNumber])),
  });
  const resetStats = () => { for (const field of overrides) field.value = ''; };
  const refreshStats = () => {
    const base = arenaBaseStats(selectedClass(), input('weapon').value);
    for (const field of overrides) {
      const key = field.dataset.stat as ArenaStat;
      field.placeholder = String(base[key] ?? 0);
    }
    const weapon = getEquipmentDef(input('weapon').value)!;
    const image = element.querySelector('img')!;
    const icon = getItemIconUrl(weapon.id);
    if (icon) image.src = icon;
    image.hidden = !icon;
    const details = element.querySelector('.arena-weapon-info small')!;
    details.innerHTML = elementLabelHtml(weapon.element ?? 'neutral');
    const stats = formatEquipStats(weapon.stats);
    if (stats) details.append(` · ${stats}`);
  };
  const describeSkills = () => {
    element.querySelector('[data-skill-info]')!.textContent = selectedSlots
      .map(({ value }) => `${skillName(value)} · ${SKILL_BY_ID[value]?.description ?? ''}`).join(' ');
  };
  const populate = () => {
    const id = selectedClass();
    input('weapon').replaceChildren(...arenaWeapons(id).map((weapon) => new Option(weapon.name, weapon.id)));
    const available = arenaSkills(id);
    const preferred = defaults[id]?.filter((skill) => available.some(({ id }) => id === skill)) ?? [];
    const options = [...new Set([...preferred, ...available.filter(({ ultimate }) => !ultimate).map(({ id }) => id),
      ...available.map(({ id }) => id)])];
    for (const [i, slot] of selectedSlots.entries()) {
      slot.replaceChildren(...available.map((skill) => new Option(skill.name, skill.id)));
      slot.value = options[i];
    }
    resetStats();
    refreshStats();
    describeSkills();
  };
  input('class').value = classId;
  input('slot').value = String(spawn);
  populate();
  input('class').addEventListener('change', populate);
  input('weapon').addEventListener('change', refreshStats);
  for (const slot of selectedSlots) slot.addEventListener('change', describeSkills);
  element.addEventListener('input', onChange);
  element.addEventListener('change', onChange);
  for (const button of element.querySelectorAll<HTMLButtonElement>('[data-adjust]')) {
    button.addEventListener('click', () => {
      const key = button.dataset.adjust as ArenaStat;
      const field = element.querySelector<HTMLInputElement>(`[data-stat="${key}"]`)!;
      const current = Number.isFinite(field.valueAsNumber) ? field.valueAsNumber : Number(field.placeholder);
      const change = Number(button.dataset.direction) * (fractionalStats.has(key) ? .1 : 1);
      const { min, max } = ARENA_STATS[key];
      const next = Math.max(min, Math.min(max, Math.round((current + change) * 100) / 100));
      field.value = next === Number(field.placeholder) ? '' : String(next);
      onChange();
    });
  }
  element.querySelector('[data-remove]')!.addEventListener('click', onRemove);
  element.querySelector('[data-reset]')!.addEventListener('click', () => { resetStats(); onChange(); });
  return { element, build, summary: element.querySelector('summary')!, remove: element.querySelector<HTMLButtonElement>('[data-remove]')! };
}

export function mountBattleArena(
  root: HTMLElement, opener: HTMLButtonElement, world: OverworldScene,
  enter: (battle: ArenaBattle) => Promise<boolean>, leave: () => void,
) {
  const dialog = document.createElement('dialog');
  dialog.id = 'battle-arena';
  dialog.setAttribute('aria-labelledby', 'battle-arena-title');
  dialog.innerHTML = `
    <header class="arena-header"><h2 id="battle-arena-title">Battle Arena</h2><button type="button" data-close aria-label="Close Battle Arena">✕</button></header>
    <form class="arena-setup">
      ${ARENA_SIDES.map((side) => `<fieldset data-team="${side}"><legend>Team ${side} · <output></output></legend>
        <div data-roster></div><button type="button" data-add>Add character to Team ${side}</button>
      </fieldset>`).join('')}
      <div class="arena-controls">
        <label>Combat seed <input type="number" name="seed" min="0" max="4294967295" step="1" value="1" required></label>
        <label>Map seed <input type="number" name="mapSeed" min="0" max="4294967295" step="1" value="1" required></label>
        <button type="button" data-map-roll>Generate New Map</button>
        <label>Power mode <select name="power"><option value="custom">Custom Stats</option><option value="equal">Equal Power</option></select></label>
        <label class="arena-check"><input type="checkbox" name="flipped"> Swap sides</label>
        <button type="submit">Start Battle</button>
        <button type="button" data-batch>Run 200 Battles</button>
      </div>
      <small class="arena-note" data-power-note></small>
    </form>
    <p data-error role="alert" hidden></p>
    <section class="battle-arena-hud" data-battle hidden aria-label="Battle Arena controls">
      <div class="arena-controls arena-match-controls">
        <output data-clock></output>
        <button type="button" data-pause>Pause</button><button type="button" data-step>Step</button>
        <button type="button" data-replay>Replay</button><button type="button" data-seed>New Seed</button>
        <button type="button" data-edit>Edit Teams</button><button type="button" data-leave>Leave Arena</button>
        <label>Speed <select data-speed><option value="1">1×</option><option value="2">2×</option><option value="4">4×</option></select></label>
      </div>
        <section class="arena-damage" aria-label="Damage Log">
          <details open><summary>Damage Log</summary>
          <div class="arena-totals"><output data-total="A"></output><output data-total="B"></output></div>
          <div class="arena-controls">
            <label>View <select data-log-view><option value="ranking">Damage ranking</option><option value="timeline">Event timeline</option></select></label>
            <label>Team <select data-filter><option value="all">All</option><option value="A">Team A</option><option value="B">Team B</option></select></label>
          </div>
          <ol class="arena-rankings" aria-label="Damage ranking"></ol>
          <ol class="arena-log" aria-label="Event timeline" tabindex="0" hidden></ol>
          <button type="button" data-export>Export Battle JSON</button>
          </details>
        </section>
    </section>
    <section class="arena-batch" data-batch-section hidden aria-label="Batch results">
      <output data-batch-result></output><ol data-batch-damage></ol><button type="button" data-batch-export hidden>Export Batch JSON</button>
    </section>`;
  const panel = dialog.querySelector<HTMLElement>('[data-battle]')!;
  root.append(dialog, panel);

  const get = <T extends HTMLElement = HTMLElement>(selector: string) =>
    (dialog.querySelector<T>(selector) ?? panel.querySelector<T>(selector) ?? (panel.matches(selector) ? panel as T : null))!;
  const form = get<HTMLFormElement>('form');
  const seed = get<HTMLInputElement>('[name="seed"]');
  const mapSeed = get<HTMLInputElement>('[name="mapSeed"]');
  const flipped = get<HTMLInputElement>('[name="flipped"]');
  const power = get<HTMLSelectElement>('[name="power"]');
  const error = get('[data-error]');
  const log = get<HTMLOListElement>('.arena-log');
  const ranking = get<HTMLOListElement>('.arena-rankings');
  const filter = get<HTMLSelectElement>('[data-filter]');
  const logView = get<HTMLSelectElement>('[data-log-view]');
  const pause = get<HTMLButtonElement>('[data-pause]');
  const step = get<HTMLButtonElement>('[data-step]');
  const speed = get<HTMLSelectElement>('[data-speed]');
  const batchButton = get<HTMLButtonElement>('[data-batch]');
  const batchExport = get<HTMLButtonElement>('[data-batch-export]');
  const batchResult = get('[data-batch-result]');
  const editors: Record<ArenaSide, ReturnType<typeof createFighterEditor>[]> = { A: [], B: [] };

  function refreshRosters(): void {
    const totals = { A: 0, B: 0 };
    for (const side of ARENA_SIDES) {
      const team = get(`[data-team="${side}"]`);
      const roster = editors[side];
      for (const [index, editor] of roster.entries()) {
        const build = editor.build();
        const cls = ARENA_CLASSES.find(({ id }) => id === build.classId);
        const name = cls?.name;
        const preview = editor.element.querySelector('[data-stat-preview]')!;
        let cp = 'Check stats';
        try {
          const stats = arenaBuildStats(build);
          preview.textContent = `${number.format(stats.maxHp)} HP · ${number.format(stats.damage)} ATK · ${number.format(stats.magicAttack)} MATK`;
          const score = combatStatsPower(stats, cls?.role ?? 'melee');
          totals[side] += score;
          cp = `${number.format(score)} CP`;
        } catch {
          preview.textContent = '';
        }
        editor.summary.textContent = [`${side}${index + 1} · ${name}`, getEquipmentDef(build.weaponId)?.name, cp].join(' · ');
        editor.remove.disabled = roster.length < 2;
      }
      team.querySelector('output')!.textContent = `${number.format(totals[side])} CP`;
      team.querySelector<HTMLButtonElement>('[data-add]')!.disabled = roster.length >= ARENA_SLOTS.length;
    }
    get('[data-power-note]').textContent = power.value === 'equal'
      ? `Adjust stats until team CP matches. Current difference is ${number.format(Math.abs(totals.A - totals.B))} CP.`
      : 'Custom Stats uses the entered values. Blank stats use the equipped weapon and class defaults.';
  }

  function addFighter(side: ArenaSide, classId: LiveClassId): void {
    const roster = editors[side];
    if (roster.length >= ARENA_SLOTS.length) return;
    const slot = ARENA_SLOTS.findIndex((_, i) => roster.every((editor) => editor.build().slot !== i));
    const editor = createFighterEditor(classId, slot, refreshRosters, () => {
      roster.splice(roster.indexOf(editor), 1);
      editor.element.remove();
      refreshRosters();
      get(`[data-team="${side}"] [data-add]`).focus();
    });
    roster.push(editor);
    editor.element.open = true;
    get(`[data-team="${side}"] [data-roster]`).append(editor.element);
    refreshRosters();
  }
  addFighter('A', 'warden');
  addFighter('B', 'wizard');
  for (const side of ARENA_SIDES) get(`[data-team="${side}"] [data-add]`)
    .addEventListener('click', () => addFighter(side, side === 'A' ? 'warden' : 'wizard'));
  power.addEventListener('change', refreshRosters);

  let battle: ArenaBattle | undefined;
  let lastSetup: ArenaSetup | undefined;
  let paused = false;
  let starting = false;
  let consumed = 0;
  let batchId = 0;
  let batchReport: unknown;
  const expandedRanks = new Set<string>();
  const cooldowns = new Map<string, { output: HTMLElement; id: string }[]>();

  function setup(): ArenaSetup {
    return { seed: seed.valueAsNumber, mapSeed: mapSeed.valueAsNumber, flipped: flipped.checked, equalPower: power.value === 'equal',
      A: editors.A.map(({ build }) => build()), B: editors.B.map(({ build }) => build()) };
  }

  function renderRank(): void {
    if (!battle) return;
    const { totals, rows } = arenaDamage(battle);
    for (const side of ARENA_SIDES) get(`[data-total="${side}"]`).textContent = `Team ${side} · ${number.format(totals[side])} damage`;
    const sorted = rows.filter(({ side }) => filter.value === 'all' || side === filter.value);
    cooldowns.clear();
    ranking.replaceChildren(...sorted.map(({ actorId, side, label, name, damage, healing, blocked, skills }, index) => {
      const row = document.createElement('li');
      row.dataset.side = side;
      const details = document.createElement('details');
      const title = document.createElement('summary');
      const score = document.createElement('strong');
      score.textContent = number.format(damage);
      title.append(`#${index + 1} · ${label} ${name}`, score);
      const bar = document.createElement('progress');
      bar.max = Math.max(1, sorted[0].damage);
      bar.value = damage;
      bar.setAttribute('aria-label', `${label} damage relative to the top fighter`);
      details.open = expandedRanks.has(label);
      title.addEventListener('click', () => {
        if (details.open) expandedRanks.delete(label);
        else expandedRanks.add(label);
      });
      const note = document.createElement('small');
      note.textContent = `${number.format(healing)} healed · ${number.format(blocked)} blocked`;
      const breakdown = document.createElement('ul');
      const loadout = battle?.fighters.find(({ actor }) => actor.id === actorId)?.activeSkills ?? [];
      const timers: { output: HTMLElement; id: string }[] = [];
      for (const skill of skills) {
        const item = document.createElement('li');
        const slot = loadout.indexOf(skill.skillId);
        item.textContent = `${slot < 0 ? '' : `${slot + 1}. `}${skillName(skill.skillId)} · ${skill.casts} used · ${number.format(skill.damage)} damage`;
        if (slot >= 0) {
          const output = document.createElement('span');
          item.append(output);
          timers.push({ output, id: skill.skillId });
        }
        breakdown.append(item);
      }
      cooldowns.set(actorId, timers);
      details.append(title, note, breakdown);
      row.append(details, bar);
      return row;
    }));
    renderHotkeys();
  }

  function renderHotkeys(): void {
    if (!battle) return;
    for (const { actor } of battle.fighters) {
      for (const { output, id } of cooldowns.get(actor.id) ?? []) {
        const state = actor.skillStates?.find(({ skillId }) => skillId === id);
        const remaining = Math.ceil((state?.remainingMs ?? 0) / 1000);
        const status = actor.hp <= 0 ? ' · Defeated' : remaining > 0 ? ` · ${remaining}s remaining` : ' · Ready';
        if (output.textContent !== status) output.textContent = status;
      }
    }
  }

  function render(force = false): void {
    if (!battle) return;
    const { encounter, result } = battle;
    get('[data-clock]').textContent = result
      ? `${result.winner ? `Team ${result.winner} wins` : result.reason === 'timeout' ? 'Timeout draw' : 'Mutual elimination'} · ${seconds(result.durationMs)}`
      : `${seconds(encounter.timeMs)} / ${ARENA_LIMIT_MS / 1000} s`;
    pause.disabled = step.disabled = !!result;
    pause.textContent = paused ? 'Resume' : 'Pause';
    if (consumed === encounter.events.length && !force) {
      renderHotkeys();
      return;
    }
    const names = new Map(battle.fighters.map(({ actor, label }) => [actor.id, `${label} ${actor.name}`]));
    const stick = log.scrollHeight - log.scrollTop - log.clientHeight < 36;
    const fragment = document.createDocumentFragment();
    for (; consumed < encounter.events.length; consumed++) {
      const line = logLine(encounter.events[consumed], (id) => names.get(id) ?? id);
      if (!line) continue;
      const row = document.createElement('li');
      row.textContent = line;
      fragment.append(row);
    }
    log.append(fragment);
    if (stick) log.scrollTop = log.scrollHeight;
    renderRank();
  }

  async function tryStart(config: ArenaSetup): Promise<void> {
    if (starting) return;
    starting = true;
    try {
      const next = createArenaBattle(config);
      error.hidden = true;
      if (dialog.open) dialog.close('start');
      if (await enter(next)) lastSetup = config;
      else if (!dialog.open) dialog.showModal();
    } catch (reason) {
      error.textContent = reason instanceof Error ? reason.message : String(reason);
      error.hidden = false;
      if (!dialog.open) dialog.showModal();
    } finally {
      starting = false;
    }
  }

  world.onBattleArenaTick((next) => {
    const changed = next !== battle;
    if (changed) {
      battle = next;
      paused = false;
      consumed = 0;
      expandedRanks.clear();
      log.replaceChildren();
      panel.hidden = false;
      filter.value = 'all';
      logView.value = 'ranking';
      updateLogView();
    }
    render(changed);
  });

  function updateLogView(): void {
    ranking.hidden = logView.value !== 'ranking';
    log.hidden = !ranking.hidden;
    filter.disabled = ranking.hidden;
  }

  async function batch(config: ArenaSetup): Promise<void> {
    const id = ++batchId;
    batchButton.disabled = true;
    batchExport.hidden = true;
    error.hidden = true;
    get('[data-batch-section]').hidden = false;
    get('[data-batch-damage]').replaceChildren();
    const reports: ReturnType<typeof arenaReport>[] = [];
    const wins = { A: 0, B: 0 };
    let draws = 0;
    try {
      createArenaBattle(config);
      for (let offset = 0; offset < 100; offset++) {
        for (const flipped of [false, true]) {
          const next = runArenaBattle({ ...config, seed: (config.seed + offset) >>> 0, flipped });
          reports.push(arenaReport(next, false));
          if (next.result?.winner) wins[next.result.winner]++;
          else draws++;
        }
        batchResult.textContent = `Running batch · ${reports.length}/200`;
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        if (id !== batchId) return;
      }
      const durations = reports.map((report) => report.result!.durationMs).sort((a, b) => a - b);
      const medianMs = (durations[99] + durations[100]) / 2;
      const damageByFighter = reports[0].damage.rows.map(({ label, name }) => {
        const total = reports.reduce((sum, report) => sum + (report.damage.rows.find((row) => row.label === label)?.damage ?? 0), 0);
        return { label, name, total, average: total / reports.length };
      }).sort((a, b) => b.total - a.total);
      batchReport = { setup: config, wins, draws, medianMs, damageByFighter, battles: reports };
      batchResult.textContent = `200 battles · A ${wins.A} wins · B ${wins.B} wins · ${draws} draws · Median ${seconds(medianMs)}`;
      get('[data-batch-damage]').replaceChildren(...damageByFighter.map(({ label, name, average }) => {
        const item = document.createElement('li');
        item.textContent = `${label} ${name} · ${number.format(average)} average damage`;
        return item;
      }));
      batchExport.hidden = false;
    } catch (reason) {
      error.textContent = reason instanceof Error ? reason.message : String(reason);
      error.hidden = false;
      get('[data-batch-section]').hidden = true;
    } finally {
      if (id === batchId) batchButton.disabled = false;
    }
  }

  function openSetup(): void {
    if (!isVerifiedAdmin() || dialog.open || starting) return;
    dialog.returnValue = '';
    if (battle) world.setBattleArenaPaused(true);
    dialog.showModal();
  }
  onAdminAccessChange((isAdmin) => {
    if (!isAdmin && dialog.open) dialog.close();
  });
  opener.disabled = false;
  opener.addEventListener('click', openSetup);
  get('[data-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (battle && dialog.returnValue !== 'start') world.setBattleArenaPaused(paused);
    if (batchButton.disabled) get('[data-batch-section]').hidden = true;
    batchId++;
    batchButton.disabled = false;
  });
  form.addEventListener('submit', (event) => { event.preventDefault(); void tryStart(setup()); });
  get('[data-edit]').addEventListener('click', openSetup);
  get('[data-leave]').addEventListener('click', leave);
  get('[data-map-roll]').addEventListener('click', () => {
    mapSeed.value = String(crypto.getRandomValues(new Uint32Array(1))[0]);
  });
  get('[data-seed]').addEventListener('click', () => {
    if (!lastSetup) return;
    const newSeed = crypto.getRandomValues(new Uint32Array(1))[0];
    seed.value = String(newSeed);
    void tryStart({ ...lastSetup, seed: newSeed });
  });
  get('[data-replay]').addEventListener('click', () => { if (lastSetup) void tryStart(lastSetup); });
  get('[data-export]').addEventListener('click', () => {
    if (battle) downloadReport(`battle-arena-${battle.encounter.seed}.json`, arenaReport(battle));
  });
  pause.addEventListener('click', () => {
    paused = !paused;
    world.setBattleArenaPaused(paused);
    render();
  });
  step.addEventListener('click', () => {
    if (!battle) return;
    paused = true;
    world.stepBattleArena();
  });
  speed.addEventListener('change', () => world.setBattleArenaSpeed(Number(speed.value)));
  filter.addEventListener('change', renderRank);
  logView.addEventListener('change', updateLogView);
  batchButton.addEventListener('click', () => { if (form.reportValidity()) void batch(setup()); });
  batchExport.addEventListener('click', () => downloadReport('battle-arena-batch.json', batchReport));
  return {
    openSetup,
    hideBattle() {
      panel.hidden = true;
      battle = undefined;
    },
  };
}
