// Compact HUD Objective Tracker + Tabbed Adventurer's Journal modal
// (Main Chapters I–VI, Crypt Milestones, Optional & Endgame Achievements, and Adventurer Rank EXP).

import { GRAVE_MARK_URL } from '../game/assets';
import type { ProgressionStore } from '../game/save';
import {
  ADVENTURER_RANK_TIERS,
  adventurerRankFromXp,
  bountyMarksReward,
  bountyRankXpReward,
  countClaimableJournalTasks,
  evaluateAchievements,
  evaluateCryptMilestones,
  evaluateDailyBounties,
  evaluateRankTasks,
  getActiveObjective,
  getChapterDef,
  JOURNAL_ALL_CHAPTERS_DONE,
  JOURNAL_CHAPTERS,
  localDateKey,
  MAX_ADVENTURER_RANK,
  MAX_JOURNAL_CHAPTER,
  starterWeaponForHero,
  taskMarksReward,
  type EvaluatedDailyBounty,
  type EvaluatedTask,
  type TaskGoTarget,
} from '../sim/adventurerRank';
import { onDevConfigChange } from '../sim/devConfig';
import { getEquipmentDef } from '../sim/equipment';
import { claimDailyBounty, claimRankTask, resetTutorialForReplay, setActiveTitle } from '../sim/progression';

export interface QuestTrackerOptions {
  appRoot: HTMLElement;
  topBar: HTMLElement;
  store: ProgressionStore;
  onGoTarget: (target: TaskGoTarget) => void;
  onReplayTutorial?: () => void;
}

export interface QuestTrackerHandle {
  refresh: () => void;
  openJournal: (tab?: JournalTab) => void;
}

export type JournalTab = 'chapters' | 'bounties' | 'milestones' | 'achievements';

