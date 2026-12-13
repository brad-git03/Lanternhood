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
import { featureLockTooltip, isFeatureUnlocked, type FeatureId } from '../sim/featureGates';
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

const JOURNAL_SECTIONS = {
  chapters: 'Chapters',
  bounties: 'Daily Bounties',
  milestones: 'Crypt Milestones',
  achievements: 'Achievements',
} as const;

export type JournalTab = 'overview' | keyof typeof JOURNAL_SECTIONS;

const ACHIEVEMENT_FEATURES: Partial<Record<TaskGoTarget, FeatureId>> = {
  'fields-01': 'fields',
  workers: 'workers',
  crypt: 'crypt',
  raids: 'raids',
  'boss-raid': 'bossRaid',
  'guild-war': 'guildWar',
};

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
  journal.className = 'rank-journal-dialog';
  journal.setAttribute('aria-labelledby', 'rank-journal-title');
  journal.innerHTML = `
    <div class="scroll-sheet rank-journal-sheet">
      <header class="rj-header">
        <h2 id="rank-journal-title" tabindex="-1">Adventurer’s Journal</h2>
        <button type="button" id="rj-close" class="rj-close-btn" aria-label="Close journal">×</button>
      </header>

      <div class="rj-xp-panel" id="rj-rank">
        <div class="rj-xp-top">
          <strong id="rj-rank-name">Rank 1 · Lantern Initiate</strong>
          <span id="rj-xp-text"></span>
        </div>
        <div class="rj-xp-bar" aria-hidden="true"><i id="rj-xp-fill"></i></div>
      </div>
      <div class="rj-section-header" id="rj-section-header" hidden>
        <button type="button" class="rj-back" data-rj-tab="overview"><span aria-hidden="true">‹</span> Back to Overview</button>
        <h3 id="rj-section-title" tabindex="-1"></h3>
      </div>

      <div class="rj-save-error" id="rj-save-error" hidden>
        <span id="rj-save-error-msg">Could not save reward.</span>
        <button type="button" id="rj-save-retry" class="rj-task-btn highlight">Retry save</button>
      </div>

      <div class="rj-pane" data-rj-pane="overview">
        <section class="rj-next-quest" id="rj-next-quest" aria-labelledby="rj-next-heading"></section>
        <nav aria-labelledby="rj-browse-title">
          <h3 id="rj-browse-title">Browse the Journal</h3>
          <div class="rj-section-grid">
            ${Object.entries(JOURNAL_SECTIONS).map(([id, label]) => `
              <button type="button" class="rj-section-tile" data-rj-tab="${id}">
                <span>${label}</span>
                <span class="rj-section-count" id="rj-badge-${id}" hidden></span>
              </button>
            `).join('')}
          </div>
        </nav>
        <details class="rj-details">
          <summary>Rank details and guide</summary>
          <div id="rj-next-milestone" hidden></div>
          <div class="rj-titles-row" id="rj-titles-row" hidden></div>
          <button type="button" id="rj-replay-tutorial" class="rj-mini-btn">Replay Guide</button>
        </details>
      </div>

      <div class="rj-pane" data-rj-pane="chapters" hidden>
        <div class="rj-rank-strip" id="rj-rank-strip"></div>
        <h4 id="rj-chapter"></h4>
        <p class="rj-summary" id="rj-summary"></p>
        <div class="rj-tasks" id="rj-tasks"></div>
        <section class="rj-unlocks" id="rj-unlocks">
          <h3>Chapter Completion Unlocks</h3>
          <ul id="rj-unlocks-list"></ul>
        </section>
      </div>

      <div class="rj-pane" data-rj-pane="bounties" hidden>
        <p class="rj-summary" id="rj-bounties-summary">New bounties arrive at local midnight.</p>
        <div class="rj-tasks" id="rj-bounties-list"></div>
      </div>

      <div class="rj-pane" data-rj-pane="milestones" hidden>
        <p class="rj-summary">Clear Crypt levels to earn rewards and unlock new activities.</p>
        <div class="rj-tasks" id="rj-milestones-list"></div>
      </div>

      <div class="rj-pane" data-rj-pane="achievements" hidden>
        <div id="rj-achievements-list"></div>
        <details class="rj-details" id="rj-completed" hidden>
          <summary id="rj-completed-label"></summary>
          <ul id="rj-completed-list"></ul>
        </details>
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
  const rjSheet = journal.querySelector<HTMLElement>('.rank-journal-sheet')!;
  const rjRank = journal.querySelector<HTMLElement>('#rj-rank')!;
  const rjSectionHeader = journal.querySelector<HTMLElement>('#rj-section-header')!;
  const rjSectionTitle = journal.querySelector<HTMLElement>('#rj-section-title')!;
  const rjNextQuest = journal.querySelector<HTMLElement>('#rj-next-quest')!;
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
  const rjCompleted = journal.querySelector<HTMLDetailsElement>('#rj-completed')!;
  const rjCompletedLabel = journal.querySelector<HTMLElement>('#rj-completed-label')!;
  const rjCompletedList = journal.querySelector<HTMLElement>('#rj-completed-list')!;
  const rjClose = journal.querySelector<HTMLButtonElement>('#rj-close')!;
  const rjReplayBtn = journal.querySelector<HTMLButtonElement>('#rj-replay-tutorial')!;
  const rjSaveError = journal.querySelector<HTMLElement>('#rj-save-error')!;
  const rjSaveErrorMsg = journal.querySelector<HTMLElement>('#rj-save-error-msg')!;
  const rjSaveRetry = journal.querySelector<HTMLButtonElement>('#rj-save-retry')!;
  const rewardBadges = Array.from(journal.querySelectorAll<HTMLElement>('.rj-section-count'));
  const panes = Array.from(journal.querySelectorAll<HTMLElement>('[data-rj-pane]'));

  let toastTimer: number | undefined;
  let claiming = false;
  let failedClaimTaskId: string | null = null;
  let overviewHtml = '';
  let achievementsHtml = '';

  function setTab(tab: JournalTab): void {
    rjRank.hidden = tab !== 'overview';
    rjSectionHeader.hidden = tab === 'overview';
    rjSectionTitle.textContent = tab === 'overview' ? '' : JOURNAL_SECTIONS[tab];
    for (const pane of panes) {
      pane.hidden = pane.dataset.rjPane !== tab;
    }
    rjSheet.scrollTop = 0;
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
      if (journal.open && failedClaimTaskId) rjSaveRetry.focus();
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
          ? `<button type="button" class="rj-task-btn highlight" data-claim-bounty="${b.def.id}">Claim Reward</button>`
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
              <span class="qt-reward-chip"><img src="${GRAVE_MARK_URL}" width="12" height="12" alt="">+${marks} Grave Marks</span>
              <span class="qt-reward-chip is-xp">+${bountyRankXpReward(b.def, store.state.journalChapter)} Rank XP</span>
            </div>
          </div>
          <div class="rj-task-cta">${btnHtml}</div>
        </div>
      `;
    }).join('');
  }

  function formatRewardHtml(task: EvaluatedTask['def'], showNames = false): string {
    const parts: string[] = [];
    const marks = taskMarksReward(task);
    if (marks > 0) {
      parts.push(`<span class="qt-reward-chip"><img src="${GRAVE_MARK_URL}" width="12" height="12" alt="">+${marks}${showNames ? ' Grave Marks' : ''}</span>`);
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

  function taskAction(t: EvaluatedTask, primary = false): string {
    if (t.claimed) return '<span class="rj-task-done">Claimed ✓</span>';
    if (t.canClaim) {
      return `<button type="button" class="rj-task-btn highlight" data-claim-task="${t.def.id}">Claim reward</button>`;
    }
    const feature = t.def.kind === 'achievement' ? ACHIEVEMENT_FEATURES[t.def.goTarget] : undefined;
    if (feature && !isFeatureUnlocked(feature, store.state)) {
      return `<span class="rj-lock-note">${featureLockTooltip(feature)}</span>`;
    }
    const resolvedGo = t.def.resolveGo
      ? t.def.resolveGo(store.state)
      : { target: t.def.goTarget, label: t.def.goLabel };
    return `<button type="button" class="rj-task-btn${primary ? ' highlight' : ''}" data-go-target="${resolvedGo.target}">${resolvedGo.label}</button>`;
  }

  function objectiveProgress(t: EvaluatedTask): string {
    return `<div class="rj-objective-progress">
      <progress aria-label="Objective progress" value="${t.current}" max="${t.target}"></progress>
      <span>${t.current} of ${t.target}</span>
    </div>`;
  }

  function renderOverview(chapterTasks: EvaluatedTask[]): void {
    const task = chapterTasks.find((t) => !t.claimed);
    const html = task
      ? `<span class="rj-quest-label">${task.canClaim ? 'Reward ready' : 'Next main quest'}</span>
         <h3 id="rj-next-heading">${task.def.title}</h3>
         <p>${task.def.description}</p>
         ${!task.canClaim && task.target > 1 ? objectiveProgress(task) : ''}
         ${task.canClaim ? `<div class="rj-task-rewards">${formatRewardHtml(task.def, true)}</div>` : ''}
         ${taskAction(task, true)}`
      : '<h3 id="rj-next-heading">Main chapters complete</h3><p>Browse the Journal for more goals and rewards.</p>';
    if (overviewHtml !== html) {
      overviewHtml = html;
      rjNextQuest.innerHTML = html;
    }
  }

  function renderAchievements(): void {
    const tasks = evaluateAchievements(store.state);
    const claimed = tasks.filter((t) => t.claimed);
    const ready = tasks.filter((t) => t.available && t.canClaim);
    const inProgress = tasks.filter((t) => t.available && !t.claimed && !t.canClaim);
    const suggested = inProgress.find((t) => {
      const feature = ACHIEVEMENT_FEATURES[t.def.goTarget];
      return !feature || isFeatureUnlocked(feature, store.state);
    });
    const others = inProgress.filter((t) => t !== suggested);
    const card = (t: EvaluatedTask) => `
      <article class="rj-achievement${t.canClaim ? ' is-claimable' : ''}">
        <h5>${t.def.title}</h5>
        ${t.canClaim ? '' : `<p>${t.def.description}</p>`}
        ${!t.canClaim && t.target > 1 ? objectiveProgress(t) : ''}
        ${!t.canClaim && t.def.id === 'ach-right-element'
          ? '<details class="rj-details"><summary>How to do this</summary>Try a Holy attack against a Skeleton.</details>'
          : ''}
        <div class="rj-task-rewards">${formatRewardHtml(t.def, true)}</div>
        ${taskAction(t)}
      </article>`;
    const section = (title: string, entries: EvaluatedTask[]) => entries.length
      ? `<section class="rj-achievement-group"><h4>${title}</h4>
           <div class="rj-tasks">${entries.map(card).join('')}</div>
         </section>`
      : '';
    const html = ready.length || inProgress.length
      ? section('Ready to claim', ready) + section('Suggested next', suggested ? [suggested] : [])
        + section(suggested ? 'More achievements' : 'Available achievements', others)
      : claimed.length
        ? '<p class="rj-summary">You’re caught up on available achievements.</p>'
        : `<div class="rj-complete-note">
             <p>Keep going in Chapter 1 to unlock achievements.</p>
             <button type="button" class="rj-task-btn" data-rj-tab="chapters">Go to Chapters</button>
           </div>`;
    if (achievementsHtml !== html) {
      achievementsHtml = html;
      rjAchievementsList.innerHTML = html;
    }
    rjCompleted.hidden = claimed.length === 0;
    rjCompletedLabel.textContent = `Completed (${claimed.length})`;
    rjCompletedList.innerHTML = claimed.map((t) => `<li>${t.def.title}</li>`).join('');
  }

  function renderTaskCards(tasks: EvaluatedTask[], emptyText: string): string {
    if (tasks.length === 0) {
      return `<div class="rj-complete-note">${emptyText}</div>`;
    }
    return tasks.map((t) => {
      const pct = Math.round((t.current / Math.max(1, t.target)) * 100);
      return `
        <div class="rj-task-card ${t.claimed ? 'is-claimed' : t.canClaim ? 'is-claimable' : ''}">
          <div class="rj-task-main">
            <div class="rj-task-top">
              <strong>${t.def.stepCode ? `${t.def.stepCode} · ` : ''}${t.def.title}</strong>
              <span>${t.current} / ${t.target}</span>
            </div>
            <p>${t.def.description}</p>
            <div class="qt-bar"><i style="width:${pct}%"></i></div>
            <div class="rj-task-rewards">${formatRewardHtml(t.def, true)}</div>
          </div>
          <div class="rj-task-cta">${taskAction(t)}</div>
        </div>
      `;
    }).join('');
  }

  function renderJournal(): void {
    const focused = document.activeElement;
    const p = store.state;
    const xpStatus = adventurerRankFromXp(p.adventurerRankXp, p.adventurerRank);
    const allChaptersDone = p.journalChapter >= JOURNAL_ALL_CHAPTERS_DONE;
    const chDef = getChapterDef(Math.min(MAX_JOURNAL_CHAPTER, p.journalChapter));

    rjChapter.textContent = allChaptersDone ? 'All chapters complete' : chDef.chapter;
    rjRankName.textContent = `Rank ${xpStatus.rank} · ${xpStatus.tier.name}`;
    rjXpText.textContent = xpStatus.isMax
      ? `Max rank · ${xpStatus.totalXp} Rank XP`
      : `${xpStatus.xpIntoRank} / ${xpStatus.xpForNextRank} Rank XP`;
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

    const counts = countClaimableJournalTasks(p);
    for (const badge of rewardBadges) {
      const key = badge.id.slice('rj-badge-'.length) as keyof typeof JOURNAL_SECTIONS;
      const count = counts[key];
      badge.textContent = `${count} reward${count === 1 ? '' : 's'} ready`;
      badge.hidden = count === 0;
    }

    // Failed save banner
    if (failedClaimTaskId) {
      rjSaveError.hidden = false;
      rjSaveErrorMsg.textContent = 'Could not save your reward.';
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
    renderOverview(chapterTasks);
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

    renderAchievements();
    if (journal.open && focused && !focused.isConnected) {
      const fallback = rjSectionHeader.hidden ? rjNextQuest.querySelector('button') ?? rjTitle : rjSectionTitle;
      (failedClaimTaskId ? rjSaveRetry : fallback).focus({ preventScroll: true });
    }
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
      const resolvedGo = active.def.resolveGo
        ? active.def.resolveGo(p)
        : { target: active.def.goTarget, label: active.def.goLabel };
      actionBtn.classList.toggle('is-claim', active.canClaim);
      actionBtn.textContent = active.canClaim ? 'Claim Reward' : resolvedGo.label;
      actionBtn.dataset.taskId = active.def.id;
      actionBtn.dataset.canClaim = String(active.canClaim);
      actionBtn.dataset.goTarget = resolvedGo.target;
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
    const tab = event.target.closest<HTMLButtonElement>('[data-rj-tab]')?.dataset.rjTab as JournalTab | undefined;
    if (tab) {
      setTab(tab);
      (tab === 'overview' ? rjTitle : rjSectionTitle).focus({ preventScroll: true });
      return;
    }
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

  function openJournal(tab: JournalTab = 'overview'): void {
    setTab(tab);
    renderJournal();
    if (!journal.open) journal.showModal();
    (tab === 'overview' ? rjTitle : rjSectionTitle).focus({ preventScroll: true });
  }

  store.onChange(() => refresh());
  onDevConfigChange(() => refresh());
  refresh();

  return { refresh, openJournal };
}
