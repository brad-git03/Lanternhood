/**
 * Export pose-locked 4-directional basic-attack VFX overlays and compact
 * target hit-spark bursts for Samurai (main + offhand) and Dragoon using PixelFX.
 *
 * Outputs into assets/characters/<hero>/modular/skills/:
 *   - Samurai: samurai-fx-basic-slash-main-4dir.png, samurai-fx-basic-slash-off-4dir.png,
 *              samurai-basic-hit-spark.png, basic-slash.json
 *   - Dragoon: dragoon-fx-basic-slash-4dir.png, dragoon-basic-hit-spark.png, basic-slash.json
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const library = resolve(process.argv[2] ?? '../PIXELFX');
const load = (p) => import(pathToFileURL(resolve(library, p)).href);
const { createFx, createFrame, composite, Rng, hex } = await load('src/core/index.js');
const { encodePNG } = await load('tools/lib/png.mjs');

const root = fileURLToPath(new URL('..', import.meta.url));
const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));

function renderFx(w, h, drawFn) {
  const frame = createFrame(w, h);
  const fx = createFx({ meta: { duration: 1, loop: false }, draw: (p) => drawFn(p) }, { x: 0, y: 0 });
  fx.draw(frame);
  return composite(frame, new Uint8ClampedArray(w * h * 4));
}

function makePutPx(w, h) {
  return (p, x, y, color, alpha = 1) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= w || iy >= h || alpha <= 0.02) return;
    p.dot(ix, iy, color, clamp(alpha));
  };
}

function qbez(p0, p1, p2, t) {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

function outwardNormal(p0, p1, p2, t, center) {
  const u = 1 - t;
  const dx = 2 * u * (p1.x - p0.x) + 2 * t * (p2.x - p1.x);
  const dy = 2 * u * (p1.y - p0.y) + 2 * t * (p2.y - p1.y);
  const len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len;
  let ny = dx / len;
  const pt = qbez(p0, p1, p2, t);
  if ((pt.x - center.x) * nx + (pt.y - center.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  return { x: nx, y: ny };
}

function drawGlint(putPx, p, cx, cy, arm, color, coreColor, alpha = 1) {
  putPx(p, cx, cy, coreColor, alpha);
  for (let d = 1; d <= arm; d++) {
    const a = alpha * (1 - (d - 0.3) / (arm + 0.8));
    putPx(p, cx + d, cy, d === 1 ? coreColor : color, a);
    putPx(p, cx - d, cy, d === 1 ? coreColor : color, a);
    putPx(p, cx, cy + d, d === 1 ? coreColor : color, a);
    putPx(p, cx, cy - d, d === 1 ? coreColor : color, a);
  }
}

function drawRay(putPx, p, cx, cy, angle, r0, r1, colInner, colOuter, alpha = 1, thickBase = false) {
  const steps = Math.max(4, Math.ceil((r1 - r0) * 2.5));
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const r = r0 + (r1 - r0) * u;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    putPx(p, x, y, u < 0.55 ? colInner : colOuter, alpha * (1 - u * 0.2));
    if (thickBase && u < 0.45) {
      putPx(p, x + nx, y + ny, colInner, alpha * 0.78);
      putPx(p, x - nx, y - ny, colInner, alpha * 0.78);
    }
  }
}

function drawCrescent(putPx, p, p0, p1, p2, center, pal, rng, maxWidth = 5.0, sparkCount = 3) {
  const steps = 140;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = qbez(p0, p1, p2, t);
    const n = outwardNormal(p0, p1, p2, t, center);
    const env = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const rimAlpha = clamp(env * 1.15);
    if (rimAlpha < 0.12) continue;
    putPx(p, pt.x + n.x * 2.1, pt.y + n.y * 2.1, pal.rimDark, rimAlpha * 0.75);
    putPx(p, pt.x + n.x * 1.2, pt.y + n.y * 1.2, t > 0.3 ? pal.rimMid : pal.rimDark, rimAlpha * 0.94);
    if (t > 0.4 && t < 0.96) putPx(p, pt.x + n.x * 0.55, pt.y + n.y * 0.55, pal.rimBright, rimAlpha * 0.95);
  }
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = qbez(p0, p1, p2, t);
    const n = outwardNormal(p0, p1, p2, t, center);
    const profile = Math.pow(t, 0.6) * Math.pow(1 - Math.max(0, (t - 0.88) / 0.12), 0.75);
    const thickness = Math.max(0.85, maxWidth * profile);
    const baseAlpha = clamp(0.35 + 0.65 * Math.sin(t * Math.PI * 0.92));
    for (let d = 0; d <= thickness; d += 0.55) {
      const u = d / Math.max(1, thickness);
      const col = u < 0.3 ? pal.coreBright : u < 0.68 ? pal.coreMid : pal.coreShadow;
      const a = u < 0.3 ? clamp(baseAlpha * 1.05) : u < 0.68 ? baseAlpha * 0.94 : baseAlpha * (0.8 - (u - 0.68) * 0.7);
      putPx(p, pt.x - n.x * d, pt.y - n.y * d, col, a);
    }
  }
  for (let k = 0; k < sparkCount; k++) {
    const st = 0.28 + (k / Math.max(1, sparkCount - 1)) * 0.58;
    const pt = qbez(p0, p1, p2, st);
    const n = outwardNormal(p0, p1, p2, st, center);
    const dist = 3.0 + rng.range(0.6, 2.8);
    const col = k === 1 && pal.gold ? pal.gold : (st > 0.5 ? pal.rimBright : pal.rimMid);
    putPx(p, pt.x + n.x * dist + rng.range(-1, 1), pt.y + n.y * dist + rng.range(-1, 1), col, 0.94);
  }
}

function drawWake(putPx, p, p0, p1, p2, center, pal, rng, sparkCount = 4) {
  const steps = 90;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = qbez(p0, p1, p2, t);
    const n = outwardNormal(p0, p1, p2, t, center);
    const env = Math.sin(t * Math.PI);
    if (env < 0.14) continue;
    putPx(p, pt.x, pt.y, t > 0.35 && t < 0.85 ? pal.rimBright : pal.rimMid, env * 0.88);
    putPx(p, pt.x - n.x * 0.95, pt.y - n.y * 0.95, pal.rimDark, env * 0.72);
  }
  for (let k = 0; k < sparkCount; k++) {
    const st = 0.22 + (k / Math.max(1, sparkCount - 1)) * 0.68;
    const pt = qbez(p0, p1, p2, st);
    const n = outwardNormal(p0, p1, p2, st, center);
    const dist = 2.6 + rng.range(1.0, 4.0);
    const col = k === 1 && pal.gold ? pal.gold : pal.rimMid;
    putPx(p, pt.x + n.x * dist + rng.range(-1.2, 1.2), pt.y + n.y * dist + rng.range(-1.2, 1.2), col, 0.84);
  }
}

function packSheet(frameW, frameH, facings, frames, drawCell) {
  const sheetW = frameW * frames;
  const sheetH = frameH * facings.length;
  const out = new Uint8Array(sheetW * sheetH * 4);
  for (let r = 0; r < facings.length; r++) {
    for (let c = 0; c < frames; c++) {
      const rgba = renderFx(frameW, frameH, (p) => drawCell(p, facings[r], r, c));
      const tx = c * frameW;
      const ty = r * frameH;
      for (let y = 0; y < frameH; y++) {
        out.set(rgba.subarray(y * frameW * 4, (y + 1) * frameW * 4), ((ty + y) * sheetW + tx) * 4);
      }
    }
  }
  return encodePNG(sheetW, sheetH, out);
}

function packSpark(drawFrame) {
  const W = 48, H = 48, N = 3;
  const out = new Uint8Array(W * N * H * 4);
  const put = makePutPx(W, H);
  for (let i = 0; i < N; i++) {
    const rgba = renderFx(W, H, (p) => drawFrame(p, i, put));
    const tx = i * W;
    for (let y = 0; y < H; y++) {
      out.set(rgba.subarray(y * W * 4, (y + 1) * W * 4), (y * W * N + tx) * 4);
    }
  }
  return encodePNG(W * N, H, out);
}

// ============================================================================
// 1. SAMURAI — Dual-katana main & offhand slashes (128x96, 7 frames, impact=3)
// ============================================================================
{
  const outDir = resolve(root, 'assets/characters/samurai/modular/skills');
  mkdirSync(outDir, { recursive: true });
  copyFileSync(resolve(library, 'LICENSE'), resolve(outDir, 'PIXELFX-LICENSE.txt'));

  const pal = {
    coreBright: hex('#ffffff'),
    coreMid: hex('#e2e8f2'),
    coreShadow: hex('#9fb0c9'),
    rimBright: hex('#f47085'),
    rimMid: hex('#bc3151'),
    rimDark: hex('#531e35'),
    gold: hex('#ffe0a0'),
  };
  const FACINGS = ['se', 'sw', 'nw', 'ne'];
  const W = 128, H = 96, FRAMES = 7;
  const putPx = makePutPx(W, H);
  const center = { x: 64, y: 52 };

  function buildSamuraiSheet(posesFile, hand, seedBase) {
    const poses = JSON.parse(readFileSync(resolve(root, posesFile), 'utf8'));
    return packSheet(W, H, FACINGS, FRAMES, (p, facing, r, c) => {
      const f = poses.sockets[facing];
      const rng = new Rng(seedBase + r * 89 + c * 19);
      const t1 = f[1][hand].tip;
      const t2 = f[2][hand].tip;
      const g3 = f[3][hand].grip;
      const t3 = f[3][hand].tip;
      const t4 = f[4][hand].tip;

      const dx = t3.x - g3.x;
      const dy = t3.y - g3.y;
      const dl = Math.hypot(dx, dy) || 1;
      const peakEnd = { x: t3.x + (dx / dl) * 3.5, y: t3.y + (dy / dl) * 3.5 };
      const peakStart = Math.hypot(t3.x - t2.x, t3.y - t2.y) < 18 ? t1 : t2;

      // Smooth outward-bowed crescent from peakStart -> frame 3 impact tip
      const midX = (peakStart.x + peakEnd.x) * 0.5;
      const midY = (peakStart.y + peakEnd.y) * 0.5;
      let bx = midX - center.x;
      let by = midY - center.y;
      const bl = Math.hypot(bx, by) || 1;
      const peakCtrl = { x: midX + (bx / bl) * 16, y: midY + (by / bl) * 11 };

      // Follow-through curve from peakEnd toward t4
      const wMidX = (peakEnd.x + t4.x) * 0.5;
      const wMidY = (peakEnd.y + t4.y) * 0.5;
      const wbx = wMidX - center.x;
      const wby = wMidY - center.y;
      const wbl = Math.hypot(wbx, wby) || 1;
      const wakeCtrl = { x: wMidX + (wbx / wbl) * 10, y: wMidY + (wby / wbl) * 7 };

      if (c === 2) {
        // Crisp katana blade-edge windup glint
        drawGlint(putPx, p, t2.x, t2.y, 3, pal.gold, pal.coreBright, 0.92);
      } else if (c === 3) {
        // Peak razor katana crescent
        drawCrescent(putPx, p, peakStart, peakCtrl, peakEnd, center, pal, rng, 5.2, 4);
      } else if (c === 4) {
        // Sleek crimson-rose follow-through wake + gold sparks
        drawWake(putPx, p, peakStart, peakCtrl, peakEnd, center, pal, rng, 3);
        drawWake(putPx, p, peakEnd, wakeCtrl, t4, center, pal, rng, 2);
      } else if (c === 5) {
        for (let k = 0; k < 4; k++) {
          const st = 0.25 + k * 0.22;
          const pt = qbez(peakEnd, wakeCtrl, t4, st);
          putPx(p, pt.x + rng.range(-2.5, 2.5), pt.y + rng.range(-2.5, 2.5), k === 1 ? pal.gold : pal.rimMid, 0.62);
        }
      }
    });
  }

  writeFileSync(resolve(outDir, 'samurai-fx-basic-slash-main-4dir.png'),
    buildSamuraiSheet('assets/characters/samurai/source/blender/out/attack-main-poses.json', 'main', 6101));
  writeFileSync(resolve(outDir, 'samurai-fx-basic-slash-off-4dir.png'),
    buildSamuraiSheet('assets/characters/samurai/source/blender/out/attack-off-poses.json', 'off', 6209));

  // Samurai hit spark: silver-crimson X-glint -> razor diagonal crimson slash + gold glints -> specks
  writeFileSync(resolve(outDir, 'samurai-basic-hit-spark.png'), packSpark((p, i, put) => {
    const cx = 24, cy = 24;
    if (i === 0) {
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          if (Math.hypot(dx, dy) <= 2.4) put(p, cx + dx, cy + dy, pal.coreBright, 1);
        }
      }
      for (const ang of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
        drawRay(put, p, cx, cy, ang, 1.5, 11.5, pal.coreBright, pal.rimMid, 0.96, true);
      }
    } else if (i === 1) {
      drawRay(put, p, cx, cy, -Math.PI * 0.25, 0, 14.5, pal.coreBright, pal.rimMid, 0.98, true);
      drawRay(put, p, cx, cy, Math.PI * 0.75, 0, 14.5, pal.coreBright, pal.rimMid, 0.98, true);
      drawGlint(put, p, cx - 5, cy - 6, 2, pal.gold, pal.coreBright, 0.9);
      drawGlint(put, p, cx + 6, cy + 5, 2, pal.gold, pal.coreBright, 0.85);
    } else {
      const angs = [0.35, 1.25, 2.2, 3.15, 4.1, 5.15];
      const rads = [10.5, 8.5, 12, 9.5, 11.5, 9];
      for (let k = 0; k < angs.length; k++) {
        put(p, cx + Math.cos(angs[k]) * rads[k], cy + Math.sin(angs[k]) * rads[k], k % 2 === 0 ? pal.rimMid : pal.rimDark, 0.62);
      }
    }
  }));

  writeFileSync(resolve(outDir, 'basic-slash.json'), JSON.stringify({
    character: 'samurai',
    source: 'PIXELFX',
    poseSource: 'assets/characters/samurai/source/blender/out/attack-main-poses.json',
    effects: {
      'basic-slash-main': {
        file: 'samurai-fx-basic-slash-main-4dir.png',
        frameSize: { width: W, height: H },
        effectOffset: { x: 0, y: 0 },
        framesPerDirection: FRAMES,
        rowOrder: FACINGS,
        impactIndex: 3,
        attachTo: 'actor-overlay',
      },
      'basic-slash-off': {
        file: 'samurai-fx-basic-slash-off-4dir.png',
        frameSize: { width: W, height: H },
        effectOffset: { x: 0, y: 0 },
        framesPerDirection: FRAMES,
        rowOrder: FACINGS,
        impactIndex: 3,
        attachTo: 'actor-overlay',
      },
      'basic-hit-spark': {
        file: 'samurai-basic-hit-spark.png',
        frameSize: { width: 48, height: 48 },
        frames: 3,
        durationMs: [40, 50, 50],
        origin: { x: 24, y: 24 },
        attachTo: 'target-chest',
      },
    },
  }, null, 2) + '\n');
  console.log('Exported samurai basic slash (main + off) + hit spark');
}

// ============================================================================
// 2. DRAGOON — Piercing halberd cone + amber shock-ring (112x96 -> 128x112, 7f)
// ============================================================================
{
  const outDir = resolve(root, 'assets/characters/dragoon/modular/skills');
  mkdirSync(outDir, { recursive: true });
  copyFileSync(resolve(library, 'LICENSE'), resolve(outDir, 'PIXELFX-LICENSE.txt'));

  const poses = JSON.parse(readFileSync(resolve(root, 'assets/characters/dragoon/source/blender/out/attack-poses.json'), 'utf8'));
  const pal = {
    white: hex('#ffffff'),
    ice: hex('#e6eef8'),
    steel: hex('#9cb0cc'),
    gold: hex('#ffd87a'),
    amber: hex('#f07b28'),
    ember: hex('#9e2d18'),
  };
  const W = 128, H = 112, OFF = 8, FRAMES = 7;
  const putPx = makePutPx(W, H);

  function drawAmberRing(p, cx, cy, ux, uy, rx, ry, alpha) {
    const px = -uy, py = ux;
    for (let a = 0; a < Math.PI * 2; a += 0.07) {
      const c = Math.cos(a), s = Math.sin(a);
      const x = cx + px * c * rx + ux * s * ry;
      const y = cy + py * c * rx + uy * s * ry;
      const col = s > 0.25 ? pal.gold : s > -0.3 ? pal.amber : pal.ember;
      putPx(p, x, y, col, alpha * (s > -0.2 ? 0.96 : 0.74));
      if (s > -0.15) putPx(p, x + px * 0.85, y + py * 0.85, pal.amber, alpha * 0.65);
    }
  }

  function drawSpearCone(p, base, ux, uy, length, halfWidth) {
    const nx = -uy, ny = ux;
    const steps = Math.ceil(length * 2.5);
    for (let i = 0; i <= steps; i++) {
      const u = i / steps; // 0 = base (widest), 1 = sharp tip
      const w = halfWidth * Math.pow(1 - u, 0.85);
      const cx = base.x + ux * (u * length);
      const cy = base.y + uy * (u * length);
      for (let d = -w; d <= w; d += 0.55) {
        const v = Math.abs(d) / Math.max(0.5, w);
        const col = v < 0.35 ? pal.white : v < 0.72 ? pal.ice : pal.steel;
        const a = clamp((0.55 + 0.45 * (1 - u * 0.4)) * (1 - v * 0.28));
        putPx(p, cx + nx * d, cy + ny * d, col, a);
      }
    }
  }

  writeFileSync(resolve(outDir, 'dragoon-fx-basic-slash-4dir.png'), packSheet(W, H, poses.rowOrder, FRAMES, (p, facing, _r, col) => {
    const f = poses.sockets[facing];
    const toFx = (pt) => ({ x: pt.x + OFF, y: pt.y + OFF });
    const t1 = toFx(f[1].spearTip);
    const g2 = toFx(f[2].forwardGrip);
    const t2 = toFx(f[2].spearTip);
    const g3 = toFx(f[3].forwardGrip);
    const t3 = toFx(f[3].spearTip);
    const g4 = toFx(f[4].forwardGrip);
    const t4 = toFx(f[4].spearTip);

    const dx3 = t3.x - g3.x, dy3 = t3.y - g3.y;
    const len3 = Math.hypot(dx3, dy3) || 1;
    const ux3 = dx3 / len3, uy3 = dy3 / len3;
    const nx3 = -uy3, ny3 = ux3;

    if (col === 1) {
      // Windup spear tip glint
      drawGlint(putPx, p, t1.x, t1.y, 3, pal.gold, pal.white, 0.92);
    } else if (col === 2) {
      // Opening thrust spearhead streak
      const dx2 = t2.x - g2.x, dy2 = t2.y - g2.y;
      const l2 = Math.hypot(dx2, dy2) || 1;
      const ux2 = dx2 / l2, uy2 = dy2 / l2;
      drawSpearCone(p, { x: t2.x - ux2 * 6, y: t2.y - uy2 * 6 }, ux2, uy2, 14, 3.0);
    } else if (col === 3) {
      // Peak piercing halberd cone + fiery dragon-amber shock-ring
      drawSpearCone(p, { x: t3.x - ux3 * 7, y: t3.y - uy3 * 7 }, ux3, uy3, 21, 4.4);
      const ringAt = { x: t3.x - ux3 * 6.5, y: t3.y - uy3 * 6.5 };
      drawAmberRing(p, ringAt.x, ringAt.y, ux3, uy3, 8.8, 3.4, 0.96);
      drawGlint(putPx, p, t3.x + ux3 * 14, t3.y + uy3 * 14, 2, pal.gold, pal.white, 0.92);
    } else if (col === 4) {
      // Swept ember-orange slipstream arcs
      const dx4 = t4.x - g4.x, dy4 = t4.y - g4.y;
      const l4 = Math.hypot(dx4, dy4) || 1;
      const ux4 = dx4 / l4, uy4 = dy4 / l4;
      const nx4 = -uy4, ny4 = ux4;
      for (const side of [-1, 1]) {
        for (let i = 0; i <= 26; i++) {
          const u = i / 26;
          const along = -8 + u * 18;
          const bulge = (3.5 + Math.sin(u * Math.PI) * 4.5) * side;
          const x = t4.x + ux4 * along + nx4 * bulge;
          const y = t4.y + uy4 * along + ny4 * bulge;
          putPx(p, x, y, u > 0.3 && u < 0.75 ? pal.amber : pal.ember, Math.sin(u * Math.PI) * 0.85);
        }
      }
      putPx(p, t4.x + ux4 * 11, t4.y + uy4 * 11, pal.gold, 0.72);
    } else if (col === 5) {
      // Tiny fading ember specks
      putPx(p, t3.x + ux3 * 6 + nx3 * 5, t3.y + uy3 * 6 + ny3 * 5, pal.amber, 0.6);
      putPx(p, t3.x + ux3 * 10 - nx3 * 4, t3.y + uy3 * 10 - ny3 * 4, pal.ember, 0.55);
      putPx(p, t3.x + ux3 * 2 - nx3 * 6, t3.y + uy3 * 2 - ny3 * 6, pal.ember, 0.5);
    }
  }));

  // Dragoon hit spark: piercing horizontal golden spear-flash -> fiery-amber starburst -> ember specks
  writeFileSync(resolve(outDir, 'dragoon-basic-hit-spark.png'), packSpark((p, i, put) => {
    const cx = 24, cy = 24;
    if (i === 0) {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -12; dx <= 12; dx++) {
          const u = (dx + 12) / 24;
          const h = 3.8 * Math.sin(Math.pow(u, 0.7) * Math.PI);
          if (Math.abs(dy) <= h) {
            const v = Math.abs(dy) / Math.max(0.5, h);
            const col = v < 0.4 && u > 0.35 ? pal.white : v < 0.75 ? pal.gold : pal.amber;
            put(p, cx + dx, cy + dy, col, clamp(0.45 + u * 0.6));
          }
        }
      }
    } else if (i === 1) {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const d = Math.hypot(dx, dy);
          if (d <= 2.6) put(p, cx + dx, cy + dy, pal.white, 1);
          else if (d <= 4.0) put(p, cx + dx, cy + dy, pal.gold, 0.92);
        }
      }
      for (let k = 0; k < 8; k++) {
        const ang = (k * Math.PI) / 4;
        const major = k % 2 === 0;
        drawRay(put, p, cx, cy, ang, 2.5, major ? 12.5 : 9, pal.gold, major ? pal.amber : pal.ember, 0.94, major);
      }
    } else {
      const angs = [0.2, 1.0, 1.8, 2.6, 3.4, 4.3, 5.2];
      const rads = [11.5, 9.5, 12.5, 10, 12, 9, 11];
      for (let k = 0; k < angs.length; k++) {
        put(p, cx + Math.cos(angs[k]) * rads[k], cy + Math.sin(angs[k]) * rads[k], k % 2 === 0 ? pal.amber : pal.ember, 0.65);
      }
    }
  }));

  writeFileSync(resolve(outDir, 'basic-slash.json'), JSON.stringify({
    character: 'dragoon',
    source: 'PIXELFX',
    poseSource: 'assets/characters/dragoon/source/blender/out/attack-poses.json',
    effects: {
      'basic-slash': {
        file: 'dragoon-fx-basic-slash-4dir.png',
        frameSize: { width: W, height: H },
        effectOffset: { x: -OFF, y: -OFF },
        framesPerDirection: FRAMES,
        rowOrder: poses.rowOrder,
        impactIndex: poses.impactIndex,
        attachTo: 'actor-overlay',
      },
      'basic-hit-spark': {
        file: 'dragoon-basic-hit-spark.png',
        frameSize: { width: 48, height: 48 },
        frames: 3,
        durationMs: [40, 55, 50],
        origin: { x: 24, y: 24 },
        attachTo: 'target-chest',
      },
    },
  }, null, 2) + '\n');
  console.log('Exported dragoon basic thrust cone + hit spark');
}
