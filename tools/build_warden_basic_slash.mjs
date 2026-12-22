/**
 * Export Lantern Warden's pose-locked 4-directional basic-attack slash overlay
 * and compact target hit-spark burst using PixelFX.
 *
 * Reads assets/characters/lantern-warden/source/blender/out/attack-poses.json
 * and outputs:
 *   - assets/characters/lantern-warden/modular/skills/lantern-warden-fx-basic-slash-4dir.png
 *   - assets/characters/lantern-warden/modular/skills/lantern-warden-basic-hit-spark.png
 *   - assets/characters/lantern-warden/modular/skills/basic-slash.json
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const library = resolve(process.argv[2] ?? '../PIXELFX');
const load = (p) => import(pathToFileURL(resolve(library, p)).href);
const { createFx, createFrame, composite, Rng, hex } = await load('src/core/index.js');
const { encodePNG } = await load('tools/lib/png.mjs');

const root = fileURLToPath(new URL('..', import.meta.url));
const posesPath = resolve(root, 'assets/characters/lantern-warden/source/blender/out/attack-poses.json');
const outDir = resolve(root, 'assets/characters/lantern-warden/modular/skills');
mkdirSync(outDir, { recursive: true });
copyFileSync(resolve(library, 'LICENSE'), resolve(outDir, 'PIXELFX-LICENSE.txt'));

const poses = JSON.parse(readFileSync(posesPath, 'utf8'));
const FACINGS = poses.rowOrder; // ['se', 'sw', 'nw', 'ne']
const FRAME_W = 80;
const FRAME_H = 72;
const OFF_X = 16; // -effectOffset.x
const OFF_Y = 12; // -effectOffset.y
const FRAMES = 5;

// Palette from approved Nano Banana concept sheet
const C = {
  white: hex('#ffffff'),
  ice: hex('#d9e4f5'),
  steel: hex('#8fa3bf'),
  amberBright: hex('#ffe08a'),
  amber: hex('#f59b38'),
  ember: hex('#b84a1b'),
  ink: hex('#231824'),
};

const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));

/** Evaluate a quadratic Bezier curve at t in [0, 1]. */
function qbez(p0, p1, p2, t) {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

/** Outward unit normal for a quadratic Bezier at t (pointing away from center). */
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

/** Map a 48x48 character-space point into the 80x72 effect canvas. */
function toFx(pt) {
  return { x: pt.x + OFF_X, y: pt.y + OFF_Y };
}

/**
 * Per-direction swing geometry anchored directly to Blender's attack-poses.json
 * grip and bladeTip points. Control points bow the crescent along the actual
 * 2:1 isometric arc of the Warden's sword swing.
 */
function buildSwingGeometry(facing) {
  const f = poses.frames[facing];
  const tip1 = toFx(f[1].bladeTip);
  const tip2 = toFx(f[2].bladeTip);
  const tip3 = toFx(f[3].bladeTip);
  const grip2 = toFx(f[2]);

  // Extend the peak tip slightly (2.5px) along the blade direction for crisp reach
  const bdx = tip2.x - grip2.x;
  const bdy = tip2.y - grip2.y;
  const blen = Math.hypot(bdx, bdy) || 1;
  const peakEnd = { x: tip2.x + (bdx / blen) * 2.5, y: tip2.y + (bdy / blen) * 2.5 };

  // Character chest center in 80x72 effect space
  const center = { x: 24 + OFF_X, y: 30 + OFF_Y };

  // Directional arc control points tuned to each facing's actual Blender swing plane
  const ctrlMap = {
    // SE: windup upper-left -> sweeps low across front-bottom -> lower-right tip
    se: {
      peakStart: { x: tip1.x + 2, y: tip1.y + 8 },
      peakCtrl: { x: 20 + OFF_X, y: 56 + OFF_Y },
      peakEnd,
      followStart: { x: 24 + OFF_X, y: 47 + OFF_Y },
      followCtrl: { x: 46 + OFF_X, y: 44 + OFF_Y },
      followEnd: { x: tip3.x + 7, y: tip3.y + 2 },
    },
    // SW: windup overhead -> sweeps down-left across front -> lower-left tip -> lower-right follow
    sw: {
      peakStart: { x: tip1.x - 4, y: tip1.y + 4 },
      peakCtrl: { x: -6 + OFF_X, y: 26 + OFF_Y },
      peakEnd,
      followStart: { x: tip2.x + 1, y: tip2.y + 2 },
      followCtrl: { x: 20 + OFF_X, y: 51 + OFF_Y },
      followEnd: { x: tip3.x + 2, y: tip3.y + 1 },
    },
    // NW: windup upper-right -> sweeps over top-back -> mid-left tip -> lower-left follow
    nw: {
      peakStart: { x: tip1.x - 4, y: tip1.y - 1 },
      peakCtrl: { x: 22 + OFF_X, y: 2 + OFF_Y },
      peakEnd,
      followStart: { x: tip2.x + 2, y: tip2.y - 2 },
      followCtrl: { x: 2 + OFF_X, y: 36 + OFF_Y },
      followEnd: { x: tip3.x - 1, y: tip3.y + 1 },
    },
    // NE: windup mid-right -> sweeps up-right -> upper-right tip -> arcs high over top to mid-left follow
    ne: {
      peakStart: { x: 36 + OFF_X, y: 44 + OFF_Y },
      peakCtrl: { x: 56 + OFF_X, y: 30 + OFF_Y },
      peakEnd: { x: tip2.x + 2, y: tip2.y - 6 },
      followStart: { x: tip2.x + 2, y: tip2.y - 4 },
      followCtrl: { x: 26 + OFF_X, y: 4 + OFF_Y },
      followEnd: { x: tip3.x + 1, y: tip3.y - 2 },
    },
  };

  return { tip1, tip2, tip3, center, ...ctrlMap[facing] };
}

/** Render a PixelFX painter callback into an RGBA buffer. */
function renderFx(w, h, drawFn) {
  const frame = createFrame(w, h);
  const fx = createFx({ meta: { duration: 1, loop: false }, draw: (p) => drawFn(p) }, { x: 0, y: 0 });
  fx.draw(frame);
  return composite(frame, new Uint8ClampedArray(w * h * 4));
}

/** Paint a single pixel onto a PixelFX painter (integer snapped, clamped). */
function putPx(p, x, y, color, alpha = 1) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || iy < 0 || ix >= FRAME_W || iy >= FRAME_H || alpha <= 0.02) return;
  p.dot(ix, iy, color, clamp(alpha));
}

