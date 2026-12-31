import type { ProgressionStore } from '../game/save';
import { countClaimableJournalTasks } from '../sim/adventurerRank';
import { POTION_BY_ID } from '../sim/alchemy';
import type { Encounter } from '../sim/encounter';
import { getTroopProgress, xpToNext } from '../sim/progression';
import { ALL_TROOP_INFO } from '../sim/shop';
import { deriveStats, recruitStats, RECRUIT_KIT, ROSTER } from '../sim/troops';
import { UI_ICONS } from './icons';
import { baseTroopId, combatPartyMember, getPortraitStyle } from './partyCards';
import './partyQuestHud.css';

const VIEW_KEY = 'lantern-party-quest-view';
type View = 'party' | 'quest';
const meters = ['HP', 'MP', 'EXP'] as const;

function createRow(id: string, name: string) {
  const row = document.createElement('li');
  row.className = 'pqh-member';
  row.innerHTML = `
    <span class="pqh-portrait" aria-hidden="true"></span>
    <div class="pqh-member-info">
      <div class="pqh-name"><strong></strong><span></span></div>
      ${meters.map((meter) => `
        <div class="pqh-meter" data-meter="${meter}">
          <b aria-hidden="true">${meter}</b><progress max="1" value="0"></progress><span aria-hidden="true"></span>
        </div>`).join('')}
      <div class="pqh-buffs" role="group" aria-label="Active buffs" aria-hidden="true"></div>
    </div>`;
  const portrait = row.querySelector<HTMLElement>('.pqh-portrait')!;
  const style = getPortraitStyle(id);
  if (style) Object.assign(portrait.style, style);
  else portrait.textContent = name[0] ?? '';
  const title = row.querySelector('strong')!;
  title.textContent = name;
  title.title = name;
  const bars = [...row.querySelectorAll('progress')];
  const captions = [...row.querySelectorAll('.pqh-meter span')];
  bars.forEach((bar, index) => bar.setAttribute('aria-label', `${name} ${meters[index]}`));
  const level = row.querySelector<HTMLElement>('.pqh-name span')!;
  const buffs = row.querySelector<HTMLElement>('.pqh-buffs')!;
  let buffSignature = '';

  return {
    row,
    update(troopLevel: number, values: [number, number][], effects: {
      key: string; name: string; iconUrl?: string; kind?: string;
    }[]) {
      const nextLevel = `Lv ${troopLevel}`;
      if (level.textContent !== nextLevel) level.textContent = nextLevel;
      row.classList.toggle('is-down', values[0][0] <= 0);
      values.forEach(([value, max], index) => {
        const bar = bars[index];
        const current = Math.max(0, Math.min(max, Math.ceil(value)));
        const label = max > 0 ? `${current.toLocaleString()} / ${max.toLocaleString()}` : 'Unavailable';
        if (bar.title === label) return;
        bar.max = Math.max(1, max);
        bar.value = current;
        bar.title = label;
        bar.setAttribute('aria-valuetext', label);
        captions[index].textContent = max > 0 ? `${Math.floor(100 * current / max)}%` : '–';
      });
      const signature = effects.map(({ key }) => key).join('|');
      if (buffSignature === signature) return;
      buffSignature = signature;
      buffs.setAttribute('aria-hidden', String(effects.length === 0));
      buffs.replaceChildren(...effects.map(({ name, iconUrl, kind }) => {
        const icon = document.createElement('span');
        icon.className = 'pqh-buff';
        icon.title = name;
        icon.setAttribute('role', 'img');
        icon.setAttribute('aria-label', name);
        if (iconUrl) {
          const image = document.createElement('img');
          image.src = iconUrl;
          image.alt = '';
          icon.append(image);
        } else {
          icon.innerHTML = kind === 'shield' || kind === 'guard' ? UI_ICONS.raidShield : UI_ICONS.flask;
        }
        return icon;
      }));
    },
  };
}

