import { baseTroopId, combatPartyMember, getPortraitStyle, mountPartyCards } from './partyCards';
import { getItemIconUrl, GRAVE_MARK_URL, MENU_ICON_URLS, SKILL_ICONS } from '../game/assets';
import { MIN_OVERWORLD_ZOOM, type OverworldScene } from '../game/OverworldScene';
import type { ProgressionStore } from '../game/save';
import { MONSTERS } from '../sim/monsters';
import { getMonsterCard, type MonsterCardId } from '../sim/monsterCards';
import { isWildMap, MAP_NAMES, type MapId } from '../sim/overworld';
import { combatPowerBreakdown } from '../sim/combatPower';
import type { Combatant } from '../sim/encounter';
import { addPartyCombatXp, getTroopProgress, setHidePartyCards, xpToNext } from '../sim/progression';
import { isEmergencyRetreatSkill, skillsForTroop } from '../sim/skills';
import { ALL_TROOP_INFO } from '../sim/shop';
import { deriveStats, RECRUIT_KIT, recruitStats, ROSTER } from '../sim/troops';
import { mountHomeBuilder } from './homeBuilder';
import { mountTownBuilder } from './townBuilder';
import { mountWorkersPanel } from './workersPanel';
import { mountToolShopModal } from './toolShopModal';
import { mountBlacksmithModal } from './blacksmithModal';
import { mountAlchemyModal } from './alchemyModal';
import { isAdminMode, isDevToolsEnabled, onAdminModeChange, setAdminMode } from './admin';

