// Guided dimmed-spotlight tutorial for brand-new players (Chapter I click-by-click across HUD & modals)
// plus short contextual unlock spotlights when Shop (Chapter II) and The Crypt (Chapter III) first open.
// Uses a 4-panel dimmed scrim around the exact target element so only the next step is clickable,
// and dynamically mounts inside open native <dialog> modals so the dim stays in the browser top layer.

import type { ProgressionStore } from '../game/save';
import { evaluateRankTasks } from '../sim/adventurerRank';
import { isFeatureUnlocked } from '../sim/featureGates';
import { countClaimableMilestones } from '../sim/monsterAlbum';
import { markContextualSpotlightSeen, setTutorialCompleted } from '../sim/progression';
import type { Location } from './overworld';

export interface TutorialSpotlightOptions {
  appRoot: HTMLElement;
  store: ProgressionStore;
  getLocation: () => Location;
}

export interface TutorialSpotlightHandle {
  refresh: () => void;
  resetWelcome: () => void;
}

interface SpotlightStep {
  mode: 'welcome' | 'spotlight' | 'banner';
  stepLabel: string;
  title: string;
  body: string;
  selector?: string;
  /** Optional contextual spotlight ID (allows a "Got it" button without skipping future tutorials). */
  contextualId?: string;
}

const SKIP_ALL_FLAG = 'skip-all';

