# The Last Lantern · PixelFX brief for 13 troop skills

This brief follows the troop skill balance review. Footprints, triggers and durations describe the proposed versions unless marked live. Frame counts, palettes and cell sizes are art starting points. Each entry can be handed to PixelFX along with the shared export and isometric instructions below.

## Shared PixelFX instructions

- Use the game's 2:1 isometric camera and a **64 × 32 px reference tile**. Export effects as transparent RGBA PNG cells at 1×. Use crisp pixel clusters, nearest-neighbor sampling and consistent pivots. Leave background tiles and character bodies in the preview only.
- Use row-major atlases, frames across and facing rows in **SE, SW, NW, NE** order. Use **Shared** for a single camera-facing strip, **4D** for effects authored along the four diagonals and **Aimed** for a sprite aligned along its source-to-destination vector. Aimed assets still need previews in all four facings.
- Place **floor** effects on the ground plane below actors, **world** effects at the weapon socket or projected position, and **status** effects above the affected actor with clearance for the HP bar and skill tray. Use the actual weapon sockets for launch and hand effects. Preview blade and dagger layers with the equipped weapon. NW and NE may tuck weapon effects behind the body.
- Export each part independently so gameplay can place it at the caster, target, impact cell or current projectile position. Leave trails, bodies, damage numbers and status indicators on separate layers. Use one-shot strips for activation, contacts and exits. Author short seamless loops for timed states.
- Record frame size, pivot in pixels, direction order, per-frame milliseconds, placement anchor, draw layer and named cues in the effect manifest. Frame indices below are zero-based. Suggested lead-ins align to simulation cues. A cast, hit, proc, pulse or status result comes from the combat event. Preview timing follows simulation time and holds on Pause.
- For handoff, provide a contact sheet at native scale with the tile grid and pivot crosses plus a looping preview on a dark Crypt floor. Preview with one caster, a target and a nearby ally to check silhouette readability and occlusion.

### Isometric views and ground dimensions

```text
                        SCREEN UP

          NW (-gx)  ↖       ↗  NE (-gy)
                         O
          SW (+gy)  ↙       ↘  SE (+gx)

   From ground pivot O, a one-tile step is:
     SE (+32,+16)   SW (-32,+16)   NW (-32,-16)   NE (+32,-16)
```

Project the hit shape on the floor first. Upright flame, spray, shield glints and symbols rise straight up from a floor or actor anchor. For ground circles, a grid-space radius of `r` projects to horizontal and vertical radii of approximately `45.25r` and `22.63r` pixels. The dimensions below are gameplay boundaries before sprite padding or vertical effects.

| Ground shape | Projected size at reference scale | Usage |
| --- | --- | --- |
| 2 × 2 tile square | 128 × 64 px diamond | Samurai landing slash footprint |
| 2.5 × 2.5 tile square | 160 × 80 px diamond | Ninja, Bard and Priest target zones |
| 3 × 3 tile square | 192 × 96 px diamond | Crusader ward and Sage fields |
| 2.5-tile forward reach | 80 px horizontal and 40 px vertical from start to tip along a diagonal | Warden slash and Samurai maximum dash |
| 1.8-tile radius | Approx. 163 × 81 px ellipse overall | Reaper landing sweep |

```text
   SHARED GROUND FIELD                  DIRECTIONAL DASH OR WAVE (SE)
               top vertex
                  / \                   O ─╲
                 /   \                      ╲──▶ +gx
   left vertex  <  +  >  right vertex              land / tip
                 \   /                   The same path runs ↙, ↖ or ↗
                  \ /                    in the other three facings.
              bottom vertex
          + = ground-center pivot
```

A ring or swirl may sit inside a diamond footprint. Use a thin diamond perimeter, edge ticks or corner runes where square corners affect who is hit. Keep stray sparks soft so they read as decoration beyond the boundary.

### Direction coverage

