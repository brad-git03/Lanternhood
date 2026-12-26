import { canEnterHollowCitadel } from './worldOne';
// Pure Boss Raid simulation:
// - 5 selectable raid bosses across our biome arenas (including Hollow Regent)
// - Pre-fight party setup on west spawn slots
// - Automated combat via stepEncounter + telegraphed AoE slam + 50% HP phase shift
// - 6–10 item shower on boss kill with loot-beacon rarities and idempotent reward aggregation
import { generateBossArena, type BossArenaMap, type RaidBiome } from './bossRaidArena';
import { ABSOLUTE_ZERO } from './absoluteZero';
import {
  VHAROK_SKILLS,
  VHAROK_TUNING,
  createVharokRuntime,
  type VharokRaidRuntime,
  type VharokSkillId,
} from './abyssalReaper';
import type { CombatStats } from './characters';
import { MAX_ACTIVE_PARTY } from './shop';
import {
  createEncounter,
  STEP_MS,
  stepEncounter,
  startVoidSingularity, startAbsoluteZero,
  startVharokSkill, startVharokPhaseTransition,
  resolveEnemyAreaHit, warnEnemyArea, inRaidSlam,
  VOID_SINGULARITY,
  type Combatant,
  type Encounter,
  type EncounterOptions,
  type EnemySpawn,
  type TroopSpawn,
} from './encounter';
import { facingFromGridDelta, type GridPoint, type IsoProjection } from './iso';
import { EQUIPMENT_BY_ID } from './equipment';
import { pickRandomEquipmentByRarity } from './equipmentDrops';
import { MONSTERS, rollDropsFromTable, type DropRarity, type MonsterKind } from './monsters';
import { equippedActiveSkillsMap, getTroopProgress, recordJournalFlag, type Applied, type Rejection, type BossRaidReward, type Progression } from './progression';
import { nextRandom, seedFromString } from './rng';
import { cellCenter, CRYPT_ROOM, type RoomDef } from './room';
import { deriveStats, ROSTER } from './troops';

export type RaidBossId =
  | 'two-headed-serpent'
  | 'vaelthorn'
  | 'kharok'
  | 'mycelion'
  | 'skarr'
  | 'hollow-regent'
  | 'abyssal-reaper';

export interface RaidBossDef {
  id: RaidBossId;
  name: string;
  title: string;
  biome: RaidBiome;
  biomeLabel: string;
  recommendedCp: number;
  maxHp: number;
  damage: number;
  addKind: MonsterKind;
  equipPool: readonly string[];
  /** Chance in [0, 1] to drop a random all-class Legendary weapon on kill (1%–2%). */
  legendaryChance: number;
  /** Chance in [0, 1] to drop a random all-class Mythic weapon on kill (0.1%–0.3%). */
  mythicChance: number;
  marksReward: number;
}

export const RAID_BOSSES: readonly RaidBossDef[] = [
  {
    id: 'two-headed-serpent',
    name: 'Basilisk',
    title: 'Emberstead Apex',
    biome: 'fields',
    biomeLabel: 'Emberstead Arena',
    recommendedCp: 120,
    maxHp: 3800,
    damage: 200,
    addKind: 'earthliar',
    equipPool: ['glacial-spire-wand', 'oak-longbow', 'lantern-charm'],
    legendaryChance: 0.01,
    mythicChance: 0.001,
    marksReward: 12,
  },
  {
    id: 'vaelthorn',
    name: 'Vaelthorn, the Antlered Gloam',
    title: 'Gloamroot Sovereign',
    biome: 'forest',
    biomeLabel: 'Gloamroot Glade',
    recommendedCp: 170,
    maxHp: 4500,
    damage: 225,
    addKind: 'briarstalker',
    equipPool: ['mirebloom-staff-wand', 'oak-longbow', 'riveted-leather-brigandine'],
    legendaryChance: 0.0115,
    mythicChance: 0.0013,
    marksReward: 15,
  },
  {
    id: 'kharok',
    name: 'Kharok, the Sunscarred Colossus',
    title: 'Dune Titan',
    biome: 'steppe',
    biomeLabel: 'Sunscar Arena',
    recommendedCp: 220,
    maxHp: 5200,
    damage: 250,
    addKind: 'dune-stalker',
    equipPool: ['brass-carbine', 'iron-signet', 'riveted-leather-brigandine'],
    legendaryChance: 0.013,
    mythicChance: 0.0016,
    marksReward: 18,
  },
  {
    id: 'mycelion',
    name: 'Mycelion, the Bog Sovereign',
    title: 'Fungal Monarch',
    biome: 'mirewood',
    biomeLabel: 'Mirewood Arena',
    recommendedCp: 320,
    maxHp: 6400,
    damage: 280,
    addKind: 'sporeling-dasher',
    equipPool: ['arcane-robe', 'scholar-circlet', 'crypt-treads'],
    legendaryChance: 0.015,
    mythicChance: 0.002,
    marksReward: 24,
  },
  {
    id: 'skarr',
    name: 'Skarr, the Glacial Monarch',
    title: 'Frostveil Tyrant',
    biome: 'frostveil',
    biomeLabel: 'Frostveil Arena',
    recommendedCp: 440,
    maxHp: 7800,
    damage: 320,
    addKind: 'rimefang-wolf',
    equipPool: ['frostbite-gladius', 'crypt-mail', 'swift-greaves'],
    legendaryChance: 0.0165,
    mythicChance: 0.0023,
    marksReward: 30,
  },
  {
    id: 'hollow-regent',
    name: 'Hollow Regent',
    title: 'Sovereign of the Gloam',
    biome: 'forest',
    biomeLabel: 'Gloamroot Arena',
    recommendedCp: 600,
    maxHp: 9600,
    damage: 360,
    addKind: 'skeleton',
    equipPool: ['crypt-mail', 'frostbite-gladius', 'ruby-ring', 'lantern-hood'],
    legendaryChance: 0.0185,
    mythicChance: 0.0026,
    marksReward: 40,
  },
  {
    id: 'abyssal-reaper',
    name: 'Vharok, the Abyssal Reaper',
    title: 'Abyssal Overlord',
    biome: 'forest',
    biomeLabel: 'Abyssal Sanctum',
    recommendedCp: 760,
    maxHp: 11800,
    damage: 390,
    addKind: 'skeleton',
    equipPool: ['crypt-mail', 'frostbite-gladius', 'ruby-ring', 'lantern-hood'],
    legendaryChance: 0.02,
    mythicChance: 0.003,
    marksReward: 55,
  },
] as const;