export function mountTutorialSpotlight({
  appRoot,
  store,
  getLocation,
}: TutorialSpotlightOptions): TutorialSpotlightHandle {
  const root = document.createElement('div');
  root.id = 'tutorial-spotlight';
  root.className = 'tutorial-spotlight';
  root.hidden = true;
  root.innerHTML = `
    <div class="ts-scrim ts-scrim-top"></div>
    <div class="ts-scrim ts-scrim-left"></div>
    <div class="ts-scrim ts-scrim-right"></div>
    <div class="ts-scrim ts-scrim-bottom"></div>
    <div class="ts-ring" aria-hidden="true"></div>
    <div class="ts-card" role="dialog" aria-live="polite">
      <div class="ts-card-top">
        <span class="ts-step-badge" id="ts-step-badge">STEP 1 OF 3</span>
        <button type="button" id="ts-skip-btn" class="ts-skip-btn">Skip Tutorial</button>
      </div>
      <h3 class="ts-title" id="ts-title"></h3>
      <p class="ts-body" id="ts-body"></p>
      <div class="ts-actions" id="ts-actions" hidden>
        <button type="button" id="ts-got-it-btn" class="ts-got-it-btn" hidden>Got it</button>
        <button type="button" id="ts-start-btn" class="ts-start-btn">Begin First Quest</button>
      </div>
    </div>
  `;
  appRoot.append(root);

  const scrimTop = root.querySelector<HTMLElement>('.ts-scrim-top')!;
  const scrimLeft = root.querySelector<HTMLElement>('.ts-scrim-left')!;
  const scrimRight = root.querySelector<HTMLElement>('.ts-scrim-right')!;
  const scrimBottom = root.querySelector<HTMLElement>('.ts-scrim-bottom')!;
  const ring = root.querySelector<HTMLElement>('.ts-ring')!;
  const card = root.querySelector<HTMLElement>('.ts-card')!;
  const stepBadge = root.querySelector<HTMLElement>('#ts-step-badge')!;
  const titleEl = root.querySelector<HTMLElement>('#ts-title')!;
  const bodyEl = root.querySelector<HTMLElement>('#ts-body')!;
  const actionsEl = root.querySelector<HTMLElement>('#ts-actions')!;
  const startBtn = root.querySelector<HTMLButtonElement>('#ts-start-btn')!;
  const gotItBtn = root.querySelector<HTMLButtonElement>('#ts-got-it-btn')!;
  const skipBtn = root.querySelector<HTMLButtonElement>('#ts-skip-btn')!;

  let dismissedWelcome = false;
  let rafId: number | null = null;
  let currentStep: SpotlightStep | null = null;

  function isDialogOpen(id: string): boolean {
    const el = document.getElementById(id) as HTMLDialogElement | null;
    return Boolean(el && el.open);
  }

  function isElementVisible(el: Element | null): el is HTMLElement {
    if (!(el instanceof HTMLElement)) return false;
    if (el.hidden) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function findFirstVisible(selectors: string[]): string | undefined {
    for (const sel of selectors) {
      if (isElementVisible(document.querySelector(sel))) return sel;
    }
    return undefined;
  }

  function computeChapter1Step(): SpotlightStep | null {
    const p = store.state;
    if (p.tutorialCompleted || p.journalChapter > 1) return null;

    const tasks = evaluateRankTasks(p, 1);
    const t1 = tasks.find((t) => t.def.id === 'r1-hunt-fields-01');
    const t2 = tasks.find((t) => t.def.id === 'r1-equip-weapon');
    const t3 = tasks.find((t) => t.def.id === 'r1-learn-skill');
    const t4 = tasks.find((t) => t.def.id === 'r1-sell-market');
    const t5 = tasks.find((t) => t.def.id === 'r1-level-and-point');
    if (!t1 || !t2 || !t3 || !t4 || !t5) return null;

    const loc = getLocation();
    const mapOpen = isDialogOpen('travel-modal');
    const troopsOpen = isDialogOpen('troops-modal');
    const marketOpen = isDialogOpen('tool-shop-modal');

    if (!dismissedWelcome && t1.current === 0 && !t1.claimed && loc === 'home' && !mapOpen && !troopsOpen && !marketOpen) {
      return {
        mode: 'welcome',
        stepLabel: 'CHAPTER I · BEGINNER GUIDE',
        title: `Welcome, ${p.playerName}!`,
        body: 'Monsters are gathering beyond Emberstead. Follow these 5 quick steps to win your first hunt, equip a weapon, learn a skill, sell loot at the Market, and level up!',
      };
    }

    // Task 1: First Hunt (Tutorial Field)
    if (!t1.claimed) {
      if (t1.canClaim) {
        if (mapOpen) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 1 OF 5 · CLAIM REWARD',
            title: 'Close World Map',
            body: 'First Hunt complete! Close the map so you can claim your starter weapon and loot reward.',
            selector: '#travel-modal .world-map-close',
          };
        }
        return {
          mode: 'spotlight',
          stepLabel: 'STEP 1 OF 5 · CLAIM REWARD',
          title: 'First Hunt Complete!',
          body: 'Click Claim Reward to collect your guaranteed starter weapon, monster drops, Grave Marks, and Rank EXP.',
          selector: '#quest-tracker-action',
        };
      }
      if (loc === 'tutorial' || loc === 'fields') {
        return {
          mode: 'banner',
          stepLabel: 'STEP 1 OF 5 · FIRST HUNT',
          title: `Defeat Monsters in Tutorial Field (${t1.current} / ${t1.target})`,
          body: 'Your hero moves and fights automatically! Watch them battle these starter monsters until 5 are defeated.',
        };
      }
      if (mapOpen) {
        const travelBtn = document.querySelector<HTMLButtonElement>('#travel-modal .world-map-travel');
        const selectedTutorial = document.querySelector('#travel-modal .world-map-label[data-label-for="tutorial"][data-selected]');
        if (selectedTutorial && travelBtn && !travelBtn.disabled) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 1 OF 5 · ENTER TUTORIAL FIELD',
            title: 'Travel to Tutorial Field',
            body: 'Tutorial Field is a small, gentle meadow made for beginners. Click Travel to start your first hunt!',
            selector: '#travel-modal .world-map-travel',
          };
        }
        const pickTutorialSel = findFirstVisible([
          '#travel-modal .world-map-label[data-label-for="tutorial"]',
          '#travel-modal .world-map-row[data-destination="tutorial"]',
        ]);
        if (pickTutorialSel) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 1 OF 5 · SELECT TUTORIAL FIELD',
            title: 'Select Tutorial Field',
            body: 'Click Tutorial Field near Emberstead on the map.',
            selector: pickTutorialSel,
          };
        }
        return {
          mode: 'banner',
          stepLabel: 'STEP 1 OF 5 · PICK TUTORIAL FIELD',
          title: 'Select Tutorial Field',
          body: 'Click Tutorial Field on the map, then click Travel to Tutorial Field.',
        };
      }
      return {
        mode: 'spotlight',
        stepLabel: 'STEP 1 OF 5 · WORLD MAP',
        title: 'Open the World Map',
        body: 'Click the Map icon to travel to Tutorial Field.',
        selector: '#floating-map-btn',
      };
    }

    // Task 2: Armed and Ready (Equip Starter Weapon)
    if (!t2.claimed) {
      if (t2.canClaim) {
        if (troopsOpen) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 2 OF 5 · WEAPON EQUIPPED',
            title: 'Close Troops Panel',
            body: 'Your starter weapon is equipped! Close this panel to claim your reward.',
            selector: '#troops-close',
          };
        }
        return {
          mode: 'spotlight',
          stepLabel: 'STEP 2 OF 5 · CLAIM REWARD',
          title: 'Weapon Equipped!',
          body: 'Click Claim Reward to collect your Grave Marks and Adventurer Rank EXP.',
          selector: '#quest-tracker-action',
        };
      }
      if (troopsOpen) {
        const equipTab = document.getElementById('troops-tab-equipment');
        const onEquipTab = equipTab?.getAttribute('aria-selected') === 'true';
        if (!onEquipTab) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 2 OF 5 · EQUIPMENT TAB',
            title: 'Open Equipment Tab',
            body: 'Click Equipment to view your hero’s gear and starter weapon.',
            selector: '#troops-tab-equipment',
          };
        }
        const inspectorEquipSel = findFirstVisible([
          '#equip-inspector-equip-btn:not(:disabled)',
        ]);
        if (inspectorEquipSel) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 2 OF 5 · EQUIP WEAPON',
            title: 'Equip Your Starter Weapon',
            body: 'Click Equip in the Item Inspector to equip your starter weapon onto your hero.',
            selector: inspectorEquipSel,
          };
        }
        const weaponBtnSel = findFirstVisible([
          '#equip-bag-grid button:not(:disabled)',
          '#equip-bag-grid .equip-bag-item',
        ]);
        if (weaponBtnSel) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 2 OF 5 · EQUIP WEAPON',
            title: 'Select Your Starter Weapon',
            body: 'Click your new starter weapon in the bag to inspect and equip it onto your hero.',
            selector: weaponBtnSel,
          };
        }
        return {
          mode: 'banner',
          stepLabel: 'STEP 2 OF 5 · EQUIP WEAPON',
          title: 'Equip Your Starter Weapon',
          body: 'Select the Weapon slot and click your starter weapon to equip it.',
        };
      }
      return {
        mode: 'spotlight',
        stepLabel: 'STEP 2 OF 5 · OPEN TROOPS',
        title: 'Open Troops to Equip Weapon',
        body: 'Click the Troops icon to open your hero panel and equip your new weapon.',
        selector: '#floating-troops-btn',
      };
    }

    // Task 3: Learn Your First Skill
    if (!t3.claimed) {
      if (t3.canClaim) {
        if (troopsOpen) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 3 OF 5 · SKILL LEARNED',
            title: 'Close Troops Panel',
            body: 'Your new skill is learned and auto-equipped to Hotkey Slot 1! Close this panel to claim your reward.',
            selector: '#troops-close',
          };
        }
        return {
          mode: 'spotlight',
          stepLabel: 'STEP 3 OF 5 · CLAIM REWARD',
          title: 'Skill Learned!',
          body: 'Click Claim Reward to collect your Grave Marks and Adventurer Rank EXP.',
          selector: '#quest-tracker-action',
        };
      }
      if (troopsOpen) {
        const skillsTab = document.getElementById('troops-tab-skills');
        const onSkillsTab = skillsTab?.getAttribute('aria-selected') === 'true';
        if (!onSkillsTab) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 3 OF 5 · SKILLS TAB',
            title: 'Open Skills Tab',
            body: 'Click Skills to open your hero’s Skill Tree and spend your starter Skill Point.',
            selector: '#troops-tab-skills',
          };
        }
        const skillPlusSel = findFirstVisible([
          '#troops-panel-skills [data-skill-plus]:not(:disabled)',
        ]);
        if (skillPlusSel) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 3 OF 5 · LEARN A SKILL',
            title: 'Click + to Learn Skill',
            body: 'Click + to spend your Skill Point! Active skills automatically equip into Hotkey Slot 1 for combat.',
            selector: skillPlusSel,
          };
        }
        const availNodeSel = findFirstVisible([
          '#troops-panel-skills .skill-node.is-available .skill-node-btn',
        ]);
        if (availNodeSel) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 3 OF 5 · PICK A SKILL',
            title: 'Select an Available Skill',
            body: 'Click this available skill in the Skill Tree to preview it and reveal its + button.',
            selector: availNodeSel,
          };
        }
        return {
          mode: 'banner',
          stepLabel: 'STEP 3 OF 5 · LEARN A SKILL',
          title: 'Spend Your Skill Point',
          body: 'Click + on any available skill in the Skill Tree to unlock it.',
        };
      }
      return {
        mode: 'spotlight',
        stepLabel: 'STEP 3 OF 5 · LEARN A SKILL',
        title: 'Open Troops to Add a Skill',
        body: 'Your hero starts with 1 Skill Point! Click Troops to open the Skill Tree and learn your first skill.',
        selector: '#floating-troops-btn',
      };
    }

    // Task 4: Sell Loot at the Market (Tool Shop)
    if (!t4.claimed) {
      if (t4.canClaim) {
        if (marketOpen) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 4 OF 5 · LOOT SOLD',
            title: 'Exit Market',
            body: 'Nice trade! Exit the Tool Shop Market so you can claim your reward.',
            selector: '#ts-btn-exit',
          };
        }
        return {
          mode: 'spotlight',
          stepLabel: 'STEP 4 OF 5 · CLAIM REWARD',
          title: 'First Sale Complete!',
          body: 'Click Claim Reward to collect your Grave Marks and Adventurer Rank EXP.',
          selector: '#quest-tracker-action',
        };
      }
      if (marketOpen) {
        const sellTab = document.getElementById('ts-tab-sell');
        const onSellTab = sellTab?.getAttribute('aria-selected') === 'true';
        if (!onSellTab) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 4 OF 5 · SELL TAB',
            title: 'Switch to the Sell Tab',
            body: 'Click Sell to view your monster drops and extra items you can trade for Grave Marks.',
            selector: '#ts-tab-sell',
          };
        }
        const confirmBar = document.getElementById('ts-confirm-bar');
        if (confirmBar && !confirmBar.hidden && isElementVisible(document.getElementById('ts-confirm-sell'))) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 4 OF 5 · CONFIRM SALE',
            title: 'Confirm Selling Loot',
            body: 'Click Confirm Sell to trade your selected monster drops for Grave Marks!',
            selector: '#ts-confirm-sell',
          };
        }
        const sellBtn = document.getElementById('ts-sell-trigger') as HTMLButtonElement | null;
        if (sellBtn && !sellBtn.disabled && isElementVisible(sellBtn)) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 4 OF 5 · SELL ITEMS',
            title: 'Sell Selected Drops',
            body: 'Click Sell to cash in your selected loot for Grave Marks.',
            selector: '#ts-sell-trigger',
          };
        }
        const itemSel = findFirstVisible([
          '#ts-sell-grid .ts-sell-card[data-sell-id="rich-loam"]',
          '#ts-sell-grid .ts-sell-card',
          '#ts-select-all:not(:disabled)',
        ]);
        if (itemSel) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 4 OF 5 · PICK DROPS',
            title: 'Select a Monster Drop',
            body: 'Click a monster drop (like Rich Loam) to select it for sale. Equipped gear is always safe.',
            selector: itemSel,
          };
        }
        return {
          mode: 'banner',
          stepLabel: 'STEP 4 OF 5 · SELL LOOT',
          title: 'Sell a Monster Drop',
          body: 'Select any monster drop in the Sell tab and click Sell to earn Grave Marks.',
        };
      }
      return {
        mode: 'spotlight',
        stepLabel: 'STEP 4 OF 5 · OPEN MARKET',
        title: 'Open the Tool Shop Market',
        body: 'Click Open Market in your objective tracker (or visit the Tool Shop in Emberstead) to sell monster drops for Grave Marks.',
        selector: '#quest-tracker-action',
      };
    }

    // Task 5: A Little Stronger (Reach Level 2 & Spend a Stat Point)
    if (!t5.claimed) {
      if (t5.canClaim) {
        if (troopsOpen) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 5 OF 5 · POINT SPENT',
            title: 'Close Troops Panel',
            body: 'Awesome! Close this panel to claim your final tutorial reward and unlock Emberstead Fields, Shop & Lanternhold Town.',
            selector: '#troops-close',
          };
        }
        return {
          mode: 'spotlight',
          stepLabel: 'STEP 5 OF 5 · TUTORIAL COMPLETE',
          title: 'Unlock Emberstead & Shop!',
          body: 'Claim your final tutorial reward to unlock Emberstead Fields, Shop, Summon & Lanternhold Town!',
          selector: '#quest-tracker-action',
        };
      }
      const reachedLv2 = Object.values(p.troopProgress).some((tp) => tp.level >= 2);
      if (!reachedLv2) {
        if (loc === 'tutorial' || loc === 'fields') {
          return {
            mode: 'banner',
            stepLabel: 'STEP 5 OF 5 · LEVEL UP',
            title: 'Reach Hero Level 2',
            body: 'Watch your hero cast their new skill in Tutorial Field until they reach Level 2!',
          };
        }
        if (mapOpen) {
          const travelBtn = document.querySelector<HTMLButtonElement>('#travel-modal .world-map-travel');
          const selectedTutorial = document.querySelector('#travel-modal .world-map-label[data-label-for="tutorial"][data-selected]');
          if (selectedTutorial && travelBtn && !travelBtn.disabled) {
            return {
              mode: 'spotlight',
              stepLabel: 'STEP 5 OF 5 · LEVEL UP',
              title: 'Return to Tutorial Field',
              body: 'Click Travel to defeat a few more starter monsters with your new skill and reach Hero Level 2.',
              selector: '#travel-modal .world-map-travel',
            };
          }
          const pickTutorialSel = findFirstVisible([
            '#travel-modal .world-map-label[data-label-for="tutorial"]',
            '#travel-modal .world-map-row[data-destination="tutorial"]',
          ]);
          if (pickTutorialSel) {
            return {
              mode: 'spotlight',
              stepLabel: 'STEP 5 OF 5 · SELECT TUTORIAL FIELD',
              title: 'Select Tutorial Field',
              body: 'Select Tutorial Field to continue fighting for Level 2.',
              selector: pickTutorialSel,
            };
          }
        }
        return {
          mode: 'spotlight',
          stepLabel: 'STEP 5 OF 5 · LEVEL UP',
          title: 'Return to Tutorial Field',
          body: 'Open the World Map and fight a few more monsters in Tutorial Field to reach Hero Level 2.',
          selector: '#floating-map-btn',
        };
      }

      if (troopsOpen) {
        const statsTab = document.getElementById('troops-tab-stats');
        const onStatsTab = statsTab?.getAttribute('aria-selected') === 'true';
        if (!onStatsTab) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 5 OF 5 · STATS TAB',
            title: 'Open Stats Tab',
            body: 'Click Stats to allocate your newly earned stat points.',
            selector: '#troops-tab-stats',
          };
        }
        const saveBtn = document.querySelector<HTMLButtonElement>('#troops-panel-stats [data-attribute-save]');
        if (saveBtn && !saveBtn.disabled && isElementVisible(saveBtn)) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 5 OF 5 · CONFIRM STATS',
            title: 'Save Stat Allocation',
            body: 'Click Save to lock in your stat point and finish the beginner guide!',
            selector: '#troops-panel-stats [data-attribute-save]',
          };
        }
        const primaryAttr = (p.starterHeroId === 'wizard' || p.starterHeroId === 'priest') ? 'int' : 'str';
        const plusSel = findFirstVisible([
          `#troops-panel-stats [data-attribute="${primaryAttr}"] [data-adjust="1"]:not(:disabled)`,
          '#troops-panel-stats [data-adjust="1"]:not(:disabled)',
        ]);
        if (plusSel) {
          return {
            mode: 'spotlight',
            stepLabel: 'STEP 5 OF 5 · ALLOCATE STAT',
            title: 'Spend a Stat Point',
            body: `Click + next to ${primaryAttr.toUpperCase()} (or any attribute) to boost your hero, then click Save.`,
            selector: plusSel,
          };
        }
        return {
          mode: 'banner',
          stepLabel: 'STEP 5 OF 5 · SPEND A STAT POINT',
          title: 'Spend a Stat Point',
          body: 'Allocate at least 1 Stat point and click Save to finish the beginner guide.',
        };
      }
      return {
        mode: 'spotlight',
        stepLabel: 'STEP 5 OF 5 · GROW STRONGER',
        title: 'Spend Your Level-Up Point',
        body: 'Level 2 reached! Open Troops to spend a Stat or Skill point on your hero.',
        selector: '#floating-troops-btn',
      };
    }

    return null;
  }

  function computeContextualStep(): SpotlightStep | null {
    const p = store.state;
    const seen = p.seenContextualSpotlights ?? [];
    if (seen.includes(SKIP_ALL_FLAG)) return null;

    // Contextual Spotlight 0: Extended Chapter I — Monster Album Unlocked (alongside Emberstead Fields)
    if (isFeatureUnlocked('monsterAlbum', p) && !seen.includes('ch1-monster-codex')) {
      const albumOpen = isDialogOpen('monster-album');
      if (albumOpen) {
        const claimSel = findFirstVisible([
          '#monster-album [data-album-claim]:not(:disabled)',
          '#monster-album .ma-claim-all-btn:not(:disabled)',
        ]);
        if (claimSel) {
          return {
            mode: 'spotlight',
            stepLabel: 'CHAPTER I · MONSTER ALBUM',
            title: 'Claim Kill Milestone & Album EXP',
            body: 'Click Claim to earn Album EXP, Grave Marks, and Crystals while unlocking permanent party-wide bonuses!',
            selector: claimSel,
            contextualId: 'ch1-monster-codex',
          };
        }
        return {
          mode: 'banner',
          stepLabel: 'CHAPTER I · MONSTER ALBUM',
          title: 'Track Bestiary Kills & Collect Monster Cards',
          body: 'Defeat monsters across every zone to discover Bestiary entries, claim Album EXP for permanent party-wide bonuses (starting at Lv. 2: +25 HP), and collect rare Monster Cards.',
          contextualId: 'ch1-monster-codex',
        };
      }
      const hasClaimable = countClaimableMilestones(p.monsterAlbum) > 0;
      const albumBtnSel = findFirstVisible(['#floating-monster-album-btn', '#mobile-menu-toggle']);
      return {
        mode: 'spotlight',
        stepLabel: 'CHAPTER I · EXTENDED GUIDE',
        title: hasClaimable ? 'Monster Album Reward Ready!' : 'Monster Album Unlocked!',
        body: hasClaimable
          ? 'Open the Monster Album to claim your kill milestone rewards and raise your Album Level!'
          : 'Open the Monster Album to inspect monsters, track kill milestones, raise your Album Level, and collect Monster Cards.',
        selector: albumBtnSel,
        contextualId: 'ch1-monster-codex',
      };
    }

    // Contextual Spotlight 1: Shop Unlocked (mid-Chapter I after Step 1-3, once Slot 2 opens)
    if (isFeatureUnlocked('shop', p) && p.adventurerRank >= 5 && p.activeParty.length < 2 && !seen.includes('ch2-shop-recruit')) {
      const shopOpen = isDialogOpen('shop-modal');
      if (shopOpen) {
        const confirmSel = findFirstVisible(['#shop-modal .ll-shop-buy[data-action="confirm"]:not(:disabled)']);
        if (confirmSel) {
          return {
            mode: 'spotlight',
            stepLabel: 'CHAPTER II · NEW UNLOCK',
            title: 'Confirm Recruitment',
            body: 'Click Confirm to recruit your 2nd hero into your party!',
            selector: confirmSel,
            contextualId: 'ch2-shop-recruit',
          };
        }
        const buySel = findFirstVisible(['#shop-modal .ll-shop-buy[data-action="buy"]:not(:disabled)']);
        if (buySel) {
          return {
            mode: 'spotlight',
            stepLabel: 'CHAPTER II · NEW UNLOCK',
            title: 'Recruit a 2nd Hero',
            body: 'Use your Grave Marks to hire a companion! Having 2 heroes makes Emberstead Fields 02 much easier.',
            selector: buySel,
            contextualId: 'ch2-shop-recruit',
          };
        }
        return {
          mode: 'banner',
          stepLabel: 'CHAPTER II · SHOP UNLOCKED',
          title: 'Recruit a Companion',
          body: 'Browse the Shop or Summon to add a 2nd hero to your active party.',
          contextualId: 'ch2-shop-recruit',
        };
      }
      return {
        mode: 'spotlight',
        stepLabel: 'CHAPTER II · NEW UNLOCK',
        title: 'Shop & Summon Unlocked!',
        body: 'Open the Shop to recruit your 2nd hero using the Grave Marks you earned in Chapter I.',
        selector: '#floating-shop-btn',
        contextualId: 'ch2-shop-recruit',
      };
    }

    // Contextual Spotlight 2: Chapter III — The Crypt & Mining Unlocked
    // Contextual Spotlight 2: Chapter II — The Crypt Unlocked
    if (isFeatureUnlocked('crypt', p) && p.cryptHighestCleared < 1 && !seen.includes('ch3-crypt-mining')) {
      const loc = getLocation();
      const mapOpen = isDialogOpen('travel-modal');
      if (loc === 'crypt') {
        return {
          mode: 'banner',
          stepLabel: 'CHAPTER III · THE CRYPT',
          title: 'Conquer The Crypt & Deploy Miners',
          body: 'Clear all waves on Crypt Level 1, then click Deploy Miners after victory to harvest skill crystals!',
          contextualId: 'ch3-crypt-mining',
        };
      }
      if (mapOpen) {
        const travelBtn = document.querySelector<HTMLButtonElement>('#travel-modal .world-map-travel');
        const selectedCrypt = document.querySelector('#travel-modal .world-map-label[data-label-for="crypt"][data-selected]');
        if (selectedCrypt && travelBtn && !travelBtn.disabled) {
          return {
            mode: 'spotlight',
            stepLabel: 'CHAPTER III · ENTER THE CRYPT',
            title: 'Travel to The Crypt',
            body: 'Click Travel to enter The Crypt dungeon and challenge Level 1!',
            selector: '#travel-modal .world-map-travel',
            contextualId: 'ch3-crypt-mining',
          };
        }
        const pickCryptSel = findFirstVisible([
          '#travel-modal .world-map-label[data-label-for="crypt"]',
          '#travel-modal .world-map-row[data-destination="crypt"]',
        ]);
        if (pickCryptSel) {
          return {
            mode: 'spotlight',
            stepLabel: 'CHAPTER III · NEW UNLOCK',
            title: 'Select The Crypt',
            body: 'The Crypt dungeon is now open! Select it on the map to delve inside.',
            selector: pickCryptSel,
            contextualId: 'ch3-crypt-mining',
          };
        }
      }
      return {
        mode: 'spotlight',
        stepLabel: 'CHAPTER III · NEW UNLOCK',
        title: 'The Crypt & Mining Unlocked!',
        body: 'Open the World Map and enter The Crypt Level 1 to battle waves and mine skill crystals.',
        selector: '#floating-map-btn',
        contextualId: 'ch3-crypt-mining',
      };
    }

    // Contextual Spotlight 3: Chapter III+ — Workers Unlocked (Free Starter Crew & Sites)
    if (isFeatureUnlocked('workers', p) && !seen.includes('ch3-workers-intro')) {
      const workersOpen = isDialogOpen('workers-modal');
      if (workersOpen) {
        return {
          mode: 'banner',
          stepLabel: 'WORKERS GUIDE · FREE STARTER CREW',
          title: 'Your Starter Crew Is Working!',
          body: 'Workers gather continuously — even offline. Reassign them to faster sites as you unlock new towns, claim goods in Gather Materials, and sell surplus at the Tool Shop or transmute them in Alchemy!',
          contextualId: 'ch3-workers-intro',
        };
      }
      const loc = getLocation();
      const inTown = loc === 'town' || loc === 'steppetown' || loc === 'frostveiltown';
      const workersBtnVisible = isElementVisible(document.querySelector('#floating-workers-btn'));
      if (inTown && workersBtnVisible) {
        return {
          mode: 'spotlight',
          stepLabel: 'CHAPTER III · WORKERS UNLOCKED',
          title: 'Meet Your Free Starter Crew!',
          body: 'You received 3 free 24-hour workers in Lanternhold. Open Workers to manage their sites and collect gathered materials.',
          selector: '#floating-workers-btn',
          contextualId: 'ch3-workers-intro',
        };
      }
    }

    return null;
  }

  function computeStep(): SpotlightStep | null {
    const p = store.state;
    if (!p.onboarded) return null;
    // Pause tutorial if the Developer Control Panel, Settings, or Journal is open.
    if (
      isDialogOpen('dev-control-panel')
      || isDialogOpen('settings-modal')
      || isDialogOpen('rank-journal-modal')
    ) {
      return null;
    }

    return computeChapter1Step() ?? computeContextualStep();
  }

  /**
   * Ensure #tutorial-spotlight lives inside the topmost open <dialog> when targeting an element
   * inside that dialog (so it paints in the browser's top layer above the modal), or back in appRoot otherwise.
   */
  function syncHostContainer(target: Element | null): void {
    const targetDialog = target?.closest('dialog[open]') as HTMLDialogElement | null;
    const desiredHost: HTMLElement = targetDialog ?? appRoot;
    if (root.parentElement !== desiredHost) {
      desiredHost.append(root);
    }
  }

  function layoutSpotlight(): void {
    if (!currentStep) {
      root.hidden = true;
      syncHostContainer(null);
      return;
    }
    root.hidden = false;
    stepBadge.textContent = currentStep.stepLabel;
    titleEl.textContent = currentStep.title;
    bodyEl.textContent = currentStep.body;

    const showWelcomeBtn = currentStep.mode === 'welcome';
    const showGotItBtn = Boolean(currentStep.contextualId);
    startBtn.hidden = !showWelcomeBtn;
    gotItBtn.hidden = !showGotItBtn;
    actionsEl.hidden = !showWelcomeBtn && !showGotItBtn;

    root.classList.toggle('is-welcome', currentStep.mode === 'welcome');
    root.classList.toggle('is-banner', currentStep.mode === 'banner');
    root.classList.toggle('is-spotlight', currentStep.mode === 'spotlight');

    if (currentStep.mode !== 'spotlight' || !currentStep.selector) {
      // If banner is shown while a modal is open, mount inside the open modal so it stays visible above it.
      const openDialogs = Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]'));
      const topDialog = openDialogs[openDialogs.length - 1] ?? null;
      syncHostContainer(currentStep.mode === 'banner' ? topDialog : null);
      scrimTop.style.cssText = '';
      scrimLeft.style.cssText = '';
      scrimRight.style.cssText = '';
      scrimBottom.style.cssText = '';
      ring.style.display = 'none';
      card.style.left = '';
      card.style.top = '';
      return;
    }

    const target = document.querySelector(currentStep.selector);
    if (!isElementVisible(target)) {
      syncHostContainer(null);
      root.classList.remove('is-spotlight');
      root.classList.add('is-banner');
      ring.style.display = 'none';
      card.style.left = '';
      card.style.top = '';
      return;
    }

    syncHostContainer(target);

    const r = target.getBoundingClientRect();
    const pad = 6;
    const top = Math.max(0, r.top - pad);
    const left = Math.max(0, r.left - pad);
    const right = Math.min(window.innerWidth, r.right + pad);
    const bottom = Math.min(window.innerHeight, r.bottom + pad);
    const w = Math.max(0, right - left);
    const h = Math.max(0, bottom - top);

    scrimTop.style.cssText = `top:0;left:0;width:100vw;height:${top}px;`;
    scrimBottom.style.cssText = `top:${bottom}px;left:0;width:100vw;height:${Math.max(0, window.innerHeight - bottom)}px;`;
    scrimLeft.style.cssText = `top:${top}px;left:0;width:${left}px;height:${h}px;`;
    scrimRight.style.cssText = `top:${top}px;left:${right}px;width:${Math.max(0, window.innerWidth - right)}px;height:${h}px;`;

    ring.style.display = 'block';
    ring.style.top = `${top}px`;
    ring.style.left = `${left}px`;
    ring.style.width = `${w}px`;
    ring.style.height = `${h}px`;

    // Position callout card neatly below or above the spotlighted element without overflowing viewport.
    const cardW = Math.min(310, window.innerWidth - 24);
    const cardH = Math.max(130, card.offsetHeight || 150);
    const clampedLeft = Math.max(12, Math.min(window.innerWidth - cardW - 12, left + w / 2 - cardW / 2));
    const placeBelow = bottom + cardH + 20 < window.innerHeight;
    card.style.left = `${clampedLeft}px`;
    card.style.top = placeBelow ? `${bottom + 14}px` : `${Math.max(12, top - cardH - 14)}px`;
  }

  function refresh(): void {
    currentStep = computeStep();
    layoutSpotlight();
    if (currentStep && currentStep.mode === 'spotlight') {
      if (rafId === null) {
        const tick = () => {
          currentStep = computeStep();
          layoutSpotlight();
          if (currentStep && currentStep.mode === 'spotlight') {
            rafId = requestAnimationFrame(tick);
          } else {
            rafId = null;
          }
        };
        rafId = requestAnimationFrame(tick);
      }
    } else if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  startBtn.addEventListener('click', () => {
    dismissedWelcome = true;
    refresh();
  });

  gotItBtn.addEventListener('click', () => {
    const id = currentStep?.contextualId;
    if (id) {
      void store.commit((p) => markContextualSpotlightSeen(p, id)).then(() => refresh());
    }
  });

  skipBtn.addEventListener('click', () => {
    void store.commit((p) => {
      const t = setTutorialCompleted(p, true);
      const next = t.ok ? t.state : p;
      const s = markContextualSpotlightSeen(next, SKIP_ALL_FLAG);
      return s.ok ? s : { ok: true, state: next };
    }).then(() => refresh());
  });

  store.onChange(() => refresh());
  window.addEventListener('resize', () => layoutSpotlight());
  document.addEventListener('click', () => window.setTimeout(refresh, 40), true);
  refresh();

  return {
    refresh,
    resetWelcome: () => {
      dismissedWelcome = false;
      refresh();
    },
  };
}
