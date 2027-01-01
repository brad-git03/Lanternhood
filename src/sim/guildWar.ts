// Pure Guild War simulation:
// - 5 Rival Guild Tiers with class-kit enemy squads + Guild Champion
// - Tug-of-war Guild HP (1000 each) + 180s match timer + Central Crystal Citadel
// - Hybrid movement (click/tap rally + idle auto-march to crystal) with formation & role spacing
// - Threat-first targeting, Mirror Class Skill AI, 6s base respawns, and crystal regen aura
import { manualFieldMovement } from './fieldControls';
import { CHARACTERS, type CombatStats } from './characters';
import {
  createClassCombatant,
  createCrystalSealCombatant,
  createEncounter,
  STEP_MS,
  stepEncounter,
  type Combatant,
  type Encounter,
  type EncounterOptions,
  type LiveClassId,
  type Team,
  type TroopSpawn,
} from './encounter';
import { FormationTrail } from './formation';
import { FormationFollower, marchGoals } from './formationMarch';
import { fitFormationPattern } from './formationPattern';
import { generateGuildWarMap, GUILD_WAR_ZONES, type GuildWarMap } from './guildWarMap';
import { facingFromGridDelta, type GridPoint } from './iso';
import { equippedActiveSkillsMap, getTroopProgress, type Progression } from './progression';
import { seedFromString } from './rng';
import { cellCenter, cellOf, CRYPT_ROOM, isFloor, type RoomDef } from './room';
import { castSpeedWithHaste, deriveStats, ROSTER } from './troops';

export const GUILD_WAR_CONSTANTS = {
  matchDurationMs: 180_000,
  maxGuildHp: 1000,
  guildHpDrainPerSec: 18,
  crystalSealMaxHp: 250,
  respawnMs: 6000,
  crystalAuraRadius: 4.5,
  crystalAuraRegenPerSec: 4,
} as const;

export interface RivalGuildMemberDef {
  classId: LiveClassId;
  name?: string;
  isChampion?: boolean;
}

export interface RivalGuildDef {
  tier: number;
  name: string;
  title: string;
  recommendedCp: number;
  unlockRank: number;
  statScale: number;
  skillLevel: number;
  squad: readonly RivalGuildMemberDef[];
  rewards: {
    marks: number;
    cyanCrystals: number;
    purpleCrystals: number;
    items: readonly string[];
    trophies: number;
  };
}

