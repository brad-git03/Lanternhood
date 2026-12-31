# 05 · Cast Sheet (8 frames × 2 rows) — Kharok, the Sunscarred Colossus (`kharok`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Target sheet size**: `768×192` (`8` cols × `2` rows of `96×96` cells)  
**Attach**: `style-reference-sheet.png` + `assets/monsters/kharok/source/turnaround.png`  
**Save output to**: `assets/monsters/kharok/source/cast.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Kharok, the Sunscarred Colossus performing its CAST animation: 8-frame boss skill cast (crosses heavy stone gauntlets over glowing magma chest charging solar heat, then tears arms wide and slams both fists down on F5 release for Solar Rupture, recovering upright).

EXACT GRID LAYOUT (8 columns x 2 rows = 768x192 pixels, 96x96 per cell, evenly spaced, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 ready stance -> F2 gather/channel start -> F3 rising elemental charge -> F4 peak charge windup -> F5 SKILL RELEASE (commanding release pose, optional subtle pixel glow) -> F6 lingering release hold -> F7 recoil/settle -> F8 return to ready stance.
IMPORTANT: Frame 5 (index 4) MUST be the clear skill release pose (separate in-game FX overlays trigger on this frame).

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Kharok, the Sunscarred Colossus (Wild Bosses, Steppe Boss · Molten Sandstone Golem Colossus):
- Silhouette: massive broad-shouldered desert stone colossus filling a 96x96 pixel canvas: cracked sandstone monolith pauldrons, glowing magma chest seams, huge blocky stone slam-fists, horned desert-mask helm.
- Palette: weathered terracotta-ochre sandstone armor plates, scorched obsidian rock joints, blazing molten-gold magma fissures, glowing solar-amber eyes, crisp 1px dark ink outline.

BOSS SCALE & PIXEL DENSITY:
- Native cell size: 96x96 pixels per frame (matching this boss's monumental in-game scale).
- Keep the EXACT same crisp 1px dark outline and clean pixel-art cluster shading as style-reference-sheet.png (do NOT make it painterly or blurry).

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
