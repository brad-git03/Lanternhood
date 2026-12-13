# The Last Lantern · Adventurer’s Journal

Design handoff for a guided achievement track from the first Emberstead hunt through Frostveil and Guild War. Reward amounts and regional gate changes below are proposed unless marked as existing.

## Existing starting point

- [Adventurer ranks](src/sim/adventurerRank.ts) define the current chapters, task requirements and rewards.
- [Tutorial spotlight](src/ui/tutorialSpotlight.ts) guides the first three Rank 1 tasks. [Quest tracker](src/ui/questTracker.ts) shows tasks and provides navigation actions.
- [Map configuration](src/sim/maps.config.json) defines the regional bosses. Emberstead Fields, Sunscar Steppe, Mirewood Fen and Frostveil Field each have five stages in the proposed route.
- [Combat and UI reference](COMBAT_AND_UI.md) and [dungeon progression reference](Dungeon_progression.md) cover related systems.

## Chapter I · A Light in the Dark

Keep the existing three tutorial tasks and their rewards. After each completed task, show the next action in the tracker.

| Task | Completion condition | Existing task reward |
| --- | --- | --- |
| First Hunt | Defeat five monsters in Emberstead Fields 01. | 25 Grave Marks and a weapon for the chosen starter hero. |
| Armed and Ready | Equip a weapon through Troops or Bag. | 15 Grave Marks. |
| A Little Stronger | Reach hero Level 2 and spend a stat or skill point. | 30 Grave Marks. |

Completing the chapter opens Shop & Summon, Lanternhold Town, and Emberstead Fields 02–03. The weapon reward gives the player an item for the second tutorial step, and the total of 70 Grave Marks helps fund a companion for Chapter II.

## Main chapters

| Chapter | Required goals | Proposed rewards and unlocks |
| --- | --- | --- |
| II · Lantern Recruit | Deploy two active heroes, defeat eight monsters in Emberstead Fields 02, and visit Lanternhold Town. | 20, 25 and 35 Grave Marks respectively. Open The Crypt, Mining, Workers, Monster Album, and Emberstead Fields 04–05. |
| III · Crypt Delver | Deploy three active heroes, clear The Crypt Level 1, and defeat the Two-Headed Serpent in Emberstead Fields 05. | 30, 35 and 50 Grave Marks respectively. Open Sunscar Steppe 01, Steppe Town, Enchanting, Home Raids, and Dummy Test. |
| IV · Frontier Warden | Defeat Kharok, the Sunscarred Colossus, in Sunscar Steppe 05. | 75 Grave Marks. Open Mirewood Fen 01. |
| V · Vanguard Captain | Defeat Mycelion, the Bog Sovereign, in Mirewood Fen 05. | 100 Grave Marks. Open Frostveil Field 01 and Frostveil Town. |
| VI · Master of the Lantern | Defeat Skarr, the Glacial Monarch, in Frostveil Field 05. | Award the Master of the Lantern title and open Guild War. |

Stage 01 is the entry point for each new wild region. The player advances through its stages in order, with Stage 05 as the boss fight. The early Emberstead stages open at the Chapter I and II unlocks shown above.

### Crypt milestones

The existing rank track requires Crypt Level 5 for Mirewood and Crypt Level 10 for Frostveil. Move those requirements into separate milestones so the regional boss clears can drive map progression. Keep the Crypt Level 1 introduction in Chapter III.

| Milestone | Completion condition | Proposed rewards and unlocks |
| --- | --- | --- |
| Deep Delver | Clear The Crypt Level 5. | 60 Grave Marks. Open Boss Raid and Battle Arena. |
| Fall of the Sovereign | Defeat The Crypt Sovereign on Level 10. | 100 Grave Marks. |

## Optional tutorials and endgame achievements

Show a task once its activity is available. These goals award one-time rewards and leave the main chapters available to complete independently.

| Achievement | Completion condition | Suggested reward |
| --- | --- | --- |
| First Delivery | Assign a worker and collect their first batch of materials. | 10 Grave Marks. |
| Down in the Dark | Deploy a miner after a Crypt victory and finish the mining expedition. | Enough Cyan and Purple crystals for one early skill upgrade. |
| A Skill of Your Own | Upgrade any troop skill once. | 15 Grave Marks. |
| The Right Element | Land a hit that receives a positive elemental damage multiplier above 100%. | 15 Grave Marks. |
| Light at the Gate | Successfully defend the Town Hall from a home raid. | 25 Grave Marks. |
| Raid Breaker | Win a Boss Raid. | Raid Breaker title. |
| Banner Breaker | Defeat Ironcrest Vanguard in Guild War. | Guild banner cosmetic. |
| War of the Lantern | Defeat Sovereign’s Chosen in Guild War. | Lantern War Champion title or profile frame. |

Titles, cosmetics and any new reward items in this table are design proposals. Confirm their supported display and grant paths before wiring them into reward claims.

## Player-facing behavior

- Add an **Adventurer’s Journal** entry and reuse the existing tracker to show the current goal in the HUD. Display the goal, progress, reward and a direct action such as **Go to Sunscar Steppe** or **Open Troops**.
- Guide the three opening tasks with the existing spotlight. **Skip Tutorial** dismisses the guidance while leaving the tasks, rewards and unlocks available in the Journal.
- Show the exact requirement on locked destinations. For Mirewood Fen, use **Defeat Kharok in Sunscar Steppe 05 to unlock Mirewood Fen**.
- Open a destination when its qualifying chapter or milestone completion is saved. Give one-time task rewards a **Claim Reward** action. Account for the tutorial weapon claim when presenting the next equip step.
- Use recorded stage clears and other reliable saved progress to credit existing players. Preserve access already earned by older saves. Apply real gameplay progress to the Journal and keep Animation QA and Replay out of achievement tracking.
- Save each reward and its claim record together so a reload or repeated click cannot grant it twice. Keep a failed save retryable.

## Example tracker card

> **Next goal · Open Mirewood Fen**  
> Clear Sunscar Steppe 05 and defeat Kharok.  
> **Reward** · 75 Grave Marks and Mirewood Fen access  
> **Go to Sunscar Steppe**

## First implementation pass

1. Extend the existing rank tasks, spotlight and tracker with a Journal view. Keep the opening three tasks and their current rewards.
2. Update the regional gates and add explicit Frostveil Stage 05 completion. Add the two independent Crypt milestones and preserve previously earned access on existing saves.
3. Verify the route on a fresh save and a progressed save, including skipped guidance, locked-map messages, the first boss-driven unlock, and a reward retry without duplicate grants. Add the optional achievements once the main path is in place.
