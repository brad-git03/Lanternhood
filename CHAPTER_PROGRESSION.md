# The Last Lantern · Chapter Progression & Rank XP Spec

Living design & implementation reference for the **5-Chapter (50-Step) Adventurer’s Journal**, **Feature Unlock Matrix**, and **Adventurer Rank EXP Economy (Ranks 1–30)**.

> **How to use this doc:** Whenever you add a new game feature, map, or modal and want to gate it to a specific chapter or step, update the **Feature Unlock Matrix** and matching **Chapter Step Table** below, then mirror the change in [featureGates.ts](src/sim/featureGates.ts) and [adventurerRank.ts](src/sim/adventurerRank.ts).

---

## 1. High-Level Pacing & Rank Milestones

| Chapter | Theme & Region | Steps | Chapter XP | Cumulative XP | End Rank | Headline Unlock |
| --- | --- | --- | ---: | ---: | --- | --- |
| **Chapter 1** | Emberstead & Lanternhold | `1-1` → `1-10` | 700 | 700 | **Rank 6** | Party Slot 2 at `1-6` (Rank 5); Two-Headed Serpent boss at `1-10` |
| **Chapter 2** | The Crypt & Workers | `2-1` → `2-10` | 1,100 | 1,800 | **Rank 10** | Party Slot 3 & Rare Tier I Heroes; Crypt Lv 5 → Boss Raid, Arena, Sunscar Steppe |
| **Chapter 3** | Sunscar Steppe & Steppe Town | `3-1` → `3-10` | 2,500 | 4,300 | **Rank 15** | Party Slot 4 & Rare Tier II Specialists; Enchanting & Alchemy; Kharok boss at `3-10` |
| **Chapter 4** | Mirewood Fen | `4-1` → `4-10` | 2,300 | 6,600 | **Rank 18** | Mycelion boss at `4-10` → Frostveil Field & Frostveil Town |
| **Chapter 5** | Frostveil Field & Frostveil Town | `5-1` → `5-10` | 1,900 | 8,500 | **Rank 20** | Party Slot 5 & Mythic I (Reaper); Skarr boss at `5-10` → Guild War |
| **Endgame** | Ranks 21–30 (Bounties & Crypt 10) | Repeatable | — | 26,000 | **Rank 30** | Mythic II (Samurai) at Rank 25; Max Rank at 30 |

### Design Rules
- **Wild maps keep 5 stages (`01–05`)**: Stages `01–04` are normal encounters; **Bosses only appear in Stage `05`**.
- **Step visibility & tracking**: All 10 steps of the active chapter are visible in order (`X-1`..`X-10`). Progress is evaluated retroactively from saved state so players never lose credit.
- **No early Rank 10 overshoot**: Completing all of Chapter 1 (`700 XP`), Chapter 1’s lone optional achievement (`35 XP`), and a full Day 1 of Daily Bounties (`~95 XP`) yields **830 XP (Rank 6)** — safely below Rank 10 (`1,800 XP`).
- **Existing save migration**: Existing saves never lose Adventurer Rank or unlocked party slots (`floorRank` preserved), and already-completed stage/crypt clears auto-credit matching steps.

---

## 2. Feature Unlock Matrix

Update this table whenever a new feature is added or moved to a chapter/step.

