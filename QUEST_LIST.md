# The Last Lantern · NPC Quest List

Design draft · 15 December 2026. The quest names, NPC roles, reward amounts, drop odds, and event windows below are proposed for playtesting.

The playable Lanternhold quests are **Trouble at the Trailhead**, **The Scout’s Last Patrol**, **The Kitchen’s Herb Basket**, **Crates for the Bridge**, **A Ward for the Road**, and **Keep the Crossing Lit**. **Mail for the Watch** is suspended during the Crypt redesign. Players who already recorded its Crypt clear can deliver the crystals and claim. The remaining entries are design drafts.

**The Scout’s Last Patrol** is the Chapter I finale. After clearing Emberstead Fields Stage 04, accept it from the Lanternhold Gate Scout, defeat 4 Crypt Skeletons in Emberstead 03–04, then return for 12 Grave Marks and claim the corresponding Journal step. The other playable NPC requests remain in the Lanternhold Quests section. Chapter II requires the herb basket and bridge crates for its preparation steps.

Players take a request from a town NPC, gather supplies or hunt with their party, then return to that NPC to claim the reward. Most are optional entries in the Adventurer’s Journal. Main Journal steps and the Daily Bounty Board keep their own progress and rewards.

## Quest givers

These are proposed quest roles at existing landmarks. Place each NPC on an adjacent walkable tile and use that spot for both acceptance and turn-in.

| NPC ID | NPC | Where to find them |
| --- | --- | --- |
| `lantern-quartermaster` | Lanternhold Quartermaster | Lanternhold (`town`), outside the Storage House |
| `lantern-scout` | Lanternhold Gate Scout | Lanternhold (`town`), inside the north gate |
| `lanternhold-apothecary` | Herb Field Apothecary | Lanternhold (`town`), beside the Herb Field entrance |
| `lanternhold-lantern-keeper` | Bridge Lantern Keeper | Lanternhold (`town`), beside the south bridge landing |
| `lanternhold-blacksmith` | Lanternhold Blacksmith | Lanternhold (`town`), outside the forge |
| `lantern-archivist` | Lanternhold Archivist | Lanternhold (`town`), outside the Town Hall |
| `steppe-steward` | Steppe Caravan Steward | Steppe Town (`steppetown`), at the market plaza |
| `steppe-guildkeeper` | Steppe Guildkeeper | Steppe Town (`steppetown`), outside the Guild Hall |
| `frost-provisioner` | Frostveil Provisioner | Frostveil Town (`frostveiltown`), at the winter market |
| `frost-captain` | Frostveil Watch Captain | Frostveil Town (`frostveiltown`), outside the Guild Hall |

## Easy

One nearby hunt or a small delivery. Existing banked goods qualify, so a player can turn in a delivery during a short visit. Each quest is one-time.

| ID and quest | Accept and return to | Available when | Objective | Reward |
| --- | --- | --- | --- | --- |
| `easy-meadow-patrol` · Trouble at the Trailhead | Lanternhold Gate Scout | Emberstead Fields and Lanternhold unlock | Defeat 3 Earthlimes (`earthlime`) in Emberstead Fields Stage 01–02. | 12 Grave Marks |
| `easy-hungry-road` · The Hungry Road | Lanternhold Gate Scout | Emberstead Fields Stage 02 unlocks | Defeat 4 Earthliars (`earthliar`) in Emberstead Fields Stage 02–03. | 15 Grave Marks |
| `easy-herb-basket` · The Kitchen’s Herb Basket | Herb Field Apothecary | Workers unlock | Deliver 2 Red Herbs (`redHerb`) and 2 Blue Herbs (`blueHerb`) from the Herb Field or banked stock. | 15 Grave Marks + 1 Cyan Crystal |
| `easy-bridge-crates` · Crates for the Bridge | Bridge Lantern Keeper | Workers unlock | Deliver 3 Wood Logs (`woodLog`) from the Oak Grove or banked stock. | Iron Cap (`iron-cap`) + 8 Grave Marks |
| `easy-apothecary-ward` · A Ward for the Road | Herb Field Apothecary | Workers are unlocked and The Kitchen’s Herb Basket is claimed | Deliver 1 Red Herb (`redHerb`) and 1 Salmon (`salmon`) so the Apothecary can brew a ward for travelers. The Herb Field and Lanternhold’s River Bank supply the ingredients. Banked stock also counts. | 18 Grave Marks + 1 Salmon Ward Vial (`potion-healing-vial`) to use from the Bag |
| `easy-oasis-supper` · Supper at Palm Oasis | Steppe Caravan Steward | Steppe Town and Workers unlock | Deliver 3 Salmon (`salmon`). Palm Oasis and Lanternhold’s River Bank both supply them. | 20 Grave Marks |
| `easy-winter-stores` · Stock the Winter Shelves | Frostveil Provisioner | Frostveil Town and Workers unlock | Deliver 2 Blue Herbs and 2 Oak Logs (`oakLog`). Frostherb Field and Frostwood Grove supply them. | 24 Grave Marks + 1 Purple Crystal |