export const RIVAL_GUILDS: readonly RivalGuildDef[] = [
  {
    tier: 1,
    name: 'Ironcrest Vanguard',
    title: 'Border Garrison',
    recommendedCp: 100,
    unlockRank: 1,
    statScale: 1.0,
    skillLevel: 2,
    squad: [
      { classId: 'warden', name: 'Ironcrest Knight', isChampion: true },
      { classId: 'wizard', name: 'Ironcrest Pyromancer' },
      { classId: 'priest', name: 'Ironcrest Cleric' },
      { classId: 'rogue', name: 'Ironcrest Skirmisher' },
      { classId: 'gunner', name: 'Ironcrest Rifleman' },
    ],
    rewards: {
      marks: 15,
      cyanCrystals: 6,
      purpleCrystals: 2,
      items: ['iron-ingot'],
      trophies: 10,
    },
  },
  {
    tier: 2,
    name: 'Ashen Banner',
    title: 'Steppe Raiders',
    recommendedCp: 180,
    unlockRank: 2,
    statScale: 1.25,
    skillLevel: 4,
    squad: [
      { classId: 'crusader', name: 'Ashen Templar', isChampion: true },
      { classId: 'rogue', name: 'Ashen Stalker' },
      { classId: 'wizard', name: 'Ashen Arcanist' },
      { classId: 'priest', name: 'Ashen Mender' },
      { classId: 'brawler', name: 'Ashen Ravager' },
    ],
    rewards: {
      marks: 22,
      cyanCrystals: 10,
      purpleCrystals: 4,
      items: ['iron-ingot', 'tempered-blade'],
      trophies: 18,
    },
  },
  {
    tier: 3,
    name: 'Gloomwatch Pact',
    title: 'Fen Wardens',
    recommendedCp: 270,
    unlockRank: 3,
    statScale: 1.5,
    skillLevel: 6,
    squad: [
      { classId: 'warden', name: 'Gloomwatch Captain', isChampion: true },
      { classId: 'brawler', name: 'Gloomwatch Bruiser' },
      { classId: 'gunner', name: 'Gloomwatch Marksman' },
      { classId: 'wizard', name: 'Gloomwatch Hexer' },
      { classId: 'priest', name: 'Gloomwatch Confessor' },
    ],
    rewards: {
      marks: 30,
      cyanCrystals: 14,
      purpleCrystals: 7,
      items: ['arcane-robe', 'iron-signet'],
      trophies: 28,
    },
  },
  {
    tier: 4,
    name: 'Frostspire Order',
    title: 'Glacial Legion',
    recommendedCp: 380,
    unlockRank: 4,
    statScale: 1.8,
    skillLevel: 8,
    squad: [
      { classId: 'crusader', name: 'Frostspire Champion', isChampion: true },
      { classId: 'ninja', name: 'Frostspire Shadow' },
      { classId: 'wizard', name: 'Frostspire Sage' },
      { classId: 'bard', name: 'Frostspire Herald' },
      { classId: 'priest', name: 'Frostspire Bishop' },
    ],
    rewards: {
      marks: 42,
      cyanCrystals: 20,
      purpleCrystals: 12,
      items: ['scholar-circlet', 'crypt-treads'],
      trophies: 40,
    },
  },
  {
    tier: 5,
    name: "Sovereign's Chosen",
    title: 'Apex Guild',
    recommendedCp: 500,
    unlockRank: 5,
    statScale: 2.15,
    skillLevel: 10,
    squad: [
      { classId: 'crusader', name: 'Sovereign Marshal', isChampion: true },
      { classId: 'warden', name: 'Sovereign Bulwark' },
      { classId: 'rogue', name: 'Sovereign Assassin' },
      { classId: 'wizard', name: 'Sovereign Archmage' },
      { classId: 'priest', name: 'Sovereign Prelate' },
    ],
    rewards: {
      marks: 60,
      cyanCrystals: 28,
      purpleCrystals: 18,
      items: ['glacial-spire-wand', 'riveted-leather-brigandine'],
      trophies: 60,
    },
  },
];

export function getRivalGuildDef(tier: number): RivalGuildDef {
  return RIVAL_GUILDS.find((g) => g.tier === tier) ?? RIVAL_GUILDS[0];
}

export interface GuildWarState {
  warId: string;
  tier: number;
  rival: RivalGuildDef;
  phase: 'prep' | 'fighting' | 'victory' | 'defeat';
  remainingMs: number;
  playerGuildHp: number;
  maxPlayerGuildHp: number;
  enemyGuildHp: number;
  maxEnemyGuildHp: number;
  crystal: {
    owner: 'neutral' | 'player' | 'enemy';
    sealHp: number;
    maxSealHp: number;
    pos: GridPoint;
  };
  playerMoveOrder: GridPoint | null;
  respawns: Record<string, number>;
  winner: 'player' | 'enemy' | null;
  map: GuildWarMap;
  room: RoomDef;
  encounter: Encounter;
  partyOrder: string[];
  progressionSnapshot: Progression;
  trail: FormationTrail;
  trailLeaderId?: string;
  followers: Record<string, FormationFollower>;
  leaderMoveFollower: FormationFollower;
  enemyFollowers: Record<string, FormationFollower>;
}

function buildWarRoom(map: GuildWarMap): RoomDef {
  return {
    ...CRYPT_ROOM,
    bounds: map.grid.bounds,
    walls: map.grid.walls,
    projection: { originX: map.size * 32, originY: 0, halfW: 32, halfH: 16 },
    world: { width: map.size * 64, height: map.size * 32 },
    mining: { ...CRYPT_ROOM.mining, blocked: [] },
  };
}