export function mountQuestTracker({
  appRoot,
  topBar,
  store,
  onGoTarget,
  onReplayTutorial,
}: QuestTrackerOptions): QuestTrackerHandle {
  const tracker = document.createElement('aside');
  tracker.id = 'quest-tracker';
  tracker.className = 'quest-tracker';
  tracker.setAttribute('aria-label', 'Current objective');
  tracker.innerHTML = `
    <button type="button" id="quest-tracker-head" class="qt-head" aria-label="Open Adventurer’s Journal"
      aria-haspopup="dialog" aria-controls="rank-journal-modal">
      <span class="qt-rank-pill" id="qt-rank-pill">Rank 1</span>
      <span class="qt-chapter" id="qt-chapter">Lantern Initiate</span>
      <span class="qt-claim-dot" id="qt-claim-dot" hidden>0</span>
      <span class="qt-journal-link">Journal <span aria-hidden="true">›</span></span>
    </button>
    <div class="qt-rank-xp-mini" title="Adventurer Rank EXP"><i id="qt-rank-xp-fill"></i></div>
    <div class="qt-body" id="qt-body">
      <div class="qt-title-row">
        <strong class="qt-task-title" id="qt-task-title"></strong>
        <span class="qt-progress-text" id="qt-progress-text">0 / 1</span>
      </div>
      <div class="qt-bar"><i id="qt-bar-fill"></i></div>
      <div class="qt-footer">
        <span class="qt-reward" id="qt-reward"></span>
        <button type="button" id="quest-tracker-action" class="qt-action-btn">Go</button>
      </div>
      <div class="qt-retry-row" id="qt-retry-row" hidden>
        <span id="qt-retry-msg">Save failed.</span>
        <button type="button" id="qt-retry-btn" class="qt-retry-btn">Retry save</button>
      </div>
    </div>
  `;
  topBar.querySelector('.player-hud-card')!.after(tracker);

  const toast = document.createElement('div');
  toast.id = 'rank-up-toast';
  toast.className = 'rank-up-toast';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.hidden = true;
  appRoot.append(toast);

  const journal = document.createElement('dialog');
  journal.id = 'rank-journal-modal';
  journal.className = 'dungeon-dialog rank-journal-dialog';
  journal.setAttribute('aria-labelledby', 'rank-journal-title');
  journal.innerHTML = `
    <div class="scroll-sheet rank-journal-sheet">
      <header class="rj-header">
        <div>
          <span class="rj-eyebrow" id="rj-chapter">ADVENTURER’S JOURNAL</span>
          <h2 id="rank-journal-title">Rank 1 · Lantern Initiate</h2>
        </div>
        <div class="rj-header-actions">
          <button type="button" id="rj-replay-tutorial" class="rj-mini-btn" title="Replay beginner spotlight guide">Replay Guide</button>
          <button type="button" id="rj-close" class="rj-close-btn" aria-label="Close journal">×</button>
        </div>
      </header>

      <div class="rj-xp-panel">
        <div class="rj-xp-top">
          <strong id="rj-rank-name">Rank 1 · Lantern Initiate</strong>
          <span id="rj-xp-text">0 / 100 EXP</span>
        </div>
        <div class="rj-xp-bar"><i id="rj-xp-fill"></i></div>
        <div class="rj-next-milestone" id="rj-next-milestone" hidden></div>
        <div class="rj-titles-row" id="rj-titles-row" hidden></div>
      </div>

      <div class="rj-tabs" role="tablist" aria-label="Journal sections">
        <button type="button" class="rj-tab is-active" role="tab" aria-selected="true" data-rj-tab="chapters">
          Chapters <span class="rj-tab-badge" id="rj-badge-chapters" hidden>0</span>
        </button>
        <button type="button" class="rj-tab" role="tab" aria-selected="false" data-rj-tab="bounties">
          Daily Bounties <span class="rj-tab-badge" id="rj-badge-bounties" hidden>0</span>
        </button>
        <button type="button" class="rj-tab" role="tab" aria-selected="false" data-rj-tab="milestones">
          Crypt Milestones <span class="rj-tab-badge" id="rj-badge-milestones" hidden>0</span>
        </button>
        <button type="button" class="rj-tab" role="tab" aria-selected="false" data-rj-tab="achievements">
          Achievements <span class="rj-tab-badge" id="rj-badge-achievements" hidden>0</span>
        </button>
      </div>

      <div class="rj-save-error" id="rj-save-error" hidden>
        <span id="rj-save-error-msg">Could not save reward.</span>
        <button type="button" id="rj-save-retry" class="rj-task-btn is-claim">Retry save</button>
      </div>

      <div class="rj-pane" data-rj-pane="chapters">
        <div class="rj-rank-strip" id="rj-rank-strip"></div>
        <p class="rj-summary" id="rj-summary"></p>
        <div class="rj-tasks" id="rj-tasks"></div>
        <section class="rj-unlocks" id="rj-unlocks">
          <h3>Chapter Completion Unlocks</h3>
          <ul id="rj-unlocks-list"></ul>
        </section>
      </div>

      <div class="rj-pane" data-rj-pane="bounties" hidden>
        <p class="rj-summary" id="rj-bounties-summary">Complete rotating daily bounties for Grave Marks and Adventurer Rank EXP. Resets daily at local midnight.</p>
        <div class="rj-tasks" id="rj-bounties-list"></div>
      </div>

      <div class="rj-pane" data-rj-pane="milestones" hidden>
        <p class="rj-summary">Independent Crypt milestones reward Grave Marks, Adventurer Rank EXP, and unlock Boss Raid &amp; Battle Arena without blocking regional exploration.</p>
        <div class="rj-tasks" id="rj-milestones-list"></div>
      </div>

      <div class="rj-pane" data-rj-pane="achievements" hidden>
        <p class="rj-summary">Optional tutorials and endgame achievements grant one-time rewards and Adventurer Rank EXP toward higher ranks.</p>
        <div class="rj-tasks" id="rj-achievements-list"></div>
      </div>
    </div>
  `;
  appRoot.append(journal);

  const rankPill = tracker.querySelector<HTMLElement>('#qt-rank-pill')!;
  const chapterEl = tracker.querySelector<HTMLElement>('#qt-chapter')!;
  const claimDotEl = tracker.querySelector<HTMLElement>('#qt-claim-dot')!;
  const rankXpFillEl = tracker.querySelector<HTMLElement>('#qt-rank-xp-fill')!;
  const bodyEl = tracker.querySelector<HTMLElement>('#qt-body')!;
  const taskTitleEl = tracker.querySelector<HTMLElement>('#qt-task-title')!;
  const progressTextEl = tracker.querySelector<HTMLElement>('#qt-progress-text')!;
  const barFillEl = tracker.querySelector<HTMLElement>('#qt-bar-fill')!;
  const rewardEl = tracker.querySelector<HTMLElement>('#qt-reward')!;
  const actionBtn = tracker.querySelector<HTMLButtonElement>('#quest-tracker-action')!;
  const headBtn = tracker.querySelector<HTMLButtonElement>('#quest-tracker-head')!;
  const retryRow = tracker.querySelector<HTMLElement>('#qt-retry-row')!;
  const retryMsg = tracker.querySelector<HTMLElement>('#qt-retry-msg')!;
  const retryBtn = tracker.querySelector<HTMLButtonElement>('#qt-retry-btn')!;

  const rjChapter = journal.querySelector<HTMLElement>('#rj-chapter')!;
  const rjTitle = journal.querySelector<HTMLElement>('#rank-journal-title')!;
  const rjRankName = journal.querySelector<HTMLElement>('#rj-rank-name')!;
  const rjXpText = journal.querySelector<HTMLElement>('#rj-xp-text')!;
  const rjXpFill = journal.querySelector<HTMLElement>('#rj-xp-fill')!;
  const rjNextMilestone = journal.querySelector<HTMLElement>('#rj-next-milestone')!;
  const rjTitlesRow = journal.querySelector<HTMLElement>('#rj-titles-row')!;
  const rjStrip = journal.querySelector<HTMLElement>('#rj-rank-strip')!;
  const rjSummary = journal.querySelector<HTMLElement>('#rj-summary')!;
  const rjTasks = journal.querySelector<HTMLElement>('#rj-tasks')!;
  const rjUnlocks = journal.querySelector<HTMLElement>('#rj-unlocks')!;
  const rjUnlocksList = journal.querySelector<HTMLElement>('#rj-unlocks-list')!;
  const rjBountiesList = journal.querySelector<HTMLElement>('#rj-bounties-list')!;
  const rjMilestonesList = journal.querySelector<HTMLElement>('#rj-milestones-list')!;
  const rjAchievementsList = journal.querySelector<HTMLElement>('#rj-achievements-list')!;
  const rjClose = journal.querySelector<HTMLButtonElement>('#rj-close')!;
  const rjReplayBtn = journal.querySelector<HTMLButtonElement>('#rj-replay-tutorial')!;
  const rjSaveError = journal.querySelector<HTMLElement>('#rj-save-error')!;
  const rjSaveErrorMsg = journal.querySelector<HTMLElement>('#rj-save-error-msg')!;
  const rjSaveRetry = journal.querySelector<HTMLButtonElement>('#rj-save-retry')!;
  const badgeChapters = journal.querySelector<HTMLElement>('#rj-badge-chapters')!;
  const badgeBounties = journal.querySelector<HTMLElement>('#rj-badge-bounties')!;
  const badgeMilestones = journal.querySelector<HTMLElement>('#rj-badge-milestones')!;
  const badgeAchievements = journal.querySelector<HTMLElement>('#rj-badge-achievements')!;
  const tabBtns = Array.from(journal.querySelectorAll<HTMLButtonElement>('[data-rj-tab]'));
  const panes = Array.from(journal.querySelectorAll<HTMLElement>('[data-rj-pane]'));

  let toastTimer: number | undefined;
  let claiming = false;
  let failedClaimTaskId: string | null = null;

  function setTab(tab: JournalTab): void {
    for (const btn of tabBtns) {
      const isCurrent = btn.dataset.rjTab === tab;
      btn.classList.toggle('is-active', isCurrent);
      btn.setAttribute('aria-selected', String(isCurrent));
    }
    for (const pane of panes) {
      pane.hidden = pane.dataset.rjPane !== tab;
    }
  }

  function showToast(title: string, subtitle: string): void {
    toast.innerHTML = `<strong>${title}</strong><span>${subtitle}</span>`;
    toast.hidden = false;
    toast.classList.add('is-visible');
    if (toastTimer !== undefined) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.classList.remove('is-visible');
      toastTimer = window.setTimeout(() => { toast.hidden = true; }, 300);
    }, 4200);
  }

  async function handleClaim(taskId: string): Promise<void> {
    if (claiming) return;
    claiming = true;
    failedClaimTaskId = null;
    const prevRank = store.state.adventurerRank;
    const prevChapter = store.state.journalChapter;
    try {
      const res = await store.commit((p) => claimRankTask(p, taskId));
      if (res.ok) {
        const nextRank = store.state.adventurerRank;
        const nextChapter = store.state.journalChapter;
        if (nextRank > prevRank) {
          const status = adventurerRankFromXp(store.state.adventurerRankXp, nextRank);
          const prevCh = getChapterDef(Math.min(6, prevChapter));
          const unlockHint = nextChapter > prevChapter && prevCh.unlocksText.length
            ? `Unlocked: ${prevCh.unlocksText.join(', ')}`
            : `Reached Adventurer Rank ${status.rank}!`;
          showToast(`Rank Up! Rank ${status.rank} · ${status.tier.name}`, unlockHint);
        } else if (nextChapter > prevChapter) {
          const prevCh = getChapterDef(Math.min(6, prevChapter));
          showToast(
            `${prevCh.chapter} Complete!`,
            prevCh.unlocksText.length ? `Unlocked: ${prevCh.unlocksText.join(', ')}` : 'New content unlocked.',
          );
        } else {
          showToast('Reward Claimed!', 'Adventurer Rank EXP & rewards added.');
        }
      } else if (res.reason === 'save-failed') {
        failedClaimTaskId = taskId;
      }
    } catch {
      failedClaimTaskId = taskId;
    } finally {
      claiming = false;
      refresh();
    }
  }

  async function handleClaimBounty(bountyId: string): Promise<void> {
    if (claiming) return;
    claiming = true;
    failedClaimTaskId = null;
    const prevRank = store.state.adventurerRank;
    try {
      const res = await store.commit((p) => claimDailyBounty(p, bountyId));
      if (res.ok) {
        const nextRank = store.state.adventurerRank;
        if (nextRank > prevRank) {
          const status = adventurerRankFromXp(store.state.adventurerRankXp, nextRank);
          const hint = status.tier.milestoneLabel ?? `Reached Adventurer Rank ${status.rank}!`;
          showToast(`Rank Up! Rank ${status.rank} · ${status.tier.name}`, hint);
        } else {
          showToast('Bounty Claimed!', 'Daily Rank EXP & Grave Marks added.');
        }
      }
    } finally {
      claiming = false;
      refresh();
    }
  }

  function renderBountyCards(bounties: EvaluatedDailyBounty[]): string {
    return bounties.map((b) => {
      const pct = Math.round((b.current / Math.max(1, b.target)) * 100);
      const marks = bountyMarksReward(b.def);
      const btnHtml = b.claimed
        ? `<span class="rj-task-done">Claimed ✓</span>`
        : b.canClaim
          ? `<button type="button" class="rj-task-btn is-claim" data-claim-bounty="${b.def.id}">Claim Reward</button>`
          : `<button type="button" class="rj-task-btn" data-go-target="${b.def.goTarget}">${b.def.goLabel}</button>`;
      return `
        <div class="rj-task-card ${b.claimed ? 'is-claimed' : b.canClaim ? 'is-claimable' : ''}">
          <div class="rj-task-main">
            <div class="rj-task-top">
              <strong>${b.def.title}</strong>
              <span>${b.current} / ${b.target}</span>
            </div>
            <p>${b.def.description}</p>
            <div class="qt-bar"><i style="width:${pct}%"></i></div>
            <div class="rj-task-rewards">
              <span class="qt-reward-chip"><img src="${GRAVE_MARK_URL}" width="12" height="12" alt="">+${marks}</span>
              <span class="qt-reward-chip is-xp">+${bountyRankXpReward(b.def, store.state.journalChapter)} Rank XP</span>
            </div>
          </div>
          <div class="rj-task-cta">${btnHtml}</div>
        </div>
      `;
    }).join('');
  }

  function formatRewardHtml(task: EvaluatedTask['def']): string {
    const parts: string[] = [];
    const marks = taskMarksReward(task);
    if (marks > 0) {
      parts.push(`<span class="qt-reward-chip"><img src="${GRAVE_MARK_URL}" width="12" height="12" alt="">+${marks}</span>`);
    }
    if (task.reward.rankXp > 0) {
      parts.push(`<span class="qt-reward-chip is-xp">+${task.reward.rankXp} Rank XP</span>`);
    }
    if (task.reward.cyanCrystals && task.reward.cyanCrystals > 0) {
      parts.push(`<span class="qt-reward-chip is-crystal">+${task.reward.cyanCrystals} Cyan</span>`);
    }
    if (task.reward.purpleCrystals && task.reward.purpleCrystals > 0) {
      parts.push(`<span class="qt-reward-chip is-crystal">+${task.reward.purpleCrystals} Purple</span>`);
    }
    if (task.reward.itemId) {
      const resolved = task.reward.itemId === 'starter-weapon'
        ? starterWeaponForHero(store.state.starterHeroId)
        : task.reward.itemId;
      const eq = getEquipmentDef(resolved);
      if (eq) parts.push(`<span class="qt-reward-chip is-item">+ ${eq.name}</span>`);
    }
    if (task.reward.title) {
      parts.push(`<span class="qt-reward-chip is-title">Title: ${task.reward.title}</span>`);
    }
    if (task.unlockNote) {
      parts.push(`<span class="qt-reward-chip is-unlock">Unlocks ${task.unlockNote}</span>`);
    }
    return parts.join(' ');
  }

  function renderTaskCards(tasks: EvaluatedTask[], emptyText: string): string {
    if (tasks.length === 0) {
      return `<div class="rj-complete-note">${emptyText}</div>`;
    }
    return tasks.map((t) => {
      const pct = Math.round((t.current / Math.max(1, t.target)) * 100);
      const btnHtml = t.claimed
        ? `<span class="rj-task-done">Claimed ✓</span>`
        : t.canClaim
          ? `<button type="button" class="rj-task-btn is-claim" data-claim-task="${t.def.id}">Claim Reward</button>`
          : `<button type="button" class="rj-task-btn" data-go-target="${t.def.goTarget}">${t.def.goLabel}</button>`;
      return `
        <div class="rj-task-card ${t.claimed ? 'is-claimed' : t.canClaim ? 'is-claimable' : ''}">
          <div class="rj-task-main">
            <div class="rj-task-top">
              <strong>${t.def.stepCode ? `${t.def.stepCode} · ` : ''}${t.def.title}</strong>
              <span>${t.current} / ${t.target}</span>
            </div>
            <p>${t.def.description}</p>
            <div class="qt-bar"><i style="width:${pct}%"></i></div>
            <div class="rj-task-rewards">${formatRewardHtml(t.def)}</div>
          </div>
          <div class="rj-task-cta">${btnHtml}</div>
        </div>
      `;
    }).join('');
  }

  function renderJournal(): void {
    const p = store.state;
    const xpStatus = adventurerRankFromXp(p.adventurerRankXp, p.adventurerRank);
    const allChaptersDone = p.journalChapter >= JOURNAL_ALL_CHAPTERS_DONE;
    const chDef = getChapterDef(Math.min(MAX_JOURNAL_CHAPTER, p.journalChapter));

    rjChapter.textContent = allChaptersDone ? 'ADVENTURER’S JOURNAL · ALL CHAPTERS COMPLETE' : chDef.chapter.toUpperCase();
    rjTitle.textContent = 'Adventurer’s Journal';
    rjRankName.textContent = `Rank ${xpStatus.rank} · ${xpStatus.tier.name}`;
    rjXpText.textContent = xpStatus.isMax
      ? `MAX RANK · ${xpStatus.totalXp} EXP`
      : `${xpStatus.xpIntoRank} / ${xpStatus.xpForNextRank} EXP (Total ${xpStatus.totalXp})`;
    const xpPct = xpStatus.isMax
      ? 100
      : Math.round((xpStatus.xpIntoRank / Math.max(1, xpStatus.xpForNextRank)) * 100);
    rjXpFill.style.width = `${xpPct}%`;

    const nextMilestone = ADVENTURER_RANK_TIERS.find((t) => t.rank > xpStatus.rank && t.milestoneLabel);
    if (nextMilestone?.milestoneLabel) {
      rjNextMilestone.hidden = false;
      rjNextMilestone.textContent = `Next Rank Milestone · Rank ${nextMilestone.rank}: ${nextMilestone.milestoneLabel}`;
    } else {
      rjNextMilestone.hidden = true;
    }

    // Earned Title badges (click to equip/unequip display title)
    if (p.earnedTitles.length > 0) {
      rjTitlesRow.hidden = false;
      rjTitlesRow.innerHTML = `<span class="rj-titles-label">Titles:</span>` + p.earnedTitles.map((t) => {
        const active = p.activeTitle === t;
        return `<button type="button" class="rj-title-chip ${active ? 'is-active' : ''}" data-select-title="${t}" title="${active ? 'Active title' : 'Click to display title'}">${t}${active ? ' ★' : ''}</button>`;
      }).join('');
    } else {
      rjTitlesRow.hidden = true;
    }

    // Tab badges
    const counts = countClaimableJournalTasks(p);
    badgeChapters.textContent = String(counts.chapters);
    badgeChapters.hidden = counts.chapters === 0;
    badgeBounties.textContent = String(counts.bounties);
    badgeBounties.hidden = counts.bounties === 0;
    badgeMilestones.textContent = String(counts.milestones);
    badgeMilestones.hidden = counts.milestones === 0;
    badgeAchievements.textContent = String(counts.achievements);
    badgeAchievements.hidden = counts.achievements === 0;

    // Failed save banner
    if (failedClaimTaskId) {
      rjSaveError.hidden = false;
      rjSaveErrorMsg.textContent = 'Reward save failed. Your claim is safe — click Retry save to try again.';
    } else {
      rjSaveError.hidden = true;
    }

    // Chapters tab
    rjStrip.innerHTML = JOURNAL_CHAPTERS.map((c) => {
      const cls = c.rank < p.journalChapter ? 'is-done' : c.rank === p.journalChapter ? 'is-current' : 'is-future';
      return `<span class="rj-rank-node ${cls}" title="${c.chapter}">Ch.${c.rank}</span>`;
    }).join('');
    rjSummary.textContent = allChaptersDone
      ? 'All six chapters complete! Every region and Guild War is open to your command.'
      : chDef.summary;

    const chapterTasks = evaluateRankTasks(p, p.journalChapter);
    rjTasks.innerHTML = renderTaskCards(
      chapterTasks,
      `You have completed all Main Chapters. Continue claiming Daily Bounties, Crypt Milestones, and Achievements to reach Rank ${MAX_ADVENTURER_RANK} · Master of the Lantern!`,
    );

    if (!allChaptersDone && chDef.unlocksText.length > 0) {
      rjUnlocks.hidden = false;
      rjUnlocksList.innerHTML = chDef.unlocksText.map((u) => `<li>${u}</li>`).join('');
    } else {
      rjUnlocks.hidden = true;
    }

    // Daily Bounties tab
    const bounties = evaluateDailyBounties(p, localDateKey());
    rjBountiesList.innerHTML = renderBountyCards(bounties);

    // Crypt Milestones tab
    const milestones = evaluateCryptMilestones(p);
    rjMilestonesList.innerHTML = renderTaskCards(milestones, 'No Crypt milestones available yet.');

    // Achievements tab — show available achievements (claimable first, then in-progress, then claimed)
    const allAchievements = evaluateAchievements(p);
    const visibleAchievements = allAchievements
      .filter((t) => t.available || t.claimed || t.canClaim)
      .sort((a, b) => {
        const score = (x: EvaluatedTask) => (x.canClaim ? 0 : !x.claimed ? 1 : 2);
        return score(a) - score(b);
      });
    const hiddenCount = allAchievements.length - visibleAchievements.length;
    const achHtml = renderTaskCards(visibleAchievements, 'Unlock new modes to reveal optional achievements.');
    rjAchievementsList.innerHTML = hiddenCount > 0
      ? `${achHtml}<p class="rj-hidden-note">+ ${hiddenCount} more achievement${hiddenCount === 1 ? '' : 's'} will appear as you unlock additional modes.</p>`
      : achHtml;
  }

  function refresh(): void {
    const p = store.state;
    const xpStatus = adventurerRankFromXp(p.adventurerRankXp, p.adventurerRank);
    const counts = countClaimableJournalTasks(p);

    rankPill.textContent = `Rank ${xpStatus.rank}`;
    chapterEl.textContent = xpStatus.tier.name;
    claimDotEl.textContent = String(counts.total);
    claimDotEl.hidden = counts.total === 0;
    headBtn.setAttribute('aria-label', counts.total > 0
      ? `Open Adventurer’s Journal, ${counts.total} rewards ready to claim`
      : 'Open Adventurer’s Journal');

    const xpPct = xpStatus.isMax
      ? 100
      : Math.round((xpStatus.xpIntoRank / Math.max(1, xpStatus.xpForNextRank)) * 100);
    rankXpFillEl.style.width = `${xpPct}%`;

    const active = getActiveObjective(p);
    if (!active) {
      bodyEl.hidden = true;
      tracker.classList.remove('is-claimable');
    } else {
      bodyEl.hidden = false;
      taskTitleEl.textContent = active.def.stepCode
        ? `${active.def.stepCode} · ${active.def.title}`
        : active.def.title;
      progressTextEl.textContent = `${active.current} / ${active.target}`;
      const pct = Math.round((active.current / Math.max(1, active.target)) * 100);
      barFillEl.style.width = `${pct}%`;
      rewardEl.innerHTML = formatRewardHtml(active.def);
      tracker.classList.toggle('is-claimable', active.canClaim);
      actionBtn.classList.toggle('is-claim', active.canClaim);
      actionBtn.textContent = active.canClaim ? 'Claim Reward' : active.def.goLabel;
      actionBtn.dataset.taskId = active.def.id;
      actionBtn.dataset.canClaim = String(active.canClaim);
      actionBtn.dataset.goTarget = active.def.goTarget;
    }

    if (failedClaimTaskId) {
      retryRow.hidden = false;
      retryMsg.textContent = 'Save failed.';
    } else {
      retryRow.hidden = true;
    }

    if (journal.open) renderJournal();
  }

  headBtn.addEventListener('click', () => openJournal());
  rjClose.addEventListener('click', () => journal.close());
  journal.addEventListener('click', (event) => {
    if (event.target === journal) journal.close();
  });

  for (const btn of tabBtns) {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.rjTab as JournalTab | undefined;
      if (tab) setTab(tab);
    });
  }

  rjReplayBtn.addEventListener('click', () => {
    void store.commit((p) => resetTutorialForReplay(p, false)).then(() => {
      journal.close();
      onReplayTutorial?.();
    });
  });

  actionBtn.addEventListener('click', () => {
    if (actionBtn.dataset.canClaim === 'true' && actionBtn.dataset.taskId) {
      void handleClaim(actionBtn.dataset.taskId);
    } else if (actionBtn.dataset.goTarget) {
      onGoTarget(actionBtn.dataset.goTarget as TaskGoTarget);
    }
  });

  retryBtn.addEventListener('click', () => {
    if (failedClaimTaskId) void handleClaim(failedClaimTaskId);
  });
  rjSaveRetry.addEventListener('click', () => {
    if (failedClaimTaskId) void handleClaim(failedClaimTaskId);
  });

  journal.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const claimBtn = event.target.closest<HTMLButtonElement>('[data-claim-task]');
    if (claimBtn?.dataset.claimTask) {
      void handleClaim(claimBtn.dataset.claimTask);
      return;
    }
    const bountyBtn = event.target.closest<HTMLButtonElement>('[data-claim-bounty]');
    if (bountyBtn?.dataset.claimBounty) {
      void handleClaimBounty(bountyBtn.dataset.claimBounty);
      return;
    }
    const goBtn = event.target.closest<HTMLButtonElement>('[data-go-target]');
    if (goBtn?.dataset.goTarget) {
      journal.close();
      onGoTarget(goBtn.dataset.goTarget as TaskGoTarget);
      return;
    }
    const titleBtn = event.target.closest<HTMLButtonElement>('[data-select-title]');
    if (titleBtn?.dataset.selectTitle) {
      const picked = titleBtn.dataset.selectTitle;
      const next = store.state.activeTitle === picked ? null : picked;
      void store.commit((p) => setActiveTitle(p, next));
    }
  });

  function openJournal(tab?: JournalTab): void {
    if (tab) setTab(tab);
    renderJournal();
    if (!journal.open) journal.showModal();
  }

  store.onChange(() => refresh());
  onDevConfigChange(() => refresh());
  refresh();

  return { refresh, openJournal };
}
