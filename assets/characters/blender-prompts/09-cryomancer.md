# GPT Astra 6.3 Prompt · Cryomancer (Regal Frost-Mage & Ice-Skating Slide)

Build the **full Cryomancer kit + all 8 equippable 3D frost staves/scepters** using our locked Blender-to-pixel-art pipeline (`ortho` 2:1 isometric camera, `BLENDER_EEVEE_NEXT`, `filter_size = 0.01`, `taa_render_samples = 1`, `CONSTANT` stepped toon shading, crisp 1 px `#140d10` outline, `Holdout` body occlusion for staff overlays, and `se / sw / nw / ne` row order).

Channel a **regal, icy Cryomancer**: poised upright winter-noble stride, razor-sharp crystalline staff-thrusts (`ice-shard` / `frost-lance`), commanding floor-freezing staff slams (`frozen-ground` / `absolute-zero`), and an iconic **graceful ice-skating glide on `frost-slide`**!

---

## 1. Visual Reference & Character Design
Inspect these local reference files first:
- `assets/characters/cryomancer/modular/cryomancer-body-idle-4dir.png` (silhouette, frost-blue & pale-silver fur-trimmed winter mantle, ice-blue/white hair, and scale inside `64×64`)
- `assets/characters/cryomancer/modular/animation-and-equipment.json` (exact `64×64` frame size, `groundAnchor = (32, 53)`, clip timings, and socket schema)
- `assets/characters/cryomancer/weapons/<id>/` (the 8 equippable frost staff designs)

Match our existing Cryomancer closely:
- **Frame Size & Scale:** **`64 × 64` px** (`ortho_scale = 64`), `groundAnchor = (32, 53)`. Standing height ~39–41 px.
- **Silhouette & Outfit:** Regal pale-blue & deep-glacial navy winter robes with **white fur-trimmed collar/shoulders**, silver hair/circlet, rigged frost-cape tails (`Cape_L`, `Cape_R`) that flutter crisply in icy wind.
- **Staff Sockets:** `Socket_Staff` on `Hand_R` + `Tip_FrostCrystal` at the crystalline tip of the staff.

---

## 2. All 13 Cryomancer Actions in `cryomancer-rig.blend`
Store all actions with `use_fake_user = True`:

1. **`idle`** — `6 frames`, `playback: "loop"`, `durationMs: [190, 155, 185, 155, 185, 155]`
   - Regal, composed frost-noble stance at `(32, 53)`: tall crystalline staff held upright in `Hand_R`, left hand gracefully poised at chest, calm upright posture with crisp cape flutter.
2. **`walk` (Poised Regal Winter Stride)** — `8 frames`, `playback: "loop"`, `durationMs: [76, 76, 76, 76, 76, 76, 76, 76]`
   - Upright, aristocratic 8-frame stride keeping shoulders level and staff angled smoothly beside the body, frost cape flowing cleanly behind. Smooth cyclic loop.
3. **`attack` & `ice-shard`** — `6 frames`, `playback: "once"`, `releaseIndex: 2`, `durationMs: [75, 80, 70, 80, 85, 90]`
   - Crisp **sharp forward crystal staff-flick at f3 (`index 2`)** launching razor ice shards with zero wasted motion.
4. **`frost-lance`** — `7 frames`, `playback: "once"`, `releaseIndex: 3`, `durationMs: [80, 90, 80, 70, 85, 90, 95]`
   - Draws staff back horizontally like a javelin/lance (f1–f2) → **drives staff straight forward in a piercing ice-lance thrust at f4 (`index 3`)**!
5. **`frozen-ground` & `glacial-burst`** — `7 frames`, `playback: "once"`, `durationMs: [80, 90, 85, 80, 85, 90, 95]`
   - Lifts frost staff high with both hands (f1–f2) → **slams the butt/crystal of the staff decisively down onto the ground at f3–f4** radiating a wave of permafrost!
6. **`ice-prison` & `cast`** — `7 frames`, `playback: "once"`, `durationMs: [80, 85, 90, 90, 85, 90, 90]`
   - Sweeps staff upward in a sharp geometric crystalline spiral while free hand snaps shut to encase the target in ice (f2–f5).
7. **`frozen-heart`** — `7 frames`, `playback: "once"`, `durationMs: [85, 90, 100, 100, 90, 90, 90]`
   - Crosses free hand over heart while raising frost staff gracefully in front, summoning an icy aura (f2–f5).
8. **`absolute-zero`** — `7 frames`, `playback: "once"`, `durationMs: [90, 100, 110, 90, 95, 95, 100]`
   - Majestic ultimate invocation: levitates slightly with both arms & frost staff thrown wide skyward (f1–f3) → **snaps staff violently down at f4–f5** freezing the entire battlefield!
9. **`frost-slide` (Graceful Ice-Skating Glide!)** — `8 frames`, `playback: "once"`, `durationMs: [65, 65, 65, 65, 65, 65, 70, 75]`
   - **Iconic Cryomancer mobility:** Drops into a sleek **one-knee-bent figure-skater / speed-skater ice glide** carving forward smoothly on an icy track, holding the staff angled diagonally behind for balance while the frost cape streams straight back!
10. **`death`** — `7 frames`, `playback: "hold-last"`, `durationMs: [80, 95, 100, 105, 110, 115, 0]`
    - Staggers coldly back (f1–f2) → drops onto one knee bracing on frost staff (f3–f4) → collapses onto ground inside `64×64` (f5–f7).

---

## 3. 3D Meshes for Default + All 8 Equippable Frost Staves (Option A)
Create swappable frost-staff collections parented to `Hand_R` (stepped `CONSTANT` toon shading):
- `Weapon_default` — Classic silver & cyan-ice crystal Cryomancer Staff (`cryomancer-equipment-*`).
- `Weapon_frostwood-staff` — Pale snow-dusted birch staff with small blue crystal tip.
- `Weapon_winter-rod` — Compact steel-and-ice winter focus rod.
- `Weapon_icicle-scepter` — Jagged downward-pointing icicle-crown scepter.
- `Weapon_glacial-scepter` — Heavy deep-blue glacial prism scepter.
- `Weapon_shard-of-permafrost` — Tall raw jagged shard of glowing permafrost crystal.
- `Weapon_snowveil` — Elegant curved silver crescent staff draped in pale snow-ribbons.
- `Weapon_winters-fang` — Razor curved ice-fang spear-staff.
- `Weapon_borealis-heart-of-eternal-winter` — Ornate aurora-teal, violet & glowing diamond-ice sovereign staff.

---

## 4. Export Spec into `assets/characters/cryomancer/source/blender/out/`
Save scripts & rig to `assets/characters/cryomancer/source/blender/` (`cryomancer.py`, `pack.py`, `cryomancer-rig.blend`) and export at **`64 × 64` per frame** (`(64 * framesPerDirection) × 256`) for all 13 actions:
1. `cryomancer-body-{action}-4dir.png` — body only, 1 px `#140d10` outline.
2. `cryomancer-equipment-{action}-4dir.png` — default frost staff with `Character_Body` set to **`Holdout`** (`holdout = True`).
3. `cryomancer-preview-{action}-4dir.png` — combined preview.
4. All 8 equippable staves: `weapons/{weaponId}/{action}-4dir.png` (with `Character_Body` holdout).
5. `{action}-poses.json` matching `animation-and-equipment.json` + `cryomancer-full-kit-preview.gif` (3× nearest-neighbor).
6. Verify exact dimensions `(64 * framesPerDirection) × 256` and zero border clipping.
