import type { Element } from '../sim/elements';
import type { Team } from '../sim/encounter';

/** Matches the `.element-pill` palette in `src/style.css`. */
export const ELEMENT_POPUP_COLORS: Readonly<Record<Element, string>> = {
  neutral: '#d8d2c4',
  water: '#6cb8ff',
  earth: '#c89a5c',
  fire: '#ff7a4a',
  wind: '#8fe0b0',
  poison: '#b47ce8',
  holy: '#ffe18a',
  shadow: '#9a8cc8',
  ghost: '#c8e4f0',
  undead: '#9fb58a',
};

export const HERO_DAMAGE_COLOR = '#ff9a85';
export const ENEMY_DAMAGE_COLOR = '#ffe2a0';
export const CRIT_DAMAGE_COLOR = '#fff4dc';
export const IMMUNE_COLOR = '#b8c0cc';

export const RESISTED_POPUP_ALPHA = 0.55;
export const ADVANTAGE_FONT_DELTA = 2;
export const RESISTED_FONT_DELTA = -1;

/** Multi-hit combo popup timing and palette (classic RO outlined floating text, no pill). */
export const COMBO_STAGGER_MS = 55;
export const COMBO_WINDOW_MS = 700;
export const COMBO_HOLD_MS = 750;
export const COMBO_FADE_MS = 380;
export const COMBO_RISE_PX = 24;
export const COMBO_PUNCH_MS = 120;
export const COMBO_PUNCH_SCALE = 1.32;
export const COMBO_TOTAL_COLOR = '#ffd84d';
export const COMBO_CRIT_TOTAL_COLOR = '#ffae3d';
export const COMBO_LABEL_COLOR = '#fff4c8';

export type DamagePopupKind = 'immune' | 'normal' | 'crit';
export type ElementAffinity = 'immune' | 'resisted' | 'neutral' | 'advantage';

export interface DamagePopupInput {
  hpLost: number;
  targetTeam: Team;
  critical?: boolean;
  element?: Element;
  elementPct?: number;
  baseFontSize: number;
}

export interface DamagePopupSpec {
  kind: DamagePopupKind;
  affinity: ElementAffinity;
  text: string;
  label: string;
  color: string;
  alpha: number;
  fontSize: number;
}

export function formatDamagePopup(input: DamagePopupInput): DamagePopupSpec {
  const { hpLost, targetTeam, critical, element, elementPct, baseFontSize } = input;
  if (elementPct === 0) {
    return {
      kind: 'immune',
      affinity: 'immune',
      text: 'Immune',
      label: 'Immune',
      color: IMMUNE_COLOR,
      alpha: 1,
      fontSize: baseFontSize,
    };
  }

  const pct = elementPct ?? 100;
  const affinity: ElementAffinity = pct > 100 ? 'advantage' : pct < 100 ? 'resisted' : 'neutral';
  const text = affinity === 'advantage' ? `${hpLost}+` : `${hpLost}`;
  const kind: DamagePopupKind = critical ? 'crit' : 'normal';
  const defaultColor = critical
    ? CRIT_DAMAGE_COLOR
    : targetTeam === 'hero'
      ? HERO_DAMAGE_COLOR
      : ENEMY_DAMAGE_COLOR;
  const color = affinity === 'advantage' && element && element !== 'neutral'
    ? ELEMENT_POPUP_COLORS[element]
    : defaultColor;
  const alpha = affinity === 'resisted' ? RESISTED_POPUP_ALPHA : 1;
  const fontSize = affinity === 'advantage'
    ? baseFontSize + ADVANTAGE_FONT_DELTA
    : affinity === 'resisted'
      ? baseFontSize + RESISTED_FONT_DELTA
      : baseFontSize;

  return {
    kind,
    affinity,
    text,
    label: critical ? `CRIT ${text}` : text,
    color,
    alpha,
    fontSize,
  };
}

export interface ComboPopupSpec {
  totalText: string;
  hitsText: string;
  label: string;
  totalColor: string;
  labelColor: string;
  totalFontSize: number;
  labelFontSize: number;
}

