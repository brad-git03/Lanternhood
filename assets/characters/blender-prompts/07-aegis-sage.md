# GPT Astra 6.3 Prompt · Aegis Sage (Floating Grimoire & Geometric Rune-Weaving)

Build the **full Aegis Sage kit + all 6 equippable 3D grimoires** using our locked Blender-to-pixel-art pipeline (`ortho` 2:1 isometric camera, `BLENDER_EEVEE_NEXT`, `filter_size = 0.01`, `taa_render_samples = 1`, `CONSTANT` stepped toon shading, crisp 1 px `#140d10` outline, `Holdout` body occlusion for grimoire overlays, and `se / sw / nw / ne` row order).

Channel a **scholarly Arcane Battle-Sage**: cradles/levitates an **open glowing grimoire** at the left hand while tracing crisp **geometric arcane rune gestures** with the right hand across `cast-windup → hovering cast-hold → palm-push cast-release`!

---

## 1. Visual Reference & Character Design
Inspect these local reference files first:
- `assets/characters/aegis-sage/modular/aegis-sage-body-idle-4dir.png` (silhouette, sage robes, shoulder mantle, hood/hair, and scale inside `64×64`)
- `assets/characters/aegis-sage/modular/animation-and-equipment.json` (exact `64×64` frame size, `groundAnchor = (32, 51)`, clip timings, and socket schema)
- `assets/characters/aegis-sage/weapons/<id>/` (the 6 equippable grimoire designs)

Match our existing Aegis Sage closely:
- **Frame Size & Scale:** **`64 × 64` px** (`ortho_scale = 64`), `groundAnchor = (32, 51)`. Standing height ~39–41 px.
- **Silhouette & Outfit:** Layered arcane sage mantle & robed coat with geometric gold/cyan rune trim, rigged coat-tails/scarf for crisp magical wind follow-through.
- **Grimoire Rig:** Dedicated `Bone_Grimoire` (can cradle in `Hand_L` during `idle`/`walk` and **levitate open in front of the chest** during `cast-windup`, `cast-hold`, and `cast-release`!) + `Socket_SpellOrigin` centered above the open pages.

---

## 2. All 7 Aegis Sage Actions in `aegis-sage-rig.blend`
Store all 7 actions with `use_fake_user = True`, keeping every `once` clip's start/end stance aligned with `idle`:

1. **`idle`** — `6 frames`, `playback: "loop"`, `durationMs: [180, 150, 175, 150, 175, 150]`
   - Poised sage stance at `(32, 51)`: open grimoire cradled/lightly bobbing over `Hand_L`, `Hand_R` poised gracefully to turn a page or trace a ward, calm scholarly breathing.
2. **`walk` (Poised Battle-Sage Stride)** — `8 frames`, `playback: "loop"`, `durationMs: [76, 76, 76, 76, 76, 76, 76, 76]`
   - Brisk, composed 8-frame sage stride cradling the grimoire steady in `Hand_L` while `Hand_R` balances naturally and robe hems trail smoothly. Smooth cyclic loop.
3. **`attack` (Crisp Rune-Snap Bolt)** — `6 frames`, `playback: "once"`, `releaseIndex: 2`, `durationMs: [75, 80, 70, 80, 85, 90]`
   - Flicks grimoire open forward (f1–f2) → **sharp two-finger rune-snap push forward with `Hand_R` at f3 (`index 2`)** releasing an arcane bolt straight off the pages → poised settle (f4–f6).
4. **`cast-windup` (Levitate Grimoire & Trace Seal)** — `5 frames`, `playback: "once"`, `durationMs: [80, 85, 85, 80, 80]`
   - Steps wide and **lifts the open grimoire floating in front of the chest** while both hands begin tracing an arcane geometric circle around it (f1–f5, ending smoothly into `cast-hold`!).
5. **`cast-hold` (Hovering Channel Loop)** — `4 frames`, `playback: "loop"`, `durationMs: [110, 110, 110, 110]`
   - Continuous channeling loop: **open grimoire hovers gently up & down in front of the Sage** while both hands orbit/frame the pages in steady arcane concentration and robes billow softly.
6. **`cast-release` (Explosive Twin-Palm Barrier/Blast Release!)** — `7 frames`, `playback: "once"`, `releaseIndex: 2`, `durationMs: [70, 75, 85, 90, 85, 90, 95]`
   - Pulls hands tightly inward toward the hovering grimoire (f1–f2) → **snaps both palms wide/forward at f3 (`index 2`)** unleashing the full ward/spell as robes flare back → smoothly catches the grimoire back into `Hand_L` (f4–f7).
7. **`death`** — `7 frames`, `playback: "hold-last"`, `durationMs: [75, 90, 100, 105, 110, 115, 0]`
   - Staggers back as grimoire slips from grasp (f1–f3) → collapses onto ground inside `64×64` with grimoire lying open beside the Sage (f4–f7).

---

## 3. 3D Meshes for Default + All 6 Equippable Grimoires (Option A)
Create swappable open-book grimoire collections parented to `Bone_Grimoire` (stepped `CONSTANT` toon shading):
- `Weapon_default` — Classic Leather & Gold-Clasped Arcane Grimoire (`aegis-sage-grimoire-*`).
- `Weapon_vellum-grimoire` — Aged cream vellum tome with brown leather spine.
- `Weapon_copperbound-grimoire` — Warm copper-plated heavy binding with glowing amber pages.
- `Weapon_runeward-grimoire` — Deep sapphire-blue cover etched with glowing cyan ward-runes.
- `Weapon_sanctum-grimoire` — Ivory-white & radiant gold cathedral grimoire.
- `Weapon_aetherbound-grimoire` — Crystalline lavender/cyan floating aether-crystal tome.
- `Weapon_eternal-aegis-grimoire` — Ornate royal gold & glowing emerald-aegis master codex.

---

## 4. Export Spec into `assets/characters/aegis-sage/source/blender/out/`
Save scripts & rig to `assets/characters/aegis-sage/source/blender/` (`aegis_sage.py`, `pack.py`, `aegis-sage-rig.blend`) and export at **`64 × 64` per frame** (`(64 * framesPerDirection) × 256`) for all 7 actions:
1. `aegis-sage-body-{action}-4dir.png` — body only, 1 px `#140d10` outline.
2. `aegis-sage-grimoire-{action}-4dir.png` — default grimoire with `Character_Body` set to **`Holdout`** (`holdout = True`).
3. `aegis-sage-preview-{action}-4dir.png` — combined preview.
4. All 6 equippable grimoires: `weapons/{weaponId}/{action}-4dir.png` (with `Character_Body` holdout).
5. `{action}-poses.json` matching `animation-and-equipment.json` + `aegis-sage-full-kit-preview.gif` (3× nearest-neighbor).
6. Verify exact dimensions `(64 * framesPerDirection) × 256` and zero border clipping.