function scaleStats(base: CombatStats, scale: number, tier: number, isChampion?: boolean): CombatStats {
  const champMult = isChampion ? 1.35 : 1;
  const speedBonus = 15 + tier * 8;
  return {
    ...base,
    maxHp: Math.max(15, Math.round(base.maxHp * scale * champMult)),
    damage: Math.max(2, Math.round(base.damage * scale * (isChampion ? 1.2 : 1))),
    magicAttack: Math.max(0, Math.round(base.magicAttack * scale * (isChampion ? 1.2 : 1))),
    attackSpeedPct: base.attackSpeedPct + speedBonus,
    castSpeedPct: castSpeedWithHaste(base.castSpeedPct, speedBonus),
    recoveryMs: Math.max(220, Math.round(base.recoveryMs * Math.max(0.65, 0.92 - tier * 0.05))),
    aggroRange: Math.max(base.aggroRange, 8.0),
    // Provisional: the rival's mana pool and regen grow with its stat scale.
    maxMp: Math.round((base.maxMp ?? 35) * scale),
    mpRegenPerSec: Number(((base.mpRegenPerSec ?? 2.5) * scale).toFixed(2)),
  };
}

export function createGuildWar(
  tier: number,
  progression: Progression,
  opts: { seed?: number; warId?: string } = {},
): GuildWarState {
  const rival = getRivalGuildDef(tier);
  const seed = (opts.seed ?? seedFromString(`${progression.worldSeed ?? 1337}:guild-war:${tier}:${Date.now()}`)) >>> 0;
  const map = generateGuildWarMap(seed, tier);
  const room = buildWarRoom(map);
  const partyOrder = progression.activeParty.length > 0 ? [...progression.activeParty] : ['warden', 'wizard', 'priest'];

  const heroTroop = ROSTER.find((t) => t.id === 'warden') ?? ROSTER[0];
  const heroProg = getTroopProgress(progression, heroTroop.id);
  const heroStats = deriveStats(
    heroTroop,
    heroProg.attributes,
    progression.equipped[heroTroop.id],
    progression.customEquipStats, undefined, { weaponEnchants: progression.weaponEnchants, monsterAlbum: progression.monsterAlbum, monsterCodex: progression.monsterCodex },
    heroProg.level,
  );
  const troopStats: Record<string, CombatStats> = {};
  const troopWeapons: Record<string, string> = {};
  for (const t of ROSTER) {
    const tProg = getTroopProgress(progression, t.id);
    troopStats[t.id] = deriveStats(
      t,
      tProg.attributes,
      progression.equipped[t.id],
      progression.customEquipStats, undefined, { weaponEnchants: progression.weaponEnchants, monsterAlbum: progression.monsterAlbum, monsterCodex: progression.monsterCodex },
      tProg.level,
    );
    const w = progression.equipped[t.id]?.weapon;
    if (w) troopWeapons[t.id] = w;
  }

  // Ensure hero aggroRange is generous enough for open-lane war skirmishes
  heroStats.aggroRange = Math.max(heroStats.aggroRange, 6.5);
  for (const k of Object.keys(troopStats)) {
    troopStats[k].aggroRange = Math.max(troopStats[k].aggroRange, 6.5);
  }

  const slots = GUILD_WAR_ZONES.playerSpawns;
  const wardenPos = cellCenter(slots[0].gx, slots[0].gy);
  const troops: TroopSpawn[] = [];
  partyOrder.forEach((id, idx) => {
    if (id === 'warden') return;
    const slot = slots[Math.min(idx, slots.length - 1)];
    troops.push({
      id: id as TroopSpawn['id'],
      pos: cellCenter(slot.gx, slot.gy),
      facing: 'se',
    });
  });

  const enc = createEncounter(
    {
      id: `guild-war-t${rival.tier}`,
      label: rival.name,
      seed,
      warden: { pos: wardenPos, facing: 'se' },
      troops,
      waves: [],
    },
    {
      room,
      seed,
      heroStats,
      troopStats: troopStats as EncounterOptions['troopStats'],
      troopWeapons,
      activeParty: partyOrder,
      skillLevels: progression.skillLevels,
      requireUnlockedSkills: true,
      equippedActiveSkills: equippedActiveSkillsMap(progression),
      withdrawOnVictory: false,
    },
  );

  // If warden wasn't in activeParty, remove the default warden actor
  if (!partyOrder.includes('warden')) {
    enc.actors = enc.actors.filter((a) => a.id !== 'warden');
  }

  // Spawn Rival Guild class troops at East Base, mirroring the player's deployed troop count
  const rivalSkillLevels: Record<string, number> = {};
  const enemyCount = partyOrder.length;
  for (let idx = 0; idx < enemyCount; idx++) {
    const template = rival.squad[idx % rival.squad.length];
    const isChampion = idx === 0 && template.isChampion;
    const slot = GUILD_WAR_ZONES.enemySpawns[idx % GUILD_WAR_ZONES.enemySpawns.length];
    const rowOffset = Math.floor(idx / GUILD_WAR_ZONES.enemySpawns.length) * 0.6;
    const base = CHARACTERS[template.classId].base;
    const stats = scaleStats(base, rival.statScale, rival.tier, isChampion);
    for (const sid of CHARACTERS[template.classId].skillIds) {
      rivalSkillLevels[sid] = rival.skillLevel;
    }
    const enemyActor = createClassCombatant({
      id: `enemy-${template.classId}-${idx + 1}`,
      name: template.name ?? CHARACTERS[template.classId].name,
      classId: template.classId,
      team: 'crypt',
      pos: { gx: slot.gx + 0.5 + rowOffset, gy: slot.gy + 0.5 },
      facing: 'nw',
      stats,
      skillLevels: rivalSkillLevels,
      boss: isChampion ? 'mini' : null,
    });
    enc.actors.push(enemyActor);
  }

  // Spawn targetable Crystal Seal at the Central Crystal Citadel
  const seal = createCrystalSealCombatant(
    'crypt',
    GUILD_WAR_ZONES.crystalCenter,
    GUILD_WAR_CONSTANTS.crystalSealMaxHp,
  );
  enc.actors.push(seal);

  const trail = new FormationTrail(wardenPos);
  const followers: Record<string, FormationFollower> = {};
  for (const a of enc.actors) {
    if (a.team === 'hero') followers[a.id] = new FormationFollower();
  }
  const enemyFollowers: Record<string, FormationFollower> = {};
  for (const a of enc.actors) {
    if (a.team === 'crypt' && a.id !== 'crystal-seal') {
      enemyFollowers[a.id] = new FormationFollower();
    }
  }

  return {
    warId: opts.warId ?? `guild-war-t${rival.tier}-${seed}-${Date.now()}`,
    tier: rival.tier,
    rival,
    phase: 'prep',
    remainingMs: GUILD_WAR_CONSTANTS.matchDurationMs,
    playerGuildHp: GUILD_WAR_CONSTANTS.maxGuildHp,
    maxPlayerGuildHp: GUILD_WAR_CONSTANTS.maxGuildHp,
    enemyGuildHp: GUILD_WAR_CONSTANTS.maxGuildHp,
    maxEnemyGuildHp: GUILD_WAR_CONSTANTS.maxGuildHp,
    crystal: {
      owner: 'neutral',
      sealHp: GUILD_WAR_CONSTANTS.crystalSealMaxHp,
      maxSealHp: GUILD_WAR_CONSTANTS.crystalSealMaxHp,
      pos: { ...GUILD_WAR_ZONES.crystalCenter },
    },
    playerMoveOrder: null,
    respawns: {},
    winner: null,
    map,
    room,
    encounter: enc,
    partyOrder,
    progressionSnapshot: progression,
    trail,
    followers,
    leaderMoveFollower: new FormationFollower(),
    enemyFollowers,
  };
}