## Hard

Specialized hunts, a deeper Crypt run, or larger deliveries. The scout, steward, guildkeeper, and captain offer the four rows marked **Weekly** as a rotating contract pool. Only one weekly claim is available per player per week, shared across all four. The player picks any unlocked contract and can switch before recording progress. Other rows are one-time.

| ID and quest | Accept and return to | Available when | Objective | Reward | Cadence |
| --- | --- | --- | --- | --- | --- | --- |
| `hard-treant-trail` · Roots Across the Road | Lanternhold Gate Scout | Emberstead Fields Stage 03 unlocks | Defeat 6 Treants (`treant`) in Emberstead Fields Stage 03–04. | 28 Grave Marks + 1 roll from **Field Supplies** | Weekly |
| `hard-crypt-watch` · The Grave Sentinel’s Watch | Lanternhold Archivist | Crypt Level 4 is selectable | Clear a gameplay run of Crypt Level 4, ending with the Grave Sentinel. | 30 Grave Marks + 2 Cyan Crystals + 1 Purple Crystal | Once |
| `hard-lantern-keeper-watch` · Keep the Crossing Lit | Bridge Lantern Keeper | Crates for the Bridge is claimed and Emberstead Fields Stage 03 is selectable | Defeat 4 Crypt Skeletons (`skeleton`) in Emberstead Fields Stage 03–04 after accepting. The Keeper asks the party to clear the road for travelers crossing at dusk. | 30 Grave Marks + 2 Cyan Crystals | Once |
| `hard-blacksmith-watch-mail` · Mail for the Watch | Lanternhold Blacksmith | Crypt Level 2 is selectable | Clear the Crypt at Level 2 after accepting, then deliver 2 Cyan Crystals (`cyanCrystal`) for the forge. Crystals can come from Crypt mining or banked stock. | 35 Grave Marks + choose Crypt Mail (`crypt-mail`, melee armor) or 2 Purple Crystals | Once |
| `hard-dune-escort` · Make Way for the Caravan | Steppe Guildkeeper | Sunscar Steppe Stage 02 unlocks | Defeat 5 Dune Stalkers (`dune-stalker`) and 5 Sunscale Scorpions (`sunscale-scorpion`) in Sunscar Steppe Stage 02–03. | 34 Grave Marks + 1 roll from **Field Supplies** | Weekly |
| `hard-oasis-feast` · A Golden Catch | Steppe Caravan Steward | Steppe Town and Workers unlock | Deliver 2 Gold Salmon (`goldSalmon`) and 3 Salmon. | 30 Grave Marks + Leather Coat (`leather-coat`) | Once |
| `hard-fen-spores` · Clear the Boardwalk | Steppe Guildkeeper | Mirewood Fen Stage 02 unlocks | Defeat 5 Sporeling Dashers (`sporeling-dasher`) and 5 Blightcap Brutes (`blightcap-brute`) in Mirewood Fen Stage 02–03. | 38 Grave Marks + 1 roll from **Field Supplies** | Weekly |
| `hard-shiver-trail` · Footprints in Permafrost | Frostveil Watch Captain | Frostveil Field Stage 02 unlocks | Defeat 6 Rimefang Wolves (`rimefang-wolf`) and 4 Cryowisps (`cryowisp`) in Frostveil Field Stage 02–03. | 42 Grave Marks + 1 roll from **Field Supplies** | Weekly |

## Difficult

Bosses and longer commissions with guaranteed rewards. Each quest is one-time. The two proof requests accept an existing clear so returning players can claim from their town NPC without repeating a milestone.