/** Draw a crisp 4-point steel glint spark. */
function drawGlint(frame, cx, cy, arm, color, coreColor, alpha = 1) {
  putPx(frame, cx, cy, coreColor, alpha);
  for (let d = 1; d <= arm; d++) {
    const a = alpha * (1 - (d - 0.3) / (arm + 0.8));
    putPx(frame, cx + d, cy, d === 1 ? coreColor : color, a);
    putPx(frame, cx - d, cy, d === 1 ? coreColor : color, a);
    putPx(frame, cx, cy + d, d === 1 ? coreColor : color, a);
    putPx(frame, cx, cy - d, d === 1 ? coreColor : color, a);
  }
}

/** Draw a crisp tapered steel + warm lantern-amber crescent ribbon. */
function drawPeakCrescent(frame, p0, p1, p2, center, rng) {
  const steps = 140;
  // Pass 1: subtle dark ink & warm amber outer rim along outer edge
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = qbez(p0, p1, p2, t);
    const n = outwardNormal(p0, p1, p2, t, center);
    // Width profile: sleek taper at tail (t=0), fullest around t=0.68..0.88, sharp tip at t=1
    const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const rimAlpha = clamp(envelope * 1.15);
    if (rimAlpha < 0.12) continue;

    // Outer amber rim (1.5px outside core)
    putPx(frame, pt.x + n.x * 2.1, pt.y + n.y * 2.1, C.ember, rimAlpha * 0.72);
    putPx(frame, pt.x + n.x * 1.2, pt.y + n.y * 1.2, t > 0.35 ? C.amber : C.ember, rimAlpha * 0.92);
    if (t > 0.45 && t < 0.96) {
      putPx(frame, pt.x + n.x * 0.6, pt.y + n.y * 0.6, C.amberBright, rimAlpha * 0.95);
    }
  }

  // Pass 2: crisp steel-silver crescent body (tapered inward from outer leading edge)
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = qbez(p0, p1, p2, t);
    const n = outwardNormal(p0, p1, p2, t, center);
    const profile = Math.pow(t, 0.65) * Math.pow(1 - Math.max(0, (t - 0.88) / 0.12), 0.75);
    const thickness = Math.max(0.8, 5.2 * profile);
    const baseAlpha = clamp(0.35 + 0.65 * Math.sin(t * Math.PI * 0.92));

    for (let d = 0; d <= thickness; d += 0.55) {
      const u = d / Math.max(1, thickness);
      const px = pt.x - n.x * d;
      const py = pt.y - n.y * d;
      let col = C.steel;
      let a = baseAlpha;
      if (u < 0.28) {
        col = C.white;
        a = clamp(baseAlpha * 1.05);
      } else if (u < 0.66) {
        col = C.ice;
        a = baseAlpha * 0.95;
      } else {
        col = C.steel;
        a = baseAlpha * (0.85 - (u - 0.66) * 0.7);
      }
      putPx(frame, px, py, col, a);
    }
  }

  // Pass 3: 3 crisp tiny ember sparks peeling off the outer rim
  const sparkTs = [0.32, 0.62, 0.84];
  for (const st of sparkTs) {
    const pt = qbez(p0, p1, p2, st);
    const n = outwardNormal(p0, p1, p2, st, center);
    const dist = 3.2 + rng.range(0.5, 2.5);
    const sx = pt.x + n.x * dist + rng.range(-1, 1);
    const sy = pt.y + n.y * dist + rng.range(-1, 1);
    putPx(frame, sx, sy, st > 0.5 ? C.amberBright : C.amber, 0.95);
    putPx(frame, sx + n.x, sy + n.y, C.ember, 0.55);
  }
}