export function getRaidBossDef(id: RaidBossId): RaidBossDef {
  return RAID_BOSSES.find((b) => b.id === id) ?? RAID_BOSSES[0];
}

export type BossRaidPhase = 'preparing' | 'fighting' | 'shower' | 'victory' | 'defeat';
export type ReliquaryPhase = 'drop' | 'idle' | 'crack' | 'open';
export type SpoilsRarity = 'common' | 'uncommon' | 'rare' | 'mythic';

export interface BossSpoilsCard {
  id: string;
  itemId: string;
  name: string;
  category: string;
  qty: number;
  rarity: SpoilsRarity;
  fakeRarity?: SpoilsRarity;
  isMonsterCard?: boolean;
  monsterCardId?: string;
  badge?: string;
}

export interface BossSpoilsReveal {
  bounty: { marks: number; cyan: number; purple: number };
  cards: BossSpoilsCard[];
  highestRarity: SpoilsRarity;
}

export interface TelegraphedAoe {
  id: string;
  center: GridPoint;
  radius: number;
  remainingMs: number;
  totalMs: number;
  damage: number;
}

export interface BossRaidDrop {
  dropId: string;
  kind: 'marks' | 'cyan' | 'purple' | 'item';
  itemId: string;
  name: string;
  rarity: DropRarity;
  qty: number;
  from: GridPoint;
  to: GridPoint;
  collected: boolean;
}

export interface BossRaidState {
  storyFinale?: boolean;
  runId: string;
  bossDef: RaidBossDef;
  arena: BossArenaMap;
  room: RoomDef;
  projection: IsoProjection;
  phase: BossRaidPhase;
  bossPhase: 1 | 2 | 3;
  partyOrder: string[];
  encounter: Encounter;
  aoeCooldownMs: number;
  activeAoes: TelegraphedAoe[];
  drops: BossRaidDrop[];
  showerElapsedMs: number;
  reliquaryPhase: ReliquaryPhase;
  reliquaryElapsedMs: number;
  reliquaryPos: GridPoint;
  rewardClaimed: boolean;
  rngState: number;
  aoeSeq: number;
  progressionSnapshot: Progression;
  vharok?: VharokRaidRuntime;
}

const AOE_COOLDOWN_P1_MS = 7500;
const AOE_COOLDOWN_P2_MS = 5500;
const AOE_WINDUP_MS = 2000;
const AOE_RADIUS = 1.9;
export const RELIQUARY_DROP_MS = 620;
export const RELIQUARY_AUTO_OPEN_MS = 1200;
export const RELIQUARY_CRACK_MS = 420;
export const RELIQUARY_OPEN_MS = 460;

function rand(state: { rngState: number }): number {
  const r = nextRandom(state.rngState);
  state.rngState = r.state;
  return r.value;
}

function buildArenaRoom(arena: BossArenaMap): { room: RoomDef; projection: IsoProjection } {
  const projection: IsoProjection = { originX: arena.size * 32, originY: 0, halfW: 32, halfH: 16 };
  const room: RoomDef = {
    ...CRYPT_ROOM,
    id: `boss-arena-${arena.biome}`,
    bounds: arena.grid.bounds,
    walls: arena.grid.walls,
    projection,
    mining: CRYPT_ROOM.mining,
    world: { width: arena.size * 64, height: arena.size * 32 },
  };
  return { room, projection };
}

