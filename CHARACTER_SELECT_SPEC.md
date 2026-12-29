# The Last Lantern — Character Selection Screen Spec & Astra Workflow

**Status:** Locked Design Blueprint · Ready for GPT Astra 6.3 Production  
**Scope:** Upgrades the post-login first-time onboarding (`openOnboardingModal` in `src/ui/loginScreen.ts`) into an interactive, marketable **Wayside Lantern Camp at Dusk** character selection screen with smooth 2.5D camera zoom, beginner-friendly left hero/name panel, and right-side live combat skill showcase powered by `SkillDemoView`.

---

## 1. End-to-End Production Workflow

| Phase | Owner | Deliverable | Gate / Exit Check |
| :--- | :--- | :--- | :--- |
| **Phase 1 · Diorama & Hero Renders** | **GPT Astra 6.3** (Blender MCP) | Builds `wayside-camp.blend`, appends the 4 existing starter rigs, renders `1920×1080` animated dusk camp backdrop + 4 crisp `384×384` hero idle/select sheets + `camp-manifest.json` into `assets/ui/char-select/`. | Zero clipped frames, warm-amber vs cool-twilight contrast, clean alpha edges, matching ground contact shadows, preview composite GIF/MP4 generated. |
| **Phase 2 · Visual & Framing QA** | **User + Antigravity** | Inspects wide camp shot, 4 zoomed hero crops, and safe-zone overlay (left 30% / right 30% UI clearance + 375 px mobile portrait framing). | All 4 heroes read cleanly in wide shot and stay centered when zoomed without colliding with left/right panels. |
| **Phase 3 · Engine & UI Integration** | **Antigravity** | Replaces `openOnboardingModal` in `src/ui/loginScreen.ts` + `src/ui/loginScreen.css` with the interactive 2.5D zoom stage, Left RPG Hero/Name Card, and Right auto-cycling `SkillDemoView` showcase. | Smooth 550 ms cubic-bezier zoom, instant hero switching, clickable skill pills, name validation, cloud/guest onboarding intact. |
| **Phase 4 · Verification** | **Antigravity** | Runs `npm test -- --dir src`, `npm run build`, and browser QA at 1280×720, 1920×1080, 375×812 mobile portrait, and `prefers-reduced-motion: reduce`. | Zero console errors, crisp 60 fps transitions, fast first paint (`webp` poster before `mp4` loop). |

---

## 2. Experience Flow (Login → Camp → Zoom → Adventure)

1. **Login Screen (`src/ui/loginScreen.ts`)**
   - Returning players (`onboarded: true`) go straight into Home as today.
   - New Guest or new Account (`onboarded: false`) cross-fades cleanly into the **Wayside Lantern Camp**.
2. **State A · Wide Camp Overview (No Hero Selected Yet)**
   - Full-bleed **Wayside Lantern Camp at Dusk** (`1920×1080`, `object-fit: cover` / responsive stage).
   - All 4 starter heroes (**Lantern Warden**, **Wizard**, **Archer**, **Rogue**) stand in living idle loops around the glowing Wayside Lantern Shrine overlooking Lanternhold's distant walls and the misty Emberstead road.
   - Subtle floating prompt at top-center: **"Choose Your First Hero"** with subtitle *"Tap a hero by the lantern to preview their skills — you can recruit the rest as you play."*
   - Hovering/focusing a hero illuminates a soft amber ground ring under their feet and displays a crisp nameplate (`Lantern Warden · Tank`, etc.).
3. **State B · Zoomed Hero Focus (Hero Clicked)**
   - The 2.5D camera stage smoothly scales (`~2.0×–2.25×`) and translates (`550ms cubic-bezier(0.22, 1, 0.36, 1)`) so the clicked hero lands in the **center visual focal lane (38%–62% X, 54% Y)**.
   - The other 3 heroes subtly dim (`opacity: 0.35`, slight desaturation) and the background gains a soft vignette so the chosen hero pops off the screen.
   - The selected hero plays a **1-shot "Select Flourish"** animation (weapon raise / arcane spark / bow draw / dagger twirl) before settling into a confident **Ready Idle** loop.
   - **Left Panel** slides in from the left (`240ms` staggered).
   - **Right Panel** slides in from the right (`240ms` staggered) and immediately starts auto-cycling the hero's live combat skills.
   - Bottom-center shows a compact **Hero Switcher Bar** (`<` · 4 mini portraits · `>`) + **"Back to Camp"** button so players can smoothly pan from hero to hero without zooming out first.
