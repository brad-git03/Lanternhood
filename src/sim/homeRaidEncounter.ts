import { BASE_CRIT_DAMAGE_PCT } from './characters';
// Phaser-independent fixed-step simulation for a Home Raid defense in Emberstead.
// Reuses Encounter + combatSkills so all class skills, projectiles, shields, and
// cooldown states work identically to Crypt encounters, adding Main Town Hall siege.
import { CASTER_KITS } from './class';
import { clipLengthMs, impactTimeMs } from './clips';
import { WARDEN_ANIM } from './class';
import { BASIC_SKILL, LIVE_SKILLS, skillCooldownMs, skillPower } from './combatSkills';
import { isSkillEnabled } from './skills';
import {
  attackTimeScale, createEncounter, STEP_MS, stepEncounter,
  type Combatant, type Encounter,
} from './encounter';
import {
  HOME_RAID_SPAWNS, HOME_RALLY, HOME_SIZE, HOME_TOWN, HOME_TOWN_HALL_POS, homeObstacles, homeRecruits, type Home,
} from './home';
import { facingFromGridDelta, type GridPoint, type IsoProjection } from './iso';
import { MONSTERS } from './monsters';
import { findPath8 } from './pathing';
import { equippedActiveSkillsMap, getTroopProgress, type Progression } from './progression';
import { townHallMaxHp, type RaidPlan } from './raids';
import { nextRandom } from './rng';
import { cellCenter, cellKey, cellOf, CRYPT_ROOM, type Cell, type RoomDef } from './room';
import { deriveStats, PRIEST_TROOP, WARDEN_TROOP, WIZARD_TROOP } from './troops';

export const RAID_STEP_MS = STEP_MS;
export const RAID_STALL_TIMEOUT_MS = 30_000;
const RAID_UNSTUCK_DELAY_MS = 2_500;
export const HOME_RAID_PROJECTION: IsoProjection = { originX: HOME_SIZE * 32, originY: 0, halfW: 32, halfH: 16 };

export type HomeRaidHallEvent =
  | { t: number; type: 'hall-hit'; attacker: string; damage: number; hpLost: number; hpAfter: number }
  | { t: number; type: 'hall-regen'; hpAfter: number }
  | { t: number; type: 'outcome'; winner: 'hero' | 'raid' };

interface ActorStuckTrack {
  gx: number;
  gy: number;
  stalledMs: number;
}

export interface HomeRaidEncounter {
  plan: RaidPlan;
  encounter: Encounter;
  townHall: {
    hp: number;
    maxHp: number;
    pos: GridPoint;
    approachCell: Cell;
    regenerated: boolean;
  };
  walkable: Set<string>;
  outcome: { winner: 'hero' | 'raid'; atMs: number } | null;
  hallEvents: HomeRaidHallEvent[];
  lastActivityMs: number;
  seenEvents: number;
  actorProgress: Record<string, ActorStuckTrack>;
}

function buildHomeRoomAndSpawns(_home: Home): {
  room: RoomDef;
  walkable: Set<string>;
  perimeter: Cell[];
  walls: Cell[];
} {
  const obstacles = homeObstacles();
  const walkable = new Set<string>();
  const walls: Cell[] = [...HOME_TOWN.grid.walls];

  for (let gy = 0; gy < HOME_SIZE; gy++) {
    for (let gx = 0; gx < HOME_SIZE; gx++) {
      const cell = { gx, gy };
      const key = cellKey(cell);
      if (!obstacles.has(key)) walkable.add(key);
    }
  }

  const perimeter = HOME_RAID_SPAWNS.filter((c) => walkable.has(cellKey(c)));
  const room: RoomDef = {
    ...CRYPT_ROOM,
    projection: HOME_RAID_PROJECTION,
    bounds: { minGx: 0, minGy: 0, maxGx: HOME_SIZE - 1, maxGy: HOME_SIZE - 1 },
    walls,
  };
  return { room, walkable, perimeter, walls };
}

