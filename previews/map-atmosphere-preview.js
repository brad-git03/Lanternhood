// Interactive preview for Map Shadows, Day/Night Cycle & Biome Atmosphere.
// Uses real sprites and tilesets from assets/ without touching production code.

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');

const HALF_W = 32;
const HALF_H = 16;
const ZOOM = 1.65;
const GRID_SIZE = 10;

// --- Asset definitions ---
const ASSET_URLS = {
  // Tilesets (4 cols x 3 rows of 64x32 tiles)
  tilesLanternhold: '/assets/generated/fields/tileset.png',
  tilesSteppe: '/assets/maps/sunscar-steppe/tileset.png',
  tilesMirewood: '/assets/maps/mirewood-fen/tileset.png',
  tilesFrostveil: '/assets/maps/frostveil-tundra/tileset.png',

  // Buildings & Props
  hall: '/assets/buildings/hall/hall.png',
  cottage: '/assets/buildings/cottage/cottage.png',
  oak: '/assets/gathering/oak-tree/full.png',
  pine: '/assets/maps/gloamroot-forest/props/pine.png',
  lanternPost: '/assets/maps/lanternhold/props/lantern-post.png',

  // Steppe
  acacia: '/assets/maps/sunscar-steppe/flora/acacia-tree.png',
  steppeArch: '/assets/maps/sunscar-steppe/landmarks/ancient-sandstone-archway.png',
  steppeBoulder: '/assets/maps/sunscar-steppe/landmarks/sandstone-boulders-a.png',
  savannaGrass: '/assets/maps/sunscar-steppe/flora/tall-savanna-grass.png',
  agave: '/assets/maps/sunscar-steppe/flora/desert-agave.png',

  // Mirewood
  swampTree: '/assets/maps/mirewood-fen/flora/gnarled-swamp-tree.png',
  mangrove: '/assets/maps/mirewood-fen/flora/mangrove-thicket.png',
  toadstools: '/assets/maps/mirewood-fen/flora/glowing-toadstools.png',
  mireArch: '/assets/maps/mirewood-fen/landmarks/overgrown-stone-archway.png',
  swampLantern: '/assets/maps/mirewood-fen/landmarks/swamp-lantern-post.png',
  mireBoulder: '/assets/maps/mirewood-fen/landmarks/moss-draped-boulder-a.png',

  // Frostveil
  snowPine: '/assets/maps/frostveil-tundra/flora/snow-laden-pine.png',
  pineGrove: '/assets/maps/frostveil-tundra/flora/dense-pine-grove.png',
  frostArch: '/assets/maps/frostveil-tundra/landmarks/frost-carved-archway.png',
  brazier: '/assets/maps/frostveil-tundra/landmarks/trail-brazier.png',
  snowBoulder: '/assets/maps/frostveil-tundra/landmarks/snow-capped-boulder-a.png',
  cairn: '/assets/maps/frostveil-tundra/landmarks/stone-cairn.png',

  // Character
  warden: '/assets/characters/lantern-warden/lantern-warden-idle-se.png',
};

const images = {};
function loadAssets() {
  return Promise.all(
    Object.entries(ASSET_URLS).map(([key, url]) => new Promise((resolve) => {
      const img = new Image();
      img.onload = () => { images[key] = img; resolve(); };
      img.onerror = () => { console.warn('Missing preview asset:', url); resolve(); };
      img.src = url;
    })),
  );
}