export function formatComboPopup(
  totalDamage: number,
  hitCount: number,
  anyCrit: boolean,
  baseFontSize: number,
): ComboPopupSpec {
  const totalText = Math.max(0, Math.round(totalDamage)).toLocaleString('en-US');
  const hitsText = `${hitCount} HITS`;
  return {
    totalText,
    hitsText,
    label: `${totalText} (${hitsText})`,
    totalColor: anyCrit ? COMBO_CRIT_TOTAL_COLOR : COMBO_TOTAL_COLOR,
    labelColor: COMBO_LABEL_COLOR,
    totalFontSize: baseFontSize + 5,
    labelFontSize: Math.max(10, baseFontSize - 5),
  };
}

export interface ComboPopupFrame {
  scale: number;
  offsetY: number;
  alpha: number;
  done: boolean;
}

/** Sample the scale punch, hold, rise, and fade for a rolling combo total popup. */
export function sampleComboPopupFrame(ageSinceLastUpdateMs: number): ComboPopupFrame {
  const age = Math.max(0, ageSinceLastUpdateMs);
  const fade = Math.max(0, age - COMBO_HOLD_MS) / COMBO_FADE_MS;
  if (fade >= 1) {
    return { scale: 1, offsetY: -COMBO_RISE_PX, alpha: 0, done: true };
  }
  const punchT = Math.min(1, age / COMBO_PUNCH_MS);
  const scale = punchT < 0.35
    ? 0.92 + (COMBO_PUNCH_SCALE - 0.92) * (punchT / 0.35)
    : COMBO_PUNCH_SCALE - (COMBO_PUNCH_SCALE - 1) * ((punchT - 0.35) / 0.65);
  return {
    scale,
    offsetY: -COMBO_RISE_PX * fade,
    alpha: 1 - fade,
    done: false,
  };
}

export interface ComboHitInput {
  t: number;
  attacker: string;
  target: string;
  targetTeam: Team;
  skillId?: string | null;
  hpLost: number;
  critical?: boolean;
  elementPct?: number;
}

export interface ComboHitStep {
  /** Simulation timestamp at which the individual hit popup should appear. */
  displayAtMs: number;
  /** Delay relative to `input.t` (ms) for timer-based scenes. */
  delayMs: number;
  /** Present once a hero skill lands 2+ hits on the same enemy within the combo window. */
  combo?: {
    comboId: number;
    totalDamage: number;
    hitCount: number;
    anyCrit: boolean;
  };
}

interface ComboEntry {
  comboId: number;
  lastEventMs: number;
  lastDisplayMs: number;
  totalDamage: number;
  hitCount: number;
  anyCrit: boolean;
}

/**
 * Groups hero multi-hit skill impacts on the same enemy target, staggers simultaneous
 * popups by `COMBO_STAGGER_MS`, and emits live rolling combo totals starting at hit #2.
 */
export class MultiHitComboTracker {
  private entries = new Map<string, ComboEntry>();
  private nextComboId = 1;

  clear(): void {
    this.entries.clear();
  }

  record(input: ComboHitInput): ComboHitStep {
    if (
      input.targetTeam === 'hero'
      || !input.skillId
      || input.hpLost <= 0
      || input.elementPct === 0
    ) {
      return { displayAtMs: input.t, delayMs: 0 };
    }

    const key = `${input.attacker}:${input.skillId}:${input.target}`;
    const existing = this.entries.get(key);
    const continuing = existing !== undefined
      && input.t >= existing.lastEventMs
      && input.t - existing.lastEventMs <= COMBO_WINDOW_MS;

    if (!continuing) {
      this.entries.set(key, {
        comboId: this.nextComboId++,
        lastEventMs: input.t,
        lastDisplayMs: input.t,
        totalDamage: input.hpLost,
        hitCount: 1,
        anyCrit: Boolean(input.critical),
      });
      return { displayAtMs: input.t, delayMs: 0 };
    }

    const displayAtMs = Math.max(input.t, existing.lastDisplayMs + COMBO_STAGGER_MS);
    existing.lastEventMs = input.t;
    existing.lastDisplayMs = displayAtMs;
    existing.totalDamage += input.hpLost;
    existing.hitCount += 1;
    existing.anyCrit = existing.anyCrit || Boolean(input.critical);

    return {
      displayAtMs,
      delayMs: Math.max(0, displayAtMs - input.t),
      combo: {
        comboId: existing.comboId,
        totalDamage: existing.totalDamage,
        hitCount: existing.hitCount,
        anyCrit: existing.anyCrit,
      },
    };
  }
}
