import { GRAVE_MARK_URL, getItemIconUrl } from '../game/assets';
import type { OverworldScene } from '../game/OverworldScene';
import type { ProgressionStore } from '../game/save';
import { RIVAL_GUILDS, type GuildWarState } from '../sim/guildWar';
import { rankByDamage, rankByKills, type GuildWarBattleStats } from '../sim/guildWarStats';
import { claimGuildWarReward } from '../sim/progression';
import { ROSTER } from '../sim/troops';
import type { Location } from './overworld';

export interface GuildWarUiHandle {
  openSelector: () => void;
  setActive: (active: boolean) => void;
}

function formatTimer(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function mountGuildWarUi(
  appRoot: HTMLElement,
  world: OverworldScene,
  store: ProgressionStore,
  onTravel: (loc: Location) => void,
  onEnterGuildWar: (tier: number) => void,
): GuildWarUiHandle {
  // 1. Dual Guild HP HUD
  const hud = document.createElement('section');
  hud.id = 'guild-war-hud';
  hud.className = 'guild-war-hud';
  hud.hidden = true;
  hud.innerHTML = `
    <div class="gw-hud-row">
      <div class="gw-guild-col gw-player-col">
        <div class="gw-guild-label">
          <strong id="gw-player-name">Your Guild</strong>
          <span id="gw-player-hp-text">1000 / 1000</span>
        </div>
        <div class="gw-bar-track"><div class="gw-bar-fill gw-player-fill" id="gw-player-fill"></div></div>
      </div>

      <div class="gw-center-col">
        <div class="gw-timer" id="gw-timer">3:00</div>
        <div class="gw-crystal-badge" id="gw-crystal-owner">Crystal: Neutral</div>
        <div class="gw-seal-track" title="Crystal Seal HP">
          <div class="gw-seal-fill" id="gw-seal-fill"></div>
        </div>
      </div>

      <div class="gw-guild-col gw-enemy-col">
        <div class="gw-guild-label">
          <strong id="gw-enemy-name">Rival Guild</strong>
          <span id="gw-enemy-hp-text">1000 / 1000</span>
        </div>
        <div class="gw-bar-track"><div class="gw-bar-fill gw-enemy-fill" id="gw-enemy-fill"></div></div>
      </div>
    </div>
    <div class="gw-hud-hint" id="gw-hud-hint">Click/tap the war map to rally your party, or let them auto-march to the crystal.</div>
  `;
  appRoot.append(hud);

  // 1b. Battle log card (lower right): damage ranking and K/D/A for the player's troops
  const log = document.createElement('section');
  log.id = 'guild-war-log';
  log.className = 'gw-log';
  log.hidden = true;
  log.setAttribute('aria-label', 'Guild War battle log');
  log.innerHTML = `
    <div class="gw-log-head">
      <div class="gw-log-tabs" role="tablist" aria-label="Battle log views">
        <button type="button" role="tab" id="gw-log-tab-dmg" aria-controls="gw-log-dmg" aria-selected="true">Battle Logs</button>
        <button type="button" role="tab" id="gw-log-tab-kda" aria-controls="gw-log-kda" aria-selected="false" tabindex="-1">K/D/A</button>
      </div>
      <button type="button" class="gw-log-toggle" aria-expanded="true" aria-controls="gw-log-body" title="Collapse battle log">–</button>
    </div>
    <div class="gw-log-body" id="gw-log-body">
      <ol class="gw-log-dmg" id="gw-log-dmg" role="tabpanel" aria-labelledby="gw-log-tab-dmg"></ol>
      <ul class="gw-log-kda" id="gw-log-kda" role="tabpanel" aria-labelledby="gw-log-tab-kda" hidden></ul>
    </div>
  `;
  appRoot.append(log);
  const logTabs = [...log.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const dmgList = log.querySelector('#gw-log-dmg') as HTMLOListElement;
  const kdaList = log.querySelector('#gw-log-kda') as HTMLUListElement;
  const logToggle = log.querySelector('.gw-log-toggle') as HTMLButtonElement;
  const logBody = log.querySelector('#gw-log-body') as HTMLElement;
  const dmgRows = new Map<string, { li: HTMLLIElement; fill: HTMLElement; value: HTMLElement }>();
  const kdaRows = new Map<string, HTMLElement>();
  let logStats: GuildWarBattleStats | undefined;
  let logSignature = '';

  const selectLogTab = (tab: HTMLButtonElement, focus = false) => {
    for (const t of logTabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      (log.querySelector(`#${t.getAttribute('aria-controls')}`) as HTMLElement).hidden = !on;
    }
    if (focus) tab.focus();
  };
  logTabs.forEach((tab, i) => {
    tab.addEventListener('click', () => selectLogTab(tab));
    tab.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      selectLogTab(logTabs[(i + (e.key === 'ArrowRight' ? 1 : logTabs.length - 1)) % logTabs.length], true);
    });
  });
  const setLogCollapsed = (collapsed: boolean) => {
    logBody.hidden = collapsed;
    log.classList.toggle('is-collapsed', collapsed);
    logToggle.setAttribute('aria-expanded', String(!collapsed));
    logToggle.textContent = collapsed ? '+' : '–';
    logToggle.title = collapsed ? 'Expand battle log' : 'Collapse battle log';
  };
  logToggle.addEventListener('click', () => setLogCollapsed(!logBody.hidden));
  // Start collapsed on narrow screens so the card never covers the battlefield.
  setLogCollapsed(window.matchMedia('(max-width: 520px)').matches);

  function buildLogRows(stats: GuildWarBattleStats) {
    dmgList.innerHTML = '';
    kdaList.innerHTML = '';
    dmgRows.clear();
    kdaRows.clear();
    for (const t of stats.troops) {
      const li = document.createElement('li');
      li.className = 'gw-log-row';
      li.innerHTML = `
        <div class="gw-log-label"><span class="gw-log-name"></span><span class="gw-log-value"></span></div>
        <div class="gw-log-track"><div class="gw-log-fill"></div></div>
      `;
      li.querySelector('.gw-log-name')!.textContent = t.name;
      dmgRows.set(t.id, {
        li,
        fill: li.querySelector('.gw-log-fill') as HTMLElement,
        value: li.querySelector('.gw-log-value') as HTMLElement,
      });
      const k = document.createElement('li');
      k.className = 'gw-kda-row';
      kdaList.append(k);
      kdaRows.set(t.id, k);
    }
  }

  function syncLog(war: GuildWarState | undefined) {
    const stats = world.getGuildWarStats();
    if (!active || !war || !stats) {
      log.hidden = true;
      return;
    }
    log.hidden = false;
    if (stats !== logStats) {
      logStats = stats;
      logSignature = '';
      buildLogRows(stats);
    }
    const sig = stats.troops.map((t) => `${t.damage}/${t.kills}/${t.deaths}/${t.assists}`).join(',');
    if (sig === logSignature) return;
    logSignature = sig;
    const ranked = rankByDamage(stats);
    const top = Math.max(1, ranked[0]?.damage ?? 0);
    ranked.forEach((t, i) => {
      const row = dmgRows.get(t.id)!;
      row.fill.style.width = `${(t.damage / top) * 100}%`;
      row.value.textContent = t.damage.toLocaleString();
      row.li.classList.toggle('is-top', i === 0 && t.damage > 0);
      if (dmgList.children[i] !== row.li) dmgList.insertBefore(row.li, dmgList.children[i] ?? null);
    });
    rankByKills(stats).forEach((t, i) => {
      const row = kdaRows.get(t.id)!;
      row.classList.toggle('is-top', i === 0 && t.kills > 0);
      if (kdaList.children[i] !== row) kdaList.insertBefore(row, kdaList.children[i] ?? null);
    });
    for (const t of stats.troops) {
      kdaRows.get(t.id)!.innerHTML = `<span class="gw-log-name"></span><span class="gw-kda-nums">` +
        `<b class="k">${t.kills}</b> / <b class="d">${t.deaths}</b> / <b class="a">${t.assists}</b></span>`;
      kdaRows.get(t.id)!.querySelector('.gw-log-name')!.textContent = `${t.name} —`;
      kdaRows.get(t.id)!.setAttribute('aria-label', `${t.name}: ${t.kills} kills, ${t.deaths} deaths, ${t.assists} assists`);
    }
  }

  // 2. Rival Guild Tier Selector Modal
  const selector = document.createElement('dialog');
  selector.id = 'guild-war-modal';
  selector.className = 'guild-war-modal';
  selector.setAttribute('aria-labelledby', 'gw-modal-title');
  selector.innerHTML = `
    <header class="gw-modal-header">
      <div>
        <h2 id="gw-modal-title">Guild War</h2>
        <p class="gw-modal-sub">Deploy your active party, claim the Crystal Citadel, and drain the rival Guild HP before 0:00.</p>
      </div>
      <div class="gw-rank-pill" id="gw-rank-pill">Rank 1 · 0 Trophies</div>
      <button type="button" id="gw-modal-close">Close</button>
    </header>
    <div class="gw-party-strip" id="gw-party-strip"></div>
    <div class="gw-tier-grid" id="gw-tier-grid"></div>
  `;
  appRoot.append(selector);

  // 3. Result Dialog
  const result = document.createElement('dialog');
  result.id = 'guild-war-result';
  result.className = 'guild-war-result';
  result.innerHTML = `
    <div class="gw-result-body">
      <h2 id="gw-result-title">Victory!</h2>
      <p id="gw-result-summary"></p>
      <div class="gw-result-rewards" id="gw-result-rewards"></div>
      <div class="gw-result-actions">
        <button type="button" id="gw-result-retry" class="highlight">Fight Again</button>
        <button type="button" id="gw-result-town">Return to Town</button>
      </div>
    </div>
  `;
  appRoot.append(result);

  const playerNameEl = hud.querySelector('#gw-player-name')!;
  const playerHpEl = hud.querySelector('#gw-player-hp-text')!;
  const playerFillEl = hud.querySelector('#gw-player-fill') as HTMLElement;
  const enemyNameEl = hud.querySelector('#gw-enemy-name')!;
  const enemyHpEl = hud.querySelector('#gw-enemy-hp-text')!;
  const enemyFillEl = hud.querySelector('#gw-enemy-fill') as HTMLElement;
  const timerEl = hud.querySelector('#gw-timer')!;
  const crystalOwnerEl = hud.querySelector('#gw-crystal-owner')!;
  const sealFillEl = hud.querySelector('#gw-seal-fill') as HTMLElement;

  const rankPill = selector.querySelector('#gw-rank-pill')!;
  const partyStrip = selector.querySelector('#gw-party-strip')!;
  const tierGrid = selector.querySelector('#gw-tier-grid')!;

  const resultTitle = result.querySelector('#gw-result-title')!;
  const resultSummary = result.querySelector('#gw-result-summary')!;
  const resultRewards = result.querySelector('#gw-result-rewards')!;

  let active = false;
  let lastTier = 1;

  function renderSelector() {
    const p = store.state;
    rankPill.textContent = `Rank ${p.guildWarRank} · ${p.guildWarTrophies} Trophies`;

    const names = p.activeParty
      .map((id) => ROSTER.find((t) => t.id === id)?.name ?? id)
      .join(' · ');
    partyStrip.innerHTML = `<strong>Active Party:</strong> <span>${names || 'Default Squad'}</span>`;

    tierGrid.innerHTML = '';
    for (const guild of RIVAL_GUILDS) {
      const unlocked = p.guildWarRank >= guild.unlockRank;
      const cleared = p.guildWarRank > guild.tier;
      const card = document.createElement('div');
      card.className = `gw-tier-card ${unlocked ? '' : 'is-locked'}`;
      card.innerHTML = `
        <div class="gw-tier-head">
          <span class="gw-tier-badge">Tier ${guild.tier}</span>
          <span class="gw-tier-status">${!unlocked ? 'Locked' : cleared ? 'Cleared' : 'Available'}</span>
        </div>
        <h3>${guild.name}</h3>
        <p class="gw-tier-sub">${guild.title} · Rec. CP ${guild.recommendedCp}</p>
        <div class="gw-tier-rewards">
          <span><img src="${GRAVE_MARK_URL}" width="14" height="14" alt=""> +${guild.rewards.marks}</span>
          <span>+${guild.rewards.cyanCrystals} Cyan · +${guild.rewards.purpleCrystals} Purple</span>
          <span>+${guild.rewards.trophies} Trophies</span>
        </div>
        <button type="button" class="gw-deploy-btn ${unlocked ? 'highlight' : ''}" ${unlocked ? '' : 'disabled'}>
          ${unlocked ? 'Deploy to War Map' : `Requires Rank ${guild.unlockRank}`}
        </button>
      `;
      card.querySelector('.gw-deploy-btn')?.addEventListener('click', () => {
        if (!unlocked) return;
        lastTier = guild.tier;
        selector.close();
        onEnterGuildWar(guild.tier);
      });
      tierGrid.append(card);
    }
  }

  function syncHud(war: GuildWarState | undefined) {
    if (!active || !war) {
      hud.hidden = true;
      return;
    }
    hud.hidden = false;
    playerNameEl.textContent = store.state.playerName || 'Your Guild';
    playerHpEl.textContent = `${Math.ceil(war.playerGuildHp)} / ${war.maxPlayerGuildHp}`;
    playerFillEl.style.width = `${Math.max(0, Math.min(100, (war.playerGuildHp / war.maxPlayerGuildHp) * 100))}%`;

    enemyNameEl.textContent = war.rival.name;
    enemyHpEl.textContent = `${Math.ceil(war.enemyGuildHp)} / ${war.maxEnemyGuildHp}`;
    enemyFillEl.style.width = `${Math.max(0, Math.min(100, (war.enemyGuildHp / war.maxEnemyGuildHp) * 100))}%`;

    timerEl.textContent = formatTimer(war.remainingMs);
    crystalOwnerEl.textContent =
      war.crystal.owner === 'player'
        ? 'Crystal: Your Guild'
        : war.crystal.owner === 'enemy'
          ? `Crystal: ${war.rival.name}`
          : 'Crystal: Neutral';
    crystalOwnerEl.className = `gw-crystal-badge is-${war.crystal.owner}`;
    sealFillEl.style.width = `${Math.max(0, Math.min(100, (war.crystal.sealHp / war.crystal.maxSealHp) * 100))}%`;
  }

  world.onGuildWarTick((war) => {
    syncHud(war);
    syncLog(war);
  });

  world.onGuildWarEnd((war) => {
    const won = war.winner === 'player';
    resultTitle.textContent = won ? 'Guild War Victory!' : 'Guild War Defeat';
    resultSummary.textContent = `Final Guild HP — ${store.state.playerName || 'Your Guild'}: ${Math.ceil(war.playerGuildHp)} vs ${war.rival.name}: ${Math.ceil(war.enemyGuildHp)}`;

    if (won) {
      const r = war.rival.rewards;
      void store.commit((p) =>
        claimGuildWarReward(p, {
          warId: war.warId,
          tier: war.tier,
          marks: r.marks,
          cyanCrystals: r.cyanCrystals,
          purpleCrystals: r.purpleCrystals,
          items: r.items,
          trophies: r.trophies,
        }),
      );
      const itemBadges = r.items
        .map((id) => `<span class="gw-reward-chip"><img src="${getItemIconUrl(id)}" width="16" height="16" alt=""> ${id}</span>`)
        .join('');
      resultRewards.innerHTML = `
        <span class="gw-reward-chip"><img src="${GRAVE_MARK_URL}" width="16" height="16" alt=""> +${r.marks} Grave Marks</span>
        <span class="gw-reward-chip">+${r.cyanCrystals} Cyan · +${r.purpleCrystals} Purple</span>
        <span class="gw-reward-chip">+${r.trophies} Trophies</span>
        ${itemBadges}
      `;
    } else {
      resultRewards.innerHTML = '<span class="gw-reward-chip">No rewards on defeat. Regroup and try again!</span>';
    }

    if (!result.open) result.showModal();
  });

  selector.querySelector('#gw-modal-close')?.addEventListener('click', () => selector.close());
  result.querySelector('#gw-result-retry')?.addEventListener('click', () => {
    result.close();
    onEnterGuildWar(lastTier);
  });
  result.querySelector('#gw-result-town')?.addEventListener('click', () => {
    result.close();
    onTravel('town');
  });

  return {
    openSelector: () => {
      renderSelector();
      if (!selector.open) selector.showModal();
    },
    setActive: (next: boolean) => {
      active = next;
      if (!active) {
        hud.hidden = true;
        log.hidden = true;
        if (result.open) result.close();
      } else {
        syncHud(world.getGuildWar());
        syncLog(world.getGuildWar());
      }
    },
  };
}
