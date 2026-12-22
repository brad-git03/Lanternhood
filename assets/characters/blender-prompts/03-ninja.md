# GPT Astra 6.3 Prompt · Ninja (Low Shinobi Sprint, Rapid Shuriken & Hand-Seals)

Build the **full Ninja kit + all 5 equippable 3D shurikens/kunai** using our locked Blender-to-pixel-art pipeline (`ortho` 2:1 isometric camera, `BLENDER_EEVEE_NEXT`, `filter_size = 0.01`, `taa_render_samples = 1`, `CONSTANT` stepped toon shading, crisp 1 px `#140d10` outline, `Holdout` body occlusion for shuriken overlays, and `se / sw / nw / ne` row order).

Channel a **classic RO Ninja / Shinobi**: ultra-low forward shinobi sprint with arms swept back, blistering acrobatic shuriken/kunai throwing whips, and sharp ninja hand-seal crouch for `smoke-veil` — completely distinct from Rogue's dual-dagger melee!

---

## 1. Visual Reference & Character Design
Inspect these local reference files first:
- `assets/characters/ninja/modular/ninja-body-idle-4dir.png` (silhouette, dark shinobi cowl/mask, scarf, shinobi wraps, and scale inside `48×48`)
- `assets/characters/ninja/modular/animation-and-equipment.json` (exact `48×48` frame size, `groundAnchor = (24, 45)`, clip timings, and socket schema)
- `assets/characters/ninja/weapons/<id>/` (the 5 equippable shuriken/kunai designs)

Match our existing Ninja closely:
- **Frame Size & Scale:** **`48 × 48` px** (`ortho_scale = 48`), `groundAnchor = (24, 45)`. Standing height ~38–40 px.
- **Silhouette & Outfit:** Sleek dark-indigo/black shinobi hood & face mask, sharp eyes, fitted dark shinobi garb with wrap guards, and a **long trailing shinobi scarf** (`Scarf.01/.02` rigged with 2 bones so it streams straight back during the shinobi sprint!).
- **Sockets:** `Socket_ThrowHand` on `Hand_R` (shuriken/kunai release point).

---

## 2. All 5 Ninja Actions in `ninja-rig.blend`
Store all 5 actions with `use_fake_user = True`, keeping every `once` clip's start/end stance aligned with `idle`:

1. **`idle`** — `6 frames`, `playback: "loop"`, `durationMs: [180, 135, 175, 135, 175, 135]`
   - Coiled low shinobi readiness at `(24, 45)`: knees bent, lead hand raised in subtle two-finger shinobi guard, rear hand holding shuriken ready by the hip, scarf fluttering crisply.
2. **`walk` (Classic Low Shinobi Sprint!)** — `8 frames`, `playback: "loop"`, `durationMs: [65, 65, 65, 65, 65, 65, 65, 65]`
   - Iconic **ultra-low forward-leaning shinobi run (`pitch ~34°`)** with arms swept cleanly backward/tucked low, blazing fast 8-frame footwork, and scarf streaming straight back in a crisp wave. Smooth cyclic loop.
3. **`attack` (Acrobatic Rapid Shuriken Whip-Throw)** — `8 frames`, `playback: "once"`, `releaseIndex: 3`, `durationMs: [65, 70, 55, 50, 65, 70, 75, 80]`
   - Coils torso sideways drawing shuriken back (f1–f2) → **explosive whip-arm sidearm throw at f4 (`index 3`)** leaning sharply into the release with scarf snapping forward → nimble follow-through & stance snap-back (f5–f8).
4. **`smoke-veil` (Ninja Hand-Seal Vanish Crouch!)** — `7 frames`, `playback: "once"`, `durationMs: [65, 75, 85, 85, 75, 70, 75]`
   - Drops low into a tight shinobi crouch while **bringing both hands together in front of the chest in a sharp ninja jutsu hand-seal (`kuji-in`) across f2–f4** → dramatic low smoke-pop spring back into guard (f5–f7).
5. **`death`** — `7 frames`, `playback: "hold-last"`, `durationMs: [70, 85, 95, 105, 110, 115, 0]`
   - Sharp stagger back (f1–f2) → drops to one knee bracing hand on ground (f3–f4) → collapses flat inside `48×48` with scarf draped (f5–f7).

---

## 3. 3D Meshes for Default + All 5 Equippable Shurikens/Kunai (Option A)
Create swappable throwing-weapon collections parented to `Hand_R` (stepped `CONSTANT` toon shading):
- `Weapon_default` — Classic 4-point steel ninja shuriken (`ninja-hand-shuriken-*`).
- `Weapon_iron-wind-shuriken` — Sharp dark-iron 4-blade wind shuriken with pale cutting edges.
- `Weapon_gloomspore-kunai-star` — Toxic purple-green swamp kunai-star.
- `Weapon_frost-edge-throwing-glaive` — Crystalline ice-blue 3-blade throwing glaive.
- `Weapon_eclipse-shadow-kunai` — Dark obsidian & glowing violet shadow kunai.
- `Weapon_crimson-crescent-star` — Razor crimson-edged crescent shuriken star.

---

## 4. Export Spec into `assets/characters/ninja/source/blender/out/`
Save scripts & rig to `assets/characters/ninja/source/blender/` (`ninja.py`, `pack.py`, `ninja-rig.blend`) and export at **`48 × 48` per frame** (`(48 * framesPerDirection) × 192`) for all 5 actions:
1. `ninja-body-{action}-4dir.png` — body only, 1 px `#140d10` outline.
2. `ninja-hand-shuriken-{action}-4dir.png` — default shuriken with `Character_Body` set to **`Holdout`** (`holdout = True`).
3. `ninja-preview-{action}-4dir.png` — combined preview.
4. All 5 equippable weapons: `weapons/{weaponId}/ninja-hand-shuriken-{action}-4dir.png` (with `Character_Body` holdout).
5. `{action}-poses.json` matching `animation-and-equipment.json` + `ninja-full-kit-preview.gif` (4× nearest-neighbor).
6. Verify exact dimensions `(48 * framesPerDirection) × 192` and zero border clipping.
