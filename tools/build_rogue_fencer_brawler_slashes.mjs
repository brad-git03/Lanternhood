/**
 * Export pose-locked 4-directional basic-attack VFX overlays and compact
 * target hit-spark bursts for Rogue (main + offhand), Fencer, and Brawler
 * using PixelFX.
 *
 * Outputs into assets/characters/<hero>/modular/skills/:
 *   - Rogue:   rogue-fx-basic-slash-4dir.png, rogue-fx-basic-slash-off-4dir.png,
 *              rogue-basic-hit-spark.png, basic-slash.json
 *   - Fencer:  fencer-fx-basic-slash-4dir.png, fencer-basic-hit-spark.png, basic-slash.json
 *   - Brawler: brawler-fx-basic-slash-4dir.png, brawler-basic-hit-spark.png, basic-slash.json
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

function drawCrescent(putPx, p, p0, p1, p2, center, pal, rng, maxWidth = 4.6, sparkCount = 3) {
  const steps = 130;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = qbez(p0, p1, p2, t);
    const n = outwardNormal(p0, p1, p2, t, center);
    const env = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const rimAlpha = clamp(env * 1.15);
    if (rimAlpha < 0.12) continue;
    putPx(p, pt.x + n.x * 2.0, pt.y + n.y * 2.0, pal.rimDark, rimAlpha * 0.75);
    putPx(p, pt.x + n.x * 1.15, pt.y + n.y * 1.15, t > 0.3 ? pal.rimMid : pal.rimDark, rimAlpha * 0.94);
    if (t > 0.4 && t < 0.96) putPx(p, pt.x + n.x * 0.55, pt.y + n.y * 0.55, pal.rimBright, rimAlpha * 0.95);
  }
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = qbez(p0, p1, p2, t);
    const n = outwardNormal(p0, p1, p2, t, center);
    const profile = Math.pow(t, 0.6) * Math.pow(1 - Math.max(0, (t - 0.88) / 0.12), 0.75);
    const thickness = Math.max(0.8, maxWidth * profile);
    const baseAlpha = clamp(0.35 + 0.65 * Math.sin(t * Math.PI * 0.92));
    for (let d = 0; d <= thickness; d += 0.55) {
      const u = d / Math.max(1, thickness);
      const col = u < 0.3 ? pal.coreBright : u < 0.68 ? pal.coreMid : pal.coreShadow;
      const a = u < 0.3 ? clamp(baseAlpha * 1.05) : u < 0.68 ? baseAlpha * 0.94 : baseAlpha * (0.8 - (u - 0.68) * 0.7);
      putPx(p, pt.x - n.x * d, pt.y - n.y * d, col, a);
    }
  }
  for (let k = 0; k < sparkCount; k++) {
    const st = 0.3 + (k / Math.max(1, sparkCount - 1)) * 0.55;
    const pt = qbez(p0, p1, p2, st);
    const n = outwardNormal(p0, p1, p2, st, center);
    const dist = 2.8 + rng.range(0.5, 2.4);
    putPx(p, pt.x + n.x * dist + rng.range(-1, 1), pt.y + n.y * dist + rng.range(-1, 1), st > 0.5 ? pal.rimBright : pal.rimMid, 0.92);
  }
}

function drawWake(putPx, p, p0, p1, p2, center, pal, rng, sparkCount = 3) {
  const steps = 85;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = qbez(p0, p1, p2, t);
    const n = outwardNormal(p0, p1, p2, t, center);
    const env = Math.sin(t * Math.PI);
    if (env < 0.14) continue;
    putPx(p, pt.x, pt.y, t > 0.35 && t < 0.85 ? pal.rimBright : pal.rimMid, env * 0.88);
    putPx(p, pt.x - n.x * 0.9, pt.y - n.y * 0.9, pal.rimDark, env * 0.72);
  }
  for (let k = 0; k < sparkCount; k++) {
    const st = 0.25 + (k / Math.max(1, sparkCount - 1)) * 0.65;
    const pt = qbez(p0, p1, p2, st);
    const n = outwardNormal(p0, p1, p2, st, center);
    const dist = 2.4 + rng.range(1.0, 3.6);
    putPx(p, pt.x + n.x * dist + rng.range(-1.2, 1.2), pt.y + n.y * dist + rng.range(-1.2, 1.2), pal.rimMid, 0.82);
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
// 1. ROGUE — Dual-dagger main & offhand slashes (96x96, 6 frames, impact=2)
// ============================================================================
{
  const outDir = resolve(root, 'assets/characters/rogue/modular/skills');
  mkdirSync(outDir, { recursive: true });
  copyFileSync(resolve(library, 'LICENSE'), resolve(outDir, 'PIXELFX-LICENSE.txt'));

  const pal = {
    coreBright: hex('#ffffff'),
    coreMid: hex('#c8d8ee'),
    coreShadow: hex('#93a6c2'),
    rimBright: hex('#ff8aa8'),
    rimMid: hex('#d6365c'),
    rimDark: hex('#5e1d3b'),
  };
  const FACINGS = ['se', 'sw', 'nw', 'ne'];
  const W = 96, H = 96, FRAMES = 6;
  const putPx = makePutPx(W, H);
  const center = { x: 48, y: 56 };

  function buildRogueSheet(posesFile, slot, seedBase) {
    const poses = JSON.parse(readFileSync(resolve(root, posesFile), 'utf8'));
    return packSheet(W, H, FACINGS, FRAMES, (p, facing, r, c) => {
      const f = poses.frames[facing][slot];
      const rng = new Rng(seedBase + r * 79 + c * 17);
      const t1 = f[1].bladeTip;
      const t2 = f[2].bladeTip;
      const g2 = f[2];
      const t3 = f[3].bladeTip;

      // Forward-extended blade tip for snappy dagger reach
      const dx = t2.x - g2.x;
      const dy = t2.y - g2.y;
      const dl = Math.hypot(dx, dy) || 1;
      const peakEnd = { x: t2.x + (dx / dl) * 4.5, y: t2.y + (dy / dl) * 4.5 };

      // Bow outward away from character center along the t1 -> peakEnd sweep
      const midX = (t1.x + peakEnd.x) * 0.5;
      const midY = (t1.y + peakEnd.y) * 0.5;
      let bx = midX - center.x;
      let by = midY - center.y;
      const bl = Math.hypot(bx, by) || 1;
      const peakCtrl = { x: midX + (bx / bl) * 14, y: midY + (by / bl) * 10 };

      // Start the arc halfway from t1 toward peakEnd so it stays tight and razor-fast
      const peakStart = { x: t1.x * 0.55 + peakEnd.x * 0.45, y: t1.y * 0.55 + peakEnd.y * 0.45 };

      const wMidX = (peakEnd.x + t3.x) * 0.5;
      const wMidY = (peakEnd.y + t3.y) * 0.5;
      const wbx = wMidX - center.x;
      const wby = wMidY - center.y;
      const wbl = Math.hypot(wbx, wby) || 1;
      const wakeCtrl = { x: wMidX + (wbx / wbl) * 8, y: wMidY + (wby / wbl) * 6 };

      if (c === 1) {
        drawGlint(putPx, p, t1.x, t1.y, 2, pal.rimBright, pal.coreBright, 0.9);
      } else if (c === 2) {
        drawCrescent(putPx, p, peakStart, peakCtrl, peakEnd, center, pal, rng, 4.4, 3);
      } else if (c === 3) {
        drawWake(putPx, p, peakStart, peakCtrl, peakEnd, center, pal, rng, 3);
        drawWake(putPx, p, peakEnd, wakeCtrl, t3, center, pal, rng, 2);
      } else if (c === 4) {
        for (let k = 0; k < 3; k++) {
          const st = 0.3 + k * 0.28;
          const pt = qbez(peakStart, peakCtrl, peakEnd, st);
          putPx(p, pt.x + rng.range(-2, 2), pt.y + rng.range(-2, 2), k === 1 ? pal.rimMid : pal.rimDark, 0.62);
        }
      }
    });
  }

  writeFileSync(resolve(outDir, 'rogue-fx-basic-slash-4dir.png'),
    buildRogueSheet('assets/characters/rogue/source/blender/out/attack-poses.json', 'main', 5101));
  writeFileSync(resolve(outDir, 'rogue-fx-basic-slash-off-4dir.png'),
    buildRogueSheet('assets/characters/rogue/source/blender/out/attack-off-poses.json', 'offhand', 5209));

  // Rogue hit spark: diagonal razor-nick cross -> crimson burst -> crimson specks
  writeFileSync(resolve(outDir, 'rogue-basic-hit-spark.png'), packSpark((p, i, put) => {
    const cx = 24, cy = 24;
    if (i === 0) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (Math.hypot(dx, dy) <= 2.1) put(p, cx + dx, cy + dy, pal.coreBright, 1);
        }
      }
      // Primary long diagonal slash + shorter cross nick
      drawRay(put, p, cx, cy, -Math.PI * 0.25, 1, 13, pal.coreBright, pal.rimMid, 0.98, true);
      drawRay(put, p, cx, cy, Math.PI * 0.75, 1, 13, pal.coreBright, pal.rimMid, 0.98, true);
      drawRay(put, p, cx, cy, Math.PI * 0.25, 1, 7.5, pal.coreBright, pal.rimBright, 0.9);
      drawRay(put, p, cx, cy, -Math.PI * 0.75, 1, 7.5, pal.coreBright, pal.rimBright, 0.9);
    } else if (i === 1) {
      drawRay(put, p, cx, cy, -Math.PI * 0.25, 2, 15, pal.coreBright, pal.rimMid, 0.92, true);
      drawRay(put, p, cx, cy, Math.PI * 0.75, 2, 15, pal.coreBright, pal.rimMid, 0.92, true);
      for (const ang of [0.1, 0.85, 1.8, 2.55, 3.25, 4.0, 4.95, 5.7]) {
        drawRay(put, p, cx, cy, ang, 4.5, 11.5, pal.rimBright, pal.rimDark, 0.82);
      }
    } else {
      const angs = [0.4, 1.2, 2.1, 3.0, 3.9, 4.8, 5.6];
      const rads = [11, 9, 13, 10, 12, 9.5, 11.5];
      for (let k = 0; k < angs.length; k++) {
        put(p, cx + Math.cos(angs[k]) * rads[k], cy + Math.sin(angs[k]) * rads[k], k % 2 === 0 ? pal.rimMid : pal.rimDark, 0.62);
      }
    }
  }));

  writeFileSync(resolve(outDir, 'basic-slash.json'), JSON.stringify({
    character: 'rogue',
    source: 'PIXELFX',
    poseSource: 'assets/characters/rogue/source/blender/out/attack-poses.json',
    effects: {
      'basic-slash': {
        file: 'rogue-fx-basic-slash-4dir.png',
        frameSize: { width: W, height: H },
        effectOffset: { x: 0, y: 0 },
        framesPerDirection: FRAMES,
        rowOrder: FACINGS,
        impactIndex: 2,
        attachTo: 'actor-overlay',
      },
      'basic-slash-off': {
        file: 'rogue-fx-basic-slash-off-4dir.png',
        frameSize: { width: W, height: H },
        effectOffset: { x: 0, y: 0 },
        framesPerDirection: FRAMES,
        rowOrder: FACINGS,
        impactIndex: 2,
        attachTo: 'actor-overlay',
      },
      'basic-hit-spark': {
        file: 'rogue-basic-hit-spark.png',
        frameSize: { width: 48, height: 48 },
        frames: 3,
        durationMs: [40, 50, 50],
        origin: { x: 24, y: 24 },
        attachTo: 'target-chest',
      },
    },
  }, null, 2) + '\n');
  console.log('Exported rogue basic slash (main + off) + hit spark');
}

// ============================================================================
// 2. FENCER — Linear piercing rapier needle + wind ring (96x96 -> 112x112, 6f)
// ============================================================================
{
  const outDir = resolve(root, 'assets/characters/fencer/modular/skills');
  mkdirSync(outDir, { recursive: true });
  copyFileSync(resolve(library, 'LICENSE'), resolve(outDir, 'PIXELFX-LICENSE.txt'));

  const poses = JSON.parse(readFileSync(resolve(root, 'assets/characters/fencer/source/blender/out/attack-poses.json'), 'utf8'));
  const pal = {
    white: hex('#ffffff'),
    ice: hex('#e2f0ff'),
    cyan: hex('#8ad4ff'),
    blue: hex('#3d8fd6'),
    gold: hex('#ffd97d'),
  };
  const W = 112, H = 112, OFF = 8, FRAMES = 6;
  const putPx = makePutPx(W, H);

  function drawTiltedRing(p, cx, cy, ux, uy, rx, ry, alpha) {
    // Axis of ring is along (ux, uy); ring plane is perpendicular (-uy, ux)
    const px = -uy, py = ux;
    for (let a = 0; a < Math.PI * 2; a += 0.08) {
      const c = Math.cos(a), s = Math.sin(a);
      const x = cx + px * c * rx + ux * s * ry;
      const y = cy + py * c * rx + uy * s * ry;
      const col = s > 0.25 ? pal.white : s > -0.35 ? pal.cyan : pal.blue;
      putPx(p, x, y, col, alpha * (s > -0.2 ? 0.96 : 0.72));
      if (s > -0.1) putPx(p, x + px * 0.65, y + py * 0.65, pal.cyan, alpha * 0.55);
    }
  }

  writeFileSync(resolve(outDir, 'fencer-fx-basic-slash-4dir.png'), packSheet(W, H, poses.rowOrder, FRAMES, (p, facing, _r, col) => {
    const f = poses.frames[facing];
    const toFx = (pt) => ({ x: pt.x + OFF, y: pt.y + OFF });
    const t1 = toFx(f[1].bladeTip);
    const g2 = toFx(f[2].grip);
    const t2 = toFx(f[2].bladeTip);
    const g3 = toFx(f[3].grip);
    const t3 = toFx(f[3].bladeTip);

    const dx = t2.x - g2.x, dy = t2.y - g2.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const nx = -uy, ny = ux;

    if (col === 1) {
      // Windup golden-white diamond glint at pulled-back blade tip
      drawGlint(putPx, p, t1.x, t1.y, 4, pal.gold, pal.white, 0.95);
    } else if (col === 2) {
      // Peak piercing needle streak + concentric cerulean wind-ring
      const start = { x: g2.x + ux * 2, y: g2.y + uy * 2 };
      const end = { x: t2.x + ux * 11, y: t2.y + uy * 11 };
      const total = Math.hypot(end.x - start.x, end.y - start.y);
      const steps = Math.ceil(total * 2.5);
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = start.x + (end.x - start.x) * u;
        const y = start.y + (end.y - start.y) * u;
        const env = Math.sin(u * Math.PI);
        putPx(p, x, y, u > 0.25 ? pal.white : pal.ice, clamp(0.45 + env * 0.65));
        if (u > 0.2 && u < 0.92) {
          putPx(p, x + nx * 0.9, y + ny * 0.9, pal.cyan, env * 0.85);
          putPx(p, x - nx * 0.9, y - ny * 0.9, pal.blue, env * 0.78);
        }
      }
      // Crisp wind-ring encircling the mid-blade
      const ringAt = { x: g2.x + ux * (len * 0.52), y: g2.y + uy * (len * 0.52) };
      drawTiltedRing(p, ringAt.x, ringAt.y, ux, uy, 7.5, 3.0, 0.95);
      // Tiny piercing tip flash
      drawGlint(putPx, p, end.x, end.y, 2, pal.cyan, pal.white, 0.9);
    } else if (col === 3) {
      // Follow-through thin fading needle + wispy blue slipstream arcs
      const dx3 = t3.x - g3.x, dy3 = t3.y - g3.y;
      const len3 = Math.hypot(dx3, dy3) || 1;
      const ux3 = dx3 / len3, uy3 = dy3 / len3;
      const nx3 = -uy3, ny3 = ux3;
      const start = { x: g3.x + ux3 * 5, y: g3.y + uy3 * 5 };
      const end = { x: t3.x + ux3 * 7, y: t3.y + uy3 * 7 };
      const steps = 45;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = start.x + (end.x - start.x) * u;
        const y = start.y + (end.y - start.y) * u;
        const env = Math.sin(u * Math.PI);
        putPx(p, x, y, u > 0.4 ? pal.ice : pal.cyan, env * 0.8);
      }
      // Two light cerulean slipstream arcs flanking the shaft
      for (const side of [-1, 1]) {
        for (let i = 0; i <= 24; i++) {
          const u = i / 24;
          const along = len3 * (0.28 + u * 0.55);
          const bulge = Math.sin(u * Math.PI) * 5.2 * side;
          const x = g3.x + ux3 * along + nx3 * bulge;
          const y = g3.y + uy3 * along + ny3 * bulge;
          putPx(p, x, y, u > 0.3 && u < 0.7 ? pal.cyan : pal.blue, Math.sin(u * Math.PI) * 0.75);
        }
      }
    } else if (col === 4) {
      // Subtle fading blue/gold motes near the thrust end
      putPx(p, t3.x + ux * 4 + nx * 3, t3.y + uy * 4 + ny * 3, pal.cyan, 0.6);
      putPx(p, t3.x + ux * 6 - nx * 2, t3.y + uy * 6 - ny * 2, pal.gold, 0.55);
      putPx(p, t3.x - ux * 2 + nx * 4, t3.y - uy * 2 + ny * 4, pal.blue, 0.5);
    }
  }));

  // Fencer hit spark: golden-white diamond glint -> cerulean+gold 4-point star -> blue/gold sparkle dust
  writeFileSync(resolve(outDir, 'fencer-basic-hit-spark.png'), packSpark((p, i, put) => {
    const cx = 24, cy = 24;
    if (i === 0) {
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const m = Math.abs(dx) + Math.abs(dy);
          if (m <= 2) put(p, cx + dx, cy + dy, pal.white, 1);
          else if (m <= 3) put(p, cx + dx, cy + dy, pal.gold, 0.92);
        }
      }
      for (const ang of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
        drawRay(put, p, cx, cy, ang, 2, 8.5, pal.white, pal.gold, 0.95);
      }
    } else if (i === 1) {
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          const m = Math.abs(dx) + Math.abs(dy);
          if (m <= 2) put(p, cx + dx, cy + dy, pal.white, 1);
          else if (m <= 4) put(p, cx + dx, cy + dy, pal.cyan, 0.9);
        }
      }
      for (const ang of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
        drawRay(put, p, cx, cy, ang, 2.5, 13.5, pal.cyan, pal.blue, 0.95, true);
      }
      for (const ang of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
        drawRay(put, p, cx, cy, ang, 3.5, 7.5, pal.gold, pal.gold, 0.85);
      }
    } else {
      put(p, cx, cy, pal.ice, 0.8);
      for (const ang of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
        put(p, cx + Math.cos(ang) * 9, cy + Math.sin(ang) * 9, pal.cyan, 0.7);
        put(p, cx + Math.cos(ang) * 13, cy + Math.sin(ang) * 13, pal.blue, 0.55);
      }
      for (const ang of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
        put(p, cx + Math.cos(ang) * 8, cy + Math.sin(ang) * 8, pal.gold, 0.6);
      }
    }
  }));

  writeFileSync(resolve(outDir, 'basic-slash.json'), JSON.stringify({
    character: 'fencer',
    source: 'PIXELFX',
    poseSource: 'assets/characters/fencer/source/blender/out/attack-poses.json',
    effects: {
      'basic-slash': {
        file: 'fencer-fx-basic-slash-4dir.png',
        frameSize: { width: W, height: H },
        effectOffset: { x: -OFF, y: -OFF },
        framesPerDirection: FRAMES,
        rowOrder: poses.rowOrder,
        impactIndex: poses.impactIndex,
        attachTo: 'actor-overlay',
      },
      'basic-hit-spark': {
        file: 'fencer-basic-hit-spark.png',
        frameSize: { width: 48, height: 48 },
        frames: 3,
        durationMs: [40, 55, 50],
        origin: { x: 24, y: 24 },
        attachTo: 'target-chest',
      },
    },
  }, null, 2) + '\n');
  console.log('Exported fencer basic thrust + hit spark');
}

// ============================================================================
// 3. BRAWLER — Jab (frame 1) + Cross (frame 3) kinetic shock-cones (48x48 -> 80x72)
// ============================================================================
{
  const outDir = resolve(root, 'assets/characters/brawler/modular/skills');
  mkdirSync(outDir, { recursive: true });
  copyFileSync(resolve(library, 'LICENSE'), resolve(outDir, 'PIXELFX-LICENSE.txt'));

  const kit = JSON.parse(readFileSync(resolve(root, 'assets/characters/brawler/modular/animation-and-equipment.json'), 'utf8'));
  const origins = kit.clips.attack.impactOrigins;
  const FACINGS = kit.rowOrder ?? ['se', 'sw', 'nw', 'ne'];
  const W = 80, H = 72, OFF_X = 16, OFF_Y = 12, FRAMES = 6;
  const putPx = makePutPx(W, H);

  const pal = {
    cream: hex('#fff7e0'),
    amber: hex('#ffbe55'),
    orange: hex('#e65c2e'),
    darkRed: hex('#8c281c'),
  };

  // Isometric forward punch unit vectors for each facing
  const DIR_VEC = {
    se: { x: 0.894, y: 0.447 },
    sw: { x: -0.894, y: 0.447 },
    nw: { x: -0.894, y: -0.447 },
    ne: { x: 0.894, y: -0.447 },
  };

  function drawPunchCone(p, tip, dir, radius, spread, heavy) {
    const ux = dir.x, uy = dir.y;
    const nx = -uy, ny = ux;
    // Parabolic shockwave cap wrapping the front of the fist
    const steps = 70;
    for (let i = 0; i <= steps; i++) {
      const s = (i / steps) * 2 - 1; // -1 .. +1
      const back = s * s * radius;
      const side = s * spread;
      const baseX = tip.x + ux * (2.5 - back) + nx * side;
      const baseY = tip.y + uy * (2.5 - back) + ny * side;
      const env = 1 - Math.abs(s) * 0.72;

      putPx(p, baseX + ux * 1.4, baseY + uy * 1.4, pal.orange, env * 0.82);
      putPx(p, baseX + ux * 0.6, baseY + uy * 0.6, pal.amber, env * 0.95);
      putPx(p, baseX, baseY, Math.abs(s) < 0.55 ? pal.cream : pal.amber, env);
      if (heavy && Math.abs(s) < 0.7) {
        putPx(p, baseX - ux * 1.0, baseY - uy * 1.0, pal.cream, env * 0.85);
      }
    }
    // Kinetic speedlines trailing backward off the punch
    const lines = heavy ? [-0.85, -0.45, 0, 0.45, 0.85] : [-0.65, 0, 0.65];
    for (const ls of lines) {
      const side = ls * (spread * 0.95);
      const startBack = ls * ls * (radius * 0.75);
      const len = (heavy ? 11 : 7.5) * (1 - Math.abs(ls) * 0.25);
      for (let d = 0; d <= len; d += 0.6) {
        const u = d / len;
        const lx = tip.x + ux * (1 - startBack - d) + nx * side;
        const ly = tip.y + uy * (1 - startBack - d) + ny * side;
        const col = u < 0.3 ? pal.cream : u < 0.68 ? pal.amber : pal.orange;
        putPx(p, lx, ly, col, (1 - u * 0.7) * 0.9);
      }
    }
  }

  function drawPunchWake(p, tip, dir, spread, heavy) {
    const ux = dir.x, uy = dir.y;
    const nx = -uy, ny = ux;
    const lines = heavy ? [-0.8, -0.35, 0.15, 0.65] : [-0.55, 0.2, 0.6];
    for (const ls of lines) {
      const side = ls * spread;
      const len = heavy ? 8.5 : 5.5;
      for (let d = 2; d <= 2 + len; d += 0.7) {
        const u = (d - 2) / len;
        const lx = tip.x - ux * d + nx * side;
        const ly = tip.y - uy * d + ny * side;
        putPx(p, lx, ly, u < 0.45 ? pal.orange : pal.darkRed, (1 - u) * 0.78);
      }
    }
  }

  writeFileSync(resolve(outDir, 'brawler-fx-basic-slash-4dir.png'), packSheet(W, H, FACINGS, FRAMES, (p, facing, _r, col) => {
    const dir = DIR_VEC[facing];
    const jab = { x: origins[facing]['1'].x + OFF_X, y: origins[facing]['1'].y + OFF_Y };
    const cross = { x: origins[facing]['3'].x + OFF_X, y: origins[facing]['3'].y + OFF_Y };

    if (col === 1) {
      // Jab impact!
      drawPunchCone(p, jab, dir, 5.5, 6.2, false);
    } else if (col === 2) {
      // Jab trailing air wisps
      drawPunchWake(p, jab, dir, 6.0, false);
    } else if (col === 3) {
      // Heavier Cross impact!
      drawPunchCone(p, cross, dir, 7.2, 8.2, true);
    } else if (col === 4) {
      // Cross trailing fiery air wisps
      drawPunchWake(p, cross, dir, 8.0, true);
    }
  }));

  // Brawler hit spark: bright cream-amber starburst -> hollow spiky fiery shockburst -> vermilion sparks
  writeFileSync(resolve(outDir, 'brawler-basic-hit-spark.png'), packSpark((p, i, put) => {
    const cx = 24, cy = 24;
    if (i === 0) {
      for (let dy = -5; dy <= 5; dy++) {
        for (let dx = -5; dx <= 5; dx++) {
          const d = Math.hypot(dx, dy);
          if (d <= 2.8) put(p, cx + dx, cy + dy, pal.cream, 1);
          else if (d <= 4.6) put(p, cx + dx, cy + dy, pal.amber, 0.94);
        }
      }
      for (let k = 0; k < 8; k++) {
        const ang = (k * Math.PI) / 4;
        const major = k % 2 === 0;
        drawRay(put, p, cx, cy, ang, 3, major ? 11 : 8, pal.cream, major ? pal.amber : pal.orange, 0.95, major);
      }
    } else if (i === 1) {
      for (let k = 0; k < 12; k++) {
        const ang = (k * Math.PI * 2) / 12;
        const len = k % 2 === 0 ? 13.5 : 10;
        drawRay(put, p, cx, cy, ang, 5.2, len, pal.amber, pal.orange, 0.94, k % 2 === 0);
        put(p, cx + Math.cos(ang) * (len + 1.5), cy + Math.sin(ang) * (len + 1.5), pal.darkRed, 0.78);
      }
      for (let a = 0; a < Math.PI * 2; a += 0.14) {
        put(p, cx + Math.cos(a) * 5.6, cy + Math.sin(a) * 5.6, pal.cream, 0.88);
      }
    } else {
      const angs = [0.2, 0.85, 1.55, 2.2, 2.95, 3.65, 4.35, 5.05, 5.75];
      const rads = [13, 10.5, 12.5, 9.5, 13.5, 11, 12, 10, 13];
      for (let k = 0; k < angs.length; k++) {
        put(p, cx + Math.cos(angs[k]) * rads[k], cy + Math.sin(angs[k]) * rads[k], k % 2 === 0 ? pal.orange : pal.darkRed, 0.68);
      }
    }
  }));

  writeFileSync(resolve(outDir, 'basic-slash.json'), JSON.stringify({
    character: 'brawler',
    source: 'PIXELFX',
    poseSource: 'assets/characters/brawler/modular/animation-and-equipment.json',
    effects: {
      'basic-slash': {
        file: 'brawler-fx-basic-slash-4dir.png',
        frameSize: { width: W, height: H },
        effectOffset: { x: -OFF_X, y: -OFF_Y },
        framesPerDirection: FRAMES,
        rowOrder: FACINGS,
        impactIndices: [1, 3],
        attachTo: 'actor-overlay',
      },
      'basic-hit-spark': {
        file: 'brawler-basic-hit-spark.png',
        frameSize: { width: 48, height: 48 },
        frames: 3,
        durationMs: [40, 50, 50],
        origin: { x: 24, y: 24 },
        attachTo: 'target-chest',
      },
    },
  }, null, 2) + '\n');
  console.log('Exported brawler basic jab-cross cones + hit spark');
}
