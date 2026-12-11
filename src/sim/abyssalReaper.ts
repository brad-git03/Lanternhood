// Vharok — The Abyssal Reaper: boss skill tuning, tile masks, and scheduling helpers.
// Pure simulation module (no Phaser). Follows Vharok_Abyssal_Reaper_Boss.md.
import type { GridPoint } from './iso';
import { cellKey, isFloor, type Cell, type RoomDef } from './room';

export type VharokSkillId =
  | 'abyssal-cleave'
  | 'earthbreaker'
  | 'phantom-reap'
  | 'chains-of-damnation'
  | 'soul-harvest'
  | 'eclipse-of-the-damned';

export interface VharokSkillSpec {
  id: VharokSkillId;
  name: string;
  kind: 'physical' | 'magical';
  damageMul: number;
  cooldownMs: number;
  windupMs: number;
  recoveryMs: number;
  phase2Only?: boolean;
}

export const VHAROK_SKILLS: Readonly<Record<VharokSkillId, VharokSkillSpec>> = {
  'abyssal-cleave': {
    id: 'abyssal-cleave',
    name: 'Abyssal Cleave',
    kind: 'physical',
    damageMul: 1.55,
    cooldownMs: 8000,
    windupMs: 1000,
    recoveryMs: 500,
  },
  earthbreaker: {
    id: 'earthbreaker',
    name: 'Earthbreaker',
    kind: 'physical',
    damageMul: 1.35,
    cooldownMs: 12000,
    windupMs: 1500,
    recoveryMs: 500,
  },
  'phantom-reap': {
    id: 'phantom-reap',
    name: 'Phantom Reap',
    kind: 'magical',
    damageMul: 1.25,
    cooldownMs: 10000,
    windupMs: 1000,
    recoveryMs: 500,
  },
  'chains-of-damnation': {
    id: 'chains-of-damnation',
    name: 'Chains of Damnation',
    kind: 'magical',
    damageMul: 0.65,
    cooldownMs: 15000,
    windupMs: 1250,
    recoveryMs: 500,
  },
  'soul-harvest': {
    id: 'soul-harvest',
    name: 'Soul Harvest',
    kind: 'magical',
    damageMul: 1.0,
    cooldownMs: 18000,
    windupMs: 1500,
    recoveryMs: 500,
  },
  'eclipse-of-the-damned': {
    id: 'eclipse-of-the-damned',
    name: 'Eclipse of the Damned',
    kind: 'magical',
    damageMul: 2.0,
    cooldownMs: 30000,
    windupMs: 2500,
    recoveryMs: 750,
    phase2Only: true,
  },
} as const;

export const VHAROK_TUNING = {
  basicRange: 1.8,
  basicArcDeg: 100,
  phaseTransitionDurationMs: 2000,
  phase2AtkBonusMul: 1.15,
  phase2MatkBonusMul: 1.15,
  firstUltimateDelayMs: 5000,
  minMajorCastGapMs: 2000,
  ccToUltimateGapMs: 1000,
  earthbreakerStunMs: 750,
  phantomReapSlowPct: 25,
  phantomReapSlowMs: 2000,
  chainsRootMs: 1500,
  chainsMaxRange: 5,
  soulHarvestHealPerHeroPct: 0.005,
  soulHarvestHealCapPct: 0.025,
  eclipseCurseReductionPct: 15,
  eclipseCurseDurationMs: 4000,
} as const;

/** Exact 7×7 Eclipse of the Damned mask from Vharok_Abyssal_Reaper_Boss.md. */
export const ECLIPSE_MASK: readonly string[] = [
  'X..X..X',
  '.X...X.',
  '..X.X..',
  'X..B..X',
  '..X.X..',
  '.X...X.',
  'X..X..X',
] as const;

function pushFloor(room: RoomDef, seen: Set<string>, out: Cell[], gx: number, gy: number): void {
  const c = { gx, gy };
  const k = cellKey(c);
  if (seen.has(k) || !isFloor(room, c)) return;
  seen.add(k);
  out.push(c);
}

/** S1 — Abyssal Cleave: 3-tile frontal 120° cone toward aim. */
export function abyssalCleaveCells(room: RoomDef, origin: GridPoint, aim: GridPoint): Cell[] {
  const baseAngle = Math.atan2(aim.gy - origin.gy, aim.gx - origin.gx);
  const halfArc = (60 * Math.PI) / 180;
  const cx = Math.floor(origin.gx);
  const cy = Math.floor(origin.gy);
  const cells: Cell[] = [];
  const seen = new Set<string>();
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      if (dx === 0 && dy === 0) continue;
      const dist = Math.hypot(dx, dy);
      if (dist > 3.15) continue;
      const ang = Math.atan2(dy, dx);
      let diff = ang - baseAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) <= halfArc + 0.08) {
        pushFloor(room, seen, cells, cx + dx, cy + dy);
      }
    }
  }
  return cells;
}

