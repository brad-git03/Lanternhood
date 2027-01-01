import { mountPartySkillHud } from './partySkillHud';
import { mountFieldController } from './fieldController';
import { getItemIconUrl, GOLD_COIN_URL, GRAVE_MARK_URL } from '../game/assets';
import type { OverworldScene } from '../game/OverworldScene';
import type { ProgressionStore } from '../game/save';
import { MONSTERS } from '../sim/monsters';
import { getMonsterCard, type MonsterCardId } from '../sim/monsterCards';
import { isWildMap, MAP_NAMES, type MapId } from '../sim/overworld';
import { isFeatureUnlocked, resolveFeatureVisibility } from '../sim/featureGates';
import { getDevConfig, onDevConfigChange } from '../sim/devConfig';
import { combatPowerBreakdown } from '../sim/combatPower';
import { addTroopXpMap } from '../sim/progression';
import { mountWorkersPanel } from './workersPanel';
import { mountToolShopModal } from './toolShopModal';
import { mountBlacksmithModal } from './blacksmithModal';
import { mountAlchemyModal } from './alchemyModal';
import { mountMiningSiteModal } from './miningSiteModal';
import { isVerifiedAdmin, onAdminAccessChange } from './admin';

export type Location = MapId | 'home' | 'crypt' | 'bossraid' | 'guildwar' | 'dummytest' | 'battlearena' | 'duel';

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
        <button type="button" data-location="miningsite" hidden>${MAP_NAMES.miningsite}</button>
        <button type="button" data-location="crypt">The Crypt</button>
        <button type="button" data-location="bossraid">Boss Raid</button>
        <button type="button" data-location="guildwar">Guild War</button>
        <button type="button" data-location="dummytest" hidden>Dummy Test</button>
        <button type="button" data-location="battlearena" hidden>Battle Arena</button>
      </nav>
      <div class="world-wallet" aria-label="Gold and Grave Marks">
        <img src="${GOLD_COIN_URL}" width="22" height="22" alt=""><strong id="world-gold"></strong>
        <img src="${GRAVE_MARK_URL}" width="22" height="22" alt=""><strong id="world-marks"></strong>
      </div>
    </div>`;
  const el = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const goldText = el('world-gold');
  const markText = el('world-marks');
  const wallet = root.querySelector<HTMLElement>('.world-wallet')!;
  const navigation = [...root.querySelectorAll<HTMLButtonElement>('button[data-location]')];
  const syncAdminNav = () => {
    const admin = isVerifiedAdmin();
    const miningVis = resolveFeatureVisibility('miningsite', store.state, getDevConfig(), admin);
    for (const btn of navigation) {
      if (btn.dataset.location === 'dummytest' || btn.dataset.location === 'battlearena') {
        btn.hidden = !admin;
      } else if (btn.dataset.location === 'miningsite') {
        btn.hidden = miningVis === 'hidden';
      } else if (btn.dataset.location === 'crypt') {
        btn.hidden = !isFeatureUnlocked('crypt', store.state, undefined, admin);
      }
    }
  };
  syncAdminNav();
  onAdminAccessChange(syncAdminNav);
  onDevConfigChange(syncAdminNav);
  const workersBtn = document.getElementById('floating-workers-btn') as HTMLButtonElement | null ?? el<HTMLButtonElement>('world-workers');
  const showWorkers = mountWorkersPanel(workersBtn, scene, store);
  const toolShopModal = mountToolShopModal(root.parentElement ?? document.body, store, () => render());
  const blacksmithModal = mountBlacksmithModal(root.parentElement ?? document.body, store, () => render());
  const alchemyModal = mountAlchemyModal(root.parentElement ?? document.body, store, () => render());
  const miningSiteModal = mountMiningSiteModal(root.parentElement ?? document.body, store, () => render());
  scene.setMiningSiteCartClickHandler(() => miningSiteModal.open());
  scene.onToolShop(() => toolShopModal.open());
  window.addEventListener('lantern:open-tool-shop', () => toolShopModal.open());
  scene.onBlacksmith((forge) => forge ? blacksmithModal.openForge() : blacksmithModal.open());
  scene.onAlchemy(() => {
    if (!isFeatureUnlocked('alchemy', store.state)) return;
    alchemyModal.open();
  });
  const stage = document.getElementById('stage')!;
  const owSkillBarEl = document.createElement('section');
  owSkillBarEl.id = 'ow-skill-bar';
  const fieldController = mountFieldController(scene.partyInput, store);
  const skillHud = mountPartySkillHud(owSkillBarEl, {
    toggleMode: () => {
      const encounter = scene.activeFields?.encounter;
      if (encounter) scene.setFieldsSkillMode(encounter.skillMode === 'auto' ? 'manual' : 'auto');
    },
    cast: (actorId, skillId) => isWildMap(location)
      && scene.activeFields?.encounter.skillMode === 'manual'
      && scene.queueFieldsSkill(actorId, skillId),
    follow: (index) => scene.setFollowTarget(index),
    selectLeader: fieldController.selectLeader,
  });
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
  owHud.append(owSkillBarEl, fieldController.element, owHudActions, owLootLogEl, owLootToastsEl);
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
  scene.onFieldsXp((xpByTroop) => {
    void store.commit((p) => ({
      ok: true,
      state: addTroopXpMap(p, xpByTroop).state,
    }));
  });
  let location: Location = 'home';

  function renderOverworldPartyHud(): void {
    const fe = isWildMap(location) ? scene.activeFields : undefined;
    const arena = location === 'bossraid' || location === 'guildwar' || location === 'dummytest';
    const active = fe ?? (arena ? scene.partyInput.session : undefined);
    const session = !isMapLoading() && active === scene.partyInput.session
      && (!fe || fe.mapId === location) ? active : undefined;
    fieldController.render(session);
    owHud.hidden = !isWildMap(location) && !session;
    owLootToggleBtn.hidden = !isWildMap(location);
    if (location === 'crypt' || location === 'battlearena' || location === 'duel') {
      if (fieldsDefeatDialog.open) fieldsDefeatDialog.close();
      skillHud.hide();
      skillBarToggle.hidden = true;
      return;
    }

    if (fe?.defeated && !isMapLoading()) {
      if (!fieldsDefeatDialog.open) {
        fieldsDefeatDialog.showModal();
        startFieldsRetryCountdown();
      }
    } else if (fieldsDefeatDialog.open) {
      clearFieldsRetryTimer();
      fieldsDefeatDialog.close();
    }

    if (active) {
      const enc = active.encounter;
      const heroes = enc.actors.filter((a) => !a.summon && a.team === 'hero' && a.sealOwner === undefined && a.state !== 'gone');
      if (heroes.length === 0) {
        skillHud.hide();
        skillBarToggle.hidden = true;
        return;
      }
      skillBarToggle.hidden = false;
      owSkillBarEl.hidden = skillBarCollapsed;
      skillHud.render(enc, heroes, {
        control: enc.fieldControl,
        targetMonster: session ? scene.partyInput.selectedMonster : undefined,
        followedIndex: scene.followIndex,
        respawns: location === 'guildwar' ? scene.getGuildWar()?.respawns : fe?.defeated ? undefined : fe?.heroRespawns,
      });
      return;
    }

    skillHud.hide();
    skillBarToggle.hidden = true;
  }

  function render(): void {
    const { marks, gold } = store.state;
    const cp = combatPowerBreakdown(store.state);
    const worldCp = el('world-cp');
    const buffSuffix = cp.buffDelta > 0 ? ` (+${cp.buffDelta.toLocaleString()})` : '';
    worldCp.textContent = `CP: ${cp.total.toLocaleString()}${buffSuffix}`;
    worldCp.title = `Stats: ${cp.stats.toLocaleString()} · Gear/Cards: ${cp.gearEffects.toLocaleString()} · Skills: ${cp.skills.toLocaleString()} · Rank: ${cp.adventurerRank.toLocaleString()}${cp.buffDelta > 0 ? ` · Alchemy Buff: +${cp.buffDelta.toLocaleString()}` : ''}`;
    goldText.textContent = gold.toLocaleString();
    markText.textContent = String(marks);
    wallet.hidden = location === 'crypt';
    const wildVisible = isWildMap(location);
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
  document.addEventListener('keydown', (e) => {
    if (!isWildMap(location) || !scene.activeFields || scene.activeFields.encounter.skillMode !== 'manual') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (document.activeElement as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (document.querySelector('dialog[open]')) return;
    if (skillHud.castHotkey(e.key)) e.preventDefault();
  });
  scene.onPartyTick(() => {
    if (isWildMap(location) || location === 'bossraid' || location === 'guildwar' || location === 'dummytest') renderOverworldPartyHud();
  });
  store.onChange(render);
  render();

  return (where: Location) => {
    location = where;
    showWorkers(where);
    render();
  };
}
