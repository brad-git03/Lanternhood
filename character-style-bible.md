# The Last Lantern — Character Style Bible & Blender MCP Workflow

This document records our proven **Antigravity + GPT Astra 6.3 (Blender MCP)** character animation and weapon-overlay pipeline for *The Last Lantern*. Follow this guide whenever creating a new playable class, skin, NPC, or animation overhaul so every character shares the exact same visual quality, proportions, multi-view smoothness, and engine compatibility.

---

## 1. Workflow Division of Labor

| Role | Responsibilities |
| :--- | :--- |
| **Antigravity (Repo Lead & Integration)** | 1. Audits exact engine specs (`src/sim/class/<id>.ts`, `animation-and-equipment.json`, `weapons/*/weapon.json`, `assets/generated/character-outlines/`).<br>2. Runs `/grill-me` with the user to lock class silhouette, weapon handling, and movement personality.<br>3. Writes the engine-exact **GPT Astra 6.3 Blender MCP prompt**.<br>4. Visually inspects rendered PNG sheets & preview GIFs for clipping, face clearance, and blade orientation.<br>5. Wires all body, cuff, default weapon, equippable weapon overlays, and projected 2D sockets into the repo.<br>6. Verifies with `vitest` and `npm run build`. |
| **GPT Astra 6.3 (Blender MCP Animator)** | 1. Builds the reusable 3D chibi armature, body mesh, and swappable 3D weapon collections (`<id>.py`, `pack.py`, `<id>-rig.blend`).<br>2. Animates smooth cyclic `idle`/`walk` loops and expressive combat/skill actions.<br>3. Batch-renders all 4 isometric directions (`se`, `sw`, `nw`, `ne`) with `Holdout` body occlusion for weapons.<br>4. Projects exact 2D weapon/spell/muzzle sockets into `{action}-poses.json`.<br>5. Packs sprite sheets with 1 px outlines and generates nearest-neighbor preview GIFs. |

---

## 2. Locked Visual & Technical Standard

### 2.1 Resolution & Scale Sweet Spot
- **Stay at native 1× pixel-art resolution** (`48×48`, `64×56`, `64×64`, `88×88`, `96×96`, `112×96`, or `128×96` depending on weapon reach).
- **Standing character height:** **~38–42 px** across all classes (even when canvas size is larger for long weapons like Samurai `128×96`, Dragoon `112×96`, Fencer/Rogue `96×96`, or Reaper `88×88`).
- **Why NOT `192×192`?** Testing showed 2× resolution exposes procedural 3D primitives instead of abstracting cleanly into cohesive pixel art. Native 1× (`~38–42 px` character height) hits the exact crisp pixel-art sweet spot and blends 1:1 with the game's tiles and monsters.

### 2.2 Blender Render & Camera Settings
Use these exact settings in every `<class>.py` script (tested on Blender 4.5+):
- **Engine:** `BLENDER_EEVEE_NEXT`
- **Anti-Aliasing / Filtering:** `filter_size = 0.01`, `scene.eevee.taa_render_samples = 1`, `dither_intensity = 0`, `use_motion_blur = False`
- **Color Management:** `scene.view_settings.view_transform = 'Standard'`, `film_transparent = True`, PNG RGBA.
- **2:1 Isometric Orthographic Camera Rig (`Iso_Cameras`):**
  - `type = 'ORTHO'`, `ortho_scale = frameWidth` (matches world-pixel units 1:1).
  - Pitch: `rot('X', 60)`.
  - **Exact Engine Row Order (`rowOrder`):**
    - Row 0: `se` (`rot('Z', -45)`) — front-right
    - Row 1: `sw` (`rot('Z', 45)`) — front-left
    - Row 2: `nw` (`rot('Z', 135)`) — back-left
    - Row 3: `ne` (`rot('Z', -135)`) — back-right
- **Lighting:** Single directional `SUN` (`energy ~3.4`, `use_shadow = False`) parented to the active camera during each direction's render pass so light direction stays consistent across all 4 rows.
- **Stepped Toon Shader (`CONSTANT`):**
  - `BsdfDiffuse → ShaderToRGB → ValToRGB (interpolation = 'CONSTANT', 3 color bands) → Emission → OutputMaterial`.
- **Post-Processing (`pack.py` with Pillow):**
  - Hard binary alpha threshold (`a >= 128 ? 255 : 0`) — zero semi-transparent fringe.
  - Crisp **1 px `#140d10` outline** via `alpha.filter(ImageFilter.MaxFilter(3))` composited behind the frame.
  - **Bounds assertion:** Every frame must stay strictly inside its cell (`min(l, t, W - r, H - b) > 0`) with zero border clipping.
  - **Preview GIFs:** 3× or 4× `Image.Resampling.NEAREST` 2×2 4-direction grid on dark neutral background (`#24232c`).

