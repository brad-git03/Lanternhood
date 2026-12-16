# The Last Lantern · Compact PixelFX prompts

Paste the setup once per session, then paste only the skill you want. For a fresh session, paste both blocks. **4 views** means four authored rows. **Shared** means one strip. **Aimed** means one sprite rotated to follow the flight vector. The [full brief](PROPOSED_SKILL_PIXELFX_BRIEF.md) has detailed art direction and preview checks.

## Session setup

```text
The Last Lantern PixelFX. 2:1 isometric camera. 4-view rows: SE, SW, NW, NE. Shape ground FX freely to suit the skill. Round ground rings appear elliptical in iso. Separate FX-only RGBA PNGs, nearest-neighbor. JSON: pivot, anchor, layer, timing, zero-based cues. Sizes refer to PNG cells, f=frames.
```

## 1. Reaper · Death Wish

```text
Generate Reaper · Death Wish.
4 views: crimson dash wake (112x80, 5f@35ms) follows the actual dash path. White-edged scythe arc (144x112, 6f@45ms) hits on f1 at landing.
Shared: low smoke ring (192x112, 6f@45ms, f1 hit) centered on landing. Taunt chevron (24x24, 4f@100ms loop) over affected foes for 1.5s. Guard outline (72x72, same loop) on Reaper for 3s.
Use Death's Arrival cues. Seeds: moves/dash-strike, melee/scythe-reap.
```

## 2. Merchant · Greed is Good combat concept

```text
Generate Merchant · Greed is Good combat concept.
4 views: molten gold axe wrap (80x80, 5f@55ms apply, 4f@140ms loop for 8s). Anchor to the grip and blade edge.
Shared: amber Fire spark (40x40, 4f@45ms) on empowered basics. Coin and star (32x32, 5f@60ms pop, then quiet loop) only on confirmed 0.75s Coin Stun.
Seeds: fire/spirit-flame, pickups/coin-spin, status/stunned.
```

## 3. Crusader · Divine Retribution

```text
Generate Crusader · Divine Retribution.
4 views: none.
Shared: ivory-gold ward ring (224x128, 6f@50ms draw, 4f@150ms loop, 4f@45ms fade) centered on the ground for 6s. Shield glint (48x56, 4f@120ms loop) at protected ally torsos. Flash (56x56, 4f@40ms) on mitigated ranged contact, optionally aimed toward the shot source.
Seeds: holy/divine-shield, impacts/shield-block.
```

## 4. Warden · Sword Slash

```text
Generate Warden · Sword Slash.
4 views: steel sheen (72x72, 4f@60ms apply, 4f@140ms loop for 5s) at the sword. Narrow white-gray Forced Neutral crescent (96x80, 6f@40ms) launches forward from the blade on basic swings.
Shared: spark (36x36, 4f@40ms) on confirmed secondary hits.
Seeds: melee/sword-slash, projectiles/energy-disc.
```

## 5. Samurai · Youmuu’s Strike

```text
Generate Samurai · Youmuu’s Strike.
4 views: plum dash wake (112x72, 5f@30ms) follows the actual dash path.
Shared: crimson circular slash (160x112, 7f@40ms, f2 landing hit) centered on landing. White spark (40x40, 4f@40ms) on confirmed landing hits only.
Seeds: moves/dash-strike, melee/spin-slash.
```

## 6. Ninja · Ninpou Flame

```text
Generate Ninja · Ninpou Flame.
4 views: none.
Shared: ember warning (176x96, 5f@70ms) gathers around the target center. Upright Fire pillar (192x192, 8f@45ms, f1 single hit). Three orange vents merge into a cream core, then ash.
Seeds: fire/flame-pillar, fire/fire-ring.
```

## 7. Gunner · Gunner’s Determination

```text
Generate Gunner · Gunner’s Determination.
4 views: brass charge flash (72x64, 6f@45ms) aligned to barrel and muzzle socket.
Shared: amber weapon glint (24x24, 4f@160ms loop for 6s). Keep muzzle fire readable and reuse current crit feedback.
Seeds: lightning/charge-up, status/haste.
```

## 8. Dragoon · Dragon’s Blood

```text
Generate Dragoon · Dragon’s Blood.
4 views: optional release glint at the halberd socket.
Shared: scarlet scale flare (72x72, 5f@60ms) at Dragoon's feet on crossing to 50% HP or below. Red afterstroke (40x40, 4f@45ms) on confirmed empowered skill hits. Scale brightness with bonus strength.
Seeds: status/rage, fire/spirit-flame.
```

## 9. Bard · Lullaby

```text
Generate Bard · Lullaby.
4 views: none.
Shared: lavender note ripple (192x112, 7f@55ms, f3 sleep check) spreading outward along the ground. Crescent and sleep glyph (28x36, 4f@160ms loop) above confirmed sleepers for up to 2s. Sharp note (40x40, 4f@45ms) on a wake hit. Fade on natural expiry.
Seeds: status/sleep, water/ripples.
```

