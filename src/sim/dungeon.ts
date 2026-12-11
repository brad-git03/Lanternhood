// The Crypt's 10 levels (Dungeon_progression.md). Levels 1–9 run two regular waves and a
// mini-boss; Level 10 is a solo MVP battle. Lineups and HP targets come from the spec's
// table and are provisional. Group HP is split across a wave's enemies in proportion to
// their kits' base HP. Damage and recovery tighten with level.
import { cellCenter, type Cell } from './room';
import type { EncounterSetup, EnemySpawn } from './encounter';
import { MONSTERS, type MonsterKind } from './monsters';

export const DUNGEON_NAME = 'The Crypt';
export const LEVEL_COUNT = 10;

interface GroupSpec { kinds: MonsterKind[]; hp: number }
interface BossSpec { name: string; kind: MonsterKind; hp: number }

export interface LevelDef {
  id: string;
  level: number;
  format: 'waves' | 'mvp';
  /** Regular waves (empty for the MVP level). */
  groups: GroupSpec[];
  /** The mini-boss (Levels 1–9) or the MVP (Level 10). */
  boss: BossSpec;
}

const S: MonsterKind = 'skeleton';
const Z: MonsterKind = 'zombie';
const L: MonsterKind = 'slime';
const B: MonsterKind = 'bat';

const lv = (level: number, w1: GroupSpec, w2: GroupSpec, boss: BossSpec): LevelDef =>
  ({ id: `crypt-${level}`, level, format: 'waves', groups: [w1, w2], boss });

export const LEVELS: LevelDef[] = [
  lv(1, { kinds: [S], hp: 16 }, { kinds: [S], hp: 21 }, { name: 'Skeleton Guard', kind: S, hp: 28 }),
  lv(2, { kinds: [S, S], hp: 30 }, { kinds: [S, L], hp: 36 }, { name: 'Skeleton Guard', kind: S, hp: 40 }),
  lv(3, { kinds: [S, L], hp: 38 }, { kinds: [S, S, L], hp: 48 }, { name: 'Slime Brute', kind: L, hp: 54 }),
  lv(4, { kinds: [S, Z], hp: 50 }, { kinds: [S, S, Z], hp: 62 }, { name: 'Grave Sentinel', kind: S, hp: 70 }),
  lv(5, { kinds: [Z, B], hp: 62 }, { kinds: [Z, B, B], hp: 76 }, { name: 'Plague Brute', kind: Z, hp: 88 }),
  lv(6, { kinds: [Z, Z], hp: 76 }, { kinds: [Z, Z, L], hp: 90 }, { name: 'Ossuary Guardian', kind: S, hp: 106 }),
  lv(7, { kinds: [S, S, B], hp: 90 }, { kinds: [Z, B, B], hp: 105 }, { name: 'Crypt Stalker', kind: B, hp: 124 }),
  lv(8, { kinds: [Z, Z, L], hp: 106 }, { kinds: [Z, Z, B, B], hp: 121 }, { name: 'Tomb Warden', kind: S, hp: 144 }),
  lv(9, { kinds: [Z, Z, S], hp: 124 }, { kinds: [Z, Z, S, S], hp: 146 }, { name: 'Gatekeeper', kind: Z, hp: 168 }),
  { id: 'crypt-10', level: 10, format: 'mvp', groups: [], boss: { name: 'The Crypt Sovereign', kind: Z, hp: 480 } },
];

export const levelDef = (level: number): LevelDef | undefined => LEVELS.find((l) => l.level === level);

// ---------------------------------------------------------------- progression state

export type LevelStatus = 'cleared' | 'available' | 'locked';

/** Derived from the highest cleared level: 1..n are cleared, n + 1 is available. */
export function levelStatus(level: number, highestCleared: number): LevelStatus {
  if (level <= highestCleared) return 'cleared';
  return level === highestCleared + 1 ? 'available' : 'locked';
}
export const isUnlocked = (level: number, highestCleared: number) =>
  level >= 1 && level <= LEVEL_COUNT && levelStatus(level, highestCleared) !== 'locked';
export const highestUnlocked = (highestCleared: number) => Math.min(LEVEL_COUNT, highestCleared + 1);
export const cryptCleared = (highestCleared: number) => highestCleared >= LEVEL_COUNT;

/** Label for the selector row and HUD: "3 waves" or "MVP battle". */
export const formatLabel = (l: LevelDef) => (l.format === 'mvp' ? 'MVP battle' : '2 waves + mini-boss');

// ---------------------------------------------------------------- encounter setup

