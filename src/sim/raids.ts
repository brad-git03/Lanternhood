// Pure Home Raid generator, threat scaling, reward/plunder math, and safe cooldown rules.
import type { CasterId } from './class';
import { MONSTERS, type MonsterKind } from './monsters';
import type { Progression } from './progression';
import { nextRandom } from './rng';

export type RaidKind = 'monster' | 'rival';

export interface RaidEnemySpec {
  id: string;
  name: string;
  kind: 'monster' | 'hero';
  monster?: MonsterKind;
  /** Body/walk/attack sheet ID for rival hero raiders. */
  heroSheet?: 'crimson-knight' | 'wizard' | 'priest';
  caster?: CasterId | null;
  maxHp: number;
  damage: number;
  magicAttack: number;
  range: number;
  moveSpeed: number;
  recoveryMs: number;
}

export interface RaidLoot {
  marks: number;
  cyan: number;
  purple: number;
}

export interface RaidPlan {
  id: string;
  kind: RaidKind;
  title: string;
  rivalName?: string;
  threatLevel: number;
  enemies: RaidEnemySpec[];
  reward: RaidLoot;
  plunderPct: number;
}

/** Cooldowns and timing constants (ms). */
export const RAID_VICTORY_SAFE_MS = 5 * 60 * 1000;
export const RAID_DEFEAT_SAFE_MS = 10 * 60 * 1000;
export const RAID_AWAY_WARNING_MS = 12_000;
export const RAID_INTERVAL_MIN_MS = 120_000;
export const RAID_INTERVAL_MAX_MS = 240_000;
export const TOWN_HALL_BASE_HP = 180;
export const TOWN_HALL_HP_PER_LOT = 40;

const RIVAL_NAMES = ['Vaelen', 'Ashborn', 'Kaelith', 'Morvath', 'Seraphine', 'Draven', 'Nyx', 'Thorne'] as const;

const MONSTER_SQUADS: { title: string; members: MonsterKind[] }[] = [
  { title: 'Graveyard Pack', members: ['skeleton', 'skeleton', 'zombie'] },
  { title: 'Slime Surge', members: ['slime', 'slime', 'skeleton'] },
  { title: 'Nightwing Swarm', members: ['bat', 'bat', 'skeleton'] },
  { title: 'Crypt Vanguard', members: ['zombie', 'skeleton', 'bat'] },
];

export function townHallMaxHp(p: Pick<Progression, 'home'>): number {
  return TOWN_HALL_BASE_HP + p.home.lots.length * TOWN_HALL_HP_PER_LOT;
}

export function canTriggerRaid(
  p: Pick<Progression, 'raidSafeUntil'> & { raidsDisabled?: boolean },
  nowMs: number,
): boolean {
  return !p.raidsDisabled && nowMs >= p.raidSafeUntil;
}

export function raidSafeRemainingMs(p: Pick<Progression, 'raidSafeUntil'>, nowMs: number): number {
  return Math.max(0, p.raidSafeUntil - nowMs);
}

export function nextRaidDelayMs(seed: number): { delayMs: number; nextSeed: number } {
  const roll = nextRandom(seed);
  const delayMs = Math.round(RAID_INTERVAL_MIN_MS + roll.value * (RAID_INTERVAL_MAX_MS - RAID_INTERVAL_MIN_MS));
  return { delayMs, nextSeed: roll.state };
}

export function computePlunderLoss(
  p: Pick<Progression, 'marks' | 'materials'>,
  plan: Pick<RaidPlan, 'plunderPct' | 'kind'>,
): RaidLoot {
  const marks = p.marks <= 0 ? 0 : Math.min(p.marks, Math.max(4, Math.round(p.marks * plan.plunderPct)));
  const cyan = p.materials.cyanCrystal > 0 && plan.kind === 'rival' ? 1 : 0;
  const purple = p.materials.purpleCrystal > 1 && plan.kind === 'rival' ? 1 : 0;
  return { marks, cyan, purple };
}

export function generateRaid(
  p: Pick<Progression, 'cryptHighestCleared' | 'home'>,
  seed: number,
  raidIndex: number,
): { plan: RaidPlan; nextSeed: number } {
  let s = seed;
  const rollKind = nextRandom(s);
  s = rollKind.state;
  const kind: RaidKind = rollKind.value < 0.65 ? 'monster' : 'rival';

  const threatLevel = Math.max(1, 1 + Math.floor(p.cryptHighestCleared / 2) + Math.floor(p.home.lots.length / 2));
  const scale = 1 + (threatLevel - 1) * 0.14;

  const enemies: RaidEnemySpec[] = [];
  let title = '';
  let rivalName: string | undefined;

  if (kind === 'monster') {
    const rollSquad = nextRandom(s);
    s = rollSquad.state;
    const squad = MONSTER_SQUADS[Math.floor(rollSquad.value * MONSTER_SQUADS.length) % MONSTER_SQUADS.length];
    title = squad.title;
    squad.members.forEach((mKind, i) => {
      const def = MONSTERS[mKind];
      enemies.push({
        id: `raider-${raidIndex}-${i + 1}`,
        name: def.name,
        kind: 'monster',
        monster: mKind,
        caster: null,
        maxHp: Math.round(def.base.maxHp * scale),
        damage: Math.max(2, Math.round(def.base.damage * scale)),
        magicAttack: 0,
        range: def.base.range,
        moveSpeed: def.base.moveSpeed,
        recoveryMs: def.base.recoveryMs,
      });
    });
  } else {
    const rollRival = nextRandom(s);
    s = rollRival.state;
    rivalName = RIVAL_NAMES[Math.floor(rollRival.value * RIVAL_NAMES.length) % RIVAL_NAMES.length];
    title = `${rivalName}'s Warband`;
    enemies.push(
      {
        id: `raider-${raidIndex}-1`,
        name: `${rivalName} (Knight)`,
        kind: 'hero',
        heroSheet: 'crimson-knight',
        caster: null,
        maxHp: Math.round(38 * scale),
        damage: Math.round(8 * scale),
        magicAttack: 0,
        range: 1.25,
        moveSpeed: 2.1,
        recoveryMs: 850,
      },
      {
        id: `raider-${raidIndex}-2`,
        name: `${rivalName}'s Mage`,
        kind: 'hero',
        heroSheet: 'wizard',
        caster: 'wizard',
        maxHp: Math.round(24 * scale),
        damage: Math.round(6 * scale),
        magicAttack: Math.round(7 * scale),
        range: 3.4,
        moveSpeed: 1.75,
        recoveryMs: 1000,
      },
    );
    if (threatLevel >= 2) {
      enemies.push({
        id: `raider-${raidIndex}-3`,
        name: `${rivalName}'s Acolyte`,
        kind: 'hero',
        heroSheet: 'priest',
        caster: 'priest',
        maxHp: Math.round(26 * scale),
        damage: Math.round(5 * scale),
        magicAttack: Math.round(6 * scale),
        range: 3.2,
        moveSpeed: 1.75,
        recoveryMs: 1050,
      });
    }
  }

  const reward: RaidLoot = kind === 'rival'
    ? { marks: 14 + threatLevel * 3, cyan: 2, purple: threatLevel >= 3 ? 1 : 0 }
    : { marks: 10 + threatLevel * 2, cyan: 1, purple: 0 };

  return {
    plan: {
      id: `raid-${seed >>> 0}-${raidIndex}`,
      kind,
      title,
      rivalName,
      threatLevel,
      enemies,
      reward,
      plunderPct: kind === 'rival' ? 0.25 : 0.15,
    },
    nextSeed: s,
  };
}