| Skill | Directional or aimed sheets | Shared sheets |
| --- | --- | --- |
| Reaper · Death Wish | Dash wake, scythe arc | Landing, taunt, guard |
| Merchant · Greed is Good concept | Gold wrap on the axe | Fire contact, coin stun |
| Crusader · Divine Retribution | — | Ring, ally protection, ranged-hit glint |
| Warden · Sword Slash | Blade sheen, traveling slash | Secondary contact |
| Samurai · Youmuu’s Strike | Dash wake | Landing spin, contact |
| Ninja · Ninpou Flame | — | Ground warning, flame pillar |
| Gunner · Gunner’s Determination | Gun charge | Active glint |
| Dragoon · Dragon’s Blood | Optional weapon accent at the existing attack socket | Threshold cue, empowered contact |
| Bard · Lullaby | — | Ground pulse, sleep, wake |
| Priest · Silenctum | — | Ground seal, interrupt, silence |
| Arcane Sage · Volcano / Deluge / Gale | — | Shared field geometry, three elemental treatments |
| Rogue · Venom Pressure | Main-hand and off-hand coating | Venom Slash contact, Poison |
| Archer · Double Strafing | Bow release and aimed arrow | Arrow contacts |

## 1. Reaper · Death Wish

**Visual direction.** A dark crimson dash trails the scythe. A white-edged crescent opens on landing, then a brief smoke ring hugs the floor. Enemies that actually retarget get a crimson chevron. A faint red guard outline stays on the Reaper.

| Export | View and cell | Timing and placement |
| --- | --- | --- |
| Dash wake | 4D · 112 × 80 | 5 × 35 ms at sampled path points. Begin when movement starts and stop at the actual landing point. |
| Scythe arc and dust ring | Arc 4D · 144 × 112. Ring Shared · 192 × 112 | 6 × 45 ms. Align frame 1 to landing hit. Arc follows the scythe; ring uses the landing ground pivot and the live 1.8-tile radius. |
| Taunt chevron and guard | Shared · 24 × 24 and 72 × 72 | 4 × 100 ms loops. Chevron follows each taunted target for the live 1.5 s. Guard follows the Reaper for the live 3 s. |

Reuse the existing Death’s Arrival cues and legal dash path, up to 3.5 tiles. Preview full distance and a shortened landing beside a wall. PixelFX seeds: `moves/dash-strike`, `melee/scythe-reap`, `impacts/heavy-landing`.

## 2. Merchant · Greed is Good combat concept

**Visual direction.** Molten gold runs from the axe grip to its edge, leaving a fine amber line and two ember pixels. A small gold Fire spark tags empowered basic hits. A successful Coin Stun throws a spinning coin and a small star over the target.

| Export | View and cell | Timing and placement |
| --- | --- | --- |
| Gold wrap | 4D · 80 × 80 | 5 × 55 ms activation at the axe grip, then a 4 × 140 ms edge-sheen loop while the proposed 8 s buff is active. |
| Fire contact | Shared · 40 × 40 | 4 × 45 ms on each empowered basic impact. Keep the sprite small so elemental weapon feedback remains legible. |
| Coin Stun | Shared · 32 × 32 | 5 × 60 ms coin pop, then a subtle 3-frame status loop until the proposed 0.75 s stun expires. Use only on a successful application. |

Preserve the visual distinction from the existing Grave Mark reward. Preview an empowered hit with and without the stun. PixelFX seeds: `fire/spirit-flame`, `pickups/coin-spin`, `status/stunned`.

## 3. Crusader · Divine Retribution

**Visual direction.** Gold corner brackets connect into an ivory ward around the Crusader. Eligible allies inside carry a small shield glint. A reduced ranged hit produces a directional flicker on the side the shot came from when that direction is available.

