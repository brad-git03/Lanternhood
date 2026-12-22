import type { Element } from '../elements';
import type { GridPoint } from '../iso';
import { cellKey, cellOf, isFloor, type Cell, type RoomDef } from '../room';

// Paused for design review. See SOUL_BURST.md.
export const SOUL_BURST_ENABLED: boolean = false;
export const SOUL_BURST_ACTION = 'soul-burst';
export const SOUL_BURST_LEVEL = 30;
export const SOUL_BURST_COOLDOWN = 60_000;
export const SOUL_BURST_DURATION = 7500;
export const SOUL_BURST_HITS = [1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 7000];
export const SOUL_BURST_CHARGE_MS = 20_000;

export interface SoulBurstDef {
  name: string;
  size: number;
  mask: 'square' | 'cross' | 'snowflake';
  attackWeight: number;
  coefficients: readonly [number, number, number];
  color: number;
}

function burst(
  name: string, size: number, attackWeight: number, coefficients: SoulBurstDef['coefficients'],
  color: number, mask: SoulBurstDef['mask'] = 'square',
): SoulBurstDef {
  return { name, size, mask, attackWeight, coefficients, color };
}

export const SOUL_BURSTS = {
  warden: burst("Sovereign's Dominion", 7, 1, [45, 60, 320], 0xffc557),
  wizard: burst('Astral Cataclysm', 9, 0, [55, 75, 400], 0xad83ff),
  priest: burst("Heaven's Sanctuary", 9, 0, [25, 35, 180], 0xffe2a0),
  bard: burst('Symphony of Eternity', 9, 0, [25, 35, 180], 0x74eacb),
  merchant: burst('Golden Catastrophe', 7, 1, [40, 60, 320], 0xe9a851),
  rogue: burst('Shadow Massacre', 7, 1, [50, 70, 380], 0xe53f5d),
  ninja: burst('Thousand Shadow Blades', 9, 1, [45, 65, 350], 0xb63a54),
  brawler: burst('Heaven-Shattering Fists', 7, 1, [55, 75, 400], 0xff8d37),
  crusader: burst('Divine Judgment', 9, 0.65, [40, 55, 300], 0xfff5ae, 'cross'),
  gunner: burst('Armageddon Barrage', 9, 1, [50, 70, 380], 0xea664a),
  archer: burst('Celestial Arrowfall', 9, 1, [45, 65, 350], 0x72eb98),
  reaper: burst('Domain of the Damned', 9, 1, [50, 70, 380], 0x9c6edc),
  dragoon: burst('Wrath of the Dragon God', 9, 1, [50, 70, 380], 0xf47243),
  samurai: burst('Crimson Moon Eclipse', 9, 1, [45, 70, 400], 0xff4563),
  alchemist: burst('Forbidden Transmutation', 9, 0, [35, 50, 280], 0xbfea60),
  'aegis-sage': burst('Absolute Aegis', 9, 0, [25, 35, 180], 0x63dfff),
  fencer: burst('Infinite Blade Waltz', 7, 1, [55, 75, 400], 0x95cbff),
  druid: burst('Wrath of the World Tree', 9, 0, [35, 50, 280], 0x9ce174),
  necromancer: burst('Legion of the Forgotten', 9, 0, [40, 60, 320], 0x9e9aea),
  cryomancer: burst('Eternal Winter', 11, 0, [45, 65, 350], 0x9aeaff, 'snowflake'),
} satisfies Record<string, SoulBurstDef>;

export type SoulBurstClass = keyof typeof SOUL_BURSTS;
export function isSoulBurstClass(id: string): id is SoulBurstClass {
  return Object.hasOwn(SOUL_BURSTS, id);
}

export interface SoulBurstCast {
  classId: SoulBurstClass;
  origin: GridPoint;
  cells: Cell[];
  keys: Set<string>;
  startedAt: number;
  attack: number;
  magicAttack: number;
  critChancePct: number;
  critDamagePct: number;
  element: Element;
  nextHit: number;
  nextCleanse: number;
  healed: number;
  frost: Map<string, number>;
}

export interface SoulBurstState {
  classId: SoulBurstClass;
  energy: number;
  readyAt: number;
  queued: boolean;
  cast?: SoulBurstCast;
}

export function soulBurstCells(room: RoomDef, origin: GridPoint, def: SoulBurstDef): Cell[] {
  const anchor = cellOf(origin);
  const radius = Math.floor(def.size / 2);
  const cells: Cell[] = [];
  for (let x = -radius; x <= radius; x++) {
    for (let y = -radius; y <= radius; y++) {
      if (def.mask === 'cross' && Math.abs(x) > 1 && Math.abs(y) > 1) continue;
      if (def.mask === 'snowflake' && x !== 0 && y !== 0 && Math.abs(x) !== Math.abs(y)) continue;
      const cell = { gx: anchor.gx + x, gy: anchor.gy + y };
      if (isFloor(room, cell)) cells.push(cell);
    }
  }
  return cells;
}

export function inSoulBurst(cast: SoulBurstCast, point: GridPoint): boolean {
  return cast.keys.has(cellKey(cellOf(point)));
}
