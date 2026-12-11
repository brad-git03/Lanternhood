# Fencer · character art prompts

Use these with the built-in ImageGen, the same way the Samurai, Alchemist and Aegis Sage kits were made. Attach the **Wizard idle sheet** (`assets/characters/wizard/modular/`) as the style and scale reference for every prompt, and attach the finished Fencer body once it exists for the later prompts. Generate in the order below, so each prompt can reference the approved body.

The skills follow the balance review (December 2026). Values are provisional and are listed in section 9 only so the effect timings match.

## Kit target

| Item | Value |
| --- | --- |
| Folder | `assets/characters/fencer/` (`source/` for raw atlases, `modular/` for game sheets) |
| Frame | **96 × 96** cells (the lunge and Thousandfold thrust need reach), ground anchor **(48, 70)** |
| Row order | SE, SW, NW, NE (SW and NW mirror the east rows, as in every kit) |
| Layers | `fencer-body-{action}-4dir.png` (unarmed), `fencer-cuff-{action}-4dir.png` (armed body, hand cut away), `fencer-hand-gear-{action}-4dir.png` (gloved sword hand + rapier), plus a standalone `fencer-rapier.png` |
| Clips | `idle` (4), `walk` (6), `attack` (6, impact index 2), `cast` (6, release index 3), `piercing-lunge` (7, impact 4), `riposte` (7, block 2, counter impact 5), `en-garde` (6), `thousandfold-thrust` (12, see section 7), `death` (7, hold last) |
| Manifest | `modular/animation-and-equipment.json` with per-frame `grip` (hilt pivot, angle), `bladeTip`, and `rightPalm` sockets, like Rogue and Bard |

---

## 1 · Body: idle, attack and cast (unarmed source atlas)

```text
Create production animation source for a new male Fencer hero in The Last Lantern. The provided Wizard sheet is an exact STYLE and SCALE reference only. Authentic near-black one-pixel outlined chibi pixel art, native visible 36 px tall sprite look with big head and short limbs, two or three shaded clusters per material, hard square pixels, no anti-aliasing, no smoothing.

Character: slender young male duelist, neat swept-back chestnut hair with one loose forelock, confident narrow eyes, clean-shaven. Fitted midnight-navy doublet with a high collar and a vertical row of small brass buttons, a short asymmetric half-cape in deep wine red over his LEFT shoulder only, a narrow silver-grey sash at the waist, slim charcoal breeches, tall polished dark-brown riding boots with folded cuffs, one short fencing glove on the right (sword) hand and a bare left hand. Lean, light and elegant silhouette, clearly lighter than the Samurai and Warden.

True transparent asset. Exact grid: TWO columns by FIVE rows, ten isolated full-body sprites at the same scale, with generous transparent gutters. No labels, no divider lines. Left column SE front three-quarter facing down-right with eyes visible. Right column NE rear three-quarter facing up-right, showing the back of the head and the half-cape, face hidden.

Rows, all with EMPTY hands (the rapier is a separate layer), the RIGHT hand closed as if gripping a thin hilt:
1. Fencing idle guard: side-on stance, right foot forward along the 2:1 diagonal, knees softly bent, right fist forward at chest height as if holding a blade pointed at the enemy, left hand raised behind the head with a relaxed curled wrist, the classic duelist balance.
2. Attack windup: weight drawn back over the rear foot, right fist pulled back beside the hip, elbow bent, left arm still raised for balance.
3. Attack thrust: quick forward extension, right arm fully straight toward screen-right at chest height, front knee bent, rear leg straight, left arm swept back low for counterbalance.
4. Cast gesture: upright elegant salute, right fist raised vertically in front of the face as if holding a blade upright, left hand open on the chest.
5. Cast release: right fist sweeps forward and down to the side in a flourish, left palm opens outward, half-cape lifts slightly.

Keep identical costume, palette, head size and foot ground-line in every cell. No sword, no weapon, no effects, no shadow, no floor, no text.
```

## 2 · Body: walk and death