export function startGuildWarFight(war: GuildWarState): boolean {
  if (war.phase !== 'prep') return false;
  war.phase = 'fighting';
  return true;
}

export function issueGuildWarMove(war: GuildWarState, target: GridPoint): boolean {
  if (war.phase !== 'fighting') return false;
  if (!isFloor(war.room, cellOf(target))) return false;
  war.playerMoveOrder = { ...target };
  return true;
}

function stepCrystalSeal(war: GuildWarState): void {
  const seal = war.encounter.actors.find((a) => a.id === 'crystal-seal');
  if (!seal) return;
  // Both guilds attack the seal through normal combat (see `canAttack`). The team that lands
  // the breaking blow captures it, refills it, and must then defend it.
  if (seal.state === 'dead' || seal.hp <= 0) {
    const captor: Team = seal.sealLastHitBy ?? (war.crystal.owner === 'player' ? 'crypt' : 'hero');
    war.crystal.owner = captor === 'hero' ? 'player' : 'enemy';
    seal.sealOwner = captor;
    seal.team = captor;
    seal.sealLastHitBy = undefined;
    seal.hp = seal.stats.maxHp;
    seal.state = 'idle';
    seal.stateMs = 0;
    seal.attack = null;
    seal.bleed = null;
    seal.poison = null;
    seal.ultimateBleed = null;
    seal.enchantBurn = undefined;
  }
  war.crystal.sealHp = Math.max(0, Math.round(seal.hp));
}

