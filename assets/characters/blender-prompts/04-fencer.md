# GPT Astra 6.3 Prompt · Fencer (Sideways En-Garde Rapier Duelist)

Build the **full Fencer kit + all 6 equippable 3D rapiers** using our locked Blender-to-pixel-art pipeline (`ortho` 2:1 isometric camera, `BLENDER_EEVEE_NEXT`, `filter_size = 0.01`, `taa_render_samples = 1`, `CONSTANT` stepped toon shading, crisp 1 px `#140d10` outline, `Holdout` body occlusion for rapier overlays, and `se / sw / nw / ne` row order).

Channel a **classic aristocratic MMORPG Rapier Duelist (Fiora / Olympic fencing vibe)**: narrow sideways *en-garde* profile with offhand gracefully tucked behind the back, nimble fencing footwork, lightning linear lunges, crisp parry-ripostes, and a rapid-fire `thousandfold-thrust` barrage!

---

## 1. Visual Reference & Character Design
Inspect these local reference files first:
- `assets/characters/fencer/modular/fencer-body-idle-4dir.png` (silhouette, noble duelist doublet, shoulder capelet, feathered/noble hair, and scale inside `96×96`)
- `assets/characters/fencer/modular/animation-and-equipment.json` (exact `96×96` frame size, `groundAnchor = (48, 70)`, clip timings, and socket schema)
- `assets/characters/fencer/weapons/<id>/` (the 6 equippable rapier designs)

Match our existing Fencer closely:
- **Frame Size & Scale:** **`96 × 96` px** (`ortho_scale = 96`), `groundAnchor = (48, 70)`. Standing height ~39–41 px (plenty of horizontal room for deep fencing lunges and long rapier reach!).
- **Silhouette & Outfit:** Refined duelist coat/doublet, crisp collar/cravat, tall cuffed boots, and a **one-shoulder duelist capelet** (`Cape.01/.02` rigged with 2 bones so it snaps cleanly on lunges).
- **Rapier Sockets:** `Socket_RapierGrip` + `Tip_Rapier` on `Hand_R` (extended right sword arm; `Hand_L` stays gracefully counter-balanced behind the back/high rear!).

---

## 2. All 9 Fencer Actions in `fencer-rig.blend`
Store all 9 actions with `use_fake_user = True`, keeping every `once` clip's start/end stance aligned with `idle`:

1. **`idle`** — `6 frames`, `playback: "loop"`, `durationMs: [180, 150, 170, 150, 170, 150]`
   - **Classic Sideways En-Garde Stance** at `(48, 70)`: narrow sideways torso profile, right arm extended forward with rapier tip aimed straight ahead, left arm gracefully curved behind/above rear shoulder, subtle poised fencing bounce.
2. **`walk` (Nimble Fencing Advance-Step!)** — `8 frames`, `playback: "loop"`, `durationMs: [72, 72, 72, 72, 72, 72, 72, 72]`
   - Sleek, graceful 8-frame duelist stride keeping the **rapier angled forward-low at the ready** and the offhand counter-poised, crisp agile footwork with shoulder capelet flowing smoothly. Smooth cyclic loop.
3. **`attack` (Crisp Linear Rapier Thrust)** — `6 frames`, `playback: "once"`, `impactIndex: 2`, `durationMs: [65, 65, 60, 75, 80, 85]`
   - Slight elbow draw (f1–f2) → **lightning-straight linear thrust at f3 (`index 2`)** with front knee lunging smoothly → crisp blade snap-back to en-garde (f4–f6).
4. **`piercing-lunge` (Deep Full-Extension Duelist Lunge!)** — `9 frames`, `playback: "once"`, `impactIndex: 3`, `durationMs: [75, 80, 65, 65, 75, 80, 85, 90, 95]`
   - Coils low (f1–f2) → **explosive deep Olympic-fencing lunge peaking at f4 (`index 3`)**, rear leg stretched completely straight, rapier extended maximum horizontal reach forward, offhand flung straight back for balance → graceful push-back recovery (f5–f9).