```text
Match the exact male Fencer in the reference: very crisp Wizard-like 36 px chibi pixels with near-black outline, midnight-navy high-collar doublet with brass buttons, wine-red half-cape on his left shoulder, silver-grey sash, charcoal breeches, tall dark-brown boots, one fencing glove on the right hand. Pose source atlas with TWO columns and SIX rows, twelve isolated transparent full-body sprites with wide padding. Left column SE down-right front three-quarter, right column NE up-right rear three-quarter.

Follow the approved Gunner walk cadence: the planted foot stays steady while the other boot passes beneath the hips, along the 2:1 isometric diagonal, no sideways stepping.
1. Walk contact: right boot forward, left boot back, right fist held low forward in a relaxed guard, left hand loose behind.
2. Passing pose on the right foot, left boot swinging under the hips, half-cape trailing.
3. Alternate contact: left boot forward, right boot trailing with heel lifted.
4. Passing pose on the left foot, right boot swinging under the hips.
5. Defeat: drops to one knee, head bowed, right fist braced on the ground, left arm slack, half-cape falling forward.
6. Fallen completely on his side, compact silhouette, boots visible, face turned down, quiet final pose, no gore.

Empty hands, no rapier, no effects, no shadow, no floor, no grid lines, no text. Transparent background.
```

## 3 · Body: skill poses

```text
Match the provided male Fencer's exact Wizard-scale chibi sprite, palette and costume. TWO columns by SIX rows, exactly twelve isolated full-body poses. Left column SE front three-quarter with face visible, right column NE rear three-quarter with face hidden. Empty hands, right fist always gripped as if holding a thin hilt. Hard pixel steps and bold outline, readable at 36 px.

1. Lunge anticipation: very low crouch, rear knee deeply bent, right fist drawn back by the hip, left arm extended forward for aim.
2. Full lunge: long low forward lunge reaching far to screen-right, front knee over the boot, rear leg fully straight, right arm locked straight forward at chest height, left arm thrown straight back, half-cape streaming behind. This is the widest pose.
3. Riposte guard: compact defensive stance, right fist raised high and angled so a blade would cross diagonally in front of his body from upper-left to lower-right, left hand tucked at the chest, weight back.
4. Riposte counter: explosive short forward step, right arm snapping straight forward, torso turned side-on.
5. En Garde salute: feet together, chin up, right fist raised straight up in front of his nose as if holding a vertical blade, left hand behind the back.
6. Rapid-thrust stance: planted wide side-on stance, right arm half-extended and blurred-ready, left hand raised behind the head, eyes narrowed in focus.

No swords, no motion trails, no effects, no floor, no shadow, no lettering, no grid. True transparent background.
```

## 4 · West facings (only if mirroring reads wrong)

The kit standard is SW and NW mirrored from SE and NE. Because the Fencer has a one-shoulder cape and a single gloved hand, check the mirrored rows first. If the cape or glove flips badly, generate true west facings:

```text
Make the complementary LEFT-FACING views of this EXACT Fencer sprite sheet: same columns, same pose sequence, same gutters, same palette, size, outline and pixel density. First column SW front three-quarter facing down-left with face visible, second column NW rear three-quarter facing up-left. His anatomical RIGHT hand still holds the (missing) blade and still wears the fencing glove. The wine-red half-cape stays on his anatomical LEFT shoulder. Redraw each pose in true three-quarter perspective rather than flipping. Empty hands, no weapon, no effects, no shadow, no text, transparent background.
```

## 5 · Rapier and gripping hand

```text
Two clean game equipment sprites for a male duelist, in 16-bit hard pixel art matching the Wizard reference outline weight. Transparent atlas, one column, two rows, isolated, pointing to the RIGHT with a perfectly horizontal handle axis.
Row 1: the RAPIER alone. A swept-hilt rapier: small polished brass cup and curled swept guard on the left, wire-wrapped dark leather grip, round brass pommel, then a very long, very thin straight silver blade tapering to a needle point at far right, a single bright edge highlight. Elegant and slender, blade roughly five times longer than the hilt, native size about 44 × 9 pixels. Not a broadsword, not glowing.
Row 2: the SAME rapier held in a gloved right fist: short dark fencing glove wrapped around the grip behind the guard, knuckles on top, thumb along the grip. The hand and sword share one silhouette so the pair can be layered over the body's cut-away hand.
Dark one-pixel outline, no shadow, no glow, no sheath, no text, wide transparent margin around both.
```

