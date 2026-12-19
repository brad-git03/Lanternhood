# The Last Lantern

## Production workflow

For every game feature, decision, bug or test, first read [.codex/README.md](.codex/README.md). Follow the Notion writer setting below when using the private [production board](https://app.notion.com/p/4373ac64abf581f4b516d5fe9eab4142?pvs=204). The lead is the sole writer. Keep unrelated questions lightweight.

### Notion writer

**Notion writer: OFF**

- **ON** · Use the private production board and record results according to the workflow.
- **OFF** · Continue work without creating, updating, or commenting on anything in Notion, including the board, docs, and memories. Skip required board check-ins. Read-only access is available when useful. Omitted work stays unlisted unless the user explicitly asks to log it later.

This setting applies to the lead and all specialists. It takes precedence over the Notion workflow steps in .codex/README.md. “Turn the Notion writer off” or “turn the Notion writer on” changes this project default. “Skip Notion for this task” or “log this task in Notion” overrides the default for that task only. Treat a missing or unrecognized setting as OFF.

### Specialist agents

**Specialist agents: OFF**

- **OFF** · The lead handles review, implementation, QA, and Notion updates directly. A request to use a named agent or role for a specific task enables that review for that task only.
- **ON** · For substantive decisions or changes, use one relevant specialist per task by default. Keep the brief focused and the report concise. Delegate more only when the user requests it. Routine work stays with the lead.

Use this setting for all delegation decisions on this project, including the routing step in .codex/README.md. Treat a missing or unrecognized setting as OFF. To change the default across project chats, change the setting above. A temporary request to use or skip agents takes precedence for the current task.

### Terminal output

Prefer explicit RTK commands for supported, interactive reads where a summary is useful, such as `rtk git status` and `rtk git log -10`. In managed Windows shells where RTK is missing from PATH, check the user WinGet package directory under `%USERPROFILE%\AppData\Local\Microsoft\WinGet\Packages` for the installed `rtk-ai.rtk` executable. Use native commands when RTK is unavailable, the native output is already concise, or exact output is needed for tests, debugging, or parsing. Use the underlying command for actions that require separate authorization. This project uses explicit invocation in PowerShell and does not require an automatic hook.

This file is the project handoff for coding agents. The workspace contains a Phaser, TypeScript, and Vite crypt fight prototype, along with art assets and asset tooling.

## Done · Combat stats and HUD

This pass is complete. [COMBAT_AND_UI.md](COMBAT_AND_UI.md) remains the reference for combat and UI changes, so read it before changing either.
- Hit events carry `hpLost`. A floating `−N` appears once per hit, timed on simulation time.
- A collapsible Warden stats panel and an Animation QA panel are in the HUD.
- In the browser, the default fight, empowered guard, Replay, display-speed determinism, the overkill `−4` case, and a 375 px narrow layout were all checked.

## Done · Grave Marks, training, and shared troop attributes

This pass follows [COMBAT_AND_UI.md](COMBAT_AND_UI.md). The per-point values, reward, training price, and XP curve are still provisional balance defaults.
- Progression (wallet, level, XP, unspent points, six shared attributes, claimed run IDs) is saved in IndexedDB. A gameplay victory credits 10 Grave Marks once per run ID and leaves XP alone. Train turns 10 Marks into 25 XP and resolves level-ups. QA encounters and Replay never touch progression.
- Troop stats are derived by role and snapshotted when an encounter starts. Crits are rolled from a seeded PRNG once per resolved hit. AGI scales attack windup, impact, follow-through, and recovery in both the simulation and the frames. Spell damage and cast-speed formulas exist, but no spell is cast yet.
- The top HUD and Status panel follow `previews/top-hud.html` and `previews/status-panel.html`. Critical hits use the orange burst with a `CRIT` label.
- Checked in the browser: a gameplay victory (+10, XP unchanged, duplicate claim refused, next run auto-starts), QA Replay with no reward, four trainings to level 2, a STR spend that applies from the next run, persistence across reload, the forced crit popup at auto and 2× zoom (including `−100`), and the 375 px layout. `npm test` (39 tests) and `npm run build` pass.

## Done · Dungeon mining and conquest

This pass follows [DUNGEON_MINING.md](DUNGEON_MINING.md). The mining rules are provisional, except the 5-second minimum unload and the 60-second respawn.
- A gameplay victory credits 10 Grave Marks once and keeps the cleared room. On the victory step, the surviving troops walk back to the entrance on the floor, around walls, the vein and crystals, and vanish in the arch (`leaving`, then `gone`, with a `left-room` event). **Deploy miners** is offered once they have left and the skeleton's death pose is held, so only the miner works the room. The corpse stays. Defeat still retries after 3.5 s. QA encounters and Replay offer no mining.
- One miner enters through the left arch and mines the nearest reachable crystal (12 HP, 4 per swing on frame 3). It carries up to 3 crystals, unloads for 5 s at the entrance, and waits for respawns when the room is empty. Respawns land 60 s later on a seeded, eligible cell. The Warden and the corpse block walking, with a squeeze-past fallback.
- The 3-minute timer runs on simulation time, so Pause and Step hold it. At expiry, delivered plus carried crystals form the reward, and **Dungeon completely conquered** stays up until **Start next expedition**. The reward and a mining claim are saved together, and a failed save offers **Retry save**.
- Checked in the browser: a deploy double-click starting one miner, `12 → 8 → 4 → 0` with art changes and one pickup icon, the bubble on tap and hover, an unload, a failed save then retry, a duplicate claim refused, persistence after reload, Start next expedition, QA locked during mining, and the 375 px layout. `npm test` (60 tests) and `npm run build` pass.

## Done · Party · Warden, Wizard and Priest

Gameplay runs use the `crypt-party` setup, with the Warden (melee), the Wizard and the Priest (both mages) against the Crypt Skeleton. The solo-Warden setups remain for QA and the COMBAT_AND_UI acceptance checks.
- `src/sim/class/wizard.ts` and `src/sim/class/priest.ts` load the caster kits through `src/sim/class/caster.ts`. Their `cast` clip becomes the shared `attack` action, with `releaseIndex 2` as the cue. Each fireball deals `round(3 + MATK × 0.5)`, which is 7 for the Wizard (8 MATK) and 6 for the Priest (6 MATK). These are provisional values.
- At release the encounter spawns one projectile with a snapshot of damage and crit. It moves 6 tiles/s in the fixed step and hits once when its step reaches a 0.35-tile radius. It fizzles if its target dies or leaves, after 3 s, or when the encounter ends. Cast Speed scales the windup to release, and AGI scales the rest of the clip and the recovery.
- Every troop's stats come from the shared attributes. Mages get 1.5× Luck, INT adds MATK, and DEX adds Cast Speed. Walking troops keep 0.75 tiles from allies. All surviving troops withdraw after a victory, and the top HUD's troop bar sums all three (96 HP at base).
- The view uses the casters' cuff sheets (sheet ids `wizard-cuff` and `priest-cuff`, kept apart from the overworld's body sheets). It draws the wand with the kit's flip, pivot and rotation, and starts each fireball sprite at the transformed `spellOrigin`.

## Done · Dungeon progression · 10 Crypt levels

This pass follows [Dungeon_progression.md](Dungeon_progression.md). The lineups, HP targets, damage scaling and MVP tuning are provisional.
- `src/sim/dungeon.ts` is the level catalog. Levels 1–9 have two waves and a mini-boss, and Level 10 is a solo MVP, **The Crypt Sovereign** (480 HP, a zombie kit drawn at 3×). Group HP is split across each group by its kits' base HP. Enemy damage rises 12% per level, and recovery shortens 3% per level, down to 75%. `src/sim/monsters.ts` loads the Skeleton, Zombie, Slime and Bat Familiar kits.
- Waves run inside `stepEncounter`. When a non-final wave falls, the next enters once the last death animation finishes. Pending attacks and projectiles expire first, and the party keeps its HP, positions and fallen troops. Only the final wave sets a winner. A wipe ends the run at any wave. Pause and Step hold wave changes.
- The save stores `cryptHighestCleared`. `claimLevelClear` credits 10 Grave Marks, the run claim and the unlock in one commit, never lowers the highest clear, and refuses a repeat claim or a locked level. Older saves start at zero clears.
- `expedition.ts` adds `startLevel`, `retryLevel`, `enterLobby` (the party in an empty room) and `canChooseDungeon`. Selection is disabled during mining and pending or failed reward saves. Defeat no longer auto-retries. Entering The Crypt opens the selector.
- The HUD has **Choose dungeon** (a native modal listing levels as Available, Cleared or Locked), wave text (`Wave 2 of 3`, `Wave 3 of 3 · Mini-boss`, `MVP Battle`), a named MVP bar, a **Retry level / Choose dungeon** defeat dialog, and level-aware victory text with **Retry save**.
- Base-party balance sweep: Levels 1–3 clear at base stats. About 10 points each in STR, VIT and INT reach Level 7, and 25 each beats the MVP.
- Checked in the browser:
  - The selector opens on entry, works by keyboard and at 375 px, and returns focus to its opener.
  - Level 1 played through three waves with HP carrying over, Pause holding the wave change, and no mid-level credit.
  - A failed clear save was retried with the same run ID, crediting +10 once and unlocking Level 2, which persisted after reload.
  - Mining locked the selector. A defeat showed **Retry level**, which restarted the level at Wave 1 with full HP.
  - The Level 10 MVP fight recorded The Crypt as cleared.
  - My test save was restored afterwards.

## Done · Skill Troops modal & crystal upgrades

