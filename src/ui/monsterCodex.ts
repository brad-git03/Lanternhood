// Monster Codex modal UI:
// - Displays all 17 Wild Field monsters grouped by map (Emberstead Fields, Sunscar Steppe, Mirewood Fen, Frostveil Field)
// - Keeps monsters in dark silhouette (???) until their 1-kill milestone is claimed
// - Tracks wild field kills & claimable EXP milestones (1/500/1000/5000/10000/20000 normal; 1/50/100/250/1000 boss)
// - Displays Monster Codex Level (Lv 1..20), EXP bar, and active cumulative party-wide bonus stats

import { getItemIconUrl } from '../game/assets';
import type { ProgressionStore } from '../game/save';
import {
  CODEX_LEVELS,
  CODEX_MAPS,
  CODEX_MONSTERS,
  claimAllCodexMilestones,
  claimCodexMilestone,
  countClaimableCodexMilestones,
  countClaimableCodexMilestonesForMap,
  countUnlockedCodexMonsters,
  getClaimableCodexMilestones,
  getCodexKills,
  getCodexLevelInfo,
  getCodexMilestones,
  getCodexPartyBonuses,
  isCodexMonsterUnlocked,
  type CodexMapId,
  type CodexMonsterId,
} from '../sim/monsterCodex';
import { fieldEquipDropRates, formatDropRatePct } from '../sim/equipmentDrops';
import { MONSTERS } from '../sim/monsters';
import { elementPillHtml } from './elementPill';
import './monsterCodex.css';

const idleSheets = import.meta.glob<string>('../../assets/monsters/*/*-idle-4dir.png', {
  eager: true,
  import: 'default',
  query: '?url',
});

function spriteUrlForMonster(monsterId: CodexMonsterId): string | undefined {
  const folder = monsterId === 'skeleton' ? 'crypt-skeleton' : monsterId;
  const stem = folder === 'two-headed-serpent' ? 'serpent' : folder;
  return idleSheets[`../../assets/monsters/${folder}/${stem}-idle-4dir.png`];
}

function createMonsterSpriteCanvas(
  monsterId: CodexMonsterId,
  silhouetted: boolean,
  label: string,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const anim = MONSTERS[monsterId].anim;
  const { width, height } = anim.frameSize;
  canvas.width = width;
  canvas.height = height;
  canvas.className = silhouetted ? 'mcx-sprite-canvas is-silhouette' : 'mcx-sprite-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', silhouetted ? 'Undiscovered monster silhouette' : label);

  const url = spriteUrlForMonster(monsterId);
  if (url) {
    const img = new Image();
    img.onload = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height, 0, 0, width, height);
    };
    img.src = url;
  }
  return canvas;
}

function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

export interface MonsterCodexHandle {
  dialog: HTMLDialogElement;
  open: (mapId?: CodexMapId) => void;
  refresh: () => void;
}

