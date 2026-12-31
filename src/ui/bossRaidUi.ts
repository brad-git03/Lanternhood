import { ATTACK_ICONS, BOSS_SPOILS_CARD_ART, getItemIconUrl, GRAVE_MARK_URL } from '../game/assets';
import { sound } from '../game/audio';
import cyanCrystalIconUrl from '../../assets/ui/cyan-crystal-icon.png';
import purpleCrystalIconUrl from '../../assets/ui/purple-crystal-icon.png';
import mvpBadgeUrl from '../../assets/ui/mvp.png';
import type { OverworldScene } from '../game/OverworldScene';
import type { ProgressionStore } from '../game/save';
import {
  buildBossRaidReward,
  buildBossSpoilsReveal,
  openBossReliquary,
  RAID_BOSSES,
  recordHollowCitadelVictory,
  type BossRaidState,
  type BossSpoilsCard,
  type RaidBossId,
} from '../sim/bossRaid';
import { claimBossRaidReward } from '../sim/progression';
import worldOneDialogue from '../sim/worldOneDialogue.json';
import { collectMonsterCards, diffBestiaryProgress, recordMonsterKills } from '../sim/monsterAlbum';
import { BOSS_RAID_CARD_DROP_CHANCE, getMonsterCard, type MonsterCardId } from '../sim/monsterCards';
import { nextRandom, seedFromString } from '../sim/rng';
import { ROSTER } from '../sim/troops';
import { defenseElement } from '../sim/encounter';
import { syncElementIcon } from './elementPill';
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
  onEnterBossArena: (bossId: RaidBossId, storyFinale?: boolean) => void,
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
        <strong class="element-label"><img class="element-icon" id="br-boss-element" width="16" height="16" alt="" hidden><span id="br-boss-name">Boss</span></strong>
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

  // 4. Victory / Defeat Pixel-Art Spoils Reveal Dialog
  const resultDialog = document.createElement('dialog');
  resultDialog.id = 'boss-raid-result';
  resultDialog.className = 'boss-raid-modal br-spoils-dialog';
  resultDialog.setAttribute('aria-labelledby', 'br-result-title');
  resultDialog.innerHTML = `
    <div class="br-spoils-shell">
      <span class="br-rivet br-rivet-tl" aria-hidden="true"></span>
      <span class="br-rivet br-rivet-tr" aria-hidden="true"></span>
      <span class="br-rivet br-rivet-bl" aria-hidden="true"></span>
      <span class="br-rivet br-rivet-br" aria-hidden="true"></span>

      <div class="br-ribbon-wrap">
        <div class="br-ribbon-tail br-ribbon-tail-l" aria-hidden="true"></div>
        <div class="br-ribbon-banner">
          <h2 id="br-result-title">RAID COMPLETE</h2>
        </div>
        <div class="br-ribbon-tail br-ribbon-tail-r" aria-hidden="true"></div>
      </div>

      <span id="br-saved-pill" class="br-saved-pill">✓ SAVED</span>

      <div id="br-bounty-bar" class="br-bounty-bar" aria-label="Guaranteed Bounty"></div>
      <div class="br-card-tray" id="br-result-drops"></div>
      <div class="br-spoils-footer" id="br-result-actions"></div>
    </div>
  `;
  appRoot.append(resultDialog);
  resultDialog.addEventListener('cancel', (event) => {
    if (world.getBossRaid()?.storyFinale) event.preventDefault();
  });

  let active = false;
  let selectedSlotIndex: number | null = null;
  let lastPrepSig = '';
  let lastResultRunId: string | null = null;
  let lastBossId: RaidBossId = RAID_BOSSES[0].id;
  let lastDroppedCardByRun = new Map<string, { id: string; name: string; isNew: boolean } | null>();
  let spoilsState: Array<BossSpoilsCard & { flipped: boolean; cracking: boolean; upgraded: boolean }> = [];
  let cascadeTimers: number[] = [];
  let isCascading = false;

  const bossNameEl = hud.querySelector<HTMLElement>('#br-boss-name')!;
  const bossElementEl = hud.querySelector<HTMLImageElement>('#br-boss-element')!;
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
    if (world.getBossRaid()?.storyFinale) {
      onTravel('town');
      return;
    }
    renderBossGrid();
    selector.showModal();
  });

  prep.querySelector('#br-start-fight')!.addEventListener('click', () => {
    selectedSlotIndex = null;
    world.beginBossRaidFight(store.state.fieldControls);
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

  function clearCascade(): void {
    for (const t of cascadeTimers) window.clearTimeout(t);
    cascadeTimers = [];
    isCascading = false;
  }

  const actionsEl = resultDialog.querySelector<HTMLElement>('#br-result-actions')!;
  const dropsEl = resultDialog.querySelector<HTMLElement>('#br-result-drops')!;
  const bountyEl = resultDialog.querySelector<HTMLElement>('#br-bounty-bar')!;
  const savedPillEl = resultDialog.querySelector<HTMLElement>('#br-saved-pill')!;

  const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  function playRaritySfx(rarity: BossSpoilsCard['rarity']): void {
    if (rarity === 'mythic') sound.play('battle_boss-wave');
    else if (rarity === 'rare') sound.play('hero_priest_radiant-impact');
    else if (rarity === 'uncommon') sound.play('combat_buff-apply');
    else sound.play('worker_item-collect');
  }

  function renderSpoilsFooter(isDefeat = false): void {
    const allDone = isDefeat || spoilsState.length === 0 || spoilsState.every((c) => c.flipped);
    if (!allDone) {
      actionsEl.innerHTML = `
        <button type="button" id="br-reveal-all" class="br-brass-btn">
          ${isCascading ? 'SKIP ANIMATION' : 'REVEAL ALL'}
        </button>
      `;
      actionsEl.querySelector('#br-reveal-all')?.addEventListener('click', () => revealAllCards());
      return;
    }

    actionsEl.innerHTML = `
      <button type="button" id="br-fight-again" class="br-brass-btn">FIGHT AGAIN</button>
      <button type="button" id="br-choose-boss" class="br-iron-btn">CHOOSE BOSS</button>
      <button type="button" id="br-return-town" class="br-iron-btn">RETURN TO TOWN</button>
    `;
    actionsEl.querySelector('#br-fight-again')?.addEventListener('click', () => {
      clearCascade();
      resultDialog.close();
      lastResultRunId = null;
      onEnterBossArena(lastBossId);
    });
    actionsEl.querySelector('#br-choose-boss')?.addEventListener('click', () => {
      clearCascade();
      resultDialog.close();
      renderBossGrid();
      selector.showModal();
    });
    actionsEl.querySelector('#br-return-town')?.addEventListener('click', () => {
      clearCascade();
      resultDialog.close();
      onTravel('town');
    });
  }

  function updateSpoilsCardDom(idx: number, showLightning = false): void {
    const scene = dropsEl.querySelector<HTMLElement>(`[data-spoil-idx="${idx}"]`);
    const c = spoilsState[idx];
    if (!scene || !c) return;
    const shownRarity = (c.flipped || c.upgraded) ? c.rarity : (c.fakeRarity ?? c.rarity);
    scene.classList.remove('rarity-common', 'rarity-uncommon', 'rarity-rare', 'rarity-mythic');
    scene.classList.add(`rarity-${shownRarity}`);
    scene.classList.toggle('is-cracking', c.cracking);
    scene.classList.toggle('is-flipped', c.flipped);

    const oldCrack = scene.querySelector('.br-crack-overlay');
    if (oldCrack) oldCrack.remove();
    if (showLightning && !prefersReducedMotion()) {
      const overlay = document.createElement('div');
      overlay.className = 'br-crack-overlay';
      const strokeMain = c.rarity === 'mythic' ? '#ff4d45' : '#f5c443';
      const strokeBright = c.rarity === 'mythic' ? '#ffc2b8' : '#fff6c4';
      overlay.innerHTML = `
        <svg viewBox="0 0 96 136" preserveAspectRatio="none" aria-hidden="true">
          <polyline points="48,0 40,34 58,52 36,92 54,110 46,136" fill="none" stroke="${strokeBright}" stroke-width="3.5"/>
          <polyline points="8,46 42,58 88,36" fill="none" stroke="${strokeMain}" stroke-width="2.5"/>
        </svg>
      `;
      scene.appendChild(overlay);
    }
    renderSpoilsFooter(false);
  }

  function flipSpoilsCard(idx: number, instant = false): void {
    const c = spoilsState[idx];
    if (!c || c.flipped || c.cracking) return;
    const doFakeout = Boolean(c.fakeRarity) && !instant && !prefersReducedMotion();
    if (doFakeout) {
      c.cracking = true;
      sound.play('hero_priest_radiant-windup');
      updateSpoilsCardDom(idx, true);
      const t = window.setTimeout(() => {
        c.cracking = false;
        c.upgraded = true;
        c.flipped = true;
        playRaritySfx(c.rarity);
        updateSpoilsCardDom(idx, false);
      }, 360);
      cascadeTimers.push(t);
    } else {
      c.upgraded = true;
      c.flipped = true;
      if (!instant) playRaritySfx(c.rarity);
      updateSpoilsCardDom(idx, false);
    }
  }

  function revealAllCards(): void {
    if (isCascading) {
      clearCascade();
      spoilsState.forEach((c, idx) => {
        c.cracking = false;
        if (!c.flipped) flipSpoilsCard(idx, true);
      });
      sound.play('hero_priest_radiant-impact');
      renderSpoilsFooter(false);
      return;
    }
    const remaining = spoilsState
      .map((c, idx) => ({ c, idx }))
      .filter(({ c }) => !c.flipped && !c.cracking);
    if (remaining.length === 0) return;

    isCascading = true;
    renderSpoilsFooter(false);
    remaining.forEach(({ idx }, order) => {
      const t = window.setTimeout(() => {
        flipSpoilsCard(idx, false);
        if (order === remaining.length - 1) {
          const doneTimer = window.setTimeout(() => {
            isCascading = false;
            renderSpoilsFooter(false);
          }, 380);
          cascadeTimers.push(doneTimer);
        }
      }, order * 130);
      cascadeTimers.push(t);
    });
  }

  dropsEl.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-flip-idx]');
    if (!btn) return;
    flipSpoilsCard(Number(btn.dataset.flipIdx), false);
  });

  function syncPrep(raid: BossRaidState | undefined): void {
    const show = active && raid?.phase === 'preparing';
    prep.hidden = !show;
    if (!show || !raid) return;
    const changeBoss = prep.querySelector<HTMLButtonElement>('#br-change-boss')!;
    changeBoss.textContent = raid.storyFinale ? 'Return to Town' : 'Choose Boss';
    prep.querySelector<HTMLButtonElement>('#br-start-fight')!.textContent = raid.storyFinale ? 'Enter the Citadel' : 'Start Raid';
    rosterEl.hidden = Boolean(raid.storyFinale);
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

  function showStoryResult(raid: BossRaidState): void {
    const victory = raid.phase === 'victory';
    const title = resultDialog.querySelector<HTMLElement>('#br-result-title')!;
    title.textContent = victory ? 'THE HOLLOWING IS SEVERED' : 'PARTY DEFEATED';
    savedPillEl.hidden = true;
    bountyEl.hidden = true;
    dropsEl.className = 'br-card-tray is-defeat';
    dropsEl.innerHTML = victory
      ? '<p class="br-defeat-note">Aldren: “So… the light was never mine to carry alone.”</p>'
      : '<p class="br-defeat-note">Regroup and challenge Aldren again when you are ready.</p>';
    actionsEl.innerHTML = victory
      ? '<button type="button" class="br-brass-btn">Return to Lanternhold</button>'
      : '<button type="button" class="br-brass-btn">Try again</button><button type="button" class="br-iron-btn">Return to Lanternhold</button>';
    const [primary, secondary] = actionsEl.querySelectorAll('button');
    primary.onclick = async () => {
      if (!victory) {
        resultDialog.close();
        onEnterBossArena(raid.bossDef.id, true);
        return;
      }
      primary.disabled = true;
      try {
        const saved = store.state.journalFlags.worldOneAldrenDefeated
          || (await store.commit((p) => recordHollowCitadelVictory(p, raid))).ok;
        if (saved) {
          resultDialog.close();
          onTravel('town');
          return;
        }
      } catch {
        // Keep the completed encounter available for a save retry.
      }
      primary.textContent = 'Retry save';
      primary.disabled = false;
    };
    if (secondary) secondary.onclick = () => {
      resultDialog.close();
      onTravel('town');
    };
    if (!resultDialog.open) resultDialog.showModal();
  }

  function showResult(raid: BossRaidState): void {
    if (lastResultRunId === raid.runId) return;
    lastResultRunId = raid.runId;
    lastBossId = raid.bossDef.id;
    clearCascade();
    if (raid.storyFinale) {
      showStoryResult(raid);
      return;
    }
    const titleEl = resultDialog.querySelector<HTMLElement>('#br-result-title')!;

    if (raid.phase === 'victory') {
      const droppedCard = lastDroppedCardByRun.get(raid.runId) ?? null;
      const spoils = buildBossSpoilsReveal(raid, droppedCard);
      spoilsState = spoils.cards.map((c) => ({ ...c, flipped: false, cracking: false, upgraded: false }));

      titleEl.textContent = `${raid.bossDef.name.toUpperCase()} DEFEATED`;
      savedPillEl.hidden = false;
      bountyEl.hidden = false;

      const bountyItems: string[] = [];
      if (spoils.bounty.marks > 0) {
        bountyItems.push(`
          <span class="br-bounty-item is-marks">
            <img src="${GRAVE_MARK_URL}" width="20" height="20" alt="">
            <span>+${spoils.bounty.marks}</span>
          </span>
        `);
      }
      if (spoils.bounty.cyan > 0) {
        bountyItems.push(`
          <span class="br-bounty-item is-cyan">
            <img src="${cyanCrystalIconUrl}" width="20" height="20" alt="">
            <span>+${spoils.bounty.cyan}</span>
          </span>
        `);
      }
      if (spoils.bounty.purple > 0) {
        bountyItems.push(`
          <span class="br-bounty-item is-purple">
            <img src="${purpleCrystalIconUrl}" width="20" height="20" alt="">
            <span>+${spoils.bounty.purple}</span>
          </span>
        `);
      }
      bountyEl.innerHTML = bountyItems.join('');

      dropsEl.className = `br-card-tray br-card-count-${Math.min(5, Math.max(1, spoilsState.length))}`;
      dropsEl.innerHTML = spoilsState.map((c, idx) => {
        const shownRarity = c.fakeRarity ?? c.rarity;
        const frameUrl = BOSS_SPOILS_CARD_ART.frames[c.rarity];
        const iconUrl = c.isMonsterCard ? mvpBadgeUrl : getItemIconUrl(c.itemId);
        return `
          <div class="br-card-scene rarity-${shownRarity}" data-spoil-idx="${idx}">
            <div class="br-card-beam" aria-hidden="true"></div>
            <button type="button" class="br-card-inner" data-flip-idx="${idx}" aria-label="Reveal Spoils Card ${idx + 1}">
              <div class="br-card-face br-card-back">
                <img class="br-card-art-bg" src="${BOSS_SPOILS_CARD_ART.back}" alt="">
              </div>
              <div class="br-card-face br-card-front">
                <img class="br-card-art-bg" src="${frameUrl}" alt="">
                <div class="br-card-content">
                  <div class="br-card-badges">
                    <span class="br-card-rarity-tag">${c.rarity.toUpperCase()}</span>
                    ${c.fakeRarity ? '<span class="br-card-upgrade-tag">UPGRADED</span>' : ''}
                    ${!c.fakeRarity && c.badge ? `<span class="br-card-new-tag">${c.badge}</span>` : ''}
                  </div>
                  <div class="br-card-icon-wrap">
                    ${iconUrl ? `<img class="br-card-icon" src="${iconUrl}" alt="">` : ''}
                  </div>
                  <div class="br-card-label">
                    <strong class="br-card-name">${c.name}</strong>
                    <span class="br-card-qty">${c.qty > 1 ? `×${c.qty}` : c.category}</span>
                  </div>
                </div>
              </div>
            </button>
          </div>
        `;
      }).join('');
      renderSpoilsFooter(false);
    } else {
      spoilsState = [];
      titleEl.textContent = 'PARTY DEFEATED';
      savedPillEl.hidden = true;
      bountyEl.hidden = true;
      dropsEl.className = 'br-card-tray is-defeat';
      dropsEl.innerHTML = `<p class="br-defeat-note">${raid.bossDef.name} overwhelmed your squad. Adjust your formation or upgrade gear/skills and try again.</p>`;
      renderSpoilsFooter(true);
    }
    if (!resultDialog.open) resultDialog.showModal();
  }

  world.onBossRaidReward((raid) => {
    if (raid.storyFinale || raid.rewardClaimed) return;
    raid.rewardClaimed = true;
    const reward = buildBossRaidReward(raid);
    const bossId = raid.bossDef.id;
    const cardDef = getMonsterCard(bossId);
    const droppedCard = cardDef && nextRandom(seedFromString(`${raid.runId}:card:${bossId}`)).value < BOSS_RAID_CARD_DROP_CHANCE
      ? cardDef
      : null;
    const beforeAlbum = store.state.monsterAlbum;
    const isNewCard = droppedCard ? !beforeAlbum.unlocked.includes(droppedCard.monsterId) : false;
    lastDroppedCardByRun.set(
      raid.runId,
      droppedCard ? { id: droppedCard.monsterId, name: droppedCard.name, isNew: isNewCard } : null,
    );
    const cardEvents = droppedCard ? [{ id: droppedCard.monsterId, isNew: isNewCard }] : [];
    void store.commit((p) => {
      const base = claimBossRaidReward(p, raid.runId, reward);
      let next = base.ok ? base.state : p;
      next = recordMonsterKills(next, { [bossId]: 1 }).state;
      if (droppedCard) next = collectMonsterCards(next, [droppedCard.monsterId]).state;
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
    const target = boss ?? (raid.storyFinale ? raid.encounter.actors.find((actor) => actor.id === 'citadel-forgotten-guard') : undefined);
    const hp = target ? Math.max(0, target.hp) : 0;
    const maxHp = target ? target.stats.maxHp : raid.bossDef.maxHp;
    const pct = maxHp > 0 ? Math.max(0, Math.min(100, (hp / maxHp) * 100)) : 0;

    bossNameEl.textContent = raid.storyFinale && !boss ? 'The King’s Forgotten Guard' : raid.bossDef.name;
    syncElementIcon(bossElementEl, target && defenseElement(target));
    bossPhaseEl.textContent = raid.storyFinale
      ? (!boss ? 'Hollow Citadel' : ['The First Lanternbearer', 'The Extinguished King', 'Hollow Incarnate'][raid.bossPhase - 1])
      : raid.bossPhase === 2 ? 'Phase 2 · Enraged' : 'Phase 1';
    bossPhaseEl.classList.toggle('is-enraged', raid.bossPhase === 2);
    bossHpEl.textContent = `${hp} / ${maxHp}`;
    bossFillEl.style.width = `${pct}%`;

    if (raid.storyFinale && raid.phase === 'preparing') {
      bossSubEl.textContent = worldOneDialogue[5][5].text;
    } else if (raid.storyFinale && raid.phase === 'fighting') {
      bossSubEl.textContent = !boss ? worldOneDialogue[5][6].text
        : raid.bossPhase === 3 ? 'The restored seals weaken the Hollowing.' : worldOneDialogue[5][7].text;
    } else if (raid.phase === 'preparing') {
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
            : castSkill === 'amber-pyre-rupture'
              ? 'Amber-Pyre Rupture'
              : null;
      bossSubEl.textContent = castName
        ? `Boss is casting ${castName}…`
        : raid.activeAoes.length > 0
          ? 'Boss is casting Raid Slam…'
          : raid.bossDef.title;
    } else if (raid.phase === 'shower') {
      bossSubEl.textContent = raid.reliquaryPhase === 'crack' || raid.reliquaryPhase === 'open'
        ? 'Opening Boss Reliquary…'
        : 'Boss defeated! Tap Reliquary to open';
    } else if (raid.phase === 'victory') {
      bossSubEl.textContent = raid.storyFinale ? 'The road to Lanternhold is clear.' : 'Victory! Spoils banked to inventory.';
      showResult(raid);
    } else if (raid.phase === 'defeat') {
      bossSubEl.textContent = 'Party defeated.';
      showResult(raid);
    }

    syncPrep(raid);
  });

  // Clicking sub text during Reliquary drop also opens the Reliquary
  bossSubEl.addEventListener('click', () => {
    const raid = world.getBossRaid();
    if (raid?.phase === 'shower') openBossReliquary(raid);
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
