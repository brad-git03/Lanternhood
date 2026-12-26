export const GALE_PRISM_BARRAGE = 'archer-gale-prism-barrage';
export const LEGACY_SHARPSHOOT = 'archer-sharpshoot';

export const GALE_PRISM = {
  range: 8,
  length: 8,
  nearHalfWidth: 0.9,
  farHalfWidth: 2.1,
  castMs: 1100,
  waveTimes: [1100, 1450, 1800] as const,
  lockMs: 1950,
  totalMs: 2400,
  waveAtk: 2.6,
  totalAtk: 7.8,
  defPiercePct: 25,
  longRangeDist: 4.0,
  longRangeBonusMul: 1.2,
  knockbackTiles: 1.0,
} as const;