// --- Biome Presets ---
const BIOMES = {
  lanternhold: {
    name: 'Lanternhold / Emberstead',
    tileset: 'tilesLanternhold',
    bgColor: '#0e1419',
    shadowColor: [11, 18, 28],     // deep cool forest-slate
    castAlpha: 0.28,
    contactAlpha: 0.34,
    particleKind: 'lanternhold',
    groundRow: (gx, gy) => (gx === 4 || gx === 5 || gy === 5 ? 1 : (gx + gy) % 7 === 0 ? 2 : 0),
    props: [
      { key: 'hall', gx: 2.2, gy: 1.8, scale: 0.95, anchorY: 0.82, contact: [118, 48], cast: [134, 52, 26, 12], hasLegacyShadow: false },
      { key: 'cottage', gx: 7.4, gy: 2.2, scale: 0.95, anchorY: 0.84, contact: [64, 28], cast: [74, 30, 18, 8], hasLegacyShadow: true },
      { key: 'oak', gx: 1.4, gy: 6.4, scale: 0.95, anchorY: 0.86, contact: [52, 22], cast: [72, 26, 22, 10], hasLegacyShadow: true },
      { key: 'pine', gx: 8.2, gy: 6.8, scale: 1.0, anchorY: 0.9, contact: [44, 18], cast: [66, 22, 22, 9], hasLegacyShadow: true },
      { key: 'pine', gx: 7.4, gy: 8.1, scale: 0.92, anchorY: 0.9, contact: [40, 16], cast: [60, 20, 20, 8], hasLegacyShadow: true },
      { key: 'oak', gx: 2.0, gy: 8.2, scale: 0.88, anchorY: 0.86, contact: [48, 20], cast: [68, 24, 20, 9], hasLegacyShadow: true },
      { key: 'lanternPost', gx: 4.1, gy: 4.2, scale: 1.0, anchorY: 0.92, contact: [22, 9], cast: [34, 11, 13, 5], hasLegacyShadow: true, glow: { dy: -40, r: 64, color: [255, 194, 92] } },
      { key: 'lanternPost', gx: 6.2, gy: 6.1, scale: 1.0, anchorY: 0.92, contact: [22, 9], cast: [34, 11, 13, 5], hasLegacyShadow: true, glow: { dy: -40, r: 64, color: [255, 194, 92] } },
    ],
  },
  steppe: {
    name: 'Sunscar Steppe',
    tileset: 'tilesSteppe',
    bgColor: '#1b140d',
    shadowColor: [46, 22, 8],      // warm sepia sun shadow
    castAlpha: 0.30,
    contactAlpha: 0.34,
    particleKind: 'steppe',
    groundRow: (gx, gy) => (gx === 4 || gy === 5 ? 1 : (gx * 3 + gy * 5) % 9 === 0 ? 2 : 0),
    props: [
      { key: 'steppeArch', gx: 2.6, gy: 2.1, scale: 0.95, anchorY: 0.86, contact: [88, 34], cast: [108, 38, 26, 11], hasLegacyShadow: false },
      { key: 'cottage', gx: 7.3, gy: 2.4, scale: 0.92, anchorY: 0.84, contact: [64, 28], cast: [74, 30, 18, 8], hasLegacyShadow: false },
      { key: 'acacia', gx: 1.6, gy: 6.3, scale: 0.95, anchorY: 0.88, contact: [58, 22], cast: [80, 26, 24, 10], hasLegacyShadow: true },
      { key: 'acacia', gx: 8.1, gy: 6.9, scale: 0.9, anchorY: 0.88, contact: [54, 21], cast: [74, 24, 22, 9], hasLegacyShadow: true },
      { key: 'steppeBoulder', gx: 2.4, gy: 8.0, scale: 0.95, anchorY: 0.85, contact: [44, 18], cast: [54, 20, 14, 6], hasLegacyShadow: true },
      { key: 'agave', gx: 6.6, gy: 7.7, scale: 0.95, anchorY: 0.86, contact: [24, 10], cast: [30, 11, 8, 4], hasLegacyShadow: true },
      { key: 'savannaGrass', gx: 3.5, gy: 7.2, scale: 0.9, anchorY: 0.9, contact: null, cast: null, hasLegacyShadow: false },
      { key: 'lanternPost', gx: 5.6, gy: 4.3, scale: 1.0, anchorY: 0.92, contact: [22, 9], cast: [34, 11, 13, 5], hasLegacyShadow: false, glow: { dy: -40, r: 66, color: [255, 186, 84] } },
    ],
  },
  mirewood: {
    name: 'Mirewood Fen',
    tileset: 'tilesMirewood',
    bgColor: '#0a1210',
    shadowColor: [8, 17, 15],      // deep moss-slate
    castAlpha: 0.30,
    contactAlpha: 0.38,
    particleKind: 'mirewood',
    groundRow: (gx, gy) => (gx === 4 || gy === 5 ? 1 : (gx >= 7 && gy >= 6) || (gx <= 1 && gy <= 2) ? 2 : 0),
    props: [
      { key: 'mireArch', gx: 2.6, gy: 2.2, scale: 0.92, anchorY: 0.84, contact: [88, 34], cast: [106, 38, 24, 10], hasLegacyShadow: false },
      { key: 'swampTree', gx: 7.5, gy: 2.3, scale: 0.92, anchorY: 0.86, contact: [62, 24], cast: [84, 28, 24, 10], hasLegacyShadow: false },
      { key: 'mangrove', gx: 1.8, gy: 6.8, scale: 0.92, anchorY: 0.85, contact: [58, 24], cast: [76, 26, 20, 9], hasLegacyShadow: false },
      { key: 'mireBoulder', gx: 7.4, gy: 7.5, scale: 0.95, anchorY: 0.84, contact: [44, 18], cast: [52, 20, 14, 6], hasLegacyShadow: false },
      { key: 'toadstools', gx: 3.1, gy: 7.6, scale: 0.95, anchorY: 0.86, contact: [24, 10], cast: [28, 10, 7, 3], hasLegacyShadow: false, glow: { dy: -8, r: 44, color: [110, 245, 198] } },
      { key: 'toadstools', gx: 6.8, gy: 5.2, scale: 0.85, anchorY: 0.86, contact: [22, 9], cast: [26, 9, 6, 3], hasLegacyShadow: false, glow: { dy: -8, r: 40, color: [110, 245, 198] } },
      { key: 'swampLantern', gx: 5.5, gy: 4.1, scale: 0.95, anchorY: 0.9, contact: [24, 10], cast: [36, 12, 14, 5], hasLegacyShadow: false, glow: { dy: -38, r: 64, color: [245, 210, 110] } },
    ],
  },
  frostveil: {
    name: 'Frostveil Tundra',
    tileset: 'tilesFrostveil',
    bgColor: '#0d1522',
    shadowColor: [28, 52, 92],     // crisp cool winter blue on snow
    castAlpha: 0.28,
    contactAlpha: 0.32,
    particleKind: 'frostveil',
    groundRow: (gx, gy) => (gx === 4 || gy === 5 ? 1 : (gx + gy * 2) % 8 === 0 ? 2 : 0),
    props: [
      { key: 'frostArch', gx: 2.5, gy: 2.1, scale: 0.92, anchorY: 0.85, contact: [86, 34], cast: [104, 38, 25, 11], hasLegacyShadow: false },
      { key: 'pineGrove', gx: 7.5, gy: 2.4, scale: 0.9, anchorY: 0.86, contact: [72, 28], cast: [92, 32, 24, 10], hasLegacyShadow: false },
      { key: 'snowPine', gx: 1.7, gy: 6.5, scale: 0.95, anchorY: 0.88, contact: [46, 19], cast: [68, 23, 22, 9], hasLegacyShadow: false },
      { key: 'snowPine', gx: 8.0, gy: 6.8, scale: 0.9, anchorY: 0.88, contact: [44, 18], cast: [64, 21, 20, 8], hasLegacyShadow: false },
      { key: 'snowBoulder', gx: 2.4, gy: 8.0, scale: 0.95, anchorY: 0.85, contact: [44, 18], cast: [54, 20, 14, 6], hasLegacyShadow: false },
      { key: 'cairn', gx: 7.0, gy: 8.0, scale: 0.95, anchorY: 0.86, contact: [28, 12], cast: [38, 14, 11, 5], hasLegacyShadow: false },
      { key: 'brazier', gx: 5.5, gy: 4.3, scale: 0.95, anchorY: 0.88, contact: [26, 11], cast: [36, 13, 12, 5], hasLegacyShadow: false, glow: { dy: -26, r: 74, color: [255, 168, 76] } },
    ],
  },
};