| Feature ID (`featureGates.ts`) | Category | Unlocks At | Trigger / Requirement |
| --- | --- | --- | --- |
| `tutorial` | Map | Start (`1-1`) | Available from the start |
| `fields` | Map | Ch 1 · Step `1-3` claimed | Complete `1-3` (*A Little Stronger*) |
| `shop` | Dock | Ch 1 · Step `1-3` claimed | Complete `1-3` (*A Little Stronger*) |
| `summon` | Dock | Ch 1 · Step `1-3` claimed | Complete `1-3` (*A Little Stronger*) |
| `town` (Lanternhold) | Map | Ch 1 · Step `1-3` claimed | Complete `1-3` (*A Little Stronger*) |
| `crypt` | Map | Chapter 2 start | Complete Chapter 1 (`1-10` Two-Headed Serpent) |
| `forest` (Gloamroot) | Map | Chapter 2 start | Complete Chapter 1 (`1-10` Two-Headed Serpent) |
| `monsterAlbum` | Dock | Chapter 2 start | Complete Chapter 1 (`1-10` Two-Headed Serpent) |
| `workers` | Dock | Ch 2 · Step `2-1` claimed (or Crypt Lv 1) | Clear The Crypt Level 1 (`2-1`) |
| `bossRaid` | Dock | Chapter 3 start (or Crypt Lv 5) | Clear The Crypt Level 5 (`2-10`) |
| `battleArena` | Dock | Chapter 3 start (or Crypt Lv 5) | Clear The Crypt Level 5 (`2-10`) |
| `steppe` | Map | Chapter 3 start | Complete Chapter 2 (`2-10` Crypt Level 5) |
| `steppetown` | Map | Chapter 3 start | Complete Chapter 2 (`2-10` Crypt Level 5) |
| `enchanting` | Dock | Ch 3 · Step `3-2` claimed | Visit Steppe Town (`3-2`) |
| `alchemy` | Town/Modal | Ch 3 · Step `3-2` claimed | Visit Steppe Town (`3-2`) |
| `raids` (Home Raids) | Dock | Ch 3 · Step `3-2` claimed | Visit Steppe Town (`3-2`) |
| `dummyTest` | Dock | Ch 3 · Step `3-2` claimed | Visit Steppe Town (`3-2`) |
| `mirewood` | Map | Chapter 4 start | Defeat Kharok in Sunscar Steppe 05 (`3-10`) |
| `frostveil` | Map | Chapter 5 start | Defeat Mycelion in Mirewood Fen 05 (`4-10`) |
| `frostveiltown` | Map | Chapter 5 start | Defeat Mycelion in Mirewood Fen 05 (`4-10`) |
| `guildWar` | Dock | Chapter 5 complete (`journalChapter = 6`) | Defeat Skarr in Frostveil Field 05 (`5-10`) |

---

## 3. Chapter Step Tables (`1-1` through `5-10`)

### Chapter 1 · Emberstead & Lanternhold (`700 XP` → Rank 6)
| Step | Task ID | Title | Goal | Rank XP | Marks / Extras | Unlock Note |
| --- | --- | --- | --- | ---: | --- | --- |
| `1-1` | `r1-hunt-fields-01` | First Hunt | Defeat 5 monsters in Tutorial Field | 80 | 25 Marks + Starter Weapon | — |
| `1-2` | `r1-equip-weapon` | Armed and Ready | Equip a weapon on your starter hero | 80 | 15 Marks | — |
| `1-3` | `r1-level-and-point` | A Little Stronger | Reach Hero Lv 2 & spend a Stat/Skill point | 80 | 30 Marks | Emberstead Fields, Shop, Summon, Lanternhold Town |
| `1-4` | `c1-visit-town` | Visit Lanternhold Town | Travel to Lanternhold Town | 60 | 20 Marks | — |
| `1-5` | `c1-fields-01` | Patrol Emberstead 01 | Clear Emberstead Fields Stage 01 | 70 | 20 Marks | — |
| `1-6` | `c1-fields-02` | Push into Emberstead 02 | Clear Emberstead Fields Stage 02 | 130 | 25 Marks | Reaches Rank 5 (Party Slot 2) |
| `1-7` | `c1-recruit-second` | Recruit a 2nd Hero | Deploy 2 active heroes in your party | 40 | 20 Marks | — |
| `1-8` | `c1-fields-03` | Clear Emberstead 03 | Clear Emberstead Fields Stage 03 | 50 | 25 Marks | — |
| `1-9` | `c1-fields-04` | Clear Emberstead 04 | Clear Emberstead Fields Stage 04 | 50 | 30 Marks | — |
| `1-10` | `c1-fields-05` | Slay the Two-Headed Serpent | Clear Emberstead Fields 05 (Boss) | 60 | 50 Marks | Chapter 2: The Crypt, Gloamroot, Monster Album |

### Chapter 2 · The Crypt & Workers (`1,100 XP` · Cumulative `1,800 XP` → Rank 10)
| Step | Task ID | Title | Goal | Rank XP | Marks / Extras | Unlock Note |
| --- | --- | --- | --- | ---: | --- | --- |
| `2-1` | `c2-crypt-1` | Enter the Dark | Clear The Crypt Level 1 | 100 | 30 Marks | Workers & Crypt Mining |
| `2-2` | `c2-first-mine` | Crystal Extraction | Complete 1 Crypt mining run | 90 | 20 Marks + 3 Cyan + 2 Purple | — |
| `2-3` | `c2-first-worker` | Put Workers to Work | Assign a Worker & collect materials | 90 | 20 Marks | — |
| `2-4` | `c2-skill-upgrade` | Sharpen Your Skills | Upgrade any troop skill to Lv 2 | 100 | 20 Marks | — |
| `2-5` | `c2-crypt-2` | Deeper Tombs | Clear The Crypt Level 2 | 110 | 30 Marks | — |
| `2-6` | `c2-temper-gear` | Tempered Steel | Temper any equipment at the Blacksmith | 100 | 25 Marks | — |
| `2-7` | `c2-crypt-3` | Hall of Bones | Clear The Crypt Level 3 | 120 | 35 Marks | — |
| `2-8` | `c2-hero-lv5` | Battle-Hardened | Train any hero to Level 5 | 110 | 30 Marks | — |
| `2-9` | `c2-crypt-4` | Warden of the Vault | Clear The Crypt Level 4 | 130 | 40 Marks | — |
| `2-10` | `c2-crypt-5` | Deep Delver | Clear The Crypt Level 5 | 150 | 60 Marks | Rank 10 (Slot 3), Boss Raid, Battle Arena, Sunscar Steppe & Steppe Town |

