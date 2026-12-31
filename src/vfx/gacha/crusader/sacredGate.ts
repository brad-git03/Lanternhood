// Sacred Gate Renderer (Phase 5 — Gates of Salvation, 3.30s–4.30s).
// Renders two monumental, richly textured dark-bronze & antique-gold cathedral doors
// with vertical iron-bound timber/bronze ribs, hammered brass studs, delicate glowing
// Gothic arch & cross filigree, forged strap hinges, chiseled stone sanctuary pillars
// with warm flickering sconces, and 100% seamless edge-to-edge sealing before opening.

import { clamp, randHash } from '../shared/seededRandom';
import {
  BAYER4,
  PixelSurface,
  addLight,
  addRadialGlow,
  drawLine,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { CrusaderConfig, CrusaderPaletteU32 } from './crusaderConfig';
import type { GateOpeningState } from './gateOpening';

export function renderSacredGate(
  surface: PixelSurface,
  gate: GateOpeningState,
  cfg: CrusaderConfig,
  pal: CrusaderPaletteU32,
  time = 0,
): void {
  if (gate.appearProgress <= 0.01 || gate.openProgress >= 0.99) return;

  const { w, h } = surface;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const appear = gate.appearProgress;
  const open = gate.openProgress;
  const ignite = gate.runeIgnite;

  const gapHalfPx = Math.round(gate.gapHalfFrac * w);
  // Ensure each closed door + its outer stone jamb reaches past the canvas edge (100% seal!)
  const doorFullW = Math.ceil(w * 0.52);
  const doorForeshorten = clamp(1 - open * 0.34, 0.52, 1);
  const doorVisW = Math.round(doorFullW * doorForeshorten);
  const frameFade = clamp(1 - Math.max(0, open - 0.58) / 0.42);

  for (const side of [-1, 1] as const) {
    const innerX = side === -1 ? cx - gapHalfPx : cx + gapHalfPx;
    const outerX = side === -1 ? innerX - doorVisW : innerX + doorVisW;
    const xStart = Math.max(0, Math.floor(Math.min(innerX, outerX)));
    const xEnd = Math.min(w - 1, Math.ceil(Math.max(innerX, outerX)));
    if (xEnd < xStart) continue;

    for (let y = 0; y < h; y++) {
      const ny = y / h;
      const fromBottom = 1 - ny;
      const runeLit = clamp((ignite * 1.28 - fromBottom) / 0.24);
      const qy = (y >> 1) * 59;

      for (let x = xStart; x <= xEnd; x++) {
        if (appear < 0.98 && appear <= BAYER4[((y & 3) << 2) | (x & 3)]) continue;

        const u = clamp(Math.abs(x - innerX) / Math.max(1, doorVisW));
        const qx = x >> 1;
        const grain = randHash(cfg.seed + qx * 23 + qy) * 0.22 - 0.11;
        const bayer = BAYER4[((y & 3) << 2) | (x & 3)];

        // Architectural zones
        const isSeamGlow = u < 0.025;
        const isSeamMolding = u >= 0.025 && u < 0.075;
        const isOuterStonePillar = u > 0.80;
        const isDoorFrame =
          (u >= 0.075 && u < 0.125) ||
          (u > 0.72 && u <= 0.80) ||
          ny < 0.085 ||
          ny > 0.915;

        // Forged iron strap hinges with rivets
        const hingeBand = Math.abs(ny - 0.22) < 0.028 || Math.abs(ny - 0.77) < 0.028;
        const isHinge = u > 0.56 && u <= 0.80 && hingeBand;
        const isHingeBolt = isHinge && Math.abs(((u * 26) % 1) - 0.5) < 0.16 && Math.abs(((ny - (ny < 0.5 ? 0.22 : 0.77)) * 40)) < 0.5;

        // Recessed Gothic panel interior
        const panelU = (u - 0.145) / 0.55;
        const inPanel = panelU > 0.03 && panelU < 0.97 && ny > 0.12 && ny < 0.88;
        const isPanelGroove =
          inPanel &&
          (panelU < 0.065 || panelU > 0.935 || ny < 0.145 || ny > 0.855);

        // Delicate antique-gold Gothic tracery (thin 2px etched cross + pointed lancet arch)
        const isThinCross =
          inPanel &&
          ((Math.abs(panelU - 0.5) < 0.028 && ny > 0.20 && ny < 0.80) ||
            (Math.abs(ny - 0.42) < 0.022 && panelU > 0.20 && panelU < 0.80));
        // Pointed Gothic arch curve using aspect-corrected distance
        const archDx = (panelU - 0.5) * 1.15;
        const archDy = (ny - 0.36) * 1.65;
        const isGothicArch =
          inPanel &&
          ny < 0.55 &&
          Math.abs(Math.hypot(archDx, archDy) - 0.38) < 0.026;
        // Diamond boss studs along frame
        const isFrameStud =
          isDoorFrame &&
          !isOuterStonePillar &&
          Math.abs(((ny * 12) % 1) - 0.5) < 0.12 &&
          Math.abs(u - 0.10) < 0.015;

        // Central split circular sanctuary medallion
        const medDist = Math.hypot((x - innerX) / (Math.min(w, h) * 0.22 * doorForeshorten), (y - cy) / (Math.min(w, h) * 0.22));
        const isMedallionRim = Math.abs(medDist - 0.92) < 0.065 || Math.abs(medDist - 0.64) < 0.045;

        let col: number;
        let lightK = 0;

        if (isSeamGlow) {
          col = mixU32(pal.metal, pal.peak, 0.3 + ignite * 0.7);
          lightK = (0.35 + ignite * 0.65) * cfg.divineGlow;
        } else if (isOuterStonePillar) {
          if (frameFade < 0.98 && frameFade <= bayer) continue;
          // Chiseled ancient masonry stone blocks with beveled highlights & mortar cracks
          const rowIdx = Math.floor(y / 24);
          const bx = (x + (rowIdx & 1) * 16) % 32;
          const by = y % 24;
          const isMortar = bx < 2 || by < 2;
          const isBlockTop = by === 2 || bx === 2;
          // Warm flickering wall-sconce torch glow near upper third of stone pillars
          const sconceDist = Math.hypot((u - 0.89) * 140, (ny - 0.26) * 260);
          const sconceFlicker = 0.85 + 0.15 * Math.sin(time * 11 + side * 2);
          const sconceLit = clamp(1 - sconceDist / 58) * sconceFlicker;

          if (isMortar) {
            col = pal.dark;
          } else if (isBlockTop) {
            col = mixU32(pal.bronze, pal.metal, 0.2 + sconceLit * 0.65);
          } else {
            const shade = clamp(0.45 + grain + sconceLit * 0.55);
            col = shade > 0.72 + bayer * 0.15 ? pal.gold : shade > 0.42 + bayer * 0.15 ? pal.bronze : pal.stone;
          }
          if (sconceLit > 0.1) {
            lightK = sconceLit * 0.45;
          }
        } else if (isHingeBolt) {
          col = pal.radiant;
          lightK = 0.25;
        } else if (isHinge) {
          const topEdge = Math.abs(ny - (ny < 0.5 ? 0.195 : 0.745)) < 0.008;
          col = topEdge ? pal.metal : pal.stone;
          lightK = topEdge ? 0.18 : 0;
        } else if (isThinCross || isGothicArch || isMedallionRim) {
          // Delicate antique-gold etched filigree that ignites warm gold bottom-to-top
          col = mixU32(pal.gold, pal.divine, 0.25 + runeLit * 0.65);
          if (runeLit > 0.75) col = mixU32(col, pal.peak, (runeLit - 0.75) * 2.2);
          lightK = (0.12 + runeLit * 0.62) * cfg.divineGlow;
        } else if (isFrameStud) {
          col = pal.divine;
          lightK = 0.28;
        } else if (isSeamMolding || isDoorFrame) {
          const lit = clamp(0.55 - u * 0.25 + grain);
          col = lit > 0.62 + bayer * 0.15 ? pal.metal : lit > 0.38 ? pal.gold : pal.bronze;
          lightK = isSeamMolding ? ignite * 0.28 : 0.04;
        } else if (isPanelGroove) {
          col = pal.dark;
        } else {
          // Vertical forged-bronze & aged dark-wood ribbed planks with pixel grain
          const plankSeam = (Math.floor(u * 42) % 6) === 0;
          if (plankSeam) {
            col = pal.dark;
          } else {
            const shade = clamp(0.44 - u * 0.22 + grain + ignite * 0.12 * (1 - u));
            col = shade > 0.58 + bayer * 0.15 ? pal.bronze : shade > 0.28 + bayer * 0.15 ? pal.stone : pal.dark;
          }
        }

        putPixel(surface, x, y, col, 1);
        if (lightK > 0.04) {
          addLight(surface, x, y, pal.divine, lightK);
        }
      }
    }

    // Subtle warm sanctuary torch sconce flame on each outer stone pillar
    if (frameFade > 0.2) {
      const sx = side === -1 ? Math.max(8, innerX - doorVisW * 0.89) : Math.min(w - 8, innerX + doorVisW * 0.89);
      const sy = h * 0.26;
      const flick = 0.85 + 0.15 * Math.sin(time * 13 + side);
      addRadialGlow(surface, sx, sy, 22, pal.divine, 0.55 * flick * frameFade);
    }
  }

  // Radiant golden seam light beam while sealed & just beginning to unseal
  if (open < 0.45 && ignite > 0.05) {
    const seamGlow = ignite * (1 - open * 1.4) * appear;
    drawLine(surface, cx, 0, cx, h, pal.peak, Math.max(2, Math.round(2 + seamGlow * 4)), clamp(seamGlow));
    addRadialGlow(surface, cx, cy, 40 + seamGlow * 44, pal.radiant, seamGlow * 0.82 * cfg.divineGlow);
  }
}
