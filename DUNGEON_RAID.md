# The Last Lantern · Dungeon Raid

**Status** · Design proposal, 15 December 2026

As a player, I want to spot a temporary raid gate on the World Map, decide whether my party is ready, and clear a three-wave fight that opens the next elemental dungeon and a new place to mine.

## Gate discovery and progression

1. A portal appears on the World Map near an accessible region. Its marker shows a rank letter and an element icon. Selecting it opens a brief with the dungeon name, rank, time remaining, suggested party, boss mechanic, loot odds and first-clear mining reward. **Enter raid** travels directly to a separate raid room. **Return to map** takes the player back to their previous location.
2. **Earth → Water** is the initial chain. Earth is the first available dungeon. The first saved Earth clear opens Water for future gate rolls. The first saved clear of each element unlocks its themed mining site. Later elements can extend the chain after Earth and Water are tested.
3. **C → B → A → S** is a separate difficulty ladder within each element. C is the entry rank. Each saved clear opens the next rank for that element. Earth B remains optional for entering Water C. Show locked elements and ranks in the raid brief or history with their exact prerequisite.
4. Prototype entry milestone · **Clear The Crypt Level 5**, when the chapter plan introduces Boss Raid and the third party slot. Keep Dungeon Raid under its own World Map marker and progression. See [Chapter progression](CHAPTER_PROGRESSION.md).

### Provisional gate schedule

- Keep one offer open at a time. When the slot is empty, roll after **6–10 minutes of active play**, then give the gate **20 minutes of active play** to enter. Pause these clocks when the game is closed. The entry timer keeps counting during an attempt and can expire while the party fights. Preserve the offer ID, seed and remaining time on reload.
- Eligible hosts for the prototype are Emberstead Fields for Earth and Frostveil Field for Water. Use a region the player can already visit. Until Frostveil Field is accessible, Water can appear at a separate portal position near Emberstead Fields. The region anchors the marker. It takes one confirmation to enter from anywhere on the World Map.
- Choose an unlocked, unfinished element at **60%** and a cleared element at **40%** when both exist. An unfinished element always offers C. For a cleared element, start with **50% C / 30% B / 15% A / 5% S** and renormalize across ranks earned in that element. If two offers in a row contain no uncleared element, the next offer guarantees the pending element at C. Keep the count across reloads.
- Entering before expiry reserves the gate until the fight resolves. A win closes it after the clear saves. A wipe shows the failed wave and offers **Retry** once with a fresh party and the same lineup while the entry timer has time left. Abandon and reload during a fight both end that attempt and follow the same retry rule. If the player fails the retry or the timer expires outside a fight, close the gate and start the next discovery countdown. Entry costs no currency or consumable in the prototype.

## Encounter · 19 regular enemies and one boss

| Wave | Spawn sequence | What it tests |
| --- | --- | --- |
| 1 · Skirmish | **3 → 3 → 3**. Each group enters after the previous three are defeated. **9 total, 3 alive max.** | Introduce the element and enemy roles. Start with melee, then add a ranged threat, then mix the two. |
| 2 · Reinforcements | **5 → 5**. The second group enters after the first five are defeated. **10 total, 5 alive max.** | Test area damage and sustain. Start with three melee and two ranged enemies. In the second group, replace one melee enemy with a tougher frontliner. |
| 3 · Boss | **1 boss**, after the second wave is defeated. | Test the party against one clearly signaled mechanic. |

- Telegraph incoming groups on reachable floor tiles for **1.5 seconds** after the last enemy's death animation. Wave 1 reinforces from the far side, then a flank. Wave 2 opens from a wider arc so ranged enemies pressure the back line. Keep spawn tiles clear of the party and preserve an open approach for melee troops.
- Keep HP, MP, cooldowns and fallen troops across groups and waves. Resolve reinforcement delays on the fixed-step encounter clock. Show **Wave 1 of 3 · Group 2 of 3** and the remaining enemy count. Before the boss, give a **4-second** breather and restore **15% max HP** to survivors, capped at full HP. Fallen troops stay down. Prototype this recovery on C and B only.
- **Earth · Stoneheart Guardian.** Wind up a heavy strike against its current target and show the threat cue early enough for Guard or Sanctuary to respond. Give the boss a 2-second recovery where it takes 25% more damage. The fight rewards a durable frontline and sustained fire damage.
- **Water · Tidebound Sentinel.** Telegraph a splash on the current target's tile and its four orthogonal neighbors. Test coverage against normal party spacing. The warning tells players when shield and healing skills matter. Wind damage helps shorten the fight. Show applicable elements in the gate brief using the existing [element table](src/sim/elements.ts). It gives Fire 150% against Earth, Wind 175% against Water and Neutral 100% against both.
- Use the current automatic combat model for the first pass. Test each warning with the actual skill triggers, especially automatic Guard and Sanctuary, and keep C clearable with neutral damage and a mixed-role party. Reserve voluntary movement mechanics for a future pass with reliable movement controls.

