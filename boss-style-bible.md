# The Last Lantern — Boss Sprite Rework Pipeline & Style Bible

This document defines our repo-specific **Nano Banana + GPT 6.3 Astra (Blender MCP) + Antigravity** workflow for reworking and creating **boss sprite animations** in *The Last Lantern*.

> **Scope note:** This bible covers **boss body/weapon sprites and animations** (`idle`, `walk`, `attack`, `cast`, `death`, and optional raid clips like `hurt`, `attack-hook`, `phase-transition`). Separate **skill VFX overlays, AoE telegraphs, and projectiles** will be documented in a dedicated VFX style bible later.

---

## 1. End-to-End 3-Stage Pipeline

| Stage | Owner & Tool | Deliverable |
| :---: | :--- | :--- |
| **1. Concept & 4-View Turnaround** | **Nano Banana** *(primary)*<br>**GPT 6.3 Astra image gen** *(automatic fallback if Nano Banana has no quota)* | `assets/monsters/<boss-id>/source/turnaround.png` — clean 4-view orthographic turnaround (**Front, Side, Back, 3/4 Isometric**) on a flat neutral background. |
| **2. 3D Rig, Animation & Render** | **GPT 6.3 Astra (Blender MCP)** | `assets/monsters/<boss-id>/source/blender/` (`<boss-id>.py`, `pack.py`, `<boss-id>-rig.blend`) and `out/` (`<boss-id>-{action}-4dir.png`, `{action}-poses.json`, `<boss-id>-full-kit-preview.gif`). |
| **3. QA, Wiring & Verification** | **Antigravity** | Visual QA of `attack` + `cast` silhouettes & bounds → swap sheets into `assets/monsters/<boss-id>/` preserving exact `frameSize`, `groundAnchor`, and combat timings → verify with `vitest` + `npm run build`. |

---

## 2. Existing Boss Catalog (Preserve Exact Canvas & Anchors)

When reworking an existing boss, **preserve its `frameSize`, `groundAnchor`, and combat `impactIndex` / `releaseIndex` / `durationMs`** so hitboxes, raid phases, and skill cues never drift:

| Boss ID | Frame Size | Ground Anchor | Existing Clips |
| :--- | :---: | :---: | :--- |
| `two-headed-serpent` | `96×96` | `(48, 90)` | `idle`, `walk`, `attack`, `cast`, `death` |
| `hollow-regent` | `96×96` | `(48, 90)` | `idle`, `walk`, `attack`, `cast`, `death` |
| `kharok` | `96×96` | `(48, 90)` | `idle`, `walk`, `attack`, `cast`, `death` |
| `mycelion` | `144×144` | `(72, 135)` | `idle`, `walk`, `attack`, `cast`, `death` |
| `skarr` | `144×144` | `(72, 135)` | `idle`, `walk`, `attack`, `cast`, `death` |
| `vaelthorn` | `144×144` | `(72, 135)` | `idle`, `walk`, `attack`, `cast`, `death` |
| `abyssal-reaper` *(Vharok)* | `200×186` | `(100, 156)` | `idle`, `walk`, `hurt`, `attack`, `attack-hook`, `cast`, `phase-transition`, `death` |
| `ember-knight` | `224×224` | `(112, 170)` | `idle`, `walk`, `attack`, `death` |
| `ember-regent` | `256×176` | `(128, 136)` | `idle`, `walk`, `attack`, `hurt`, `death` |
| `dormegadon` | `304×224` | `(152, 151)` | `idle`, `walk`, `attack`, `hurt`, `death` |

---

## 3. Locked Boss Visual & Blender Technical Standard

Bosses must blend seamlessly alongside our 19 Blender-rendered playable heroes (`character-style-bible.md`) while feeling **2×–4× more imposing and detailed**:

- **Camera & Projection:**
  - `ORTHO` camera, `ortho_scale = frameWidth` (exact 1× world-pixel match to `frameSize`), pitched at `rot('X', 60)`.
  - Exact 4-row order (`rowOrder`):
    - Row 0: `se` (`rot('Z', -45)`)
    - Row 1: `sw` (`rot('Z', 45)`)
    - Row 2: `nw` (`rot('Z', 135)`)
    - Row 3: `ne` (`rot('Z', -135)`)
