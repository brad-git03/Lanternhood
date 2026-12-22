# GPT Astra 6.3 Prompt · Druid (Organic Nature-Walker & Floating Petal-Drift)

Build the **full Druid kit + all 8 equippable 3D living-wood staves** using our locked Blender-to-pixel-art pipeline (`ortho` 2:1 isometric camera, `BLENDER_EEVEE_NEXT`, `filter_size = 0.01`, `taa_render_samples = 1`, `CONSTANT` stepped toon shading, crisp 1 px `#140d10` outline, `Holdout` body occlusion for staff overlays, and `se / sw / nw / ne` row order).

Channel a **warm, organic MMORPG Nature-Druid**: earthy rhythmic forest-walker stride, grounding **staff-plant earth taps** (`entangling-roots` / `garden-of-eden`), joyous **open-arm canopy bloom lifts** (`rejuvenation` / `bloom`), and a breezy **floating leaf-twirl dash on `petal-drift`** — warm and organic, totally distinct from Cryomancer's rigid regal frost!

---

## 1. Visual Reference & Character Design
Inspect these local reference files first:
- `assets/characters/druid/modular/druid-body-idle-4dir.png` (silhouette, forest-green & earthy-brown druid robes, leaf/antler crown or hood, and scale inside `64×64`)
- `assets/characters/druid/modular/animation-and-equipment.json` (exact `64×64` frame size, `groundAnchor = (32, 53)`, clip timings, and socket schema)
- `assets/characters/druid/weapons/<id>/` (the 8 equippable living-wood staff designs)

Match our existing Druid closely:
- **Frame Size & Scale:** **`64 × 64` px** (`ortho_scale = 64`), `groundAnchor = (32, 53)`. Standing height ~39–41 px.
- **Silhouette & Outfit:** Layered **moss-green, emerald & warm-bark brown druid robes** accented with tiny gold/blossom leaf motifs, organic leaf-mantle/cape (`LeafCape_L`, `LeafCape_R` rigged for soft breezy sway).
- **Staff Sockets:** `Socket_Staff` on `Hand_R` + `Tip_Bloom` at the living blossom/branch crown of the staff.

---

## 2. All 13 Druid Actions in `druid-rig.blend`
Store all actions with `use_fake_user = True`:

1. **`idle`** — `6 frames`, `playback: "loop"`, `durationMs: [195, 160, 190, 160, 190, 160]`
   - Grounded, peaceful forest-keeper stance at `(32, 53)`: gnarled oak staff planted lightly beside the right foot, gentle earthy breathing, soft breeze rustling the leaf mantle.
2. **`walk` (Rhythmic Forest-Walker Stride)** — `8 frames`, `playback: "loop"`, `durationMs: [78, 78, 78, 78, 78, 78, 78, 78]`
   - Warm, natural 8-frame woodland hiking stride using the living-wood staff lightly as a walking staff (gentle tap-and-lift cadence), leaf mantle bobbing softly behind. Smooth cyclic loop.
3. **`attack` & `nature-bolt`** — `6 frames`, `playback: "once"`, `releaseIndex: 2`, `durationMs: [75, 80, 70, 80, 85, 90]`
   - Sweeps living staff gracefully forward in an organic **arcing nature-whip at f3 (`index 2`)** releasing a glowing emerald bolt from the blossom tip.
4. **`entangling-roots`** — `7 frames`, `playback: "once"`, `durationMs: [80, 90, 85, 80, 85, 90, 95]`
   - Lifts gnarled staff slightly & **plants the staff firmly down into the soil at f3–f4** while sweeping the free hand low across the earth to summon grasping roots!
5. **`rejuvenation`, `bloom`, & `natures-blessing`** — `7 frames`, `playback: "once"`, `durationMs: [85, 90, 100, 100, 90, 90, 90]`
   - Warm, nurturing **open-arm canopy lift**: raises both the blossom staff and free hand gracefully skyward like opening petals to the sun (f2–f5) → gentle serene settle (f6–f7).
6. **`barkskin` & `cast`** — `7 frames`, `playback: "once"`, `durationMs: [80, 90, 95, 95, 90, 90, 90]`
   - Plants boots sturdy like tree roots, crosses staff & free forearm briefly in front of chest (f2–f4) hardening into living bark → relaxes (f5–f7).
7. **`garden-of-eden`** — `7 frames`, `playback: "once"`, `durationMs: [90, 100, 110, 95, 95, 95, 100]`
   - Grand sanctuary bloom: plants staff deep into the earth with both hands (f1–f3) → throws arms wide open skyward (f4–f5) as the leaf-mantle billows outward in a lush breeze → serene bow (f6–f7).
8. **`petal-drift` (Breezy Floating Leaf-Dash!)** — `8 frames`, `playback: "once"`, `durationMs: [65, 65, 65, 65, 65, 65, 70, 75]`
   - **Iconic Druid mobility:** Light, airy **midair swirling breeze-glide** — lifts off toes into a graceful floating half-twirl carried by the wind, staff tucked lightly across the body and leaf-cape fluttering like drifting petals!
9. **`death`** — `7 frames`, `playback: "hold-last"`, `durationMs: [80, 95, 100, 105, 110, 115, 0]`
   - Sinks softly onto knees leaning on the oak staff (f1–f3) → curls gently onto the ground inside `64×64` with leaf-mantle draped over (f4–f7).

---

## 3. 3D Meshes for Default + All 8 Equippable Living-Wood Staves (Option A)
Create swappable living-staff collections parented to `Hand_R` (stepped `CONSTANT` toon shading):
- `Weapon_default` — Classic Gnarled Forest Oak & Emerald Leaf Staff (`druid-equipment-*`).
- `Weapon_herbalists-rod` — Simple curved hazel-wood rod tied with dried herbs.
- `Weapon_vinewood-branch` — Twisted living vine-wrapped branch staff.
- `Weapon_willow-staff` — Graceful weeping-willow pale-wood staff with drooping green fronds.
- `Weapon_sylvan-whisper` — Slender silver-bark & glowing lime-leaf crescent staff.
- `Weapon_verdant-blossom` — Lush dark-oak staff crowned with bright pink-and-gold blooming flowers.
- `Weapon_ancient-oak` — Heavy mossy ancient-oak root-crook staff with glowing amber sap.
- `Weapon_heart-of-yggdrasil` — Majestic braided world-tree staff cradling a glowing emerald heart-crystal.
- `Weapon_everbloom-root-of-creation` — Radiant golden-bark & multi-blossom luminous sovereign nature staff.

---

## 4. Export Spec into `assets/characters/druid/source/blender/out/`
Save scripts & rig to `assets/characters/druid/source/blender/` (`druid.py`, `pack.py`, `druid-rig.blend`) and export at **`64 × 64` per frame** (`(64 * framesPerDirection) × 256`) for all 13 actions:
1. `druid-body-{action}-4dir.png` — body only, 1 px `#140d10` outline.
2. `druid-equipment-{action}-4dir.png` — default living staff with `Character_Body` set to **`Holdout`** (`holdout = True`).
3. `druid-preview-{action}-4dir.png` — combined preview.
4. All 8 equippable staves: `weapons/{weaponId}/{action}-4dir.png` (with `Character_Body` holdout).
5. `{action}-poses.json` matching `animation-and-equipment.json` + `druid-full-kit-preview.gif` (3× nearest-neighbor).
6. Verify exact dimensions `(64 * framesPerDirection) × 256` and zero border clipping.