## Rank balance and random loot

Use C as the baseline for each dungeon. The multipliers below scale that dungeon's individual monster and boss HP and pre-mitigation attack damage. Keep base attack cadence stable so new mechanics and damage pressure are easy to evaluate separately. At C, begin with roughly **30% of total enemy HP in Wave 1, 35% in Wave 2 and 35% in the boss**. Tune with a frontline, damage dealer and healer at the proposed entry milestone. If an early wave drags, reduce regular enemy HP before raising the party's power.

| Gate | HP × | Damage × | Mechanic pressure | Common / Uncommon / Rare | Target clear time |
| --- | ---: | ---: | --- | --- | --- |
| **C** | 1.00 | 1.00 | Teach the base mechanic with a generous warning. | 65% / 30% / 5% | 2.5–3.5 min |
| **B** | 1.25 | 1.10 | One tougher enemy in Wave 2's opening group as well. | 50% / 40% / 10% | 3–4 min |
| **A** | 1.50 | 1.20 | Boss enters its second phase at 50% HP and uses its signature move more often. | 35% / 45% / 20% | 3.5–4.5 min |
| **S** | 1.75 | 1.30 | One of two previewed modifiers is assigned when the gate spawns. Choose either flanking Wave 2 spawns or more frequent boss signature moves. Set an explicit minimum period between moves so the boss modifier cannot stack without limit with the A-rank phase. | 20% / 50% / 30% | 4–5 min |

- Every victory grants **one random loot roll**. Common gives a small bundle of an existing crafting material, Uncommon gives a better bundle, and Rare gives one rank-appropriate item from the existing catalog. Pick actual item IDs and stack sizes alongside economy tuning. Aim for a valuable common result and use the same base loot categories across elements so a player can choose their preferred fight.
- At the proposed odds, Rare averages one result per **20 C wins** or about **3.3 S wins**, before gate wait time. Keep required progression and best-in-slot exclusives out of this random roll. Track loot value per hour at each rank during playtests, including time waiting for gates. Add a rare-drop guarantee only if the observed dry streaks hurt repeat play.
- Resolve final loot from the offer's saved seed. Atomically save the loot, offer claim, best clear rank, next unlock and any first-clear mining entitlement. A failed commit keeps the result visible with **Retry save** and the original roll. Reload or repeated claims cannot generate another reward for the same offer. QA, wipe and abandoned runs grant zero loot and zero unlocks.

## First-clear mining sites

| First saved clear | Site opened | Proposed crystal pattern |
| --- | --- | --- |
| Earth | **Stoneheart Quarry** | Cyan, Cyan, Purple |
| Water | **Tideglass Cavern** | Purple, Purple, Cyan |

On victory, show the loot and a guaranteed **Mining site unlocked** notice with a shortcut to **Workers**. A first clear gives one banked mining session for its element. Repeat wins keep the random loot roll. Reuse the worker-driven raid site lifecycle in [workers.ts](src/sim/workers.ts) and the [mining room](src/sim/miningSite.ts). Keep one mining session active at a time and queue an earned site if the slot is occupied. Starting or clearing another raid leaves the active miners' work intact. Each banked session waits for the player to assign a miner before its timer begins.

Prototype with **one rented Miner, 30 minutes, one crystal per 3 minutes**. That's **10 crystals per site** for a full session with a base-speed miner, or 20 across both first clears before speed bonuses. The worker clock runs in real time and respects contract expiry. Use **Claim All** for completed output. Check this grant against current skill-upgrade costs before committing the rates.

## First playable pass and checks

1. Build one Earth C gate with a test control to open it on demand, the separate combat room, accurate wave/group counts, the boss and a saved clear. Use the current encounter simulation for combat and an authored spawn layout. Keep gate availability, combat and worker gathering on their respective clocks.
2. Add Water C and the two first-clear mining rewards. Test that Water never appears before a saved Earth clear. Verify the progress guarantee, portal expiry during an entered fight, retry and reload behavior, and that both earned sites survive if the second clear happens while the first site is active.
3. Run a fixed-seed balance sweep with a typical three-slot party, a low-investment party and a well-equipped party. For Earth C at the entry milestone, target **70–85% wins** for a typical mixed-role party over at least 20 seeds. Treat this as a starting target. Compare clear time, Wave 2 wipe rate, boss-entry HP and the effect of elemental gear. If Wave 2 causes most losses, check spawn placement and synchronized damage before increasing healing.
4. Add B/A/S after C works for both elements. Verify exact `3 + 3 + 3`, `5 + 5`, `1` counts regardless of combat speed, early final kills or wipes during reinforcements. Check 375 px and keyboard operation, readable spawn cues, duplicate claims, failed saves and worker expiry. Record the playtest results before locking odds, timers or multipliers.
