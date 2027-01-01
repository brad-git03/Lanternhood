import { boostedCombatXp, type ActiveManuals } from './manuals';
import { applyExpRate, getDevConfig } from './devConfig';
import { rollFieldEquipmentDrops } from './equipmentDrops';
import { applyStageToMapConfig, getFieldStageDef, hasFieldStages, type FieldStage } from './fieldStages';
// Phaser-independent fixed-step simulation for the wild maps (Emberstead Fields, Sunscar Steppe):
// - Spawns the map's configured monsters (maps.config.json) on eligible spawnCells
// - Monsters use local detection (5-6 tiles) and respawn randomly after defeat
// - Active party marches in formation toward the nearest reachable monster and engages within 6 tiles
// - Fallen party members respawn after 20 seconds unless the whole party is defeated
import { clipLengthMs } from './clips';
import {
  createEncounter, livingHeroIds, STEP_MS, stepEncounter,
  type Combatant, type Encounter,
} from './encounter';
import { FIELDS_ENTRANCE, type FieldsMap } from './fields';
import { FormationTrail } from './formation';
import { manualFieldMovement, type FieldControlPreferences } from './fieldControls';
import { fieldParty, updateFieldLeader } from './partySession';
export { configureFieldControls, nextFieldLeader, selectFieldLeader } from './partySession';
import { FormationFollower, marchGoals } from './formationMarch';
import { fitFormationPattern, formationTemplate, isSingleFile, type FormationCell } from './formationPattern';
import { facingFromGridDelta, type GridPoint, type IsoProjection } from './iso';
import { getMapConfig, pickMapMonsterKind, rollBossRespawnMs, rollMapRespawnMs, type MapBossSpawn, type MapConfig } from './maps';
import { CARD_DROP_CHANCE, getMonsterCard, type MonsterCardId } from './monsterCards';
import { effectiveDropRate, monsterDropFactorPct } from './levelDifference';
import { advanceWalker, createWalker, MAP_NAMES, type Walker, type WildMapId } from './overworld';
import { findPath8, smoothPath, walkSegmentClear } from './pathing';
import { MONSTERS, rollMonsterDrops, type MonsterKind, type RolledDrop } from './monsters';
import { equippedActiveSkillsMap, getTroopProgress, type Progression } from './progression';
import { nextRandom } from './rng';
import { cellCenter, cellKey, cellOf, CRYPT_ROOM, type Cell, type RoomDef } from './room';
import { deriveStats, ROSTER, WARDEN_TROOP } from './troops';

/** Emberstead Fields' defaults; each deployment reads its own map's config (fe.config). */
const FIELDS_MAP_CONFIG = getMapConfig('fields');

export const FIELDS_STEP_MS = STEP_MS;
export const FIELDS_HERO_AGGRO_RANGE = FIELDS_MAP_CONFIG.heroAggroRange;
export const FIELDS_HERO_RESPAWN_MS = FIELDS_MAP_CONFIG.heroRespawnMs;
export const FIELDS_MONSTER_COUNT = FIELDS_MAP_CONFIG.maxMonsters;
export const FIELDS_MONSTER_KINDS: readonly MonsterKind[] = FIELDS_MAP_CONFIG.monsters.map((m) => m.kind);

export interface FieldDropEvent {
  monsterId: string;
  monsterKind: MonsterKind;
  pos: GridPoint;
  drops: RolledDrop[];
  card?: MonsterCardId;
}

export interface FieldXpPopupEvent {
  monsterId: string;
  pos: GridPoint;
  xp: number;
  isBoss: boolean;
}

export interface FieldsEncounter {
  controlPreferences?: FieldControlPreferences;
  /** Which wild map this deployment runs on. */
  mapId: WildMapId;
  /** Optional stage 01–05 preset active on this wild map (null = raw map config). */
  stage: FieldStage | null;
  storyLair?: StoryBossLair;
  storyTrail: boolean;
  storyField?: FieldsMap['storyField'];
  /** That map's monster roster, counts and respawn timers. */
  config: MapConfig;
  entrance: Cell;
  encounter: Encounter;
  projection: IsoProjection;
  walkable: Set<string>;
  spawnCells: Cell[];
  /** Remaining respawn time in ms for fallen heroes, keyed by actor ID. */
  heroRespawns: Record<string, number>;
  /** True once all deployed party members have fallen. */
  defeated: boolean;
  /** Pending monster respawns (countdown in ms). */
  pendingMonsterRespawns: number[];
  /** Pending boss respawns with their own timers. */
  pendingBossRespawns: Array<{ boss: MapBossSpawn; remainingMs: number }>;
  /** Active boss actor IDs mapped to their boss spawn config. */
  bossConfigs: Map<string, MapBossSpawn>;
  /** Actor IDs removed after death so the view can clean up their sprites. */
  removedActorIds: string[];
  /** Item drops rolled on monster defeat, drained by the view/store. */
  pendingDrops: FieldDropEvent[];
  /** Combat XP earned on monster defeat (per living troop), drained by the view/store. */
  pendingXp: number;
  /** Per-troop combat XP earned on monster defeat (only living heroes at kill time), drained by the view/store. */
  pendingXpByTroop: Record<string, number>;
  /** World-space XP popup events emitted on monster defeat, drained by the view. */
  pendingXpPopups: FieldXpPopupEvent[];
  /** Number of monsters defeated since last drain (used for Field Stage hunt progress). */
  pendingKills: number;
  /** Per-monster-kind kills since last drain (used for Bestiary tracking). */
  pendingMonsterKills: Partial<Record<MonsterKind, number>>;
  /** Boss names defeated this tick, drained by the view to show MVP popups. */
  pendingBossDefeats: string[];
  /** Monster IDs whose drops have already been rolled on death. */
  lootedMonsterIds: Set<string>;
  roamPauseMs: number;
  formationPattern: FormationCell[];
  march: { leaderId: string; trail: FormationTrail; walker: Walker; followers: Map<string, FormationFollower> } | null;
  rejoinRoutes: Map<string, { goal: string; route: GridPoint[] | null }>;
  /** Per-monster idle patrol state. */
  monsterRoam: Record<string, { target: GridPoint | null; pauseMs: number }>;
  nextMonsterSeq: number;
  rngState: number;
  cardRngState: number;
  cardLoadout: string;
}