## 10. Priest · Silenctum

```text
Generate Priest · Silenctum.
4 views: none.
Shared: ivory-blue runes close into a ground seal (192x112, 6f@45ms, f2 interrupt check). Snapped rune (44x44, 4f@40ms) at cancelled spell origin. Crossed speech rune (26x28, 4f@140ms loop) above silenced caster for 2s.
Seeds: holy/halo, arcane/rune-circle, impacts/parry.
```

## 11. Arcane Sage · Volcano / Deluge / Gale

```text
Generate Arcane Sage · Volcano / Deluge / Gale.
4 views: none. Use the same ground pivot for all three elements.
Shared field aura (224x128): 5f@60ms draw, 4f@150ms loop for the 3s field, 4f@50ms fade.
One pulse strip per element (224x176, 7f@45ms, f2 hit), played three times.
Volcano: red cracks, amber vents (fire/flame-pillar).
Deluge: cobalt ripples, white crest (water/wave-crash).
Gale: mint ribbons, gust streaks (nature/leaf-storm).
```

## 12. Rogue · Venom Pressure

```text
Generate Rogue · Venom Pressure.
4 views per hand: separate emerald dagger coats (56x56 each, 5f@55ms apply, 4f@130ms loop for 6s). Follow weapon sockets and body occlusion.
Shared: green Venom Slash (64x64, 5f@40ms) once per confirmed two-dagger proc. Poison bubbles (40x44, 4f@160ms loop) at target feet for 4s. Refresh the existing loop on reapply.
Seeds: melee/dagger-flurry, status/poisoned.
```

## 13. Archer · Double Strafing

```text
Generate Archer · Double Strafing.
4 views: bow-socket glint (56x56, 4f@35ms) per release. Preview two shots at one target, ~100ms apart.
Aimed: one right-facing arrow/streak (48x16, 3f@40ms loop), tip pivot, aligned to actual flight. Preview all four directions.
Shared: impact spark (36x36, 4f@40ms) per resolved hit. Reuse normal crit feedback.
Seeds: moves/arrow-shot, projectiles/arrow, impacts/hit-spark.
```

## 14. Wizard · Jupitel Blast

```text
Generate Wizard · Jupitel Blast.
4 views. Blue-white cast flash at the staff socket.
Aimed. One crackling lightning orb with a short tail. Fly straight from staff to target at a steady height. Preview all four diagonals.
Shared. On contact, fork lightning arcs over the target's body, then fade to sparks.
Seeds: lightning/ball-lightning, lightning/chain-lightning.
```

## 15. Brawler · Grand Slam

```text
Generate Brawler · Grand Slam.
4 views. Fist windup streak and downward strike aligned to the punching hand.
Shared. At fist contact, send a low dust ring and cracks out from the ground impact. Add a warm cracked-fist mark to affected enemies while melee attacks deal 5% bonus damage.
Seed: impacts/ground-slam.
```

## 16. Alchemist · Potion Pitcher

```text
Generate Alchemist · Potion Pitcher.
4 views. Flask release glint at the throwing hand.
Shared. One spinning potion follows a short lob to the chosen ally. On landing, shatter the flask and spread a soft green healing ripple from that ally. Play separate rising motes on each ally actually healed.
Seeds: pickups/potion, holy/heal-aoe.
```

## 17. Fencer · Disarming Thrust

```text
Generate Fencer · Disarming Thrust.
4 views. A thin silver rapier streak snaps forward from the weapon tip.
Shared. Flash on the 1.35x ATK hit. Show a muted broken-sword icon over the enemy for the 4s debuff while it deals 15% less physical damage.
Seeds: melee/thrust, impacts/parry.
```

## 18. Druid · Guardian of Thorns

```text
Generate Druid · Guardian of Thorns.
4 views. None.
Shared. Curl enchanted vines up from the chosen ally's feet into an open thorn guard. Keep the face and weapon readable. Loop the guard while active. On a melee retaliation, flick thorns toward the attacker and play a separate contact spark.
Seeds: nature/thorns, nature/vine-whip.
```

## 19. Necromancer · Grave Eruption

```text
Generate Necromancer · Grave Eruption.
4 views. None.
Shared. Dark cracks open below the target group. Jagged bone spikes burst vertically through the floor. Sync the peak flash to the launch cue. Keep dust at ground level and add a brief lift streak only to enemies knocked airborne.
Seeds: nature/earth-spike, impacts/ground-slam.
```

## 20. Cryomancer · Frostbite Chain

```text
Generate Cryomancer · Frostbite Chain.
4 views. One pale-blue release flash at the cast socket.
Aimed. One icy shard with a short trail. Redirect it at each bounce. Allow up to three bounces after the first hit, with no repeated targets.
Shared. Frost burst per contact. Show an ice shell on Freeze or a low drifting frost effect on Slow.
Seeds: ice/ice-lance, status/frozen, status/slowed.
```