function nearestWalkableCell(pos: GridPoint, walkable: Set<string>): Cell {
  const origin = cellOf(pos);
  if (walkable.has(cellKey(origin))) return origin;
  let best = origin;
  let bestD = Infinity;
  for (let r = 1; r <= 6; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const c = { gx: origin.gx + dx, gy: origin.gy + dy };
        if (!walkable.has(cellKey(c))) continue;
        const d = Math.hypot(c.gx + 0.5 - pos.gx, c.gy + 0.5 - pos.gy);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
    }
    if (bestD < Infinity) return best;
  }
  return origin;
}

export function createHomeRaidEncounter(p: Progression, plan: RaidPlan, seed: number): HomeRaidEncounter {
  const { room, walkable, perimeter } = buildHomeRoomAndSpawns(p.home);
  const hallPos: GridPoint = { ...HOME_TOWN_HALL_POS };
  const hallApproachCell = nearestWalkableCell(hallPos, walkable);
  const maxHp = townHallMaxHp(p);

  const wardenProg = getTroopProgress(p, 'warden');
  const wizardProg = getTroopProgress(p, 'wizard');
  const priestProg = getTroopProgress(p, 'priest');
  const heroStats = deriveStats(WARDEN_TROOP, wardenProg.attributes, p.equipped.warden, p.customEquipStats, undefined, { weaponEnchants: p.weaponEnchants, monsterAlbum: p.monsterAlbum, monsterCodex: p.monsterCodex }, wardenProg.level);
  const wizardStats = deriveStats(WIZARD_TROOP, wizardProg.attributes, p.equipped.wizard, p.customEquipStats, undefined, { weaponEnchants: p.weaponEnchants, monsterAlbum: p.monsterAlbum, monsterCodex: p.monsterCodex }, wizardProg.level);
  const priestStats = deriveStats(PRIEST_TROOP, priestProg.attributes, p.equipped.priest, p.customEquipStats, undefined, { weaponEnchants: p.weaponEnchants, monsterAlbum: p.monsterAlbum, monsterCodex: p.monsterCodex }, priestProg.level);

  const rallyNeighbors: Cell[] = [
    HOME_RALLY,
    { gx: HOME_RALLY.gx - 1, gy: HOME_RALLY.gy },
    { gx: HOME_RALLY.gx + 1, gy: HOME_RALLY.gy },
  ].filter((c) => walkable.has(cellKey(c)));
  const pickRally = (i: number) => cellCenter((rallyNeighbors[i % Math.max(1, rallyNeighbors.length)] ?? HOME_RALLY).gx,
    (rallyNeighbors[i % Math.max(1, rallyNeighbors.length)] ?? HOME_RALLY).gy);

  const spawnPool = perimeter.length > 0 ? perimeter : [{ gx: 6, gy: 6 }, { gx: 11, gy: 11 }];

  // Create the core Encounter with the party + recruits; we populate the raiders below
  // so both Monster and Rival Hero raiders share the exact Combatant pipeline.
  const encounter = createEncounter(
    {
      id: 'home-raid',
      label: plan.title,
      warden: { pos: pickRally(0), facing: 'se' },
      troops: [
        { id: 'wizard', pos: pickRally(1), facing: 'se' },
        { id: 'priest', pos: pickRally(2), facing: 'se' },
      ],
      waves: [[]],
    },
    {
      room,
      seed,
      heroStats,
      troopStats: { wizard: wizardStats, priest: priestStats },
      troopWeapons: Object.fromEntries(
        Object.entries(p.equipped).map(([id, slots]) => [id, slots.weapon]).filter((pair): pair is [string, string] => Boolean(pair[1])),
      ),
      recruits: Math.min(4, homeRecruits(p.home)),
      recruitBaseStats: deriveStats(WARDEN_TROOP, wardenProg.attributes, p.equipped.warden,
        p.customEquipStats, undefined, { monsterAlbum: { ...p.monsterAlbum, sockets: {} } }, wardenProg.level),
      skillLevels: p.skillLevels,
      requireUnlockedSkills: true,
      equippedActiveSkills: equippedActiveSkillsMap(p),
    },
  );

  // Equip skill levels for recruits if needed (none) and add raiders on team 'crypt'.
  plan.enemies.forEach((spec, idx) => {
    const cell = spawnPool[Math.floor((idx * spawnPool.length) / Math.max(1, plan.enemies.length)) % spawnPool.length];
    const anim = spec.kind === 'monster' && spec.monster
      ? MONSTERS[spec.monster].anim
      : spec.caster
        ? CASTER_KITS[spec.caster].anim
        : WARDEN_ANIM;

    const raider: Combatant = {
      id: spec.id,
      name: spec.name,
      team: 'crypt',
      anim,
      stats: {
        maxHp: spec.maxHp,
        damage: spec.damage,
        magicAttack: spec.magicAttack,
        range: spec.range,
        moveSpeed: spec.moveSpeed,
        aggroRange: 99,
        recoveryMs: spec.recoveryMs,
        attackSpeedPct: 0,
        critChancePct: 5,
        critDamagePct: BASE_CRIT_DAMAGE_PCT,
        castSpeedPct: 0,
      },
      pos: cellCenter(cell.gx, cell.gy),
      facing: 'se',
      hp: spec.maxHp,
      mp: 0,
      state: 'idle',
      stateMs: 0,
      walkMs: 0,
      cooldownMs: 0,
      lastAttackActivationMs: null,
      attack: null,
      attacksStarted: 0,
      exitPath: null,
      caster: spec.caster ?? null,
      monster: spec.monster ?? null,
      boss: null,
      skillPower: {},
      shield: null,
      guard: null,
    };

    if (spec.kind === 'hero' && spec.heroSheet) {
      // Rival hero raiders can also use basic skill scaling at level 1.
      const roleKey = spec.caster ?? 'warden';
      for (const id of [BASIC_SKILL[roleKey], ...LIVE_SKILLS[roleKey]]) {
        raider.skillPower[id] = skillPower({}, id);
      }
      if (spec.caster) {
        raider.skillStates = LIVE_SKILLS[spec.caster].filter(isSkillEnabled).map((skillId) => ({
          skillId, cooldownMs: skillCooldownMs(skillId), remainingMs: 0, lastActivationMs: null,
        }));
      }
    }
    encounter.actors.push(raider);
  });

  return {
    plan,
    encounter,
    townHall: { hp: maxHp, maxHp, pos: hallPos, approachCell: hallApproachCell, regenerated: false },
    walkable,
    outcome: null,
    hallEvents: [],
    lastActivityMs: 0,
    seenEvents: 0,
    actorProgress: {},
  };
}

