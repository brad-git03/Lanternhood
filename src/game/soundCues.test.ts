// Every sound cue named in code must have at least one file in assets/sounds (SOUND_EFFECTS.md names).
import { describe, expect, it } from 'vitest';
import { rollGainVariation, rollPitchMultiplier } from './audio';

const FILES = import.meta.glob('../../assets/sounds/**/*.{mp3,wav,ogg}');
const SOURCES = import.meta.glob<string>(
  ['./combatSfx.ts', './MiningView.ts', './TownView.ts', './OverworldScene.ts', '../ui/uiSounds.ts', '../ui/floatingHud.ts'],
  { eager: true, query: '?raw', import: 'default' },
);
const OPTIONAL_CUE = /\bfc\('([a-z0-9_-]+)'/g;
const CUE = /'((?:hero|monster|combat|battle|worker|ui|raid|build|amb|step)_[a-z0-9_-]+)'/g;

describe('sound cues', () => {
  const bank = new Set(Object.keys(FILES).map((p) => p.split('/').pop()!.replace(/_\d+\.(mp3|wav|ogg)$/, '')));

  it('has the sound files', () => {
    expect(bank.size).toBeGreaterThan(150);
    expect(Object.keys(SOURCES)).toHaveLength(6);
  });

  for (const [file, text] of Object.entries(SOURCES)) {
    it(`${file} only names cues that exist`, () => {
      // `fc('new_cue', 'fallback')` may name a cue whose takes aren't generated yet; its fallback must exist.
      const optional = new Set([...text.matchAll(OPTIONAL_CUE)].map((m) => m[1]));
      const cues = [...text.matchAll(CUE)].map((m) => m[1]).filter((c) => !optional.has(c));
      expect(cues.length).toBeGreaterThan(0);
      expect(cues.filter((c) => !bank.has(c))).toEqual([]);
    });
  }

  it('randomizes combat pitch with anti-repeat spacing while keeping UI and battle stings crisp', () => {
    expect(rollPitchMultiplier('ui_button-click', 'ui', 1, undefined, () => 0.9)).toBe(1);
    expect(rollPitchMultiplier('battle_victory', 'world', 1, undefined, () => 0.1)).toBe(1);
    // Even if RNG repeats the same number, anti-repeat spacing forces consecutive combat hits apart.
    const first = rollPitchMultiplier('hero_warden_sword-hit', 'world', 1, undefined, () => 0.75);
    const second = rollPitchMultiplier('hero_warden_sword-hit', 'world', 1, first, () => 0.75);
    expect(first).toBeGreaterThanOrEqual(0.89);
    expect(first).toBeLessThanOrEqual(1.11);
    expect(Math.abs(second - first)).toBeGreaterThanOrEqual(0.05);
  });

  it('softly ducks rapid repeated basic hits while leaving UI and spaced cues unaffected', () => {
    expect(rollGainVariation('ui', false, 10, () => 0.5)).toBe(1);
    const rapid = rollGainVariation('world', true, 70, () => 0.5);
    const spaced = rollGainVariation('world', true, 500, () => 0.5);
    expect(rapid).toBeLessThan(spaced);
    expect(spaced).toBeCloseTo(1);
  });
});
