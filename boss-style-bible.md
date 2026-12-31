# The Last Lantern — Boss Sprite Pipeline & Style Bible (v2 · Anti-Slop Standard)

This document defines our repo-specific **Nano Banana + Blender MCP + Antigravity** workflow for creating and reworking **boss body/weapon sprites and animations** in *The Last Lantern*.

> **Scope boundary:** This bible covers **boss body/weapon sprites and animations only** (`idle`, `walk`, `attack`, `cast`, `death`, plus optional raid clips `hurt`, `attack-hook`, `phase-transition`). Separate **skill VFX overlays, AoE telegraphs, and projectiles** are strictly kept out of the body sheets and documented separately.

---

## 0. Pipeline Mode Gate (Ask User First)

Before starting any boss creation or rework, **Antigravity MUST ask the user which execution mode to use**:

| Mode | Availability | Workflow |
| :--- | :--- | :--- |
| **Mode A · Nano Banana + Blender MCP + Antigravity** *(Current Default)* | **Available now** | Antigravity generates the 4-view concept turnaround via **Nano Banana**, pauses for user review & tweaks, and—once approved—builds the 3D rig, animations, and pixel-art sheets directly via **Blender MCP**, then runs QA & engine wiring. |
| **Mode B · Nano Banana + GPT 6.3 Astra (Blender MCP) + Antigravity** | *Optional (when Astra 6.3 quota returns)* | Same Stage 1 Nano Banana turnaround + user review gate, then hands off Stage 2 to **GPT 6.3 Astra** via the Stage 2 prompt template, followed by Antigravity Stage 3 QA & wiring. |

---

## 1. End-to-End 3-Stage Pipeline (With Mandatory Approval Gates)

| Stage | Owner & Tool | Deliverable & Mandatory Gate |
| :---: | :--- | :--- |
| **Stage 1 · Concept & 4-View Turnaround** | **Nano Banana** (`image-generator` / Blender MCP `generate_image`) | `assets/monsters/<boss-id>/source/turnaround.png` — crisp 4-view orthographic turnaround (**Front, Right Side, Back, 3/4 Isometric `SE`**) on `#e8e2d8`.<br>**⛔ GATE 1 (Mandatory):** Present `turnaround.png` to the user and explicitly ask: *"Do you want any tweaks to the face, limbs, silhouette, or colors — or should we proceed to Blender MCP 3D rigging & animation?"* Do **not** start Stage 2 until approved. |
| **Stage 2 · 3D Rig, Anti-Slop Shading, Animation & Render** | **Mode A:** Antigravity via **Blender MCP**<br>**Mode B:** GPT 6.3 Astra via **Blender MCP** | `assets/monsters/<boss-id>/source/blender/` (`<boss-id>.py`, `pack.py`, `<boss-id>-rig.blend`) and `out/` (`<boss-id>-{action}-4dir.png`, `{action}-poses.json`, `<boss-id>-full-kit-preview.gif`).<br>Covers **all required movements**: `idle`, `walk`, `attack`, `cast`, `death` (plus optional raid clips if in manifest).<br>**⛔ GATE 2 (Mandatory):** Present the rendered sheets and `full-kit-preview.gif` to the user for visual check before swapping in-game assets. |
| **Stage 3 · QA, Engine Wiring & Verification** | **Antigravity** | Final visual QA (`SE`/`SW` face clarity, part separation, zero clipping, smooth arcs, distinct `cast` vs `attack`) → copy sheets into `assets/monsters/<boss-id>/` preserving exact `frameSize`, `groundAnchor`, `impactIndex`, `releaseIndex`, and combat `durationMs` → verify with `vitest` + `npm run build`. |

---

## 2. Visual Quality Benchmark ("Zero-Slop" Pixel-Art Standard)

Our target boss quality is anchored to three saved reference benchmarks in `assets/monsters/style-reference/`:

| Reference File | What We Match From It |
| :--- | :--- |
| `assets/monsters/style-reference/boss-ref-pixel-anatomy.jpg` | **Razor-sharp isometric pixel clusters & internal contours:** Every body part (face, jaw, arms, claws, legs, armor segments, weapon) is separated by crisp dark internal linework and clean highlight clusters—zero blurry or muddy "AI slop" pixels. |
| `assets/monsters/style-reference/boss-ref-wakfu-silhouette.jpg` | **Chunky, hierarchical 2:1 isometric silhouettes:** Bold modular proportions, unmistakable readable faces/eyes, clear material contrast (stone, moss, timber, cloth, metal, glowing lantern), and zero noisy micro-clutter. |
| `assets/monsters/style-reference/boss-ref-dark-brute.jpg` | **Dark-fantasy hue-shifted 4-tone shading:** Deep violet/charcoal shadows → saturated midtones → bright rim highlights → glowing emissive eyes/fissures, with crisp limb-over-torso separation even in dark palettes. |

