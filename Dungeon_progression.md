# The Last Lantern · Dungeon progression

The Crypt has 10 dungeon levels. Level 1 is available from the start. Clearing each level opens the next, and players can rerun any level they have unlocked. Dungeon levels are tracked independently of the player level earned through Training.

## Dungeon selection

- Add a **Choose dungeon** button that opens a modal before combat begins. Show **The Crypt** and all 10 levels in order. Each row shows the level number, its clear status, and whether it has three waves or an MVP battle.
- Mark levels **Available**, **Cleared**, or **Locked**. A locked row gives the requirement, such as **Clear Level 4 to unlock**. Available and cleared levels can be selected. Default to the highest unlocked level and show the selected level on **Start expedition**.
- Starting an expedition closes the modal and starts one run. Validate the unlock again when starting and guard against double-clicks. Closing the modal leaves the player where they opened it.
- In the top HUD, show **The Crypt · Level N** and **Wave 1 of 3**, **Wave 2 of 3**, or **Wave 3 of 3 · Mini-boss**. Level 10 shows **MVP Battle** and a named boss health bar.
- After defeat, offer **Retry level** and **Choose dungeon**. A retry starts that level from the beginning with a fresh party. After a clear, **Start next expedition** opens the selector. On keyboard, move focus into the modal, keep it there while open, and return it to the opener on dismissal. Let the level list scroll on narrow screens.

## Encounter sequence

1. **Levels 1–9.** Wave 1 introduces the enemy group. Wave 2 adds pressure through tougher enemies, larger groups, or both. Wave 3 is a single mini-boss fight. Defeat every enemy in a wave to advance. Let the last enemy's death animation finish before the next wave enters.
2. **Level 10.** Start directly with the MVP boss. The boss fights alone for the entire encounter, with no waves, summons, or reinforcements. Defeating the boss clears The Crypt.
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
| 10 | — | — | **MVP Battle** · The Crypt Sovereign · **480 HP** |

Use the existing Skeleton, Zombie, Slime, and Bat Familiar kits for the regular enemies. Use enemy stat overrides and clear names to distinguish mini-bosses and the MVP in this pass. Tune the MVP as a sustained fight, with the larger health pool doing most of the work.

## Clears, rewards, and mining

- A level clears when its mini-boss or MVP falls and the party wins. Credit the existing 10 Grave Marks once per successful gameplay run and leave XP unchanged. Intermediate waves, defeat, and Animation QA grant no clear credit or rewards. A new successful run of a cleared level can earn Marks again.
- After the combat clear saves, open the next level immediately. On Level 10, record The Crypt as cleared. Completed levels remain selectable. A failed clear save keeps the result visible and offers **Retry save** with the original run ID.
- After the final victory, keep the last enemy's death pose and let the surviving party withdraw. Once the room is ready, offer **Deploy miners** or **Choose dungeon** to move on. Mining is optional and follows the existing timer and crystal reward rules. After mining, **Start next expedition** returns to the selector once the result is saved. Keep dungeon selection disabled during active mining and pending reward saves. See [Dungeon mining and conquest](DUNGEON_MINING.md).

## Implementation notes

- Define the 10 levels in a typed simulation catalog with stable IDs, ordered waves or a solo MVP encounter, authored spawns, and enemy stat overrides. Keep combat and wave progression in `src/sim/`, run control in `src/game/expedition.ts`, and the modal in `src/ui/hud.ts` and `src/style.css`. Retain the solo combat setups and Replay as Animation QA tools. See [Combat and UI](COMBAT_AND_UI.md) and [Character logic](CHARACTER_LOGIC.md).
- Store the highest cleared Crypt level in IndexedDB and use it to derive which levels are cleared and unlocked. Initialize older saves at zero clears while preserving their wallet, training, materials, and reward claims. Save the clear, Grave Marks, and run claim in one transaction. Repeating a claim or rerunning a lower level must never roll back unlocks or credit the same run twice.
- Give each expedition one run ID and derive its wave seeds deterministically. Carry troop state between waves under the same run ID. Use a fresh run ID on retry. Persist completed progression in this pass. Resuming an in-flight run after reload and AFK catch-up remain later phases.

## Acceptance checks

- Fresh and upgraded saves open with Level 1 available and Levels 2–10 locked. Verify the modal shows each locked level's requirement and works by keyboard and at 375 px width.
- Clear both regular waves and verify party HP and fallen troops carry forward. Verify wave changes respect Pause and Step, and that intermediate waves grant zero Marks and leave the next level locked.
- Win the mini-boss wave, reload, and verify the next level is available, the winning level stays rerunnable, and the wallet gained 10 Marks once. Simulate a failed save and verify retry uses the same run ID. Verify that skipping mining leaves the unlock intact and that active mining keeps selection disabled.
- Lose midway through a level and verify Retry restarts the same level from Wave 1 with full party HP. Verify defeat and QA Replay leave saved progress unchanged.
- Clear Level 9 and start Level 10. Verify a single higher-HP boss spawns immediately, no wave tracker appears, and victory records The Crypt clear. Exercise a full level and a Level 10 clear in the browser, then run `npm test` and `npm run build` when implementing this spec.