export type Location = MapId | 'home' | 'crypt' | 'bossraid' | 'guildwar' | 'dummytest' | 'battlearena';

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
        <button type="button" data-location="dummytest">Dummy Test</button>
        <button type="button" data-location="battlearena">Battle Arena</button>
      </nav>
      <div class="world-wallet" aria-label="Grave Marks">
        <img src="${GRAVE_MARK_URL}" width="22" height="22" alt=""><strong id="world-marks"></strong>
      </div>
    </div>
    <div class="world-tools">
      <div class="world-camera">
        <button type="button" id="fields-skill-mode" class="skill-mode-btn is-auto" aria-pressed="false" title="Switch all party skills between Automode and Manual" hidden>
          <span class="mode-dot" aria-hidden="true"></span>
          <span class="mode-label">AUTOMODE</span>
        </button>
        <button type="button" id="admin-mode-toggle" aria-pressed="false" title="Toggle Admin map editing features">Admin</button>
        <button type="button" id="home-builder-toggle" class="dock-icon-btn" aria-label="Home Builder" title="Home Builder" aria-expanded="false" aria-controls="home-builder"><img src="${MENU_ICON_URLS.builder}" width="24" height="24" alt=""></button>
        <button type="button" id="town-builder-toggle" class="dock-icon-btn" aria-label="Town Builder" title="Town Builder" aria-expanded="false" aria-controls="town-builder" hidden><img src="${MENU_ICON_URLS.builder}" width="24" height="24" alt=""></button>
        <button type="button" id="world-overview" aria-pressed="false">Overview</button>
        <div class="world-zoom" role="group" aria-label="Map zoom">
          <button type="button" id="world-zoom-out" title="Zoom out (-)" aria-label="Zoom out">−</button>
          <button type="button" id="world-zoom-reset" title="Reset zoom to 100% (0)" aria-label="Reset zoom to 100%"><img src="${MENU_ICON_URLS.zoom}" width="24" height="24" alt=""><span id="world-zoom-value">100%</span></button>
          <button type="button" id="world-zoom-in" title="Zoom in (+)" aria-label="Zoom in">+</button>
        </div>
        <label class="world-follow" id="world-follow-wrap" data-active="false" title="Auto-follow a character with the camera">
          <img src="${MENU_ICON_URLS.eye}" width="24" height="24" alt="">
          <select id="world-follow-select" aria-label="Follow camera target">
            <option value="">Off</option>
          </select>
        </label>
        <button type="button" id="world-center">Recenter</button>
      </div>
    </div>`;
  const el = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const markText = el('world-marks');
  const tools = root.querySelector<HTMLElement>('.world-tools')!;
  const wallet = root.querySelector<HTMLElement>('.world-wallet')!;
  const navigation = [...root.querySelectorAll<HTMLButtonElement>('button[data-location]')];
  const overview = el<HTMLButtonElement>('world-overview');
  const zoomOutBtn = el<HTMLButtonElement>('world-zoom-out');
  const zoomResetBtn = el<HTMLButtonElement>('world-zoom-reset');
  const zoomInBtn = el<HTMLButtonElement>('world-zoom-in');
  const followWrap = el<HTMLLabelElement>('world-follow-wrap');
  const followSelect = el<HTMLSelectElement>('world-follow-select');
  const adminBtn = el<HTMLButtonElement>('admin-mode-toggle');
  const fieldSkillModeBtn = el<HTMLButtonElement>('fields-skill-mode');
  const builder = el<HTMLButtonElement>('home-builder-toggle');
  const townBuilderBtn = el<HTMLButtonElement>('town-builder-toggle');
  const workersBtn = document.getElementById('floating-workers-btn') as HTMLButtonElement | null ?? el<HTMLButtonElement>('world-workers');
  const showWorkers = mountWorkersPanel(workersBtn, scene, store);
  const toolShopModal = mountToolShopModal(root.parentElement ?? document.body, store, () => render());
  const blacksmithModal = mountBlacksmithModal(root.parentElement ?? document.body, store, () => render());
  const alchemyModal = mountAlchemyModal(root.parentElement ?? document.body, store, () => render());
  scene.onToolShop(() => toolShopModal.open());
  scene.onBlacksmith(() => blacksmithModal.open());
  scene.onAlchemy(() => alchemyModal.open());
  const stage = document.getElementById('stage')!;
  const partyCards = mountPartyCards(
    stage,
    'ow-party-cards',
    (_id, index) => scene.setFollowTarget(index),
    (collapsed) => {
      void store.commit((p) => setHidePartyCards(p, collapsed));
    },
  );
  const owSkillBarEl = document.createElement('section');
  owSkillBarEl.id = 'ow-skill-bar';
  owSkillBarEl.className = 'skill-bar is-compact';
  owSkillBarEl.setAttribute('aria-label', 'Party skills');
  owSkillBarEl.hidden = true;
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
      <p id="fields-defeat-note">You have been defeated. Please return home.</p>
      <div class="dungeon-actions">
        <button id="fields-return-home" class="highlight" type="button" autofocus>Return Home</button>
      </div>
    </div>`;
  document.body.appendChild(fieldsDefeatDialog);
  fieldsDefeatDialog.addEventListener('cancel', (e) => e.preventDefault());
  fieldsDefeatDialog.querySelector('#fields-return-home')!.addEventListener('click', () => {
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
  owLootToggleBtn.className = 'ow-loot-toggle';
  owLootToggleBtn.title = 'Loot Log';
  owLootToggleBtn.setAttribute('aria-label', 'Open Loot Log');
  owLootToggleBtn.setAttribute('aria-expanded', 'false');
  owLootToggleBtn.setAttribute('aria-controls', 'ow-loot-log');
  owLootToggleBtn.hidden = true;
  owLootToggleBtn.innerHTML = '<span class="ow-loot-toggle-icon" aria-hidden="true">📜</span><span class="ow-loot-badge" hidden>0</span>';

  stage.append(owSkillBarEl, owLootLogEl, owLootToastsEl, owLootToggleBtn);

  const lootListEl = owLootLogEl.querySelector('#ow-loot-list') as HTMLUListElement;
  const lootBadgeEl = owLootToggleBtn.querySelector('.ow-loot-badge') as HTMLSpanElement;
  let lootHistoryOpen = false;
  let unreadLootCount = 0;

  function syncLootHistoryOpen(open: boolean): void {
    lootHistoryOpen = open;
    owLootLogEl.classList.toggle('is-landscape-open', open);
    owLootToggleBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      unreadLootCount = 0;
      lootBadgeEl.hidden = true;
      lootBadgeEl.textContent = '0';
      lootListEl.scrollTop = lootListEl.scrollHeight;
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
    while (owLootToastsEl.children.length > 3) {
      owLootToastsEl.firstElementChild?.remove();
    }
    window.setTimeout(() => li.classList.add('is-fading'), 3200);
    window.setTimeout(() => li.remove(), 3800);
  }

  owLootToggleBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    syncLootHistoryOpen(!lootHistoryOpen);
  });
  owLootLogEl.querySelector('.ow-loot-close')?.addEventListener('click', () => {
    syncLootHistoryOpen(false);
  });
  document.addEventListener('click', (event) => {
    if (!lootHistoryOpen) return;
    const target = event.target as Node;
    if (!owLootLogEl.contains(target) && !owLootToggleBtn.contains(target)) {
      syncLootHistoryOpen(false);
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && lootHistoryOpen) syncLootHistoryOpen(false);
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
        pushLootToast(entry);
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
        pushLootToast(entry);
        added++;
      }
    }
    if (lootEntries.length > 40) lootEntries.splice(0, lootEntries.length - 40);
    if (added > 0 && !lootHistoryOpen) {
      unreadLootCount += added;
      lootBadgeEl.textContent = unreadLootCount > 9 ? '9+' : String(unreadLootCount);
      lootBadgeEl.hidden = false;
    }
    renderLootLog();
  });
  scene.onFieldsXp((xp) => {
    void store.commit((p) => {
      const partyIds = p.activeParty.length > 0 ? p.activeParty : ['warden', 'wizard', 'priest'];
      return { ok: true, state: addPartyCombatXp(p, partyIds, xp).state };
    });
  });
  const builderHost = document.createElement('section');
  builderHost.id = 'home-builder';
  builderHost.setAttribute('aria-label', 'Home builder');
  builderHost.hidden = true;
  stage.appendChild(builderHost);
  const townBuilderHost = document.createElement('section');
  townBuilderHost.id = 'town-builder';
  townBuilderHost.setAttribute('aria-label', 'Lanternhold admin builder');
  townBuilderHost.hidden = true;
  stage.appendChild(townBuilderHost);
  let location: Location = 'home';
  let building = false;
  let townBuilding = false;
  let adminMode = isAdminMode();
  onAdminModeChange((on) => {
    adminMode = on;
    if (!adminMode) townBuilding = false;
    render();
  });
  const showBuilder = mountHomeBuilder(builderHost, scene, store, () => {
    building = false;
    render();
  });
  const showTownBuilder = mountTownBuilder(townBuilderHost, scene, store, () => {
    townBuilding = false;
    render();
  });
  let wide = false;
  let lastOwSkillSig = '';
  let lastFollowSig = '';

  function renderOverworldPartyHud(): void {
    if (location === 'crypt' || location === 'bossraid' || location === 'dummytest' || location === 'battlearena') {
      if (fieldsDefeatDialog.open) fieldsDefeatDialog.close();
      partyCards.hide();
      owSkillBarEl.hidden = true;
      return;
    }

    const wild = isWildMap(location);
    const fe = wild ? scene.activeFields : undefined;
    if (fe?.defeated && !isMapLoading()) {
      if (!fieldsDefeatDialog.open) fieldsDefeatDialog.showModal();
    } else if (fieldsDefeatDialog.open) {
      fieldsDefeatDialog.close();
    }
    fieldSkillModeBtn.hidden = !wild || !fe;
    if (!fieldSkillModeBtn.hidden && fe) {
      const isManual = fe.encounter.skillMode === 'manual';
      fieldSkillModeBtn.classList.toggle('is-manual', isManual);
      fieldSkillModeBtn.classList.toggle('is-auto', !isManual);
      fieldSkillModeBtn.setAttribute('aria-pressed', String(isManual));
      fieldSkillModeBtn.querySelector('.mode-label')!.textContent = isManual ? 'MANUAL' : 'AUTOMODE';
    }

    if (fe) {
      const enc = fe.encounter;
      const heroes = enc.actors.filter((a) => !a.summon && a.team === 'hero' && a.state !== 'gone');
      if (heroes.length === 0) {
        partyCards.hide();
        owSkillBarEl.hidden = true;
        return;
      }
      owSkillBarEl.hidden = false;
      partyCards.setCollapsed(store.state.hidePartyCards);
      partyCards.render(heroes.map((actor, index) => {
        const base = baseTroopId(actor.id);
        const prog = getTroopProgress(store.state, base);
        return combatPartyMember(actor, enc.timeMs, {
          status: actor.hp <= 0 && !fe.defeated
            ? `Respawn ${(Math.max(0, fe.heroRespawns[actor.id] ?? 0) / 1000).toFixed(1)}s`
            : undefined,
          focused: index === scene.followIndex,
          level: prog.level,
          xp: prog.xp,
          xpNext: xpToNext(prog.level),
        });
      }));

      // Compact Skill Bar for Fields
      const isManual = enc.skillMode === 'manual';
      const barSig = `${enc.skillMode}|${enc.requireUnlockedSkills ? 1 : 0}|` + heroes.map((a) => `${a.id}:${a.hp > 0 ? 1 : 0}:${(a.skillStates ?? []).map((s) => s.skillId).join('+')}`).join(',');
      if (barSig !== lastOwSkillSig) {
        lastOwSkillSig = barSig;
        let hotkey = 1;
        const groups = heroes.map((a) => {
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
          if (actives.length === 0 && !retreatSkill) return '';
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
          return `<div class="sb-group"><span class="sb-owner">${a.name}</span><div class="sb-btns">${btns}</div></div>`;
        }).filter(Boolean).join('');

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
    partyCards.setCollapsed(store.state.hidePartyCards);
    partyCards.render(store.state.activeParty.map((id, index) => {
      const base = RECRUIT_KIT[id] ?? id;
      const troop = ROSTER.find((entry) => entry.id === base) ?? ROSTER[0];
      const prog = getTroopProgress(store.state, base);
      const derived = deriveStats(
        troop,
        prog.attributes,
        store.state.equipped[base],
        store.state.customEquipStats, undefined, {
          weaponEnchants: store.state.weaponEnchants, monsterAlbum: store.state.monsterAlbum,
        },
        prog.level,
      );
      const stats = base === id ? derived : recruitStats(id, derived);
      return {
        id: `${id}-${index}`,
        portrait: id,
        name: ALL_TROOP_INFO[id]?.name ?? troop.name,
        hp: stats.maxHp,
        maxHp: stats.maxHp,
        mp: stats.maxMp ?? 0,
        maxMp: stats.maxMp ?? 0,
        level: prog.level,
        xp: prog.xp,
        xpNext: xpToNext(prog.level),
        focused: index === scene.followIndex,
      };
    }));
  }

  function render(): void {
    const { marks } = store.state;
    const cp = combatPowerBreakdown(store.state);
    const worldCp = el('world-cp');
    worldCp.textContent = `CP: ${cp.total}`;
    worldCp.title = `Stats: ${cp.stats} · Troops: ${cp.troops} · Skills: ${cp.skills} · Buildings: ${cp.buildings}`;
    markText.textContent = String(marks);
    tools.hidden = location === 'crypt';
    wallet.hidden = location === 'crypt';
    adminBtn.hidden = !isDevToolsEnabled();
    adminBtn.setAttribute('aria-pressed', String(adminMode));
    builder.hidden = location !== 'home';
    const wildVisible = isWildMap(location);
    owLootLogEl.hidden = !wildVisible;
    owLootToastsEl.hidden = !wildVisible;
    owLootToggleBtn.hidden = !wildVisible;
    if (!wildVisible && lootHistoryOpen) syncLootHistoryOpen(false);
    builder.setAttribute('aria-expanded', String(building && location === 'home'));
    showBuilder(building && location === 'home');
    const canBuildTown = adminMode && location === 'town';
    townBuilderBtn.hidden = !canBuildTown;
    townBuilderBtn.setAttribute('aria-expanded', String(townBuilding && canBuildTown));
    showTownBuilder(townBuilding && canBuildTown);
    const anyBuilding = (building && location === 'home') || (townBuilding && canBuildTown);
    document.getElementById('stage')?.classList.toggle('home-building', anyBuilding);
    for (const button of navigation) {
      if (button.dataset.location === location) button.setAttribute('aria-current', 'location');
      else button.removeAttribute('aria-current');
    }
    if (location === 'crypt') {
      renderOverworldPartyHud();
      return;
    }
    overview.setAttribute('aria-pressed', String(wide));
    syncFollowSelect();
    renderOverworldPartyHud();
  }

  for (const button of navigation) {
    button.addEventListener('click', () => onTravel(button.dataset.location as Location));
  }
  function syncFollowSelect(): void {
    const deployment = scene.activeFields;
    const party = location === 'dummytest' || location === 'battlearena' ? [] : isWildMap(location)
      ? deployment?.mapId === location
        ? deployment.encounter.actors.filter((a) => !a.summon && a.team === 'hero' && a.state !== 'gone').map(({ name }) => name)
        : []
      : store.state.activeParty.map((id) => ALL_TROOP_INFO[id]?.name ?? id);
    followWrap.hidden = party.length === 0;
    const sig = JSON.stringify(party);
    if (sig !== lastFollowSig) {
      lastFollowSig = sig;
      const counts = new Map<string, number>();
      const opts = party.map((name, idx) => {
        const seen = (counts.get(name) ?? 0) + 1;
        counts.set(name, seen);
        const total = party.filter((entry) => entry === name).length;
        return new Option(total > 1 ? `${name} #${seen}` : name, String(idx));
      });
      followSelect.replaceChildren(new Option('Off', ''), ...opts);
      if (scene.followIndex !== null && scene.followIndex >= party.length) {
        scene.setFollowTarget(null);
      }
    }
    const val = scene.followIndex === null ? '' : String(scene.followIndex);
    if (followSelect.value !== val) followSelect.value = val;
    followWrap.dataset.active = String(scene.followIndex !== null);
  }

  function updateZoomUi(zoom: number): void {
    el('world-zoom-value').textContent = `${Math.round(zoom * 100)}%`;
    zoomOutBtn.disabled = zoom <= MIN_OVERWORLD_ZOOM + 0.001;
    zoomInBtn.disabled = zoom >= 3 - 0.001;
  }

  zoomOutBtn.addEventListener('click', () => scene.zoomBy(-1));
  zoomInBtn.addEventListener('click', () => scene.zoomBy(1));
  zoomResetBtn.addEventListener('click', () => scene.resetZoom());
  followSelect.addEventListener('change', () => {
    scene.setFollowTarget(followSelect.value === '' ? null : Number(followSelect.value));
  });
  scene.onFollowChange(() => {
    syncFollowSelect();
    renderOverworldPartyHud();
  });
  scene.onZoomChange((zoom, isOverview) => {
    wide = isOverview;
    overview.setAttribute('aria-pressed', String(wide));
    updateZoomUi(zoom);
  });
  updateZoomUi(scene.zoom);

  overview.addEventListener('click', () => {
    wide = !wide;
    scene.setOverview(wide);
    render();
  });
  adminBtn.addEventListener('click', () => {
    setAdminMode(!adminMode);
  });
  builder.addEventListener('click', () => {
    building = !building;
    render();
  });
  townBuilderBtn.addEventListener('click', () => {
    if (!adminMode) return;
    townBuilding = !townBuilding;
    render();
  });
  el('world-center').addEventListener('click', () => scene.recenter());
  fieldSkillModeBtn.addEventListener('click', () => {
    const mode = scene.activeFields?.encounter.skillMode;
    if (mode) scene.setFieldsSkillMode(mode === 'auto' ? 'manual' : 'auto');
  });
  owSkillBarEl.addEventListener('click', (e) => {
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
    if (where !== 'home') building = false;
    if (where !== 'town') townBuilding = false;
    render();
  };
}
