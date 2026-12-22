# Soul Burst

**Disabled pending design review.** New encounters give no troop Soul Energy, even at level 30 or above. The party HUD hides the meter and button. Neither auto nor manual play can trigger a burst. Regular skills and ultimates keep their own rules. No save migration is needed.

## Questions for the next design pass

- What should a burst add to a troop's existing ultimate? Compare the two in a boss fight where both are ready.
- Should short fights ever see a burst? Measure the time spent near enemies before the final wave ends.
- Should five troops be able to cast together? Check whether players can still see enemy attacks and whether the boss survives the opening volley.
- Should auto mode save a burst for a boss or a larger group? Decide how much control manual play should offer.

## Preserved combat rules

These values describe the paused implementation. They are open for review.

1. A supported, non-summoned troop unlocks its burst at troop level 30. It fills a separate 100-point meter over 20 seconds with an enemy in the surrounding square. Charging costs no MP.
2. Auto mode casts when ready and able to act. Manual mode lets the player queue a ready burst on the troop card. Casting spends the full meter and starts a 60-second cooldown. Energy can recharge during cooldown once the cast ends.
3. The caster holds position for 7.5 seconds and takes 30% less damage. The area stays at the cast origin, clipped to walkable floor. Each pulse checks who is inside at that instant. Caster death stops further pulses.
4. Six assault hits land from 1.5 to 4 seconds, then four overdrive hits from 4.5 to 6 seconds, each half a second apart. The finisher lands at 7 seconds. All timing uses the simulation clock.

## Class reference

The three numbers are percentages of the listed stat **per hit**, in assault, overdrive and finisher order. Stats are captured at cast start. For example, a Warden with 100 ATK deals 6 × 45 + 4 × 60 + 320 = **830** before defenses and other modifiers if all hits connect.

| Class | Burst | Area in tiles | Stat | Hit percentages |
| --- | --- | --- | --- | --- |
| Warden | Sovereign's Dominion | 7 × 7 | ATK | 45 / 60 / 320 |
| Wizard | Astral Cataclysm | 9 × 9 | MATK | 55 / 75 / 400 |
| Priest | Heaven's Sanctuary | 9 × 9 | MATK | 25 / 35 / 180 |
| Bard | Symphony of Eternity | 9 × 9 | MATK | 25 / 35 / 180 |
| Merchant | Golden Catastrophe | 7 × 7 | ATK | 40 / 60 / 320 |
| Rogue | Shadow Massacre | 7 × 7 | ATK | 50 / 70 / 380 |
| Ninja | Thousand Shadow Blades | 9 × 9 | ATK | 45 / 65 / 350 |
| Brawler | Heaven-Shattering Fists | 7 × 7 | ATK | 55 / 75 / 400 |
| Crusader | Divine Judgment | 9 × 9 cross | 65% ATK + 35% MATK | 40 / 55 / 300 |
| Gunner | Armageddon Barrage | 9 × 9 | ATK | 50 / 70 / 380 |
| Archer | Celestial Arrowfall | 9 × 9 | ATK | 45 / 65 / 350 |
| Reaper | Domain of the Damned | 9 × 9 | ATK | 50 / 70 / 380 |
| Dragoon | Wrath of the Dragon God | 9 × 9 | ATK | 50 / 70 / 380 |
| Samurai | Crimson Moon Eclipse | 9 × 9 | ATK | 45 / 70 / 400 |
| Alchemist | Forbidden Transmutation | 9 × 9 | MATK | 35 / 50 / 280 |
| Aegis Sage | Absolute Aegis | 9 × 9 | MATK | 25 / 35 / 180 |
| Fencer | Infinite Blade Waltz | 7 × 7 | ATK | 55 / 75 / 400 |
| Druid | Wrath of the World Tree | 9 × 9 | MATK | 35 / 50 / 280 |
| Necromancer | Legion of the Forgotten | 9 × 9 | MATK | 40 / 60 / 320 |
| Cryomancer | Eternal Winter | 11 × 11 snowflake | MATK | 45 / 65 / 350 |

Damage alone understates the effect of a burst. For example, Priest heals allies on each pulse and cleanses at 2, 4 and 6 seconds. Alchemist reduces enemy healing by 40%. Cryomancer slows enemies and attempts to freeze them on the fifth contact. See [pulse and area effects](src/sim/soulburst/combat.ts) and [damage resolution](src/sim/encounter.ts) for stacking, mitigation and immunities.

## Re-enable after review

1. Set `SOUL_BURST_ENABLED` to `true` in [catalog.ts](src/sim/soulburst/catalog.ts). Restart the game and enter a fresh encounter.
2. Run `npm test -- --dir src src/sim/soulburst/soulBurst.test.ts` and `npm run build`. The [tests](src/sim/soulburst/soulBurst.test.ts) exercise enabled mechanics even while the game switch is off.
3. Compare levels 29 and 30. Verify the [party meter](src/ui/partySkillHud.ts), manual queue, auto cast, cooldown and [area effects](src/game/SoulBurstView.ts). Check pause, caster death, wave changes and several overlapping casts.
