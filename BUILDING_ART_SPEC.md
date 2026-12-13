# Building Art & Nano Banana 3 Generation Specification

This document locks in the visual grammar, exact **2:1 isometric pixel-art geometry**, reference anchors, **Nano Banana 3** prompt & guide workflow, and Python anti-slop post-processing pipeline for **The Last Lantern** building assets. All new and rebuilt buildings must follow this specification.

---

## 1. Curated Reference Kit (`assets/buildings/style-reference/`)

Four reference images define the exact features to copy—and the ones to explicitly reject:

| File | Role | Features to Copy | Features to Reject |
| --- | --- | --- | --- |
| `ref-01-primary-crimson-turret.jpg` | **Primary Pixel-Art Craft Anchor** | Crisp 2:1 pixel steps (`2px H : 1px V`), scalloped overlapping roof tiles, warm golden-oak timber framing, ashlar grey masonry base, stone chimney & turret geometry, lush moss/vine clusters tucked into roof crevices, wooden entry steps, crisp 1px dark-tinted outlines, zero blur. | Do not copy the dark studio backdrop or watermark text. |
| `ref-03-chunky-nordic-blue.jpg` | **Secondary Silhouette & Chunkiness Anchor** | Clean geometric blockiness, bold readable gable beams and porch stairs, distinct shingle rows in a single dominant roof hue, tight pixel clusters with 1px dark silhouette outline. | Do not copy the grass/stone island pad beneath the house. |
| `ref-04-storybook-glowing-windows.jpg` | **Cozy Lighting & Charm Accent** | Warm glowing amber/yellow paned windows, gentle curved roof ridge / dormer silhouettes for specialty cottages and shops, cozy storybook proportions. | Do not copy the ground grass patch, painterly soft dithering, or low-contrast outlines. |
| `ref-02-silhouettes-medieval-stone.jpg` | **Architectural Silhouette & Modular Catalog ONLY** | Civic & defensive silhouettes (chapels, churches, gatehouses, crenellated walls, watchtowers) and clean footprint proportions. | **Never** copy its pre-rendered/painterly low-contrast texture or long baked ground cast shadows. |

---

## 2. Locked Visual & Technical Rules (Anti-Slop Standards)

### 2.1 Exact 2:1 Isometric Projection (`64×32` World Tiles)
- **Projection:** True orthographic **2:1 isometric** (`26.565°` dimetric angle — every horizontal diagonal steps strictly **2 pixels right/left per 1 pixel up/down**). Zero perspective vanishing-point convergence.
- **Native Pixel Density (`pixelsPerWorldPixel: 1`):** All new and rebuilt buildings MUST render at **1:1 native texel parity** with the `64×32` world tile grid (`pixelsPerWorldPixel` omitted or `1` in `*-animation.json`).
  - `1×1` tile diamond base = `64×32` px
  - `2×2` tile diamond base = `128×64` px (standard residential townhouse / workshop)
  - `3×2` tile diamond base = `160×80` px (rowhouse / hall)
  - `3×3` tile diamond base = `192×96` px (storage / manor)
  - `4×4` tile diamond base = `256×128` px (major shop / civic hall)
- **Vertical Integrity:** Wall corners, timber posts, window mullions, door frames, and chimneys stay **strictly vertical** (`90°`).
- **Threshold Alignment:** The entrance door and front stoop sit flush against the front-left (`SW`) or front-right (`SE`) road edge of the footprint diamond. Roof eaves and hanging signs may overhang slightly beyond the footprint.

### 2.2 Pixel Discipline, Outlines & Transparency
- **Zero Mixels / Zero Anti-Aliasing:** Every pixel sits on the native 1:1 grid. No soft gradients, no translucent fringe, no sub-pixel blur, no noisy 1px confetti dithering.
- **Outlines:** Crisp **1px dark-tinted silhouette outline** (deep warm charcoal/umber, e.g. `#1a1418`–`#281e1c`, darker than adjacent fill; never muddy grey). Interior material seams use darker selective shading rather than heavy black lines.
- **Isolated Transparent Sprite:** Pure transparent background. **No grass pad, no cobblestone base skirt, no long cast ground shadow, no grid lines.**
- **Contact Shadow:** Tuck a subtle 1–2px dark contact ambient occlusion edge directly beneath the stone foundation and entry stairs so the building grounds cleanly on cobble, grass, sandstone, or snow tiles.

