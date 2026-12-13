import { ATTACK_ICONS, getItemIconUrl, GRAVE_MARK_URL } from '../game/assets';
import type { OverworldScene } from '../game/OverworldScene';
import type { ProgressionStore } from '../game/save';
import {
  buildBossRaidReward,
  collectAllBossRaidDrops,
  RAID_BOSSES,
  type BossRaidState,
  type RaidBossId,
} from '../sim/bossRaid';
import { claimBossRaidReward } from '../sim/progression';
import { collectMonsterCards, diffBestiaryProgress, recordMonsterKills } from '../sim/monsterAlbum';
import { BOSS_RAID_CARD_DROP_CHANCE, getMonsterCard, type MonsterCardId } from '../sim/monsterCards';
import { nextRandom, seedFromString } from '../sim/rng';
import { ROSTER } from '../sim/troops';
import type { Location } from './overworld';

export interface BossRaidUiHandle {
  openSelector: () => void;
  setActive: (active: boolean) => void;
}

export function mountBossRaidUi(
  appRoot: HTMLElement,
  world: OverworldScene,
  store: ProgressionStore,
  onTravel: (loc: Location) => void,
  onEnterBossArena: (bossId: RaidBossId) => void,
  onAlbumEvents?: (evt: {
    newlyDiscovered: MonsterCardId[];
    newlyReachedMilestones: Array<{ monsterId: MonsterCardId; kills: number }>;
    cards: Array<{ id: MonsterCardId; isNew: boolean }>;
  }) => void,
): BossRaidUiHandle {
  // 1. Top Boss HP Bar HUD
  const hud = document.createElement('section');
  hud.id = 'boss-raid-hud';
  hud.className = 'boss-raid-hud';
  hud.hidden = true;
  hud.innerHTML = `
    <div class="boss-raid-hud-head">
      <div class="boss-raid-title-group">
        <strong id="br-boss-name">Boss</strong>
        <span class="boss-raid-phase" id="br-boss-phase">Phase 1</span>
      </div>
      <span class="boss-raid-hp-text" id="br-boss-hp">0 / 0</span>
    </div>
    <div class="boss-raid-bar-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100">
      <div class="boss-raid-bar-fill" id="br-boss-fill"></div>
    </div>
    <div class="boss-raid-sub" id="br-boss-sub"></div>
  `;
  appRoot.append(hud);

  // 2. Pre-Fight Troop Setup Bar
  const prep = document.createElement('section');
  prep.id = 'boss-raid-prep';
  prep.className = 'boss-raid-prep';
  prep.hidden = true;
  prep.innerHTML = `
    <div class="boss-raid-prep-head">
      <strong>Raid Squad Setup</strong>
      <span class="boss-raid-prep-hint">Click two slots to swap positions · Toggle members below</span>
    </div>
    <div class="boss-raid-slots" id="br-slots"></div>
    <div class="boss-raid-roster" id="br-roster"></div>
    <div class="boss-raid-prep-actions">
      <button type="button" id="br-change-boss">Choose Boss</button>
      <button type="button" id="br-start-fight" class="highlight">Start Raid</button>
    </div>
  `;
  appRoot.append(prep);

  // 3. Boss Selector Dialog
  const selector = document.createElement('dialog');
  selector.id = 'boss-raid-modal';
  selector.className = 'boss-raid-modal';
  selector.setAttribute('aria-labelledby', 'br-modal-title');
  selector.innerHTML = `
    <header class="br-modal-header">
      <div>
        <h2 id="br-modal-title">Boss Raid</h2>
        <p class="br-modal-sub">Select a raid boss, deploy your squad, and claim the post-kill item shower.</p>
      </div>
      <button type="button" id="br-modal-close">Close</button>
    </header>
    <div class="br-boss-grid" id="br-boss-grid"></div>
  `;
  appRoot.append(selector);

  // 4. Victory / Defeat Result Dialog
  const resultDialog = document.createElement('dialog');
  resultDialog.id = 'boss-raid-result';
  resultDialog.className = 'boss-raid-modal';
  resultDialog.setAttribute('aria-labelledby', 'br-result-title');
  resultDialog.innerHTML = `
    <header class="br-modal-header">
      <div>
        <h2 id="br-result-title">Raid Complete</h2>
        <p class="br-modal-sub" id="br-result-sub"></p>
      </div>
    </header>
    <div class="br-result-drops" id="br-result-drops"></div>
    <div class="br-result-actions">
      <button type="button" id="br-fight-again" class="highlight">Fight Again</button>
      <button type="button" id="br-choose-boss">Choose Boss</button>
      <button type="button" id="br-return-town">Return to Town</button>
    </div>
  `;
  appRoot.append(resultDialog);

  let active = false;
  let selectedSlotIndex: number | null = null;
  let lastPrepSig = '';
  let lastResultRunId: string | null = null;
  let lastBossId: RaidBossId = RAID_BOSSES[0].id;

  const bossNameEl = hud.querySelector<HTMLElement>('#br-boss-name')!;
  const bossPhaseEl = hud.querySelector<HTMLElement>('#br-boss-phase')!;
  const bossHpEl = hud.querySelector<HTMLElement>('#br-boss-hp')!;
  const bossFillEl = hud.querySelector<HTMLElement>('#br-boss-fill')!;
  const bossSubEl = hud.querySelector<HTMLElement>('#br-boss-sub')!;

  const slotsEl = prep.querySelector<HTMLElement>('#br-slots')!;
  const rosterEl = prep.querySelector<HTMLElement>('#br-roster')!;

  const renderBossGrid = () => {
    const grid = selector.querySelector<HTMLElement>('#br-boss-grid')!;
    grid.innerHTML = RAID_BOSSES.map((b) => `
      <article class="br-boss-card">
        <div class="br-boss-card-head">
          <strong>${b.name}</strong>
          <span class="br-biome-tag">${b.biomeLabel}</span>
        </div>
        <div class="br-boss-meta">
          <span>${b.title}</span>
          <span>HP: ${b.maxHp} · Rec. CP: ${b.recommendedCp}</span>
        </div>
        <div class="br-boss-drops-preview">
          <span>Drops: ${b.marksReward} Marks, Crystals, ${b.equipPool.length} Boss Gear Rolls</span>
        </div>
        <button type="button" class="highlight" data-enter-boss="${b.id}">Enter Arena</button>
      </article>
    `).join('');
  };

  selector.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-enter-boss]');
    if (!btn) return;
    const bossId = btn.dataset.enterBoss as RaidBossId;
    lastBossId = bossId;
    selector.close();
    onEnterBossArena(bossId);
  });

  selector.querySelector('#br-modal-close')!.addEventListener('click', () => selector.close());

  prep.querySelector('#br-change-boss')!.addEventListener('click', () => {
    renderBossGrid();
    selector.showModal();
  });

  prep.querySelector('#br-start-fight')!.addEventListener('click', () => {
    selectedSlotIndex = null;
    world.beginBossRaidFight();
  });

  slotsEl.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-slot-index]');
    if (!btn) return;
    const idx = Number(btn.dataset.slotIndex);
    if (selectedSlotIndex === null) {
      selectedSlotIndex = idx;
      lastPrepSig = '';
      syncPrep(world.getBossRaid());
    } else {
      if (selectedSlotIndex !== idx) {
        world.swapBossRaidSlots(selectedSlotIndex, idx);
      }
      selectedSlotIndex = null;
      lastPrepSig = '';
      syncPrep(world.getBossRaid());
    }
  });

  rosterEl.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-toggle-troop]');
    if (!btn) return;
    const id = btn.dataset.toggleTroop!;
    world.toggleBossRaidTroop(id);
    selectedSlotIndex = null;
    lastPrepSig = '';
    syncPrep(world.getBossRaid());
  });

  resultDialog.querySelector('#br-fight-again')!.addEventListener('click', () => {
    resultDialog.close();
    lastResultRunId = null;
    onEnterBossArena(lastBossId);
  });

  resultDialog.querySelector('#br-choose-boss')!.addEventListener('click', () => {
    resultDialog.close();
    renderBossGrid();
    selector.showModal();
  });

  resultDialog.querySelector('#br-return-town')!.addEventListener('click', () => {
    resultDialog.close();
    onTravel('town');
  });

  function syncPrep(raid: BossRaidState | undefined): void {
    const show = active && raid?.phase === 'preparing';
    prep.hidden = !show;
    if (!show || !raid) return;
    const sig = `${raid.partyOrder.join(',')}|${selectedSlotIndex ?? 'none'}`;
    if (sig === lastPrepSig) return;
    lastPrepSig = sig;

    slotsEl.innerHTML = raid.partyOrder.map((id, idx) => {
      const base = id.replace(/-\d+$/, '');
      const def = ROSTER.find((r) => r.id === base);
      const icon = ATTACK_ICONS[base]?.url ?? '';
      const isSelected = selectedSlotIndex === idx;
      return `
        <button type="button" class="br-slot-btn${isSelected ? ' is-selected' : ''}" data-slot-index="${idx}">
          ${icon ? `<img src="${icon}" width="18" height="18" alt="">` : ''}
          <span>#${idx + 1} ${def?.name ?? id}</span>
        </button>
      `;
    }).join('');

    const hired = store.state.hiredTroops;
    const activeSet = new Set(raid.partyOrder);
    rosterEl.innerHTML = ROSTER
      .filter((t) => !t.previewOnly && (t.id === 'warden' || t.id === 'wizard' || t.id === 'priest' || activeSet.has(t.id) || (hired[t.id] ?? 0) > 0))
      .map((t) => {
        const inParty = activeSet.has(t.id);
        return `
          <button type="button" class="br-roster-btn${inParty ? ' is-active' : ''}" data-toggle-troop="${t.id}">
            ${t.name} ${inParty ? '✓' : '+'}
          </button>
        `;
      }).join('');
  }

  function showResult(raid: BossRaidState): void {
    if (lastResultRunId === raid.runId) return;
    lastResultRunId = raid.runId;
    lastBossId = raid.bossDef.id;
    const titleEl = resultDialog.querySelector<HTMLElement>('#br-result-title')!;
    const subEl = resultDialog.querySelector<HTMLElement>('#br-result-sub')!;
    const dropsEl = resultDialog.querySelector<HTMLElement>('#br-result-drops')!;

    if (raid.phase === 'victory') {
      titleEl.textContent = `${raid.bossDef.name} Defeated!`;
      subEl.textContent = 'Item shower rewards have been banked to your inventory.';
      dropsEl.innerHTML = raid.drops.map((d) => {
        const iconUrl = d.kind === 'marks' ? GRAVE_MARK_URL : getItemIconUrl(d.itemId);
        return `
          <div class="br-drop-chip rarity-${d.rarity}">
            ${iconUrl ? `<img src="${iconUrl}" width="20" height="20" alt="">` : ''}
            <span>${d.name} ×${d.qty}</span>
          </div>
        `;
      }).join('');
    } else {
      titleEl.textContent = 'Party Defeated';
      subEl.textContent = `${raid.bossDef.name} overwhelmed your squad.`;
      dropsEl.innerHTML = '<p class="br-defeat-note">Adjust your formation or upgrade gear/skills and try again.</p>';
    }
    if (!resultDialog.open) resultDialog.showModal();
  }

  world.onBossRaidReward((raid) => {
    if (raid.rewardClaimed) return;
    raid.rewardClaimed = true;
    const reward = buildBossRaidReward(raid);
    const bossId = raid.bossDef.id;
    const cardDef = getMonsterCard(bossId);
    const droppedCard = cardDef && nextRandom(seedFromString(`${raid.runId}:card:${bossId}`)).value < BOSS_RAID_CARD_DROP_CHANCE
      ? cardDef.monsterId
      : null;
    const beforeAlbum = store.state.monsterAlbum;
    const cardEvents = droppedCard ? [{ id: droppedCard, isNew: !beforeAlbum.unlocked.includes(droppedCard) }] : [];
    void store.commit((p) => {
      const base = claimBossRaidReward(p, raid.runId, reward);
      let next = base.ok ? base.state : p;
      next = recordMonsterKills(next, { [bossId]: 1 }).state;
      if (droppedCard) next = collectMonsterCards(next, [droppedCard]).state;
      return { ok: true, state: next };
    }).then((res) => {
      if (!res.ok) return;
      const diff = diffBestiaryProgress(beforeAlbum, res.state.monsterAlbum);
      if (diff.newlyDiscovered.length || diff.newlyReachedMilestones.length || cardEvents.length) {
        onAlbumEvents?.({ ...diff, cards: cardEvents });
      }
    });
  });

  world.onBossRaidTick((raid) => {
    if (!active || !raid) {
      hud.hidden = true;
      prep.hidden = true;
      return;
    }
    lastBossId = raid.bossDef.id;
    hud.hidden = false;
    const boss = raid.encounter.actors.find((a) => a.team === 'crypt' && (a.id === raid.bossDef.id || a.boss === 'mvp'));
    const hp = boss ? Math.max(0, boss.hp) : 0;
    const maxHp = boss ? boss.stats.maxHp : raid.bossDef.maxHp;
    const pct = maxHp > 0 ? Math.max(0, Math.min(100, (hp / maxHp) * 100)) : 0;

    bossNameEl.textContent = raid.bossDef.name;
    bossPhaseEl.textContent = raid.bossPhase === 2 ? 'Phase 2 · Enraged' : 'Phase 1';
    bossPhaseEl.classList.toggle('is-enraged', raid.bossPhase === 2);
    bossHpEl.textContent = `${hp} / ${maxHp}`;
    bossFillEl.style.width = `${pct}%`;

    if (raid.phase === 'preparing') {
      bossSubEl.textContent = `${raid.bossDef.biomeLabel} · Arrange your squad below`;
    } else if (raid.phase === 'fighting') {
      const castSkill = boss?.attack?.kharokCast?.skillId;
      const castName = boss?.attack?.absoluteZero && !boss.attack.hitApplied
        ? 'Absolute Zero'
        : castSkill === 'solar-rupture'
        ? 'Solar Rupture'
        : castSkill === 'sporefall-bloom'
          ? 'Sporefall Bloom'
          : castSkill === 'glacial-shatter'
            ? 'Glacial Shatter'
            : null;
      bossSubEl.textContent = castName
        ? `Boss is casting ${castName}…`
        : raid.activeAoes.length > 0
          ? 'Boss is casting Raid Slam…'
          : raid.bossDef.title;
    } else if (raid.phase === 'shower') {
      const left = raid.drops.filter((d) => !d.collected).length;
      bossSubEl.textContent = `Item Shower! Tap drops to collect (${left} remaining)`;
    } else if (raid.phase === 'victory') {
      bossSubEl.textContent = 'Victory! All drops collected.';
      showResult(raid);
    } else if (raid.phase === 'defeat') {
      bossSubEl.textContent = 'Party defeated.';
      showResult(raid);
    }

    syncPrep(raid);
  });

  // Expose quick collect-all on sub text click during shower
  bossSubEl.addEventListener('click', () => {
    const raid = world.getBossRaid();
    if (raid?.phase === 'shower') collectAllBossRaidDrops(raid);
  });

  return {
    openSelector() {
      renderBossGrid();
      selector.showModal();
    },
    setActive(isActive: boolean) {
      active = isActive;
      if (!isActive) {
        hud.hidden = true;
        prep.hidden = true;
        if (resultDialog.open) resultDialog.close();
      } else {
        lastPrepSig = '';
        lastResultRunId = null;
        syncPrep(world.getBossRaid());
      }
    },
  };
}
