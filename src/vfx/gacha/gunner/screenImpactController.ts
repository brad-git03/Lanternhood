// Multi-Impact Screen Controller (Phase 3–5).
// Schedules the 3 cinematic barrage shots (Crossfire, Ricochet, Center Lock),
// renders highly detailed pixel-art bullet shot holes (irregular punched core,
// molten inner lip, peeled-back steel petals, powder-burn soot halo, concentric
// stress spiderweb rings, forked jagged cracks, chipped spalls, and hot smoke wisps),
// and exposes exact impact coordinates & fracture lines to the Ballistic Screen Rupture.

import { SeededRandom, clamp, easeOutCubic, randHash } from '../shared/seededRandom';
import {
  BAYER4,
  PixelSurface,
  addLight,
  addRadialGlow,
  blendPixel,
  drawLine,
  fillDisc,
  mixU32,
  putPixel,
} from '../shared/screenEffects';
import type { GunnerConfig, GunnerPaletteU32 } from './gunnerConfig';
import { BallisticShotSpec, renderStraightShot } from './ballisticProjectile';
import { renderRicochetShot } from './cinematicRicochet';

export interface CrackBranch {
  points: { x: number; y: number }[];
  /** Optional secondary fork splitting off mid-branch. */
  fork?: { x: number; y: number }[];
}

export interface MetalPetal {
  angle: number;
  width: number;
  length: number;
  lit: boolean;
}

export interface ChipSpall {
  ox: number;
  oy: number;
  r: number;
}

export interface PersistentImpact {
  id: string;
  x: number;
  y: number;
  radius: number;
  activateAt: number;
  isCenter: boolean;
  cracks: CrackBranch[];
  petals: MetalPetal[];
  spalls: ChipSpall[];
  stressRings: number[];
}

export interface GunnerBarrageModel {
  shots: BallisticShotSpec[];
  impacts: PersistentImpact[];
}

export function getGunnerShots(cfg: GunnerConfig): BallisticShotSpec[] {
  const all: BallisticShotSpec[] = [
    {
      id: 'shot-1-crossfire',
      index: 1,
      fireAt: 1.44,
      travelDuration: 0.14,
      startNx: 0.02,
      startNy: 0.62,
      endNx: 0.72,
      endNy: 0.30,
    },
    {
      id: 'shot-2-ricochet',
      index: 2,
      fireAt: 1.72,
      travelDuration: 0.22,
      startNx: 0.98,
      startNy: 0.26,
      ricochetNx: 0.67,
      ricochetNy: 0.72,
      ricochetFrac: 0.46,
      endNx: 0.27,
      endNy: 0.67,
    },
    {
      id: 'shot-3-center',
      index: 3,
      fireAt: 2.08,
      travelDuration: 0.13,
      startNx: 0.14,
      startNy: 0.12,
      endNx: 0.50,
      endNy: 0.49,
    },
  ];
  const count = clamp(Math.round(cfg.shotCount), 1, 3);
  return all.slice(0, count);
}

function buildCrackBranches(
  cx: number,
  cy: number,
  branchCount: number,
  maxLen: number,
  rng: SeededRandom,
): CrackBranch[] {
  const branches: CrackBranch[] = [];
  for (let i = 0; i < branchCount; i++) {
    const baseAng = (i / branchCount) * Math.PI * 2 + rng.range(-0.24, 0.24);
    const len = maxLen * rng.range(0.62, 1.18);
    const segs = 5;
    const pts: { x: number; y: number }[] = [{ x: cx, y: cy }];
    let px = cx;
    let py = cy;
    let ang = baseAng;
    for (let s = 1; s <= segs; s++) {
      ang += rng.range(-0.34, 0.34);
      const step = len / segs;
      px += Math.cos(ang) * step;
      py += Math.sin(ang) * step;
      pts.push({ x: px, y: py });
    }

    // Add a sharp secondary fork splitting off segment 2 or 3 on ~75% of branches
    let fork: { x: number; y: number }[] | undefined;
    if (rng.next() < 0.78) {
      const origin = pts[2];
      const forkAng = baseAng + (rng.next() < 0.5 ? 1 : -1) * rng.range(0.45, 0.85);
      const fLen = len * rng.range(0.28, 0.48);
      const midX = origin.x + Math.cos(forkAng) * (fLen * 0.55);
      const midY = origin.y + Math.sin(forkAng) * (fLen * 0.55);
      const endAng = forkAng + rng.range(-0.3, 0.3);
      fork = [
        origin,
        { x: midX, y: midY },
        { x: midX + Math.cos(endAng) * (fLen * 0.45), y: midY + Math.sin(endAng) * (fLen * 0.45) },
      ];
    }

    branches.push({ points: pts, fork });
  }
  return branches;
}

