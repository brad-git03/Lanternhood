// Effect F: Soul Energy Transfer (Phases 4–6).
// Sends glowing emerald soul-energy pulses strictly along each capturing tendril's curved
// spine from tip -> body -> central ritual core, illuminating the tendril and shedding
// trailing spectral particles.

import { clamp, easeOutCubic } from '../shared/seededRandom';
import {
  addLight,
  addRadialGlow,
  drawPixelLine,
  drawSparkle,
  putPixel,
  type PixelSurface,
} from '../shared/screenEffects';
import type { EvaluatedTendril } from './livingTendrils';
import type { CompiledNecroPalette } from './necromancerConfig';
import type { SoulCaptureScheduler } from './soulCapture';

export interface EnergyTransferParams {
  cx: number;
  cy: number;
  harvestElapsed: number;
  /** 0..1 charge surge during Phase 6 right before Soul Ascension shockwave. */
  ascensionCharge: number;
  transferSpeed: number;
  glowIntensity: number;
}

export function renderSoulEnergyTransfers(
  surface: PixelSurface,
  palette: CompiledNecroPalette,
  tendrils: readonly EvaluatedTendril[],
  capture: SoulCaptureScheduler,
  p: EnergyTransferParams,
): void {
  const glow = clamp(p.glowIntensity, 0.2, 1.8);
  const speed = clamp(p.transferSpeed, 0.4, 2.0);

  // 1. Soul-capture drain pulses flowing along each capturing tendril's curved spine
  if (p.harvestElapsed > 0) {
    for (let i = 0; i < capture.assignments.length; i++) {
      const a = capture.assignments[i];
      if (p.harvestElapsed < a.captureAt) continue;

      const dur = Math.max(0.08, (a.drainEnd - a.captureAt) / speed);
      const dt = p.harvestElapsed - a.captureAt;
      if (dt > dur * 1.45) continue;

      const tendril = tendrils[a.tendrilId];
      if (!tendril || tendril.spine.length < 3) continue;

      // Two consecutive emerald energy packets travel along the spine from tip (u=1) toward mid-root (u=0.25)
      // then arc directly into the central ritual core!
      for (let pkt = 0; pkt < 2; pkt++) {
        const localT = (dt - pkt * dur * 0.28) / dur;
        if (localT < 0 || localT > 1) continue;

        const spine = tendril.spine;
        let px: number;
        let py: number;
        let prevX: number;
        let prevY: number;

        if (localT < 0.72) {
          // Follow exact curved spine from tip (1.0) down toward base (0.35)
          const spineFrac = 1.0 - (localT / 0.72) * 0.65;
          const idxF = clamp(spineFrac) * (spine.length - 1);
          const idx0 = Math.floor(idxF);
          const idx1 = Math.min(spine.length - 1, idx0 + 1);
          const frac = idxF - idx0;
          px = spine[idx0].x + (spine[idx1].x - spine[idx0].x) * frac;
          py = spine[idx0].y + (spine[idx1].y - spine[idx0].y) * frac;

          const prevIdx = Math.min(spine.length - 1, idx0 + 2);
          prevX = spine[prevIdx].x;
          prevY = spine[prevIdx].y;
        } else {
          // Leap from tendril body into the central ritual core
          const arcT = easeOutCubic((localT - 0.72) / 0.28);
          const launchPt = spine[Math.floor(0.35 * (spine.length - 1))];
          px = launchPt.x + (p.cx - launchPt.x) * arcT;
          py = launchPt.y + (p.cy - launchPt.y) * arcT;
          const prevArcT = Math.max(0, arcT - 0.18);
          prevX = launchPt.x + (p.cx - launchPt.x) * prevArcT;
          prevY = launchPt.y + (p.cy - launchPt.y) * prevArcT;
        }

        const intensity = Math.sin(localT * Math.PI);
        drawPixelLine(
          surface,
          prevX,
          prevY,
          px,
          py,
          palette.soulLight,
          0.95 * intensity,
          palette.spectralGreen,
          0.75 * intensity * glow,
        );
        drawSparkle(
          surface,
          px,
          py,
          pkt === 0 ? 3 : 2,
          palette.peakImpact,
          palette.spectralGreen,
          0.7 * intensity * glow,
        );
        addRadialGlow(surface, px, py, 12, palette.spectralGreen, 0.42 * intensity * glow);
      }
    }
  }

  // 2. Phase 6 Charge Surge: emerald energy races along ALL tendrils simultaneously into the core!
  if (p.ascensionCharge > 0.02 && p.ascensionCharge < 0.98) {
    const u = p.ascensionCharge;
    const surgeFade = Math.sin(u * Math.PI);
    for (let i = 0; i < tendrils.length; i++) {
      const spine = tendrils[i].spine;
      if (spine.length < 3) continue;
      // Travel from root (0) to tip (1) toward center
      const idx = Math.min(spine.length - 1, Math.floor(u * (spine.length - 1)));
      const prevIdx = Math.max(0, idx - 2);
      const cur = spine[idx];
      const prev = spine[prevIdx];
      drawPixelLine(
        surface,
        prev.x,
        prev.y,
        cur.x,
        cur.y,
        palette.soulLight,
        surgeFade,
        palette.spectralGreen,
        0.72 * surgeFade * glow,
      );
      putPixel(surface, cur.x, cur.y, palette.peakImpact, surgeFade);
      addLight(surface, cur.x, cur.y, palette.soulLight, 0.65 * surgeFade * glow);
    }
  }
}
