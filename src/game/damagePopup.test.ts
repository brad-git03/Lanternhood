import { describe, expect, it } from 'vitest';
import {
  COMBO_CRIT_TOTAL_COLOR,
  COMBO_FADE_MS,
  COMBO_HOLD_MS,
  COMBO_STAGGER_MS,
  COMBO_TOTAL_COLOR,
  CRIT_DAMAGE_COLOR,
  ELEMENT_POPUP_COLORS,
  ENEMY_DAMAGE_COLOR,
  HERO_DAMAGE_COLOR,
  IMMUNE_COLOR,
  MultiHitComboTracker,
  RESISTED_POPUP_ALPHA,
  formatComboPopup,
  formatDamagePopup,
  sampleComboPopupFrame,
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

describe('MultiHitComboTracker and combo formatting', () => {
  it('staggers simultaneous multi-hit hero skills and rolls up the total starting at hit #2', () => {
    const tracker = new MultiHitComboTracker();
    const steps = Array.from({ length: 10 }, (_, idx) => tracker.record({
      t: 2000,
      attacker: 'wizard',
      target: 'skeleton-1',
      targetTeam: 'crypt',
      skillId: 'wizard-firebolt',
      hpLost: 140,
      critical: idx === 4,
    }));

    expect(steps[0]).toEqual({ displayAtMs: 2000, delayMs: 0 });
    expect(steps[1]).toEqual({
      displayAtMs: 2000 + COMBO_STAGGER_MS,
      delayMs: COMBO_STAGGER_MS,
      combo: { comboId: 1, totalDamage: 280, hitCount: 2, anyCrit: false },
    });
    expect(steps[9]).toEqual({
      displayAtMs: 2000 + 9 * COMBO_STAGGER_MS,
      delayMs: 9 * COMBO_STAGGER_MS,
      combo: { comboId: 1, totalDamage: 1400, hitCount: 10, anyCrit: true },
    });
  });

  it('groups timed multi-hit chains within the combo window and starts fresh after the window', () => {
    const tracker = new MultiHitComboTracker();
    const first = tracker.record({
      t: 500, attacker: 'archer', target: 'slime', targetTeam: 'crypt',
      skillId: 'archer-double-strafing', hpLost: 65,
    });
    const second = tracker.record({
      t: 600, attacker: 'archer', target: 'slime', targetTeam: 'crypt',
      skillId: 'archer-double-strafing', hpLost: 70,
    });
    expect(first.combo).toBeUndefined();
    expect(second).toEqual({
      displayAtMs: 600,
      delayMs: 0,
      combo: { comboId: 1, totalDamage: 135, hitCount: 2, anyCrit: false },
    });

    const nextCast = tracker.record({
      t: 2500, attacker: 'archer', target: 'slime', targetTeam: 'crypt',
      skillId: 'archer-double-strafing', hpLost: 65,
    });
    expect(nextCast.combo).toBeUndefined();
  });

  it('ignores basic attacks, enemy hits on heroes, and immune/zero hits', () => {
    const tracker = new MultiHitComboTracker();
    for (let i = 0; i < 3; i++) {
      expect(tracker.record({
        t: 1000, attacker: 'warden', target: 'skeleton', targetTeam: 'crypt', hpLost: 20,
      }).combo).toBeUndefined();
      expect(tracker.record({
        t: 1000, attacker: 'boss', target: 'warden', targetTeam: 'hero', skillId: 'boss-combo', hpLost: 20,
      }).combo).toBeUndefined();
      expect(tracker.record({
        t: 1000, attacker: 'wizard', target: 'ghost', targetTeam: 'crypt',
        skillId: 'wizard-firebolt', hpLost: 0, elementPct: 0,
      }).combo).toBeUndefined();
    }
  });

  it('formats gold and crit orange-gold combo totals and samples punch/hold/fade frames', () => {
    expect(formatComboPopup(1400, 10, false, 16)).toMatchObject({
      totalText: '1,400',
      hitsText: '10 HITS',
      totalColor: COMBO_TOTAL_COLOR,
      totalFontSize: 21,
      labelFontSize: 11,
    });
    expect(formatComboPopup(1400, 10, true, 16).totalColor).toBe(COMBO_CRIT_TOTAL_COLOR);

    expect(sampleComboPopupFrame(0).done).toBe(false);
    expect(sampleComboPopupFrame(40).scale).toBeGreaterThan(1.2);
    expect(sampleComboPopupFrame(COMBO_HOLD_MS).alpha).toBe(1);
    expect(sampleComboPopupFrame(COMBO_HOLD_MS + COMBO_FADE_MS).done).toBe(true);
  });
});