export function buildGunnerBarrageModel(
  w: number,
  h: number,
  cfg: GunnerConfig,
): GunnerBarrageModel {
  const rng = new SeededRandom(cfg.seed ^ 0x51a7b3);
  const shots = getGunnerShots(cfg);
  const minDim = Math.min(w, h);
  const speed = clamp(cfg.projectileSpeed, 0.4, 2.5);
  const density = clamp(cfg.fractureDensity, 0.4, 2.0);
  const impacts: PersistentImpact[] = [];

  for (const s of shots) {
    const isCenter = s.index === 3;
    const ix = s.endNx * w;
    const iy = s.endNy * h;
    const radius = (isCenter ? 12.5 : 9.2) * (minDim / 360) * cfg.impactRadius;
    const branchCount = Math.round((isCenter ? 9 : 7) * density);
    const maxLen = (isCenter ? 62 : 44) * (minDim / 360) * cfg.impactRadius;

    // 6–8 curled steel petals around the bullet entry crater
    const petalCount = isCenter ? 8 : 6;
    const petals: MetalPetal[] = [];
    for (let p = 0; p < petalCount; p++) {
      const a = (p / petalCount) * Math.PI * 2 + rng.range(-0.22, 0.22);
      petals.push({
        angle: a,
        width: rng.range(0.26, 0.42),
        length: radius * rng.range(0.58, 0.92),
        lit: Math.sin(a + 0.8) < 0.2,
      });
    }

    // Small chipped metallic spalls / flaking debris pits near the hole
    const spallCount = isCenter ? 9 : 6;
    const spalls: ChipSpall[] = [];
    for (let k = 0; k < spallCount; k++) {
      const a = rng.range(0, Math.PI * 2);
      const d = radius * rng.range(1.15, 2.65);
      spalls.push({
        ox: Math.cos(a) * d,
        oy: Math.sin(a) * d,
        r: rng.range(1.0, 2.3),
      });
    }

    impacts.push({
      id: s.id,
      x: ix,
      y: iy,
      radius,
      activateAt: s.fireAt + s.travelDuration / speed,
      isCenter,
      cracks: buildCrackBranches(ix, iy, branchCount, maxLen, rng),
      petals,
      spalls,
      stressRings: [radius * 1.48, radius * 2.35],
    });
  }

  return { shots, impacts };
}

export function renderBarrageProjectiles(
  surface: PixelSurface,
  model: GunnerBarrageModel,
  time: number,
  cfg: GunnerConfig,
  pal: GunnerPaletteU32,
): void {
  for (const shot of model.shots) {
    if (cfg.testShotIndex > 0 && shot.index !== cfg.testShotIndex) continue;
    if (shot.ricochetNx !== undefined) {
      renderRicochetShot(surface, shot, time, cfg, pal);
    } else {
      renderStraightShot(surface, shot, time, cfg, pal);
    }
  }
}