| Export | View and cell | Timing and placement |
| --- | --- | --- |
| Ward floor ring | Shared · 224 × 128 | 6 × 50 ms draw-in, 4 × 150 ms loop, 4 × 45 ms fade. Center the 3 × 3 footprint on the ward center for the proposed 6 s. |
| Ally shield glint | Shared · 48 × 56 | 4 × 120 ms loop at the ally torso while protected. Hide on exit and restore on reentry. |
| Ranged-hit flash | Shared or Aimed · 56 × 56 | 4 × 40 ms from a confirmed mitigated ranged hit. Place at the protected actor’s contact point. |

Preview front and rear allies, one at a diamond corner and one outside. Keep the floor legible under Devotion and shields. PixelFX seeds: `holy/divine-shield`, `arcane/rune-circle`, `impacts/shield-block`.

## 4. Warden · Sword Slash

**Visual direction.** A desaturated steel sheen wraps the blade. Each basic swing during the proposed 5 s buff sends a thin white-gray crescent along the facing diagonal. Its hue stays consistent across equipped weapon elements to communicate Forced Neutral.

| Export | View and cell | Timing and placement |
| --- | --- | --- |
| Blade sheen | 4D · 72 × 72 | 4 × 60 ms activation, then 4 × 140 ms loop registered to the equipped sword. Stop on buff expiry. |
| Forward crescent | 4D · 96 × 80 | 6 × 40 ms. Start at the blade’s basic attack release cue, track from the blade toward the 2.5-tile tip, and keep a narrow profile. |
| Secondary contact | Shared · 36 × 36 | 4 × 40 ms at a confirmed secondary target hit. The primary swing uses its existing contact. |

Preview a primary target, a second target on the forward line and an enemy just off that line. Keep the wave distinct from Moon Slice’s larger crescent. PixelFX seeds: `melee/sword-slash`, `projectiles/energy-disc`, `impacts/hit-spark`.

## 5. Samurai · Youmuu’s Strike

**Visual direction.** A thin plum streak marks the forward dash. At landing, one quick double-edged crimson arc sweeps around the Samurai in a flat oval, with a white edge at contact. The action reads as one landing attack.

| Export | View and cell | Timing and placement |
| --- | --- | --- |
| Dash wake | 4D · 112 × 72 | 5 × 30 ms along the actual dash, up to 2.5 tiles. Break up the trail toward the start. |
| Landing spin | Shared · 160 × 112 | 7 × 40 ms. Frame 2 aligns to the landing hit. Ground pivot sits at the actual destination with a 2 × 2 footprint. |
| Edge contact | Shared · 40 × 40 | 4 × 40 ms at each confirmed target; one flash per target. |

Preview open-floor and shortened dashes, with an enemy in the path and another inside the landing square. Reserve the clear hit flash for the landing target. PixelFX seeds: `moves/dash-strike`, `melee/spin-slash`, `melee/double-slash`.

## 6. Ninja · Ninpou Flame

**Visual direction.** Four ember corners briefly mark the target square. Orange flames erupt straight upward from three clustered vents, merge into one cream-hot pillar, then collapse into charcoal flecks. Keep the floor boundary visible under the flames.

| Export | View and cell | Timing and placement |
| --- | --- | --- |
| Ember warning | Shared · 176 × 96 | 5 × 70 ms ground lead-in on a 2.5 × 2.5 footprint, centered on the chosen target area. |
| Flame pillar | Shared · 192 × 192 | 8 × 45 ms. Align frame 1 with the single Fire hit. Stack darker rear flames and a compact bright core over the ground pivot. |

Preview one target near a corner and one just outside. Keep the brightest frames brief and the residual ash cosmetic. PixelFX seeds: `fire/flame-pillar`, `fire/fire-ring`, `impacts/ground-slam`.

## 7. Gunner · Gunner’s Determination

**Visual direction.** A brass mechanical click flashes along the carbine toward the barrel. While active, a fine amber glint sweeps the weapon with a small crosshair accent at activation. Existing crit feedback identifies individual critical hits.

