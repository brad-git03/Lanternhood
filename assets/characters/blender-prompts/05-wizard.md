# GPT Astra 6.3 Prompt · Wizard (Classic RO Arcane Wand-Flourish Caster)

Build the **full Wizard kit + all 5 equippable 3D wands/staves** using our locked Blender-to-pixel-art pipeline (`ortho` 2:1 isometric camera, `BLENDER_EEVEE_NEXT`, `filter_size = 0.01`, `taa_render_samples = 1`, `CONSTANT` stepped toon shading, crisp 1 px `#140d10` outline, `Holdout` body occlusion for wand overlays, and `se / sw / nw / ne` row order).

Channel **Ragnarok Online's Wizard / High Wizard**: classic pointed wizard hat & scholar robes, brisk confident caster stride, and a **sweeping diagonal arcane wand-flourish & sharp forward point** to hurl Firebolts and Storm Rain!

---

## 1. Visual Reference & Character Design
Inspect these local reference files first:
- `assets/characters/wizard/modular/wizard-body-idle-4dir.png` (silhouette, pointed wizard hat, blue/indigo arcane robes, gold trim, and scale inside `48×48`)
- `assets/characters/wizard/modular/animation-and-equipment.json` (exact `48×48` frame size, `groundAnchor = (24, 45)`, clip timings, and `spellOrigin` wand grip schema)
- `assets/characters/wizard/weapons/<id>/` (the 5 equippable wand/scepter designs)

Match our existing Wizard closely:
- **Frame Size & Scale:** **`48 × 48` px** (`ortho_scale = 48`), `groundAnchor = (24, 45)`. Standing height ~38–40 px.
- **Silhouette & Outfit:** Wide-brimmed **pointed arcane wizard hat** (rigged with a 1-bone tip so the hat tip bobs gently on walk and cast!), deep **sapphire/indigo wizard robes with gold trim**, flowing robe hem & sleeves.
- **Wand Sockets:** `Socket_Wand` on `Hand_R` + `Tip_SpellOrigin` at the crystal tip of the wand (so Firebolt and Storm Rain launch right from the wand tip!).

---

## 2. All 4 Wizard Actions in `wizard-rig.blend`
Store all 4 actions with `use_fake_user = True`, keeping every `once` clip's start/end stance aligned with `idle`:

1. **`idle`** — `6 frames`, `playback: "loop"`, `durationMs: [200, 150, 190, 150, 190, 150]`
   - Poised arcane scholar stance at `(24, 45)`: wand held diagonally upright in `Hand_R`, free hand loosely poised near chest, gentle breathing and subtle sway in the pointed hat tip.
2. **`walk` (Brisk Scholarly Mage Stride)** — `8 frames`, `playback: "loop"`, `durationMs: [78, 78, 78, 78, 78, 78, 78, 78]`
   - Smooth, confident 8-frame robed stride with wand held ready at the right side, pointed hat tip & robe hem bobbing with 1-frame-delayed follow-through. Smooth cyclic loop.
3. **`cast` (Sweeping Arcane Wand-Flourish & Forward Point!)** — `5 frames`, `playback: "once"`, `releaseIndex: 2`, `durationMs: [100, 110, 90, 100, 100]`
   - Draws wand high & back in a crisp arcane arc while leaning slightly back (f1–f2) → **sweeps wand sharply forward pointing straight at the target at f3 (`releaseIndex = 2`)** with hat tip snapping forward & robe flaring → controlled magical follow-through & settle (f4–f5).
4. **`death`** — `5 frames`, `playback: "hold-last"`, `durationMs: [85, 100, 110, 120, 0]`
   - Recoils clutching robe (f1–f2) → collapses onto knees then flat on ground inside `48×48` with pointed wizard hat tilted over the floor (f3–f5).

---

## 3. 3D Meshes for Default Wand + All 5 Equippable Wands/Staves (Option A)
Create swappable wand collections parented to `Hand_R` (stepped `CONSTANT` toon shading):
- `Weapon_default` — Classic wooden & glowing arcane-blue crystal wizard wand (for preview + grip projection).
- `Weapon_quartz-tipped-focus` — Sleek dark-wood wand topped with a bright pale-white quartz crystal.
- `Weapon_mire-amber-spellstaff` — Gnarled swamp-wood staff cradling a warm glowing amber orb.
- `Weapon_cinderheart-rod` — Charcoal-iron & glowing molten-orange cinder flame rod.
- `Weapon_glacial-spire-wand` — Frosted silver & jagged cyan-ice crystal spire wand.
- `Weapon_astral-sovereign-scepter` — Ornate royal gold & glowing violet-starlight sovereign scepter.

---

## 4. Export Spec into `assets/characters/wizard/source/blender/out/`
Save scripts & rig to `assets/characters/wizard/source/blender/` (`wizard.py`, `pack.py`, `wizard-rig.blend`) and export at **`48 × 48` per frame** (`(48 * framesPerDirection) × 192`) for all 4 actions:
1. `wizard-body-{action}-4dir.png` — body only, 1 px `#140d10` outline.
2. `wizard-preview-{action}-4dir.png` — combined body + default wand for visual review.
3. All 5 equippable wands: `weapons/{weaponId}/{action}-combined-4dir.png` (with `Character_Body` set to **`Holdout`** `holdout = True`).
4. `{action}-poses.json` matching `animation-and-equipment.json` (including wand `x, y, angleDegrees, flipX, behindBody, spellOrigin`) + `wizard-full-kit-preview.gif` (4× nearest-neighbor).
5. Verify exact dimensions `(48 * framesPerDirection) × 192` and zero border clipping.