function rand(fe: { rngState: number }): number {
  const r = nextRandom(fe.rngState);
  fe.rngState = r.state;
  return r.value;
}

function cardLoadout(p: Progression): string {
  const { unlocked, sockets } = p.monsterAlbum;
  const codexXp = p.monsterCodex?.xp ?? 0;
  if (!unlocked.length && codexXp === 0) return '';
  const gear = Object.entries(sockets).map(([troop, slots]) => [
    troop, Object.keys(slots).map((slot) => p.equipped[troop]?.[slot as keyof typeof slots] ?? null),
  ]);
  return JSON.stringify([unlocked, sockets, gear, codexXp]);
}

export function syncFieldCardLoadout(fe: FieldsEncounter, p: Progression): void {
  const loadout = cardLoadout(p);
  if (loadout === fe.cardLoadout) return;
  fe.cardLoadout = loadout;
  for (const actor of fe.encounter.actors) {
    if (actor.team !== 'hero') continue;
    const troop = ROSTER.find((entry) => entry.id === actor.id);
    if (!troop) continue;
    const prog = getTroopProgress(p, troop.id);
    actor.stats = {
      ...deriveStats(troop, prog.attributes, p.equipped[troop.id], p.customEquipStats, p.itemTemper, p, prog.level),
      aggroRange: fe.config.heroAggroRange,
    };
    actor.hp = Math.min(actor.hp, actor.stats.maxHp);
    actor.mp = Math.min(actor.mp, actor.stats.maxMp ?? 0);
  }
}

function buildFieldsRoom(map: FieldsMap): {
  room: RoomDef;
  walkable: Set<string>;
  projection: IsoProjection;
} {
  const projection: IsoProjection = { originX: map.size * 32, originY: 0, halfW: 32, halfH: 16 };
  const wallSet = new Set(map.grid.walls.map(cellKey));
  const walkable = new Set<string>();
  const walls: Cell[] = [];
  for (const tile of map.tiles) {
    const key = cellKey(tile);
    if (!wallSet.has(key) && !map.props.has(key)) walkable.add(key);
    else walls.push({ gx: tile.gx, gy: tile.gy });
  }
  const room: RoomDef = {
    ...CRYPT_ROOM,
    projection,
    bounds: { minGx: 0, minGy: 0, maxGx: map.size - 1, maxGy: map.size - 1 },
    walls,
  };
  return { room, walkable, projection };
}

interface StoryBossLair {
  chapter: number;
  boss: MonsterKind;
  hp: number;
  damage: number;
}

const STORY_BOSS_LAIRS: Partial<Record<WildMapId, StoryBossLair>> = {
  forest: { chapter: 2, boss: 'vaelthorn', hp: 5450, damage: 79 },
  steppe: { chapter: 3, boss: 'kharok', hp: 12540, damage: 125 },
  mirewood: { chapter: 4, boss: 'mycelion', hp: 25450, damage: 250 },
  frostveil: { chapter: 5, boss: 'skarr', hp: 54005, damage: 324 },
};

// Mirewood's repeatable elites use endgame HP pools. Use chapter-appropriate HP
// while the player is advancing the story, including the lair's regular spawns.
const MIREWOOD_STORY_HP: Partial<Record<MonsterKind, number>> = {
  'sporeling-dasher': 55,
  'blightcap-brute': 140,
  'gloomspore-puffball': 65,
};

export const STAGE_LEVEL_BONUS: Readonly<Record<FieldStage, number>> = { 1: 0, 2: 0, 3: 1, 4: 1, 5: 2 };

/** Return the [min, max] regular monster level for a wild map stage. */
export function fieldStageMonsterLevelRange(mapId: WildMapId, stage: FieldStage): { min: number; max: number } | null {
  const cfg = applyStageToMapConfig(getMapConfig(mapId), stage);
  if (cfg.monsters.length === 0) return null;
  const bonus = STAGE_LEVEL_BONUS[stage];
  let min = Infinity;
  let max = -Infinity;
  for (const m of cfg.monsters) {
    const lvl = (MONSTERS[m.kind]?.level ?? 1) + bonus;
    if (lvl < min) min = lvl;
    if (lvl > max) max = lvl;
  }
  return { min, max };
}