function buildRaidEncounter(
  bossDef: RaidBossDef,
  arena: BossArenaMap,
  room: RoomDef,
  partyOrder: readonly string[],
  progression: Progression,
  seed: number,
  storyFinale = false,
): Encounter {
  const troopStats: Record<string, CombatStats> = {};
  const troopWeapons: Record<string, string> = {};
  const troops: TroopSpawn[] = [];
  const slots = arena.troopSlots;

  let wardenPos = cellCenter(slots[0].gx, slots[0].gy);
  const wardenProg = getTroopProgress(progression, ROSTER[0].id);
  let heroStats = deriveStats(
    ROSTER[0],
    wardenProg.attributes,
    progression.equipped.warden,
    progression.customEquipStats, storyFinale ? progression.itemTemper : undefined, { weaponEnchants: progression.weaponEnchants, monsterAlbum: progression.monsterAlbum, monsterCodex: progression.monsterCodex },
    wardenProg.level,
  );

  partyOrder.forEach((rawId, idx) => {
    const baseId = rawId.replace(/-\d+$/, '');
    const def = ROSTER.find((t) => t.id === baseId) ?? ROSTER[0];
    const eq = progression.equipped[baseId];
    const prog = getTroopProgress(progression, baseId);
    const derived = deriveStats(def, prog.attributes, eq, progression.customEquipStats, storyFinale ? progression.itemTemper : undefined, { weaponEnchants: progression.weaponEnchants, monsterAlbum: progression.monsterAlbum, monsterCodex: progression.monsterCodex }, prog.level);
    const slot = slots[idx % slots.length];
    const pos = cellCenter(slot.gx, slot.gy);

    if (eq?.weapon) troopWeapons[baseId] = eq.weapon;
    if (baseId === 'warden') {
      wardenPos = pos;
      heroStats = derived;
    } else {
      troopStats[baseId] = derived;
      troops.push({ id: rawId as TroopSpawn['id'], pos, facing: 'se' });
    }
  });

  const monsterDef = MONSTERS[bossDef.id];
  const bossStats: CombatStats = {
    ...monsterDef.base,
    maxHp: bossDef.maxHp,
    damage: bossDef.damage,
  };
  const bossSpawn: EnemySpawn = {
    id: bossDef.id,
    kind: bossDef.id,
    name: bossDef.name,
    pos: cellCenter(arena.bossSpawn.gx, arena.bossSpawn.gy),
    facing: 'nw',
    stats: bossStats,
    boss: 'mvp',
  };

  const guardWave: EnemySpawn[] = storyFinale ? [{
    id: 'citadel-forgotten-guard',
    kind: 'skeleton',
    name: 'Forgotten Guard',
    pos: bossSpawn.pos,
    facing: 'nw',
    stats: { ...MONSTERS.skeleton.base, maxHp: 420, damage: 40 },
  }] : [];
  const enc = createEncounter(
    {
      id: `boss-raid-${bossDef.id}`,
      label: bossDef.name,
      seed,
      warden: { pos: wardenPos, facing: 'se' },
      troops,
      waves: storyFinale ? [guardWave, [bossSpawn]] : [[bossSpawn]],
    },
    {
      room,
      seed,
      heroStats,
      troopStats: troopStats as EncounterOptions['troopStats'],
      troopWeapons,
      activeParty: [...partyOrder],
      skillLevels: progression.skillLevels,
      requireUnlockedSkills: true,
      equippedActiveSkills: equippedActiveSkillsMap(progression),
      withdrawOnVictory: false,
    },
  );
  return enc;
}

export function createBossRaid(
  bossId: RaidBossId,
  progression: Progression,
  opts: { seed?: number; runId?: string; storyFinale?: boolean } = {},
): BossRaidState {
  const base = getRaidBossDef(bossId);
  const storyFinale = opts.storyFinale === true && bossId === 'hollow-regent';
  const bossDef: RaidBossDef = storyFinale ? {
    ...base,
    name: 'Aldren Veyr',
    title: 'The Extinguished King',
    biome: 'frostveil',
    biomeLabel: 'Hollow Citadel',
    maxHp: 1800,
    damage: 48,
  } : base;
  const seed = (opts.seed ?? seedFromString(`${progression.worldSeed ?? 1337}:${bossId}:${Date.now()}`)) >>> 0;
  const arena = generateBossArena(bossDef.biome, seed);
  const { room, projection } = buildArenaRoom(arena);
  const partyOrder = progression.activeParty.length > 0 ? [...progression.activeParty] : ['warden', 'wizard', 'priest'];
  const encounter = buildRaidEncounter(bossDef, arena, room, partyOrder, progression, seed, storyFinale);
  const runId = opts.runId ?? `boss-raid-${bossId}-${seed}-${Date.now()}`;

  return {
    runId,
    storyFinale,
    bossDef,
    arena,
    room,
    projection,
    phase: 'preparing',
    bossPhase: 1,
    partyOrder,
    encounter,
    aoeCooldownMs: bossId === 'hollow-regent' ? VOID_SINGULARITY.cooldownMs[1]
      : bossId === 'skarr' ? ABSOLUTE_ZERO.cooldownMs[1] : AOE_COOLDOWN_P1_MS,
    activeAoes: [],
    drops: [],
    showerElapsedMs: 0,
    reliquaryPhase: 'drop',
    reliquaryElapsedMs: 0,
    reliquaryPos: cellCenter(arena.bossSpawn.gx, arena.bossSpawn.gy),
    rewardClaimed: false,
    rngState: seed || 1,
    aoeSeq: 0,
    progressionSnapshot: progression,
    ...(bossId === 'abyssal-reaper' ? { vharok: createVharokRuntime() } : {}),
  };
}

