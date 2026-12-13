import { baseTroopId, getPortraitStyle } from './partyCards';
import { getItemIconUrl, GRAVE_MARK_URL, SKILL_ICONS } from '../game/assets';
import type { OverworldScene } from '../game/OverworldScene';
import type { ProgressionStore } from '../game/save';
import { MONSTERS } from '../sim/monsters';
import { getMonsterCard, type MonsterCardId } from '../sim/monsterCards';
import { isWildMap, MAP_NAMES, type MapId } from '../sim/overworld';
import { isFeatureUnlocked } from '../sim/featureGates';
import { combatPowerBreakdown } from '../sim/combatPower';
import type { Combatant } from '../sim/encounter';
import { addPartyCombatXp, getTroopProgress, xpToNext } from '../sim/progression';
import { isEmergencyRetreatSkill, skillsForTroop } from '../sim/skills';
import { mountWorkersPanel } from './workersPanel';
import { mountToolShopModal } from './toolShopModal';
import { mountBlacksmithModal } from './blacksmithModal';
import { mountAlchemyModal } from './alchemyModal';
import { isVerifiedAdmin, onAdminAccessChange } from './admin';

export type Location = MapId | 'home' | 'crypt' | 'bossraid' | 'guildwar' | 'dummytest' | 'battlearena';

const SKILL_BAR_VITALS = [
  { label: 'HP', name: 'Health', value: 'hp', max: 'maxHp' },
  { label: 'MP', name: 'Mana', value: 'mp', max: 'maxMp' },
  { label: 'XP', name: 'Experience', value: 'xp', max: 'xpNext' },
] as const;