// --- Preview State ---
const state = {
  compare: 'after',         // 'after' | 'before'
  biome: 'lanternhold',
  shadowStyle: 'silhouette', // 'silhouette' | 'oval'
  timeMode: 'day',          // start on Day so silhouette shadows are immediately clear
  hour: 12.5,               // 0..24
  showShadows: true,
  showGlows: true,
  showParticles: true,
  shadowMult: 1.0,
  nightMult: 1.0,
  glowMult: 1.0,
};

const FIXED_HOURS = { dawn: 6.0, day: 12.5, dusk: 18.7, night: 23.0 };

// --- Day/Night Lighting Curve ---
// Keyframes over 24h: [hour, r, g, b, overlayAlpha, nightIntensity, castFade]
const LIGHT_KEYS = [
  [0.0,   14,  24,  54, 0.40, 1.00, 0.35], // Midnight (readable moonlit blue)
  [4.5,   16,  26,  58, 0.38, 0.95, 0.38], // Pre-dawn
  [6.0,  235, 140,  82, 0.17, 0.42, 0.78], // Dawn warm rose-gold
  [8.0,  255, 224, 178, 0.04, 0.06, 0.98], // Morning
  [12.5, 255, 255, 255, 0.00, 0.00, 1.00], // Midday (clear)
  [16.5, 255, 226, 176, 0.04, 0.04, 1.00], // Late afternoon
  [18.7, 228, 114,  68, 0.22, 0.55, 0.82], // Dusk amber-coral
  [20.5,  24,  34,  72, 0.36, 0.90, 0.42], // Twilight
  [24.0,  14,  24,  54, 0.40, 1.00, 0.35], // Wrap midnight
];

