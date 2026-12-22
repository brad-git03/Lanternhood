# GPT Astra 6.3 Prompt · Priest (Serene Devout Prayer-Staff Caster)

Build the **full Priest kit + all 5 equippable 3D holy staves/scepters** using our locked Blender-to-pixel-art pipeline (`ortho` 2:1 isometric camera, `BLENDER_EEVEE_NEXT`, `filter_size = 0.01`, `taa_render_samples = 1`, `CONSTANT` stepped toon shading, crisp 1 px `#140d10` outline, `Holdout` body occlusion for staff overlays, and `se / sw / nw / ne` row order).

Channel **Ragnarok Online's Priest / High Priest**: serene, graceful upright gliding walk, devout two-handed staff-raise & gentle blessing bow when casting Mend, Sanctuary, and Radiant Bolt — calm and holy, completely distinct from Wizard's sharp aggressive wand-point!

---

## 1. Visual Reference & Character Design
Inspect these local reference files first:
- `assets/characters/priest/modular/priest-body-idle-4dir.png` (silhouette, white/ivory & gold clerical vestments, veil/hood, and scale inside `48×48`)
- `assets/characters/priest/modular/animation-and-equipment.json` (exact `48×48` frame size, `groundAnchor = (24, 45)`, clip timings, and `spellOrigin` schema)
- `assets/characters/priest/weapons/<id>/` (the 5 equippable holy staff designs)

Match our existing Priest closely:
- **Frame Size & Scale:** **`48 × 48` px** (`ortho_scale = 48`), `groundAnchor = (24, 45)`. Standing height ~38–40 px.
- **Silhouette & Outfit:** Clean **ivory-white & gold clerical robes**, sacred stole/sash, soft hooded mantle/veil (`Veil.01/.02` rigged for gentle serene sway).
- **Staff Sockets:** `Socket_Wand` on `Hand_R` + `Tip_SpellOrigin` at the holy head of the staff/crosier.

---

## 2. All 4 Priest Actions in `priest-rig.blend`
Store all 4 actions with `use_fake_user = True`, keeping every `once` clip's start/end stance aligned with `idle`:

1. **`idle`** — `6 frames`, `playback: "loop"`, `durationMs: [210, 160, 200, 160, 200, 160]`
   - Serene, composed clerical stance at `(24, 45)`: staff held upright beside the body in `Hand_R`, `Hand_L` resting peacefully over the chest in quiet prayer, gentle calm breathing.
2. **`walk` (Serene Upright Clerical Glide)** — `8 frames`, `playback: "loop"`, `durationMs: [82, 82, 82, 82, 82, 82, 82, 82]`
   - Graceful, measured 8-frame upright robed walk with minimal head bob, holding the holy staff upright with calm dignity as the white/gold vestments and veil sway smoothly. Smooth cyclic loop.
3. **`cast` (Devout Two-Handed Prayer-Staff Raise!)** — `5 frames`, `playback: "once"`, `releaseIndex: 2`, `durationMs: [110, 115, 100, 105, 100]`
   - Brings both hands onto the staff & bows head briefly in devotion (f1–f2) → **lifts the holy staff skyward/forward in a radiant blessing gesture at f3 (`releaseIndex = 2`)** with sleeves & stole flaring gently → graceful lowering back to prayer stance (f4–f5).
4. **`death`** — `5 frames`, `playback: "hold-last"`, `durationMs: [85, 100, 110, 120, 0]`
   - Gently sinks to knees clutching staff (f1–f2) → folds peacefully sideways onto ground inside `48×48` (f3–f5).

---

## 3. 3D Meshes for Default Staff + All 5 Equippable Holy Staves (Option A)
Create swappable staff collections parented to `Hand_R` (stepped `CONSTANT` toon shading):
- `Weapon_default` — Classic Ivory & Gold Clerical Staff/Wand (for preview + grip projection).
- `Weapon_silver-ringed-crosier` — Polished silver shepherd's crosier with holy rings.
- `Weapon_mirebloom-staff-wand` — Living pale-wood staff crowned with glowing emerald-lotus petals.
- `Weapon_sunpetal-scepter` — Radiant warm-gold sun-petal blossom scepter.
- `Weapon_frost-glass-sanctuary-rod` — Translucent-look pale frost-blue stained-glass sanctuary rod.
- `Weapon_seraphic-dawn-staff` — Ornate winged golden-angelic seraphic dawn staff.

---

## 4. Export Spec into `assets/characters/priest/source/blender/out/`
Save scripts & rig to `assets/characters/priest/source/blender/` (`priest.py`, `pack.py`, `priest-rig.blend`) and export at **`48 × 48` per frame** (`(48 * framesPerDirection) × 192`) for all 4 actions:
1. `priest-body-{action}-4dir.png` — body only, 1 px `#140d10` outline.
2. `priest-preview-{action}-4dir.png` — combined body + default staff for visual review.
3. All 5 equippable staves: `weapons/{weaponId}/{action}-combined-4dir.png` (with `Character_Body` set to **`Holdout`** `holdout = True`).
4. `{action}-poses.json` matching `animation-and-equipment.json` (including `x, y, angleDegrees, flipX, behindBody, spellOrigin`) + `priest-full-kit-preview.gif` (4× nearest-neighbor).
5. Verify exact dimensions `(48 * framesPerDirection) × 192` and zero border clipping.