/** S2 — Earthbreaker: radius 2 tiles centered on boss. */
export function earthbreakerCells(room: RoomDef, origin: Cell): Cell[] {
  const cells: Cell[] = [];
  const seen = new Set<string>();
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (Math.hypot(dx, dy) <= 2.15) {
        pushFloor(room, seen, cells, origin.gx + dx, origin.gy + dy);
      }
    }
  }
  return cells;
}

/** S3 — Phantom Reap: 5-tile straight line, 1 tile wide, from boss toward aim. */
export function phantomReapCells(room: RoomDef, origin: GridPoint, aim: GridPoint): Cell[] {
  const dx = aim.gx - origin.gx;
  const dy = aim.gy - origin.gy;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const cells: Cell[] = [];
  const seen = new Set<string>();
  for (let step = 1; step <= 5; step++) {
    const gx = Math.floor(origin.gx + ux * step);
    const gy = Math.floor(origin.gy + uy * step);
    pushFloor(room, seen, cells, gx, gy);
  }
  return cells;
}

/** S4 — Chains of Damnation: 1-tile radius around locked target tile. */
export function chainsOfDamnationCells(room: RoomDef, center: Cell): Cell[] {
  const cells: Cell[] = [];
  const seen = new Set<string>();
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (Math.hypot(dx, dy) <= 1.1) {
        pushFloor(room, seen, cells, center.gx + dx, center.gy + dy);
      }
    }
  }
  return cells;
}

/** S5 — Soul Harvest: annulus centered on boss, outer radius 3, inner safe radius 1. */
export function soulHarvestCells(room: RoomDef, origin: Cell): Cell[] {
  const cells: Cell[] = [];
  const seen = new Set<string>();
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const dist = Math.hypot(dx, dy);
      if (dist > 1.05 && dist <= 3.1) {
        pushFloor(room, seen, cells, origin.gx + dx, origin.gy + dy);
      }
    }
  }
  return cells;
}

/** Ultimate — Eclipse of the Damned: boss-centered 7×7 X + cardinal outer mask. */
export function eclipseOfTheDamnedCells(room: RoomDef, origin: Cell): Cell[] {
  const cells: Cell[] = [];
  const seen = new Set<string>();
  const half = Math.floor(ECLIPSE_MASK.length / 2);
  for (let y = 0; y < ECLIPSE_MASK.length; y++) {
    const row = ECLIPSE_MASK[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === 'X' || ch === 'B') {
        pushFloor(room, seen, cells, origin.gx + x - half, origin.gy + y - half);
      }
    }
  }
  return cells;
}

/** Verify at least one walkable floor cell near the boss remains safe (unmarked). */
export function hasSafeEscapeTile(room: RoomDef, origin: Cell, marked: readonly Cell[]): boolean {
  const markedSet = new Set(marked.map(cellKey));
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      const c = { gx: origin.gx + dx, gy: origin.gy + dy };
      if (isFloor(room, c) && !markedSet.has(cellKey(c))) return true;
    }
  }
  return false;
}

export interface VharokRaidRuntime {
  phaseTransitioned: boolean;
  phaseTransitionPending: boolean;
  phaseTransitionUntilMs: number;
  ultimateUnlockedAtMs: number;
  nextMajorCastAtMs: number;
  lastHardCcExpiresAtMs: number;
  skillCooldowns: Record<VharokSkillId, number>;
  lastBasicVariant: 'slash' | 'hook';
}

export function createVharokRuntime(): VharokRaidRuntime {
  return {
    phaseTransitioned: false,
    phaseTransitionPending: false,
    phaseTransitionUntilMs: 0,
    ultimateUnlockedAtMs: Infinity,
    nextMajorCastAtMs: 2500,
    lastHardCcExpiresAtMs: 0,
    skillCooldowns: {
      'abyssal-cleave': 2500,
      earthbreaker: 5000,
      'phantom-reap': 4000,
      'chains-of-damnation': 6500,
      'soul-harvest': 8500,
      'eclipse-of-the-damned': 0,
    },
    lastBasicVariant: 'hook',
  };
}