export function mountMonsterCodex(
  root: HTMLElement,
  store: ProgressionStore,
  opener: HTMLButtonElement,
): MonsterCodexHandle {
  const dialog = document.createElement('dialog');
  dialog.id = 'monster-codex-modal';
  dialog.className = 'monster-codex-dialog';
  dialog.setAttribute('aria-labelledby', 'monster-codex-title');
  dialog.innerHTML = `
    <header class="mcx-header">
      <div class="mcx-title-group">
        <h2 id="monster-codex-title">Monster Codex</h2>
        <span id="mcx-unlocked-pill" class="mcx-unlocked-pill">0 / 17 Unlocked</span>
      </div>
      <div class="mcx-header-actions">
        <button id="mcx-rewards-toggle" type="button" class="mcx-btn">Level Rewards</button>
        <button id="mcx-claim-all" type="button" class="mcx-btn mcx-btn-claim" disabled>Claim All</button>
        <button id="mcx-close" type="button" class="mcx-btn mcx-btn-close" aria-label="Close Monster Codex">Close</button>
      </div>
    </header>
    <section class="mcx-level-bar" aria-label="Monster Codex Level">
      <div class="mcx-level-left">
        <div class="mcx-level-badge">
          <span>Codex</span>
          <strong id="mcx-level-num">Lv. 1</strong>
        </div>
        <div class="mcx-xp-wrap">
          <div class="mcx-xp-head">
            <span id="mcx-xp-label">0 / 150 EXP</span>
            <span id="mcx-next-reward">Next: +25 HP</span>
          </div>
          <div class="mcx-xp-track">
            <div id="mcx-xp-fill" class="mcx-xp-fill" style="width: 0%"></div>
          </div>
        </div>
      </div>
      <div class="mcx-bonuses-wrap">
        <span class="mcx-bonuses-label">Active Party Bonuses</span>
        <div id="mcx-bonus-chips" class="mcx-bonus-chips"></div>
      </div>
    </section>
    <section id="mcx-rewards-drawer" class="mcx-rewards-drawer" hidden>
      <div id="mcx-rewards-grid" class="mcx-rewards-grid"></div>
    </section>
    <nav id="mcx-map-tabs" class="mcx-map-tabs" aria-label="Wild field maps"></nav>
    <div class="mcx-body">
      <div id="mcx-grid-pane" class="mcx-grid-pane" role="list"></div>
      <div id="mcx-detail-pane" class="mcx-detail-pane"></div>
    </div>
    <p id="mcx-status" class="mcx-status-bar" role="status"></p>
  `;
  root.append(dialog);

  const unlockedPill = dialog.querySelector<HTMLElement>('#mcx-unlocked-pill')!;
  const rewardsToggle = dialog.querySelector<HTMLButtonElement>('#mcx-rewards-toggle')!;
  const claimAllBtn = dialog.querySelector<HTMLButtonElement>('#mcx-claim-all')!;
  const closeBtn = dialog.querySelector<HTMLButtonElement>('#mcx-close')!;
  const levelNum = dialog.querySelector<HTMLElement>('#mcx-level-num')!;
  const xpLabel = dialog.querySelector<HTMLElement>('#mcx-xp-label')!;
  const nextRewardEl = dialog.querySelector<HTMLElement>('#mcx-next-reward')!;
  const xpFill = dialog.querySelector<HTMLElement>('#mcx-xp-fill')!;
  const bonusChips = dialog.querySelector<HTMLElement>('#mcx-bonus-chips')!;
  const rewardsDrawer = dialog.querySelector<HTMLElement>('#mcx-rewards-drawer')!;
  const rewardsGrid = dialog.querySelector<HTMLElement>('#mcx-rewards-grid')!;
  const mapTabs = dialog.querySelector<HTMLElement>('#mcx-map-tabs')!;
  const gridPane = dialog.querySelector<HTMLElement>('#mcx-grid-pane')!;
  const detailPane = dialog.querySelector<HTMLElement>('#mcx-detail-pane')!;
  const statusEl = dialog.querySelector<HTMLElement>('#mcx-status')!;

  let activeMap: CodexMapId = 'fields';
  let selectedMonster: CodexMonsterId = 'earthlime';
  let showRewards = false;
  let saving = false;

  function setStatus(text: string): void {
    statusEl.textContent = text;
  }

  function render(): void {
    const codex = store.state.monsterCodex;
    const totalUnlocked = countUnlockedCodexMonsters(codex);
    unlockedPill.textContent = `${totalUnlocked} / ${CODEX_MONSTERS.length} Unlocked`;

    const totalClaimable = countClaimableCodexMilestones(codex);
    claimAllBtn.disabled = saving || totalClaimable === 0;
    claimAllBtn.textContent = totalClaimable > 0 ? `Claim All (${totalClaimable})` : 'Claim All';

    // Level & EXP header
    const lv = getCodexLevelInfo(codex.xp);
    levelNum.textContent = lv.isMax ? `Lv. ${lv.level} MAX` : `Lv. ${lv.level}`;
    if (lv.isMax) {
      xpLabel.textContent = `${formatNumber(lv.xp)} EXP (Max Level)`;
      nextRewardEl.textContent = 'All bonuses unlocked';
    } else {
      xpLabel.textContent = `${formatNumber(lv.expIntoLevel)} / ${formatNumber(lv.expNeededForNext)} EXP`;
      const nextDef = CODEX_LEVELS.find((d) => d.level === lv.level + 1);
      nextRewardEl.textContent = nextDef ? `Lv. ${nextDef.level}: ${nextDef.label}` : '';
    }
    xpFill.style.width = `${lv.progressPct}%`;

    // Active Party Bonuses chips
    const bonuses = getCodexPartyBonuses(codex);
    const chips: string[] = [];
    if (bonuses.maxHp > 0) chips.push(`+${bonuses.maxHp} HP`);
    if (bonuses.damage > 0) chips.push(`+${bonuses.damage} ATK`);
    if (bonuses.magicAttack > 0) chips.push(`+${bonuses.magicAttack} MATK`);
    if (bonuses.def > 0) chips.push(`+${bonuses.def} DEF`);
    if (bonuses.mdef > 0) chips.push(`+${bonuses.mdef} MDEF`);
    if (bonuses.critChancePct > 0) chips.push(`+${bonuses.critChancePct}% CRIT`);

    bonusChips.innerHTML = chips.length
      ? chips.map((c) => `<span class="mcx-bonus-chip">${c}</span>`).join('')
      : `<span class="mcx-bonus-chip is-empty">Reach Lv. 2 for +25 HP to all party</span>`;

    // Level Rewards Drawer
    rewardsDrawer.hidden = !showRewards;
    rewardsToggle.textContent = showRewards ? 'Hide Rewards' : 'Level Rewards';
    if (showRewards) {
      rewardsGrid.innerHTML = CODEX_LEVELS.filter((d) => d.level >= 2)
        .map((d) => {
          const reached = lv.level >= d.level;
          const isNext = lv.level + 1 === d.level;
          const cls = reached ? 'is-reached' : isNext ? 'is-next' : '';
          return `
            <div class="mcx-reward-row ${cls}">
              <div>
                <span class="mcx-reward-lv">Lv. ${d.level}</span>
                <span class="mcx-reward-xp">${formatNumber(d.requiredXp)} EXP</span>
              </div>
              <span>${reached ? '✓ ' : ''}${d.label}</span>
            </div>`;
        })
        .join('');
    }

    // Map Tabs
    mapTabs.replaceChildren();
    for (const map of CODEX_MAPS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = map.id === activeMap ? 'mcx-map-tab is-active' : 'mcx-map-tab';
      btn.dataset.codexMap = map.id;
      const unlockedInMap = countUnlockedCodexMonsters(codex, map.id);
      const claimableInMap = countClaimableCodexMilestonesForMap(codex, map.id);
      btn.innerHTML = `
        <span>${map.name}</span>
        <span class="mcx-tab-count">${unlockedInMap}/${map.monsters.length}</span>
        ${claimableInMap > 0 ? `<span class="mcx-tab-dot">${claimableInMap}</span>` : ''}
      `;
      btn.onclick = () => {
        activeMap = map.id;
        if (!map.monsters.includes(selectedMonster)) {
          selectedMonster = map.monsters[0];
        }
        render();
      };
      mapTabs.append(btn);
    }

    // Monster Grid for active map
    const mapDef = CODEX_MAPS.find((m) => m.id === activeMap) ?? CODEX_MAPS[0];
    if (!mapDef.monsters.includes(selectedMonster)) {
      selectedMonster = mapDef.monsters[0];
    }

    gridPane.replaceChildren();
    for (const monsterId of mapDef.monsters) {
      const def = MONSTERS[monsterId];
      const unlocked = isCodexMonsterUnlocked(codex, monsterId);
      const kills = getCodexKills(codex, monsterId);
      const claimable = getClaimableCodexMilestones(codex, monsterId);

      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = [
        'mcx-monster-tile',
        monsterId === selectedMonster ? 'is-selected' : '',
        def.isBoss ? 'is-boss' : '',
      ]
        .filter(Boolean)
        .join(' ');
      tile.dataset.codexMonster = monsterId;

      if (def.isBoss) {
        const tag = document.createElement('span');
        tag.className = 'mcx-boss-tag';
        tag.textContent = 'BOSS';
        tile.append(tag);
      }
      if (claimable.length > 0) {
        const pip = document.createElement('span');
        pip.className = 'mcx-claim-pip';
        pip.textContent = `+${claimable.length}`;
        tile.append(pip);
      }

      const spriteBox = document.createElement('div');
      spriteBox.className = 'mcx-sprite-box';
      spriteBox.append(createMonsterSpriteCanvas(monsterId, !unlocked, def.name));
      tile.append(spriteBox);

      const nameEl = document.createElement('span');
      nameEl.className = unlocked ? 'mcx-tile-name' : 'mcx-tile-name is-locked';
      nameEl.textContent = unlocked ? def.name : '???';
      tile.append(nameEl);

      const killsEl = document.createElement('span');
      killsEl.className = 'mcx-tile-kills';
      killsEl.textContent = `${formatNumber(kills)} kills`;
      tile.append(killsEl);

      tile.onclick = () => {
        selectedMonster = monsterId;
        render();
      };
      gridPane.append(tile);
    }

    // Selected Monster Detail Pane
    renderDetail(selectedMonster, mapDef.name, mapDef.id);
  }

  function renderDetail(monsterId: CodexMonsterId, mapName: string, mapId: CodexMapId): void {
    const codex = store.state.monsterCodex;
    const def = MONSTERS[monsterId];
    const unlocked = isCodexMonsterUnlocked(codex, monsterId);
    const kills = getCodexKills(codex, monsterId);
    const claimed = codex.claimedMilestones[monsterId] ?? [];
    const milestones = getCodexMilestones(monsterId);

    detailPane.replaceChildren();

    // Hero card
    const hero = document.createElement('div');
    hero.className = 'mcx-detail-hero';
    const spriteWrap = document.createElement('div');
    spriteWrap.className = 'mcx-detail-sprite-wrap';
    spriteWrap.append(createMonsterSpriteCanvas(monsterId, !unlocked, def.name));

    const meta = document.createElement('div');
    meta.className = 'mcx-detail-meta';
    const elementHtml = unlocked
      ? elementPillHtml(def.base.element ?? 'neutral')
      : '<span class="element-pill is-neutral">???</span>';
    meta.innerHTML = `
      <div class="mcx-detail-title-row">
        <h3>${unlocked ? def.name : '???'}</h3>
        ${def.isBoss ? '<span class="mcx-boss-tag" style="position:static">BOSS</span>' : ''}
      </div>
      <div class="mcx-detail-sub">
        <span>${mapName}</span>
        ${elementHtml}
      </div>
      <div class="mcx-kill-total">Wild Field Kills: <strong>${formatNumber(kills)}</strong></div>
    `;
    hero.append(spriteWrap, meta);
    detailPane.append(hero);

    // Milestones section
    const msSection = document.createElement('section');
    msSection.innerHTML = `<h4 class="mcx-section-title">Kill Milestones (Monster Codex EXP)</h4>`;
    const msList = document.createElement('div');
    msList.className = 'mcx-milestones-list';

    for (const m of milestones) {
      const isClaimed = claimed.includes(m.kills);
      const isClaimable = !isClaimed && kills >= m.kills;
      const pct = Math.min(100, Math.floor((Math.min(kills, m.kills) / m.kills) * 100));

      const row = document.createElement('div');
      row.className = [
        'mcx-milestone-row',
        isClaimed ? 'is-claimed' : '',
        isClaimable ? 'is-claimable' : '',
      ]
        .filter(Boolean)
        .join(' ');

      const goalLabel = m.kills === 1 ? '1 Kill · Unlock Entry' : `${formatNumber(m.kills)} Kills`;
      const info = document.createElement('div');
      info.className = 'mcx-milestone-info';
      info.innerHTML = `
        <div class="mcx-milestone-goal">
          <span>${goalLabel}</span>
          <span class="mcx-milestone-progress-text">${formatNumber(Math.min(kills, m.kills))} / ${formatNumber(m.kills)}</span>
        </div>
        <div class="mcx-mini-bar"><div class="mcx-mini-fill" style="width:${pct}%"></div></div>
      `;

      const expBadge = document.createElement('span');
      expBadge.className = 'mcx-exp-badge';
      expBadge.textContent = `+${formatNumber(m.exp)} EXP`;

      let actionEl: HTMLElement;
      if (isClaimed) {
        actionEl = document.createElement('span');
        actionEl.className = 'mcx-claimed-tag';
        actionEl.textContent = 'Claimed ✓';
      } else if (isClaimable) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mcx-btn mcx-btn-claim';
        btn.dataset.codexClaim = `${monsterId}:${m.kills}`;
        btn.textContent = m.kills === 1 ? 'Unlock & Claim' : 'Claim';
        btn.disabled = saving;
        btn.onclick = () => void handleClaim(monsterId, m.kills, m.exp);
        actionEl = btn;
      } else {
        actionEl = document.createElement('span');
        actionEl.className = 'mcx-locked-tag';
        actionEl.textContent = 'Locked';
      }

      row.append(info, expBadge, actionEl);
      msList.append(row);
    }

    msSection.append(msList);
    detailPane.append(msSection);

    // Base Stats & Drop Table (locked behind 1-kill claim)
    const intelSection = document.createElement('section');
    intelSection.innerHTML = `<h4 class="mcx-section-title">Monster Intel &amp; Drops</h4>`;

    if (!unlocked) {
      const lockMsg = document.createElement('div');
      lockMsg.className = 'mcx-locked-callout';
      lockMsg.textContent =
        kills >= 1
          ? 'Click "Unlock & Claim" on the 1-kill milestone above to reveal this monster’s stats and drop table.'
          : 'Defeat this monster in the Wild Fields and claim its 1-kill milestone to reveal its stats and drop table.';
      intelSection.append(lockMsg);
    } else {
      const statsGrid = document.createElement('div');
      statsGrid.className = 'mcx-stats-grid';
      const statItems: Array<[string, string]> = [
        ['HP', formatNumber(def.base.maxHp)],
        ['ATK', formatNumber(def.base.damage)],
        ['DEF', formatNumber(def.base.def ?? 0)],
        ['MDEF', formatNumber(def.base.mdef ?? 0)],
        ['Range', `${def.base.range}`],
        ['Move', `${def.base.moveSpeed}`],
      ];
      statsGrid.innerHTML = statItems
        .map(([k, v]) => `<div class="mcx-stat-card"><span>${k}</span><strong>${v}</strong></div>`)
        .join('');
      intelSection.append(statsGrid);

      if (def.drops.length > 0) {
        const dropTitle = document.createElement('h4');
        dropTitle.className = 'mcx-section-title';
        dropTitle.style.marginTop = '12px';
        dropTitle.textContent = 'Known Drops';
        intelSection.append(dropTitle);

        const dropsList = document.createElement('div');
        dropsList.className = 'mcx-drops-list';
        for (const d of def.drops) {
          const chip = document.createElement('span');
          chip.className = `mcx-drop-chip is-${d.rarity}`;
          const iconUrl = getItemIconUrl(d.itemId);
          const rateLabel = formatDropRatePct(d.dropRate);
          chip.innerHTML = `
            <img src="${iconUrl}" alt="" width="18" height="18">
            <span>${d.name}</span>
            <span class="mcx-drop-rate">${rateLabel}</span>
          `;
          dropsList.append(chip);
        }
        intelSection.append(dropsList);
      }

      const eqRates = fieldEquipDropRates(mapId, 4, def.isBoss, 1);
      if (eqRates.common > 0) {
        const eqTitle = document.createElement('h4');
        eqTitle.className = 'mcx-section-title';
        eqTitle.style.marginTop = '12px';
        eqTitle.textContent = 'Field Equipment Drops (All Classes)';
        intelSection.append(eqTitle);

        const eqList = document.createElement('div');
        eqList.className = 'mcx-drops-list';
        const rows: Array<{ label: string; rarity: string; rate: number }> = [
          { label: 'Common Gear (Stg 01–05)', rarity: 'common', rate: eqRates.common },
          { label: 'Rare Gear (Stg 01–05)', rarity: 'rare', rate: eqRates.rare },
          { label: 'Legendary Gear (Stg 04–05)', rarity: 'epic', rate: eqRates.legendary },
        ];
        for (const row of rows) {
          const chip = document.createElement('span');
          chip.className = `mcx-drop-chip is-${row.rarity}`;
          chip.innerHTML = `
            <span>${row.label}</span>
            <span class="mcx-drop-rate">${formatDropRatePct(row.rate)}</span>
          `;
          eqList.append(chip);
        }
        intelSection.append(eqList);
      }
    }
    detailPane.append(intelSection);
  }

  async function handleClaim(monsterId: CodexMonsterId, milestoneKills: number, exp: number): Promise<void> {
    if (saving) return;
    saving = true;
    const prevLevel = getCodexLevelInfo(store.state.monsterCodex.xp).level;
    render();
    try {
      const res = await store.commit((p) => claimCodexMilestone(p, monsterId, milestoneKills));
      if (!res.ok) {
        setStatus(res.reason);
        return;
      }
      const nextLevel = getCodexLevelInfo(res.state.monsterCodex.xp).level;
      const unlockedText = milestoneKills === 1 ? `Unlocked ${MONSTERS[monsterId].name}! ` : '';
      const levelUpText = nextLevel > prevLevel ? ` Monster Codex reached Level ${nextLevel}!` : '';
      setStatus(`${unlockedText}+${formatNumber(exp)} Codex EXP.${levelUpText}`);
    } finally {
      saving = false;
      render();
    }
  }

  async function handleClaimAll(): Promise<void> {
    if (saving) return;
    saving = true;
    const prevXp = store.state.monsterCodex.xp;
    const prevLevel = getCodexLevelInfo(prevXp).level;
    render();
    try {
      const res = await store.commit((p) => claimAllCodexMilestones(p));
      if (!res.ok) {
        setStatus(res.reason);
        return;
      }
      const gained = res.state.monsterCodex.xp - prevXp;
      const nextLevel = getCodexLevelInfo(res.state.monsterCodex.xp).level;
      const levelUpText = nextLevel > prevLevel ? ` Monster Codex reached Level ${nextLevel}!` : '';
      setStatus(`Claimed all milestones for +${formatNumber(gained)} Codex EXP.${levelUpText}`);
    } finally {
      saving = false;
      render();
    }
  }

  rewardsToggle.addEventListener('click', () => {
    showRewards = !showRewards;
    render();
  });

  claimAllBtn.addEventListener('click', () => {
    void handleClaimAll();
  });

  closeBtn.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    opener.focus();
  });

  function open(mapId?: CodexMapId): void {
    if (mapId) {
      activeMap = mapId;
    }
    setStatus('');
    render();
    if (!dialog.open) dialog.showModal();
  }

  opener.addEventListener('click', () => open());

  return {
    dialog,
    open,
    refresh: () => {
      if (dialog.open) render();
    },
  };
}
