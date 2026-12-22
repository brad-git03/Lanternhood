import { GRAVE_MARK_URL } from '../game/assets';
import type { OverworldScene } from '../game/OverworldScene';
import type { ProgressionStore } from '../game/save';
import { createHomeRaidEncounter, type HomeRaidEncounter } from '../sim/homeRaidEncounter';
import { isFeatureUnlocked } from '../sim/featureGates';
import { claimRaidOutcome } from '../sim/progression';
import {
  canTriggerRaid, computePlunderLoss, generateRaid, nextRaidDelayMs,
  RAID_AWAY_WARNING_MS, RAID_DEFEAT_SAFE_MS, RAID_VICTORY_SAFE_MS,
  raidSafeRemainingMs, type RaidKind, type RaidPlan,
} from '../sim/raids';
import type { Location } from './overworld';

export interface RaidController {
  setLocation: (where: Location) => void;
  triggerRaidNow: (forceKind?: RaidKind) => void;
  getState: () => {
    phase: 'idle' | 'warning' | 'active' | 'result';
    plan: RaidPlan | null;
    encounter: HomeRaidEncounter | null;
  };
}

export function mountRaidUi(
  world: OverworldScene,
  store: ProgressionStore,
  getLocation: () => Location,
  onDefendHome: () => void,
): RaidController {
  const host = document.createElement('div');
  host.id = 'raid-overlay';
  host.innerHTML = `
    <div id="raid-banner" class="raid-banner" hidden role="status" aria-live="polite">
      <div class="raid-banner-head">
        <span id="raid-kind-badge" class="raid-badge"></span>
        <strong id="raid-banner-title">Emberstead is under attack!</strong>
        <span id="raid-banner-sub" class="raid-banner-sub"></span>
      </div>
      <div class="raid-banner-actions">
        <button type="button" id="raid-defend-btn" class="highlight">Defend Now</button>
      </div>
    </div>
    <div id="town-hall-bar" class="town-hall-bar" hidden aria-label="Main Town Hall health">
      <div class="town-hall-meta">
        <strong>Main Town Hall</strong>
        <span id="town-hall-hp-text"></span>
      </div>
      <div class="town-hall-track">
        <div id="town-hall-fill" class="town-hall-fill"></div>
      </div>
    </div>
    <dialog id="raid-result-modal" class="raid-modal" aria-labelledby="raid-modal-title">
      <form method="dialog" class="raid-modal-card">
        <div class="raid-modal-header">
          <span id="raid-modal-badge" class="raid-badge"></span>
          <h2 id="raid-modal-title"></h2>
          <p id="raid-modal-desc" class="raid-modal-desc"></p>
        </div>
        <div id="raid-modal-summary" class="raid-modal-summary"></div>
        <div id="raid-modal-delta" class="raid-modal-delta"></div>
        <p id="raid-modal-safe" class="raid-modal-safe"></p>
        <p id="raid-modal-error" class="raid-modal-error" hidden></p>
        <div class="raid-modal-actions">
          <button type="button" id="raid-modal-confirm" class="highlight"></button>
        </div>
      </form>
    </dialog>
  `;
  document.body.appendChild(host);

  const banner = host.querySelector<HTMLElement>('#raid-banner')!;
  const kindBadge = host.querySelector<HTMLElement>('#raid-kind-badge')!;
  const bannerTitle = host.querySelector<HTMLElement>('#raid-banner-title')!;
  const bannerSub = host.querySelector<HTMLElement>('#raid-banner-sub')!;
  const defendBtn = host.querySelector<HTMLButtonElement>('#raid-defend-btn')!;

  const hallBar = host.querySelector<HTMLElement>('#town-hall-bar')!;
  const hallHpText = host.querySelector<HTMLElement>('#town-hall-hp-text')!;
  const hallFill = host.querySelector<HTMLElement>('#town-hall-fill')!;

  const modal = host.querySelector<HTMLDialogElement>('#raid-result-modal')!;
  const modalBadge = host.querySelector<HTMLElement>('#raid-modal-badge')!;
  const modalTitle = host.querySelector<HTMLElement>('#raid-modal-title')!;
  const modalDesc = host.querySelector<HTMLElement>('#raid-modal-desc')!;
  const modalSummary = host.querySelector<HTMLElement>('#raid-modal-summary')!;
  const modalDelta = host.querySelector<HTMLElement>('#raid-modal-delta')!;
  const modalSafe = host.querySelector<HTMLElement>('#raid-modal-safe')!;
  const modalError = host.querySelector<HTMLElement>('#raid-modal-error')!;
  const modalConfirm = host.querySelector<HTMLButtonElement>('#raid-modal-confirm')!;

  let phase: 'idle' | 'warning' | 'active' | 'result' = 'idle';
  let currentPlan: RaidPlan | null = null;
  let currentEnc: HomeRaidEncounter | null = null;
  let raidSeed = ((store.state.worldSeed ?? 4242) ^ 0x9e3779b9) >>> 0;
  let raidIndex = 1;
  let warningEndsAt = 0;
  let warningTimer: number | null = null;
  let scheduleTimer: number | null = null;
  let pendingOutcome: {
    outcome: 'victory' | 'defeat';
    plan: RaidPlan;
    enc: HomeRaidEncounter;
    plunder: { marks: number; cyan: number; purple: number };
    safeUntil: number;
  } | null = null;
  let saving = false;

  function scheduleNextRaid(): void {
    if (scheduleTimer !== null) {
      window.clearTimeout(scheduleTimer);
      scheduleTimer = null;
    }
    if (phase !== 'idle' || store.state.raidsDisabled || !isFeatureUnlocked('raids', store.state)) return;
    const now = Date.now();
    const safeLeft = raidSafeRemainingMs(store.state, now);
    const { delayMs, nextSeed } = nextRaidDelayMs(raidSeed);
    raidSeed = nextSeed;
    const waitMs = Math.max(safeLeft + 2_000, delayMs);
    scheduleTimer = window.setTimeout(() => {
      scheduleTimer = null;
      if (
        phase === 'idle'
        && isFeatureUnlocked('raids', store.state)
        && canTriggerRaid(store.state, Date.now())
      ) {
        triggerRaidNow();
      } else {
        scheduleNextRaid();
      }
    }, waitMs);
  }

  function renderHallBar(enc: HomeRaidEncounter): void {
    hallBar.hidden = false;
    const { hp, maxHp } = enc.townHall;
    hallHpText.textContent = `${hp} / ${maxHp}`;
    const pct = maxHp > 0 ? Math.max(0, Math.min(100, (hp / maxHp) * 100)) : 0;
    hallFill.style.width = `${pct}%`;
    hallBar.classList.toggle('critical', pct <= 30);
  }

  function renderBanner(): void {
    if (phase !== 'warning' && phase !== 'active') {
      banner.hidden = true;
      return;
    }
    if (!currentPlan) return;
    banner.hidden = false;
    const isRival = currentPlan.kind === 'rival';
    kindBadge.textContent = isRival ? 'Rival Player Raid' : 'Monster Raid';
    kindBadge.className = `raid-badge ${isRival ? 'rival' : 'monster'}`;
    bannerTitle.textContent = `Emberstead is under attack! (${currentPlan.title})`;

    const atHome = getLocation() === 'home';
    if (phase === 'warning') {
      const secs = Math.max(0, Math.ceil((warningEndsAt - Date.now()) / 1000));
      bannerSub.textContent = `Incoming in ${secs}s`;
      defendBtn.hidden = atHome;
    } else {
      bannerSub.textContent = atHome ? 'Defenders engaged in battle!' : 'Battle in progress at Emberstead!';
      defendBtn.hidden = atHome;
    }
  }

  function beginActiveBattle(plan: RaidPlan): void {
    if (warningTimer !== null) {
      window.clearInterval(warningTimer);
      warningTimer = null;
    }
    phase = 'active';
    currentPlan = plan;
    currentEnc = createHomeRaidEncounter(store.state, plan, raidSeed ^ raidIndex);
    world.startHomeRaid(currentEnc);
    renderBanner();
    renderHallBar(currentEnc);
  }

  function triggerRaidNow(forceKind?: RaidKind): void {
    if (phase !== 'idle') return;
    let plan: RaidPlan;
    let nextSeed = raidSeed;
    for (let attempt = 0; attempt < 12; attempt++) {
      const gen = generateRaid(store.state, nextSeed, raidIndex);
      nextSeed = gen.nextSeed;
      plan = gen.plan;
      if (!forceKind || plan.kind === forceKind) break;
    }
    raidSeed = nextSeed;
    raidIndex++;
    currentPlan = plan!;

    if (getLocation() === 'home') {
      // Automatically show the incoming raid live on the Home screen!
      beginActiveBattle(currentPlan);
      return;
    }

    phase = 'warning';
    warningEndsAt = Date.now() + RAID_AWAY_WARNING_MS;
    renderBanner();
    warningTimer = window.setInterval(() => {
      if (phase !== 'warning') return;
      if (Date.now() >= warningEndsAt) {
        beginActiveBattle(currentPlan!);
      } else {
        renderBanner();
      }
    }, 500);
  }

  function showOutcomeModal(enc: HomeRaidEncounter): void {
    if (!currentPlan || phase === 'result') return;
    phase = 'result';
    banner.hidden = true;
    hallBar.hidden = true;

    const victory = enc.outcome?.winner === 'hero';
    const outcome = victory ? 'victory' : 'defeat';
    const safeMs = victory ? RAID_VICTORY_SAFE_MS : RAID_DEFEAT_SAFE_MS;
    const safeUntil = Date.now() + safeMs;
    const plunder = victory ? { marks: 0, cyan: 0, purple: 0 } : computePlunderLoss(store.state, currentPlan);
    pendingOutcome = { outcome, plan: currentPlan, enc, plunder, safeUntil };

    modalBadge.textContent = currentPlan.kind === 'rival' ? 'Rival Player Raid' : 'Monster Raid';
    modalBadge.className = `raid-badge ${currentPlan.kind === 'rival' ? 'rival' : 'monster'}`;
    modalTitle.textContent = victory ? 'Defense Successful!' : 'Defense Failed — Emberstead Plundered';
    modalTitle.className = victory ? 'victory' : 'defeat';
    modalDesc.textContent = victory
      ? `Your defenders repelled ${currentPlan.title}. The Main Town Hall regenerated to full HP.`
      : `${currentPlan.title} overwhelmed your defenders and destroyed the Main Town Hall.`;

    const aliveDefenders = enc.encounter.actors.filter((a) => a.team === 'hero' && a.state !== 'dead').length;
    const totalDefenders = enc.encounter.actors.filter((a) => a.team === 'hero').length;
    const defeatedRaiders = enc.encounter.actors.filter((a) => a.team === 'crypt' && a.state === 'dead').length;
    modalSummary.textContent = `Defenders standing: ${aliveDefenders}/${totalDefenders} · Raiders defeated: ${defeatedRaiders}/${currentPlan.enemies.length}`;

    if (victory) {
      const chips: string[] = [];
      if (currentPlan.reward.marks > 0) {
        chips.push(`<span class="raid-chip gain"><img src="${GRAVE_MARK_URL}" width="16" height="16" alt=""> +${currentPlan.reward.marks} Marks</span>`);
      }
      if (currentPlan.reward.cyan > 0) chips.push(`<span class="raid-chip gain">+${currentPlan.reward.cyan} Cyan Crystal</span>`);
      if (currentPlan.reward.purple > 0) chips.push(`<span class="raid-chip gain">+${currentPlan.reward.purple} Purple Crystal</span>`);
      modalDelta.innerHTML = `<div class="raid-delta-label">Rewards</div><div class="raid-chips">${chips.join('')}</div>`;
      modalSafe.textContent = `Safe from raids for ${Math.round(RAID_VICTORY_SAFE_MS / 60000)} minutes.`;
      modalConfirm.textContent = 'Claim & Continue';
    } else {
      const chips: string[] = [];
      if (plunder.marks > 0) {
        chips.push(`<span class="raid-chip loss"><img src="${GRAVE_MARK_URL}" width="16" height="16" alt=""> −${plunder.marks} Marks</span>`);
      }
      if (plunder.cyan > 0) chips.push(`<span class="raid-chip loss">−${plunder.cyan} Cyan Crystal</span>`);
      if (plunder.purple > 0) chips.push(`<span class="raid-chip loss">−${plunder.purple} Purple Crystal</span>`);
      if (chips.length === 0) chips.push('<span class="raid-chip neutral">No economy lost (empty vault)</span>');
      modalDelta.innerHTML = `<div class="raid-delta-label">Economy Deducted</div><div class="raid-chips">${chips.join('')}</div>`;
      modalSafe.textContent = `Post-defeat protection: safe from raids for ${Math.round(RAID_DEFEAT_SAFE_MS / 60000)} minutes.`;
      modalConfirm.textContent = 'Acknowledge';
    }

    modalError.hidden = true;
    modalConfirm.disabled = false;
    if (!modal.open) modal.showModal();
  }

  modalConfirm.addEventListener('click', async () => {
    if (!pendingOutcome || saving) return;
    saving = true;
    modalConfirm.disabled = true;
    modalError.hidden = true;
    try {
      const { outcome, plan, enc, plunder, safeUntil } = pendingOutcome;
      const defenders = enc.encounter.actors.filter((a) => a.team === 'hero');
      const defendersStanding = defenders.filter((a) => a.state !== 'dead').length;
      const raidersDefeated = enc.encounter.actors.filter((a) => a.team === 'crypt' && a.state === 'dead').length;
      const res = await store.commit((p) => claimRaidOutcome(
        p,
        plan.id,
        outcome,
        plan.reward,
        plunder,
        safeUntil,
        {
          timestamp: Date.now(),
          kind: plan.kind,
          title: plan.title,
          defendersStanding,
          defendersTotal: defenders.length,
          raidersDefeated,
          raidersTotal: plan.enemies.length,
        },
      ));
      if (!res.ok && res.reason !== 'already-claimed') {
        throw new Error(res.reason);
      }
      pendingOutcome = null;
      world.clearHomeRaid();
      currentEnc = null;
      currentPlan = null;
      phase = 'idle';
      modal.close();
      scheduleNextRaid();
    } catch {
      modalError.textContent = 'Could not save raid result. Retry.';
      modalError.hidden = false;
      modalConfirm.disabled = false;
    } finally {
      saving = false;
    }
  });

  modal.addEventListener('cancel', (e) => {
    // Require explicit claim/acknowledge so progression stays consistent.
    e.preventDefault();
  });

  defendBtn.addEventListener('click', () => {
    onDefendHome();
    if (phase === 'warning' && currentPlan) {
      beginActiveBattle(currentPlan);
    } else {
      renderBanner();
    }
  });

  world.onRaidTick((enc) => {
    if (phase === 'active') renderHallBar(enc);
  });

  world.onRaidOutcome((enc) => {
    showOutcomeModal(enc);
  });

  store.onChange((p) => {
    if (p.raidsDisabled) {
      if (scheduleTimer !== null) {
        window.clearTimeout(scheduleTimer);
        scheduleTimer = null;
      }
      if (phase === 'warning' || phase === 'active') {
        if (warningTimer !== null) {
          window.clearInterval(warningTimer);
          warningTimer = null;
        }
        if (phase === 'active') {
          world.clearHomeRaid();
          currentEnc = null;
          hallBar.hidden = true;
        }
        phase = 'idle';
        currentPlan = null;
        renderBanner();
      }
    } else if (phase === 'idle' && scheduleTimer === null) {
      scheduleNextRaid();
    }
  });

  scheduleNextRaid();

  return {
    setLocation(where: Location) {
      if (where === 'home' && phase === 'warning' && currentPlan) {
        beginActiveBattle(currentPlan);
      } else {
        renderBanner();
      }
    },
    triggerRaidNow,
    getState() {
      return { phase, plan: currentPlan, encounter: currentEnc };
    },
  };
}