After this, place the hand + rapier on every body frame to build `fencer-hand-gear-*` sheets, and record the grip, `bladeTip` and `rightPalm` sockets per frame in `animation-and-equipment.json`, as the Rogue and Bard kits do. `tools/generate_weapon_sheets.py fencer` can produce the sheets once the class data exists.

## 6 · Combat effects (passives and actives)

Generate each as its own transparent sprite strip, one row, frames left to right, wide gutters, PixelFX-style hard pixels with near-black outlines where needed, no character, no text, no background.

```text
EFFECT STRIP 1 · Duelist's Precision crit flash: 6 frames, 32 × 32 each. A sharp four-pointed silver star flashes at a rapier tip: tiny spark, full crisp four-point star with a white core and silver arms, thin diagonal glints, shrinking, fading sparkle, gone.

EFFECT STRIP 2 · Masterful Parry deflection: 8 frames, 64 × 48 each. A curved silver crescent arc sweeps diagonally from upper-left to lower-right as if a blade deflected a blow, with small golden metallic sparks bursting outward at the arc's centre, then the arc thins and the sparks fall and fade.

EFFECT STRIP 3 · Exposed mark: 6 frames, 28 × 28 each, plus 1 looping frame. A small glowing pale-gold crosshair ring with four tick marks snaps onto a target with a thin diamond-shaped flash, settles to a faint steady crosshair (loop frame), designed to float above an enemy's head.

EFFECT STRIP 4 · Piercing Lunge trail: 6 frames, 96 × 24 each, pointing right. A narrow silver-blue piercing streak extends from left to right, a bright needle core with a thin cool-blue sheath, then thins out. Plus a separate 6-frame 48 × 48 impact strip: a sharp silver-white starburst with four long points and small shards.

EFFECT STRIP 5 · Riposte: 8 frames, 64 × 64 each. A diagonal blade-shaped guard glint, then golden sparks erupt outward in a burst on frame 3, then a fast silver-white horizontal counter-thrust flash to the right, fading.

EFFECT STRIP 6 · En Garde aura: 8 frames, 80 × 40 each, flat on the ground in 2:1 isometric perspective. A thin golden circular aura ring expands beneath a character's feet, with tiny silver motes; last 4 frames loop gently. Separate 8-frame 24 × 48 strip: silver particles spiralling upward around a vertical blade line.
```

## 7 · Thousandfold Thrust (ultimate) effects

Clip timing for the body (12 frames, about 2,000 ms total):

| Phase | Body frames | Time | Effect |
| --- | --- | --- | --- |
| Anticipation | 0–1 | 0–250 ms | Rapier pulled back, silver-blue energy gathers at the tip |
| Initiation | 2 | 250–350 ms | Bright circular flash, offensive stance |
| Rapid thrusts | 3–8 | 350–1,150 ms | 8 thrusts, one every 100 ms (two per body frame is fine; the trails carry the speed) |
| Finishing strike | 9–10 | 1,150–1,600 ms | Brief withdrawal, then a long golden-white thrust; finisher lands at 1,450 ms |
| Impact | — | 1,450–1,800 ms | Large four-pointed starburst behind the target with crystalline shards |
| Recovery | 11 | 1,600–2,000 ms | Rapier flicked downward, energy dissipates |

