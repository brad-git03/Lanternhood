export const GRAND_CROSS_CATHEDRAL = 'crusader-grand-cross-cathedral';
export const LEGACY_DEVOTION = 'crusader-devotion';

export const GRAND_CROSS = {
  range: 0,
  radius: 4.5,
  armHalfWidth: 1.5,
  castMs: 700,
  waveStartMs: 700,
  waveIntervalMs: 450,
  waveCount: 4,
  totalMs: 2600,
  /** 4 x 180% adaptive max(ATK, MATK) = 720% Holy (+40% vs Undead/Shadow). */
  waveAtk: 1.8,
  totalAtk: 7.2,
  undeadShadowMul: 1.4,
  /** Crusader self-buff: 25% Max HP Radiant Shield + 30% DR; nearby allies: 8% Crusader Max HP shield (cap 15% recipient Max HP) + 10% DR for 5 s. */
  shieldMaxHpPct: 25,
  drPct: 30,
  allyShieldCrusaderPct: 8,
  allyShieldRecipientCapPct: 15,
  allyDrPct: 10,
  buffMs: 5000,
  /** Wave 1 stuns regular enemies for 1.5 s. */
  stunMs: 1500,
} as const;