function stepRespawns(war: GuildWarState, dt: number): void {
  const heroActors = war.encounter.actors.filter((a) => !a.summon && a.team === 'hero' && a.id !== 'crystal-seal');
  const enemyActors = war.encounter.actors.filter((a) => a.team === 'crypt' && a.id !== 'crystal-seal');

  const handleGroup = (actors: Combatant[], spawns: readonly GridPoint[]) => {
    actors.forEach((a, idx) => {
      if (a.state !== 'dead') {
        delete war.respawns[a.id];
        return;
      }
      war.respawns[a.id] = Math.max(0, (war.respawns[a.id] ?? GUILD_WAR_CONSTANTS.respawnMs) - dt);
      if (war.respawns[a.id] <= 0) {
        delete war.respawns[a.id];
        const spot = spawns[idx % spawns.length];
        a.pos = { ...spot };
        a.hp = a.stats.maxHp;
        a.mp = a.stats.maxMp ?? 0;
        a.state = 'idle';
        a.stateMs = 0;
        a.cooldownMs = 0;
        a.attack = null;
        a.shield = null;
        a.guard = null;
        a.songBuff = null;
        a.discordDebuff = null;
        a.appraiseMark = null;
        a.stunUntilMs = null;
        a.freezeUntilMs = null;
        a.bleed = null;
        a.evasion = null;
        a.taunt = null;
        a.crusaderDr = null;
      }
    });
  };

  handleGroup(heroActors, GUILD_WAR_ZONES.playerSpawns.map((c) => cellCenter(c.gx, c.gy)));
  handleGroup(enemyActors, GUILD_WAR_ZONES.enemySpawns.map((c) => cellCenter(c.gx, c.gy)));
}

function stepHybridMovement(war: GuildWarState, dt: number): void {
  const livingHeroes = war.encounter.actors.filter(
    (a) => !a.summon && a.team === 'hero' && a.id !== 'crystal-seal' && a.state !== 'dead' && a.state !== 'gone',
  );
  if (livingHeroes.length > 0) {
    const control = war.encounter.fieldControl;
    const index = livingHeroes.findIndex(a => a.id === control?.leaderId);
    if (index > 0) livingHeroes.unshift(...livingHeroes.splice(index, 1));
    const leader = livingHeroes[0];
    if (war.trailLeaderId !== leader.id) {
      war.trailLeaderId = leader.id;
      war.trail = new FormationTrail(leader.pos);
      war.leaderMoveFollower = new FormationFollower();
    }
    const goal = war.playerMoveOrder ?? war.crystal.pos;
    const autoMarch = !control || (index >= 0 && control.automation.movement && !manualFieldMovement(control)
      && !control.reservedSkill && !war.encounter.queuedSkills.some(q => q.actorId === leader.id));
    if (autoMarch && leader.state === 'idle' && !leader.attack) {
      const d = Math.hypot(goal.gx - leader.pos.gx, goal.gy - leader.pos.gy);
      if (d > 0.65) {
        const nextPos = war.leaderMoveFollower.step(
          leader.pos,
          goal,
          (leader.stats.moveSpeed * dt) / 1000,
          war.room,
        );
        if (nextPos.gx !== leader.pos.gx || nextPos.gy !== leader.pos.gy) {
          leader.facing = facingFromGridDelta(nextPos.gx - leader.pos.gx, nextPos.gy - leader.pos.gy, leader.facing);
          leader.pos = nextPos;
          leader.state = 'walk';
          leader.walkMs += dt;
        }
      } else if (war.playerMoveOrder) {
        war.playerMoveOrder = null;
      }
    }

    war.trail.record(leader.pos, livingHeroes.length - 1);
    const pattern = fitFormationPattern(war.progressionSnapshot.formationPattern, livingHeroes.length - 1);
    const goals = marchGoals(war.trail, leader.pos, leader.facing, pattern, war.room);
    for (let i = 1; i < livingHeroes.length; i++) {
      const follower = livingHeroes[i];
      if (follower.state !== 'idle' || follower.attack) continue;
      // Formation-anchored role spacing: ranged/mages hold slightly behind front line
      const slotGoal = goals[i - 1] ?? leader.pos;
      const distToSlot = Math.hypot(slotGoal.gx - follower.pos.gx, slotGoal.gy - follower.pos.gy);
      if (distToSlot > 0.45) {
        const runner = war.followers[follower.id] ?? (war.followers[follower.id] = new FormationFollower());
        const nextPos = runner.step(
          follower.pos,
          slotGoal,
          (follower.stats.moveSpeed * dt) / 1000,
          war.room,
        );
        if (nextPos.gx !== follower.pos.gx || nextPos.gy !== follower.pos.gy) {
          follower.facing = facingFromGridDelta(nextPos.gx - follower.pos.gx, nextPos.gy - follower.pos.gy, follower.facing);
          follower.pos = nextPos;
          follower.state = 'walk';
          follower.walkMs += dt;
        }
      }
    }
  }

  // Enemy guild troops march toward the central crystal when idle
  const livingEnemies = war.encounter.actors.filter(
    (a) => a.team === 'crypt' && a.id !== 'crystal-seal' && a.state !== 'dead' && a.state !== 'gone',
  );
  const stopDist = war.crystal.owner === 'enemy' ? 2.2 : 1.1;
  for (const enemy of livingEnemies) {
    if (enemy.state !== 'idle' || enemy.attack) continue;
    const d = Math.hypot(war.crystal.pos.gx - enemy.pos.gx, war.crystal.pos.gy - enemy.pos.gy);
    if (d <= stopDist) continue;
    const runner = war.enemyFollowers[enemy.id] ?? (war.enemyFollowers[enemy.id] = new FormationFollower());
    const nextPos = runner.step(
      enemy.pos,
      war.crystal.pos,
      (enemy.stats.moveSpeed * dt) / 1000,
      war.room,
    );
    if (nextPos.gx !== enemy.pos.gx || nextPos.gy !== enemy.pos.gy) {
      enemy.facing = facingFromGridDelta(nextPos.gx - enemy.pos.gx, nextPos.gy - enemy.pos.gy, enemy.facing);
      enemy.pos = nextPos;
      enemy.state = 'walk';
      enemy.walkMs += dt;
    }
  }
}