function makeFieldMonster(
  id: string,
  kind: MonsterKind,
  pos: GridPoint,
  facing: Combatant['facing'],
  boss: Combatant['boss'] = null,
  stage: FieldStage | null = null,
  mapId: WildMapId = 'fields',
  storyLair?: StoryBossLair,
  storyTrail = false,
): Combatant {
  const def = MONSTERS[kind];
  const monsterLevel = boss
    ? def.level
    : def.level + (stage ? STAGE_LEVEL_BONUS[stage] : 0);
  const scale = stage ? getFieldStageDef(stage) : null;
  // The first story clear uses the expected chapter party size. Later deployments use the farming preset.
  const hpScale = storyLair ? 1.4 : scale && scale.hpScale * (storyTrail ? 0.90 : 1);
  const atkScale = storyLair ? 1.15 : scale && scale.atkScale * (storyTrail ? 0.80 : 1);
  const tuned = storyLair?.boss === kind ? storyLair : undefined;
  const baseHp = mapId === 'mirewood' && (storyTrail || storyLair)
    ? MIREWOOD_STORY_HP[kind] ?? def.base.maxHp
    : def.base.maxHp;
  const stats = hpScale != null && atkScale != null
    ? {
      ...def.base,
      maxHp: tuned?.hp ?? Math.max(4, Math.round(baseHp * hpScale)),
      damage: tuned?.damage ?? Math.max(1, Math.round(def.base.damage * atkScale)),
      magicAttack: def.base.magicAttack
        ? Math.max(1, Math.round(def.base.magicAttack * atkScale))
        : def.base.magicAttack,
    }
    : { ...def.base };
  return {
    id,
    name: def.name,
    team: 'crypt',
    monster: kind,
    awaitingProvocation: getMapConfig(mapId).monsters.some((spawn) => spawn.kind === kind && spawn.retaliateOnly),
    monsterLevel,
    anim: def.anim,
    stats,
    hp: stats.maxHp,
    mp: stats.maxMp ?? 0,
    pos: { ...pos },
    facing,
    state: 'idle',
    stateMs: 0,
    walkMs: 0,
    cooldownMs: 0,
    lastAttackActivationMs: null,
    attack: null,
    attacksStarted: 0,
    exitPath: null,
    caster: null,
    bard: false,
    merchant: false,
    rogue: false,
    boss: boss ?? (def.isBoss ? 'field' : null),
    shield: null,
    guard: null,
    songBuff: null,
    evasion: null,
    appraiseMark: null,
    skillPower: {},
  };
}

function pickSpawnCell(
  spawnCells: Cell[],
  rngBox: { rngState: number },
  avoidPos: GridPoint,
  minDist: number,
  fallback: Cell,
): Cell {
  const far = spawnCells.filter((c) => Math.hypot(c.gx + 0.5 - avoidPos.gx, c.gy + 0.5 - avoidPos.gy) >= minDist);
  const pool = far.length > 0 ? far : spawnCells;
  return pool[Math.floor(rand(rngBox) * pool.length)] ?? fallback;
}