---

## 3. Character Design & Animation Quality Rules

### 3.1 Distinct Head Silhouettes (No Shared "Egg-Dome" Heads)
- Never reuse the same generic smooth round hood/dome across multiple classes. Every class must be recognizable by **pure silhouette alone**:
  - Shrink the base skull/head sphere ~10–15% when adding custom headwear so the silhouette comes from the hat, crown, hair, veil, or antlers.
  - Proven distinct silhouettes in our roster:
    - **Wizard:** Wide-brimmed pointed arcane hat (with animated tip bob)
    - **Priest:** Draped white & gold winged clerical veil with side lappets + golden crest
    - **Aegis Sage:** Unhooded swept scholar hair + tilted navy-and-gold scholar beret
    - **Necromancer:** Tall sharp pointed lich-cowl + pale skull brow clasp + glowing emerald eyes
    - **Cryomancer:** Unhooded flowing silver hair + jagged glowing crystal ice-crown
    - **Druid:** Pointed mossy leaf-hood + forked wooden stag antlers with leaf buds
    - **Samurai:** Wide conical kasa straw hat with crimson band
    - **Gunner:** Gold-trimmed dark tricorn hat
    - **Dragoon:** Winged silver dragon-crest helm
    - **Lantern Warden:** Full visored knight helm + glowing amber visor + russet plume

### 3.2 Smooth Multi-View Animation Rules (Zero Stop-Motion)
- **Standard loop lengths:**
  - **`idle`: 6 frames** (subtle breathing, knee bounce, gentle weapon/cape sway, aligned cleanly with combat start/end stances).
  - **`walk`: 8 frames** (full contact → down → passing → up cycle for left then right leg, cyclic tangents so frame 8 wraps seamlessly into frame 1).
- **Secondary motion:** Always rig 2-bone chains on capes, scarves, obi tails, coat-tails, plumes, and satchels with **1-frame-delayed overlapping follow-through**.
- **Consistent handedness:** Characters stay consistently right-handed/left-handed across all 4 views (no awkward 2D mirror-flipping).

### 3.3 Class Identity Matrix (Keep Every New Class Distinct)
When designing a new class, check this table so its walk, idle, and attacks don't duplicate an existing class:

| Class | Canvas / Anchor | Signature Walk & Combat Identity |
| :--- | :---: | :--- |
| **Rogue** | `96×96` / `(48, 70)` | Agile crouch-stride, rapid alternating dual daggers, `cross-thrust` lunge |
| **Lantern Warden** | `48×48` / `(24, 45)` | Sturdy knight march, right-hand sword cleave, `lantern-guard` shield brace |
| **Samurai** | `128×96` / `(64, 66)` | **Yone-style** low forward sprint (`~28°`) with twin steel + crimson katanas trailing behind |
| **Brawler** | `48×48` / `(24, 45)` | **RO Monk/Champion** rapid 1–2 jab-cross, 3-hit `flurry` combo finish, 360° `spinning-kick` |
| **Merchant** | `64×64` / `(32, 54)` | **RO Blacksmith** shoulder-rested swagger walk, heavy 2H overhead hammering smash, Mammonite `coin-burst` |
| **Bard** | `48×48` / `(24, 45)` | **RO Troubadour** playing-on-the-move stride, theatrical power-strum, 2-beat `battle-song`, rock-chord `discord` |
| **Dragoon** | `112×96` / `(56, 72)` | **Xin Zhao** wide 2H polearm charge, lunging thrusts, 360° `dragonrend-sweep`, airborne `skyward-leap` |
| **Gunner** | `64×56` / `(32, 49)` | **RO Gunslinger** low-ready rifle jog, shoulder snap-shot, hip-braced `buckshot`, kneeling `armor-piercing` |
| **Archer** | `48×48` / `(24, 45)` | **RO Hunter** scout crouch-jog, sideways full-tension bowstring draw & snappy release |
| **Crusader** | `64×56` / `(32, 49)` | Heavy shield-forward paladin march, crushing mace bashes, skyward `judgement-smite`, fortress `bastion-of-faith` |
| **Reaper** | `88×88` / `(44, 66)` | Two-handed heavy greatscythe drag (`walk`) & wide outward sickle-sweeps (`attack` / `blood-harvest`) |
| **Ninja** | `48×48` / `(24, 45)` | Ultra-low shinobi sprint (`~34°`), sidearm shuriken whip-throw, jutsu hand-seal crouch (`smoke-veil`) |
| **Fencer** | `96×96` / `(48, 70)` | Sideways *en-garde* (offhand behind back), fencing advance-step, linear `piercing-lunge`, 12f `thousandfold-thrust` |
| **Wizard** | `48×48` / `(24, 45)` | Brisk scholar stride, sweeping diagonal arcane wand-flourish & forward point |
| **Priest** | `48×48` / `(24, 45)` | Serene upright glide, devout two-handed prayer-staff raise & blessing bow |
| **Aegis Sage** | `64×64` / `(32, 51)` | Cradled/levitating open grimoire, geometric rune-weaving across `cast-windup → cast-hold → cast-release` |
| **Necromancer** | `64×64` / `(32, 53)` | Eerie low hover-glide, dark codex + clawed hand ripping skyward (`raise-skeleton`) & `spectral-passage` dash |
| **Cryomancer** | `64×64` / `(32, 53)` | Regal upright winter stride, sharp crystal thrusts, floor-slam `absolute-zero`, ice-skating `frost-slide` |
| **Druid** | `64×64` / `(32, 53)` | Rhythmic walking-staff stride, soil-planting `entangling-roots`, open-arm `bloom` lift, floating `petal-drift` |

