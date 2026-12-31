# 00 · 3D-Ready Concept Prompt — Basilisk (`two-headed-serpent` · `96×96`)

**Generator**: Astra GPT 6.3 (or Nano Banana)  
**Purpose**: Feeds into 3D mesh/rig generation → crisp `96×96` cel-pixel boss sheets (`idle 6f`, `walk 8f`, `attack 10f`, `cast 8f`, `death 10f`).  
**Attach**: `style-reference-sheet.png`  
**Save output to**: `assets/monsters/two-headed-serpent/source/concept-3d.png`

---

## Prompt (Copy & Paste into Astra GPT 6.3)

```text
Create a clean, high-resolution, full-body 3D-modeling concept sheet of a single fantasy RPG boss character: Basilisk, the Two-Headed Fire & Ice Serpent.

POSE & FRAMING (STRICT — REQUIRED FOR 3D MODELING & RIGGING):
- Single creature only, centered, full body visible from horned crests to coiled tail base with clean margin around all edges.
- Strict front-facing orthographic view, symmetrical regal posture:
  - Heavy armored coiled serpent lower body planted cleanly at the base.
  - TWO distinct, clearly separated sinuous necks rising upward and outward in a symmetrical Y-shape (clear gap between the left neck/head and right neck/head — NO overlapping heads or intertwined necks).
  - Both horned serpent heads facing straight forward, jaws slightly parted.
- NO perspective distortion, NO fire/ice breath particles floating around, NO ground platform, NO cast shadow.

CREATURE DESIGN — Basilisk (Emberstead Fields Boss, 96x96 pixel scale):
- Proportions: Monumental chunky RPG boss silhouette with bold readable shapes (matching the chunky clarity of the attached style reference).
- Body: Deep obsidian-slate armored scales with pale ash-gray segmented underbelly plates and ridged spine crests.
- Left Head (Fire): Crowned with jagged ember-orange/gold horns, glowing molten-amber eyes, and warm burnt-orange throat scales.
- Right Head (Ice): Crowned with faceted glacial-cyan crystal horns, glowing ice-white eyes, and pale frost-blue throat scales.

SHADING & TEXTURE (CRITICAL FOR CLEAN 3D-TO-PIXEL CONVERSION):
- Clean stylized 3D game-asset / hand-painted matte clay-cel aesthetic with bold simplified scales and plates (avoid noisy micro-details).
- Even, soft, flat studio lighting with NO harsh dark cast shadows baked onto the creature.
- Solid flat pure light-gray/white background (#F4F4F4), zero text, zero labels, zero vignette.
```

---

## Body-Only Animation Direction (NO Baked VFX / NO Fire or Ice Particles)

> **STRICT RULE**: Animate **body & skeleton mechanics ONLY** — zero fire breath, zero frost mist, zero glowing trails, zero ground cracks. In-game VFX overlays trigger separately on `impactIndex` / `releaseIndex`.

- **`idle` (6f loop)**: Coiled base stays planted; both sinuous necks sway gently in slow figure-8 counterbalance (F1 neutral → F3 slight inhale/chest lift, heads dip slightly → F6 settle to F1).
- **`walk` (8f loop)**: Heavy regal S-curve serpent slither — F1 coil pushes right while both heads counterbalance left → F3 mid-coil sweeps forward → F5 reverse S-curve pushes left while both heads counterbalance right → F7 tail gathers cleanly into F1.
- **`attack` (10f once · `impactIndex: 4` = F5) — *Staggered Twin-Fang Cross-Bite***:
  - **F1**: Regal coiled ready stance.
  - **F2–F3**: Both necks pull far back and flare apart in taut S-coils (Fire head high-left, Ice head low-right), jaws opening wide.
  - **F4**: Coiled apex tension — upper torso leans back, fangs bared.
  - **F5 (IMPACT)**: Explosive forward lunge — both necks whip straight forward-down in a crossed double-fang bite while upper torso thrusts forward.
  - **F6–F7**: Jaws clamp shut at full forward extension, holding bite weight.
  - **F8–F10**: Necks pull smoothly back and curl upright into F1 ready stance.
- **`cast` (8f once · `releaseIndex: 4` = F5) — *Twin-Maw Elemental Roar***:
  - **F1**: Ready stance.
  - **F2–F4**: Both necks rear straight up and arch back in a deep inhale, hoods/crests flaring, jaws opening wide.
  - **F5 (RELEASE)**: Both heads crane forward-level with jaws locked wide open in a roaring breath posture (no breath FX drawn).
  - **F6**: Hold roaring release posture.
  - **F7–F8**: Jaws snap shut and necks settle back to F1.
- **`death` (10f hold-last)**: F1–F2 violent recoil backward → F3–F4 necks go slack and droop outward → F5–F7 heavy coils slump flat onto the ground, both heads thudding down → F8 slight tail twitch → F9–F10 motionless defeated pile.
