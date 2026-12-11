# Building Art & Generation Specification

This document locks in the visual style, isometric alignment, footprint tiers, and prompt template for **The Last Lantern** building and market stall assets. Future asset generation passes must follow this specification.

## 1. Visual Style & Reference Pillars

Based on the reviewed building sprite sheet (anchor references: **blue-roofed timber house** at top-left for permanent buildings; **green-striped produce stall** in row 5 for small market assets):

| Principle | Specification |
| --- | --- |
| **Three-Quarter Isometric View** | True 2:1 isometric (`64×32` world tile ratio; `halfW = 32`, `halfH = 16`). Roof, entrance-facing wall, and one side wall are visible. Vertical posts, walls, and chimneys stay strictly vertical. Establish the door threshold and `groundAnchor` before detailing the sprite. |
| **Strong Silhouettes** | Compact, steep-roofed buildings with distinct rooflines (steep gables, round towers, low canvas stalls) recognizable before reading fine details. Façade details reinforce the building's purpose. |
| **One Dominant Roof Color** | One dominant roof color per building—**blue, rust/terracotta, violet, or green**—distinguishes individual shops. Shared warm timber, cream plaster, and cool slate-grey stone tie the set together, while striped awnings add contrast. |
| **Readable Pixel Texture** | Work at intended sprite resolution (`pixelsPerWorldPixel: 2` for `64×32` world tiles, or matched 1:1 scale). Crisp, deliberate pixel clusters with zero anti-aliasing or blur. Overlapping tile rows, short wood-grain marks on beams, and irregular stone clusters. Selective dark outlines; corners, eaves, and doorways carry the darkest pixels. Consistent **upper-left** light direction. |
| **Trade Props & Overhangs** | Give each shop one prominent hanging sign or rooftop/façade display (e.g., large fish, scales, crossed sword/shield, bottle rack). Place supporting props (barrels, crates, planters, A-frame boards) near the entrance and ground base. **Roof and awning overhangs may extend beyond the tile footprint**, and ground-level barrels/crates should be accounted for around the base. |
| **Transparent Background** | Export on a **transparent background** (no ground grid, no drop-shadow baked into a solid box, no UI text) so the building sits directly on the town tiles. |

## 2. Footprint & Scale Standards (Lanternhold Baseline)

- **World Grid:** `64×32` px isometric diamond tiles (`src/sim/iso.ts`), `pixelsPerWorldPixel: 2` (`src/game/buildingArt.ts`).
- **Threshold Alignment:** The entrance door threshold must sit flush against the adjacent road tile.
- **Scale Benchmark (First Pass):** Use **Workshop (`2×2`)** on the Lanternhold plaza (`gx: 15, gy: 3` in `src/sim/town.ts`) as the first generation pass to verify perspective, pixel density, and overhang behavior beside an existing `cottage` and a walking troop.
- **Static-First Pipeline:** Generate a **single static PNG** first for scale/perspective approval; expand to a 5-frame `*-idle.png` strip (chimney smoke, lantern glow, awning sway) only after the static sprite passes in-game review.

### Residential House Tiers (No 1×1 Houses)

- **Townhouse / Cottage (`2.5×2.5` visual footprint):** Standard multi-room timber-and-stone home (replacing cramped `1×1` cottages). Steep gable roof, flower boxes, side chimney, front stoop/threshold, and 1–2 base props (barrel, woodpile, planter).
- **Manor / Rowhouse (`3×2.5` visual footprint):** Two-story or L-wing family residence with dormer/loft, masonry ground floor, timber upper story, and small fenced yard or bench.

*(Note: In `src/sim/town.ts`, grid collision cells are integer `w × h`; `2.5×2.5` and `3×2.5` sprites align via `groundAnchor` and `footprint.centerOffset` while reserving integer grid clearance as needed.)*

## 3. Strict Generation Prompt Template

```text
Style & Reference Lock (Strict):
Match the compact, steep-roofed 2:1 isometric pixel-art style of The Last Lantern building reference sheet (top-left blue-roofed timber house for permanent buildings; row-5 green-striped produce stall for market stalls):
- Projection & Anchoring: Exact 2:1 isometric (64x32 tile ratio) three-quarter view showing roof, entrance-facing wall, and one side wall. Vertical posts and chimneys stay strictly vertical. Door threshold sits flush at the front road edge.
- Silhouette & Palette: Compact, steep roofline with ONE dominant roof color ([ROOF_COLOR]: blue / rust / violet / green). Share warm oak timber beams, weathered cream plaster, and irregular cool slate-grey stone clusters across the set. Add a contrasting striped canvas awning if appropriate.
- Pixel Discipline & Lighting: Crisp, deliberate pixel clusters with selective dark outlines (darkest pixels in corners, under eaves, and inside doorways). Overlapping roof tile rows, short wood-grain marks on beams, and stepped cel-shading from a consistent upper-left light source. Zero anti-aliasing, blur, or soft gradients.
- Trade Props & Overhangs: Include ONE prominent trade sign or façade display ([PROMINENT_SIGN]) plus grounded entrance/base props (barrels, crates, planters, or display bins). Roof eaves and awnings should overhang naturally beyond the footprint.
- Output Constraints: Single isolated building on a completely transparent background. No ground grid, no backdrop, no text labels or watermarks.

Asset to Generate: [BUILDING_NAME], [W×H] tile isometric footprint, [KEY_DETAILS_AND_PROPS].
```