### Non-Negotiable Anti-Slop Rules
1. **Instant Part Readability at Native Resolution:** Even at `96×96` to `304×224`, the player must immediately distinguish the **face/eyes/mouth**, **head/neck**, **shoulders**, **arms/hands/claws**, **torso**, **legs/feet**, and **weapon** on every frame.
2. **Outer Outline + Internal Part Separation:**
   - Outer silhouette gets a crisp **1 px `#140d10` outline** in `pack.py`.
   - **Internal separation** is mandatory so arms, jaws, shields, and armor plates never blend into a flat blob against the torso. Achieve this in Blender via:
     - Distinct, cleanly segmented geometry (separate head/jaw, pauldrons, forearms, hands/claws, chest plates, thighs, shins, weapon).
     - Dark recessed joint collars / deep sculpted bevel creases between parts.
     - Optional **internal crease/material-boundary contour pass** (Blender Freestyle or depth/normal-edge Sobel/Freestyle 1 px dark line on sharp silhouette/part boundaries inside `pack.py` or Blender render) tuned so it crisp-separates limbs without turning the interior noisy.
3. **4-Band Hue-Shifted Cel Shading + Emissives:**
   - Use **4-band `CONSTANT` stepped toon shading** (`deep cool shadow → mid shadow → base color → crisp warm/bright highlight`)—never muddy grey gradients or flat 2-tone fills.
   - Use **unlit `Emission`** on eyes, glowing cores, runes, magma cracks, frost crystals, or lanterns so focal points pop cleanly in dark crypts and wild maps.
4. **Chunky Deliberate Forms (No Micro-Noise):** Avoid tiny high-frequency bumps, thin 1 px stray hairs, or busy surface noise that pixelates into static at 1× resolution. Sculpt bold, intentional shapes that hold clean pixel clusters across all 4 angles and all animation frames.
5. **100% Faithfulness to Approved Turnaround:** The Blender 3D model must match the approved Stage 1 Nano Banana `turnaround.png` in silhouette, head-to-body ratio, limb count, weapon shape, armor landmarks, and palette—no generic primitive stand-ins.

---

## 3. Existing Boss Catalog (Preserve Exact Canvas & Anchors)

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

## 4. Locked Blender Technical Standard

Bosses must blend seamlessly alongside our playable heroes (`character-style-bible.md`) while reading **2×–4× more imposing and detailed**:

- **Camera & Projection:**
  - `ORTHO` camera, `ortho_scale = frameWidth` (exact 1× world-pixel match to `frameSize`), pitched at `rot('X', 60)`.
  - Exact 4-row order (`rowOrder`):
    - Row 0: `se` (`rot('Z', -45)`)
    - Row 1: `sw` (`rot('Z', 45)`)
    - Row 2: `nw` (`rot('Z', 135)`)
    - Row 3: `ne` (`rot('Z', -135)`)
- **Crisp 1× Pixel-Art Render Settings (Blender 4.5+):**
  - `BLENDER_EEVEE_NEXT`, `filter_size = 0.01`, `taa_render_samples = 1`, `dither_intensity = 0`, `use_motion_blur = False`, `view_transform = 'Standard'`, `film_transparent = True`, PNG RGBA.
  - Camera-parented directional `SUN` light (`energy ~3.4`, `use_shadow = False`) + optional subtle cool fill/rim so lighting stays consistent across all 4 directions.
- **Outline & Packing (`pack.py`):**
  - Binary alpha threshold (`a >= 128 ? 255 : 0`), crisp **1 px `#140d10` outer silhouette outline** (`ImageFilter.MaxFilter(3)`), strict bounds assertion (`min(l, t, W - r, H - b) > 0`), and 2×/3× nearest-neighbor 2×2 preview GIFs.

---

## 5. Smooth & Crisp Boss Animation Standards

Every boss follows the **Standard 5-Clip Baseline** (`idle`, `walk`, `attack`, `cast`, `death`) — plus optional raid clips (`hurt`, `attack-hook`, `phase-transition`) only when that boss's manifest defines them.

### 5.1 `idle` (6–8 frames, `loop`)
- Heavy, commanding boss presence anchored cleanly at `groundAnchor`.
- Smooth, weighted breathing cycle, menacing idle weapon/claw/tail/wing sway, and 2–3 bone secondary motion on cloaks, chains, tendrils, or banners.
- **QA rule:** Face, glowing eyes, and head silhouette must be **100% unobstructed** in `SE` and `SW`.

