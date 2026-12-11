/** Export PIXELFX skill effect strips + metadata JSONs for all 6 Legendary & Mythic Lanternhood weapons. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const library = resolve(process.argv[2] ?? resolve(root, '../PIXELFX'));
const load = (p) => import(pathToFileURL(resolve(library, p)).href);
const { createFx, createFrame, composite, hex, ease, TAU, Rng } = await load('src/core/index.js');
const { encodePNG } = await load('tools/lib/png.mjs');

const colors = (...ramp) => ramp.map(hex);
// Druid palettes
const emerald = colors('#114a32', '#1f7a4d', '#38c776', '#84f2a8', '#dcffea');
const rose = colors('#692041', '#b33b6c', '#eb6e9f', '#ffa8cb', '#ffe0ee');
const gold = colors('#6e4814', '#b87f24', '#f2bd49', '#ffe385', '#fff8d4');
const bark = colors('#2e1f14', '#593b23', '#8c6134', '#c9984c', '#f5d78c');
const ivory = hex('#faf6e6');
// Necromancer palettes
const abyss = colors('#120c1c', '#2b1647', '#61259e', '#a847e8', '#e59cff', '#ffdbff');
const magenta = colors('#4d1140', '#9c227a', '#e649b8', '#ff9ce4');
const silver = colors('#4a5063', '#8c95ab', '#d4dce8', '#ffffff');
// Cryomancer palettes
const frost = colors('#112c59', '#1e5aa8', '#42b3f5', '#9ce8ff', '#f0ffff');
const aurora = colors('#2a1c63', '#6b3cc9', '#b86bff', '#70f2ff', '#e8ffff');
const unit = (v) => Math.max(0, Math.min(1, v));

function isoDiamond(p, rx, ry, tone, alpha, step = 1.5) {
  const pts = [[0, -ry], [rx, 0], [0, ry], [-rx, 0]];
  for (let i = 0; i < 4; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % 4];
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let k = 0; k <= n; k++) {
      const u = k / n;
      p.dot(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, tone, alpha);
    }
  }
}

function isoRing(p, r, tone, alpha, y = 0, step = 0.04) {
  for (let a = 0; a < TAU; a += step) {
    p.dot(Math.cos(a) * r, y + Math.sin(a) * r * 0.5, tone, alpha);
  }
}

function isoFill(p, rx, ry, tone, alpha, dither = 2) {
  for (let y = -Math.ceil(ry); y <= Math.ceil(ry); y++) {
    const span = Math.floor(rx * (1 - Math.abs(y) / ry));
    for (let x = -span; x <= span; x++) {
      if (dither <= 1 || ((x + y) & (dither - 1)) === 0) p.dot(x, y, tone, alpha);
    }
  }
}

function drawPetal(p, cx, cy, angle, len, wid, cOuter, cMid, cTip, alpha) {
  const ca = Math.cos(angle), sa = Math.sin(angle);
  const steps = Math.max(4, Math.ceil(len * 1.4));
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    const halfW = Math.sin(u * Math.PI) * wid;
    const px = cx + ca * u * len;
    const py = cy + sa * u * len * 0.58;
    const nx = -sa, ny = ca * 0.58;
    for (let w = -Math.ceil(halfW); w <= Math.ceil(halfW); w++) {
      p.dot(px + nx * w, py + ny * w, u > 0.72 ? cTip : Math.abs(w) >= halfW - 0.8 ? cOuter : cMid, alpha);
    }
  }
}

function drawLeaf(p, cx, cy, angle, size, alpha) {
  const ca = Math.cos(angle), sa = Math.sin(angle);
  for (let i = -size; i <= size; i++) {
    const u = (i + size) / (2 * size);
    const w = Math.sin(u * Math.PI) * size * 0.45;
    for (let j = -Math.ceil(w); j <= Math.ceil(w); j++) {
      p.dot(cx + ca * i - sa * j, cy + (sa * i + ca * j) * 0.65,
        j === 0 ? emerald[4] : u > 0.65 ? emerald[3] : emerald[2], alpha);
    }
  }
}

function drawCrystalPillar(p, cx, cy, halfW, height, ramp, alpha) {
  for (let y = 0; y <= height; y++) {
    const u = y / Math.max(1, height);
    const w = Math.max(1, Math.round(halfW * (u < 0.72 ? 1 - u * 0.25 : (1 - u) / 0.28)));
    for (let x = -w; x <= w; x++) {
      const tone = x <= -w + 1 ? ramp[3] : x >= w - 1 ? ramp[0] : x < 0 ? ramp[4] : ramp[2];
      p.dot(cx + x, cy - y, tone, alpha);
    }
  }
}

function exportWeaponFx(cls, weaponId, name, w, h, ox, oy, frames, frameMs, playback, drawFn) {
  const dir = resolve(root, `assets/characters/${cls}/weapons/${weaponId}`);
  mkdirSync(dir, { recursive: true });
  const image = new Uint8Array(w * frames * h * 4);
  let cur = 0;
  const effect = createFx(
    { meta: { duration: (frames * frameMs) / 1000, loop: true }, draw: (p) => drawFn(p, cur, frames) },
    { x: ox, y: oy },
  );
  for (let i = 0; i < frames; i++) {
    cur = i;
    const f = createFrame(w, h);
    if (i > 0) effect.update(frameMs / 1000);
    effect.draw(f);
    const rgba = composite(f, new Uint8ClampedArray(w * h * 4));
    for (let row = 0; row < h; row++) {
      image.set(rgba.subarray(row * w * 4, (row + 1) * w * 4), (row * w * frames + i * w) * 4);
    }
  }
  writeFileSync(resolve(dir, `${name}.png`), encodePNG(w * frames, h, image));
  const meta = {
    frameSize: { width: w, height: h },
    columns: frames,
    playback,
    rows: [{ direction: null, origin: { x: ox, y: oy }, frames: Array.from({ length: frames }, () => ({ durationMs: frameMs })) }],
  };
  writeFileSync(resolve(dir, `${name}.json`), JSON.stringify(meta, null, 2) + '\n');
  console.log(`Exported ${cls}/${weaponId}/${name}.png (${w}x${h} x${frames})`);
}

// ============================================================================
// 1. DRUID LEGENDARY: Heart of Yggdrasil — Eternal Blossom (3x3 tiles)
// ============================================================================
const bloomRng = new Rng(1042);
const bloomPetals = Array.from({ length: 24 }, () => ({
  angle: bloomRng.range(0, TAU), r0: bloomRng.range(4, 24), speed: bloomRng.range(16, 48),
  lift: bloomRng.range(18, 46), gold: bloomRng.range(0, 1) > 0.38,
}));
exportWeaponFx('druid', 'heart-of-yggdrasil', 'eternal-blossom', 192, 124, 96, 74, 16, 110, 'once', (p, i, total) => {
  const t = i / (total - 1);
  const fieldAlpha = i < 3 ? ease.outQuad(i / 3) * 0.55 : i >= 12 ? (1 - (i - 11) / 4.5) * 0.55 : 0.55;
  if (fieldAlpha > 0.02) {
    isoFill(p, 84, 42, emerald[0], fieldAlpha * 0.45, 2);
    isoDiamond(p, 86, 43, emerald[2], fieldAlpha * 0.95, 1.5);
    isoRing(p, 72, gold[2], fieldAlpha * 0.72, 0, 0.055);
  }
  if (i <= 2) {
    const u = i / 2, sy = -22 * (1 - u);
    p.glow(0, sy, 10 + u * 6, gold[3], 0.45);
    p.disc(0, sy, 3.2, gold[2], 1);
    p.disc(-1, sy - 1, 1.5, gold[4], 1);
    if (i >= 1) { drawLeaf(p, -6, 2, Math.PI * 0.85, 5, 0.95); drawLeaf(p, 6, 2, Math.PI * 0.15, 5, 0.95); }
    if (i === 2) isoRing(p, 24, emerald[3], 0.85);
    return;
  }
  const openU = i < 6 ? ease.outBack((i - 2) / 4) : 1;
  const fadeU = i >= 12 ? unit(1 - (i - 11.5) / 4.2) : 1;
  if (i >= 3 && i <= 6) {
    const wu = (i - 3) / 3.2, wr = 18 + ease.outCubic(wu) * 68;
    isoRing(p, wr, emerald[3], (1 - wu) * 0.95, 0, 0.03);
    isoRing(p, wr * 0.82, gold[3], (1 - wu) * 0.75, -2, 0.045);
  }
  if (i >= 8 && i <= 11) {
    const pu = (i - 8) / 3.2, pr = 14 + ease.outQuad(pu) * 72;
    isoRing(p, pr, emerald[3], (1 - pu) * 0.95, 0, 0.03);
    p.glow(0, -6, 26 * (1 - pu * 0.4), emerald[3], (1 - pu) * 0.4);
  }
  if (fadeU > 0.05) {
    for (let k = 0; k < 6; k++) {
      const a = k * (TAU / 6) + 0.25;
      drawLeaf(p, Math.cos(a) * 14 * unit(openU), Math.sin(a) * 7 * unit(openU) + 2, a, 7 + 4 * unit(openU), fadeU * 0.95);
    }
    for (let k = 0; k < 8; k++) drawPetal(p, 0, -2, k * (TAU / 8) + t * 0.25, 10 + 13 * unit(openU), 4.6, rose[1], rose[2], rose[4], fadeU);
    for (let k = 0; k < 6; k++) drawPetal(p, 0, -5, k * (TAU / 6) + 0.52 - t * 0.2, 6 + 9.5 * unit(openU), 3.6, gold[1], gold[2], gold[4], fadeU);
    p.glow(0, -6, 15, gold[3], fadeU * 0.45);
    p.disc(0, -6, 4.5 * unit(openU), gold[2], fadeU);
    p.disc(0, -7, 2.8 * unit(openU), emerald[3], fadeU);
  }
  if (i >= 11) {
    const du = (i - 11) / 4.2;
    for (const pt of bloomPetals) {
      const r = pt.r0 + pt.speed * ease.outQuad(du);
      const x = Math.cos(pt.angle + du * 0.9) * r, y = Math.sin(pt.angle + du * 0.9) * r * 0.5 - pt.lift * du;
      const al = (1 - du) ** 0.8, ramp = pt.gold ? gold : rose;
      p.dot(x, y, ramp[3], al); p.dot(x + 1, y, ramp[2], al * 0.85);
    }
  }
});

// ============================================================================
// 2. DRUID MYTHIC: Everbloom — Sanctuary of Yggdrasil (5x5) + Seed Orbit
// ============================================================================
const treeRng = new Rng(2088);
const canopyFlowers = Array.from({ length: 22 }, () => {
  const a = treeRng.range(0, TAU), r = treeRng.range(4, 34);
  return { x: Math.cos(a) * r, y: -48 + Math.sin(a) * r * 0.52, pink: treeRng.range(0, 1) > 0.62, phase: treeRng.range(0, TAU) };
});
const dissolveMotes = Array.from({ length: 44 }, () => ({
  x0: treeRng.range(-44, 44), y0: treeRng.range(-74, 14), vx: treeRng.range(-26, 26), vy: treeRng.range(-52, -16), tone: treeRng.range(0, 1),
}));
const roots = [
  [-6, 2, -28, 8, -56, 16, -86, 12], [6, 2, 30, 9, 58, 18, 92, 10],
  [-4, -2, -26, -12, -58, -18, -82, -26], [4, -2, 28, -11, 60, -17, 88, -24],
  [0, 5, -14, 20, -24, 38, -18, 52], [2, 5, 18, 22, 28, 38, 22, 50],
];
exportWeaponFx('druid', 'everbloom-root-of-creation', 'sanctuary-of-yggdrasil', 320, 210, 160, 126, 16, 130, 'once', (p, i, total) => {
  const t = i / (total - 1), rx = 148, ry = 74;
  const runeGrow = i < 3 ? ease.outCubic((i + 1) / 3) : 1;
  const fade = i >= 12 ? unit(1 - (i - 11.5) / 4.2) : 1;
  if (fade > 0.02) {
    isoFill(p, rx * runeGrow * 0.96, ry * runeGrow * 0.96, emerald[0], 0.36 * fade, 2);
    isoDiamond(p, rx * runeGrow, ry * runeGrow, emerald[2], 0.9 * fade, 1.5);
    isoDiamond(p, rx * runeGrow * 0.9, ry * runeGrow * 0.9, gold[2], 0.72 * fade, 2.2);
    isoRing(p, 118 * runeGrow, gold[3], 0.75 * fade, 0, 0.035);
    isoRing(p, 84 * runeGrow, emerald[3], 0.65 * fade, 0, 0.045);
    for (let k = 0; k < 8; k++) {
      const a = k * (TAU / 8) + t * 0.12;
      p.line(Math.cos(a) * 36 * runeGrow, Math.sin(a) * 18 * runeGrow,
        Math.cos(a) * 114 * runeGrow, Math.sin(a) * 57 * runeGrow, k % 2 === 0 ? gold[2] : emerald[2], 0.48 * fade);
    }
  }
  if (i >= 2 && fade > 0.05) {
    const rGrow = unit((i - 1.5) / 3.5);
    for (const pts of roots) {
      for (let s = 0; s < 3; s++) {
        const segU = unit(rGrow * 3 - s);
        if (segU <= 0) continue;
        const x0 = pts[s * 2], y0 = pts[s * 2 + 1];
        const x1 = x0 + (pts[(s + 1) * 2] - x0) * segU, y1 = y0 + (pts[(s + 1) * 2 + 1] - y0) * segU;
        p.line(x0, y0 + 1, x1, y1 + 1, bark[0], fade * 0.9);
        p.line(x0, y0, x1, y1, s === 2 ? emerald[3] : bark[2], fade * 0.95);
      }
    }
  }
  for (const start of [6, 9]) {
    if (i >= start && i <= start + 3) {
      const wu = (i - start) / 3.2, wr = 20 + ease.outCubic(wu) * 124;
      isoRing(p, wr, emerald[3], (1 - wu) * 0.95, 0, 0.025);
      isoRing(p, wr * 0.92, ivory, (1 - wu) * 0.55, -2, 0.045);
    }
  }
  if (i >= 3 && fade > 0.05) {
    const treeU = i < 6 ? ease.outBack((i - 2.5) / 3.5) : 1;
    const trunkH = 44 * unit(treeU);
    for (let y = 0; y <= trunkH; y++) {
      const u = y / Math.max(1, trunkH);
      const halfW = Math.max(2, Math.round(7 - u * 4 + (u > 0.78 ? (u - 0.78) * 18 : 0)));
      for (let x = -halfW; x <= halfW; x++) {
        p.dot(x, -y, x <= -halfW + 1 ? bark[0] : x >= halfW - 1 ? bark[3] : x < 0 ? bark[1] : bark[2], fade);
      }
      if (y % 2 === 0) p.dot(Math.round(Math.sin(y * 0.25) * 1.5), -y, gold[3], fade * 0.85);
    }
    if (treeU > 0.55) {
      const cu = unit((treeU - 0.55) / 0.45);
      for (const [px, py, pr] of [[0, -58, 19], [-18, -50, 16], [18, -50, 16], [-28, -42, 13], [28, -42, 13], [0, -45, 17], [-12, -62, 14], [12, -62, 14]]) {
        p.disc(px * cu, py, pr * cu, emerald[1], fade * 0.95);
        p.disc(px * cu - 2, py - 3, pr * cu * 0.72, emerald[2], fade * 0.95);
        p.disc(px * cu - 3, py - 5, pr * cu * 0.4, emerald[3], fade * 0.85);
      }
      p.glow(0, -52, 42 * cu, gold[3], fade * 0.25);
      for (const fl of canopyFlowers) {
        const pulse = 0.8 + 0.2 * Math.sin(t * TAU * 2 + fl.phase), fx = fl.x * cu, fy = fl.y, ramp = fl.pink ? rose : gold;
        p.dot(fx, fy, ivory, fade * pulse);
        p.dot(fx - 1, fy, ramp[3], fade * pulse); p.dot(fx + 1, fy, ramp[3], fade * pulse);
      }
    }
  }
  if (i >= 11) {
    const du = (i - 11) / 4.2;
    for (const m of dissolveMotes) {
      const x = m.x0 + m.vx * ease.outQuad(du), y = m.y0 + m.vy * du, al = (1 - du) ** 0.75;
      p.dot(x, y, m.tone < 0.45 ? gold[3] : m.tone < 0.75 ? rose[3] : ivory, al);
    }
  }
});

exportWeaponFx('druid', 'everbloom-root-of-creation', 'sanctuary-seed-orbit', 64, 64, 32, 34, 8, 90, 'loop', (p, i, total) => {
  const phase = (i / total) * TAU;
  for (let k = 0; k < 5; k++) {
    const a = phase + k * (TAU / 5);
    const x = Math.cos(a) * 18, y = Math.sin(a) * 7 - 4;
    p.glow(x, y, 5, gold[3], 0.45);
    p.disc(x, y, 1.8, k % 2 === 0 ? gold[4] : emerald[3], 1);
  }
});

// ============================================================================
// 3. NECROMANCER LEGENDARY: Codex of the Fallen — Raise Deathguard
// ============================================================================
const dgRng = new Rng(3033);
const dgFlames = Array.from({ length: 18 }, () => ({
  a: dgRng.range(0, TAU), r: dgRng.range(8, 30), h: dgRng.range(12, 30), lag: dgRng.range(0, 0.35),
}));
exportWeaponFx('necromancer', 'codex-of-the-fallen', 'raise-deathguard', 128, 104, 64, 72, 12, 85, 'once', (p, i, total) => {
  const t = i / (total - 1);
  const open = i < 3 ? ease.outQuad((i + 1) / 3) : 1;
  const fade = i >= 9 ? unit(1 - (i - 8.5) / 3.5) : 1;
  // Dark detailed summoning circle
  isoFill(p, 42 * open, 21 * open, abyss[0], 0.55 * fade, 2);
  isoRing(p, 42 * open, abyss[3], 0.95 * fade, 0, 0.04);
  isoRing(p, 30 * open, silver[2], 0.72 * fade, 0, 0.06);
  for (let k = 0; k < 6; k++) {
    const a = k * (TAU / 6) + t * 0.5;
    p.line(Math.cos(a) * 12 * open, Math.sin(a) * 6 * open, Math.cos(a) * 40 * open, Math.sin(a) * 20 * open, abyss[2], 0.65 * fade);
  }
  // Rising dark-iron spectral column & purple flames
  if (i >= 2 && fade > 0.05) {
    const rise = ease.outCubic(unit((i - 1.5) / 5));
    p.glow(0, -18 * rise, 22, abyss[3], 0.4 * fade);
    for (const fl of dgFlames) {
      const u = unit((t - fl.lag) / (1 - fl.lag));
      if (u <= 0) continue;
      const x = Math.cos(fl.a + u * 1.4) * fl.r * (1 - u * 0.35);
      const y = Math.sin(fl.a + u * 1.4) * fl.r * 0.5 - fl.h * u;
      p.disc(x, y, 2.2 * (1 - u * 0.5), u < 0.4 ? abyss[4] : magenta[2], (1 - u) * fade);
      p.dot(x, y - 1, abyss[5], (1 - u) * fade);
    }
  }
});

// ============================================================================
// 4. NECROMANCER MYTHIC: Necronomicon — Legion of the Abyss + Abyssal Cleave
// ============================================================================
exportWeaponFx('necromancer', 'necronomicon-covenant-of-the-abyss', 'legion-of-the-abyss', 224, 140, 112, 86, 14, 95, 'once', (p, i, total) => {
  const t = i / (total - 1);
  const open = i < 4 ? ease.outCubic((i + 1) / 4) : 1;
  const fade = i >= 10 ? unit(1 - (i - 9.5) / 4.2) : 1;
  // 3x3 black-purple rune & abyssal portal
  isoFill(p, 96 * open, 48 * open, abyss[0], 0.62 * fade, 2);
  isoDiamond(p, 96 * open, 48 * open, abyss[3], 0.95 * fade, 1.5);
  isoRing(p, 76 * open, magenta[2], 0.82 * fade, 0, 0.04);
  isoRing(p, 48 * open, silver[2], 0.72 * fade, 0, 0.05);
  // Spectral silver chains pulling open the abyssal portal
  for (let k = 0; k < 4; k++) {
    const a = k * (TAU / 4) + Math.PI / 4;
    const r0 = 22 * open, r1 = 88 * open;
    for (let s = 0; s <= 10; s++) {
      const u = s / 10;
      const x = Math.cos(a) * (r0 + (r1 - r0) * u);
      const y = Math.sin(a) * (r0 + (r1 - r0) * u) * 0.5 - Math.sin(u * Math.PI) * 14 * open;
      p.disc(x, y, s % 2 === 0 ? 1.6 : 1.0, s % 2 === 0 ? silver[2] : abyss[4], fade);
    }
  }
  // Central abyssal pillar & Commander sword-slam shockwave (frames 5-10)
  if (i >= 4 && i <= 10) {
    const su = (i - 4) / 6;
    p.glow(0, -24, 34 * (1 - su * 0.3), abyss[3], (1 - su * 0.5) * fade * 0.55);
    const sr = 18 + ease.outCubic(su) * 84;
    isoRing(p, sr, magenta[3], (1 - su) * 0.95, 0, 0.03);
    isoRing(p, sr * 0.85, abyss[5], (1 - su) * 0.7, -3, 0.045);
  }
});

exportWeaponFx('necromancer', 'necronomicon-covenant-of-the-abyss', 'abyssal-cleave', 144, 96, 72, 54, 10, 55, 'once', (p, i, total) => {
  const u = i / (total - 1);
  const fade = (1 - u) ** 0.7;
  const sweep = ease.outCubic(unit(u * 1.4)) * TAU;
  const r = 44 + u * 12;
  for (let a = 0; a < sweep; a += 0.035) {
    const trail = unit(1 - (sweep - a) / 2.6);
    if (trail <= 0) continue;
    const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.5;
    p.disc(x, y, 2.5 * trail, abyss[1], fade * trail);
    p.disc(x * 0.92, y * 0.92, 1.8 * trail, magenta[2], fade * trail);
    p.dot(x * 0.86, y * 0.86 - 1, silver[3], fade * trail);
  }
  p.glow(0, 0, 22 * fade, abyss[3], 0.35 * fade);
});

// ============================================================================
// 5. CRYOMANCER LEGENDARY: Shard of Permafrost — Glacial Rupture + Frost Aftershock
// ============================================================================
exportWeaponFx('cryomancer', 'shard-of-permafrost', 'glacial-rupture', 160, 112, 80, 68, 12, 75, 'once', (p, i, total) => {
  const u = i / (total - 1);
  // Jagged outer ice crystals surround target (frames 0-4), shatter (5-9), leaving glowing central shard (4-11)
  const ringR = i < 4 ? 32 * ease.outQuad((i + 1) / 4) : 32 + (i - 3) * 5;
  const outerFade = i < 4 ? 1 : unit(1 - (i - 3) / 5);
  if (outerFade > 0.02) {
    isoRing(p, ringR * 1.4, frost[2], outerFade * 0.85, 0, 0.04);
    for (let k = 0; k < 6; k++) {
      const a = k * (TAU / 6) + 0.3;
      const cx = Math.cos(a) * ringR, cy = Math.sin(a) * ringR * 0.5;
      drawCrystalPillar(p, cx, cy, 4, 16 * outerFade, frost, outerFade);
    }
  }
  // Shatter burst at frame 4-7
  if (i >= 4 && i <= 8) {
    const bu = (i - 4) / 4.2;
    isoRing(p, 14 + ease.outCubic(bu) * 58, frost[4], (1 - bu) * 0.95, 0, 0.03);
    p.glow(0, -10, 28 * (1 - bu * 0.4), frost[3], (1 - bu) * 0.5);
  }
  // Glowing central permafrost shard remaining for the 500ms aftershock
  const coreFade = i < 10 ? 1 : unit(1 - (i - 9) / 2.5);
  if (i >= 2 && coreFade > 0.02) {
    const pulse = 0.85 + 0.15 * Math.sin(u * TAU * 3);
    p.glow(0, -16, 18 * pulse, frost[3], 0.45 * coreFade);
    drawCrystalPillar(p, 0, 2, 6, 28, frost, coreFade);
  }
});

const asRng = new Rng(5055);
const iceChips = Array.from({ length: 24 }, () => ({
  a: asRng.range(0, TAU), spd: asRng.range(24, 68), lift: asRng.range(10, 28),
}));
exportWeaponFx('cryomancer', 'shard-of-permafrost', 'frost-aftershock', 160, 104, 80, 62, 10, 65, 'once', (p, i, total) => {
  const u = i / (total - 1);
  const fade = (1 - u) ** 0.75;
  const r = 14 + ease.outCubic(u) * 62;
  isoRing(p, r, frost[4], fade, 0, 0.028);
  isoRing(p, r * 0.85, frost[2], fade * 0.85, -2, 0.04);
  p.glow(0, -8, 32 * fade, frost[3], 0.55 * fade);
  for (const c of iceChips) {
    const dist = c.spd * ease.outQuad(u);
    const x = Math.cos(c.a) * dist, y = Math.sin(c.a) * dist * 0.5 - c.lift * 4 * u * (1 - u);
    p.disc(x, y, 1.8 * fade, frost[3], fade);
    p.dot(x, y - 1, frost[4], fade);
  }
});

// ============================================================================
// 6. CRYOMANCER MYTHIC: Borealis — Eternal Winter (5x5) + Glacial Collapse
// ============================================================================
exportWeaponFx('cryomancer', 'borealis-heart-of-eternal-winter', 'eternal-winter', 320, 210, 160, 126, 16, 130, 'once', (p, i, total) => {
  const t = i / (total - 1), rx = 148, ry = 74;
  const open = i < 3 ? ease.outCubic((i + 1) / 3) : 1;
  const fade = i >= 13 ? unit(1 - (i - 12.5) / 3.5) : 1;
  // Giant 5x5 snowflake rune on ground
  if (fade > 0.02) {
    isoFill(p, rx * open * 0.96, ry * open * 0.96, frost[0], 0.42 * fade, 2);
    isoDiamond(p, rx * open, ry * open, frost[2], 0.95 * fade, 1.5);
    isoRing(p, 118 * open, frost[3], 0.78 * fade, 0, 0.035);
    for (let k = 0; k < 6; k++) {
      const a = k * (TAU / 6);
      const x1 = Math.cos(a) * 124 * open, y1 = Math.sin(a) * 62 * open;
      p.line(0, 0, x1, y1, frost[3], 0.72 * fade);
      // Snowflake barbs
      for (const s of [-1, 1]) {
        const bx = x1 * 0.68, by = y1 * 0.68;
        p.line(bx, by, bx + Math.cos(a + s * 0.7) * 20 * open, by + Math.sin(a + s * 0.7) * 10 * open, frost[4], 0.6 * fade);
      }
    }
  }
  // Perimeter ice pillars
  if (i >= 2 && fade > 0.05) {
    const pu = unit((i - 1.5) / 3);
    for (let k = 0; k < 6; k++) {
      const a = k * (TAU / 6) + 0.52;
      drawCrystalPillar(p, Math.cos(a) * 98, Math.sin(a) * 49, 5, 24 * pu, frost, fade * 0.92);
    }
  }
  // Tall central glacial core (brightens & cracks on final frames)
  if (i >= 2 && fade > 0.05) {
    const cu = i < 5 ? ease.outBack((i - 1.5) / 3.5) : 1;
    const bright = 0.35 + 0.4 * t;
    p.glow(0, -34, 40, frost[3], bright * fade);
    drawCrystalPillar(p, 0, 4, 14, 68 * unit(cu), frost, fade);
    if (i >= 10) {
      // Cracking white fissures in central core
      p.line(-5, -18, 4, -34, frost[4], fade);
      p.line(4, -34, -3, -52, frost[4], fade);
      p.line(0, -28, 8, -42, aurora[3], fade);
    }
  }
  // Rotating cyan-violet aurora ribbons overhead
  if (i >= 3 && fade > 0.05) {
    for (let ribbon = 0; ribbon < 2; ribbon++) {
      const baseY = -66 - ribbon * 14;
      for (let s = 0; s < 36; s++) {
        const a = t * TAU * 0.8 + ribbon * Math.PI + s * 0.14;
        const x = Math.cos(a) * (76 + ribbon * 18);
        const y = baseY + Math.sin(a) * 18 + Math.sin(s * 0.4 + t * TAU) * 4;
        const c = (s + ribbon) % 2 === 0 ? aurora[2] : aurora[3];
        p.line(x, y, x, y - 9, c, 0.55 * fade);
        p.dot(x, y - 10, aurora[4], 0.7 * fade);
      }
    }
  }
});

const gcRng = new Rng(6066);
const gcShards = Array.from({ length: 42 }, () => ({
  a: gcRng.range(0, TAU), spd: gcRng.range(32, 138), lift: gcRng.range(16, 54), violet: gcRng.range(0, 1) > 0.68,
}));
exportWeaponFx('cryomancer', 'borealis-heart-of-eternal-winter', 'glacial-collapse', 320, 190, 160, 110, 12, 75, 'once', (p, i, total) => {
  const u = i / (total - 1);
  const fade = (1 - u) ** 0.7;
  const r = 18 + ease.outCubic(u) * 134;
  isoDiamond(p, 148 * ease.outQuad(unit(u * 1.4)), 74 * ease.outQuad(unit(u * 1.4)), frost[3], fade * 0.85, 2);
  isoRing(p, r, frost[4], fade, 0, 0.022);
  isoRing(p, r * 0.86, aurora[2], fade * 0.75, -3, 0.035);
  p.glow(0, -18, 56 * fade, frost[3], 0.65 * fade);
  for (const s of gcShards) {
    const d = s.spd * ease.outQuad(u);
    const x = Math.cos(s.a) * d, y = Math.sin(s.a) * d * 0.5 - s.lift * 4 * u * (1 - u);
    p.disc(x, y, 2.2 * fade, s.violet ? aurora[2] : frost[3], fade);
    p.dot(x, y - 1, frost[4], fade);
  }
});