function stepSiegeOnTownHall(raid: HomeRaidEncounter, dtMs: number): void {
  const enc = raid.encounter;
  enc.timeMs += dtMs;
  const hallPos = raid.townHall.pos;

  for (const actor of enc.actors) {
    if (actor.team !== 'crypt' || actor.state === 'dead') {
      if (actor.state === 'dead') actor.stateMs += dtMs;
      continue;
    }
    actor.cooldownMs = Math.max(0, actor.cooldownMs - dtMs);

    if (actor.attack) {
      actor.attack.elapsedMs += dtMs;
      actor.stateMs += dtMs;
      if (!actor.attack.hitApplied && actor.attack.elapsedMs >= actor.attack.impactMs) {
        actor.attack.hitApplied = true;
        const baseDmg = actor.caster ? Math.round(3 + actor.stats.magicAttack * 0.5) : actor.stats.damage;
        const roll = nextRandom(enc.rngState);
        enc.rngState = roll.state;
        const crit = roll.value * 100 < actor.stats.critChancePct;
        const damage = crit ? Math.max(1, Math.round((baseDmg * actor.stats.critDamagePct) / 100)) : Math.max(1, baseDmg);
        const hpLost = Math.min(raid.townHall.hp, damage);
        raid.townHall.hp = Math.max(0, raid.townHall.hp - hpLost);
        raid.lastActivityMs = enc.timeMs;
        raid.hallEvents.push({
          t: enc.timeMs,
          type: 'hall-hit',
          attacker: actor.id,
          damage,
          hpLost,
          hpAfter: raid.townHall.hp,
        });
        if (raid.townHall.hp <= 0) {
          raid.outcome = { winner: 'raid', atMs: enc.timeMs };
          raid.hallEvents.push({ t: enc.timeMs, type: 'outcome', winner: 'raid' });
          return;
        }
      }
      if (actor.attack.elapsedMs >= actor.attack.lengthMs) {
        actor.attack = null;
        actor.state = 'idle';
        actor.stateMs = 0;
        actor.cooldownMs = actor.stats.recoveryMs / attackTimeScale(actor.stats);
      }
      continue;
    }

    const d = Math.hypot(hallPos.gx - actor.pos.gx, hallPos.gy - actor.pos.gy);
    if (d <= actor.stats.range + 1.1) {
      actor.facing = facingFromGridDelta(hallPos.gx - actor.pos.gx, hallPos.gy - actor.pos.gy, actor.facing);
      if (actor.cooldownMs <= 0) {
        const clip = actor.anim.clips.attack;
        const timeScale = attackTimeScale(actor.stats);
        const impactClipMs = impactTimeMs(clip);
        actor.attack = {
          id: enc.nextAttackId++,
          targetId: 'hall',
          elapsedMs: 0,
          impactMs: impactClipMs / timeScale,
          lengthMs: clipLengthMs(clip) / timeScale,
          timeScale,
          windupScale: timeScale,
          impactClipMs,
          castMs: 0,
          hitApplied: false,
          skillId: null,
          skillClip: null,
        };
        actor.state = 'attack';
        actor.stateMs = 0;
      } else {
        actor.state = 'idle';
        actor.stateMs += dtMs;
      }
    } else {
      const fromCell = cellOf(actor.pos);
      const toCell = raid.townHall.approachCell;
      let waypoint = hallPos;
      if (fromCell.gx !== toCell.gx || fromCell.gy !== toCell.gy) {
        const path = findPath8(enc.room, fromCell, toCell, (c) => !raid.walkable.has(cellKey(c)));
        if (path && path.length > 0) waypoint = path[0];
      }
      const dx = waypoint.gx - actor.pos.gx;
      const dy = waypoint.gy - actor.pos.gy;
      const stepDist = (actor.stats.moveSpeed * dtMs) / 1000;
      const len = Math.hypot(dx, dy);
      if (len > 1e-4) {
        actor.facing = facingFromGridDelta(dx, dy, actor.facing);
        const move = Math.min(len, stepDist);
        actor.pos = { gx: actor.pos.gx + (dx / len) * move, gy: actor.pos.gy + (dy / len) * move };
      }
      actor.state = 'walk';
      actor.walkMs += dtMs;
    }
  }
}