/** Frame 3: sleek fading warm lantern-amber wake + drifting embers. */
function drawFollowWake(frame, p0, p1, p2, center, rng) {
  const steps = 90;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pt = qbez(p0, p1, p2, t);
    const n = outwardNormal(p0, p1, p2, t, center);
    const env = Math.sin(t * Math.PI);
    if (env < 0.15) continue;

    // Thin 1–2px warm amber streak (matches concept frame 3)
    const bright = t > 0.35 && t < 0.85;
    putPx(frame, pt.x, pt.y, bright ? C.amberBright : C.amber, env * 0.92);
    putPx(frame, pt.x - n.x * 0.9, pt.y - n.y * 0.9, C.ember, env * 0.7);
    if (bright && i % 3 === 0) {
      putPx(frame, pt.x + n.x * 0.8, pt.y + n.y * 0.8, C.amber, env * 0.65);
    }
  }

  // 4 small ember sparks drifting outward
  for (const st of [0.22, 0.48, 0.72, 0.9]) {
    const pt = qbez(p0, p1, p2, st);
    const n = outwardNormal(p0, p1, p2, st, center);
    const dist = 2.5 + rng.range(1.0, 4.0);
    const sx = pt.x + n.x * dist + rng.range(-1.2, 1.2);
    const sy = pt.y + n.y * dist + rng.range(-1.2, 1.2);
    putPx(frame, sx, sy, st > 0.5 ? C.amberBright : C.amber, 0.85);
  }
}

/** Frame 4: 4 tiny dissipating ember specks. */
function drawDissipateEmbers(frame, p0, p1, p2, center, rng) {
  for (const st of [0.28, 0.54, 0.76, 0.92]) {
    const pt = qbez(p0, p1, p2, st);
    const n = outwardNormal(p0, p1, p2, st, center);
    const dist = 4.5 + rng.range(1.5, 4.5);
    const sx = pt.x + n.x * dist + rng.range(-1.5, 1.5);
    const sy = pt.y + n.y * dist + rng.range(-1.5, 1.5);
    putPx(frame, sx, sy, st > 0.6 ? C.amber : C.ember, 0.62);
  }
}

// 1. Build 4-directional 5-frame basic slash overlay sheet (400 x 288)
const slashW = FRAME_W * FRAMES;
const slashH = FRAME_H * FACINGS.length;
const slashSheet = new Uint8Array(slashW * slashH * 4);

for (let row = 0; row < FACINGS.length; row++) {
  const facing = FACINGS[row];
  const g = buildSwingGeometry(facing);
  const rng = new Rng(1041 + row * 97);

  for (let col = 0; col < FRAMES; col++) {
    const rgba = renderFx(FRAME_W, FRAME_H, (p) => {
      if (col === 1) {
        // Subtle steel windup glint at bladeTip
        drawGlint(p, g.tip1.x, g.tip1.y, 3, C.ice, C.white, 0.9);
        putPx(p, g.tip1.x + 1, g.tip1.y + 1, C.amberBright, 0.65);
      } else if (col === 2) {
        // Peak steel-silver crescent with warm lantern-amber rim
        drawPeakCrescent(p, g.peakStart, g.peakCtrl, g.peakEnd, g.center, rng);
      } else if (col === 3) {
        // Follow-through warm amber wake + embers
        drawFollowWake(p, g.followStart, g.followCtrl, g.followEnd, g.center, rng);
      } else if (col === 4) {
        // Fading ember specks
        drawDissipateEmbers(p, g.followStart, g.followCtrl, g.followEnd, g.center, rng);
      }
    });
    const tileX = col * FRAME_W;
    const tileY = row * FRAME_H;
    for (let y = 0; y < FRAME_H; y++) {
      slashSheet.set(
        rgba.subarray(y * FRAME_W * 4, (y + 1) * FRAME_W * 4),
        ((tileY + y) * slashW + tileX) * 4,
      );
    }
  }
}