/** Authored floor cells for enemy groups, nearest the far side of the room first. */
const ENEMY_CELLS: Cell[] = [
  { gx: 2, gy: -1 }, { gx: 3, gy: 1 }, { gx: 1, gy: -2 }, { gx: 4, gy: 0 }, { gx: 0, gy: -2 },
];
const BOSS_CELL: Cell = { gx: 2, gy: 0 };

/** Damage and recovery pressure by level (provisional). */
function pressure(level: number) {
  return { damage: 1 + 0.12 * (level - 1), recovery: Math.max(0.75, 1 - 0.03 * (level - 1)) };
}

/** Split a group's HP target across its members by their kits' base HP. */
export function splitHp(kinds: MonsterKind[], total: number): number[] {
  const weights = kinds.map((k) => MONSTERS[k].base.maxHp);
  const sum = weights.reduce((a, b) => a + b, 0);
  const hp = weights.map((w) => Math.max(1, Math.round((total * w) / sum)));
  hp[hp.length - 1] += total - hp.reduce((a, b) => a + b, 0);
  return hp;
}

function groupSpawns(level: number, wave: number, g: GroupSpec): EnemySpawn[] {
  const p = pressure(level);
  const hps = splitHp(g.kinds, g.hp);
  return g.kinds.map((kind, i) => {
    const base = MONSTERS[kind].base;
    const c = ENEMY_CELLS[i % ENEMY_CELLS.length];
    return {
      id: `w${wave + 1}-${kind}-${i + 1}`,
      kind,
      pos: cellCenter(c.gx, c.gy),
      facing: 'sw',
      stats: {
        maxHp: hps[i],
        damage: Math.round(base.damage * p.damage),
        recoveryMs: Math.round(base.recoveryMs * p.recovery),
        aggroRange: 99,
        hit: (base.hit ?? 10) + (level - 1) * 2,
      },
    };
  });
}

function bossSpawn(level: LevelDef, wave: number): EnemySpawn {
  const p = pressure(level.level);
  const base = MONSTERS[level.boss.kind].base;
  const mvp = level.format === 'mvp';
  return {
    id: mvp ? 'mvp' : `w${wave + 1}-boss`,
    kind: level.boss.kind,
    name: level.boss.name,
    boss: mvp ? 'mvp' : 'mini',
    pos: cellCenter(BOSS_CELL.gx, BOSS_CELL.gy),
    facing: 'sw',
    stats: {
      maxHp: level.boss.hp,
      // Mini-bosses hit harder and a little slower. The MVP's large health pool carries
      // the fight rather than burst damage.
      damage: Math.round(base.damage * p.damage * (mvp ? 1.6 : 1.5)),
      recoveryMs: Math.round(base.recoveryMs * (mvp ? 1.1 : p.recovery * 1.1)),
      aggroRange: 99,
      hit: (base.hit ?? 10) + (level.level - 1) * 2 + (mvp ? 8 : 5),
    },
  };
}

/** The party enters at its usual positions. */
const PARTY: Pick<EncounterSetup, 'warden' | 'troops'> = {
  warden: { pos: cellCenter(-3, 3), facing: 'ne' },
  troops: [
    { id: 'wizard', pos: cellCenter(-5, 4), facing: 'ne' },
    { id: 'priest', pos: cellCenter(-1, 5), facing: 'ne' },
  ],
};

/** Encounter setup for a level: its waves in order, ending with the mini-boss or MVP. */
export function levelSetup(level: number): EncounterSetup {
  const def = levelDef(level);
  if (!def) throw new Error(`Unknown Crypt level ${level}`);
  const waves = def.groups.map((g, i) => groupSpawns(def.level, i, g));
  waves.push([bossSpawn(def, waves.length)]);
  return { id: def.id, label: `${DUNGEON_NAME} · Level ${def.level}`, ...PARTY, waves };
}

/** The party standing in the empty room while the player chooses a level. */
export const LOBBY_SETUP: EncounterSetup = { id: 'crypt-lobby', label: `${DUNGEON_NAME} · choose a level`, ...PARTY, waves: [] };

/** HUD wave text: "Wave 2 of 3", "Wave 3 of 3 · Mini-boss", or "MVP Battle". */
export function waveLabel(def: LevelDef, waveIndex: number): string {
  if (def.format === 'mvp') return 'MVP Battle';
  const total = def.groups.length + 1;
  return `Wave ${waveIndex + 1} of ${total}${waveIndex === total - 1 ? ' · Mini-boss' : ''}`;
}
