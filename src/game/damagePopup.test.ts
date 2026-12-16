import { describe, expect, it } from 'vitest';
import {
  CRIT_DAMAGE_COLOR,
  ELEMENT_POPUP_COLORS,
  ENEMY_DAMAGE_COLOR,
  HERO_DAMAGE_COLOR,
  IMMUNE_COLOR,
  RESISTED_POPUP_ALPHA,
  formatDamagePopup,
} from './damagePopup';

describe('formatDamagePopup', () => {
  it('renders plain numbers without a leading minus for neutral hits', () => {
    expect(formatDamagePopup({
      hpLost: 42,
      targetTeam: 'crypt',
      baseFontSize: 16,
    })).toEqual({
      kind: 'normal',
      affinity: 'neutral',
      text: '42',
      label: '42',
      color: ENEMY_DAMAGE_COLOR,
      alpha: 1,
      fontSize: 16,
    });

    expect(formatDamagePopup({
      hpLost: 15,
      targetTeam: 'hero',
      element: 'fire',
      elementPct: 100,
      baseFontSize: 14,
    })).toEqual({
      kind: 'normal',
      affinity: 'neutral',
      text: '15',
      label: '15',
      color: HERO_DAMAGE_COLOR,
      alpha: 1,
      fontSize: 14,
    });
  });

  it('uses attacking element color, trailing +, and +2px font on elemental advantage for both sides', () => {
    expect(formatDamagePopup({
      hpLost: 64,
      targetTeam: 'crypt',
      element: 'fire',
      elementPct: 150,
      baseFontSize: 14,
    })).toEqual({
      kind: 'normal',
      affinity: 'advantage',
      text: '64+',
      label: '64+',
      color: ELEMENT_POPUP_COLORS.fire,
      alpha: 1,
      fontSize: 16,
    });

    expect(formatDamagePopup({
      hpLost: 30,
      targetTeam: 'hero',
      element: 'water',
      elementPct: 150,
      baseFontSize: 16,
    })).toEqual({
      kind: 'normal',
      affinity: 'advantage',
      text: '30+',
      label: '30+',
      color: ELEMENT_POPUP_COLORS.water,
      alpha: 1,
      fontSize: 18,
    });
  });

  it('applies reduced opacity, default color, and -1px font for any resisted multiplier below 100%', () => {
    for (const elementPct of [90, 75, 70, 50, 25]) {
      expect(formatDamagePopup({
        hpLost: 9,
        targetTeam: 'crypt',
        element: 'water',
        elementPct,
        baseFontSize: 14,
      })).toEqual({
        kind: 'normal',
        affinity: 'resisted',
        text: '9',
        label: '9',
        color: ENEMY_DAMAGE_COLOR,
        alpha: RESISTED_POPUP_ALPHA,
        fontSize: 13,
      });
    }

    expect(formatDamagePopup({
      hpLost: 5,
      targetTeam: 'hero',
      element: 'fire',
      elementPct: 25,
      baseFontSize: 16,
    })).toEqual({
      kind: 'normal',
      affinity: 'resisted',
      text: '5',
      label: '5',
      color: HERO_DAMAGE_COLOR,
      alpha: RESISTED_POPUP_ALPHA,
      fontSize: 15,
    });
  });

  it('keeps 0% elemental hits as Immune even if critical is set', () => {
    expect(formatDamagePopup({
      hpLost: 0,
      targetTeam: 'crypt',
      critical: true,
      element: 'poison',
      elementPct: 0,
      baseFontSize: 16,
    })).toEqual({
      kind: 'immune',
      affinity: 'immune',
      text: 'Immune',
      label: 'Immune',
      color: IMMUNE_COLOR,
      alpha: 1,
      fontSize: 16,
    });
  });

  it('combines CRIT with neutral, advantage, and resisted styling', () => {
    expect(formatDamagePopup({
      hpLost: 80,
      targetTeam: 'crypt',
      critical: true,
      baseFontSize: 16,
    })).toEqual({
      kind: 'crit',
      affinity: 'neutral',
      text: '80',
      label: 'CRIT 80',
      color: CRIT_DAMAGE_COLOR,
      alpha: 1,
      fontSize: 16,
    });

    expect(formatDamagePopup({
      hpLost: 120,
      targetTeam: 'crypt',
      critical: true,
      element: 'wind',
      elementPct: 175,
      baseFontSize: 16,
    })).toEqual({
      kind: 'crit',
      affinity: 'advantage',
      text: '120+',
      label: 'CRIT 120+',
      color: ELEMENT_POPUP_COLORS.wind,
      alpha: 1,
      fontSize: 18,
    });

    expect(formatDamagePopup({
      hpLost: 18,
      targetTeam: 'hero',
      critical: true,
      element: 'earth',
      elementPct: 25,
      baseFontSize: 16,
    })).toEqual({
      kind: 'crit',
      affinity: 'resisted',
      text: '18',
      label: 'CRIT 18',
      color: CRIT_DAMAGE_COLOR,
      alpha: RESISTED_POPUP_ALPHA,
      fontSize: 15,
    });
  });
});