5. **`riposte` (High Parry → Instant Counter-Thrust)** — `7 frames`, `playback: "once"`, `impactIndex: 3`, `durationMs: [65, 75, 60, 60, 80, 85, 90]`
   - Snaps rapier sharply upright/across to **deflect an incoming blow (f1–f2)** → pivots instantly into a **deadly counter-thrust at f4 (`index 3`)** → recovers to en-garde (f5–f7).
6. **`en-garde` (Aristocratic Duelist Salute & Guard)** — `6 frames`, `playback: "once"`, `durationMs: [80, 90, 100, 100, 90, 90]`
   - Raises rapier hilt smoothly to the chin in a **classic fencing salute (f1–f3)** → snaps blade cleanly down and forward into razor-sharp en-garde (f4–f6).
7. **`thousandfold-thrust` (Blinding Rapid-Fire Thrust Barrage!)** — `12 frames`, `playback: "once"`, `impactIndices: [2, 4, 6, 8, 10]`, `durationMs: [60, 55, 48, 48, 48, 48, 48, 48, 52, 55, 75, 90]`
   - Drops into low lunge coil (f1–f2) → **blistering rapid-fire alternating high/mid/low linear rapier thrusts across f3–f11** with shoulder snapping and capelet whipping → dramatic final thrust flourish & recovery (f12).
8. **`cast` (Noble Flourish)** — `6 frames`, `playback: "once"`, `durationMs: [80, 90, 95, 95, 85, 85]`
   - Traces a crisp figure-eight blade flourish in front of the body (f2–f4) → returns to en-garde (f5–f6).
9. **`death`** — `7 frames`, `playback: "hold-last"`, `durationMs: [75, 90, 100, 105, 110, 115, 0]`
   - Staggers gracefully back clutching chest (f1–f2) → drops to one knee leaning on rapier (f3–f4) → collapses onto ground inside `96×96` (f5–f7).

---

## 3. 3D Meshes for Default + All 6 Equippable Rapiers (Option A)
Create swappable rapier collections parented to `Hand_R` (stepped `CONSTANT` toon shading):
- `Weapon_default` — Classic silver steel rapier with swept cup-hilt (`fencer-hand-gear-*`).
- `Weapon_practice-foil` — Slender matte-steel fencing foil with blunted tip & bell guard.
- `Weapon_silvered-smallsword` — Polished silver court smallsword with ornate guard.
- `Weapon_duelists-swept-rapier` — Gold-and-steel swept-hilt duelist rapier.
- `Weapon_sunscar-estoc` — Warm bronze-gold thrusting estoc with radiant ridge.
- `Weapon_rimefrost-epee` — Crystalline ice-blue & frost-silver epee.
- `Weapon_thousandfold-starpoint` — Ornate royal-indigo & glowing starlight-gold master rapier.

---

## 4. Export Spec into `assets/characters/fencer/source/blender/out/`
Save scripts & rig to `assets/characters/fencer/source/blender/` (`fencer.py`, `pack.py`, `fencer-rig.blend`) and export at **`96 × 96` per frame** (`(96 * framesPerDirection) × 384`) for all 9 actions:
1. `fencer-body-{action}-4dir.png` — body only, 1 px `#140d10` outline.
2. `fencer-hand-gear-{action}-4dir.png` — default rapier with `Character_Body` set to **`Holdout`** (`holdout = True`).
3. `fencer-preview-{action}-4dir.png` — combined preview.
4. All 6 equippable rapiers: `weapons/{weaponId}/{action}-4dir.png` (with `Character_Body` holdout).
5. `{action}-poses.json` matching `animation-and-equipment.json` + `fencer-full-kit-preview.gif` (3× nearest-neighbor).
6. Verify exact dimensions `(96 * framesPerDirection) × 384` and zero border clipping.