4. **Confirm ("Begin Adventure")**
   - Validates Adventurer Name (trimmed, non-empty, or auto-filled via dice randomizer).
   - Calls `completeGuestOnboarding(store.state, { heroId, name })`, syncs to cloud if signed in, plays a warm lantern flare transition, and enters Home / Chapter I.

---

## 3. Scene Composition & Staging Blueprint (Wayside Lantern Camp at Dusk)

### Mood & Storytelling
- **Foreground (Bottom & Sides):** Grassy hilltop overlook with weathered cobblestones, wooden camp supply crate, bedroll, and low wild grasses framing the edges.
- **Focal Anchor (Center-Back):** A tall carved stone **Wayside Lantern Shrine** with a warm glowing amber flame (`#ffb84d` core, `#ff7a1a` rim light) casting cozy golden pools across the camp clearing.
- **Midground & Horizon:** Beyond the low stone parapet, the winding **Emberstead Road** descends through cool twilight mist (`#26324d` → `#181d30`) toward the distant silhouetted watchtowers and warm window lights of **Lanternhold** under a deep indigo dusk sky with faint stars and drifting lantern embers.

### Hero Positions (Normalized Stage Coordinates `0.0–1.0` on `1920×1080`)
Staggered in a shallow horseshoe facing slightly inward/front-three-quarter (`SW` / `SE` camera-friendly angles) so every silhouette is unmistakable and has clear click hitboxes:

| Hero ID | Camp Spot `(x, y)` | Pose / Personality in Camp | Select Flourish | Accent Color |
| :--- | :---: | :--- | :--- | :---: |
| `warden` | `(0.34, 0.66)` | Front-left of the lantern shrine, broadsword resting upright / shield braced, warm amber visor glow | Raises sword & flashes Lantern Guard golden aura | `#f0b84c` |
| `wizard` | `(0.46, 0.59)` | Back-left near the shrine flame, pointed hat bobbing, arcane orb hovering above staff tip | Spins staff & ignites a bright cyan-blue arcane spark | `#59b8ff` |
| `archer` | `(0.56, 0.60)` | Back-right beside the shrine, hooded ranger with a longbow and quiver | Draws the bow and releases an emerald spark | `#9cf0a4` |
| `rogue` | `(0.68, 0.67)` | Front-right perched near a mossy camp boulder, crouched agile stance, twin daggers glinting | Quick twin-dagger cross-twirl with violet shadow wisps | `#e07aff` |

---

## 4. UI Panels & Beginner Marketing Design

### Left Panel · Clean RPG Hero Card & Name Entry
Designed to hook beginners immediately and eliminate choice paralysis:
- **Hero Header:** Class Title (e.g. **Lantern Warden**) + Accent Role Pill (`Melee · Tank`).
- **1-Line Playstyle Hook:**
  - Warden: *"Lead from the front — soak heavy hits and cleave packs with lantern steel."*
  - Wizard: *"Melt enemy waves from afar with crackling firebolts and storm rain."*
  - Archer: *"Pin enemies in place and pierce their ranks from a safe distance."*
  - Rogue: *"Dart through shadows to land rapid, high-crit dagger finishers."*
- **3 Clean Visual Stat Bars (0–5 pips or smooth bars):** `Offense`, `Defense`, `Support` (no intimidating spreadsheet numbers on first screen).
  - Warden: Offense 3 · Defense 5 · Support 2
  - Wizard: Offense 5 · Defense 2 · Support 2
  - Archer: Offense 4 · Defense 2 · Support 3
  - Rogue: Offense 5 · Defense 2 · Support 1 *(+ "High Crit" tag)*