export function createFieldsEncounter(
  p: Progression,
  map: FieldsMap,
  seed: number,
  cardSeed = seed,
  stage: FieldStage | null = null,
): FieldsEncounter {
  const { room, walkable, projection } = buildFieldsRoom(map);
  const effectiveStage = hasFieldStages(map.id) ? stage : null;
  const baseConfig = getMapConfig(map.id);
  const preset = effectiveStage ? applyStageToMapConfig(baseConfig, effectiveStage) : baseConfig;
  const lair = STORY_BOSS_LAIRS[map.id];
  const firstStoryClear = lair?.chapter === p.journalChapter && effectiveStage !== null
    && (p.fieldStagesCleared[map.id] ?? 0) < effectiveStage;
  const storyLair = firstStoryClear && effectiveStage === 5 ? lair : undefined;
  const storyTrail = firstStoryClear && !storyLair && (map.id === 'mirewood' || map.id === 'frostveil');
  const cap = storyLair ? 8 : storyTrail ? 12 : firstStoryClear && map.id === 'forest' ? 14 : preset.maxMonsters;
  const config = preset.maxMonsters > cap ? { ...preset, maxMonsters: cap } : preset;
  const forestStory = firstStoryClear ? map.storyField : undefined;
  const entrance = (storyLair ? forestStory?.lairTrailhead : undefined) ?? map.entrance ?? FIELDS_ENTRANCE;
  const nearby = storyLair || storyTrail ? [...map.spawnCells].sort((a, b) =>
    Math.hypot(a.gx - entrance.gx, a.gy - entrance.gy)
    - Math.hypot(b.gx - entrance.gx, b.gy - entrance.gy)) : map.spawnCells;
  const eq = p.equipped;
  const cs = p.customEquipStats;
  const tp = p.itemTemper;
  const wardenProg = getTroopProgress(p, 'warden');
  const heroStats = deriveStats(WARDEN_TROOP, wardenProg.attributes, eq.warden, cs, tp, p, wardenProg.level);
  const troopStats = Object.fromEntries(ROSTER.map((troop) => {
    const prog = getTroopProgress(p, troop.id);
    return [troop.id, deriveStats(troop, prog.attributes, eq[troop.id], cs, tp, p, prog.level)];
  }));
  const troopWeapons = Object.fromEntries(
    Object.entries(eq).map(([id, slots]) => [id, slots.weapon]).filter((pair): pair is [string, string] => Boolean(pair[1])),
  );
  const entranceCenter = cellCenter(entrance.gx, entrance.gy);
  const encounter = createEncounter(
    {
      id: `${map.id}-roam`,
      label: MAP_NAMES[map.id],
      warden: { pos: entranceCenter, facing: 'se' },
      waves: [],
    },
    {
      seed,
      room,
      activeParty: p.activeParty,
      heroStats,
      troopStats,
      troopWeapons,
      skillLevels: p.skillLevels,
      requireUnlockedSkills: true,
      equippedActiveSkills: equippedActiveSkillsMap(p),
      skillMode: 'auto',
    },
  );
  encounter.fieldTargets = new Map();

  const leader = encounter.actors[0];
  const atEntrance = encounter.actors.find((actor) => cellKey(cellOf(actor.pos)) === cellKey(entrance));
  if (atEntrance) atEntrance.pos = leader.pos;
  leader.pos = entranceCenter;

  // Give heroes local detection range (6 tiles) instead of global aggro.
  for (const actor of encounter.actors) {
    if (actor.team === 'hero') {
      actor.stats = { ...actor.stats, aggroRange: config.heroAggroRange };
    }
  }

  const storyPatrol = storyLair && forestStory
    ? map.spawnCells.filter((cell) => Math.abs(cell.gx - entrance.gx) >= 11)
    : effectiveStage === 1 ? forestStory?.earlySpawns : forestStory?.sanctuarySpawns;
  const spawnCells = storyPatrol?.length ? storyPatrol : storyTrail ? nearby.slice(0, 48) : map.spawnCells;
  const fe: FieldsEncounter = {
    mapId: map.id,
    stage: effectiveStage,
    storyLair,
    storyTrail,
    storyField: forestStory,
    config,
    entrance,
    encounter,
    projection,
    walkable,
    spawnCells: spawnCells.length ? spawnCells : [entrance],
    heroRespawns: {},
    defeated: false,
    pendingMonsterRespawns: [],
    pendingBossRespawns: [],
    bossConfigs: new Map(),
    removedActorIds: [],
    pendingDrops: [],
    pendingXp: 0,
    pendingXpByTroop: {},
    pendingXpPopups: [],
    pendingKills: 0,
    pendingMonsterKills: {},
    pendingBossDefeats: [],
    lootedMonsterIds: new Set(),
    roamPauseMs: 400,
    march: null,
    formationPattern: fitFormationPattern(p.formationPattern, p.activeParty.length - 1),
    rejoinRoutes: new Map(),
    monsterRoam: {},
    nextMonsterSeq: 1,
    rngState: (seed ^ 0x9e3779b9) >>> 0 || 1,
    cardRngState: (cardSeed ^ 0x85ebca6b) >>> 0 || 1,
    cardLoadout: cardLoadout(p),
  };

  const facings: Combatant['facing'][] = ['se', 'sw', 'nw', 'ne'];
  const minSpawnDist = map.id === 'tutorial' ? 4 : 8;
  for (let i = 0; i < config.maxMonsters; i++) {
    const kind = fe.storyField && effectiveStage === 1 && i === 0
      ? 'briarstalker' : pickMapMonsterKind(config, rand(fe));
    if (!kind) break;
    const cell = pickSpawnCell(fe.spawnCells, fe, entranceCenter, minSpawnDist, entrance);
    const facing = facings[Math.floor(rand(fe) * facings.length)];
    const id = `field-${kind}-${fe.nextMonsterSeq++}`;
    encounter.actors.push(makeFieldMonster(id, kind, cellCenter(cell.gx, cell.gy), facing, null, effectiveStage, map.id, storyLair, storyTrail));
  }

  for (const boss of config.bosses) {
    for (let i = 0; i < boss.count; i++) {
      const pool = storyLair ? nearby.slice(0, 5) : fe.spawnCells;
      const cell = storyLair && fe.storyField ? fe.storyField.bossSpawn
        : pickSpawnCell(pool, fe, entranceCenter, 12, entrance);
      const facing = facings[Math.floor(rand(fe) * facings.length)];
      const id = `field-boss-${boss.kind}-${fe.nextMonsterSeq++}`;
      fe.bossConfigs.set(id, boss);
      encounter.actors.push(makeFieldMonster(id, boss.kind, cellCenter(cell.gx, cell.gy), facing, 'field', effectiveStage, map.id, storyLair));
    }
  }

  return fe;
}

function nearestWalkableNear(fe: FieldsEncounter, target: GridPoint): GridPoint {
  const c = cellOf(target);
  if (fe.walkable.has(cellKey(c))) return cellCenter(c.gx, c.gy);
  for (let r = 1; r <= 4; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const cand = { gx: c.gx + dx, gy: c.gy + dy };
        if (fe.walkable.has(cellKey(cand))) return cellCenter(cand.gx, cand.gy);
      }
    }
  }
  return cellCenter(fe.entrance.gx, fe.entrance.gy);
}

