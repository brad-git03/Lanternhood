// Ornamental Section Animation (Phase 6 — The Final Flourish, 3.30s–3.90s).
// Animates the 12 elongated ornamental dark-navy velvet & silver-filigree fan
// sections opening gracefully from center outward, with metallic spine ribs,
// champagne-gold trim, and accurate live coverage reporting.

import { clamp, easeInOutCubic } from '../shared/seededRandom';
import type { FencerConfig } from './fencerConfig';
import type { FanRevealModel } from './fanReveal';

export interface FanAnimationState {
  /** 0..1 estimated fullscreen coverage (1.0 when sealed, smoothly drops to 0.0 as blades open). */
  coverage: number;
}

export function renderFanSectionsCanvas(
  ctx: CanvasRenderingContext2D,
  foregroundCanvas: HTMLCanvasElement,
  model: FanRevealModel,
  openProgress: number,
  cfg: FencerConfig,
): FanAnimationState {
  const u = clamp(openProgress);
  if (u >= 0.995) return { coverage: 0 };

  const angleMul = cfg.reducedMotion ? 0.22 : cfg.fanOpenAngle;
  const edgeBright = clamp(cfg.edgeBrightness, 0.3, 1.8);
  const slideMax = Math.hypot(foregroundCanvas.width, foregroundCanvas.height) * 0.62;
  let remainingCover = 0;

  for (const sec of model.sections) {
    const localU = clamp((u - sec.delay) / Math.max(0.18, 1 - sec.delay));
    const ease = easeInOutCubic(localU);
    const alpha = localU < 0.62 ? 1 : clamp(1 - (localU - 0.62) / 0.38);
    if (alpha <= 0.01) continue;
    remainingCover += (1 - ease) * alpha;

    const dx = Math.cos(sec.midAngle) * ease * slideMax;
    const dy = Math.sin(sec.midAngle) * ease * slideMax;
    const rot = sec.side * ease * 0.62 * angleMul;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(sec.pivotX + dx, sec.pivotY + dy);
    ctx.rotate(rot);
    ctx.translate(-sec.pivotX, -sec.pivotY);

    ctx.beginPath();
    ctx.moveTo(sec.points[0].x, sec.points[0].y);
    ctx.lineTo(sec.points[1].x, sec.points[1].y);
    ctx.lineTo(sec.points[2].x, sec.points[2].y);
    ctx.closePath();
    ctx.clip();

    // 1. Captured royal-navy velvet foreground texture
    ctx.drawImage(foregroundCanvas, 0, 0);

    // 2. Ornate central spine filigree rib running down each fan blade
    const midOuterX = (sec.points[1].x + sec.points[2].x) * 0.5;
    const midOuterY = (sec.points[1].y + sec.points[2].y) * 0.5;
    ctx.beginPath();
    ctx.moveTo(sec.points[0].x, sec.points[0].y);
    ctx.lineTo(midOuterX, midOuterY);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(214, 183, 122, 0.42)';
    ctx.stroke();

    // 3. Double-bordered polished silver & champagne-gold ornamental blade edges
    ctx.lineWidth = 3;
    ctx.strokeStyle = cfg.palette.gold;
    ctx.globalAlpha = alpha * clamp((0.32 + ease * 0.55) * edgeBright);
    ctx.stroke();

    ctx.lineWidth = 1.5;
    ctx.strokeStyle = cfg.palette.peak;
    ctx.globalAlpha = alpha * clamp((0.45 + ease * 0.55) * edgeBright);
    ctx.stroke();

    ctx.restore();
  }

  return { coverage: clamp(remainingCover / Math.max(1, model.sections.length)) };
}
