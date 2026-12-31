# 00 · 3D-Ready A-Pose Concept Prompt — Vaelthorn, the Antlered Gloam (`vaelthorn` · `144×144`)

**Generator**: Astra GPT 6.3 (or Nano Banana)  
**Purpose**: Feeds into 3D mesh/rig generation → crisp `144×144` cel-pixel boss sheets (`idle 6f`, `walk 8f`, `attack 10f`, `cast 8f`, `death 10f`).  
**Attach**: `style-reference-sheet.png`  
**Save output to**: `assets/monsters/vaelthorn/source/concept-3d.png`

---

## Prompt (Copy & Paste into Astra GPT 6.3)

```text
Create a clean, high-resolution, full-body 3D-modeling concept sheet of a single fantasy RPG boss character: Vaelthorn, the Antlered Gloam.

POSE & FRAMING (STRICT — REQUIRED FOR 3D AUTO-RIGGING):
- Single character only, centered, full body visible from top antler tips to root-hoof feet with margin around all edges.
- Strict front-facing orthographic view, standing upright in a symmetrical neutral A-POSE:
  - Both long clawed wooden arms angled ~35 degrees downward and clearly separated away from the torso (NO arms touching ribs or crossing body).
  - Both thick root-trunk legs straight and clearly separated (clear gap between thighs, knees, and feet).
  - Hands/claws open and relaxed downward, clearly separated from hips.
- NO perspective distortion, NO floating embers/leaves, NO ground platform, NO cast shadow.

CREATURE DESIGN — Vaelthorn, the Antlered Gloam (Gloamroot Forest Boss, 144x144 pixel scale):
- Proportions: Imposing towering cursed woodland stag-treant sovereign with bold readable silhouette (broad mossy bark shoulders, powerful trunk legs, towering crown).
- Head: Weathered bone-ivory stag skull mask framed by dark bark, glowing smoldering amber-gold eyes, and a massive symmetrical branching crown of thorny bone-ivory antlers.
- Torso & Shoulders: Gnarled charcoal-bark torso draped in a thick layered dark forest-moss shoulder mantle, with a glowing smoldering amber-gold hollow heart core visible in the chest ribcage.
- Arms & Legs: Twisted dark-bark forearms ending in broad wooden claw gauntlets, sturdy bark greaves and cloven root-hoof boots.

SHADING & TEXTURE (CRITICAL FOR CLEAN 3D-TO-PIXEL CONVERSION):
- Clean stylized 3D game-asset / hand-painted matte clay-cel aesthetic with bold simplified bark planes and moss clumps (avoid tiny noisy twigs or translucent strands).
- Even, soft, flat studio lighting with NO harsh dark shadows baked onto the character.
- Earthy twilight palette matching the attached style reference: dark charcoal bark, muted deep forest moss, weathered bone-ivory antlers, warm smoldering amber-gold core/eyes.
- Solid flat pure light-gray/white background (#F4F4F4), zero text, zero labels, zero vignette.
```

---

## Body-Only Animation Direction (NO Baked VFX / NO Amber Fire or Rune Particles)

> **STRICT RULE**: Animate **body & skeleton mechanics ONLY** — zero fire eruptions, zero floating embers, zero slash smears, zero ground cracks. In-game VFX overlays trigger separately on `impactIndex` / `releaseIndex`.

- **`idle` (6f loop)**: Looming heavy breathing — broad mossy shoulders rise slightly on F2–F4 while clawed arms hang heavy and antler crown nods gently; settles to F1 on F5–F6.
- **`walk` (8f loop)**: Ominous heavy stalking stride — F1 right root-hoof plants heavy → F2 weight settles low → F3–F4 left leg swings forward with opposite arm counter-swing → F5 left root-hoof plants heavy → F6 weight settles → F7–F8 right leg swings through into F1.
- **`attack` (10f once · `impactIndex: 4` = F5) — *Sweeping Root-Claw Cleave & Antler Gore***:
  - **F1**: Looming ready stance.
  - **F2–F3**: Torso twists hard to the right; massive right clawed arm draws wide back behind the hip; antlered head lowers menacingly.
  - **F4**: Coiled apex windup — weight loaded on back foot, right claw cocked wide, left arm braced forward.
  - **F5 (IMPACT)**: Torso whips violently forward-left as the huge right clawed arm rips horizontally across the front in a sweeping cleave while the horned head thrusts forward.
  - **F6–F7**: Heavy follow-through — right arm swept fully across the left side, shoulders hunched into the strike.
  - **F8–F10**: Torso untwists, right arm drops back to side, towering frame rises back to F1.
- **`cast` (8f once · `releaseIndex: 4` = F5) — *Antler Invocation & Twin-Fist Earth Slam***:
  - **F1**: Ready stance.
  - **F2–F4**: Throws antlered head skyward and hoists BOTH clawed arms high overhead, chest arched open.
  - **F5 (RELEASE)**: Slams BOTH gnarled fists straight down into the ground in front of its feet, knees deeply bent and antlers pitched forward (no fire FX drawn).
  - **F6**: Hold heavy ground-slam posture.
  - **F7–F8**: Pushes off the ground and rises upright to F1.
- **`death` (10f hold-last)**: F1–F2 torso jerks back clutching chest → F3–F4 knees buckle inward → F5 drops heavily to both knees → F6–F7 towering antlered frame crashes forward flat onto the forest floor → F8 small settle → F9–F10 motionless splintered heap.