| ID and quest | Accept and return to | Available when | Objective | Reward |
| --- | --- | --- | --- | --- |
| `difficult-crypt-commission` · The Lanternhold Commission | Lanternhold Archivist | Crypt Level 8 is selectable | Clear Crypt Level 8 after accepting, then deliver 2 Oak Logs and 2 Cyan Crystals. | 70 Grave Marks + choose Grave-Iron Broadsword (`grave-iron-broadsword`), Ember Staff (`ember-staff`), or 5 Purple Crystals |
| `difficult-sunscar-proof` · Proof Against the Colossus | Steppe Guildkeeper | Sunscar Steppe Stage 05 unlocks | Show proof of defeating Kharok (`kharok`) by clearing Sunscar Steppe Stage 05. | 65 Grave Marks + choose Sunscar Hornbow (`sunscar-hornbow`), Gilded Oasis Lute (`gilded-oasis-lute`), or 4 Purple Crystals |
| `difficult-bog-expedition` · Deep Fen Expedition | Steppe Guildkeeper | Mirewood Fen Stage 05 unlocks | Defeat 4 Gloomspore Puffballs (`gloomspore-puffball`) in Mirewood Fen Stage 03–04 and defeat Mycelion (`mycelion`) in Stage 05 after accepting. Objectives can be completed in either order. | 80 Grave Marks + choose Mirebloom Staff-Wand (`mirebloom-staff-wand`) or 5 Purple Crystals |
| `difficult-frost-armory` · Stock the Frostveil Armory | Frostveil Provisioner | Frostveil Town and Workers unlock | Deliver 4 Oak Logs, 2 Gold Salmon and 3 Purple Crystals. Frostwood Grove, Frozen Pond and Rimestone Quarry provide local sources. | 75 Grave Marks + choose Permafrost Morning-Star & Bulwark (`permafrost-morning-star-bulwark`), Glacial Spire Wand (`glacial-spire-wand`), or 6 Cyan Crystals |
| `difficult-sovereign-proof` · A Warrant for the Sovereign | Lanternhold Archivist | Crypt Level 10 is selectable | Show proof of defeating The Crypt Sovereign by clearing Crypt Level 10. | 100 Grave Marks + 1 **Sworn Hero Recruit** |

## Hidden

Each quest begins with a local rumor and a fixed, inspectable landmark. It appears in the Journal after discovery and acceptance. All four are one-time. The clue and inspect point stay available through travel, reloads, and later chapters.

| ID and quest | Discovery | Accept and return to | Objective after accepting | Reward |
| --- | --- | --- | --- | --- |
| `hidden-bridge-ledger` · The Bridgekeeper’s Ledger | After the first Journal visit to Lanternhold, the Quartermaster says the bridgekeeper left a ledger at the south end of the bridge. Inspect the ledger on the farm-road side. | Lanternhold Quartermaster | Deliver 2 Wood Logs and 1 Blue Herb. The objective becomes available when Workers unlock. | 22 Grave Marks + Lantern Hood (`lantern-hood`) |
| `hidden-caravan-seal` · The Missing Caravan Seal | With Sunscar Steppe Stage 03 unlocked, the Steward mentions a seal left by the Palm Oasis path. Inspect the marked crate on the town-side approach to the oasis. | Steppe Caravan Steward | Defeat 4 Dustwisps (`dustwisp`) in Sunscar Steppe Stage 03–04. | 42 Grave Marks + 2 Purple Crystals |
| `hidden-fen-dispatch` · The Boardwalk Dispatch | With Mirewood Fen Stage 03 unlocked, the Guildkeeper mentions a dispatch tucked by the first boardwalk. Inspect the dispatch on the first walkable plank of the west approach in Stage 03. Use a fixed inspect point near the entrance if the generated trail has no boardwalk on that approach. | Steppe Guildkeeper | Defeat 5 Gloomspore Puffballs in Mirewood Fen Stage 03–04. | 45 Grave Marks + title **Boardwalk Keeper** |
| `hidden-winter-vigil` · The Winter Vigil | With Frostveil Field Stage 03 unlocked, the Watch Captain hints at an old watch list. Inspect the brazier beside Frostveil Town’s winter market. | Frostveil Watch Captain | Defeat 4 Frostback Brutes (`frostback-brute`) in Frostveil Field Stage 03–04, then deliver 2 Blue Herbs. | 48 Grave Marks + title **Keeper of the Winter Vigil** |

## Event Quest

Each event is a reusable seven-day template. Actual dates come from the event configuration. Each quest is claimable once per event occurrence. The NPC and Journal show the objective deadline and the additional 72-hour turn-in window. For progress to qualify, hunts must be recorded and materials reserved with the NPC during the active window. The grace period is for claiming completed quests. Release any reserve if the claim window expires.

| ID and event | Accept and return to | Available when | Objective | Reward |
| --- | --- | --- | --- | --- |
| `event-lantern-market` · Lantern Market | Lanternhold Quartermaster | Event active; Workers unlocked | Deliver 3 Red Herbs, 3 Blue Herbs and 2 Wood Logs for the market stalls. | 30 Grave Marks + 1 roll from **Field Supplies** |
| `event-sunscar-caravan` · Sunscar Caravan Week | Steppe Caravan Steward | Event active; Sunscar Steppe Stage 02 selectable and Workers unlocked | Choose either to defeat 8 Dune Stalkers in Stage 02–03 or to deliver 4 Salmon and 1 Gold Salmon. Declare the route at acceptance. | 40 Grave Marks + 2 Purple Crystals |
| `event-fen-watch` · The Fen Watch | Steppe Guildkeeper | Event active; Mirewood Fen Stage 01 selectable | Defeat 5 Sporeling Dashers and 5 Blightcap Brutes in Mirewood Fen Stage 01–03. | 45 Grave Marks + 1 roll from **Field Supplies** |
| `event-winter-watch` · Winter Watch Muster | Frostveil Watch Captain | Event active; Frostveil Field Stage 03 selectable and Workers unlocked | Choose either to defeat 6 Frostback Brutes in Stage 03–04 or to deliver 4 Oak Logs and 2 Gold Salmon. Declare the route at acceptance. | 50 Grave Marks + title **Winter Watch Volunteer** on the first claim across all occurrences |

