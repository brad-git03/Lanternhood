import type { MapId } from '../sim/overworld';

export type TimeOfDayMode = 'auto' | 'day' | 'dusk' | 'night';
export type TimeOfDayPhase = 'dawn' | 'day' | 'dusk' | 'night';
export type BiomeParticleKind = 'lanternhold' | 'steppe' | 'mirewood' | 'frostveil' | 'mining';

export interface DayNightSample {
  hour: number;
  phase: TimeOfDayPhase;
  phaseLabel: string;
  icon: string;
  r: number;
  g: number;
  b: number;
  /** Packed 0xRRGGBB color for Phaser fills. */
  overlayColor: number;
  overlayAlpha: number;
  /** 0 in full day, 1 at midnight. Drives lantern glow intensity and fireflies. */
  nightIntensity: number;
  /** Multiplier for directional cast shadows (1.0 in day, softens to ~0.35 at night). */
  castShadowFade: number;
}

export interface DayNightState extends DayNightSample {
  mode: TimeOfDayMode;
}

export interface BiomeAtmosphere {
  /** Packed 0xRRGGBB shadow tint color. */
  shadowColor: number;
  /** Base alpha for skewed sprite-silhouette cast shadows in daytime. */
  castAlpha: number;
  /** Base alpha for soft contact ellipse under asset bases. */
  contactAlpha: number;
  particleKind: BiomeParticleKind;
}

/** 10 minutes per full in-game 24-hour cycle (purely visual). */
export const DAY_NIGHT_CYCLE_MS = 10 * 60 * 1000;

/** Default starting hour (~10:30 AM) so first load is bright, crisp daytime. */
const INITIAL_START_HOUR = 10.5;

const FIXED_MODE_HOURS: Record<Exclude<TimeOfDayMode, 'auto'>, number> = {
  day: 12.5,
  dusk: 18.7,
  night: 23.0,
};

const MODE_CYCLE: readonly TimeOfDayMode[] = ['auto', 'day', 'dusk', 'night'];
const STORAGE_KEY = 'lantern-tod-mode';

// Keyframes over 24h: [hour, r, g, b, overlayAlpha, nightIntensity, castShadowFade]
const LIGHT_KEYS: readonly (readonly [number, number, number, number, number, number, number])[] = [
  [0.0,   14,  24,  54, 0.40, 1.00, 0.35],
  [4.5,   16,  26,  58, 0.38, 0.95, 0.38],
  [6.0,  235, 140,  82, 0.17, 0.42, 0.78],
  [8.0,  255, 224, 178, 0.04, 0.06, 0.98],
  [12.5, 255, 255, 255, 0.00, 0.00, 1.00],
  [16.5, 255, 226, 176, 0.04, 0.04, 1.00],
  [18.7, 228, 114,  68, 0.22, 0.55, 0.82],
  [20.5,  24,  34,  72, 0.36, 0.90, 0.42],
  [24.0,  14,  24,  54, 0.40, 1.00, 0.35],
];

export type OutdoorMapId = MapId | 'home';

export const BIOME_ATMOSPHERE: Record<OutdoorMapId, BiomeAtmosphere> = {
  home:          { shadowColor: 0x0b121c, castAlpha: 0.31, contactAlpha: 0.22, particleKind: 'lanternhold' },
  town:          { shadowColor: 0x0b121c, castAlpha: 0.31, contactAlpha: 0.22, particleKind: 'lanternhold' },
  fields:        { shadowColor: 0x0b121c, castAlpha: 0.31, contactAlpha: 0.22, particleKind: 'lanternhold' },
  tutorial:      { shadowColor: 0x0b121c, castAlpha: 0.31, contactAlpha: 0.22, particleKind: 'lanternhold' },
  forest:        { shadowColor: 0x091118, castAlpha: 0.32, contactAlpha: 0.24, particleKind: 'lanternhold' },
  steppe:        { shadowColor: 0x2e1608, castAlpha: 0.32, contactAlpha: 0.22, particleKind: 'steppe' },
  steppetown:    { shadowColor: 0x2e1608, castAlpha: 0.32, contactAlpha: 0.22, particleKind: 'steppe' },
  mirewood:      { shadowColor: 0x08110f, castAlpha: 0.32, contactAlpha: 0.24, particleKind: 'mirewood' },
  frostveil:     { shadowColor: 0x1c345c, castAlpha: 0.30, contactAlpha: 0.20, particleKind: 'frostveil' },
  frostveiltown: { shadowColor: 0x1c345c, castAlpha: 0.30, contactAlpha: 0.20, particleKind: 'frostveil' },
  miningsite:    { shadowColor: 0x12141a, castAlpha: 0.30, contactAlpha: 0.22, particleKind: 'mining' },
};