- **Adventurer Name Field:** Clean fantasy-framed text input + **Dice Randomize** button (reusing `RANDOM_NAMES` in `loginScreen.ts`, pre-filled with account username if signed in).
- **Primary CTA:** Glowing amber **"Begin Adventure"** button.
- **Choice-Anxiety Reassurance Footnote:** *"Don't worry — you can recruit all 4 heroes and 15+ more classes as you play!"*

### Right Panel · Auto-Cycling Live Combat Skill Preview (`SkillDemoView`)
Reuses our real in-engine `src/game/SkillDemoView.ts` (zero video bloat, 100% faithful to live gameplay):
- **Header:** `LIVE SKILL PREVIEW` + active skill name badge (e.g. **Storm Rain** · `AoE`).
- **Live Canvas (`480×264` responsive 16:9 box):** Runs `SkillDemoView` continuously against a training Crypt Skeleton, auto-advancing to the next showcase skill every ~3.2 s (pausing auto-cycle for 8 s if the player clicks a specific skill pill).
- **Clickable Skill Pills (4 curated showcase skills per starter):**
  - **Warden:** `warden-sweeping-cut` (Sweeping Cut), `warden-tempered-strike` (Tempered Strike), `warden-lantern-flare` (Lantern Flare), `warden-sword-spin` (Golden Verdict)
  - **Wizard:** `wizard-firebolt` (Firebolt), `wizard-storm-rain` (Storm Rain), `wizard-frost-nova` (Frost Nova), `wizard-meteor-storm` (Meteor Storm)
  - **Archer:** `archer-pinning-shot` (Pinning Shot), `archer-piercing-shot` (Piercing Shot), `archer-volley` (Volley), `archer-double-strafing` (Double Strafing)
  - **Rogue:** `rogue-backstab` (Backstab), `rogue-fan-of-knives` (Fan of Knives), `rogue-shadow-step` (Shadow Step), `rogue-thousand-cuts` (Thousand Cuts)
- **Skill Caption:** Crisp 1-line description of the currently playing skill from `skills.config.json`.
- **Preload Detail:** `main.ts` already starts `import('./gameBoot')` in the background during login. We will ensure `SkillDemoView` can mount cleanly with its own lightweight `preloadCombatActors` fallback if textures aren't shared yet.

### Mobile (375 px Portrait) & Reduced Motion
- **375 px Portrait Layout:** Top 40% shows the zoomed camp stage focused on the selected hero (with `<` / `>` swipe/tap switcher); bottom 60% uses a clean compact 2-tab sheet (**Hero & Name** | **Skill Preview**) so both the live combat preview and name input fit comfortably without scrolling traps.
- **Motion override for login and character selection** keeps muted video, idle loops, flourishes, camera moves and automatic skill demos running even with `prefers-reduced-motion: reduce`. If the browser blocks autoplay, show the poster and retry video on interaction or return to the app. Hero animations run independently of video playback.

---

## 5. Asset Delivery Contract (`assets/ui/char-select/`)

Astra should export all assets into `assets/ui/char-select/`:

```text
assets/ui/char-select/
├── source/
│   └── wayside-camp.blend            # Master Blender 4.5+ scene
├── camp-bg.webp                      # 1920×1080 static dusk camp (instant first paint, NO heroes)
├── camp-bg.mp4                       # 1920×1080 6s seamless loop (flickering lantern, drifting embers & mist, H.264, muted, < 3.5 MB)
├── camp-fg-overlay.png               # Optional 1920×1080 transparent foreground grass/embers layer for subtle parallax
├── heroes/
│   ├── warden-idle.png               # Horizontal strip: 8 frames × 384×384 (3072×384), transparent RGBA, ground shadow baked
│   ├── warden-select.png             # Horizontal strip: 10 frames × 384×384 (3840×384), 1-shot flourish
│   ├── wizard-idle.png               # 8 frames × 384×384
│   ├── wizard-select.png             # 10 frames × 384×384
│   ├── archer-idle.png               # 8 frames × 384×384
│   ├── archer-select.png             # 10 frames × 384×384
│   ├── rogue-idle.png                # 8 frames × 384×384
│   └── rogue-select.png              # 10 frames × 384×384
├── preview-wide.png                  # 1920×1080 composite check showing all 4 heroes in camp
└── camp-manifest.json                # Exact coordinates, frame counts, fps, and zoom targets
```

