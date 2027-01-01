// Compact HUD Objective Tracker + Tabbed Adventurer's Journal modal
// (Main Chapters I–V, Crypt Milestones, Optional & Endgame Achievements, and Adventurer Rank EXP).

import { GOLD_COIN_URL, GRAVE_MARK_URL, ITEM_ICON_URLS, MENU_ICON_URLS } from '../game/assets';
import journalEmblem from '../../assets/ui/logo/lanternhood-emblem.png';
import huntArt from '../../assets/cards/earthlime.webp';
import achievementsIcon from '../../assets/ui/menu-icons/status-cartoon.png';
import type { ProgressionStore } from '../game/save';
import {
  ADVENTURER_RANK_TIERS,
  adventurerRankFromXp,
  bountyGoldReward,
  bountyRankXpReward,
  canPromoteAdventurerRank,
  countClaimableJournalTasks,
  evaluateAchievements,
  evaluateCryptMilestones,
  evaluateDailyBounties,
  evaluateRankTasks,
  evaluateTutorialTasks,
  getActiveObjective,
  getChapterDef,
  JOURNAL_CHAPTERS,
  localDateKey,
  MAX_ADVENTURER_RANK,
  RANK_TASK_BY_ID,
  starterWeaponForHero,
  taskMarksReward,
  type EvaluatedDailyBounty,
  type EvaluatedTask,
  type TaskGoTarget,
} from '../sim/adventurerRank';
import { SCOUT_INTRO, WORLD_ONE_FINISH, WORLD_ONE_RECORDS, worldOneComplete } from '../sim/worldOne';
import { onDevConfigChange } from '../sim/devConfig';
import { getEquipmentDef } from '../sim/equipment';
import { featureLockTooltip, isFeatureUnlocked, type FeatureId } from '../sim/featureGates';
import { DROP_NAME } from '../sim/gacha';
import { claimDailyBounty, claimRankTask, continueToChapterTwo, resetTutorialForReplay, setActiveTitle } from '../sim/progression';
import { CLASS_LEGACIES, legacyHasMaterials, legacyHuntComplete } from '../sim/classLegacy';
import { evaluateLanternQuest, LANTERN_QUEST_NPCS, LANTERN_QUESTS, type LanternQuestNpc } from '../sim/lanternQuests';
import { getItemMeta, MONSTERS } from '../sim/monsters';
import { lanternQuestCards } from './lanternQuests';
import { classLegacyCards } from './classLegacy';
import { createQuestPinStore, hudToggleSwitchHtml } from './questTrackerPins';
import './journal.css';

export interface QuestTrackerOptions {
  appRoot: HTMLElement;
  questHost: HTMLElement;
  store: ProgressionStore;
  onGoTarget: (target: TaskGoTarget) => void;
  onVisitQuestNpc: (npc: LanternQuestNpc) => void;
  onFindClassLegacyNpc: (id: string) => void;
  onReplayTutorial?: () => void;
}

export interface QuestTrackerHandle {
  refresh: () => void;
  openJournal: (tab?: JournalTab) => void;
}

const JOURNAL_SECTIONS = {
  chapters: 'Chapters',
  quests: 'Lanternhold Quests',
  bounties: 'Daily Bounties',
  milestones: 'Crypt Milestones',
  achievements: 'Achievements',
} as const;

export type JournalTab = 'overview' | keyof typeof JOURNAL_SECTIONS;

const JOURNAL_TABS = {
  overview: { label: 'Overview', icon: MENU_ICON_URLS.home },
  quests: { label: 'Quests', icon: MENU_ICON_URLS.map },
  bounties: { label: 'Bounties', icon: MENU_ICON_URLS.raid },
  achievements: { label: 'Achievements', icon: achievementsIcon },
} as const;
type JournalPane = keyof typeof JOURNAL_TABS;

const JOURNAL_SECTION_TARGETS = {
  chapters: { pane: 'quests', heading: 'rj-chapter' },
  quests: { pane: 'quests', heading: 'rj-lantern-heading' },
  milestones: { pane: 'achievements', heading: 'rj-milestones-heading' },
  achievements: { pane: 'achievements', heading: 'rj-achievements-heading' },
  bounties: { pane: 'bounties', heading: 'rj-bounties-heading' },
} as const;