### 5.2 `walk` (8 frames, `loop`)
- Smooth 8-frame cyclic locomotion matched to the boss's anatomy (heavy armored stomp, shambling lumber, quadrupedal prowl, serpentine slither, or eerie wraith glide).
- Zero stop-motion stutter or foot sliding; frame 8 wraps seamlessly into frame 1 with 1-frame-delayed secondary motion and clear weight shift.

### 5.3 `attack` (Accurate Melee / Strike Animation aligned to `impactIndex`)
Must match the boss's exact `impactIndex` (and `framesPerDirection` / `durationMs` when preserving existing combat timings):
1. **Heavy Anticipation Windup (`0 .. impactIndex - 1`):** Big, readable coiled silhouette — pulling weapon/claws/jaws far back with clear torso twist and weight transfer.
2. **Explosive Outward Contact (`impactIndex`):** Full forward extension slicing/crushing **OUTWARD toward the target** (blades, claws, hammers, and fangs must ALWAYS face the enemy — never curling inward toward the boss's own chest!).
3. **Weighted Follow-Through & Recovery (`impactIndex + 1 .. end`):** Smooth momentum arc returning cleanly to `idle` stance.

### 5.4 `cast` (Accurate Skill-Casting Animation aligned to `releaseIndex`)
**Critical rule:** `cast` must have a **completely different silhouette from `attack`** so players immediately recognize "the boss is casting a skill!" even before any separate skill VFX spawn:
1. **Unmistakable Telegraph Pose (`0 .. releaseIndex - 1`):** Boss raises weapon/staff/claws high skyward, throws arms wide open, rears up towering, or slams/plants weapon firmly into the earth while **emissive eyes/cores/runes flare brighter**.
2. **Skill Release Peak (`releaseIndex`):** Decisive snap, slam, roar, or forward channel push aligned to the exact simulation cue frame.
3. **Controlled Settle (`releaseIndex + 1 .. end`):** Smooth return to `idle` alignment. *(Body/weapon animation only — no baked skill VFX, telegraphs, or projectiles.)*

### 5.5 `death` (6–8 frames, `hold-last`)
- Dramatic boss stagger → knee-drop or core-shatter recoil → heavy final collapse resting cleanly inside the frame bounds (`durationMs` last frame = `0`).

### 5.6 Optional Raid-Boss Clips (Only When Defined in Manifest)
- **`hurt`:** Crisp 2–6f flinch/recoil without leaving `groundAnchor`.
- **`attack-hook`:** Extended forward reach-and-yank silhouette aligned to hook cue.
- **`phase-transition`:** Dramatic 8f power-up roar, armor/aura flare, or posture shift signaling Phase 2.

---

## 6. Stage 1 Prompt Template · Nano Banana 4-View Turnaround

Save output to `assets/monsters/[BOSS_ID]/source/turnaround.png`. When generating with Nano Banana (`image-generator`), reference the saved style benchmarks (`boss-ref-pixel-anatomy.jpg`, `boss-ref-wakfu-silhouette.jpg`, `boss-ref-dark-brute.jpg`) as quality guides when helpful.

```markdown
Create a crisp 4-view orthographic character turnaround sheet for a dark-fantasy 2:1 isometric RPG boss named **[BOSS_NAME]** (*The Last Lantern*).

### Layout (Strict 4-View Sheet)
Arrange 4 clean full-body views side-by-side on a flat, solid light-neutral background (`#e8e2d8`) with zero text, zero UI, zero cast ground shadows, and zero background clutter:
1. **Front View** (orthographic, facing straight forward)
2. **Right Side View** (orthographic profile)
3. **Back View** (orthographic, showing back armor/cloak/spines/tail)
4. **3/4 Isometric Hero View (`SE`)** (matching a 2:1 isometric RPG camera angle)

### Boss Design — [BOSS_NAME]
- **Archetype & Silhouette:** [E.G., TOWERING MOSS-COVERED FUNGAL TITAN / ABYSSAL GREATSCYTHE WRAITH / TWO-HEADED STEPPE SERPENT].
- **Anatomical Readability (Anti-Slop Rule):** Every body part — **face/eyes/jaw, head, shoulders, arms, hands/claws, torso, legs/feet, and weapon** — must be unmistakably separated with bold, chunky forms and clear dark contour lines between overlapping parts so it stays razor-sharp and readable when rendered down to `[W]×[H]` pixel art. No noisy micro-detail or muddy shapes.
- **Key Features & Palette:** [LIST PRIMARY ARMOR/HIDE COLORS, SECONDARY MATERIAL CONTRAST, AND GLOWING EMISSIVE EYES/CORE/RUNES].
- **Weapon / Appendages:** [DESCRIBE PRIMARY WEAPON OR CLAWS/FANGS CLEARLY — NO BAKED SPELL VFX OR PROJECTILES].
- **Art Style:** Crisp cel-shaded dark-fantasy isometric RPG concept art with bold dark outer & internal contours, clean 4-tone hue-shifted shading blocks, and 100% consistent proportions across all 4 views.
```

> **⛔ GATE 1 CHECK:** After saving `assets/monsters/[BOSS_ID]/source/turnaround.png`, display it to the user and ask:
> *"Here is the Nano Banana 4-view turnaround for **[BOSS_NAME]**. Would you like any tweaks to the face, limb separation, weapon, proportions, or colors — or should we proceed to Blender MCP 3D rigging & animation?"*

---

## 7. Stage 2 Execution · Blender MCP Rig, Anti-Slop Shading & Animation

### Mode A — Antigravity Direct Execution (Blender MCP) *(Current Default)*
Once the user approves Gate 1, Antigravity drives the local **Blender MCP** server directly:
1. **Inspect References:** Read `assets/monsters/[BOSS_ID]/source/turnaround.png` and `assets/monsters/[BOSS_ID]/[MANIFEST_JSON]` to lock `frameSize`, `groundAnchor`, `rowOrder`, clip list, `impactIndex`, `releaseIndex`, and `durationMs`.
2. **Build Segmented High-Readability Boss Mesh (`[BOSS_ID].py`):**
   - Model every anatomical landmark cleanly as distinct, readable parts matching `turnaround.png` (head/face/jaw, glowing eyes, torso/armor plates, shoulders/arms/hands/claws, legs/feet, weapon, secondary props).
   - Add dark recessed joint collars and beveled part edges so limbs never blur into the torso at pixel resolution.
3. **Apply Anti-Slop Boss Materials:**
   - 4-band `CONSTANT` hue-shifted stepped toon shader (`ShaderToRGB → ColorRamp CONSTANT`) on all materials, with clear value/hue contrast between adjacent parts.
   - Unlit `Emission` on eyes, cores, runes, or elemental accents.
   - Enable clean internal part-separation creases where needed (e.g., recessed dark trim or selective Freestyle contour lines) without adding surface noise.
4. **Rig & Animate All Clips (`[BOSS_ID]-rig.blend`, `use_fake_user = True` on all actions):**
   - Build a clean hierarchical armature with 2–3 bone secondary-motion chains (capes, tendrils, tails, chains).
   - Animate smooth, crisp `idle`, `walk`, `attack`, `cast`, `death` (plus any optional raid clips in the manifest) strictly adhering to Section 5 rules.
5. **Render & Pack (`pack.py`):**
   - Render all 4 rows (`se`, `sw`, `nw`, `ne`) with exact `ORTHO` camera & Eevee Next pixel settings (Section 4).
   - Pack `[BOSS_ID]-{action}-4dir.png`, `{action}-poses.json`, and `[BOSS_ID]-full-kit-preview.gif` into `assets/monsters/[BOSS_ID]/source/blender/out/`.
   - Assert zero border clipping (`min(l, t, W - r, H - b) > 0`) on every frame.
6. **⛔ GATE 2 CHECK:** Show the user the contact sheets / `full-kit-preview.gif` and confirm face/limb readability, smoothness, and `attack` vs `cast` distinction before wiring into the game.

### Mode B — GPT 6.3 Astra Prompt Template *(Optional When Quota Returns)*
```markdown
We are creating/reworking the boss **[BOSS_NAME]** (`assets/monsters/[BOSS_ID]/`) using our locked **Boss Style Bible v2** (`boss-style-bible.md`).

### 1. Visual References & Exact Engine Specs
First inspect these local files:
- `assets/monsters/[BOSS_ID]/source/turnaround.png` (approved 4-view turnaround — match silhouette, anatomy, colors, and glowing emissives faithfully!)
- `assets/monsters/style-reference/boss-ref-pixel-anatomy.jpg`, `boss-ref-wakfu-silhouette.jpg`, `boss-ref-dark-brute.jpg` (zero-slop pixel clarity & part-separation benchmarks)
- `assets/monsters/[BOSS_ID]/[MANIFEST_JSON]` (exact `frameSize`, `groundAnchor`, `rowOrder`, clip list, and combat timings)

**Preserve exact engine dimensions:**
- `frameSize`: **`[W] × [H]` px** (`ortho_scale = [W]` width / `[H]` height)
- `groundAnchor`: **`([AX], [AY])`**
- `rowOrder`: **`se`, `sw`, `nw`, `ne`** (`rot('X', 60)`, `rot('Z', -45 / 45 / 135 / -135)`)

### 2. Anti-Slop Blender Rendering & Shading Standard
- `BLENDER_EEVEE_NEXT`, `filter_size = 0.01`, `taa_render_samples = 1`, `dither_intensity = 0`, `use_motion_blur = False`, `view_transform = 'Standard'`, `film_transparent = True`.
- **Segmented high-readability geometry** (clearly separated face/eyes/jaw, shoulders, arms, claws, torso, legs, weapon) + dark recessed joints/internal part separation so every part reads crisply at `[W]×[H]` with zero slop.
- **4-Band `CONSTANT` Hue-Shifted Stepped Toon Shading** + **unlit `Emission`** on glowing eyes, cores, runes, or elemental veins.
- Camera-parented `SUN` light (`energy = 3.4`, `use_shadow = False`).
- Crisp **1 px `#140d10` outer outline** in `pack.py` with binary alpha (`>= 128`) and strict zero-clipping bounds assertion.

### 3. Boss Rig & Actions in `[BOSS_ID]-rig.blend` (`use_fake_user = True` on all)
Build a clean, reusable boss armature with 2–3 bone secondary-motion chains and animate all required clips (body/weapon only — no baked skill VFX/projectiles):
1. **`idle`** (`[F] frames`, `loop`, `durationMs: [...]`) — Commanding stance at `([AX], [AY])`, smooth breathing, secondary sway, eyes/face 100% unobstructed in `SE`/`SW`.
2. **`walk`** (`8 frames`, `loop`, `durationMs: [...]`) — Smooth 8-frame cyclic boss locomotion matched to anatomy, zero stutter.
3. **`attack`** (`[F] frames`, `once`, `impactIndex: [I]`, `durationMs: [...]`) — Heavy windup (`0..[I-1]`) → **explosive outward enemy-facing strike at `impactIndex = [I]`** → weighted follow-through & recovery.
4. **`cast`** (`[F] frames`, `once`, `releaseIndex: [R]`, `durationMs: [...]`) — **Unmistakable skill-telegraph pose** (completely distinct from `attack`) with glowing core/eyes flaring → decisive release at `releaseIndex = [R]` → settle.
5. **`death`** (`[F] frames`, `hold-last`, `durationMs: [...]`) — Dramatic stagger & collapse cleanly inside `[W]×[H]`.
6. **[OPTIONAL RAID CLIPS IF IN MANIFEST: `hurt`, `attack-hook`, `phase-transition`]** — [DESCRIBE EACH].

### 4. Export & Self-Verification
Save `[BOSS_ID].py`, `pack.py`, and `[BOSS_ID]-rig.blend` to `assets/monsters/[BOSS_ID]/source/blender/`, and export to `assets/monsters/[BOSS_ID]/source/blender/out/`:
- `[BOSS_ID]-{action}-4dir.png` (exact dimensions `([W] * framesPerDirection) × ([H] * 4)`)
- `{action}-poses.json` (metadata + optional cast/weapon anchor sockets)
- `[BOSS_ID]-full-kit-preview.gif` (2×/3× nearest-neighbor 2×2 4-dir grid cycling `idle → walk → attack → cast → death`)
```

---

## 8. Stage 3 Wiring & Verification Checklist (Antigravity)

1. Visually inspect `[BOSS_ID]-idle-4dir.png`, `[BOSS_ID]-walk-4dir.png`, `[BOSS_ID]-attack-4dir.png`, `[BOSS_ID]-cast-4dir.png`, and `[BOSS_ID]-death-4dir.png` in `source/blender/out/` against the Anti-Slop Rules (Section 2).
2. Copy all approved `[BOSS_ID]-{action}-4dir.png` sheets into `assets/monsters/[BOSS_ID]/`.
3. Update the boss's manifest JSON only for upgraded loop frame counts (`idle`/`walk`) while **preserving exact `frameSize`, `groundAnchor`, `impactIndex`, `releaseIndex`, and combat `durationMs`** (so existing boss raid / encounter tests stay green).
4. Verify with:
   ```powershell
   npx vitest run src/sim/bossRaid.test.ts src/sim/abyssalReaper.test.ts src/game/ActorView.test.ts --exclude ".wrangler/**"
   npm run build
   ```