export function mountOverworld(
  root: HTMLElement, scene: OverworldScene, store: ProgressionStore, onTravel: (id: Location) => void,
  isMapLoading: () => boolean,
) {
  root.innerHTML = `
    <div class="world-nav">
      <div class="world-brand">
        <strong class="world-title">The Last Lantern</strong>
        <span class="world-cp" id="world-cp">CP: 0</span>
      </div>
      <nav aria-label="Travel">
        <button type="button" data-location="home">Home</button>
        <button type="button" data-location="town">${MAP_NAMES.town}</button>
        <button type="button" data-location="forest">${MAP_NAMES.forest}</button>
        <button type="button" data-location="fields">${MAP_NAMES.fields}</button>
        <button type="button" data-location="steppe">${MAP_NAMES.steppe}</button>
        <button type="button" data-location="steppetown">${MAP_NAMES.steppetown}</button>
        <button type="button" data-location="mirewood">${MAP_NAMES.mirewood}</button>
        <button type="button" data-location="frostveil">${MAP_NAMES.frostveil}</button>
        <button type="button" data-location="frostveiltown">${MAP_NAMES.frostveiltown}</button>
        <button type="button" data-location="crypt">The Crypt</button>
        <button type="button" data-location="bossraid">Boss Raid</button>
        <button type="button" data-location="guildwar">Guild War</button>
        <button type="button" data-location="dummytest" hidden>Dummy Test</button>
        <button type="button" data-location="battlearena" hidden>Battle Arena</button>
      </nav>
      <div class="world-wallet" aria-label="Grave Marks">
        <img src="${GRAVE_MARK_URL}" width="22" height="22" alt=""><strong id="world-marks"></strong>
      </div>
    </div>`;
  const el = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const markText = el('world-marks');
  const wallet = root.querySelector<HTMLElement>('.world-wallet')!;
  const navigation = [...root.querySelectorAll<HTMLButtonElement>('button[data-location]')];
  const syncAdminNav = () => {
    const admin = isVerifiedAdmin();
    for (const btn of navigation) {
      if (btn.dataset.location === 'dummytest' || btn.dataset.location === 'battlearena') {
        btn.hidden = !admin;
      }
    }
  };
  syncAdminNav();
  onAdminAccessChange(syncAdminNav);
  const workersBtn = document.getElementById('floating-workers-btn') as HTMLButtonElement | null ?? el<HTMLButtonElement>('world-workers');
  const showWorkers = mountWorkersPanel(workersBtn, scene, store);
  const toolShopModal = mountToolShopModal(root.parentElement ?? document.body, store, () => render());
  const blacksmithModal = mountBlacksmithModal(root.parentElement ?? document.body, store, () => render());
  const alchemyModal = mountAlchemyModal(root.parentElement ?? document.body, store, () => render());
  scene.onToolShop(() => toolShopModal.open());
  window.addEventListener('lantern:open-tool-shop', () => toolShopModal.open());
  scene.onBlacksmith(() => blacksmithModal.open());
  scene.onAlchemy(() => {
    if (!isFeatureUnlocked('alchemy', store.state)) return;
    alchemyModal.open();
  });
  const stage = document.getElementById('stage')!;
  const owSkillBarEl = document.createElement('section');
  owSkillBarEl.id = 'ow-skill-bar';
  owSkillBarEl.className = 'skill-bar is-compact';
  owSkillBarEl.setAttribute('aria-label', 'Party skills');
  owSkillBarEl.hidden = true;
  const owHud = document.createElement('div');
  owHud.className = 'ow-combat-hud';
  owHud.hidden = true;
  const owHudActions = document.createElement('div');
  owHudActions.className = 'ow-hud-actions';
  const skillBarToggle = document.createElement('button');
  skillBarToggle.type = 'button';
  skillBarToggle.className = 'ow-hud-toggle';
  skillBarToggle.textContent = 'Hide HUD';
  skillBarToggle.setAttribute('aria-controls', owSkillBarEl.id);
  skillBarToggle.setAttribute('aria-expanded', 'true');
  skillBarToggle.hidden = true;
  let skillBarCollapsed = false;
  const owLootLogEl = document.createElement('aside');
  owLootLogEl.id = 'ow-loot-log';
  owLootLogEl.className = 'ow-loot-log';
  owLootLogEl.setAttribute('aria-label', 'Obtained items log');
  owLootLogEl.hidden = true;
  const fieldsDefeatDialog = document.createElement('dialog');
  fieldsDefeatDialog.id = 'fields-defeat-modal';
  fieldsDefeatDialog.className = 'dungeon-dialog';
  fieldsDefeatDialog.setAttribute('aria-labelledby', 'fields-defeat-title');
  fieldsDefeatDialog.setAttribute('aria-describedby', 'fields-defeat-note');
  fieldsDefeatDialog.innerHTML = `
    <div class="scroll-sheet">
      <h2 id="fields-defeat-title">Defeat</h2>
      <p id="fields-defeat-note">You have been defeated. Retrying in 3s…</p>
      <div class="dungeon-actions">
        <button id="fields-retry" class="highlight" type="button" autofocus>Retry (3s)</button>
        <button id="fields-return-home" type="button">Return Home</button>
      </div>
    </div>`;
  document.body.appendChild(fieldsDefeatDialog);
  const FIELDS_RETRY_SECONDS = 3;
  let fieldsRetryTimer: number | undefined;
  let fieldsRetryRemaining = FIELDS_RETRY_SECONDS;
  const fieldsDefeatNote = fieldsDefeatDialog.querySelector('#fields-defeat-note') as HTMLParagraphElement;
  const fieldsRetryBtn = fieldsDefeatDialog.querySelector('#fields-retry') as HTMLButtonElement;

  function clearFieldsRetryTimer(): void {
    if (fieldsRetryTimer !== undefined) {
      window.clearInterval(fieldsRetryTimer);
      fieldsRetryTimer = undefined;
    }
  }

  function updateFieldsRetryText(): void {
    fieldsDefeatNote.textContent = `You have been defeated. Retrying in ${fieldsRetryRemaining}s…`;
    fieldsRetryBtn.textContent = `Retry (${fieldsRetryRemaining}s)`;
  }

  function retryFields(): void {
    clearFieldsRetryTimer();
    const fe = scene.activeFields;
    if (fieldsDefeatDialog.open) fieldsDefeatDialog.close();
    if (!isWildMap(location)) return;
    scene.deployFieldsParty(store.state, fe?.stage ?? 1);
    scene.recenter();
  }

  function startFieldsRetryCountdown(): void {
    clearFieldsRetryTimer();
    fieldsRetryRemaining = FIELDS_RETRY_SECONDS;
    updateFieldsRetryText();
    fieldsRetryTimer = window.setInterval(() => {
      if (!fieldsDefeatDialog.open || !isWildMap(location) || !scene.activeFields?.defeated) {
        clearFieldsRetryTimer();
        return;
      }
      fieldsRetryRemaining -= 1;
      if (fieldsRetryRemaining <= 0) {
        retryFields();
      } else {
        updateFieldsRetryText();
      }
    }, 1000);
  }

  fieldsDefeatDialog.addEventListener('cancel', (e) => e.preventDefault());
  fieldsDefeatDialog.addEventListener('close', clearFieldsRetryTimer);
  fieldsRetryBtn.addEventListener('click', retryFields);
  fieldsDefeatDialog.querySelector('#fields-return-home')!.addEventListener('click', () => {
    clearFieldsRetryTimer();
    fieldsDefeatDialog.close();
    onTravel('home');
  });
  owLootLogEl.innerHTML = `
    <div class="ow-loot-head">
      <span>Loot Log</span>
      <div class="ow-loot-head-actions">
        <button type="button" class="ow-loot-clear" title="Clear log">Clear</button>
        <button type="button" class="ow-loot-close" title="Close loot log" aria-label="Close loot log">✕</button>
      </div>
    </div>
    <ul class="ow-loot-list" id="ow-loot-list">
      <li class="ow-loot-empty">Defeat monsters to obtain items…</li>
    </ul>
  `;
  const owLootToastsEl = document.createElement('ul');
  owLootToastsEl.id = 'ow-loot-toasts';
  owLootToastsEl.className = 'ow-loot-toasts';
  owLootToastsEl.setAttribute('aria-live', 'polite');
  owLootToastsEl.setAttribute('aria-label', 'Recent loot drops');
  owLootToastsEl.hidden = true;

  const owLootToggleBtn = document.createElement('button');
  owLootToggleBtn.type = 'button';
  owLootToggleBtn.id = 'ow-loot-toggle';
  owLootToggleBtn.className = 'ow-hud-toggle ow-loot-toggle';
  owLootToggleBtn.setAttribute('aria-expanded', 'false');
  owLootToggleBtn.setAttribute('aria-controls', 'ow-loot-log');
  owLootToggleBtn.innerHTML = 'Loot Log<span class="ow-loot-badge" hidden>0</span>';

  owHudActions.append(skillBarToggle, owLootToggleBtn);
  owHud.append(owSkillBarEl, owHudActions, owLootLogEl, owLootToastsEl);
  stage.append(owHud);

  const lootListEl = owLootLogEl.querySelector('#ow-loot-list') as HTMLUListElement;
  const lootBadgeEl = owLootToggleBtn.querySelector('.ow-loot-badge') as HTMLSpanElement;
  let lootHistoryOpen = false;
  let unreadLootCount = 0;

  function syncLootHistoryOpen(open: boolean): void {
    lootHistoryOpen = open;
    owLootLogEl.hidden = !open;
    owLootToastsEl.hidden = open;
    owLootToggleBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      unreadLootCount = 0;
      lootBadgeEl.hidden = true;
      lootBadgeEl.textContent = '0';
      owLootToastsEl.replaceChildren();
      renderLootLog();
    }
  }

  function pushLootToast(entry: { itemId: string; cardId?: MonsterCardId; name: string; qty: number; rarity: string }): void {
    const li = document.createElement('li');
    li.className = `ow-loot-toast rarity-${entry.rarity}${entry.cardId ? ' is-card' : ''}`;
    if (entry.cardId) {
      li.innerHTML = `<span class="ow-loot-card-icon" aria-hidden="true">✦</span><b>+${entry.qty} ${entry.name}</b>`;
    } else {
      const iconUrl = getItemIconUrl(entry.itemId);
      const iconHtml = iconUrl ? `<img src="${iconUrl}" width="14" height="14" alt="">` : '';
      li.innerHTML = `${iconHtml}<b>+${entry.qty} ${entry.name}</b>`;
    }
    owLootToastsEl.append(li);
    li.addEventListener('animationend', () => li.remove(), { once: true });
    while (owLootToastsEl.children.length > 3) {
      owLootToastsEl.firstElementChild?.remove();
    }
  }

  owLootToggleBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    syncLootHistoryOpen(!lootHistoryOpen);
  });
  owLootLogEl.querySelector('.ow-loot-close')?.addEventListener('click', () => {
    syncLootHistoryOpen(false);
    owLootToggleBtn.focus();
  });
  document.addEventListener('click', (event) => {
    if (!lootHistoryOpen) return;
    const target = event.target as Node;
    if (!owLootLogEl.contains(target) && !owLootToggleBtn.contains(target)) {
      syncLootHistoryOpen(false);
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && lootHistoryOpen && !document.querySelector('dialog[open]')) {
      syncLootHistoryOpen(false);
      owLootToggleBtn.focus();
    }
  });

  const lootEntries: Array<{ itemId: string; cardId?: MonsterCardId; name: string; qty: number; rarity: string; monsterName: string }> = [];
  function renderLootLog(): void {
    if (lootEntries.length === 0) {
      lootListEl.innerHTML = '<li class="ow-loot-empty">Defeat monsters to obtain items…</li>';
      return;
    }
    lootListEl.innerHTML = lootEntries.map((entry) => {
      if (entry.cardId) {
        return `
        <li class="ow-loot-row rarity-${entry.rarity} is-card">
          <span class="ow-loot-card-icon" aria-hidden="true">✦</span>
          <button type="button" class="ow-loot-card-btn" title="Open Monster Album">Obtained <b>+${entry.qty} ${entry.name}</b></button>
          <span class="ow-loot-src">(${entry.monsterName})</span>
        </li>`;
      }
      const iconUrl = getItemIconUrl(entry.itemId);
      const iconHtml = iconUrl ? `<img src="${iconUrl}" width="14" height="14" alt="">` : '';
      return `
        <li class="ow-loot-row rarity-${entry.rarity}">
          ${iconHtml}
          <span class="ow-loot-text">Obtained <b>+${entry.qty} ${entry.name}</b></span>
          <span class="ow-loot-src">(${entry.monsterName})</span>
        </li>`;
    }).join('');
    lootListEl.scrollTop = lootListEl.scrollHeight;
  }
  lootListEl.addEventListener('click', (event) => {
    if ((event.target as HTMLElement).closest('.ow-loot-card-btn')) {
      document.getElementById('floating-monster-album-btn')?.click();
    }
  });
  owLootLogEl.querySelector('.ow-loot-clear')?.addEventListener('click', () => {
    lootEntries.length = 0;
    renderLootLog();
  });
  scene.onFieldsDrops((events) => {
    let added = 0;
    for (const ev of events) {
      const monsterName = MONSTERS[ev.monsterKind]?.name ?? ev.monsterKind;
      for (const d of ev.drops) {
        const entry = { itemId: d.itemId, name: d.name, qty: d.qty, rarity: d.rarity, monsterName };
        lootEntries.push(entry);
        if (!lootHistoryOpen) pushLootToast(entry);
        added++;
      }
      if (ev.card) {
        const card = getMonsterCard(ev.card);
        const entry = {
          itemId: '',
          cardId: ev.card,
          name: `${card?.name ?? ev.card} Card`,
          qty: 1,
          rarity: card?.rarity ?? 'rare',
          monsterName,
        };
        lootEntries.push(entry);
        if (!lootHistoryOpen) pushLootToast(entry);
        added++;
      }
    }
    if (lootEntries.length > 40) lootEntries.splice(0, lootEntries.length - 40);
    if (added > 0 && !lootHistoryOpen) {
      unreadLootCount += added;
      lootBadgeEl.textContent = unreadLootCount > 9 ? '9+' : String(unreadLootCount);
      lootBadgeEl.hidden = false;
    }
    if (added > 0 && lootHistoryOpen) renderLootLog();
  });
  scene.onFieldsXp((xp) => {
    void store.commit((p) => {
      const partyIds = p.activeParty.length > 0 ? p.activeParty : ['warden', 'wizard', 'priest'];
      return { ok: true, state: addPartyCombatXp(p, partyIds, xp).state };
    });
  });
  let location: Location = 'home';
  let lastOwSkillSig = '';
  let skillGroups = new Map<string, {
    bars: NodeListOf<HTMLProgressElement>;
    follow: HTMLButtonElement;
    respawn: HTMLElement;
  }>();

  function renderOverworldPartyHud(): void {
    if (location === 'crypt' || location === 'bossraid' || location === 'dummytest' || location === 'battlearena') {
      if (fieldsDefeatDialog.open) fieldsDefeatDialog.close();
      owSkillBarEl.hidden = true;
      skillBarToggle.hidden = true;
      return;
    }

    const wild = isWildMap(location);
    const fe = wild ? scene.activeFields : undefined;
    if (fe?.defeated && !isMapLoading()) {
      if (!fieldsDefeatDialog.open) {
        fieldsDefeatDialog.showModal();
        startFieldsRetryCountdown();
      }
    } else if (fieldsDefeatDialog.open) {
      clearFieldsRetryTimer();
      fieldsDefeatDialog.close();
    }

    if (fe) {
      const enc = fe.encounter;
      const heroes = enc.actors.filter((a) => !a.summon && a.team === 'hero' && a.state !== 'gone');
      if (heroes.length === 0) {
        owSkillBarEl.hidden = true;
        skillBarToggle.hidden = true;
        return;
      }
      skillBarToggle.hidden = false;
      owSkillBarEl.hidden = skillBarCollapsed;

      // Compact Skill Bar for Fields
      const isManual = enc.skillMode === 'manual';
      const barSig = `${enc.skillMode}|${enc.requireUnlockedSkills ? 1 : 0}|` + heroes.map((a) => `${a.id}:${a.name}:${a.hp > 0 ? 1 : 0}:${(a.skillStates ?? []).map((s) => s.skillId).join('+')}`).join(',');
      if (barSig !== lastOwSkillSig) {
        lastOwSkillSig = barSig;
        let hotkey = 1;
        const groups = heroes.map((a, index) => {
          const base = baseTroopId(a.id) as Parameters<typeof skillsForTroop>[0];
          const slots = enc.equippedActiveSkills?.[base];
          const troopSkills = skillsForTroop(base);
          const actives = troopSkills
            .filter(
              (s) => s.kind === 'active'
                && !isEmergencyRetreatSkill(s.id)
                && (!enc.requireUnlockedSkills || (enc.skillLevels[s.id] ?? 0) >= 1)
                && (!slots || slots.includes(s.id)),
            )
            .sort((x, y) => (slots ? slots.indexOf(x.id) - slots.indexOf(y.id) : 0));
          const retreatSkill = troopSkills.find(
            (s) => s.enabled && isEmergencyRetreatSkill(s.id) && (a.skillStates ?? []).some((st) => st.skillId === s.id),
          );
          const portraitStyle = getPortraitStyle(base);
          const badgeStyle = portraitStyle
            ? ` style="background-image:${portraitStyle.backgroundImage.replace(/"/g, '&quot;')};background-position:${portraitStyle.backgroundPosition}"`
            : '';
          const actorBadge = `<span class="sb-actor-badge"${badgeStyle} aria-hidden="true">${portraitStyle ? '' : a.name.slice(0, 1)}</span>`;
          const btns = actives.map((s) => {
            const keyLabel = hotkey <= 9 ? `<span class="sb-hotkey">${hotkey++}</span>` : '';
            const icon = SKILL_ICONS[s.id] ?? '';
            return `
              <button type="button" class="sb-btn${a.hp <= 0 ? ' is-dead' : ''}" data-ow-actor="${a.id}" data-ow-skill="${s.id}" title="${s.name}: ${s.description}" aria-label="${s.name}">
                ${actorBadge}
                ${keyLabel}
                ${icon ? `<img src="${icon}" width="20" height="20" alt="">` : ''}
                <span class="sb-cd-sweep" aria-hidden="true"></span>
                <span class="sb-cd-text" aria-hidden="true"></span>
              </button>`;
          }).join('') + (retreatSkill ? (() => {
            const icon = SKILL_ICONS[retreatSkill.id] ?? '';
            const tip = isManual
              ? `${retreatSkill.name}: ${retreatSkill.description} (Emergency Retreat · Click to dash)`
              : `${retreatSkill.name}: ${retreatSkill.description} (Emergency Retreat · Auto-dodges enemy telegraphs and retreats at low HP)`;
            return `
              <button type="button" class="sb-btn sb-btn-retreat${a.hp <= 0 ? ' is-dead' : ''}" data-ow-actor="${a.id}" data-ow-skill="${retreatSkill.id}" title="${tip}" aria-label="${retreatSkill.name} (Retreat)">
                ${actorBadge}
                <span class="sb-hotkey sb-retreat-tag">Dash</span>
                ${icon ? `<img src="${icon}" width="20" height="20" alt="">` : ''}
                <span class="sb-cd-sweep" aria-hidden="true"></span>
                <span class="sb-cd-text" aria-hidden="true"></span>
              </button>`;
          })() : '');
          const vitals = SKILL_BAR_VITALS.map(({ label, name, value }) => `
            <label class="ow-skill-vital" data-vital="${value}">
              <span aria-hidden="true">${label}</span>
              <progress aria-label="${a.name} ${name}" max="1" value="0"></progress>
            </label>`).join('');
          return `<div class="sb-group" data-vitals-actor="${a.id}">
            <button type="button" class="sb-owner" data-ow-follow="${index}"
              aria-label="Follow ${a.name}" aria-pressed="false">${a.name}</button>
            <span class="ow-skill-respawn" hidden></span>
            <div class="ow-skill-vitals">${vitals}</div>
            ${btns ? `<div class="sb-btns">${btns}</div>` : ''}
          </div>`;
        }).join('');

        owSkillBarEl.classList.toggle('is-manual', isManual);
        owSkillBarEl.classList.toggle('is-auto', !isManual);
        owSkillBarEl.innerHTML = `
          <div class="sb-header">
            <button type="button" class="sb-mode-pill" data-ow-mode-toggle aria-pressed="${isManual}" title="Switch between Automode and Manual">
              <span class="sb-mode-dot" aria-hidden="true"></span>
              <span class="sb-mode-text">${isManual ? 'MANUAL' : 'AUTOMODE'}</span>
            </button>
            <span class="sb-hint">${isManual ? 'Click or 1–9 to cast' : 'Auto-casting'}</span>
          </div>
          <div class="sb-groups">${groups}</div>
        `;
        skillGroups = new Map([...owSkillBarEl.querySelectorAll<HTMLElement>('[data-vitals-actor]')]
          .map((group) => [group.dataset.vitalsActor!, {
            bars: group.querySelectorAll('progress'),
            follow: group.querySelector<HTMLButtonElement>('[data-ow-follow]')!,
            respawn: group.querySelector<HTMLElement>('.ow-skill-respawn')!,
          }]));
      }

      if (!skillBarCollapsed) {
        heroes.forEach((actor, heroIndex) => {
          const group = skillGroups.get(actor.id);
          if (!group) return;
          const progress = getTroopProgress(store.state, baseTroopId(actor.id));
          const member = {
            hp: actor.hp,
            maxHp: actor.stats.maxHp,
            mp: actor.hp > 0 ? actor.mp : 0,
            maxMp: actor.stats.maxMp,
            xp: progress.xp,
            xpNext: xpToNext(progress.level),
          };
          const followed = String(heroIndex === scene.followIndex);
          if (group.follow.getAttribute('aria-pressed') !== followed) {
            group.follow.setAttribute('aria-pressed', followed);
          }
          group.respawn.hidden = actor.hp > 0 || fe.defeated;
          if (!group.respawn.hidden) {
            const remaining = Math.max(0, fe.heroRespawns[actor.id] ?? 0) / 1000;
            const text = `Respawn ${remaining.toFixed(1)}s`;
            if (group.respawn.textContent !== text) group.respawn.textContent = text;
          }
          group.bars.forEach((bar, index) => {
            const vital = SKILL_BAR_VITALS[index];
            const max = member[vital.max] ?? 0;
            const value = Math.max(0, Math.min(max, Math.floor(member[vital.value] ?? 0)));
            const text = max > 0 ? `${value} / ${max}` : 'Unavailable';
            if (bar.getAttribute('aria-valuetext') === text) return;
            bar.max = Math.max(1, max);
            bar.value = value;
            bar.title = `${vital.name} ${text}`;
            bar.setAttribute('aria-valuetext', text);
          });
        });
      }

      for (const btn of owSkillBarEl.querySelectorAll<HTMLButtonElement>('[data-ow-skill]')) {
        const actorId = btn.dataset.owActor!;
        const skillId = btn.dataset.owSkill!;
        const actor: Combatant | undefined = heroes.find((a) => a.id === actorId);
        const st = actor?.skillStates?.find((s) => s.skillId === skillId);
        const remaining = st?.remainingMs ?? 0;
        const total = st?.cooldownMs ?? 0;
        const queued = enc.queuedSkills.some((q) => q.actorId === actorId && q.skillId === skillId);
        const dead = !actor || actor.hp <= 0;
        btn.disabled = dead || !isManual || remaining > 0;
        btn.classList.toggle('is-ready', isManual && !dead && remaining <= 0 && !queued);
        btn.classList.toggle('is-queued', queued);
        btn.classList.toggle('is-cooling', remaining > 0);
        const sweep = btn.querySelector<HTMLElement>('.sb-cd-sweep');
        const cdText = btn.querySelector<HTMLElement>('.sb-cd-text');
        if (sweep) sweep.style.setProperty('--cd', `${total > 0 && remaining > 0 ? Math.round((remaining / total) * 100) : 0}%`);
        if (cdText) cdText.textContent = remaining > 0 ? `${(remaining / 1000).toFixed(1)}s` : '';
      }
      return;
    }

    owSkillBarEl.hidden = true;
    skillBarToggle.hidden = true;
  }

  function render(): void {
    const { marks } = store.state;
    const cp = combatPowerBreakdown(store.state);
    const worldCp = el('world-cp');
    worldCp.textContent = `CP: ${cp.total}`;
    worldCp.title = `Stats: ${cp.stats} · Skills: ${cp.skills}`;
    markText.textContent = String(marks);
    wallet.hidden = location === 'crypt';
    const wildVisible = isWildMap(location);
    owHud.hidden = !wildVisible;
    if (!wildVisible) {
      if (lootHistoryOpen) syncLootHistoryOpen(false);
      owLootToastsEl.replaceChildren();
    } else {
      owLootToastsEl.hidden = lootHistoryOpen;
    }
    document.getElementById('stage')?.classList.remove('home-building');
    for (const button of navigation) {
      if (button.dataset.location === location) button.setAttribute('aria-current', 'location');
      else button.removeAttribute('aria-current');
    }
    renderOverworldPartyHud();
  }

  for (const button of navigation) {
    button.addEventListener('click', () => onTravel(button.dataset.location as Location));
  }
  scene.onFollowChange(() => {
    renderOverworldPartyHud();
  });
  skillBarToggle.addEventListener('click', () => {
    skillBarCollapsed = !skillBarCollapsed;
    skillBarToggle.textContent = skillBarCollapsed ? 'Show HUD' : 'Hide HUD';
    skillBarToggle.setAttribute('aria-expanded', String(!skillBarCollapsed));
    renderOverworldPartyHud();
  });
  owSkillBarEl.addEventListener('click', (e) => {
    const follow = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-ow-follow]');
    if (follow) {
      scene.setFollowTarget(Number(follow.dataset.owFollow));
      return;
    }
    const modeBtn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-ow-mode-toggle]');
    if (modeBtn) {
      const mode = scene.activeFields?.encounter.skillMode;
      if (mode) scene.setFieldsSkillMode(mode === 'auto' ? 'manual' : 'auto');
      return;
    }
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-ow-skill]');
    if (!btn || btn.disabled) return;
    if (!isWildMap(location) || !scene.activeFields || scene.activeFields.encounter.skillMode !== 'manual') return;
    scene.queueFieldsSkill(btn.dataset.owActor!, btn.dataset.owSkill!);
  });
  document.addEventListener('keydown', (e) => {
    if (!isWildMap(location) || !scene.activeFields || scene.activeFields.encounter.skillMode !== 'manual') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (document.activeElement as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (document.querySelector('dialog[open]')) return;
    const idx = Number(e.key);
    if (!Number.isInteger(idx) || idx < 1 || idx > 9) return;
    const btn = owSkillBarEl.querySelectorAll<HTMLButtonElement>('[data-ow-skill]')[idx - 1];
    if (btn && !btn.disabled) {
      e.preventDefault();
      scene.queueFieldsSkill(btn.dataset.owActor!, btn.dataset.owSkill!);
    }
  });
  scene.onFieldsTick(() => {
    if (isWildMap(location)) renderOverworldPartyHud();
  });
  store.onChange(render);
  render();

  return (where: Location) => {
    location = where;
    showWorkers(where);
    render();
  };
}
