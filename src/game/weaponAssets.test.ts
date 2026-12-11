import { describe, expect, it } from 'vitest';
import { getWeaponEffect, getWeaponVisual } from './weaponAssets';

describe('Brawler weapon visuals', () => {
  it('loads the Blood Bracers impact pair from the shared weapon folder alongside the existing gear', () => {
    expect(getWeaponVisual('blood-bracers')?.overlays.attack.mainUrl).toBeDefined();
    expect(getWeaponEffect('blood-bracers', 'punch-impact-se')?.frameCount).toBe(6);
    expect(getWeaponEffect('blood-bracers', 'punch-impact-ne')?.frameCount).toBe(6);
    expect(getWeaponEffect('blood-bracers', 'impact')).toBeDefined();
  });

  it('keeps all Titan Charging Wave facings in one atlas with separate origins', () => {
    const wave = getWeaponEffect('titan-iron-knuckledusters', 'charging-wave');
    expect(wave?.frameCount).toBe(8);
    expect(wave?.directional?.columns).toBe(8);
    expect(wave?.directional?.rows.map((row) => row.direction)).toEqual(['se', 'sw', 'nw', 'ne']);
    expect(wave?.directional?.rows.map((row) => row.origin)).toEqual([
      { x: 20, y: 24 }, { x: 171, y: 24 }, { x: 171, y: 94 }, { x: 20, y: 94 },
    ]);
  });
});

describe('Seven-class equipment effects', () => {
  const cases = [
    ['emberglass-blade', ['sweeping-cut']],
    ['sovereigns-beacon-blade', ['tempered-strike']],
    ['cinderheart-rod', ['firebolt', 'firebolt-impact']],
    ['astral-sovereign-scepter', ['storm-circle', 'storm-hail', 'storm-impact']],
    ['sunpetal-scepter', ['mend-mote', 'mend-heal']],
    ['seraphic-dawn-staff', ['radiant-bolt', 'radiant-cross', 'radiant-impact']],
    ['hollowbone-lute', ['discord', 'discord-debuff']],
    ['resonant-sovereign-lyre', ['battle-song']],
    ['gilded-ledger-cleaver', ['coin-shockwave', 'coin-rain', 'coin-stun-halo']],
    ['bullion-war-greataxe', ['greataxe-cleave']],
    ['venomfang-twin-daggers', ['twin-strike']],
    ['nightshade-assassin-blades', ['backstab']],
    ['crimson-crescent-star', ['fan-release', 'shuriken-projectile', 'shuriken-impact']],
    ['eclipse-shadow-kunai', ['shadow-star-projectile', 'shadow-star-impact', 'shadow-star-bleed']],
  ] as const;

  it.each(cases)('loads the authored effects for %s', (weapon, keys) => {
    for (const key of keys) {
      const effect = getWeaponEffect(weapon, key);
      expect(effect?.url).toBeTruthy();
      expect(effect?.frameCount).toBeGreaterThan(1);
      expect(effect?.durationMs).toHaveLength(effect!.frameCount);
    }
  });

  it('keeps each directional attack effect in the four-facing grid', () => {
    for (const [weapon, key] of [
      ['emberglass-blade', 'sweeping-cut'], ['sovereigns-beacon-blade', 'tempered-strike'],
      ['bullion-war-greataxe', 'greataxe-cleave'],
    ]) {
      expect(getWeaponEffect(weapon, key)?.directional?.rows.map((row) => row.direction)).toEqual(['se', 'sw', 'nw', 'ne']);
    }
  });
});