/** Render a single detailed pixel-art bullet puncture crater in gunmetal plate. */
function renderDetailedBulletHole(
  surface: PixelSurface,
  imp: PersistentImpact,
  age: number,
  glow: number,
  opacity: number,
  seed: number,
  pal: GunnerPaletteU32,
): void {
  const { x: cx, y: cy, radius: r } = imp;
  const scorchR = r * 2.45;
  const x0 = Math.max(0, Math.floor(cx - scorchR - 2));
  const x1 = Math.min(surface.w - 1, Math.ceil(cx + scorchR + 2));
  const y0 = Math.max(0, Math.floor(cy - scorchR - 2));
  const y1 = Math.min(surface.h - 1, Math.ceil(cy + scorchR + 2));

  // 1. Powder-burn soot halo + jagged punched steel crater + molten inner lip
  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const dist = Math.hypot(dx, dy);
      if (dist > scorchR) continue;

      const ang = Math.atan2(dy, dx);
      // Jagged angular displacement so the bullet hole looks violently torn, not smooth
      const jag =
        Math.sin(ang * 7 + seed) * 0.14 +
        Math.cos(ang * 13 - seed * 0.7) * 0.08 +
        Math.sin(ang * 5 + 1.3) * 0.09;
      const holeR = r * (0.58 + jag);
      const lipR = r * (0.86 + jag * 1.15);
      const bevelR = r * (1.14 + jag * 0.9);

      if (dist <= holeR) {
        // Deep pitch-black punctured void with subtle hot ember depth at very edge
        const edgeRatio = dist / Math.max(1, holeR);
        if (edgeRatio > 0.76 && glow > 0.06) {
          const hot = mixU32(pal.bronze, pal.muzzle, glow * (edgeRatio - 0.72) * 3.2);
          putPixel(surface, x, y, hot, opacity);
          addLight(surface, x, y, pal.muzzle, glow * 0.55 * opacity);
        } else {
          putPixel(surface, x, y, pal.dark, opacity);
        }
      } else if (dist <= lipR) {
        // Torn, upturned metallic lip (top-left catches bright gold/steel rim, bottom-right dark bronze)
        const dirLight = (-dx * 0.65 - dy * 0.75) / Math.max(1, dist);
        const isLit = dirLight > -0.1;
        let col = isLit
          ? mixU32(pal.steel, pal.brass, 0.45 + glow * 0.45)
          : mixU32(pal.gunmetal, pal.bronze, 0.4 + glow * 0.35);
        if (dirLight > 0.45) {
          col = mixU32(col, pal.energy, 0.55 + glow * 0.45);
        }
        putPixel(surface, x, y, col, opacity);
        if (glow > 0.06 || dirLight > 0.4) {
          addLight(surface, x, y, pal.muzzle, (glow * 0.62 + (dirLight > 0.45 ? 0.18 : 0)) * opacity);
        }
      } else if (dist <= bevelR) {
        // Dented depression shadow ring around the torn lip
        const dentA = (1 - (dist - lipR) / Math.max(1, bevelR - lipR)) * 0.78 * opacity;
        const col = glow > 0.25 ? mixU32(pal.dark, pal.bronze, glow * 0.5) : pal.dark;
        putPixel(surface, x, y, col, dentA);
      } else {
        // Bayer-dithered radial gunsmoke powder-burn scorch halo
        const u = clamp(1 - (dist - bevelR) / Math.max(1, scorchR - bevelR));
        const streak = 0.62 + 0.38 * Math.sin(ang * 11 + seed * 1.9);
        const sootA = u * u * streak * 0.62 * opacity;
        if (sootA > BAYER4[((y & 3) << 2) | (x & 3)]) {
          const sootCol = u > 0.55 ? pal.dark : mixU32(pal.dark, pal.gunmetal, 0.5);
          putPixel(surface, x, y, sootCol, 1);
        }
      }
    }
  }

  // 2. Peeled-back metallic burr petals radiating from the crater lip
  for (const pt of imp.petals) {
    const baseR = r * 0.68;
    const tipR = r * 0.72 + pt.length;
    const cos = Math.cos(pt.angle);
    const sin = Math.sin(pt.angle);
    const perpX = -sin;
    const perpY = cos;

    const bx = cx + cos * baseR;
    const by = cy + sin * baseR;
    const tx = cx + cos * tipR;
    const ty = cy + sin * tipR;
    const hw = Math.max(1.2, r * pt.width * 0.45);

    const fillCol = pt.lit
      ? mixU32(pal.steel, pal.brass, 0.35 + glow * 0.45)
      : mixU32(pal.gunmetal, pal.dark, 0.35);
    const highlightCol = pt.lit ? mixU32(pal.energy, pal.peak, glow * 0.75) : pal.steel;

    // Shadow under curled metal petal
    drawLine(surface, bx + 1, by + 1, tx + 1, ty + 1, pal.dark, 2, opacity * 0.85);
    // Petal wedge body
    drawLine(surface, bx - perpX * hw, by - perpY * hw, tx, ty, fillCol, 1, opacity * 0.95);
    drawLine(surface, bx + perpX * hw, by + perpY * hw, tx, ty, fillCol, 1, opacity * 0.95);
    drawLine(surface, bx, by, tx, ty, highlightCol, 1, opacity);
    if (pt.lit) {
      putPixel(surface, tx, ty, pal.peak, opacity * (0.55 + glow * 0.45));
      addLight(surface, tx, ty, pal.muzzle, (0.22 + glow * 0.5) * opacity);
    }
  }

  // 3. Concentric fractured stress rings (spiderweb arcs connecting radial cracks)
  for (let ri = 0; ri < imp.stressRings.length; ri++) {
    const rr = imp.stressRings[ri];
    const segCount = imp.cracks.length;
    for (let i = 0; i < segCount; i++) {
      // Skip ~35% of ring segments so it looks organically fractured, not a perfect circle
      if (randHash(seed + ri * 97 + i * 31) < 0.36) continue;
      const a0 = (i / segCount) * Math.PI * 2;
      const a1 = ((i + 1) / segCount) * Math.PI * 2;
      const j0 = rr * (0.9 + randHash(seed + ri * 53 + i * 17) * 0.22);
      const j1 = rr * (0.9 + randHash(seed + ri * 53 + (i + 1) * 17) * 0.22);
      const sx = cx + Math.cos(a0) * j0;
      const sy = cy + Math.sin(a0) * j0;
      const ex = cx + Math.cos(a1) * j1;
      const ey = cy + Math.sin(a1) * j1;
      const ringCol = mixU32(pal.steel, pal.brass, glow * 0.75);
      drawLine(surface, sx + 1, sy + 1, ex + 1, ey + 1, pal.dark, 1, opacity * 0.72);
      drawLine(surface, sx, sy, ex, ey, ringCol, 1, opacity * (0.45 + glow * 0.4));
    }
  }

  // 4. Chipped micro-spalls (tiny secondary debris pits around the bullet hole)
  for (const sp of imp.spalls) {
    const sx = cx + sp.ox;
    const sy = cy + sp.oy;
    fillDisc(surface, sx, sy, sp.r, pal.dark, opacity * 0.9);
    putPixel(surface, sx - 1, sy - 1, mixU32(pal.steel, pal.energy, glow * 0.6), opacity * 0.75);
  }

  // 5. Thin lingering hot gun-smoke wisps rising from the fresh bullet hole
  const wispCount = imp.isCenter ? 5 : 3;
  for (let i = 0; i < wispCount; i++) {
    const cycle = (age * 0.9 + i / wispCount) % 1;
    const wx = cx + Math.sin(cycle * 5.2 + seed + i * 1.9) * (3 + cycle * 6);
    const wy = cy - 2 - cycle * (18 + r * 1.2);
    const wa = Math.sin(cycle * Math.PI) * 0.34 * opacity;
    blendPixel(surface, wx, wy, pal.steel, wa);
    blendPixel(surface, wx + 1, wy, pal.gunmetal, wa * 0.75);
  }
}

