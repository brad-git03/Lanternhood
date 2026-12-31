// Gate Opening Controller (Phase 5 — Gates of Salvation, 3.30s–4.30s).
// Computes weighted cathedral door pivot/translation, exact central opening gap,
// and fullscreen concealment coverage so the scene switch is 100% hidden.

import { clamp, easeInOutCubic, easeOutCubic } from '../shared/seededRandom';
import type { CrusaderConfig } from './crusaderConfig';

export interface GateOpeningState {
  /** 0 before gate appears, 0..1 while gate solidifies & runes ignite bottom-to-top. */
  appearProgress: number;
  /** 0..1 bottom-to-top sacred inscription illumination along the closed doors. */
  runeIgnite: number;
  /** 0 = tightly sealed, 1 = fully swung open beyond viewport. */
  openProgress: number;
  /** Normalized half-width of the central revealed gap (0 = closed, 0.5+ = fully open). */
  gapHalfFrac: number;
  /** 0..1 estimated fullscreen gate + masonry concealment coverage. */
  coverage: number;
  /** True once gate has fully sealed the screen and the underlying scene can switch. */
  readyForSceneSwitch: boolean;
}

export function evaluateGateOpening(
  time: number,
  p5Start: number,
  p5End: number,
  cfg: CrusaderConfig,
): GateOpeningState {
  if (time < p5Start) {
    return {
      appearProgress: 0,
      runeIgnite: 0,
      openProgress: 0,
      gapHalfFrac: 0,
      coverage: 0,
      readyForSceneSwitch: false,
    };
  }

  const dur = Math.max(0.2, p5End - p5Start);
  const localT = clamp((time - p5Start) / dur);
  const openSpeed = clamp(cfg.gateOpenSpeed, 0.5, 1.8);

  // 0.00..0.24: Monumental gate & stone frame solidify to 100% opaque coverage
  // 0.16..0.44: Sacred markings ignite bottom-to-top, central seam glows bright gold
  // 0.42..1.00: Heavy weighted double doors swing outward left & right
  const appearProgress = easeOutCubic(clamp(localT / 0.24));
  const runeIgnite = easeInOutCubic(clamp((localT - 0.14) / 0.30));
  const rawOpen = clamp(((localT - 0.40) / 0.60) * openSpeed);
  // Heavy weighted easing: slow deliberate unsealing, then smooth authoritative swing
  const openProgress = rawOpen <= 0 ? 0 : Math.pow(easeInOutCubic(rawOpen), 1.18);

  const readyForSceneSwitch = localT >= 0.26;
  const gapHalfFrac = openProgress * 0.58;
  const coverage = appearProgress < 0.99 ? appearProgress : clamp(1 - openProgress * 1.15);

  return {
    appearProgress,
    runeIgnite,
    openProgress,
    gapHalfFrac,
    coverage,
    readyForSceneSwitch,
  };
}
