# 00 · 3D-Ready A-Pose Concept Prompt — Mycelion, the Bog Sovereign (`mycelion` · `144×144`)

**Generator**: Astra GPT 6.3 (or Nano Banana)  
**Purpose**: Feeds into 3D mesh/rig generation → crisp `144×144` cel-pixel boss sheets (`idle 6f`, `walk 8f`, `attack 10f`, `cast 8f`, `death 10f`).  
**Attach**: `style-reference-sheet.png`  
**Save output to**: `assets/monsters/mycelion/source/concept-3d.png`

---

## Prompt (Copy & Paste into Astra GPT 6.3)

```text
Create a clean, high-resolution, full-body 3D-modeling concept sheet of a single fantasy RPG boss character: Mycelion, the Bog Sovereign.

POSE & FRAMING (STRICT — REQUIRED FOR 3D AUTO-RIGGING):
- Single character only, centered, full body visible from top of mushroom canopy to mossy trunk feet with margin around all edges.
- Strict front-facing orthographic view, standing upright in a symmetrical neutral A-POSE:
  - Both massive knotted mycelium arms angled ~35 degrees downward and clearly separated away from the torso.
  - Both thick mossy trunk legs straight and clearly separated (clear gap between legs and feet).
  - Heavy fungal slam-fists relaxed downward, clearly separated from hips.
- NO perspective distortion, NO floating spore clouds, NO ground platform, NO cast shadow.

CREATURE DESIGN — Mycelion, the Bog Sovereign (Mirewood Fen Boss, 144x144 pixel scale):
- Proportions: Gigantic crowned mushroom-behemoth with chunky monumental RPG boss proportions (wide broad canopy, thick barrel torso, heavy arms and sturdy trunk legs).
- Head & Crown: Wide tiered deep plum-violet mushroom cap with pale bioluminescent-teal spots and cream ribbed underside gills, overhanging a shadowy bark-face with fierce glowing cyan-teal eyes.
- Torso & Shoulders: Thick ribbed cream-and-moss fungal torso with smaller shelf-mushroom shoulder pads and glowing teal spore glands along the chest.
- Arms & Legs: Heavy knotted swamp-bark and mycelium arms ending in oversized mossy fungal gauntlets; thick stump-like legs wrapped in bog moss.

SHADING & TEXTURE (CRITICAL FOR CLEAN 3D-TO-PIXEL CONVERSION):
- Clean stylized 3D game-asset / hand-painted matte clay-cel aesthetic with bold readable shapes (avoid noisy slimy gloss or wispy hanging hairs).
- Even, soft, flat studio lighting with NO harsh dark shadows baked onto the character.
- Rich earthy swamp palette matching the attached style reference: deep plum-violet cap, warm cream gills, muted bog-moss green, dark peat-brown bark, glowing bioluminescent teal accents.
- Solid flat pure light-gray/white background (#F4F4F4), zero text, zero labels, zero vignette.
```

---

## Body-Only Animation Direction (NO Baked VFX / NO Spore Clouds or Shockwaves)

> **STRICT RULE**: Animate **body & skeleton mechanics ONLY** — zero spore puffs, zero glowing rings, zero dust clouds, zero impact cracks. In-game VFX overlays trigger separately on `impactIndex` / `releaseIndex`.

- **`idle` (6f loop)**: Heavy fungal breathing — barrel torso expands slightly on F2–F4, wide spotted mushroom cap bobs gently 1–2px up/down, heavy mycelium arms sway subtly at sides.
- **`walk` (8f loop · footfalls on F1 & F5)**: Ponderous heavy behemoth stomp — F1 right trunk-foot stomps down (cap dips with weight) → F2–F4 left trunk-foot heaves forward with heavy shoulder sway → F5 left trunk-foot stomps down (cap dips) → F6–F8 right trunk-foot heaves forward into F1.
- **`attack` (10f once · `impactIndex: 4` = F5) — *Two-Handed Overhead Fungal Haymaker Slam***:
  - **F1**: Heavy hunched ready stance.
  - **F2–F3**: Leans back on sturdy trunk legs, hoisting BOTH massive knotted mycelium fists high above the spotted mushroom cap.
  - **F4**: Coiled apex — fists raised to highest point overhead, mushroom cap tilted slightly backward.
  - **F5 (IMPACT)**: Slams BOTH massive fists straight down-forward in front of its feet in a crushing bog-slam; torso crunches forward and mushroom cap dips low.
  - **F6–F7**: Heavy impact compression hold — fists pressed into the ground, shoulders hunched over them.
  - **F8–F10**: Heaves heavy arms back up off the ground and settles upright into F1.
- **`cast` (8f once · `releaseIndex: 4` = F5) — *Canopy Compression & Spore-Pop Snap***:
  - **F1**: Ready stance.
  - **F2–F4**: Squats deep on trunk legs, pulling both arms tight across its chest and compressing the mushroom cap low like a coiled spring.
  - **F5 (RELEASE)**: Explodes upward straightening legs, flinging BOTH massive arms wide outward and snapping the mushroom cap upright/open (no spore particles drawn).
  - **F6**: Hold wide-open burst posture.
  - **F7–F8**: Arms lower and body settles back into F1.
- **`death` (10f hold-last)**: F1–F2 staggers backward → F3–F4 trunk legs buckle outward → F5–F7 heavy body topples sideways onto the bog, wide mushroom cap slapping flat against the mud → F8 slight cap wobble → F9–F10 motionless slumped fungal mound.