export function stepGuildWar(war: GuildWarState, dt: number = STEP_MS): void {
  if (war.phase !== 'fighting') return;

  war.remainingMs = Math.max(0, war.remainingMs - dt);
  stepEncounter(war.encounter, dt);
  stepCrystalSeal(war);
  stepRespawns(war, dt);
  stepHybridMovement(war, dt);

  // Passive crystal regen aura + opponent Guild HP drain
  if (war.crystal.owner !== 'neutral') {
    const drain = (GUILD_WAR_CONSTANTS.guildHpDrainPerSec * dt) / 1000;
    if (war.crystal.owner === 'player') {
      war.enemyGuildHp = Math.max(0, war.enemyGuildHp - drain);
    } else {
      war.playerGuildHp = Math.max(0, war.playerGuildHp - drain);
    }

    const ownerTeam = war.crystal.owner === 'player' ? 'hero' : 'crypt';
    const regen = (GUILD_WAR_CONSTANTS.crystalAuraRegenPerSec * dt) / 1000;
    for (const a of war.encounter.actors) {
      if (a.team !== ownerTeam || a.id === 'crystal-seal' || a.state === 'dead' || a.state === 'gone') continue;
      const d = Math.hypot(a.pos.gx - war.crystal.pos.gx, a.pos.gy - war.crystal.pos.gy);
      if (d <= GUILD_WAR_CONSTANTS.crystalAuraRadius && a.hp < a.stats.maxHp) {
        a.hp = Math.min(a.stats.maxHp, a.hp + regen);
      }
    }
  }

  // Victory / Defeat evaluation
  if (war.enemyGuildHp <= 0) {
    war.enemyGuildHp = 0;
    war.winner = 'player';
    war.phase = 'victory';
  } else if (war.playerGuildHp <= 0) {
    war.playerGuildHp = 0;
    war.winner = 'enemy';
    war.phase = 'defeat';
  } else if (war.remainingMs <= 0) {
    war.winner = war.playerGuildHp >= war.enemyGuildHp ? 'player' : 'enemy';
    war.phase = war.winner === 'player' ? 'victory' : 'defeat';
  }
}
