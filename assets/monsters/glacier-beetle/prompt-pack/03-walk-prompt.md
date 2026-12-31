# 03 · Walk Sheet (8 frames × 2 rows) — Glacier Beetle (`glacier-beetle`)

**Generator**: Nano Banana (primary) · **Fallback**: Astra GPT 6.3  
**Attach**: `style-reference-sheet.png` + `assets/monsters/glacier-beetle/source/turnaround.png`  
**Save output to**: `assets/monsters/glacier-beetle/source/walk.png`

---

## Prompt (Copy & Paste)

```text
Create a strict pixel-art sprite sheet for Glacier Beetle performing its WALK animation: 8-frame seamless locomotion cycle (8-frame steady alternating tripod beetle scuttle).

EXACT GRID LAYOUT (8 columns x 2 rows, evenly spaced cells, NO borders or grid lines):
- Row 1 (top): 8 frames facing Front-Right 3/4 isometric view (SE, looking down-right)
- Row 2 (bottom): 8 frames facing Back-Right 3/4 isometric view (NE, looking up-right)
(Left-facing SW and NW rows will be mirrored automatically by our packer.)

FRAME-BY-FRAME BEATS (left to right, Frame 1 to Frame 8):
F1 tripod-A planted (front-left, mid-right, rear-left down) -> F2 push forward -> F3 tripod-B swings -> F4 mid-transfer -> F5 tripod-B planted (front-right, mid-left, rear-right down) -> F6 push forward -> F7 tripod-A swings -> F8 smooth transfer into F1.
IMPORTANT: Keep locomotion centered in each cell (in-place cycle, no horizontal drift across cells). Keep consistent silhouette scale across all 8 frames.

STYLE LOCK (match attached style-reference-sheet.png — Crypt Skeleton & Earthliar):
- 2D isometric 3/4 view RPG pixel art sprite, chibi-compact readable proportions.
- Crisp 1px dark ink outline (#1B1418), hard pixel clusters, 3-4 earthy shading tones per material.
- STRICTLY NO anti-aliasing, NO soft gradients, NO motion blur, NO drop shadows on the background.
- Solid flat pure magenta background (#FF00FF) for clean chroma-key extraction.
- Keep the exact same creature scale, head-to-body ratio, and palette across EVERY frame.

CREATURE DESIGN — Glacier Beetle (Frostveil Field, Heavy ice-shell crawler):
- Silhouette: stocky armored tundra beetle with jagged glacier-crystal shell, stubby frost horn, and six sturdy legs.
- Palette: deep glacial-blue faceted carapace, translucent pale-cyan crystal ridge spikes, dark steel-blue legs, glowing ice-white eyes.

Match the exact creature design and colors from the attached turnaround reference.
Keep every frame identically scaled and centered in its column cell.
No text, no numbers, no grid lines, no ground shadow. Pure flat #FF00FF magenta background.
```