/** Swap two party slots during the pre-fight preparation phase and rebuild actor positions. */
export function swapRaidPartySlots(raid: BossRaidState, indexA: number, indexB: number): boolean {
  if (raid.phase !== 'preparing') return false;
  if (indexA < 0 || indexB < 0 || indexA >= raid.partyOrder.length || indexB >= raid.partyOrder.length) return false;
  if (indexA === indexB) return false;
  const next = [...raid.partyOrder];
  [next[indexA], next[indexB]] = [next[indexB], next[indexA]];
  raid.partyOrder = next;
  raid.encounter = buildRaidEncounter(
    raid.bossDef,
    raid.arena,
    raid.room,
    raid.partyOrder,
    raid.progressionSnapshot,
    raid.rngState,
    raid.storyFinale,
  );
  return true;
}

/** Add or remove a troop from the raid squad during preparation (minimum 1 troop). */
export function toggleRaidPartyMember(raid: BossRaidState, troopId: string): boolean {
  if (raid.phase !== 'preparing' || raid.storyFinale) return false;
  const idx = raid.partyOrder.indexOf(troopId);
  if (idx >= 0) {
    if (raid.partyOrder.length <= 1) return false;
    raid.partyOrder = raid.partyOrder.filter((id) => id !== troopId);
  } else {
    if (raid.partyOrder.length >= Math.min(MAX_ACTIVE_PARTY, raid.arena.troopSlots.length)) return false;
    raid.partyOrder = [...raid.partyOrder, troopId];
  }
  raid.encounter = buildRaidEncounter(
    raid.bossDef,
    raid.arena,
    raid.room,
    raid.partyOrder,
    raid.progressionSnapshot,
    raid.rngState,
    raid.storyFinale,
  );
  return true;
}

export function startBossRaidFight(raid: BossRaidState): boolean {
  if (raid.phase !== 'preparing') return false;
  raid.phase = 'fighting';
  return true;
}

function findBossActor(enc: Encounter, bossId: RaidBossId): Combatant | undefined {
  return enc.actors.find((a) => a.team === 'crypt' && (a.id === bossId || a.boss === 'mvp'));
}

function rollBossShowerDrops(raid: BossRaidState, bossPos: GridPoint, dropBonusPct: number): BossRaidDrop[] {
  const drops: BossRaidDrop[] = [];
  const lootCells = raid.arena.lootCells;
  const pickCell = (): GridPoint => {
    if (lootCells.length === 0) return { ...bossPos };
    const idx = Math.floor(rand(raid) * lootCells.length) % lootCells.length;
    const c = lootCells[idx];
    return {
      gx: c.gx + 0.25 + rand(raid) * 0.5,
      gy: c.gy + 0.25 + rand(raid) * 0.5,
    };
  };

  // 1. Guaranteed Grave Marks bundle + 1 crystal drop
  drops.push({
    dropId: `${raid.runId}-drop-0`,
    kind: 'marks',
    itemId: 'grave-mark',
    name: 'Grave Marks',
    rarity: 'uncommon',
    qty: raid.bossDef.marksReward,
    from: { ...bossPos },
    to: pickCell(),
    collected: false,
  });

  const crystalKind = rand(raid) < 0.55 ? 'cyan' : 'purple';
  drops.push({
    dropId: `${raid.runId}-drop-1`,
    kind: crystalKind,
    itemId: crystalKind === 'cyan' ? 'cyan-crystal-sliver' : 'purple-crystal-sliver',
    name: crystalKind === 'cyan' ? 'Cyan Crystal' : 'Purple Crystal',
    rarity: 'rare',
    qty: 2 + Math.floor(rand(raid) * 3),
    from: { ...bossPos },
    to: pickCell(),
    collected: false,
  });

  // 2. Boss material drops from MONSTERS[bossId].drops
  const rolled = rollDropsFromTable(MONSTERS[raid.bossDef.id].drops, raid.rngState, false, dropBonusPct);
  raid.rngState = rolled.rngState;
  for (const r of rolled.drops) {
    if (drops.length >= 9) break;
    drops.push({
      dropId: `${raid.runId}-drop-${drops.length}`,
      kind: 'item',
      itemId: r.itemId,
      name: r.name,
      rarity: r.rarity,
      qty: r.qty,
      from: { ...bossPos },
      to: pickCell(),
      collected: false,
    });
  }

  // 3. Boss-themed equipment roll
  if (raid.bossDef.equipPool.length > 0 && rand(raid) < 0.75) {
    const eqId = raid.bossDef.equipPool[Math.floor(rand(raid) * raid.bossDef.equipPool.length) % raid.bossDef.equipPool.length];
    drops.push({
      dropId: `${raid.runId}-drop-${drops.length}`,
      kind: 'item',
      itemId: eqId,
      name: EQUIPMENT_BY_ID[eqId]?.name ?? eqId.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
      rarity: 'rare',
      qty: 1,
      from: { ...bossPos },
      to: pickCell(),
      collected: false,
    });
  }

  // 3b. All-class Legendary (1%–2%) & Mythic (0.1%–0.3%) bonus rolls
  const raidDropMult = Math.max(0, 1 + dropBonusPct / 100);
  const legRate = Math.min(1, raid.bossDef.legendaryChance * raidDropMult);
  if (legRate > 0 && rand(raid) < legRate) {
    const picked = pickRandomEquipmentByRarity('legendary', raid.rngState);
    raid.rngState = picked.rngState;
    if (picked.item) {
      drops.push({
        dropId: `${raid.runId}-drop-${drops.length}`,
        kind: 'item',
        itemId: picked.item.id,
        name: picked.item.name,
        rarity: 'epic',
        qty: 1,
        from: { ...bossPos },
        to: pickCell(),
        collected: false,
      });
    }
  }
  const mythicRate = Math.min(1, raid.bossDef.mythicChance * raidDropMult);
  if (mythicRate > 0 && rand(raid) < mythicRate) {
    const picked = pickRandomEquipmentByRarity('mythic', raid.rngState);
    raid.rngState = picked.rngState;
    if (picked.item) {
      drops.push({
        dropId: `${raid.runId}-drop-${drops.length}`,
        kind: 'item',
        itemId: picked.item.id,
        name: picked.item.name,
        rarity: 'epic',
        qty: 1,
        from: { ...bossPos },
        to: pickCell(),
        collected: false,
      });
    }
  }

  // 4. Pad up to 6–10 total drops with potions / extra materials so the shower always feels rich
  const targetCount = 6 + Math.floor(rand(raid) * 5); // 6..10
  const bonusPool: Array<{ itemId: string; name: string; rarity: DropRarity }> = [
    { itemId: 'potion-healing-vial', name: 'Healing Vial', rarity: 'common' },
    { itemId: 'potion-fury-elixir', name: 'Fury Elixir', rarity: 'uncommon' },
    { itemId: 'loam-cyan-shard', name: 'Loam-Bound Cyan Shard', rarity: 'rare' },
    { itemId: 'dusk-purple-shard', name: 'Dusk-Dusted Purple Shard', rarity: 'rare' },
  ];
  while (drops.length < targetCount) {
    const pick = bonusPool[Math.floor(rand(raid) * bonusPool.length) % bonusPool.length];
    drops.push({
      dropId: `${raid.runId}-drop-${drops.length}`,
      kind: 'item',
      itemId: pick.itemId,
      name: pick.name,
      rarity: pick.rarity,
      qty: 1,
      from: { ...bossPos },
      to: pickCell(),
      collected: false,
    });
  }

  return drops;
}

