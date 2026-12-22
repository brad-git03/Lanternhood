# The Last Lantern · Dungeon progression

The Crypt has 10 floors per difficulty. Normal uses `1-1` through `1-10`, Hard uses `2-1` through `2-10`, and Nightmare uses `3-1` through `3-10`. Clearing a floor unlocks the next one. Clearing floor 10 opens the next difficulty. Players can replay cleared floors.

## Dungeon selection

- Open **Dungeons** from the field HUD to select a difficulty and floor. The selector shows the floor status and possible rewards, including quantities and percentages. It can be dismissed without travelling.
- Live Config controls **Crypt Admin Preview** and **Crypt Public Access** separately. Admin Preview gives verified admins access for testing. Public access opens the Crypt at the start of Chapter III.
- Inside the Crypt, the HUD adds a floor label and a three-segment bar for completed waves. The Sovereign has a named boss health bar.
- After defeat, **Retry floor** starts the same floor at Wave 1. **Choose floor** opens the selector.

## Encounter sequence

1. **Levels 1–9.** Wave 1 introduces the enemy group. Wave 2 adds pressure through tougher enemies, larger groups, or both. Wave 3 is a single mini-boss fight. Defeat every enemy in a wave to advance. Let the last enemy's death animation finish before the next wave enters.
2. **Floor 10.** Fight two regular waves, then face the Crypt Sovereign. Defeating the Sovereign clears that difficulty.
3. **Party continuity.** Snapshot the Warden, Wizard, and Priest's derived stats at expedition start. Surviving troops carry their current HP into the next wave, and fallen troops stay down. Pending attacks and projectiles from a finished wave expire before the next wave starts. A party wipe ends the expedition at any wave.
4. **Room playback.** Use the current fixed crypt view for this pass. Author reachable spawn positions on the floor for each group. Advance combat and wave transitions on the fixed simulation clock so Pause and Step apply between waves as well as during combat.

## Difficulty and starting lineup

These lineups and HP targets are provisional. Group HP is the combined starting HP of that wave's enemies. Mini-boss and MVP HP are for the individual enemy. Increase enemy pressure across levels through group composition and authored damage and recovery values. Playtest Level 1 with the base party and tune later levels against the shared attributes players can gain through Training.

| Level | Wave 1 | Wave 2 | Final encounter |
| --- | --- | --- | --- |
| 1 | 1 Crypt Skeleton · 16 HP | 1 Crypt Skeleton · 21 HP | Skeleton Guard · 28 HP |
| 2 | 2 Crypt Skeletons · 30 HP | 1 Skeleton + 1 Slime · 36 HP | Skeleton Guard · 40 HP |
| 3 | 1 Skeleton + 1 Slime · 38 HP | 2 Skeletons + 1 Slime · 48 HP | Slime Brute · 54 HP |
| 4 | 1 Skeleton + 1 Zombie · 50 HP | 2 Skeletons + 1 Zombie · 62 HP | Grave Sentinel · 70 HP |
| 5 | 1 Zombie + 1 Bat Familiar · 62 HP | 1 Zombie + 2 Bats · 76 HP | Plague Brute · 88 HP |
| 6 | 2 Zombies · 76 HP | 2 Zombies + 1 Slime · 90 HP | Ossuary Guardian · 106 HP |
| 7 | 2 Skeletons + 1 Bat · 90 HP | 1 Zombie + 2 Bats · 105 HP | Crypt Stalker · 124 HP |
| 8 | 2 Zombies + 1 Slime · 106 HP | 2 Zombies + 2 Bats · 121 HP | Tomb Warden · 144 HP |
| 9 | 2 Zombies + 1 Skeleton · 124 HP | 2 Zombies + 2 Skeletons · 146 HP | Gatekeeper · 168 HP |
| 10 | 1 Skeleton + 1 Zombie · 115 HP | 2 Zombies + 1 Bat Familiar · 140 HP | **The Crypt Sovereign** · **480 HP** |

Use the existing Skeleton, Zombie, Slime, and Bat Familiar kits for the regular enemies. Use enemy stat overrides and clear names to distinguish mini-bosses and the MVP in this pass. Tune the MVP as a sustained fight, with the larger health pool doing most of the work.

Hard and Nightmare stat modifiers are in `DIFFICULTY_STATS` in [dungeon.ts](src/sim/dungeon.ts). They scale HP, attack, and recovery time and add physical defense, magic defense, and hit. The lineup table shows Normal values.

## Rewards and auto runs

- Edit [dungeonRewards.config.json](src/sim/dungeonRewards.config.json) to tune Crypt loot. Each drop has an item `id`, a `percent` from 0 to 100, a `quantity`, and optional inclusive `minFloor` and `maxFloor` bounds. If multiple entries for the same item match a floor, the last entry defines its single roll.
- `marksPerClear` defaults to 10. Optional `marksByDifficulty` and `marksByFloor` objects can override it. Floor overrides are nested under the difficulty name and keyed by floor number.
- Each successful clear rolls each eligible item independently. The result modal shows the rewards after the save succeeds. The loot, tier progress, and run claim save together. Retries reuse the original roll and run ID.
- **Auto Replay** repeats the floor. **Auto Next Stage** advances within the same difficulty through floor 10. Both wait for the save and a cancelable five-second countdown. Defeat, travel away, or a failed reward save stops automation.
- Crypt mining is deferred. Historical claims and banked crystals still load. The standalone Mining Site is separate from the Crypt.

## Saves and QA

The old highest Crypt clear is Normal progress. Hard and Nightmare progress start at zero on older saves. Animation QA keeps its solo setups and grants no clear loot or unlocks.
- Give each expedition one run ID and derive its wave seeds deterministically. Carry troop state between waves under the same run ID. Use a fresh run ID on retry. Persist completed progression in this pass. Resuming an in-flight run after reload and AFK catch-up remain later phases.

## Acceptance checks

- A fresh Chapter III save starts with floor `1-1` available. Verify the selector shows the locked difficulty requirements and works by keyboard at 375 px.
- Clear both regular waves and verify party HP and fallen troops carry forward. Verify wave changes respect Pause and Step, and that intermediate waves grant zero Marks and leave the next level locked.
- Win the third wave, reload, and verify the unlock, loot, and 10 Marks persisted once. Simulate a failed save and verify retry uses the same run ID and loot. Verify that Auto Next Stage stops on floor 10 and that replay can be canceled before the countdown ends.
- Lose midway through a floor and verify Retry starts the same floor from Wave 1 with full party HP. Verify defeat grants no clear loot and QA Replay grants no progression.
- Clear floor 10 through both regular waves and the Sovereign. Verify the next difficulty opens after the save, and Auto Next Stage stops at that boundary.