function partyCentroid(heroes: Combatant[], entrance: Cell): GridPoint {
  if (heroes.length === 0) return cellCenter(entrance.gx, entrance.gy);
  let sx = 0;
  let sy = 0;
  for (const h of heroes) {
    sx += h.pos.gx;
    sy += h.pos.gy;
  }
  return { gx: sx / heroes.length, gy: sy / heroes.length };
}

function smoothFieldRoute(fe: FieldsEncounter, from: GridPoint, route: GridPoint[] | null): GridPoint[] | null {
  if (!route) return null;
  if (route.length === 0) return [];
  const walkable = (cell: Cell) => fe.walkable.has(cellKey(cell));
  const candidates = walkSegmentClear(from, route[0], walkable)
    ? route
    : [cellCenter(cellOf(from).gx, cellOf(from).gy), ...route];
  return smoothPath(from, candidates, walkable);
}

function planMarchRoute(fe: FieldsEncounter, center: GridPoint): { route: GridPoint[]; seeking: boolean } {
  const start = cellOf(center);
  if (fe.storyLair && fe.storyField) {
    const boss = fe.encounter.actors.find((actor) => fe.bossConfigs.has(actor.id) && actor.hp > 0);
    if (boss) {
      const approach = cellCenter(fe.storyField.bossApproach.gx, fe.storyField.bossApproach.gy);
      const goal = Math.hypot(approach.gx - center.gx, approach.gy - center.gy) <= 4 ? boss.pos : approach;
      const route = smoothFieldRoute(fe, center, findPath8(fe.encounter.room, start, cellOf(goal)));
      if (route?.length) return { route, seeking: true };
    }
  }

  // Whole-map nearest reachable living enemy (regular or field boss, equal priority).
  const enemyCells = new Set<string>();
  for (const actor of fe.encounter.actors) {
    if (actor.team === 'crypt' && actor.hp > 0 && actor.state !== 'dead' && !actor.awaitingProvocation) {
      enemyCells.add(cellKey(cellOf(actor.pos)));
    }
  }
  if (enemyCells.size > 0) {
    const startKey = cellKey(start);
    const route = smoothFieldRoute(
      fe,
      center,
      findPath8(
        fe.encounter.room,
        start,
        (cell) => {
          const key = cellKey(cell);
          return key !== startKey && enemyCells.has(key);
        },
      ),
    );
    if (route?.length) return { route, seeking: true };
  }

  // Fallback to random roam when no reachable living monster exists on the map.
  const target = pickRoamTarget(fe, center);
  const route = smoothFieldRoute(fe, center, findPath8(fe.encounter.room, start, cellOf(target)))
    ?? smoothFieldRoute(
      fe,
      center,
      findPath8(fe.encounter.room, start, (cell) => Math.hypot(cell.gx - start.gx, cell.gy - start.gy) >= 5),
    )
    ?? [];
  return { route, seeking: false };
}

function pickRoamTarget(fe: FieldsEncounter, center: GridPoint): GridPoint {
  if (fe.storyLair && fe.storyField) {
    const boss = fe.encounter.actors.find((actor) => fe.bossConfigs.has(actor.id) && actor.hp > 0);
    if (boss) {
      const approach = cellCenter(fe.storyField.bossApproach.gx, fe.storyField.bossApproach.gy);
      return Math.hypot(approach.gx - center.gx, approach.gy - center.gy) <= 4 ? boss.pos : approach;
    }
  }
  const nearby = fe.spawnCells.filter((c) => {
    const d = Math.hypot(c.gx + 0.5 - center.gx, c.gy + 0.5 - center.gy);
    return d >= 5 && d <= 15;
  });
  const pool = nearby.length > 0 ? nearby : fe.spawnCells;
  const chosen = pool[Math.floor(rand(fe) * pool.length)] ?? fe.entrance;
  return cellCenter(chosen.gx, chosen.gy);
}

function pickMonsterRoamTarget(fe: FieldsEncounter, actor: Combatant): GridPoint {
  const origin = actor.pos;
  const glade = fe.storyLair && fe.bossConfigs.has(actor.id) ? fe.storyField?.lairSpawns : undefined;
  const spawnCells = glade?.length ? glade : fe.spawnCells;
  const nearby = spawnCells.filter((c) => {
    const d = Math.hypot(c.gx + 0.5 - origin.gx, c.gy + 0.5 - origin.gy);
    return d >= 2.5 && d <= 6.5;
  });
  const pool = nearby.length > 0 ? nearby : spawnCells;
  const chosen = pool[Math.floor(rand(fe) * pool.length)] ?? cellOf(origin);
  return cellCenter(chosen.gx, chosen.gy);
}