export function renderPersistentImpacts(
  surface: PixelSurface,
  model: GunnerBarrageModel,
  time: number,
  cfg: GunnerConfig,
  pal: GunnerPaletteU32,
  /** Extra illumination pulse (e.g. when Shot 3 hits or Final Bullet connects them). */
  resonanceGlow = 0,
  /** Fade out once the screen breaks open. */
  opacity = 1,
): void {
  if (opacity <= 0.01) return;

  // Shot 3 center impact triggers a brief pulse across all earlier impact marks
  const centerImpact = model.impacts.find((imp) => imp.isCenter);
  const centerPulse = centerImpact
    ? Math.exp(-Math.pow((time - centerImpact.activateAt) / 0.14, 2))
    : 0;

  for (let idx = 0; idx < model.impacts.length; idx++) {
    const imp = model.impacts[idx];
    if (cfg.testShotIndex > 0 && idx + 1 !== cfg.testShotIndex) continue;
    const age = time - imp.activateAt;
    if (age < 0) continue;

    const freshFlash = Math.exp(-age / 0.11);
    const glow = clamp(freshFlash + (imp.isCenter ? 0 : centerPulse * 0.72) + resonanceGlow);
    const crackGrow = easeOutCubic(clamp(age / 0.13));

    // 1. Jagged metallic fractures + secondary forks radiating from the puncture
    const crackCol = mixU32(pal.brass, pal.peak, glow * 0.85);
    const innerCrackCol = mixU32(pal.energy, pal.peak, glow * 0.9);
    for (const branch of imp.cracks) {
      const totalSegs = branch.points.length - 1;
      const activeSegs = crackGrow * totalSegs;
      for (let s = 0; s < totalSegs; s++) {
        const segT = clamp(activeSegs - s);
        if (segT <= 0) break;
        const p0 = branch.points[s];
        const p1 = branch.points[s + 1];
        const ex = p0.x + (p1.x - p0.x) * segT;
        const ey = p0.y + (p1.y - p0.y) * segT;
        const thick = s === 0 ? 2 : 1;
        // Dark crack interior shadow offset by 1px
        drawLine(surface, p0.x + 1, p0.y + 1, ex + 1, ey + 1, pal.dark, thick, opacity * 0.9);
        // Illuminated brass/gold fractured edge
        drawLine(
          surface,
          p0.x,
          p0.y,
          ex,
          ey,
          s < 2 ? innerCrackCol : crackCol,
          1,
          opacity * (0.68 + glow * 0.32),
        );
        if (glow > 0.1 || s === 0) {
          const mx = (p0.x + ex) * 0.5;
          const my = (p0.y + ey) * 0.5;
          addLight(surface, mx, my, pal.muzzle, (glow * 0.52 + (s === 0 ? 0.14 : 0)) * opacity);
        }
      }

      // Render secondary fork branch once main crack passes segment 2
      if (branch.fork && crackGrow > 0.45) {
        const forkT = clamp((crackGrow - 0.45) / 0.45);
        for (let f = 0; f < branch.fork.length - 1; f++) {
          const ft = clamp(forkT * (branch.fork.length - 1) - f);
          if (ft <= 0) break;
          const fp0 = branch.fork[f];
          const fp1 = branch.fork[f + 1];
          const fex = fp0.x + (fp1.x - fp0.x) * ft;
          const fey = fp0.y + (fp1.y - fp0.y) * ft;
          drawLine(surface, fp0.x + 1, fp0.y + 1, fex + 1, fey + 1, pal.dark, 1, opacity * 0.78);
          drawLine(surface, fp0.x, fp0.y, fex, fey, crackCol, 1, opacity * (0.55 + glow * 0.35));
        }
      }
    }

    // 2. Detailed punched steel bullet crater, curled petals, stress rings, spalls & smoke
    renderDetailedBulletHole(surface, imp, age, glow, opacity, cfg.seed + idx * 419, pal);

    // 3. Localized impact flash + metallic sparks right after impact
    if (freshFlash > 0.04) {
      fillDisc(surface, imp.x, imp.y, imp.radius * (0.42 + freshFlash * 0.55), pal.peak, freshFlash * opacity);
      addRadialGlow(surface, imp.x, imp.y, imp.radius * 3.0, pal.muzzle, freshFlash * 0.82 * opacity);
    }

    const sparkLife = 0.40;
    if (age < sparkLife) {
      const sk = 1 - age / sparkLife;
      const count = cfg.quality === 'low' ? 10 : 18;
      for (let i = 0; i < count; i++) {
        const ang = randHash(cfg.seed + idx * 311 + i * 29) * Math.PI * 2;
        const spd = 44 + randHash(cfg.seed + idx * 311 + i * 53) * 98;
        const sx = imp.x + Math.cos(ang) * spd * age;
        const sy = imp.y + Math.sin(ang) * spd * age + age * age * 92;
        const tx = sx - Math.cos(ang) * 4.5 * sk;
        const ty = sy - Math.sin(ang) * 4.5 * sk;
        drawLine(surface, tx, ty, sx, sy, mixU32(pal.muzzle, pal.peak, sk), 1, sk * opacity);
        addLight(surface, sx, sy, pal.muzzle, sk * 0.52 * opacity);
      }
    }
  }
}