export function isOutdoorMap(id: string): id is OutdoorMapId {
  return Object.prototype.hasOwnProperty.call(BIOME_ATMOSPHERE, id);
}

export function getBiomeAtmosphere(id: string): BiomeAtmosphere {
  return isOutdoorMap(id) ? BIOME_ATMOSPHERE[id] : BIOME_ATMOSPHERE.town;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function sampleDayNight(hour: number): DayNightSample {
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
  const s = t * t * (3 - 2 * t);
  const r = Math.round(lerp(k0[1], k1[1], s));
  const g = Math.round(lerp(k0[2], k1[2], s));
  const b = Math.round(lerp(k0[3], k1[3], s));

  let phase: TimeOfDayPhase;
  let phaseLabel: string;
  let icon: string;
  if (h >= 5.2 && h < 8.0) {
    phase = 'dawn'; phaseLabel = 'Dawn'; icon = '🌅';
  } else if (h >= 8.0 && h < 17.5) {
    phase = 'day'; phaseLabel = 'Day'; icon = '☀️';
  } else if (h >= 17.5 && h < 20.2) {
    phase = 'dusk'; phaseLabel = 'Dusk'; icon = '🌇';
  } else {
    phase = 'night'; phaseLabel = 'Night'; icon = '🌙';
  }

  return {
    hour: h,
    phase,
    phaseLabel,
    icon,
    r,
    g,
    b,
    overlayColor: (r << 16) | (g << 8) | b,
    overlayAlpha: lerp(k0[4], k1[4], s),
    nightIntensity: lerp(k0[5], k1[5], s),
    castShadowFade: lerp(k0[6], k1[6], s),
  };
}

export function nextTimeOfDayMode(mode: TimeOfDayMode): TimeOfDayMode {
  const idx = MODE_CYCLE.indexOf(mode);
  return MODE_CYCLE[(idx + 1) % MODE_CYCLE.length];
}

/**
 * Formats time remaining until the next Day (05:12 dawn) or Night (20:12 nightfall),
 * or shows the locked label when manual override is active.
 */
export function formatNextPhaseCountdown(state: DayNightState): {
  nextTarget: 'Day' | 'Night' | null;
  remainingSec: number;
  label: string;
} {
  if (state.mode !== 'auto') {
    return { nextTarget: null, remainingSec: 0, label: `${state.phaseLabel} · Locked` };
  }
  const h = ((state.hour % 24) + 24) % 24;
  const isNight = state.phase === 'night';
  const targetHour = isNight ? 5.2 : 20.2;
  const deltaHours = ((targetHour - h) + 24) % 24;
  const remainingSec = Math.max(0, Math.ceil((deltaHours / 24) * (DAY_NIGHT_CYCLE_MS / 1000)));
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const nextTarget = isNight ? 'Day' : 'Night';
  return {
    nextTarget,
    remainingSec,
    label: `${nextTarget} in ${mins}:${String(secs).padStart(2, '0')}`,
  };
}

function readSavedMode(): TimeOfDayMode {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (raw === 'auto' || raw === 'day' || raw === 'dusk' || raw === 'night') return raw;
  } catch { /* ignore storage errors */ }
  return 'auto';
}

function writeSavedMode(mode: TimeOfDayMode): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, mode);
  } catch { /* ignore storage errors */ }
}

/** Shared purely-visual Day/Night controller used by OverworldScene and HUD. */
export class DayNightController {
  private mode: TimeOfDayMode;
  private readonly epochMs: number;
  private readonly listeners = new Set<(state: DayNightState) => void>();

  constructor(initialNowMs = Date.now(), initialMode?: TimeOfDayMode) {
    this.epochMs = initialNowMs;
    this.mode = initialMode ?? readSavedMode();
  }

  getMode(): TimeOfDayMode {
    return this.mode;
  }

  setMode(mode: TimeOfDayMode, nowMs = Date.now()): DayNightState {
    this.mode = mode;
    writeSavedMode(mode);
    const state = this.getState(nowMs);
    for (const fn of this.listeners) fn(state);
    return state;
  }

  cycleMode(nowMs = Date.now()): DayNightState {
    return this.setMode(nextTimeOfDayMode(this.mode), nowMs);
  }

  getHour(nowMs = Date.now()): number {
    if (this.mode !== 'auto') return FIXED_MODE_HOURS[this.mode];
    const elapsed = Math.max(0, nowMs - this.epochMs);
    return (INITIAL_START_HOUR + (elapsed / DAY_NIGHT_CYCLE_MS) * 24) % 24;
  }

  getState(nowMs = Date.now()): DayNightState {
    return {
      mode: this.mode,
      ...sampleDayNight(this.getHour(nowMs)),
    };
  }

  subscribe(fn: (state: DayNightState) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }
}

export const dayNightClock = new DayNightController();
