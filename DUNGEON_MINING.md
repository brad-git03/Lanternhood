# The Last Lantern · Dungeon mining and conquest

Read [AGENTS.md](AGENTS.md) and [COMBAT_AND_UI.md](COMBAT_AND_UI.md) before implementing this phase. Add a playable post-victory mining phase to the existing fixed crypt room. A Warden victory clears the fight and unlocks mining. The dungeon is completely conquered when the mining timer expires.

## Player flow

1. After a gameplay victory, keep the cleared room on screen, finish the skeleton's death animation, and show **Deploy miners**. Keep the existing 10 Grave Marks victory award once per run ID and leave XP unchanged. Replace the 3.5-second automatic restart on victory with this deployment screen. Defeat keeps the existing retry behavior. QA encounters and Replay grant no rewards and offer no deployment.
2. Clicking **Deploy miners** once sends the first miner in from the entrance and starts the countdown. Keep the button protected against repeat clicks. Show a **Mining time remaining** bar that drains as the timer runs and a readable `m:ss` countdown in the HUD. Give the timer and bar an accessible label. Wire the existing Pause and Step controls into the same fixed-step clock as mining.
3. The miner walks to a reachable crystal, faces it, and swings until it breaks. Hovering the miner shows a floating bubble with a crystal icon and total carried versus capacity, such as `2 / 3`. Support tap or keyboard focus as well. Place the bubble above the miner and keep it within the visible play area as the miner moves.
4. At capacity the miner returns to the entrance. On arrival, show **Unloading** with its own remaining time or progress bar. After at least **5 seconds**, move the carried crystals into the run's delivered totals, clear the miner's carry count, and send the miner out again if time remains. If all nodes are depleted, the miner waits and automatically resumes when a reachable crystal spawns.
5. When the mining timer reaches zero, stop mining, movement, unloads, and respawns. Resolve rewards once and show **Dungeon completely conquered** with crystals by color, including zero when nothing was collected, and the Grave Marks already awarded for the fight. Keep the results visible until the player selects **Start next expedition**. Guard QA actions that would replace the room while the mining run is active or its results are open.

## Mining rules

| Setting | First implementation |
| --- | --- |
| Workers deployed | 1 miner |
| Mining duration | 3 minutes |
| Starting crystals | 1 cyan and 1 purple |
| Crystal HP | 12 per node |
| Mining damage | 4 HP per landed swing |
| Crystal yield | 1 crystal of the destroyed node's color |
| Carry capacity | 3 crystals total across both colors |
| Unload time | 5 seconds from arrival at the entrance |
| Respawn delay | 60 seconds from each node's destruction |

Treat worker count, duration, starting nodes, HP, damage, yield, and capacity as provisional defaults. Keep the unload time at 5 seconds or longer and respawns at 60 seconds. Use the miner's fixed damage and clip timing. Shared combat attributes, including STR, have no effect on miners. Clamp node HP at zero and apply one hit per swing on the mining impact frame. Show crystal HP while the miner works and switch art at HP thresholds, starting with full above two-thirds, medium above one-third, and fragments above zero.

On the hit that destroys the node, remove it and spawn one crystal icon at its position. Animate the icon toward the miner. Credit its yield to the miner's carry immediately in the simulation on destruction so the pickup tween is visual only. Update the bubble from simulation state. The capacity check uses the credited total, so a miner cannot start another swing while full.

Each destroyed node schedules one replacement of the same color. At its due time, choose a random free, reachable floor cell using the run's seeded PRNG. Author valid spawn cells and an entrance for the current fixed room. Exclude the entrance, the grave-iron prop, occupied cells, and cells without a reachable mining position. If no cell is eligible, keep the respawn pending while time remains and try again when a cell becomes free. Break ties consistently when choosing the nearest reachable target.

For the first pass, crystals already carried when time expires count toward the final reward, including a load still on the way to the entrance or being unloaded. This also covers a pickup icon still in flight. Calculate the final reward as delivered plus carried, each counted once. Expiry takes priority over hits, unloads, and respawns scheduled for the same tick. A partially damaged node yields zero.

## Implementation notes

- Put the mining state and fixed 1/60-second step in `src/sim/`. Track worker position, facing and action, node HP, respawn due times, carry and delivered counts, and the terminal reward snapshot. Keep Phaser and wall-clock APIs out of the mining simulation. Advance it from the same per-step path used by normal playback and `scene.stepOnce()`. The timer measures active simulation time. Offline catch-up and live mining-session resume are outside this pass.
- Use `src/game/expedition.ts` to own the run ID and coordinate combat, deployment, mining and results. Use `src/sim/room.ts` and `src/sim/iso.ts` for the room layout and projection. Keep travel on the authored floor and the camera fixed. Use `src/game/CryptScene.ts` and `src/game/assets.ts` to render the worker, nodes and pickups. Consume one visual effect per simulation event. Put deployment, the countdown and results in `src/ui/hud.ts` and `src/style.css`.
- Use the [miner kit](assets/characters/miner/modular/animation-and-equipment.json) for `idle`, `walk`, and `mine`. Use its cuff sheets with the attached-hand pickaxe. Apply frame grip placement, flip and rotation around `cuffPivot`, and use the transformed `strikeTip` for impact effects. Mining impact starts at zero-based frame `3`, currently 490 ms into the 760 ms clip. Follow the existing ground anchoring, depth sorting, and nearest-neighbor sampling.
- Use the [crystal metadata](assets/crypt/resources/crystals/crystal-animation.json) for cyan and purple node art. The simulation selects the HP state, and the view loops the shimmer within that state's row. Reuse the matching fragment art as a compact pickup and reward icon if needed.
- Save the final crystals to the player's material inventory through the existing IndexedDB progression store. Normalize older saves with zero crystals and an empty mining reward claim list. Use a mining claim keyed by the gameplay run ID alongside the separate Grave Marks claim. Commit the inventory and claim together, so repeated completion handling credits materials once. Keep the final result available for retry if saving fails and only report the reward as credited after the save succeeds. Leave crafting, upgrades, worker hiring, and procedural rooms for later phases.

## Acceptance checks

- Win the normal fight and verify the skeleton reaches its final pose, the 10 Grave Marks are credited once, and the room remains available for deployment after the old restart delay. Verify defeat and QA Replay never offer mining or credit crystals.
- Deploy twice in quick succession and verify only one miner and one countdown start. Check the countdown, pause, step, and the miner bubble at desktop and 375 px widths. Verify the bubble follows the worker, shows the correct count, and works with tap or focus.
- Verify a default crystal goes `12 → 8 → 4 → 0` on three impacts, switches art with HP, and emits exactly one icon flying to the miner. Add STR and verify the same damage and mining cadence.
- Fill the miner's bag and watch the return, entrance unload, and next trip. Verify unload starts on arrival, completes after at least 5 seconds, and preserves both color totals.
- Verify a destroyed crystal respawns after 60 simulation seconds on an eligible seeded cell. Repeat with the same seed and verify the same placement sequence. Exercise the case where the miner has no active target and resumes after a respawn.
- Expire the timer during a swing, a pickup tween, and an unload. Verify no post-expiry gathering or respawn, carried loot counted once, and correct results with zero, partial, or full loads. Retry completion and reload after a completed save to verify materials persist without duplicate credits. Verify **Start next expedition** starts a fresh fight.
- Run `npm test` and `npm run build`. Add focused simulation tests for the mining lifecycle and timing boundaries, then verify a full mining run in the browser with the fixed camera.
