import { describe, expect, it } from 'vitest';
import { createProgression } from '../sim/progression';
import { savesSubstantiallyDiffer, summarizeSave } from './cloudSave';

describe('cloudSave helpers', () => {
  it('returns false when local save is not onboarded yet', () => {
    const local = createProgression();
    const cloud = { ...createProgression(), onboarded: true, playerName: 'CloudHero', level: 5 };
    expect(savesSubstantiallyDiffer(local, cloud)).toBe(false);
  });

  it('returns false when onboarded local and cloud saves match', () => {
    const base = { ...createProgression(), onboarded: true, playerName: 'Aldric', playerUid: '123456', marks: 50 };
    const clone = structuredClone(base);
    expect(savesSubstantiallyDiffer(base, clone)).toBe(false);
  });

  it('returns true when onboarded local and cloud saves diverge', () => {
    const local = { ...createProgression(), onboarded: true, playerName: 'Aldric', playerUid: '123456', marks: 50 };
    const cloud = { ...createProgression(), onboarded: true, playerName: 'Aldric', playerUid: '123456', marks: 90 };
    expect(savesSubstantiallyDiffer(local, cloud)).toBe(true);
  });

  it('summarizes save metadata for the conflict dialog', () => {
    const p = {
      ...createProgression(),
      onboarded: true,
      playerName: 'Vesper',
      playerUid: '777888',
      level: 4,
      marks: 120,
      cryptHighestCleared: 3,
    };
    const summary = summarizeSave(p, '2026-12-13T05:00:00.000Z');
    expect(summary).toEqual({
      playerName: 'Vesper',
      playerUid: '777888',
      level: 4,
      marks: 120,
      cryptHighestCleared: 3,
      onboarded: true,
      updatedAt: '2026-12-13T05:00:00.000Z',
    });
  });
});