### Chapter 3 · Sunscar Steppe & Steppe Town (`2,500 XP` · Cumulative `4,300 XP` → Rank 15)
| Step | Task ID | Title | Goal | Rank XP | Marks / Extras | Unlock Note |
| --- | --- | --- | --- | ---: | --- | --- |
| `3-1` | `c3-recruit-third` | Build a 3-Hero Party | Deploy 3 active heroes in your party | 180 | 35 Marks | — |
| `3-2` | `c3-visit-steppetown` | Arrive in Steppe Town | Travel to Steppe Town | 180 | 30 Marks | Enchanting, Alchemy, Home Raids, Dummy Test |
| `3-3` | `c3-steppe-01` | Sunscar Outskirts | Clear Sunscar Steppe Stage 01 | 220 | 35 Marks | — |
| `3-4` | `c3-first-enchant` | Arcane Infusion | Enchant a weapon at the Enchanting Altar | 220 | 35 Marks | — |
| `3-5` | `c3-first-alchemy` | Desert Remedies | Brew or activate an Alchemy potion | 220 | 35 Marks | — |
| `3-6` | `c3-steppe-02` | Shifting Sands | Clear Sunscar Steppe Stage 02 | 250 | 40 Marks | — |
| `3-7` | `c3-steppe-03` | Scorched Ruins | Clear Sunscar Steppe Stage 03 | 270 | 45 Marks | — |
| `3-8` | `c3-home-raid` | Light at the Gate | Win a Home Raid defense | 280 | 45 Marks | — |
| `3-9` | `c3-steppe-04` | Colossus’s Domain | Clear Sunscar Steppe Stage 04 | 310 | 50 Marks | — |
| `3-10` | `c3-steppe-05` | Slay Kharok | Clear Sunscar Steppe 05 (Boss) | 370 | 80 Marks | Rank 15 (Slot 4), Mirewood Fen |

### Chapter 4 · Mirewood Fen (`2,300 XP` · Cumulative `6,600 XP` → Rank 18)
| Step | Task ID | Title | Goal | Rank XP | Marks / Extras | Unlock Note |
| --- | --- | --- | --- | ---: | --- | --- |
| `4-1` | `c4-recruit-fourth` | Four-Hero Vanguard | Deploy 4 active heroes in your party | 180 | 40 Marks | — |
| `4-2` | `c4-mirewood-01` | Into the Fen | Clear Mirewood Fen Stage 01 | 200 | 45 Marks | — |
| `4-3` | `c4-crypt-6` | Crypt Depths VI | Clear The Crypt Level 6 | 200 | 50 Marks | — |
| `4-4` | `c4-mirewood-02` | Boardwalk Ambush | Clear Mirewood Fen Stage 02 | 220 | 50 Marks | — |
| `4-5` | `c4-boss-raid` | Titan Hunter | Win a Boss Raid encounter | 230 | 55 Marks | — |
| `4-6` | `c4-mirewood-03` | Spore Marsh | Clear Mirewood Fen Stage 03 | 240 | 55 Marks | — |
| `4-7` | `c4-hero-lv10` | Seasoned Veterans | Train any hero to Level 10 | 230 | 50 Marks | — |
| `4-8` | `c4-mirewood-04` | Heart of the Bog | Clear Mirewood Fen Stage 04 | 250 | 60 Marks | — |
| `4-9` | `c4-crypt-8` | Crypt Depths VIII | Clear The Crypt Level 8 | 250 | 65 Marks | — |
| `4-10` | `c4-mirewood-05` | Slay Mycelion | Clear Mirewood Fen 05 (Boss) | 300 | 100 Marks | Frostveil Field & Frostveil Town |