- **Crisp 1× Pixel-Art Render Settings (Blender 4.5+):**
  - `BLENDER_EEVEE_NEXT`, `filter_size = 0.01`, `taa_render_samples = 1`, `dither_intensity = 0`, `use_motion_blur = False`, `view_transform = 'Standard'`, `film_transparent = True`, PNG RGBA.
  - Camera-parented directional `SUN` light (`energy ~3.4`, `use_shadow = False`) so lighting stays consistent across all 4 directions.
- **Boss-Tier Shading Upgrade (4-Band Cel + Emissives):**
  - Use **4-band `CONSTANT` stepped toon shading** (`deep shadow → mid shadow → base → crisp specular/rim highlight`) instead of 3 bands so large `96×96`–`304×224` boss silhouettes have rich depth and never look flat.
  - Use **unlit `Emission` materials** for glowing eyes, chest cores, runes, magma cracks, frost crystals, or spectral energy so boss focal points pop clearly in dark crypts and overworld maps.
- **Outline & Packing (`pack.py`):**
  - Binary alpha threshold (`a >= 128 ? 255 : 0`), crisp **1 px `#140d10` silhouette outline** (`ImageFilter.MaxFilter(3)`), strict bounds assertion (`min(l, t, W - r, H - b) > 0`), and 2×/3× nearest-neighbor 2×2 preview GIFs.

---

## 4. Accurate Boss Animation Standards (`attack` & `cast`)

Every reworked boss follows the **Standard 5-Clip Baseline** (`idle`, `walk`, `attack`, `cast`, `death`) — plus optional raid clips (`hurt`, `attack-hook`, `phase-transition`) only when that boss's manifest defines them.

### 4.1 `idle` (6–8 frames, `loop`)
- Heavy, commanding boss presence anchored cleanly at `groundAnchor`.
- Slow, weighted breathing, menacing idle weapon/claw/tail/wing sway, and 2–3 bone secondary motion on cloaks, chains, tendrils, or flames.
- **QA rule:** Glowing eyes/face/visor must be **100% unobstructed** in `SE` and `SW`.

### 4.2 `walk` (8 frames, `loop`)
- Smooth 8-frame cyclic locomotion matched to the boss's anatomy (heavy armored stomp, shambling fungal lumber, serpentine slither, or eerie wraith hover-glide).
- Zero stop-motion stutter; frame 8 wraps seamlessly into frame 1 with 1-frame-delayed secondary motion.