export function stepBossRaid(raid: BossRaidState, dt: number = STEP_MS, dropBonusPct = 0): void {
  if (raid.phase === 'preparing' || raid.phase === 'victory' || raid.phase === 'defeat') return;

  if (raid.phase === 'shower') {
    raid.showerElapsedMs += dt;
    raid.reliquaryElapsedMs += dt;
    if (raid.reliquaryPhase === 'drop' && raid.reliquaryElapsedMs >= RELIQUARY_DROP_MS) {
      raid.reliquaryPhase = 'idle';
      raid.reliquaryElapsedMs = 0;
    } else if (raid.reliquaryPhase === 'idle' && raid.reliquaryElapsedMs >= RELIQUARY_AUTO_OPEN_MS) {
      raid.reliquaryPhase = 'crack';
      raid.reliquaryElapsedMs = 0;
    } else if (raid.reliquaryPhase === 'crack' && raid.reliquaryElapsedMs >= RELIQUARY_CRACK_MS) {
      raid.reliquaryPhase = 'open';
      raid.reliquaryElapsedMs = 0;
    } else if (raid.reliquaryPhase === 'open' && raid.reliquaryElapsedMs >= RELIQUARY_OPEN_MS) {
      collectAllBossRaidDrops(raid);
    }
    return;
  }

  // Fighting phase
  const slamSource = raid.activeAoes.length ? findBossActor(raid.encounter, raid.bossDef.id) : undefined;
  stepEncounter(raid.encounter, dt, slamSource ? { source: slamSource, areas: raid.activeAoes } : undefined);

  const boss = findBossActor(raid.encounter, raid.bossDef.id);
  const livingHeroes = raid.encounter.actors.filter((a) => a.team === 'hero' && a.hp > 0);

  // Check defeat
  if (livingHeroes.length === 0 || raid.encounter.winner === 'crypt') {
    raid.activeAoes = [];
    raid.phase = 'defeat';
    return;
  }

  if (raid.storyFinale && raid.encounter.winner === 'hero') {
    raid.activeAoes = [];
    raid.phase = 'victory';
    return;
  }
  // The story guard wave and Aldren's death animation both resolve before victory.
  if (raid.storyFinale && (!boss || boss.hp <= 0)) return;

  // Check boss death -> drop Boss Reliquary!
  if (!boss || boss.hp <= 0 || raid.encounter.winner === 'hero') {
    const bossPos = boss?.pos ?? cellCenter(raid.arena.bossSpawn.gx, raid.arena.bossSpawn.gy);
    raid.activeAoes = [];
    raid.drops = rollBossShowerDrops(raid, bossPos, dropBonusPct);
    raid.showerElapsedMs = 0;
    raid.reliquaryPhase = 'drop';
    raid.reliquaryElapsedMs = 0;
    raid.reliquaryPos = { ...bossPos };
    raid.phase = 'shower';
    return;
  }

  // Vharok — The Abyssal Reaper custom phase transition & 6-skill boss AI
  if (raid.bossDef.id === 'abyssal-reaper' && raid.vharok) {
    const v = raid.vharok;
    const now = raid.encounter.timeMs;
    for (const k of Object.keys(v.skillCooldowns) as VharokSkillId[]) {
      v.skillCooldowns[k] = Math.max(0, v.skillCooldowns[k] - dt);
    }

    // Trigger Abyss Unbound once at <= 50% HP after current committed attack resolves
    if (!v.phaseTransitioned && boss.hp <= Math.ceil(boss.stats.maxHp * 0.5)) {
      v.phaseTransitionPending = true;
    }
    if (v.phaseTransitionPending && !v.phaseTransitioned && !boss.attack) {
      if (startVharokPhaseTransition(raid.encounter, boss)) {
        v.phaseTransitioned = true;
        v.phaseTransitionPending = false;
        raid.bossPhase = 2;
        boss.stats = {
          ...boss.stats,
          damage: Math.round(boss.stats.damage * VHAROK_TUNING.phase2AtkBonusMul),
          magicAttack: Math.round((boss.stats.magicAttack || boss.stats.damage) * VHAROK_TUNING.phase2MatkBonusMul),
        };
        v.phaseTransitionUntilMs = now + VHAROK_TUNING.phaseTransitionDurationMs;
        v.ultimateUnlockedAtMs = v.phaseTransitionUntilMs + VHAROK_TUNING.firstUltimateDelayMs;
        v.nextMajorCastAtMs = v.phaseTransitionUntilMs + VHAROK_TUNING.minMajorCastGapMs;
      }
      return;
    }

    // Do not overlap casts or cast during phase transition / recovery gap
    if (boss.attack || now < v.phaseTransitionUntilMs || now < v.nextMajorCastAtMs) return;

    const sortedByDist = [...livingHeroes].sort(
      (a, b) => Math.hypot(a.pos.gx - boss.pos.gx, a.pos.gy - boss.pos.gy)
        - Math.hypot(b.pos.gx - boss.pos.gx, b.pos.gy - boss.pos.gy),
    );
    const nearest = sortedByDist[0];
    const nearestDist = Math.hypot(nearest.pos.gx - boss.pos.gx, nearest.pos.gy - boss.pos.gy);

    const tryCast = (skillId: VharokSkillId, target: Combatant): boolean => {
      if (v.skillCooldowns[skillId] > 1e-7) return false;
      if (!startVharokSkill(raid.encounter, boss, skillId, target)) return false;
      const spec = VHAROK_SKILLS[skillId];
      v.skillCooldowns[skillId] = spec.cooldownMs;
      v.nextMajorCastAtMs = now + spec.windupMs + spec.recoveryMs + VHAROK_TUNING.minMajorCastGapMs;
      if (skillId === 'earthbreaker') {
        v.lastHardCcExpiresAtMs = Math.max(v.lastHardCcExpiresAtMs, now + spec.windupMs + VHAROK_TUNING.earthbreakerStunMs);
      } else if (skillId === 'chains-of-damnation') {
        v.lastHardCcExpiresAtMs = Math.max(v.lastHardCcExpiresAtMs, now + spec.windupMs + VHAROK_TUNING.chainsRootMs);
      }
      return true;
    };

    // Phase 2 Ultimate: Eclipse of the Damned (respects 5s post-transition delay and 1s post-CC movement gap)
    if (
      raid.bossPhase === 2
      && now >= v.ultimateUnlockedAtMs
      && now + VHAROK_SKILLS['eclipse-of-the-damned'].windupMs >= v.lastHardCcExpiresAtMs + VHAROK_TUNING.ccToUltimateGapMs
    ) {
      if (tryCast('eclipse-of-the-damned', nearest)) return;
    }

    // S1–S5 priority selection based on hero positioning
    const inAnnulus = sortedByDist.find((h) => {
      const d = Math.hypot(h.pos.gx - boss.pos.gx, h.pos.gy - boss.pos.gy);
      return d > 1.05 && d <= 3.1;
    });
    const rangedPick = sortedByDist.length > 1
      ? sortedByDist[1 + (Math.floor(rand(raid) * (sortedByDist.length - 1)) % (sortedByDist.length - 1))]
      : nearest;
    const chainsTarget = Math.hypot(rangedPick.pos.gx - boss.pos.gx, rangedPick.pos.gy - boss.pos.gy) <= VHAROK_TUNING.chainsMaxRange
      ? rangedPick
      : nearestDist <= VHAROK_TUNING.chainsMaxRange ? nearest : undefined;

    if (nearestDist <= 2.2 && tryCast('earthbreaker', nearest)) return;
    if (nearestDist <= 3.1 && tryCast('abyssal-cleave', nearest)) return;
    if (inAnnulus && tryCast('soul-harvest', inAnnulus)) return;
    if (chainsTarget && tryCast('chains-of-damnation', chainsTarget)) return;
    if (tryCast('phantom-reap', rangedPick)) return;
    return;
  }

  // Phase 2 transition at 50% HP
  if (raid.bossPhase === 1 && boss.hp <= Math.ceil(boss.stats.maxHp * (raid.storyFinale ? 0.70 : 0.50))) {
    raid.bossPhase = 2;
    if (raid.bossDef.id === 'hollow-regent') {
      raid.aoeCooldownMs = Math.max(0, raid.aoeCooldownMs
        - (VOID_SINGULARITY.cooldownMs[1] - VOID_SINGULARITY.cooldownMs[2]));
    }
    if (raid.bossDef.id === 'skarr') {
      raid.aoeCooldownMs = Math.max(0, raid.aoeCooldownMs
        - (ABSOLUTE_ZERO.cooldownMs[1] - ABSOLUTE_ZERO.cooldownMs[2]));
    }
    boss.stats = {
      ...boss.stats,
      attackSpeedPct: boss.stats.attackSpeedPct + 20,
      damage: Math.round(boss.stats.damage * 1.15),
    };
  }

  // The restored seals briefly weaken Aldren once the corruption breaks through.
  if (raid.storyFinale && raid.bossPhase === 2 && boss.hp <= Math.ceil(boss.stats.maxHp * 0.30)) {
    raid.bossPhase = 3;
    boss.stats = { ...boss.stats, damage: Math.round(boss.stats.damage * 0.78) };
  }
  // Once the seals reconnect, Aldren can no longer begin a new vortex.
  if (raid.storyFinale && raid.bossPhase === 3) return;

  // Hollow Regent replaces the generic raid slam with its signature cast.
  raid.aoeCooldownMs -= dt;
  if (raid.bossDef.id === 'hollow-regent') {
    if (raid.aoeCooldownMs <= 1e-7 && !raid.encounter.voidSingularity) {
      const first = Math.floor(rand(raid) * livingHeroes.length);
      for (let offset = 0; offset < livingHeroes.length; offset++) {
        const target = livingHeroes[(first + offset) % livingHeroes.length];
        if (startVoidSingularity(raid.encounter, boss, target)) {
          raid.aoeCooldownMs = VOID_SINGULARITY.cooldownMs[raid.bossPhase === 1 ? 1 : 2];
          break;
        }
      }
      raid.aoeCooldownMs = Math.max(0, raid.aoeCooldownMs);
    }
    return;
  }

  if (raid.bossDef.id === 'skarr') {
    if (raid.aoeCooldownMs <= 1e-7) {
      raid.aoeCooldownMs = startAbsoluteZero(raid.encounter, boss) ? ABSOLUTE_ZERO.cooldownMs[raid.bossPhase === 1 ? 1 : 2] : 0;
    }
    return;
  }

  // Telegraphed AoE scheduler
  if (raid.aoeCooldownMs <= 0) {
    raid.aoeCooldownMs = raid.bossPhase === 2 ? AOE_COOLDOWN_P2_MS : AOE_COOLDOWN_P1_MS;
    const target = livingHeroes[Math.floor(rand(raid) * livingHeroes.length) % livingHeroes.length];
    raid.aoeSeq += 1;
    boss.facing = facingFromGridDelta(target.pos.gx - boss.pos.gx, target.pos.gy - boss.pos.gy, boss.facing);
    boss.cooldownMs = Math.max(boss.cooldownMs, AOE_WINDUP_MS);
    const aoe = {
      id: `aoe-${raid.aoeSeq}`,
      center: { ...target.pos },
      radius: AOE_RADIUS,
      remainingMs: AOE_WINDUP_MS,
      totalMs: AOE_WINDUP_MS,
      damage: Math.round(boss.stats.damage * 1.15),
    };
    warnEnemyArea(raid.encounter, boss, 'raid-slam', (point) => inRaidSlam(aoe, point));
    raid.activeAoes.push(aoe);
  }

  // Resolve active telegraphed AoEs
  const remainingAoes: TelegraphedAoe[] = [];
  for (const aoe of raid.activeAoes) {
    aoe.remainingMs -= dt;
    if (aoe.remainingMs > 0) {
      remainingAoes.push(aoe);
      continue;
    }
    for (const hero of livingHeroes) {
      if (!inRaidSlam(aoe, hero.pos)) continue;
      resolveEnemyAreaHit(raid.encounter, boss, hero, 'raid-slam', 0, aoe.damage);
    }
  }
  raid.activeAoes = remainingAoes;
}

