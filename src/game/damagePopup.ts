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