export function mountPartyQuestHud(
  topBar: HTMLElement, store: ProgressionStore, getEncounter: () => Encounter | undefined,
) {
  const root = document.createElement('aside');
  root.className = 'party-quest-hud';
  root.setAttribute('aria-label', 'Party and quests');
  root.innerHTML = `
    <div class="pqh-controls" role="group" aria-label="HUD view">
      <button type="button" data-view="party" aria-label="Party view" title="Party view" aria-controls="pqh-party">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M10 2.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM4 5a2.3 2.3 0 1 0 0 4.6A2.3 2.3 0 0 0 4 5Zm12 0a2.3 2.3 0 1 0 0 4.6A2.3 2.3 0 0 0 16 5ZM1 13.5c0-2 1.3-3 3-3 .6 0 1.1.1 1.5.4-.9 1-1.4 2.3-1.4 3.9H1v-1.3Zm18 0v1.3h-3.1c0-1.6-.5-2.9-1.4-3.9.4-.3.9-.4 1.5-.4 1.7 0 3 1 3 3ZM5.5 15c0-3.2 1.7-5 4.5-5s4.5 1.8 4.5 5v2h-9v-2Z"/></svg>
      </button>
      <button type="button" data-view="quest" aria-label="Quest view" title="Quest view" aria-controls="pqh-quest">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" d="M5 3h10a2 2 0 0 1 2 2v10H6a2 2 0 0 0 0 4h11M4 17V5c0-1.1.4-2 1-2m3 4h5m-5 4h5"/></svg>
        <span class="pqh-claim" aria-hidden="true" hidden></span>
      </button>
      <button type="button" class="pqh-toggle" aria-label="Hide Party and Quest HUD" aria-expanded="true" aria-controls="pqh-content" title="Hide Party and Quest HUD">«</button>
    </div>
    <div class="pqh-content" id="pqh-content">
      <section id="pqh-party" aria-label="Active party" hidden>
        <div class="pqh-heading"><strong>Party</strong><span></span></div>
        <ul class="pqh-roster"></ul>
      </section>
      <div id="pqh-quest"></div>
    </div>`;
  topBar.querySelector('.player-hud-card')!.after(root);
  const party = root.querySelector<HTMLElement>('#pqh-party')!;
  const quest = root.querySelector<HTMLElement>('#pqh-quest')!;
  const content = root.querySelector<HTMLElement>('#pqh-content')!;
  const partyButton = root.querySelector<HTMLButtonElement>('[data-view="party"]')!;
  const questButton = root.querySelector<HTMLButtonElement>('[data-view="quest"]')!;
  const toggle = root.querySelector<HTMLButtonElement>('.pqh-toggle')!;
  const claim = root.querySelector<HTMLElement>('.pqh-claim')!;
  const count = root.querySelector<HTMLElement>('.pqh-heading span')!;
  const roster = root.querySelector<HTMLElement>('.pqh-roster')!;
  let view: View = store.state.tutorialCompleted ? 'party' : 'quest';
  try {
    const saved = localStorage.getItem(VIEW_KEY);
    if (saved === 'party' || saved === 'quest') view = saved;
  } catch { /* Storage can be disabled. */ }
  let collapsed = false;
  let rosterSignature: string | undefined;
  let rows: ReturnType<typeof createRow>[] = [];
  let lastProgress = store.state;
  const idleStats = new Map<string, { hp: number; mp: number }>();

  function refresh(claimable = countClaimableJournalTasks(store.state).total) {
    const p = store.state;
    const claimText = claimable > 9 ? '9+' : String(claimable);
    if (claim.textContent !== claimText) claim.textContent = claimText;
    claim.hidden = claimable === 0;
    const questLabel = claimable ? `Quest view, ${claimable} ready to claim` : 'Quest view';
    if (questButton.getAttribute('aria-label') !== questLabel) questButton.setAttribute('aria-label', questLabel);
    if (collapsed || view !== 'party') return;

    if (lastProgress !== p) {
      lastProgress = p;
      idleStats.clear();
    }
    const encounter = getEncounter();
    const live = encounter?.actors.filter(
      (actor) => actor.team === 'hero' && !actor.summon && actor.sealOwner === undefined && actor.state !== 'gone',
    ) ?? [];
    const ids = live.length ? live.map(({ id }) => id) : p.activeParty;
    const potions = [p.activeElixir, p.activeTonic].flatMap((id) => {
      const potion = id && POTION_BY_ID[id];
      return potion ? [{ key: potion.id, name: potion.name }] : [];
    });
    const signature = ids.join('|');
    if (signature !== rosterSignature) {
      rosterSignature = signature;
      rows = ids.map((id, index) => {
        const troopId = baseTroopId(id);
        return createRow(troopId, ALL_TROOP_INFO[troopId]?.name ?? live[index]?.name ?? id);
      });
      roster.replaceChildren(...rows.map(({ row }) => row));
      roster.hidden = ids.length === 0;
      count.textContent = ids.length ? String(ids.length) : 'No troops deployed';
    }
    rows.forEach((row, index) => {
      const troopId = baseTroopId(ids[index]);
      const kit = RECRUIT_KIT[troopId] ?? troopId;
      const progress = getTroopProgress(p, kit);
      const xp: [number, number] = [progress.xp, xpToNext(progress.level)];
      const actor = live[index];
      if (actor && encounter) {
        const member = combatPartyMember(actor, encounter.timeMs, { focused: false });
        row.update(progress.level, [[member.hp, member.maxHp], [member.mp, member.maxMp], xp],
          member.hp > 0 ? [...(member.buffs ?? []).filter((buff) => !buff.harmful), ...potions] : []);
      } else {
        let stats = idleStats.get(troopId);
        if (!stats) {
          const troop = ROSTER.find((entry) => entry.id === kit);
          if (!troop) return;
          const base = deriveStats(troop, progress.attributes, p.equipped[kit], p.customEquipStats, p.itemTemper, p, progress.level);
          const derived = kit === troopId ? base : recruitStats(troopId, base);
          stats = { hp: derived.maxHp, mp: derived.maxMp ?? 0 };
          idleStats.set(troopId, stats);
        }
        row.update(progress.level, [[stats.hp, stats.hp], [stats.mp, stats.mp], xp], potions);
      }
    });
  }

  function sync() {
    content.hidden = collapsed;
    party.hidden = view !== 'party';
    quest.hidden = view !== 'quest';
    partyButton.hidden = questButton.hidden = collapsed;
    partyButton.setAttribute('aria-pressed', String(view === 'party'));
    questButton.setAttribute('aria-pressed', String(view === 'quest'));
    toggle.textContent = collapsed ? '»' : '«';
    toggle.title = collapsed ? 'Show Party and Quest HUD' : 'Hide Party and Quest HUD';
    toggle.setAttribute('aria-label', toggle.title);
    toggle.setAttribute('aria-expanded', String(!collapsed));
    refresh();
  }

  function select(next: View, remember: boolean) {
    view = next;
    collapsed = false;
    if (remember) {
      try { localStorage.setItem(VIEW_KEY, view); } catch { /* Storage can be disabled. */ }
    }
    sync();
  }
  partyButton.addEventListener('click', () => select('party', true));
  questButton.addEventListener('click', () => select('quest', true));
  toggle.addEventListener('click', () => {
    collapsed = !collapsed;
    sync();
  });
  sync();
  return {
    quest, refresh,
    revealQuest: () => {
      if (collapsed || view !== 'quest') select('quest', false);
    },
  };
}