### 3.4 Weapon Orientation & Face Clearance Rules
- **Curved/pointed blades (scythes, halberds, swords):** Always orient the sharp cutting edge and tip **OUTWARD toward the enemy** during attacks — never curling inward toward the character's own chest.
- **Face/eyes clearance:** Verify in both `SE` and `SW` `idle` that weapons, shafts, and shields never cut across or hide the character's eyes/visor.

---

## 4. Option A Weapon Pipeline (`Holdout` Body Occlusion)

Our game composites pre-aligned weapon overlay sheets directly above the body sprite and expects body occlusion to be baked into the weapon sheet:
1. **Swappable 3D Weapon Collections:** Model `Weapon_default` plus every equippable weapon (`Weapon_<weaponId>`) parented identically to the hand/socket bone(s) in `<class>-rig.blend`.
2. **`Holdout` Occlusion Pass:** When rendering any weapon overlay pass, set:
   ```python
   bpy.context.view_layer.layer_collection.children['Character_Body'].holdout = True
   ```
   Any weapon pixels behind the torso, hood, cape, or arm automatically render as `alpha = 0`. Set `holdout = False` again for `body` and `preview` passes.
3. **Dual-Hand Classes (e.g. Samurai, Crusader):** Render `main` and `offhand` weapon collections into separate sheets (`*-main-4dir.png`, `*-offhand-4dir.png`), both with `Character_Body` set to `Holdout`, and export per-frame `drawOrder` computed from camera-space depth so the closer weapon always renders on top.
4. **2D Socket Projection:** Use `world_to_camera_view(scene, cam, point)` to export exact frame-local pixel coordinates (`grip`, `tip`, `spellOrigin`, `muzzle`, `wrists`, `behindBody`) into `{action}-poses.json`.

---

## 5. Step-by-Step Production Checklist (New Character or Redesign)

### Step 1 · Codebase Spec Audit (Antigravity)
Before writing any prompt, inspect:
- `src/sim/class/<id>.ts` (exact clip names, custom timing/socket helpers)
- `assets/characters/<id>/modular/animation-and-equipment.json` (frameSize, groundAnchor, rowOrder, clip timings, cue/impact/release indices, socket schema)
- `assets/characters/<id>/weapons/*/weapon.json` (all equippable weapon IDs & exact overlay filenames)
- `assets/generated/character-outlines/<id>/` (check if outline overrides exist!)
- Existing idle sprite (`*-body-idle-4dir.png`) for palette and costume cues.

### Step 2 · Creative Lock (`/grill-me`)
Lock these 4 decisions with the user one at a time:
1. Head silhouette & costume accents (ensuring zero overlap with existing classes).
2. `idle` & 8-frame `walk` weapon-carry posture.
3. Basic attack & signature skill choreography.
4. Default + equippable 3D weapon shapes (Option A).

### Step 3 · Generate in Blender MCP (GPT Astra 6.3)
Save all Blender sources to `assets/characters/<id>/source/blender/` (`<id>.py`, `pack.py`, `<id>-rig.blend`) and all exports to `assets/characters/<id>/source/blender/out/`:
- `<id>-body-{action}-4dir.png`
- Default weapon overlay (`<id>-hand-gear-{action}-4dir.png` or class-specific name)
- `<id>-preview-{action}-4dir.png`
- `{action}-poses.json`
- `weapons/{weaponId}/{target-filename}.png`
- `<id>-full-kit-preview.gif` (and `<id>-weapons-preview.gif`)

### Step 4 · Visual QA (Antigravity + User)
Inspect `*-preview-idle-4dir.png`, `*-preview-walk-4dir.png`, and `*-preview-attack-4dir.png`:
- Zero clipping at frame edges in all 4 rows (`se`, `sw`, `nw`, `ne`).
- Distinct head silhouette & unobstructed eyes/face in `SE` and `SW`.
- Weapons point outward toward the enemy during attacks and occlude cleanly behind the body.

