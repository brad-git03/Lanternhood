import { describe, expect, it } from 'vitest';
import {
  DAY_NIGHT_CYCLE_MS,
  DayNightController,
  formatNextPhaseCountdown,
  getBiomeAtmosphere,
  isOutdoorMap,
  nextTimeOfDayMode,
  sampleDayNight,
} from './dayNight';

describe('dayNight', () => {
  it('samples clear midday, warm dusk/dawn, and readable moonlit night', () => {
    const day = sampleDayNight(12.5);
    expect(day.phase).toBe('day');
    expect(day.overlayAlpha).toBeCloseTo(0, 4);
    expect(day.nightIntensity).toBeCloseTo(0, 4);
    expect(day.castShadowFade).toBeCloseTo(1, 4);

    const dawn = sampleDayNight(6.0);
    expect(dawn.phase).toBe('dawn');
    expect(dawn.overlayAlpha).toBeGreaterThan(0.1);
    expect(dawn.r).toBeGreaterThan(dawn.b);

    const dusk = sampleDayNight(18.7);
    expect(dusk.phase).toBe('dusk');
    expect(dusk.nightIntensity).toBeGreaterThan(0.4);
    expect(dusk.r).toBeGreaterThan(dusk.b);

    const night = sampleDayNight(23.5);
    expect(night.phase).toBe('night');
    expect(night.overlayAlpha).toBeGreaterThanOrEqual(0.35);
    expect(night.overlayAlpha).toBeLessThanOrEqual(0.45);
    expect(night.nightIntensity).toBeGreaterThan(0.9);
    expect(night.castShadowFade).toBeLessThan(0.45);
    expect(night.b).toBeGreaterThan(night.r);
  });

  it('wraps hours cleanly across midnight', () => {
    const a = sampleDayNight(0);
    const b = sampleDayNight(24);
    const c = sampleDayNight(-24);
    expect(a.overlayColor).toBe(b.overlayColor);
    expect(a.overlayAlpha).toBeCloseTo(c.overlayAlpha, 4);
  });

  it('cycles Auto -> Day -> Dusk -> Night -> Auto and advances auto clock', () => {
    expect(nextTimeOfDayMode('auto')).toBe('day');
    expect(nextTimeOfDayMode('day')).toBe('dusk');
    expect(nextTimeOfDayMode('dusk')).toBe('night');
    expect(nextTimeOfDayMode('night')).toBe('auto');

    const ctrl = new DayNightController(1_000, 'auto');
    const t0 = ctrl.getHour(1_000);
    const tHalf = ctrl.getHour(1_000 + DAY_NIGHT_CYCLE_MS / 2);
    expect((tHalf - t0 + 24) % 24).toBeCloseTo(12, 3);

    const lockedNight = ctrl.setMode('night', 1_000);
    expect(lockedNight.mode).toBe('night');
    expect(lockedNight.phase).toBe('night');
  });

  it('classifies Emberstead and all outdoor maps and excludes indoor/arena scenes', () => {
    for (const id of ['home', 'town', 'fields', 'tutorial', 'forest', 'steppe', 'steppetown', 'mirewood', 'frostveil', 'frostveiltown', 'miningsite']) {
      expect(isOutdoorMap(id)).toBe(true);
      expect(getBiomeAtmosphere(id).castAlpha).toBeGreaterThan(0);
    }
    for (const indoor of ['crypt', 'bossraid', 'guildwar', 'dummytest', 'battlearena']) {
      expect(isOutdoorMap(indoor)).toBe(false);
    }
  });

  it('formats countdown to next Night during day and next Day during night', () => {
    const dayCountdown = formatNextPhaseCountdown({ mode: 'auto', ...sampleDayNight(12.2) });
    expect(dayCountdown.nextTarget).toBe('Night');
    expect(dayCountdown.label).toBe('Night in 3:20');

    const nightCountdown = formatNextPhaseCountdown({ mode: 'auto', ...sampleDayNight(23.2) });
    expect(nightCountdown.nextTarget).toBe('Day');
    expect(nightCountdown.label).toBe('Day in 2:30');

    const locked = formatNextPhaseCountdown({ mode: 'night', ...sampleDayNight(23.0) });
    expect(locked.nextTarget).toBeNull();
    expect(locked.label).toBe('Night · Locked');
  });
});
