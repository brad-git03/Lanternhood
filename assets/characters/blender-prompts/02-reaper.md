# GPT Astra 6.3 Prompt · Reaper (Eerie Stalking Greatscythe Wraith)

Build the **full Reaper kit + all 6 equippable 3D greatscythes** using our locked Blender-to-pixel-art pipeline (`ortho` 2:1 isometric camera, `BLENDER_EEVEE_NEXT`, `filter_size = 0.01`, `taa_render_samples = 1`, `CONSTANT` stepped toon shading, crisp 1 px `#140d10` outline, `Holdout` body occlusion for scythe overlays, and `se / sw / nw / ne` row order).

Channel an **eerie, deadly greatscythe wraith**: low stalking/gliding stride trailing the massive curved scythe behind, huge sweeping horizontal reaping arcs, hooking pulls, and sinister spinning executions — completely distinct from Dragoon's crisp linear spear thrusts!

---

## 1. Visual Reference & Character Design
Inspect these local reference files first:
- `assets/characters/reaper/modular/reaper-body-idle-4dir.png` (silhouette, dark hooded/shrouded mantle, tattered cloak, and scale inside `88×88`)
- `assets/characters/reaper/modular/animation-and-equipment.json` (exact `88×88` frame size, `groundAnchor = (44, 66)`, clip timings, and socket schema)
- `assets/characters/reaper/weapons/<id>/` (the 6 equippable greatscythe designs)

Match our existing Reaper closely:
- **Frame Size & Scale:** **`88 × 88` px** (`ortho_scale = 88`), `groundAnchor = (44, 66)`. Standing height ~39–41 px (generous margin for massive curved scythe arcs).
- **Silhouette & Outfit:** Dark shrouded hood/mantle, pale ghostly/shadowed face, crimson/violet dark-reaper accents, and **tattered flowing shroud-cloak tails** (`Cloak_L`, `Cloak_R`, `Cloak_Mid` rigged with 2–3 bone chains for eerie floating wave motion).
- **Two-Handed Scythe Rig:** `Socket_ScytheGrip` (`Hand_R`), `Socket_Support` (`Hand_L`), and `Tip_ScytheBlade` at the curved blade point.

---

## 2. All 7 Reaper Actions in `reaper-rig.blend`
Store all 7 actions with `use_fake_user = True`, keeping every `once` clip's start/end stance aligned with `idle`:

1. **`idle`** — `6 frames`, `playback: "loop"`, `durationMs: [200, 150, 190, 150, 190, 150]`
   - Predatory wraith poise at `(44, 66)`: slightly hunched, greatscythe held diagonally across/behind the shoulder with curved blade looming high, slow eerie sway in the tattered cloak tails.
2. **`walk` (Eerie Stalking Scythe-Trail Glide!)** — `8 frames`, `playback: "loop"`, `durationMs: [75, 75, 75, 75, 75, 75, 75, 75]`
   - Smooth, predatory 8-frame low-gliding stalk (`pitch ~20°`): minimal bouncy head bob (feels ghostly and smooth!), **massive greatscythe dragged low and trailing behind**, tattered cloak tails billowing eerily behind. Smooth cyclic loop.
3. **`attack` (Wide Sweeping Reaping Arc)** — `7 frames`, `playback: "once"`, `impactIndex: 3`, `durationMs: [90, 100, 65, 60, 80, 85, 95]`
   - Winds scythe wide back across the right flank (f1–f2) → **huge wide horizontal-diagonal reaping slash through f4 (`index 3`)** twisting torso fully into the arc → sinister slow follow-through & settle (f5–f7).
4. **`blood-harvest` (360° Spinning Harvest Cleave)** — `7 frames`, `playback: "once"`, `impactIndex: 3`, `durationMs: [85, 95, 65, 65, 85, 90, 95]`
   - Coils low (f1–f2) → whips into a **full 360° spinning blood-reap sweep peaking at f4 (`index 3`)** with cloak flaring wide in a dark circle → deadly low landing recovery (f5–f7).
5. **`executioners-mark` (Hooking Overhead Guillotine Reap)** — `7 frames`, `playback: "once"`, `impactIndex: 3`, `durationMs: [95, 105, 75, 65, 85, 90, 95]`
   - Lifts the curved scythe blade high forward to hook the target (f1–f2) → **vicious downward-and-inward guillotine rip-pull at f4 (`index 3`)** → settles back into predatory stance (f5–f7).
6. **`cast` (Crimson Eclipse Invocation)** — `6 frames`, `playback: "once"`, `durationMs: [90, 100, 110, 110, 95, 95]`
   - Plants the scythe shaft upright beside the body and raises the free hand skyward as dark shroud tails billow dramatically upward (f2–f4) → lowers back into stance (f5–f6).
7. **`death`** — `6 frames`, `playback: "hold-last"`, `durationMs: [80, 95, 105, 110, 115, 0]`
   - Recoils clutching chest (f1–f2) → collapses inward into a crumpled dark cloak heap on the ground inside `88×88` with the greatscythe falling flat across (f3–f6).

---

## 3. 3D Meshes for Default + All 6 Equippable Greatscythes (Option A)
Create swappable scythe collections parented identically to the two-handed grip (stepped `CONSTANT` toon shading):
- `Weapon_default` — Classic curved iron & crimson-wrapped Reaper Greatscythe (`reaper-hand-scythe-*`).
- `Weapon_rusted-field-scythe` — Weathered rusted-iron farm/field war-scythe on dark wood snath.
- `Weapon_grave-iron-crescent-scythe` — Heavy cold grave-iron wide crescent scythe.
- `Weapon_bog-moss-bone-harvester` — Curved pale-bone & glowing swamp-moss harvester scythe.
- `Weapon_sunbleached-executioner-scythe` — Bleached-ivory & warm bronze executioner blade scythe.
- `Weapon_frostveil-pale-reaper` — Jagged crystalline ice-blue & pale-silver frost scythe.
- `Weapon_crimson-eclipse-greatscythe` — Massive dark-obsidian & vivid glowing crimson-eclipse demon scythe.

---

## 4. Export Spec into `assets/characters/reaper/source/blender/out/`
Save scripts & rig to `assets/characters/reaper/source/blender/` (`reaper.py`, `pack.py`, `reaper-rig.blend`) and export at **`88 × 88` per frame** (`(88 * framesPerDirection) × 352`) for all 7 actions:
1. `reaper-body-{action}-4dir.png` — body only, 1 px `#140d10` outline.
2. `reaper-hand-scythe-{action}-4dir.png` — default scythe with `Character_Body` set to **`Holdout`** (`holdout = True`).
3. `reaper-preview-{action}-4dir.png` — combined preview.
4. All 6 equippable scythes: `weapons/{weaponId}/{action}-main-4dir.png` (with `Character_Body` holdout).
5. `{action}-poses.json` matching `animation-and-equipment.json` + `reaper-full-kit-preview.gif` (3× nearest-neighbor).
6. Verify exact dimensions `(88 * framesPerDirection) × 352` and zero border clipping.