const OBJECTIVE_TABS = { chapter: 'chapters', tutorial: 'chapters', milestone: 'milestones', achievement: 'achievements' } as const;
const CHAPTER_CHECKPOINT_PIN_ID = 'chapter-1-checkpoint';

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
  questHost,
  store,
  onGoTarget,
  onVisitQuestNpc,
  onFindClassLegacyNpc,
  onReplayTutorial,
}: QuestTrackerOptions): QuestTrackerHandle {
  const tracker = document.createElement('aside');
  tracker.id = 'quest-tracker';
  tracker.className = 'quest-tracker';
  tracker.setAttribute('aria-label', 'Quest tracker');
  tracker.innerHTML = `
    <header class="qt-header">
      <button type="button" id="quest-tracker-head" class="qt-head" aria-label="Open Adventurer’s Journal"
        aria-haspopup="dialog" aria-controls="rank-journal-modal">
        <span class="qt-chapter" id="qt-chapter">Lantern Initiate</span>
        <span class="qt-claim-dot" id="qt-claim-dot" hidden>0</span>
        <span class="qt-journal-link">Journal <span aria-hidden="true">›</span></span>
      </button>
    </header>
    <div id="qt-body">
      <section class="qt-section" id="qt-main" aria-labelledby="qt-main-heading">
        <h2 class="qt-section-title" id="qt-main-heading">Main Quest</h2>
        <div class="qt-title-row">
          <button type="button" class="qt-task-title" id="qt-task-title" aria-haspopup="dialog"></button>
          <span class="qt-progress-text" id="qt-progress-text"></span>
          <button type="button" class="qt-remove-btn" id="qt-main-remove" aria-label="Remove quest from mini card" title="Remove from mini card" hidden>×</button>
        </div>
        <ul class="qt-objectives" id="qt-main-objectives" hidden></ul>
        <div class="qt-claim-state is-complete" id="qt-main-ready" hidden>READY TO CLAIM</div>
        <button type="button" id="quest-tracker-action" class="qt-action-btn" hidden></button>
      </section>
      <section class="qt-section" id="qt-lantern" aria-labelledby="qt-lantern-heading" hidden>
        <h2 class="qt-section-title" id="qt-lantern-heading">Lanternhold Quests</h2>
        <ul class="qt-quest-list" id="qt-lantern-list"></ul>
        <button type="button" class="qt-view-all" id="qt-view-all" aria-haspopup="dialog" hidden>View all in Journal</button>
      </section>
      <section class="qt-section" id="qt-legacy" aria-labelledby="qt-legacy-heading" hidden>
        <h2 class="qt-section-title" id="qt-legacy-heading">Class Legacy</h2>
        <ul class="qt-quest-list" id="qt-legacy-list"></ul>
      </section>
      <section class="qt-section qt-empty" id="qt-empty" hidden>
        <p class="qt-empty-text">No quests pinned</p>
        <button type="button" class="qt-action-btn" id="qt-open-journal-btn">Open Journal</button>
      </section>
      <div class="qt-retry-row" id="qt-retry-row" role="status" hidden>
        <span>Save failed.</span>
        <button type="button" id="qt-retry-btn" class="qt-retry-btn">Retry save</button>
      </div>
    </div>
  `;
  questHost.append(tracker);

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
    <div class="rank-journal-sheet">
      <header class="rj-header">
        <img class="rj-emblem" src="${journalEmblem}" alt="">
        <h2 id="rank-journal-title" tabindex="-1">Adventurer’s Journal</h2>
        <div class="rj-xp-panel">
          <div class="rj-xp-top">
            <strong id="rj-rank-name">Rank 1 · Lantern Initiate</strong>
            <span id="rj-xp-text"></span>
          </div>
          <progress class="rj-xp-bar" id="rj-xp-fill" aria-labelledby="rj-xp-text" value="0" max="100"></progress>
        </div>
        <button type="button" id="rj-close" class="rj-close-btn" aria-label="Close journal">×</button>
      </header>

      <nav class="rj-tabs" aria-label="Journal sections" role="tablist">
        ${Object.entries(JOURNAL_TABS).map(([id, { label, icon }]) => `
          <button type="button" class="rj-tab" id="rj-tab-${id}" data-rj-tab="${id}" role="tab"
            aria-controls="rj-pane-${id}" aria-selected="${id === 'overview'}" tabindex="${id === 'overview' ? 0 : -1}">
            <img src="${icon}" alt=""><span>${label}</span>
            ${id === 'overview' ? '' : `<span class="rj-section-count" id="rj-badge-${id}" hidden></span>`}
          </button>
        `).join('')}
      </nav>

      <div class="rj-scroll">
      <div class="rj-save-error" id="rj-save-error" hidden>
        <span id="rj-save-error-msg">Could not save reward.</span>
        <button type="button" id="rj-save-retry" class="rj-task-btn highlight">Retry save</button>
      </div>

      <p class="rj-claim-feedback" id="rj-claim-feedback" role="status" hidden></p>
      <div class="rj-pane" id="rj-pane-overview" data-rj-pane="overview" role="tabpanel" aria-labelledby="rj-tab-overview" tabindex="0">
        <section class="rj-next-quest" id="rj-next-quest" aria-labelledby="rj-next-heading"></section>
        <section class="rj-reward-summary" aria-labelledby="rj-reward-heading">
          <img src="${MENU_ICON_URLS.bag}" alt="">
          <div><h3 id="rj-reward-heading">Rewards</h3><p id="rj-reward-note"></p></div>
          <button class="rj-task-btn" type="button" id="rj-view-rewards" hidden>View reward</button>
        </section>
        <details class="rj-details">
          <summary>Rank details and guide</summary>
          <div id="rj-next-milestone" hidden></div>
          <div class="rj-titles-row" id="rj-titles-row" hidden></div>
          <button type="button" id="rj-replay-tutorial" class="rj-mini-btn">Replay Guide</button>
        </details>
      </div>

      <div class="rj-pane" id="rj-pane-quests" data-rj-pane="quests" role="tabpanel" aria-labelledby="rj-tab-quests" tabindex="0" hidden>
        <div class="rj-group-heading">
          <h3>Main Story</h3>
          <button class="rj-task-btn" type="button" data-rj-section="quests">Lanternhold Quests ↓</button>
        </div>
        <div class="rj-rank-strip" id="rj-rank-strip"></div>
        <h4 id="rj-chapter" tabindex="-1"></h4>
        <p class="rj-summary" id="rj-summary"></p>
        <div id="rj-story-reveal" class="rj-complete-note" aria-live="polite" hidden></div>
        <div class="rj-tasks" id="rj-tasks"></div>
        <section class="rj-unlocks" id="rj-unlocks">
          <h3>Chapter Completion Unlocks</h3>
          <ul id="rj-unlocks-list"></ul>
        </section>
        <section class="rj-subsection" aria-labelledby="rj-lantern-heading">
          <h3 id="rj-lantern-heading" tabindex="-1">Lanternhold Quests</h3>
          <p class="rj-summary">Talk to people in Lanternhold to take quests and collect their rewards.</p>
          <div class="rj-tasks" id="rj-lantern-quests"></div>
        </section>
        <section class="rj-subsection" aria-labelledby="rj-legacy-heading">
          <h3 id="rj-legacy-heading">Class Legacy</h3>
          <div class="rj-tasks" id="rj-class-legacies"></div>
        </section>
      </div>

      <div class="rj-pane" id="rj-pane-bounties" data-rj-pane="bounties" role="tabpanel" aria-labelledby="rj-tab-bounties" tabindex="0" hidden>
        <h3 id="rj-bounties-heading" tabindex="-1">Daily Bounties</h3>
        <p class="rj-summary" id="rj-bounties-summary">New bounties arrive at local midnight.</p>
        <div class="rj-tasks" id="rj-bounties-list"></div>
      </div>

      <div class="rj-pane" id="rj-pane-achievements" data-rj-pane="achievements" role="tabpanel" aria-labelledby="rj-tab-achievements" tabindex="0" hidden>
        <div class="rj-group-heading">
          <h3 id="rj-achievements-heading" tabindex="-1">Achievements</h3>
          <button class="rj-task-btn" type="button" data-rj-section="milestones">Crypt Milestones ↓</button>
        </div>
        <div id="rj-achievements-list"></div>
        <details class="rj-details" id="rj-completed" hidden>
          <summary id="rj-completed-label"></summary>
          <ul id="rj-completed-list"></ul>
        </details>
        <section class="rj-subsection" aria-labelledby="rj-milestones-heading">
          <h3 id="rj-milestones-heading" tabindex="-1">Crypt Milestones</h3>
          <p class="rj-summary">Clear Crypt levels to earn milestone rewards.</p>
          <div class="rj-tasks" id="rj-milestones-list"></div>
        </section>
      </div>
      </div>
    </div>
  `;
  appRoot.append(journal);

  const chapterEl = tracker.querySelector<HTMLElement>('#qt-chapter')!;
  const claimDotEl = tracker.querySelector<HTMLElement>('#qt-claim-dot')!;
  const mainSection = tracker.querySelector<HTMLElement>('#qt-main')!;
  const mainHeading = tracker.querySelector<HTMLElement>('#qt-main-heading')!;
  const mainReady = tracker.querySelector<HTMLElement>('#qt-main-ready')!;
  const taskTitleEl = tracker.querySelector<HTMLButtonElement>('#qt-task-title')!;
  const progressTextEl = tracker.querySelector<HTMLElement>('#qt-progress-text')!;
  const mainObjectivesEl = tracker.querySelector<HTMLElement>('#qt-main-objectives')!;
  const mainRemoveBtn = tracker.querySelector<HTMLButtonElement>('#qt-main-remove')!;
  const lanternSection = tracker.querySelector<HTMLElement>('#qt-lantern')!;
  const lanternList = tracker.querySelector<HTMLElement>('#qt-lantern-list')!;
  const legacySection = tracker.querySelector<HTMLElement>('#qt-legacy')!;
  const legacyList = tracker.querySelector<HTMLElement>('#qt-legacy-list')!;
  const emptySection = tracker.querySelector<HTMLElement>('#qt-empty')!;
  const openJournalBtn = tracker.querySelector<HTMLButtonElement>('#qt-open-journal-btn')!;
  const viewAll = tracker.querySelector<HTMLButtonElement>('#qt-view-all')!;
  const actionBtn = tracker.querySelector<HTMLButtonElement>('#quest-tracker-action')!;
  const headBtn = tracker.querySelector<HTMLButtonElement>('#quest-tracker-head')!;
  const retryRow = tracker.querySelector<HTMLElement>('#qt-retry-row')!;
  const retryBtn = tracker.querySelector<HTMLButtonElement>('#qt-retry-btn')!;

  const rjChapter = journal.querySelector<HTMLElement>('#rj-chapter')!;
  const rjTitle = journal.querySelector<HTMLElement>('#rank-journal-title')!;
  const rjScroll = journal.querySelector<HTMLElement>('.rj-scroll')!;
  const rjNextQuest = journal.querySelector<HTMLElement>('#rj-next-quest')!;
  const rjRewardHeading = journal.querySelector<HTMLElement>('#rj-reward-heading')!;
  const rjRewardNote = journal.querySelector<HTMLElement>('#rj-reward-note')!;
  const rjViewRewards = journal.querySelector<HTMLButtonElement>('#rj-view-rewards')!;
  const rjClaimFeedback = journal.querySelector<HTMLElement>('#rj-claim-feedback')!;
  const rjRankName = journal.querySelector<HTMLElement>('#rj-rank-name')!;
  const rjXpText = journal.querySelector<HTMLElement>('#rj-xp-text')!;
  const rjXpFill = journal.querySelector<HTMLProgressElement>('#rj-xp-fill')!;
  const rjNextMilestone = journal.querySelector<HTMLElement>('#rj-next-milestone')!;
  const rjTitlesRow = journal.querySelector<HTMLElement>('#rj-titles-row')!;
  const rjStrip = journal.querySelector<HTMLElement>('#rj-rank-strip')!;
  const rjSummary = journal.querySelector<HTMLElement>('#rj-summary')!;
  const rjTasks = journal.querySelector<HTMLElement>('#rj-tasks')!;
  const storyReveal = journal.querySelector<HTMLElement>('#rj-story-reveal')!;
  const rjUnlocks = journal.querySelector<HTMLElement>('#rj-unlocks')!;
  const rjUnlocksList = journal.querySelector<HTMLElement>('#rj-unlocks-list')!;
  const rjBountiesList = journal.querySelector<HTMLElement>('#rj-bounties-list')!;
  const rjLanternQuests = journal.querySelector<HTMLElement>('#rj-lantern-quests')!;
  const rjClassLegacies = journal.querySelector<HTMLElement>('#rj-class-legacies')!;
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
  const tabs = Array.from(journal.querySelectorAll<HTMLButtonElement>('.rj-tab'));
  const panes = Array.from(journal.querySelectorAll<HTMLElement>('[data-rj-pane]'));

  const pins = createQuestPinStore();
  let toastTimer: number | undefined;
  let claiming = false;
  let failedClaimTaskId: string | null = null;
  let overviewHtml = '';
  let achievementsHtml = '';
  let lanternQuestsHtml = '';
  let classLegaciesHtml = '';
  let trackedQuestsHtml = '';
  let trackedLegaciesHtml = '';
  let activePane: JournalPane = 'overview';

  function setTab(tab: JournalPane): void {
    activePane = tab;
    for (const pane of panes) {
      pane.hidden = pane.dataset.rjPane !== tab;
    }
    for (const button of tabs) {
      const selected = button.dataset.rjTab === tab;
      button.tabIndex = selected ? 0 : -1;
      button.setAttribute('aria-selected', String(selected));
    }
    rjScroll.scrollTop = 0;
  }

  function focusSection(section: keyof typeof JOURNAL_SECTION_TARGETS, taskId?: string): void {
    const { pane, heading } = JOURNAL_SECTION_TARGETS[section];
    const card = taskId && journal.querySelector<HTMLElement>(
      `[data-rj-pane="${pane}"] [data-journal-task="${CSS.escape(taskId)}"]`,
    );
    const target = card || journal.querySelector<HTMLElement>(`#${heading}`)!;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'nearest' });
  }

  function showToast(title: string, subtitle: string): void {
    if (journal.open) {
      rjClaimFeedback.hidden = false;
      rjClaimFeedback.textContent = `${title} ${subtitle}`;
    }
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
        const story = RANK_TASK_BY_ID[taskId]?.storyBeats;
        if (story?.length) {
          const closingBeat = story[story.length - 1];
          storyReveal.textContent = closingBeat.text;
          storyReveal.hidden = false;
          if (!journal.open) openJournal('chapters');
        }
        const nextRank = store.state.adventurerRank;
        const nextChapter = store.state.journalChapter;
        if (nextRank > prevRank) {
          const status = adventurerRankFromXp(store.state.adventurerRankXp, nextRank);
          const prevCh = getChapterDef(prevChapter);
          const unlockHint = nextChapter > prevChapter && prevCh.unlocksText.length
            ? `Unlocked: ${prevCh.unlocksText.join(', ')}`
            : `Reached Adventurer Rank ${status.rank}!`;
          showToast(`Rank Up! Rank ${status.rank} · ${status.tier.name}`, unlockHint);
        } else if (nextChapter > prevChapter) {
          const prevCh = getChapterDef(prevChapter);
          showToast(
            `${prevCh.chapter} Complete!`,
            prevCh.unlocksText.length ? `Unlocked: ${prevCh.unlocksText.join(', ')}` : 'New content unlocked.',
          );
        } else if (taskId === WORLD_ONE_FINISH) {
          showToast('World I Complete · The Last Light', 'Protector of the Last Light');
        } else if (taskId.startsWith('r1-')) {
          showToast('Lesson complete', 'The First Spark');
        } else {
          showToast('Journal updated', 'Progress saved.');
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

  async function handleContinue(): Promise<void> {
    if (claiming) return;
    claiming = true;
    try {
      const result = await store.commit(continueToChapterTwo);
      if (result.ok) {
        showToast('Chapter II unlocked', 'Workers and Gloamroot Forest are available.');
      } else if (result.reason === 'save-failed') {
        showToast('Could not continue', 'Try Continue to Chapter II again.');
      } else {
        showToast('Chapter I checkpoint', 'Claim all Chapter I rewards and deploy two heroes.');
      }
    } catch {
      showToast('Could not continue', 'Try Continue to Chapter II again.');
    } finally {
      claiming = false;
      refresh();
      if (journal.open) journal.querySelector<HTMLButtonElement>('[data-continue-chapter]')?.focus();
    }
  }

  function renderBountyCards(bounties: EvaluatedDailyBounty[]): string {
    return bounties.map((b) => {
      const pct = Math.round((b.current / Math.max(1, b.target)) * 100);
      const gold = bountyGoldReward(b.def);
      const btnHtml = b.claimed
        ? `<span class="rj-task-done">Claimed ✓</span>`
        : b.canClaim
          ? `<button type="button" class="rj-task-btn highlight" data-claim-bounty="${b.def.id}">Claim Reward</button>`
          : `<button type="button" class="rj-task-btn" data-go-target="${b.def.goTarget}">${b.def.goLabel}</button>`;
      return `
        <div class="rj-task-card ${b.claimed ? 'is-claimed' : b.canClaim ? 'is-claimable' : ''}" data-journal-task="${b.def.id}" tabindex="-1">
          <div class="rj-task-main">
            <div class="rj-task-top">
              <strong>${b.def.title}</strong>
              <span>${b.current} / ${b.target}</span>
            </div>
            <p>${b.def.description}</p>
            <div class="qt-bar"><i style="width:${pct}%"></i></div>
            <div class="rj-task-rewards">
              <span class="qt-reward-chip"><img src="${GOLD_COIN_URL}" width="12" height="12" alt="">+${gold.toLocaleString()} Gold</span>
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
      parts.push(`<span class="qt-reward-chip"><img src="${GRAVE_MARK_URL}" width="12" height="12" alt="">+${marks} Grave Marks</span>`);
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
      const icon = ITEM_ICON_URLS[resolved];
      if (eq) parts.push(`<span class="qt-reward-chip is-item">${icon ? `<img src="${icon}" width="16" height="16" alt="">` : ''}${eq.name}</span>`);
    }
    for (const [id, quantity] of Object.entries(task.reward.extraItems ?? {})) {
      const icon = ITEM_ICON_URLS[id];
      parts.push(`<span class="qt-reward-chip is-item">${icon ? `<img src="${icon}" width="16" height="16" alt="">` : ''}${quantity} ${DROP_NAME[id] ?? id}</span>`);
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
      const label = t.def.kind === 'tutorial' ? 'Complete lesson' : t.def.storyBeats ? 'Continue story' : 'Claim reward';
      return `<button type="button" class="rj-task-btn highlight" data-claim-task="${t.def.id}">${label}</button>`;
    }
    if (t.def.questNpc) {
      return `<button type="button" class="rj-task-btn" data-lq-npc="${t.def.questNpc}">${t.def.goLabel}</button>`;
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

  function renderRequirementsList(
    reqs: readonly { label: string; current: number; target: number; consumes?: boolean }[],
    claimed: boolean,
    ulClass: string,
    countClass = '',
  ): string {
    const cls = countClass ? ` class="${countClass}"` : '';
    return `<ul class="${ulClass}">${reqs.map(({ label, current, target, consumes }) => {
      const done = claimed || current >= target;
      const shown = claimed ? target : Math.min(current, target);
      const tag = consumes ? ' (turns in)' : '';
      return `<li${done ? ' class="is-complete"' : ''}><span>${label}${tag}</span><strong${cls}>${shown.toLocaleString()}/${target.toLocaleString()}</strong></li>`;
    }).join('')}</ul>`;
  }

  function renderOverview(task: EvaluatedTask | null, chapterTitle: string): void {
    const firstHunt = task?.def.id === 'r1-hunt-fields-01';
    const context = task?.def.kind === 'chapter'
      ? `Main Quest · ${chapterTitle.split(' · ')[0]}`
      : task?.def.kind === 'milestone' ? 'Crypt Milestone' : 'Achievement';
    const art = firstHunt ? huntArt : task?.def.kind === 'chapter' ? MENU_ICON_URLS.map : achievementsIcon;
    const checkpoint = store.state.journalChapter === 1 && canPromoteAdventurerRank(store.state);
    const html = checkpoint
      ? `<div class="rj-feature-copy">${chapterCheckpointHtml()}</div>`
      : task
      ? `<div class="rj-feature-copy">
           <span class="rj-quest-label">${context}</span>
           <h3 id="rj-next-heading">${task.def.title}</h3>
           <p>${task.def.description}</p>
           ${task.requirements?.length ? renderRequirementsList(task.requirements, task.claimed, 'lq-objectives') : ''}
           <div class="rj-feature-progress">
             <span class="rj-progress-state${task.canClaim ? ' is-ready' : ''}">${task.canClaim ? 'Ready to claim' : 'In progress'}</span>
             <span id="rj-feature-count">${task.current.toLocaleString()} of ${task.target.toLocaleString()}${firstHunt ? ' defeated' : ' complete'}</span>
             <progress value="${task.current}" max="${task.target}" aria-labelledby="rj-next-heading rj-feature-count"></progress>
           </div>
           <div class="rj-task-rewards">${formatRewardHtml(task.def)}</div>
           ${taskAction(task, true)}
         </div>
         <img class="rj-feature-art${firstHunt ? ' is-illustration' : ''}" src="${art}" alt="">`
      : '<div class="rj-feature-copy"><h3 id="rj-next-heading">You’re all caught up</h3><p>Check Bounties for new daily goals.</p></div>';
    if (overviewHtml !== html) {
      overviewHtml = html;
      rjNextQuest.innerHTML = html;
    }
  }

  function chapterCheckpointHtml(): string {
    const deployed = Math.min(store.state.activeParty.length, 2);
    const ready = deployed === 2;
    return `<h3>Chapter I Checkpoint</h3>
      <p>✓ Chapter I rewards claimed, including the Gate Scout’s patrol.</p>
      <p>Heroes deployed ${deployed}/2</p>
      ${ready ? '<button type="button" class="rj-task-btn highlight" data-continue-chapter>Continue to Chapter II</button>'
        : '<button type="button" class="rj-task-btn" data-go-target="deploy-party">Deploy a second hero</button>'}`;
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
      <article class="rj-achievement${t.canClaim ? ' is-claimable' : ''}" data-journal-task="${t.def.id}" tabindex="-1">
        <h5>${t.def.title}</h5>
        ${t.canClaim ? '' : `<p>${t.def.description}</p>`}
        ${!t.canClaim && t.target > 1 ? objectiveProgress(t) : ''}
        ${!t.canClaim && t.def.id === 'ach-right-element'
          ? '<details class="rj-details"><summary>How to do this</summary>Try a Holy attack against a Skeleton.</details>'
          : ''}
        <div class="rj-task-rewards">${formatRewardHtml(t.def)}</div>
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
             <button type="button" class="rj-task-btn" data-rj-section="chapters">Go to Main Quests</button>
           </div>`;
    if (achievementsHtml !== html) {
      achievementsHtml = html;
      rjAchievementsList.innerHTML = html;
    }
    rjCompleted.hidden = claimed.length === 0;
    rjCompletedLabel.textContent = `Completed (${claimed.length})`;
    rjCompletedList.innerHTML = claimed.map((t) => `<li>${t.def.title}</li>`).join('');
  }

  function renderTaskCards(tasks: EvaluatedTask[], emptyText: string, showPinToggle = false): string {
    if (tasks.length === 0) {
      return `<div class="rj-complete-note">${emptyText}</div>`;
    }
    return tasks.map((t) => {
      const pct = Math.round((t.current / Math.max(1, t.target)) * 100);
      const hudToggle = showPinToggle && t.available && !t.claimed
        ? hudToggleSwitchHtml(t.def.id, t.def.title, pins.isPinned(t.def.id))
        : '';
      return `
        <div class="rj-task-card ${t.claimed ? 'is-claimed' : t.canClaim ? 'is-claimable' : ''}" data-journal-task="${t.def.id}" tabindex="-1">
          <div class="rj-task-main">
            <div class="rj-task-top">
              <strong>${t.def.stepCode ? `${t.def.stepCode} · ` : ''}${t.def.title}</strong>
              <span class="${t.completed ? 'is-complete' : ''}">${t.current.toLocaleString()} / ${t.target.toLocaleString()}</span>
            </div>
            <p>${t.def.description}</p>
            ${t.requirements?.length ? renderRequirementsList(t.requirements, t.claimed, 'lq-objectives') : ''}
            ${t.claimed && t.def.storyBeats ? '<details><summary>Read story</summary>'
              + t.def.storyBeats.map((beat) => '<p><strong>' + beat.title + '</strong> · ' + beat.text + '</p>').join('')
              + '</details>' : t.canClaim && t.def.id === SCOUT_INTRO ? '<p>' + t.def.storyBeats?.[0]?.text + '</p>' : ''}
            <div class="qt-bar"><i style="width:${pct}%"></i></div>
            <div class="rj-task-rewards">${formatRewardHtml(t.def)}</div>
          </div>
          <div class="rj-task-cta">${hudToggle}${taskAction(t)}</div>
        </div>
      `;
    }).join('');
  }

  function renderJournal(): void {
    const focused = document.activeElement;
    const p = store.state;
    const xpStatus = adventurerRankFromXp(p.adventurerRankXp, p.adventurerRank);
    const allChaptersDone = worldOneComplete(p);
    const chDef = getChapterDef(p.journalChapter);

    rjChapter.textContent = allChaptersDone ? 'World I Complete · The Last Light' : chDef.chapter;
    rjRankName.textContent = `Rank ${xpStatus.rank} · ${xpStatus.tier.name}`;
    rjXpText.textContent = xpStatus.isMax
      ? `Max rank · ${xpStatus.totalXp} Rank XP`
      : `${xpStatus.xpIntoRank} / ${xpStatus.xpForNextRank} Rank XP`;
    const xpPct = xpStatus.isMax
      ? 100
      : Math.round((xpStatus.xpIntoRank / Math.max(1, xpStatus.xpForNextRank)) * 100);
    rjXpFill.value = xpPct;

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
    const readyTownQuests = LANTERN_QUESTS.filter((quest) => evaluateLanternQuest(p, quest).status === 'ready');
    const tabCounts = {
      quests: counts.chapters + readyTownQuests.length,
      bounties: counts.bounties,
      achievements: counts.achievements + counts.milestones,
    };
    for (const [tab, count] of Object.entries(tabCounts)) {
      const badge = journal.querySelector<HTMLElement>(`#rj-badge-${tab}`)!;
      badge.textContent = String(count);
      badge.hidden = count === 0;
      const label = JOURNAL_TABS[tab as keyof typeof tabCounts].label;
      badge.parentElement!.setAttribute('aria-label', count ? `${label}, ${count} reward${count === 1 ? '' : 's'} ready` : label);
    }

    // Failed save banner
    if (failedClaimTaskId) {
      rjSaveError.hidden = false;
      rjSaveErrorMsg.textContent = 'Could not save your reward.';
    } else {
      rjSaveError.hidden = true;
    }

    rjStrip.innerHTML = JOURNAL_CHAPTERS.map((c) => {
      const cls = allChaptersDone || c.rank < p.journalChapter ? 'is-done' : c.rank === p.journalChapter ? 'is-current' : 'is-future';
      return `<span class="rj-rank-node ${cls}" title="${c.chapter}">Ch.${c.rank}</span>`;
    }).join('');
    rjSummary.textContent = allChaptersDone
      ? 'The seals are restored. Lanternhold’s light burns again.'
      : chDef.summary;

    const chapterTasks = evaluateRankTasks(p, p.journalChapter).filter((task) => task.available);
    const openStoryPanels = [...rjTasks.querySelectorAll<HTMLDetailsElement>('details[data-story-panel][open]')]
      .map((panel) => panel.dataset.storyPanel);

    renderOverview(getActiveObjective(p), chDef.chapter);
    const checkpoint = p.journalChapter === 1 && canPromoteAdventurerRank(p);
    const checkpointToggle = checkpoint
      ? `<div class="rj-task-cta">${hudToggleSwitchHtml(CHAPTER_CHECKPOINT_PIN_ID, 'Chapter I Checkpoint', pins.isPinned(CHAPTER_CHECKPOINT_PIN_ID))}</div>`
      : '';
    rjTasks.innerHTML = (checkpoint ? `<article class="rj-task-card"><div class="rj-task-main">${chapterCheckpointHtml()}</div>${checkpointToggle}</article>` : '') + renderTaskCards(
      chapterTasks,
      `Continue claiming Daily Bounties and Achievements to reach Rank ${MAX_ADVENTURER_RANK}.`,
      true,
    ) + `<details class="rj-task-card" data-story-panel="guide"><summary>Tutorial · The First Spark</summary>
      ${renderTaskCards(evaluateTutorialTasks(p), 'Replay Guide to revisit the lessons.', !p.tutorialCompleted)}</details>`
      + `<details class="rj-task-card" data-story-panel="codex"><summary>Story Codex</summary>
      ${WORLD_ONE_RECORDS.slice(0, allChaptersDone ? 6 : p.journalChapter - 1).map(([title, text]) =>
        '<p><strong>' + title + '</strong> · ' + text + '</p>').join('') || '<p>Chapter records appear here as you recover them.</p>'}
      ${JOURNAL_CHAPTERS.filter((chapter) => chapter.rank < p.journalChapter).map((chapter) =>
        '<details><summary>' + chapter.chapter + '</summary>'
        + chapter.tasks.flatMap((task) => task.storyBeats ?? []).map((beat) =>
          '<p><strong>' + beat.title + '</strong> · ' + beat.text + '</p>').join('')
        + '</details>').join('')}</details>`;

    for (const panel of rjTasks.querySelectorAll<HTMLDetailsElement>('details[data-story-panel]')) {
      panel.open = openStoryPanels.includes(panel.dataset.storyPanel);
    }

    if (!allChaptersDone && chDef.unlocksText.length > 0) {
      rjUnlocks.hidden = false;
      rjUnlocksList.innerHTML = chDef.unlocksText.map((u) => `<li>${u}</li>`).join('');
    } else {
      rjUnlocks.hidden = true;
    }

    // Daily Bounties tab
    const bounties = evaluateDailyBounties(p, localDateKey());
    rjBountiesList.innerHTML = renderBountyCards(bounties);

    const sideQuestCards = lanternQuestCards(p, undefined, false, pins.isPinned);
    if (sideQuestCards !== lanternQuestsHtml) {
      lanternQuestsHtml = sideQuestCards;
      rjLanternQuests.innerHTML = sideQuestCards;
    }
    const legacyCards = classLegacyCards(p, pins.isPinned);
    if (legacyCards !== classLegaciesHtml) {
      classLegaciesHtml = legacyCards;
      rjClassLegacies.innerHTML = legacyCards;
    }
    rjClassLegacies.parentElement!.hidden = !legacyCards;

    // Crypt Milestones tab
    const milestones = evaluateCryptMilestones(p);
    rjMilestonesList.closest('section')!.hidden = milestones.length === 0;
    journal.querySelector<HTMLElement>('[data-rj-section="milestones"]')!.hidden = milestones.length === 0;
    rjMilestonesList.innerHTML = renderTaskCards(milestones, 'No Crypt milestones available yet.');

    renderAchievements();
    const readyTotal = counts.total + readyTownQuests.length;
    const readySection = counts.chapters ? 'chapters' : readyTownQuests.length ? 'quests'
      : counts.bounties ? 'bounties' : counts.achievements ? 'achievements' : 'milestones';
    const readyLists = {
      chapters: rjTasks, quests: rjLanternQuests, bounties: rjBountiesList,
      achievements: rjAchievementsList, milestones: rjMilestonesList,
    };
    rjRewardHeading.textContent = readyTotal ? `${readyTotal} reward${readyTotal === 1 ? '' : 's'} ready` : 'Rewards';
    rjRewardNote.textContent = readyTotal
      ? 'View the next reward you can collect.'
      : 'Rewards you can claim will appear here.';
    rjViewRewards.hidden = readyTotal === 0;
    rjViewRewards.dataset.rjSection = readySection;
    rjViewRewards.dataset.rjTask = readyLists[readySection].querySelector<HTMLElement>('.is-claimable')?.dataset.journalTask ?? '';
    if (journal.open && focused && !focused.isConnected) {
      const selectedTab = tabs.find((tab) => tab.dataset.rjTab === activePane);
      const fallback = (activePane === 'overview' && rjNextQuest.querySelector('button')) || selectedTab || rjTitle;
      (failedClaimTaskId ? rjSaveRetry : fallback).focus({ preventScroll: true });
    }
  }

  function refresh(): void {
    const p = store.state;
    const xpStatus = adventurerRankFromXp(p.adventurerRankXp, p.adventurerRank);
    const lanternQuests = LANTERN_QUESTS.map((quest) => evaluateLanternQuest(p, quest));
    const readyQuests = lanternQuests.filter(({ status }) => status === 'ready');
    const trackedQuests = [...readyQuests, ...lanternQuests.filter(({ status }) => status === 'active')];
    const readyCount = countClaimableJournalTasks(p).total + readyQuests.length;

    chapterEl.textContent = xpStatus.tier.name;
    claimDotEl.textContent = String(readyCount);
    claimDotEl.hidden = readyCount === 0;
    headBtn.setAttribute('aria-label', readyCount > 0
      ? `Open Adventurer’s Journal, ${readyCount} rewards ready to claim`
      : 'Open Adventurer’s Journal');

    const guide = !p.tutorialCompleted && evaluateTutorialTasks(p).find((task) => !task.claimed);
    const active = guide || getActiveObjective(p);
    const checkpoint = !guide && p.journalChapter === 1 && canPromoteAdventurerRank(p);
    const mainPinId = checkpoint
      ? CHAPTER_CHECKPOINT_PIN_ID
      : active && (guide || active.def.kind === 'chapter')
        ? active.def.id
        : undefined;
    const mainPinned = !mainPinId || pins.isPinned(mainPinId);
    mainSection.hidden = (!active && !checkpoint) || !mainPinned;
    actionBtn.hidden = checkpoint || !active;
    mainRemoveBtn.hidden = !mainPinId;
    if (mainPinId) {
      mainRemoveBtn.dataset.qtUnpin = mainPinId;
      const removeTitle = checkpoint ? 'Chapter I Checkpoint' : active!.def.title;
      mainRemoveBtn.setAttribute('aria-label', `Remove ${removeTitle} from mini card`);
    } else {
      delete mainRemoveBtn.dataset.qtUnpin;
    }
    delete actionBtn.dataset.npc;
    if (checkpoint) {
      const deployed = Math.min(p.activeParty.length, 2);
      mainHeading.textContent = 'Main Quest';
      taskTitleEl.textContent = 'Chapter I Checkpoint';
      taskTitleEl.dataset.qtTab = 'chapters';
      delete taskTitleEl.dataset.qtTask;
      taskTitleEl.classList.toggle('is-complete', deployed === 2);
      mainReady.hidden = true;
      mainObjectivesEl.hidden = true;
      progressTextEl.hidden = false;
      progressTextEl.classList.toggle('is-complete', deployed === 2);
      progressTextEl.textContent = `${deployed}/2 deployed`;
    } else if (active) {
      mainHeading.textContent = guide ? 'Tutorial' : active.def.kind === 'chapter'
        ? 'Main Story' : JOURNAL_SECTIONS[OBJECTIVE_TABS[active.def.kind]];
      taskTitleEl.textContent = active.def.stepCode
        ? `${active.def.stepCode} · ${active.def.title}`
        : active.def.title;
      taskTitleEl.dataset.qtTab = OBJECTIVE_TABS[active.def.kind];
      taskTitleEl.dataset.qtTask = active.def.id;
      taskTitleEl.classList.toggle('is-complete', active.canClaim);
      mainReady.hidden = !active.canClaim;
      const completed = active.completed;
      if (active.requirements?.length) {
        progressTextEl.hidden = true;
        mainObjectivesEl.hidden = false;
        const reqHtml = active.requirements.map(({ label, current, target, consumes }) => {
          const done = active.claimed || current >= target;
          const shown = active.claimed ? target : Math.min(current, target);
          const tag = consumes ? ' (turns in)' : '';
          return `<li${done ? ' class="is-complete"' : ''}><span>${label}${tag}</span><strong class="qt-progress-text">${shown.toLocaleString()}/${target.toLocaleString()}</strong></li>`;
        }).join('');
        if (mainObjectivesEl.innerHTML !== reqHtml) mainObjectivesEl.innerHTML = reqHtml;
      } else {
        mainObjectivesEl.hidden = true;
        progressTextEl.hidden = false;
        progressTextEl.classList.toggle('is-complete', completed);
        progressTextEl.textContent = `${completed ? '✓ ' : ''}${active.current.toLocaleString()}/${active.target.toLocaleString()}`;
      }
      const resolvedGo = active.def.resolveGo
        ? active.def.resolveGo(p)
        : { target: active.def.goTarget, label: active.def.goLabel };
      actionBtn.classList.toggle('is-claim', active.canClaim);
      actionBtn.textContent = active.canClaim
        ? guide ? 'Complete Lesson' : active.def.storyBeats ? 'Continue Story' : 'Claim Reward'
        : resolvedGo.label;
      if (active.def.questNpc) actionBtn.dataset.npc = active.def.questNpc;
      actionBtn.dataset.taskId = active.def.id;
      actionBtn.dataset.canClaim = String(active.canClaim);
      actionBtn.dataset.goTarget = resolvedGo.target;
    }

    const pinnedLantern = trackedQuests.filter(({ quest }) => pins.isPinned(quest.id));
    const trackedHtml = pinnedLantern.map(({ quest, counts, status }) => `
      <li>
        <div class="qt-title-row">
          <button type="button" class="qt-task-title${status === 'ready' ? ' is-complete' : ''}"
            data-qt-task="${quest.id}" aria-haspopup="dialog">${quest.title}</button>
          <button type="button" class="qt-remove-btn" data-qt-unpin="${quest.id}"
            aria-label="Remove ${quest.title.replace(/"/g, '&quot;')} from mini card" title="Remove from mini card">×</button>
        </div>
        <ul class="qt-objectives">${counts.map(({ label, current, target }) => `
          <li${current >= target ? ' class="is-complete"' : ''}>
            <span>${label}</span><strong class="qt-progress-text">${Math.min(current, target)}/${target}</strong>
          </li>`).join('')}
        </ul>
        ${status === 'ready' ? `<div class="qt-turn-in is-complete">
          <strong class="qt-claim-state">READY TO CLAIM</strong>
          <div>Return to ${LANTERN_QUEST_NPCS[quest.npc].name}</div>
        </div>` : ''}
      </li>`).join('');
    const focusedQuest = lanternList.contains(document.activeElement)
      ? (document.activeElement as HTMLButtonElement).dataset.qtTask : undefined;
    lanternSection.hidden = pinnedLantern.length === 0;
    viewAll.hidden = true;
    if (trackedQuestsHtml !== trackedHtml) {
      trackedQuestsHtml = trackedHtml;
      lanternList.innerHTML = trackedHtml;
      if (focusedQuest) {
        const button = lanternList.querySelector<HTMLButtonElement>(`[data-qt-task="${CSS.escape(focusedQuest)}"]`);
        (button ?? headBtn).focus({ preventScroll: true });
      }
    }

    const pinnedLegacies = CLASS_LEGACIES.flatMap((def) => {
      const entry = p.classLegacies[def.id];
      return entry && entry.stage !== 'completed' && pins.isPinned(def.id) ? [{ def, entry }] : [];
    });
    const legacyHtml = pinnedLegacies.map(({ def, entry }) => {
      const { stage } = entry;
      const huntDone = stage === 'hunting' && legacyHuntComplete(def, entry);
      const gatherDone = stage === 'gathering' && legacyHasMaterials(p, def);
      const isReady = huntDone || gatherDone || stage === 'quiz';
      const rows = stage === 'hunting'
        ? def.hunt.map(({ monster, count }) => ({
            label: MONSTERS[monster].name,
            current: entry.kills[monster] ?? 0,
            target: count,
          }))
        : stage === 'gathering'
          ? Object.entries(def.delivery).map(([id, need]) => ({
              label: getItemMeta(id).name,
              current: p.items[id] ?? 0,
              target: need,
            }))
          : [];
      const paused = !p.activeParty.includes(def.classId);
      return `
        <li>
          <div class="qt-title-row">
            <button type="button" class="qt-task-title${isReady ? ' is-complete' : ''}"
              data-qt-legacy="${def.id}" aria-haspopup="dialog">${def.title}</button>
            <button type="button" class="qt-remove-btn" data-qt-unpin="${def.id}"
              aria-label="Remove ${def.title.replace(/"/g, '&quot;')} from mini card" title="Remove from mini card">×</button>
          </div>
          ${rows.length ? `<ul class="qt-objectives">${rows.map(({ label, current, target }) => `
            <li${current >= target ? ' class="is-complete"' : ''}>
              <span>${label}</span><strong class="qt-progress-text">${Math.min(current, target)}/${target}</strong>
            </li>`).join('')}</ul>` : ''}
          ${paused ? `<div class="qt-turn-in">Deploy ${def.className} to progress</div>` : ''}
          ${isReady ? `<div class="qt-turn-in is-complete">
            <strong class="qt-claim-state">${stage === 'quiz' ? 'TRIAL READY' : 'READY TO REPORT'}</strong>
            <div>Return to ${def.npc.name}</div>
          </div>` : ''}
        </li>`;
    }).join('');
    const focusedLegacy = legacyList.contains(document.activeElement)
      ? (document.activeElement as HTMLButtonElement).dataset.qtLegacy : undefined;
    legacySection.hidden = pinnedLegacies.length === 0;
    if (trackedLegaciesHtml !== legacyHtml) {
      trackedLegaciesHtml = legacyHtml;
      legacyList.innerHTML = legacyHtml;
      if (focusedLegacy) {
        const button = legacyList.querySelector<HTMLButtonElement>(`[data-qt-legacy="${CSS.escape(focusedLegacy)}"]`);
        (button ?? headBtn).focus({ preventScroll: true });
      }
    }

    emptySection.hidden = !(mainSection.hidden && lanternSection.hidden && legacySection.hidden);
    retryRow.hidden = !failedClaimTaskId;

    if (journal.open) renderJournal();
  }

  headBtn.addEventListener('click', () => openJournal());
  openJournalBtn.addEventListener('click', () => openJournal('quests'));
  taskTitleEl.addEventListener('click', () => {
    openJournal(taskTitleEl.dataset.qtTab as JournalTab, taskTitleEl.dataset.qtTask);
  });
  tracker.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const unpinBtn = event.target.closest<HTMLButtonElement>('[data-qt-unpin]');
    if (!unpinBtn?.dataset.qtUnpin) return;
    pins.setPinned(unpinBtn.dataset.qtUnpin, false);
    refresh();
    if (!document.activeElement || !tracker.contains(document.activeElement)) {
      (emptySection.hidden ? headBtn : openJournalBtn).focus({ preventScroll: true });
    }
  });
  lanternList.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const questId = event.target.closest<HTMLButtonElement>('[data-qt-task]')?.dataset.qtTask;
    if (questId) openJournal('quests', questId);
  });
  legacyList.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const legacyId = event.target.closest<HTMLButtonElement>('[data-qt-legacy]')?.dataset.qtLegacy;
    if (legacyId) openJournal('quests', legacyId);
  });
  viewAll.addEventListener('click', () => openJournal('quests'));
  rjClose.addEventListener('click', () => journal.close());
  journal.addEventListener('click', (event) => {
    if (event.target === journal) journal.close();
  });

  journal.querySelector('.rj-tabs')!.addEventListener('keydown', (event: Event) => {
    if (!(event instanceof KeyboardEvent)) return;
    const index = tabs.findIndex((tab) => tab === event.target);
    if (index < 0) return;
    const indices: Record<string, number> = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    if (!Object.hasOwn(indices, event.key)) return;
    event.preventDefault();
    const tab = tabs[indices[event.key]];
    setTab(tab.dataset.rjTab as JournalPane);
    tab.focus();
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
    } else if (actionBtn.dataset.npc) {
      onVisitQuestNpc(actionBtn.dataset.npc as LanternQuestNpc);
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
    const tab = event.target.closest<HTMLButtonElement>('[data-rj-tab]');
    if (tab) {
      setTab(tab.dataset.rjTab as JournalPane);
      tab.focus({ preventScroll: true });
      return;
    }
    const sectionButton = event.target.closest<HTMLButtonElement>('[data-rj-section]');
    if (sectionButton?.dataset.rjSection) {
      const section = sectionButton.dataset.rjSection as keyof typeof JOURNAL_SECTION_TARGETS;
      setTab(JOURNAL_SECTION_TARGETS[section].pane);
      focusSection(section, sectionButton.dataset.rjTask);
      return;
    }
    const toggleBtn = event.target.closest<HTMLButtonElement>('[data-toggle-hud]');
    if (toggleBtn?.dataset.toggleHud) {
      const questId = toggleBtn.dataset.toggleHud;
      pins.toggle(questId);
      refresh();
      journal.querySelector<HTMLButtonElement>(`[data-toggle-hud="${CSS.escape(questId)}"]`)?.focus({ preventScroll: true });
      return;
    }
    const claimBtn = event.target.closest<HTMLButtonElement>('[data-claim-task]');
    if (claimBtn?.dataset.claimTask) {
      void handleClaim(claimBtn.dataset.claimTask);
      return;
    }
    if (event.target.closest('[data-continue-chapter]')) {
      void handleContinue();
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
    const npcBtn = event.target.closest<HTMLButtonElement>('[data-lq-npc]');
    if (npcBtn?.dataset.lqNpc) {
      journal.close();
      onVisitQuestNpc(npcBtn.dataset.lqNpc as LanternQuestNpc);
      return;
    }
    const legacyBtn = event.target.closest<HTMLButtonElement>('[data-legacy-npc]');
    if (legacyBtn?.dataset.legacyNpc) {
      journal.close();
      onFindClassLegacyNpc(legacyBtn.dataset.legacyNpc);
      return;
    }
    const titleBtn = event.target.closest<HTMLButtonElement>('[data-select-title]');
    if (titleBtn?.dataset.selectTitle) {
      const picked = titleBtn.dataset.selectTitle;
      const next = store.state.activeTitle === picked ? null : picked;
      void store.commit((p) => setActiveTitle(p, next));
    }
  });

  function openJournal(tab: JournalTab = 'overview', taskId?: string): void {
    rjClaimFeedback.hidden = true;
    setTab(tab === 'overview' ? tab : JOURNAL_SECTION_TARGETS[tab].pane);
    renderJournal();
    if (!journal.open) journal.showModal();
    if (tab === 'overview') rjTitle.focus({ preventScroll: true });
    else focusSection(tab, taskId);
  }

  store.onChange(() => refresh());
  onDevConfigChange(() => refresh());
  refresh();

  return { refresh, openJournal };
}
