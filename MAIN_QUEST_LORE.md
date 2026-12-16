# The Last Lantern · Main Quest (Lore Quest)

Planning draft · December 16, 2026. This document proposes the story route and its handoff from Tutorial Spotlight. [Chapter Progression](CHAPTER_PROGRESSION.md) describes the current game.

## Chapter I · The Emberstead Road

Travelers have stopped coming through Lanternhold’s north gate. The Gate Scout has reports of skeletons on the Emberstead road and needs someone to find where the patrols stopped reaching. The player earns the Scout’s trust by reopening the road and bringing back a firsthand report.

| Story beat | Player requirement | Journal outcome |
| --- | --- | --- |
| **A Call at the North Gate** | Travel to Lanternhold and speak to the Gate Scout. The Journal can guide the player to the Scout from Home. | The Scout explains what happened and opens the Emberstead route. Make Lanternhold reachable from the start. Open Fields, Shop, Summon, and Monster Album through this introduction. |
| **The First Patrol** | Clear Emberstead Stage 01. | The Scout learns that travelers can use the outskirts again and asks the player to push farther. Count a prior clear from the save. |
| **Hold the Road** | Clear Stage 02, claim the milestone, and deploy a second hero. Then clear Stages 03 and 04. | The Stage 02 claim reaches Rank 5 on the main route and opens party slot 2. The Scout’s final assignment follows the Stage 04 clear. |
| **The Scout’s Last Patrol** | Accept the Scout’s quest, defeat four Crypt Skeletons in Emberstead 03–04, and return to the Scout. | The Scout records the road as safe enough to reopen. Stage 05 and the Two-Headed Serpent remain optional. |
| **Chapter I Checkpoint** | Claim the required Chapter I rewards, have two heroes deployed, and select **Continue to Chapter II**. | Unlock Workers and Gloamroot Forest through the existing Chapter II handoff. |

Draft opening line for the Scout: “The last caravan turned back before it reached the gate. Start at the Emberstead outskirts and see how far you can get. I need to know where the road stops being safe.”

### Later chapter story outline

| Chapter | Proposed story direction | Existing finale to build around |
| --- | --- | --- |
| II · Lanternhold Preparations | Reopening the road gives Lanternhold a chance to prepare a party for the desert. The Apothecary and Lantern Keeper show who depends on the town’s workers. | Two deployed heroes at Level 5 open the Sunscar route. |
| III · Sunscar Steppe | Steppe Town needs a party that can hold the roads and defend its people while it prepares for an expedition against Kharok. | Defeat Kharok to reach Mirewood Fen. |
| IV · Mirewood Fen | The party pushes along the boardwalks to find what has made the fen unsafe and confronts Mycelion. | Defeat Mycelion to open Frostveil. |
| V · Frostveil | Frostveil Town prepares the last expedition to confront Skarr. | Defeat Skarr to finish the campaign and unlock Guild War. |

Later chapter dialogue, NPC assignments, and new checkpoints are follow-up design work. The chapter outline is provisional.

## Early Rank XP and save compatibility

The five tutorial lessons currently award **240 Rank XP** (50 + 45 + 45 + 45 + 55). Proposed placement adds **150 XP** to the Gate Scout introduction and **90 XP** to Emberstead Stage 01. These are added to the existing 60 XP for visiting Lanternhold and 70 XP for Stage 01.

| Once claimed | Milestone XP | Cumulative Rank XP on the main route |
| --- | ---: | ---: |
| Gate Scout introduction | 210 | 210 |
| Emberstead Stage 01 | 160 | 370 |
| Emberstead Stage 02 | 130 | 500 · Rank 5 and party slot 2 |
| Rest of Chapter I | 200 | 700 · Rank 6 |

- Keep the starter weapon obtainable on the story route for players who skip the tutorial. Confirm where to place the other old tutorial rewards, including Marks and Rich Loam, before implementing the transfer.
- Keep existing ranks, XP, equipment, items, progress and feature access. Match existing Lanternhold and Emberstead claims to their relevant lore milestones and preserve the Scout patrol and checkpoint status.
- For a save in Chapter I, total the Rank XP already paid by the five legacy lesson IDs. Credit only the unpaid part of the two transferred XP amounts. For example, with 200 tutorial XP already paid, the candidate transfer pays 0 extra XP at the introduction and 40 at Stage 01. If the equivalent story milestone was already claimed, reconcile that portion once during migration. Preserve its original reward claim.
- Saves in Chapter II or later resume their current chapter and receive no retroactive payout from this transfer. Use one-time, persisted credit for partial Chapter I saves. Verify repeat loads, retries, and duplicate claims.

## Tutorial Spotlight preparation

The five lessons form the **Tutorial Quest** track. Keep the current lesson order and coaching copy as the starting point. Use **Skip Tutorial** to dismiss the overlay and **Replay Tutorial** to reopen it from the Journal. Players should be able to review already-completed lessons without replaying combat, changing their save, or collecting the rewards again. Show uncompleted actions as interactive guidance and completed actions as reviewable instructions.

| Area | Preparation for the implementation pass |
| --- | --- |
| [tutorialSpotlight.ts](src/ui/tutorialSpotlight.ts) | Separate the five lesson definitions and their display order from the Chapter I task evaluator. Replace the `journalChapter > 1` restriction for explicit replay with a tutorial-only review mode. Leave contextual feature hints independent of the tutorial replay. |
| [questTracker.ts](src/ui/questTracker.ts) | Give the tutorial an explicit entry and lesson progress. Keep the Main Quest entry available immediately. On skip or finish, point the player toward the Gate Scout. |
| [progression.ts](src/sim/progression.ts) | Separate dismissal and replay state from completion and reward claims. A replay only opens the guide. Reuse existing gameplay progress when evaluating completion and avoid clearing contextual hint history or changing chapter, party, and inventory. |
| [featureGates.ts](src/sim/featureGates.ts) and [adventurerRank.ts](src/sim/adventurerRank.ts) | The current early features depend on the `r1-level-and-point` claim. Keep the current rule during planning. Decouple the gate, move the XP, and cut over the Journal together so the skip path can reach the Scout and proceed in the same release. |

### Acceptance checks for the later implementation

- Fresh guest chooses **Skip Tutorial**, reaches the Gate Scout, completes Chapter I without the Serpent, and reaches Rank 5 at Stage 02 through main quest claims alone.
- Fresh guest completes all five lessons, sees the Main Quest separately, and ends up at the same Rank XP milestones as the skip route.
- Chapter I saves with no, partial, and full legacy tutorial claims retain earned XP and receive the correct remainder once. Later chapters resume where they were.
- Replay works from a later chapter and on a 375 px screen. Starting, leaving, and reopening replay preserve chapter, XP, items, party, reward claims, and contextual hint history.
- The Chapter I handoff still requires the Scout’s completed patrol and two deployed heroes. The Crypt retains its current admin preview configuration.