### `camp-manifest.json` Schema
```json
{
  "stage": { "width": 1920, "height": 1080 },
  "backdrop": {
    "poster": "camp-bg.webp",
    "video": "camp-bg.mp4",
    "foreground": "camp-fg-overlay.png"
  },
  "heroes": {
    "warden": {
      "anchorX": 0.34,
      "anchorY": 0.66,
      "feetOffsetY": 0.86,
      "scale": 1.0,
      "zoomScale": 2.15,
      "idle": { "sheet": "heroes/warden-idle.png", "frames": 8, "frameWidth": 384, "frameHeight": 384, "fps": 10 },
      "select": { "sheet": "heroes/warden-select.png", "frames": 10, "frameWidth": 384, "frameHeight": 384, "fps": 14 }
    }
  }
}
```
*(Same structure for `wizard`, `archer`, and `rogue`.)*

---

## 6. Copy-Paste Prompt for GPT Astra 6.3 (Blender MCP)

> Copy everything inside the code block below and send it to **GPT Astra 6.3** in your Blender MCP workspace.

```markdown
You are building the **Character Selection Diorama & Hero Assets** for **The Last Lantern** using Blender MCP (Blender 4.5+, `BLENDER_EEVEE_NEXT`).

### Goal
Create a marketable, atmospheric **Wayside Lantern Camp at Dusk** 2.5D layered diorama (`1920×1080`) plus **4 separate high-res cel-shaded chibi hero animation strips** (`384×384` per frame, transparent RGBA) for our 4 starter classes:
1. **Lantern Warden** (`warden`) — rig at `assets/characters/lantern-warden/source/blender/warden-rig.blend`
2. **Wizard** (`wizard`) — rig at `assets/characters/wizard/source/blender/wizard-rig.blend`
3. **Archer** (`archer`) — rig at `assets/characters/archer/source/blender/archer-rig.blend`
4. **Rogue** (`rogue`) — rig at `assets/characters/rogue/source/blender/rogue-rig.blend`

### Art Style & Consistency Rules
- Match *The Last Lantern*'s stepped toon / cel-shaded chibi aesthetic (`BLENDER_EEVEE_NEXT`, `view_transform = 'Standard'`, crisp stylized 3-band toon shaders, clean dark silhouettes/outlines that look razor-sharp at HD 1920×1080 and 384×384).
- **Color Palette & Lighting:**
  - **Focal Light:** Warm golden-amber Wayside Lantern Shrine in center-back (`#ffb84d` core flame, `#ff8c2b` warm camp light pool on the stone clearing and hero rims).
  - **Environment / Sky:** Cool twilight dusk indigo (`#181d30` sky zenith fading to misty slate-blue `#2c3c5c` horizon), faint stars, distant Lanternhold stone watchtower silhouettes with tiny warm amber windows along the winding Emberstead road.
  - **Strong Figure-Ground Contrast:** Keep the ground behind the 4 heroes clean, dark-toned cobblestone/earth with warm lantern pools so every hero silhouette pops immediately.

### Part 1 · Wayside Lantern Camp Backdrop (NO Heroes in Backdrop Render)
Build `assets/ui/char-select/source/wayside-camp.blend` with a cinematic slightly-elevated three-quarter camera (`1920×1080`, 16:9):
- **Center-Back Focal Prop:** Carved stone Wayside Lantern Shrine on a mossy flagstone plinth with an animated flickering amber flame and subtle rising ember particles.
- **Camp Clearing (Mid-Foreground):** Semi-circular weathered cobblestone overlook with 4 clear flat standing pads for the heroes at roughly these normalized screen positions:
  - `warden`: `(0.34, 0.66)` — front-left of shrine
  - `wizard`: `(0.46, 0.59)` — back-left near lantern glow
  - `archer`: `(0.56, 0.60)` — back-right near lantern glow
  - `rogue`: `(0.68, 0.67)` — front-right beside a low mossy camp boulder