### 2.3 Lighting, Windows & Material Palette
- **Light Direction:** Consistent **upper-left** light source across every building.
  - Front-left (`SW`) walls and upper-left roof planes receive warm lit midtones and stepped pixel highlights.
  - Front-right (`SE`) walls and under-eave recesses fall into cooler, deeper shadows.
- **Warm Living Glow:** Paned windows and entrance lanterns emit a cozy **warm amber/yellow glow** (inspired by `ref-04`), tying every building into *The Last Lantern* theme.
- **Shared Structural Materials:**
  - **Timber:** Warm golden/honey oak beams with short horizontal/vertical pixel wood-grain ticks.
  - **Stone:** Cool ashlar slate-grey blocks with dark mortar seams and irregular corner quoins.
  - **Plaster:** Weathered warm cream/off-white stucco between timber framing.
- **One Dominant Roof Color per Building Role:** Choose **one** clear roof hue per building so town silhouettes read instantly:
  - **Crimson / Burgundy** (`ref-01`) — Lanternhold inns, civic halls, prominent cottages
  - **Cobalt Blue** (`ref-03`) — Workshops, guilds, artisan cottages
  - **Slate Violet** (`ref-04`) — Alchemy, mystic shops, scholar cottages
  - **Terracotta / Rust** — Smithies, storage, granaries
  - **Forest Green** — Herbalists, market stalls, ranger lodges
- **Biome Overlays:**
  - **Lanternhold:** Lush green roof moss, creeping wall vines, flower boxes.
  - **Frostveil Town:** Thick crisp white/ice-blue snow caps on eaves/ridges, icicles, warm glowing hearths.
  - **Steppe Town:** Sun-bleached warm sandstone masonry, terracotta accents, dry desert trim.

---

## 3. Footprint Tiers & Static-First Pipeline

- **No cramped `1×1` houses.** Standard cottages/townhouses use **`2×2`** (or `3×2` for manors/rowhouses).
- **Static-First Verification:** Always generate and approve a **single static transparent PNG** + its **2:1 QA grid overlay preview** first. Only expand into a 5-frame `*-idle.png` strip (chimney smoke, lantern flicker, window shimmer, awning sway) once the static sprite passes visual sign-off.

---

## 4. Nano Banana 3 + Python Anti-Slop Pipeline

To prevent angle drift, mixels, and painterly "slop", every building goes through a strict 3-step pipeline using `tools/building_iso_pipeline.py`:

### Step 1: Generate the Exact 2:1 Footprint Guide
Run the guide generator for the target tile footprint (`W × H`):
```bash
python tools/building_iso_pipeline.py guide --tiles 2x2 --out art-drafts/guides/guide-2x2.png
```
This creates a crisp, high-resolution `1024×1024` orthographic **2:1 isometric diamond footprint guide** (exact `2:1` slope, vertical corner posts, highlighted front entrance edge, and flat `#FF00FF` chroma-key background) to pass directly to Nano Banana 3 alongside the style reference images.

### Step 2: Generate with Nano Banana 3 (`image-generator`)
Pass **three** visual inputs to Nano Banana 3:
1. `assets/buildings/style-reference/ref-01-primary-crimson-turret.jpg` (primary pixel-art craft & 2:1 step anchor)
2. `assets/buildings/style-reference/ref-03-chunky-nordic-blue.jpg` (chunky 2:1 silhouette & outline anchor)
3. The generated `guide-WxH.png` footprint template (geometry lock)
*(Optionally add `ref-04-storybook-glowing-windows.jpg` for curved-roof/glowing-window cottages, or `ref-02-silhouettes-medieval-stone.jpg` strictly for civic/church/gatehouse silhouette shapes.)*

Use the **Strict Nano Banana 3 Prompt Template** below verbatim, replacing only bracketed tokens.