function stepActorRoamStep(
  actor: Combatant,
  goal: GridPoint,
  speed: number,
  stepMs: number,
  walkable: Set<string>,
  stopRadius = 0.28,
): boolean {
  const dx = goal.gx - actor.pos.gx;
  const dy = goal.gy - actor.pos.gy;
  const dist = Math.hypot(dx, dy);
  if (dist <= stopRadius) return false;

  const step = Math.min(dist, speed * (stepMs / 1000));
  if (step <= 0) return false;
  const nx = actor.pos.gx + (dx / dist) * step;
  const ny = actor.pos.gy + (dy / dist) * step;
  const from = actor.pos;
  const floor = (cell: Cell) => walkable.has(cellKey(cell));
  const canMove = (gx: number, gy: number) =>
    walkSegmentClear(from, { gx, gy }, floor, actor.anim.footprintTiles);
  if (canMove(nx, ny)) {
    actor.pos = { gx: nx, gy: ny };
  } else if (nx !== from.gx && canMove(nx, from.gy)) {
    actor.pos = { gx: nx, gy: from.gy };
  } else if (ny !== from.gy && canMove(from.gx, ny)) {
    actor.pos = { gx: from.gx, gy: ny };
  } else {
    return false;
  }

  actor.facing = facingFromGridDelta(actor.pos.gx - from.gx, actor.pos.gy - from.gy, actor.facing);
  actor.state = 'walk';
  actor.stateMs += stepMs;
  actor.walkMs += stepMs;
  return true;
}

function rejoinParty(fe: FieldsEncounter, hero: Combatant, goal: GridPoint, speed: number, stepMs: number): void {
  const target = cellKey(cellOf(goal));
  let rejoin = fe.rejoinRoutes.get(hero.id);
  if (rejoin?.goal !== target) {
    const walkable = (cell: Cell) => fe.walkable.has(cellKey(cell));
    const route = walkSegmentClear(hero.pos, goal, walkable)
      ? [goal]
      : smoothFieldRoute(fe, hero.pos, findPath8(fe.encounter.room, cellOf(hero.pos), cellOf(goal), undefined, 768));
    rejoin = { goal: target, route };
    fe.rejoinRoutes.set(hero.id, rejoin);
  }
  if (!rejoin.route) return;
  const next = rejoin.route[0] ?? goal;
  if (!walkSegmentClear(hero.pos, next, (cell) => fe.walkable.has(cellKey(cell)))) {
    fe.rejoinRoutes.delete(hero.id);
    return;
  }
  stepActorRoamStep(hero, next, speed, stepMs, fe.walkable, 1e-8);
  if (rejoin.route[0] && Math.hypot(next.gx - hero.pos.gx, next.gy - hero.pos.gy) <= 1e-8) rejoin.route.shift();
}

function centerRouteStart(fe: FieldsEncounter, from: GridPoint, route: GridPoint[] | null): void {
  if (!route?.[0] || walkSegmentClear(from, route[0], (cell) => fe.walkable.has(cellKey(cell)))) return;
  const { gx, gy } = cellOf(from);
  route.unshift(cellCenter(gx, gy));
}

function canMarch(fe: FieldsEncounter, hero: Combatant): boolean {
  const now = fe.encounter.timeMs;
  return hero.state === 'idle' && !hero.archerRetreat && !hero.emergencyRetreat
    && (hero.stunUntilMs ?? 0) <= now && (hero.freezeUntilMs ?? 0) <= now && (hero.rootUntilMs ?? 0) <= now;
}