| Export | View and cell | Timing and placement |
| --- | --- | --- |
| Gun charge | 4D · 72 × 64 | 6 × 45 ms at the barrel assembly using the equipped gun’s muzzle registration. One activation glint. |
| Active glint | Shared · 24 × 24 | 4 × 160 ms loop attached to the weapon while the proposed 6 s buff is active. Keep the duty cycle low enough to read Lead Hail’s actual muzzle flashes. |

Preview ordinary and critical shots during the buff, including a Lead Hail channel. PixelFX seeds: `lightning/charge-up`, `status/haste`, `impacts/crit-hit`.

## 8. Dragoon · Dragon’s Blood

**Visual direction.** A muted crimson spark flickers along the halberd as health falls. On crossing below 50% HP, a brief scarlet pulse tightens into one scale-shaped glint. Empowered skill contacts get a fine red afterstroke layered over the original impact.

| Export | View and cell | Timing and placement |
| --- | --- | --- |
| Low-health threshold flare | Shared · 72 × 72 | 5 × 60 ms, once when crossing into the proposed cap at 50% HP. Use the actor’s ground pivot. |
| Empowered skill accent | Shared · 40 × 40 | 4 × 45 ms at a confirmed empowered skill contact. Optionally attach a 4D weapon glint at the existing halberd socket on release. Intensity follows the live bonus. |

Preview at full HP, 75% HP, and 50% HP or below. Keep it distinct from Dragon’s Spirit’s wind accents and from damage-over-time effects. PixelFX seeds: `status/rage`, `fire/spirit-flame`, `impacts/hit-spark`.

## 9. Bard · Lullaby

**Visual direction.** Lavender notes ripple out across a soft 2.5 × 2.5 floor mark. Sleeping targets gain a quiet crescent and drifting sleep glyph. A sharp little note cracks the crescent when a hit wakes them.

| Export | View and cell | Timing and placement |
| --- | --- | --- |
| Lullaby pulse | Shared · 192 × 112 | 7 × 55 ms. Frame 3 marks the application check at the target ground center. Keep the resolution flash small. |
| Sleep loop | Shared · 28 × 36 | 4 × 160 ms overhead for the proposed 2 s, cut immediately if the target wakes, dies or loses the status. Use only after a successful sleep. |
| Wake accent | Shared · 40 × 40 | 4 × 45 ms on a hit that breaks sleep. Natural expiry uses a soft fade. |

Preview two successful sleeps, a resisted target and a target woken by an ally’s splash damage. PixelFX seeds: `status/sleep`, `water/ripples`, `impacts/hit-spark`.

## 10. Priest · Silenctum

**Visual direction.** An ivory seal with muted blue corners closes over the marked square. An interrupted caster gets a brief snapped-rune flash. A small crossed speech rune overhead shows Silence while the target can still move and basic attack.

| Export | View and cell | Timing and placement |
| --- | --- | --- |
| Ground seal | Shared · 192 × 112 | 6 × 45 ms centered on the 2.5 × 2.5 target area. Align frame 2 to the interruption check. |
| Interrupt snap | Shared · 44 × 44 | 4 × 40 ms at the interrupted actor’s cast origin. Use only when a cast was cancelled. |
| Silence rune | Shared · 26 × 28 | 4 × 140 ms overhead until the proposed 2 s Silence ends. Keep the mark clear beside HP and other indicators. |

Preview an eligible cast interrupted and a boss continuing its cast. Give the rune a different silhouette from Bard’s crescent and Merchant’s coin. PixelFX seeds: `holy/halo`, `arcane/rune-circle`, `impacts/parry`.

## 11. Arcane Sage · Volcano / Deluge / Gale

**Visual direction.** Use one Aegis Sage field outline, pivot and pulse rhythm. Export a distinct element layer for each option so the three previews can swap themes in place.

| Export | View and cell | Timing and placement |
| --- | --- | --- |
| Field perimeter | Shared · 224 × 128 | 5 × 60 ms draw-in, 4 × 150 ms loop and 4 × 50 ms fade. Hold the proposed 3 × 3 footprint for 3 s. |
| Element pulse per variant | Shared · 224 × 176 | 7 × 45 ms. Align frame 2 to each of the three combat pulses. All variants use the same center, footprint and impact frame. |