### Step 3: Anti-Slop Post-Processing & QA Grid Overlay
Run the Python post-processor on the raw Nano Banana 3 output:
```bash
python tools/building_iso_pipeline.py process \
  --input art-drafts/raw/cottage-raw.png \
  --tiles 2x2 \
  --colors 48 \
  --out assets/buildings/cottage/cottage-v2.png \
  --qa-out art-drafts/qa/cottage-v2-qa.png
```
The script automatically:
1. Removes the solid chroma/studio backdrop via edge-connected flood fill + color-distance matte cleanup (zero halo fringe).
2. Crops tightly and downscales/snaps cleanly to **exact native 1:1 resolution** (`pixelsPerWorldPixel: 1`, where the building's base diamond spans `W×H` `64×32` world tiles) using block-mode / sharp nearest-cluster sampling to eliminate mixels and anti-aliasing.
3. Quantizes colors cleanly (default 40–48 colors) to kill soft AI gradients and preserve crisp pixel clusters.
4. Enforces a clean 1px dark-tinted silhouette outline (`#1c161a`) and strips stray 1px alpha speckles.
5. Computes exact `frameSize` and `groundAnchor` and writes a **QA Grid Overlay PNG** (`1×` and `2×` zoom) compositing the building directly onto a crisp `64×32` 2:1 isometric tile grid for immediate visual sign-off.

---

## 5. Strict Nano Banana 3 Prompt Template

```text
Create a crisp 2:1 isometric pixel-art game sprite of a [BUILDING_NAME] for a fantasy RPG town.

STRICT GEOMETRY & FOOTPRINT LOCK:
- Follow the exact 2:1 isometric diamond footprint and vertical corner alignment shown in the attached footprint guide image (strict 2:1 dimetric angle, 2 pixels horizontal for every 1 pixel vertical, true orthographic projection with ZERO perspective convergence).
- The building base must sit squarely inside the [W×H] isometric diamond footprint. All wall edges, timber posts, window frames, and chimneys must be strictly vertical.
- Place the front entrance door and steps flush on the front-left (SW) edge of the diamond footprint, with the secondary wall visible on the front-right (SE) side.
- Roof eaves, gables, and hanging trade signs may overhang naturally just past the footprint edges.

STRICT PIXEL-ART STYLE LOCK (NO SLOP / NO PAINTERLY BLUR):
- Match the exact crisp pixel-art craft of the crimson-roofed turret house reference (ref-01) and chunky blue-roofed Nordic cottage reference (ref-03): deliberate chunky pixel clusters, scalloped overlapping roof tiles, warm golden-oak timber framing with short grain marks, cool ashlar grey stone base blocks, and weathered cream plaster walls.
- Crisp 1-pixel dark-brown/charcoal silhouette outline around the entire building. Zero anti-aliasing, zero soft airbrush gradients, zero painterly blur, zero mixels.
- Consistent UPPER-LEFT light direction: front-left wall and upper-left roof slope are brightly lit with stepped pixel highlights; front-right wall and under-eave overhangs are in cooler deep shadow.
- Warm glowing amber-yellow paned windows (and a warm glowing lantern near the door) for cozy fantasy life.
- ONE dominant roof color: [ROOF_COLOR] tiled/shingled roof.
- Biome & architectural details: [BIOME_AND_PROPS_DETAILS].

BACKGROUND & ISOLATION CONSTRAINTS:
- Render ONLY the isolated building floating on a completely flat, solid uniform bright magenta (#FF00FF) background.
- DO NOT draw any grass patch, dirt island, cobblestone base pad, floor grid lines, ground shadow, cast shadow, sky, backdrop scenery, text, or watermarks.
- Keep only a tight 1-2px dark contact edge tucked directly under the stone foundation and steps.
```

---

## 6. QA Sign-Off Checklist

Before accepting any static building sprite or expanding it to a 5-frame `*-idle.png` strip:
- [ ] **2:1 Grid Match:** In the QA overlay PNG, both bottom wall edges track the `64×32` diamond lines cleanly with no angle drift.
- [ ] **Pixel Parity:** Individual pixels match the `64×32` ground tile scale (`pixelsPerWorldPixel: 1`); no mixels or blurry gradients.
- [ ] **Clean Silhouette:** Crisp 1px dark outline, zero magenta/grey edge halo, zero baked grass pad or long cast shadow.
- [ ] **Lighting & Readability:** Upper-left light reads clearly; roof color dominates; entrance door sits flush on the road edge; windows glow warmly.
