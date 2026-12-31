# 00 · 3D-Ready A-Pose Concept Prompt — Skarr, the Glacial Monarch (`skarr` · `180×180`)

**Generator**: Astra GPT 6.3 (or Nano Banana)  
**Purpose**: Feeds into 3D mesh/rig generation → crisp `180×180` cel-pixel boss sheets (`idle 6f`, `walk 8f`, `hurt 4f`, `attack 10f`, `cast 8f`, `death 10f`).  
**Attach**: `style-reference-sheet.png`  
**Save output to**: `assets/monsters/skarr/source/concept-3d.png`

---

## Prompt (Copy & Paste into Astra GPT 6.3)

```text
Create a clean, high-resolution, full-body 3D-modeling concept sheet of a single fantasy RPG boss character: Skarr, the Glacial Monarch.

POSE & FRAMING (STRICT — REQUIRED FOR 3D AUTO-RIGGING):
- Single character only, centered, full body visible from jagged ice-crown spikes to heavy iron boots with margin around all edges.
- Strict front-facing orthographic view, standing upright in a symmetrical neutral A-POSE:
  - Both heavy armored arms angled ~35 degrees downward and clearly separated away from the torso (NO weapon crossing the chest or touching the body; right hand holds a massive glacial greataxe vertically/angled cleanly outward, OR empty armored gauntlets so weapon can be attached cleanly).
  - Both heavy armored legs straight and slightly apart (clear gap between thighs, knees, and boots).
- NO perspective distortion, NO swirling snow/ice particles, NO ground platform, NO cast shadow.

CREATURE DESIGN — Skarr, the Glacial Monarch (Frostveil Field Boss, 180x180 pixel scale):
- Proportions: Towering armored frost-king warlord with monumental broad shoulders, heavy plate armor, and commanding silhouette readable at 180x180 pixel scale.
- Head: Dark frost-forged iron horned war-helm crowned with jagged glacial-cyan ice spikes and fierce glowing ice-white visor eyes.
- Torso & Shoulders: Heavy dark steel-blue iron breastplate with glowing frost-core chest emblem, massive jagged glacial-crystal layered pauldrons, and a thick heavy navy-and-frost-trimmed war-mantle behind the shoulders.
- Arms & Legs: Heavy iron-and-ice gauntlets, segmented frost-steel tassets/belt, thick armored greaves with jagged ice knee-guards, massive iron sabaton boots.

SHADING & TEXTURE (CRITICAL FOR CLEAN 3D-TO-PIXEL CONVERSION):
- Clean stylized 3D game-asset / hand-painted matte clay-cel aesthetic with bold sculpted armor plates and crystal facets (avoid noisy mirror reflections or hyper-real scratches).
- Even, soft, flat studio lighting with NO harsh dark shadows baked onto the character.
- Crisp frost-iron palette matching the attached style reference's bold contrast: dark slate-navy iron, cool steel-gray trim, faceted pale glacial-cyan ice crystals, bright ice-white glow accents.
- Solid flat pure light-gray/white background (#F4F4F4), zero text, zero labels, zero vignette.
```

---

## Body-Only Animation Direction (NO Baked VFX / NO Ice Trails or Frost Shockwaves)

> **STRICT RULE**: Animate **body & skeleton mechanics ONLY** — zero ice slashes, zero frost shockwaves, zero snow bursts, zero weapon trails. In-game VFX overlays trigger separately on `impactIndex` / `releaseIndex`.

- **`idle` (6f loop)**: Commanding armored breathing — broad ice-spiked pauldrons rise slightly on F2–F4, heavy war-cloak shifts subtly, glacial greataxe held steady in two-handed warlord guard.
- **`walk` (8f loop)**: Heavy armored warlord march — F1 right iron boot plants firm → F2 armored weight settle → F3–F4 left leg strides forward with measured torso twist and cloak trail → F5 left iron boot plants firm → F6 weight settle → F7–F8 right leg strides forward into F1.
- **`hurt` (4f once)**: F1 sharp armored flinch backward (left shoulder raises defensively) → F2 brief stagger back, head dips → F3 plants boot to catch balance → F4 steadies back into warlord guard.
- **`attack` (10f once · `impactIndex: 4` = F5) — *Two-Handed Greataxe Overhead Diagonal Cleave***:
  - **F1**: Two-handed warlord guard (greataxe angled diagonally across torso).
  - **F2–F3**: Pivots shoulders right, hoisting the massive glacial greataxe high behind the right shoulder with both gauntlets.
  - **F4**: Coiled apex windup — greataxe poised high behind head/right shoulder, lead foot braced, torso coiled back.
  - **F5 (IMPACT)**: Brutal downward-diagonal chopping cleave — drives the greataxe blade all the way down to ground level in front of feet, torso hunched forward into the strike.
  - **F6–F7**: Heavy blade-buried follow-through hold (cloak still settling forward).
  - **F8–F10**: Wrenches the heavy greataxe back up and pivots smoothly into F1 guard.
- **`cast` (8f once · `releaseIndex: 4` = F5) — *Glacial Shatter Vertical Blade Plant***:
  - **F1**: Warlord guard.
  - **F2–F4**: Lifts the greataxe straight vertically overhead with both armored gauntlets, head tilted back, cloak flaring behind.
  - **F5 (RELEASE)**: Plunges the greataxe blade straight down into the permafrost between its boots, dropping into a deep armored lunge (no frost FX drawn).
  - **F6**: Hold planted-weapon stance.
  - **F7–F8**: Pulls the greataxe cleanly back up into F1 guard.
- **`death` (10f hold-last)**: F1–F2 armored stagger backward → F3–F4 drops heavy greataxe to side and falls onto one armored knee → F5–F7 collapses heavily forward face-down onto the permafrost, arms splayed → F8 cloak settles flat → F9–F10 motionless frozen defeat pose.