- **Volcano · Fire.** Dark red cracks inside the diamond, with amber vents and a short chunky lava burst on each pulse. Seeds: `fire/flame-pillar`, `nature/earth-spike`.
- **Deluge · Water.** Low cobalt water with two broad ripples and a white splash crest on each pulse. Keep the rim distinct from ice or a healing pool. Seeds: `water/ripples`, `water/wave-crash`.
- **Gale · Wind.** Sparse mint and ivory wind ribbons curl above a low rotating oval. Each pulse briefly brightens the rim and throws a few diagonal streaks. Seeds: `nature/tornado`, `nature/leaf-storm`.

Preview all three from identical positions with actors in the center and at a far corner. The 3.5 × 3.5 proposal can be auditioned as a **224 × 112 px footprint**. If auditioning it, pad the export beyond that boundary so corner effects fit.

## 12. Rogue · Venom Pressure

**Visual direction.** One thin emerald edge follows each dagger. A successful Venom Slash produces a bright diagonal green cut and a few droplets. Poison reads as a low-amplitude green bubble cluster near the affected target’s feet.

| Export | View and cell | Timing and placement |
| --- | --- | --- |
| Left/right dagger coat | Two 4D layers · 56 × 56 each | 5 × 55 ms activation, then 4 × 130 ms loop per weapon for the proposed 6 s coating. Register independently to both dagger rigs. |
| Venom Slash | Shared · 64 × 64 | 5 × 40 ms from the confirmed proc. Show once per successful two-dagger sequence. |
| Poison loop | Shared · 40 × 44 | 4 × 160 ms at the target’s ground pivot for the proposed 4 s. Refresh the running loop on reapplication. |

Preview alternating dagger visibility in all four facings, a successful proc, and an Undead target that receives no Poison status. PixelFX seeds: `melee/dagger-flurry`, `nature/acid-splash`, `status/poisoned`.

## 13. Archer · Double Strafing

**Visual direction.** One rapid two-release draw sends two slim arrows with pale ivory trails into the same foe. Use a brief time gap so the viewer can count both shots at native scale. Both launches use the bow’s actual release socket.

| Export | View and cell | Timing and placement |
| --- | --- | --- |
| Bow release glint | 4D · 56 × 56 | 4 × 35 ms per release at the bow socket. Preview about 100 ms between releases, then follow the authored release cues in game. |
| Arrow and streak | Aimed · 48 × 16 | 3 × 40 ms looping streak, traveling with each projectile. Align the arrow tip to the flight vector. |
| Contact spark | Shared · 36 × 36 | 4 × 40 ms per resolved contact. Reuse current crit feedback when eligible. |

Preview both shots in SE, SW, NW and NE, at near and far range. If the first hit defeats the target, the second may visibly fizzle or pass through depending on the combat result. Reserve hit sparks for resolved contact. PixelFX seeds: `moves/arrow-shot`, `projectiles/arrow`, `impacts/hit-spark`.

## Review before export

- Check every 4D sheet against the same camera at the same scale. Compare sockets, trailing direction and occlusion in all four views. Render circle, diamond, dash and projectile previews with pivot markers on the same tile grid.
- Test actual effect coverage with actor feet on the edge and just outside each footprint. Preview an interrupted cast, a missed or resisted status and a blocked dash. Keep success-only layers aligned to their events.
- Compare crowded combat with two effects active. Check enemy telegraphs, character silhouettes and hit numbers at native scale. Keep persistent loops dimmer than their activation frames.
- Use [Character Logic](../CHARACTER_LOGIC.md#sheet-conventions), the [ultimate effect manifest](../assets/fx/ultimates/effects.json) and the [Dragoon exporter](../tools/build_dragoon_effects.mjs) as production references. Isometric offsets follow the [game projection](../src/sim/iso.ts).