- `src/sim/skills.ts` defines the 15 troop skills across Lantern Warden, Wizard, Priest, and preview Archer, using the 24 × 24 icons in `assets/ui/skills/`, with per-skill cooldowns (`cooldownMs`) displayed in the modal.
- Skills start at Level 1 (up to Level 10) and scale power by +15% per level. `skillUpgradeCost` increases the required Cyan and Purple crystals per level.
- `src/sim/progression.ts` persists `skillLevels` in IndexedDB and validates crystal deductions in `upgradeSkill(p, skillId)` before committing via `ProgressionStore`.
- `src/ui/hud.ts` and `src/style.css` add a **Skill Troops** button in the top HUD that opens a native `<dialog>` modal (`#skills-modal`) styled after the Status UI window, with a crystal balance strip, troop tabs, pixel-art skill icons, cooldown tags, and per-level crystal cost chips.
- `src/game/SkillIconView.ts` groups multiple active or cooling-down skills from `actor.skillStates` side-by-side together in one centered floating tray above the troop's HP bar.

## Done · Character skill art and previews

- [CHARACTER_LOGIC.md](CHARACTER_LOGIC.md#character-skills) records the 12 skill names, planned automatic triggers, visuals, cues, and asset manifests. Their live combat definitions are pending.
- Use the [Warden preview](previews/warden-skills.html), [Wizard preview](previews/wizard-skills.html), and [Priest and Archer preview](previews/priest-archer-skills.html) on the Vite dev server. The caster previews reuse the existing cast sheets. Storm Rain marks a 3 × 3 tile area, and Radiant Bolt places a holy cross above its target.
- Archer body and weapon layers are independent. Pinning Shot and Piercing Shot each have their own arrow sprite. The Piercing Shot trail starts at release and grows with the arrow across both contacts.

## Done · Live class skills in combat

Nine skills now resolve in the fixed-step simulation. The rules and numbers are in `src/sim/combatSkills.ts` (provisional). Cooldowns come from the skill catalog, and every value scales with the skill's crystal level via `skillPowerPct` (+15% per level). Basic attacks scale with their own skill level too. Archer skills also resolve in combat and use the modular Archer kit.
- **Warden:**
  - **Sweeping Cut** fires when two or more enemies are in reach (range + 0.3) and hits each once.
  - **Tempered Strike** fires against mini-bosses and the MVP for 1.8× damage. Both play their own 7-frame body clips, sword grips and effect sheets.
  - **Lantern Guard** reacts to a heavy enemy attack on the Warden and cuts the next hit by 40%.
- **Wizard:**
  - **Storm Rain** fires over a cluster of two or more enemies. It marks a 3 × 3 area, then lands three volleys after a 450 ms warning.
  - **Firebolt** is a faster bolt dealing 4 + MATK.
  - **Arcane Ward** shields the Wizard below 50% HP.
- **Priest:**
  - **Mend** heals the lowest ally below 60% HP, even while out of enemy range, after a 260 ms mote flight.
  - **Radiant Bolt** fires when no ally needs Mend, with 1.5× damage against skeletons and zombies.
  - **Sanctuary** shields the troop a heavy attack targets.
- **Shared rules:**
  - A heavy attack comes from a boss, or deals at least 25% of the target's max HP.
  - Guard reduces damage first, then shields absorb, and `hit.blocked` records the difference.
  - New events: `skill-cast`, `mend-release`, `heal`, `shield`, `storm-mark` and `storm-volley`. Hits carry `skillId`.
  - Storms and pending heals clear between waves and at the encounter's end.
- `src/game/SkillFxView.ts` plays every effect from the kits' manifests on simulation time: bolts, impacts, the holy cross, the storm circle and hail, Mend motes and rings, and shields. It also shows green `+N` heals and `N blocked` notes. `ActorView` draws the Warden's skill body sheets (the Crimson Knight falls back to its attack frames), the effect overlays, and the guard shield. Troops' `skillStates` feed the icon trays.
- Balance at base stats moved from clearing Levels 1–3 to clearing Levels 1–5.
- Checked in a production snapshot served on a separate port: Radiant Bolt's cross and burst, Tempered Strike and Lantern Guard against the Skeleton Guard (`3 blocked`), Firebolt, Storm Rain volleys over a cluster, Sweeping Cut, and Mend's `+12` heal. `combatSkills.test.ts` has 13 tests.

## Done · Lanternhold redesign · open river town and work lots

Lanternhold is now one hand-authored 44 × 44 map (`src/sim/town.ts`), fully open, with no districts or unlocking. The district purchase UI is gone, and `buyTownDistrict` remains only for older saves.
- **North of the river:** the walled town. Slim Emberstead stone fences (one cell per segment, turned to run along their axis) have watchtowers at the gate and corners. Inside are a cobbled avenue, a high street and a plaza with wells and market stalls, the town hall and workshop, cottage lanes, a training yard, the storage house, and a park pond.
- **The river** runs the full width along gx at rows 20–24, using `river-stone-bridge.png` for the bridge piece and the generated `assets/generated/town/river-straight.png` elsewhere. Only the bridge deck (piece columns 3–4, global gx 19–20) crosses it, and the art is clipped to the map outline.
- **South of the river:** farmland with two wood-fenced work lots, the Herb Field (12 plots) and the Oak Grove (6 oaks). Beyond them are a second pond, a farmhouse, and a woodland pond in the forest belt that rings the east and south edges.
- `tools/build_town_assets.py` writes the straight river piece and `water-cells.json` (pond water cells measured from the art). Re-run it after editing the water art.
- `src/sim/townWork.ts` steps two farmers on a fixed 60 Hz clock.
  - **Crop lots:** plant (seeds land on clip frame 3), grow seeds → small → large sprout over 6 s per stage, then harvest (chop clip) into chopped sprouts and an herb.
  - **Wood lots:** 3 chops take an oak to half-cut, 3 more to logs, then the log is collected and the oak regrows in 20 s.
  - Two farmers on one lot take different spots. All values are provisional.
- Progression saves `town.assignments` (farmer → lot, or resting) and `town.goods` (red and blue herbs, wood and oak logs). Goods bank as each item is collected. `TownView.ts` draws the layout, crops, oaks, farmers, seed scatter and item pickups. The town panel has a lot picker per farmer and goods counters, and tapping a fenced lot highlights it.
- Farmers only work while Lanternhold is on screen. Offline progress is a later phase.

## Done · Emberstead Fields · open wilds map

`src/sim/fields.ts` generates **Emberstead Fields** (map id `fields`), a seeded 64 × 64 wilderness. It's bigger than Lanternhold (44 × 44) and has no buildings or fences.
- Layered value noise (11- and 4-cell lattices) sets a woods level, raised within 5 cells of the edges. `WOODS_SHIFT` keeps about 50–65% of the map open meadow, and `FOREST_AT` is where dense pines and groves (on darker forest floor) begin. Meadows get lone oaks and pines and the odd bare-earth patch.
- Two dirt trails cross the map, one west → east from the entrance `(2, 32)` and one north → south, with trees thinned beside them. Up to five 6 × 6 woodland ponds sit in open meadow. Their water cells come from `assets/generated/town/water-cells.json`.
- The map exposes `spawnCells`: open meadow cells with no tree or water in their 3 × 3 neighbourhood, at least 10 steps from the entrance. These are ready for monster spawns. The same world seed always gives the same map.
- `tools/build_fields_assets.py` writes `assets/generated/fields/tileset.png`: Lanternhold grass and earth plus Gloamroot's dark grass. Oaks use `assets/gathering/oak-tree/full.png`, and ponds use `woodland-pond.png`. The map is reachable from the top travel nav and the floating HUD's travel list.

## Done · Sunscar Steppe · open savanna map

`src/sim/steppe.ts` generates **Sunscar Steppe** (map id `steppe`), a seeded 64 × 64 savanna the same size as Emberstead Fields. It reuses Fields' `rng`, `valueNoise` and `trail` helpers.
- Noise layers set scrub density (thicker near the edges), sandstone outcrops and cracked earth. The tileset at `assets/maps/sunscar-steppe/tileset.png` has golden grass (`grass`), sandy trail (`earth`) and cracked red earth (`moss`). Two sandy trails cross from the entrance `(2, 32)`.
- Flora and landmarks come from `assets/maps/sunscar-steppe/{flora,landmarks}/` and are drawn at their manifest `groundAnchor`. Tall savanna grass is decoration only. Every other prop blocks walking (`STEPPE_BLOCKING_PROPS`). Up to four 6 × 6 desert oases (`kind: 'oasis'`, with water cells from `desert-oasis-pond.json`) and three ruin sites (an archway ringed by ruins, cairns and boulders) are placed in open ground.
- `WILD_MAPS` / `isWildMap` in `overworld.ts` mark Fields and Steppe as deployable. `FieldsEncounter` now carries `mapId`, `config` and `entrance` and reads its roster from `maps.config.json` (Steppe: Earthlime, Earthliar, Skeleton, plus the serpent boss; all provisional). Travelling to another map withdraws the party.
- The map is in the top travel nav and the floating HUD's World Map. `steppe.test.ts` covers it.

## Done · Steppe Town · walled desert town

`src/sim/steppeTown.ts` builds **Steppe Town** (map id `steppetown`), a hand-authored 48 × 48 town with no monsters (`maxMonsters: 0`).
- A stone wall (Emberstead stone fences) with watchtowers on the corners and flanking four gates encloses a sandstone-paved avenue, cross street, lanes and an 8 × 8 market plaza with wells and stalls. The civic quarter has the guild hall, town hall, workshop, training yard and a palm-oasis park. The south quarter has the storage house, a market yard and about 50 cottages.
- Buildings are enlarged to fill bigger footprints: cottages 2 × 2 (scale 2), workshop and training 3 × 3 (1.5), the hall 5 × 3 (1.5), the guild hall 4 × 5 and the storage house 4 × 4. They carry a faint sun-bleached tint. `buildingArt.ts` now also loads `guild-hall` and `storage-house`, and kits without `pixelsPerWorldPixel` draw 1:1.
- Outside the wall are three wood-fenced herb farms (`STEPPE_TOWN_FARMS`, with names painted on the ground and crop rows that sway), three oases, and steppe scrub that thickens toward the map edge.
- `OverworldMap` gained `structures` (`MapStructure`) and `labels`, drawn by `OverworldScene.drawStructures`. `tools/build_steppe_town_assets.py` writes `assets/generated/steppe-town/tileset.png`: the three steppe rows plus Lanternhold cobbles recolored to sandstone.
- The party spawns at the plaza, walks where tapped, and followers roam the paved streets. `steppeTown.test.ts` covers it.

## Done · Mirewood Fen · swamp forest wilds

`src/sim/mirewood.ts` generates **Mirewood Fen** (map id `mirewood`), a seeded 64 × 64 swamp forest the same size as Emberstead Fields, deployable like the other wild maps.
- The `assets/maps/mirewood-fen/tileset.png` rows are damp moss (`grass`), muddy peat trail (`earth`) and shallow bog (`moss`). A wetness noise field floods low ground into bog, roughly 25–40% of the map. Bog is impassable except on **wooden boardwalks**, which carry the two trails (west → east from `(2, 32)` and north → south) across it. Trails hold a straight line over bog, and planks run along gx, or flipped along gy.
- All scenery is `MapStructure` `kind: 'scenery'` with an `art` name, drawn at the manifest `groundAnchor` (the footprint centre). Manifest footprints are clearance areas. `BLOCKS` says which cells actually block: a willow only its root cell (willows may crowd, so only the root and its four neighbours stay clear), the archway its two pillars, an idol its centre. Toadstools and boardwalks block nothing.
- Willows and mangroves get denser toward the edges and in deep woods. Reeds fringe the bog, toadstools glow under the trees, and there are rotting logs, mossy boulders on the banks, sunken idols in the bog, lantern posts along the trails, and up to two overgrown archways over straight stretches of the north–south trail.
- `spawnCells` only lists moss reachable from the entrance. The roster is Treant, Earthlime and Earthliar, plus the serpent boss (provisional). Don't use Zombie, Slime or Bat on wild maps: their crypt aggro range is 99, so the whole map chases the party.
- Performance: `isFloor` now caches each walls array as a key set, and chase paths in `encounter.ts` use a bounded search (`CHASE_PATH_NODES`). `mirewood.test.ts` covers the map.
- The swamp monster kits (`sporeling-dasher`, `blightcap-brute`, `gloomspore-puffball`, the Mycelion boss) aren't wired as `MonsterKind` yet. The Murky Bog Pool (Asset 4 of the art brief) wasn't delivered, so bog comes from the tile row.

## Done · Frostveil Field and Frostveil Town

**Frostveil Field** (`src/sim/frostveil.ts`, map id `frostveil`) is a seeded 64 × 64 wild map with its entrance at `(2, 32)`. It uses the `fields.ts` `rng`, `valueNoise` and `trail` helpers.
- The `assets/maps/frostveil-tundra/tileset.png` rows are deep snowfield (`grass`), packed frost trail (`earth`) and permafrost (`moss`, under the forest). Every prop is a `kind: 'scenery'` structure with its exact manifest footprint, drawn at its ground anchor. Art ids are namespaced (`frostveil-tundra/<prop>`, texture `scenery-<folder>/<prop>`) because maps share prop names such as `stone-cairn`.
- Snow-laden pines and dead trees grow on permafrost, with 4 × 4 dense pine groves deep in the forest and the forest thickening toward the edges. Scrub, boulders and logs dot the snowfield. Up to five ruin landmarks cluster a frozen ruin with boulders, a fallen log and a cairn.
- Trail braziers and cairns mark every third trail bend and the trail crossing. Up to two frost-carved archways straddle straight north–south stretches: their pillar columns block, and the 2-tile centre stays walkable.
- One or two 12 × 12 frozen lakes sit in open snowfield, clear of trails and the entrance. The ice is walkable, and only the open-water hole blocks.
- `spawnCells` are open snowfield cells, reachable from the entrance, with nothing blocking in their 3 × 3 neighbourhood, at least 10 steps from the entrance. The roster is Rimefang Wolf, Frostback Brute and Cryowisp, plus the boss Skarr, the Glacial Monarch (provisional).
- Rimefang Wolf has a 1.5 × 1.5 tile terrain footprint and 72 × 72 sprites. Frostback Brute has a 2 × 2 tile terrain footprint and 96 × 96 sprites. Their footprints must clear terrain during roaming and chasing.

**Frostveil Town** (`src/sim/frostveilTown.ts`, map id `frostveiltown`) is a hand-authored 48 × 48 walled town with no monsters. Every piece is at 1:1 scale with its manifest footprint, and placement throws on any overlap.
- **Wall** (`WALL_MIN 6`, `WALL_MAX 41`): 2 × 1 snow-capped wall segments (turned with `flipped` to run along gy), 3 × 3 watchtowers on the corners, and 4 × 2 gates on the four roads. Gate pillars block and their two middle cells stay open.
- **Streets:** a frost-dusted cobble avenue and cross street (`road`), and a 10 × 10 flagstone market plaza (the new `plaza` ground) with a well, two winter stalls and a brazier.
- **Buildings:** the civic quarter in the north has the Guild Hall, Training Yard, Storage House, Town Hall and Workshop. The shop row south of the plaza has the Tool Shop, Blacksmith Forgery and Alchemy House. Cottage lanes run south and along the sides, with street braziers. There are walkways of at least 2 tiles between most buildings. Each building loops its 5-frame `*-idle.png` strip.
- **Outside the wall:** Frostherb Field (crop rows) and Frostwood Grove (three oaks) are wood-fenced lots on the south farmland, with painted names. They are decorative and not yet wired to `townWork`. A frozen pond (the ice-lake art at half scale, 6 × 6, because a 12 × 12 lake can't fit outside the wall) sits in the south-west corner, and snow-laden pines ring the map edges.
- `tools/build_frostveil_town_assets.py` writes `assets/generated/frostveil-town/tileset.png`: the three tundra rows plus the town's cobble and flagstone rows.
- `OverworldMap` gained the `plaza` ground, `MapFeature` `kind: 'ice-lake'` with an optional `scale`, and `StructureKind` `'oak'`. `frostveil.test.ts` and `frostveilTown.test.ts` cover footprints, overlaps, walkable gates and archways, paths and spawn cells.

## Done · Rented workers and town work sites

Workers are rented, not owned. The prices, contract lengths, intervals, traits and capacity are provisional.
- `src/sim/workers.ts` holds the rental model. Each `RentedWorker` has a contract end, an optional trait (20% roll), and a map and site. Capacity is 5. The Shop's **Workers** category rents Farmer, Fisherman or Miner for 2 hours. New saves get a free 24-hour starter crew, and old saves migrate their permanent crew to it.
- Lanternhold lots stay live (`townWork.ts`, on screen only). Every other site gathers on elapsed real time (`itemsDue`, `tickWorkers`), including offline. When a contract ends the worker leaves, and their unclaimed goods wait in `town.pendingGoods` until **Claim All**. Firing deletes them.
- Sites: Steppe Town (Sunroot, Saffron and East Terraces fields, Palm Oasis, Sunstone Quarry), Frostveil Town (Frostherb Field, Frostwood Grove, Frozen Pond, Rimestone Quarry), and the Crypt's Grave-Iron Vein (after a Level 1 clear). The quarries are authored in `steppeTown.ts` and `frostveilTown.ts`.
- **Storage houses.** Every town has a storage house, and workers use it. Lanternhold's live crew already carries loads to its door (`townWork.ts`). In Steppe Town and Frostveil Town (`STORAGE_MAPS`), a time-based worker walks out from the storage door (`STEPPE_TOWN_STORAGE` / `FROSTVEIL_STORAGE`), gathers a load of `CARRY_LIMIT` (3), carries it back on a `findPath` route and hands it in at the doorstep. Each load takes three intervals, and it counts in `itemsDue` the moment it is handed in. At contract end, the load being carried counts too. The cottage that blocked Steppe Town's storage door was removed.
- `src/sim/siteWork.ts` picks each site's work spots (furrows, beside each grove oak, shore cells whose cast lands in water, the front faces of quarry rocks), plans the storage trips, and derives a pose from the same clock as `itemsDue`. Trips use at most 45% of a load's time. `src/game/SiteWorkView.ts` draws the workers:
  - farmers planting, harvesting and chopping, fishermen casting and reeling with the line, and miners swinging;
  - a `n/3` load bubble, an item pop on each pickup, a hand-in bar at the door, and `+3 stored` as the items rise into the house;
  - workers at a storage house's front faces drawn in front of it (`beforeStorageFront`).
- `src/ui/workersPanel.ts` is the Workers panel: Active Workers (contract time, map and site pickers, Fire with confirmation), Gather Materials (idle preview carousel, totals, Claim All) and Bonus (traits). `workers.test.ts` and `siteWork.test.ts` cover the rules.

## Done · Ambient town chatter and skill showcases

This is visual only, and all the values are provisional. `src/sim/townChatter.ts` is a pure state machine (`createChatter`, `stepChatter`, `resetChatter`, `activeBubbles`). `src/game/TownChatterView.ts` draws it.
- **Who chats:** the party followers (`people[1..]`) and the off-duty `townsfolk` in Lanternhold, Steppe Town and Frostveil Town. The player-controlled leader never chats. Chatter stops during boss raids and guild wars and resets on a map change or a party change.
- **How a conversation starts:** every 5–9 s, an available character picks the nearest free partner within 9 tiles. They walk to a free tile next to the partner (`routeWalker`), and both turn to face each other. Each conversation has 2–4 lines mixing class lines, map lines and casual lines. At most 2 conversations run at once, and each character rests 18 s afterwards. Townsfolk walk back to their spot when they finish.
- **Showcases:** about 35% of conversations end in one. The performer plays a real skill aimed away from the watcher, through an isolated `createSkillDemo` encounter with an invisible target. It has no damage numbers, no sound, and no effect on HP, cooldowns, mana or progression. The watcher reacts with `!`, sparkles and praise.
  - A class with no showcase-able active skill falls back to its basic attack. The Merchant never performs, and skills that move the performer are excluded.
  - Only one showcase renders at a time.
- **Bubbles:** they match the site-work bubble style, sort by speaker Y above the world, and hide off screen. `townChatter.test.ts` covers the rules.

## Done · Alchemist in game, skill-tree fix

- The Alchemist (64 × 64, ranged flask thrower) is drawn in every combat view: body and flask-in-hand sheets per action and skill clip (`ALCHEMIST_BODY_SHEETS`, `ALCHEMIST_FLASK_SHEETS`, `preloadAlchemist`), the throw origin from each frame's `spellOrigin` (or `rightPalm`), overworld walker, party-card portrait, equipment preview and town chatter. The Crypt expedition now passes its stats. QA setup: `crypt-party-alchemist`.
- Flasks fly as `SKILL_PROJECTILES` (`basic-flask`, `miasma-flask`, `tonic-flask`, `volatile-flask`) on a parabola (`projectileArcPx`, the kit's `projectileArc.peakPx` scaled to the room tile). `SkillFxView` plays the basic splash, Miasma shatter and a 3 × 3 pool under actors, Tonic burst, Volatile impact, Volatile Brew and Alchemical Haste. A tonic landing on an ally emits `projectile-expire` with reason `contact` so its sprite is retired.
- Alchemist skill icons are generated from its own flask and effect art by `python -B tools/build_alchemist_skill_icons.py` into `assets/ui/skills/alchemist/` (placeholders until drawn icons exist). Six Alchemist weapons were added to `equipment.config.json` (provisional stats, default flask art).
- Skill tree: troops without prerequisites placed a third extra skill on the same cell as the first, hiding Dragoon **Impale** and Samurai **Heartseeker**. Extra skills now fill rows of two per tier, and `skillTree.test.ts` checks every troop has one cell per skill.
- The base roster is 14 with the Alchemist, so `BASE_TROOP_LIMIT` rose from 17 to 18 to keep room for all four shop troops.

## Done · Elements

`src/sim/elements.ts` holds the 10 elements (neutral, water, earth, fire, wind, poison, holy, shadow, ghost, undead) and `ELEMENT_TABLE`, indexed `[target][attack]` in percent. All assignments are provisional.
- **Skills:** `element` in `skills.config.json` (`SkillDef.element`, default `neutral`). `neutral` attacks take the weapon or ammo element (endow). `forcedNeutral` (Coin Burst, Bribe, Armor-Piercing Round) never does. The per-skill `undeadMul` is retired (all 1); Holy → Undead 150% replaces it.
- **Monsters:** top-level `element` (and optional `attackElement`) in `monsters.config.json`, copied into `base`. Boss spells use `MONSTER_SKILL_ELEMENTS` (serpent fire/ice, Solar Rupture, Glacial Shatter, Sporefall Bloom, Void Singularity).
- **Equipment:** `element` on weapons and ammo (endow, ammo wins) and armor (the wearer's defensive element). `deriveStats` snapshots `weaponElement` and `element`.
- `applyHit` scales every opposing hit, DoT ticks included, before the crit roll. Hit events carry `element` and `elementPct` (when not 100). At 0% the hit deals 0 and pops `Immune`.
- The skill preview shows an Element row for damaging skills, the equipment tooltip shows the element, and the combat log appends `(Fire 150%)`. `elements.test.ts` covers the table, endowment, configs and combat.

## Done · Aegis Sage

- The Aegis Sage is a recruitable support mage for 30 Grave Marks. The troop limit is 19. Combat, the overworld, equipment and party cards use his four-direction body and floating grimoire. The Skill Troops tree uses the existing three active slots.
- Provisional tuning: a 120 ms basic recovery, 9 s Downpour with six timed hits, 12 s Imprisonment with a 1.5–2 s bind, 20 s Enlightenment with an 8 s self buff, and 10 s Aegis Ward with a 4 s shield. The third offensive release empowers the entire cast, area resistance protects the Sage, and an offensive kill restores mana once per cast.
- The 60 s Arcane Barrier raises for 400 ms, protects until 5 s, and checks each ally's cell at impact. It blocks regular enemy area damage and reduces boss area damage by 60–70%. The shared limits are 75% combined damage reduction, one shield up to 30% max HP, and 6 s immunity after hard crowd control.
- The rune counter, resistance flash and mana particles use tinted channel-seal, ward-shield and Gold Dart frames pending final drawings. Crypt Animation QA includes separate defensive and offensive Sage encounters.

## Done · Fencer

The Fencer is a recruitable melee duelist (96 × 96, ground anchor `(48, 70)`) for 30 Grave Marks, and a Bound Spirit in the Lantern Rite. The troop limit is 20. All numbers are provisional, and [docs/FENCER_PROMPT.md](docs/FENCER_PROMPT.md) is the design brief.
- **Kit.** `src/sim/class/fencer.ts` loads `assets/characters/fencer/modular/animation-and-equipment.json`: `FENCER_ANIM`, the four skill clips, the lunge root motion (`lungeProgress`), Riposte cues, the Thousandfold hit offsets and per-frame sockets (`FENCER_FRAMES`: grip, `behindBody`, `bladeTip`).
- **Stats.** 36 HP, 6 damage, range 1.4, 12% crit, 35 MP. Skill rules live in `SKILL_TUNING.fencer` (`combatSkills.ts`) and the fencer entries of `statusEffects.ts`.
- **Skills:**
  - **Piercing Lunge** (7.5 s) dashes up to 3.5 tiles along the kit's motion keys, hits for 1.5× and Exposes the target. A non-boss kill refunds 50% of the cooldown, at most once per 15 s.
  - **Riposte** (12 s) answers an enemy melee swing aimed at the Fencer that lands within 1.2 s. It may cut the Fencer's own basic swing short. The first hit is cut by 70% (50% from bosses), then a 2× counter follows. If no hit lands, half the cooldown is refunded.
  - **En Garde** (22 s) gives +20% attack speed, +12% crit and +10% physical damage for 8 s.
  - **Passives:**
    - **Duelist's Precision** adds crit chance and extra crit damage against Exposed foes.
    - **Masterful Parry** cuts one frontal physical hit by 35% every 8 s.
    - **Exploit Weakness** Exposes the target on every third basic hit in a row: +10% damage from that Fencer only, for 5 s.
  - **Thousandfold Thrust** (Ultimate, 40 s, requires Exploit Weakness Level 5) keeps the Fencer in place for 2 s. It lands 8 needles at 0.5× (retargeting within reach + 0.6), then a 2× finisher (+25% against Exposed foes).
- **Events:** `fencer-exposed`, `fencer-precision`, `fencer-parry`, `fencer-riposte-guard`, `fencer-riposte-block`, `fencer-riposte-counter`, `fencer-lunge`, `fencer-en-garde` and `fencer-refund`. The combat log, `SkillFxView`, and `combatSfx` consume them.
- **View.**
  - `ActorView` draws the cuff body with the rapier hand, moves the hand behind the body on `behindBody` frames, and uses the blade tip as the effect origin.
  - `SkillFxView` plays the kit effects at 2×: the lunge trail and impact (basic thrusts reuse the impact at 0.55×), the Riposte flash, the Parry, the Precision star, the held Exposed mark, and the En Garde aura and blade.
  - `src/game/ultimateFxManifest.ts` merges the authored Thousandfold field art (`assets/fx/ultimates/fencer-thousandfold-thrust/`) and the kit's ultimate strips into `ULTIMATE_FX_SKILLS` for `UltimateFxView`.
  - The overworld walker uses the weaponless body sheets.
  - The party card, troops panel, equipment preview, attribute builds and summon altar include the Fencer.
- **Not final yet:**
  - Sounds: 13 `hero_fencer_*` cues are in `assets/sounds/sfx-prompts.json` and wired in `combatSfx.ts` through `fc()`, which plays the borrowed Rogue or Warden cue until that cue's generated take exists.
  - Six rapiers were added to `equipment.config.json` with provisional stats and the default rapier art.
  - The basic attack reuses the Piercing Lunge icon.
- **QA and tests.** The QA setup `crypt-party-fencer` is the Warden and the Fencer against two skeletons. `fencer.test.ts` covers the QA victory, Exposed, Riposte (block, counter, refund), Parry, Lunge, En Garde, Thousandfold Thrust and every skill preview.
- **Checked in the browser:** Piercing Lunge (trail, impact, crit), En Garde aura, the Exposed mark, a Thousandfold cast with field art and needle hits, the Skill Troops tree and preview, and no console errors. `npm run build` passes. `npm test` passes except 3 existing Aegis Sage tests and 2 Boss Raid tests that follow the 2026-12-06 boss stat edits.

## Done · Long-run skill balance

A level sweep (troop Lv 1, 15 and 40 with skill Lv 1, 5 and 10, recommended builds, 1 and 4 targets) found skills that outgrew the roster or peaked at Lv 1. All numbers are provisional, and [docs/SKILL_BALANCE.md](docs/SKILL_BALANCE.md#long-run-scaling-pass-dec-7) has the before and after table.
- **Scaling sources.** Dragoon (`str 1.5, vit 1.5`) and Crusader (`vit 4`) no longer scale with `maxHp`, which counted level growth, gear and potions. Aegis Sage Downpour, Imprisonment and Aegis Ward gained `magicAttack 2`. The Alchemist's role is now `mage`, so it gains MATK per level, with base MATK 6.
- **Trims.** Combo Rhythm 0.35 with a 600 ms cooldown cut, Flurry of Blows 0.45, Venom Coating 0.8, Triple Slash 0.45, Crimson Iaido 1.3, Meteor Storm 0.5, Storm Rain 0.38, Volatile Flask 0.55. Rogue base damage 6. Fencer base damage 5, recovery 850 ms, Duelist's Precision +5% crit (max 8%).
- `tools/apply_skill_balance.mjs` applies every value, including `char_status.config.json`. Its older `encounter.ts` patches now run only with `--code`.
- `npm run build` passes. `npm test` passes except the same 3 Aegis Sage and 2 Boss Raid tests that failed before this pass.
- **How it scales.** The Skill Troops preview has a collapsed **How it scales** section (`formula` in `computeSkillPreviewStats`, `skillBuildTerms` in `combatSkills.ts`). It shows the damage and effect formulas with the troop's values, the level-power step and next level, each scaling attribute, and the cap that applies. Samurai Will, Devotion and Grim's Reaper show their own per-level rule. Status values stored as shares (0.2) now show as percents, and the preview applies the same caps as combat (own maximum, then the `SKILL_CAPS` freeze, shield, weakness, discord and Battle Song limits). `skillTree.test.ts` checks every skill's formula against the numbers shown.

## Done · Lantern Rite · class and skin gacha

Rates, costs, shards, rewards and pity are provisional.
- **Edit `src/sim/gacha.config.ts`** to add a class, skin or banner. It holds:
  - the four tiers (Wandering Soul 60%, Bound Spirit 28%, Sworn Hero 10%, Lantern-Born 2%);
  - the class pool (troop id, tier, quote, idle art layers relative to `assets/`, frame, anchor, idle timings);
  - the skins (`GACHA_SKINS`: class, name, quote, the layers they replace, altar art);
  - the banners (`kind: 'class'` with a featured class and rate-up, or `kind: 'skin'` with a featured skin and its `rareWeapon`, plus a title, a `background` path relative to `assets/` with its focus, and costs);
  - the skin-banner tiers and rewards (`SKIN_BANNER_TIERS`, `SKIN_BANNER_REWARDS`);
  - the rules (pity at 40, ×10 with an uncommon floor).
  - `gacha.test.ts` checks every class is in `SHOP_TROOPS`, every art file and background exists, the rare weapons are equipment, the materials are monster drops, and the stones are enchant stones.
- **Skin banners.** Raijin Storm (Raijin Samurai, Twin-Edge Wakizashi Blade) and Lich of the Hollow Moon (Lich Reaper, Bog-Moss Bone Harvester). Their backgrounds are in `assets/ui/gacha/`.
  - Mythic 2% gives the featured skin, or 60 Soul Shards if it's already owned. Rare 10% gives the banner's weapon.
  - Uncommon 28% gives 1–2 enchant stones or a random common equipment piece. Common 60% gives 2–4 of a random wild material.
  - Skin banners keep their own pity (`gacha.skinPity`).
- `src/sim/gacha.ts` `summonClasses(p, bannerId, count, seed)` pays, rolls, and grants in order. A class gives its one extra copy (or shards), a skin goes to `skins.owned`, and items go to `items`. Saves keep `gacha: { pity, skinPity, shards, summons }` and `skins: { owned, equipped }`. `equipSkin(p, classId, skinId | null)` only accepts owned skins. Shards have no use yet.
- **Skins in game.** Skin sheets live in `assets/characters/<class>/skins/<skin>/modular/<skin>-<layer>-<action>-4dir.png`, on the class's frame grid.
  - `assets.ts` loads them (`preloadClassSkins`). `samuraiBodyKey` and `reaperCuffKey` return the skin's key while it's equipped (`setEquippedSkins`, synced from progression in `main.ts`), so combat, the overworld and skill clips all follow. Preload with the `*BaseKey` functions.
  - `troopIdleSprite(id, skin?)` gives the skinned preview.
  - The Equipment panel has a **Skins** row under the slot tabs. It lists the original look and each skin (owned to wear, locked with its banner).
- `src/game/summonRite.ts` is the altar scene (fixed 60 Hz clock, pixelfx effects vendored in `src/vendor/pixelfx/` with `.d.ts` stubs). `altarEntry` draws classes and skins from their layers, and items from their icon. Results are saved before the rite plays, and the buy chime is muted for summons so it can't give the result away.
- `src/ui/summon.ts` and `summon.css` are the modal, opened from the dock's lantern button:
  - a swipeable banner carousel (painting, featured class or skin on its tier beacon), Summon and ×10, and Skip;
  - a nameplate with a quote or item description, a results grid (portraits or item icons), banner-specific rates, and lantern oil.
  - Short landscape phones (native or rotated) get a two-column layout. `window.__lantern.summon.rite.steps(n)` drives the rite in a hidden pane.
- `previews/class-summon.html` is the original standalone preview.

## Done · Skill and enchanting sound effects

53 cues are wired in. They started as Ragnarok Online placeholders and were regenerated with ElevenLabs: `node tools/generate_sfx.mjs <cue|pattern> | --all [--takes N] [--force] [--dry-run]` (needs `ELEVENLABS_API_KEY`) reads the prompts and durations in `assets/sounds/sfx-prompts.json` and writes `<cue>_<NN>.mp3`. Replaced files move to `assets/sounds-replaced/`, outside the game's sound folder.
- `src/game/combatSfx.ts`: every ultimate plays a cast cue on `skill-cast` and its signature sound from one `ultimate-fx` effect (`ULTIMATE_FX`, keyed `skillId:effect`). The Aegis Sage has its own kit (Gold Dart, Downpour, Imprisonment, Enlightenment, Aegis Ward, Arcane Barrier, mana restore, Mystic Resistance). Purifying Light, Hymn of Focus, Executioner's Mark, Iron Guard, Divine Intervention, Marked Prey, Blood Harvest, Grim Momentum, Tailwind Stride, Impale, Blade Rhythm, Heartseeker, Tonic Toss and Alchemical Haste have sounds, and the Alchemist basic uses a flask shatter. Weapon enchant procs (`enchant-proc`) play one sound per affix.
- `src/ui/enchantModal.ts`: the altar plays channel, success, failed, mythic-anticipation and equip-runes cues (`ui_enchant-*`).

## Prototype baseline · One playable crypt fight

1. Use the existing Phaser room and empty crypt backdrop for one fixed isometric view with the Lantern Warden, one Crypt Skeleton, and the grave-iron vein prop.
2. Preserve automatic combat. The Warden walks into range, and both combatants face and attack each other. The simulation applies damage once per attack. On defeat, play the death sequence and hold its final pose. Use the Warden's separate copper sword and current frame grip through the entire fight.
3. Use **Replay** to reset encounter state and start a fresh fight. Use the existing direction-check setups to inspect movement and combat in all four directions with the live encounter controller.
4. Verify a complete fight and replay in the browser. Check that health resets, attacks apply damage exactly once, actors face their targets, the sword follows the grip, and the skeleton's death pose stays on screen. Also exercise a Warden defeat if the scene allows it. Keep the camera fixed during all of these checks.

## Code layout

- Run `npm run dev` to serve the game on port 5173. Run `npm test` for the Vitest simulation tests. Run `npm run build` to type-check and bundle.
- `src/sim/` holds the simulation and imports no Phaser. Advance it with fixed 1/60 s steps.
  - `clips.ts` holds the shared clip types and timing helpers, and reads the skeleton JSON.
  - `class/` holds one animation kit loader per hero class: `warden.ts` (100 ms frames, impact index `2`, skill clips and grips), `caster.ts` (shared wand-caster shape and `PROJECTILE`), `wizard.ts`, `priest.ts`, `bard.ts`, `merchant.ts`, `rogue.ts`, `ninja.ts`, `brawler.ts`, `crusader.ts`, `gunner.ts`, plus `shared.ts` (`toClip`). Import from `class/index.ts`, which also builds `CASTER_KITS`.
  - `iso.ts` holds the projection and the four-direction facing rules.
  - `pathing.ts` holds `findPath`, the 4-neighbour floor path used by withdrawing troops.
  - `dungeon.ts` holds the 10-level Crypt catalog, unlock rules, enemy spawns, and wave labels. `monsters.ts` holds the enemy kits and base stats.
  - `room.ts` holds the calibrated room: the projection, cell bounds, the vein node, and the authored `walls` mask (in-bounds cells whose centre lands on wall bases, pillars or the front parapet; the debug grid draws them red), and the mining layout (entrance `(-5, 1)` in front of the left arch, doorway point inside it, vein-blocked cells, starting crystals).
  - `characters.ts` holds the character catalog with base combat stats, roles, and skill slots. See [CHARACTER_LOGIC.md](CHARACTER_LOGIC.md) for attack timing, damage, and the projectile design.
  - `encounter.ts` holds setups (vein guard, empowered guard, crit check, four direction checks), their stat overrides, and the fixed-step loop. `createEncounter(setup, { seed, heroStats })` takes the crit seed and the derived hero snapshot. It records `attack-start`, `hit` (with `damage`, `hpLost`, `hpAfter`, and `critical`), `death`, and `outcome` events.
  - `progression.ts` holds the pure progression operations: `claimDungeonReward`, `train`, `addXp`, `spendPoint`, `upgradeSkill`, and save normalization.
  - `skills.ts` holds the troop skill catalog, level scaling, and per-level crystal upgrade costs.
  - `mining.ts` holds the post-victory mining run: rules, the miner clip timing from the kit JSON, grid pathing, crystal nodes, seeded respawns, unloads, and the expiry reward. `mining.test.ts` covers its lifecycle and timing boundaries.
  - `troops.ts` builds the class roster and base party and holds `deriveStats` and the spell formulas. `rng.ts` is the seeded PRNG.
  - `animation.ts` resolves the body frame and weapon grip from simulation state.
- `src/game/` holds the Phaser view.
  - `CryptScene.ts` handles the backdrop, the vein, Replay, pause and step, the weapon swap, the debug grid, and the floating damage numbers. Those numbers consume each `hit` event once and are timed on simulation time.
  - `ActorView.ts` puts the body and weapon in one container on the ground anchor. Actors draw at 2× and sort by ground Y, and corpses sink beneath standing actors.
  - `expedition.ts` owns the run ID and the phase: `fighting`, `cleared`, `mining`, `results`, `defeated`, or `qa`. It credits Marks on victory, attaches the mining run, deploys, saves the mining reward with retry, and locks QA room changes during mining and results.
  - `MiningView.ts` draws crystals (shimmer within the HP row), the miner with its pivoted pickaxe and strike tip, HP and unload bars, pickup flights, and impact sparks. It consumes each mining event once.
  - `save.ts` holds `ProgressionStore`. It queues commits, validates each against the saved state, and writes the whole result at once. It falls back to memory when IndexedDB is unavailable.
  - `assets.ts` holds the texture URLs, weapon definitions, and `HERO_SKINS`. A hero skin is visual only: it swaps the body sheets, grip table, and default weapon, and the simulation is unchanged. The **Hero skin** select in the Animation QA panel switches between the Lantern Warden and the Crimson Knight mid-fight.
- `src/ui/hud.ts` and `src/style.css` hold the HTML HUD: the top bar (the player's name, `playerName` in progression, default **Xynezak**, with an initial badge and a global troop health bar from `troopHealth()`: the sum over deployed hero troops, excluding the miner and troops that left; then dungeon and run state, Grave Marks, Pause, Skill Troops, Status), the XP strip, the Skill Troops modal (crystal inventory, troop tabs, and crystal-based skill upgrades), the Status panel (Training, attributes, troop stats), and the Animation QA panel (Replay, encounter, skin, speed, step, weapon, zoom, grid, combat log). In the browser, `window.__lantern` exposes `scene`, `store`, and `expedition` for checks. Browser checks run in a hidden pane can stall animation frames, so drive the fight with `scene.stepOnce()` there.
- `tools/generate_weapon_sheets.py <class>` builds four-direction weapon sheets from a class's single weapon PNG, using each frame's grip from the class data (`animation-and-equipment.json` for Wizard, Priest, Bard, Rogue and Miner; `weapon-grips.json` plus the Warden's skill clips for Lantern Warden and Crimson Knight). Bard and Rogue use prebaked `*-hand-gear-*` sheets in game, and with unedited art the generator reproduces them pixel for pixel; the other classes rotate their weapon PNG at runtime, so only named weapons get (reference) sheets. `--describe` prints the normalised class data and saved weapons, and `--weapon <id>` builds a named weapon. Named weapons live in `assets/characters/<class>/weapons/<id>/` (`weapon.json` with name and art files, art the same size as the default, and its sheets), and `weapons/in-game.json` records which one the game uses. `previews/weapon-generator.html` on the dev server is the weapon editor: pick a class and weapon, paint (pencil, eraser, picker, fill, clear, undo; Bard and Rogue lock their stamped grip-hand pixels) with a live preview that matches the generator, then **Save**, **Save as new weapon** or **Use in game**, which copies a named weapon over the class's default art and rebuilds prebaked sheets. The dev-only `/__tools/weapons` endpoint in `tools/vite-weapon-generator.mjs` does the file work, keeps art sizes fixed, and backs up each class's first original to `assets/characters/<class>/source/weapon-backups/` (used by **Load original**).
- `previews/monster-editor.html` on the dev server edits any monster in `assets/monsters/` (found by its `*-animation.json`). **Recolour every frame** shifts hue, saturation and lightness for colours near a picked one (or greys near its brightness, or everything), with an optional colourise mode, and previews live before **Apply**. **Paint a frame** has pencil, eraser, picker, fill, undo and onion skin, and by default mirrors each stroke onto the opposite west/east row, since SW and NW are exact mirrors of SE and NE in every monster sheet. **Copy edit to all frames** finds what was painted on the current frame (against a baseline taken at load, save, recolour or original reload), template-matches the untouched body around it in every other frame facing the same way, and stamps it at the best offset (mirrored too). A review dialog ticks good matches, flags weak ones as **Check**, and lets each frame be nudged by a pixel or unticked before **Apply**. **Save to game** overwrites the in-game sheets. **Save as new variant** writes `assets/monsters/<monster>/variants/<id>/` (all sheets plus `variant.json`). **Use in game** copies a variant over the in-game sheets and records it in `variants/in-game.json`. The first in-game write backs up the originals to `assets/monsters/<monster>/originals/`, which **Load original art** reads. The dev-only `/__tools/monsters` endpoint in `tools/vite-monster-editor.mjs` does the file work and keeps sheet sizes fixed. The game always loads the in-game sheets, so variants only reach combat through **Use in game**.
- `previews/animation-viewer.html` on the dev server is the animation QA viewer. It discovers every `*-4dir.png` kit under `assets/characters/` and `assets/monsters/` (layers from sheet names, clips and timings from each manifest), and plays any clip in all four directions side by side. It covers body, cuff and gear layers, runtime-gripped swords and wands, Warden skill shields and fx sheets, named weapon variants, and manifest effect sheets. Inspect options include a room-scale ground grid with a treadmill for foot sliding, onion skin, anchor and cell bounds, frame stepping and slow motion, and a clickable contact sheet. Automated checks flag feet drift, sideways jumps, silhouette height changes, and west vs mirrored east match. The URL hash keeps the selection (`#kit=characters/reaper/modular&action=walk`).
- `tools/build_game_assets.py` writes `assets/generated/`. It halves the room backdrop to the 887 × 444 world and scales the grave-iron vein to 2× native. Re-run it after you edit that art.
- The canvas uses an integer zoom when the room fits and scales down on narrow screens.
- The room projection (`originX 461.5`, `originY 219`, `halfW 35.5`, `halfH 18.5`) matches the backdrop's floor grout. Check it with **Grid & anchors** in the Animation QA panel.
- The vein (cells `(4,-3)`, `(3,-3)` and `(4,-2)`) and the `walls` cells block the miner. The fight doesn't use the mask yet; its setups stay in the open middle of the room. The room bounds only draw the debug grid; real walkable cells come with the room-template work.

After the fight works, unlock mining on a Warden victory and let the player deploy one miner (see [DUNGEON_MINING.md](DUNGEON_MINING.md)). Spend the first haul on a class upgrade in a later phase. Follow that with seeded room connections, saving, and elapsed-time AFK progress. The larger crypt milestone includes a smith recipe and a boss.

## Game design

- Build a single-player browser idle RPG with dark-fantasy chibi pixel art and a fixed **2:1 isometric view**. The player watches the hero explore, fight, and loot automatically. Keep the camera fixed within each room and cut to the next fixed view at a doorway.
- The player chooses a class, equips gear, spends class upgrades, sets an expedition goal, and assigns hired workers. Starting goals are farming materials, hunting relics, and pushing deeper. Class upgrades should change practical behavior such as survival, clearing groups, or discovering resources.
- Build procedural floors by connecting hand-authored room templates with a seed. Each template declares doors, walkable cells, encounter spawns, and resource nodes. Keep the entrance, required encounters, and boss reachable. Render the isometric projection from logical grid coordinates.
- The hero clears resource rooms, then hired workers harvest those rooms. The first loop is a knight clearing a vein of grave-iron, a miner bringing back ore, and a smith turning that ore into a gear upgrade for the next push. Use a refuge to manage workers and crafting. Cleared rooms remain available for the current expedition.
- The Lantern Warden is the playable knight for the first fight. Grave Knight, Ash Witch, and Lantern Ranger were class concepts for future design.
- Use the crypt palette of cool slate and blue shadows, with restrained amber accents. The Lantern Warden has a copper crest, amber visor, iron armor, and teal cape. Keep silhouettes readable at native game scale.

## Browser stack

- Use Phaser for room rendering and animation, TypeScript for gameplay, Vite for the browser build, and HTML/CSS for menus. Use Tiled JSON for reusable room templates when the map pipeline is built. Start with a static single-player build and IndexedDB saves.
- Keep the combat, movement, worker, and seeded-generation simulation independent of Phaser animations. Store the expedition seed and progress, equipment, class upgrades, worker assignments, and last simulation timestamp. Use elapsed time to resolve bounded AFK progress when the tab returns or the game reopens.

## Art and sprite sheets

Use [Gunner's walk sheet](assets/characters/gunner/modular/gunner-body-walk-4dir.png) as the reference for future chibi humanoid walks. Match its six-step cadence and foot placement along the 2:1 isometric diagonals. Keep the planted foot steady as the other boot passes underneath the hips, and check SE and SW with the sprite moving along the map so sideways stepping is easy to spot. Reaper uses this gait with her own art and two-handed grip. See the [approved Reaper walk](assets/characters/reaper/reaper-walk-preview.gif).

The Lantern Warden, Crimson Knight, Wizard, Priest, Bard, Rogue, Merchant, Archer, Miner, Farmer, and Fisherman use four redrawn idle poses per facing. Regenerate the active sheets, equipment idle layers, and kit archives with `python -B tools/build_character_idles.py`. The Crimson Knight shares the Warden's pose sequence and uses its own armor palette. The other kits keep their source atlases and frame-by-frame grip coordinates under each character's `source/` folder. The overworld and equipment views use the shared idle clip timings. Town and mining workers use their simulation clocks. See the [character idle preview](previews/character-idles.gif).

Overworld walkers use the weaponless Wizard, Priest, Bard, Rogue and Merchant sheets and look up timing by class ID. The combat views use their equipped sheets and equipment layers. Archer's idle is available from the in-game Equipment panel. Browser verification covered all four idle frames in each facing for the Lanternhold party, Farmer, Fisherman, Crypt party, Crimson Knight skin and Miner, plus Archer's four-frame Equipment loop.

Bard, Gunner, Merchant, Brawler and Crusader use the approved near-black one-pixel contour in game. After changing or regenerating their source sheets or named gear, run `python -B tools/build_character_outlines.py` to refresh `assets/generated/character-outlines/`. Keep animation frame sizes and equipment alpha masks consistent with the source kits.

Gunner's SE body uses a front three-quarter pose and the carbine follows a straight 2:1 pixel diagonal. SW mirrors SE. Run `python -B tools/build_gunner_assets.py --front-angles` to rebuild the front body and equipment rows, named carbine variants, muzzle sockets, and preview. Reaper uses the saved walk reference under her source assets.

Gunner's attack and skill poses use the walk's hat width as the scale reference. Run `python -B tools/build_gunner_assets.py --skill-scale` to refresh those clips and their equipment sockets after editing the source poses.

Use the approved cartoon Mycelion as the art reference for future monster generation. Match its bold outlines, large pixel clusters, stepped highlights and shadows, and clear color separation between materials. Keep each monster's own design and palette. Check the silhouette at native game size and keep body proportions consistent across idle, movement, attacks, and death. The clean [front and rear reference PNG](assets/monsters/style-reference/cartoon-mycelion-idle.png) is the ImageGen style input. The [four-direction animation preview](previews/mycelion-cartoon-preview.gif) shows the approved style in motion.

Paths in this file are workspace-relative.

| Asset | Use |
| --- | --- |
| `assets/crypt/crypt-floor-tiles.png` | Six reusable 64 × 32 floor diamonds in a 3 × 2 sheet |
| `assets/crypt/crypt-wall-tiles.png` | Six 64 × 96 wall cells in a 3 × 2 sheet. Columns are full wall, arch, and low wall. Rows are opposite orientations. |
| `assets/crypt/crypt-room-empty.png` | Fixed-room backdrop for the first playback check |
| `assets/crypt/crypt-room-reference.png` | Furnished composition reference |
| `assets/crypt/props/` | Individual transparent PNGs for sarcophagus, grave-iron vein, ore crate, and lantern pedestal |
| `assets/crypt/props/grave-iron-vein.png` | Place this resource in the first encounter |
| `assets/monsters/crypt-skeleton/` | Crypt Skeleton sheets and `crypt-skeleton-animation.json` |
| `assets/monsters/zombie/`, `assets/monsters/slime/`, and `assets/monsters/bat-familiar/` | Four-direction enemy sheets and individual animation manifests. Keep the Slime hop and Bat hover offsets baked into their 48 × 48 cells. |
| `assets/monsters/treant/` | Four-direction 48 × 48 regular-monster art kit. Its only attack is Branch Claw, with impact at frame 2. The manifest describes the idle, walk, attack, and held death poses. |
| `assets/monsters/earthlime/` | Brown-gradient Slime variant with the same four-direction frame grid, ground anchor, timings, and impact cue. |
| `assets/monsters/earthliar/` | Light-brown Bat Familiar variant with the same hover and flight frames, four-direction anchors, timings, and impact cue. |
| `assets/monsters/dune-stalker/`, `assets/monsters/sunscale-scorpion/`, and `assets/monsters/dustwisp/` | Four-direction 48 × 48 desert monsters with idle, movement, attack, and held death sheets. Manifests record drops, impact or release cues, and separate combat effects. See [Desert monster kits](CHARACTER_LOGIC.md#desert-monster-kits). |
| `assets/monsters/rimefang-wolf/`, `assets/monsters/frostback-brute/`, and `assets/monsters/cryowisp/` | Four-direction 48 × 48 frost creatures with separate breath, snow, frost arcs, shatter effects, and Cryowisp's ice lance. See [Frost monster kits](CHARACTER_LOGIC.md#frost-monster-kits). |
| `assets/monsters/sporeling-dasher/`, `assets/monsters/blightcap-brute/`, and `assets/monsters/gloomspore-puffball/` | Four-direction 64 × 64 swamp creatures with separate spore bursts, muddy footsteps, and the Puffball's spore bolt. See [Swamp monster kits](CHARACTER_LOGIC.md#swamp-monster-kits). |
| `assets/monsters/two-headed-serpent/` | 96 × 96 boss sheets, fire and frost breath sheets, separate impact sheets, and `serpent-animation.json` |
| `assets/monsters/hollow-regent/` | 96 × 96 boss sheets, six-frame 2 × 2 tile violet sigil, and `hollow-regent-animation.json` |
| `assets/monsters/kharok/` | 96 × 96 field boss with separate 3 × 3 Solar Rupture telegraph and eruption sheets, slam shockwave, and footfall dust. See [Kharok kit](CHARACTER_LOGIC.md#kharok-kit). |
| `assets/monsters/skarr/` | 144 × 144 frost field boss with separate 4 × 4 Glacial Shatter telegraph and ice-spire sheets, frost shockwave, and snow footfalls. See [Skarr kit](CHARACTER_LOGIC.md#skarr-kit). |
| `assets/monsters/mycelion/` | 144 × 144 swamp field boss with separate 3 × 3 Sporefall Bloom telegraph and eruption, mud shockwave, and falling canopy spores. See [Mycelion kit](CHARACTER_LOGIC.md#mycelion-kit). |
| `assets/characters/archer/` | 48 × 48 Archer body and cuff sheets, separate hand-and-bow overlays, and `archer-arrow.png`. Use `archer-modular-animation.json` for the modular set. |
| `assets/characters/rogue/modular/` and `assets/characters/bard/modular/` | Four-direction 48 × 48 modular art kits with weaponless bodies, cuff sheets, hand-and-gear overlays, and separate skill effects. See [Rogue and Bard kits](CHARACTER_LOGIC.md#rogue-and-bard-kits) for the intended combat rules and cues. |
| `assets/characters/merchant/modular/` | Four-direction 64 × 64 Merchant bodies, two-handed greataxe overlays, and separate Appraise Weakness, Coin Burst, and Greed is Good effects. See [Merchant kit](CHARACTER_LOGIC.md#merchant-kit). |
| `assets/characters/ninja/modular/` | Female ranged Ninja with four-direction 48 × 48 weaponless and equipped layers, a separate hand and shuriken, and effects for Shuriken Fan, Shadow Star, and Smoke Veil. See [Ninja kit](CHARACTER_LOGIC.md#ninja-kit). |
| `assets/characters/brawler/modular/` | Four-direction 48 × 48 wrapped-fist Brawler, optional iron bracers, punch and counter sparks, and a spinning-kick dust arc. See [Brawler kit](CHARACTER_LOGIC.md#brawler-kit). |
| `assets/characters/gunner/modular/` | Four-direction 64 × 56 weaponless Gunner and two-hand carbine layers, muzzle and reload effects, a buckshot cone, and separate normal and armor-piercing bullets. See [Gunner kit](CHARACTER_LOGIC.md#gunner-kit). |
| `assets/characters/crusader/modular/` | Four-direction 64 × 56 weaponless Crusader, independent mace and kite shield overlays, and separate taunt, smite, and ward effects. See [Crusader kit](CHARACTER_LOGIC.md#crusader-kit). |
| `assets/characters/wizard/modular/` and `assets/characters/priest/modular/` | Four-direction weaponless and cuff sheets, compact wands with gripping hands, and separate fireball loops. Each kit has `animation-and-equipment.json`. |
| `assets/characters/miner/modular/` | Four-direction miner body and cuff sheets, a separate pickaxe with gripping hand, and wrist and strike-tip data in `animation-and-equipment.json` |
| `assets/characters/fisherman/` | Four-direction 80 × 64 sheets with the rod included. `fisherman-animation.json` has rod-tip sockets, a separate hook sprite, catch wiggle and reel-in timing. |
| `assets/characters/farmer/` | Four-direction 48 × 48 walking, planting and axe-chopping sheets, with a separate seed scatter effect. |
| `assets/gathering/` | 96 × 96 oak and 24 × 24 herb states, four-frame idle loops, and pickup sockets in `resource-animation.json` |
| `assets/ui/items/` | 32 × 32 wood log, oak log, red herb, blue herb, salmon, and gold salmon icons |
| `assets/ui/loot-beacons/` | Four looping loot rarity beacons. `loot-beacons.json` records the shared ground anchor, item bottom anchor, and sky blue/common, dark purple/uncommon, gold/rare, and red/mythic sheets. Regenerate with `python -B tools/build_loot_beacons.py`. |
| `assets/buildings/storage-house/` | Southeast-facing storage house on a 3 × 3 footprint, five-frame lantern idle loop, and placement sockets in `storage-house-animation.json` |
| `assets/buildings/guild-hall/` | Standalone Guild Hall art kit. Southwest entrance, 3 × 4 footprint, five 256 × 272 idle frames, and placement sockets in `guild-hall-animation.json`. |
| `assets/buildings/hall/`, `workshop/`, `training/`, `watchtower/`, and `cottage/` | Two source pixels per map pixel. Each manifest declares its frame size, centered ground anchor, footprint and five-frame lantern-light loop. `src/game/buildingArt.ts` loads the sheets for Emberstead and Lanternhold. |
| `assets/crypt/resources/crystals/` | Cyan and purple resource nodes with full, medium, and fragment states. Read `crystal-animation.json` for shimmer timing and frame order. |

Use `assets/characters/lantern-warden/modular/` for the playable Warden. It contains the weaponless sheets, `weapon-grips.json`, and `copper-short-sword.png`. The older Warden and Grave Knight sheets are visual references. `assets/characters/crimson-knight/modular/` is a recolor of the Warden kit with the same frame grid and grip data, plus `crimson-steel-sword.png`. `tools/recolor_crimson.py` and `tools/recolor_crimson_baked.py` regenerate it from the Warden sources. `lantern-warden-modular-kit.zip` is a distribution copy. Edit and verify the loose source files first and refresh the ZIP when distributing changed frames.

The Warden sheet filenames follow `lantern-warden-body-{action}-4dir.png`. The skeleton uses `crypt-skeleton-{action}-4dir.png`, with a bare-handed claw swipe. Both use **48 × 48 transparent cells**, with zero margin and spacing. Rows are **SE, SW, NW, NE** from top to bottom. Within a row, columns are playback order. The current SW and NW art mirrors the east-facing sets, which also mirrors the Warden's visible sword hand.

| Action | Frames per direction | PNG dimensions | Playback |
| --- | ---: | --- | --- |
| `idle` | 1 | 48 × 192 | Hold while stationary |
| `walk` | 4 | 192 × 192 | Loop while moving |
| `attack` | 5 | 240 × 192 | Play once and return to idle or walk as the simulation dictates |
| `death` | 5 | 240 × 192 | Play once and hold the final pose |

For the skeleton, load frame counts, per-frame durations, ground anchor, and `impactIndex` from `assets/monsters/crypt-skeleton/crypt-skeleton-animation.json`. A zero duration on idle or the final death frame means hold that pose. Start the Warden at 100 ms per frame and use zero-based attack index `2` as its prototype impact cue.

The Zombie, Slime, and Bat Familiar use the same manifest fields as the skeleton. The Bat's `idle` has four looping frames. The `walk` asset key also covers the Slime's hopping and the Bat's flight.

The Basilisk keeps the `two-headed-serpent` monster and card ID. Its original pixel art uses 96 × 96 cells with matching clocks in atlas order: SE (5), SW (7), NW (11), NE (1). Build its sheets and preview from `basilisk-key-poses.png` with `python -B tools/build_basilisk.py`.

Basilisk chooses Fire Breath or Ice Cone when its cast starts. The projected ground sigil marks the locked aim during windup and flashes at the 900 ms release. Both spells hit each visible troop in the three-tile, 70° cone once. The breath starts at the corresponding mouth point on the final cast pose and uses a four-direction atlas projected through the locked aim. A matching residue atlas lingers on the swept ground, and each hit starts an elemental impact sheet. The melee bite uses its own impact index.

In Boss Raid, Hollow Regent casts Void Singularity in place of the generic raid slam. It locks 25 walkable cells, warns for 1.5 s, pulls and spins troops for 2.6 s, then deals a defended 1.6× burst and 600 ms stun in the inner nine cells. The cooldown is 12 s in phase one and 9 s in phase two, measured from windup start. The vortex art uses 320 × 224 cells anchored on the center tile and draws below troops.

The Hollow Regent uses the same four direction rows and 96 × 96 boss frame size. Its censer slam uses `clips.attack.impactIndex`. On cast completion, lock a legal 2 × 2 block containing the target cell and spawn one sigil at the block center. The block origin is the minimum grid corner and the anchor is `project(origin + { gx: 1, gy: 1 })`. Highlight the same four `castEffect.footprint.cellOffsets` throughout the warning and resolve the hit using those cells at `castEffect.impactIndex`. The 160 × 144 FX cells include padding and flame height. Scale them from the manifest's 64 × 32 reference tile metrics to the room's projection, independently of boss sprite scale.

For the Archer, overlay the hand-and-bow cell on the cuff cell at the same origin and with the same facing and frame index. Use the weaponless body sheet when unequipped. Show the optional nocked arrow at `drawIndex` and launch the separate arrow at `launchIndex`. Apply damage on projectile contact.

Archer's attack layers and draw and release sockets share the 2:1 aiming diagonal in the skill preview and live combat. Recruit Archer from the troop shop for 30 Grave Marks and deploy through the party roster. Rebuild them with `python -B tools/align_archer_shots.py`. The first run keeps the original shot sheets and sockets under `source/shot-alignment-original/`; subsequent rebuilds use those originals.

Wizard and Priest use `cast` as their attack clip, with release at index `2`. Display the cuff body when equipped and layer the wand's built-in hand at the matching frame wrist. Rotate the wand from head-up and transform its `spellOrigin` with the same flip, rotation, and placement. Spawn the separate 24 × 16 fireball loop at that origin once per cast, aim it at the target, and keep its visual flight synchronized with the spell simulation. Use the normal body sheet when the wand is hidden.

The miner has `idle`, `walk`, and `mine` clips. Follow the matching cuff frame and rotate the pickaxe around `cuffPivot`. Mining impact is index `3` of the `mine` clip. Use the transformed `strikeTip` for impact effects. The worker simulation controls when the node drops from full to medium to fragments. Play the shimmer within the active state's row.

Use the Fisherman's per-frame `rodTip` to anchor the line. Cast releases at index `3`. Use the hook sprite at the other end while waiting. On a catch, replace the hook with the caught item's icon, play the 1,440 ms wiggle, and reel the icon toward `basketMouth`. Hide the line when the catch is stowed. For the Farmer, release seeds and apply the axe hit at index `3` of `plant` and `chop`, respectively. The resource manifest defines growth and harvest sequences. Use its pickup socket to substitute the item icon for the terminal logs or herb scraps when the reward becomes available.

## Animation implementation and fixes

1. **Inspect both combatants in the fixed-room scene.** Replay movement, attacks, and deaths with the live encounter controller. Check how both sprites read against the crypt backdrop at game scale.
2. **Bind directions to projected movement or aim.** In screen coordinates, SE is down-right, SW is down-left, NW is up-left, and NE is up-right. Use the screen-space movement vector for walk and the target vector for attack. Keep the previous facing when the vector is zero. Choose the dominant diagonal by the map axes when movement stays on the grid.
3. **Keep the ground point stable.** Start with a frame-local ground anchor of `(24, 45)` and check the feet in room playback. Position the character by that anchor, sort actors by their ground-point screen Y, and keep body positioning independent of weapon bounds. Use nearest-neighbor texture sampling and integer display scaling for crisp pixel art. Review planted feet and the walk seam before changing frame timing to hide a pose issue.
4. **Play states deliberately.** Preserve walk phase when switching facing if possible. Lock attack facing at windup and play the full sequence. Schedule the hit from the actor's attack timing and impact index in the simulation. Apply it at most once per attack. Death takes priority over all other states and stays on the final frame until the entity is removed or reset.
5. **Keep equipment modular.** Resolve the grip with `frames[direction][action][index]` in `weapon-grips.json`, where `index` is zero-based within the active row. Coordinates start at the frame's top left and `angleDegrees` is clockwise from screen-right. Position the weapon's hilt pivot at that grip in the same local transform as the body and update both together. The template sword is **24 × 16 px**, points right, and has a hilt pivot `(5, 8)`. Each future weapon can specify its own dimensions and hilt pivot. Begin with the weapon drawn over the body and inspect weapon/cape and hand overlap. Add per-frame layer ordering or a front-hand overlay when needed. The west-facing grip data already includes the reflection.
6. **Keep art fixes consistent with metadata.** Prefer changes that solve the visible issue while preserving each action's pose and frame grid. If a pose, frame order, or hand placement changes, update the matching grip entry and any impact index together. For each sheet, the row-major frame ID is `row * framesPerDirection + index`.

### Playback checks

- Preview all four directions at native size and at integer zoom. Check both feet at the walk-loop seam, the windup and impact silhouette, and a readable collapse that holds its final pose.
- Watch the hero turn, stop, attack, resume moving, and die. Check that the body keeps its world position, the sword sticks to the hilt, and action frames advance together with their grip positions.
- Swap the copper sword for a visibly different weapon pivot in the playback scene and review front and rear facings, especially swing overlap. Validate the sheet dimensions, transparency, frame counts, and grip coverage after asset edits.
- When AFK catch-up is added, verify that normal browser play and elapsed-time catch-up share the same gameplay outcomes even when the page hides or a visual animation is interrupted.

## Building Art Style & Strict Reference Prompt

Use this specification strictly whenever generating new building assets so they match the target isometric pixel-art quality (`64 × 32` reference tile ratio) and blend cleanly with existing town maps.

### Visual Style Specification

> **Active Building Art Spec:** See [BUILDING_ART_SPEC.md](BUILDING_ART_SPEC.md) for the updated building & stall art specification, house footprint tiers (`2.5×2.5`, `3×2.5`), transparent-background overhang rules, and generation prompt template.

- **Projection & Framing:** True 2:1 isometric (dimetric) pixel art, viewed from a three-quarter top-down angle. Buildings sit squarely on a diamond tile base with clear separation between roof, walls, and ground-level patio/foundation.
- **Linework & Pixel Discipline:** Crisp 1-pixel dark warm-charcoal/umber outlines (`#241C1A`–`#362822`, avoiding harsh pure black `#000000` inside silhouettes). Clean, deliberate pixel clusters with zero anti-aliasing, soft gradients, or painterly blur.
- **Lighting & Shading:** Consistent top-left directional sunlight. Roof planes, wall faces, and props use 3–4 stepped value bands (highlight, midtone, core shadow, and cast shadow under eaves, overhangs, signs, and furniture).
- **Color Palette & Materials:**
  - **Roofs:** Warm terracotta / burnt-amber shingled tiles with individual tile edges, subtle hue variation, and small olive-green moss tufts along the ridge and eaves.
  - **Timber & Trim:** Rich medium-warm oak beams, posts, window frames, fences, and doors with dark-brown wood-grain linework.
  - **Walls & Stone:** Weathered off-white/cream plaster walls with faint cracks and moss/drip accents, contrasted against cool slate-grey stone chimneys and flagstone/cobble bases.
- **Lived-In Storytelling & Props:** Grounded micro-details around the perimeter—barrels, striped cloth awnings, hanging wooden signs, A-frame chalkboards, benches/tables with mugs and bottles, vents, and low wooden fencing—fitted inside the tile footprint.

### Strict Reference Prompt Template

```text
Style & Reference Lock (Strict):
Strictly match the art style, pixel density, linework, lighting, and material quality of the reference building style:
- Projection: Exact 2:1 isometric pixel art (64×32 diamond tile ratio), matching a three-quarter top-down camera angle and ground alignment.
- Pixel Quality: Crisp, hand-placed pixel-art clusters with 1px dark warm-charcoal outlines, stepped cel-shaded value bands, and zero anti-aliasing, blur, or soft gradients.
- Lighting: Top-left sunlight with crisp cast shadows under roof eaves, awnings, beams, and props.
- Palette & Materials: Warm terracotta/amber roof tiles with subtle moss accents, warm oak timber framing and trim, weathered cream plaster walls, and cool slate-grey stone foundations/chimneys.
- Detail Level: Include cohesive, lived-in exterior props (e.g., barrels, signage, awnings, crates, benches, lanterns, or planters) fitted cleanly inside the tile footprint.
- Output Constraints: Single isolated building on a solid flat transparent (or clean removable) background—do NOT draw any background grid. No UI text or watermarks.

Asset to Generate: [BUILDING_NAME], fitting a [W×H] tile isometric footprint, featuring [KEY_ARCHITECTURAL_FEATURES_AND_PROPS].
```
