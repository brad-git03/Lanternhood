# GPT Astra 6.3 Prompt · Crusader (Heavy Shield-Forward Paladin)

Build the **full Crusader kit + all 5 equippable 3D mace & tower-shield sets** using our locked Blender-to-pixel-art pipeline (`ortho` 2:1 isometric camera, `BLENDER_EEVEE_NEXT`, `filter_size = 0.01`, `taa_render_samples = 1`, `CONSTANT` stepped toon shading, crisp 1 px `#140d10` outline, `Holdout` body occlusion for weapon/shield overlays, and `se / sw / nw / ne` row order).

Channel a **heavy armored MMORPG Paladin / RO Crusader**: tower shield locked forward like a mobile fortress, weighty iron-boot march, crushing overhead mace-smashes, skyward holy hammer drops, and shield-bash roars — clearly heavier and more fortified than the Lantern Warden!

---

## 1. Visual Reference & Character Design
Inspect these local reference files first:
- `assets/characters/crusader/modular/crusader-body-idle-4dir.png` (silhouette, heavy plate armor, surcoat/tabard, helmet, scale inside `64×56`)
- `assets/characters/crusader/modular/animation-and-equipment.json` (exact `64×56` frame size, `groundAnchor = (32, 49)`, clip timings, and socket schema)
- `assets/characters/crusader/weapons/<id>/` (the 5 equippable mace + shield sets)

Match our existing Crusader closely:
- **Frame Size & Scale:** **`64 × 56` px** (`ortho_scale = 64` width / `56` height), `groundAnchor = (32, 49)`. Standing height ~39–41 px (stockier, broader shoulders than Warden/Rogue).
- **Silhouette & Armor:** Heavy silver/steel & gold-trimmed paladin plate armor, tabard/surcoat hanging cleanly between armored greaves, rigged rear tabard/cape tail (`Cape.01/.02`) for weighted follow-through.
- **Dual Independent Weapon Sockets:**
  - `Socket_Mace` + `Tip_Mace` on `Hand_R` (main-hand mace/flail/warhammer)
  - `Socket_Shield` on `Hand_L` (off-hand kite/tower shield held defensively forward!)

---

## 2. All 7 Crusader Actions in `crusader-rig.blend`
Store all 7 actions with `use_fake_user = True`, keeping every `once` clip's start/end stance aligned with `idle`:

1. **`idle`** — `6 frames`, `playback: "loop"`, `durationMs: [180, 140, 170, 140, 170, 140]`
   - Immovable fortress stance at `(32, 49)`: tower shield braced forward-left covering the chest, mace held heavy at the right side, slow weighted armored breathing.
2. **`walk` (Heavy Shield-Forward Paladin March!)** — `8 frames`, `playback: "loop"`, `durationMs: [80, 80, 80, 80, 80, 80, 80, 80]`
   - Deliberate, weighty 8-frame armored march keeping the **tower shield locked forward** while boots stomp solidly and the mace swings heavily at the right hip with 1-frame-delayed tabard/cape sway. Smooth cyclic loop.
3. **`attack` (Heavy Mace Overhead/Diagonal Bash)** — `8 frames`, `playback: "once"`, `impactIndex: 3`, `durationMs: [80, 90, 70, 65, 85, 85, 90, 95]`
   - Plants shield firm (f1–f2) → heaves mace high & cracks down in a **crushing diagonal mace-smash at f4 (`index 3`)** → heavy follow-through & recovery (f5–f8).
4. **`judgement-smite` (Holy Skyward Mace-Crash)** — `8 frames`, `playback: "once"`, `impactIndex: 4`, `durationMs: [90, 110, 120, 70, 80, 95, 95, 100]`
   - Raises mace straight skyward in a holy invocation (f1–f3, dramatic hold on f3) → **explosive downward judgement slam at f5 (`index 4`)** leaning heavy behind the shield → grounded recoil & rise (f6–f8).
5. **`enrage-call` (Shield-Bash Taunt Roar)** — `7 frames`, `playback: "once"`, `durationMs: [80, 90, 95, 110, 95, 90, 90]`
   - Slams mace sharply against the front of the tower shield twice / raises shield & mace wide in a **defiant paladin war-cry across f3–f5** → settles back into fortress guard (f6–f7).
6. **`bastion-of-faith` (Fortress Shield-Lock)** — `6 frames`, `playback: "once"`, `durationMs: [80, 95, 160, 120, 95, 90]`
   - Drops into a **low immovable knee-braced wall stance**, slamming the tower shield firmly forward into the ground (f2–f4) with mace tucked safely behind → rises back to guard (f5–f6).
7. **`death`** — `7 frames`, `playback: "hold-last"`, `durationMs: [80, 95, 105, 110, 115, 120, 0]`
   - Heavy stagger behind shield (f1–f2) → drops to one knee (f3–f4) → topples heavily onto ground inside `64×56` with shield & mace resting beside body (f5–f7).

---

## 3. 3D Meshes for Default + All 5 Equippable Mace & Shield Sets (Option A)
Create **independent `Main` (mace on `Hand_R`) and `Off` (shield on `Hand_L`)** collections for:
- `Weapon_default` — Classic Steel Paladin Mace + Heater/Tower Shield (`crusader-hand-mace-*` & `crusader-hand-shield-*`).
- `Weapon_dawnbreaker-mace-aegis` — Radiant golden-sun flanged mace + Dawnbreaker sunburst aegis shield.
- `Weapon_iron-kite-flail` — Dark-iron spiked morningstar flail + iron kite shield.
- `Weapon_permafrost-morning-star-bulwark` — Frosted ice-blue spiked morning star + crystalline frost bulwark shield.
- `Weapon_sanctified-tower-shield-mace` — Ornate ivory-gold holy mace + massive tall cathedral tower shield.
- `Weapon_sunlit-bastion-warhammer` — Heavy bronze-gold warhammer + sunlit bastion shield.

---

## 4. Export Spec into `assets/characters/crusader/source/blender/out/`
Save scripts & rig to `assets/characters/crusader/source/blender/` (`crusader.py`, `pack.py`, `crusader-rig.blend`) and export at **`64 × 56` per frame** (`(64 * framesPerDirection) × 224`) for all 7 actions:
1. `crusader-body-{action}-4dir.png` — body only, 1 px `#140d10` outline.
2. `crusader-hand-mace-{action}-4dir.png` & `crusader-hand-shield-{action}-4dir.png` — default mace & shield rendered separately with `Character_Body` set to **`Holdout`** (`holdout = True`).
3. `crusader-preview-{action}-4dir.png` — combined preview.
4. All 5 equippable sets: `weapons/{weaponId}/crusader-hand-mace-{action}-4dir.png` AND `weapons/{weaponId}/crusader-hand-shield-{action}-4dir.png` (both with `Character_Body` holdout).
5. `{action}-poses.json` matching `animation-and-equipment.json` clip metadata & sockets + `crusader-full-kit-preview.gif` (3× nearest-neighbor).
6. Verify exact dimensions `(64 * framesPerDirection) × 224` and zero border clipping.