export function recordHollowCitadelVictory(p: Progression, raid: BossRaidState): Applied | Rejection {
  if (!raid.storyFinale || raid.phase !== 'victory' || raid.encounter.winner !== 'hero'
    || !canEnterHollowCitadel(p)) return { ok: false, reason: 'not-completed' };
  return recordJournalFlag(p, 'worldOneAldrenDefeated');
}

export function collectBossRaidDrop(raid: BossRaidState, dropId: string): boolean {
  if (raid.phase !== 'shower') return false;
  const drop = raid.drops.find((d) => d.dropId === dropId && !d.collected);
  if (!drop) return false;
  drop.collected = true;
  if (raid.drops.every((d) => d.collected)) {
    raid.phase = 'victory';
  }
  return true;
}

export function collectAllBossRaidDrops(raid: BossRaidState): void {
  for (const d of raid.drops) d.collected = true;
  if (raid.phase === 'shower') {
    raid.phase = 'victory';
  }
}

export function openBossReliquary(raid: BossRaidState): boolean {
  if (raid.phase !== 'shower') return false;
  if (raid.reliquaryPhase === 'drop' || raid.reliquaryPhase === 'idle') {
    raid.reliquaryPhase = 'crack';
    raid.reliquaryElapsedMs = 0;
    return true;
  }
  return false;
}