export function stepFieldsEncounter(fe: FieldsEncounter, stepMs = FIELDS_STEP_MS, manuals: ActiveManuals = {}): void {
  const enc = fe.encounter;
  if (enc.fieldControl) updateFieldLeader(fe, fieldParty(fe));
  stepEncounter(enc, stepMs);

  // 1) Track fallen heroes and respawn them after 20 seconds, or mark defeat on full wipe.
  const allHeroes = fieldParty(fe);
  updateFieldLeader(fe, allHeroes);
  const livingHeroes = allHeroes.filter((a) => a.hp > 0 && a.state !== 'dead');
  if (allHeroes.length > 0 && livingHeroes.length === 0) {
    fe.defeated = true;
    fe.heroRespawns = {};
  } else {
    for (const a of allHeroes) {
      if (a.hp <= 0 && a.state === 'dead') {
        if (fe.heroRespawns[a.id] === undefined) {
          fe.heroRespawns[a.id] = fe.config.heroRespawnMs;
        } else {
          fe.heroRespawns[a.id] -= stepMs;
          if (fe.heroRespawns[a.id] <= 0) {
            delete fe.heroRespawns[a.id];
            const anchor = livingHeroes[0].pos;
            const spawn = nearestWalkableNear(fe, anchor);
            a.hp = a.stats.maxHp;
            a.pos = { ...spawn };
            a.state = 'idle';
            a.stateMs = 0;
            a.cardCombat = undefined;
            a.cooldownMs = 0;
            a.attack = null;
            a.shield = null;
            a.guard = null;
            a.songBuff = null;
            a.evasion = null;
          }
        }
      } else if (fe.heroRespawns[a.id] !== undefined) {
        delete fe.heroRespawns[a.id];
      }
    }
  }

  // 2) Roll drops as soon as a monster dies, and clean up corpse after death clip + brief linger.
  for (let i = enc.actors.length - 1; i >= 0; i--) {
    const a = enc.actors[i];
    if (a.team !== 'crypt' || a.state !== 'dead') continue;
    if (a.monster && !fe.lootedMonsterIds.has(a.id)) {
      fe.lootedMonsterIds.add(a.id);
      const isBoss = fe.bossConfigs.has(a.id) || a.boss !== null;
      const devCfg = getDevConfig();
      const scale = fe.stage ? getFieldStageDef(fe.stage) : null;
      const rawXp = Math.round(MONSTERS[a.monster].exp * (scale?.xpScale ?? 1));
      const killXp = applyExpRate(boostedCombatXp(rawXp, manuals.exp?.tier), devCfg);
      const eligibleHeroes = livingHeroIds(enc);
      if (eligibleHeroes.length > 0 && killXp > 0) {
        fe.pendingXp += killXp;
        for (const heroId of eligibleHeroes) {
          fe.pendingXpByTroop[heroId] = (fe.pendingXpByTroop[heroId] ?? 0) + killXp;
        }
        fe.pendingXpPopups.push({
          monsterId: a.id,
          pos: { ...a.pos },
          xp: killXp,
          isBoss,
        });
      }
      fe.pendingKills += 1;
      fe.pendingMonsterKills[a.monster] = (fe.pendingMonsterKills[a.monster] ?? 0) + 1;
      if (isBoss) {
        fe.pendingBossDefeats.push(a.name);
      }
      const serverMult = (scale?.dropRateScale ?? 1) * devCfg.dropRate;
      const manualBonusPct = manuals.drop?.tier ?? 0;
      const manualMult = 1 + manualBonusPct / 100;
      const dropFactorPct = isBoss ? 100 : monsterDropFactorPct(enc, a);
      const rolled = rollMonsterDrops(a.monster, fe.rngState, manualBonusPct, serverMult, dropFactorPct);
      fe.rngState = rolled.rngState;
      const equipDropClass = MONSTERS[a.monster]?.equipDropClass;
      const equipRolled = rollFieldEquipmentDrops(
        fe.mapId, fe.stage, isBoss, serverMult, fe.rngState, dropFactorPct, manualMult, equipDropClass,
      );
      fe.rngState = equipRolled.rngState;
      const allDrops = equipRolled.drops.length > 0 ? [...rolled.drops, ...equipRolled.drops] : rolled.drops;
      const cardDef = getMonsterCard(a.monster);
      let card: MonsterCardId | undefined;
      if (cardDef?.zone === fe.mapId && (cardDef.rarity === 'legendary') === fe.bossConfigs.has(a.id)) {
        const roll = nextRandom(fe.cardRngState);
        fe.cardRngState = roll.state;
        const cardRate = effectiveDropRate(CARD_DROP_CHANCE[cardDef.rarity], serverMult, dropFactorPct, manualMult);
        if (roll.value < cardRate) card = a.monster as MonsterCardId;
      }
      if (allDrops.length > 0 || card) {
        fe.pendingDrops.push({
          monsterId: a.id,
          monsterKind: a.monster,
          pos: { ...a.pos },
          drops: allDrops,
          ...(card ? { card } : {}),
        });
      }
    }
    const deathMs = clipLengthMs(a.anim.clips.death);
    if (a.stateMs >= deathMs + 1200) {
      enc.actors.splice(i, 1);
      delete fe.monsterRoam[a.id];
      fe.lootedMonsterIds.delete(a.id);
      fe.removedActorIds.push(a.id);
      const bossCfg = fe.bossConfigs.get(a.id);
      if (bossCfg) {
        fe.bossConfigs.delete(a.id);
        if (!fe.storyLair) fe.pendingBossRespawns.push({ boss: bossCfg, remainingMs: rollBossRespawnMs(bossCfg, rand(fe)) });
      } else {
        fe.pendingMonsterRespawns.push(rollMapRespawnMs(fe.config, rand(fe)));
      }
    }
  }

  // 3) Spawn new random monsters and bosses when their respawn timers finish.
  const currentLivingHeroes = enc.actors.filter((a) => !a.summon && a.team === 'hero' && a.hp > 0 && a.state !== 'dead');
  const center = partyCentroid(currentLivingHeroes, fe.entrance);
  const facings: Combatant['facing'][] = ['se', 'sw', 'nw', 'ne'];
  for (let i = fe.pendingMonsterRespawns.length - 1; i >= 0; i--) {
    fe.pendingMonsterRespawns[i] -= stepMs;
    if (fe.pendingMonsterRespawns[i] <= 0) {
      fe.pendingMonsterRespawns.splice(i, 1);
      const kind = pickMapMonsterKind(fe.config, rand(fe));
      if (!kind) continue;
      const cell = pickSpawnCell(fe.spawnCells, fe, center, 8, fe.entrance);
      const facing = facings[Math.floor(rand(fe) * facings.length)];
      const id = `field-${kind}-${fe.nextMonsterSeq++}`;
      enc.actors.push(makeFieldMonster(id, kind, cellCenter(cell.gx, cell.gy), facing, null, fe.stage, fe.mapId, fe.storyLair, fe.storyTrail));
    }
  }
  for (let i = fe.pendingBossRespawns.length - 1; i >= 0; i--) {
    fe.pendingBossRespawns[i].remainingMs -= stepMs;
    if (fe.pendingBossRespawns[i].remainingMs <= 0) {
      const { boss } = fe.pendingBossRespawns.splice(i, 1)[0];
      const cell = pickSpawnCell(fe.spawnCells, fe, center, 10, fe.entrance);
      const facing = facings[Math.floor(rand(fe) * facings.length)];
      const id = `field-boss-${boss.kind}-${fe.nextMonsterSeq++}`;
      fe.bossConfigs.set(id, boss);
      enc.actors.push(makeFieldMonster(id, boss.kind, cellCenter(cell.gx, cell.gy), facing, 'field', fe.stage, fe.mapId));
    }
  }

  // 4) Monster idle roaming (for monsters not currently engaged in combat).
  for (const m of enc.actors) {
    if (m.team !== 'crypt' || m.hp <= 0 || !canMarch(fe, m) || enc.fieldTargets?.has(m)) continue;
    let roam = fe.monsterRoam[m.id];
    if (!roam) {
      roam = { target: null, pauseMs: Math.floor(rand(fe) * 1400) };
      fe.monsterRoam[m.id] = roam;
    }
    if (roam.pauseMs > 0) {
      roam.pauseMs -= stepMs;
      continue;
    }
    if (!roam.target) {
      roam.target = pickMonsterRoamTarget(fe, m);
    }
    const moved = stepActorRoamStep(m, roam.target, m.stats.moveSpeed * 0.65, stepMs, fe.walkable);
    if (!moved) {
      roam.target = null;
      roam.pauseMs = 1200 + Math.floor(rand(fe) * 1800);
    }
  }

  // 5) March along one route between fights. Combatants engage using their own ranges.
  if (currentLivingHeroes.length === 0) return;
  const control = enc.fieldControl;
  const leader = currentLivingHeroes.find((hero) => hero.id === control?.leaderId) ?? currentLivingHeroes[0];
  const usesManualMarch = Boolean(control && (!control.automation.movement || manualFieldMovement(control)
    || control.reservedSkill || enc.queuedSkills.some(q => q.actorId === leader.id && (q.aim?.point || q.route))));
  const engaged = currentLivingHeroes.filter((h) => {
    const target = enc.fieldTargets?.get(h);
    return h.state === 'attack' || (target && target.hp > 0);
  });
  if (engaged.length) {
    if (fe.march) fe.rejoinRoutes.clear();
    fe.march = null;
    fe.roamPauseMs = 400;
    for (const h of currentLivingHeroes) {
      if (canMarch(fe, h) && !engaged.includes(h) && !(h === leader && usesManualMarch)) {
        rejoinParty(fe, h, engaged[0].pos, h.stats.moveSpeed, stepMs);
      }
    }
    return;
  }

  if (fe.march?.leaderId !== leader.id) {
    const walker = createWalker(cellOf(leader.pos), leader.stats.moveSpeed);
    walker.pos = leader.pos;
    walker.facing = leader.facing;
    const trail = FormationTrail.seeded(
      leader.pos,
      leader.facing,
      allHeroes.length - 1,
      (cell) => fe.walkable.has(cellKey(cell)),
    );
    fe.march = { leaderId: leader.id, trail, walker, followers: new Map() };
    fe.rejoinRoutes.clear();
  }
  const { walker, trail, followers } = fe.march;
  walker.pos = leader.pos;
  if (usesManualMarch) {
    walker.route = [];
    trail.record(leader.pos, allHeroes.length - 1);
  } else if (!walker.route.length) {
    fe.roamPauseMs -= stepMs;
    if (fe.roamPauseMs <= 0) {
      const { route, seeking } = planMarchRoute(fe, leader.pos);
      walker.route = route;
      // Seeking chains directly into the next retarget if a far target drifts;
      // random roam fallback keeps a brief idle pause.
      fe.roamPauseMs = seeking ? 0 : 1000 + Math.floor(rand(fe) * 1400);
    }
  }
  if (!usesManualMarch && walker.route.length && canMarch(fe, leader)) {
    centerRouteStart(fe, walker.pos, walker.route);
    advanceWalker(walker, stepMs, (pos) => trail.record(pos, allHeroes.length - 1));
    leader.pos = walker.pos;
    leader.facing = walker.facing;
    leader.state = 'walk';
    leader.walkMs = walker.walkMs;
  }

  const followingHeroes = currentLivingHeroes.filter((hero) => hero !== leader);
  // Keep the shape and give the old leader the slot vacated by the selected troop.
  const order = control ? allHeroes.filter((hero) => hero !== leader) : allHeroes.slice(1);
  const pattern = isSingleFile(fe.formationPattern)
    ? formationTemplate('Single File', followingHeroes.length)
    : followingHeroes.map((hero) => fe.formationPattern[order.indexOf(hero)]);
  const goals = marchGoals(trail, leader.pos, leader.facing, pattern, enc.room, undefined, walker.route[0]);
  for (const [idx, h] of followingHeroes.entries()) {
    if (!canMarch(fe, h)) continue;
    const follower = followers.get(h.id) ?? new FormationFollower();
    followers.set(h.id, follower);
    const speed = Math.max(h.stats.moveSpeed, leader.stats.moveSpeed) * 1.3;
    const pos = follower.step(h.pos, goals[idx], speed * stepMs / 1000, enc.room);
    if (Math.hypot(pos.gx - h.pos.gx, pos.gy - h.pos.gy) < 1e-8) continue;
    h.facing = facingFromGridDelta(pos.gx - h.pos.gx, pos.gy - h.pos.gy, h.facing);
    h.pos = pos;
    h.state = 'walk';
    h.walkMs += stepMs;
  }
}