```text
EFFECT STRIP 7 · Charge tip: 6 frames, 32 × 32. Silver-blue energy converging into a bright point, pulsing, ready to release.

EFFECT STRIP 8 · Initiation ring: 6 frames, 64 × 64. A bright thin circular flash expanding outward from a centre point, white core, silver-blue rim, fading.

EFFECT STRIP 9 · Needle thrust: 4 frames, 80 × 16, pointing right. One thin needle-like piercing trail, appears instantly, holds, thins out. It will be played 8 times at slightly different heights and angles on the target.

EFFECT STRIP 10 · Finishing thrust: 8 frames, 128 × 32, pointing right. A long elongated golden-white thrust beam with a bright core, extending from left to right, then dissolving into sparkles.

EFFECT STRIP 11 · Final starburst: 10 frames, 128 × 112. A large four-pointed silver-gold starburst erupting outward, scattering small sharp crystalline shards in all directions, slow fade. Anchored behind the target.

EFFECT STRIP 12 · Recovery wisps: 6 frames, 48 × 32. Thin silver-blue energy wisps drifting downward and fading.
```

## 8 · Skill icons

```text
Seven 24 × 24 pixel-art skill icons in one row with wide transparent gutters, matching the existing Last Lantern skill icon style: dark rounded frame, near-black outline, two or three shades per element, readable at native size, no text.
1. Duelist's Precision: a rapier tip with a small four-pointed silver star.
2. Masterful Parry: a diagonal rapier with a curved silver arc and two gold sparks.
3. Exploit Weakness: a pale-gold crosshair over a small diamond.
4. Piercing Lunge: a rapier thrusting right with a silver-blue speed streak.
5. Riposte: two crossed blade lines with a gold spark burst.
6. En Garde: a vertical rapier above a thin golden ground ring.
7. Thousandfold Thrust: many thin needle lines converging on a bright four-pointed star.
```

## 9 · Skill reference (balanced values, for timing and manifests)

| Skill | Type | Values | Effect art |
| --- | --- | --- | --- |
| Rapier thrust | basic | Attack clip, impact index 2 | Strip 4 impact at small scale |
| Duelist's Precision | passive | +8% crit (max 12%); +10% crit damage vs Exposed (max 15%) | Strip 1 at `bladeTip` on each crit |
| Masterful Parry | passive | −35% from the next frontal physical hit (max 45%), once per 8 s, not on a hit Riposte took | Strip 2 at the chest |
| Exploit Weakness | passive | Every 3rd consecutive basic on the same target applies Exposed for 5 s: +10% damage from the Fencer only (max 15%), no stacking | Strip 3 above the target |
| Piercing Lunge | active | 150% ATK, 7.5 s, dashes up to 3.5 tiles, applies Exposed; a kill refunds 50% of the cooldown, at most once per 15 s, never from bosses | Strip 4 trail and impact |
| Riposte | active | Auto-triggers when an enemy windup targeting the Fencer will land within 1.2 s. Cuts that hit by 70% (50% vs bosses, max 75%), then counters for 200% ATK if in range. If no hit lands, refunds 50% of the 12 s cooldown | Strip 5 |
| En Garde | active | 8 s, 22 s cooldown: +20% attack speed (max 30%), +12% crit (max 18%), +10% physical damage. Self only | Strip 6 |
| Thousandfold Thrust | ultimate | 8 × 50% ATK + 200% finisher (600% total), finisher +25% vs Exposed, 40 s cooldown, stationary for 2 s, no Parry or Riposte during it, `maxProcHitsPerCast: 1` | Strips 7–12 on the timeline above |

Shared limits from `SKILL_CAPS`: skill crit chance on one troop capped at +30% (new `critChanceBonusPct`), crit damage bonus at +50%, total skill haste at 50%, total damage reduction at 75%.

## Checks before wiring it in

- At native size, the rapier reads as thin and long, not as a short sword, and the lunge pose is clearly the widest silhouette.
- Feet keep one ground line in every cell. The walk matches the Gunner reference with no sideways stepping in SE and SW.
- Mirrored SW and NW rows keep the cape and glove readable, or section 4 is used.
- The hand-gear layer lines up with the cuff body on every frame, and `bladeTip` follows the rapier point through the attack, lunge and Thousandfold frames.
- Check every clip in `previews/animation-viewer.html` (feet drift, sideways jumps, west vs mirrored east).