- **Camp Props (Edges only — keep center & hero pads uncluttered):** Wooden crate & rolled camp pack on far-left, mossy boulder & lantern post on far-right, low stone parapet along the back cliff edge overlooking misty pine silhouettes and distant Lanternhold.
- **Backdrop Exports (render with hero collections hidden):**
  1. `assets/ui/char-select/camp-bg.webp` — `1920×1080` crisp still frame (quality 88).
  2. `assets/ui/char-select/camp-bg.mp4` — `1920×1080`, **6-second seamless loop** (24 fps, 144 frames) with gentle lantern flame flicker, slow-drifting glowing embers, subtle mist drift, and faint pine sway. Encode H.264 (`yuv420p`, `-movflags +faststart`, muted, target `< 3.5 MB`).
  3. `assets/ui/char-select/camp-fg-overlay.png` — Optional `1920×1080` transparent foreground framing layer (subtle bottom-corner grass blades + soft out-of-focus embers) for 2.5D parallax depth.

### Part 2 · 4 Separate High-Res Hero Animation Strips (`384×384` per frame)
Append each of the 4 existing production `.blend` rigs listed above so every hero has their exact canonical headwear, outfit, and weapon. Light each hero with the **same warm amber lantern rim light from center-back + soft cool twilight fill** so they sit naturally inside the camp!
- Render each hero on a **transparent background** (`film_transparent = True`) with a subtle soft grounded contact shadow ellipse beneath their feet, facing camera-friendly front-three-quarter (`SE` for left-side heroes `warden`/`wizard`, `SW` for right-side heroes `archer`/`rogue`).
- Apply a clean, consistent **2–3 px `#140d10` silhouette outline** (via Freestyle/Grease Pencil or Pillow post-process) so they look razor-sharp when zoomed 2.15× on desktop and mobile.
- **Bounds Rule:** Hero + weapon + VFX must stay strictly inside the `384×384` frame with at least `16 px` padding on all sides (zero clipping) and consistent foot baseline at `y = 330 px` (`feetOffsetY = 0.86`).
- **Export 2 horizontal sprite strips per hero into `assets/ui/char-select/heroes/`:**
  1. `<id>-idle.png` — **8 frames** (`3072×384`), seamless cyclic camp idle (breathing, cape/hat sway, subtle weapon/magic life) at 10 fps.
  2. `<id>-select.png` — **10 frames** (`3840×384`), expressive 1-shot "chosen hero" flourish at 14 fps that starts from and blends back into the idle stance:
     - `warden`: Raises broadsword & braces shield with a golden lantern glint.
     - `wizard`: Twirls wand/staff & sparks a bright cyan-blue arcane flare.
     - `archer`: Draws the bow and releases an emerald spark.
     - `rogue`: Snappy twin-dagger cross-twirl with a brief violet shadow glint.

### Part 3 · Manifest & Visual QA Composite
1. Write `assets/ui/char-select/camp-manifest.json` matching the exact normalized coordinates (`anchorX`, `anchorY`, `feetOffsetY`, `scale`, `zoomScale`) and frame specs for all 4 heroes.
2. Composite all 4 heroes (frame 0 of their idle strips) onto `camp-bg.webp` using the manifest coordinates and save `assets/ui/char-select/preview-wide.png` (`1920×1080`) plus a zoomed 4-panel QA check image `assets/ui/char-select/preview-zoom-qa.png` so we can verify lighting, ground contact, outline crispness, and zero clipping before integrating into `src/ui/loginScreen.ts`.

### Self-Check Before Finishing
- Verify every PNG strip has exact dimensions (`3072×384` for idle, `3840×384` for select) and zero clipped edges.
- Verify `camp-bg.mp4` loops seamlessly without a jump cut and is under 3.5 MB.
- Report exact file paths, file sizes, and any rig adjustments made.
```
