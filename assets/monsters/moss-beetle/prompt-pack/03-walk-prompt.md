# 03 · Walk Sheet (8 frames × 2 rows) — Moss Beetle (`moss-beetle`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Attach**: `style-reference-sheet.png` + `assets/monsters/moss-beetle/source/turnaround.png`  
**Save output to**: `assets/monsters/moss-beetle/source/walk.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Moss Beetle performing its WALK animation: 8-frame seamless locomotion cycle (8-frame steady insectoid scuttle with alternating tripod legs and subtle shell rock).

EXACT GRID LAYOUT (8 columns x 2 rows, evenly spaced cells, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 tripod-A planted (front-left, mid-right, rear-left down; others lifted) -> F2 tripod-A push, shell tilts slightly right -> F3 tripod-B swings forward -> F4 mid-transfer -> F5 tripod-B planted (front-right, mid-left, rear-right down; others lifted) -> F6 tripod-B push, shell tilts slightly left -> F7 tripod-A swings forward -> F8 smooth transfer back into F1.
IMPORTANT: Keep locomotion centered in each cell (in-place cycle, no horizontal drift across cells). Keep consistent silhouette scale across all 8 frames.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Moss Beetle (Emberstead Fields, Armored melee crawler):
- Silhouette: round domed rhino-beetle with a mossy shell ridge, short curved horn, six chunky pixel legs.
- Palette: dark olive-bronze carapace, patches of soft meadow moss on shell, dull iron mandibles, warm brown segmented legs.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
