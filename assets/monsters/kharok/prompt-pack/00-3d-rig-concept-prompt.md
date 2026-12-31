# 00 · 3D-Ready A-Pose Concept Prompt — Kharok, the Sunscarred Colossus (`kharok`)

**Generator**: Astra GPT 6.3 (or Nano Banana)  
**Purpose**: Feeds directly into **Blender MCP `generate_3d` → `rig_model(rig_type="biped")` → orthographic cel-pixel renderer** (`96×96` final boss sprites).  
**Attach**: `style-reference-sheet.png` *(for palette warmth & chunky chibi-boss silhouette readability ONLY — output must be clean high-res 3D-ready concept art, NOT a tiny pixel grid)*  
**Save output to**: `assets/monsters/kharok/source/concept-3d.png`

---

## Prompt (Copy & Paste into Astra GPT 6.3)

```text
Create a clean, high-resolution, full-body 3D-modeling concept sheet of a single fantasy RPG boss character: Kharok, the Sunscarred Colossus.

POSE & FRAMING (STRICT — REQUIRED FOR 3D AUTO-RIGGING):
- Single character only, centered, full body visible from horned crown to stone feet with margin around all edges.
- Strict front-facing orthographic view, standing upright in a symmetrical neutral A-POSE:
  - Both arms angled ~35 degrees downward and clearly separated away from the torso (NO arms touching ribs or crossing body).
  - Both legs straight and slightly apart (clear gap between thighs, knees, and feet).
  - Both massive stone fists open or relaxed downward, facing forward/inward, clearly separated from hips.
- NO perspective distortion, NO action pose, NO ground platform, NO dust/fire particles floating around the body, NO cast shadow.

CREATURE DESIGN — Kharok, the Sunscarred Colossus (Sunscar Steppe Boss):
- Proportions: Compact, monumental chunky RPG boss silhouette (broad massive shoulders, thick sturdy legs, readable at 96x96 pixel scale — matching the bold readable proportions of the attached style reference).
- Head: Fierce carved sandstone monolith horned desert-mask helm with glowing solar-amber eyes.
- Torso & Arms: Heavy weathered terracotta-ochre sandstone armor plates over scorched obsidian-dark rock joints, with blazing molten-gold magma fissures glowing in the chest seams and forearms, oversized blocky stone slam-gauntlets.
- Legs: Thick pillar-like sandstone greaves and flat heavy stone boots.

SHADING & TEXTURE (CRITICAL FOR CLEAN 3D-TO-PIXEL CONVERSION):
- Clean stylized 3D game-asset / hand-painted matte clay-cel aesthetic with bold simplified shapes (avoid tiny noisy cracks or hyper-realistic grime).
- Even, soft, flat studio lighting with NO harsh dark shadows baked onto the character.
- Warm earthy palette matching the attached style reference: terracotta-ochre sandstone, dark espresso-obsidian rock joints, muted bronze trim, bright molten-gold magma accents.
- Solid flat pure light-gray/white background (#F4F4F4), zero text, zero labels, zero vignette.
```

---

## Next Step After Saving `concept-3d.png`
Tell me **"Kharok 3D concept is ready"** and I will:
1. Run Blender MCP `generate_3d` on `assets/monsters/kharok/source/concept-3d.png`
2. Run Blender MCP `rig_model(rig_type="biped")` to build Kharok's real 3D skeleton
3. Keyframe smooth 3D clips (`idle 6f`, `walk 8f`, `attack 10f`, `cast 8f`, `death 10f`) and render crisp `96×96` cel-shaded 4-dir pixel sheets with 1px dark outlines + `qa-preview.html`!