function lerp(a, b, t) { return a + (b - a) * t; }

function sampleDayNight(hour) {
  const h = ((hour % 24) + 24) % 24;
  let k0 = LIGHT_KEYS[0];
  let k1 = LIGHT_KEYS[LIGHT_KEYS.length - 1];
  for (let i = 0; i < LIGHT_KEYS.length - 1; i++) {
    if (h >= LIGHT_KEYS[i][0] && h <= LIGHT_KEYS[i + 1][0]) {
      k0 = LIGHT_KEYS[i];
      k1 = LIGHT_KEYS[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, k1[0] - k0[0]);
  const t = (h - k0[0]) / span;
  // Smoothstep for gentle transitions
  const s = t * t * (3 - 2 * t);
  const phase =
    h >= 5.2 && h < 8.0 ? { name: 'Dawn', icon: '🌅' }
    : h >= 8.0 && h < 17.5 ? { name: 'Day', icon: '☀️' }
    : h >= 17.5 && h < 20.2 ? { name: 'Dusk', icon: '🌇' }
    : { name: 'Night', icon: '🌙' };

  return {
    r: Math.round(lerp(k0[1], k1[1], s)),
    g: Math.round(lerp(k0[2], k1[2], s)),
    b: Math.round(lerp(k0[3], k1[3], s)),
    overlayAlpha: lerp(k0[4], k1[4], s),
    nightIntensity: lerp(k0[5], k1[5], s),
    castFade: lerp(k0[6], k1[6], s),
    phase,
  };
}

// --- Biome Particles ---
const particles = [];
const PARTICLE_COUNT = 34;

function resetParticles() {
  particles.length = 0;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    particles.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 14,
      vy: (Math.random() - 0.5) * 10,
      size: 1.5 + Math.random() * 2.2,
      phase: Math.random() * Math.PI * 2,
      speed: 0.7 + Math.random() * 1.1,
    });
  }
}
resetParticles();