## Reward Pools

**Field Supplies** grants one listed bundle. Fixed rewards in the quest row are paid alongside the roll. Show the odds at acceptance and turn-in.

| Weight | Reward |
| ---: | --- |
| 50% | 2 Cyan Crystals (`cyanCrystal`) |
| 30% | 1 Purple Crystal (`purpleCrystal`) |
| 15% | 3 Cyan Crystals + 1 Purple Crystal |
| 5% | 2 Purple Crystals |

**Sworn Hero Recruit** grants one equally weighted class from the eligible, unowned subset of Alchemist (`alchemist`), Aegis Sage (`aegis-sage`), Fencer (`fencer`), and Dragoon (`dragoon`). Apply the class’s Shop rank gate (10 for the first three, 15 for Dragoon) and the existing roster cap. Award 25 Soul Shards when the roster is full or the eligible pool is empty. Show the eligible pool and fallback before confirmation. Deposit a recruit in Reserve. This quest grant is independent of Lantern Rite pity and summon counts.

## Integration Notes

- **Journal and NPC flow.** Show the giver, destination map and stage or source site, live objective counts, reward preview, and a **Return to NPC** state. Offer a travel shortcut to the town when the player tracks a quest. Show a preview of compatible classes for gear choices. For hidden quests, use the landmark clue before discovery and reveal the full objective on acceptance.
- **Progress and materials.** Start hunt counters and fresh clear objectives on acceptance. Credit party defeats using the gameplay encounter’s map, stage and monster kind, and credit Crypt clears by valid gameplay run ID and level. The two proof quests read existing progression milestones. Travel, defeat, and reload preserve accepted progress. QA and replay simulations are excluded. Deliveries read banked worker goods and existing crystal balances. Show pending worker goods separately with a reminder to claim them first.
- **Claim and retry.** Recheck objectives and available goods on confirmation. Consume turn-in quantities, grant the reward, and save the claim key in one progression update. Use the quest ID for one-time claims, a shared UTC week key for weekly claims (Monday 00:00 reset), and the quest ID plus configured event occurrence ID for events. A completed weekly contract remains claimable for 24 hours after reset and uses its original week’s claim key. Save event reservations as part of progression, subtract them from spendable balances, then consume or release them with the corresponding event update. Persist the committed reward so a retry, double-click, refresh, or cloud sync cannot roll or grant it again.
- **Pacing.** Keep these rewards outside the Rank XP curve and the Journal’s feature unlocks. Apply the game’s Marks multiplier once to the listed base Marks. Start with **Trouble at the Trailhead**, **The Kitchen’s Herb Basket**, and **Crates for the Bridge** to exercise hunts, deliveries, and fixed gear in Lanternhold. Add the weekly, hidden, and event flows once the base NPC turn-in works.
- **Playtest checks.** Confirm a hunt counts only its named target on the listed stages, a delivery spends exactly the previewed quantities, and an older save can claim either proof quest once. Check full and empty recruit pools, reward retries after save failure, NPC and Journal navigation at 375 px, week rollover, and event claim or release at the configured deadline. Track voluntary second-quest acceptance and completion, plus active time for hunts and worker wait time for deliveries. Use those results to tune counts and rewards.

## Game References

- Journal and gates. [Chapter Progression](CHAPTER_PROGRESSION.md), [Adventurer’s Journal](ADVENTURERS_JOURNAL.md), [feature gates](src/sim/featureGates.ts), [rank tasks and bounties](src/sim/adventurerRank.ts).
- Encounters and drops. [Wild map rosters](src/sim/maps.config.json), [monster catalog](src/sim/monsters.config.json), [field stages](src/sim/fieldStages.ts), [Crypt levels](src/sim/dungeon.ts).
- Supplies and rewards. [Worker sites](src/sim/workers.ts), [progression](src/sim/progression.ts), [equipment catalog](src/sim/equipment.config.json), [Shop](src/sim/shop.ts), [Lantern Rite pools](src/sim/gacha.config.ts).