const slashFile = 'lantern-warden-fx-basic-slash-4dir.png';
writeFileSync(resolve(outDir, slashFile), encodePNG(slashW, slashH, slashSheet));

// 2. Build compact 3-frame target hit-spark sheet (144 x 48)
const SPARK_W = 48;
const SPARK_H = 48;
const SPARK_FRAMES = 3;
const sparkSheet = new Uint8Array(SPARK_W * SPARK_FRAMES * SPARK_H * 4);
const cx = 24;
const cy = 24;

function drawRay(frame, angle, r0, r1, colInner, colOuter, alpha = 1, thickBase = false) {
  const steps = Math.max(4, Math.ceil((r1 - r0) * 2.5));
  const nx = -Math.sin(angle);
  const ny = Math.cos(angle);
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const r = r0 + (r1 - r0) * u;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    putPx(frame, x, y, u < 0.55 ? colInner : colOuter, alpha * (1 - u * 0.2));
    if (thickBase && u < 0.45) {
      putPx(frame, x + nx, y + ny, colInner, alpha * 0.78);
      putPx(frame, x - nx, y - ny, colInner, alpha * 0.78);
    }
  }
}

for (let i = 0; i < SPARK_FRAMES; i++) {
  const rgba = renderFx(SPARK_W, SPARK_H, (p) => {
    if (i === 0) {
      // Frame 0: sharp white-silver 8-point starburst with amber tips
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const d = Math.hypot(dx, dy);
          if (d <= 2.6) putPx(p, cx + dx, cy + dy, C.white, 1);
          else if (d <= 3.8) putPx(p, cx + dx, cy + dy, C.ice, 0.92);
        }
      }
      for (let k = 0; k < 8; k++) {
        const ang = (k * Math.PI) / 4;
        const major = k % 2 === 0;
        drawRay(p, ang, 2, major ? 10.5 : 7.5, C.white, major ? C.amberBright : C.amber, 0.95, major);
        if (major) {
          putPx(p, cx + Math.cos(ang) * 11.5, cy + Math.sin(ang) * 11.5, C.ember, 0.85);
        }
      }
    } else if (i === 1) {
      // Frame 1: expanding bright core + radial amber spark streaks
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const d = Math.hypot(dx, dy);
          if (d <= 2.6) putPx(p, cx + dx, cy + dy, C.white, 0.95);
          else if (d <= 4.1) putPx(p, cx + dx, cy + dy, C.ice, 0.78);
        }
      }
      const rayAngles = [0.15, 0.72, 1.48, 2.28, 3.05, 3.85, 4.65, 5.48];
      for (let k = 0; k < rayAngles.length; k++) {
        const ang = rayAngles[k];
        const len = k % 2 === 0 ? 13 : 10.5;
        drawRay(p, ang, 4.5, len, C.amberBright, C.amber, 0.92);
        putPx(p, cx + Math.cos(ang) * (len + 1.5), cy + Math.sin(ang) * (len + 1.5), C.ember, 0.72);
      }
    } else {
      // Frame 2: 7 small fading ember specks scattering outward
      const speckAngles = [0.2, 0.95, 1.75, 2.55, 3.4, 4.35, 5.3];
      const speckRadii = [11.5, 9.5, 12.5, 10.0, 12.0, 9.0, 11.0];
      for (let k = 0; k < speckAngles.length; k++) {
        const ang = speckAngles[k];
        const r = speckRadii[k];
        putPx(p, cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, k % 2 === 0 ? C.amber : C.ember, 0.7);
      }
    }
  });
  const tileX = i * SPARK_W;
  for (let y = 0; y < SPARK_H; y++) {
    sparkSheet.set(
      rgba.subarray(y * SPARK_W * 4, (y + 1) * SPARK_W * 4),
      (y * SPARK_W * SPARK_FRAMES + tileX) * 4,
    );
  }
}

const sparkFile = 'lantern-warden-basic-hit-spark.png';
writeFileSync(resolve(outDir, sparkFile), encodePNG(SPARK_W * SPARK_FRAMES, SPARK_H, sparkSheet));

const manifest = {
  character: 'lantern-warden',
  source: 'PIXELFX',
  poseSource: 'assets/characters/lantern-warden/source/blender/out/attack-poses.json',
  effects: {
    'basic-slash': {
      file: slashFile,
      frameSize: { width: FRAME_W, height: FRAME_H },
      effectOffset: { x: -OFF_X, y: -OFF_Y },
      framesPerDirection: FRAMES,
      rowOrder: FACINGS,
      impactIndex: poses.clip.impactIndex,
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
console.log('Exported Lantern Warden basic slash + hit spark:', slashFile, sparkFile);