### Chapter 5 · Frostveil Field & Frostveil Town (`1,900 XP` · Cumulative `8,500 XP` → Rank 20)
| Step | Task ID | Title | Goal | Rank XP | Marks / Extras | Unlock Note |
| --- | --- | --- | --- | ---: | --- | --- |
| `5-1` | `c5-visit-frostveiltown` | Citadel in the Snow | Travel to Frostveil Town | 140 | 45 Marks | — |
| `5-2` | `c5-frostveil-01` | Frozen Frontier | Clear Frostveil Field Stage 01 | 160 | 50 Marks | — |
| `5-3` | `c5-frostveil-02` | Permafrost Trail | Clear Frostveil Field Stage 02 | 170 | 55 Marks | — |
| `5-4` | `c5-skill-lv5` | Mastered Arts | Upgrade any troop skill to Lv 5 | 180 | 55 Marks | — |
| `5-5` | `c5-frostveil-03` | Glacial Ruins | Clear Frostveil Field Stage 03 | 190 | 60 Marks | — |
| `5-6` | `c5-crypt-9` | Threshold of the Sovereign | Clear The Crypt Level 9 | 190 | 65 Marks | — |
| `5-7` | `c5-frostveil-04` | Monarch’s Approach | Clear Frostveil Field Stage 04 | 200 | 70 Marks | — |
| `5-8` | `c5-hero-lv15` | Champions of the Lantern | Train any hero to Level 15 | 200 | 70 Marks | — |
| `5-9` | `c5-temper-3` | Masterwork Forging | Temper any equipment to +3 | 210 | 75 Marks | — |
| `5-10` | `c5-frostveil-05` | Slay Skarr | Clear Frostveil Field 05 (Boss) | 260 | 125 Marks + Title `Master of the Lantern` | Rank 20 (Slot 5), Guild War |

---

## 4. Independent Crypt Milestone, Optional Achievements & Daily Bounties

### Crypt Milestone (`200 XP`)
| ID | Title | Goal | Available | Rank XP | Marks |
| --- | --- | --- | --- | ---: | ---: |
| `ms-crypt-10` | Fall of the Sovereign | Defeat The Crypt Sovereign on Level 10 | Ch 2+ | 200 | 100 |

### Optional Achievements (`600 XP` total — modest bonus, chapter-gated)
| ID | Title | Goal | Available | Rank XP | Marks / Extras |
| --- | --- | --- | --- | ---: | --- |
| `ach-right-element` | The Right Element | Land a hit with >100% elemental advantage | Ch 1+ (after `fields >= 1`) | 35 | 15 Marks |
| `ach-first-delivery` | First Delivery | Collect first worker batch | Ch 2+ | 40 | 10 Marks |
| `ach-down-in-the-dark` | Down in the Dark | Complete 1 Crypt mining run | Ch 2+ | 50 | 3 Cyan + 2 Purple |
| `ach-skill-of-your-own` | A Skill of Your Own | Upgrade any troop skill once | Ch 2+ | 45 | 15 Marks |
| `ach-light-at-the-gate` | Light at the Gate | Win a Home Raid defense | Ch 3+ | 60 | 25 Marks |
| `ach-raid-breaker` | Raid Breaker | Win a Boss Raid | Ch 3+ | 90 | 40 Marks + Title `Raid Breaker` |
| `ach-banner-breaker` | Banner Breaker | Defeat Ironcrest Vanguard in Guild War | Ch 5 complete | 130 | 50 Marks |
| `ach-war-of-the-lantern` | War of the Lantern | Defeat Sovereign’s Chosen in Guild War | Ch 5 complete | 150 | 75 Marks + Title `Lantern War Champion` |

### Daily Bounties (Chapter-Scaled)
Base bounty rewards are kept gentle (`25–45 XP`) so early play never skips Ranks, and scale up for mid/endgame via `bountyRankXpReward(bounty, journalChapter)`:
- **Chapter 1–2:** `1×` (~85–100 XP/day)
- **Chapter 3–4:** `1.5×` (~140–160 XP/day)
- **Chapter 5:** `2×` (~200–220 XP/day)
- **All Chapters Complete (Ranks 21–30):** `3×` (~300–360 XP/day)

---

## 5. Checklist When Adding a New Feature to a Chapter

1. **Pick the Chapter & Step** in Section 2 & 3 above and document it here.
2. **Add the gate** in `src/sim/featureGates.ts` (`FEATURE_GATES`) with `unlockRank` (chapter 1–6) and optional `requiresTaskId` (for mid-chapter step unlocks).
3. **Wire the UI gate** (dock button, map modal, or town building interaction) via `resolveFeatureVisibility` / `isFeatureUnlocked`.
4. **Add or update a Journal step** in `src/sim/adventurerRank.ts` (`JOURNAL_CHAPTERS`), keeping the chapter’s XP sum aligned with Section 1.
5. **Run `npm test` and `npm run build`** to verify XP totals, unlocks, and save migration tests.
