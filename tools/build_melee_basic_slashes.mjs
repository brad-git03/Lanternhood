/**
 * Export pose-locked 4-directional basic-attack slash overlays and compact
 * target hit-spark bursts for Crusader, Merchant, and Reaper using PixelFX.
 *
 * Reads each hero's Blender attack-poses.json and writes into
 * assets/characters/<hero>/modular/skills/:
 *   - <hero>-fx-basic-slash-4dir.png
 *   - <hero>-basic-hit-spark.png
 *   - basic-slash.json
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

function drawCrescent(putPx, p, p0, p1, p2, center, pal, rng, maxWidth = 5.4, sparkCount = 3) {
  const steps = 150;
  // Pass 1: outer colored rim
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = qbez(p0, p1, p2, t);
    const n = outwardNormal(p0, p1, p2, t, center);
    const env = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const rimAlpha = clamp(env * 1.15);
    if (rimAlpha < 0.12) continue;

    putPx(p, pt.x + n.x * 2.2, pt.y + n.y * 2.2, pal.rimDark, rimAlpha * 0.74);
    putPx(p, pt.x + n.x * 1.25, pt.y + n.y * 1.25, t > 0.32 ? pal.rimMid : pal.rimDark, rimAlpha * 0.94);
    if (t > 0.4 && t < 0.97) {
      putPx(p, pt.x + n.x * 0.6, pt.y + n.y * 0.6, pal.rimBright, rimAlpha * 0.96);
    }
  }

  // Pass 2: bright metallic/blade core tapering inward
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = qbez(p0, p1, p2, t);
    const n = outwardNormal(p0, p1, p2, t, center);
    const profile = Math.pow(t, 0.62) * Math.pow(1 - Math.max(0, (t - 0.88) / 0.12), 0.75);
    const thickness = Math.max(0.9, maxWidth * profile);
    const baseAlpha = clamp(0.35 + 0.65 * Math.sin(t * Math.PI * 0.92));

    for (let d = 0; d <= thickness; d += 0.55) {
      const u = d / Math.max(1, thickness);
      const px = pt.x - n.x * d;
      const py = pt.y - n.y * d;
      let col = pal.coreShadow;
      let a = baseAlpha;
      if (u < 0.3) {
        col = pal.coreBright;
        a = clamp(baseAlpha * 1.05);
      } else if (u < 0.68) {
        col = pal.coreMid;
        a = baseAlpha * 0.94;
      } else {
        col = pal.coreShadow;
        a = baseAlpha * (0.82 - (u - 0.68) * 0.75);
      }
      putPx(p, px, py, col, a);
    }
  }

  // Pass 3: small sparks peeling off the outer rim
  for (let k = 0; k < sparkCount; k++) {
    const st = 0.28 + (k / Math.max(1, sparkCount - 1)) * 0.58;
    const pt = qbez(p0, p1, p2, st);
    const n = outwardNormal(p0, p1, p2, st, center);
    const dist = 3.2 + rng.range(0.6, 2.8);
    const sx = pt.x + n.x * dist + rng.range(-1, 1);
    const sy = pt.y + n.y * dist + rng.range(-1, 1);
    putPx(p, sx, sy, st > 0.5 ? pal.rimBright : pal.rimMid, 0.95);
    putPx(p, sx + n.x, sy + n.y, pal.rimDark, 0.55);
  }
}

function drawWake(putPx, p, p0, p1, p2, center, pal, rng, sparkCount = 4) {
  const steps = 95;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = qbez(p0, p1, p2, t);
    const n = outwardNormal(p0, p1, p2, t, center);
    const env = Math.sin(t * Math.PI);
    if (env < 0.14) continue;

    const bright = t > 0.35 && t < 0.85;
    putPx(p, pt.x, pt.y, bright ? pal.rimBright : pal.rimMid, env * 0.9);
    putPx(p, pt.x - n.x * 0.95, pt.y - n.y * 0.95, pal.rimDark, env * 0.72);
    if (bright && i % 3 === 0) {
      putPx(p, pt.x + n.x * 0.85, pt.y + n.y * 0.85, pal.rimMid, env * 0.65);
    }
  }
  for (let k = 0; k < sparkCount; k++) {
    const st = 0.2 + (k / Math.max(1, sparkCount - 1)) * 0.72;
    const pt = qbez(p0, p1, p2, st);
    const n = outwardNormal(p0, p1, p2, st, center);
    const dist = 2.6 + rng.range(1.0, 4.2);
    const sx = pt.x + n.x * dist + rng.range(-1.3, 1.3);
    const sy = pt.y + n.y * dist + rng.range(-1.3, 1.3);
    putPx(p, sx, sy, st > 0.5 ? pal.rimBright : pal.rimMid, 0.85);
  }
}

function drawEmbers(putPx, p, p0, p1, p2, center, pal, rng, count = 4) {
  for (let k = 0; k < count; k++) {
    const st = 0.25 + (k / Math.max(1, count - 1)) * 0.68;
    const pt = qbez(p0, p1, p2, st);
    const n = outwardNormal(p0, p1, p2, st, center);
    const dist = 4.6 + rng.range(1.5, 4.8);
    const sx = pt.x + n.x * dist + rng.range(-1.6, 1.6);
    const sy = pt.y + n.y * dist + rng.range(-1.6, 1.6);
    putPx(p, sx, sy, k % 2 === 0 ? pal.rimMid : pal.rimDark, 0.62);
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

/** Write a hero's 4-dir basic slash sheet + 3-frame hit spark + basic-slash.json. */
function exportHero(spec) {
  const { id, posesPath, outDir, frameW, frameH, offX, offY, pal, sparkStyle, seedBase, buildDir } = spec;
  mkdirSync(outDir, { recursive: true });
  copyFileSync(resolve(library, 'LICENSE'), resolve(outDir, 'PIXELFX-LICENSE.txt'));

  const poses = JSON.parse(readFileSync(posesPath, 'utf8'));
  const facings = poses.rowOrder;
  const rows = poses.grips || poses.frames;
  const frames = rows[facings[0]].length;

  const slashW = frameW * frames;
  const slashH = frameH * facings.length;
  const slashSheet = new Uint8Array(slashW * slashH * 4);
  const putSlash = makePutPx(frameW, frameH);

  for (let r = 0; r < facings.length; r++) {
    const facing = facings[r];
    const dirFrames = rows[facing];
    const rng = new Rng(seedBase + r * 113);
    const drawCol = buildDir(facing, dirFrames, offX, offY, pal, rng, putSlash);

    for (let c = 0; c < frames; c++) {
      const rgba = renderFx(frameW, frameH, (p) => drawCol(p, c));
      const tx = c * frameW;
      const ty = r * frameH;
      for (let y = 0; y < frameH; y++) {
        slashSheet.set(
          rgba.subarray(y * frameW * 4, (y + 1) * frameW * 4),
          ((ty + y) * slashW + tx) * 4,
        );
      }
    }
  }

  const slashFile = `${id}-fx-basic-slash-4dir.png`;
  writeFileSync(resolve(outDir, slashFile), encodePNG(slashW, slashH, slashSheet));

  // Build 3-frame 48x48 hit spark matching each hero's Nano Banana concept
  const SPARK_W = 48;
  const SPARK_H = 48;
  const SPARK_FRAMES = 3;
  const sparkSheet = new Uint8Array(SPARK_W * SPARK_FRAMES * SPARK_H * 4);
  const putSpark = makePutPx(SPARK_W, SPARK_H);
  const cx = 24;
  const cy = 24;

  for (let i = 0; i < SPARK_FRAMES; i++) {
    const rgba = renderFx(SPARK_W, SPARK_H, (p) => {
      if (sparkStyle === 'holy-star') {
        // Crusader: crisp 8-point holy white-gold starburst
        if (i === 0) {
          for (let dy = -4; dy <= 4; dy++) {
            for (let dx = -4; dx <= 4; dx++) {
              const d = Math.hypot(dx, dy);
              if (d <= 2.6) putSpark(p, cx + dx, cy + dy, pal.coreBright, 1);
              else if (d <= 3.9) putSpark(p, cx + dx, cy + dy, pal.coreMid, 0.92);
            }
          }
          for (let k = 0; k < 8; k++) {
            const ang = (k * Math.PI) / 4;
            const major = k % 2 === 0;
            drawRay(putSpark, p, cx, cy, ang, 2, major ? 11 : 7.5, pal.coreBright, major ? pal.rimBright : pal.rimMid, 0.95, major);
            if (major) putSpark(p, cx + Math.cos(ang) * 12, cy + Math.sin(ang) * 12, pal.rimDark, 0.85);
          }
        } else if (i === 1) {
          for (let dy = -4; dy <= 4; dy++) {
            for (let dx = -4; dx <= 4; dx++) {
              const d = Math.hypot(dx, dy);
              if (d <= 2.4) putSpark(p, cx + dx, cy + dy, pal.coreBright, 0.92);
              else if (d <= 4.1) putSpark(p, cx + dx, cy + dy, pal.coreMid, 0.78);
            }
          }
          const angles = [0.2, 0.95, 1.65, 2.45, 3.2, 4.0, 4.8, 5.55];
          for (let k = 0; k < angles.length; k++) {
            const ang = angles[k];
            const len = k % 2 === 0 ? 13.5 : 10.5;
            drawRay(putSpark, p, cx, cy, ang, 4.5, len, pal.rimBright, pal.rimMid, 0.92);
            putSpark(p, cx + Math.cos(ang) * (len + 1.5), cy + Math.sin(ang) * (len + 1.5), pal.rimDark, 0.72);
          }
        } else {
          const angles = [0.25, 1.0, 1.85, 2.65, 3.55, 4.4, 5.25];
          const radii = [12, 9.5, 13, 10, 12.5, 9.5, 11.5];
          for (let k = 0; k < angles.length; k++) {
            putSpark(p, cx + Math.cos(angles[k]) * radii[k], cy + Math.sin(angles[k]) * radii[k], k % 2 === 0 ? pal.rimMid : pal.rimDark, 0.7);
          }
        }
      } else if (sparkStyle === 'hammer-smash') {
        // Merchant: horizontal heavy squash-flash -> spiky brass ring -> brass sparks
        if (i === 0) {
          for (let dy = -5; dy <= 5; dy++) {
            for (let dx = -15; dx <= 15; dx++) {
              const ell = Math.hypot(dx / 13.5, dy / 3.6);
              if (ell <= 0.45) putSpark(p, cx + dx, cy + dy, pal.coreBright, 1);
              else if (ell <= 0.78) putSpark(p, cx + dx, cy + dy, pal.rimBright, 0.95);
              else if (ell <= 1.0) putSpark(p, cx + dx, cy + dy, pal.rimMid, 0.85);
            }
          }
          drawRay(putSpark, p, cx, cy, 0, 10, 16, pal.rimBright, pal.rimDark, 0.9);
          drawRay(putSpark, p, cx, cy, Math.PI, 10, 16, pal.rimBright, pal.rimDark, 0.9);
        } else if (i === 1) {
          // Hollow spiky brass impact ring
          for (let k = 0; k < 10; k++) {
            const ang = (k * Math.PI * 2) / 10 + 0.18;
            const len = k % 2 === 0 ? 12.5 : 9.5;
            drawRay(putSpark, p, cx, cy, ang, 4.5, len, pal.rimBright, pal.rimMid, 0.94, k % 2 === 0);
            putSpark(p, cx + Math.cos(ang) * (len + 1.5), cy + Math.sin(ang) * (len + 1.5), pal.rimDark, 0.75);
          }
          for (let a = 0; a < Math.PI * 2; a += 0.16) {
            putSpark(p, cx + Math.cos(a) * 5.2, cy + Math.sin(a) * 4.5, pal.rimBright, 0.85);
          }
        } else {
          const angles = [0.1, 0.75, 1.5, 2.25, 3.05, 3.85, 4.6, 5.45];
          const radii = [13, 10.5, 12, 11, 13.5, 10, 12.5, 11];
          for (let k = 0; k < angles.length; k++) {
            putSpark(p, cx + Math.cos(angles[k]) * radii[k], cy + Math.sin(angles[k]) * radii[k], k % 2 === 0 ? pal.rimMid : pal.rimDark, 0.68);
          }
        }
      } else {
        // Reaper: razor diagonal X-slash cross -> expanding crimson X -> crimson wisps
        if (i === 0) {
          for (let dy = -3; dy <= 3; dy++) {
            for (let dx = -3; dx <= 3; dx++) {
              if (Math.hypot(dx, dy) <= 2.3) putSpark(p, cx + dx, cy + dy, pal.coreBright, 1);
            }
          }
          for (const ang of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
            drawRay(putSpark, p, cx, cy, ang, 1.5, 11.5, pal.coreBright, pal.rimMid, 0.98, true);
            putSpark(p, cx + Math.cos(ang) * 12.5, cy + Math.sin(ang) * 12.5, pal.rimDark, 0.85);
          }
        } else if (i === 1) {
          for (let dy = -3; dy <= 3; dy++) {
            for (let dx = -3; dx <= 3; dx++) {
              if (Math.hypot(dx, dy) <= 2.0) putSpark(p, cx + dx, cy + dy, pal.coreBright, 0.92);
            }
          }
          for (const ang of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
            drawRay(putSpark, p, cx, cy, ang, 2.0, 14.5, pal.rimBright, pal.rimMid, 0.92, true);
            putSpark(p, cx + Math.cos(ang) * 15.5, cy + Math.sin(ang) * 15.5, pal.rimDark, 0.78);
            // Parallel thin razor wisps
            const nx = -Math.sin(ang) * 2.2;
            const ny = Math.cos(ang) * 2.2;
            drawRay(putSpark, p, cx + nx, cy + ny, ang, 5, 11, pal.rimMid, pal.rimDark, 0.65);
          }
        } else {
          for (const ang of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
            drawRay(putSpark, p, cx, cy, ang, 8.5, 14, pal.rimMid, pal.rimDark, 0.58);
          }
        }
      }
    });

    const tx = i * SPARK_W;
    for (let y = 0; y < SPARK_H; y++) {
      sparkSheet.set(
        rgba.subarray(y * SPARK_W * 4, (y + 1) * SPARK_W * 4),
        (y * SPARK_W * SPARK_FRAMES + tx) * 4,
      );
    }
  }

  const sparkFile = `${id}-basic-hit-spark.png`;
  writeFileSync(resolve(outDir, sparkFile), encodePNG(SPARK_W * SPARK_FRAMES, SPARK_H, sparkSheet));

  const manifest = {
    character: id,
    source: 'PIXELFX',
    poseSource: `assets/characters/${id}/source/blender/out/attack-poses.json`,
    effects: {
      'basic-slash': {
        file: slashFile,
        frameSize: { width: frameW, height: frameH },
        effectOffset: { x: -offX, y: -offY },
        framesPerDirection: frames,
        rowOrder: facings,
        impactIndex: poses.impactIndex ?? spec.impactIndex,
        attachTo: 'actor-overlay',
      },
      'basic-hit-spark': {
        file: sparkFile,
        frameSize: { width: SPARK_W, height: SPARK_H },
        frames: SPARK_FRAMES,
        durationMs: [45, 55, 55],
        origin: { x: cx, y: cy },
        attachTo: 'target-chest',
      },
    },
  };
  writeFileSync(resolve(outDir, 'basic-slash.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`Exported ${id}:`, slashFile, sparkFile);
}

// ============================================================================
// 1. CRUSADER — Heavy overhead mace slam (64x56 -> 96x80, 8 frames, impact=3)
// ============================================================================
exportHero({
  id: 'crusader',
  posesPath: resolve(root, 'assets/characters/crusader/source/blender/out/attack-poses.json'),
  outDir: resolve(root, 'assets/characters/crusader/modular/skills'),
  frameW: 96,
  frameH: 80,
  offX: 16,
  offY: 12,
  seedBase: 2101,
  sparkStyle: 'holy-star',
  pal: {
    coreBright: hex('#ffffff'),
    coreMid: hex('#e2e9f7'),
    coreShadow: hex('#a7b6cf'),
    rimBright: hex('#fff4c2'),
    rimMid: hex('#f5c445'),
    rimDark: hex('#c67c1e'),
  },
  buildDir(facing, dirFrames, offX, offY, pal, rng, putPx) {
    const toFx = (pt) => ({ x: pt.x + offX, y: pt.y + offY });
    const h2 = toFx(dirFrames[2].mace.head);
    const h3 = toFx(dirFrames[3].mace.head);
    const center = { x: 32 + offX, y: 34 + offY };

    const ctrl = {
      se: {
        start: { x: h2.x + 2, y: h2.y - 2 },
        ctrl: { x: 56 + offX, y: 18 + offY },
        end: { x: h3.x + 3, y: h3.y + 2 },
        wakeStart: { x: 46 + offX, y: 24 + offY },
        wakeCtrl: { x: 59 + offX, y: 36 + offY },
        wakeEnd: { x: h3.x + 2, y: h3.y + 3 },
      },
      sw: {
        start: { x: h2.x - 2, y: h2.y - 2 },
        ctrl: { x: 8 + offX, y: 18 + offY },
        end: { x: h3.x - 3, y: h3.y + 2 },
        wakeStart: { x: 18 + offX, y: 24 + offY },
        wakeCtrl: { x: 5 + offX, y: 36 + offY },
        wakeEnd: { x: h3.x - 2, y: h3.y + 3 },
      },
      nw: {
        start: { x: h2.x - 2, y: h2.y - 4 },
        ctrl: { x: 14 + offX, y: 4 + offY },
        end: { x: h3.x - 3, y: h3.y + 1 },
        wakeStart: { x: 24 + offX, y: 10 + offY },
        wakeCtrl: { x: 8 + offX, y: 18 + offY },
        wakeEnd: { x: h3.x - 3, y: h3.y + 3 },
      },
      ne: {
        start: { x: h2.x + 2, y: h2.y - 4 },
        ctrl: { x: 50 + offX, y: 5 + offY },
        end: { x: h3.x + 4, y: h3.y + 1 },
        wakeStart: { x: 42 + offX, y: 10 + offY },
        wakeCtrl: { x: 56 + offX, y: 18 + offY },
        wakeEnd: { x: h3.x + 4, y: h3.y + 3 },
      },
    }[facing];

    return (p, col) => {
      if (col === 2) {
        drawGlint(putPx, p, h2.x, h2.y, 3, pal.rimBright, pal.coreBright, 0.92);
      } else if (col === 3) {
        drawCrescent(putPx, p, ctrl.start, ctrl.ctrl, ctrl.end, center, pal, rng, 5.2, 3);
      } else if (col === 4) {
        drawWake(putPx, p, ctrl.wakeStart, ctrl.wakeCtrl, ctrl.wakeEnd, center, pal, rng, 4);
      } else if (col === 5) {
        drawEmbers(putPx, p, ctrl.wakeStart, ctrl.wakeCtrl, ctrl.wakeEnd, center, pal, rng, 4);
      }
    };
  },
});

// ============================================================================
// 2. MERCHANT — Two-handed mallet smash (64x64 -> 96x88, 7 frames, impact=2)
// ============================================================================
exportHero({
  id: 'merchant',
  posesPath: resolve(root, 'assets/characters/merchant/source/blender/out/attack-poses.json'),
  outDir: resolve(root, 'assets/characters/merchant/modular/skills'),
  frameW: 96,
  frameH: 88,
  offX: 16,
  offY: 12,
  impactIndex: 2,
  seedBase: 3203,
  sparkStyle: 'hammer-smash',
  pal: {
    coreBright: hex('#f2f5fa'),
    coreMid: hex('#c7d0df'),
    coreShadow: hex('#8d99ae'),
    rimBright: hex('#ffefb8'),
    rimMid: hex('#e6a234'),
    rimDark: hex('#9e5b1e'),
  },
  buildDir(facing, dirFrames, offX, offY, pal, rng, putPx) {
    const toFx = (pt) => ({ x: pt.x + offX, y: pt.y + offY });
    const t1 = toFx(dirFrames[1].strikeTip);
    const t2 = toFx(dirFrames[2].strikeTip);
    const center = { x: 32 + offX, y: 38 + offY };

    const ctrl = {
      se: {
        start: { x: t1.x + 2, y: t1.y - 1 },
        ctrl: { x: 60 + offX, y: 30 + offY },
        end: { x: t2.x + 3, y: t2.y + 2 },
        wakeStart: { x: 48 + offX, y: 30 + offY },
        wakeCtrl: { x: 61 + offX, y: 46 + offY },
        wakeEnd: { x: t2.x + 2, y: t2.y + 3 },
      },
      sw: {
        start: { x: t1.x - 2, y: t1.y - 1 },
        ctrl: { x: 4 + offX, y: 30 + offY },
        end: { x: t2.x - 3, y: t2.y + 2 },
        wakeStart: { x: 16 + offX, y: 30 + offY },
        wakeCtrl: { x: 3 + offX, y: 46 + offY },
        wakeEnd: { x: t2.x - 2, y: t2.y + 3 },
      },
      nw: {
        start: { x: t1.x - 2, y: t1.y - 1 },
        ctrl: { x: 6 + offX, y: 14 + offY },
        end: { x: t2.x - 3, y: t2.y + 2 },
        wakeStart: { x: 18 + offX, y: 16 + offY },
        wakeCtrl: { x: 6 + offX, y: 28 + offY },
        wakeEnd: { x: t2.x - 3, y: t2.y + 3 },
      },
      ne: {
        start: { x: t1.x + 2, y: t1.y - 1 },
        ctrl: { x: 58 + offX, y: 14 + offY },
        end: { x: t2.x + 3, y: t2.y + 2 },
        wakeStart: { x: 46 + offX, y: 16 + offY },
        wakeCtrl: { x: 58 + offX, y: 28 + offY },
        wakeEnd: { x: t2.x + 3, y: t2.y + 3 },
      },
    }[facing];

    return (p, col) => {
      if (col === 1) {
        drawGlint(putPx, p, t1.x, t1.y, 3, pal.rimBright, pal.coreBright, 0.9);
      } else if (col === 2) {
        drawCrescent(putPx, p, ctrl.start, ctrl.ctrl, ctrl.end, center, pal, rng, 5.8, 3);
      } else if (col === 3) {
        drawWake(putPx, p, ctrl.wakeStart, ctrl.wakeCtrl, ctrl.wakeEnd, center, pal, rng, 4);
      } else if (col === 4) {
        drawEmbers(putPx, p, ctrl.wakeStart, ctrl.wakeCtrl, ctrl.wakeEnd, center, pal, rng, 4);
      }
    };
  },
});

// ============================================================================
// 3. REAPER — Wide horizontal scythe cleave (88x88 -> 112x112, 7 frames, impact=3)
// ============================================================================
exportHero({
  id: 'reaper',
  posesPath: resolve(root, 'assets/characters/reaper/source/blender/out/attack-poses.json'),
  outDir: resolve(root, 'assets/characters/reaper/modular/skills'),
  frameW: 112,
  frameH: 112,
  offX: 12,
  offY: 12,
  seedBase: 4307,
  sparkStyle: 'crimson-x',
  pal: {
    coreBright: hex('#fff4f8'),
    coreMid: hex('#e6eef7'),
    coreShadow: hex('#c9b3c4'),
    rimBright: hex('#ff9cb5'),
    rimMid: hex('#e33c61'),
    rimDark: hex('#7d1638'),
  },
  buildDir(facing, dirFrames, offX, offY, pal, rng, putPx) {
    const toFx = (pt) => ({ x: pt.x + offX, y: pt.y + offY });
    const t1 = toFx(dirFrames[1].bladeTip);
    const t2 = toFx(dirFrames[2].bladeTip);
    const t3 = toFx(dirFrames[3].bladeTip);
    const t4 = toFx(dirFrames[4].bladeTip);
    const center = { x: 44 + offX, y: 50 + offY };

    const ctrl = {
      // SE: sweeps left -> front-bottom -> right-forward (t1 -> t2 -> t3 -> t4)
      se: {
        openStart: { x: t1.x + 2, y: t1.y + 4 },
        openCtrl: { x: 50 + offX, y: 69 + offY },
        openEnd: { x: t2.x + 2, y: t2.y + 4 },
        peakStart: { x: 24 + offX, y: 60 + offY },
        peakCtrl: { x: 56 + offX, y: 74 + offY },
        peakEnd: { x: t3.x + 3, y: t3.y + 1 },
        wakeStart: { x: 46 + offX, y: 69 + offY },
        wakeCtrl: { x: 78 + offX, y: 62 + offY },
        wakeEnd: { x: t4.x + 3, y: t4.y - 1 },
      },
      // SW: sweeps upper-left -> front-left -> lower-front (t1 -> t2 -> t3 -> t4)
      sw: {
        openStart: { x: t1.x + 1, y: t1.y + 2 },
        openCtrl: { x: 0 + offX, y: 42 + offY },
        openEnd: { x: t2.x - 1, y: t2.y + 2 },
        peakStart: { x: t1.x + 2, y: t1.y + 4 },
        peakCtrl: { x: -2 + offX, y: 52 + offY },
        peakEnd: { x: t3.x - 1, y: t3.y + 3 },
        wakeStart: { x: t3.x, y: t3.y + 2 },
        wakeCtrl: { x: 24 + offX, y: 68 + offY },
        wakeEnd: { x: t4.x + 3, y: t4.y + 2 },
      },
      // NW: sweeps upper-right -> top-back -> upper-left -> mid-left (t1 -> t2 -> t3 -> t4)
      nw: {
        openStart: { x: t1.x - 2, y: t1.y - 1 },
        openCtrl: { x: 36 + offX, y: 8 + offY },
        openEnd: { x: t2.x - 2, y: t2.y - 1 },
        peakStart: { x: t1.x - 4, y: t1.y - 1 },
        peakCtrl: { x: 28 + offX, y: 8 + offY },
        peakEnd: { x: t3.x - 3, y: t3.y + 1 },
        wakeStart: { x: t2.x, y: t2.y + 1 },
        wakeCtrl: { x: 4 + offX, y: 28 + offY },
        wakeEnd: { x: t4.x - 2, y: t4.y + 2 },
      },
      // NE: sweeps lower-right -> right-side -> upper-right -> top (t1 -> t2 -> t3 -> t4)
      ne: {
        openStart: { x: t1.x, y: t1.y + 4 },
        openCtrl: { x: 92 + offX, y: 34 + offY },
        openEnd: { x: t2.x + 2, y: t2.y - 2 },
        peakStart: { x: 80 + offX, y: 50 + offY },
        peakCtrl: { x: 94 + offX, y: 31 + offY },
        peakEnd: { x: t3.x + 2, y: t3.y - 4 },
        wakeStart: { x: t3.x + 1, y: t3.y - 3 },
        wakeCtrl: { x: 64 + offX, y: 12 + offY },
        wakeEnd: { x: t4.x - 2, y: t4.y - 1 },
      },
    }[facing];

    return (p, col) => {
      if (col === 1) {
        drawGlint(putPx, p, t1.x, t1.y, 3, pal.rimBright, pal.coreBright, 0.88);
      } else if (col === 2) {
        drawCrescent(putPx, p, ctrl.openStart, ctrl.openCtrl, ctrl.openEnd, center, pal, rng, 3.8, 2);
      } else if (col === 3) {
        drawCrescent(putPx, p, ctrl.peakStart, ctrl.peakCtrl, ctrl.peakEnd, center, pal, rng, 5.6, 4);
      } else if (col === 4) {
        drawWake(putPx, p, ctrl.wakeStart, ctrl.wakeCtrl, ctrl.wakeEnd, center, pal, rng, 4);
      } else if (col === 5) {
        drawEmbers(putPx, p, ctrl.wakeStart, ctrl.wakeCtrl, ctrl.wakeEnd, center, pal, rng, 4);
      }
    };
  },
});