function unstuckStalledActors(raid: HomeRaidEncounter, dtMs: number): void {
  const enc = raid.encounter;
  const inSiege = enc.winner === 'crypt';
  for (const actor of enc.actors) {
    if (actor.hp <= 0 || actor.state === 'dead' || actor.state === 'gone') continue;
    if (actor.stats.moveSpeed <= 0 || actor.stats.aggroRange <= 0) continue;
    if (inSiege && actor.team !== 'crypt') continue;

    const prev = raid.actorProgress[actor.id];
    if (!prev) {
      raid.actorProgress[actor.id] = { gx: actor.pos.gx, gy: actor.pos.gy, stalledMs: 0 };
      continue;
    }

    const moved = Math.hypot(actor.pos.gx - prev.gx, actor.pos.gy - prev.gy);
    if (actor.attack || moved >= 0.2) {
      prev.gx = actor.pos.gx;
      prev.gy = actor.pos.gy;
      prev.stalledMs = 0;
      continue;
    }

    prev.stalledMs += dtMs;
    if (prev.stalledMs < RAID_UNSTUCK_DELAY_MS) continue;

    let toCell: Cell | null = null;
    if (inSiege) {
      const dHall = Math.hypot(raid.townHall.pos.gx - actor.pos.gx, raid.townHall.pos.gy - actor.pos.gy);
      if (dHall <= actor.stats.range + 1.1) { prev.stalledMs = 0; continue; }
      toCell = raid.townHall.approachCell;
    } else {
      let bestDist = Infinity;
      let bestPos: GridPoint | null = null;
      for (const foe of enc.actors) {
        if (foe.team === actor.team || foe.hp <= 0 || foe.state === 'dead' || foe.state === 'gone') continue;
        const d = Math.hypot(foe.pos.gx - actor.pos.gx, foe.pos.gy - actor.pos.gy);
        if (d < bestDist) {
          bestDist = d;
          bestPos = foe.pos;
        }
      }
      if (!bestPos || bestDist <= actor.stats.range || bestDist > actor.stats.aggroRange) {
        prev.stalledMs = 0;
        continue;
      }
      toCell = nearestWalkableCell(bestPos, raid.walkable);
    }
    if (!toCell) continue;

    const fromCell = cellOf(actor.pos);
    const path = findPath8(enc.room, fromCell, toCell, (c) => !raid.walkable.has(cellKey(c)));
    if (path && path.length > 0) {
      const next = path[0];
      actor.pos.gx = next.gx;
      actor.pos.gy = next.gy;
      prev.gx = next.gx;
      prev.gy = next.gy;
      prev.stalledMs = 0;
    }
  }
}