### Step 5 · Wire Into Game (3 Critical Gotchas!)
When copying from `source/blender/out/` into live game folders:
1. **Check `assets/generated/character-outlines/<id>/`:** Several classes (`brawler`, `merchant`, `bard`, `gunner`, `crusader`) import sheets or weapon overlays from `assets/generated/character-outlines/<id>/` before falling back to `assets/characters/<id>/`. Always mirror updated PNGs into `character-outlines/<id>/` whenever that directory exists!
2. **Mirror `*-cuff-*` sheets:** For modular classes that load `*-cuff-{action}-4dir.png` as the equipped body layer, copy `*-body-{action}-4dir.png` to both `*-body-*` and `*-cuff-*`.
3. **Preserve Simulation Combat Timings:** Never accidentally overwrite combat-tested `durationMs` arrays on attack/skill clips if `src/sim/` or `ActorView.test.ts` asserts exact `impactTimeMs` / `clipLengthMs` (keep the original `durationMs` when frame counts match, and only update `idle`/`walk` durations when upgrading to 6f/8f loops).

### Step 6 · Automated Verification
Always run:
```powershell
npx vitest run src/game/weaponAssets.test.ts src/game/ActorView.test.ts --exclude ".wrangler/**"
npm run build
```
Confirm all tests pass and `tsc --noEmit && vite build` exits with code 0.

---

## 6. Reusable GPT Astra 6.3 Prompt Template

Copy and fill in the bracketed `[...]` fields for any new character:

```markdown
Build the **full [CLASS_NAME] kit + all [N] equippable 3D [WEAPON_TYPE]** using our locked Blender-to-pixel-art pipeline (`ortho` 2:1 isometric camera `rot('X', 60)`, `BLENDER_EEVEE_NEXT`, `filter_size = 0.01`, `taa_render_samples = 1`, `view_transform = 'Standard'`, `CONSTANT` 3-band stepped toon shading, crisp 1 px `#140d10` outline via `pack.py`, `Holdout` body occlusion for weapon overlays, and `se / sw / nw / ne` row order).

### 1. Visual Reference & Design
- Inspect: `assets/characters/[ID]/modular/[ID]-body-idle-4dir.png`, `animation-and-equipment.json`, and `weapons/<weaponId>/`.
- Frame size: **`[W] × [H]` px** (`ortho_scale = [W]`), `groundAnchor = ([AX], [AY])`, standing height ~38–42 px.
- **Distinct Head Silhouette:** [DESCRIBE UNIQUE HAT/CROWN/HAIR/ANTLERS/HOOD — NO GENERIC ROUND DOME].
- **Outfit & Secondary Motion:** [DESCRIBE ARMOR/ROBES/COLORS + 2-BONE CAPE/SCARF/TAIL CHAINS].
- **Sockets:** [LIST SOCKET BONES/EMPTIES FOR GRIP, TIP, SPELL ORIGIN, OR MUZZLE].

### 2. Actions in `[ID]-rig.blend` (`use_fake_user = True` on all)
1. **`idle`** (`6 frames`, `loop`) — [STANCE & CLEAR FACE CHECK].
2. **`walk`** (`8 frames`, `loop`) — [CLASS-SPECIFIC STRIDE & WEAPON CARRY].
3. **`attack`** (`[F] frames`, `once`, `impactIndex/releaseIndex: [I]`) — [OUTWARD ENEMY-FACING CHOREOGRAPHY].
4. **[SKILLS...]** — [EXACT FRAME COUNTS, CUES, AND DISTINCT POSES].
5. **`death`** (`[F] frames`, `hold-last`) — [COLLAPSE INSIDE FRAME BOUNDS].

### 3. Swappable 3D Weapon Collections (Option A, `Holdout` Occlusion)
- `Weapon_default` — [DEFAULT WEAPON].
- [LIST EACH `Weapon_<weaponId>` MATCHING `assets/characters/[ID]/weapons/`].

### 4. Export to `assets/characters/[ID]/source/blender/out/`
- Save `[ID].py`, `pack.py`, and `[ID]-rig.blend` in `assets/characters/[ID]/source/blender/`.
- Export `[ID]-body-{action}-4dir.png`, default weapon overlay (with `Character_Body` `holdout = True`), `[ID]-preview-{action}-4dir.png`, `{action}-poses.json`, all equippable weapon overlays (`weapons/{weaponId}/...` with `holdout = True`), and `[ID]-full-kit-preview.gif` (3×/4× nearest-neighbor).
- Verify exact sheet dimensions, zero cell-border clipping, unobstructed eyes in `SE`/`SW` `idle`, and outward enemy-facing weapon arcs.
```