### 4.3 `attack` (Accurate Melee / Strike Animation aligned to `impactIndex`)
Must match the boss's exact `impactIndex` (and `framesPerDirection` / `durationMs` if preserving existing combat timings):
1. **Heavy Anticipation Windup (`0 .. impactIndex - 1`):** Big, readable coiled silhouette — pulling weapon/claws/jaws far back with clear weight transfer so players feel the incoming blow.
2. **Explosive Outward Contact (`impactIndex`):** Full forward extension slicing/crushing **OUTWARD toward the target** (blades, claws, hammers, and fangs must ALWAYS face the enemy — never curling inward toward the boss's own chest!).
3. **Weighted Follow-Through & Recovery (`impactIndex + 1 .. end`):** Momentum carries through the arc before hefting back to `idle` stance.

### 4.4 `cast` (Accurate Skill-Casting Animation aligned to `releaseIndex`)
**Critical rule:** `cast` must have a **completely different silhouette from `attack`** so players immediately recognize "the boss is casting a skill!" even before any skill VFX spawn:
1. **Unmistakable Telegraph Pose (`0 .. releaseIndex - 1`):** Boss raises weapon/staff/claws high skyward, throws arms wide open, rears up towering, or plants weapon firmly into the earth while **emissive eyes/cores/runes flare brighter** (subtle scale/material pulse).
2. **Skill Release Peak (`releaseIndex`):** Decisive snap, slam, roar, or forward channel push that fires the skill cleanly on the exact simulation cue frame.
3. **Controlled Settle (`releaseIndex + 1 .. end`):** Smooth return to `idle` alignment.

### 4.5 `death` (6–8 frames, `hold-last`)
- Dramatic boss stagger → knee-drop or core-shatter recoil → heavy final collapse resting cleanly inside the frame bounds (`durationMs` last frame = `0`).

### 4.6 Optional Raid-Boss Clips (Only When Defined in Manifest)
- **`hurt`:** Crisp 2–6f flinch/recoil without leaving `groundAnchor`.
- **`attack-hook`:** Extended forward reach-and-yank silhouette aligned to hook cue.
- **`phase-transition`:** Dramatic 8f power-up roar, armor/aura flare, or posture shift signaling Phase 2.

---

## 5. Stage 1 Prompt Template · 4-View Turnaround (Nano Banana / GPT 6.3 Astra Fallback)

> **Quota Fallback Rule:** Try **Nano Banana** first (`image-generator` / Blender MCP `generate_image`). If Nano Banana returns a quota or availability error, immediately send this exact same prompt to **GPT 6.3 Astra** image generation and save the result to `assets/monsters/[BOSS_ID]/source/turnaround.png`.

```markdown
Create a clean 4-view orthographic character turnaround sheet for a dark-fantasy isometric RPG boss named **[BOSS_NAME]** (*The Last Lantern*).

### Layout (Strict 4-View Sheet)
Arrange 4 crisp full-body views side-by-side on a flat, solid light-neutral background (`#e8e2d8`) with zero text, zero UI, and zero ground clutter:
1. **Front View** (orthographic, facing straight forward)
2. **Right Side View** (orthographic profile)
3. **Back View** (orthographic, showing back armor/cloak/spines/tail)
4. **3/4 Isometric Hero View (`SE`)** (matching a 2:1 isometric RPG camera angle)

### Boss Design — [BOSS_NAME]
- **Archetype & Silhouette:** [E.G., TOWERING MOSS-COVERED FUNGAL TITAN / ABYSSAL GREATSCYTHE WRAITH / TWO-HEADED STEPPE SERPENT].
- **Proportions:** Imposing, chunky dark-fantasy RPG boss silhouette that stays readable when rendered down to `[W]×[H]` pixel art (bold shapes, clear limb separation, no tiny noisy micro-clutter).
- **Key Features & Palette:** [LIST PRIMARY ARMOR/HIDE COLORS, SECONDARY ACCENTS, AND GLOWING EMISSIVE EYES/CORE/RUNES].
- **Weapon / Appendages:** [DESCRIBE PRIMARY WEAPON OR CLAWS/FANGS CLEARLY].
- **Art Style:** Crisp cel-shaded dark-fantasy concept art with bold dark contours, clear 4-tone shading blocks, and consistent proportions across all 4 views.
```

---

## 6. Stage 2 Prompt Template · Blender MCP Boss Animation (GPT 6.3 Astra)

```markdown
We are reworking the boss **[BOSS_NAME]** (`assets/monsters/[BOSS_ID]/`) using our locked **Boss Style Bible** (`boss-style-bible.md`).

### 1. Visual Reference & Exact Engine Specs
First inspect these local files:
- `assets/monsters/[BOSS_ID]/source/turnaround.png` (our approved 4-view turnaround — match its silhouette, anatomy, colors, and glowing emissives accurately!)
- `assets/monsters/[BOSS_ID]/[MANIFEST_JSON]` (exact existing `frameSize`, `groundAnchor`, `rowOrder`, clip list, and combat timings)

**Preserve exact engine dimensions:**
- `frameSize`: **`[W] × [H]` px** (`ortho_scale = [W]` width / `[H]` height)
- `groundAnchor`: **`([AX], [AY])`**
- `rowOrder`: **`se`, `sw`, `nw`, `ne`** (`rot('X', 60)`, `rot('Z', -45 / 45 / 135 / -135)`)

### 2. Blender Rendering & Boss Shading Standard
- `BLENDER_EEVEE_NEXT`, `filter_size = 0.01`, `taa_render_samples = 1`, `dither_intensity = 0`, `use_motion_blur = False`, `view_transform = 'Standard'`, `film_transparent = True`.
- **4-Band `CONSTANT` Stepped Toon Shading** on all armor/hide/bone/cloth materials + **unlit `Emission`** on glowing eyes, cores, runes, or elemental veins.
- Camera-parented `SUN` light (`energy = 3.4`, `use_shadow = False`).
- Crisp **1 px `#140d10` silhouette outline** in `pack.py` with binary alpha (`>= 128`) and strict zero-clipping bounds assertion.

### 3. Boss Rig & Actions in `[BOSS_ID]-rig.blend` (`use_fake_user = True` on all)
Build a clean, reusable boss armature with 2–3 bone secondary-motion chains for capes/tendrils/tails/flames and animate all required clips:

1. **`idle`** (`[F] frames`, `loop`, `durationMs: [...]`) — Commanding boss stance at `([AX], [AY])`, heavy breathing, secondary motion sway, eyes/face 100% unobstructed in `SE`/`SW`.
2. **`walk`** (`8 frames`, `loop`, `durationMs: [...]`) — Smooth 8-frame cyclic boss locomotion matched to anatomy, zero stop-motion wobble.
3. **`attack`** (`[F] frames`, `once`, `impactIndex: [I]`, `durationMs: [...]`) — Heavy anticipation windup (`0..[I-1]`) → **explosive outward strike at `impactIndex = [I]`** with weapon/claws clearly aimed OUTWARD at the enemy → weighted follow-through & recovery.
4. **`cast`** (`[F] frames`, `once`, `releaseIndex: [R]`, `durationMs: [...]`) — **Unmistakable skill-telegraph pose** (completely distinct silhouette from `attack`!): towering/skyward/ground-plant charge (`0..[R-1]`) with glowing core/eyes flaring → decisive skill-release snap at `releaseIndex = [R]` → controlled settle. *(Body/weapon animation only — no baked skill VFX.)*
5. **`death`** (`[F] frames`, `hold-last`, `durationMs: [...]`) — Dramatic stagger & collapse cleanly inside `[W]×[H]`.
6. **[OPTIONAL RAID CLIPS IF IN MANIFEST: `hurt`, `attack-hook`, `phase-transition`]** — [DESCRIBE EACH].

### 4. Export & Self-Verification
Save `[BOSS_ID].py`, `pack.py`, and `[BOSS_ID]-rig.blend` to `assets/monsters/[BOSS_ID]/source/blender/`, and export to `assets/monsters/[BOSS_ID]/source/blender/out/`:
- `[BOSS_ID]-{action}-4dir.png` (exact dimensions `([W] * framesPerDirection) × ([H] * 4)`)
- `{action}-poses.json` (metadata + optional cast/weapon anchor sockets)
- `[BOSS_ID]-full-kit-preview.gif` (2×/3× nearest-neighbor 2×2 4-dir grid cycling `idle → walk → attack → cast → death`)
- Verify zero border clipping across all 4 rows, clear `SE`/`SW` face readability, outward enemy-facing `attack`, and unmistakable `cast` telegraph silhouette.
```

---

## 7. Stage 3 Wiring & Verification Checklist (Antigravity)

1. Visually inspect `[BOSS_ID]-idle-4dir.png`, `[BOSS_ID]-walk-4dir.png`, `[BOSS_ID]-attack-4dir.png`, and `[BOSS_ID]-cast-4dir.png` in `source/blender/out/`.
2. Copy all `[BOSS_ID]-{action}-4dir.png` sheets into `assets/monsters/[BOSS_ID]/`.
3. Update the boss's manifest JSON only for upgraded loop frame counts (`idle`/`walk`) while **preserving exact `frameSize`, `groundAnchor`, `impactIndex`, `releaseIndex`, and combat `durationMs`** (so existing boss raid / encounter tests stay green).
4. Verify with:
   ```powershell
   npx vitest run src/sim/bossRaid.test.ts src/sim/abyssalReaper.test.ts src/game/ActorView.test.ts --exclude ".wrangler/**"
   npm run build
   ```