function updateAndDrawParticles(dt, nowSec, biomeKind, light) {
  for (const p of particles) {
    if (biomeKind === 'frostveil') {
      p.x += (12 + Math.sin(nowSec * p.speed + p.phase) * 10) * dt;
      p.y += (26 + p.size * 6) * dt;
    } else if (biomeKind === 'steppe') {
      p.x += (28 + p.size * 5) * dt;
      p.y += Math.sin(nowSec * 1.4 + p.phase) * 6 * dt;
    } else if (biomeKind === 'mirewood') {
      p.x += Math.sin(nowSec * 0.9 + p.phase) * 8 * dt;
      p.y -= (8 + p.speed * 4) * dt;
    } else {
      // lanternhold: gentle pollen by day, drifting fireflies at dusk/night
      p.x += Math.sin(nowSec * 0.8 + p.phase) * 12 * dt + 4 * dt;
      p.y += Math.cos(nowSec * 0.7 + p.phase) * 8 * dt - 2 * dt;
    }

    if (p.x > canvas.width + 12) p.x = -12;
    if (p.x < -12) p.x = canvas.width + 12;
    if (p.y > canvas.height + 12) p.y = -12;
    if (p.y < -12) p.y = canvas.height + 12;

    const pulse = 0.5 + 0.5 * Math.sin(nowSec * 2.4 * p.speed + p.phase);

    if (biomeKind === 'frostveil') {
      ctx.fillStyle = `rgba(235, 246, 255, ${(0.35 + pulse * 0.45).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.95, 0, Math.PI * 2);
      ctx.fill();
    } else if (biomeKind === 'steppe') {
      ctx.fillStyle = `rgba(244, 212, 158, ${(0.18 + pulse * 0.22).toFixed(2)})`;
      ctx.fillRect(p.x, p.y, p.size * 1.8, p.size * 0.8);
    } else if (biomeKind === 'mirewood') {
      const a = (0.28 + pulse * 0.52) * (0.65 + light.nightIntensity * 0.35);
      ctx.fillStyle = `rgba(128, 248, 202, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Fireflies glow warm gold at dusk/night; subtle pale pollen by day
      if (light.nightIntensity > 0.25) {
        const a = (0.25 + pulse * 0.7) * Math.min(1, light.nightIntensity * 1.2);
        const grad = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, p.size * 4.5);
        grad.addColorStop(0, `rgba(255, 238, 150, ${a.toFixed(2)})`);
        grad.addColorStop(0.45, `rgba(255, 198, 86, ${(a * 0.45).toFixed(2)})`);
        grad.addColorStop(1, 'rgba(255, 180, 60, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(248, 244, 210, ${(0.16 + pulse * 0.18).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

// --- Iso Projection ---
function project(gx, gy) {
  const originX = canvas.width / 2;
  const originY = 112;
  return {
    x: originX + (gx - gy) * HALF_W * ZOOM,
    y: originY + (gx + gy) * HALF_H * ZOOM,
  };
}

// --- Cached tinted sprite silhouettes ---
const silhouetteCache = new Map();

function getSilhouetteCanvas(key, rgb, srcRect) {
  const img = images[key];
  if (!img) return null;
  const cacheKey = `${key}:${rgb.join(',')}:${srcRect ? srcRect.join(',') : 'full'}`;
  if (silhouetteCache.has(cacheKey)) return silhouetteCache.get(cacheKey);
  const sx = srcRect ? srcRect[0] : 0;
  const sy = srcRect ? srcRect[1] : 0;
  const sw = srcRect ? srcRect[2] : img.width;
  const sh = srcRect ? srcRect[3] : img.height;
  const off = document.createElement('canvas');
  off.width = sw;
  off.height = sh;
  const octx = off.getContext('2d');
  octx.imageSmoothingEnabled = false;
  octx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  octx.globalCompositeOperation = 'source-in';
  octx.fillStyle = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  octx.fillRect(0, 0, sw, sh);
  silhouetteCache.set(cacheKey, off);
  return off;
}

function drawSilhouetteShadow(key, x, y, scale, anchorY, rgb, alpha, srcRect) {
  if (alpha <= 0.01) return;
  const sil = getSilhouetteCanvas(key, rgb, srcRect);
  if (!sil) return;
  const w = sil.width * scale * ZOOM;
  const h = sil.height * scale * ZOOM;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(Math.round(x), Math.round(y));
  // Light comes from front-left: project silhouette up-right along the isometric ground plane
  ctx.transform(1, 0.06, -0.62, 0.34, 0, 0);
  ctx.drawImage(sil, Math.round(-w / 2), Math.round(-h * anchorY), Math.round(w), Math.round(h));
  ctx.restore();
}

function drawEllipse(x, y, rx, ry, rot, fillStyle) {
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGlowPool(x, y, radius, rgb, intensity) {
  if (intensity <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const grad = ctx.createRadialGradient(x, y, 2, x, y, radius);
  grad.addColorStop(0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${(0.42 * intensity).toFixed(3)})`);
  grad.addColorStop(0.45, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${(0.18 * intensity).toFixed(3)})`);
  grad.addColorStop(1, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// --- Render Loop ---
function render(nowMs, dt) {
  const nowSec = nowMs / 1000;
  const biome = BIOMES[state.biome];
  const isAfter = state.compare === 'after';

  // Advance clock in auto mode (full 24h cycle every ~28s for comfortable previewing)
  if (state.timeMode === 'auto') {
    state.hour = (state.hour + dt * (24 / 28)) % 24;
    syncClockUI();
  }

  const light = sampleDayNight(state.hour);

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = biome.bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 1. Ground tiles
  const tileset = images[biome.tileset];
  if (tileset) {
    for (let gy = 0; gy < GRID_SIZE; gy++) {
      for (let gx = 0; gx < GRID_SIZE; gx++) {
        const { x, y } = project(gx + 0.5, gy + 0.5);
        const row = biome.groundRow(gx, gy);
        const variant = (gx * 7 + gy * 13) % 4;
        ctx.drawImage(
          tileset,
          variant * 64, row * 32, 64, 32,
          Math.round(x - HALF_W * ZOOM),
          Math.round(y - HALF_H * ZOOM),
          Math.round(64 * ZOOM),
          Math.round(32 * ZOOM),
        );
      }
    }
  }

  // 2. Ground shadows pass (baked into ground chunks in production)
  const [sr, sg, sb] = biome.shadowColor;
  const castFactor = (isAfter ? light.castFade : 1) * state.shadowMult;

  for (const p of biome.props) {
    const pos = project(p.gx, p.gy);
    if (!isAfter) {
      // Legacy "Before" behavior: only some props get a faint centered oval
      if (p.hasLegacyShadow && p.contact) {
        drawEllipse(pos.x, pos.y + 2, (p.contact[0] * 0.42) * ZOOM, (p.contact[1] * 0.42) * ZOOM, 0, 'rgba(9, 11, 18, 0.24)');
      }
      continue;
    }
    if (!state.showShadows) continue;

    // Directional cast shadow (real asset silhouette OR soft oval, softened at night)
    if (p.cast) {
      const alpha = Math.min(0.65, biome.castAlpha * castFactor);
      if (state.shadowStyle === 'silhouette') {
        drawSilhouetteShadow(p.key, pos.x, pos.y + 1, p.scale, p.anchorY, biome.shadowColor, alpha * 1.15);
      } else {
        const [cw, ch, dx, dy] = p.cast;
        drawEllipse(
          pos.x + dx * ZOOM,
          pos.y + dy * ZOOM,
          (cw * 0.5) * ZOOM,
          (ch * 0.5) * ZOOM,
          0.18,
          `rgba(${sr}, ${sg}, ${sb}, ${alpha.toFixed(3)})`,
        );
      }
    }
    // Tighter contact shadow directly grounding the base
    if (p.contact) {
      const [bw, bh] = p.contact;
      const contactScale = state.shadowStyle === 'silhouette' ? 0.65 : 1.0;
      const alpha = Math.min(0.72, biome.contactAlpha * contactScale * state.shadowMult);
      drawEllipse(
        pos.x,
        pos.y + 2,
        (bw * 0.44) * ZOOM,
        (bh * 0.44) * ZOOM,
        0,
        `rgba(${sr}, ${sg}, ${sb}, ${alpha.toFixed(3)})`,
      );
    }
  }

  // Warden contact + silhouette/oval cast shadow
  const wardenPos = project(4.9, 5.2);
  if (isAfter && state.showShadows) {
    if (state.shadowStyle === 'silhouette' && images.warden) {
      const fh = images.warden.height;
      const fw = Math.min(images.warden.width, fh);
      drawSilhouetteShadow('warden', wardenPos.x, wardenPos.y + 1, 0.85, 0.84, biome.shadowColor, Math.min(0.55, biome.castAlpha * castFactor * 1.2), [0, 0, fw, fh]);
    } else {
      drawEllipse(wardenPos.x + 7 * ZOOM, wardenPos.y + 3 * ZOOM, 12 * ZOOM, 5 * ZOOM, 0.18, `rgba(${sr}, ${sg}, ${sb}, ${(biome.castAlpha * castFactor).toFixed(3)})`);
    }
  }
  drawEllipse(wardenPos.x, wardenPos.y + 1, 10 * ZOOM, 4.5 * ZOOM, 0, 'rgba(9, 9, 18, 0.42)');

  // 3. Depth-sorted sprites (props + Warden)
  const drawables = biome.props.map((p) => {
    const pos = project(p.gx, p.gy);
    return { kind: 'prop', prop: p, x: pos.x, y: pos.y, depth: pos.y };
  });
  drawables.push({ kind: 'warden', x: wardenPos.x, y: wardenPos.y, depth: wardenPos.y });
  drawables.sort((a, b) => a.depth - b.depth);

  for (const d of drawables) {
    if (d.kind === 'warden') {
      const img = images.warden;
      if (img) {
        // Warden idle sheet has square frames horizontally; read first frame
        const fh = img.height;
        const fw = Math.min(img.width, fh);
        const w = fw * ZOOM * 0.85;
        const h = fh * ZOOM * 0.85;
        ctx.drawImage(img, 0, 0, fw, fh, Math.round(d.x - w / 2), Math.round(d.y - h * 0.84), Math.round(w), Math.round(h));
      }
      continue;
    }
    const img = images[d.prop.key];
    if (!img) continue;
    const w = img.width * d.prop.scale * ZOOM;
    const h = img.height * d.prop.scale * ZOOM;
    ctx.drawImage(img, Math.round(d.x - w / 2), Math.round(d.y - h * d.prop.anchorY), Math.round(w), Math.round(h));
  }

  // 4. Day/Night readable lighting overlay (After mode only)
  if (isAfter) {
    const overlayAlpha = Math.min(0.62, light.overlayAlpha * state.nightMult);
    if (overlayAlpha > 0.005) {
      ctx.save();
      ctx.fillStyle = `rgba(${light.r}, ${light.g}, ${light.b}, ${overlayAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
  }

  // 5. Warm lantern glows (brighten through dusk & night)
  if (isAfter && state.showGlows) {
    const flicker = 0.94 + 0.06 * Math.sin(nowSec * 5.2);
    const glowStrength = (0.12 + light.nightIntensity * 0.98) * state.glowMult * flicker;

    // Props with light sources (lantern posts, braziers, glowing toadstools)
    for (const p of biome.props) {
      if (!p.glow) continue;
      const pos = project(p.gx, p.gy);
      drawGlowPool(pos.x, pos.y + p.glow.dy * ZOOM * 0.55, p.glow.r * ZOOM, p.glow.color, glowStrength);
      // Soft radial ground reflection pool (isometric squash, no hard edge)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(pos.x, pos.y + 3);
      ctx.scale(1, 0.46);
      const gr = p.glow.r * 0.72 * ZOOM;
      const gGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, gr);
      gGrad.addColorStop(0, `rgba(${p.glow.color[0]}, ${p.glow.color[1]}, ${p.glow.color[2]}, ${(0.24 * glowStrength).toFixed(3)})`);
      gGrad.addColorStop(0.55, `rgba(${p.glow.color[0]}, ${p.glow.color[1]}, ${p.glow.color[2]}, ${(0.09 * glowStrength).toFixed(3)})`);
      gGrad.addColorStop(1, `rgba(${p.glow.color[0]}, ${p.glow.color[1]}, ${p.glow.color[2]}, 0)`);
      ctx.fillStyle = gGrad;
      ctx.beginPath();
      ctx.arc(0, 0, gr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Lantern Warden's own warm lantern aura at dusk/night
    const wardenGlow = (0.08 + light.nightIntensity * 0.92) * state.glowMult * flicker;
    drawGlowPool(wardenPos.x + 8, wardenPos.y - 26, 76 * ZOOM, [255, 206, 108], wardenGlow);
  }

  // 6. Biome ambient particles (After mode only)
  if (isAfter && state.showParticles) {
    updateAndDrawParticles(dt, nowSec, biome.particleKind, light);
  }
}

// --- UI Wiring ---
const clockSlider = document.getElementById('clock-slider');
const clockReadout = document.getElementById('clock-readout');
const comparePill = document.getElementById('compare-pill');
const hudBadge = document.getElementById('hud-tod-badge');
const hudIcon = document.getElementById('hud-tod-icon');
const hudLabel = document.getElementById('hud-tod-label');
const hudMode = document.getElementById('hud-tod-mode');

function formatClock(hour) {
  const h = Math.floor(((hour % 24) + 24) % 24);
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function syncClockUI() {
  const light = sampleDayNight(state.hour);
  clockSlider.value = state.hour.toFixed(2);
  clockReadout.textContent = `${formatClock(state.hour)} · ${light.phase.name}`;
  hudIcon.textContent = light.phase.icon;
  hudLabel.textContent = light.phase.name;
  hudMode.textContent = state.timeMode === 'auto' ? 'Auto' : 'Locked';
}

function setTimeMode(mode) {
  state.timeMode = mode;
  if (mode !== 'auto' && FIXED_HOURS[mode] !== undefined) {
    state.hour = FIXED_HOURS[mode];
  }
  document.querySelectorAll('[data-time]').forEach((b) => b.classList.toggle('active', b.dataset.time === mode));
  syncClockUI();
}

document.querySelectorAll('[data-compare]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.compare = btn.dataset.compare;
    document.querySelectorAll('[data-compare]').forEach((b) => b.classList.toggle('active', b === btn));
    comparePill.className = `compare-pill ${state.compare}`;
    comparePill.textContent = state.compare === 'after'
      ? 'After · Shadows + Day/Night + Particles'
      : 'Before · Current Flat Map Look';
  });
});

document.querySelectorAll('[data-biome]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.biome = btn.dataset.biome;
    document.querySelectorAll('[data-biome]').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

document.querySelectorAll('[data-shadow-style]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.shadowStyle = btn.dataset.shadowStyle;
    document.querySelectorAll('[data-shadow-style]').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

document.querySelectorAll('[data-time]').forEach((btn) => {
  btn.addEventListener('click', () => setTimeMode(btn.dataset.time));
});

clockSlider.addEventListener('input', () => {
  state.hour = parseFloat(clockSlider.value);
  state.timeMode = 'manual';
  document.querySelectorAll('[data-time]').forEach((b) => b.classList.remove('active'));
  syncClockUI();
});

// Clicking the simulated HUD badge cycles Auto -> Day -> Dusk -> Night
const HUD_CYCLE = ['auto', 'day', 'dusk', 'night'];
hudBadge.addEventListener('click', () => {
  const idx = HUD_CYCLE.indexOf(state.timeMode);
  const next = HUD_CYCLE[(idx + 1) % HUD_CYCLE.length];
  setTimeMode(next);
});

document.getElementById('chk-shadows').addEventListener('change', (e) => { state.showShadows = e.target.checked; });
document.getElementById('chk-glows').addEventListener('change', (e) => { state.showGlows = e.target.checked; });
document.getElementById('chk-particles').addEventListener('change', (e) => { state.showParticles = e.target.checked; });

const bindRange = (id, outId, key) => {
  const el = document.getElementById(id);
  const out = document.getElementById(outId);
  el.addEventListener('input', () => {
    state[key] = parseFloat(el.value);
    out.textContent = `${Math.round(state[key] * 100)}%`;
  });
};
bindRange('rng-shadow', 'val-shadow', 'shadowMult');
bindRange('rng-night', 'val-night', 'nightMult');
bindRange('rng-glow', 'val-glow', 'glowMult');

// Start loop
loadAssets().then(() => {
  syncClockUI();
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    render(now, dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
});