function recordRaidActivity(raid: HomeRaidEncounter): void {
  const enc = raid.encounter;
  if (enc.events.length > raid.seenEvents) {
    for (let i = raid.seenEvents; i < enc.events.length; i++) {
      const t = enc.events[i].type;
      if (t === 'hit' || t === 'attack-start' || t === 'cast-release' || t === 'skill-cast' || t === 'heal') {
        raid.lastActivityMs = enc.timeMs;
        break;
      }
    }
    raid.seenEvents = enc.events.length;
  }
}

export function stepHomeRaid(raid: HomeRaidEncounter, dtMs: number = RAID_STEP_MS): void {
  if (raid.outcome) return;

  if (raid.encounter.winner === null) {
    stepEncounter(raid.encounter, dtMs);
    if (raid.encounter.winner === 'hero') {
      raid.townHall.hp = raid.townHall.maxHp;
      raid.townHall.regenerated = true;
      raid.outcome = { winner: 'hero', atMs: raid.encounter.timeMs };
      raid.hallEvents.push(
        { t: raid.encounter.timeMs, type: 'hall-regen', hpAfter: raid.townHall.maxHp },
        { t: raid.encounter.timeMs, type: 'outcome', winner: 'hero' },
      );
      return;
    }
  } else if (raid.encounter.winner === 'crypt') {
    // Defenders have fallen: surviving raiders besiege the Main Town Hall.
    stepSiegeOnTownHall(raid, dtMs);
    if (raid.outcome) return;
  }

  recordRaidActivity(raid);
  unstuckStalledActors(raid, dtMs);

  // Hard deadlock fallback: if no combat activity occurs for RAID_STALL_TIMEOUT_MS,
  // resolve cleanly so the raid banner and Town Hall bar can never stay stuck.
  if (raid.encounter.timeMs - raid.lastActivityMs >= RAID_STALL_TIMEOUT_MS) {
    const heroAlive = raid.encounter.actors.some(
      (a) => a.team === 'hero' && !a.summon && a.hp > 0 && a.state !== 'dead' && a.state !== 'gone',
    );
    if (heroAlive) {
      raid.townHall.hp = raid.townHall.maxHp;
      raid.townHall.regenerated = true;
      raid.outcome = { winner: 'hero', atMs: raid.encounter.timeMs };
      raid.hallEvents.push(
        { t: raid.encounter.timeMs, type: 'hall-regen', hpAfter: raid.townHall.maxHp },
        { t: raid.encounter.timeMs, type: 'outcome', winner: 'hero' },
      );
    } else {
      raid.townHall.hp = 0;
      raid.outcome = { winner: 'raid', atMs: raid.encounter.timeMs };
      raid.hallEvents.push({ t: raid.encounter.timeMs, type: 'outcome', winner: 'raid' });
    }
  }
}