const RARITY_ORDER: Record<SpoilsRarity, number> = {
  common: 0,
  uncommon: 1,
  rare: 2,
  mythic: 3,
};

function toSpoilsRarity(r: DropRarity): SpoilsRarity {
  if (r === 'epic') return 'mythic';
  if (r === 'rare' || r === 'uncommon' || r === 'common') return r;
  return 'common';
}

function classifyDropCategory(itemId: string, equipPool: readonly string[]): string {
  const eq = EQUIPMENT_BY_ID[itemId];
  if (eq?.rarity === 'mythic') return 'Mythic Gear';
  if (eq?.rarity === 'legendary') return 'Legendary Gear';
  if (equipPool.includes(itemId) || eq) return 'Boss Gear';
  if (itemId.startsWith('potion-')) return 'Consumable';
  if (itemId.includes('shard')) return 'Crystal Shard';
  return 'Boss Material';
}

export function buildBossSpoilsReveal(
  raid: BossRaidState,
  droppedCard?: { id: string; name: string; isNew: boolean } | null,
): BossSpoilsReveal {
  let marks = 0;
  let cyan = 0;
  let purple = 0;

  const grouped = new Map<string, BossSpoilsCard>();
  for (const d of raid.drops) {
    if (d.kind === 'marks') {
      marks += d.qty;
    } else if (d.kind === 'cyan') {
      cyan += d.qty;
    } else if (d.kind === 'purple') {
      purple += d.qty;
    } else {
      const existing = grouped.get(d.itemId);
      if (existing) {
        existing.qty += d.qty;
      } else {
        grouped.set(d.itemId, {
          id: `spoil-${d.itemId}`,
          itemId: d.itemId,
          name: d.name,
          category: classifyDropCategory(d.itemId, raid.bossDef.equipPool),
          qty: d.qty,
          rarity: toSpoilsRarity(d.rarity),
        });
      }
    }
  }

  // Sort headline items: Rare/Mythic/Boss Gear first, keep up to 4 item cards (+1 if Boss Card dropped = 5)
  const itemCards = [...grouped.values()].sort((a, b) => {
    const rd = RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity];
    if (rd !== 0) return rd;
    const aGear = a.category === 'Boss Gear' ? 1 : 0;
    const bGear = b.category === 'Boss Gear' ? 1 : 0;
    return bGear - aGear;
  }).slice(0, 4);

  // Arrange so lower rarities appear on the left and marquee drops build toward the right
  itemCards.reverse();

  const cards: BossSpoilsCard[] = [...itemCards];
  if (droppedCard) {
    cards.push({
      id: `spoil-card-${droppedCard.id}`,
      itemId: droppedCard.id,
      name: `${droppedCard.name} Card`,
      category: 'Boss Card',
      qty: 1,
      rarity: 'mythic',
      isMonsterCard: true,
      monsterCardId: droppedCard.id,
      badge: droppedCard.isNew ? 'NEW' : undefined,
    });
  }

  // Deterministic ~40% visual upgrade fake-out for Rare/Mythic cards (pure theater, odds untouched)
  for (const card of cards) {
    if (card.rarity === 'rare' || card.rarity === 'mythic') {
      const roll = nextRandom(seedFromString(`${raid.runId}:fake:${card.id}`)).value;
      if (roll < 0.42) {
        card.fakeRarity = card.rarity === 'mythic' ? 'uncommon' : 'common';
      }
    }
  }

  let highestRarity: SpoilsRarity = (cyan > 0 || purple > 0) ? 'rare' : 'uncommon';
  for (const card of cards) {
    if (RARITY_ORDER[card.rarity] > RARITY_ORDER[highestRarity]) {
      highestRarity = card.rarity;
    }
  }

  return {
    bounty: { marks, cyan, purple },
    cards,
    highestRarity,
  };
}

export function buildBossRaidReward(raid: BossRaidState): BossRaidReward {
  let marks = 0;
  let cyan = 0;
  let purple = 0;
  const items: Record<string, number> = {};
  for (const d of raid.drops) {
    if (d.kind === 'marks') marks += d.qty;
    else if (d.kind === 'cyan') cyan += d.qty;
    else if (d.kind === 'purple') purple += d.qty;
    else items[d.itemId] = (items[d.itemId] ?? 0) + d.qty;
  }
  return { marks, cyan, purple, items };
}
