import { REAPER_SCYTHE_GRIPS } from './class/reaper';
import { REFLECT_DAMAGE_CAP_PCT } from './randomOptions';
import { NEW_ACTIVE_IDS, NEW_SKILL_IDS } from './newSkillIds';
import { emitNewSkillFx, newSkillAfterHit, newSkillDamageMultiplier, newSkillHealthChanged, releaseNewSkill,
  newSkillAt, stepNewSkills, newSkillBaseAmount, inCenteredSquare, GRAND_SLAM_RADIUS, POTION_PITCHER_WIDTH,
  POTION_PITCHER_AUTO_HP, THORN_GUARD_MELEE_REDUCTION, dragonsBloodBonuses,
  type NewSkillFx, type NewSkillHooks, type NewSkillQueue, type NewSkillStatus } from './newSkills';
import { newSkillManifests } from './newSkillArt';
import { LANTERN_KITS, SKELETON_WARRIOR_ANIM, isLanternClass, lanternAction, type LanternClass } from './class/lanternhood';
import { LANTERN_AREAS, LANTERN_ULTIMATES, lanternBark, chooseLanternSkill, clearLantern, lanternBlessedMpReducePct, lanternCastSpeedBonusPct, lanternChill, lanternCurse, lanternDeath,
  lanternDr, lanternFrozenHeartCritPct, lanternFx, lanternGravebindWeakenPct, lanternPrisonSlow, lanternRooted, releaseLantern, stepLantern, summonAttack,
  summonHaste, type LanternEncounter, type LanternFx, type LanternState, type SkeletonSummon } from './lanternhoodCombat';
import { BLESSING_ID, BLESSING_DURATION_MS, blessingAtRank } from './priestBlessing';
import { DIVINE_RETRIBUTION, DIVINE_WARD_STATUS, divineWardProtection, type DivineWard } from './divineRetribution';
import youmuuArt from '../../assets/characters/samurai/modular/skills/youmuus-strike/effects.json';
import { DREAD_SKULL } from './dreadSkull';
import { GOLDEN_VERDICT } from './goldenVerdict';
import { CAROUSEL, DEATH_CAROUSEL, carouselAccuracyChance } from './deathCarousel';
import { HEAVEN_SHATTERING_FIST, fracturedArmorDefMultiplier, heavenFistSlowFactor } from './heavenShatteringFist';
import { LAST_REAPING, REAPING } from './lastReaping';
import { RUNAWAY_FORTUNE, brokenEquipmentDefMultiplier } from './runawayFortune';
import { CUTS, THOUSAND_CUTS } from './thousandCuts';
import { GALE_PRISM, GALE_PRISM_BARRAGE } from './galePrismBarrage';
import { STARPOINT, STARPOINT_CONSTELLATION } from './starpointConstellation';
import { PHANTOM_AMBUSH, PHANTOM_CLONE_AMBUSH, phantomAmbushAccuracyChance, phantomAmbushSlowFactor } from './phantomCloneAmbush';
import { TWIN_BREATH, TWIN_BREATH_CATACLYSM, scorchedArmorDefMultiplier } from './twinBreathCataclysm';
import { SERAPHIM, SERAPHIM_SANCTUARY } from './seraphimSanctuary';
import { BRIAR_MAELSTROM, BRIAR_THORN_MAELSTROM } from './briarThornMaelstrom';
import { GRAND_CROSS, GRAND_CROSS_CATHEDRAL } from './grandCrossCathedral';
import { RUNIC_CONVERGENCE, runicMdefMultiplier } from './runicConvergence';
import { ABYSSAL, ABYSSAL_DAMNATION } from './abyssalDamnation';
import { NINJA_REWORK, SHADOW_CLONE_TECHNIQUE, THUNDER_SEAL } from './ninjaSkills';
import { BRAWLER_REWORK, COMET_DRIVE, IRON_REVERSAL, METEOR_KNUCKLE } from './brawlerSkills';
import { AEGIS_REPRISAL, CRUSADER_REWORK, GUARDIANS_COVENANT, SANCTIFIED_BASTION } from './crusaderSkills';
import { DEADEYE_CANNON, GUNNER_REWORK, TRIGGER_RUSH } from './gunnerSkills';
import { GRAVEBIND_FIELD, NECROMANCER_REWORK, SOULBOUND_LEGION, WITHERING_BRAND } from './necromancerSkills';
import { ARCHER_REWORK, HORIZON_PIERCER, PREDATORS_TETHER, SKYFALL_ARROWSTORM, eagleEyeBonusPct } from './archerSkills';
import { LANTERN_BULWARK, OATHBLADE_FLURRY, WARDEN_REWORK } from './wardenSkills';
import { SAMURAI_REWORK, STILLWATER_DRAW } from './samuraiSkills';
import { BARD_REWORK, TEMPO_BREAK } from './bardSkills';
import { GLACIAL_CATACLYSM, glacialSnowflakeCells } from './glacialCataclysm';
import { TRINITY, TRINITY_SEVERANCE, trinityDefMultiplier, trinitySlowFactor } from './trinitySeverance';
import { HEAVENS_WRATH, WRATH } from './heavensWrath';
import { PETAL_TEMPEST, TEMPEST_DR, PETAL_WOUND_ASPD } from './petalTempest';
import { bodyRadius, NORMAL_BODY_RADIUS } from './bodyRadius';
export { bodyRadius };
import { CATASTROPHIC_REACTION, REACTION_BURN, REACTION_MDEF } from './catastrophicReaction';
import { SWORD_SLASH, SWORD_SLASH_AXES, SWORD_SLASH_COMBAT, type SwordSlashWave } from './swordSlash';
import { AEGIS_SAGE_ANIM, AEGIS_SAGE_CLIPS, AEGIS_SAGE_SOCKETS } from './class/aegisSage';
import { RETREAT_AUTO_RANGE, RETREAT_BY_CLASS, RETREAT_BY_ID, retreatProgress,
  type EmergencyRetreat, type RetreatProfile } from './emergencyRetreats';
import { ABSOLUTE_ZERO, absoluteZeroFootprint } from './absoluteZero';
import {
  VHAROK_SKILLS,
  VHAROK_TUNING,
  abyssalCleaveCells,
  chainsOfDamnationCells,
  earthbreakerCells,
  eclipseOfTheDamnedCells,
  hasSafeEscapeTile,
  phantomReapCells,
  soulHarvestCells,
  type VharokSkillId,
} from './abyssalReaper';
import { AREA_SKILLS, arcaneDownpourHitRange, DOWNPOUR_PROC_CHANCE, SAGE, sagePower, type SageCast, type ArcaneBarrier } from './aegisSageCombat';
import {
  announceUltimate, clearUltimates, devotionRedirect, isUltimate, makeUltimate, refreshUltimate, stepUltimates,
  ultimateTarget, petalTempestMoveFactor, type UltimateCast, type UltimateFxCue, type UltimateHooks, type UltimateId, type UltimateProcs,
} from './ultimateCombat';
import { isSoulBurstClass, SOUL_BURST_ACTION, SOUL_BURSTS, SOUL_BURST_DURATION, SOUL_BURST_ENABLED, SOUL_BURST_LEVEL, type SoulBurstClass, type SoulBurstState } from './soulburst/catalog';
import { clearSoulBursts, soulBurstReady, soulDomain, soulHealing, soulSlow, stepSoulBursts, type SoulBurstDot } from './soulburst/combat';
import { BOSS_STATUS, MIASMA_STATUS, activeExperimentalElixir, guardianAngelHealingMultiplier, skillStatusEffect, type DamageOverTime } from './statusEffects';
import { combatLevelGapPct } from './levelDifference';
import { attackSpeedMultiplier, BASE_CRIT_DAMAGE_PCT, hpRegenPerTick, manaRegenPerTick, REGEN_INTERVAL_MS } from './characters';
// Phaser-independent combat simulation for one room encounter.
// Advance it with fixed steps; the view only reads its state.
import {
  cardArmorPierce, cardAttackMultiplier, cardCritDamageMultiplier, cardDefenseMultiplier, cardHeavyHitReduction, cardOutgoingAtkCutPct,
  onCardDamageDealt, onCardDamageTaken, stepCardPassives, type CardCombatState,
} from './cardCombat';
import { BARD_ANIM, BARD_SKILL_CLIPS, BARD_SOUND_WAVE, CASTER_KITS, PROJECTILE, type BardSkillClip, type CasterId } from './class';
import { MERCHANT_ANIM, MERCHANT_SKILL_CLIPS, type MerchantSkillClip } from './class';
import type { GunnerShotCue } from './class/gunner';
import { ARCHER_ANIM, ARCHER_QUICKSTEP_MS, archerQuickstepAt, type ArcherShotCue } from './class/archer';
import { ROGUE_ANIM, ROGUE_SKILL_CLIPS, type RogueBasicClip, type RogueSkillClip } from './class';
import { FENCER_ANIM, FENCER_SKILL_CLIPS, lungeProgress, type FencerSkillClip } from './class/fencer';
import {
  ALCHEMIST_ANIM, ALCHEMIST_SKILL_CLIPS, BRAWLER_ANIM, BRAWLER_ATTACK_INDICES, BRAWLER_FLURRY_INDICES, BRAWLER_SKILL_CLIPS,
  CRUSADER_ANIM, CRUSADER_SKILL_CLIPS, DRAGOON_ANIM, DRAGOON_SKILL_CLIPS, SKYWARD_LEAP_CUES, GUNNER_ANIM, GUNNER_SKILL_CLIPS, NINJA_ANIM, NINJA_SKILL_CLIPS, REAPER_ANIM, REAPER_SKILL_CLIPS, SAMURAI_ANIM, SAMURAI_BASIC_CLIPS, SAMURAI_DOUBLE_SLASH, SAMURAI_CLIP_META, SAMURAI_SKILL_CLIPS,
  type AlchemistSkillClip, type BrawlerSkillClip, type CrusaderSkillClip, type DragoonSkillClip, type GunnerSkillClip, type NinjaSkillClip, type ReaperSkillClip, type SamuraiBasicClip, type SamuraiSkillClip,
} from './class';
import { CHARACTERS, type CombatStats } from './characters';
import { MONSTERS, type MonsterKind } from './monsters';
import {
  ARCHER_RULES, BASIC_SKILL, LIVE_SKILLS, SKILL_COMBAT_BY_ID, SKILL_TUNING, skillBaseCastMs, skillCastMs, skillCooldownMs, skillPower, skillBuildMultiplier,
  crimsonEclipseScaling, fencerExploitWeaknessScaling, fencerParryReductionPct, fencerPrecisionCritDamagePct, grimMomentumScaling, samuraiHeartseekerCritDamagePct,
  priestDevotionMp, wizardArcaneConduitMp, type SkillSpread, UNDEAD, SKILL_CAPS,
} from './combatSkills';
import { WARDEN_SKILL_CLIPS, type WardenSkillClip } from './class';
import { isEmergencyRetreatSkill, isSkillEnabled, SKILL_BY_ID, skillElement, skillHitCount } from './skills';
import { FIELD_BASIC_AIM, fieldSkillAutomatic, manualFieldMovement, type FieldControl, type FieldSkillAim } from './fieldControls';
import { elementPct, MONSTER_SKILL_ELEMENTS, resolveAttackElement, type Element } from './elements';
import { CRIT_DEFENSE_CAP_PCT, MATCHUP_DAMAGE_CAP_PCT } from './equipment';
import type { ClipDef } from './clips';
import { WARDEN_ANIM } from './class';
import { DIRECTIONS, clipLengthMs, frameAt, impactTimeMs, strikeTimings, type ActorAnimDef, type Direction } from './clips';
import { facingFromGridDelta, facingFromScreenDelta, project, screenDeltaToGrid, type GridPoint } from './iso';
import { findPath, findPath8, smoothPath, walkSegmentClear } from './pathing';
import { nextRandom } from './rng';
import { affixBonuses, affixProc, ENCHANT_PROCS, type AffixId } from './enchanting';
import { SERPENT_COMBAT, SERPENT_KIT, type SerpentElement } from './serpent';
import { cellCenter, cellKey, cellOf, CRYPT_ROOM, fitsFootprint, floorCells, isFloor, type Cell, type RoomDef } from './room';
import { castSpeedWithHaste, effectiveCastMs, recruitStats } from './troops';
import { fitFormationPattern, formationPoint, isSingleFile, type FormationCell } from './formationPattern';

export type { CombatStats } from './characters';

export const STEP_MS = 1000 / 60;

export type Team = 'hero' | 'crypt';
/** `leaving`: walking out through the entrance after a victory. `gone`: left the room. */
export type ActorState = 'idle' | 'walk' | 'attack' | 'dead' | 'leaving' | 'gone';

export interface AttackInProgress {
  carouselFacing?: Direction;
  lanternCenter?: GridPoint;
  dreadSkull?: { origin: GridPoint; facing: Direction };
  id: number;
  targetId: string;
  elapsedMs: number;
  deathArrival?: { from: GridPoint; to: GridPoint; facing: Direction; wakeStarted?: boolean };
  impactMs: number;
  lengthMs: number;
  /** Attack speed factor: clip time runs this many times faster than real time. */
  timeScale: number;
  /** Speed factor up to the impact/release frame (Cast Speed for spells, else attack speed). */
  windupScale: number;
  /** Unscaled clip time of the impact/release frame. */
  impactClipMs: number;
  /** Channeling cast-bar duration before release (> 0 for cast-time skills). */
  castMs: number;
  hitApplied: boolean;
  /** Class skill this attack performs, or null for the basic attack. */
  skillId: string | null;
  /** Warden skills play their own body clip. */
  skillClip: WardenSkillClip | null;
  /** Bard skills play their own body/cuff/hand-gear clip. */
  bardSkillClip?: BardSkillClip | null;
  /** Merchant skills play their own body/cuff/hand-axe clip. */
  merchantSkillClip?: MerchantSkillClip | null;
  /** Rogue skills play their own body/cuff/hand-gear clip. */
  rogueSkillClip?: RogueSkillClip | null;
  rogueBasicClip?: RogueBasicClip;
  ninjaSkillClip?: NinjaSkillClip | null;
  brawlerSkillClip?: BrawlerSkillClip | null;
  crusaderSkillClip?: CrusaderSkillClip | null;
  gunnerSkillClip?: GunnerSkillClip | null;
  reaperSkillClip?: ReaperSkillClip | null;
  dragoonSkillClip?: DragoonSkillClip | null;
  samuraiSkillClip?: SamuraiSkillClip | null;
  samuraiBasicClip?: SamuraiBasicClip;
  sageCast?: { windupMs: number; center: GridPoint };
  alchemistSkillClip?: AlchemistSkillClip | null;
  /** Fencer skills play their own cuff and hand-gear clip. */
  fencerSkillClip?: FencerSkillClip | null;
  /** Piercing Lunge root motion along the locked facing. */
  feint?: { center: GridPoint; radius: number; angle: number; sweep: number; progress: number; ghosts: number; blocked: boolean };
  lunge?: { from: GridPoint; dir: GridPoint; length: number };
  iaido?: { chargeMs: number; dashMs: number; from: GridPoint; aim: GridPoint; dashed: boolean; hits: Map<string, GridPoint>; stillwater?: boolean; stillwaterPower?: number };
  /** Element and aim chosen when the serpent starts its cast. */
  serpentCast?: { element: SerpentElement; aim: GridPoint };
  /** Locked target area for boss AoE casts (Solar Rupture / Sporefall Bloom / Glacial Shatter / Amber-Pyre Rupture), marked on cast start. */
  kharokCast?: { skillId: 'solar-rupture' | 'sporefall-bloom' | 'glacial-shatter' | 'amber-pyre-rupture'; center: GridPoint; cells: { gx: number; gy: number }[] };
  voidWindup?: true;
  swordSlashFacing?: Direction;
  youmuu?: { from: GridPoint; to: GridPoint; facing: Direction; dashMs: number; started: boolean; landing?: GridPoint };
  absoluteZero?: { startedAt: number; cells: GridPoint[] };
  vharokCast?: { skillId: VharokSkillId; startedAt: number; cells: { gx: number; gy: number }[]; origin: GridPoint; targetPos: GridPoint };
  vharokPhaseTransition?: { startedAt: number };
  vharokBasicVariant?: 'slash' | 'hook';
  /** Locked target area for Storm Rain, marked on the ground when casting starts. */
  stormTarget?: { id: number; center: GridPoint; cells: { gx: number; gy: number }[] };
  fieldAim?: GridPoint;
  /** Configured attack cues and the index of the current strike. */
  strikes?: { times: number[]; index: number };
}

export interface Combatant {
  /** Neutral to the party until a player attack reaches this monster. */
  awaitingProvocation?: boolean;
  newSkillStatus?: NewSkillStatus;
  lantern?: LanternState;
  summon?: SkeletonSummon;
  ultimatePoseId?: number;
  soulBurst?: SoulBurstState;
  soulBurstDot?: Map<SoulBurstClass, SoulBurstDot>;
  soulBurstHaste?: number;
  stunResistUntilMs?: number;
  chemicalMdefUntilMs?: number;
  chemicalBurns?: DamageOverTime[];
  ultimateChillUntilMs?: number;
  ultimateBleed?: DamageOverTime | null;
  petalTempestUntilMs?: number;
  deathCarouselUntilMs?: number;
  carouselAccuracyUntilMs?: number;
  deathsCurseUntilMs?: number;
  thousandCutsUntilMs?: number;
  thousandCutsHiddenUntilMs?: number;
  starpointUntilMs?: number;
  starpointHiddenUntilMs?: number;
  deepWoundUntilMs?: number;
  heavenFistUntilMs?: number;
  twinBreathUntilMs?: number;
  skywardDrUntilMs?: number;
  dragonrendWeakenUntilMs?: number;
  fracturedArmorUntilMs?: number;
  brokenEquipmentUntilMs?: number;
  heavyOverheadDefUntilMs?: number;
  goldenCrushingDefUntilMs?: number;
  bullionCritDmgUntilMs?: number;
  contagionReadyAtMs?: number;
  covenantWeakenUntilMs?: number;
  seraphicDrUntilMs?: number;
  venomfangReadyAtMs?: number;
  emberglassDrUntilMs?: number;
  scorchedArmorUntilMs?: number;
  heavenFistSlowUntilMs?: number;
  phantomAmbushAccuracyUntilMs?: number;
  phantomAmbushSlowUntilMs?: number;
  seraphimDrUntilMs?: number;
  briarSlowAspdUntilMs?: number;
  grandCrossDrUntilMs?: number;
  grandCrossAllyDrUntilMs?: number;
  trinityDrUntilMs?: number;
  trinitySlowUntilMs?: number;
  trinityDefShredUntilMs?: number;
  wrathElectrocuteUntilMs?: number;
  wrathMdefIgnoreOnce?: boolean;
  runicMdefShredUntilMs?: number;
  petalWoundUntilMs?: number;
  grimReaper?: { level: number; untilMs: number; spent: Set<number>; carry: number; castId: number };
  cardCombat?: CardCombatState;
  id: string;
  name: string;
  team: Team;
  /** Authored only for monsters that participate in the level gap rule. */
  monsterLevel?: number;
  /** Latest saved troop level for the gap rule. Other stats can stay snapshotted. */
  levelGapTroopLevel?: number;
  /**
   * Guild War Crystal Seal only: who holds it. Every team except the owner may attack it,
   * so a neutral seal is open to both sides. `team` mirrors the owner (neutral reads as crypt).
   */
  sealOwner?: Team | 'neutral';
  /** Guild War Crystal Seal only: team of the last attacker, which captures it on the killing blow. */
  sealLastHitBy?: Team;
  /** The training target stays anchored and records damage at full HP. */
  trainingDummy?: true;
  anim: ActorAnimDef;
  stats: CombatStats;
  pos: GridPoint;
  facing: Direction;
  hp: number;
  mp: number;
  state: ActorState;
  /** Time spent in the current state. */
  stateMs: number;
  /** Walk-cycle phase; preserved across facing changes while walking. */
  walkMs: number;
  /** Time spent unable to close in on a crowded melee target; enables retarget/soft compression. */
  blockedMs?: number;
  /** Chosen tangential flank direction (+1 or -1) while orbiting allies around a target. */
  flankSign?: 1 | -1;
  cooldownMs: number;
  /** Simulation time of the last melee impact or projectile release. */
  lastAttackActivationMs: number | null;
  attack: AttackInProgress | null;
  attacksStarted: number;
  /** Set on victory when troops withdraw: waypoints to the entrance, then the doorway. */
  exitPath: GridPoint[] | null;
  /** Casters release a projectile at the cue instead of striking. */
  caster: CasterId | null;
  /** Bard uses modular cuff + hand-gear sheets and lute projectiles/songs. */
  bard?: boolean;
  /** Merchant uses modular 64x64 cuff + hand-axe sheets and appraisal/coin skills. */
  merchant?: boolean;
  /** Rogue uses modular 48x48 cuff + dual-dagger sheets and blink/crit skills. */
  rogue?: boolean;
  ninja?: boolean;
  brawler?: boolean;
  crusader?: boolean;
  gunner?: boolean;
  archer?: boolean;
  archerSlow?: { factor: number; untilMs: number };
  archerPoisePct?: number;
  emergencyRetreat?: EmergencyRetreat;
  retreatAvoidWarnings?: string[];
  archerRetreat?: { from: GridPoint; to: GridPoint; elapsedMs: number };
  archerQuickstepBonusUntilMs?: number;
  archerEagleEyeBasicHits?: number;
  archerEagleEyeMpReadyAtMs?: number;
  archerMark?: { bonusPct: number; untilMs: number; sourceId?: string };
  deathMark?: { bonusPct: number; allyBonusPct: number; sourceId: string; untilMs: number };
  /** Active Death Mark owners (ownerId -> untilMs) so multiple Samurais never stack marks. */
  deathMarks?: Map<string, number>;
  /** Saved Heartseeker skill level (1–10) for Samurai. */
  samuraiHeartseekerLevel?: number;
  reaper?: boolean;
  dragoon?: boolean;
  samurai?: boolean;
  samuraiNextHand?: SamuraiBasicClip;
  rogueNextHand?: RogueBasicClip;
  /** Sacred Mark (Silenctum): per-Priest expiry (priestId -> untilMs) granting +15% Holy damage from that Priest. */
  sacredMarks?: Map<string, number>;
  /** Purifying Light: fixed 15% DR for 4s (combined via strongest-wins Priest DR). */
  purifyingDrUntilMs?: number;
  /** Priest Devotion passive level (0–10), 2s ICD, and triggered cast IDs. */
  priestDevotionLevel?: number;
  devotionReadyAtMs?: number;
  devotionTriggeredCasts?: Set<number>;
  /** Wizard Ignite per-caster expiry (wizardId -> untilMs) for Meteor Storm's +15% bonus. */
  ignitedBy?: Map<string, number>;
  /** Wizard Arcane Conduit level (0–10), regular active cast counter, and 4s ICD. */
  wizardConduitLevel?: number;
  wizardConduitCasts?: number;
  wizardConduitReadyAtMs?: number;
  /** Storm Rain: once-per-target-per-cast freeze roll tracking (attackId -> Set<targetId>). */
  stormFreezeRolledByAttack?: Map<number, Set<string>>;
  guardianAngelUntilMs?: number;
  killingIntentUntilMs?: number;
  bladeRhythm?: { speedPct: number; untilMs: number };
  alchemist?: boolean;
  /** Fencer: rapier duelist with Exposed marks, parries and ripostes. */
  fencer?: boolean;
  /** Exploit Weakness: consecutive basic thrusts landed on one target. */
  fencerChain?: { targetId: string; count: number };
  /** Exposed (set by a Fencer): that Fencer deals flat bonus physical damage to this target. */
  exposed?: { sourceId: string; maxHpPct: number; atkCapMul: number; untilMs: number };
  fencerSkillLevels?: { exploit: number; precision: number; parry: number };
  exposedProcByAttack?: Map<number, Set<string>>;
  enGarde?: { untilMs: number; speedPct: number; critPct: number; damagePct: number };
  /** Masterful Parry internal cooldown. */
  parryReadyAt?: number;
  /** Piercing Lunge kill refund lockout. */
  lungeRefundReadyAt?: number;
  feintEvasionUntilMs?: number;
  /** Riposte guard: cuts the next opposing hit, counters the attacker. */
  bladeReversal?: { attacker: string; attackId: number; started: number; untilMs: number; blocked: boolean };
  scarletBleed?: DamageOverTime | null;
  riposte?: { attackerId: string; reductionPct: number; untilMs: number; hitTaken: boolean };
  arcaneWisdomCharges?: number;
  enlightenment?: { untilMs: number; matkPct: number; manaPct: number };
  runicSlow?: { untilMs: number; factor: number };
  resistanceFlashAt?: number;
  alchemistCasts?: number;
  experimentalElixirUntilMs?: number;
  alchemistHaste?: { speedPct: number; untilMs: number };
  miasmaDebuff?: { armorShredPct: number; untilMs: number };
  poison?: DamageOverTime | null;
  /** Equipped weapon item ID snapshotted from progression. */
  equippedWeaponId?: string | null;
  /** Enemies: which kit they use, and whether they're a boss. */
  monster: MonsterKind | null;
  boss: 'mini' | 'mvp' | 'field' | null;
  /** Enemies: cumulative HP damage dealt per non-summon hero ID (for drop-level credit). */
  damageByHero?: Record<string, number>;
  serpentCastReadyAt?: number;
  serpentRelease?: { t: number; facing: Direction; origin: GridPoint };
  kharokCastReadyAt?: number;
  /** Optional active/cooling-down class skills shown alongside the basic attack icon. */
  skillStates?: SkillCastState[];
  /** Cooldowns that continue after the skill is removed from the live loadout. */
  unequippedSkillCooldowns?: Map<string, SkillCastState>;
  /** Skill power multipliers snapshotted from saved skill levels (1 = level 1). */
  skillPower: Record<string, number>;
  basicSkillId?: string;
  /** Absorbs damage before HP (Sanctuary, Arcane Ward, Inspiring Aura). */
  shield: { amount: number; untilMs: number; skillId: string; soulBurstSource?: string } | null;
  enchantShield?: { amount: number; untilMs: number };
  enchantFrost?: { slowPct: number; untilMs: number };
  enchantBurn?: Map<string, { damage: number; nextMs: number; ticks: number }>;
  enchantRadiance?: { power: number; untilMs: number };
  enchantRupture?: Partial<Record<'def' | 'mdef', { power: number; untilMs: number }>>;
  enchantMomentum?: { attacks: Set<number>; firstAttackId: number; untilMs: number };
  enchantReadyAt?: Partial<Record<AffixId, number>>;
  lifestealRemainder?: number;
  deathArrivalGuardUntilMs?: number;
  lastReapingDrUntilMs?: number;
  bloodPact?: { untilMs: number; remainder: number };
  spellLifestealByCast?: Map<number, { rawHeal: number; healed: number }>;
  /** Saved Grim Momentum skill level (0–5) for Reaper. */
  reaperGrimLevel?: number;
  /** Saved Crimson Eclipse skill level (0–5) for Reaper. */
  reaperEclipseLevel?: number;
  /** Crimson Awakening cast counter (0–2); resets to 0 and activates a 5s buff on the 3rd cast. */
  crimsonAwakeningStacks?: number;
  /** Timestamp until which Crimson Awakening's +30–50% Crimson Eclipse damage buff is active. */
  crimsonAwakeningUntilMs?: number;
  /** Grim debuff stacks applied by Reaper owners, keyed by owning Reaper actor id. */
  grimDebuffs?: Map<string, { stacks: number; untilMs: number }>;
  /** Pre-impact Grim stack snapshot per skill cast (attackId -> targetId -> stacks). */
  grimSnapshotByCast?: Map<number, Map<string, number>>;
  /** Targets that already received a Grim stack from a given skill cast (attackId -> Set<targetId>). */
  grimAppliedByCast?: Map<number, Set<string>>;
  /** Lantern Guard: reduces the next hit. */
  guard: { reduction: number; untilMs: number } | null;
  /** Battle Song: temporary Attack Speed and Cast Speed bonus. */
  grandSymphony?: {
    castId: number; untilMs: number; nextTickMs: number; tickMs: number;
    damagePct: number; reductionPct: number; manaPerTick: number;
  };
  dragonsSpiritUntilMs?: number;
  swordSlashUntilMs?: number;
  /** Samurai Stillwater Draw self-buff: next Crimson Iaido within 5s charges in 0.8s and gains +40% ATK. */
  stillwaterDraw?: { untilMs: number; power: number } | null;
  /** Warden Lantern Bulwark / Shielded Lunge: 15% personal DR for 3s. */
  wardenBulwarkDrUntilMs?: number;
  /** Warden Ember Resolve: pending 1-time HP/MP restore on Lantern Guard shield absorption. */
  lanternGuardEmberPending?: boolean;
  divineWard?: DivineWard;
  greedCoatUntilMs?: number;
  blessingRank?: number;
  blessing?: { source: string; untilMs: number; damagePct: number; movePct: number };
  harmonicResonanceUntilMs?: number;
  eternalSymphonyActive?: boolean;
  divineBastionActive?: boolean;
  sovereignDragonfallDrUntilMs?: number;
  glacialRiposteReadyAtMs?: number;
  songBuff?: { attackSpeedPct: number; castSpeedPct: number; moveSpeedPct?: number; untilMs: number;
    tailwind?: { startedAt: number; extended: boolean } } | null;
  /** Hymn of Focus: bonus crit chance. */
  focusBuff?: { critChancePct: number; untilMs: number } | null;
  /** Discord: reduces outgoing damage. */
  discordDebuff?: { reductionPct: number; untilMs: number } | null;
  /** Per-Bard Discord expiry (bardId -> untilMs) for Resonant Chord's +20% bonus damage. */
  bardDiscordBy?: Map<string, number>;
  /** Encore: completed regular active cast counter and 4s ICD timestamp. */
  bardEncoreCasts?: number;
  bardEncoreReadyAtMs?: number;
  /** Inspiring Aura: per-recipient 15s internal cooldown timestamp. */
  inspiringAuraReadyAtMs?: number;
  /** Tempo Break: reduces ASPD and Cast Speed (15% normal, 8% bosses) for 4s; persists through damage. */
  tempoBreak?: { untilMs: number; aspdCutPct: number; castCutPct: number } | null;
  /** Appraise Weakness: target takes bonus damage until expiry. */
  appraiseMark?: { bonusPct: number; untilMs: number } | null;
  /** Coin Burst: freezes actor movement and attacks until expiry. */
  stunUntilMs?: number | null;
  /** Chains of Damnation: roots movement without preventing attacks or casts. */
  rootUntilMs?: number | null;
  /** Alternates Vharok's Reaper Slash and Hook Cleave basic animations. */
  regentBasic?: 'attack' | 'attack-thrust' | 'attack-slam';
  regentCastTail?: true;
  vharokLastBasic?: 'slash' | 'hook';
  /** Freeze status: stops actor movement and attacks until expiry (bosses immune). */
  freezeUntilMs?: number | null;
  freezeSkillId?: string;
  /** Rogue Evasion: reduces incoming damage after landing a crit (20% for 2s, 4s global ICD). */
  evasion?: { reduction: number; untilMs: number } | null;
  rogueEvasionReadyAtMs?: number;
  rogueEvasionAttackId?: number;
  /** Rogue Lethality: 1s global ICD and max 1 proc per attack cycle/cast. */
  rogueLethalityReadyAtMs?: number;
  rogueLethalityAttackId?: number;
  /** Rogue Death's Feint: +20 pp evasion for 2.5s and +25% ATK on next successful Backstab within 4s. */
  deathsFeintEvasionUntilMs?: number;
  deathsFeintEmpowerUntilMs?: number;
  /** Shadow Star bleed DoT. */
  bleed?: DamageOverTime | null;
  /** Shadow Clone Technique: 2 non-colliding clones echoing up to 5 basic/regular skill hits. */
  shadowClones?: {
    startedAt: number;
    untilMs: number;
    charges: number;
    power: number;
    lastEchoAt?: number;
    lastEchoTarget?: GridPoint;
    echoedAttackIds: Set<number>;
  } | null;
  /** Ninpou: Thunder Seal mark on enemy (6s; consumed by Ninpou Flame -> Overload or Shadow Star -> Shadow Discharge). */
  thunderSeal?: { sourceId: string; untilMs: number; power: number } | null;
  caltropsSlowUntilMs?: number;
  thunderSealSlowUntilMs?: number;
  /** Shadow Reflex MP recovery tracker (4th basic attack or 3rd offensive Ninpou cast, shared 2s ICD). */
  shadowReflex?: { basicHits: number; ninpouCasts: number; mpReadyAtMs: number; countedNinpouAttacks: Set<number> };
  /** Crusader Enrage Call taunt + DR. */
  taunt?: { targetId: string; untilMs: number } | null;
  crusaderDr?: { reduction: number; untilMs: number } | null;
  /** Brawler Counter Stance hit counter & Gunner Quick Reload shot counter. */
  hitsTakenForCounter?: number;
  counterStanceReadyAtMs?: number;
  basicShotsFired?: number;
  /** Brawler Combo Rhythm shared Momentum resource (0..6 stacks, 8s duration). */
  brawlerMomentum?: { stacks: number; untilMs: number; countedAttacks: Set<number> } | null;
  /** Brawler Iron Reversal stance: 25% DR + 15% ASPD + 1 empowered counterattack. */
  ironReversal?: { untilMs: number; counterReady: boolean; power: number } | null;
  /** Crusader Guardian's Covenant: 6s following aura (3.5t), 6% Max HP shield once/ally, 25% damage interception (cap 25% Crusader Max HP, stops at 20% HP). */
  guardiansCovenant?: {
    untilMs: number;
    power: number;
    remainingCap: number;
    shieldedAllies: Set<string>;
  } | null;
  /** Crusader Stored Retribution: divine energy stored from shield absorptions & Covenant interceptions (cap 10% Max HP, 8s). */
  crusaderRetribution?: { amount: number; untilMs: number } | null;
  bastionOfFaithDisarmed?: boolean;
  retributionProcReadyAtMs?: number;
  retributionMpReadyAtMs?: number;
  /** Aegis Reprisal debuff: reduces enemy physical damage by 15% for 4s. */
  aegisPhysWeakenUntilMs?: number | null;
  /** Gunner Quick Reload shared cartridge system (start 2, max 6, +1 per 2 successful basic attack cycles). */
  gunnerCartridges?: number;
  gunnerBasicCycles?: number;
  gunnerQuickReloadMpReadyAtMs?: number;
  gunnerCountedBasics?: Set<number>;
  /** Gunner Trigger Rush self-buff: +25% ASPD for 5s, plus up to 5 empowered follow-up shots (45% ATK, crittable). */
  triggerRush?: {
    untilMs: number;
    followUpShots: number;
    power: number;
    echoedBasics: Set<number>;
  } | null;
}

export interface SkillCastState {
  skillId: string;
  cooldownMs: number;
  remainingMs: number;
  lastActivationMs: number | null;
}

/** A spell in flight. Damage and crit values are snapshotted at release. */
export interface Projectile {
  groundAim?: GridPoint;
  duelAim?: GridPoint;
  id: number;
  attackId: number;
  source: string;
  /** Keep a wild monster's level and boss status if it despawns before contact. */
  releasedMonsterLevel?: number;
  releasedMonsterBoss?: boolean;
  target: string;
  kind: CasterId | 'bard' | 'ninja' | 'gunner' | 'archer' | 'alchemist' | 'aegis-sage' | 'dustwisp' | 'gloomspore-puffball' | 'cryowisp' | 'lanternshade' | 'samurai';
  /** Which sprite flies. */
  visual: 'wizard' | 'priest' | 'firebolt' | 'radiant' | 'sound-wave' | 'discord' | 'shuriken' | 'shadow-star' | 'shuriken-sparks' | 'bullet' | 'armor-piercing-bullet' | 'sand-bolt' | 'spore-bolt' | 'ice-lance' | 'amber-hex-bolt'
  | 'archer-arrow' | 'archer-pinning-arrow' | 'archer-piercing-arrow' | 'scarlet-main' | 'scarlet-off'
  | 'basic-flask' | 'miasma-flask' | 'tonic-flask' | 'volatile-flask' | 'catalytic-flask' | 'gold-dart' | 'ward-ring';
  healAmount?: number;
  weaponId?: string | null;
  skillId: string | null;
  origin?: GridPoint;
  /** Tiles per second. */
  speed: number;
  /** Damage multiplier against undead targets (Radiant Bolt). */
  undeadMul: number;
  /** Optional debuff applied on contact (Discord). */
  debuff?: { reductionPct: number; durationMs: number };
  /** Optional bleed applied on contact (Shadow Star). */
  bleed?: { damage: number; durationMs: number };
  /** Optional AoE stun + damage burst on contact (Shuriken Sparks). */
  aoeStun?: { spread: SkillSpread; stunMs: number };
  /** True for Armor-Piercing Round (ignores guard and shields). */
  ignoreDefense?: boolean;
  contactHits?: number;
  pierce?: {
    end: GridPoint;
    origin?: GridPoint;
    hitIds: string[];
    team: Team;
    maxHits?: number;
    secondaryDamage?: number;
    widthRadius?: number;
  };
  pos: GridPoint;
  /** Grid distance travelled so far (for the view's interpolation). */
  travelled: number;
  lifetimeMs: number;
  damage: number;
  critChancePct: number;
  critDamagePct: number;
}

export interface SageShotCue {
  pos: GridPoint;
  socket: { x: number; y: number };
  visual: 'gold-dart' | 'ward-ring';
}

export type EncounterEvent =
  | NewSkillFx
  | LanternFx
  | { t: number; type: 'skill-activate'; actor: string; skillId: string }
  | { t: number; type: 'arena-stun'; target: string; durationMs: number; skillId?: string }
  | { t: number; type: 'sage-release'; source: string; target: string; skillId: string; center: GridPoint; empowered: boolean; facing: Direction; position: GridPoint }
  | { t: number; type: 'mana-restore'; source: string; actor: string; target: string; amount: number }
  | { t: number; type: 'mystic-resistance'; target: string }
  | UltimateFxCue
  | { t: number; type: 'ultimate-end'; castId: number; skillId: UltimateId; cancelled: boolean }
  | { t: number; type: 'ultimate-cost'; actor: string; amount: number; cost: 'redirect' | 'drain' }
  | { t: number; type: 'attack-start'; attackId: number; attacker: string; target: string; facing: Direction }
  | {
    t: number; type: 'hit'; attackId: number; attacker: string; target: string;
    /** Nominal damage of the strike. */
    damage: number;
    /** HP actually removed (damage clamped by the target's remaining HP). */
    hpLost: number;
    hpAfter: number;
    /** True when the seeded crit roll succeeded; damage already includes the multiplier. */
    critical: boolean;
    /** Attack element of the hit (opposing hits only). */
    element?: Element;
    /** Element table percentage against the target, set only when it differs from 100. */
    elementPct?: number;
    /** Set when a projectile delivered the hit. */
    projectileId?: number;
    /** Set when a class skill delivered the hit. */
    skillId?: string;
    samuraiBasicClip?: SamuraiBasicClip;
    rogueThrust?: { clip: RogueBasicClip; facing: Direction; origin: GridPoint; timeScale: number };
    /** Damage prevented by Lantern Guard or a shield. */
    blocked?: number;
    /** True when target had an active Appraise Weakness mark. */
    appraised?: boolean;
  }
  | {
    t: number; type: 'dodge'; attackId: number; attacker: string; target: string;
    projectileId?: number; skillId?: string;
  }
  | { t: number; type: 'cast-release'; attackId: number; caster: string; target: string; projectileId: number; skillId?: string; gunnerShot?: GunnerShotCue; archerShot?: ArcherShotCue; sageShot?: SageShotCue }
  | { t: number; type: 'archer-volley'; source: string; center: GridPoint }
  | { t: number; type: 'skyfall-arrowstorm-start'; id: number; source: string; center: GridPoint; untilMs: number }
  | { t: number; type: 'skyfall-arrowstorm-wave'; source: string; center: GridPoint; waveIndex: number }
  | { t: number; type: 'horizon-piercer-hit'; source: string; target: string; at: GridPoint; longshot: boolean }
  | { t: number; type: 'predators-tether'; source: string; target: string; rooted: boolean; untilMs: number }
  | { t: number; type: 'lantern-bulwark-cast'; source: string; at: GridPoint; untilMs: number; taunted: string[] }
  | { t: number; type: 'oathblade-flurry'; source: string; facing: Direction; anyCrit: boolean; refundMs: number }
  | { t: number; type: 'death-arrival-start'; source: string; from: GridPoint; facing: Direction; windupMs: number }
  | { t: number; type: 'death-arrival-slash'; source: string; at: GridPoint; facing: Direction }
  | { t: number; type: 'blood-pact'; source: string; untilMs: number }
  | { t: number; type: 'archer-quickstep'; actor: string; from: GridPoint }
  | { t: number; type: 'archer-pinned' | 'archer-marked'; target: string; untilMs: number }
  | {
    t: number; type: 'serpent-windup' | 'serpent-release'; attackId: number; actor: string;
    facing: Direction; origin: GridPoint; aim: GridPoint; element: SerpentElement
  }
  | { t: number; type: 'projectile-expire'; projectileId: number; reason: 'target-lost' | 'lifetime' | 'encounter-over' | 'contact' }
  | { t: number; type: 'death'; actor: string }
  | { t: number; type: 'outcome'; winner: Team }
  | { t: number; type: 'left-room'; actor: string }
  | { t: number; type: 'wave-cleared'; wave: number }
  | { t: number; type: 'wave-start'; wave: number }
  /** A class skill begins (its windup) or, for instant reactions, takes effect. */
  | { t: number; type: 'skill-cast'; actor: string; skillId: string; target: string }
  | { t: number; type: 'mend-release'; healId: number; source: string; target: string; arriveMs: number }
  | { t: number; type: 'heal'; healId: number; source: string; target: string; skillId: string; amount: number; hpAfter: number }
  | { t: number; type: 'enchant-proc'; affix: AffixId; target: string }
  | { t: number; type: 'shield'; source: string; target: string; skillId: string; amount: number; untilMs: number }
  | { t: number; type: 'storm-windup'; stormId: number; source: string; skillId?: 'wizard-storm-rain' | 'wizard-meteor-storm'; center: GridPoint; cells: { gx: number; gy: number }[]; untilMs: number }
  | { t: number; type: 'storm-mark'; stormId: number; source: string; skillId?: 'wizard-storm-rain' | 'wizard-meteor-storm'; center: GridPoint; cells: { gx: number; gy: number }[] }
  | { t: number; type: 'storm-volley'; stormId: number; volley: number; skillId?: 'wizard-storm-rain' | 'wizard-meteor-storm' }
  | { t: number; type: 'priest-blessing'; source: string; targets: string[]; untilMs: number }
  | { t: number; type: 'battle-song'; source: string; targets: string[]; untilMs: number }
  | { t: number; type: 'discord-debuff'; source: string; target: string; untilMs: number }
  | { t: number; type: 'tempo-break-cast'; source: string; center: GridPoint; targets: string[]; untilMs: number }
  | { t: number; type: 'appraise-mark'; source: string; target: string; bonusPct: number; untilMs: number }
  | { t: number; type: 'coin-burst'; source: string; target: string; stunUntilMs: number }
  | { t: number; type: 'freeze'; source: string; target: string; skillId?: string; freezeUntilMs: number }
  | { t: number; type: 'sword-slash-release'; source: string; id: number; from: GridPoint; facing: Direction }
  | { t: number; type: 'sword-slash-contact'; target: string; at: GridPoint }
  | { t: number; type: 'divine-ward-block'; target: string; at: GridPoint; from: GridPoint; prevented: number }
  | { t: number; type: 'greed-combat-hit'; source: string; target: string;
      at: GridPoint; stunUntilMs?: number }
  | { t: number; type: 'greed-pop'; source: string; bonusMarks: number }
  | { t: number; type: 'evasion'; actor: string; untilMs: number; skillId: 'rogue-evasion' | 'rogue-shadow-step' }
  | { t: number; type: 'smoke-veil'; actor: string }
  | { t: number; type: 'bleed-tick'; source: string; skillId?: string; target: string; damage: number; hpAfter: number }
  | { t: number; type: 'spinning-kick'; actor: string }
  | { t: number; type: 'kharok-rupture-mark'; source: string; center: GridPoint; cells: { gx: number; gy: number }[]; warningMs: number }
  | { t: number; type: 'kharok-rupture-erupt'; source: string; center: GridPoint }
  | { t: number; type: 'mycelion-bloom-mark'; source: string; center: GridPoint; cells: { gx: number; gy: number }[]; warningMs: number }
  | { t: number; type: 'mycelion-bloom-erupt'; source: string; center: GridPoint }
  | { t: number; type: 'vaelthorn-pyre-mark'; source: string; center: GridPoint; cells: { gx: number; gy: number }[]; warningMs: number }
  | { t: number; type: 'vaelthorn-pyre-erupt'; source: string; center: GridPoint }
  | { t: number; type: 'void-singularity-windup'; source: string; cells: { gx: number; gy: number }[] }
  | { t: number; type: 'void-singularity-open'; center: GridPoint }
  | { t: number; type: 'void-singularity-collapse'; center: GridPoint }
  | { t: number; type: 'skarr-shatter-mark'; source: string; center: GridPoint; cells: { gx: number; gy: number }[]; warningMs: number }
  | { t: number; type: 'absolute-zero-windup'; source: string; attackId: number; cells: GridPoint[] }
  | { t: number; type: 'absolute-zero-impact'; source: string; cells: GridPoint[] }
  | { t: number; type: 'absolute-zero-thaw'; target: string }
  | { t: number; type: 'vharok-windup'; source: string; skillId: VharokSkillId; attackId: number; cells: { gx: number; gy: number }[]; origin: GridPoint; targetPos: GridPoint; windupMs: number }
  | { t: number; type: 'vharok-impact'; source: string; skillId: VharokSkillId; cells: { gx: number; gy: number }[]; origin: GridPoint; targetPos: GridPoint; hitTargets: GridPoint[]; healed: number }
  | { t: number; type: 'vharok-phase-transition'; source: string; at: GridPoint; durationMs: number }
  | { t: number; type: 'skarr-shatter-erupt'; source: string; center: GridPoint }
  | {
    t: number;
    type: 'warning-tiles';
    source: string;
    cells: { gx: number; gy: number }[];
    warningMs: number;
    tone?: 'danger' | 'solar' | 'poison' | 'frost' | 'arcane' | 'void' | 'ally';
    cancelOnDeath?: boolean;
  }
  | { t: number; type: 'counter-stance'; actor: string; target: string }
  | { t: number; type: 'enrage-call'; source: string; targets: string[]; untilMs: number }
  | { t: number; type: 'buckshot-blast'; source: string; shot: GunnerShotCue }
  | { t: number; type: 'quick-reload'; actor: string; shot: GunnerShotCue }
  | { t: number; type: 'gunner-backstep-fire'; source: string; shot: GunnerShotCue }
  | { t: number; type: 'grim-momentum'; actor: string }
  | { t: number; type: 'blood-harvest'; source: string }
  | { t: number; type: 'crimson-eclipse'; source: string }
  | { t: number; type: 'frozen-harvest'; source: string; at: GridPoint }
  | { t: number; type: 'blood-dominion'; source: string; at: GridPoint; radius: number; durationMs: number }
  | { t: number; type: 'sanctuary-aegis'; source: string; target: string; at: GridPoint; durationMs: number }
  | { t: number; type: 'eternal-sanctuary'; source: string; at: GridPoint; radius: number; durationMs: number }
  | { t: number; type: 'alchemical-overreaction'; source: string; at: GridPoint; radius: number }
  | { t: number; type: 'grand-reaction-mark'; source: string; target: string; at: GridPoint; durationMs: number }
  | { t: number; type: 'grand-reaction-blast'; source: string; at: GridPoint; radius: number }
  | { t: number; type: 'frostveil-ricochet'; source: string; target: string; from: GridPoint; to: GridPoint }
  | { t: number; type: 'celestial-arrowfall'; source: string; origin: GridPoint; aim: GridPoint; durationMs: number }
  | { t: number; type: 'harmonic-resonance'; source: string; targets: string[]; untilMs: number }
  | { t: number; type: 'eternal-symphony'; source: string; at: GridPoint; radius: number; durationMs: number }
  | { t: number; type: 'relentless-combination'; source: string; target: string; at: GridPoint }
  | { t: number; type: 'titans-final-impact'; source: string; at: GridPoint; radius: number }
  | { t: number; type: 'dawnbreakers-protection'; source: string; target: string; at: GridPoint }
  | { t: number; type: 'divine-bastion'; source: string; at: GridPoint; radius: number; durationMs: number }
  | { t: number; type: 'permafrost-shatter'; source: string; at: GridPoint; radius: number }
  | { t: number; type: 'boreal-collapse'; source: string; at: GridPoint }
  | { t: number; type: 'dragons-piercing-fang'; source: string; at: GridPoint; facing: Direction }
  | { t: number; type: 'sovereign-dragonfall'; source: string; at: GridPoint; radius: number }
  | { t: number; type: 'primordial-forest'; source: string; at: GridPoint; radius: number; durationMs: number }
  | { t: number; type: 'glacial-riposte'; source: string; target: string; at: GridPoint }
  | { t: number; type: 'thousandfold-execution'; source: string; target: string; at: GridPoint }
  | { t: number; type: 'overclocked-barrage'; source: string; target: string; from: GridPoint; to: GridPoint }
  | { t: number; type: 'sovereign-artillery'; source: string; at: GridPoint; radius: number }
  | { t: number; type: 'golden-crushing-blow'; source: string; at: GridPoint; radius: number }
  | { t: number; type: 'bullion-cataclysm'; source: string; at: GridPoint; radius: number }
  | { t: number; type: 'contagion-of-the-fallen'; source: string; from: GridPoint; to: GridPoint; target: string }
  | { t: number; type: 'covenant-of-the-abyss'; source: string; at: GridPoint; radius: number; durationMs: number }
  | { t: number; type: 'eclipse-shuriken-storm'; source: string; at: GridPoint }
  | { t: number; type: 'sunpetal-grace'; source: string; from: GridPoint; to: GridPoint; target: string; amount: number }
  | { t: number; type: 'seraphic-sanctuary'; source: string; at: GridPoint; radius: number; durationMs: number }
  | { t: number; type: 'venomfang-rupture'; source: string; target: string; at: GridPoint }
  | { t: number; type: 'nightshade-massacre'; source: string; target: string; at: GridPoint }
  | { t: number; type: 'emberglass-retaliation'; source: string; target: string; at: GridPoint }
  | { t: number; type: 'sovereigns-judgment'; source: string; at: GridPoint; radius: number }
  | { t: number; type: 'cinderheart-cataclysm'; source: string; at: GridPoint; radius: number }
  | { t: number; type: 'astral-convergence'; source: string; at: GridPoint; radius: number; element: 'fire' | 'water' | 'wind' }
  | { t: number; type: 'dragonrend-sweep'; source: string; facing: Direction }
  | { t: number; type: 'piercing-skewer'; source: string; facing: Direction; hitTargets: GridPoint[] }
  | { t: number; type: 'skyward-takeoff' | 'skyward-descent'; source: string; attackId: number; facing: Direction; from: GridPoint }
  | { t: number; type: 'skyward-leap'; source: string; from: GridPoint; to: GridPoint }
  | { t: number; type: 'dragon-fang-charge'; actor: string; attackId: number; windupMs: number }
  | { t: number; type: 'dragon-fang-thrust'; actor: string; at: GridPoint; facing: Direction; landed: boolean }
  | { t: number; type: 'dragons-spirit'; actor: string; untilMs: number }
  | { t: number; type: 'tailwind-stride'; actor: string; untilMs: number }
  | { t: number; type: 'impale-glint'; actor: string; target: string }
  | { t: number; type: 'triple-slash'; source: string; facing: Direction; timeScale: number }
  | { t: number; type: 'death-mark'; source: string; target: string; untilMs: number }
  | { t: number; type: 'iaido-charge'; source: string; attackId: number; aim: GridPoint; chargeMs: number }
  | { t: number; type: 'iaido-slashes'; source: string; target: GridPoint; facing: Direction; timeScale: number; stillwater?: boolean }
  | { t: number; type: 'stillwater-draw-cast'; actor: string; untilMs: number }
  | { t: number; type: 'iaido-dash'; source: string; facing: Direction; from: GridPoint; to: GridPoint }
  | { t: number; type: 'youmuu-wake'; source: string; attackId: number; facing: Direction; from: GridPoint; to: GridPoint }
  | { t: number; type: 'youmuu-spin'; source: string; attackId: number; at: GridPoint }
  | { t: number; type: 'youmuu-impact'; at: GridPoint; confirmed: boolean }
  | { t: number; type: 'youmuu-contact'; target: string; at: GridPoint }
  | { t: number; type: 'crimson-iaido'; source: string; hitTargets: GridPoint[]; finisherMs: number }
  | { t: number; type: 'blade-rhythm'; actor: string; untilMs: number }
  | { t: number; type: 'heartseeker-cut'; actor: string; target: string }
  | { t: number; type: 'moon-slice'; source: string; facing: Direction }
  | { t: number; type: 'shuriken-sparks-burst'; source: string; center: GridPoint }
  | { t: number; type: 'shadow-clone-summon'; actor: string; untilMs: number }
  | { t: number; type: 'shadow-clone-echo'; source: string; target: string; at: GridPoint; remainingCharges: number }
  | { t: number; type: 'thunder-seal-cast'; source: string; target: string; at: GridPoint; untilMs: number }
  | { t: number; type: 'thunder-seal-reaction'; kind: 'overload' | 'shadow-discharge'; source: string; target: string; at: GridPoint }
  | { t: number; type: 'bullet-rain'; source: string; facing: Direction; shot: GunnerShotCue }
  | { t: number; type: 'trigger-rush-cast'; actor: string; untilMs: number; empowered: boolean; cartridgesLeft: number }
  | { t: number; type: 'trigger-rush-followup'; source: string; target: string; from: GridPoint; to: GridPoint; remainingShots: number }
  | { t: number; type: 'deadeye-aim'; source: string; target: string; aimMs: number; empowered: boolean }
  | { t: number; type: 'deadeye-fire'; source: string; target: string; from: GridPoint; to: GridPoint; empowered: boolean; shot: GunnerShotCue }
  | { t: number; type: 'withering-brand-cast'; source: string; center: GridPoint; targets: string[] }
  | { t: number; type: 'gravebind-field-spawn'; id: number; source: string; center: GridPoint; untilMs: number }
  | { t: number; type: 'soulbound-legion-cast'; actor: string; untilMs: number; empowered: boolean; fragmentsLeft: number }
  | { t: number; type: 'necromancer-decay-tick'; source: string; target: string; stacks: number; at: GridPoint }
  | { t: number; type: 'charging-wave'; source: string; facing: Direction }
  | { t: number; type: 'meteor-knuckle'; source: string; at: GridPoint; stacks: number }
  | { t: number; type: 'iron-reversal-stance'; actor: string; untilMs: number }
  | { t: number; type: 'iron-reversal-counter'; actor: string; target: string; at: GridPoint }
  | { t: number; type: 'comet-drive'; source: string; from: GridPoint; to: GridPoint; empowered: boolean }
  | { t: number; type: 'covenant-cast'; actor: string; untilMs: number }
  | { t: number; type: 'covenant-intercept'; crusader: string; ally: string; amount: number; from: GridPoint; to: GridPoint }
  | { t: number; type: 'aegis-reprisal'; source: string; at: GridPoint; storedRatio: number }
  | { t: number; type: 'sanctified-bastion-zone'; id: number; source: string; center: GridPoint; untilMs: number }
  | { t: number; type: 'sanctified-bastion-pulse'; source: string; center: GridPoint; pulseIndex: number }
  | { t: number; type: 'sanctuary-field'; fieldId: number; source: string; untilMs: number }
  | { t: number; type: 'resonant-chord'; source: string; center: GridPoint }
  | { t: number; type: 'greataxe-cleave'; source: string; facing: Direction }
  | { t: number; type: 'fan-of-knives'; source: string }
  | { t: number; type: 'shield-slam'; source: string }
  | { t: number; type: 'miasma-pool'; id: number; source: string; center: GridPoint; untilMs: number }
  | { t: number; type: 'catalytic-impact'; at: GridPoint; poisoned: GridPoint[] }
  | { t: number; type: 'experimental-elixir'; actor: string; untilMs: number }
  | { t: number; type: 'emergency-retreat-fx'; skillId: string; actor: string; facing: Direction;
      phase: 'prepare' | 'depart' | 'trail' | 'land'; at: GridPoint; to?: GridPoint }
  | { t: number; type: 'guardian-angel'; target: string; untilMs: number }
  | { t: number; type: 'killing-intent'; actor: string }
  | { t: number; type: 'killing-intent-hit'; at: GridPoint; facing: Direction; critical: boolean }
  | { t: number; type: 'tonic-burst'; source: string; target: string }
  | { t: number; type: 'volatile-impact'; source: string; target: string }
  | { t: number; type: 'volatile-brew'; source: string; center: GridPoint }
  | { t: number; type: 'alchemical-haste'; actor: string; untilMs: number }
  | { t: number; type: 'fencer-exposed'; source: string; target: string; untilMs: number }
  | { t: number; type: 'fencer-precision'; actor: string; target: string }
  | { t: number; type: 'fencer-parry'; actor: string; attacker: string }
  | { t: number; type: 'blade-reversal-block'; actor: string }
  | { t: number; type: 'blade-reversal-slashes'; actor: string; at: GridPoint; facing: Direction }
  | { t: number; type: 'fencer-riposte-guard'; actor: string; attacker: string; untilMs: number }
  | { t: number; type: 'fencer-riposte-block'; actor: string; attacker: string }
  | { t: number; type: 'fencer-riposte-counter'; actor: string; target: string; landed: boolean }
  | { t: number; type: 'feint-afterimage'; at: GridPoint; facing: Direction }
  | { t: number; type: 'feint-thrust'; at: GridPoint; facing: Direction; exposed: boolean }
  | { t: number; type: 'fencer-lunge'; source: string; facing: Direction; from: GridPoint; to: GridPoint }
  | { t: number; type: 'fencer-en-garde'; actor: string; untilMs: number }
  | { t: number; type: 'fencer-refund'; actor: string; skillId: string; ms: number }

export interface MiasmaPool {
  id: number;
  source: string;
  team: Team;
  center: GridPoint;
  untilMs: number;
  nextTickMs: number;
  poisonDamage: number;
  armorShredPct: number;
}

export interface PendingVolatileHits {
  source: string;
  attackId: number;
  targetId: string;
  remaining: number;
  nextMs: number;
  damage: number;
  skillId: string;
}

export interface Encounter {
  newSkillQueue?: NewSkillQueue;
  /** Crusader Sanctified Bastion stationary sacred zones (4s, 2.5t radius, 3 pulses, 10% ally DR, 1-time debuff cleanse). */
  sanctifiedBastions?: Array<{
    id: number;
    sourceId: string;
    team: Combatant['team'];
    center: GridPoint;
    startedAt: number;
    untilMs: number;
    power: number;
    pulsesFired: number;
    cleansedAllies: Set<string>;
  }>;
  /** Archer Skyfall Arrowstorm stationary 2.5t AoE zones (4 waves @ 450ms, cast-origin Eagle Eye). */
  skyfallArrowstorms?: Array<{
    id: number;
    sourceId: string;
    team: Combatant['team'];
    origin: GridPoint;
    center: GridPoint;
    startedAt: number;
    untilMs: number;
    power: number;
    wavesFired: number;
  }>;
  lantern?: LanternEncounter;
  arenaDuel?: boolean;
  /** Reachable combat targets picked this step, tracked only in wild encounters. */
  fieldTargets?: Map<Combatant, Combatant>;
  ultimates?: UltimateCast[];
  soulBurstCasters?: Combatant[];
  limitSkillsToBasicRange?: boolean;
  room: RoomDef;
  timeMs: number;
  actors: Combatant[];
  events: EncounterEvent[];
  nextAttackId: number;
  winner: Team | null;
  seed: number;
  /** PRNG state for crit rolls. */
  rngState: number;
  /** After a hero victory, surviving troops walk out through the entrance and leave. */
  withdrawOnVictory: boolean;
  projectiles: Projectile[];
  nextProjectileId: number;
  sageCasts?: SageCast[];
  arcaneBarriers?: Partial<Record<Team, ArcaneBarrier>>;
  /** Enemy waves in order. The encounter is won when the last wave falls. */
  waves: EnemySpawn[][];
  /** Zero-based index of the wave in the room. */
  waveIndex: number;
  /** Set when the current (non-final) wave falls; the next enters once its deaths finish. */
  waveClearedAt: number | null;
  /** Storm Rain areas: a warning, then volleys over a 3 × 3 tile area. */
  storms: StormField[];
  /** Sanctuary healing rings attached to the Priest (5 s, 3 × 3 range). */
  sanctuaryFields: SanctuaryField[];
  /** Mend heals in flight (the mote travels before the heal lands). */
  pendingHeals: PendingHeal[];
  miasmaPools: MiasmaPool[];
  pendingVolatileHits: PendingVolatileHits[];
  /** Cascading domino stages for boss AoE casts (Solar Rupture / Sporefall Bloom / Glacial Shatter). */
  swordSlashWaves?: SwordSlashWave[];
  pendingDominoes: PendingBossDomino[];
  pendingFrozenHarvests?: PendingFrozenHarvest[];
  bloodDominions?: BloodDominionField[];
  pendingOverreactions?: PendingOverreaction[];
  pendingGrandReactions?: PendingGrandReaction[];
  celestialArrowfalls?: CelestialArrowfallField[];
  eternalSymphonies?: EternalSymphonyField[];
  pendingRelentlessPunches?: PendingRelentlessPunch[];
  divineBastions?: DivineBastionAura[];
  pendingPermafrostShatters?: PendingPermafrostShatter[];
  pendingBorealCollapses?: PendingBorealCollapse[];
  pendingPiercingFangs?: PendingPiercingFang[];
  pendingDragonfalls?: PendingDragonfall[];
  primordialForests?: PrimordialForestZone[];
  pendingGlacialRipostes?: PendingGlacialRiposte[];
  pendingStarpointThrusts?: PendingStarpointThrust[];
  pendingOverclockedBullets?: PendingOverclockedBullet[];
  pendingSovereignArtillery?: PendingSovereignArtillery[];
  pendingGoldenCrushing?: PendingGoldenCrushing[];
  pendingBullionCataclysm?: PendingBullionCataclysm[];
  covenantZones?: CovenantZone[];
  pendingEclipseShurikens?: PendingEclipseShuriken[];
  seraphicZones?: SeraphicZone[];
  pendingNightshadeSlashes?: PendingNightshadeSlash[];
  pendingEmberglassSlashes?: PendingEmberglassSlash[];
  pendingCinderheartBlasts?: PendingCinderheartBlast[];
  pendingAstralDetonations?: PendingAstralDetonation[];
  voidSingularity?: VoidSingularity;
  nextEffectId: number;
  /** Saved skill levels for this encounter's troops. */
  skillLevels: Record<string, number>;
  /** When true (gameplay runs), non-basic skills with level < 1 stay locked and do not equip. */
  requireUnlockedSkills?: boolean;
  /** Per-troop equipped active skill hotkeys (up to 3). When present, active skills not in slots are skipped. */
  equippedActiveSkills?: Record<string, readonly (string | null)[]>;
  /** Skill activation mode: 'auto' triggers skills automatically; 'manual' fires active skills only when queued. */
  skillMode: 'auto' | 'manual';
  /** Manual skill queue: next ready active skill per actor to fire. */
  queuedSkills: { actorId: string; skillId: string; aim?: FieldSkillAim; route?: GridPoint[]; expiresAt?: number }[];
  fieldControl?: FieldControl;
  /** A manual controller per duellist. Field encounters continue to use one leader. */
  duelControls?: ReadonlyMap<string, FieldControl>;
}

export const VOID_SINGULARITY = {
  windupMs: 1500,
  vortexMs: 2600,
  tickMs: 500,
  tickMultiplier: 0.2,
  burstMultiplier: 1.6,
  stunMs: BOSS_STATUS.voidSingularityStunMs,
  cooldownMs: { 1: 12000, 2: 9000 },
  pullTilesPerSecond: 1.35,
  orbitRadiansPerSecond: 3.1,
  captureRadius: 0.35,
  spinFrameMs: 95,
  trailMs: 125,
};

interface VoidSingularity {
  attackId: number;
  source: string;
  center: GridPoint;
  opened: boolean;
  startedAt: number;
  opensAt: number;
  endsAt: number;
  nextTickAt: number;
  nextTrailAt: number;
  trail?: { t: number; points: GridPoint[] };
  damage: number;
}

export interface StormField {
  id: number;
  source: string;
  skillId: 'wizard-storm-rain' | 'wizard-meteor-storm';
  cells: { gx: number; gy: number }[];
  nextVolleyMs: number;
  volleysLeft: number;
  volley: number;
  volleyIntervalMs: number;
  damage: number;
  critChancePct: number;
  critDamagePct: number;
  attackId: number;
}

export interface PendingBossDomino {
  source: string;
  attackId: number;
  skillId: 'solar-rupture' | 'sporefall-bloom' | 'glacial-shatter' | 'amber-pyre-rupture';
  center: GridPoint;
  cells: { gx: number; gy: number }[];
  markAtMs: number;
  eruptAtMs: number;
  warningMs: number;
  marked: boolean;
  damage: number;
  critChancePct: number;
  critDamagePct: number;
}

export interface SanctuaryField {
  id: number;
  source: string;
  nextTickMs: number;
  untilMs: number;
  amount: number;
}

export interface PendingHeal {
  id: number;
  source: string;
  target: string;
  amount: number;
  dueMs: number;
}

export interface PendingFrozenHarvest {
  source: string;
  attackId: number;
  center: GridPoint;
  radius: number;
  atMs: number;
  damage: number;
}

export interface BloodDominionField {
  id: number;
  source: string;
  center: GridPoint;
  radius: number;
  nextTickMs: number;
  ticksLeft: number;
  tickDamage: number;
}

export const FROZEN_HARVEST = {
  weaponId: 'frostveil-pale-reaper',
  delayMs: 400,
  damagePct: 0.35,
  slowPct: 20,
  slowMs: 2000,
} as const;

export const BLOOD_DOMINION = {
  weaponId: 'crimson-eclipse-greatscythe',
  durationMs: 4000,
  intervalMs: 1000,
  ticks: 4,
  baseCoefPct: 0.1,
} as const;

export interface PendingOverreaction {
  source: string;
  attackId: number;
  center: GridPoint;
  atMs: number;
  damage: number;
}

export interface PendingGrandReaction {
  source: string;
  castId: number;
  targetId: string;
  dueMs: number;
  damage: number;
  hitTargets: Set<string>;
}

export const ALCHEMICAL_OVERREACTION = {
  weaponId: 'philosophers-crucible',
  delayMs: 400,
  damagePct: 0.35,
} as const;

export const GRAND_CATALYTIC_REACTION = {
  weaponId: 'elixir-of-the-last-lantern',
  maxTargets: 3,
  delayMs: 800,
  radius: 1.2,
  damagePct: 0.25,
} as const;

export interface CelestialArrowfallField {
  source: string;
  origin: GridPoint;
  aim: GridPoint;
  nextTickMs: number;
  ticksLeft: number;
  damage: number;
}

export const FROSTVEIL_RICOCHET = {
  weaponId: 'frostveil-sinew-recurve',
  radius: 2.5,
  damagePct: 0.4,
  slowPct: 20,
  slowMs: 2000,
} as const;

export const CELESTIAL_ARROWFALL = {
  weaponId: 'eagle-eye-composite-greatbow',
  durationMs: 2000,
  intervalMs: 500,
  ticks: 4,
  baseCoefPct: 0.12,
} as const;

export interface EternalSymphonyField {
  source: string;
  team: Team;
  center: GridPoint;
  radius: number;
  untilMs: number;
}

export const HARMONIC_RESONANCE = {
  weaponId: 'hollowbone-lute',
  durationMs: 4000,
  aspdPct: 8,
  cspdPct: 8,
} as const;

export const ETERNAL_SYMPHONY = {
  weaponId: 'resonant-sovereign-lyre',
  radius: 3,
  durationMs: 5000,
  aspdPct: 12,
  cspdPct: 12,
  drPct: 10,
} as const;

export interface PendingRelentlessPunch {
  source: string;
  attackId: number;
  targetId: string;
  dueMs: number;
  damage: number;
}

export const RELENTLESS_COMBINATION = {
  weaponId: 'blood-bracers',
  delaysMs: [150, 300] as const,
  damagePct: 0.2,
} as const;

export const TITANS_FINAL_IMPACT = {
  weaponId: 'titan-iron-knuckledusters',
  radius: 2.5,
  damagePct: 0.45,
  slowPct: 30,
  slowMs: 2000,
  restoreStacks: 2,
} as const;

export interface DivineBastionAura {
  source: string;
  team: Team;
  radius: number;
  untilMs: number;
}

export const DIVINE_BASTION = {
  weaponId: 'sanctified-tower-shield-mace',
  radius: 3,
  durationMs: 5000,
  drPct: 15,
  critDefPct: 10,
  selfShieldMaxHpPct: 0.08,
} as const;

export function inDivineBastion(enc: Encounter, actor: Combatant): boolean {
  const auras = enc.divineBastions;
  if (!auras || auras.length === 0) return false;
  for (const a of auras) {
    if (a.team !== actor.team || enc.timeMs >= a.untilMs) continue;
    const src = enc.actors.find((c) => c.id === a.source);
    if (!src || !living(src)) continue;
    if (Math.hypot(actor.pos.gx - src.pos.gx, actor.pos.gy - src.pos.gy) <= a.radius + 1e-6) return true;
  }
  return false;
}

export interface PendingPermafrostShatter {
  source: string;
  attackId: number;
  center: GridPoint;
  radius: number;
  dueMs: number;
  baseDamage: number;
}

export interface PendingBorealCollapse {
  source: string;
  center: GridPoint;
  dueMs: number;
  damage: number;
}

export const PERMAFROST_SHATTER = {
  weaponId: 'shard-of-permafrost',
  delayMs: 400,
  normalPct: 0.2,
  frozenPct: 0.35,
} as const;

export const BOREAL_COLLAPSE = {
  weaponId: 'borealis-heart-of-eternal-winter',
  delayMs: 800,
  damagePct: 0.45,
  slowPct: 25,
  slowMs: 2000,
} as const;

export interface PendingPiercingFang {
  source: string;
  attackId: number;
  origin: GridPoint;
  aim: GridPoint;
  facing: Direction;
  dueMs: number;
  damage: number;
}

export interface PendingDragonfall {
  source: string;
  center: GridPoint;
  dueMs: number;
  damage: number;
}

export const DRAGONS_PIERCING_FANG = {
  weaponId: 'glacial-dragon-lance',
  delayMs: 350,
  rangeTiles: 3,
  halfWidth: 0.75,
  damagePct: 0.35,
  defBypassPct: 15,
} as const;

export const SOVEREIGN_DRAGONFALL = {
  weaponId: 'skyrend-sovereign-halberd',
  delayMs: 600,
  radius: 2.5,
  damagePct: 0.45,
  drPct: 15,
  drMs: 3000,
} as const;

export interface PrimordialForestZone {
  source: string;
  team: Team;
  center: GridPoint;
  radius: number;
  nextTickMs: number;
  untilMs: number;
  ticksLeft: number;
  tickDamage: number;
}

export const PRIMORDIAL_FOREST = {
  weaponId: 'everbloom-root-of-creation',
  durationMs: 5000,
  intervalMs: 1000,
  ticks: 5,
  baseCoefPct: 0.08,
  slowPct: 25,
  allyDrPct: 10,
} as const;

export function inPrimordialForest(enc: Encounter, actor: Combatant): boolean {
  const zones = enc.primordialForests;
  if (!zones || zones.length === 0) return false;
  for (const z of zones) {
    if (z.team !== actor.team || enc.timeMs >= z.untilMs) continue;
    if (Math.hypot(actor.pos.gx - z.center.gx, actor.pos.gy - z.center.gy) <= z.radius + 1e-6) return true;
  }
  return false;
}

export interface PendingGlacialRiposte {
  source: string;
  attackId: number;
  targetId: string;
  dueMs: number;
  damage: number;
  bonusCritDamagePct: number;
}

export interface PendingStarpointThrust {
  source: string;
  targetId: string;
  dueMs: number;
  damage: number;
}

export interface PendingOverclockedBullet {
  source: string;
  targetId: string;
  dueMs: number;
  damage: number;
}

export interface PendingSovereignArtillery {
  source: string;
  center: GridPoint;
  dueMs: number;
  damage: number;
  restoreAmmo: boolean;
}

export const OVERCLOCKED_BARRAGE = {
  weaponId: 'brassfire-carbine',
  bullets: 3,
  intervalMs: 120,
  baseCoefPct: 0.12,
} as const;

export const SOVEREIGN_ARTILLERY = {
  weaponId: 'sovereign-siege-musket',
  rounds: 3,
  intervalMs: 400,
  radius: 1.5,
  baseCoefPct: 0.15,
  ammoRestore: 2,
} as const;

export interface PendingGoldenCrushing {
  source: string;
  center: GridPoint;
  dueMs: number;
  damage: number;
}

export interface PendingBullionCataclysm {
  source: string;
  center: GridPoint;
  dueMs: number;
  damage: number;
}

export const GOLDEN_CRUSHING_BLOW = {
  weaponId: 'gilded-ledger-cleaver',
  delayMs: 400,
  radius: 1.5,
  damagePct: 0.4,
  defReductionPct: 10,
  defMs: 3000,
} as const;

export const BULLION_CATACLYSM = {
  weaponId: 'bullion-war-greataxe',
  delayMs: 600,
  radius: 2.5,
  baseCoefPct: 0.5,
  critDamageBonusPct: 15,
  buffMs: 5000,
} as const;

export interface CovenantZone {
  source: string;
  center: GridPoint;
  radius: number;
  nextTickMs: number;
  untilMs: number;
  tickDamage: number;
}

export const CONTAGION_OF_THE_FALLEN = {
  weaponId: 'codex-of-the-fallen',
  spreadRadius: 2,
  maxTargets: 2,
  powerMul: 0.6,
  maxDurationMs: 4000,
  icdMs: 2000,
} as const;

export const COVENANT_OF_THE_ABYSS = {
  weaponId: 'necronomicon-covenant-of-the-abyss',
  durationMs: 5000,
  intervalMs: 1000,
  tickCoefPct: 0.08,
  outgoingCutPct: 10,
} as const;

export interface PendingEclipseShuriken {
  source: string;
  center: GridPoint;
  dueMs: number;
  damage: number;
  magic: boolean;
}

export const CRIMSON_SHADOW_FORMATION = {
  weaponId: 'crimson-crescent-star',
  cloneDamageMul: 1.2,
} as const;

export const ECLIPSE_SHURIKEN_STORM = {
  weaponId: 'eclipse-shadow-kunai',
  afterimages: 3,
  intervalMs: 200,
  baseCoefPct: 0.15,
} as const;

export interface SeraphicZone {
  source: string;
  center: GridPoint;
  radius: number;
  nextTickMs: number;
  untilMs: number;
}

export const SUNPETAL_GRACE = {
  weaponId: 'sunpetal-scepter',
  radius: 3,
  sharePct: 0.3,
} as const;

export const SERAPHIC_SANCTUARY = {
  weaponId: 'seraphic-dawn-staff',
  radius: 3,
  durationMs: 5000,
  intervalMs: 1000,
  maxHpHealPct: 0.015,
  drPct: 10,
} as const;

export interface PendingNightshadeSlash {
  source: string;
  targetId: string;
  dueMs: number;
  damage: number;
}

export const VENOMFANG_RUPTURE = {
  weaponId: 'venomfang-twin-daggers',
  damagePct: 0.35,
  icdMs: 2000,
} as const;

export const NIGHTSHADE_MASSACRE = {
  weaponId: 'nightshade-assassin-blades',
  slashes: 5,
  intervalMs: 180,
  baseCoefPct: 0.1,
  maxPerTarget: 3,
} as const;

export interface PendingEmberglassSlash {
  source: string;
  targetId: string;
  dueMs: number;
  damage: number;
}

export const EMBERGLASS_RETALIATION = {
  weaponId: 'emberglass-blade',
  delayMs: 350,
  damagePct: 0.3,
  drPct: 10,
  drMs: 3000,
} as const;

export const SOVEREIGNS_JUDGMENT = {
  weaponId: 'sovereigns-beacon-blade',
  radius: 2.5,
  baseCoefPct: 0.45,
  shieldMaxHpPct: 0.08,
  shieldMs: 5000,
} as const;

export interface PendingCinderheartBlast {
  source: string;
  center: GridPoint;
  dueMs: number;
  damage: number;
}

export interface PendingAstralDetonation {
  source: string;
  center: GridPoint;
  radius: number;
  dueMs: number;
  damage: number;
  element: 'fire' | 'water' | 'wind';
}

export const CINDERHEART_CATACLYSM = {
  weaponId: 'cinderheart-rod',
  delayMs: 400,
  radius: 1.5,
  baseCoefPct: 0.4,
} as const;

export const ASTRAL_CONVERGENCE = {
  weaponId: 'astral-sovereign-scepter',
  intervalMs: 500,
  baseCoefPct: 0.15,
  elements: ['fire', 'water', 'wind'] as const,
} as const;

export const GLACIAL_RIPOSTE = {
  weaponId: 'rimefrost-epee',
  delayMs: 300,
  damagePct: 0.4,
  slowPct: 25,
  slowMs: 2000,
  icdMs: 2000,
} as const;

export const THOUSANDFOLD_EXECUTION = {
  weaponId: 'thousandfold-starpoint',
  hits: 3,
  intervalMs: 200,
  baseCoefPct: 0.15,
  exposedDefBypassPct: 20,
} as const;

export function inEternalSymphony(enc: Encounter, actor: Combatant): boolean {
  const fields = enc.eternalSymphonies;
  if (!fields || fields.length === 0) return false;
  for (const f of fields) {
    if (f.team !== actor.team || enc.timeMs >= f.untilMs) continue;
    if (Math.hypot(actor.pos.gx - f.center.gx, actor.pos.gy - f.center.gy) <= f.radius + 1e-6) return true;
  }
  return false;
}

export interface ActorSpawn {
  pos: GridPoint;
  facing: Direction;
  stats?: Partial<CombatStats>;
}

export interface TroopSpawn extends ActorSpawn {
  id: CasterId | 'bard' | 'merchant' | 'rogue' | 'ninja' | 'brawler' | 'crusader' | 'gunner' | 'reaper' | 'dragoon' | 'samurai' | 'alchemist' | 'aegis-sage' | 'archer' | 'fencer' | LanternClass;
}

/** An enemy in a wave. `id` must be unique within the encounter. */
export interface EnemySpawn extends ActorSpawn {
  id: string;
  kind: MonsterKind;
  monsterLevel?: number;
  /** Overrides the kit's display name (mini-bosses and the MVP). */
  name?: string;
  boss?: 'mini' | 'mvp';
}

export interface EncounterSetup {
  limitSkillsToBasicRange?: boolean;
  id: string;
  label: string;
  /** Extra troops that fight alongside the Warden. */
  troops?: TroopSpawn[];
  /** Crit-roll seed for QA replays. Gameplay runs pass their own seed. */
  seed?: number;
  warden: ActorSpawn;
  /** Single-enemy setups (QA): the Crypt Skeleton. Ignored when `waves` is given. */
  skeleton?: ActorSpawn;
  /** Enemy waves. An empty list makes a quiet room with no outcome (the lobby). */
  waves?: EnemySpawn[][];
}

export const WARDEN_STATS: CombatStats = CHARACTERS.warden.base;
export const SKELETON_STATS: CombatStats = MONSTERS.skeleton.base;

const DIR_OFFSETS: Record<Direction, GridPoint> = {
  se: { gx: 4, gy: 0 }, sw: { gx: 0, gy: 4 }, nw: { gx: -4, gy: 0 }, ne: { gx: 0, gy: -4 },
};
const OPPOSITE: Record<Direction, Direction> = { se: 'nw', sw: 'ne', nw: 'se', ne: 'sw' };

function approachSetup(dir: Direction): EncounterSetup {
  const center = cellCenter(0, 1);
  const off = DIR_OFFSETS[dir];
  return {
    id: `approach-${dir}`,
    limitSkillsToBasicRange: true,
    label: `Direction check: Warden faces ${dir.toUpperCase()}`,
    warden: { pos: center, facing: dir },
    // A passive skeleton keeps the Warden walking the whole axis before contact.
    skeleton: { pos: { gx: center.gx + off.gx, gy: center.gy + off.gy }, facing: OPPOSITE[dir], stats: { aggroRange: 0 } },
  };
}

// The solo QA fights exercise specific hit and defeat cases independently of dungeon balance.
const QA_SOLO_SKELETON: Partial<CombatStats> = { maxHp: 21, damage: 5, def: 0, flee: 0 };

export const SETUPS: EncounterSetup[] = [
  {
    id: 'crypt-party-lanternhood',
    label: 'Party: Druid, Necromancer, Cryomancer',
    warden: { pos: cellCenter(-1, 2), facing: 'se' },
    troops: [
      { id: 'druid', pos: cellCenter(-3, 2), facing: 'se' },
      { id: 'necromancer', pos: cellCenter(-2, 1), facing: 'se' },
      { id: 'cryomancer', pos: cellCenter(-2, 3), facing: 'se' },
    ],
    waves: [[
      { id: 'test-treant', kind: 'treant', pos: cellCenter(2, 2), facing: 'nw', stats: { maxHp: 1200, damage: 5 } },
      { id: 'test-slime', kind: 'slime', pos: cellCenter(3, 2), facing: 'nw', stats: { maxHp: 180, damage: 3 } },
    ]],
  },
  {
    id: 'crypt-party',
    label: 'Party: Warden, Wizard, Priest',
    warden: { pos: cellCenter(-3, 3), facing: 'ne' },
    troops: [
      { id: 'wizard', pos: cellCenter(-5, 4), facing: 'ne' },
      { id: 'priest', pos: cellCenter(-1, 5), facing: 'ne' },
    ],
    skeleton: { pos: cellCenter(2, -1), facing: 'sw' },
  },
  {
    id: 'crypt-party-bard',
    label: 'Party: Warden, Wizard, Priest, Bard',
    warden: { pos: cellCenter(-3, 3), facing: 'ne' },
    troops: [
      { id: 'wizard', pos: cellCenter(-5, 4), facing: 'ne' },
      { id: 'priest', pos: cellCenter(-1, 5), facing: 'ne' },
      { id: 'bard', pos: cellCenter(-4, 5), facing: 'ne' },
    ],
    skeleton: { pos: cellCenter(2, -1), facing: 'sw' },
  },
  {
    id: 'crypt-party-merchant',
    label: 'Party: Warden, Wizard, Priest, Merchant',
    warden: { pos: cellCenter(-3, 3), facing: 'ne' },
    troops: [
      { id: 'wizard', pos: cellCenter(-5, 4), facing: 'ne' },
      { id: 'priest', pos: cellCenter(-1, 5), facing: 'ne' },
      { id: 'merchant', pos: cellCenter(-2, 4), facing: 'ne' },
    ],
    skeleton: { pos: cellCenter(2, -1), facing: 'sw' },
  },
  {
    id: 'crypt-party-rogue',
    label: 'Party: Warden, Wizard, Priest, Rogue',
    warden: { pos: cellCenter(-3, 3), facing: 'ne' },
    troops: [
      { id: 'wizard', pos: cellCenter(-5, 4), facing: 'ne' },
      { id: 'priest', pos: cellCenter(-1, 5), facing: 'ne' },
      { id: 'rogue', pos: cellCenter(-2, 2), facing: 'ne' },
    ],
    skeleton: { pos: cellCenter(2, -1), facing: 'sw' },
  },
  {
    id: 'crypt-party-new',
    label: 'Party: Ninja, Brawler, Crusader, Gunner',
    warden: { pos: cellCenter(-4, 4), facing: 'ne' },
    troops: [
      { id: 'crusader', pos: cellCenter(-2, 2), facing: 'ne' },
      { id: 'brawler', pos: cellCenter(-2, 4), facing: 'ne' },
      { id: 'ninja', pos: cellCenter(-5, 3), facing: 'ne' },
      { id: 'gunner', pos: cellCenter(-4, 5), facing: 'ne' },
    ],
    skeleton: { pos: cellCenter(2, -1), facing: 'sw' },
  },
  {
    id: 'crypt-party-reaper',
    label: 'Party: Warden & Reaper',
    warden: { pos: cellCenter(-3, 3), facing: 'ne' },
    troops: [
      { id: 'reaper', pos: cellCenter(-2, 2), facing: 'ne' },
    ],
    skeleton: { pos: cellCenter(2, -1), facing: 'sw' },
  },
  {
    id: 'crypt-party-dragoon',
    label: 'Party: Warden & Dragoon',
    warden: { pos: cellCenter(-3, 3), facing: 'ne' },
    troops: [
      { id: 'dragoon', pos: cellCenter(-2, 2), facing: 'ne' },
    ],
    skeleton: { pos: cellCenter(2, -1), facing: 'sw' },
  },
  {
    id: 'crypt-party-samurai',
    label: 'Party: Warden & Samurai',
    warden: { pos: cellCenter(-3, 3), facing: 'ne' },
    troops: [
      { id: 'samurai', pos: cellCenter(-2, 2), facing: 'ne' },
    ],
    skeleton: { pos: cellCenter(2, -1), facing: 'sw' },
  },
  {
    id: 'crypt-party-aegis-sage',
    label: 'Crypt · Aegis Sage',
    troops: [
      { id: 'crusader', pos: cellCenter(-1, 1), facing: 'se' },
      { id: 'aegis-sage', pos: cellCenter(-1, 2), facing: 'se' },
    ],
    warden: { pos: cellCenter(-1, 0), facing: 'se' },
    waves: [[
      {
        id: 'mycelion', kind: 'mycelion', pos: cellCenter(2, 0), facing: 'nw', boss: 'mini',
        stats: { damage: 11 }
      },
      { id: 'skeleton', kind: 'skeleton', pos: cellCenter(2, 1), facing: 'nw' },
    ]],
  },
  {
    id: 'crypt-party-aegis-sage-runes',
    label: 'Crypt · Aegis Sage runes',
    warden: { pos: cellCenter(-3, 1), facing: 'se', stats: { maxHp: 260, damage: 2 } },
    troops: [{ id: 'aegis-sage', pos: cellCenter(-3, 2), facing: 'se' }],
    waves: [[
      { id: 'skeleton', kind: 'skeleton', pos: cellCenter(0, 1), facing: 'nw', stats: { maxHp: 360, damage: 2, moveSpeed: 0 } },
      { id: 'skeleton-2', kind: 'skeleton', pos: cellCenter(0, 2), facing: 'nw', stats: { maxHp: 42, damage: 2, moveSpeed: 0 } },
    ]],
  },
  {
    id: 'crypt-party-fencer',
    label: 'Party: Warden & Fencer',
    warden: { pos: cellCenter(-3, 3), facing: 'ne' },
    troops: [
      { id: 'fencer', pos: cellCenter(-2, 2), facing: 'ne' },
    ],
    waves: [[
      { id: 'skeleton', kind: 'skeleton', pos: cellCenter(2, -1), facing: 'sw', stats: { maxHp: 90 } },
      { id: 'skeleton-2', kind: 'skeleton', pos: cellCenter(3, 0), facing: 'sw', stats: { maxHp: 60 } },
    ]],
  },
  {
    id: 'crypt-party-alchemist',
    label: 'Party: Warden & Alchemist',
    warden: { pos: cellCenter(-3, 3), facing: 'ne' },
    troops: [
      { id: 'alchemist', pos: cellCenter(-4, 4), facing: 'ne' },
    ],
    skeleton: { pos: cellCenter(2, -1), facing: 'sw' },
  },
  {
    id: 'vein-guard',
    limitSkillsToBasicRange: true,
    label: 'Vein guard (Warden victory)',
    warden: { pos: cellCenter(-3, 3), facing: 'ne' },
    skeleton: { pos: cellCenter(2, -1), facing: 'sw', stats: QA_SOLO_SKELETON },
  },
  {
    id: 'vein-guard-defeat',
    limitSkillsToBasicRange: true,
    label: 'Empowered guard (Warden defeat)',
    warden: { pos: cellCenter(-3, 3), facing: 'ne' },
    skeleton: { pos: cellCenter(2, -1), facing: 'sw', stats: { maxHp: 80, damage: 11 } },
  },
  {
    id: 'crit-check',
    limitSkillsToBasicRange: true,
    label: 'Crit check (100% Warden crit)',
    warden: { pos: cellCenter(-3, 3), facing: 'ne', stats: { critChancePct: 100 } },
    skeleton: { pos: cellCenter(2, -1), facing: 'sw', stats: QA_SOLO_SKELETON },
  },
  approachSetup('se'),
  approachSetup('sw'),
  approachSetup('nw'),
  approachSetup('ne'),
];

function makeActor(
  id: string, name: string, team: Team, anim: ActorAnimDef, base: CombatStats, spawn: ActorSpawn,
): Combatant {
  const stats = { ...base, ...spawn.stats };
  return {
    id, name, team, anim, stats,
    pos: { ...spawn.pos },
    facing: spawn.facing,
    hp: stats.maxHp,
    mp: stats.maxMp ?? 0,
    state: 'idle', stateMs: 0, walkMs: 0, cooldownMs: 0,
    lastAttackActivationMs: null,
    attack: null, attacksStarted: 0,
    exitPath: null,
    caster: null,
    bard: false,
    merchant: false,
    rogue: false,
    monster: null,
    boss: null,
    skillPower: {},
    shield: null,
    guard: null,
    songBuff: null,
    discordDebuff: null,
    appraiseMark: null,
    stunUntilMs: null,
    freezeUntilMs: null,
    evasion: null,
  };
}

/** Give a troop its live skills: power from saved levels, and ready cooldowns. */
function equipSkills(
  actor: Combatant,
  levels: Record<string, number>,
  classOverride?: string,
  requireUnlocked = false,
  equippedActiveSkills?: Record<string, readonly (string | null)[]>,
): void {
  const baseId = classOverride ?? actor.id.replace(/^enemy-/, '').replace(/-\d+$/, '');
  if (SOUL_BURST_ENABLED && isSoulBurstClass(baseId) && (actor.stats.troopLevel ?? 0) >= SOUL_BURST_LEVEL && !actor.summon) {
    actor.soulBurst ??= { classId: baseId, energy: 0, readyAt: 0, queued: false };
  }
  const troop = baseId as 'warden' | 'wizard' | 'priest' | 'bard' | 'merchant' | 'rogue' | 'ninja' | 'brawler' | 'crusader' | 'gunner' | 'reaper' | 'dragoon' | 'samurai' | 'alchemist' | 'aegis-sage' | 'archer' | 'fencer' | LanternClass;
  const baseSkills = LIVE_SKILLS[troop];
  const unlockedUltimates = Object.values(SKILL_BY_ID).filter((skill) => skill.ultimate &&
    skill.troopId === troop && (levels[skill.id] ?? 0) > 0).map(({ id }) => id);
  const retreat = RETREAT_BY_CLASS[baseId];
  const newSkills = requireUnlocked || equippedActiveSkills?.[baseId]
    ? NEW_SKILL_IDS.filter((id) => SKILL_BY_ID[id].troopId === troop) : [];
  const liveAll = baseSkills && [...new Set([...baseSkills, ...newSkills, ...unlockedUltimates, ...(retreat ? [retreat.id] : [])])]
    .filter((id) => isSkillEnabled(id) && (!NEW_SKILL_IDS.some((key) => key === id) || newSkills.includes(id as typeof NEW_SKILL_IDS[number])));
  if (!liveAll) return;
  const slots = equippedActiveSkills?.[baseId]
    ?? (baseId === 'aegis-sage'
      ? [SAGE.imprisonment, SAGE.enlightenment, SAGE.ward]
      : undefined);
  let live = requireUnlocked ? liveAll.filter((id) => Boolean(RETREAT_BY_ID[id]) || (levels[id] ?? 0) >= 1) : liveAll;
  if (slots) {
    live = live.filter((id) => Boolean(RETREAT_BY_ID[id]) || SKILL_BY_ID[id]?.kind !== 'active' || slots.slice(0, 3).includes(id));
    live = [...live].sort((a, b) => {
      const ia = slots.indexOf(a);
      const ib = slots.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return 0;
    });
  }
  actor.basicSkillId = BASIC_SKILL[troop];
  if (troop === 'priest') {
    actor.blessingRank = levels[BLESSING_ID] ?? 1;
    const savedDev = levels['priest-devotion'];
    actor.priestDevotionLevel = requireUnlocked
      ? Math.max(0, Math.min(10, savedDev ?? 0))
      : (savedDev !== undefined ? Math.max(0, Math.min(10, savedDev)) : (live.includes('priest-devotion') ? 1 : 0));
  }
  if (troop === 'wizard') {
    const savedCond = levels['wizard-arcane-conduit'];
    actor.wizardConduitLevel = requireUnlocked
      ? Math.max(0, Math.min(10, savedCond ?? 0))
      : (savedCond !== undefined ? Math.max(0, Math.min(10, savedCond)) : (live.includes('wizard-arcane-conduit') ? 1 : 0));
  }
  if (troop === 'aegis-sage') actor.arcaneWisdomCharges = 0;
  if (troop === 'fencer') {
    actor.fencerSkillLevels = {
      exploit: levels['fencer-exploit-weakness'] ?? 0,
      precision: levels['fencer-duelists-precision'] ?? 0,
      parry: levels['fencer-masterful-parry'] ?? 0,
    };
  }
  if (troop === 'reaper') {
    const saved = levels['reaper-grim-momentum'];
    actor.reaperGrimLevel = requireUnlocked
      ? Math.max(0, Math.min(5, saved ?? 0))
      : (saved !== undefined ? Math.max(0, Math.min(5, saved)) : (live.includes('reaper-grim-momentum') ? 1 : 0));
    const savedEclipse = levels['reaper-crimson-eclipse'];
    actor.reaperEclipseLevel = requireUnlocked
      ? Math.max(0, Math.min(5, savedEclipse ?? 0))
      : (savedEclipse !== undefined ? Math.max(0, Math.min(5, savedEclipse)) : (live.includes('reaper-crimson-eclipse') ? 1 : 0));
  }
  if (troop === 'samurai') {
    const saved = levels['samurai-heartseeker'];
    actor.samuraiHeartseekerLevel = requireUnlocked
      ? Math.max(0, Math.min(10, saved ?? 0))
      : (saved !== undefined ? Math.max(0, Math.min(10, saved)) : (live.includes('samurai-heartseeker') ? 1 : 0));
  }
  for (const id of [actor.basicSkillId, ...live]) {
    actor.skillPower[id] = skillPower(levels, id) * skillBuildMultiplier(id, actor.stats);
  }
  actor.skillStates = live.map((skillId) => ({
    skillId, cooldownMs: skillCooldownMs(skillId), remainingMs: 0, lastActivationMs: null,
  }));
}

export type LiveClassId = 'warden' | 'wizard' | 'priest' | 'bard' | 'merchant' | 'rogue' | 'ninja' | 'brawler' | 'crusader' | 'gunner' | 'reaper' | 'dragoon' | 'samurai' | 'alchemist' | 'aegis-sage' | 'archer' | 'fencer' | LanternClass;

/** Create a class-kit combatant on either team (used by Guild War for rival guild troops). */
export function createClassCombatant(opts: {
  id: string;
  name?: string;
  classId: LiveClassId;
  team: Team;
  pos: GridPoint;
  facing: Direction;
  stats?: Partial<CombatStats>;
  skillLevels?: Record<string, number>;
  activeSkills?: readonly string[];
  weaponId?: string;
  boss?: 'mini' | 'mvp' | null;
}): Combatant {
  const { classId } = opts;
  const char = CHARACTERS[classId];
  const anim =
    isLanternClass(classId) ? LANTERN_KITS[classId].anim : classId === 'warden' ? WARDEN_ANIM
      : classId === 'bard' ? BARD_ANIM
        : classId === 'merchant' ? MERCHANT_ANIM
          : classId === 'rogue' ? ROGUE_ANIM
            : classId === 'ninja' ? NINJA_ANIM
              : classId === 'brawler' ? BRAWLER_ANIM
                : classId === 'crusader' ? CRUSADER_ANIM
                  : classId === 'gunner' ? GUNNER_ANIM
                    : classId === 'archer' ? ARCHER_ANIM
                      : classId === 'reaper' ? REAPER_ANIM
                        : classId === 'dragoon' ? DRAGOON_ANIM
                          : classId === 'samurai' ? SAMURAI_ANIM
                            : classId === 'alchemist' ? ALCHEMIST_ANIM
                              : classId === 'aegis-sage' ? AEGIS_SAGE_ANIM
                                : classId === 'fencer' ? FENCER_ANIM
                                  : CASTER_KITS[classId].anim;
  const actor = makeActor(opts.id, opts.name ?? char.name, opts.team, anim, char.base, {
    pos: opts.pos,
    facing: opts.facing,
    stats: opts.stats,
  });
  if (classId === 'wizard' || classId === 'priest') actor.caster = classId;
  else if (classId === 'bard') actor.bard = true;
  else if (classId === 'merchant') actor.merchant = true;
  else if (classId === 'rogue') actor.rogue = true;
  else if (classId === 'ninja') actor.ninja = true;
  else if (classId === 'brawler') actor.brawler = true;
  else if (classId === 'crusader') actor.crusader = true;
  else if (classId === 'gunner') {
    actor.gunner = true;
    actor.gunnerCartridges = GUNNER_REWORK.startingCartridges;
  }
  else if (classId === 'archer') actor.archer = true;
  else if (classId === 'reaper') actor.reaper = true;
  else if (classId === 'dragoon') actor.dragoon = true;
  else if (classId === 'samurai') actor.samurai = true;
  else if (classId === 'alchemist') actor.alchemist = true;
  else if (classId === 'fencer') actor.fencer = true;
  if (opts.boss) actor.boss = opts.boss;
  // Class kits pay mana for skills like the player's troops do (same defaults as deriveStats).
  actor.stats.maxMp ??= 35;
  actor.stats.mpRegenPerSec ??= 2.5;
  actor.mp = actor.stats.maxMp;
  if (opts.weaponId !== undefined) actor.equippedWeaponId = opts.weaponId;
  equipSkills(actor, opts.skillLevels ?? {}, classId, false,
    opts.activeSkills ? { [classId]: opts.activeSkills } : undefined);
  return actor;
}

/** Create the targetable Crystal Seal objective for Guild War. */
export function createCrystalSealCombatant(team: Team, pos: GridPoint, maxHp: number): Combatant {
  const actor = makeActor('crystal-seal', 'Crystal Seal', team, WARDEN_ANIM, {
    ...WARDEN_STATS,
    maxHp,
    damage: 0,
    range: 0,
    moveSpeed: 0,
    aggroRange: 0,
    recoveryMs: 999999,
  }, { pos, facing: 'sw' });
  actor.sealOwner = 'neutral';
  return actor;
}

/**
 * Whether `actor` may attack `other`. Troops attack the opposing team. The Crystal Seal
 * never attacks, and every team except its owner may attack it.
 */
export function canAttack(actor: Combatant, other: Combatant): boolean {
  if (actor.sealOwner !== undefined) return false;
  if (other.sealOwner !== undefined) return other.sealOwner !== actor.team;
  return actor.team !== other.team;
}

function canAutoEngage(actor: Combatant, other: Combatant): boolean {
  return !actor.awaitingProvocation && !other.awaitingProvocation && canAttack(actor, other);
}

/** Objectives and training dummies stay where they are when hit. */
const immovable = (a: Combatant) => Boolean(a.trainingDummy) || a.sealOwner !== undefined;

function makeEnemy(spawn: EnemySpawn): Combatant {
  const m = MONSTERS[spawn.kind];
  const a = makeActor(spawn.id, spawn.name ?? m.name, 'crypt', m.anim, m.base, spawn);
  a.monster = spawn.kind;
  a.monsterLevel = spawn.monsterLevel;
  a.boss = spawn.boss ?? (m.isBoss ? 'mini' : null);
  return a;
}

export function createTrainingTarget(anim: ActorAnimDef, pos: GridPoint, facing: Direction): Combatant {
  const actor = makeActor(anim.id, 'Training Dummy', 'crypt', anim, {
    ...SKELETON_STATS, maxHp: 100, damage: 0, moveSpeed: 0, aggroRange: 0, range: 0,
    def: 0, mdef: 0, flee: 0,
  }, { pos, facing });
  actor.trainingDummy = true;
  return actor;
}

export interface EncounterOptions {
  room?: RoomDef;
  /** Crit-roll seed; defaults to the setup's seed, then 1. */
  seed?: number;
  /** Derived hero stats snapshotted at encounter start. Setup overrides still apply on top. */
  heroStats?: CombatStats;
  /** Gameplay runs: troops withdraw through the entrance after a victory. */
  withdrawOnVictory?: boolean;
  /** Derived stats for the other troops, by id. Falls back to catalog base stats. */
  troopStats?: Partial<Record<CasterId | 'bard' | 'merchant' | 'rogue' | 'ninja' | 'brawler' | 'crusader' | 'gunner' | 'reaper' | 'dragoon' | 'samurai' | 'alchemist' | 'aegis-sage' | 'archer' | 'fencer' | LanternClass, CombatStats>>;
  /** Equipped weapon item IDs by troop id. */
  troopWeapons?: Partial<Record<string, string>>;
  /** Emberstead guards who join a newly started gameplay expedition. */
  recruits?: number;
  /** Warden-derived guard stats before applying weapon enchants. */
  recruitBaseStats?: CombatStats;
  /** Active party troop IDs (for gameplay runs). Omit to use the setup's default party. */
  activeParty?: string[];
  /** Use active party order for the authored Crypt entry positions. */
  formationEntry?: boolean;
  formationPattern?: readonly FormationCell[];
  /** Saved skill levels (Skill Troops). Missing skills count as Level 1 unless requireUnlockedSkills is true. */
  skillLevels?: Record<string, number>;
  /** When true, only non-basic skills with level >= 1 are equipped. */
  requireUnlockedSkills?: boolean;
  /** Per-troop equipped active skill hotkeys (up to 3). */
  equippedActiveSkills?: Record<string, readonly (string | null)[]>;
  /** Initial skill activation mode ('auto' by default). */
  skillMode?: 'auto' | 'manual';
}

export function createEncounter(setup: EncounterSetup, opts: EncounterOptions = {}): Encounter {
  const enc = buildEncounter(setup, opts);
  for (const a of enc.actors) {
    if (a.team === 'hero') {
      equipSkills(a, enc.skillLevels, undefined, Boolean(enc.requireUnlockedSkills), enc.equippedActiveSkills);
    }
  }
  applyInspiringAura(enc);
  return enc;
}

/**
 * Re-apply saved skill levels and Active Skill Hotkeys to the hero troops of a running encounter,
 * so long-lived fights (wild maps, the dummy test) pick up loadout changes without a redeploy.
 * Cooldowns belong to the troop and skill, even while the skill is unequipped.
 */
export function syncSkillLoadout(
  enc: Encounter,
  skillLevels: Record<string, number>,
  equippedActiveSkills: Record<string, readonly (string | null)[]>,
): boolean {
  enc.skillLevels = { ...skillLevels };
  enc.equippedActiveSkills = equippedActiveSkills;
  let changed = false;
  for (const actor of enc.actors) {
    if (actor.team !== 'hero') continue;
    const before = actor.skillStates ?? [];
    const prev = new Map(before.map((s) => [s.skillId, s]));
    const charges = actor.arcaneWisdomCharges;
    equipSkills(actor, enc.skillLevels, undefined, Boolean(enc.requireUnlockedSkills), equippedActiveSkills);
    if (charges !== undefined) actor.arcaneWisdomCharges = charges;
    actor.skillStates = actor.skillStates?.map((state) => {
      const saved = prev.get(state.skillId) ?? actor.unequippedSkillCooldowns?.get(state.skillId);
      actor.unequippedSkillCooldowns?.delete(state.skillId);
      prev.delete(state.skillId);
      return saved ?? state;
    });
    for (const state of prev.values()) {
      if (state.remainingMs <= 0) continue;
      actor.unequippedSkillCooldowns ??= new Map();
      actor.unequippedSkillCooldowns.set(state.skillId, state);
    }
    const after = actor.skillStates ?? [];
    if (after.length !== before.length || after.some((s, i) => s.skillId !== before[i]?.skillId)) changed = true;
  }
  const live = (actorId: string, skillId: string) =>
    enc.actors.find((a) => a.id === actorId)?.skillStates?.some((s) => s.skillId === skillId) ?? false;
  enc.queuedSkills = enc.queuedSkills.filter((q) => live(q.actorId, q.skillId));
  return changed;
}

/** Return the IDs of all non-summon hero combatants that are currently alive. */
export function livingHeroIds(enc: Encounter): string[] {
  return enc.actors
    .filter((a) => a.team === 'hero' && !a.summon && a.hp > 0 && a.state !== 'dead')
    .map((a) => a.id);
}

/** Restore full HP and SP (MP) on living hero combatants matching `troopIds` when they level up. */
export function restoreActorsOnLevelUp(enc: Encounter, troopIds: readonly string[]): string[] {
  if (troopIds.length === 0) return [];
  const ids = new Set(troopIds);
  const restored: string[] = [];
  for (const actor of enc.actors) {
    if (actor.team !== 'hero' || actor.summon || !ids.has(actor.id)) continue;
    if (actor.hp <= 0 || actor.state === 'dead' || actor.state === 'gone') continue;
    actor.hp = actor.stats.maxHp;
    if (actor.stats.maxMp !== undefined) actor.mp = actor.stats.maxMp;
    restored.push(actor.id);
  }
  return restored;
}

function buildEncounter(setup: EncounterSetup, opts: EncounterOptions): Encounter {
  const seed = (opts.seed ?? setup.seed ?? 1) >>> 0;
  const { warden } = CHARACTERS;
  const waves: EnemySpawn[][] = setup.waves
    ?? (setup.skeleton ? [[{ ...setup.skeleton, id: 'skeleton', kind: 'skeleton' }]] : []);
  const room = opts.room ?? CRYPT_ROOM;
  const authoredTroops = opts.formationEntry ? [] : setup.troops ?? [];
  const occupied = new Set([setup.warden, ...authoredTroops, ...(waves[0] ?? [])].map((x) => cellKey(cellOf(x.pos))));
  for (const cell of room.mining.blocked) occupied.add(cellKey(cell));
  const rally = cellOf(setup.warden.pos);
  const distance = (c: typeof rally) => Math.abs(c.gx - rally.gx) + Math.abs(c.gy - rally.gy);
  let spots = floorCells(room).filter((c) => !occupied.has(cellKey(c))).sort((a, b) => distance(a) - distance(b));
  let spotIdx = 0;
  const nextSpot = () => spots[spotIdx++ % Math.max(1, spots.length)] ?? rally;

  const partyActors: Combatant[] = [];
  if (opts.activeParty && opts.activeParty.length > 0) {
    const troopMap = new Map((setup.troops ?? []).map((t) => [t.id, t]));
    const hiredCount: Record<string, number> = {};
    for (const id of opts.activeParty) {
      if (id === 'warden') {
        partyActors.push(makeActor(warden.id, warden.name, 'hero', WARDEN_ANIM, opts.heroStats ?? WARDEN_STATS, setup.warden));
      } else if (isLanternClass(id)) {
        const spot = nextSpot();
        const spawn = troopMap.get(id) ?? { pos: cellCenter(spot.gx, spot.gy), facing: setup.warden.facing };
        partyActors.push(makeActor(id, CHARACTERS[id].name, 'hero', LANTERN_KITS[id].anim,
          opts.troopStats?.[id] ?? CHARACTERS[id].base, spawn));
      } else if (id === 'wizard' || id === 'priest') {
        const c = CHARACTERS[id];
        const spawn = troopMap.get(id) ?? { id, pos: cellCenter(nextSpot().gx, nextSpot().gy), facing: setup.warden.facing };
        const a = makeActor(c.id, c.name, 'hero', CASTER_KITS[id].anim, opts.troopStats?.[id] ?? c.base, spawn);
        a.caster = id;
        partyActors.push(a);
      } else if (id === 'bard' || id === 'merchant' || id === 'rogue' || id === 'ninja' || id === 'brawler' || id === 'crusader' || id === 'gunner' || id === 'reaper' || id === 'dragoon' || id === 'samurai' || id === 'alchemist' || id === 'aegis-sage' || id === 'archer' || id === 'fencer') {
        hiredCount[id] = (hiredCount[id] ?? 0) + 1;
        const count = hiredCount[id];
        const actorId = count === 1 ? id : `${id}-${count}`;
        const c = CHARACTERS[id];
        const spawn = (count === 1 ? troopMap.get(id) : undefined)
          ?? { id, pos: cellCenter(nextSpot().gx, nextSpot().gy), facing: setup.warden.facing };
        const anim = id === 'bard' ? BARD_ANIM
          : id === 'merchant' ? MERCHANT_ANIM
            : id === 'rogue' ? ROGUE_ANIM
              : id === 'ninja' ? NINJA_ANIM
                : id === 'brawler' ? BRAWLER_ANIM
                  : id === 'crusader' ? CRUSADER_ANIM
                    : id === 'gunner' ? GUNNER_ANIM
                      : id === 'archer' ? ARCHER_ANIM
                        : id === 'dragoon' ? DRAGOON_ANIM
                          : id === 'samurai' ? SAMURAI_ANIM
                            : id === 'aegis-sage' ? AEGIS_SAGE_ANIM
                              : id === 'alchemist' ? ALCHEMIST_ANIM
                                : id === 'fencer' ? FENCER_ANIM
                                  : REAPER_ANIM;
        const a = makeActor(actorId, c.name, 'hero', anim, opts.troopStats?.[id] ?? c.base, spawn);
        if (id === 'bard') a.bard = true;
        else if (id === 'merchant') a.merchant = true;
        else if (id === 'rogue') a.rogue = true;
        else if (id === 'ninja') a.ninja = true;
        else if (id === 'brawler') a.brawler = true;
        else if (id === 'crusader') a.crusader = true;
        else if (id === 'gunner') {
          a.gunner = true;
          a.gunnerCartridges = GUNNER_REWORK.startingCartridges;
        }
        else if (id === 'archer') a.archer = true;
        else if (id === 'dragoon') a.dragoon = true;
        else if (id === 'samurai') a.samurai = true;
        else if (id === 'alchemist') a.alchemist = true;
        else if (id === 'fencer') a.fencer = true;
        else if (a.anim !== AEGIS_SAGE_ANIM) a.reaper = true;
        partyActors.push(a);
      } else if (id === 'vanguard' || id === 'pyromancer' || id === 'cleric') {
        hiredCount[id] = (hiredCount[id] ?? 0) + 1;
        const suffix = hiredCount[id];
        const spot = nextSpot();
        const spawn = { pos: cellCenter(spot.gx, spot.gy), facing: setup.warden.facing };
        if (id === 'vanguard') {
          const base = opts.heroStats ?? WARDEN_STATS;
          partyActors.push(makeActor(`${id}-${suffix}`, 'Iron Vanguard', 'hero', WARDEN_ANIM, recruitStats(id, base), spawn));
        } else if (id === 'pyromancer') {
          const base = opts.troopStats?.wizard ?? CHARACTERS.wizard.base;
          const a = makeActor(`${id}-${suffix}`, 'Ash Pyromancer', 'hero', CASTER_KITS.wizard.anim, recruitStats(id, base), spawn);
          a.caster = 'wizard';
          partyActors.push(a);
        } else {
          const base = opts.troopStats?.priest ?? CHARACTERS.priest.base;
          const a = makeActor(`${id}-${suffix}`, 'Lantern Cleric', 'hero', CASTER_KITS.priest.anim, recruitStats(id, base), spawn);
          a.caster = 'priest';
          partyActors.push(a);
        }
      }
    }
  } else {
    partyActors.push(makeActor(warden.id, warden.name, 'hero', WARDEN_ANIM, opts.heroStats ?? WARDEN_STATS, setup.warden));
    for (const t of setup.troops ?? []) {
      if (isLanternClass(t.id)) {
        partyActors.push(makeActor(t.id, CHARACTERS[t.id].name, 'hero', LANTERN_KITS[t.id].anim,
          opts.troopStats?.[t.id] ?? CHARACTERS[t.id].base, t));
      } else if (t.id === 'bard') {
        const c = CHARACTERS.bard;
        const a = makeActor(c.id, c.name, 'hero', BARD_ANIM, opts.troopStats?.bard ?? c.base, t);
        a.bard = true;
        partyActors.push(a);
      } else if (t.id === 'merchant') {
        const c = CHARACTERS.merchant;
        const a = makeActor(c.id, c.name, 'hero', MERCHANT_ANIM, opts.troopStats?.merchant ?? c.base, t);
        a.merchant = true;
        partyActors.push(a);
      } else if (t.id === 'rogue') {
        const c = CHARACTERS.rogue;
        const a = makeActor(c.id, c.name, 'hero', ROGUE_ANIM, opts.troopStats?.rogue ?? c.base, t);
        a.rogue = true;
        partyActors.push(a);
      } else if (t.id === 'ninja' || t.id === 'brawler' || t.id === 'crusader' || t.id === 'gunner' || t.id === 'reaper' || t.id === 'dragoon' || t.id === 'samurai' || t.id === 'alchemist' || t.id === 'aegis-sage' || t.id === 'archer' || t.id === 'fencer') {
        const c = CHARACTERS[t.id];
        const anim = t.id === 'ninja' ? NINJA_ANIM : t.id === 'brawler' ? BRAWLER_ANIM : t.id === 'crusader' ? CRUSADER_ANIM : t.id === 'gunner' ? GUNNER_ANIM : t.id === 'archer' ? ARCHER_ANIM : t.id === 'dragoon' ? DRAGOON_ANIM : t.id === 'samurai' ? SAMURAI_ANIM : t.id === 'alchemist' ? ALCHEMIST_ANIM : t.id === 'aegis-sage' ? AEGIS_SAGE_ANIM : t.id === 'fencer' ? FENCER_ANIM : REAPER_ANIM;
        const a = makeActor(c.id, c.name, 'hero', anim, opts.troopStats?.[t.id] ?? c.base, t);
        if (t.id === 'ninja') a.ninja = true;
        else if (t.id === 'brawler') a.brawler = true;
        else if (t.id === 'crusader') a.crusader = true;
        else if (t.id === 'gunner') {
          a.gunner = true;
          a.gunnerCartridges = GUNNER_REWORK.startingCartridges;
        }
        else if (t.id === 'archer') a.archer = true;
        else if (t.id === 'dragoon') a.dragoon = true;
        else if (t.id === 'samurai') a.samurai = true;
        else if (t.id === 'alchemist') a.alchemist = true;
        else if (t.id === 'fencer') a.fencer = true;
        else if (a.anim !== AEGIS_SAGE_ANIM) a.reaper = true;
        partyActors.push(a);
      } else {
        const c = CHARACTERS[t.id];
        const a = makeActor(c.id, c.name, 'hero', CASTER_KITS[t.id].anim, opts.troopStats?.[t.id] ?? c.base, t);
        a.caster = t.id;
        partyActors.push(a);
      }
    }
  }

  for (const a of partyActors) {
    const baseId = a.id.replace(/-\d+$/, '');
    a.equippedWeaponId = opts.troopWeapons?.[a.id] ?? opts.troopWeapons?.[baseId] ?? null;
  }

  if (opts.formationEntry && opts.activeParty?.length && partyActors.length) {
    const facing = setup.warden.facing;
    const rear = (c: typeof rally) => facing === 'ne' ? c.gy - rally.gy
      : facing === 'sw' ? rally.gy - c.gy : facing === 'nw' ? c.gx - rally.gx : rally.gx - c.gx;
    const row = (c: typeof rally) => rear(c) || Number.MAX_SAFE_INTEGER;
    const rearSpots = spots.filter((c) => rear(c) >= 0).sort((a, b) => row(a) - row(b) || distance(a) - distance(b));
    const ordered = [...rearSpots, ...spots.filter((c) => rear(c) < 0)];
    const pattern = fitFormationPattern(opts.formationPattern, partyActors.length - 1);
    const available = new Map(ordered.map((cell) => [cellKey(cell), cell]));
    const requested = isSingleFile(pattern) ? [] : pattern.map((box) => {
      const key = cellKey(formationPoint(rally, facing, box));
      const cell = available.get(key);
      available.delete(key);
      return cell;
    });
    const remaining = available.values();
    for (const [i, actor] of partyActors.entries()) {
      const cell = i === 0 ? rally : requested[i - 1] ?? remaining.next().value ?? rally;
      actor.pos = cellCenter(cell.gx, cell.gy);
      actor.facing = facing;
    }
    const placed = new Set(partyActors.map((actor) => cellKey(cellOf(actor.pos))));
    spots = spots.filter((c) => !placed.has(cellKey(c)));
    spotIdx = 0;
  }

  const recruited: Combatant[] = [];
  if (opts.recruits) {
    const base = opts.recruitBaseStats ?? opts.heroStats ?? WARDEN_STATS;
    const stats = {
      ...base, maxHp: Math.max(1, Math.round(base.maxHp * 0.65)), damage: Math.max(1, Math.round(base.damage * 0.55)),
      weaponAffixes: undefined, monsterCardPassives: undefined,
    };
    for (let i = 0; i < opts.recruits; i++) {
      const spot = nextSpot();
      recruited.push(makeActor(`ember-guard-${i + 1}`, 'Emberstead Guard', 'hero', WARDEN_ANIM, stats, {
        pos: cellCenter(spot.gx, spot.gy), facing: setup.warden.facing,
      }));
    }
  }
  return {
    room,
    timeMs: 0,
    actors: [
      ...partyActors,
      ...recruited,
      ...(waves[0] ?? []).map(makeEnemy),
    ],
    events: [],
    nextAttackId: 1,
    winner: null,
    seed,
    rngState: seed,
    withdrawOnVictory: opts.withdrawOnVictory ?? false,
    projectiles: [],
    nextProjectileId: 1,
    waves,
    waveIndex: 0,
    waveClearedAt: null,
    storms: [],
    sanctuaryFields: [],
    pendingHeals: [],
    miasmaPools: [],
    pendingVolatileHits: [],
    pendingDominoes: [],
    nextEffectId: 1,
    skillLevels: { ...(opts.skillLevels ?? {}) },
    requireUnlockedSkills: Boolean(opts.requireUnlockedSkills),
    equippedActiveSkills: opts.equippedActiveSkills,
    limitSkillsToBasicRange: setup.limitSkillsToBasicRange,
    skillMode: opts.skillMode ?? 'auto',
    queuedSkills: [],
  };
}

/**
 * Bring in the next wave. Pending attacks and projectiles from the finished wave expire
 * first; surviving troops keep their HP and position, and fallen troops stay down.
 */
function startNextWave(enc: Encounter): void {
  if (enc.lantern) {
    enc.lantern.flights = [];
    enc.lantern.fields = [];
    enc.lantern.souls = [];
  }
  clearUltimates(enc, ultimateHooks(enc));
  clearSoulBursts(enc);
  for (const p of enc.projectiles) {
    enc.events.push({ t: enc.timeMs, type: 'projectile-expire', projectileId: p.id, reason: 'encounter-over' });
  }
  enc.projectiles = [];
  enc.swordSlashWaves = undefined;
  enc.storms = [];
  enc.pendingHeals = [];
  enc.miasmaPools = [];
  enc.pendingVolatileHits = [];
  enc.pendingDominoes = [];
  enc.pendingFrozenHarvests = undefined;
  enc.bloodDominions = undefined;
  enc.pendingOverreactions = undefined;
  enc.pendingGrandReactions = undefined;
  enc.celestialArrowfalls = undefined;
  enc.eternalSymphonies = undefined;
  enc.pendingRelentlessPunches = undefined;
  enc.divineBastions = undefined;
  enc.pendingPermafrostShatters = undefined;
  enc.pendingBorealCollapses = undefined;
  enc.pendingPiercingFangs = undefined;
  enc.pendingDragonfalls = undefined;
  enc.primordialForests = undefined;
  enc.pendingGlacialRipostes = undefined;
  enc.pendingStarpointThrusts = undefined;
  enc.pendingOverclockedBullets = undefined;
  enc.pendingSovereignArtillery = undefined;
  enc.pendingGoldenCrushing = undefined;
  enc.pendingBullionCataclysm = undefined;
  enc.covenantZones = undefined;
  enc.pendingEclipseShurikens = undefined;
  enc.seraphicZones = undefined;
  enc.pendingNightshadeSlashes = undefined;
  enc.pendingEmberglassSlashes = undefined;
  enc.pendingCinderheartBlasts = undefined;
  enc.pendingAstralDetonations = undefined;
  enc.sageCasts = [];
  enc.arcaneBarriers = undefined;
  for (const a of enc.actors) {
    if (a.team !== 'hero' || a.state === 'dead' || a.state === 'gone') continue;
    a.attack = null;
    a.cooldownMs = 0;
    if (a.state === 'attack') { a.state = 'idle'; a.stateMs = 0; }
  }
  enc.waveIndex++;
  enc.waveClearedAt = null;
  enc.actors.push(...enc.waves[enc.waveIndex].map(makeEnemy));
  enc.events.push({ t: enc.timeMs, type: 'wave-start', wave: enc.waveIndex });
  applyInspiringAura(enc);
}

/** Clip time shown for an attack: windup on its own speed, the rest on attack speed. */
export function attackClipTime(atk: AttackInProgress): number {
  if (atk.castMs > 0) {
    // Hold the channeling cast frame just before release until the cast bar completes.
    return atk.elapsedMs < atk.castMs
      ? Math.min(atk.elapsedMs * atk.windupScale, Math.max(0, atk.impactClipMs - 1))
      : atk.impactClipMs + (atk.elapsedMs - atk.castMs) * atk.timeScale;
  }
  if (atk.impactMs <= 0) {
    return atk.impactClipMs + atk.elapsedMs * atk.timeScale;
  }
  return atk.elapsedMs < atk.impactMs
    ? atk.elapsedMs * (atk.impactClipMs / atk.impactMs)
    : atk.impactClipMs + (atk.elapsedMs - atk.impactMs) * atk.timeScale;
}

export function skywardLandingPoint(room: RoomDef, from: GridPoint, target: GridPoint): GridPoint {
  const distance = dist(from, target);
  if (distance <= 0.9) return from;
  const dest = {
    gx: target.gx - (target.gx - from.gx) * 0.85 / distance,
    gy: target.gy - (target.gy - from.gy) * 0.85 / distance,
  };
  return room.walls.length === 0 || isFloor(room, cellOf(dest)) ? dest : from;
}

function isMagicAttack(attacker: Combatant | undefined, skillId?: string): boolean {
  if (skillId) {
    return (
      skillId.startsWith('wizard-')
      || skillId.startsWith('priest-')
      || skillId.startsWith('bard-')
      || skillId.startsWith('serpent-')
      || skillId.startsWith('alchemist-')
      || skillId === 'solar-rupture'
      || skillId === 'sporefall-bloom'
      || skillId === 'amber-pyre-rupture'
      || skillId === 'glacial-shatter' || skillId === ABSOLUTE_ZERO.id
      || skillId === 'void-singularity' || skillId === 'void-singularity-tick'
      || skillId === 'enchant-blazing'
      || skillId === 'enchant-tempest'
      || skillId === 'crusader-judgement-smite'
      || skillId === SANCTIFIED_BASTION
    );
  }
  return Boolean(attacker?.caster || attacker?.bard || attacker?.alchemist
    || attacker?.monster === 'dustwisp' || attacker?.monster === 'gloomspore-puffball' || attacker?.monster === 'cryowisp' || attacker?.monster === 'lanternshade');
}

/** Defensive element: snapshotted stats first, then the monster catalog, else Neutral. */
export function defenseElement(c: Combatant): Element {
  return c.stats.element ?? (c.monster ? MONSTERS[c.monster]?.base.element : undefined) ?? 'neutral';
}

/** Attack element of a hit: skill element with weapon endow for troops; spell or attack element for monsters. */
function attackElement(attacker: Combatant, skillId?: string): Element {
  if (attacker.monster) {
    const base = MONSTERS[attacker.monster]?.base;
    return (skillId ? MONSTER_SKILL_ELEMENTS[skillId] : undefined)
      ?? attacker.stats.attackElement ?? base?.attackElement
      ?? attacker.stats.element ?? base?.element ?? 'neutral';
  }
  const id = skillId ?? attacker.basicSkillId;
  return resolveAttackElement(id && SKILL_BY_ID[id] ? skillElement(id) : undefined, attacker.stats.weaponElement);
}

function rollPhysicalHit(enc: Encounter, attacker: Combatant | undefined, target: Combatant): boolean {
  const hit = attacker?.stats.hit ?? 10;
  const flee = target.stats.flee ?? 0;
  const chancePct = Math.max(5, Math.min(100, 90 + hit - flee));
  const feintEvade = (target.feintEvasionUntilMs ?? 0) > enc.timeMs ? skillStatusEffect('fencer-feinting-step').value : 0;
  const deathsFeintEvade = (target.deathsFeintEvasionUntilMs ?? 0) > enc.timeMs ? 20 : 0;
  const evade = Math.max(feintEvade, deathsFeintEvade);
  const burst = target.soulBurst?.cast?.classId;
  const soulEvade = burst === 'fencer' ? 30 : burst === 'rogue' ? 25 : 0;
  const accAfterCarousel = carouselAccuracyChance(chancePct - Math.max(evade, soulEvade), attacker?.carouselAccuracyUntilMs, enc.timeMs);
  return rollCombatChance(enc, phantomAmbushAccuracyChance(accAfterCarousel, attacker?.phantomAmbushAccuracyUntilMs, enc.timeMs));
}

/** Duelist's Precision and En Garde crit chance, capped separately. */
function fencerCritChance(actor: Combatant, now: number): number {
  const t = SKILL_TUNING.fencer;
  const precision = actor.skillPower['fencer-duelists-precision']
    ? Math.min(t.precision.maxCritPct, t.precision.critPct * actor.skillPower['fencer-duelists-precision']) : 0;
  const guard = actor.enGarde && now <= actor.enGarde.untilMs ? actor.enGarde.critPct : 0;
  return precision + guard;
}

/**
 * Riposte cuts the first opposing hit inside its guard window; otherwise Masterful Parry cuts the next
 * frontal physical hit once per 8 s. Neither works during Thousandfold Thrust. Returns the cut in percent.
 */
function fencerGuardCut(enc: Encounter, target: Combatant, attacker: Combatant, magic: boolean): number {
  if (target.ultimatePoseId !== undefined) return 0;
  const riposte = target.riposte;
  if (riposte && !riposte.hitTaken && enc.timeMs <= riposte.untilMs) {
    riposte.hitTaken = true;
    enc.events.push({ t: enc.timeMs, type: 'fencer-riposte-block', actor: target.id, attacker: attacker.id });
    return riposte.reductionPct;
  }
  const power = target.skillPower['fencer-masterful-parry'];
  if (!power || magic || enc.timeMs < (target.parryReadyAt ?? 0)) return 0;
  const frontal = facingFromGridDelta(attacker.pos.gx - target.pos.gx, attacker.pos.gy - target.pos.gy, target.facing) === target.facing;
  if (!frontal) return 0;
  const t = SKILL_TUNING.fencer.parry;
  target.parryReadyAt = enc.timeMs + t.internalCooldownMs;
  enc.events.push({ t: enc.timeMs, type: 'fencer-parry', actor: target.id, attacker: attacker.id });
  return fencerParryReductionPct(Math.max(1, target.fencerSkillLevels?.parry ?? 1));
}

function isExposedBy(target: Combatant, attacker: Combatant | undefined, now: number): boolean {
  return Boolean(attacker?.fencer && target.exposed && target.exposed.sourceId === attacker.id && now <= target.exposed.untilMs);
}

/** Mark a target Exposed to this Fencer. Refreshes, never stacks. */
function exposeTarget(enc: Encounter, actor: Combatant, target: Combatant): void {
  if (!living(target)) return;
  const t = SKILL_TUNING.fencer.exposed;
  const exp = fencerExploitWeaknessScaling(Math.max(1, actor.fencerSkillLevels?.exploit ?? 1));
  const untilMs = enc.timeMs + t.durationMs;
  target.exposed = { sourceId: actor.id, ...exp, untilMs };
  enc.events.push({ t: enc.timeMs, type: 'fencer-exposed', source: actor.id, target: target.id, untilMs });
}

/** Apply an impact's configured contacts without repeating the action that produced it. */
function applyContactHits(count: number, ...hit: Parameters<typeof applyHit>): ReturnType<typeof applyHit> {
  const target = hit[3];
  let result: ReturnType<typeof applyHit>;
  for (let index = 0; index < count && living(target); index++) {
    result = applyHit(...hit) ?? result;
  }
  return result;
}

const DIRECT_RANGED_SKILLS: ReadonlySet<string> = new Set([
  'gunner-buckshot-blast', 'gunner-backstep-shot', DEADEYE_CANNON, DEATH_CAROUSEL,
  SKYFALL_ARROWSTORM, GALE_PRISM_BARRAGE, PHANTOM_CLONE_AMBUSH,
]);

function addCrusaderRetribution(crusader: Combatant, now: number, amount: number): void {
  if (!crusader.crusader || amount <= 0) return;
  const maxStore = Math.max(1, Math.round(crusader.stats.maxHp * CRUSADER_REWORK.retributionMaxHpFrac));
  const cur = crusader.crusaderRetribution && crusader.crusaderRetribution.untilMs > now
    ? crusader.crusaderRetribution.amount : 0;
  crusader.crusaderRetribution = {
    amount: Math.min(maxStore, cur + amount),
    untilMs: now + CRUSADER_REWORK.retributionDurationMs,
  };
}

function tryCrusaderRetributionMp(crusader: Combatant, now: number): void {
  if (!crusader.crusader || !crusader.skillPower['crusader-retribution']) return;
  const t = SKILL_TUNING.retribution;
  if (now < (crusader.retributionMpReadyAtMs ?? 0)) return;
  crusader.retributionMpReadyAtMs = now + t.mpIcdMs;
  const maxMp = crusader.stats.maxMp ?? 0;
  if (maxMp > 0) crusader.mp = Math.min(maxMp, crusader.mp + t.mpRestore);
}

function hasRemovableDebuff(ally: Combatant, now: number): boolean {
  return Boolean(
    (ally.bleed && ally.bleed.untilMs > now)
    || (ally.scarletBleed && ally.scarletBleed.untilMs > now)
    || (ally.poison && ally.poison.untilMs > now)
    || (ally.discordDebuff && ally.discordDebuff.untilMs > now)
    || (ally.enchantFrost && ally.enchantFrost.untilMs > now)
    || (ally.archerSlow && ally.archerSlow.untilMs > now)
    || (ally.miasmaDebuff && ally.miasmaDebuff.untilMs > now)
    || (ally.aegisPhysWeakenUntilMs ?? 0) > now
    || (ally.deathsCurseUntilMs ?? 0) > now,
  );
}

/** Priest Devotion: restore MP once per successful active healing cast (2s ICD, no overhealing/passive ticks). */
export function triggerPriestDevotion(enc: Encounter, priest: Combatant | undefined, castId: number, actualHealed: number): void {
  if (!priest || !living(priest) || priest.caster !== 'priest' || actualHealed <= 0) return;
  const devLevel = (priest.priestDevotionLevel ?? 0) > 0
    ? priest.priestDevotionLevel!
    : (priest.skillPower['priest-devotion'] ? 1 : 0);
  if (devLevel <= 0) return;
  if (enc.timeMs < (priest.devotionReadyAtMs ?? 0)) return;
  const seen = (priest.devotionTriggeredCasts ??= new Set());
  if (seen.has(castId)) return;
  if (seen.size >= 16) {
    const oldest = seen.values().next().value;
    if (oldest !== undefined) seen.delete(oldest);
  }
  seen.add(castId);
  priest.devotionReadyAtMs = enc.timeMs + SKILL_TUNING.devotion.icdMs;
  const mpGain = priestDevotionMp(devLevel);
  priest.mp = Math.min(priest.stats.maxMp ?? 60, priest.mp + mpGain);
}

function cleanseOneDebuff(ally: Combatant, now: number): boolean {
  if (ally.bleed && ally.bleed.untilMs > now) { ally.bleed = null; return true; }
  if (ally.scarletBleed && ally.scarletBleed.untilMs > now) { ally.scarletBleed = null; return true; }
  if (ally.poison && ally.poison.untilMs > now) { ally.poison = null; return true; }
  if (ally.discordDebuff && ally.discordDebuff.untilMs > now) { ally.discordDebuff = null; return true; }
  if (ally.enchantFrost && ally.enchantFrost.untilMs > now) { ally.enchantFrost = undefined; return true; }
  if (ally.archerSlow && ally.archerSlow.untilMs > now) { ally.archerSlow = undefined; return true; }
  if (ally.miasmaDebuff && ally.miasmaDebuff.untilMs > now) { ally.miasmaDebuff = undefined; return true; }
  if ((ally.aegisPhysWeakenUntilMs ?? 0) > now) { ally.aegisPhysWeakenUntilMs = null; return true; }
  if ((ally.deathsCurseUntilMs ?? 0) > now) { ally.deathsCurseUntilMs = undefined; return true; }
  return false;
}

function stepCrusaderZones(enc: Encounter): void {
  const now = enc.timeMs;
  // 1. Guardian's Covenant: grant 6% Crusader Max HP shield (capped 15% recipient Max HP) once per ally on entry
  for (const crusader of enc.actors) {
    if (!living(crusader) || !crusader.guardiansCovenant) continue;
    if (now >= crusader.guardiansCovenant.untilMs) {
      crusader.guardiansCovenant = null;
      continue;
    }
    const cov = crusader.guardiansCovenant;
    const remMs = cov.untilMs - now;
    for (const ally of enc.actors) {
      if (!living(ally) || ally.team !== crusader.team || cov.shieldedAllies.has(ally.id)) continue;
      if (dist(crusader.pos, ally.pos) <= CRUSADER_REWORK.covenantRadius + 0.05) {
        cov.shieldedAllies.add(ally.id);
        const raw = Math.round(crusader.stats.maxHp * CRUSADER_REWORK.covenantShieldCrusaderFrac);
        const cap = Math.round(ally.stats.maxHp * CRUSADER_REWORK.covenantShieldRecipientCapFrac);
        let amount = Math.max(1, Math.min(raw, cap));
        if (crusader.equippedWeaponId === 'permafrost-morning-star-bulwark') {
          amount = Math.round(amount * 1.2);
        }
        if (crusader.equippedWeaponId === 'dawnbreaker-mace-aegis' && ally.hp / ally.stats.maxHp < 0.4) {
          amount = Math.round(amount * 1.3);
          enc.events.push({ t: now, type: 'dawnbreakers-protection', source: crusader.id, target: ally.id, at: { ...ally.pos } });
        }
        grantShield(enc, crusader.id, ally, GUARDIANS_COVENANT, amount, remMs);
      }
    }
  }
  // 2. Sanctified Bastion: stationary 2.5t zones (3 Holy magic pulses, 10% ally DR, 1-time debuff cleanse on entry)
  if (!enc.sanctifiedBastions?.length) return;
  enc.sanctifiedBastions = enc.sanctifiedBastions.filter((z) => {
    if (now >= z.untilMs) return false;
    const source = enc.actors.find((a) => a.id === z.sourceId);
    // First-entry cleanse for allies inside the sacred zone
    for (const ally of enc.actors) {
      if (!living(ally) || ally.team !== z.team || z.cleansedAllies.has(ally.id)) continue;
      if (dist(z.center, ally.pos) <= CRUSADER_REWORK.bastionRadius + 0.05) {
        z.cleansedAllies.add(ally.id);
        cleanseOneDebuff(ally, now);
      }
    }
    // 3 Holy magic pulses at 0, 1500, 3000 ms
    const elapsed = now - z.startedAt;
    while (z.pulsesFired < CRUSADER_REWORK.bastionPulseTimes.length && elapsed + 1e-6 >= CRUSADER_REWORK.bastionPulseTimes[z.pulsesFired]) {
      const pi = z.pulsesFired;
      z.pulsesFired++;
      enc.events.push({ t: now, type: 'sanctified-bastion-pulse', source: z.sourceId, center: { ...z.center }, pulseIndex: pi });
      if (source && living(source)) {
        const dmg = Math.max(1, Math.round(source.stats.magicAttack * CRUSADER_REWORK.bastionPulseMatkMul * z.power));
        const attackId = enc.nextAttackId++;
        for (const foe of enc.actors) {
          if (!living(foe) || foe.team === z.team) continue;
          if (dist(z.center, foe.pos) <= CRUSADER_REWORK.bastionRadius + 0.05) {
            applyHit(enc, source.id, attackId, foe, { ...source.stats, damage: dmg, guaranteedHit: true }, undefined, SANCTIFIED_BASTION);
          }
        }
      }
    }
    return true;
  });
}

function stepSkyfallArrowstorms(enc: Encounter): void {
  const now = enc.timeMs;
  if (!enc.skyfallArrowstorms?.length) return;
  enc.skyfallArrowstorms = enc.skyfallArrowstorms.filter((z) => {
    if (now >= z.untilMs && z.wavesFired >= ARCHER_REWORK.arrowstormWaves) return false;
    const source = enc.actors.find((a) => a.id === z.sourceId);
    const elapsed = now - z.startedAt;
    while (z.wavesFired < ARCHER_REWORK.arrowstormWaves && elapsed + 1e-6 >= z.wavesFired * ARCHER_REWORK.arrowstormWaveIntervalMs) {
      const wi = z.wavesFired;
      z.wavesFired++;
      enc.events.push({ t: now, type: 'skyfall-arrowstorm-wave', source: z.sourceId, center: { ...z.center }, waveIndex: wi });
      if (source && living(source)) {
        const dmg = Math.max(1, Math.round(source.stats.damage * ARCHER_REWORK.arrowstormWaveAtkMul * z.power));
        const attackId = enc.nextAttackId++;
        for (const foe of enc.actors) {
          if (!living(foe) || foe.team === z.team) continue;
          if (dist(z.center, foe.pos) <= ARCHER_REWORK.arrowstormRadius + 0.05) {
            applyHit(
              enc, source.id, attackId, foe,
              { ...source.stats, damage: dmg, eagleEyeOrigin: z.origin },
              undefined, SKYFALL_ARROWSTORM, false, false, false,
            );
          }
        }
      }
    }
    return now < z.untilMs || z.wavesFired < ARCHER_REWORK.arrowstormWaves;
  });
}

function brawlerMomentumCount(actor: Combatant, now: number): number {
  return actor.brawlerMomentum && actor.brawlerMomentum.untilMs > now ? actor.brawlerMomentum.stacks : 0;
}

function gainBrawlerMomentum(actor: Combatant, now: number, amount: number, attackId?: number): void {
  if (!actor.brawler || amount <= 0) return;
  const cur = actor.brawlerMomentum && actor.brawlerMomentum.untilMs > now
    ? actor.brawlerMomentum
    : { stacks: 0, untilMs: now + BRAWLER_REWORK.momentumDurationMs, countedAttacks: new Set<number>() };
  if (attackId !== undefined) {
    if (cur.countedAttacks.has(attackId)) return;
    cur.countedAttacks.add(attackId);
    if (cur.countedAttacks.size > 24) cur.countedAttacks.clear();
  }
  cur.stacks = Math.min(BRAWLER_REWORK.maxMomentum, cur.stacks + amount);
  cur.untilMs = now + BRAWLER_REWORK.momentumDurationMs;
  actor.brawlerMomentum = cur;
}

function refundBrawlerMomentumMp(actor: Combatant, consumed: number): void {
  if (!actor.brawler || consumed <= 0) return;
  const maxMp = actor.stats.maxMp ?? 0;
  if (maxMp > 0) actor.mp = Math.min(maxMp, actor.mp + consumed * BRAWLER_REWORK.mpRefundPerStack);
}

/** Resolve one hit: physical Hit vs Flee roll, seeded crit roll, damage, clamp, event, death. */
function applyHit(
  enc: Encounter, attackerId: string, attackId: number, target: Combatant,
  offense: {
    damage: number; critChancePct: number; critDamagePct: number; ignoreDefense?: boolean;
    bypassGuard?: boolean; forcedElement?: Element; eagleEyeOrigin?: GridPoint;
    ultimateProcs?: UltimateProcs; shot?: boolean; projectile?: boolean; guaranteedHit?: boolean;
    forceCrit?: boolean; bonusCritDamagePct?: number; defBypassPct?: number;
    skipExposed?: boolean; exposedMul?: number; exposedBonusDamage?: number;
    releasedMonsterLevel?: number; releasedMonsterBoss?: boolean; magicOverride?: boolean;
    fromBloodRetribution?: boolean;
    soul?: { magic: boolean; critical: boolean; bypass: number; magicShare?: number; element?: Element };
  }, projectileId?: number,
  skillId?: string, secondary = false, secondaryCanCrit = false, periodic = false,
): { immune: boolean; hpLost: number } | undefined {
  if (!living(target)) return;
  const hpBefore = target.hp;
  const attacker = enc.actors.find((a) => a.id === attackerId);
  if (target.awaitingProvocation && attacker?.team === 'hero') target.awaitingProvocation = false;
  if (target.sealOwner !== undefined) {
    // The owner's own hits (a swing or projectile already under way at capture) never land on its seal.
    if (!attacker || !canAttack(attacker, target)) return;
    target.sealLastHitBy = attacker.team;
  }
  const config = SKILL_COMBAT_BY_ID[skillId ?? attacker?.basicSkillId ?? ''];
  const magic = offense.soul?.magic ?? offense.magicOverride ?? (config ? config.damageType === 'magic' : isMagicAttack(attacker, skillId));
  const ultimateHit = skillId !== undefined && SKILL_BY_ID[skillId]?.ultimate;
  if (!secondary && !magic && !ultimateHit && !offense.ignoreDefense && !offense.guaranteedHit && !rollPhysicalHit(enc, attacker, target)) {
    enc.events.push({
      t: enc.timeMs, type: 'dodge', attackId, attacker: attackerId, target: target.id,
      ...(projectileId !== undefined ? { projectileId } : {}),
      ...(skillId ? { skillId } : {}),
    });
    return;
  }
  const blessing = attacker?.blessing;
  let baseDmg = !secondary && blessing && blessing.untilMs > enc.timeMs
    ? offense.damage * (1 + blessing.damagePct / 100) : offense.damage;
  const cardHit = {
    magic,
    projectile: offense.projectile || projectileId !== undefined,
    melee: !offense.soul && !offense.projectile && projectileId === undefined && !magic && Boolean(attacker && attacker.stats.range < 2),
  };
  const opposingHit = !secondary && attacker && attacker.team !== target.team;
  const enemyArea = Boolean(attacker && attacker.team !== target.team && skillId && (AREA_SKILLS.has(skillId) || LANTERN_AREAS.includes(skillId) || skillId.startsWith(SOUL_BURST_ACTION)));
  if (opposingHit) {
    if (!offense.soul && soulDomain(enc, attacker, 'bard', true)) baseDmg *= 1.15;
    if (attacker.summon && soulDomain(enc, target, 'necromancer', false)) baseDmg *= 1.2;
    baseDmg *= cardAttackMultiplier(enc, attacker, target, cardHit);
    baseDmg *= newSkillDamageMultiplier(attacker, target, enc.timeMs, skillId, cardHit.melee);
    const isRangedHit = !magic && (cardHit.projectile || Boolean(skillId && DIRECT_RANGED_SKILLS.has(skillId)));
    if (isRangedHit && (attacker.stats.rangedDamagePct ?? 0) > 0) {
      baseDmg *= 1 + attacker.stats.rangedDamagePct! / 100;
    }
  }
  if (attacker && attacker.team !== target.team) {
    const generalPct = opposingHit && skillId && skillId !== attacker.basicSkillId ? attacker.stats.skillDamagePct ?? 0 : 0;
    const damageSkillId = skillId ?? (!secondary && !offense.soul ? attacker.basicSkillId : undefined);
    const specificPct = damageSkillId ? attacker.stats.damageBySkillPct?.[damageSkillId] ?? 0 : 0;
    const totalPct = Math.max(0, generalPct) + specificPct;
    if (totalPct > 0) baseDmg *= 1 + totalPct / 100;
  }
  if (opposingHit && !magic && (attacker.aegisPhysWeakenUntilMs ?? 0) > enc.timeMs) {
    baseDmg *= 1 - CRUSADER_REWORK.reprisalPhysWeakenPct / 100;
  }
  const spirit = attacker && (attacker.dragonsSpiritUntilMs ?? 0) > enc.timeMs
    ? skillStatusEffect('dragoon-dragons-spirit') : undefined;
  if (spirit && !magic && attacker?.team !== target.team) baseDmg *= 1 + spirit.value / 100;
  if (!attacker?.summon && attacker?.team !== target.team && attacker?.grandSymphony && enc.timeMs < attacker.grandSymphony.untilMs) {
    baseDmg *= 1 + attacker.grandSymphony.damagePct / 100;
  }
  if (opposingHit && attacker.archer && attacker.skillPower['archer-eagle-eye'] && !ultimateHit && skillId !== GALE_PRISM_BARRAGE) {
    const eyeDist = dist(offense.eagleEyeOrigin ?? attacker.pos, target.pos);
    const eyePct = eagleEyeBonusPct(eyeDist, enc.skillLevels['archer-eagle-eye'] ?? 1);
    if (eyePct > 0) baseDmg *= 1 + eyePct / 100;
  }
  if (opposingHit && attacker.archer && (!skillId || skillId === 'archer-longbow-shot')
    && (attacker.archerQuickstepBonusUntilMs ?? 0) > enc.timeMs) {
    baseDmg *= 1 + ARCHER_REWORK.quickstepBonusDmgPct / 100;
    attacker.archerQuickstepBonusUntilMs = undefined;
  }
  if (!secondary && attacker) {
    const discord = attacker.discordDebuff && enc.timeMs <= attacker.discordDebuff.untilMs
      ? attacker.discordDebuff : undefined;
    const disarm = !magic && opposingHit && (attacker.newSkillStatus?.disarmUntil ?? 0) > enc.timeMs ? 15 : 0;
    const dragonrendWeaken = !magic && opposingHit && (attacker.dragonrendWeakenUntilMs ?? 0) > enc.timeMs
      ? SKILL_TUNING.dragonrendSweep.weakenPct : 0;
    const emberCut = opposingHit ? cardOutgoingAtkCutPct(enc, attacker) : 0;
    const soulCut = !magic && opposingHit && soulDomain(enc, attacker, 'warden', false) ? 20 : 0;
    const gravebindCut = opposingHit ? lanternGravebindWeakenPct(attacker, enc.timeMs) : 0;
    const covenantCut = opposingHit && (attacker.covenantWeakenUntilMs ?? 0) > enc.timeMs ? COVENANT_OF_THE_ABYSS.outgoingCutPct : 0;
    if (discord || ((disarm > 0 || dragonrendWeaken > 0 || emberCut > 0 || soulCut > 0 || gravebindCut > 0 || covenantCut > 0) && baseDmg > 0)) {
      const outgoingCut = Math.max(Math.min(SKILL_CAPS.discordPct, discord?.reductionPct ?? 0), disarm, dragonrendWeaken, emberCut, soulCut, gravebindCut, covenantCut);
      baseDmg = Math.max(1, Math.round(baseDmg * (1 - outgoingCut / 100)));
    }
  }
  const appraisal = !secondary && target.appraiseMark && enc.timeMs <= target.appraiseMark.untilMs ? target.appraiseMark.bonusPct : 0;
  const preyMark = !secondary && target.archerMark && enc.timeMs <= target.archerMark.untilMs
    && (!target.archerMark.sourceId || target.archerMark.sourceId === attacker?.id)
    ? target.archerMark.bonusPct : 0;
  const samuraiMark = !secondary && target.deathMark && enc.timeMs <= target.deathMark.untilMs
    ? ((attacker && (target.deathMarks?.get(attacker.id) ?? 0) >= enc.timeMs) || target.deathMark.sourceId === attacker?.id
      ? target.deathMark.bonusPct
      : target.deathMark.allyBonusPct)
    : 0;
  const appraised = appraisal > 0;
  const weaknessPct = Math.min(SKILL_CAPS.weaknessPct, Math.max(appraisal, preyMark, samuraiMark));
  if (weaknessPct > 0) baseDmg = Math.round(baseDmg * (1 + weaknessPct / 100));
  // Exposed only answers to the Fencer who set it; En Garde adds physical damage.
  const exposedBy = !secondary && isExposedBy(target, attacker, enc.timeMs);
  const enGarde = attacker?.enGarde && enc.timeMs <= attacker.enGarde.untilMs ? attacker.enGarde : undefined;
  if (!secondary && enGarde && !magic) baseDmg *= 1 + enGarde.damagePct / 100;
  if (!secondary && !magic && opposingHit && attacker.merchant && (attacker.greedCoatUntilMs ?? 0) > enc.timeMs) {
    baseDmg *= 1 + SKILL_TUNING.greedIsGood.physicalDamagePct / 100;
  }
  // Reaper Grim Momentum: evaluate pre-impact Grim stacks (snapshotted per cast for multi-hit skills).
  const reaperGrimLevel = opposingHit && !secondary && !periodic && !offense.soul && attacker?.reaper
    ? getReaperGrimLevel(attacker) : 0;
  const grimStacks = reaperGrimLevel > 0
    ? snapshotGrimStacks(attacker!, target, attackId, skillId, enc.timeMs) : 0;
  if (grimStacks > 0 && reaperGrimLevel > 0) {
    baseDmg *= 1 + grimStacks * grimMomentumScaling(reaperGrimLevel).damagePerStack;
  }
  const affixes = !offense.soul && !secondary && !attacker?.summon && attacker?.team !== target.team
    ? attacker?.stats.weaponAffixes : undefined;
  const skill = skillId ? SKILL_BY_ID[skillId] : undefined;
  const basicHit = !periodic && (!skillId || skillId === attacker?.basicSkillId || skill?.kind === 'basic');
  let bonusPct = 0;
  let execute = false;
  for (const affix of affixes ?? []) {
    if (!affix) continue;
    const bonuses = affixBonuses(affix);
    bonusPct += bonuses.damagePct ?? 0;
    if (skill?.kind === 'active') bonusPct += bonuses.activeDamagePct ?? 0;
    if (basicHit) {
      bonusPct += bonuses.basicDamagePct ?? 0;
      const momentum = attacker?.enchantMomentum;
      if (affix.id === 'momentum' && momentum && momentum.untilMs > enc.timeMs && attackId >= momentum.firstAttackId) {
        bonusPct += affixProc(affix)?.power ?? 0;
      }
    }
    if (affix.id === 'executioner' && !offense.ultimateProcs?.hit && hpBefore * 100 <= target.stats.maxHp * ENCHANT_PROCS.executioner.thresholdPct) {
      const proc = affixProc(affix);
      if (proc) { bonusPct += proc.power; execute = true; }
    }
  }
  if (bonusPct > 0 && baseDmg > 0) baseDmg *= 1 + bonusPct / 100;
  // Element table: applies to every opposing hit, including damage-over-time ticks.
  const hitElement = attacker && attacker.team !== target.team ? offense.forcedElement ?? offense.soul?.element ?? attackElement(attacker, skillId) : undefined;
  const targetElement = defenseElement(target);
  const hitElementPct = hitElement ? elementPct(hitElement, targetElement) : 100;
  if (hitElement && attacker) {
    const matchupPct = (attacker.stats.damageVsElementPct?.[targetElement] ?? 0)
      + (attacker.stats.damageOfElementPct?.[hitElement] ?? 0)
      + (target.boss ? attacker.stats.damageVsBossPct ?? 0 : 0);
    if (matchupPct > 0) baseDmg *= 1 + Math.min(MATCHUP_DAMAGE_CAP_PCT, matchupPct) / 100;
  }
  if (hitElementPct !== 100) baseDmg *= hitElementPct / 100;
  // Priest Silenctum Sacred Mark: +15% Holy damage from the applying Priest only.
  if (opposingHit && hitElement === 'holy' && attacker && (target.sacredMarks?.get(attacker.id) ?? 0) > enc.timeMs) {
    const bonusPct = SKILL_COMBAT_BY_ID['priest-silenctum']?.extra.sacredMarkBonusPct ?? 15;
    baseDmg *= 1 + bonusPct / 100;
  }
  const immune = hitElementPct === 0;
  const canTriggerIncomingEnchant = !offense.soul && attacker && attacker.team !== target.team && !skillId?.startsWith('enchant-');
  const steadyAimBonus = !secondary && offense.shot !== false && attacker?.gunner && attacker.skillPower['gunner-steady-aim']
    && dist(attacker.pos, target.pos) >= SKILL_TUNING.steadyAim.minRangeTiles - 1e-6
    ? Math.min(SKILL_TUNING.steadyAim.maxCritChancePct, SKILL_TUNING.steadyAim.critChancePct * attacker.skillPower['gunner-steady-aim'])
    : 0;
  const focusCritBonus = attacker?.focusBuff && enc.timeMs <= attacker.focusBuff.untilMs ? attacker.focusBuff.critChancePct : 0;
  const swordSlashCritBonus = attacker && (attacker.swordSlashUntilMs ?? 0) > enc.timeMs ? WARDEN_REWORK.swordSlashCritPct : 0;
  const fencerCritBonus = attacker?.fencer ? fencerCritChance(attacker, enc.timeMs) : 0;
  const killingIntent = attacker && (attacker.killingIntentUntilMs ?? 0) > enc.timeMs
    ? skillStatusEffect('rogue-killing-intent') : undefined;
  const eligible = (!secondary || secondaryCanCrit) && baseDmg > 0 && (offense.soul?.critical ?? config?.critical ?? true);
  const critical = eligible && (Boolean(offense.forceCrit) || rollCritical(enc, { critChancePct: offense.critChancePct
    + (offense.soul ? 0 : ((attacker?.newSkillStatus?.determinationUntil ?? 0) > enc.timeMs ? 20 : 0) + (killingIntent?.modifiers.critChancePct ?? 0) + (spirit?.modifiers.critChancePct ?? 0) + steadyAimBonus + focusCritBonus + swordSlashCritBonus + fencerCritBonus) }));
  const impaleDist = !secondary && critical && !offense.ultimateProcs?.crit && skillId !== TWIN_BREATH_CATACLYSM && attacker?.dragoon && attacker.skillPower['dragoon-impale']
    ? dist(attacker.pos, target.pos)
    : -1;
  const impaleProc = impaleDist >= SKILL_TUNING.impale.minReachTiles && impaleDist <= SKILL_TUNING.impale.maxReachTiles;
  const heartseekerProc = !secondary && critical && !offense.ultimateProcs?.crit && !!attacker?.samurai && !!attacker.skillPower['samurai-heartseeker'];
  const precisionPower = critical && exposedBy && !offense.ultimateProcs?.crit ? attacker!.skillPower['fencer-duelists-precision'] ?? 0 : 0;
  const precisionCritBonus = precisionPower > 0
    ? Math.round(fencerPrecisionCritDamagePct(Math.max(1, attacker!.fencerSkillLevels?.precision ?? 1)))
    : 0;
  const heartseekerLevel = heartseekerProc
    ? ((attacker!.samuraiHeartseekerLevel ?? 0) > 0 ? attacker!.samuraiHeartseekerLevel! : 1)
    : 0;
  const procCritBonus = impaleProc
    ? Math.round(SKILL_TUNING.impale.critBonusPct * attacker!.skillPower['dragoon-impale'])
    : heartseekerProc ? Math.round(samuraiHeartseekerCritDamagePct(heartseekerLevel))
      : precisionCritBonus;
  const determinationCritDmg = !offense.soul && (attacker?.newSkillStatus?.determinationUntil ?? 0) > enc.timeMs ? 15 : 0;
  const bullionCritDmg = (attacker?.bullionCritDmgUntilMs ?? 0) > enc.timeMs ? BULLION_CATACLYSM.critDamageBonusPct : 0;
  const critDamagePct = offense.critDamagePct + (offense.bonusCritDamagePct ?? 0) + determinationCritDmg + bullionCritDmg + (killingIntent?.modifiers.critDamagePct ?? 0) + Math.min(SKILL_CAPS.critDamageBonusPct,
    procCritBonus + (isUltimate(skillId) ? config?.damage.critDamageBonusPct ?? 0 : 0));
  const primaryBase = critical ? Math.round(baseDmg * critDamagePct / 100) : Math.round(baseDmg);
  const cardCritMultiplier = opposingHit && critical ? cardCritDamageMultiplier(enc, attacker, target, { ...cardHit, critical }) : 1;
  const critDefensePct = Math.min(
    CRIT_DEFENSE_CAP_PCT,
    (target.stats.critDefensePct ?? 0) + (target.divineBastionActive ? DIVINE_BASTION.critDefPct : 0),
  );
  const primaryDamage = critical && critDefensePct > 0
    ? Math.round(baseDmg * Math.max(1, critDamagePct / 100 * cardCritMultiplier - critDefensePct / 100))
    : Math.round(primaryBase * cardCritMultiplier);
  const bonus = opposingHit && !offense.soul ? applyGrimBonus(enc, attacker, attackId, target) : 0;
  let exposedBonus = 0;
  if (opposingHit && !offense.soul && !immune && attacker?.fencer) {
    const rawExposed = offense.exposedBonusDamage !== undefined
      ? offense.exposedBonusDamage
      : !offense.skipExposed && exposedBy && target.exposed
        ? (() => {
          const mul = offense.exposedMul ?? 1;
          const hpPart = target.stats.maxHp * target.exposed.maxHpPct * mul
            * (attacker.equippedWeaponId === 'sunscar-estoc' ? 1.2 : 1);
          return Math.round(Math.min(
            hpPart,
            attacker.stats.damage * target.exposed.atkCapMul * mul,
          ));
        })()
        : 0;
    if (rawExposed > 0) {
      const map = (attacker.exposedProcByAttack ??= new Map());
      let seen = map.get(attackId);
      if (!seen) {
        if (map.size >= 8) {
          const oldest = map.keys().next().value;
          if (oldest !== undefined) map.delete(oldest);
        }
        seen = new Set();
        map.set(attackId, seen);
      }
      if (!seen.has(target.id)) {
        seen.add(target.id);
        exposedBonus = rawExposed;
      }
    }
  }
  const damage = Math.round(primaryDamage + bonus + exposedBonus);
  const gapPct = combatLevelGapPct(enc, attacker, target, offense.releasedMonsterLevel, offense.releasedMonsterBoss);
  // Lantern Guard / Evasion / Crusader DR cut incoming damage; a shield then absorbs what it can.
  let taken = damage;
  const barrier = enemyArea ? barrierAt(enc, target) : undefined;
  const resistance = enemyArea ? sagePower(target, SAGE.resistance) : 0;
  if (resistance > 0 && damage > 0 && enc.timeMs >= (target.resistanceFlashAt ?? -Infinity) + 400) {
    target.resistanceFlashAt = enc.timeMs;
    enc.events.push({ t: enc.timeMs, type: 'mystic-resistance', target: target.id });
  }
  if (!offense.ignoreDefense) {
    if (opposingHit) taken = Math.round(taken * cardDefenseMultiplier(enc, target, { ...cardHit, critical, element: hitElement }));
    let remaining = (1 - resistance / 100) * lanternDr(enc, target);
    if (hitElement) remaining *= 1 - (target.stats.elementResistancePct?.[hitElement] ?? 0) / 100;
    remaining *= 1 - activeEnchantPower(target.enchantRadiance, enc.timeMs) / 100;
    if ((target.deathCarouselUntilMs ?? 0) > enc.timeMs) remaining *= 1 - CAROUSEL.reduction;
    const cutsDr = (target.thousandCutsUntilMs ?? 0) > enc.timeMs ? CUTS.dr : 0;
    const evasionDr = target.evasion && enc.timeMs <= target.evasion.untilMs ? target.evasion.reduction : 0;
    const roguePersonalDr = Math.max(cutsDr, evasionDr);
    if (roguePersonalDr > 0) remaining *= 1 - roguePersonalDr;
    if ((target.starpointUntilMs ?? 0) > enc.timeMs) remaining *= 1 - STARPOINT.dr;
    const gaDr = (target.guardianAngelUntilMs ?? 0) > enc.timeMs ? skillStatusEffect('priest-guardian-angel').value : 0;
    const purifyDr = (target.purifyingDrUntilMs ?? 0) > enc.timeMs ? Math.round(skillStatusEffect('priest-purifying-light').value * 100) : 0;
    const seraphimDr = (target.seraphimDrUntilMs ?? 0) > enc.timeMs ? SERAPHIM.allyDrPct : 0;
    const sanctuaryDr = enc.sanctuaryFields.some((f) => {
      if (enc.timeMs >= f.untilMs) return false;
      const owner = enc.actors.find((a) => a.id === f.source);
      return Boolean(owner && living(owner) && owner.team === target.team
        && skillAreaContains(SKILL_TUNING.sanctuary.spread, owner.pos, target.pos));
    }) ? (SKILL_COMBAT_BY_ID['priest-sanctuary']?.extra.drPct ?? 10) : 0;
    const seraphicWeaponDr = (target.seraphicDrUntilMs ?? 0) > enc.timeMs ? SERAPHIC_SANCTUARY.drPct : 0;
    const priestDr = Math.max(gaDr, purifyDr, seraphimDr, sanctuaryDr, seraphicWeaponDr);
    if (priestDr > 0) remaining *= 1 - priestDr / 100;
    const trinityDr = (target.trinityDrUntilMs ?? 0) > enc.timeMs ? TRINITY.drPct / 100 : 0;
    const bulwarkDr = (target.wardenBulwarkDrUntilMs ?? 0) > enc.timeMs ? WARDEN_REWORK.bulwarkDr : 0;
    const emberglassDr = (target.emberglassDrUntilMs ?? 0) > enc.timeMs ? EMBERGLASS_RETALIATION.drPct / 100 : 0;
    const wardenSkillDr = Math.max(trinityDr, bulwarkDr, emberglassDr);
    if (wardenSkillDr > 0) remaining *= 1 - wardenSkillDr;
    if (target.ironReversal && target.ironReversal.untilMs > enc.timeMs) remaining *= 1 - BRAWLER_REWORK.ironReversalDr;
    const gcSelfDr = (target.grandCrossDrUntilMs ?? 0) > enc.timeMs ? GRAND_CROSS.drPct / 100 : 0;
    const gcAllyDr = (target.grandCrossAllyDrUntilMs ?? 0) > enc.timeMs ? GRAND_CROSS.allyDrPct / 100 : 0;
    const bastionDr = enc.sanctifiedBastions?.some((z) => z.team === target.team && z.untilMs > enc.timeMs && dist(z.center, target.pos) <= CRUSADER_REWORK.bastionRadius + 0.05)
      ? CRUSADER_REWORK.bastionAllyDr : 0;
    const enrageDr = target.crusaderDr && enc.timeMs <= target.crusaderDr.untilMs ? target.crusaderDr.reduction : 0;
    const crusaderSkillDr = Math.max(gcSelfDr, gcAllyDr, bastionDr, enrageDr);
    if (crusaderSkillDr > 0) remaining *= 1 - crusaderSkillDr;
    if ((target.petalTempestUntilMs ?? 0) > enc.timeMs) remaining *= 1 - TEMPEST_DR;
    const soulDr = target.soulBurst?.cast ? 0.3
      : soulDomain(enc, target, 'crusader', true) || soulDomain(enc, target, 'aegis-sage', true) ? 0.2 : 0;
    remaining *= 1 - soulDr;
    if (target.grandSymphony && enc.timeMs < target.grandSymphony.untilMs) {
      remaining *= 1 - target.grandSymphony.reductionPct / 100;
    }
    if (inEternalSymphony(enc, target)) {
      remaining *= 1 - ETERNAL_SYMPHONY.drPct / 100;
    }
    if (inDivineBastion(enc, target)) {
      remaining *= 1 - DIVINE_BASTION.drPct / 100;
    }
    if (inPrimordialForest(enc, target)) {
      remaining *= 1 - PRIMORDIAL_FOREST.allyDrPct / 100;
    }
    if (opposingHit && cardHit.melee && (target.newSkillStatus?.thorns?.until ?? 0) > enc.timeMs) {
      remaining *= 1 - THORN_GUARD_MELEE_REDUCTION;
    }
    if (barrier) remaining *= 1 - barrier.bossReduction;
    if (!offense.bypassGuard && target.guard && enc.timeMs <= target.guard.untilMs) {
      remaining *= 1 - target.guard.reduction;
      target.guard = null;
    }
    const arrivalDr = (target.deathArrivalGuardUntilMs ?? 0) > enc.timeMs
      ? skillStatusEffect('reaper-deaths-arrival').modifiers.reductionPct : 0;
    const pactDr = (target.bloodPact?.untilMs ?? 0) > enc.timeMs ? skillStatusEffect('reaper-blood-pact').value : 0;
    const reapingDr = (target.lastReapingDrUntilMs ?? 0) > enc.timeMs ? REAPING.drPct : 0;
    remaining *= 1 - Math.max(arrivalDr, pactDr, reapingDr) / 100;
    const skywardDr = (target.skywardDrUntilMs ?? 0) > enc.timeMs ? SKILL_TUNING.skywardLeap.drPct : 0;
    const twinBreathDr = (target.twinBreathUntilMs ?? 0) > enc.timeMs ? TWIN_BREATH.drPct : 0;
    const dragonsBloodDr = target.dragoon ? dragonsBloodBonuses(target).drPct : 0;
    const sovereignDr = (target.sovereignDragonfallDrUntilMs ?? 0) > enc.timeMs ? SOVEREIGN_DRAGONFALL.drPct : 0;
    const dragoonDr = Math.max(skywardDr, twinBreathDr, dragonsBloodDr, sovereignDr);
    if (dragoonDr > 0) remaining *= 1 - dragoonDr / 100;
    const reversal = target.bladeReversal;
    if (reversal && !reversal.blocked && opposingHit && !magic && projectileId === undefined
      && !offense.projectile && enc.timeMs <= reversal.untilMs
      && reversal.attacker === attacker.id && reversal.attackId === attackId) {
      remaining *= 1 - skillStatusEffect('samurai-blade-reversal').value / 100;
      reversal.blocked = true;
      enc.events.push({ t: enc.timeMs, type: 'blade-reversal-block', actor: target.id });
    }
    if (opposingHit && target.fencer && attacker) remaining *= 1 - fencerGuardCut(enc, target, attacker, magic) / 100;
    const pierce = !magic && opposingHit ? cardArmorPierce(attacker, cardHit) : 0;
    const chemicalShred = (target.chemicalMdefUntilMs ?? 0) > enc.timeMs ? REACTION_MDEF.pct : 0;
    const runicMdefPct = Math.round((1 - runicMdefMultiplier(target.runicMdefShredUntilMs, enc.timeMs)) * 100);
    const skillMdefBypass = magic && !secondary ? (config?.extra.mdefBypassPct ?? 0) : 0;
    const magicArmor = (target.stats.mdef ?? 0)
      * (1 - Math.max(chemicalShred, lanternCurse(target, enc.timeMs), runicMdefPct,
        activeEnchantPower(target.enchantRupture?.mdef, enc.timeMs)) / 100)
      * (target.wrathMdefIgnoreOnce ? 1 - WRATH.finalMdefIgnorePct / 100 : 1)
      * (skillMdefBypass > 0 ? 1 - skillMdefBypass / 100 : 1);
    const magicShare = offense.soul?.magicShare ?? Number(magic);
    const disarmDef = (target.newSkillStatus?.disarmUntil ?? 0) > enc.timeMs ? 0.85 : 1;
    const heavyOverheadDef = (target.heavyOverheadDefUntilMs ?? 0) > enc.timeMs
      ? 1 - SKILL_TUNING.heavyOverhead.defReductionPct / 100 : 1;
    const goldenCrushingDef = (target.goldenCrushingDefUntilMs ?? 0) > enc.timeMs
      ? 1 - GOLDEN_CRUSHING_BLOW.defReductionPct / 100 : 1;
    const physArmor = (target.stats.def ?? 0) * Math.min(
      fracturedArmorDefMultiplier(target.fracturedArmorUntilMs, enc.timeMs),
      brokenEquipmentDefMultiplier(target.brokenEquipmentUntilMs, enc.timeMs),
      scorchedArmorDefMultiplier(target.scorchedArmorUntilMs, enc.timeMs),
      trinityDefMultiplier(target.trinityDefShredUntilMs, enc.timeMs),
      disarmDef,
      heavyOverheadDef,
      goldenCrushingDef,
      1 - activeEnchantPower(target.enchantRupture?.def, enc.timeMs) / 100,
    );
    const gearPenetrationPct = hitElement ? attacker?.stats.defensePenetrationPct ?? 0 : 0;
    const effectivePhysArmor = physArmor * (1 - gearPenetrationPct / 100);
    const armorBeforeBypass = Math.max(0, magicArmor * magicShare + effectivePhysArmor * (1 - magicShare) - pierce);
    const domainShred = magic
      ? (soulDomain(enc, target, 'wizard', false) ? 15 : 0)
      : (soulDomain(enc, target, 'gunner', false) ? 20 : 0);
    const bypass = Math.max(domainShred, !magic && !secondary ? offense.soul?.bypass ?? offense.defBypassPct ?? config?.extra.physicalDefenseBypassPct ?? 0 : 0);
    const rawArmor = bypass ? Math.round(armorBeforeBypass * (1 - bypass / 100)) : armorBeforeBypass;
    const miasma = target.miasmaDebuff && enc.timeMs <= target.miasmaDebuff.untilMs ? target.miasmaDebuff.armorShredPct : 0;
    const shred = magic ? 0 : miasma;
    const armor = shred > 0 ? Math.round(rawArmor * (1 - shred / 100)) : rawArmor;
    if (armor > 0 && taken > 0) {
      taken = Math.max(immune && !bonus ? 0 : 1, taken - armor);
    }
    const minimumTaken = Math.ceil(taken * (100 - SKILL_CAPS.totalDrPct) / 100);
    taken = barrier && attacker?.boss === null ? 0 : Math.max(minimumTaken, Math.round(taken * remaining));
  }
  if (gapPct !== 100 && taken > 0) taken = Math.max(1, Math.round(taken * gapPct / 100));
  if (!offense.ignoreDefense) {
    const shield = activeShield(enc, target);
    if (shield) {
      const absorbed = Math.min(shield.amount, taken);
      shield.amount -= absorbed;
      taken -= absorbed;
      if (absorbed > 0 && target.crusader) {
        addCrusaderRetribution(target, enc.timeMs, absorbed);
        tryCrusaderRetributionMp(target, enc.timeMs);
      }
      // Warden Ember Resolve: restore 2% Max HP and 3 MP upon actual damage absorption by Lantern Guard (once per activation)
      if (absorbed > 0 && 'skillId' in shield && shield.skillId === 'warden-lantern-guard' && target.lanternGuardEmberPending
        && target.skillPower['warden-ember-resolve'] && living(target)) {
        target.lanternGuardEmberPending = false;
        const healAmt = Math.max(1, Math.round(target.stats.maxHp * WARDEN_REWORK.emberGuardHpFrac));
        const before = target.hp;
        target.hp = Math.min(target.stats.maxHp, target.hp + soulHealing(enc, target, scaleOutgoingHealing(target, healAmt)));
        target.mp = Math.min(target.stats.maxMp ?? 35, target.mp + WARDEN_REWORK.emberGuardMp);
        if (target.hp > before) {
          enc.events.push({ t: enc.timeMs, type: 'heal', healId: enc.nextEffectId++, source: target.id, target: target.id, skillId: 'warden-ember-resolve', amount: target.hp - before, hpAfter: target.hp });
        }
      }
      if (shield.amount === 0) {
        if (shield === target.shield) target.shield = null;
        else target.enchantShield = undefined;
      }
    }
  }
  // Guardian's Covenant: redirect 25% of post-defense, post-shield ally HP damage to Crusader (capped at 25% Crusader Max HP/cast, stops at 20% HP, no double DEF/MDEF, no recursion/counters).
  if (opposingHit && !periodic && !secondary && taken > 0) {
    const guardian = enc.actors.find((a) =>
      living(a) && a.team === target.team && a.id !== target.id
      && a.guardiansCovenant && a.guardiansCovenant.untilMs > enc.timeMs
      && a.guardiansCovenant.remainingCap > 0
      && dist(a.pos, target.pos) <= CRUSADER_REWORK.covenantRadius + 0.05,
    );
    if (guardian && guardian.guardiansCovenant) {
      const minHp = Math.ceil(guardian.stats.maxHp * CRUSADER_REWORK.covenantMinHpFrac);
      const cShield = activeShield(enc, guardian);
      const shieldAvail = cShield ? cShield.amount : 0;
      const hpAvail = Math.max(0, guardian.hp - minHp);
      const want = Math.round(taken * CRUSADER_REWORK.covenantInterceptFrac);
      const redirected = Math.min(want, guardian.guardiansCovenant.remainingCap, shieldAvail + hpAvail);
      if (redirected > 0) {
        taken -= redirected;
        guardian.guardiansCovenant.remainingCap -= redirected;
        // Count intercepted damage ONCE into Stored Retribution (even if Crusader's shield absorbs it)
        addCrusaderRetribution(guardian, enc.timeMs, redirected);
        tryCrusaderRetributionMp(guardian, enc.timeMs);
        let rem = redirected;
        if (cShield && rem > 0) {
          const abs = Math.min(cShield.amount, rem);
          cShield.amount -= abs;
          rem -= abs;
          if (cShield.amount === 0) {
            if (cShield === guardian.shield) guardian.shield = null;
            else guardian.enchantShield = undefined;
          }
        }
        if (rem > 0) {
          guardian.hp = Math.max(minHp, guardian.hp - rem);
          if (canTriggerIncomingEnchant) tryAegis(enc, guardian);
        }
        enc.events.push({
          t: enc.timeMs, type: 'covenant-intercept',
          crusader: guardian.id, ally: target.id, amount: redirected,
          from: { ...target.pos }, to: { ...guardian.pos },
        });
      }
    }
  }
  if (opposingHit) taken = cardHeavyHitReduction(enc, target, taken);
  // Resolve the ward on the remaining ranged damage before Devotion redirects it.
  const ranged = cardHit.projectile || (skillId !== undefined && DIRECT_RANGED_SKILLS.has(skillId));
  if (opposingHit && ranged && taken > 0 && !offense.ignoreDefense) {
    const ward = divineWardProtection(enc, target);
    const mitigated = ward ? Math.round(taken * (1 - ward.reductionPct / 100)) : taken;
    if (mitigated < taken) {
      const projectile = projectileId === undefined ? undefined : enc.projectiles.find((p) => p.id === projectileId);
      const origin = projectile && dist(projectile.pos, target.pos) > 0.02 ? projectile.pos : attacker.pos;
      enc.events.push({ t: enc.timeMs, type: 'divine-ward-block', target: target.id,
        at: { ...target.pos }, from: { ...origin }, prevented: taken - mitigated });
      taken = mitigated;
    }
  }
  const redirect = taken >= 2 && !target.trainingDummy ? devotionRedirect(enc, target, taken) : undefined;
  if (redirect) {
    taken -= redirect.redirected;
    const before = redirect.source.hp;
    redirect.source.hp = Math.max(0, before - redirect.redirected);
    enc.events.push({ t: enc.timeMs, type: 'ultimate-cost', actor: redirect.source.id, amount: before - redirect.source.hp, cost: 'redirect' });
    if (!redirect.source.hp) kill(enc, redirect.source);
    else if (canTriggerIncomingEnchant && redirect.source.hp < before) tryAegis(enc, redirect.source);
  }
  // PvP seats use level 99 builds. Leave room to react to max-rank bursts.
  if (enc.duelControls?.has(target.id) && opposingHit) taken = Math.min(taken, Math.ceil(target.stats.maxHp * 0.28));
  if (!target.trainingDummy) target.hp = Math.max(0, hpBefore - taken);
  const hpLost = target.trainingDummy ? taken : hpBefore - target.hp;
  if (hpLost > 0 && attacker?.team === 'hero' && target.team === 'crypt') {
    const heroId = attacker.summon?.owner ?? attacker.id;
    target.damageByHero ??= {};
    target.damageByHero[heroId] = (target.damageByHero[heroId] ?? 0) + hpLost;
  }
  if (hpLost > 0) newSkillHealthChanged(enc, target, hpBefore);
  if (hpLost > 0 && lanternBark(target, enc.timeMs)) {
    lanternFx(enc, 'druid', 'barkskin-chip', target.pos, { actor: target.id });
  }
  if (periodic && !critical) {
    enc.events.push({
      t: enc.timeMs, type: 'bleed-tick', source: attackerId, target: target.id, skillId,
      damage: hpLost, hpAfter: target.hp,
    });
  } else {
    const nominalDamage = gapPct === 100 ? damage : Math.round(damage * gapPct / 100);
    enc.events.push({
      t: enc.timeMs, type: 'hit', attackId, attacker: attackerId, target: target.id,
      samuraiBasicClip: attacker?.attack?.id === attackId ? attacker.attack.samuraiBasicClip : undefined,
      ...(!secondary && !skillId && projectileId === undefined && attacker?.attack?.id === attackId && attacker.rogue
        ? {
          rogueThrust: {
            clip: (attacker.attack.strikes?.index ?? 0) === 0 ? 'attack' : 'attack-off', facing: attacker.facing,
            origin: { ...attacker.pos }, timeScale: attacker.attack.timeScale
          }
        } : {}),
      damage: nominalDamage, hpLost, hpAfter: target.hp, critical,
      ...(hitElement ? { element: hitElement } : {}),
      ...(hitElementPct !== 100 ? { elementPct: hitElementPct } : {}),
      ...(projectileId !== undefined ? { projectileId } : {}),
      ...(skillId ? { skillId } : {}),
      ...(nominalDamage - taken > 0 ? { blocked: nominalDamage - taken } : {}),
      ...(appraised ? { appraised: true } : {}),
    });
  }
  if (opposingHit && killingIntent && !immune && damage > 0) {
    const facing = facingFromGridDelta(target.pos.gx - attacker.pos.gx, target.pos.gy - attacker.pos.gy, attacker.facing);
    enc.events.push({ t: enc.timeMs, type: 'killing-intent-hit', at: { ...target.pos }, facing, critical });
  }
  if (!secondary && hpLost > 0 && attacker && attacker.team !== target.team) {
    newSkillAfterHit(enc, newSkillHooks(enc), attacker, target, attackId, skillId, cardHit.melee);
    // Ninpou: Thunder Seal elemental reactions (Overload with Ninpou Flame, Shadow Discharge with Shadow Star)
    if (!periodic && !offense.soul && !ultimateHit && target.thunderSeal && target.thunderSeal.untilMs > enc.timeMs) {
      if (skillId === 'ninja-ninpou-flame') {
        target.thunderSeal = null;
        const overloadDmg = Math.max(1, Math.round(attacker.stats.magicAttack * NINJA_REWORK.overloadMatkMul));
        const blastCenter = { ...target.pos };
        enc.events.push({
          t: enc.timeMs, type: 'thunder-seal-reaction', kind: 'overload',
          source: attacker.id, target: target.id, at: blastCenter,
        });
        for (const foe of enemiesOf(enc, attacker)) {
          if (dist(blastCenter, foe.pos) <= NINJA_REWORK.overloadRadius + 0.05) {
            applyHit(
              enc, attacker.id, attackId, foe,
              {
                damage: overloadDmg, critChancePct: 0, critDamagePct: 100, guaranteedHit: true,
                soul: { magic: true, critical: false, bypass: 0, element: 'fire' },
              },
              undefined, THUNDER_SEAL, true, false, false,
            );
          }
        }
      } else if (skillId === 'ninja-shadow-star') {
        target.thunderSeal = null;
        const dischargeDmg = Math.max(1, Math.round(attacker.stats.magicAttack * NINJA_REWORK.shadowDischargeMatkMul));
        enc.events.push({
          t: enc.timeMs, type: 'thunder-seal-reaction', kind: 'shadow-discharge',
          source: attacker.id, target: target.id, at: { ...target.pos },
        });
        if (living(target)) {
          applyHit(
            enc, attacker.id, attackId, target,
            {
              damage: dischargeDmg, critChancePct: 0, critDamagePct: 100, guaranteedHit: true,
              soul: { magic: true, critical: false, bypass: 0, element: 'shadow' },
            },
            undefined, THUNDER_SEAL, true, false, false,
          );
        }
      }
    }
    // Shadow Clone Technique: coordinated 2 x 25% ATK (physical) or 25% MATK (magical) Shadow echo (fixed, once per attack/cast)
    if (
      !periodic && !offense.soul && !ultimateHit && attacker.ninja
      && attacker.shadowClones && attacker.shadowClones.untilMs > enc.timeMs
      && attacker.shadowClones.charges > 0
      && !attacker.shadowClones.echoedAttackIds.has(attackId)
      && living(target)
    ) {
      attacker.shadowClones.echoedAttackIds.add(attackId);
      attacker.shadowClones.charges -= 1;
      attacker.shadowClones.lastEchoAt = enc.timeMs;
      attacker.shadowClones.lastEchoTarget = { ...target.pos };
      const baseStat = magic ? attacker.stats.magicAttack : attacker.stats.damage;
      const cloneWeaponMul = attacker.equippedWeaponId === CRIMSON_SHADOW_FORMATION.weaponId ? CRIMSON_SHADOW_FORMATION.cloneDamageMul : 1;
      const strikeDmg = Math.max(1, Math.round(baseStat * NINJA_REWORK.cloneStrikeMul * cloneWeaponMul));
      enc.events.push({
        t: enc.timeMs, type: 'shadow-clone-echo',
        source: attacker.id, target: target.id, at: { ...target.pos },
        remainingCharges: attacker.shadowClones.charges,
      });
      for (let c = 0; c < NINJA_REWORK.cloneCount; c++) {
        if (!living(target)) break;
        applyHit(
          enc, attacker.id, attackId, target,
          {
            damage: strikeDmg, critChancePct: 0, critDamagePct: 100, guaranteedHit: true,
            soul: { magic, critical: false, bypass: 0, element: 'shadow' },
          },
          undefined, SHADOW_CLONE_TECHNIQUE, true, false, false,
        );
      }
    }
    // Gunner Quick Reload (Cartridge System) & Trigger Rush Empowered Follow-up
    if (
      !periodic && !offense.soul && !ultimateHit && attacker.gunner
      && (!skillId || skillId === attacker.basicSkillId)
    ) {
      const counted = (attacker.gunnerCountedBasics ??= new Set<number>());
      if (!counted.has(attackId)) {
        counted.add(attackId);
        if (counted.size > 32) {
          const oldest = counted.values().next().value;
          if (oldest !== undefined) counted.delete(oldest);
        }
        const cycles = (attacker.gunnerBasicCycles ?? 0) + 1;
        attacker.gunnerBasicCycles = cycles;
        if (cycles % GUNNER_REWORK.basicsPerCartridge === 0) {
          const cur = attacker.gunnerCartridges ?? GUNNER_REWORK.startingCartridges;
          attacker.gunnerCartridges = Math.min(GUNNER_REWORK.maxCartridges, cur + 1);
        }
        if (cycles % GUNNER_REWORK.quickReloadBasics === 0 && attacker.skillPower['gunner-quick-reload']) {
          const red = GUNNER_REWORK.quickReloadCdMs;
          for (const st of attacker.skillStates ?? []) {
            if (isUltimate(st.skillId) || RETREAT_BY_ID[st.skillId]) continue;
            st.remainingMs = Math.max(0, st.remainingMs - red);
          }
          if (enc.timeMs >= (attacker.gunnerQuickReloadMpReadyAtMs ?? 0)) {
            attacker.gunnerQuickReloadMpReadyAtMs = enc.timeMs + GUNNER_REWORK.quickReloadMpIcdMs;
            const maxMp = attacker.stats.maxMp ?? 0;
            if (maxMp > 0) attacker.mp = Math.min(maxMp, attacker.mp + GUNNER_REWORK.quickReloadMpRestore);
          }
          enc.events.push({
            t: enc.timeMs, type: 'quick-reload', actor: attacker.id,
            shot: { position: { ...attacker.pos }, facing: attacker.facing, clip: 'attack', weaponId: attacker.equippedWeaponId },
          });
        }
        if (
          attacker.triggerRush && attacker.triggerRush.untilMs > enc.timeMs
          && attacker.triggerRush.followUpShots > 0
          && !attacker.triggerRush.echoedBasics.has(attackId)
          && living(target)
        ) {
          attacker.triggerRush.echoedBasics.add(attackId);
          attacker.triggerRush.followUpShots -= 1;
          const followDmg = Math.max(1, Math.round(attacker.stats.damage * GUNNER_REWORK.triggerRushFollowUpAtkMul));
          enc.events.push({
            t: enc.timeMs, type: 'trigger-rush-followup',
            source: attacker.id, target: target.id,
            from: { ...attacker.pos }, to: { ...target.pos },
            remainingShots: attacker.triggerRush.followUpShots,
          });
          applyHit(
            enc, attacker.id, attackId, target,
            { ...attacker.stats, damage: followDmg, guaranteedHit: true, projectile: true, shot: false },
            undefined, TRIGGER_RUSH, true, true, false,
          );
        }
      }
    }
    // Eagle Eye: every 4th successful basic attack from >=3 tiles restores 3 MP (2s ICD)
    if (!periodic && !offense.soul && !ultimateHit && attacker.archer && attacker.skillPower['archer-eagle-eye']
      && (!skillId || skillId === 'archer-longbow-shot')) {
      const shotDist = dist(offense.eagleEyeOrigin ?? attacker.pos, target.pos);
      if (shotDist >= ARCHER_REWORK.eagleEyeMpMinDist - 1e-6) {
        attacker.archerEagleEyeBasicHits = (attacker.archerEagleEyeBasicHits ?? 0) + 1;
        if (attacker.archerEagleEyeBasicHits >= ARCHER_REWORK.eagleEyeMpBasics) {
          attacker.archerEagleEyeBasicHits = 0;
          if ((attacker.archerEagleEyeMpReadyAtMs ?? 0) <= enc.timeMs) {
            attacker.archerEagleEyeMpReadyAtMs = enc.timeMs + ARCHER_REWORK.eagleEyeMpIcdMs;
            const maxMp = attacker.stats.maxMp ?? 35;
            attacker.mp = Math.min(maxMp, attacker.mp + ARCHER_REWORK.eagleEyeMpRestore);
          }
        }
      }
    }
    // Incendiary Round: generate 1 cartridge per successful damaging cast (excluding Burn ticks)
    if (!periodic && !offense.soul && !ultimateHit && attacker.gunner && skillId === 'gunner-incendiary-round') {
      const cur = attacker.gunnerCartridges ?? GUNNER_REWORK.startingCartridges;
      attacker.gunnerCartridges = Math.min(GUNNER_REWORK.maxCartridges, cur + 1);
    }
    // Shadow Reflex: every 4th successful basic attack or 3rd successful offensive Ninpou cast restores 3 MP (2s shared ICD)
    if (!periodic && !offense.soul && !ultimateHit && attacker.ninja && attacker.skillPower['ninja-shadow-reflex']) {
      const t = SKILL_TUNING.shadowReflex;
      const reflex = attacker.shadowReflex ??= { basicHits: 0, ninpouCasts: 0, mpReadyAtMs: 0, countedNinpouAttacks: new Set() };
      const isBasic = !skillId || skillId === 'ninja-shuriken-throw';
      const isNinpou = skillId === 'ninja-ninpou-flame' || skillId === THUNDER_SEAL;
      let shouldRestore = false;
      if (isBasic) {
        reflex.basicHits += 1;
        if (reflex.basicHits >= t.basicHits && enc.timeMs >= reflex.mpReadyAtMs) {
          reflex.basicHits = 0;
          shouldRestore = true;
        }
      } else if (isNinpou && !reflex.countedNinpouAttacks.has(attackId)) {
        reflex.countedNinpouAttacks.add(attackId);
        reflex.ninpouCasts += 1;
        if (reflex.ninpouCasts >= t.ninpouCasts && enc.timeMs >= reflex.mpReadyAtMs) {
          reflex.ninpouCasts = 0;
          shouldRestore = true;
        }
      }
      if (shouldRestore) {
        reflex.mpReadyAtMs = enc.timeMs + t.icdMs;
        const maxMp = attacker.stats.maxMp ?? 0;
        if (maxMp > 0) attacker.mp = Math.min(maxMp, attacker.mp + t.mpRestore);
      }
    }
    if (!periodic && cardHit.melee && living(attacker) && (target.stats.reflectDamagePct ?? 0) > 0) {
      const reflectPct = Math.min(REFLECT_DAMAGE_CAP_PCT, target.stats.reflectDamagePct!);
      const reflectDmg = Math.max(1, Math.round(hpLost * reflectPct / 100));
      applyHit(
        enc,
        target.id,
        attackId,
        attacker,
        { damage: reflectDmg, critChancePct: 0, critDamagePct: 100, ignoreDefense: true, guaranteedHit: true },
        undefined,
        'reflect-damage',
        true,
        false,
        false,
      );
    }
  }
  const allowances = offense.ultimateProcs;
  const spendHit = !offense.soul && !secondary && (!allowances || (!allowances.hit && hpLost > 0));
  const spendCrit = !offense.soul && !secondary && critical && (!allowances || (!allowances.crit && hpLost > 0));
  if (allowances && spendHit) allowances.hit = true;
  if (allowances && spendCrit) allowances.crit = true;
  const eligibleRogueCrit = spendCrit && !periodic && !ultimateHit && !secondary && !offense.soul && attacker?.rogue && living(attacker);
  if (eligibleRogueCrit && attacker.skillPower['rogue-evasion']
    && attacker.rogueEvasionAttackId !== attackId
    && enc.timeMs >= (attacker.rogueEvasionReadyAtMs ?? 0)) {
    const ev = SKILL_TUNING.evasion;
    attacker.rogueEvasionAttackId = attackId;
    attacker.rogueEvasionReadyAtMs = enc.timeMs + 4000;
    const untilMs = enc.timeMs + ev.durationMs;
    attacker.evasion = { reduction: ev.reduction, untilMs };
    enc.events.push({ t: enc.timeMs, type: 'evasion', actor: attacker.id, untilMs, skillId: 'rogue-evasion' });
  }
  if (impaleProc && attacker) {
    enc.events.push({ t: enc.timeMs, type: 'impale-glint', actor: attacker.id, target: target.id });
  }
  if (heartseekerProc && attacker) {
    enc.events.push({ t: enc.timeMs, type: 'heartseeker-cut', actor: attacker.id, target: target.id });
  }
  if (critical && !secondary && attacker?.fencer && attacker.skillPower['fencer-duelists-precision']) {
    enc.events.push({ t: enc.timeMs, type: 'fencer-precision', actor: attacker.id, target: target.id });
  }
  if (hpLost > 0) {
    onCardDamageTaken(enc, target, opposingHit ? cardHit : undefined);
    if (opposingHit && spendHit) onCardDamageDealt(enc, attacker, target, { ...cardHit, critical, hpLost });
  }
  if (hpLost > 0 && execute) enc.events.push({ t: enc.timeMs, type: 'enchant-proc', affix: 'executioner', target: target.id });
  if (target.hp <= 0) {
    const curCurse = target.lantern?.curse as ({ until: number; pct: number; healCutPct?: number; spread?: boolean } | undefined);
    if (curCurse && curCurse.until > enc.timeMs && !curCurse.spread) {
      const holder = enc.actors.find((a) => a.team !== target.team && a.equippedWeaponId === CONTAGION_OF_THE_FALLEN.weaponId);
      if (holder && enc.timeMs >= (holder.contagionReadyAtMs ?? 0)) {
        const nearby = enc.actors
          .filter((a) => a.id !== target.id && a.team === target.team && living(a) && dist(a.pos, target.pos) <= CONTAGION_OF_THE_FALLEN.spreadRadius + bodyRadius(a) + 1e-6)
          .sort((a, b) => dist(a.pos, target.pos) - dist(b.pos, target.pos))
          .slice(0, CONTAGION_OF_THE_FALLEN.maxTargets);
        if (nearby.length > 0) {
          holder.contagionReadyAtMs = enc.timeMs + CONTAGION_OF_THE_FALLEN.icdMs;
          const remMs = Math.min(CONTAGION_OF_THE_FALLEN.maxDurationMs, curCurse.until - enc.timeMs);
          const weakPct = Math.round(curCurse.pct * CONTAGION_OF_THE_FALLEN.powerMul);
          const weakHealCut = curCurse.healCutPct !== undefined ? Math.round(curCurse.healCutPct * CONTAGION_OF_THE_FALLEN.powerMul) : undefined;
          for (const foe of nearby) {
            const existing = foe.lantern?.curse;
            if (existing && existing.until > enc.timeMs && existing.pct >= weakPct) continue;
            foe.lantern ??= { slows: {} };
            (foe.lantern as { curse?: { until: number; pct: number; healCutPct?: number; spread?: boolean } }).curse = {
              until: enc.timeMs + remMs,
              pct: weakPct,
              healCutPct: weakHealCut,
              spread: true,
            };
            enc.events.push({ t: enc.timeMs, type: 'contagion-of-the-fallen', source: holder.id, from: { ...target.pos }, to: { ...foe.pos }, target: foe.id });
          }
        }
      }
    }
    kill(enc, target, attacker);
  }
  if (hpLost > 0 && canTriggerIncomingEnchant) {
    if (target.hp > 0 && !target.trainingDummy) tryAegis(enc, target);
    if (spendHit && !periodic && affixes && living(attacker)) {
      applyEnchantProcs(enc, attacker, target, hpLost, magic);
      if (basicHit) buildEnchantMomentum(enc, attacker, attackId);
    }
  }
  if (opposingHit && !skillId && hpLost > 0 && living(attacker)) {
    const pact = attacker.bloodPact;
    if (pact && enc.timeMs < pact.untilMs) {
      const healPct = skillStatusEffect('reaper-blood-pact').modifiers.healMaxHpPct;
      const rawHeal = Math.max(1, Math.round(attacker.stats.maxHp * healPct / 100));
      const healAmt = soulHealing(enc, attacker, scaleOutgoingHealing(attacker, rawHeal));
      const before = attacker.hp;
      attacker.hp = Math.min(attacker.stats.maxHp, attacker.hp + healAmt);
      const amount = attacker.hp - before;
      if (amount > 0) enc.events.push({ t: enc.timeMs, type: 'heal', healId: enc.nextEffectId++,
        source: attacker.id, target: attacker.id, skillId: 'reaper-blood-pact', amount, hpAfter: attacker.hp });
    }
  }
  if (opposingHit && skillId && skillId !== attacker.basicSkillId && !secondary && !periodic && !offense.soul && hpLost > 0) {
    if (living(attacker)) applyReaperSpellLifesteal(enc, attacker, attackId, skillId, hpLost, grimStacks);
    if (reaperGrimLevel > 0 && living(target)) applyGrimDebuff(attacker, target, attackId, enc.timeMs);
  }
  if (!living(target)) return { immune, hpLost };
  // Arcane Ward / Bastion of Faith / Priest Sanctuary: defensive passive triggers on HP thresholds.
  if (!target.soulBurst?.cast && (target.id === 'wizard' || (enc.arenaDuel && target.caster === 'wizard' && target.hp > 0))) tryArcaneWard(enc, target);
  if (target.crusader && !target.soulBurst?.cast) tryBastionOfFaith(enc, target);
  if (hpLost > 0 && living(target)) tryPriestSanctuary(enc, target);
  // Brawler Combo Rhythm: build shared Momentum (+1 basic attack cycle, +2 offensive active skill; once per cast).
  if (!secondary && !periodic && !offense.soul && hpLost > 0 && attacker?.brawler && attacker.team !== target.team) {
    if (!skillId || skillId === attacker.basicSkillId) {
      gainBrawlerMomentum(attacker, enc.timeMs, BRAWLER_REWORK.basicGain, attackId);
    } else if (!ultimateHit && skillId !== METEOR_KNUCKLE && skillId !== COMET_DRIVE && skillId !== IRON_REVERSAL && skillId !== 'brawler-counter-stance') {
      gainBrawlerMomentum(attacker, enc.timeMs, BRAWLER_REWORK.skillGain, attackId);
    }
  }
  // Brawler Iron Reversal (replaces Counter Stance on same melee hit) & Counter Stance (+2 Momentum on counter).
  if (!offense.soul && !target.soulBurst?.cast && !secondary && (!allowances || (!allowances.countered.has(target.id) && hpLost > 0)) && target.brawler && !offense.projectile && projectileId === undefined && attacker && living(attacker)) {
    if (target.ironReversal && target.ironReversal.untilMs > enc.timeMs && target.ironReversal.counterReady) {
      allowances?.countered.add(target.id);
      target.ironReversal.counterReady = false;
      const dmg = Math.round(target.stats.damage * BRAWLER_REWORK.ironReversalCounterAtkMul * target.ironReversal.power);
      enc.events.push({ t: enc.timeMs, type: 'iron-reversal-counter', actor: target.id, target: attacker.id, at: { ...attacker.pos } });
      applyHit(
        enc, target.id, enc.nextAttackId++, attacker,
        { ...target.stats, damage: dmg, defBypassPct: BRAWLER_REWORK.ironReversalDefBypassPct, guaranteedHit: true },
        undefined, IRON_REVERSAL, true, true, false,
      );
      gainBrawlerMomentum(target, enc.timeMs, BRAWLER_REWORK.counterGain);
    } else if (target.skillPower['brawler-counter-stance']) {
      allowances?.countered.add(target.id);
      target.hitsTakenForCounter = (target.hitsTakenForCounter ?? 0) + 1;
      const cs = SKILL_TUNING.counterStance;
      if (target.hitsTakenForCounter >= cs.hitsPerTrigger && enc.timeMs >= (target.counterStanceReadyAtMs ?? 0) && target.mp >= cs.mpCost) {
        target.hitsTakenForCounter = 0;
        target.mp -= cs.mpCost;
        target.counterStanceReadyAtMs = enc.timeMs + cs.icdMs;
        const dmg = Math.round(target.stats.damage * cs.damageMul * target.skillPower['brawler-counter-stance']);
        enc.events.push({ t: enc.timeMs, type: 'counter-stance', actor: target.id, target: attacker.id });
        applyContactHits(skillHitCount('brawler-counter-stance'), enc, target.id, enc.nextAttackId++, attacker,
          { ...target.stats, damage: dmg }, undefined, 'brawler-counter-stance', true, true, false);
        gainBrawlerMomentum(target, enc.timeMs, BRAWLER_REWORK.counterGain);
      }
    }
  }
  // Rogue Lethality: eligible direct crits restore fixed 2 MP and trim Backstab, Fan of Knives, and Venom Coating by 0.3s (1s global ICD, max 1/cycle).
  if (eligibleRogueCrit && attacker.skillPower['rogue-lethality']
    && attacker.rogueLethalityAttackId !== attackId
    && enc.timeMs >= (attacker.rogueLethalityReadyAtMs ?? 0)) {
    const t = SKILL_TUNING.lethality;
    attacker.rogueLethalityAttackId = attackId;
    attacker.rogueLethalityReadyAtMs = enc.timeMs + 1000;
    attacker.mp = Math.min(attacker.stats.maxMp ?? 35, attacker.mp + t.mpRestore);
    for (const s of attacker.skillStates ?? []) {
      if (s.remainingMs > 0 && (s.skillId === 'rogue-backstab' || s.skillId === 'rogue-fan-of-knives' || s.skillId === 'rogue-venom-coating')) {
        s.remainingMs = Math.max(0, s.remainingMs - t.cooldownReductionMs);
      }
    }
  }
  // Crusader Retribution: Holy physical retaliation on direct melee hits while shielded or taunting (1s ICD, no crit/procs).
  if (spendHit && !secondary && !periodic && !offense.soul && !target.soulBurst?.cast && target.crusader
    && !offense.projectile && projectileId === undefined && attacker && living(attacker)
    && target.skillPower['crusader-retribution']
    && enc.timeMs >= (target.retributionProcReadyAtMs ?? 0)) {
    const shielded = Boolean(activeShield(enc, target));
    const taunting = Boolean(target.crusaderDr && enc.timeMs <= target.crusaderDr.untilMs)
      || enc.actors.some((e) => living(e) && e.taunt?.targetId === target.id && enc.timeMs <= e.taunt.untilMs);
    if (shielded || taunting) {
      const t = SKILL_TUNING.retribution;
      target.retributionProcReadyAtMs = enc.timeMs + t.procIcdMs;
      const raw = target.stats.damage * t.damageMul * target.skillPower['crusader-retribution'] + target.stats.maxHp * t.maxHpPct;
      const dmg = Math.max(1, Math.round(Math.min(raw, target.stats.damage * t.capAtkMul)));
      applyHit(
        enc, target.id, enc.nextAttackId++, attacker,
        {
          ...target.stats, damage: dmg, critChancePct: 0, guaranteedHit: true,
          soul: { magic: false, critical: false, bypass: 0, element: 'holy' },
        },
        undefined, 'crusader-retribution', true, false, false,
      );
    }
  }
  // Reaper Blood Retribution: each direct enemy hit independently rolls a 15–25% chance (no ICD)
  // to auto-cast Crimson Eclipse if a valid enemy is in range, bypassing its normal cooldown without resetting it.
  if (opposingHit && !secondary && !periodic && !offense.soul && !offense.fromBloodRetribution
    && hpLost > 0 && living(target) && target.reaper && !target.soulBurst?.cast) {
    const eclipseLv = getReaperEclipseLevel(target);
    if (eclipseLv > 0) {
      const hasEnemyInRange = enemiesOf(enc, target).some((e) => inSkillArea('reaper-crimson-eclipse', target.pos, e.pos));
      if (hasEnemyInRange) {
        const s = crimsonEclipseScaling(eclipseLv);
        if (rollCombatChance(enc, s.retributionChancePct)) {
          payHpCost(enc, target, 'reaper-crimson-eclipse');
          resolveCrimsonEclipse(enc, target, enc.nextAttackId++, target.skillPower['reaper-crimson-eclipse'] ?? 1, true);
        }
      }
    }
  }
  // Warden Ember Resolve: restore HP and MP on kill.
  if (!secondary && target.hp <= 0 && attacker && (attacker.id === 'warden' || enc.arenaDuel)
    && attacker.skillPower['warden-ember-resolve'] && living(attacker)) {
    const t = SKILL_TUNING.emberResolve;
    const frac = Math.min(t.maxHpFraction, t.hpFraction * attacker.skillPower['warden-ember-resolve']);
    const healAmt = Math.max(1, Math.round(attacker.stats.maxHp * frac));
    const before = attacker.hp;
    attacker.hp = Math.min(attacker.stats.maxHp, attacker.hp + soulHealing(enc, attacker, scaleOutgoingHealing(attacker, healAmt)));
    attacker.mp = Math.min(attacker.stats.maxMp ?? 35, attacker.mp + t.mpRestore);
    if (attacker.hp > before) {
      enc.events.push({ t: enc.timeMs, type: 'heal', healId: enc.nextEffectId++, source: attacker.id, target: attacker.id, skillId: 'warden-ember-resolve', amount: attacker.hp - before, hpAfter: attacker.hp });
    }
  }
  if (!secondary && skillId && living(target)) {
    maybeApplySkillFreeze(enc, attackerId, target, skillId, attacker, attackId);
  }
  return { immune, hpLost };
}

function activeEnchantPower(effect: { power: number; untilMs: number } | undefined, now: number): number {
  return effect && effect.untilMs > now ? effect.power : 0;
}

function readyEnchant(enc: Encounter, actor: Combatant, id: AffixId) {
  if (actor.summon || (actor.enchantReadyAt?.[id] ?? 0) > enc.timeMs) return null;
  const affix = actor.stats.weaponAffixes?.find((rune) => rune?.id === id);
  return affix ? affixProc(affix) : null;
}

function activateEnchant(enc: Encounter, actor: Combatant, id: AffixId, target: string): void {
  (actor.enchantReadyAt ??= {})[id] = enc.timeMs + ENCHANT_PROCS[id].cooldownMs;
  enc.events.push({ t: enc.timeMs, type: 'enchant-proc', affix: id, target });
}

function tryAegis(enc: Encounter, actor: Combatant): void {
  const proc = readyEnchant(enc, actor, 'aegis');
  if (proc && rollCombatChance(enc, proc.chance) &&
    grantShield(enc, actor.id, actor, 'enchant-aegis', Math.round(actor.stats.maxHp * proc.power / 100),
      ENCHANT_PROCS.aegis.durationMs)) {
    activateEnchant(enc, actor, 'aegis', actor.id);
  }
}

function buildEnchantMomentum(enc: Encounter, actor: Combatant, attackId: number): void {
  if (!readyEnchant(enc, actor, 'momentum')) return;
  const momentum = actor.enchantMomentum ??= { attacks: new Set(), firstAttackId: 0, untilMs: 0 };
  if (attackId < momentum.firstAttackId) return;
  momentum.attacks.add(attackId);
  if (momentum.attacks.size < ENCHANT_PROCS.momentum.stacks) return;
  momentum.attacks.clear();
  momentum.firstAttackId = enc.nextAttackId;
  momentum.untilMs = enc.timeMs + ENCHANT_PROCS.momentum.durationMs;
  activateEnchant(enc, actor, 'momentum', actor.id);
}

function applyEnchantProcs(enc: Encounter, attacker: Combatant, target: Combatant, hpLost: number, magic: boolean): void {
  for (const affix of attacker.stats.weaponAffixes ?? []) {
    if (!affix) continue;
    const { id } = affix;
    if (id !== 'blazing' && id !== 'frostbite' && id !== 'vampiric' && id !== 'tempest' && id !== 'rupture') continue;
    const proc = readyEnchant(enc, attacker, id);
    if (!proc) continue;
    if ((id === 'blazing' || id === 'frostbite' || id === 'rupture') && !living(target)) continue;
    if (proc.chance < 100 && !rollCombatChance(enc, proc.chance)) continue;

    let visualTarget = target.id;
    switch (affix.id) {
      case 'blazing': {
        const { tickMs, ticks } = ENCHANT_PROCS.blazing;
        const damage = Math.max(1, Math.round(hpLost * proc.power / 100));
        (target.enchantBurn ??= new Map()).set(attacker.id, { damage, ticks, nextMs: enc.timeMs + tickMs });
        break;
      }
      case 'frostbite': {
        const slowPct = target.boss ? Math.min(proc.power, SKILL_TUNING.frostNova.bossSlowPct) : proc.power;
        if (target.enchantFrost && target.enchantFrost.untilMs > enc.timeMs && target.enchantFrost.slowPct > slowPct) continue;
        target.enchantFrost = { slowPct, untilMs: enc.timeMs + ENCHANT_PROCS.frostbite.durationMs };
        break;
      }
      case 'vampiric': {
        if (attacker.hp >= attacker.stats.maxHp) continue;
        const hundredths = (attacker.lifestealRemainder ?? 0) + hpLost * proc.power * guardianAngelHealingMultiplier(attacker, enc.timeMs);
        const amount = Math.min(attacker.stats.maxHp - attacker.hp, Math.floor(hundredths / 100));
        attacker.hp += amount;
        attacker.lifestealRemainder = attacker.hp < attacker.stats.maxHp ? hundredths % 100 : 0;
        if (amount > 0) {
          enc.events.push({
            t: enc.timeMs, type: 'heal', healId: enc.nextEffectId++, source: attacker.id,
            target: attacker.id, skillId: 'enchant-vampiric', amount, hpAfter: attacker.hp
          });
        }
        continue;
      }
      case 'tempest': {
        let bounce: Combatant | undefined;
        let closest = ENCHANT_PROCS.tempest.range;
        for (const enemy of enemiesOf(enc, attacker)) {
          if (enemy === target) continue;
          const distance = dist(target.pos, enemy.pos);
          if (distance <= closest && (!bounce || distance < closest)) { bounce = enemy; closest = distance; }
        }
        bounce ??= living(target) ? target : undefined;
        if (!bounce) continue;
        visualTarget = bounce.id;
        applyHit(enc, attacker.id, enc.nextAttackId++, bounce,
          { damage: Math.max(1, Math.round(hpLost * proc.power / 100)), critChancePct: 0, critDamagePct: 100 },
          undefined, 'enchant-tempest', true);
        break;
      }
      case 'rupture': {
        const defense = magic ? 'mdef' : 'def';
        if ((target.stats[defense] ?? 0) <= 0 || activeEnchantPower(target.enchantRupture?.[defense], enc.timeMs) > proc.power) continue;
        (target.enchantRupture ??= {})[defense] = { power: proc.power, untilMs: enc.timeMs + ENCHANT_PROCS.rupture.durationMs };
        break;
      }
    }
    activateEnchant(enc, attacker, id, visualTarget);
  }
}

function canApplyHardCc(enc: Encounter, target: Combatant, durationMs: number, areaSkillId?: string): boolean {
  return living(target) && !target.soulBurst?.cast && target.boss === null && durationMs > 0
    && (target.stunResistUntilMs ?? 0) <= enc.timeMs + 1e-6
    && !(areaSkillId && (AREA_SKILLS.has(areaSkillId) || areaSkillId === SOUL_BURST_ACTION) && barrierAt(enc, target));
}

function applyStun(enc: Encounter, target: Combatant, durationMs: number, areaSkillId?: string): boolean {
  if (!canApplyHardCc(enc, target, durationMs, areaSkillId)) return false;
  target.stunUntilMs = enc.timeMs + durationMs;
  target.stunResistUntilMs = target.stunUntilMs + SKILL_CAPS.ccImmunityMs;
  if (enc.arenaDuel) enc.events.push({ t: enc.timeMs, type: 'arena-stun', target: target.id, durationMs, skillId: areaSkillId });
  return true;
}

function applyFreeze(enc: Encounter, source: string, target: Combatant, durationMs: number, skillId?: string): boolean {
  if (skillId === ABSOLUTE_ZERO.id) {
    // This cast guarantees Freeze on survivors unless Arcane Barrier protects them.
    if (!living(target) || target.soulBurst?.cast || target.boss !== null || barrierAt(enc, target)) return false;
  } else if (!canApplyHardCc(enc, target, durationMs, skillId)) return false;
  target.freezeUntilMs = enc.timeMs + durationMs;
  target.freezeSkillId = skillId;
  target.stunResistUntilMs = skillId === ABSOLUTE_ZERO.id
    ? Math.max(target.stunResistUntilMs ?? 0, target.freezeUntilMs + SKILL_CAPS.ccImmunityMs)
    : target.freezeUntilMs + SKILL_CAPS.ccImmunityMs;
  enc.events.push({ t: enc.timeMs, type: 'freeze', source, target: target.id, skillId, freezeUntilMs: target.freezeUntilMs });
  return true;
}

function maybeApplySkillFreeze(
  enc: Encounter,
  sourceId: string,
  target: Combatant,
  skillId: string,
  attacker: Combatant | undefined,
  attackId?: number,
): void {
  const status = SKILL_COMBAT_BY_ID[skillId]?.statusEffect;
  if (!status || status.type !== 'freeze' || status.durationMs <= 0 || target.boss !== null) return;
  if (skillId === 'wizard-storm-rain') {
    // Fixed 20% freeze chance, rolled at most once per target per cast.
    if (attacker && attackId !== undefined) {
      const map = (attacker.stormFreezeRolledByAttack ??= new Map());
      let rolled = map.get(attackId);
      if (!rolled) {
        if (map.size >= 8) {
          const oldest = map.keys().next().value;
          if (oldest !== undefined) map.delete(oldest);
        }
        rolled = new Set();
        map.set(attackId, rolled);
      }
      if (rolled.has(target.id)) return;
      rolled.add(target.id);
    }
    const chancePct = status.value > 0 ? status.value : 20;
    if (rollCombatChance(enc, chancePct)) {
      applyFreeze(enc, sourceId, target, status.durationMs, skillId);
    }
    return;
  }
  const power = attacker?.skillPower[skillId] ?? 1;
  const chancePct = status.value > 0 ? Math.min(SKILL_CAPS.freezeChancePct, status.value * power) : 100;
  if (chancePct >= 100 || rollCombatChance(enc, chancePct)) {
    applyFreeze(enc, sourceId, target, status.durationMs, skillId);
  }
}

function activeShield(enc: Encounter, target: Combatant) {
  const shield = target.shield && enc.timeMs < target.shield.untilMs ? target.shield : undefined;
  const enchant = target.enchantShield && enc.timeMs < target.enchantShield.untilMs ? target.enchantShield : undefined;
  if (enchant && enchant.amount > (shield?.amount ?? 0)) return enchant;
  return shield;
}

function radianceSupportPct(source: Combatant | undefined): number {
  const rune = source?.stats.weaponAffixes?.find((affix) => affix?.id === 'radiance');
  return rune ? affixBonuses(rune).supportPct ?? 0 : 0;
}

export function tryRadiance(enc: Encounter, source: Combatant | undefined, target: Combatant): void {
  if (!source || source === target || source.team !== target.team || !living(source)) return;
  const proc = readyEnchant(enc, source, 'radiance');
  if (!proc || activeEnchantPower(target.enchantRadiance, enc.timeMs) > proc.power) return;
  target.enchantRadiance = { power: proc.power, untilMs: enc.timeMs + ENCHANT_PROCS.radiance.durationMs };
  activateEnchant(enc, source, 'radiance', target.id);
}

export function scaleOutgoingHealing(source: Combatant | undefined, amount: number, otherBonusPct = 0): number {
  const bonus = otherBonusPct + (source?.stats.healingPowerPct ?? 0);
  return bonus > 0 ? Math.round(amount * (1 + bonus / 100)) : amount;
}

export function applyOutgoingHeal(enc: Encounter, source: Combatant | undefined, target: Combatant, amount: number): number {
  const outgoing = scaleOutgoingHealing(source, amount, radianceSupportPct(source));
  const healed = Math.min(target.stats.maxHp - target.hp, soulHealing(enc, target, outgoing));
  if (healed > 0) {
    target.hp += healed;
    tryRadiance(enc, source, target);
  }
  return healed;
}

export function radianceShieldAmount(source: Combatant, target: Combatant, amount: number): number {
  if (source === target || source.team !== target.team) return amount;
  const bonus = radianceSupportPct(source);
  return bonus > 0 ? Math.round(amount * (1 + bonus / 100)) : amount;
}

function grantShield(enc: Encounter, source: string, target: Combatant, skillId: string, amount: number, durationMs: number): boolean {
  const caster = source !== target.id && !skillId.startsWith('enchant-') && skillId !== SOUL_BURST_ACTION
    ? enc.actors.find((a) => a.id === source && a.team === target.team) : undefined;
  if (caster) amount = radianceShieldAmount(caster, target, amount);
  amount = Math.min(amount, Math.floor(target.stats.maxHp * SKILL_CAPS.shieldMaxHpPct / 100));
  const untilMs = enc.timeMs + durationMs;
  const current = activeShield(enc, target);
  if (amount <= 0 || (current && (current.amount > amount || (current.amount === amount && current.untilMs >= untilMs)))) return false;
  target.shield = null;
  target.enchantShield = undefined;
  if (skillId === 'enchant-aegis') target.enchantShield = { amount, untilMs };
  else target.shield = { amount, untilMs, skillId,
    ...(skillId === SOUL_BURST_ACTION ? { soulBurstSource: source } : {}),
  };
  enc.events.push({ t: enc.timeMs, type: 'shield', source, target: target.id, skillId, amount, untilMs });
  tryRadiance(enc, caster, target);
  return true;
}

function tryBastionOfFaith(enc: Encounter, crusader: Combatant): void {
  const id = 'crusader-bastion-of-faith';
  const t = SKILL_TUNING.bastionOfFaith;
  if (crusader.hp > crusader.stats.maxHp * t.rearmAbove) {
    crusader.bastionOfFaithDisarmed = false;
    return;
  }
  if (crusader.bastionOfFaithDisarmed || !skillReady(crusader, id) || crusader.hp >= crusader.stats.maxHp * t.hpBelow) return;
  const amount = Math.round(crusader.stats.maxHp * t.shieldFraction);
  grantShield(enc, crusader.id, crusader, id, amount, t.durationMs);
  crusader.bastionOfFaithDisarmed = true;
  startCooldown(enc, crusader, id);
}

function skillManaCost(actor: Combatant, id: string, now = 0): number {
  const cost = SKILL_BY_ID[id]?.manaCost ?? 0;
  const elixir = actor.experimentalElixirUntilMs !== undefined ? skillStatusEffect('alchemist-experimental-elixir') : undefined;
  return Math.round(cost * (1 - lanternBlessedMpReducePct(actor, now) / 100) * (1 - (actor.enlightenment?.manaPct ?? 0) / 100) *
    (1 - (elixir?.modifiers.manaCostPct ?? 0) / 100));
}

function skillReady(actor: Combatant, id: string, now = 0): boolean {
  if (actor.soulBurst?.cast) return false;
  if ((actor.newSkillStatus?.silenceUntil ?? 0) > now && castingSpell(actor, id)) return false;
  const st = actor.skillStates?.find((s) => s.skillId === id);
  if (!st || st.remainingMs > 0) return false;
  const cost = skillManaCost(actor, id, now);
  if (cost > 0 && (actor.stats.maxMp ?? 0) > 0 && actor.mp < cost) return false;
  return true;
}

export function fieldSkillAvailability(enc: Encounter, actor: Combatant, id: string): number | string {
  if (actor.hp <= 0 || actor.exitPath || actor.soulBurst?.cast || enc.winner !== null) return 'Unavailable';
  const state = actor.skillStates?.find((skill) => skill.skillId === id);
  if (!state) return 'Unavailable';
  if (state.remainingMs > 0) return state.remainingMs;
  if ((actor.stats.maxMp ?? 0) > 0 && actor.mp < skillManaCost(actor, id, enc.timeMs)) return 'Low SP';
  if (!skillReady(actor, id, enc.timeMs) || (actor.stunUntilMs ?? 0) > enc.timeMs || (actor.freezeUntilMs ?? 0) > enc.timeMs
    || (actor.newSkillStatus?.sleepUntil ?? 0) > enc.timeMs || (actor.newSkillStatus?.airborneUntil ?? 0) > enc.timeMs) return 'Unavailable';
  if (queuedSkill(enc, actor, id)) return 'Queued';
  return '';
}

function skillHpCost(actor: Combatant, id: string): number {
  const pct = SKILL_BY_ID[id]?.hpCostPct ?? 0;
  if (pct <= 0) return 0;
  return Math.max(1, Math.round(actor.stats.maxHp * pct / 100));
}

function canAutoCastHpSkill(actor: Combatant, id: string): boolean {
  const def = SKILL_BY_ID[id];
  if (!def?.hpCostPct || def.hpCostPct <= 0) return true;
  if (def.kind !== 'active' || def.category === 'buff') return true;
  return actor.hp - skillHpCost(actor, id) >= actor.stats.maxHp * 0.15;
}

function payHpCost(enc: Encounter, actor: Combatant, id: string): number {
  const raw = skillHpCost(actor, id);
  if (raw <= 0 || actor.hp <= 1 || actor.trainingDummy) return 0;
  const paid = Math.min(raw, actor.hp - 1);
  if (paid <= 0) return 0;
  actor.hp -= paid;
  enc.events.push({ t: enc.timeMs, type: 'ultimate-cost', actor: actor.id, amount: paid, cost: 'drain' });
  return paid;
}

function getReaperGrimLevel(actor: Combatant): number {
  if (!actor.reaper) return 0;
  if ((actor.reaperGrimLevel ?? 0) > 0) return Math.min(5, actor.reaperGrimLevel!);
  return actor.skillPower['reaper-grim-momentum'] ? 1 : 0;
}

function getReaperEclipseLevel(actor: Combatant): number {
  if (!actor.reaper) return 0;
  if ((actor.reaperEclipseLevel ?? 0) > 0) return Math.min(5, actor.reaperEclipseLevel!);
  return actor.skillPower['reaper-crimson-eclipse'] ? 1 : 0;
}

function resolveCrimsonEclipse(
  enc: Encounter, actor: Combatant, attackId: number, skillPowerVal: number, fromBloodRetribution: boolean,
): void {
  const t = SKILL_TUNING.crimsonEclipse;
  const eclipseLv = Math.max(1, getReaperEclipseLevel(actor));
  const s = crimsonEclipseScaling(eclipseLv);
  const targets = enemiesOf(enc, actor).filter((e) => inSkillArea('reaper-crimson-eclipse', actor.pos, e.pos));
  const empoweredBefore = enc.timeMs < (actor.crimsonAwakeningUntilMs ?? 0);
  if (!empoweredBefore && targets.length > 0) {
    const nextStacks = (actor.crimsonAwakeningStacks ?? 0) + 1;
    if (nextStacks >= s.awakeningCasts) {
      actor.crimsonAwakeningStacks = 0;
      actor.crimsonAwakeningUntilMs = enc.timeMs + s.awakeningDurationMs;
    } else {
      actor.crimsonAwakeningStacks = nextStacks;
    }
  }
  const empowered = enc.timeMs < (actor.crimsonAwakeningUntilMs ?? 0);
  const hpBonus = Math.min(actor.stats.maxHp * t.maxHpPct / 100, actor.stats.damage * t.atkCapMul);
  let total = actor.stats.damage * t.damageMul * skillPowerVal + hpBonus;
  if (empowered) total *= 1 + s.awakeningDamagePct / 100;
  const dmg = Math.max(1, Math.round(total));
  if (actor.equippedWeaponId === FROZEN_HARVEST.weaponId && !fromBloodRetribution) {
    (enc.pendingFrozenHarvests ??= []).push({
      source: actor.id,
      attackId,
      center: { ...actor.pos },
      radius: t.radiusTiles,
      atMs: enc.timeMs + FROZEN_HARVEST.delayMs,
      damage: Math.max(1, Math.round(dmg * FROZEN_HARVEST.damagePct)),
    });
  }
  enc.events.push({ t: enc.timeMs, type: 'crimson-eclipse', source: actor.id });
  const hitCount = skillHitCount('reaper-crimson-eclipse');
  for (const e of targets) {
    applyContactHits(
      hitCount, enc, actor.id, attackId, e,
      { ...actor.stats, damage: dmg, ...(fromBloodRetribution ? { fromBloodRetribution: true } : {}) },
      undefined, 'reaper-crimson-eclipse',
    );
  }
}

function getActiveGrimStacks(target: Combatant, ownerId: string, now: number): number {
  const entry = target.grimDebuffs?.get(ownerId);
  if (!entry || now >= entry.untilMs) return 0;
  return entry.stacks;
}

function snapshotGrimStacks(
  attacker: Combatant, target: Combatant, attackId: number, skillId: string | undefined, now: number,
): number {
  const isSkill = Boolean(skillId && skillId !== attacker.basicSkillId);
  if (!isSkill) return getActiveGrimStacks(target, attacker.id, now);
  const casts = (attacker.grimSnapshotByCast ??= new Map());
  let byTarget = casts.get(attackId);
  if (!byTarget) {
    if (casts.size >= 8) {
      const oldest = casts.keys().next().value;
      if (oldest !== undefined) casts.delete(oldest);
    }
    byTarget = new Map();
    casts.set(attackId, byTarget);
  }
  let stacks = byTarget.get(target.id);
  if (stacks === undefined) {
    stacks = getActiveGrimStacks(target, attacker.id, now);
    byTarget.set(target.id, stacks);
  }
  return stacks;
}

function applyGrimDebuff(attacker: Combatant, target: Combatant, attackId: number, now: number): void {
  const level = getReaperGrimLevel(attacker);
  if (level <= 0 || !living(target)) return;
  const casts = (attacker.grimAppliedByCast ??= new Map());
  let applied = casts.get(attackId);
  if (!applied) {
    if (casts.size >= 8) {
      const oldest = casts.keys().next().value;
      if (oldest !== undefined) casts.delete(oldest);
    }
    applied = new Set();
    casts.set(attackId, applied);
  }
  if (applied.has(target.id)) return;
  applied.add(target.id);
  const { maxStacks, durationMs } = grimMomentumScaling(level);
  const debuffs = (target.grimDebuffs ??= new Map());
  const cur = debuffs.get(attacker.id);
  const nextStacks = cur && now < cur.untilMs ? Math.min(maxStacks, cur.stacks + 1) : 1;
  debuffs.set(attacker.id, { stacks: nextStacks, untilMs: now + durationMs });
}

function applyReaperSpellLifesteal(
  enc: Encounter, attacker: Combatant, attackId: number, skillId: string, hpLost: number, grimStacks: number,
): void {
  if (!attacker.reaper || !living(attacker) || hpLost <= 0 || skillId === attacker.basicSkillId) return;
  const grimLevel = getReaperGrimLevel(attacker);
  const isHarvest = skillId === 'reaper-blood-harvest';
  let rate = 0;
  if (grimLevel > 0) {
    const s = grimMomentumScaling(grimLevel);
    rate = s.baseLifesteal + grimStacks * s.lifestealPerStack + (isHarvest ? s.bloodHarvestBonus : 0);
  } else if (isHarvest) {
    rate = SKILL_TUNING.bloodHarvest.healShare;
  }
  if (rate <= 0) return;
  const capPct = SKILL_BY_ID[skillId]?.ultimate
    ? SKILL_TUNING.grimMomentum.ultimateHealCapPct
    : SKILL_TUNING.grimMomentum.healCapPct;
  const cap = Math.max(0, Math.round(attacker.stats.maxHp * capPct / 100));
  const map = (attacker.spellLifestealByCast ??= new Map());
  let state = map.get(attackId);
  if (!state) {
    if (map.size >= 8) {
      const oldest = map.keys().next().value;
      if (oldest !== undefined) map.delete(oldest);
    }
    state = { rawHeal: 0, healed: 0 };
    map.set(attackId, state);
  }
  if (state.healed >= cap) return;
  state.rawHeal += hpLost * rate;
  const rawDelta = Math.min(cap, Math.round(state.rawHeal)) - state.healed;
  if (rawDelta <= 0) return;
  const adjusted = Math.min(cap - state.healed, soulHealing(enc, attacker, rawDelta));
  const amount = Math.min(attacker.stats.maxHp - attacker.hp, Math.max(0, adjusted));
  state.healed += Math.max(0, adjusted);
  if (amount <= 0) return;
  attacker.hp += amount;
  enc.events.push({
    t: enc.timeMs, type: 'heal', healId: enc.nextEffectId++,
    source: attacker.id, target: attacker.id, skillId, amount, hpAfter: attacker.hp,
  });
}

function startCooldown(enc: Encounter, actor: Combatant, id: string): void {
  const st = actor.skillStates?.find((s) => s.skillId === id);
  if (!st) return;
  st.remainingMs = id === SAGE.ward && actor.equippedWeaponId === 'runeward-grimoire'
    ? Math.round(st.cooldownMs * 0.88)
    : id === 'bard-battle-song' && actor.equippedWeaponId === 'gilded-oasis-lute'
      ? Math.round(st.cooldownMs * 0.88)
      : id === 'druid-entangling-roots' && actor.equippedWeaponId === 'sylvan-whisper'
        ? Math.round(st.cooldownMs * 0.85)
        : id === 'fencer-piercing-lunge' && actor.equippedWeaponId === 'windthread-foil'
          ? Math.round(st.cooldownMs * 0.88)
          : id === 'necromancer-withering-brand' && actor.equippedWeaponId === 'phantom-scripture'
            ? Math.round(st.cooldownMs * 0.85)
            : id === 'priest-mend' && actor.equippedWeaponId === 'choirlight-crosier'
              ? Math.round(st.cooldownMs * 0.88)
              : id === 'rogue-fan-of-knives' && actor.equippedWeaponId === 'sunscar-curved-kris'
                ? Math.round(st.cooldownMs * 0.88)
                : id === 'wizard-jupitel-blast' && actor.equippedWeaponId === 'glacial-spire-wand'
                  ? Math.round(st.cooldownMs * 0.85)
                  : st.cooldownMs;
  st.lastActivationMs = enc.timeMs;
  if (enc.arenaDuel) enc.events.push({ t: enc.timeMs, type: 'skill-activate', actor: actor.id, skillId: id });
  const cost = skillManaCost(actor, id, enc.timeMs);
  if (cost > 0 && (actor.stats.maxMp ?? 0) > 0) {
    actor.mp = Math.max(0, actor.mp - cost);
  }
  payHpCost(enc, actor, id);
  if (SKILL_BY_ID[id]?.kind !== 'active' || isUltimate(id)) return;
  const arcane = readyEnchant(enc, actor, 'arcane');
  if (!arcane) return;
  let longest: SkillCastState | undefined;
  for (const skill of actor.skillStates ?? []) {
    if (skill.remainingMs > (longest?.remainingMs ?? 0) &&
      SKILL_BY_ID[skill.skillId]?.kind === 'active' && !isUltimate(skill.skillId)) longest = skill;
  }
  if (!longest || !rollCombatChance(enc, arcane.chance)) return;
  longest.remainingMs = Math.max(0, longest.remainingMs - arcane.power);
  activateEnchant(enc, actor, 'arcane', actor.id);
}

const living = (a: Combatant) => a.state !== 'dead' && a.state !== 'gone';
const heroes = (enc: Encounter) => enc.actors.filter((a) => a.team === 'hero' && a.sealOwner === undefined && !a.summon && living(a));
const skillAllies = (enc: Encounter, team: Team) => enc.arenaDuel
  ? enc.actors.filter((a) => a.team === team && !a.summon && living(a))
  : heroes(enc);
const enemiesOf = (enc: Encounter, actor: Combatant) => enc.actors.filter((a) => canAttack(actor, a) && living(a));

function tryArcaneWard(enc: Encounter, wizard: Combatant): void {
  const id = 'wizard-arcane-ward';
  const t = SKILL_TUNING.arcaneWard;
  if (!skillReady(wizard, id) || wizard.hp >= wizard.stats.maxHp * t.hpBelow) return;
  const raw = Math.round((t.base + wizard.stats.magicAttack * t.matk) * (wizard.skillPower[id] ?? 1));
  const capFrac = SKILL_COMBAT_BY_ID[id]?.extra.maxHpCapFrac ?? 0.2;
  const cap = Math.max(1, Math.round(wizard.stats.maxHp * capFrac));
  const amount = Math.min(raw, cap);
  grantShield(enc, wizard.id, wizard, id, amount, t.durationMs);
  startCooldown(enc, wizard, id);
}

/** War Chest: wave-start shield & MP. (Bard Inspiring Aura now triggers on Battle Song / Hymn of Focus.) */
export function applyInspiringAura(enc: Encounter, team: Team = 'hero'): void {
  const allies = skillAllies(enc, team);
  const merchant = allies.find((a) => a.merchant && a.skillPower['merchant-war-chest']);
  if (merchant) {
    const id = 'merchant-war-chest';
    const t = SKILL_TUNING.warChest;
    const frac = Math.min(t.maxShieldFraction, t.shieldFraction * (merchant.skillPower[id] ?? 1));
    const amount = Math.max(1, Math.round(merchant.stats.maxHp * frac));
    grantShield(enc, merchant.id, merchant, id, amount, t.durationMs);
    merchant.mp = Math.min(merchant.stats.maxMp ?? 35, merchant.mp + allies.length * 3);
  }
}

/** Inspiring Aura: Battle Song / Hymn of Focus shield each affected ally for min(60% Bard MATK, 8% ally Max HP) for 5s (15s per-ally ICD). */
function triggerInspiringAura(enc: Encounter, bard: Combatant, allies: readonly Combatant[]): void {
  const id = 'bard-inspiring-aura';
  if (!bard.bard || (!bard.skillPower[id] && !bard.skillStates?.some((s) => s.skillId === id))) return;
  for (const ally of allies) {
    if (!living(ally) || enc.timeMs < (ally.inspiringAuraReadyAtMs ?? 0)) continue;
    const amount = Math.max(1, Math.round(Math.min(
      bard.stats.magicAttack * BARD_REWORK.inspiringAuraMatkMul,
      ally.stats.maxHp * BARD_REWORK.inspiringAuraMaxHpFrac,
    )));
    grantShield(enc, bard.id, ally, id, amount, BARD_REWORK.inspiringAuraDurationMs);
    ally.inspiringAuraReadyAtMs = enc.timeMs + BARD_REWORK.inspiringAuraRecipientIcdMs;
  }
}

/**
 * Reactions to an enemy starting an attack on a troop: Lantern Guard braces the Warden,
 * and Sanctuary shields the target. Both react only to heavy attacks.
 */
function reactToEnemyAttack(enc: Encounter, attacker: Combatant, target: Combatant, damage = attacker.stats.damage): void {
  if ((enc.arenaDuel ? attacker.team === target.team : target.team !== 'hero') || !living(target)) return;
  const heavy = attacker.boss !== null
    || attacker.monster === 'sunscale-scorpion'
    || attacker.monster === 'blightcap-brute'
    || attacker.monster === 'frostback-brute'
    || damage >= target.stats.maxHp * SKILL_TUNING.heavyHitShare;
  if (!heavy) return;
  if ((target.id === 'warden' || enc.arenaDuel) && skillReady(target, 'warden-lantern-guard')) {
    const defShield = Math.round(Math.min(
      target.stats.maxHp * WARDEN_REWORK.guardShieldMaxHpFrac,
      (target.stats.def ?? 0) * WARDEN_REWORK.guardShieldDefMul,
    ));
    if (defShield > 0) {
      grantShield(enc, target.id, target, 'warden-lantern-guard', defShield, WARDEN_REWORK.guardShieldMs);
      target.lanternGuardEmberPending = true;
    }
    startCooldown(enc, target, 'warden-lantern-guard');
    enc.events.push({ t: enc.timeMs, type: 'skill-cast', actor: target.id, skillId: 'warden-lantern-guard', target: target.id });
    return;
  }
}

/** Priest Sanctuary passive: when a nearby living ally falls below 50% HP, project a 2.5-tile healing field for 5s (max 1 active field per Priest). */
function tryPriestSanctuary(enc: Encounter, injuredAlly: Combatant): void {
  const below = SKILL_COMBAT_BY_ID['priest-sanctuary']?.trigger.hpBelow ?? 0.5;
  if (injuredAlly.hp >= injuredAlly.stats.maxHp * below) return;
  const spread = SKILL_TUNING.sanctuary.spread;
  const priest = skillAllies(enc, injuredAlly.team).find((a) =>
    a.caster === 'priest'
    && skillReady(a, 'priest-sanctuary')
    && skillAreaContains(spread, a.pos, injuredAlly.pos)
    && !enc.sanctuaryFields.some((f) => f.source === a.id && enc.timeMs < f.untilMs),
  );
  if (priest) activateSanctuaryField(enc, priest);
}

function activateSanctuaryField(enc: Encounter, priest: Combatant): void {
  if (enc.sanctuaryFields.some((f) => f.source === priest.id && enc.timeMs < f.untilMs)) return;
  const sTune = SKILL_TUNING.sanctuary;
  const p = priest.skillPower['priest-sanctuary'] ?? 1;
  const untilMs = enc.timeMs + sTune.healDurationMs;
  const field: SanctuaryField = {
    id: enc.nextEffectId++,
    source: priest.id,
    nextTickMs: enc.timeMs,
    untilMs,
    amount: Math.max(1, Math.round((sTune.healBase + priest.stats.magicAttack * sTune.healMatk) * p)),
  };
  enc.sanctuaryFields.push(field);
  startCooldown(enc, priest, 'priest-sanctuary');
  enc.events.push({ t: enc.timeMs, type: 'sanctuary-field', fieldId: field.id, source: priest.id, untilMs });
}

/** Mend's target: the living ally with the lowest HP share below the threshold. */
function guardianAngelTarget(enc: Encounter, priest: Combatant): Combatant | undefined {
  const below = SKILL_COMBAT_BY_ID['priest-guardian-angel'].trigger.hpBelow!;
  return enc.actors.filter((ally) => ally.team === priest.team && ally.hp > 0 && ally.sealOwner === undefined
    && living(ally) && !ally.exitPath && ally.state !== 'leaving' && ally.hp < ally.stats.maxHp * below)
    .sort((a, b) => a.hp / a.stats.maxHp - b.hp / b.stats.maxHp)[0];
}

function mendTarget(enc: Encounter, team: Team = 'hero'): Combatant | null {
  let best: Combatant | null = null;
  for (const a of enc.actors) {
    if (a.team !== team || !living(a) || a.id === 'crystal-seal') continue;
    const share = a.hp / a.stats.maxHp;
    if (share >= SKILL_TUNING.mend.hpBelow) continue;
    if (!best || share < best.hp / best.stats.maxHp) best = a;
  }
  return best;
}

/** Switch the encounter between automatic and manual active-skill casting. */
export function setSkillMode(enc: Encounter, mode: 'auto' | 'manual'): void {
  enc.skillMode = mode;
  if (mode === 'auto') {
    enc.queuedSkills = [];
    for (const actor of enc.actors) if (actor.soulBurst) actor.soulBurst.queued = false;
  }
}

/** Queue a hero's active skill for manual casting. Returns true if queued. */
export function queueManualSkill(enc: Encounter, actorId: string, skillId: string, aim?: FieldSkillAim): boolean {
  if (enc.winner !== null) return false;
  const actor = enc.actors.find((a) => a.id === actorId && (a.team === 'hero' || enc.duelControls?.has(actorId)));
  if (!actor || actor.hp <= 0 || actor.state === 'dead' || actor.state === 'gone' || actor.exitPath) return false;
  if (skillId === SOUL_BURST_ACTION) {
    if (enc.skillMode !== 'manual' || !actor.soulBurst || actor.soulBurst.queued || !soulBurstReady(enc, actor)) return false;
    actor.soulBurst.queued = true;
    return true;
  }
  if (actor.soulBurst?.cast || !skillReady(actor, skillId, enc.timeMs)) return false;
  if (aim?.allyId && (!canAimFieldAlly(skillId) || !supportAllies(enc, actor).some((ally) => ally.id === aim.allyId))) return false;
  if (enc.queuedSkills.some((q) => q.actorId === actorId && q.skillId === skillId)) return false;
  const control = fieldControlFor(enc, actorId);
  const controlled = Boolean(control);
  const pursuit = controlled && !!(aim?.enemyId || aim?.allyId);
  if (controlled && aim?.enemyId && !needsFieldEnemy(skillId)) return false;
  if (controlled && aim?.point && !canAimFieldSkill(skillId) && !(enc.duelControls && aim.enemyId)) return false;
  if (pursuit && aim?.enemyId && !enc.actors.some(a => a.id === aim.enemyId && a.hp > 0 && living(a) && canAttack(actor, a))) return false;
  const preview = controlled && aim?.point ? fieldAimPreview(enc, actor, skillId, aim.point) : null;
  if (enc.duelControls && aim?.point && !aim.enemyId && !preview?.valid) return false;
  if (control) {
    cancelFieldCast(enc, actorId);
    control.moveRoute = undefined;
  }
  enc.queuedSkills.push({
    actorId, skillId, aim: aim?.point ? { ...aim, point: { ...aim.point } } : aim,
    route: !enc.duelControls && (pursuit || preview?.walk) ? [] : undefined,
    expiresAt: controlled ? enc.timeMs + (enc.duelControls ? 500 : pursuit || preview?.walk ? 90000 : preview?.valid ? 3000 : aim ? 250 : 3000) : undefined,
  });
  return true;
}

function fieldControlFor(enc: Encounter, actorId: string | null | undefined): FieldControl | undefined {
  if (!actorId) return;
  return enc.duelControls?.get(actorId) ?? (enc.fieldControl?.leaderId === actorId ? enc.fieldControl : undefined);
}

function leaderControl(enc: Encounter, actor: Combatant): FieldControl | undefined {
  const control = fieldControlFor(enc, actor.id);
  if (!control) return;
  const { movement, basic, active, ultimate, skills } = control.automation;
  if (enc.skillMode === 'auto' && movement && basic && active && ultimate
    && !Object.values(skills).includes(false) && !control.targetId && !control.reservedSkill
    && !control.attackPersist && control.attackUntil <= enc.timeMs && !manualFieldMovement(control) && !queuedSkill(enc, actor)) return;
  return control;
}

function queuedSkill(enc: Encounter, actor: Combatant, id?: string) {
  return enc.queuedSkills.find((q) => q.actorId === actor.id && (id === undefined || id === q.skillId));
}

function automaticSkill(enc: Encounter, actor: Combatant, id: string): boolean {
  const control = leaderControl(enc, actor);
  return control
    ? control.reservedSkill !== id && !queuedSkill(enc, actor, id)?.aim && fieldSkillAutomatic(control.automation, id)
    : actor.team !== 'hero' || enc.skillMode === 'auto';
}

function authorizeSkill(enc: Encounter, actor: Combatant, id: string): boolean {
  if (!leaderControl(enc, actor) && automaticSkill(enc, actor, id)) return true;
  return Boolean(consumeQueuedSkill(enc, actor, id)) || automaticSkill(enc, actor, id);
}

function lowestHpHero(enc: Encounter): Combatant | null {
  let best: Combatant | null = null;
  for (const a of heroes(enc)) {
    const share = a.hp / a.stats.maxHp;
    if (!best || share < best.hp / best.stats.maxHp) best = a;
  }
  return best;
}

function consumeQueuedSkill(enc: Encounter, actor: Combatant, onlySkill?: string, canCast = (_id: string) => true,
  aimed = false, allyAim = false): string | null {
  const idx = enc.queuedSkills.findIndex((q) => q.actorId === actor.id
    && (aimed || !q.aim?.point || Boolean(RETREAT_BY_ID[q.skillId]))
    && (allyAim || onlySkill !== undefined || !q.aim?.allyId)
    && (!onlySkill || q.skillId === onlySkill) && skillReady(actor, q.skillId, enc.timeMs) && canCast(q.skillId));
  if (idx === -1) return null;
  const [item] = enc.queuedSkills.splice(idx, 1);
  return item.skillId;
}

/** Pick the attack a troop starts now: a ready class skill whose trigger holds, else basic. */
function segmentDistance(point: GridPoint, from: GridPoint, to: GridPoint): number {
  const dx = to.gx - from.gx;
  const dy = to.gy - from.gy;
  const lengthSquared = dx * dx + dy * dy;
  const fraction = lengthSquared > 0
    ? Math.max(0, Math.min(1, ((point.gx - from.gx) * dx + (point.gy - from.gy) * dy) / lengthSquared))
    : 0;
  return dist(point, { gx: from.gx + dx * fraction, gy: from.gy + dy * fraction });
}

function archerPierceEnd(actor: Combatant, target: { pos: GridPoint }): GridPoint {
  const length = ARCHER_RULES.piercing.length;
  const d = dist(actor.pos, target.pos);
  if (d < 0.001) return { ...target.pos };
  return {
    gx: actor.pos.gx + (target.pos.gx - actor.pos.gx) / d * length,
    gy: actor.pos.gy + (target.pos.gy - actor.pos.gy) / d * length,
  };
}

function withinSkillRange(actor: Combatant, target: Combatant, skillId: string): boolean {
  const range = SKILL_COMBAT_BY_ID[skillId]?.range ?? actor.stats.range;
  return range === 0 || dist(actor.pos, target.pos) <= range + 1e-9;
}

function skillAreaContains(spread: SkillSpread, center: GridPoint, point: GridPoint): boolean {
  const x = Math.abs(point.gx - center.gx);
  const y = Math.abs(point.gy - center.gy);
  if (spread.width <= 0 || spread.length <= 0) return false;
  if (spread.shape === 'circle') {
    return (2 * x / spread.width) ** 2 + (2 * y / spread.length) ** 2 <= 1;
  }
  return x <= spread.width / 2 && y <= spread.length / 2;
}

function inSkillArea(id: string, center: GridPoint, point: GridPoint): boolean {
  const spread = SKILL_COMBAT_BY_ID[id]?.spread;
  return !!spread && skillAreaContains(spread, center, point);
}

function skillAreaCells(spread: SkillSpread, point: GridPoint): GridPoint[] {
  const center = cellOf(point);
  const cells: GridPoint[] = [];
  const width = Math.max(1, Math.round(spread.width));
  const length = Math.max(1, Math.round(spread.length));
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < length; y++) {
      cells.push({ gx: center.gx + x - Math.floor(width / 2), gy: center.gy + y - Math.floor(length / 2) });
    }
  }
  return cells;
}

function sageMatk(actor: Combatant): number {
  return actor.stats.magicAttack * (1 + (actor.enlightenment?.matkPct ?? 0) / 100);
}

function inMarkedCells(cells: readonly GridPoint[], point: GridPoint): boolean {
  const cell = cellOf(point);
  return cells.some((entry) => entry.gx === cell.gx && entry.gy === cell.gy);
}

const SUPPORT_INJURED_TETHER_RATIO = 0.8;
const SAGE_WARD_LOW_HP_RATIO = 0.75;

function isSupportClass(actor: Combatant): boolean {
  return actor.caster === 'priest'
    || Boolean(actor.bard)
    || Boolean(actor.alchemist)
    || actor.anim === AEGIS_SAGE_ANIM
    || actor.anim.id === 'druid';
}

function ninjaMoveSlowFactor(actor: Combatant, now: number): number {
  let factor = 1;
  if ((actor.caltropsSlowUntilMs ?? 0) > now) factor = Math.min(factor, 1 - SKILL_TUNING.caltrops.slowPct / 100);
  if ((actor.thunderSealSlowUntilMs ?? 0) > now) factor = Math.min(factor, 1 - SKILL_TUNING.thunderSeal.slowPct / 100);
  return factor;
}

function blessedMoveSpeed(actor: Combatant, now: number): number {
  const blessing = actor.blessing;
  let speed = blessing && blessing.untilMs > now ? actor.stats.moveSpeed * (1 + blessing.movePct / 100) : actor.stats.moveSpeed;
  if (actor.songBuff && actor.songBuff.untilMs > now && actor.songBuff.moveSpeedPct) {
    speed *= 1 + actor.songBuff.moveSpeedPct / 100;
  }
  return speed;
}

export function supportAllies(enc: Encounter, actor: Combatant): Combatant[] {
  return enc.actors.filter((a) =>
    a.team === actor.team && !a.summon && a.sealOwner === undefined && a.id !== 'crystal-seal' && living(a));
}

function byHpRatio(a: Combatant, b: Combatant): number {
  return (a.hp / a.stats.maxHp) - (b.hp / b.stats.maxHp) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

function pickSageWardTarget(enc: Encounter, actor: Combatant, requireRange: boolean): Combatant | undefined {
  const foes = enemiesOf(enc, actor);
  const manual = !automaticSkill(enc, actor, SAGE.ward) || Boolean(leaderControl(enc, actor) && queuedSkill(enc, actor, SAGE.ward));
  return fieldSkillAllies(enc, actor, SAGE.ward)
    .filter((ally) => {
      if (ally === actor) return false;
      if (requireRange && !withinSkillRange(actor, ally, SAGE.ward)) return false;
      if (manual) return true;
      const targetedByFoe = foes.some((foe) => foe.attack?.targetId === ally.id);
      const lowHp = ally.hp / ally.stats.maxHp < SAGE_WARD_LOW_HP_RATIO;
      const frontlineEngaged = ally.stats.range < 2 && (Boolean(ally.attack) || targetedByFoe);
      return lowHp || targetedByFoe || frontlineEngaged;
    })
    .sort((a, b) => {
      const aLow = a.hp / a.stats.maxHp < SAGE_WARD_LOW_HP_RATIO ? 1 : 0;
      const bLow = b.hp / b.stats.maxHp < SAGE_WARD_LOW_HP_RATIO ? 1 : 0;
      if (aLow !== bLow) return bLow - aLow;
      if (aLow) return byHpRatio(a, b);
      return Number(Boolean(b.crusader)) - Number(Boolean(a.crusader)) || byHpRatio(a, b);
    })[0];
}

function isTeamInCombat(enc: Encounter, actor: Combatant, target: Combatant | null): boolean {
  if (enc.winner !== null || enc.waveClearedAt !== null) return false;
  const allies = supportAllies(enc, actor);
  if (enc.fieldTargets) {
    if (target) return true;
    if (allies.some((a) => Boolean(a.attack) || Boolean(enc.fieldTargets!.get(a)))) return true;
    return enc.actors.some((foe) =>
      foe.team !== actor.team && living(foe)
      && (enc.fieldTargets!.get(foe)?.team === actor.team
        || (foe.attack !== null && allies.some((a) => a.id === foe.attack!.targetId))));
  }
  const foes = enemiesOf(enc, actor);
  if (foes.length === 0) return false;
  return allies.some((a) =>
    Boolean(a.attack)
    || foes.some((f) => dist(a.pos, f.pos) <= Math.max(a.stats.aggroRange, f.stats.aggroRange)));
}

type SupportAction =
  | { kind: 'cast'; skillId: string; target: Combatant; ultimate?: boolean }
  | { kind: 'approach'; skillId: string; target: Combatant; desiredRange: number; requiresLos: boolean };

function pickSupportAction(enc: Encounter, actor: Combatant, inCombat: boolean): SupportAction | null {
  const control = leaderControl(enc, actor);
  const manual = control ? Boolean(queuedSkill(enc, actor)) : actor.team === 'hero' && enc.skillMode === 'manual';
  const allies = supportAllies(enc, actor);
  const requested = (id: string) => control ? Boolean(queuedSkill(enc, actor, id)) : manual;
  const hasSkill = (id: string) =>
    skillReady(actor, id, enc.timeMs)
    && (automaticSkill(enc, actor, id) || Boolean(queuedSkill(enc, actor, id)));
  const targeted = (
    skillId: string, ally: Combatant, requiresLos = false, customRange?: number, ultimate = false,
  ): SupportAction => {
    const range = customRange ?? (SKILL_COMBAT_BY_ID[skillId]?.range ?? actor.stats.range);
    const inRange = range === 0 || dist(actor.pos, ally.pos) <= range + 1e-9;
    const clear = !requiresLos || lineClear(enc.room, actor.pos, ally.pos);
    if (inRange && clear) return { kind: 'cast', skillId, target: ally, ultimate };
    return { kind: 'approach', skillId, target: ally, desiredRange: Math.max(0.75, range * 0.85), requiresLos };
  };

  // Tier 1: Emergency heals, saves & defensive shields (heals work even between fights).
  if (actor.caster === 'priest') {
    if (hasSkill('priest-renovatio')) {
      const injured = allies
        .filter((a) => (manual ? a.hp < a.stats.maxHp : a.hp / a.stats.maxHp < SKILL_TUNING.purifyingLight.hpBelow))
        .sort(byHpRatio)[0];
      if (injured) {
        const radius = (SKILL_COMBAT_BY_ID['priest-renovatio']?.spread?.width ?? 4.5) / 2;
        if (dist(actor.pos, injured.pos) <= radius - 0.1) {
          return { kind: 'cast', skillId: 'priest-renovatio', target: actor, ultimate: true };
        }
        return { kind: 'approach', skillId: 'priest-renovatio', target: injured, desiredRange: Math.max(0.75, radius - 0.35), requiresLos: false };
      }
    }
    if (hasSkill('priest-mend')) {
      const ally = requested('priest-mend') ? fieldSkillAllies(enc, actor, 'priest-mend').sort(byHpRatio)[0] : mendTarget(enc, actor.team);
      if (ally) return targeted('priest-mend', ally);
    }
    if (hasSkill('priest-purifying-light')) {
      const hurt = fieldSkillAllies(enc, actor, 'priest-purifying-light')
        .filter((a) => requested('priest-purifying-light') || hasRemovableDebuff(a, enc.timeMs) || a.hp / a.stats.maxHp < SKILL_TUNING.purifyingLight.hpBelow)
        .sort((a, b) => Number(hasRemovableDebuff(b, enc.timeMs)) - Number(hasRemovableDebuff(a, enc.timeMs)) || byHpRatio(a, b))[0];
      if (hurt) return targeted('priest-purifying-light', hurt);
    }
  }

  if (actor.alchemist && hasSkill('alchemist-tonic-toss')) {
    const injured = fieldSkillAllies(enc, actor, 'alchemist-tonic-toss')
      .filter((a) => requested('alchemist-tonic-toss') || a.hp / a.stats.maxHp < SKILL_TUNING.tonicToss.allyHpBelow)
      .sort(byHpRatio)[0];
    if (injured) return targeted('alchemist-tonic-toss', injured);
  }

  if (actor.anim.id === 'druid') {
    for (const id of ['druid-garden-of-eden', 'druid-bloom', 'druid-rejuvenation'] as const) {
      if (!hasSkill(id)) continue;
      const injured = fieldSkillAllies(enc, actor, id).filter((a) => requested(id) || a.hp / a.stats.maxHp < 0.9).sort(byHpRatio)[0];
      if (injured) return targeted(id, injured, true);
    }
    if ((inCombat || manual) && hasSkill('druid-barkskin')) {
      const injured = fieldSkillAllies(enc, actor, 'druid-barkskin').filter((a) => requested('druid-barkskin') || a.hp / a.stats.maxHp < 0.8).sort(byHpRatio)[0];
      if (injured) return targeted('druid-barkskin', injured, true);
    }
  }

  if (actor.anim === AEGIS_SAGE_ANIM && (inCombat || manual) && hasSkill(SAGE.ward)) {
    const wardTarget = pickSageWardTarget(enc, actor, false);
    if (wardTarget) return targeted(SAGE.ward, wardTarget);
  }

  // Tier 2: Party & support buffs (fire as soon as any ally is in combat, or when manually queued).
  if (inCombat || manual) {
    if (actor.caster === 'priest' && hasSkill(BLESSING_ID)
      && (manual || !actor.blessing || actor.blessing.untilMs <= enc.timeMs)) {
      return { kind: 'cast', skillId: BLESSING_ID, target: actor };
    }
    if (actor.bard) {
      if (hasSkill('bard-grand-symphony')) return { kind: 'cast', skillId: 'bard-grand-symphony', target: actor, ultimate: true };
      if (hasSkill('bard-battle-song')) return { kind: 'cast', skillId: 'bard-battle-song', target: actor };
      if (hasSkill('bard-hymn-of-focus')) return { kind: 'cast', skillId: 'bard-hymn-of-focus', target: actor };
    }
    if (actor.anim.id === 'druid' && hasSkill('druid-natures-blessing')) {
      if (manual || allies.some((a) => a.hp < a.stats.maxHp * 0.9)) {
        return { kind: 'cast', skillId: 'druid-natures-blessing', target: actor };
      }
    }
    if (actor.alchemist && hasSkill('alchemist-experimental-elixir')) {
      return { kind: 'cast', skillId: 'alchemist-experimental-elixir', target: actor };
    }
    if (actor.anim === AEGIS_SAGE_ANIM && hasSkill(SAGE.enlightenment)) {
      return { kind: 'cast', skillId: SAGE.enlightenment, target: actor };
    }
  }

  return null;
}

function computeSupportTether(enc: Encounter, actor: Combatant): { anchor: GridPoint; radius: number } | null {
  const others = supportAllies(enc, actor).filter((a) => a !== actor);
  if (others.length === 0) return null;
  const radius = actor.anim.id === 'druid' || actor.anim === AEGIS_SAGE_ANIM ? 4.0 : 5.0;
  const injured = others
    .filter((a) => a.hp / a.stats.maxHp < SUPPORT_INJURED_TETHER_RATIO)
    .sort(byHpRatio)[0];
  if (injured) return { anchor: injured.pos, radius };
  let gx = 0;
  let gy = 0;
  for (const ally of others) {
    gx += ally.pos.gx;
    gy += ally.pos.gy;
  }
  return { anchor: { gx: gx / others.length, gy: gy / others.length }, radius };
}

function moveSupportToward(
  enc: Encounter, actor: Combatant, goal: GridPoint, stopDist: number,
  dt: number, combatDt: number, raid?: RaidSlamWarnings, keepAttackPose = false,
): void {
  const d = dist(actor.pos, goal);
  if (d <= stopDist + 1e-6) { if (!keepAttackPose) setState(actor, 'idle'); return; }
  if (lanternRooted(actor, enc.timeMs) || (actor.rootUntilMs && enc.timeMs < actor.rootUntilMs)) {
    if (!keepAttackPose) setState(actor, 'idle');
    return;
  }
  const slow = actor.archerSlow && actor.archerSlow.untilMs > enc.timeMs ? actor.archerSlow.factor : 1;
  const chill = actor.boss ? chillMultiplier(actor, enc.timeMs) : 1;
  const speedStep = (blessedMoveSpeed(actor, enc.timeMs) * Math.min(slow * chill, ninjaMoveSlowFactor(actor, enc.timeMs), lanternChill(actor, enc.timeMs), petalTempestMoveFactor(enc, actor), heavenFistSlowFactor(actor.heavenFistSlowUntilMs, enc.timeMs), phantomAmbushSlowFactor(actor.phantomAmbushSlowUntilMs, enc.timeMs), trinitySlowFactor(actor.trinitySlowUntilMs, enc.timeMs)) * combatDt) / 1000;
  const step = Math.min(speedStep, Math.max(0, d - stopDist));
  const footprint = actor.anim.footprintTiles;
  let moveGoal: GridPoint = goal;
  if (!lineClear(enc.room, actor.pos, goal, footprint)) {
    const floor = (cell: ReturnType<typeof cellOf>) => isFloor(enc.room, cell);
    const blocked = footprint !== undefined
      ? (cell: ReturnType<typeof cellOf>) => !canStand(enc.room, cellCenter(cell.gx, cell.gy), footprint)
      : undefined;
    const startCell = cellOf(actor.pos);
    const raw = findPath8(enc.room, startCell, cellOf(goal), blocked, CHASE_PATH_NODES);
    if (raw && raw.length > 0) {
      const candidates = walkSegmentClear(actor.pos, raw[0], floor, footprint)
        ? raw
        : [cellCenter(startCell.gx, startCell.gy), ...raw];
      const smoothed = smoothPath(actor.pos, candidates, floor, footprint);
      const first = smoothed[0];
      moveGoal = first && walkSegmentClear(actor.pos, first, floor, footprint)
        ? first
        : cellCenter(startCell.gx, startCell.gy);
    }
  }
  const gd = dist(actor.pos, moveGoal);
  const ux = gd > 1e-9 ? (moveGoal.gx - actor.pos.gx) / gd : 0;
  const uy = gd > 1e-9 ? (moveGoal.gy - actor.pos.gy) / gd : 0;
  const moveStep = Math.min(step, gd);
  const p = enc.room.projection;
  actor.facing = facingFromScreenDelta(p, (ux - uy) * p.halfW, (ux + uy) * p.halfH, actor.facing);
  const next = { gx: actor.pos.gx + ux * moveStep, gy: actor.pos.gy + uy * moveStep };
  let reentersWarning: ((pos: GridPoint) => boolean) | undefined;
  if (actor.retreatAvoidWarnings) {
    const active = retreatWarnings(enc, actor, dt, raid).filter(({ id }) => actor.retreatAvoidWarnings!.includes(id));
    actor.retreatAvoidWarnings = active.length ? active.map(({ id }) => id) : undefined;
    const outside = active.filter((warning) => !warning.covers(actor.pos));
    if (outside.length) reentersWarning = (pos) => outside.some((warning) => warning.covers(pos));
  }
  if (reentersWarning?.(next)) { if (!keepAttackPose) setState(actor, 'idle'); return; }
  if (canStand(enc.room, next, footprint)) {
    actor.pos.gx = next.gx;
    actor.pos.gy = next.gy;
  } else {
    tryNudge(enc.room, actor, ux * moveStep, uy * moveStep);
  }
  actor.blockedMs = 0;
  if (!keepAttackPose) setState(actor, 'walk');
  actor.walkMs += combatDt;
}

function chooseSageSkill(enc: Encounter, actor: Combatant, focus: Combatant): { skillId: string | null; target: Combatant } {
  const ward = skillReady(actor, SAGE.ward) ? pickSageWardTarget(enc, actor, true) : undefined;
  const choices: Record<string, Combatant | undefined> = {
    [SAGE.ward]: ward,
    [SAGE.enlightenment]: actor,
    [SAGE.imprisonment]: withinSkillRange(actor, focus, SAGE.imprisonment) ? focus : undefined,
  };
  const manual = leaderControl(enc, actor) || (actor.team === 'hero' && enc.skillMode === 'manual');
  const requested = manual ? consumeQueuedSkill(enc, actor, undefined, (skill) => Boolean(choices[skill])) : null;
  const id = requested ?? Object.keys(choices).find((skill) =>
    choices[skill] && automaticSkill(enc, actor, skill) && skillReady(actor, skill));
  return id ? { skillId: id, target: choices[id]! } : { skillId: null, target: focus };
}

function tryProcArcaneDownpour(enc: Encounter, actor: Combatant, target: Combatant): void {
  if (actor.anim !== AEGIS_SAGE_ANIM || !living(actor) || !living(target)) return;
  if (!(actor.skillPower[SAGE.downpour] > 0)) return;
  const cost = skillManaCost(actor, SAGE.downpour, enc.timeMs);
  if (actor.mp < cost) return;
  const procRoll = nextRandom(enc.rngState);
  enc.rngState = procRoll.state;
  if (procRoll.value >= DOWNPOUR_PROC_CHANCE) return;
  actor.mp = Math.max(0, actor.mp - cost);
  const level = enc.skillLevels[SAGE.downpour] ?? 1;
  const { min, max } = arcaneDownpourHitRange(level);
  let hitCount = min;
  if (max > min) {
    const countRoll = nextRandom(enc.rngState);
    enc.rngState = countRoll.state;
    hitCount = min + Math.floor(countRoll.value * (max - min + 1));
  }
  let empowered = false;
  if (actor.skillPower[SAGE.wisdom]) {
    const charges = skillStatusEffect(SAGE.wisdom).modifiers.charges;
    actor.arcaneWisdomCharges = ((actor.arcaneWisdomCharges ?? 0) + 1) % charges;
    empowered = actor.arcaneWisdomCharges === 0;
  }
  const rule = SKILL_COMBAT_BY_ID[SAGE.downpour];
  const center = { ...target.pos };
  enc.events.push({
    t: enc.timeMs,
    type: 'sage-release',
    source: actor.id,
    target: target.id,
    skillId: SAGE.downpour,
    center,
    empowered,
    facing: actor.facing,
    position: { ...actor.pos },
  });
  const baseDamage = (rule.damage.base + rule.damage.matkMul * sageMatk(actor)) * (actor.skillPower[SAGE.downpour] ?? 1);
  (enc.sageCasts ??= []).push({
    source: actor,
    target,
    center,
    id: SAGE.downpour,
    releasedAt: enc.timeMs,
    attackId: enc.nextAttackId++,
    damage: baseDamage * (1 + (empowered ? sagePower(actor, SAGE.wisdom) : 0) / 100),
    hitCount,
    nextCue: 0,
    procs: { hit: false, crit: false, countered: new Set() },
  });
}

function releaseSageSkill(enc: Encounter, actor: Combatant, atk: AttackInProgress, target: Combatant,
  id: typeof SAGE.downpour | typeof SAGE.imprisonment | typeof SAGE.ward): void {
  const rule = SKILL_COMBAT_BY_ID[id];
  const center = atk.sageCast?.center ?? target.pos;
  let empowered = false;
  if (id !== SAGE.ward && actor.skillPower[SAGE.wisdom]) {
    const max = skillStatusEffect(SAGE.wisdom).modifiers.charges;
    actor.arcaneWisdomCharges = ((actor.arcaneWisdomCharges ?? 0) + 1) % max;
    empowered = actor.arcaneWisdomCharges === 0;
  }
  enc.events.push({ t: enc.timeMs, type: 'sage-release', source: actor.id, target: target.id, skillId: id, center, empowered, facing: actor.facing, position: { ...actor.pos } });
  const damage = (rule.damage.base + rule.damage.matkMul * sageMatk(actor)) * (actor.skillPower[id] ?? 1);
  if (id === SAGE.ward) {
    const wardAmount = Math.round(damage * (actor.equippedWeaponId === 'aetherbound-grimoire' ? 1.2 : 1));
    releaseProjectile(enc, actor, atk, target, {
      visual: 'ward-ring', skillId: id, speed: rule.speed.projectileSpeed, undeadMul: 1, damage: wardAmount,
    });
    return;
  }
  (enc.sageCasts ??= []).push({
    source: actor, target, center, id, releasedAt: enc.timeMs, attackId: atk.id,
    damage: damage * (1 + (empowered ? sagePower(actor, SAGE.wisdom) : 0) / 100),
    nextCue: 0, procs: { hit: false, crit: false, countered: new Set() },
  });
}

function stepSageCasts(enc: Encounter): void {
  if (!enc.sageCasts?.length) return;
  enc.sageCasts = enc.sageCasts.filter((cast) => {
    const rule = SKILL_COMBAT_BY_ID[cast.id];
    const downpour = cast.id === SAGE.downpour;
    const { count, warningMs, intervalMs } = rule.multiHit;
    const age = enc.timeMs - cast.releasedAt + 1e-6;
    const impact = (target: Combatant, contacts = 1) => {
      if (!living(target)) return;
      applyContactHits(contacts, enc, cast.source.id, cast.attackId, target,
        { ...cast.source.stats, damage: cast.damage, ultimateProcs: cast.procs }, undefined, cast.id);
      if (target.hp > 0 || cast.procs.restored || !living(cast.source)) return;
      const pct = sagePower(cast.source, SAGE.recovery);
      const max = cast.source.stats.maxMp ?? 0;
      const amount = Math.min(max - cast.source.mp, Math.round(max * pct / 100));
      if (amount <= 0) return;
      cast.procs.restored = true;
      cast.source.mp += amount;
      enc.events.push({ t: enc.timeMs, type: 'mana-restore', source: SAGE.recovery, actor: cast.source.id, target: target.id, amount });
    };
    if (downpour) {
      const totalHits = cast.hitCount ?? count;
      if (!living(cast.target)) return false;
      while (cast.nextCue < totalHits && age >= warningMs + cast.nextCue * intervalMs && living(cast.target)) {
        cast.nextCue++;
        impact(cast.target);
      }
      return cast.nextCue < totalHits && living(cast.target);
    }
    if (!living(cast.target)) return false;
    if (cast.nextCue === 0 && age >= rule.extra.bindAtMs) {
      cast.nextCue++;
      const status = rule.statusEffect;
      const duration = Math.min(status.modifiers.maxBindMs, status.durationMs * (cast.source.skillPower[cast.id] ?? 1));
      if (cast.target.boss) {
        cast.target.runicSlow = { untilMs: enc.timeMs + status.modifiers.bossSlowMs, factor: 1 - status.value / 100 };
      } else if (applyStun(enc, cast.target, duration, SAGE.imprisonment)) {
        cast.target.attack = null;
        setState(cast.target, 'idle');
      }
    }
    if (age < rule.extra.shatterAtMs) return true;
    impact(cast.target, count);
    return false;
  });
}

function barrierAt(enc: Encounter, target: Combatant): ArcaneBarrier | undefined {
  const field = enc.arcaneBarriers?.[target.team];
  if (!field || enc.timeMs + 1e-6 < field.protectsAt || enc.timeMs + 1e-6 >= field.endsAt) return;
  const cell = cellOf(target.pos);
  const center = cellOf(field.center);
  if (Math.abs(cell.gx - center.gx) <= 1 && Math.abs(cell.gy - center.gy) <= 1) return field;
}

export function warnEnemyArea(enc: Encounter, source: Combatant, skillId: string, covers: (point: GridPoint) => boolean): void {
  if (!AREA_SKILLS.has(skillId)) return;
  const threatened = enemiesOf(enc, source).filter((actor) => covers(actor.pos));
  const config = SKILL_COMBAT_BY_ID[SAGE.barrier];
  if (!config?.trigger || threatened.length < (config.trigger.minTargets ?? 2)) return;
  const sages = enc.actors.filter((actor) => actor.team !== source.team && living(actor)
    && (actor.stunUntilMs ?? 0) <= enc.timeMs && (actor.freezeUntilMs ?? 0) <= enc.timeMs && skillReady(actor, SAGE.barrier));
  for (const sage of sages) {
    const possible = new Map<string, GridPoint>();
    for (const ally of threatened) {
      const cell = cellOf(ally.pos);
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) {
        const center = cellCenter(cell.gx + x, cell.gy + y);
        if (dist(sage.pos, center) <= config.range! && isFloor(enc.room, cellOf(center))) {
          possible.set(cellKey(cellOf(center)), center);
        }
      }
    }
    const best = [...possible.values()].map((center) => {
      const cells = skillAreaCells(config.spread!, center);
      const allies = threatened.filter((ally) => inMarkedCells(cells, ally.pos));
      return { center, count: allies.length, spread: allies.reduce((sum, ally) => sum + dist(ally.pos, center), 0) };
    }).sort((a, b) => b.count - a.count || a.spread - b.spread)[0];
    if (!best || best.count < config.trigger.minTargets!) continue;
    raiseArcaneBarrier(enc, sage, best.center);
    break;
  }
}

function raiseArcaneBarrier(enc: Encounter, sage: Combatant, center: GridPoint): void {
  const status = skillStatusEffect(SAGE.barrier);
  startCooldown(enc, sage, SAGE.barrier);
  (enc.arcaneBarriers ??= {})[sage.team] = {
    source: sage.id, center, facing: sage.facing, startedAt: enc.timeMs,
    protectsAt: enc.timeMs + status.modifiers.raiseMs, endsAt: enc.timeMs + status.durationMs,
    bossReduction: sagePower(sage, SAGE.barrier) / 100,
  };
  enc.events.push({ t: enc.timeMs, type: 'skill-cast', actor: sage.id, target: sage.id, skillId: SAGE.barrier });
}

export function resolveEnemyAreaHit(enc: Encounter, source: Combatant, target: Combatant,
  skillId: string, attackId: number, damage: number, stunMs = 0): void {
  applyHit(enc, source.id, attackId, target, { damage, critChancePct: 0, critDamagePct: 100, guaranteedHit: true }, undefined, skillId);
  if (stunMs > 0) applyStun(enc, target, stunMs, skillId);
}

function inSerpentCone(enc: Encounter, origin: GridPoint, aim: GridPoint, point: GridPoint): boolean {
  const dx = point.gx - origin.gx;
  const dy = point.gy - origin.gy;
  const distance = Math.hypot(dx, dy);
  return distance <= SERPENT_COMBAT.castRange
    && dx * aim.gx + dy * aim.gy >= distance * Math.cos(SERPENT_COMBAT.coneHalfAngle)
    && lineClear(enc.room, origin, point);
}

function dragonFangTarget(enc: Encounter, actor: Combatant): Combatant | undefined {
  const id = 'dragoon-dragon-fang';
  return enemiesOf(enc, actor).filter((foe) => withinSkillRange(actor, foe, id) && lineClear(enc.room, actor.pos, foe.pos))
    .sort((a, b) => b.stats.maxHp - a.stats.maxHp || (b.stats.def ?? 0) - (a.stats.def ?? 0)
      || dist(actor.pos, a.pos) - dist(actor.pos, b.pos))[0];
}

function activePoisons(actor: Combatant, now: number): DamageOverTime[] {
  return [actor.poison, actor.bleed].filter((effect): effect is DamageOverTime =>
    !!effect && effect.untilMs >= now && (effect === actor.poison || skillStatusEffect(effect.skillId ?? '').type === 'poison'));
}

function catalyticTarget(enc: Encounter, actor: Combatant, focus: Combatant): Combatant | undefined {
  const eligible = enemiesOf(enc, actor).filter((foe) =>
    withinSkillRange(actor, foe, 'alchemist-catalytic-reaction') && lineClear(enc.room, actor.pos, foe.pos));
  const ranked = eligible.map((foe) => {
    const poisons = activePoisons(foe, enc.timeMs);
    return { foe, strength: poisons.reduce((sum, dot) =>
      sum + dot.damage * 1000 / (skillStatusEffect(dot.skillId ?? '').tickMs || 1000), 0),
      remaining: Math.max(0, ...poisons.map((dot) => dot.untilMs - enc.timeMs)) };
  }).sort((a, b) => b.strength - a.strength || b.remaining - a.remaining);
  return ranked[0]?.strength ? ranked[0].foe : eligible.includes(focus) ? focus : eligible[0];
}

function alchemistMatk(actor: Combatant, now: number): number {
  return actor.stats.magicAttack * (1 + (activeExperimentalElixir(actor, now)?.value ?? 0) / 100);
}

function findDeathsFeintDest(enc: Encounter, actor: Combatant, threat: Combatant): GridPoint | null {
  const dx = actor.pos.gx - threat.pos.gx;
  const dy = actor.pos.gy - threat.pos.gy;
  const d = Math.hypot(dx, dy);
  const bx = d > 1e-6 ? dx / d : 1;
  const by = d > 1e-6 ? dy / d : 0;
  const distTiles = 1.25;
  const dirs: Array<[number, number]> = [
    [bx, by],
    [-by, bx],
    [by, -bx],
    [(bx - by) / Math.SQRT2, (by + bx) / Math.SQRT2],
    [(bx + by) / Math.SQRT2, (by - bx) / Math.SQRT2],
  ];
  for (const [ux, uy] of dirs) {
    const dest = { gx: actor.pos.gx + ux * distTiles, gy: actor.pos.gy + uy * distTiles };
    if ((enc.room.walls.length === 0 || isFloor(enc.room, cellOf(dest))) && lineClear(enc.room, actor.pos, dest)) {
      return dest;
    }
  }
  return null;
}

function chooseSkill(enc: Encounter, actor: Combatant, target: Combatant, outsideBasic = false): { skillId: string | null; target: Combatant } {
  if (actor.team !== 'hero' && !(actor.skillStates && actor.skillStates.length > 0)) return { skillId: null, target };
  const canReach = (id: string, subject = target) => (
    (!outsideBasic || (SKILL_COMBAT_BY_ID[id]?.range ?? 0) > 0) && withinSkillRange(actor, subject, id)
  );
  const control = leaderControl(enc, actor);
  const ready = (id: string, subject = target) => automaticSkill(enc, actor, id) && skillReady(actor, id) && canReach(id, subject);
  if (isLanternClass(actor.anim.id)) {
    const pick = (eligible: (id: string) => boolean) => consumeQueuedSkill(enc, actor, undefined, eligible);
    if (control && queuedSkill(enc, actor)) {
      const requested = chooseLanternSkill(enc, actor, target, lanternHooks, pick,
        (id) => skillReady(actor, id, enc.timeMs), true);
      if (requested.skillId) return requested;
    }
    return chooseLanternSkill(enc, actor, target, lanternHooks, pick,
      (id) => skillReady(actor, id, enc.timeMs) && (!control || automaticSkill(enc, actor, id)),
      control ? false : undefined);
  }
  if (actor.anim === AEGIS_SAGE_ANIM) return chooseSageSkill(enc, actor, target);
  const fang = 'dragoon-dragon-fang';
  const spirit = 'dragoon-dragons-spirit';
  const fangTarget = actor.dragoon && skillReady(actor, fang) ? dragonFangTarget(enc, actor) : undefined;
  const catalytic = 'alchemist-catalytic-reaction';
  const elixir = 'alchemist-experimental-elixir';
  const reactionTarget = actor.alchemist && skillReady(actor, catalytic) ? catalyticTarget(enc, actor, target) : undefined;
  if (control ? queuedSkill(enc, actor) : actor.team === 'hero' && enc.skillMode === 'manual') {
    const ally = lowestHpHero(enc) ?? actor;
    const queued = consumeQueuedSkill(enc, actor, undefined, (id) => {
      if (RETREAT_BY_ID[id] || NEW_ACTIVE_IDS.has(id)) return false;
      if (id === fang) return !!fangTarget;
      if (id === 'priest-guardian-angel') return false;
      if (id === 'rogue-killing-intent') return false;
      if (id === 'fencer-feinting-step') return !outsideBasic && !!planFeint(enc, actor, target);
      if (id === catalytic) return !!reactionTarget;
      if (id === elixir) return !!actor.alchemist;
      if (id === spirit) return !!actor.dragoon;
      if (id === YOUMUU_STRIKE) return false;
      if (id === 'samurai-scarlet-crescent') return canReach(id) && lineClear(enc.room, actor.pos, target.pos);
      if (id === METEOR_KNUCKLE) return brawlerMomentumCount(actor, enc.timeMs) >= BRAWLER_REWORK.meteorMinStacks && canReach(id, target);
      return id !== 'samurai-blade-reversal' && id !== 'fencer-riposte' && id !== 'reaper-deaths-arrival' && id !== 'reaper-blood-pact'
        && canReach(id, id === 'priest-mend' || id === 'alchemist-tonic-toss' ? ally : target);
    });
    if (!queued && !control) return { skillId: null, target };
    if (queued === catalytic && reactionTarget) return { skillId: catalytic, target: reactionTarget };
    if (queued === elixir) return { skillId: elixir, target: actor };
    if (queued === fang && fangTarget) return { skillId: fang, target: fangTarget };
    if (queued === spirit) return { skillId: spirit, target };
    if (queued === 'priest-mend' || queued === 'alchemist-tonic-toss') return { skillId: queued, target: ally };
    if (queued === 'merchant-appraise-weakness' && !control) {
      const enemies = enemiesOf(enc, actor).filter((enemy) => canReach('merchant-appraise-weakness', enemy));
      const unmarked = enemies.filter((e) => !e.appraiseMark || enc.timeMs > e.appraiseMark.untilMs);
      const pool = unmarked.length > 0 ? unmarked : enemies;
      const highest = pool.reduce<Combatant | null>((best, e) => (!best || e.hp > best.hp ? e : best), null);
      return { skillId: queued, target: highest ?? target };
    }
    if (queued) return { skillId: queued, target };
  }
  // One target is enough to practice group attacks while still checking their reach.
  const enoughTargets = (count: number, minimum: number) => count >= (target.trainingDummy ? 1 : minimum);
  const baseClass = actor.id.replace(/^enemy-/, '').replace(/-\d+$/, '');
  if (baseClass === 'warden') {
    const foes = enemiesOf(enc, actor);
    const inFlurry = foes.some((e) => dist(actor.pos, e.pos) <= WARDEN_REWORK.flurryRange + 0.05);
    if (inFlurry && ready(OATHBLADE_FLURRY)) {
      return { skillId: OATHBLADE_FLURRY, target };
    }
    const inBulwark = foes.some((e) => dist(actor.pos, e.pos) <= WARDEN_REWORK.bulwarkRadius + 0.05);
    if (inBulwark && ready(LANTERN_BULWARK)) {
      return { skillId: LANTERN_BULWARK, target };
    }
    const inConeCount = foes.filter((e) => inCone(actor, target, e, SKILL_TUNING.moonSlice.rangeTiles, SKILL_TUNING.moonSlice.coneDotMin)).length;
    if (enoughTargets(inConeCount, SKILL_TUNING.moonSlice.minTargets) && ready('warden-moon-slice')) {
      return { skillId: 'warden-moon-slice', target };
    }
    const dTarget = dist(actor.pos, target.pos);
    if (dTarget >= SKILL_TUNING.shieldedLunge.minRange && dTarget <= SKILL_TUNING.shieldedLunge.maxRange && ready('warden-shielded-lunge')) {
      return { skillId: 'warden-shielded-lunge', target };
    }
    if ((target.boss || target.trainingDummy) && ready('warden-tempered-strike')) return { skillId: 'warden-tempered-strike', target };
  }
  if (actor.caster === 'wizard') {
    const clustered = (spread: SkillSpread) => enemiesOf(enc, actor)
      .filter((enemy) => skillAreaContains(spread, target.pos, enemy.pos)).length;
    const meteorCluster = enoughTargets(clustered(SKILL_TUNING.meteorStorm.spread), SKILL_TUNING.meteorStorm.minTargets);
    const hasOwnIgnite = (target.ignitedBy?.get(actor.id) ?? 0) > enc.timeMs;
    if (meteorCluster && ready('wizard-meteor-storm') && !hasOwnIgnite && ready('wizard-ignite')) {
      return { skillId: 'wizard-ignite', target };
    }
    if (enoughTargets(clustered(SKILL_TUNING.stormRain.spread), SKILL_TUNING.stormRain.minTargets) && ready('wizard-storm-rain')) {
      return { skillId: 'wizard-storm-rain', target };
    }
    if (meteorCluster && ready('wizard-meteor-storm')) {
      return { skillId: 'wizard-meteor-storm', target };
    }
    const nearWizard = enemiesOf(enc, actor).some((e) => dist(actor.pos, e.pos) <= SKILL_TUNING.frostNova.triggerRange);
    if (nearWizard && ready('wizard-frost-nova')) return { skillId: 'wizard-frost-nova', target };
    if (!hasOwnIgnite && ready('wizard-ignite')) return { skillId: 'wizard-ignite', target };
    if (ready('wizard-firebolt')) return { skillId: 'wizard-firebolt', target };
    if (ready('wizard-ignite')) return { skillId: 'wizard-ignite', target };
  }
  if (actor.caster === 'priest') {
    const ally = mendTarget(enc, actor.team);
    if (ally && ready('priest-mend', ally)) return { skillId: 'priest-mend', target: ally };
    const hurtAlly = skillAllies(enc, actor.team).find((a) => a.team === actor.team
      && (hasRemovableDebuff(a, enc.timeMs) || a.hp / a.stats.maxHp < SKILL_TUNING.purifyingLight.hpBelow));
    if (hurtAlly && ready('priest-purifying-light', hurtAlly)) return { skillId: 'priest-purifying-light', target: hurtAlly };
    if (ready('priest-silenctum', target)) return { skillId: 'priest-silenctum', target };
    const novaCount = enemiesOf(enc, actor).filter((e) => inSkillArea('priest-consecrated-nova', target.pos, e.pos)).length;
    if (!ally && enoughTargets(novaCount, SKILL_TUNING.consecratedNova.minTargets) && ready('priest-consecrated-nova')) {
      return { skillId: 'priest-consecrated-nova', target };
    }
  }
  if (actor.bard) {
    if (ready('bard-battle-song')) return { skillId: 'bard-battle-song', target };
    if (ready('bard-hymn-of-focus')) return { skillId: 'bard-hymn-of-focus', target };
    const hasOwnDiscord = (target.bardDiscordBy?.get(actor.id) ?? 0) > enc.timeMs;
    if (!hasOwnDiscord && ready('bard-discord')) return { skillId: 'bard-discord', target };
    const chordCluster = enemiesOf(enc, actor).filter((e) => inSkillArea('bard-resonant-chord', target.pos, e.pos)).length;
    if (enoughTargets(chordCluster, SKILL_TUNING.resonantChord.minTargets) && ready('bard-resonant-chord')) {
      return { skillId: 'bard-resonant-chord', target };
    }
    if (ready('bard-discord')) return { skillId: 'bard-discord', target };
    if (ready(TEMPO_BREAK)) return { skillId: TEMPO_BREAK, target };
  }
  if (actor.merchant) {
    if (ready('merchant-appraise-weakness')) {
      const enemies = enemiesOf(enc, actor).filter((enemy) => canReach('merchant-appraise-weakness', enemy));
      const unmarked = enemies.filter((e) => !e.appraiseMark || enc.timeMs > e.appraiseMark.untilMs);
      const pool = unmarked.length > 0 ? unmarked : enemies;
      const highest = pool.reduce<Combatant | null>((best, e) => (!best || e.hp > best.hp ? e : best), null);
      if (highest) return { skillId: 'merchant-appraise-weakness', target: highest };
    }
    const cleaveCount = enemiesOf(enc, actor).filter((e) => inCone(actor, target, e, SKILL_TUNING.greataxeCleave.rangeTiles, SKILL_TUNING.greataxeCleave.coneDotMin)).length;
    if (enoughTargets(cleaveCount, SKILL_TUNING.greataxeCleave.minTargets) && ready('merchant-greataxe-cleave')) {
      return { skillId: 'merchant-greataxe-cleave', target };
    }
    if (ready('merchant-coin-burst')) return { skillId: 'merchant-coin-burst', target };
    if (ready('merchant-heavy-overhead')) return { skillId: 'merchant-heavy-overhead', target };
    if (ready('merchant-bribe-distract')) return { skillId: 'merchant-bribe-distract', target };
  }
  if (actor.rogue) {
    const foes = enemiesOf(enc, actor);
    const meleeThreat = foes.find((e) => dist(actor.pos, e.pos) <= 2.0 && (e.attack?.targetId === actor.id || actor.hp / actor.stats.maxHp < 0.75));
    if (meleeThreat && ready('rogue-shadow-step') && findDeathsFeintDest(enc, actor, meleeThreat)) {
      return { skillId: 'rogue-shadow-step', target: meleeThreat };
    }
    if (ready('rogue-backstab')) {
      const inReach = foes.filter((e) => withinSkillRange(actor, e, 'rogue-backstab'));
      const pool = inReach.length > 0 ? inReach : [target];
      const lowest = pool.reduce<Combatant>((best, e) => {
        if (e.hp !== best.hp) return e.hp < best.hp ? e : best;
        return dist(actor.pos, e.pos) < dist(actor.pos, best.pos) ? e : best;
      }, pool[0]);
      return { skillId: 'rogue-backstab', target: lowest };
    }
    if (ready('rogue-venom-coating')) return { skillId: 'rogue-venom-coating', target };
    const fanCount = foes.filter((e) => inSkillArea('rogue-fan-of-knives', actor.pos, e.pos)).length;
    if (enoughTargets(fanCount, SKILL_TUNING.fanOfKnives.minTargets) && ready('rogue-fan-of-knives')) {
      return { skillId: 'rogue-fan-of-knives', target };
    }
  }
  if (actor.ninja) {
    const foes = enemiesOf(enc, actor);
    const clonesActive = Boolean(actor.shadowClones && actor.shadowClones.untilMs > enc.timeMs && actor.shadowClones.charges > 0);
    // 1. Summon Shadow Clones before offensive skills when available
    if (!clonesActive && ready(SHADOW_CLONE_TECHNIQUE)) {
      return { skillId: SHADOW_CLONE_TECHNIQUE, target };
    }
    // 2. If an enemy already bears Thunder Seal, detonate with Overload (clusters) or Shadow Discharge (boss/single)
    const sealed = foes.find((e) => e.thunderSeal && e.thunderSeal.untilMs > enc.timeMs);
    if (sealed) {
      const cluster = foes.filter((e) => dist(sealed.pos, e.pos) <= NINJA_REWORK.overloadRadius + 0.05).length;
      if (cluster >= 2 && ready('ninja-ninpou-flame') && withinSkillRange(actor, sealed, 'ninja-ninpou-flame')) {
        return { skillId: 'ninja-ninpou-flame', target: sealed };
      }
      if (ready('ninja-shadow-star') && withinSkillRange(actor, sealed, 'ninja-shadow-star')) {
        return { skillId: 'ninja-shadow-star', target: sealed };
      }
      if (ready('ninja-ninpou-flame') && withinSkillRange(actor, sealed, 'ninja-ninpou-flame')) {
        return { skillId: 'ninja-ninpou-flame', target: sealed };
      }
    }
    // 3. Cast Thunder Seal before Ninpou Flame or Shadow Star when practical
    if (!sealed && ready(THUNDER_SEAL)) {
      const sealPool = foes.filter((e) => withinSkillRange(actor, e, THUNDER_SEAL));
      if (sealPool.length > 0) {
        const sealTarget = sealPool.reduce<Combatant>((best, e) => {
          if (e.boss && !best.boss) return e;
          if (!e.boss && best.boss) return best;
          const ec = foes.filter((o) => dist(e.pos, o.pos) <= NINJA_REWORK.overloadRadius + 0.05).length;
          const bc = foes.filter((o) => dist(best.pos, o.pos) <= NINJA_REWORK.overloadRadius + 0.05).length;
          return ec > bc ? e : best;
        }, sealPool[0]);
        return { skillId: THUNDER_SEAL, target: sealTarget };
      }
    }
    // 4. Never stall waiting for combos: fire ready offensive skills immediately
    if (ready('ninja-shadow-star')) {
      const inReach = foes.filter((e) => withinSkillRange(actor, e, 'ninja-shadow-star'));
      const pool = inReach.length > 0 ? inReach : [target];
      const lowest = pool.reduce<Combatant>((best, e) => (e.hp < best.hp ? e : best), pool[0]);
      return { skillId: 'ninja-shadow-star', target: lowest };
    }
    if (ready('ninja-ninpou-flame') && withinSkillRange(actor, target, 'ninja-ninpou-flame')) {
      return { skillId: 'ninja-ninpou-flame', target };
    }
    if (ready('ninja-shuriken-fan')) return { skillId: 'ninja-shuriken-fan', target };
    if (dist(actor.pos, target.pos) <= SKILL_TUNING.caltrops.triggerRange && ready('ninja-caltrops')) {
      return { skillId: 'ninja-caltrops', target };
    }
  }
  if (actor.brawler) {
    const foes = enemiesOf(enc, actor);
    const momentum = brawlerMomentumCount(actor, enc.timeMs);
    const threatened = foes.some((e) => e.attack?.targetId === actor.id || dist(actor.pos, e.pos) <= 2.2);
    if (actor.hp / actor.stats.maxHp < BRAWLER_REWORK.ironReversalHpBelow && threatened && ready(IRON_REVERSAL)) {
      return { skillId: IRON_REVERSAL, target };
    }
    if (momentum >= BRAWLER_REWORK.meteorMinStacks && ready(METEOR_KNUCKLE) && withinSkillRange(actor, target, METEOR_KNUCKLE)) {
      return { skillId: METEOR_KNUCKLE, target };
    }
    if (ready(COMET_DRIVE) && dist(actor.pos, target.pos) <= BRAWLER_REWORK.cometMaxDashTiles + 0.25) {
      return { skillId: COMET_DRIVE, target };
    }
    const inRadius = foes.filter((e) => inSkillArea('brawler-spinning-kick', actor.pos, e.pos)).length;
    if (enoughTargets(inRadius, 2) && ready('brawler-spinning-kick')) return { skillId: 'brawler-spinning-kick', target };
    if (ready('brawler-flurry-of-blows')) return { skillId: 'brawler-flurry-of-blows', target };
    if (ready('brawler-concussive-blow')) return { skillId: 'brawler-concussive-blow', target };
  }
  if (actor.crusader) {
    const foes = enemiesOf(enc, actor);
    const allies = skillAllies(enc, actor.team).filter((a) => a.team === actor.team && a.id !== actor.id);
    const inRadius = foes.filter((e) => inSkillArea('crusader-enrage-call', actor.pos, e.pos)).length;
    if ((inRadius >= 2 || foes.some((e) => e.attack && e.attack.targetId !== actor.id)) && ready('crusader-enrage-call')) {
      return { skillId: 'crusader-enrage-call', target };
    }
    const lowAlly = allies.find((a) => a.hp / a.stats.maxHp < SKILL_TUNING.divineIntervention.hpBelow);
    if (lowAlly && ready('crusader-divine-intervention', lowAlly)) {
      return { skillId: 'crusader-divine-intervention', target: lowAlly };
    }
    const allyNear = allies.some((a) => dist(actor.pos, a.pos) <= CRUSADER_REWORK.covenantRadius + 0.05);
    if (allyNear && (!actor.guardiansCovenant || actor.guardiansCovenant.untilMs <= enc.timeMs) && ready(GUARDIANS_COVENANT)) {
      return { skillId: GUARDIANS_COVENANT, target: actor };
    }
    const hasBastion = Boolean(enc.sanctifiedBastions?.some((z) => z.sourceId === actor.id && z.untilMs > enc.timeMs));
    const bastionTargets = foes.filter((e) => dist(actor.pos, e.pos) <= CRUSADER_REWORK.bastionRadius + 0.05).length;
    if (!hasBastion && bastionTargets >= 1 && ready(SANCTIFIED_BASTION)) {
      return { skillId: SANCTIFIED_BASTION, target };
    }
    const reprisalTargets = foes.filter((e) => dist(actor.pos, e.pos) <= CRUSADER_REWORK.reprisalRadius + 0.05).length;
    if (reprisalTargets >= 1 && ready(AEGIS_REPRISAL)) {
      return { skillId: AEGIS_REPRISAL, target };
    }
    if (ready('crusader-judgement-smite')) return { skillId: 'crusader-judgement-smite', target };
  }
  if (actor.archer) {
    const enemies = enemiesOf(enc, actor);
    const isOwnedMark = (e: Combatant) => Boolean(e.archerMark && e.archerMark.untilMs > enc.timeMs
      && (!e.archerMark.sourceId || e.archerMark.sourceId === actor.id));
    if (ready('archer-marked-prey') && !isOwnedMark(target)) {
      return { skillId: 'archer-marked-prey', target };
    }
    if (ready(HORIZON_PIERCER)) {
      const end = archerPierceEnd(actor, target);
      const aligned = enemies.filter((e) => segmentDistance(e.pos, actor.pos, end) <= ARCHER_REWORK.horizonHalfWidth);
      if (aligned.length >= 2) {
        return { skillId: HORIZON_PIERCER, target };
      }
    }
    if (ready(SKYFALL_ARROWSTORM)) {
      // Predator's Focus: prioritize a Marked Prey target if it sits inside a cluster (>=2 enemies within 2.5t)
      const markedCluster = enemies.find((m) =>
        isOwnedMark(m)
        && dist(actor.pos, m.pos) <= ARCHER_REWORK.arrowstormRange
        && enemies.filter((e) => dist(m.pos, e.pos) <= ARCHER_REWORK.arrowstormRadius + 0.05).length >= 2,
      );
      if (markedCluster) return { skillId: SKYFALL_ARROWSTORM, target: markedCluster };
      const clustered = enemies.filter((e) => dist(target.pos, e.pos) <= ARCHER_REWORK.arrowstormRadius + 0.05);
      if (dist(actor.pos, target.pos) <= ARCHER_REWORK.arrowstormRange && enoughTargets(clustered.length, 2)) {
        return { skillId: SKYFALL_ARROWSTORM, target };
      }
    }
    if (ready(PREDATORS_TETHER) && isOwnedMark(target) && dist(actor.pos, target.pos) <= ARCHER_REWORK.tetherRange) {
      return { skillId: PREDATORS_TETHER, target };
    }
    if (ready(HORIZON_PIERCER)) {
      return { skillId: HORIZON_PIERCER, target };
    }
    if (ready(PREDATORS_TETHER) && dist(actor.pos, target.pos) <= ARCHER_REWORK.tetherRange) {
      return { skillId: PREDATORS_TETHER, target };
    }
  }
  if (actor.gunner) {
    const deadeyePool = enemiesOf(enc, actor).filter((e) => withinSkillRange(actor, e, DEADEYE_CANNON));
    const deadeyeBoss = deadeyePool.find((e) => e.boss);
    if (deadeyeBoss && ready(DEADEYE_CANNON, deadeyeBoss)) {
      return { skillId: DEADEYE_CANNON, target: deadeyeBoss };
    }
    if ((!actor.triggerRush || actor.triggerRush.untilMs <= enc.timeMs) && ready(TRIGGER_RUSH)) {
      return { skillId: TRIGGER_RUSH, target: actor };
    }
    if (ready(DEADEYE_CANNON)) {
      const pool = deadeyePool.length > 0 ? deadeyePool : [target];
      const apTarget = pool.reduce<Combatant>((best, e) => {
        const rank = (x: Combatant) => (x.boss === 'mvp' ? 3 : x.boss === 'mini' ? 2 : 1);
        if (rank(e) !== rank(best)) return rank(e) > rank(best) ? e : best;
        return e.stats.maxHp > best.stats.maxHp ? e : best;
      }, pool[0]);
      return { skillId: DEADEYE_CANNON, target: apTarget };
    }
    if (dist(actor.pos, target.pos) <= SKILL_TUNING.backstepShot.triggerRange && ready('gunner-backstep-shot')) {
      return { skillId: 'gunner-backstep-shot', target };
    }
    const nearCount = enemiesOf(enc, actor).filter((e) => inSkillArea('gunner-buckshot-blast', actor.pos, e.pos)).length;
    if (enoughTargets(nearCount, 2) && ready('gunner-buckshot-blast')) return { skillId: 'gunner-buckshot-blast', target };
    if (ready('gunner-incendiary-round')) return { skillId: 'gunner-incendiary-round', target };
  }
  if (actor.reaper) {
    const inEclipseCount = enemiesOf(enc, actor).filter((e) => inSkillArea('reaper-crimson-eclipse', actor.pos, e.pos)).length;
    if (enoughTargets(inEclipseCount, SKILL_TUNING.crimsonEclipse.minTargets) && ready('reaper-crimson-eclipse') && canAutoCastHpSkill(actor, 'reaper-crimson-eclipse')) {
      return { skillId: 'reaper-crimson-eclipse', target };
    }
    const reach = actor.stats.range + SKILL_TUNING.bloodHarvest.reachBonus;
    const inReach = enemiesOf(enc, actor).filter((e) => dist(actor.pos, e.pos) <= reach).length;
    if (enoughTargets(inReach, SKILL_TUNING.bloodHarvest.minTargets) && ready('reaper-blood-harvest') && canAutoCastHpSkill(actor, 'reaper-blood-harvest')) {
      return { skillId: 'reaper-blood-harvest', target };
    }
    if (ready('reaper-executioners-mark') && canAutoCastHpSkill(actor, 'reaper-executioners-mark')) {
      return { skillId: 'reaper-executioners-mark', target };
    }
  }
  if (actor.dragoon) {
    if (skillReady(actor, spirit)) return { skillId: spirit, target };
    if (fangTarget) return { skillId: fang, target: fangTarget };
    const sweepCount = enemiesOf(enc, actor).filter((e) => inSkillArea('dragoon-dragonrend-sweep', actor.pos, e.pos)).length;
    if (enoughTargets(sweepCount, SKILL_TUNING.dragonrendSweep.minTargets) && ready('dragoon-dragonrend-sweep')) {
      return { skillId: 'dragoon-dragonrend-sweep', target };
    }
    const skewerCount = enemiesOf(enc, actor).filter((e) => inBeam(actor, target, e, SKILL_TUNING.piercingSkewer.lineReachTiles, SKILL_TUNING.piercingSkewer.halfWidth)).length;
    if (skewerCount >= 1 && ready('dragoon-piercing-skewer')) {
      return { skillId: 'dragoon-piercing-skewer', target };
    }
    if (ready('dragoon-skyward-leap')) {
      return { skillId: 'dragoon-skyward-leap', target };
    }
  }
  if (actor.samurai) {
    const ownerMarkUntil = target.deathMarks?.get(actor.id) ?? (target.deathMark?.sourceId === actor.id ? target.deathMark.untilMs : 0);
    if (ready('samurai-death-mark') && ownerMarkUntil <= enc.timeMs) {
      return { skillId: 'samurai-death-mark', target };
    }
    const hasStillwater = Boolean(actor.stillwaterDraw && actor.stillwaterDraw.untilMs > enc.timeMs);
    const iaidoState = actor.skillStates?.find((s) => s.skillId === 'samurai-crimson-iaido');
    if (!hasStillwater && ready(STILLWATER_DRAW) && iaidoState && iaidoState.remainingMs <= SAMURAI_REWORK.stillwaterDurationMs) {
      return { skillId: STILLWATER_DRAW, target: actor };
    }
    if (ready('samurai-crimson-iaido') && lineClear(enc.room, actor.pos, target.pos)) {
      return { skillId: 'samurai-crimson-iaido', target };
    }
    if (ready('samurai-scarlet-crescent') && lineClear(enc.room, actor.pos, target.pos)) {
      return { skillId: 'samurai-scarlet-crescent', target };
    }
    const slashCount = enemiesOf(enc, actor).filter((e) => inSkillArea('samurai-triple-slash', actor.pos, e.pos)).length;
    if (enoughTargets(slashCount, SKILL_TUNING.tripleSlash.minTargets) && ready('samurai-triple-slash')) {
      return { skillId: 'samurai-triple-slash', target };
    }
  }
  if (actor.fencer) {
    if (ready('fencer-en-garde') && !(actor.enGarde && actor.enGarde.untilMs > enc.timeMs)) {
      return { skillId: 'fencer-en-garde', target };
    }
    if (!outsideBasic && ready('fencer-feinting-step') && planFeint(enc, actor, target)) {
      return { skillId: 'fencer-feinting-step', target };
    }
    if (ready('fencer-piercing-lunge') && lineClear(enc.room, actor.pos, target.pos)) {
      return { skillId: 'fencer-piercing-lunge', target };
    }
  }
  if (actor.alchemist) {
    if (skillReady(actor, 'alchemist-tonic-toss')) {
      const injured = supportAllies(enc, actor)
        .filter((h) => h.hp / h.stats.maxHp < SKILL_TUNING.tonicToss.allyHpBelow && canReach('alchemist-tonic-toss', h))
        .sort((a, b) => a.hp / a.stats.maxHp - b.hp / b.stats.maxHp)[0];
      if (injured) return { skillId: 'alchemist-tonic-toss', target: injured };
    }
    if (ready(elixir, actor)) return { skillId: elixir, target: actor };
    if (reactionTarget && activePoisons(reactionTarget, enc.timeMs).length > 0) return { skillId: catalytic, target: reactionTarget };
    if (ready('alchemist-miasma-pool')) {
      return { skillId: 'alchemist-miasma-pool', target };
    }
    if (reactionTarget) return { skillId: catalytic, target: reactionTarget };
    if (ready('alchemist-volatile-flask')) {
      return { skillId: 'alchemist-volatile-flask', target };
    }
  }
  return { skillId: null, target };
}

/** Blink the Rogue to an open cell behind `target` (falling back to current cell if blocked). */
function blinkBehindTarget(enc: Encounter, actor: Combatant, target: Combatant): void {
  const dx = target.pos.gx - actor.pos.gx;
  const dy = target.pos.gy - actor.pos.gy;
  const d = Math.hypot(dx, dy);
  const ux = d > 1e-9 ? dx / d : 1;
  const uy = d > 1e-9 ? dy / d : 0;
  const rear = { gx: target.pos.gx + ux * 0.9, gy: target.pos.gy + uy * 0.9 };
  const c = cellOf(rear);
  if (enc.room.walls.length === 0 || isFloor(enc.room, c)) {
    actor.pos = rear;
    faceToward(enc, actor, target.pos);
  }
}

function applyGrimBonus(_enc: Encounter, _actor: Combatant, _attackId: number, _target: Combatant): number {
  return 0;
}

function postSkillRecoveryMultiplier(stats: CombatStats): number {
  return 1 - (stats.afterSkillDelayReductionPct ?? 0) / 100;
}

function ultimateHooks(enc: Encounter): UltimateHooks {
  return {
    hit: (cast, source, target, damage, projectile, extra) => {
      return applyHit(enc, source.id, cast.id, target, {
        damage, critChancePct: source.stats.critChancePct, critDamagePct: source.stats.critDamagePct,
        ultimateProcs: cast.procs, shot: cast.skillId !== DEATH_CAROUSEL, projectile,
        ...(cast.adaptiveMagic !== undefined ? { magicOverride: cast.adaptiveMagic } : {}),
        ...extra,
      }, undefined, cast.skillId);
    },
    clearShot: (from, to) => lineClear(enc.room, from, to),
    stun: (actor, duration, skillId) => applyStun(enc, actor, duration, skillId),
    chance: (pct) => rollCombatChance(enc, pct),
    stand: (actor, at) => canStand(enc.room, at, actor.anim.footprintTiles),
    blink: (actor, target) => blinkBehindTarget(enc, actor, target),
    endPose: (actor, id) => {
      if (actor.ultimatePoseId !== id) return;
      actor.ultimatePoseId = undefined;
      if (actor.attack?.id === id) {
        actor.attack = null;
        actor.cooldownMs = actor.stats.recoveryMs / attackTimeScale(actor.stats) / petalWoundFactor(actor, enc.timeMs);
        actor.cooldownMs *= postSkillRecoveryMultiplier(actor.stats);
        if (living(actor)) setState(actor, 'idle');
      }
    },
    bloodDominion: (source, center, tickDamage) => {
      const kept = (enc.bloodDominions ?? []).filter((f) => f.source !== source.id);
      kept.push({
        id: enc.nextEffectId++,
        source: source.id,
        center: { ...center },
        radius: REAPING.radius,
        nextTickMs: enc.timeMs + BLOOD_DOMINION.intervalMs,
        ticksLeft: BLOOD_DOMINION.ticks,
        tickDamage,
      });
      enc.bloodDominions = kept;
      enc.events.push({
        t: enc.timeMs,
        type: 'blood-dominion',
        source: source.id,
        at: { ...center },
        radius: REAPING.radius,
        durationMs: BLOOD_DOMINION.durationMs,
      });
    },
    eternalSanctuary: (source, center) => {
      const rule = SKILL_COMBAT_BY_ID[SAGE.ward];
      const baseWard = (rule.damage.base + rule.damage.matkMul * sageMatk(source)) * (source.skillPower[SAGE.ward] ?? 1);
      const amount = Math.max(1, Math.round(baseWard * 0.4));
      const radius = 3;
      const durationMs = 4000;
      for (const ally of enc.actors) {
        if (ally.team !== source.team || !living(ally)) continue;
        if (dist(ally.pos, center) > radius + bodyRadius(ally) + 1e-6) continue;
        grantShield(enc, source.id, ally, 'aegis-sage-eternal-sanctuary', amount, durationMs);
      }
      enc.events.push({
        t: enc.timeMs, type: 'eternal-sanctuary', source: source.id,
        at: { ...center }, radius, durationMs,
      });
    },
    grandCatalyticReaction: (source, touchedIds, baseDamage) => {
      const candidates = touchedIds
        .map((id) => enc.actors.find((a) => a.id === id && a.team !== source.team && living(a)))
        .filter((a): a is Combatant => Boolean(a))
        .slice(0, GRAND_CATALYTIC_REACTION.maxTargets);
      if (candidates.length === 0) return;
      const castId = enc.nextEffectId++;
      const hitTargets = new Set<string>();
      const dmg = Math.max(1, Math.round(baseDamage * GRAND_CATALYTIC_REACTION.damagePct));
      const dueMs = enc.timeMs + GRAND_CATALYTIC_REACTION.delayMs;
      for (const foe of candidates) {
        (enc.pendingGrandReactions ??= []).push({
          source: source.id, castId, targetId: foe.id, dueMs, damage: dmg, hitTargets,
        });
        enc.events.push({
          t: enc.timeMs, type: 'grand-reaction-mark', source: source.id, target: foe.id,
          at: { ...foe.pos }, durationMs: GRAND_CATALYTIC_REACTION.delayMs,
        });
      }
    },
    celestialArrowfall: (source, origin, aim, baseDamage) => {
      const dmg = Math.max(1, Math.round(baseDamage * CELESTIAL_ARROWFALL.baseCoefPct));
      (enc.celestialArrowfalls ??= []).push({
        source: source.id,
        origin: { ...origin },
        aim: { ...aim },
        nextTickMs: enc.timeMs + CELESTIAL_ARROWFALL.intervalMs,
        ticksLeft: CELESTIAL_ARROWFALL.ticks,
        damage: dmg,
      });
      enc.events.push({
        t: enc.timeMs, type: 'celestial-arrowfall', source: source.id,
        origin: { ...origin }, aim: { ...aim }, durationMs: CELESTIAL_ARROWFALL.durationMs,
      });
    },
    eternalSymphony: (source, center) => {
      const kept = (enc.eternalSymphonies ?? []).filter((f) => f.team !== source.team);
      kept.push({
        source: source.id,
        team: source.team,
        center: { ...center },
        radius: ETERNAL_SYMPHONY.radius,
        untilMs: enc.timeMs + ETERNAL_SYMPHONY.durationMs,
      });
      enc.eternalSymphonies = kept;
      enc.events.push({
        t: enc.timeMs, type: 'eternal-symphony', source: source.id,
        at: { ...center }, radius: ETERNAL_SYMPHONY.radius, durationMs: ETERNAL_SYMPHONY.durationMs,
      });
    },
    titansFinalImpact: (source, center, baseDamage) => {
      const dmg = Math.max(1, Math.round(baseDamage * TITANS_FINAL_IMPACT.damagePct));
      enc.events.push({
        t: enc.timeMs, type: 'titans-final-impact', source: source.id,
        at: { ...center }, radius: TITANS_FINAL_IMPACT.radius,
      });
      for (const foe of enemiesOf(enc, source)) {
        if (dist(foe.pos, center) > TITANS_FINAL_IMPACT.radius + bodyRadius(foe) + 1e-6) continue;
        const res = applyHit(
          enc, source.id, enc.nextAttackId++, foe,
          { ...source.stats, damage: dmg, critChancePct: 0, guaranteedHit: true },
          undefined, 'brawler-titans-final-impact', true, false, false,
        );
        if (res && !res.immune && living(foe)) {
          const slowPct = foe.boss ? Math.min(TITANS_FINAL_IMPACT.slowPct, SKILL_TUNING.frostNova.bossSlowPct) : TITANS_FINAL_IMPACT.slowPct;
          if (!(foe.enchantFrost && foe.enchantFrost.untilMs > enc.timeMs && foe.enchantFrost.slowPct > slowPct)) {
            foe.enchantFrost = { slowPct, untilMs: enc.timeMs + TITANS_FINAL_IMPACT.slowMs };
          }
        }
      }
      gainBrawlerMomentum(source, enc.timeMs, TITANS_FINAL_IMPACT.restoreStacks);
    },
    divineBastion: (source) => {
      const untilMs = enc.timeMs + DIVINE_BASTION.durationMs;
      const kept = (enc.divineBastions ?? []).filter((a) => a.team !== source.team);
      kept.push({ source: source.id, team: source.team, radius: DIVINE_BASTION.radius, untilMs });
      enc.divineBastions = kept;
      const shieldAmt = Math.max(1, Math.round(source.stats.maxHp * DIVINE_BASTION.selfShieldMaxHpPct));
      grantShield(enc, source.id, source, 'crusader-divine-bastion', shieldAmt, DIVINE_BASTION.durationMs);
      enc.events.push({
        t: enc.timeMs, type: 'divine-bastion', source: source.id,
        at: { ...source.pos }, radius: DIVINE_BASTION.radius, durationMs: DIVINE_BASTION.durationMs,
      });
    },
    borealCollapse: (source, center, baseDamage) => {
      const dmg = Math.max(1, Math.round(baseDamage * BOREAL_COLLAPSE.damagePct));
      (enc.pendingBorealCollapses ??= []).push({
        source: source.id,
        center: { ...center },
        dueMs: enc.timeMs + BOREAL_COLLAPSE.delayMs,
        damage: dmg,
      });
    },
    sovereignDragonfall: (source, origin, aim, baseDamage) => {
      const dmg = Math.max(1, Math.round(baseDamage * SOVEREIGN_DRAGONFALL.damagePct));
      const center = { gx: origin.gx + aim.gx * 2, gy: origin.gy + aim.gy * 2 };
      source.sovereignDragonfallDrUntilMs = Math.max(source.sovereignDragonfallDrUntilMs ?? 0, enc.timeMs + SOVEREIGN_DRAGONFALL.drMs);
      (enc.pendingDragonfalls ??= []).push({
        source: source.id,
        center,
        dueMs: enc.timeMs + SOVEREIGN_DRAGONFALL.delayMs,
        damage: dmg,
      });
    },
    primordialForest: (source, center, baseDamage) => {
      const radius = BRIAR_MAELSTROM.radius;
      const tickDamage = Math.max(1, Math.round(baseDamage * PRIMORDIAL_FOREST.baseCoefPct));
      const kept = (enc.primordialForests ?? []).filter((z) => z.source !== source.id);
      kept.push({
        source: source.id,
        team: source.team,
        center: { ...center },
        radius,
        nextTickMs: enc.timeMs + PRIMORDIAL_FOREST.intervalMs,
        untilMs: enc.timeMs + PRIMORDIAL_FOREST.durationMs,
        ticksLeft: PRIMORDIAL_FOREST.ticks,
        tickDamage,
      });
      enc.primordialForests = kept;
      enc.events.push({
        t: enc.timeMs, type: 'primordial-forest', source: source.id,
        at: { ...center }, radius, durationMs: PRIMORDIAL_FOREST.durationMs,
      });
    },
    thousandfoldExecution: (source, targetId, baseDamage) => {
      const dmg = Math.max(1, Math.round(baseDamage * THOUSANDFOLD_EXECUTION.baseCoefPct));
      for (let i = 1; i <= THOUSANDFOLD_EXECUTION.hits; i++) {
        (enc.pendingStarpointThrusts ??= []).push({
          source: source.id,
          targetId,
          dueMs: enc.timeMs + i * THOUSANDFOLD_EXECUTION.intervalMs,
          damage: dmg,
        });
      }
    },
    astralConvergence: (source, center, baseDamage) => {
      if (source.equippedWeaponId !== ASTRAL_CONVERGENCE.weaponId) return;
      const dmg = Math.max(1, Math.round(baseDamage * ASTRAL_CONVERGENCE.baseCoefPct));
      for (let i = 0; i < ASTRAL_CONVERGENCE.elements.length; i++) {
        (enc.pendingAstralDetonations ??= []).push({
          source: source.id,
          center: { ...center },
          radius: WRATH.radius,
          dueMs: enc.timeMs + (i + 1) * ASTRAL_CONVERGENCE.intervalMs,
          damage: dmg,
          element: ASTRAL_CONVERGENCE.elements[i],
        });
      }
    },
    sovereignsJudgment: (source, baseDamage) => {
      if (source.equippedWeaponId !== SOVEREIGNS_JUDGMENT.weaponId) return;
      const shieldAmt = Math.max(1, Math.round(source.stats.maxHp * SOVEREIGNS_JUDGMENT.shieldMaxHpPct));
      const shieldUntil = enc.timeMs + SOVEREIGNS_JUDGMENT.shieldMs;
      if (!source.shield || source.shield.untilMs <= enc.timeMs || shieldAmt >= source.shield.amount) {
        source.shield = { amount: shieldAmt, untilMs: shieldUntil, skillId: 'warden-sovereigns-judgment' };
      }
      const defBonus = Math.min((source.stats.def ?? 0) * WARDEN_REWORK.trinityFinalDefMul, source.stats.damage * WARDEN_REWORK.trinityFinalDefCapAtkMul);
      const dmg = Math.max(1, Math.round(baseDamage * SOVEREIGNS_JUDGMENT.baseCoefPct + defBonus * SOVEREIGNS_JUDGMENT.baseCoefPct));
      enc.events.push({ t: enc.timeMs, type: 'sovereigns-judgment', source: source.id, at: { ...source.pos }, radius: SOVEREIGNS_JUDGMENT.radius });
      for (const e of enemiesOf(enc, source)) {
        if (dist(e.pos, source.pos) <= SOVEREIGNS_JUDGMENT.radius + bodyRadius(e) + 1e-6) {
          applyHit(
            enc, source.id, enc.nextAttackId++, e,
            { ...source.stats, damage: dmg },
            undefined, 'warden-sovereigns-judgment', true, false, false,
          );
        }
      }
    },
    nightshadeMassacre: (source, targetIds, baseDamage) => {
      if (source.equippedWeaponId !== NIGHTSHADE_MASSACRE.weaponId) return;
      const pool = targetIds.filter((id) => {
        const a = enc.actors.find((x) => x.id === id);
        return a && living(a) && a.team !== source.team;
      });
      if (pool.length === 0) return;
      const counts = new Map<string, number>();
      const dmg = Math.max(1, Math.round(baseDamage * NIGHTSHADE_MASSACRE.baseCoefPct));
      let cursor = 0;
      for (let i = 1; i <= NIGHTSHADE_MASSACRE.slashes; i++) {
        const avail = pool.filter((id) => (counts.get(id) ?? 0) < NIGHTSHADE_MASSACRE.maxPerTarget);
        if (avail.length === 0) break;
        const tid = avail[cursor % avail.length];
        cursor++;
        counts.set(tid, (counts.get(tid) ?? 0) + 1);
        (enc.pendingNightshadeSlashes ??= []).push({
          source: source.id,
          targetId: tid,
          dueMs: enc.timeMs + i * NIGHTSHADE_MASSACRE.intervalMs,
          damage: dmg,
        });
      }
    },
    seraphicSanctuary: (source, center) => {
      if (source.equippedWeaponId !== SERAPHIC_SANCTUARY.weaponId) return;
      const list = (enc.seraphicZones ??= []).filter((z) => z.source !== source.id);
      list.push({
        source: source.id,
        center: { ...center },
        radius: SERAPHIC_SANCTUARY.radius,
        nextTickMs: enc.timeMs + SERAPHIC_SANCTUARY.intervalMs,
        untilMs: enc.timeMs + SERAPHIC_SANCTUARY.durationMs,
      });
      enc.seraphicZones = list;
      enc.events.push({ t: enc.timeMs, type: 'seraphic-sanctuary', source: source.id, at: { ...center }, radius: SERAPHIC_SANCTUARY.radius, durationMs: SERAPHIC_SANCTUARY.durationMs });
    },
    eclipseShurikenStorm: (source, center, baseDamage) => {
      if (source.equippedWeaponId !== ECLIPSE_SHURIKEN_STORM.weaponId) return;
      const magic = (source.stats.magicAttack ?? 0) > source.stats.damage;
      const dmg = Math.max(1, Math.round(baseDamage * ECLIPSE_SHURIKEN_STORM.baseCoefPct));
      for (let i = 1; i <= ECLIPSE_SHURIKEN_STORM.afterimages; i++) {
        (enc.pendingEclipseShurikens ??= []).push({
          source: source.id,
          center: { ...center },
          dueMs: enc.timeMs + i * ECLIPSE_SHURIKEN_STORM.intervalMs,
          damage: dmg,
          magic,
        });
      }
    },
    covenantOfTheAbyss: (source, center, baseDamage) => {
      if (source.equippedWeaponId !== COVENANT_OF_THE_ABYSS.weaponId) return;
      const list = (enc.covenantZones ??= []).filter((z) => z.source !== source.id);
      const radius = ABYSSAL.radius;
      list.push({
        source: source.id,
        center: { ...center },
        radius,
        nextTickMs: enc.timeMs + COVENANT_OF_THE_ABYSS.intervalMs,
        untilMs: enc.timeMs + COVENANT_OF_THE_ABYSS.durationMs,
        tickDamage: Math.max(1, Math.round(baseDamage * COVENANT_OF_THE_ABYSS.tickCoefPct)),
      });
      enc.covenantZones = list;
      enc.events.push({ t: enc.timeMs, type: 'covenant-of-the-abyss', source: source.id, at: { ...center }, radius, durationMs: COVENANT_OF_THE_ABYSS.durationMs });
    },
    bullionCataclysm: (source, center, baseDamage) => {
      if (source.equippedWeaponId !== BULLION_CATACLYSM.weaponId) return;
      source.bullionCritDmgUntilMs = Math.max(source.bullionCritDmgUntilMs ?? 0, enc.timeMs + BULLION_CATACLYSM.buffMs);
      (enc.pendingBullionCataclysm ??= []).push({
        source: source.id,
        center: { ...center },
        dueMs: enc.timeMs + BULLION_CATACLYSM.delayMs,
        damage: Math.max(1, Math.round(baseDamage * BULLION_CATACLYSM.baseCoefPct)),
      });
    },
    sovereignArtillery: (source, center, baseDamage) => {
      if (source.equippedWeaponId !== SOVEREIGN_ARTILLERY.weaponId) return;
      const dmg = Math.max(1, Math.round(baseDamage * SOVEREIGN_ARTILLERY.baseCoefPct));
      for (let i = 1; i <= SOVEREIGN_ARTILLERY.rounds; i++) {
        (enc.pendingSovereignArtillery ??= []).push({
          source: source.id,
          center: { ...center },
          dueMs: enc.timeMs + i * SOVEREIGN_ARTILLERY.intervalMs,
          damage: dmg,
          restoreAmmo: i === SOVEREIGN_ARTILLERY.rounds,
        });
      }
    },
  };
}

function startUltimate(enc: Encounter, actor: Combatant, target: Combatant, id: UltimateId, center: GridPoint) {
  refreshUltimate(enc, actor, id, ultimateHooks(enc));
  const cast = makeUltimate(enc, actor, target, id, center);
  (enc.ultimates ??= []).push(cast);
  const castMs = skillBaseCastMs(id, cast.level) > 0 ? cast.releaseAt - cast.started : undefined;
  const symphony = id === 'bard-grand-symphony' ? BARD_SKILL_CLIPS['battle-song'] : undefined;
  const fixedClip = symphony;
  const timing = fixedClip
    ? { impactMs: impactTimeMs(fixedClip), lengthMs: clipLengthMs(fixedClip), timeScale: 1, windupScale: 1, impactClipMs: impactTimeMs(fixedClip), castMs: 0 }
    : attackTiming(actor, id === CATASTROPHIC_REACTION ? ALCHEMIST_SKILL_CLIPS['volatile-flask'] : undefined, castMs);
  actor.attack = {
    ...timing, id: cast.id, targetId: target.id, elapsedMs: 0, hitApplied: true, skillId: id, skillClip: null,
    ...(symphony ? { bardSkillClip: 'battle-song' as const } : {}),
    ...(id === CATASTROPHIC_REACTION ? { alchemistSkillClip: 'volatile-flask' as const } : {}),
  };
  actor.ultimatePoseId = cast.id;
  actor.lastAttackActivationMs = enc.timeMs;
  faceToward(enc, actor, id === HEAVENS_WRATH || actor === target ? center : target.pos);
  if (id === DEATH_CAROUSEL) actor.attack.carouselFacing = actor.facing;
  setState(actor, 'attack');
  startCooldown(enc, actor, id);
  if (id === HEAVEN_SHATTERING_FIST && brawlerMomentumCount(actor, enc.timeMs) >= BRAWLER_REWORK.maxMomentum) {
    cast.empoweredHeavenFist = true;
    actor.brawlerMomentum = null;
    refundBrawlerMomentumMp(actor, BRAWLER_REWORK.maxMomentum);
  }
  enc.events.push({ t: enc.timeMs, type: 'skill-cast', actor: actor.id, skillId: id, target: target.id });
  if (target.team !== actor.team && SKILL_BY_ID[id].category === 'single') reactToEnemyAttack(enc, actor, target, cast.damage);
  announceUltimate(enc, cast, actor, target);
}

function tryUltimate(enc: Encounter, actor: Combatant, focus: Combatant): boolean {
  if (actor.cooldownMs > 0 || enc.winner || enc.waveClearedAt !== null) return false;
  for (const entry of actor.skillStates ?? []) {
    const id = entry.skillId;
    if (!isUltimate(id) || !skillReady(actor, id)) continue;
    const requested = (leaderControl(enc, actor) || enc.skillMode === 'manual' && actor.team === 'hero')
      && queuedSkill(enc, actor, id);
    if (!requested && (!automaticSkill(enc, actor, id) || !canAutoCastHpSkill(actor, id))) continue;
    const aim = ultimateTarget(enc, actor, focus, id);
    if (!aim || ((id === GALE_PRISM_BARRAGE || id === CATASTROPHIC_REACTION) && !lineClear(enc.room, actor.pos, aim.target.pos))) continue;
    if (requested) consumeQueuedSkill(enc, actor, id);
    startUltimate(enc, actor, aim.target, id, aim.center);
    return true;
  }
  return false;
}

/** Start an attack (basic or skill) at a target, with its own clip when it has one. */
function startAttack(
  enc: Encounter, actor: Combatant, target: Combatant, skillId: string | null,
  serpentCast?: AttackInProgress['serpentCast'],
  kharokCast?: AttackInProgress['kharokCast'],
  fieldAim?: GridPoint,
): void {
  if ((actor.newSkillStatus?.silenceUntil ?? 0) > enc.timeMs && castingSpell(actor, skillId)) return;
  if (skillId === 'dragoon-dragons-spirit') {
    const effect = skillStatusEffect(skillId);
    const untilMs = enc.timeMs + effect.durationMs;
    actor.dragonsSpiritUntilMs = untilMs;
    const shieldAmount = Math.round(actor.stats.maxHp * (effect.modifiers.shieldMaxHpPct ?? 10) / 100);
    grantShield(enc, actor.id, actor, skillId, shieldAmount, effect.durationMs);
    const song = actor.songBuff;
    if (song?.tailwind && !song.tailwind.extended && song.untilMs > enc.timeMs) {
      song.untilMs += effect.modifiers.tailwindExtraMs;
      song.tailwind.extended = true;
    }
    startCooldown(enc, actor, skillId);
    enc.events.push({ t: enc.timeMs, type: 'skill-cast', actor: actor.id, skillId, target: actor.id });
    enc.events.push({ t: enc.timeMs, type: 'dragons-spirit', actor: actor.id, untilMs });
    return;
  }
  if (skillId === SAGE.enlightenment) {
    const status = skillStatusEffect(skillId);
    startCooldown(enc, actor, skillId);
    actor.enlightenment = {
      untilMs: enc.timeMs + status.durationMs,
      matkPct: sagePower(actor, skillId),
      manaPct: Math.min(status.modifiers.maxManaCostPct, status.modifiers.manaCostPct * actor.skillPower[skillId]),
    };
    enc.events.push({ t: enc.timeMs, type: 'skill-cast', actor: actor.id, target: actor.id, skillId });
    return;
  }
  if (isUltimate(skillId)) {
    const center = ultimateTarget(enc, actor, target, skillId)?.center ?? { ...target.pos };
    startUltimate(enc, actor, target, skillId, center);
    return;
  }
  if (skillId === 'rogue-backstab') blinkBehindTarget(enc, actor, target);
  const skillClip: WardenSkillClip | null = skillId === 'warden-tempered-strike' ? 'tempered-strike'
    : (skillId === OATHBLADE_FLURRY || skillId === 'warden-moon-slice') ? 'sweeping-cut' : null;
  const bardSkillClip: BardSkillClip | null = skillId === 'bard-battle-song' ? 'battle-song'
    : skillId === 'bard-discord' || skillId === TEMPO_BREAK ? 'discord' : null;
  const merchantSkillClip: MerchantSkillClip | null = skillId === 'merchant-appraise-weakness' ? 'appraise-weakness'
    : skillId === 'merchant-coin-burst' ? 'coin-burst' : null;
  const rogueSkillClip: RogueSkillClip | null = skillId === 'rogue-backstab' ? 'backstab'
    : skillId === 'rogue-fan-of-knives' ? 'fan-of-knives'
      : (skillId === 'rogue-shadow-step' || skillId === 'rogue-phantom-backstep') ? 'shadow-evade'
        : skillId === THOUSAND_CUTS ? 'sonic-slash'
          : (skillId === 'rogue-venom-coating' || (actor.rogue && !skillId)) ? 'twin-strike' : null;
  const ninjaSkillClip: NinjaSkillClip | null = skillId === 'ninja-smoke-veil' ? 'smoke-veil' : null;
  const brawlerSkillClip: BrawlerSkillClip | null = skillId === 'brawler-flurry-of-blows' ? 'flurry'
    : skillId === 'brawler-spinning-kick' ? 'spinning-kick' : null;
  const crusaderSkillClip: CrusaderSkillClip | null = skillId === 'crusader-enrage-call' ? 'enrage-call'
    : skillId === 'crusader-judgement-smite' ? 'judgement-smite'
      : skillId === 'crusader-bastion-of-faith' || skillId === DIVINE_RETRIBUTION || skillId === GUARDIANS_COVENANT ? 'bastion-of-faith' : null;
  const gunnerSkillClip: GunnerSkillClip | null = skillId === 'gunner-buckshot-blast' ? 'buckshot'
    : skillId === DEADEYE_CANNON ? 'armor-piercing'
      : skillId === TRIGGER_RUSH ? 'quick-reload' : null;
  const reaperSkillClip: ReaperSkillClip | null = (skillId === 'reaper-blood-harvest' || skillId === 'reaper-crimson-eclipse' || skillId === 'reaper-deaths-arrival') ? 'blood-harvest'
    : skillId === 'reaper-executioners-mark' ? 'executioners-mark' : null;
  const dragoonSkillClip: DragoonSkillClip | null = skillId === 'dragoon-skyward-leap' ? 'skyward-leap'
    : skillId === 'dragoon-piercing-skewer' || skillId === 'dragoon-dragon-fang' ? 'piercing-skewer'
      : skillId === 'dragoon-dragonrend-sweep' ? 'dragonrend-sweep' : null;
  const samuraiSkillClip: SamuraiSkillClip | null = (skillId === YOUMUU_STRIKE || skillId === 'samurai-triple-slash' || skillId === 'samurai-blade-reversal' || skillId === 'samurai-scarlet-crescent') ? 'triple-slash'
    : skillId === 'samurai-death-mark' ? 'death-mark'
      : skillId === 'samurai-crimson-iaido' ? 'crimson-iaido' : null;
  const alchemistSkillClip: AlchemistSkillClip | null = skillId === 'alchemist-potion-pitcher' ? 'tonic-toss'
    : skillId === 'alchemist-experimental-elixir' ? 'experimental-elixir'
    : skillId === 'alchemist-catalytic-reaction' || skillId === 'alchemist-miasma-pool' ? 'miasma-pool'
    : skillId === 'alchemist-tonic-toss' ? 'tonic-toss'
      : skillId === 'alchemist-volatile-flask' ? 'volatile-flask' : null;
  const feint = skillId === 'fencer-feinting-step' ? planFeint(enc, actor, target) : undefined;
  if (skillId === 'fencer-feinting-step' && !feint) return;
  const fencerSkillClip: FencerSkillClip | null = (skillId === 'fencer-piercing-lunge' || skillId === 'fencer-disarming-thrust') ? 'piercing-lunge'
    : skillId === 'fencer-riposte' ? 'riposte'
      : skillId === 'fencer-en-garde' ? 'en-garde' : null;
  const samuraiBasicClip = actor.samurai && !skillId ? actor.samuraiNextHand ?? 'attack-main' : undefined;
  const tempoCastMul = actor.tempoBreak && actor.tempoBreak.untilMs > enc.timeMs ? 1 - actor.tempoBreak.castCutPct / 100 : 1;
  const castSpeedPct = castSpeedWithHaste(actor.stats.castSpeedPct, lanternCastSpeedBonusPct(actor, enc.timeMs))
    - (lanternPrisonSlow(actor, enc.timeMs) ? 15 : 0);
  const castLevel = skillId ? enc.skillLevels[skillId] ?? 1 : 1;
  const castMs = skillBaseCastMs(skillId, castLevel) > 0 && skillId !== 'samurai-crimson-iaido'
    ? Math.round(skillCastMs(skillId, castLevel, castSpeedPct) / tempoCastMul) : undefined;
  const clipOverride = skillClip ? WARDEN_SKILL_CLIPS[skillClip]
    : bardSkillClip ? BARD_SKILL_CLIPS[bardSkillClip]
      : merchantSkillClip ? MERCHANT_SKILL_CLIPS[merchantSkillClip]
        : rogueSkillClip ? ROGUE_SKILL_CLIPS[rogueSkillClip]
          : ninjaSkillClip ? NINJA_SKILL_CLIPS[ninjaSkillClip]
            : brawlerSkillClip ? BRAWLER_SKILL_CLIPS[brawlerSkillClip]
              : crusaderSkillClip ? CRUSADER_SKILL_CLIPS[crusaderSkillClip]
                : gunnerSkillClip ? GUNNER_SKILL_CLIPS[gunnerSkillClip]
                  : reaperSkillClip ? REAPER_SKILL_CLIPS[reaperSkillClip]
                    : dragoonSkillClip ? DRAGOON_SKILL_CLIPS[dragoonSkillClip]
                      : samuraiSkillClip ? ((skillId === 'samurai-blade-reversal' || skillId === 'samurai-scarlet-crescent') ? SAMURAI_DOUBLE_SLASH : SAMURAI_SKILL_CLIPS[samuraiSkillClip])
                        : alchemistSkillClip ? ALCHEMIST_SKILL_CLIPS[alchemistSkillClip]
                          : fencerSkillClip ? FENCER_SKILL_CLIPS[fencerSkillClip]
                            : samuraiBasicClip ? SAMURAI_BASIC_CLIPS[samuraiBasicClip] : undefined;
  const sageCast = skillId && actor.anim === AEGIS_SAGE_ANIM ? {
    windupMs: (castMs ?? 0) * (skillId === SAGE.downpour ? 495 / 1200 : 1),
    center: cellCenter(cellOf(target.pos).gx, cellOf(target.pos).gy),
  } : undefined;
  const lanternClip = isLanternClass(actor.anim.id) && skillId
    ? LANTERN_KITS[actor.anim.id].clips[lanternAction(actor.anim.id, skillId)] : undefined;
  const castClipOverride = lanternClip ?? (sageCast ? AEGIS_SAGE_CLIPS['cast-release'] : kharokCast
    ? ((actor.anim.clips as Record<string, typeof actor.anim.clips.attack | undefined>).cast ?? actor.anim.clips.attack)
    : clipOverride);
  const releaseMs = SERPENT_KIT.castRelease.delayMs;
  const rawTiming = serpentCast
    ? { impactMs: releaseMs, lengthMs: releaseMs, timeScale: 1, windupScale: 1, impactClipMs: releaseMs, castMs: releaseMs }
    : attackTiming(actor, castClipOverride, castMs, enc.timeMs, summonHaste(enc, actor), skillId);
  const BOSS_AOE_MIN_CAST_MS = 1400;
  if (actor.archer) actor.archerPoisePct = undefined;
  const stillwaterBuff = samuraiSkillClip === 'crimson-iaido' && actor.stillwaterDraw && actor.stillwaterDraw.untilMs > enc.timeMs
    ? actor.stillwaterDraw : null;
  if (stillwaterBuff) actor.stillwaterDraw = null;
  const baseIaidoChargeMs = stillwaterBuff ? SAMURAI_REWORK.stillwaterIaidoChargeMs : SAMURAI_REWORK.iaidoBaseChargeMs;
  const chargeMs = effectiveCastMs(baseIaidoChargeMs, actor.stats.castSpeedPct);
  const iaido = samuraiSkillClip === 'crimson-iaido' ? {
    chargeMs,
    dashMs: chargeMs + SAMURAI_CLIP_META['crimson-iaido'].durationMs
      .slice(0, SAMURAI_CLIP_META['crimson-iaido'].dashIndex).reduce((sum, ms) => sum + ms, 0) / rawTiming.timeScale,
    from: { ...actor.pos }, aim: { ...(fieldAim ?? target.pos) }, dashed: false, hits: new Map<string, GridPoint>(),
    ...(stillwaterBuff ? { stillwater: true, stillwaterPower: stillwaterBuff.power } : {}),
  } : undefined;
  const youmuu = skillId === YOUMUU_STRIKE ? planYoumuu(enc, actor, target) : undefined;
  if (skillId === YOUMUU_STRIKE && !youmuu) return;
  const timing = youmuu ? {
    ...rawTiming,
    impactMs: youmuu.dashMs + YOUMUU_SPIN_LEAD_MS,
    lengthMs: youmuu.dashMs + YOUMUU_SPIN_DURATION_MS,
    windupScale: rawTiming.impactClipMs / (youmuu.dashMs + YOUMUU_SPIN_LEAD_MS),
  } : iaido ? {
    ...rawTiming, castMs: chargeMs,
    impactMs: chargeMs + rawTiming.impactClipMs / rawTiming.timeScale,
    lengthMs: chargeMs + clipLengthMs(SAMURAI_SKILL_CLIPS['crimson-iaido']) / rawTiming.timeScale,
  } : skillId === DEADEYE_CANNON ? {
    ...rawTiming,
    impactMs: GUNNER_REWORK.deadeyeAimMs,
    lengthMs: Math.max(rawTiming.lengthMs, GUNNER_REWORK.deadeyeAimMs + 250),
    windupScale: rawTiming.impactClipMs / GUNNER_REWORK.deadeyeAimMs,
  } : kharokCast && rawTiming.impactMs < BOSS_AOE_MIN_CAST_MS
    ? {
      ...rawTiming,
      impactMs: BOSS_AOE_MIN_CAST_MS,
      lengthMs: Math.max(rawTiming.lengthMs, BOSS_AOE_MIN_CAST_MS + 350),
      windupScale: rawTiming.impactClipMs / BOSS_AOE_MIN_CAST_MS,
    }
    : rawTiming;
  let hitClip: ClipDef | undefined;
  let hitIndices: readonly number[] = [];
  if (rogueSkillClip === 'twin-strike') {
    hitClip = ROGUE_SKILL_CLIPS['twin-strike'];
    hitIndices = ROGUE_SKILL_CLIPS['twin-strike'].impactIndices ?? [hitClip.impactIndex ?? 0, 4];
  } else if (actor.brawler && (!skillId || brawlerSkillClip === 'flurry')) {
    hitClip = clipOverride ?? actor.anim.clips.attack;
    hitIndices = brawlerSkillClip === 'flurry' ? BRAWLER_FLURRY_INDICES : BRAWLER_ATTACK_INDICES;
  } else if (!youmuu && (samuraiSkillClip === 'triple-slash' || samuraiSkillClip === 'crimson-iaido')) {
    hitClip = SAMURAI_SKILL_CLIPS[samuraiSkillClip];
    const impacts = SAMURAI_CLIP_META[samuraiSkillClip].impactIndices;
    hitIndices = skillId === 'samurai-scarlet-crescent' ? impacts.slice(0, 2) : impacts;
  }
  const authoredCues = hitClip && hitIndices.map((index) => timing.impactMs +
    hitClip.durationMs.slice(hitIndices[0], index).reduce((sum, ms) => sum + ms, 0) / timing.timeScale);
  const strikes = authoredCues ? {
    times: strikeTimings(authoredCues, skillHitCount(skillId ?? actor.basicSkillId ?? 'brawler-jab-cross')),
    index: 0,
  } : undefined;
  let lunge: AttackInProgress['lunge'];
  if (fencerSkillClip === 'piercing-lunge' && skillId !== 'fencer-disarming-thrust') {
    const d = dist(actor.pos, target.pos);
    const dir = d > 1e-9 ? { gx: (target.pos.gx - actor.pos.gx) / d, gy: (target.pos.gy - actor.pos.gy) / d } : { gx: 0, gy: 0 };
    const length = Math.max(0, Math.min(SKILL_TUNING.fencer.lunge.dashTiles, d - actor.stats.range * 0.6));
    lunge = { from: { ...actor.pos }, dir, length };
    enc.events.push({
      t: enc.timeMs, type: 'fencer-lunge', source: actor.id, facing: actor.facing, from: { ...actor.pos },
      to: { gx: actor.pos.gx + dir.gx * length, gy: actor.pos.gy + dir.gy * length },
    });
  }
  let stormTarget: AttackInProgress['stormTarget'];
  if (skillId === 'wizard-storm-rain' || skillId === 'wizard-meteor-storm') {
    const t = skillId === 'wizard-meteor-storm' ? SKILL_TUNING.meteorStorm : SKILL_TUNING.stormRain;
    const at = fieldAim ?? target.pos;
    const c = cellOf(at);
    const cells = skillAreaCells(t.spread, at);
    stormTarget = { id: enc.nextEffectId++, center: { gx: c.gx + 0.5, gy: c.gy + 0.5 }, cells };
  }
  actor.attack = {
    id: enc.nextAttackId++,
    targetId: target.id,
    elapsedMs: 0,
    ...timing,
    hitApplied: false,
    skillId,
    ...(fieldAim ? { fieldAim: { ...fieldAim } } : {}),
    skillClip,
    bardSkillClip,
    merchantSkillClip,
    rogueSkillClip,
    ninjaSkillClip,
    brawlerSkillClip,
    crusaderSkillClip,
    gunnerSkillClip,
    reaperSkillClip,
    dragoonSkillClip,
    samuraiSkillClip, samuraiBasicClip, iaido, youmuu,
    alchemistSkillClip, sageCast,
    ...(lanternClip ? { lanternCenter: { ...(fieldAim ?? target.pos) } } : {}),
    ...(skillId === DREAD_SKULL ? { dreadSkull: { origin: { ...actor.pos }, facing: actor.facing } } : {}),
    fencerSkillClip,
    ...(lunge ? { lunge } : {}),
    ...(feint ? { feint } : {}),
    ...(serpentCast ? { serpentCast } : {}),
    ...(kharokCast ? { kharokCast } : {}),
    ...(stormTarget ? { stormTarget } : {}),
    strikes,
    ...(!skillId && actor.basicSkillId === 'warden-sword-swing' ? { swordSlashFacing: actor.facing } : {}),
  };
  if (skillId === 'brawler-grand-slam') {
    emitNewSkillFx(enc, 'grand-slam/fist-windup', actor.pos, { source: actor.id, follow: actor.id, facing: actor.facing,
      socket: newSkillManifests['grand-slam'].effects['fist-windup'].reference.sockets[actor.facing] });
  }
  if (skillId === DEADEYE_CANNON) {
    const carts = actor.gunnerCartridges ?? GUNNER_REWORK.startingCartridges;
    enc.events.push({
      t: enc.timeMs, type: 'deadeye-aim', source: actor.id, target: target.id,
      aimMs: GUNNER_REWORK.deadeyeAimMs, empowered: carts >= GUNNER_REWORK.deadeyeEmpowerCost,
    });
  }
  if (iaido) enc.events.push({
    t: enc.timeMs, type: 'iaido-charge', source: actor.id, attackId: actor.attack.id, aim: iaido.aim, chargeMs,
  });
  if (skillId !== 'rogue-killing-intent') actor.attacksStarted++;
  if (!skillId && actor.merchant && enc.winner === null && canAttack(actor, target)
    && skillReady(actor, 'merchant-greed-is-good', enc.timeMs)) {
    const greedDurMul = actor.equippedWeaponId === 'caravan-halberd-axe' ? 1.25 : 1;
    actor.greedCoatUntilMs = enc.timeMs + Math.round(SKILL_TUNING.greedIsGood.coatDurationMs * greedDurMul);
    startCooldown(enc, actor, 'merchant-greed-is-good');
  }
  setState(actor, 'attack');
  actor.stateMs = 0;
  if (skillId) {
    if (actor.samurai && actor.skillPower['samurai-blade-rhythm']) {
      const rhythm = SKILL_TUNING.bladeRhythm;
      const untilMs = enc.timeMs + rhythm.durationMs;
      actor.bladeRhythm = { speedPct: rhythm.speedPct, untilMs };
      enc.events.push({ t: enc.timeMs, type: 'blade-rhythm', actor: actor.id, untilMs });
    }
    if (actor.alchemist && actor.skillPower['alchemist-alchemical-haste']) {
      actor.alchemistCasts = (actor.alchemistCasts ?? 0) + 1;
      const haste = SKILL_TUNING.alchemicalHaste;
      if (actor.alchemistCasts % haste.everySkillCasts === 0) {
        const untilMs = enc.timeMs + haste.durationMs;
        actor.alchemistHaste = { speedPct: Math.round(haste.speedPct * actor.skillPower['alchemist-alchemical-haste']), untilMs };
        enc.events.push({ t: enc.timeMs, type: 'alchemical-haste', actor: actor.id, untilMs });
      }
    }
    if (skillId !== 'samurai-blade-reversal') {
      startCooldown(enc, actor, skillId);
      enc.events.push({ t: enc.timeMs, type: 'skill-cast', actor: actor.id, skillId, target: target.id });
    }
    if (skillId === DREAD_SKULL) {
      lanternFx(enc, 'necromancer', 'dread-skull-charge', actor.pos,
        { actor: actor.id, duration: actor.attack.impactMs, attackId: actor.attack.id });
    }
    if (skillId === 'cryomancer-frost-lance') {
      lanternFx(enc, 'cryomancer', 'frost-lance-charge', actor.pos,
        { actor: actor.id, duration: actor.attack.impactMs, attackId: actor.attack.id });
    } else if (skillId === 'cryomancer-glacial-burst') {
      lanternFx(enc, 'cryomancer', 'glacial-crystal', target.pos,
        { actor: target.id, duration: actor.attack.impactMs, source: actor.id, attackId: actor.attack.id });
    }
    if (skillId === 'dragoon-dragon-fang') {
      enc.events.push({ t: enc.timeMs, type: 'dragon-fang-charge', actor: actor.id,
        attackId: actor.attack.id, windupMs: actor.attack.impactMs });
    }
    const castDef = SKILL_BY_ID[skillId];
    if (actor.caster === 'wizard' && castDef?.kind === 'active' && !castDef.ultimate && !isEmergencyRetreatSkill(skillId)) {
      const condLevel = (actor.wizardConduitLevel ?? 0) > 0
        ? actor.wizardConduitLevel!
        : (actor.skillPower['wizard-arcane-conduit'] ? 1 : 0);
      if (condLevel > 0) {
        actor.wizardConduitCasts = (actor.wizardConduitCasts ?? 0) + 1;
        if (actor.wizardConduitCasts >= SKILL_TUNING.arcaneConduit.shotsPerTrigger
          && enc.timeMs >= (actor.wizardConduitReadyAtMs ?? 0)) {
          actor.wizardConduitCasts = 0;
          actor.wizardConduitReadyAtMs = enc.timeMs + SKILL_TUNING.arcaneConduit.icdMs;
          const mpGain = wizardArcaneConduitMp(condLevel);
          actor.mp = Math.min(actor.stats.maxMp ?? 60, actor.mp + mpGain);
        }
      }
    }
    if (actor.bard && actor.skillPower['bard-encore']
      && castDef?.kind === 'active' && !castDef.ultimate && !isEmergencyRetreatSkill(skillId)) {
      actor.bardEncoreCasts = (actor.bardEncoreCasts ?? 0) + 1;
      if (actor.bardEncoreCasts >= BARD_REWORK.encoreCastsPerTrigger
        && enc.timeMs >= (actor.bardEncoreReadyAtMs ?? 0)) {
        actor.bardEncoreCasts = 0;
        actor.bardEncoreReadyAtMs = enc.timeMs + BARD_REWORK.encoreIcdMs;
        actor.mp = Math.min(actor.stats.maxMp ?? 60, actor.mp + BARD_REWORK.encoreMpRestore);
        for (const ally of skillAllies(enc, actor.team)) {
          if (ally.id === actor.id) continue;
          for (const st of ally.skillStates ?? []) {
            const stDef = SKILL_BY_ID[st.skillId];
            if (st.remainingMs > 0 && stDef?.kind === 'active' && !stDef.ultimate
              && !LANTERN_ULTIMATES.has(st.skillId) && !isEmergencyRetreatSkill(st.skillId)) {
              st.remainingMs = Math.max(0, st.remainingMs - BARD_REWORK.encoreAllyCdReductionMs);
            }
          }
        }
      }
    }
  } else {
    if (actor.basicSkillId) payHpCost(enc, actor, actor.basicSkillId);
    if ((actor.stats.maxMp ?? 0) > 0) actor.mp = Math.min(actor.stats.maxMp!, actor.mp + 2);
  }
  // The self-cast uses the attack animation clock without emitting an attack windup.
  if (skillId === 'rogue-killing-intent') return;
  if (stormTarget) {
    const stormSkillId = skillId === 'wizard-meteor-storm' ? 'wizard-meteor-storm' : 'wizard-storm-rain';
    warnEnemyArea(enc, actor, stormSkillId, (point) => inMarkedCells(stormTarget.cells, point));
    const t = stormSkillId === 'wizard-meteor-storm' ? SKILL_TUNING.meteorStorm : SKILL_TUNING.stormRain;
    const untilMs = enc.timeMs + timing.impactMs + t.warningMs + t.volleyIntervalMs * (t.volleys - 1) + 500;
    enc.events.push({
      t: enc.timeMs, type: 'storm-windup', stormId: stormTarget.id, source: actor.id,
      skillId: stormSkillId, center: stormTarget.center, cells: stormTarget.cells, untilMs,
    });
  }
  enc.events.push({
    t: enc.timeMs, type: 'attack-start', attackId: actor.attack.id, attacker: actor.id, target: target.id,
    facing: actor.facing,
  });
  if (actor.monster === 'hollow-regent' && !skillId) {
    actor.regentBasic = actor.regentBasic === 'attack' ? 'attack-thrust'
      : actor.regentBasic === 'attack-thrust' ? 'attack-slam' : 'attack';
  }
  if (actor.monster === 'abyssal-reaper' && !skillId && actor.attack) {
    const nextVariant = actor.vharokLastBasic === 'slash' ? 'hook' : 'slash';
    actor.vharokLastBasic = nextVariant;
    actor.attack.vharokBasicVariant = nextVariant;
  }
  if (serpentCast) {
    enc.events.push({
      t: enc.timeMs, type: 'serpent-windup', attackId: actor.attack.id, actor: actor.id,
      facing: actor.facing, origin: { ...actor.pos }, ...serpentCast,
    });
  }
  if (serpentCast) warnEnemyArea(enc, actor, `serpent-${serpentCast.element}`,
    (point) => inSerpentCone(enc, actor.pos, serpentCast.aim, point));
  if (kharokCast) {
    warnEnemyArea(enc, actor, kharokCast.skillId, (point) => inMarkedCells(kharokCast.cells, point));
    enc.events.push({
      t: enc.timeMs, type: bossAoeMarkType(kharokCast.skillId), source: actor.id,
      center: kharokCast.center, cells: kharokCast.cells, warningMs: timing.impactMs,
    });
    const isSkarr = kharokCast.skillId === 'glacial-shatter';
    const stride = isSkarr ? 4 : 3;
    const dir = bossAoeDirection(actor.pos, kharokCast.center, actor.facing);
    const dmg = Math.round(actor.stats.damage * 1.4);
    for (let i = 1; i <= BOSS_DOMINO_FOLLOWUPS; i++) {
      const nextAnchor = {
        gx: kharokCast.center.gx + dir.dx * stride * i,
        gy: kharokCast.center.gy + dir.dy * stride * i,
      };
      const fp = bossAoeFootprint(enc.room, nextAnchor, isSkarr);
      if (fp.cells.length === 0) break;
      const markAtMs = enc.timeMs + BOSS_DOMINO_STEP_MS * i;
      enc.pendingDominoes.push({
        source: actor.id,
        attackId: actor.attack.id,
        skillId: kharokCast.skillId,
        center: fp.center,
        cells: fp.cells,
        markAtMs,
        eruptAtMs: markAtMs + timing.impactMs,
        warningMs: timing.impactMs,
        marked: false,
        damage: dmg,
        critChancePct: actor.stats.critChancePct,
        critDamagePct: actor.stats.critDamagePct,
      });
    }
  }
  if (actor.team === 'crypt' || enc.arenaDuel) reactToEnemyAttack(enc, actor, target);
}

const BOSS_DOMINO_FOLLOWUPS = 2;
const BOSS_DOMINO_STEP_MS = 280;

function bossAoeMarkType(skillId: 'solar-rupture' | 'sporefall-bloom' | 'glacial-shatter' | 'amber-pyre-rupture') {
  return skillId === 'sporefall-bloom' ? 'mycelion-bloom-mark'
    : skillId === 'glacial-shatter' ? 'skarr-shatter-mark'
      : skillId === 'amber-pyre-rupture' ? 'vaelthorn-pyre-mark'
        : 'kharok-rupture-mark';
}

function bossAoeEruptType(skillId: 'solar-rupture' | 'sporefall-bloom' | 'glacial-shatter' | 'amber-pyre-rupture') {
  return skillId === 'sporefall-bloom' ? 'mycelion-bloom-erupt'
    : skillId === 'glacial-shatter' ? 'skarr-shatter-erupt'
      : skillId === 'amber-pyre-rupture' ? 'vaelthorn-pyre-erupt'
        : 'kharok-rupture-erupt';
}

/** Build a 3x3 (Kharok/Mycelion) or 4x4 (Skarr) boss AoE footprint centered on `anchor` and clipped to the room. */
function bossAoeFootprint(
  room: RoomDef, anchor: GridPoint, isSkarr: boolean,
): { center: GridPoint; cells: { gx: number; gy: number }[] } {
  const raw: { gx: number; gy: number }[] = [];
  let center: GridPoint;
  if (isSkarr) {
    const cx = Math.round(anchor.gx);
    const cy = Math.round(anchor.gy);
    for (let dx = -2; dx <= 1; dx++) for (let dy = -2; dy <= 1; dy++) raw.push({ gx: cx + dx, gy: cy + dy });
    center = { gx: cx, gy: cy };
  } else {
    const cx = Math.floor(anchor.gx);
    const cy = Math.floor(anchor.gy);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) raw.push({ gx: cx + dx, gy: cy + dy });
    center = { gx: cx + 0.5, gy: cy + 0.5 };
  }
  const { minGx, maxGx, minGy, maxGy } = room.bounds;
  const cells = raw.filter((c) => c.gx >= minGx && c.gy >= minGy && c.gx <= maxGx && c.gy <= maxGy);
  return { center, cells };
}

/** Snap the vector from `from` to `to` to one of the 8 horizontal, vertical, or diagonal grid directions. */
function bossAoeDirection(from: GridPoint, to: GridPoint, facing: Direction): { dx: number; dy: number } {
  const vx = to.gx - from.gx;
  const vy = to.gy - from.gy;
  if (Math.hypot(vx, vy) < 1e-4) {
    return facing === 'ne' ? { dx: 0, dy: -1 }
      : facing === 'sw' ? { dx: 0, dy: 1 }
        : facing === 'nw' ? { dx: -1, dy: 0 } : { dx: 1, dy: 0 };
  }
  const octant = Math.round(Math.atan2(vy, vx) / (Math.PI / 4));
  const angle = octant * (Math.PI / 4);
  return { dx: Math.round(Math.cos(angle)), dy: Math.round(Math.sin(angle)) };
}

function eruptBossAoe(
  enc: Encounter,
  source: string,
  attackId: number,
  skillId: 'solar-rupture' | 'sporefall-bloom' | 'glacial-shatter' | 'amber-pyre-rupture',
  center: GridPoint,
  cells: { gx: number; gy: number }[],
  stats: Pick<CombatStats, 'damage' | 'critChancePct' | 'critDamagePct'>,
): void {
  enc.events.push({ t: enc.timeMs, type: bossAoeEruptType(skillId), source, center });
  const cellSet = new Set(cells.map((c) => `${c.gx},${c.gy}`));
  for (const h of heroes(enc)) {
    const hc = cellOf(h.pos);
    if (cellSet.has(`${hc.gx},${hc.gy}`)) {
      applyHit(enc, source, attackId, h, stats, undefined, skillId);
    }
  }
}

function resolveKharokRupture(
  enc: Encounter, actor: Combatant, atk: AttackInProgress, cast: NonNullable<AttackInProgress['kharokCast']>,
): void {
  const dmg = Math.round(actor.stats.damage * 1.4);
  eruptBossAoe(enc, actor.id, atk.id, cast.skillId, cast.center, cast.cells, {
    damage: dmg,
    critChancePct: actor.stats.critChancePct,
    critDamagePct: actor.stats.critDamagePct,
  });
}

function resolveSerpentCast(
  enc: Encounter, actor: Combatant, atk: AttackInProgress, cast: NonNullable<AttackInProgress['serpentCast']>,
): void {
  const release = {
    t: enc.timeMs, type: 'serpent-release' as const, attackId: atk.id, facing: actor.facing,
    actor: actor.id, origin: { ...actor.pos }, ...cast,
  };
  actor.serpentRelease = { t: release.t, facing: release.facing, origin: release.origin };
  enc.events.push(release);
  const damage = Math.round(actor.stats.damage * SERPENT_COMBAT.damageMul[cast.element]);
  for (const target of enemiesOf(enc, actor)) {
    if (inSerpentCone(enc, release.origin, cast.aim, target.pos)) {
      applyHit(enc, actor.id, atk.id, target, { ...actor.stats, damage }, undefined, `serpent-${cast.element}`);
    }
  }
}

/** Resolve the impact or release cue of an attack. */
/**
 * Skills that still resolve when their locked target died during the windup: areas around the
 * caster, cones and lines aimed at the target's last spot, ground areas centred there, and buffs.
 * Single-target hits, projectiles that home on the target, and moves onto the target are left out.
 */
const RESOLVES_WITHOUT_TARGET: ReadonlySet<string> = new Set([
  SWORD_SLASH, OATHBLADE_FLURRY, 'warden-moon-slice', LANTERN_BULWARK,
  'wizard-frost-nova',
  'priest-consecrated-nova',
  BLESSING_ID, 'bard-battle-song', 'bard-hymn-of-focus', 'bard-resonant-chord', TEMPO_BREAK,
  'merchant-greataxe-cleave',
  'rogue-fan-of-knives',
  'ninja-shuriken-fan', 'ninja-caltrops',
  'brawler-spinning-kick', COMET_DRIVE, IRON_REVERSAL, METEOR_KNUCKLE,
  DIVINE_RETRIBUTION, GUARDIANS_COVENANT, 'crusader-enrage-call', AEGIS_REPRISAL, SANCTIFIED_BASTION,
  'gunner-buckshot-blast', TRIGGER_RUSH,
  'reaper-blood-harvest', 'reaper-crimson-eclipse', 'reaper-deaths-arrival',
  SKYFALL_ARROWSTORM,
  'dragoon-piercing-skewer', 'dragoon-dragonrend-sweep',
  'fencer-en-garde',
  STILLWATER_DRAW,
]);

/** Exploit Weakness: every 3rd basic thrust in a row on one target leaves it Exposed. */
function exploitWeakness(enc: Encounter, actor: Combatant, target: Combatant, landed: boolean): void {
  if (!landed) { actor.fencerChain = undefined; return; }
  const count = actor.fencerChain?.targetId === target.id ? actor.fencerChain.count + 1 : 1;
  actor.fencerChain = { targetId: target.id, count };
  const every = SKILL_TUNING.fencer.exposed.hitsPerTrigger;
  if (actor.skillPower['fencer-exploit-weakness'] && count % every === 0 && living(target)) exposeTarget(enc, actor, target);
}

/**
 * Riposte answers an enemy melee swing aimed at the Fencer that will land within the trigger window:
 * guard until that impact, cut the hit, then counter the attacker on the clip's impact frame.
 */
function tryRiposte(enc: Encounter, actor: Combatant): boolean {
  const id = 'fencer-riposte';
  if (!skillReady(actor, id) || enc.winner || enc.waveClearedAt !== null) return false;
  const t = SKILL_TUNING.fencer.riposte;
  let best: { foe: Combatant; ms: number } | undefined;
  for (const foe of enc.actors) {
    const atk = foe.attack;
    if (!atk || atk.hitApplied || atk.targetId !== actor.id || !living(foe) || !canAttack(foe, actor)) continue;
    if (atk.serpentCast || atk.kharokCast || atk.voidWindup || foe.stats.range > 2.5) continue;
    const ms = atk.impactMs - atk.elapsedMs;
    if (ms <= 0 || ms > t.triggerWindowMs) continue;
    if (!best || ms < best.ms || (ms === best.ms && foe.id < best.foe.id)) best = { foe, ms };
  }
  if (!best) return false;
  if (!authorizeSkill(enc, actor, id)) return false;
  beginRiposte(enc, actor, best.foe, best.ms);
  return true;
}

function stepBladeReversal(enc: Encounter, actor: Combatant): boolean {
  const id = 'samurai-blade-reversal';
  const guard = actor.bladeReversal;
  if (guard) {
    const attacker = enc.actors.find((foe) => foe.id === guard.attacker);
    if (!guard.blocked && attacker?.attack?.id === guard.attackId && !attacker.attack.hitApplied
      && enc.timeMs <= guard.untilMs) return true;
    actor.bladeReversal = undefined;
    if (guard.blocked && attacker && living(attacker) && dist(actor.pos, attacker.pos) <= SKILL_COMBAT_BY_ID[id].range!) {
      startAttack(enc, actor, attacker, id);
      return true;
    }
    setState(actor, 'idle');
  }
  if (!skillReady(actor, id) || enc.winner || enc.waveClearedAt !== null || actor.exitPath) return false;
  const rule = SKILL_COMBAT_BY_ID[id];
  let next: { foe: Combatant; id: number; remaining: number } | undefined;
  const control = fieldControlFor(enc, actor.id);
  const selected = control ? queuedSkill(enc, actor, id)?.aim?.enemyId : undefined;
  for (const foe of enemiesOf(enc, actor)) {
    if (selected && foe.id !== selected) continue;
    const attack = foe.attack;
    if (!attack || attack.hitApplied || attack.targetId !== actor.id || foe.stats.range > 2.5
      || dist(actor.pos, foe.pos) > rule.range! || !lineClear(enc.room, actor.pos, foe.pos)
      || attack.serpentCast || attack.kharokCast || attack.voidWindup || attack.sageCast) continue;
    const incoming = SKILL_COMBAT_BY_ID[attack.skillId ?? foe.basicSkillId ?? ''];
    if (incoming?.damageType === 'magic' || (incoming?.speed.projectileSpeed ?? 0) > 0
      || (attack.skillId && SKILL_BY_ID[attack.skillId]?.category !== 'single')) continue;
    const remaining = attack.impactMs - attack.elapsedMs;
    if (remaining >= 0 && remaining <= rule.extra.triggerWindowMs && (!next || remaining < next.remaining)) {
      next = { foe, id: attack.id, remaining };
    }
  }
  if (!next || !authorizeSkill(enc, actor, id)) return false;
  if (selected && control) control.feedback = '';
  faceToward(enc, actor, next.foe.pos);
  actor.attack = null;
  setState(actor, 'attack');
  actor.bladeReversal = { attacker: next.foe.id, attackId: next.id, started: enc.timeMs,
    untilMs: enc.timeMs + rule.extra.triggerWindowMs * 2, blocked: false };
  startCooldown(enc, actor, id);
  enc.events.push({ t: enc.timeMs, type: 'skill-cast', actor: actor.id, skillId: id, target: next.foe.id });
  return true;
}

function beginRiposte(enc: Encounter, actor: Combatant, foe: Combatant, impactInMs: number): void {
  const t = SKILL_TUNING.fencer.riposte;
  const reductionPct = Math.min(t.maxPct, foe.boss ? t.bossPct : t.reductionPct);
  const untilMs = enc.timeMs + impactInMs + 120;
  actor.riposte = { attackerId: foe.id, reductionPct, untilMs, hitTaken: false };
  enc.events.push({ t: enc.timeMs, type: 'fencer-riposte-guard', actor: actor.id, attacker: foe.id, untilMs });
  faceToward(enc, actor, foe.pos);
  startAttack(enc, actor, foe, 'fencer-riposte');
}

function feintPoint(feint: NonNullable<AttackInProgress['feint']>, progress: number): GridPoint {
  const angle = feint.angle + feint.sweep * progress;
  return { gx: feint.center.gx + Math.cos(angle) * feint.radius,
    gy: feint.center.gy + Math.sin(angle) * feint.radius };
}

function feintClear(enc: Encounter, actor: Combatant, point: GridPoint): boolean {
  return lineClear(enc.room, actor.pos, point, actor.anim.footprintTiles)
    && !enc.actors.some((other) => other !== actor && other.hp > 0 && living(other) && dist(point, other.pos) < 0.5);
}

function planFeint(enc: Encounter, actor: Combatant, target: Combatant): AttackInProgress['feint'] {
  const radius = dist(actor.pos, target.pos);
  if (radius < 0.6 || radius > actor.stats.range + 1e-9 || !lineClear(enc.room, actor.pos, target.pos)) return;
  const angle = Math.atan2(actor.pos.gy - target.pos.gy, actor.pos.gx - target.pos.gx);
  const length = SKILL_COMBAT_BY_ID['fencer-feinting-step'].extra.stepTiles;
  for (const side of [1, -1]) {
    const plan = { center: { ...target.pos }, radius, angle, sweep: side * length / radius,
      progress: 0, ghosts: 0, blocked: false };
    const samples = Array.from({ length: 8 }, (_, index) => feintPoint(plan, (index + 1) / 8));
    if (samples.every((point) => feintClear(enc, actor, point))) return plan;
  }
  return undefined;
}

function stepFeint(enc: Encounter, actor: Combatant, attack: AttackInProgress): void {
  const feint = attack.feint!;
  if (feint.blocked) return;
  const phase = Math.max(0, Math.min(1, (attack.elapsedMs / attack.impactMs - 0.32) / 0.60));
  if (phase <= feint.progress) return;
  const next = feintPoint(feint, phase);
  if (!feintClear(enc, actor, next)) { feint.blocked = true; return; }
  if (feint.ghosts === 0) actor.feintEvasionUntilMs = enc.timeMs + skillStatusEffect('fencer-feinting-step').durationMs;
  while (feint.ghosts < 3 && phase > feint.ghosts / 3) {
    enc.events.push({ t: enc.timeMs, type: 'feint-afterimage', at: feintPoint(feint, feint.ghosts / 3), facing: actor.facing });
    feint.ghosts++;
  }
  actor.pos = next;
  feint.progress = phase;
  const target = enc.actors.find((entry) => entry.id === attack.targetId);
  faceToward(enc, actor, target?.pos ?? feint.center);
}

/** Piercing Lunge root motion: follow the kit's keyframes along the locked direction. */
function stepLunge(enc: Encounter, actor: Combatant, atk: AttackInProgress): void {
  const lunge = atk.lunge!;
  const travelled = lunge.length * lungeProgress(attackClipTime(atk));
  const next = { gx: lunge.from.gx + lunge.dir.gx * travelled, gy: lunge.from.gy + lunge.dir.gy * travelled };
  if (canStand(enc.room, next, actor.anim.footprintTiles)) actor.pos = next;
}

const lanternHooks: Parameters<typeof releaseLantern>[1] = {
  canAttack,
  clear: (enc, from, to) => lineClear(enc.room, from, to),
  freeze: applyFreeze,
  summon: (owner, id, pos, facing, stats) =>
    makeActor(id, 'Skeleton Warrior', owner.team, SKELETON_WARRIOR_ANIM, stats, { pos, facing }),
  damage: (enc, actor, id, attackId, target, damage, crit) => {
    const result = applyHit(enc, actor.id, attackId, target, {
      damage, critChancePct: crit ? actor.stats.critChancePct + lanternFrozenHeartCritPct(actor, enc.timeMs) : 0,
      critDamagePct: actor.stats.critDamagePct, guaranteedHit: Boolean(actor.summon),
    }, undefined, id, Boolean(actor.summon));
    return result !== undefined && !result.immune;
  },
  decayDamage: (enc, sourceId, target, damage) => {
    applyHit(enc, sourceId, enc.nextAttackId++, target, {
      damage, critChancePct: 0, critDamagePct: 100, guaranteedHit: true,
      soul: { magic: true, critical: false, bypass: 0, element: 'shadow' },
    }, undefined, WITHERING_BRAND, true, false, true);
  },
};

export const YOUMUU_STRIKE = 'samurai-youmuus-strike';
const YOUMUU_COMBAT = SKILL_COMBAT_BY_ID[YOUMUU_STRIKE];
const YOUMUU_SPIN = youmuuArt.effects['landing-spin'];
const YOUMUU_SPIN_LEAD_MS = YOUMUU_SPIN.durationMs.slice(0, YOUMUU_SPIN.cueFrames.landingHit)
  .reduce((sum, ms) => sum + ms, 0);
const YOUMUU_SPIN_DURATION_MS = YOUMUU_SPIN.durationMs.reduce((sum, ms) => sum + ms, 0);

function inYoumuuSquare(center: GridPoint, point: GridPoint): boolean {
  return Math.abs(center.gx - point.gx) < YOUMUU_SPIN.footprint.widthTiles / 2
    && Math.abs(center.gy - point.gy) < YOUMUU_SPIN.footprint.heightTiles / 2;
}

function planYoumuu(enc: Encounter, actor: Combatant, target: Combatant): AttackInProgress['youmuu'] {
  const from = { ...actor.pos };
  const distance = dist(from, target.pos);
  const reach = Math.min(YOUMUU_COMBAT.extra.dashTiles, distance - 0.65);
  if (reach <= 0 || distance > YOUMUU_COMBAT.range!) return;
  const dir = { gx: (target.pos.gx - from.gx) / distance, gy: (target.pos.gy - from.gy) / distance };
  const at = (length: number): GridPoint => ({ gx: from.gx + dir.gx * length, gy: from.gy + dir.gy * length });
  const footprint = actor.anim.footprintTiles ?? 1;
  const clear = (length: number) => lineClear(enc.room, from, at(length), footprint);
  let length = reach;
  if (!clear(reach)) {
    let lo = 0;
    while (length - lo > 1 / 256) {
      const mid = (length + lo) / 2;
      if (clear(mid)) lo = mid;
      else length = mid;
    }
    length = lo;
  }
  // The dash crosses enemies. Leave room to stand at the endpoint.
  while (length > 0 && enc.actors.some((other) =>
    other !== actor && living(other) && dist(other.pos, at(length)) < 0.52)) length -= 0.05;
  if (length <= 0.05) return;
  return { from, to: at(length), facing: actor.facing,
    dashMs: YOUMUU_COMBAT.extra.dashMs * length / YOUMUU_COMBAT.extra.dashTiles, started: false };
}

function stepYoumuu(enc: Encounter, actor: Combatant, attack: AttackInProgress): void {
  const dash = attack.youmuu!;
  if (dash.landing) return;
  const progress = Math.min(1, attack.elapsedMs / dash.dashMs);
  const next = { gx: dash.from.gx + (dash.to.gx - dash.from.gx) * progress,
    gy: dash.from.gy + (dash.to.gy - dash.from.gy) * progress };
  const clear = lineClear(enc.room, actor.pos, next, actor.anim.footprintTiles ?? 1);
  if (clear) {
    actor.pos = next;
    if (!dash.started) {
      dash.started = true;
      enc.events.push({ t: enc.timeMs, type: 'youmuu-wake', source: actor.id, attackId: attack.id,
        facing: dash.facing, from: dash.from, to: dash.to });
    }
  }
  if (progress < 1 - 1e-9 && clear) return;
  dash.landing = { ...actor.pos };
  attack.impactMs = attack.elapsedMs + YOUMUU_SPIN_LEAD_MS;
  attack.lengthMs = attack.elapsedMs + YOUMUU_SPIN_DURATION_MS;
  attack.windupScale = attack.impactClipMs / attack.impactMs;
  enc.events.push({ t: enc.timeMs, type: 'youmuu-spin', source: actor.id, attackId: attack.id, at: dash.landing });
}

function tryYoumuu(enc: Encounter, actor: Combatant, target: Combatant): boolean {
  if (!skillReady(actor, YOUMUU_STRIKE, enc.timeMs)) return false;
  const manual = !automaticSkill(enc, actor, YOUMUU_STRIKE)
    || Boolean(leaderControl(enc, actor) && queuedSkill(enc, actor, YOUMUU_STRIKE));
  if (manual && !enc.queuedSkills.some((cue) => cue.actorId === actor.id && cue.skillId === YOUMUU_STRIKE)) return false;
  const dash = planYoumuu(enc, actor, target);
  if (!dash || (!manual && !enemiesOf(enc, actor).some((foe) =>
    inYoumuuSquare(dash.to, foe.pos) && lineClear(enc.room, dash.to, foe.pos)))) return false;
  if (manual && !consumeQueuedSkill(enc, actor, YOUMUU_STRIKE)) return false;
  faceToward(enc, actor, target.pos);
  startAttack(enc, actor, target, YOUMUU_STRIKE);
  return true;
}

function castingSpell(actor: Combatant, skillId: string | null): boolean {
  if (!skillId) return Boolean(actor.caster || actor.bard || actor.anim === AEGIS_SAGE_ANIM || isLanternClass(actor.anim.id));
  return skillId !== 'alchemist-potion-pitcher' && (SKILL_COMBAT_BY_ID[skillId]?.damageType === 'magic'
    || Boolean(actor.caster) || isLanternClass(actor.anim.id) || actor.anim === AEGIS_SAGE_ANIM);
}

function newSkillHooks(enc: Encounter): NewSkillHooks {
  return {
    alive: living, enemy: canAttack,
    clear: (a, b) => lineClear(enc.room, a, b),
    hit: (actor, id, target, skillId, damage, projectile, secondary) => {
      const barrier = actor.boss === null && AREA_SKILLS.has(skillId) && barrierAt(enc, target);
      const result = applyHit(enc, actor.id, id, target, { ...actor.stats, damage, projectile }, undefined, skillId, secondary);
      return !!result && !result.immune && !barrier;
    },
    heal: (actor, target, amount, skillId) => {
      const healed = applyOutgoingHeal(enc, actor, target, amount);
      if (healed <= 0) return false;
      enc.events.push({ t: enc.timeMs, type: 'heal', healId: enc.nextEffectId++, source: actor.id, target: target.id,
        skillId, amount: healed, hpAfter: target.hp });
      return true;
    },
    tryFreeze: (actor, target, ms, skillId, chancePct) => canApplyHardCc(enc, target, ms, skillId)
      && rollCombatChance(enc, chancePct) && applyFreeze(enc, actor.id, target, ms, skillId),
    launch: (target, ms, skillId) => {
      if (!canApplyHardCc(enc, target, ms, skillId)) return false;
      target.attack = null;
      setState(target, 'idle');
      const until = enc.timeMs + ms;
      (target.newSkillStatus ??= {}).airborneUntil = until;
      target.stunResistUntilMs = until + SKILL_CAPS.ccImmunityMs;
      return true;
    },
    interrupt: (target) => { target.attack = null; setState(target, 'idle'); },
    isSpell: castingSpell,
    spellSocket: (target) => {
      if (!target.attack) return undefined;
      const time = attackClipTime(target.attack);
      if (target.caster) {
        const kit = CASTER_KITS[target.caster];
        const grip = kit.grips[target.facing].attack[frameAt(kit.anim.clips.attack, time)];
        if (!grip) return undefined;
        const a = grip.angleDegrees * Math.PI / 180;
        const u = (kit.wand.spellOrigin.x - kit.wand.cuffPivot.x) * (grip.flipX ? -1 : 1);
        const v = kit.wand.spellOrigin.y - kit.wand.cuffPivot.y;
        return { x: grip.x + u * Math.cos(a) - v * Math.sin(a), y: grip.y + u * Math.sin(a) + v * Math.cos(a) };
      }
      if (isLanternClass(target.anim.id)) {
        const kit = LANTERN_KITS[target.anim.id];
        const action = lanternAction(target.anim.id, target.attack.skillId);
        const clip = kit.clips[action];
        const pose = clip && kit.sockets[target.facing][action]?.[frameAt(clip, time)];
        return pose?.spellOrigin ?? pose?.equipmentTip;
      }
      return undefined;
    },
  };
}

function resolveCue(enc: Encounter, actor: Combatant, atk: AttackInProgress, target: Combatant): void {
  const fieldAim = atk.fieldAim ? { pos: atk.fieldAim } : target;
  if (atk.skillId && NEW_ACTIVE_IDS.has(atk.skillId)) {
    releaseNewSkill(enc, newSkillHooks(enc), actor, atk, target, atk.skillId);
    return;
  }
  if (atk.skillId && actor.skillPower['dragoon-dragons-blood'] && actor.hp * 2 <= actor.stats.maxHp) {
    emitNewSkillFx(enc, 'dragons-blood/halberd-release-glint', actor.pos, { source: actor.id, facing: actor.facing, height: 25,
      strength: Math.max(0, 1 - (actor.hp - 1) * 2 / actor.stats.maxHp) });
  }
  if (isLanternClass(actor.anim.id)) {
    const kit = LANTERN_KITS[actor.anim.id];
    const action = lanternAction(actor.anim.id, atk.skillId);
    releaseLantern(enc, lanternHooks, actor, target, atk,
      kit.sockets[actor.facing][action]?.[kit.clips[action]?.impactIndex ?? 0]?.spellOrigin ?? undefined);
    return;
  }
  if (actor.summon) {
    summonAttack(enc, lanternHooks, actor, target, atk.id);
    return;
  }
  const hit = (foe: Combatant, offense: Parameters<typeof applyHit>[4]) =>
    applyContactHits(skillHitCount(atk.skillId ?? actor.basicSkillId), enc, actor.id, atk.id, foe, offense, undefined, atk.skillId ?? undefined);
  const power = (id: string) => actor.skillPower[id] ?? 1;
  switch (atk.skillId) {
    case SAGE.downpour:
    case SAGE.imprisonment:
    case SAGE.ward:
      releaseSageSkill(enc, actor, atk, target, atk.skillId);
      return;
    case SWORD_SLASH:
      actor.swordSlashUntilMs = enc.timeMs + SWORD_SLASH_COMBAT.durationMs;
      return;
    case 'warden-tempered-strike': {
      const dmg = Math.round(actor.stats.damage * SKILL_TUNING.temperedStrike.damageMul * power(atk.skillId));
      hit(target, { ...actor.stats, damage: dmg });
      return;
    }
    case OATHBLADE_FLURRY: {
      // 3 rapid frontal slashes (3 x 60% ATK) rolling crits independently; >=1 crit reduces Sword Slash CD by 2s (max 1/cast).
      const dmg = Math.max(1, Math.round(actor.stats.damage * WARDEN_REWORK.flurryStrikeAtkMul * power(atk.skillId)));
      const targets = enemiesOf(enc, actor).filter((e) =>
        dist(actor.pos, e.pos) <= WARDEN_REWORK.flurryRange + 0.05
        && (e.id === target.id || inCone(actor, fieldAim, e, WARDEN_REWORK.flurryRange + 0.05, 0.0)),
      );
      const evStart = enc.events.length;
      for (let s = 0; s < WARDEN_REWORK.flurryStrikes; s++) {
        const strikeAttackId = s === 0 ? atk.id : enc.nextAttackId++;
        for (const e of targets) {
          if (!living(e)) continue;
          applyHit(enc, actor.id, strikeAttackId, e, { ...actor.stats, damage: dmg }, undefined, atk.skillId);
        }
      }
      let anyCrit = false;
      for (let i = evStart; i < enc.events.length; i++) {
        const ev = enc.events[i];
        if (ev.type === 'hit' && ev.skillId === OATHBLADE_FLURRY && ev.critical) {
          anyCrit = true;
          break;
        }
      }
      let refundMs = 0;
      if (anyCrit) {
        const st = actor.skillStates?.find((x) => x.skillId === SWORD_SLASH)
          ?? actor.unequippedSkillCooldowns?.get(SWORD_SLASH);
        if (st && st.remainingMs > 0) {
          refundMs = Math.min(st.remainingMs, WARDEN_REWORK.flurrySwordSlashRefundMs);
          st.remainingMs = Math.max(0, st.remainingMs - WARDEN_REWORK.flurrySwordSlashRefundMs);
        }
      }
      enc.events.push({ t: enc.timeMs, type: 'oathblade-flurry', source: actor.id, facing: actor.facing, anyCrit, refundMs });
      return;
    }
    case 'warden-moon-slice': {
      const t = SKILL_TUNING.moonSlice;
      const dmg = Math.round(actor.stats.damage * t.damageMul * power(atk.skillId));
      enc.events.push({ t: enc.timeMs, type: 'moon-slice', source: actor.id, facing: actor.facing });
      for (const e of enemiesOf(enc, actor)) {
        if (inCone(actor, fieldAim, e, t.rangeTiles, t.coneDotMin)) {
          hit(e, { ...actor.stats, damage: dmg });
        }
      }
      return;
    }
    case 'wizard-firebolt': {
      const t = SKILL_TUNING.firebolt;
      const boltDmg = Math.round((t.base + actor.stats.magicAttack * t.matk) * power(atk.skillId));
      releaseProjectile(enc, actor, atk, target, {
        visual: 'firebolt', skillId: atk.skillId, speed: t.speed, undeadMul: 1,
        damage: boltDmg,
      });
      if (actor.equippedWeaponId === CINDERHEART_CATACLYSM.weaponId) {
        (enc.pendingCinderheartBlasts ??= []).push({
          source: actor.id,
          center: { ...target.pos },
          dueMs: enc.timeMs + CINDERHEART_CATACLYSM.delayMs,
          damage: Math.max(1, Math.round(boltDmg * CINDERHEART_CATACLYSM.baseCoefPct)),
        });
      }
      return;
    }
    case BLESSING_ID: {
      const blessDurMul = actor.equippedWeaponId === 'frost-glass-sanctuary-rod' ? 1.25 : 1;
      const untilMs = enc.timeMs + Math.round(BLESSING_DURATION_MS * blessDurMul);
      const bonuses = blessingAtRank(actor.blessingRank ?? 1);
      const targets = [];
      for (const ally of supportAllies(enc, actor)) {
        ally.blessing = { source: actor.id, untilMs, ...bonuses };
        targets.push(ally.id);
      }
      enc.events.push({ t: enc.timeMs, type: 'priest-blessing', source: actor.id, targets, untilMs });
      return;
    }
    case 'wizard-storm-rain':
    case 'wizard-meteor-storm': {
      const stormSkillId = atk.skillId === 'wizard-meteor-storm' ? 'wizard-meteor-storm' : 'wizard-storm-rain';
      const t = stormSkillId === 'wizard-meteor-storm' ? SKILL_TUNING.meteorStorm : SKILL_TUNING.stormRain;
      const st = atk.stormTarget ?? (() => {
        const c = { gx: Math.floor(target.pos.gx), gy: Math.floor(target.pos.gy) };
        const cells = skillAreaCells(t.spread, target.pos);
        const id = enc.nextEffectId++;
        const center = { gx: c.gx + 0.5, gy: c.gy + 0.5 };
        enc.events.push({ t: enc.timeMs, type: 'storm-mark', stormId: id, source: actor.id, skillId: stormSkillId, center, cells });
        return { id, center, cells };
      })();
      const storm: StormField = {
        id: st.id, source: actor.id, skillId: stormSkillId, cells: st.cells,
        nextVolleyMs: enc.timeMs + t.warningMs, volleysLeft: t.volleys, volley: 0,
        volleyIntervalMs: t.volleyIntervalMs,
        damage: Math.round((t.base + actor.stats.magicAttack * t.matk) * power(atk.skillId)),
        critChancePct: actor.stats.critChancePct, critDamagePct: actor.stats.critDamagePct, attackId: atk.id,
      };
      enc.storms.push(storm);
      if (atk.stormTarget) {
        enc.events.push({ t: enc.timeMs, type: 'storm-mark', stormId: storm.id, source: actor.id, skillId: stormSkillId, center: st.center, cells: st.cells });
      }
      return;
    }
    case 'priest-guardian-angel': {
      if (!living(target) || target.hp <= 0 || target.exitPath) return;
      const untilMs = enc.timeMs + skillStatusEffect(atk.skillId).durationMs;
      target.guardianAngelUntilMs = untilMs;
      enc.events.push({ t: enc.timeMs, type: 'guardian-angel', target: target.id, untilMs });
      return;
    }
    case 'rogue-killing-intent': {
      actor.killingIntentUntilMs = enc.timeMs + skillStatusEffect(atk.skillId).durationMs;
      enc.events.push({ t: enc.timeMs, type: 'killing-intent', actor: actor.id });
      return;
    }
    case 'priest-mend': {
      const t = SKILL_TUNING.mend;
      const mendMul = actor.equippedWeaponId === 'mirebloom-staff-wand' ? 1.2 : 1;
      const heal: PendingHeal = {
        id: enc.nextEffectId++, source: actor.id, target: target.id,
        amount: Math.round((t.base + actor.stats.magicAttack * t.matk) * power(atk.skillId) * mendMul),
        dueMs: enc.timeMs + t.travelMs,
      };
      enc.pendingHeals.push(heal);
      enc.events.push({ t: enc.timeMs, type: 'mend-release', healId: heal.id, source: actor.id, target: target.id, arriveMs: heal.dueMs });
      return;
    }
    case 'bard-battle-song': {
      const t = SKILL_TUNING.battleSong;
      const untilMs = enc.timeMs + t.durationMs;
      const allies = skillAllies(enc, actor.team);
      const targets: string[] = [];
      for (const ally of allies) {
        ally.songBuff = {
          attackSpeedPct: t.attackSpeedPct,
          castSpeedPct: t.castSpeedPct,
          untilMs,
        };
        targets.push(ally.id);
      }
      if (actor.equippedWeaponId === HARMONIC_RESONANCE.weaponId) {
        const resUntil = enc.timeMs + HARMONIC_RESONANCE.durationMs;
        for (const ally of allies) {
          ally.harmonicResonanceUntilMs = Math.max(ally.harmonicResonanceUntilMs ?? 0, resUntil);
        }
        enc.events.push({ t: enc.timeMs, type: 'harmonic-resonance', source: actor.id, targets, untilMs: resUntil });
      }
      triggerInspiringAura(enc, actor, allies);
      enc.events.push({ t: enc.timeMs, type: 'battle-song', source: actor.id, targets, untilMs });
      return;
    }
    case TEMPO_BREAK: {
      const p = power(atk.skillId);
      const dmg = Math.round(actor.stats.magicAttack * BARD_REWORK.tempoBreakMatkMul * p);
      const untilMs = enc.timeMs + BARD_REWORK.tempoBreakDurationMs;
      const center = { ...fieldAim.pos };
      const hitIds: string[] = [];
      for (const e of enemiesOf(enc, actor)) {
        if (dist(center, e.pos) > BARD_REWORK.tempoBreakRadius + 0.05) continue;
        applyHit(enc, actor.id, atk.id, e, { ...actor.stats, damage: dmg }, undefined, atk.skillId);
        if (living(e)) {
          const aspdCutPct = e.boss ? BARD_REWORK.tempoBreakBossAspdCutPct : BARD_REWORK.tempoBreakAspdCutPct;
          const castCutPct = e.boss ? BARD_REWORK.tempoBreakBossCastCutPct : BARD_REWORK.tempoBreakCastCutPct;
          e.tempoBreak = { untilMs, aspdCutPct, castCutPct };
          hitIds.push(e.id);
        }
      }
      enc.events.push({ t: enc.timeMs, type: 'tempo-break-cast', source: actor.id, center, targets: hitIds, untilMs });
      return;
    }
    case 'bard-discord': {
      const t = SKILL_TUNING.discord;
      const p = power(atk.skillId);
      releaseProjectile(enc, actor, atk, target, {
        visual: 'discord', skillId: atk.skillId, speed: t.speed, undeadMul: 1,
        damage: Math.round((t.base + actor.stats.magicAttack * t.matk) * p),
        debuff: { reductionPct: t.outgoingDamageReductionPct, durationMs: t.durationMs },
      });
      return;
    }
    case 'bard-resonant-chord': {
      const t = SKILL_TUNING.resonantChord;
      const p = power(atk.skillId);
      const dmg = Math.round((t.base + actor.stats.magicAttack * t.matk) * p);
      const untilMs = enc.timeMs + t.durationMs;
      const center = { ...fieldAim.pos };
      enc.events.push({ t: enc.timeMs, type: 'resonant-chord', source: actor.id, center });
      const hits = enemiesOf(enc, actor)
        .filter((e) => inSkillArea('bard-resonant-chord', center, e.pos))
        .sort((a, b) => dist(center, a.pos) - dist(center, b.pos))
        .slice(0, t.maxTargets);
      for (const e of hits) {
        const hasOwnDiscord = (e.bardDiscordBy?.get(actor.id) ?? 0) > enc.timeMs;
        const hitDmg = hasOwnDiscord ? Math.round(dmg * (1 + BARD_REWORK.resonantDiscordBonusFrac)) : dmg;
        applyHit(enc, actor.id, atk.id, e, { ...actor.stats, damage: hitDmg }, undefined, atk.skillId);
        if (living(e)) {
          const curPct = e.discordDebuff && enc.timeMs <= e.discordDebuff.untilMs ? e.discordDebuff.reductionPct : 0;
          e.discordDebuff = { reductionPct: Math.max(curPct, t.outgoingDamageReductionPct), untilMs: Math.max(e.discordDebuff?.untilMs ?? 0, untilMs) };
          enc.events.push({ t: enc.timeMs, type: 'discord-debuff', source: actor.id, target: e.id, untilMs });
        }
      }
      return;
    }
    case 'merchant-appraise-weakness': {
      const t = SKILL_TUNING.appraiseWeakness;
      const bonusPct = Math.round(t.bonusDamagePct * power(atk.skillId));
      const untilMs = enc.timeMs + t.durationMs;
      target.appraiseMark = { bonusPct, untilMs };
      enc.events.push({ t: enc.timeMs, type: 'appraise-mark', source: actor.id, target: target.id, bonusPct, untilMs });
      return;
    }
    case 'merchant-coin-burst': {
      const t = SKILL_TUNING.coinBurst;
      const dmg = Math.round(actor.stats.damage * t.damageMul * power(atk.skillId));
      hit(target, { ...actor.stats, damage: dmg });
      if (applyStun(enc, target, t.stunMs)) {
        enc.events.push({ t: enc.timeMs, type: 'coin-burst', source: actor.id, target: target.id, stunUntilMs: target.stunUntilMs! });
      }
      return;
    }
    case 'merchant-greataxe-cleave': {
      const t = SKILL_TUNING.greataxeCleave;
      const dmg = Math.round(actor.stats.damage * t.damageMul * power(atk.skillId));
      enc.events.push({ t: enc.timeMs, type: 'greataxe-cleave', source: actor.id, facing: actor.facing });
      for (const e of enemiesOf(enc, actor)) {
        if (inCone(actor, fieldAim, e, t.rangeTiles, t.coneDotMin)) {
          hit(e, { ...actor.stats, damage: dmg });
        }
      }
      return;
    }
    case 'rogue-backstab': {
      const t = SKILL_TUNING.backstab;
      const empowered = (actor.deathsFeintEmpowerUntilMs ?? 0) > enc.timeMs;
      const bonusAtk = empowered ? actor.stats.damage * 0.25 : 0;
      const dmg = Math.round(actor.stats.damage * t.damageMul * power(atk.skillId) + bonusAtk);
      const res = hit(target, {
        ...actor.stats, damage: dmg, critDamagePct: actor.stats.critDamagePct + t.critDamageBonusPct,
      });
      if (empowered && res && !res.immune) actor.deathsFeintEmpowerUntilMs = undefined;
      return;
    }
    case 'rogue-fan-of-knives': {
      const t = SKILL_TUNING.fanOfKnives;
      const dmg = Math.round(actor.stats.damage * t.damageMul * power(atk.skillId));
      enc.events.push({ t: enc.timeMs, type: 'fan-of-knives', source: actor.id });
      const hits = enemiesOf(enc, actor)
        .filter((e) => inSkillArea('rogue-fan-of-knives', actor.pos, e.pos))
        .sort((a, b) => dist(actor.pos, a.pos) - dist(actor.pos, b.pos))
        .slice(0, t.maxTargets);
      for (const e of hits) {
        applyHit(enc, actor.id, atk.id, e, { ...actor.stats, damage: dmg }, undefined, atk.skillId);
      }
      return;
    }
    case 'ninja-shuriken-fan': {
      const t = SKILL_TUNING.shurikenFan;
      const dmg = Math.round(actor.stats.damage * t.damageMul * power(atk.skillId));
      const targets = enemiesOf(enc, actor)
        .filter((enemy) => inSkillArea('ninja-shuriken-fan', actor.pos, enemy.pos))
        .sort((a, b) => dist(actor.pos, a.pos) - dist(actor.pos, b.pos))
        .slice(0, t.count);
      for (const e of targets) {
        releaseProjectile(enc, actor, atk, e, { visual: 'shuriken', skillId: atk.skillId, speed: t.speed, undeadMul: 1, damage: dmg });
      }
      return;
    }
    case 'ninja-shadow-star': {
      const t = SKILL_TUNING.shadowStar;
      const p = power(atk.skillId);
      const dmg = Math.round(actor.stats.damage * t.damageMul * p);
      releaseProjectile(enc, actor, atk, target, {
        visual: 'shadow-star', skillId: atk.skillId, speed: t.speed, undeadMul: 1, damage: dmg,
        bleed: { damage: Math.round(t.bleedDamage * p), durationMs: t.bleedDurationMs },
      });
      return;
    }
    case THUNDER_SEAL: {
      const t = SKILL_TUNING.thunderSeal;
      const p = power(atk.skillId);
      const dmg = Math.max(1, Math.round(actor.stats.magicAttack * t.damageMul * p));
      const sealUntilMs = enc.timeMs + t.sealDurationMs;
      enc.events.push({
        t: enc.timeMs, type: 'thunder-seal-cast',
        source: actor.id, target: target.id, at: { ...target.pos }, untilMs: sealUntilMs,
      });
      const res = applyHit(enc, actor.id, atk.id, target, { ...actor.stats, damage: dmg }, undefined, atk.skillId);
      if (res && !res.immune && living(target)) {
        target.thunderSeal = { sourceId: actor.id, untilMs: sealUntilMs, power: p };
        target.thunderSealSlowUntilMs = Math.max(target.thunderSealSlowUntilMs ?? 0, enc.timeMs + t.slowMs);
      }
      return;
    }
    case 'brawler-flurry-of-blows': {
      const t = SKILL_TUNING.flurry;
      const dmg = Math.round(actor.stats.damage * t.damageMul * power(atk.skillId));
      applyHit(enc, actor.id, atk.id, target, { ...actor.stats, damage: dmg }, undefined, atk.skillId);
      if (actor.equippedWeaponId === 'rimeclaw-wraps') {
        gainBrawlerMomentum(actor, enc.timeMs, 1);
      }
      return;
    }
    case 'brawler-spinning-kick': {
      const t = SKILL_TUNING.spinningKick;
      const dmg = Math.round(actor.stats.damage * t.damageMul * power(atk.skillId));
      enc.events.push({ t: enc.timeMs, type: 'spinning-kick', actor: actor.id });
      for (const e of enemiesOf(enc, actor)) {
        if (inSkillArea('brawler-spinning-kick', actor.pos, e.pos)) {
          if (e.attack && e.boss === null) e.attack = null;
          hit(e, { ...actor.stats, damage: dmg });
        }
      }
      return;
    }
    case METEOR_KNUCKLE: {
      const p = power(atk.skillId);
      const consumed = Math.max(BRAWLER_REWORK.meteorMinStacks, brawlerMomentumCount(actor, enc.timeMs));
      actor.brawlerMomentum = null;
      refundBrawlerMomentumMp(actor, consumed);
      const dmg = Math.round(
        actor.stats.damage * BRAWLER_REWORK.meteorBaseAtkMul * p
        + actor.stats.damage * BRAWLER_REWORK.meteorPerStackAtkMul * consumed,
      );
      const center = { ...fieldAim.pos };
      enc.events.push({ t: enc.timeMs, type: 'meteor-knuckle', source: actor.id, at: center, stacks: consumed });
      for (const e of enemiesOf(enc, actor)) {
        if (dist(center, e.pos) <= BRAWLER_REWORK.meteorRadius + 0.05) {
          hit(e, { ...actor.stats, damage: dmg });
          if (consumed >= BRAWLER_REWORK.maxMomentum && living(e) && !e.boss) {
            applyStun(enc, e, BRAWLER_REWORK.meteorMaxStackStunMs, METEOR_KNUCKLE);
          }
        }
      }
      if (consumed >= BRAWLER_REWORK.maxMomentum && actor.equippedWeaponId === RELENTLESS_COMBINATION.weaponId && target) {
        const punchDmg = Math.max(1, Math.round(dmg * RELENTLESS_COMBINATION.damagePct));
        for (const delay of RELENTLESS_COMBINATION.delaysMs) {
          (enc.pendingRelentlessPunches ??= []).push({
            source: actor.id,
            attackId: atk.id,
            targetId: target.id,
            dueMs: enc.timeMs + delay,
            damage: punchDmg,
          });
        }
      }
      return;
    }
    case COMET_DRIVE: {
      const p = power(atk.skillId);
      const from = { ...actor.pos };
      const curMomentum = brawlerMomentumCount(actor, enc.timeMs);
      const meteorState = actor.skillStates?.find((s) => s.skillId === METEOR_KNUCKLE);
      const meteorOnCdOrMissing = !meteorState || meteorState.remainingMs > 0;
      const empowered = curMomentum >= BRAWLER_REWORK.cometEmpowerCost && meteorOnCdOrMissing;
      if (empowered && actor.brawlerMomentum) {
        actor.brawlerMomentum.stacks = Math.max(0, actor.brawlerMomentum.stacks - BRAWLER_REWORK.cometEmpowerCost);
        refundBrawlerMomentumMp(actor, BRAWLER_REWORK.cometEmpowerCost);
      }
      // Dash up to 3.5 tiles toward target (never knocks enemies away)
      const d = dist(actor.pos, target.pos);
      if (atk.fieldAim && walkSegmentClear(actor.pos, atk.fieldAim, cell => isFloor(enc.room, cell), actor.anim.footprintTiles)) {
        actor.pos = { ...atk.fieldAim };
      } else if (d > 0.9) {
        const step = Math.min(BRAWLER_REWORK.cometMaxDashTiles, d - 0.75);
        const dest = {
          gx: actor.pos.gx + ((target.pos.gx - actor.pos.gx) / d) * step,
          gy: actor.pos.gy + ((target.pos.gy - actor.pos.gy) / d) * step,
        };
        if (enc.room.walls.length === 0 || isFloor(enc.room, cellOf(dest))) {
          actor.pos = dest;
        }
      }
      const center = { ...target.pos };
      enc.events.push({ t: enc.timeMs, type: 'comet-drive', source: actor.id, from, to: { ...actor.pos }, empowered });
      const dmg = Math.round(
        actor.stats.damage * BRAWLER_REWORK.cometBaseAtkMul * p
        + (empowered ? actor.stats.damage * BRAWLER_REWORK.cometEmpowerBonusAtkMul : 0),
      );
      let landed = false;
      for (const e of enemiesOf(enc, actor)) {
        if (dist(center, e.pos) <= BRAWLER_REWORK.cometRadius + 0.05) {
          const res = applyHit(enc, actor.id, atk.id, e, { ...actor.stats, damage: dmg }, undefined, COMET_DRIVE);
          if (res && !res.immune && res.hpLost > 0) landed = true;
          if (empowered && living(e) && !e.boss && e.attack) {
            e.attack = null;
          }
        }
      }
      if (!empowered && landed) {
        gainBrawlerMomentum(actor, enc.timeMs, BRAWLER_REWORK.skillGain, atk.id);
      }
      return;
    }
    case 'crusader-enrage-call': {
      const t = SKILL_TUNING.enrageCall;
      const untilMs = enc.timeMs + t.durationMs;
      actor.crusaderDr = { reduction: Math.min(SKILL_CAPS.tauntDr, t.damageReduction), untilMs };
      const targets: string[] = [];
      for (const e of enemiesOf(enc, actor)) {
        if (inSkillArea('crusader-enrage-call', actor.pos, e.pos)) {
          if (!e.boss) e.taunt = { targetId: actor.id, untilMs };
          targets.push(e.id);
        }
      }
      enc.events.push({ t: enc.timeMs, type: 'enrage-call', source: actor.id, targets, untilMs });
      return;
    }
    case 'crusader-judgement-smite': {
      const t = SKILL_TUNING.judgementSmite;
      const undead = target.monster !== null && UNDEAD.has(target.monster);
      const dmg = Math.max(1, Math.round(actor.stats.magicAttack * t.damageMul * (undead ? t.undeadMul : 1) * power(atk.skillId)));
      hit(target, { ...actor.stats, damage: dmg });
      return;
    }
    case AEGIS_REPRISAL: {
      const p = power(atk.skillId);
      const maxStore = Math.max(1, Math.round(actor.stats.maxHp * CRUSADER_REWORK.retributionMaxHpFrac));
      const stored = actor.crusaderRetribution && actor.crusaderRetribution.untilMs > enc.timeMs
        ? actor.crusaderRetribution.amount : 0;
      actor.crusaderRetribution = null;
      const basePart = actor.stats.damage * CRUSADER_REWORK.reprisalBaseAtkMul * p;
      const bonusRaw = actor.stats.maxHp * CRUSADER_REWORK.reprisalMaxHpFrac + stored * CRUSADER_REWORK.reprisalStoredShare;
      const bonusCapped = Math.min(bonusRaw, actor.stats.damage * CRUSADER_REWORK.reprisalBonusAtkCapMul);
      const dmg = Math.round(basePart + bonusCapped);
      enc.events.push({ t: enc.timeMs, type: 'aegis-reprisal', source: actor.id, at: { ...actor.pos }, storedRatio: Math.min(1, stored / maxStore) });
      for (const e of enemiesOf(enc, actor)) {
        if (dist(actor.pos, e.pos) <= CRUSADER_REWORK.reprisalRadius + 0.05) {
          const res = applyHit(enc, actor.id, atk.id, e, { ...actor.stats, damage: dmg }, undefined, AEGIS_REPRISAL);
          if (res && !res.immune && living(e)) {
            e.aegisPhysWeakenUntilMs = Math.max(e.aegisPhysWeakenUntilMs ?? 0, enc.timeMs + CRUSADER_REWORK.reprisalPhysWeakenMs);
          }
        }
      }
      return;
    }
    case 'gunner-buckshot-blast': {
      const t = SKILL_TUNING.buckshot;
      const dmg = Math.round(actor.stats.damage * t.damageMul * power(atk.skillId));
      enc.events.push({ t: enc.timeMs, type: 'buckshot-blast', source: actor.id, shot: gunnerShotCue(actor, atk) });
      const hits = enemiesOf(enc, actor)
        .filter((e) => inSkillArea('gunner-buckshot-blast', actor.pos, e.pos))
        .sort((a, b) => dist(actor.pos, a.pos) - dist(actor.pos, b.pos))
        .slice(0, t.maxTargets);
      for (const e of hits) {
        const d = dist(actor.pos, e.pos);
        if (!immovable(e) && !e.soulBurst?.cast && (e.deathCarouselUntilMs ?? 0) <= enc.timeMs && (e.heavenFistUntilMs ?? 0) <= enc.timeMs && d > 1e-6) {
          const nx = e.pos.gx + ((e.pos.gx - actor.pos.gx) / d) * t.knockbackTiles;
          const ny = e.pos.gy + ((e.pos.gy - actor.pos.gy) / d) * t.knockbackTiles;
          if (enc.room.walls.length === 0 || isFloor(enc.room, cellOf({ gx: nx, gy: ny }))) {
            e.pos = { gx: nx, gy: ny };
          }
        }
        applyHit(enc, actor.id, atk.id, e, { ...actor.stats, damage: dmg }, undefined, atk.skillId);
      }
      return;
    }
    case DEADEYE_CANNON: {
      const carts = actor.gunnerCartridges ?? GUNNER_REWORK.startingCartridges;
      const empowered = carts >= GUNNER_REWORK.deadeyeEmpowerCost;
      if (empowered) actor.gunnerCartridges = carts - GUNNER_REWORK.deadeyeEmpowerCost;
      const defBypassPct = empowered ? GUNNER_REWORK.deadeyeEmpoweredDefBypassPct : GUNNER_REWORK.deadeyeBaseDefBypassPct;
      const bonusCritDamagePct = empowered ? GUNNER_REWORK.deadeyeEmpoweredCritDmgBonusPct : 0;
      const dmg = Math.max(
        1,
        Math.round(
          actor.stats.damage * GUNNER_REWORK.deadeyeBaseAtkMul * power(atk.skillId)
          + (empowered ? actor.stats.damage * GUNNER_REWORK.deadeyeEmpoweredBonusAtkMul : 0),
        ),
      );
      enc.events.push({
        t: enc.timeMs, type: 'deadeye-fire',
        source: actor.id, target: target.id,
        from: { ...actor.pos }, to: { ...target.pos },
        empowered, shot: gunnerShotCue(actor, atk),
      });
      applyHit(
        enc, actor.id, atk.id, target,
        {
          ...actor.stats, damage: dmg, defBypassPct, bonusCritDamagePct,
          bypassGuard: true, forcedElement: 'neutral', projectile: true,
        },
        undefined, atk.skillId,
      );
      return;
    }
    case TRIGGER_RUSH: {
      const carts = actor.gunnerCartridges ?? GUNNER_REWORK.startingCartridges;
      const empowered = carts >= GUNNER_REWORK.triggerRushEmpowerCost;
      const bonusCart = actor.equippedWeaponId === 'twin-barrel-steppe-repeater' ? 1 : 0;
      const cartridgesLeft = Math.min(GUNNER_REWORK.maxCartridges, (empowered ? carts - GUNNER_REWORK.triggerRushEmpowerCost : carts) + bonusCart);
      actor.gunnerCartridges = cartridgesLeft;
      const untilMs = enc.timeMs + GUNNER_REWORK.triggerRushDurationMs;
      actor.triggerRush = {
        untilMs,
        followUpShots: empowered ? GUNNER_REWORK.triggerRushMaxFollowUps : 0,
        power: power(atk.skillId),
        echoedBasics: new Set<number>(),
      };
      if (actor.equippedWeaponId === OVERCLOCKED_BARRAGE.weaponId && target && living(target)) {
        const totalCoef = GUNNER_REWORK.triggerRushFollowUpAtkMul * GUNNER_REWORK.triggerRushMaxFollowUps;
        const dmg = Math.max(1, Math.round(actor.stats.damage * totalCoef * OVERCLOCKED_BARRAGE.baseCoefPct * power(atk.skillId)));
        for (let i = 1; i <= OVERCLOCKED_BARRAGE.bullets; i++) {
          (enc.pendingOverclockedBullets ??= []).push({
            source: actor.id,
            targetId: target.id,
            dueMs: enc.timeMs + i * OVERCLOCKED_BARRAGE.intervalMs,
            damage: dmg,
          });
        }
      }
      enc.events.push({
        t: enc.timeMs, type: 'trigger-rush-cast',
        actor: actor.id, untilMs, empowered, cartridgesLeft,
      });
      return;
    }
    case LANTERN_BULWARK: {
      // Fire AoE (2t radius): 100% ATK (rank-scaled) + min(80% DEF, 60% ATK) fixed before crit, 15% personal DR for 3s, 1.5s Taunt vs regular foes.
      const defBonus = Math.min((actor.stats.def ?? 0) * WARDEN_REWORK.bulwarkDefMul, actor.stats.damage * WARDEN_REWORK.bulwarkDefCapAtkMul);
      const dmg = Math.max(1, Math.round(actor.stats.damage * WARDEN_REWORK.bulwarkAtkMul * power(atk.skillId) + defBonus));
      const bulwarkDurMul = actor.equippedWeaponId === 'frostbite-gladius' ? 1.25 : 1;
      const untilMs = enc.timeMs + Math.round(WARDEN_REWORK.bulwarkDrMs * bulwarkDurMul);
      actor.wardenBulwarkDrUntilMs = Math.max(actor.wardenBulwarkDrUntilMs ?? 0, untilMs);
      const taunted: string[] = [];
      for (const e of enemiesOf(enc, actor)) {
        if (dist(actor.pos, e.pos) <= WARDEN_REWORK.bulwarkRadius + 0.05) {
          hit(e, { ...actor.stats, damage: dmg });
          if (living(e) && !e.boss && !immovable(e)) {
            e.taunt = { targetId: actor.id, untilMs: Math.max(e.taunt?.untilMs ?? 0, enc.timeMs + WARDEN_REWORK.bulwarkTauntMs) };
            taunted.push(e.id);
          }
        }
      }
      enc.events.push({ t: enc.timeMs, type: 'lantern-bulwark-cast', source: actor.id, at: { ...actor.pos }, untilMs, taunted });
      return;
    }
    case 'warden-shielded-lunge': {
      const t = SKILL_TUNING.shieldedLunge;
      const d = dist(actor.pos, target.pos);
      if (d > 1.0) {
        const dest = { gx: target.pos.gx - ((target.pos.gx - actor.pos.gx) / d) * 0.7, gy: target.pos.gy - ((target.pos.gy - actor.pos.gy) / d) * 0.7 };
        if (enc.room.walls.length === 0 || isFloor(enc.room, cellOf(dest))) actor.pos = dest;
      }
      const defBonus = Math.min((actor.stats.def ?? 0) * WARDEN_REWORK.lungeDefMul, actor.stats.damage * WARDEN_REWORK.lungeDefCapAtkMul);
      const dmg = Math.max(1, Math.round(actor.stats.damage * t.damageMul * power(atk.skillId) + defBonus));
      actor.wardenBulwarkDrUntilMs = Math.max(actor.wardenBulwarkDrUntilMs ?? 0, enc.timeMs + WARDEN_REWORK.bulwarkDrMs);
      hit(target, { ...actor.stats, damage: dmg });
      if (actor.equippedWeaponId === EMBERGLASS_RETALIATION.weaponId) {
        actor.emberglassDrUntilMs = Math.max(actor.emberglassDrUntilMs ?? 0, enc.timeMs + EMBERGLASS_RETALIATION.drMs);
        (enc.pendingEmberglassSlashes ??= []).push({
          source: actor.id,
          targetId: target.id,
          dueMs: enc.timeMs + EMBERGLASS_RETALIATION.delayMs,
          damage: Math.max(1, Math.round(dmg * EMBERGLASS_RETALIATION.damagePct)),
        });
      }
      return;
    }
    case 'wizard-ignite': {
      const t = SKILL_TUNING.ignite;
      const p = power(atk.skillId);
      releaseProjectile(enc, actor, atk, target, {
        visual: 'firebolt', skillId: atk.skillId, speed: t.speed, undeadMul: 1,
        damage: Math.round((t.base + actor.stats.magicAttack * t.matk) * p),
        bleed: { damage: Math.max(1, Math.round(actor.stats.magicAttack * t.burnMatkMul * p)), durationMs: t.burnDurationMs },
      });
      return;
    }
    case 'wizard-frost-nova': {
      const t = SKILL_TUNING.frostNova;
      const dmg = Math.round((t.base + actor.stats.magicAttack * t.matk) * power(atk.skillId));
      enc.events.push({ t: enc.timeMs, type: 'resonant-chord', source: actor.id, center: { ...actor.pos } });
      for (const e of enemiesOf(enc, actor)) {
        if (inSkillArea('wizard-frost-nova', actor.pos, e.pos)) {
          hit(e, { ...actor.stats, damage: dmg });
          if (living(e)) {
            const status = skillStatusEffect('wizard-frost-nova');
            const slowPct = e.boss ? t.bossSlowPct : Math.round(100 * status.value);
            e.enchantFrost = { slowPct, untilMs: enc.timeMs + t.durationMs };
          }
        }
      }
      return;
    }
    case 'priest-purifying-light': {
      const t = SKILL_TUNING.purifyingLight;
      const p = power(atk.skillId);
      const healAmt = Math.round((t.base + actor.stats.magicAttack * t.matk) * p);
      const healed = applyOutgoingHeal(enc, actor, target, healAmt);
      const cleanseMax = SKILL_COMBAT_BY_ID['priest-purifying-light']?.extra.cleanseCount ?? 2;
      for (let i = 0; i < cleanseMax; i++) {
        if (!cleanseOneDebuff(target, enc.timeMs)) break;
      }
      target.purifyingDrUntilMs = Math.max(target.purifyingDrUntilMs ?? 0, enc.timeMs + t.durationMs);
      triggerPriestDevotion(enc, actor, atk.id, healed);
      enc.events.push({ t: enc.timeMs, type: 'heal', healId: enc.nextEffectId++, source: actor.id, target: target.id, skillId: atk.skillId!, amount: healed, hpAfter: target.hp });
      return;
    }
    case 'priest-consecrated-nova': {
      const t = SKILL_TUNING.consecratedNova;
      const p = power(atk.skillId);
      const center = { ...fieldAim.pos };
      enc.events.push({ t: enc.timeMs, type: 'resonant-chord', source: actor.id, center });
      for (const e of enemiesOf(enc, actor)) {
        if (inSkillArea('priest-consecrated-nova', center, e.pos)) {
          const undead = e.monster !== null && UNDEAD.has(e.monster);
          const dmg = Math.round((t.base + actor.stats.magicAttack * t.matk) * (undead ? t.undeadMul : 1) * p);
          hit(e, { ...actor.stats, damage: dmg });
        }
      }
      return;
    }
    case 'bard-hymn-of-focus': {
      const t = SKILL_TUNING.hymnOfFocus;
      const durationMs = actor.equippedWeaponId === 'oakheart-mandolin'
        ? Math.round(t.durationMs * 1.25)
        : t.durationMs;
      const untilMs = enc.timeMs + durationMs;
      const allies = skillAllies(enc, actor.team);
      const targets: string[] = [];
      for (const ally of allies) {
        ally.focusBuff = { critChancePct: t.critChancePct, untilMs };
        targets.push(ally.id);
      }
      triggerInspiringAura(enc, actor, allies);
      enc.events.push({ t: enc.timeMs, type: 'battle-song', source: actor.id, targets, untilMs });
      return;
    }
    case 'merchant-bribe-distract': {
      const t = SKILL_TUNING.bribeDistract;
      const p = power(atk.skillId);
      const dmg = Math.round(actor.stats.damage * t.damageMul * p);
      hit(target, { ...actor.stats, damage: dmg });
      if (living(target)) {
        const untilMs = enc.timeMs + t.durationMs;
        target.discordDebuff = { reductionPct: Math.min(t.maxReductionPct, Math.round(t.reductionPct * p)), untilMs };
        enc.events.push({ t: enc.timeMs, type: 'discord-debuff', source: actor.id, target: target.id, untilMs });
      }
      return;
    }
    case 'merchant-heavy-overhead': {
      const t = SKILL_TUNING.heavyOverhead;
      const p = power(atk.skillId);
      const appraised = !!(target.appraiseMark && enc.timeMs <= target.appraiseMark.untilMs);
      const dmg = Math.round(actor.stats.damage * t.damageMul * (appraised ? 1 + t.appraisedBonusPct / 100 : 1) * p);
      const impactCenter = { ...target.pos };
      hit(target, { ...actor.stats, damage: dmg });
      if (living(target)) {
        const untilMs = enc.timeMs + t.durationMs;
        target.heavyOverheadDefUntilMs = Math.max(target.heavyOverheadDefUntilMs ?? 0, untilMs);
      }
      if (actor.equippedWeaponId === GOLDEN_CRUSHING_BLOW.weaponId) {
        (enc.pendingGoldenCrushing ??= []).push({
          source: actor.id,
          center: impactCenter,
          dueMs: enc.timeMs + GOLDEN_CRUSHING_BLOW.delayMs,
          damage: Math.max(1, Math.round(dmg * GOLDEN_CRUSHING_BLOW.damagePct)),
        });
      }
      return;
    }
    case 'rogue-venom-coating': {
      const t = SKILL_TUNING.venomCoating;
      const p = power(atk.skillId);
      const dmg = Math.round(actor.stats.damage * t.damageMul * p);
      const alreadyPoisoned = Boolean((target.bleed && target.bleed.untilMs > enc.timeMs) || (target.poison && target.poison.untilMs > enc.timeMs));
      applyHit(enc, actor.id, atk.id, target, { ...actor.stats, damage: dmg }, undefined, atk.skillId);
      if (living(target)) {
        if (alreadyPoisoned && actor.equippedWeaponId === VENOMFANG_RUPTURE.weaponId && enc.timeMs >= (actor.venomfangReadyAtMs ?? 0)) {
          actor.venomfangReadyAtMs = enc.timeMs + VENOMFANG_RUPTURE.icdMs;
          enc.events.push({ t: enc.timeMs, type: 'venomfang-rupture', source: actor.id, target: target.id, at: { ...target.pos } });
          applyHit(
            enc, actor.id, enc.nextAttackId++, target,
            { ...actor.stats, damage: Math.max(1, Math.round(dmg * VENOMFANG_RUPTURE.damagePct)), forcedElement: 'poison' },
            undefined, 'rogue-venomfang-rupture', true, false, false,
          );
        }
        if (living(target)) {
          const sameOwner = target.bleed?.source === actor.id && target.bleed?.skillId === 'rogue-venom-coating' && target.bleed.untilMs > enc.timeMs;
          const dotMul = actor.equippedWeaponId === 'toxic-crescent-blades' ? 1.25 : 1;
          target.bleed = {
            source: actor.id,
            skillId: atk.skillId ?? undefined,
            damage: Math.round(t.poisonDamage * p * dotMul),
            nextTickMs: sameOwner ? target.bleed!.nextTickMs : enc.timeMs + skillStatusEffect('rogue-venom-coating').tickMs,
            untilMs: enc.timeMs + t.durationMs,
          };
        }
      }
      return;
    }
    case 'rogue-shadow-step': {
      // Death's Feint: safe 1.25-tile sidestep away from melee threat, +20 pp evasion for 2.5s, +25% ATK on next successful Backstab within 4s.
      const dest = findDeathsFeintDest(enc, actor, target);
      if (dest) actor.pos = dest;
      const untilMs = enc.timeMs + 2500;
      actor.deathsFeintEvasionUntilMs = untilMs;
      actor.deathsFeintEmpowerUntilMs = enc.timeMs + 4000;
      enc.events.push({ t: enc.timeMs, type: 'evasion', actor: actor.id, untilMs, skillId: 'rogue-shadow-step' });
      return;
    }
    case SHADOW_CLONE_TECHNIQUE: {
      const t = SKILL_TUNING.shadowCloneTechnique;
      const durMul = actor.equippedWeaponId === 'frost-edge-throwing-glaive' ? 1.25 : 1;
      const untilMs = enc.timeMs + Math.round(t.durationMs * durMul);
      actor.shadowClones = {
        startedAt: enc.timeMs,
        untilMs,
        charges: t.maxReplications,
        power: power(atk.skillId),
        echoedAttackIds: new Set(),
      };
      enc.events.push({ t: enc.timeMs, type: 'shadow-clone-summon', actor: actor.id, untilMs });
      return;
    }
    case 'ninja-caltrops': {
      const t = SKILL_TUNING.caltrops;
      const dmg = Math.round(actor.stats.damage * t.damageMul * power(atk.skillId));
      enc.events.push({ t: enc.timeMs, type: 'fan-of-knives', source: actor.id });
      for (const e of enemiesOf(enc, actor)) {
        if (inSkillArea('ninja-caltrops', fieldAim.pos, e.pos)) {
          const res = hit(e, { ...actor.stats, damage: dmg });
          if (res && !res.immune && living(e)) {
            e.caltropsSlowUntilMs = Math.max(e.caltropsSlowUntilMs ?? 0, enc.timeMs + t.durationMs);
          }
        }
      }
      return;
    }
    case 'brawler-concussive-blow': {
      const t = SKILL_TUNING.concussiveBlow;
      const dmg = Math.round(actor.stats.damage * t.damageMul * power(atk.skillId));
      hit(target, { ...actor.stats, damage: dmg });
      if (applyStun(enc, target, t.stunMs)) {
        enc.events.push({ t: enc.timeMs, type: 'coin-burst', source: actor.id, target: target.id, stunUntilMs: target.stunUntilMs! });
      }
      return;
    }
    case IRON_REVERSAL: {
      const p = power(atk.skillId);
      const dur = actor.equippedWeaponId === 'stonehide-cestus'
        ? Math.round(BRAWLER_REWORK.ironReversalDurationMs * 1.25)
        : BRAWLER_REWORK.ironReversalDurationMs;
      const untilMs = enc.timeMs + dur;
      actor.songBuff = { attackSpeedPct: BRAWLER_REWORK.ironReversalAspdPct, castSpeedPct: 0, untilMs };
      actor.ironReversal = { untilMs, counterReady: true, power: p };
      enc.events.push({ t: enc.timeMs, type: 'iron-reversal-stance', actor: actor.id, untilMs });
      enc.events.push({ t: enc.timeMs, type: 'skill-cast', actor: actor.id, skillId: atk.skillId!, target: actor.id });
      return;
    }
    case SANCTIFIED_BASTION: {
      const p = power(atk.skillId);
      const id = enc.nextEffectId++;
      const untilMs = enc.timeMs + CRUSADER_REWORK.bastionDurationMs;
      (enc.sanctifiedBastions ??= []).push({
        id,
        sourceId: actor.id,
        team: actor.team,
        center: { ...actor.pos },
        startedAt: enc.timeMs,
        untilMs,
        power: p,
        pulsesFired: 0,
        cleansedAllies: new Set(),
      });
      enc.events.push({ t: enc.timeMs, type: 'sanctified-bastion-zone', id, source: actor.id, center: { ...actor.pos }, untilMs });
      stepCrusaderZones(enc);
      return;
    }
    case GUARDIANS_COVENANT: {
      const p = power(atk.skillId);
      const dur = actor.equippedWeaponId === 'sunlit-bastion-warhammer'
        ? Math.round(CRUSADER_REWORK.covenantDurationMs * 1.25)
        : CRUSADER_REWORK.covenantDurationMs;
      const untilMs = enc.timeMs + dur;
      const cap = Math.max(1, Math.round(actor.stats.maxHp * CRUSADER_REWORK.covenantInterceptCapFrac));
      actor.guardiansCovenant = {
        untilMs,
        power: p,
        remainingCap: cap,
        shieldedAllies: new Set(),
      };
      enc.events.push({ t: enc.timeMs, type: 'covenant-cast', actor: actor.id, untilMs });
      stepCrusaderZones(enc);
      return;
    }
    case DIVINE_RETRIBUTION:
      actor.divineWard = { startedAt: enc.timeMs, endsAt: enc.timeMs + DIVINE_WARD_STATUS.durationMs,
        reductionPct: Math.round(DIVINE_WARD_STATUS.value * power(DIVINE_RETRIBUTION)) };
      return;
    case 'crusader-divine-intervention': {
      const t = SKILL_TUNING.divineIntervention;
      const raw = Math.round(actor.stats.maxHp * t.shieldFraction);
      const cap = Math.round(target.stats.maxHp * t.recipientCapFraction);
      const amount = Math.max(1, Math.min(raw, cap));
      grantShield(enc, actor.id, target, atk.skillId!, amount, t.durationMs);
      return;
    }
    case 'gunner-incendiary-round': {
      const t = SKILL_TUNING.incendiaryRound;
      const p = power(atk.skillId);
      releaseProjectile(enc, actor, atk, target, {
        visual: 'bullet', skillId: atk.skillId, speed: t.speed, undeadMul: 1,
        damage: Math.round(actor.stats.damage * t.damageMul * p),
        bleed: { damage: Math.round(t.burnDamage * p), durationMs: t.burnDurationMs },
      });
      return;
    }
    case 'gunner-backstep-shot': {
      const t = SKILL_TUNING.backstepShot;
      enc.events.push({ t: enc.timeMs, type: 'gunner-backstep-fire', source: actor.id, shot: gunnerShotCue(actor, atk) });
      const dmg = Math.round(actor.stats.damage * t.damageMul * power(atk.skillId));
      hit(target, { ...actor.stats, damage: dmg });
      const d = dist(actor.pos, target.pos);
      if (d > 1e-6) {
        const ux = (target.pos.gx - actor.pos.gx) / d;
        const uy = (target.pos.gy - actor.pos.gy) / d;
        const back = { gx: actor.pos.gx - ux * t.retreatTiles, gy: actor.pos.gy - uy * t.retreatTiles };
        if (enc.room.walls.length === 0 || isFloor(enc.room, cellOf(back))) actor.pos = back;
        if (living(target)) {
          const kb = { gx: target.pos.gx + ux * t.knockbackTiles, gy: target.pos.gy + uy * t.knockbackTiles };
          if (!immovable(target) && !target.soulBurst?.cast && (target.deathCarouselUntilMs ?? 0) <= enc.timeMs && (target.heavenFistUntilMs ?? 0) <= enc.timeMs && (enc.room.walls.length === 0 || isFloor(enc.room, cellOf(kb)))) target.pos = kb;
        }
      }
      return;
    }
    case 'reaper-deaths-arrival': {
      const rule = SKILL_COMBAT_BY_ID[atk.skillId];
      const hpBonus = Math.min(actor.stats.maxHp * (rule.damage.maxHpPct ?? 3) / 100, actor.stats.damage * (rule.extra.atkCapMul ?? 0.6));
      const dmg = Math.max(1, Math.round(actor.stats.damage * (rule.damage.atkMul || 1.35) * power(atk.skillId) + hpBonus));
      actor.deathArrivalGuardUntilMs = enc.timeMs + rule.statusEffect.modifiers.reductionMs;
      const facing = atk.deathArrival?.facing ?? actor.facing;
      enc.events.push({ t: enc.timeMs, type: 'death-arrival-slash', source: actor.id, at: { ...actor.pos }, facing });
      const slashGrip = REAPER_SCYTHE_GRIPS[facing]['blood-harvest'][frameAt(REAPER_SKILL_CLIPS['blood-harvest'], attackClipTime(atk))]?.leadGrip;
      emitNewSkillFx(enc, 'death-wish/scythe-crescent', actor.pos, { source: actor.id, facing, socket: slashGrip });
      emitNewSkillFx(enc, 'death-wish/landing-dust-ring', actor.pos);
      emitNewSkillFx(enc, 'death-wish/guard-outline', actor.pos, { follow: actor.id, loop: true, untilMs: actor.deathArrivalGuardUntilMs });
      for (const foe of enemiesOf(enc, actor)) {
        if (!inSkillArea(atk.skillId, actor.pos, foe.pos) || !lineClear(enc.room, actor.pos, foe.pos)) continue;
        const result = hit(foe, { ...actor.stats, damage: dmg });
        if (result && !result.immune && living(foe)) {
          foe.taunt = { targetId: actor.id, untilMs: enc.timeMs + rule.statusEffect.durationMs };
          emitNewSkillFx(enc, 'death-wish/taunt-chevron', foe.pos,
            { follow: foe.id, height: 55, loop: true, untilMs: foe.taunt.untilMs });
        }
      }
      return;
    }
    case 'reaper-blood-harvest': {
      const t = SKILL_TUNING.bloodHarvest;
      const reach = actor.stats.range + t.reachBonus;
      const hpBonus = Math.min(actor.stats.maxHp * t.maxHpPct / 100, actor.stats.damage * t.atkCapMul);
      const dmg = Math.max(1, Math.round(actor.stats.damage * t.damageMul * power(atk.skillId) + hpBonus));
      enc.events.push({ t: enc.timeMs, type: 'blood-harvest', source: actor.id });
      for (const e of enemiesOf(enc, actor)) {
        if (dist(actor.pos, e.pos) <= reach) {
          hit(e, { ...actor.stats, damage: dmg });
        }
      }
      return;
    }
    case PREDATORS_TETHER:
    case HORIZON_PIERCER:
    case 'archer-marked-prey': {
      const piercing = atk.skillId === HORIZON_PIERCER;
      const tether = atk.skillId === PREDATORS_TETHER;
      const config = SKILL_COMBAT_BY_ID['archer-marked-prey'];
      const pow = power(atk.skillId);
      const multiplier = piercing ? ARCHER_REWORK.horizonPrimaryAtkMul
        : tether ? ARCHER_REWORK.tetherAtkMul : config.damage.atkMul;
      releaseProjectile(enc, actor, atk, target, {
        visual: piercing ? 'archer-piercing-arrow' : tether ? 'archer-pinning-arrow' : 'archer-arrow',
        skillId: atk.skillId,
        speed: piercing ? ARCHER_REWORK.horizonSpeed : tether ? ARCHER_REWORK.tetherSpeed : config.speed.projectileSpeed,
        undeadMul: 1,
        damage: Math.round(actor.stats.damage * multiplier * pow),
        pierce: piercing ? {
          end: archerPierceEnd(actor, fieldAim),
          origin: { ...actor.pos },
          hitIds: [],
          team: atk.fieldAim ? actor.team === 'hero' ? 'crypt' : 'hero' : target.team,
          maxHits: ARCHER_REWORK.horizonMaxEnemies,
          secondaryDamage: Math.round(actor.stats.damage * ARCHER_REWORK.horizonAdditionalAtkMul * pow),
          widthRadius: ARCHER_REWORK.horizonHalfWidth,
        } : undefined,
      });
      return;
    }
    case SKYFALL_ARROWSTORM: {
      const center = { ...(atk.fieldAim ?? target.pos) };
      const id = enc.nextEffectId++;
      const totalDurationMs = (ARCHER_REWORK.arrowstormWaves - 1) * ARCHER_REWORK.arrowstormWaveIntervalMs + 400;
      const untilMs = enc.timeMs + totalDurationMs;
      (enc.skyfallArrowstorms ??= []).push({
        id,
        sourceId: actor.id,
        team: actor.team,
        origin: { ...actor.pos },
        center,
        startedAt: enc.timeMs,
        untilMs,
        power: power(atk.skillId),
        wavesFired: 0,
      });
      enc.events.push({ t: enc.timeMs, type: 'skyfall-arrowstorm-start', id, source: actor.id, center, untilMs });
      return;
    }
    case 'reaper-crimson-eclipse': {
      resolveCrimsonEclipse(enc, actor, atk.id, power(atk.skillId), false);
      return;
    }
    case 'reaper-executioners-mark': {
      const t = SKILL_TUNING.executionersMark;
      const lowHp = target.hp < target.stats.maxHp * t.hpBelow;
      const atkMul = lowHp ? t.executeDamageMul : t.damageMul;
      const hpPct = lowHp ? t.executeMaxHpPct : t.maxHpPct;
      const capMul = lowHp ? t.executeAtkCapMul : t.atkCapMul;
      const hpBonus = Math.min(actor.stats.maxHp * hpPct / 100, actor.stats.damage * capMul);
      const dmg = Math.max(1, Math.round(actor.stats.damage * atkMul * power(atk.skillId) + hpBonus));
      hit(target, { ...actor.stats, damage: dmg });
      return;
    }
    case 'dragoon-skyward-leap': {
      const t = SKILL_TUNING.skywardLeap;
      const from = { ...actor.pos };
      actor.pos = atk.fieldAim ? { ...atk.fieldAim } : skywardLandingPoint(enc.room, from, target.pos);
      const to = { ...actor.pos };
      enc.events.push({ t: enc.timeMs, type: 'skyward-leap', source: actor.id, from, to });
      const hpBonus = Math.round(Math.min(actor.stats.maxHp * t.maxHpPct, actor.stats.damage * t.atkCapMul));
      const dmg = Math.round(actor.stats.damage * t.damageMul * power(atk.skillId)) + hpBonus;
      actor.skywardDrUntilMs = Math.max(actor.skywardDrUntilMs ?? 0, enc.timeMs + t.drMs);
      for (const e of enemiesOf(enc, actor)) {
        if (inSkillArea('dragoon-skyward-leap', actor.pos, e.pos)) {
          const result = hit(e, { ...actor.stats, damage: dmg });
          if (!e.boss && result && !result.immune && living(e)) {
            const tauntUntilMs = enc.timeMs + t.tauntMs;
            if (!e.taunt || e.taunt.untilMs <= tauntUntilMs) {
              e.taunt = { targetId: actor.id, untilMs: tauntUntilMs };
            }
          }
        }
      }
      if (actor.skillPower['dragoon-tailwind-stride']) {
        const tw = SKILL_TUNING.tailwindStride;
        const extended = (actor.dragonsSpiritUntilMs ?? 0) > enc.timeMs;
        const extraMs = extended ? skillStatusEffect('dragoon-dragons-spirit').modifiers.tailwindExtraMs : 0;
        const untilMs = enc.timeMs + tw.durationMs + extraMs;
        actor.songBuff = {
          attackSpeedPct: Math.round(tw.speedPct * actor.skillPower['dragoon-tailwind-stride']),
          castSpeedPct: 0,
          moveSpeedPct: tw.moveSpeedPct,
          untilMs,
          tailwind: { startedAt: enc.timeMs, extended },
        };
        enc.events.push({ t: enc.timeMs, type: 'tailwind-stride', actor: actor.id, untilMs });
      }
      return;
    }
    case 'dragoon-dragon-fang': {
      if (!withinSkillRange(actor, target, atk.skillId) || !lineClear(enc.room, actor.pos, target.pos)) return;
      const rule = SKILL_COMBAT_BY_ID[atk.skillId];
      const maxHpPct = rule.extra.maxHpPct ?? 0.04;
      const atkCapMul = rule.extra.atkCapMul ?? 0.75;
      const rawHpBonus = actor.stats.maxHp * maxHpPct * (actor.equippedWeaponId === 'mire-scale-glaive' ? 1.2 : 1);
      const hpBonus = Math.round(Math.min(rawHpBonus, actor.stats.damage * atkCapMul));
      const damage = Math.round(actor.stats.damage * rule.damage.atkMul * power(atk.skillId)) + hpBonus;
      const landed = hit(target, { ...actor.stats, damage });
      enc.events.push({ t: enc.timeMs, type: 'dragon-fang-thrust', actor: actor.id, facing: actor.facing,
        at: { ...target.pos }, landed: !!landed && !landed.immune });
      return;
    }
    case 'dragoon-piercing-skewer': {
      const t = SKILL_TUNING.piercingSkewer;
      const dmg = Math.round(actor.stats.damage * t.damageMul * power(atk.skillId));
      const hitTargets: GridPoint[] = [];
      for (const e of enemiesOf(enc, actor)) {
        if (inBeam(actor, fieldAim, e, t.lineReachTiles, t.halfWidth)) {
          hitTargets.push({ ...e.pos });
          hit(e, { ...actor.stats, damage: dmg });
        }
      }
      if (actor.equippedWeaponId === DRAGONS_PIERCING_FANG.weaponId) {
        const dx = fieldAim.pos.gx - actor.pos.gx;
        const dy = fieldAim.pos.gy - actor.pos.gy;
        const len = Math.hypot(dx, dy) || 1;
        (enc.pendingPiercingFangs ??= []).push({
          source: actor.id,
          attackId: atk.id,
          origin: { ...actor.pos },
          aim: { gx: dx / len, gy: dy / len },
          facing: actor.facing,
          dueMs: enc.timeMs + DRAGONS_PIERCING_FANG.delayMs,
          damage: Math.max(1, Math.round(dmg * DRAGONS_PIERCING_FANG.damagePct)),
        });
      }
      enc.events.push({ t: enc.timeMs, type: 'piercing-skewer', source: actor.id, facing: actor.facing, hitTargets });
      return;
    }
    case 'dragoon-dragonrend-sweep': {
      const t = SKILL_TUNING.dragonrendSweep;
      const hpBonus = Math.round(Math.min(actor.stats.maxHp * t.maxHpPct, actor.stats.damage * t.atkCapMul));
      const dmg = Math.round(actor.stats.damage * t.damageMul * power(atk.skillId)) + hpBonus;
      enc.events.push({ t: enc.timeMs, type: 'dragonrend-sweep', source: actor.id, facing: actor.facing });
      for (const e of enemiesOf(enc, actor)) {
        if (inSkillArea('dragoon-dragonrend-sweep', actor.pos, e.pos)) {
          const result = hit(e, { ...actor.stats, damage: dmg });
          if (result && !result.immune && living(e)) {
            e.dragonrendWeakenUntilMs = Math.max(e.dragonrendWeakenUntilMs ?? 0, enc.timeMs + t.weakenMs);
          }
        }
      }
      return;
    }
    case 'samurai-triple-slash': {
      const t = SKILL_TUNING.tripleSlash;
      const dmg = Math.round(actor.stats.damage * t.damageMul * power(atk.skillId));
      if (!atk.strikes?.index) {
        enc.events.push({ t: enc.timeMs, type: 'triple-slash', source: actor.id, facing: actor.facing, timeScale: atk.timeScale });
      }
      for (const e of enemiesOf(enc, actor)) {
        if (inSkillArea('samurai-triple-slash', actor.pos, e.pos)) {
          applyHit(enc, actor.id, atk.id, e, { ...actor.stats, damage: dmg }, undefined, atk.skillId);
        }
      }
      return;
    }
    case 'samurai-blade-reversal': {
      const rule = SKILL_COMBAT_BY_ID[atk.skillId];
      enc.events.push({ t: enc.timeMs, type: 'blade-reversal-slashes', actor: actor.id,
        at: { ...target.pos }, facing: actor.facing });
      if (dist(actor.pos, target.pos) <= rule.range! && lineClear(enc.room, actor.pos, target.pos)) {
        hit(target, { ...actor.stats, damage: actor.stats.damage * rule.damage.atkMul * power(atk.skillId) });
      }
      return;
    }
    case 'samurai-scarlet-crescent': {
      if (!withinSkillRange(actor, target, atk.skillId) || !lineClear(enc.room, actor.pos, target.pos)) return;
      const rule = SKILL_COMBAT_BY_ID[atk.skillId];
      const atkPower = actor.stats.damage * power(atk.skillId);
      releaseProjectile(enc, actor, atk, target, {
        visual: atk.strikes?.index === 0 ? 'scarlet-main' : 'scarlet-off', skillId: atk.skillId,
        speed: rule.speed.projectileSpeed, undeadMul: 1, damage: atkPower * rule.damage.atkMul,
        bleed: { damage: Math.max(1, Math.round(atkPower * rule.extra.bleedAtkPct / 100)), durationMs: rule.durationMs },
      });
      return;
    }
    case 'samurai-death-mark': {
      const t = SKILL_TUNING.deathMark;
      const p = power(atk.skillId);
      const dmg = Math.round(actor.stats.damage * t.damageMul * p);
      const untilMs = enc.timeMs + t.durationMs;
      const marks = (target.deathMarks ??= new Map());
      marks.set(actor.id, untilMs);
      const maxUntil = Math.max(untilMs, target.deathMark?.untilMs ?? 0);
      target.deathMark = { bonusPct: t.bonusPct, allyBonusPct: t.allyBonusPct, sourceId: actor.id, untilMs: maxUntil };
      enc.events.push({ t: enc.timeMs, type: 'death-mark', source: actor.id, target: target.id, untilMs });
      hit(target, { ...actor.stats, damage: dmg });
      return;
    }
    case YOUMUU_STRIKE: {
      const center = atk.youmuu?.landing;
      if (!center) return;
      const damage = Math.round(actor.stats.damage * YOUMUU_COMBAT.damage.atkMul * power(YOUMUU_STRIKE));
      let confirmed = false;
      for (const foe of enemiesOf(enc, actor)) {
        if (!inYoumuuSquare(center, foe.pos) || !lineClear(enc.room, center, foe.pos)) continue;
        const at = { ...foe.pos };
        const blocked = actor.boss === null && !!barrierAt(enc, foe);
        const result = applyHit(enc, actor.id, atk.id, foe, { ...actor.stats, damage }, undefined, YOUMUU_STRIKE);
        if (result && !result.immune && !blocked) {
          confirmed = true;
          enc.events.push({ t: enc.timeMs, type: 'youmuu-contact', target: foe.id, at });
        }
      }
      enc.events.push({ t: enc.timeMs, type: 'youmuu-impact', at: center, confirmed });
      return;
    }
    case STILLWATER_DRAW: {
      const untilMs = enc.timeMs + SAMURAI_REWORK.stillwaterDurationMs;
      actor.stillwaterDraw = { untilMs, power: power(atk.skillId) };
      enc.events.push({ t: enc.timeMs, type: 'stillwater-draw-cast', actor: actor.id, untilMs });
      return;
    }
    case 'samurai-crimson-iaido': {
      const iaido = atk.iaido!;
      const t = SKILL_TUNING.crimsonIaido;
      const { index, times } = atk.strikes!;
      const strike = index + 1;
      const hitCount = times.length;
      // Stillwater Draw's +40% ATK bonus is fixed across skill levels.
      const bonusMul = iaido.stillwater ? SAMURAI_REWORK.stillwaterBonusAtkMul : 0;
      const total = actor.stats.damage * (t.damageMul * power(atk.skillId) + bonusMul);
      const damage = Math.round(total * strike / hitCount) - Math.round(total * (strike - 1) / hitCount);
      for (const enemy of enemiesOf(enc, actor)) {
        if (!pointInBeam(iaido.from, iaido.aim, enemy.pos, t.lineReachTiles, t.halfWidth)
          || !lineClear(enc.room, iaido.from, enemy.pos)) continue;
        const point = { ...enemy.pos };
        if (!iaido.hits.has(enemy.id)) enc.events.push({
          t: enc.timeMs, type: 'iaido-slashes', source: actor.id, target: point, facing: actor.facing, timeScale: atk.timeScale,
          ...(iaido.stillwater ? { stillwater: true } : {}),
        });
        iaido.hits.set(enemy.id, point);
        applyHit(enc, actor.id, atk.id, enemy, { ...actor.stats, damage }, undefined, atk.skillId);
      }
      if (strike === hitCount) enc.events.push({
        t: enc.timeMs, type: 'crimson-iaido', source: actor.id, hitTargets: [...iaido.hits.values()],
        finisherMs: enc.timeMs + SAMURAI_CLIP_META['crimson-iaido'].finisherDelayMs / atk.timeScale,
      });
      return;
    }
    case 'alchemist-experimental-elixir': {
      const untilMs = enc.timeMs + skillStatusEffect(atk.skillId).durationMs;
      actor.experimentalElixirUntilMs = untilMs;
      enc.events.push({ t: enc.timeMs, type: 'experimental-elixir', actor: actor.id, untilMs });
      return;
    }
    case 'alchemist-catalytic-reaction': {
      if (!withinSkillRange(actor, target, atk.skillId) || !lineClear(enc.room, actor.pos, target.pos)) return;
      const rule = SKILL_COMBAT_BY_ID[atk.skillId];
      releaseProjectile(enc, actor, atk, target, {
        visual: 'catalytic-flask', skillId: atk.skillId, speed: rule.speed.projectileSpeed, undeadMul: 1,
        damage: alchemistMatk(actor, enc.timeMs) * rule.damage.matkMul * power(atk.skillId),
      });
      return;
    }
    case 'alchemist-miasma-pool': {
      const t = SKILL_TUNING.miasmaPool;
      const dmg = Math.round((t.base + alchemistMatk(actor, enc.timeMs) * t.matkMul) * power(atk.skillId));
      releaseProjectile(enc, actor, atk, target, {
        visual: 'miasma-flask', skillId: atk.skillId, speed: SKILL_COMBAT_BY_ID['alchemist-miasma-pool'].speed.projectileSpeed || 6.5, undeadMul: 1, damage: dmg,
      });
      return;
    }
    case 'fencer-feinting-step': {
      if (dist(actor.pos, target.pos) > actor.stats.range + 1e-9 || !lineClear(enc.room, actor.pos, target.pos)) return;
      const rule = SKILL_COMBAT_BY_ID[atk.skillId];
      const exposed = isExposedBy(target, actor, enc.timeMs);
      const damage = actor.stats.damage * rule.damage.atkMul * power(atk.skillId);
      const landed = hit(target, { ...actor.stats, damage, exposedMul: rule.extra.exposedBonusMul ?? 1.5 });
      if (landed && !landed.immune) enc.events.push({
        t: enc.timeMs, type: 'feint-thrust', at: { ...target.pos }, facing: actor.facing, exposed,
      });
      return;
    }
    case 'fencer-piercing-lunge': {
      const t = SKILL_TUNING.fencer.lunge;
      const dmg = Math.round(actor.stats.damage * t.damageMul * power(atk.skillId));
      if (living(target)) exposeTarget(enc, actor, target);
      hit(target, { ...actor.stats, damage: dmg });
      if (!living(target) && !target.boss && enc.timeMs >= (actor.lungeRefundReadyAt ?? 0)) {
        // A kill refunds half the cooldown, at most once per lockout, never from bosses.
        const st = actor.skillStates?.find((x) => x.skillId === atk.skillId)
          ?? actor.unequippedSkillCooldowns?.get(atk.skillId);
        if (st) {
          const ms = Math.round(st.cooldownMs * t.killRefundPct / 100);
          st.remainingMs = Math.max(0, st.remainingMs - ms);
          actor.lungeRefundReadyAt = enc.timeMs + t.refundLockoutMs;
          enc.events.push({ t: enc.timeMs, type: 'fencer-refund', actor: actor.id, skillId: atk.skillId, ms });
        }
      }
      return;
    }
    case 'fencer-riposte': {
      const t = SKILL_TUNING.fencer.riposte;
      const landed = living(target) && canAttack(actor, target) && dist(actor.pos, target.pos) <= actor.stats.range + t.reachBonus + 1e-9;
      enc.events.push({ t: enc.timeMs, type: 'fencer-riposte-counter', actor: actor.id, target: target.id, landed });
      if (landed) {
        const alreadyExposed = isExposedBy(target, actor, enc.timeMs);
        const dmg = Math.round(actor.stats.damage * t.damageMul * power(atk.skillId));
        const riposteRule = SKILL_COMBAT_BY_ID[atk.skillId];
        hit(target, {
          ...actor.stats,
          damage: dmg,
          forceCrit: true,
          bonusCritDamagePct: riposteRule.extra.bonusCritDamagePct ?? 50,
          ...(alreadyExposed ? { defBypassPct: riposteRule.extra.exposedDefBypassPct ?? 35 } : {}),
        });
        if (actor.equippedWeaponId === GLACIAL_RIPOSTE.weaponId
          && enc.timeMs >= (actor.glacialRiposteReadyAtMs ?? 0)) {
          actor.glacialRiposteReadyAtMs = enc.timeMs + GLACIAL_RIPOSTE.icdMs;
          (enc.pendingGlacialRipostes ??= []).push({
            source: actor.id,
            attackId: atk.id,
            targetId: target.id,
            dueMs: enc.timeMs + GLACIAL_RIPOSTE.delayMs,
            damage: Math.max(1, Math.round(dmg * GLACIAL_RIPOSTE.damagePct)),
            bonusCritDamagePct: riposteRule.extra.bonusCritDamagePct ?? 50,
          });
        }
        if (living(target)) exposeTarget(enc, actor, target);
      }
      return;
    }
    case 'fencer-en-garde': {
      const t = SKILL_TUNING.fencer.enGarde;
      const p = power(atk.skillId);
      const untilMs = enc.timeMs + t.durationMs;
      actor.enGarde = {
        untilMs,
        speedPct: Math.round(Math.min(t.maxSpeedPct, t.speedPct * p)),
        critPct: Math.round(Math.min(t.maxCritPct, t.critPct * p)),
        damagePct: t.damagePct,
      };
      enc.events.push({ t: enc.timeMs, type: 'fencer-en-garde', actor: actor.id, untilMs });
      return;
    }
    case 'alchemist-tonic-toss': {
      const t = SKILL_TUNING.tonicToss;
      const elixir = activeExperimentalElixir(actor, enc.timeMs);
      const healing = (1 + (elixir?.modifiers.healingPct ?? 0) / 100)
        * (actor.equippedWeaponId === 'alembic-bandolier' ? 1.15 : 1);
      const healAmount = Math.max(1, Math.round((t.base + alchemistMatk(actor, enc.timeMs) * t.matkMul) * power(atk.skillId) * healing));
      releaseProjectile(enc, actor, atk, target, {
        visual: 'tonic-flask', skillId: atk.skillId, speed: SKILL_COMBAT_BY_ID['alchemist-tonic-toss'].speed.projectileSpeed || 7.0, undeadMul: 1, damage: 0, healAmount,
      });
      return;
    }
    case 'alchemist-volatile-flask': {
      const t = SKILL_TUNING.volatileFlask;
      const dmg = Math.round((t.base + alchemistMatk(actor, enc.timeMs) * t.matkMul) * power(atk.skillId));
      releaseProjectile(enc, actor, atk, target, {
        visual: 'volatile-flask', skillId: atk.skillId, speed: SKILL_COMBAT_BY_ID['alchemist-volatile-flask'].speed.projectileSpeed || 6.8, undeadMul: 1, damage: dmg,
      });
      return;
    }
    default: {
      // Basic attacks scale with their own skill level.
      const baseId = actor.id.replace(/-\d+$/, '');
      const troop = baseId as 'warden' | 'wizard' | 'priest' | 'bard' | 'merchant' | 'rogue' | 'ninja' | 'brawler' | 'crusader' | 'gunner' | 'reaper' | 'dragoon' | 'samurai' | 'alchemist' | 'aegis-sage' | 'archer' | 'fencer' | LanternClass;
      const basicPower = BASIC_SKILL[troop] ? power(BASIC_SKILL[troop]) : 1;
      if (actor.bard) {
        releaseProjectile(enc, actor, atk, target, {
          visual: 'sound-wave', skillId: null, speed: SKILL_TUNING.soundWave.speed, undeadMul: 1,
          damage: Math.round((BARD_SOUND_WAVE.baseDamage + actor.stats.magicAttack * BARD_SOUND_WAVE.matkCoefficient) * basicPower),
        });
      } else if (actor.ninja) {
        releaseProjectile(enc, actor, atk, target, {
          visual: 'shuriken', skillId: null, speed: 9, undeadMul: 1,
          damage: Math.round(actor.stats.damage * basicPower),
        });
      } else if (actor.archer) {
        releaseProjectile(enc, actor, atk, target, {
          visual: 'archer-arrow', skillId: null,
          speed: SKILL_COMBAT_BY_ID['archer-longbow-shot'].speed.projectileSpeed,
          undeadMul: 1, damage: Math.round(actor.stats.damage * basicPower),
        });
      } else if (actor.alchemist) {
        const ft = SKILL_TUNING.flaskToss;
        releaseProjectile(enc, actor, atk, target, {
          visual: 'basic-flask', skillId: null,
          speed: SKILL_COMBAT_BY_ID['alchemist-flask-toss'].speed.projectileSpeed || 6.5,
          undeadMul: 1,
          damage: Math.round((ft.base + actor.stats.damage * ft.atkMul + alchemistMatk(actor, enc.timeMs) * ft.matkMul) * basicPower),
        });
      } else if (actor.gunner) {
        releaseProjectile(enc, actor, atk, target, {
          visual: 'bullet', skillId: null, speed: 11, undeadMul: 1,
          damage: Math.round(actor.stats.damage * basicPower),
        });
      } else if (actor.brawler) {
        const dmg = Math.round(actor.stats.damage * 0.55 * basicPower);
        applyHit(enc, actor.id, atk.id, target, { ...actor.stats, damage: dmg });
      } else if (actor.monster === 'dustwisp') {
        releaseProjectile(enc, actor, atk, target, {
          visual: 'sand-bolt', skillId: null, speed: 7, undeadMul: 1, damage: actor.stats.damage,
        });
      } else if (actor.monster === 'gloomspore-puffball') {
        releaseProjectile(enc, actor, atk, target, {
          visual: 'spore-bolt', skillId: null, speed: 7, undeadMul: 1, damage: actor.stats.damage,
        });
      } else if (actor.monster === 'cryowisp') {
        releaseProjectile(enc, actor, atk, target, {
          visual: 'ice-lance', skillId: null, speed: 8, undeadMul: 1, damage: actor.stats.damage,
        });
      } else if (actor.monster === 'lanternshade') {
        releaseProjectile(enc, actor, atk, target, {
          visual: 'amber-hex-bolt', skillId: null, speed: 7, undeadMul: 1, damage: actor.stats.damage,
        });
      } else if (actor.anim === AEGIS_SAGE_ANIM) {
        const rule = SKILL_COMBAT_BY_ID[SAGE.dart];
        releaseProjectile(enc, actor, atk, target, {
          visual: 'gold-dart', skillId: SAGE.dart, speed: rule.speed.projectileSpeed,
          undeadMul: 1, damage: Math.round((rule.damage.base + sageMatk(actor) * rule.damage.matkMul) * basicPower),
        });
      } else if (actor.caster) {
        const spell = CASTER_KITS[actor.caster].spell;
        releaseProjectile(enc, actor, atk, target, {
          visual: actor.caster, skillId: null, speed: PROJECTILE.speed, undeadMul: 1,
          damage: Math.round((spell.baseDamage + actor.stats.magicAttack * spell.matkCoefficient) * basicPower),
        });
      } else if (actor.fencer) {
        const dmg = Math.round(actor.stats.damage * basicPower);
        const alreadyExposed = isExposedBy(target, actor, enc.timeMs);
        const landed = hit(target, { ...actor.stats, damage: dmg, ...(alreadyExposed ? { defBypassPct: 10 } : {}) }) !== undefined;
        exploitWeakness(enc, actor, target, landed);
      } else if (actor.rogue) {
        const dmg = Math.round(actor.stats.damage * 0.5 * basicPower);
        applyHit(enc, actor.id, atk.id, target, { ...actor.stats, damage: dmg });
      } else {
        if (atk.samuraiBasicClip) actor.samuraiNextHand = atk.samuraiBasicClip === 'attack-main' ? 'attack-off' : 'attack-main';
        const dmg = actor.basicSkillId === 'reaper-scythe-sweep'
          ? (() => {
            const c = SKILL_COMBAT_BY_ID['reaper-scythe-sweep'];
            const hpBonus = Math.min(actor.stats.maxHp * (c.damage.maxHpPct ?? 1) / 100, actor.stats.damage * (c.extra.atkCapMul ?? 0.25));
            return Math.max(1, Math.round(actor.stats.damage * (c.damage.atkMul || 1) * basicPower + hpBonus));
          })()
          : actor.basicSkillId === 'merchant-axe-swing'
            ? Math.round(actor.stats.damage * (SKILL_COMBAT_BY_ID['merchant-axe-swing'].damage.atkMul || 1.25) * basicPower)
            : actor.basicSkillId === 'dragoon-halberd-thrust'
              ? Math.round(actor.stats.damage * (SKILL_COMBAT_BY_ID['dragoon-halberd-thrust'].damage.atkMul || 1.15) * basicPower)
              : basicPower === 1 ? actor.stats.damage : Math.round(actor.stats.damage * basicPower);
        const landed = hit(target, { ...actor.stats, damage: dmg });
        if (!atk.skillId && actor.merchant && (actor.greedCoatUntilMs ?? 0) > enc.timeMs && landed && !landed.immune) {
          const { stunDurationMs, stunChancePct } = SKILL_TUNING.greedIsGood;
          const stunned = target.hp > 0 && canApplyHardCc(enc, target, stunDurationMs)
            && rollCombatChance(enc, stunChancePct) && applyStun(enc, target, stunDurationMs, 'merchant-greed-is-good');
          enc.events.push({ t: enc.timeMs, type: 'greed-combat-hit', source: actor.id, target: target.id,
            at: { ...target.pos }, ...(stunned ? { stunUntilMs: target.stunUntilMs! } : {}) });
        }
      }
    }
  }
}

function launchSwordSlash(enc: Encounter, actor: Combatant, attack: AttackInProgress, facing: Direction): void {
  const from = { ...actor.pos };
  const axis = SWORD_SLASH_AXES[facing];
  const reach = SWORD_SLASH_COMBAT.extra.reachTiles;
  const coordinate = axis.gx === 0 ? from.gy : from.gx;
  const sign = axis.gx || axis.gy;
  const firstEdge = sign > 0 ? Math.floor(coordinate) + 1 - coordinate : coordinate - Math.floor(coordinate);
  let maxDistance = reach;
  // The trajectory runs on one grid axis. Test each tile it would enter.
  for (let edge = firstEdge; edge < reach; edge++) {
    const beyond = edge + 1e-6;
    if (!isFloor(enc.room, cellOf({ gx: from.gx + axis.gx * beyond, gy: from.gy + axis.gy * beyond }))) {
      maxDistance = Math.max(0, edge - 1e-6);
      break;
    }
  }
  if (maxDistance <= 0) return;
  const id = attack.id;
  (enc.swordSlashWaves ??= []).push({ id, source: actor.id, primary: attack.targetId, from, pos: from, axis,
    startedAt: enc.timeMs, maxDistance, distance: 0,
    damage: actor.stats.damage * SWORD_SLASH_COMBAT.damage.atkMul * (actor.skillPower[SWORD_SLASH] ?? 1),
    contacts: new Set<string>() });
  enc.events.push({ t: enc.timeMs, type: 'sword-slash-release', source: actor.id, id, from, facing });
}

function stepSwordSlashWaves(enc: Encounter): void {
  const speed = SWORD_SLASH_COMBAT.speed.projectileSpeed;
  const halfWidth = SWORD_SLASH_COMBAT.extra.halfWidthTiles;
  enc.swordSlashWaves = enc.swordSlashWaves?.filter((wave) => {
    const caster = enc.actors.find((actor) => actor.id === wave.source);
    if (!caster || enc.winner) return false;
    const distance = Math.min(wave.maxDistance, (enc.timeMs - wave.startedAt) * speed / 1000);
    if (distance <= wave.distance) return true;
    const { from, axis } = wave;
    for (const foe of enc.actors) {
      if (!living(foe) || !canAttack(caster, foe) || foe.id === wave.primary || wave.contacts.has(foe.id)) continue;
      const x = foe.pos.gx - from.gx, y = foe.pos.gy - from.gy;
      const along = x * axis.gx + y * axis.gy;
      if (along <= 0 || along < wave.distance - 1e-6 || along > distance + 1e-6
        || Math.abs(x * axis.gy - y * axis.gx) > halfWidth) continue;
      const contact = { gx: from.gx + axis.gx * along, gy: from.gy + axis.gy * along };
      if (!lineClear(enc.room, contact, foe.pos)) continue;
      wave.contacts.add(foe.id);
      const result = applyHit(enc, wave.source, wave.id, foe,
        { damage: wave.damage, critChancePct: 0, critDamagePct: 100, projectile: true },
        undefined, SWORD_SLASH, true);
      if (result && !result.immune) enc.events.push({ t: enc.timeMs, type: 'sword-slash-contact',
        target: foe.id, at: { ...foe.pos } });
    }
    wave.distance = distance;
    wave.pos = { gx: from.gx + axis.gx * distance, gy: from.gy + axis.gy * distance };
    return distance + 1e-6 < wave.maxDistance;
  });
}

/** Storm volleys and Mend heals on the fixed clock. */
function stepSkillEffects(enc: Encounter): void {
  const keptStorms: StormField[] = [];
  for (const st of enc.storms) {
    if (enc.timeMs >= st.nextVolleyMs) {
      enc.events.push({ t: enc.timeMs, type: 'storm-volley', stormId: st.id, volley: st.volley, skillId: st.skillId });
      const caster = enc.actors.find((a) => a.id === st.source);
      for (const e of enc.actors) {
        // Volleys hit whoever the caster may attack, so a rival guild's storm spares its own side.
        if (!living(e) || !(caster ? canAttack(caster, e) : e.team === 'crypt')) continue;
        const cell = { gx: Math.floor(e.pos.gx), gy: Math.floor(e.pos.gy) };
        if (st.cells.some((c) => c.gx === cell.gx && c.gy === cell.gy)) {
          const ignitedBonus = st.skillId === 'wizard-meteor-storm' && (e.ignitedBy?.get(st.source) ?? 0) > enc.timeMs
            ? (SKILL_COMBAT_BY_ID['wizard-meteor-storm']?.extra.ignitedBonusPct ?? 15) : 0;
          const volleyOffense = ignitedBonus > 0 ? { ...st, damage: Math.round(st.damage * (1 + ignitedBonus / 100)) } : st;
          applyHit(enc, st.source, st.attackId, e, volleyOffense, undefined, st.skillId);
        }
      }
      st.volley++;
      st.volleysLeft--;
      st.nextVolleyMs += st.volleyIntervalMs;
    }
    if (st.volleysLeft > 0) keptStorms.push(st);
  }
  enc.storms = keptStorms;
  const keptHeals: PendingHeal[] = [];
  for (const h of enc.pendingHeals) {
    if (enc.timeMs < h.dueMs) { keptHeals.push(h); continue; }
    const target = enc.actors.find((a) => a.id === h.target);
    if (!target || !living(target)) continue;
    const priestSrc = enc.actors.find((a) => a.id === h.source);
    const healed = applyOutgoingHeal(enc, priestSrc, target, h.amount);
    triggerPriestDevotion(enc, priestSrc, h.id, healed);
    enc.events.push({ t: enc.timeMs, type: 'heal', healId: h.id, source: h.source, target: target.id, skillId: 'priest-mend', amount: healed, hpAfter: target.hp });
    if (healed > 0 && priestSrc?.equippedWeaponId === SUNPETAL_GRACE.weaponId) {
      const secondaryTarget = enc.actors
        .filter((a) => a.team === priestSrc.team && a.id !== target.id && living(a) && dist(a.pos, target.pos) <= SUNPETAL_GRACE.radius + bodyRadius(a) + 1e-6)
        .sort((a, b) => (a.hp / Math.max(1, a.stats.maxHp)) - (b.hp / Math.max(1, b.stats.maxHp)))[0];
      if (secondaryTarget) {
        const rawSecondary = Math.max(1, Math.round(h.amount * SUNPETAL_GRACE.sharePct));
        const gain = Math.max(0, Math.min(secondaryTarget.stats.maxHp - secondaryTarget.hp, rawSecondary));
        secondaryTarget.hp += gain;
        enc.events.push({ t: enc.timeMs, type: 'sunpetal-grace', source: priestSrc.id, from: { ...target.pos }, to: { ...secondaryTarget.pos }, target: secondaryTarget.id, amount: gain });
      }
    }
  }
  enc.pendingHeals = keptHeals;
  const keptPools: MiasmaPool[] = [];
  for (const pool of enc.miasmaPools) {
    if (enc.timeMs >= pool.untilMs) continue;
    if (enc.timeMs >= pool.nextTickMs) {
      const t = SKILL_TUNING.miasmaPool;
      pool.nextTickMs += t.poisonTickMs;
      for (const e of enc.actors) {
        if (e.team === pool.team || !living(e) || !inSkillArea('alchemist-miasma-pool', pool.center, e.pos)) continue;
        e.miasmaDebuff = { armorShredPct: pool.armorShredPct, untilMs: enc.timeMs + MIASMA_STATUS.defenseShredMs };
        e.poison = {
          source: pool.source,
          skillId: 'alchemist-miasma-pool',
          damage: pool.poisonDamage,
          nextTickMs: enc.timeMs + t.poisonTickMs,
          untilMs: enc.timeMs + MIASMA_STATUS.poisonMs,
        };
      }
    }
    keptPools.push(pool);
  }
  enc.miasmaPools = keptPools;
  const keptVolatile: PendingVolatileHits[] = [];
  for (const vh of enc.pendingVolatileHits) {
    if (enc.timeMs < vh.nextMs) { keptVolatile.push(vh); continue; }
    const target = enc.actors.find((a) => a.id === vh.targetId);
    const src = enc.actors.find((a) => a.id === vh.source);
    if (!target || !living(target) || !src) continue;
    applyHit(enc, vh.source, vh.attackId, target, { ...src.stats, damage: vh.damage }, undefined, vh.skillId);
    if (--vh.remaining > 0 && living(target)) {
      vh.nextMs += SKILL_TUNING.volatileFlask.hitIntervalMs;
      keptVolatile.push(vh);
    }
  }
  enc.pendingVolatileHits = keptVolatile;
  const keptDominoes: PendingBossDomino[] = [];
  for (const d of enc.pendingDominoes) {
    if (!d.marked) {
      const src = enc.actors.find((a) => a.id === d.source);
      if (!src || !living(src)) continue;
      if (enc.timeMs >= d.markAtMs) {
        d.marked = true;
        warnEnemyArea(enc, src, d.skillId, (point) => inMarkedCells(d.cells, point));
        enc.events.push({
          t: enc.timeMs, type: bossAoeMarkType(d.skillId), source: d.source,
          center: d.center, cells: d.cells, warningMs: d.eruptAtMs - enc.timeMs,
        });
      }
    }
    if (enc.timeMs >= d.eruptAtMs) {
      eruptBossAoe(enc, d.source, d.attackId, d.skillId, d.center, d.cells, {
        damage: d.damage,
        critChancePct: d.critChancePct,
        critDamagePct: d.critDamagePct,
      });
      continue;
    }
    keptDominoes.push(d);
  }
  enc.pendingDominoes = keptDominoes;
  if (enc.pendingFrozenHarvests && enc.pendingFrozenHarvests.length > 0) {
    const keptHarvests: PendingFrozenHarvest[] = [];
    for (const fh of enc.pendingFrozenHarvests) {
      if (enc.timeMs < fh.atMs) { keptHarvests.push(fh); continue; }
      const caster = enc.actors.find((a) => a.id === fh.source);
      if (!caster) continue;
      enc.events.push({ t: enc.timeMs, type: 'frozen-harvest', source: fh.source, at: { ...fh.center } });
      for (const e of enemiesOf(enc, caster)) {
        if (!inSkillArea('reaper-crimson-eclipse', fh.center, e.pos)) continue;
        const res = applyHit(
          enc, fh.source, fh.attackId, e,
          { ...caster.stats, damage: fh.damage, critChancePct: 0, guaranteedHit: true, forcedElement: 'water' },
          undefined, 'reaper-frozen-harvest', true, false, false,
        );
        if (res && !res.immune && living(e)) {
          const slowPct = e.boss ? Math.min(FROZEN_HARVEST.slowPct, SKILL_TUNING.frostNova.bossSlowPct) : FROZEN_HARVEST.slowPct;
          if (!(e.enchantFrost && e.enchantFrost.untilMs > enc.timeMs && e.enchantFrost.slowPct > slowPct)) {
            e.enchantFrost = { slowPct, untilMs: enc.timeMs + FROZEN_HARVEST.slowMs };
          }
        }
      }
    }
    enc.pendingFrozenHarvests = keptHarvests.length > 0 ? keptHarvests : undefined;
  }
  if (enc.bloodDominions && enc.bloodDominions.length > 0) {
    const keptFields: BloodDominionField[] = [];
    for (const bd of enc.bloodDominions) {
      if (enc.timeMs >= bd.nextTickMs) {
        const caster = enc.actors.find((a) => a.id === bd.source);
        if (caster) {
          for (const e of enemiesOf(enc, caster)) {
            if (dist(e.pos, bd.center) > bd.radius + bodyRadius(e) + 1e-6) continue;
            applyHit(
              enc, bd.source, enc.nextAttackId++, e,
              { ...caster.stats, damage: bd.tickDamage, critChancePct: 0, guaranteedHit: true, forcedElement: 'shadow' },
              undefined, 'reaper-blood-dominion', true, false, true,
            );
          }
        }
        bd.ticksLeft--;
        bd.nextTickMs += BLOOD_DOMINION.intervalMs;
      }
      if (bd.ticksLeft > 0) keptFields.push(bd);
    }
    enc.bloodDominions = keptFields.length > 0 ? keptFields : undefined;
  }
  if (enc.pendingOverreactions && enc.pendingOverreactions.length > 0) {
    const kept: PendingOverreaction[] = [];
    for (const ov of enc.pendingOverreactions) {
      if (enc.timeMs < ov.atMs) { kept.push(ov); continue; }
      const caster = enc.actors.find((a) => a.id === ov.source);
      if (!caster) continue;
      const id = 'alchemist-catalytic-reaction';
      const radius = 1.5;
      enc.events.push({ t: enc.timeMs, type: 'alchemical-overreaction', source: ov.source, at: { ...ov.center }, radius });
      for (const foe of enemiesOf(enc, caster)) {
        if (!inSkillArea(id, ov.center, foe.pos) || !lineClear(enc.room, ov.center, foe.pos)) continue;
        applyHit(
          enc, ov.source, ov.attackId, foe,
          { ...caster.stats, damage: ov.damage, critChancePct: 0, guaranteedHit: true, magicOverride: true },
          undefined, 'alchemist-overreaction', true, false, false,
        );
      }
    }
    enc.pendingOverreactions = kept.length > 0 ? kept : undefined;
  }
  if (enc.pendingGrandReactions && enc.pendingGrandReactions.length > 0) {
    const kept: PendingGrandReaction[] = [];
    for (const gr of enc.pendingGrandReactions) {
      if (enc.timeMs < gr.dueMs) { kept.push(gr); continue; }
      const caster = enc.actors.find((a) => a.id === gr.source);
      const target = enc.actors.find((a) => a.id === gr.targetId);
      if (!caster || !target || !living(target)) continue;
      const at = { ...target.pos };
      enc.events.push({ t: enc.timeMs, type: 'grand-reaction-blast', source: gr.source, at, radius: GRAND_CATALYTIC_REACTION.radius });
      for (const foe of enemiesOf(enc, caster)) {
        if (gr.hitTargets.has(foe.id)) continue;
        if (dist(foe.pos, at) > GRAND_CATALYTIC_REACTION.radius + bodyRadius(foe) + 1e-6) continue;
        gr.hitTargets.add(foe.id);
        applyHit(
          enc, gr.source, enc.nextAttackId++, foe,
          { ...caster.stats, damage: gr.damage, critChancePct: 0, guaranteedHit: true, magicOverride: true },
          undefined, 'alchemist-grand-reaction', true, false, false,
        );
      }
    }
    enc.pendingGrandReactions = kept.length > 0 ? kept : undefined;
  }
  if (enc.celestialArrowfalls && enc.celestialArrowfalls.length > 0) {
    const kept: CelestialArrowfallField[] = [];
    for (const ca of enc.celestialArrowfalls) {
      if (enc.timeMs >= ca.nextTickMs) {
        const caster = enc.actors.find((a) => a.id === ca.source);
        if (caster) {
          const hitThisTick = new Set<string>();
          for (const foe of enemiesOf(enc, caster)) {
            if (hitThisTick.has(foe.id)) continue;
            const rx = foe.pos.gx - ca.origin.gx, ry = foe.pos.gy - ca.origin.gy;
            const along = rx * ca.aim.gx + ry * ca.aim.gy;
            const perp = Math.abs(rx * -ca.aim.gy + ry * ca.aim.gx);
            if (along < -0.25 || along > GALE_PRISM.length + 1e-6) continue;
            const hw = GALE_PRISM.nearHalfWidth + (GALE_PRISM.farHalfWidth - GALE_PRISM.nearHalfWidth) * Math.max(0, along) / GALE_PRISM.length;
            if (perp > hw + 1e-6) continue;
            hitThisTick.add(foe.id);
            applyHit(
              enc, ca.source, enc.nextAttackId++, foe,
              { ...caster.stats, damage: ca.damage, critChancePct: 0, guaranteedHit: true, forcedElement: 'wind' },
              undefined, 'archer-celestial-arrowfall', true, false, false,
            );
          }
        }
        ca.ticksLeft--;
        ca.nextTickMs += CELESTIAL_ARROWFALL.intervalMs;
      }
      if (ca.ticksLeft > 0) kept.push(ca);
    }
    enc.celestialArrowfalls = kept.length > 0 ? kept : undefined;
  }
  if (enc.eternalSymphonies && enc.eternalSymphonies.length > 0) {
    const kept = enc.eternalSymphonies.filter((f) => enc.timeMs < f.untilMs);
    enc.eternalSymphonies = kept.length > 0 ? kept : undefined;
  }
  for (const a of enc.actors) {
    a.eternalSymphonyActive = living(a) && inEternalSymphony(enc, a);
    a.divineBastionActive = living(a) && inDivineBastion(enc, a);
  }
  if (enc.divineBastions && enc.divineBastions.length > 0) {
    const kept = enc.divineBastions.filter((a) => {
      if (enc.timeMs >= a.untilMs) return false;
      const src = enc.actors.find((c) => c.id === a.source);
      return Boolean(src && living(src));
    });
    enc.divineBastions = kept.length > 0 ? kept : undefined;
  }
  if (enc.pendingPermafrostShatters && enc.pendingPermafrostShatters.length > 0) {
    const kept: PendingPermafrostShatter[] = [];
    for (const ps of enc.pendingPermafrostShatters) {
      if (enc.timeMs < ps.dueMs) { kept.push(ps); continue; }
      const caster = enc.actors.find((a) => a.id === ps.source);
      if (!caster) continue;
      enc.events.push({ t: enc.timeMs, type: 'permafrost-shatter', source: ps.source, at: { ...ps.center }, radius: ps.radius });
      for (const foe of enemiesOf(enc, caster)) {
        if (dist(foe.pos, ps.center) > ps.radius + bodyRadius(foe) + 1e-6) continue;
        const isFrozen = (foe.freezeUntilMs ?? 0) > enc.timeMs;
        const dmg = Math.max(1, Math.round(ps.baseDamage * (isFrozen ? PERMAFROST_SHATTER.frozenPct : PERMAFROST_SHATTER.normalPct)));
        applyHit(
          enc, ps.source, ps.attackId, foe,
          { ...caster.stats, damage: dmg, critChancePct: 0, guaranteedHit: true, forcedElement: 'water', magicOverride: true },
          undefined, 'cryomancer-permafrost-shatter', true, false, false,
        );
      }
    }
    enc.pendingPermafrostShatters = kept.length > 0 ? kept : undefined;
  }
  if (enc.pendingBorealCollapses && enc.pendingBorealCollapses.length > 0) {
    const kept: PendingBorealCollapse[] = [];
    for (const bc of enc.pendingBorealCollapses) {
      if (enc.timeMs < bc.dueMs) { kept.push(bc); continue; }
      const caster = enc.actors.find((a) => a.id === bc.source);
      if (!caster) continue;
      const affected = new Set(glacialSnowflakeCells(bc.center).map(cellKey));
      enc.events.push({ t: enc.timeMs, type: 'boreal-collapse', source: bc.source, at: { ...bc.center } });
      for (const foe of enemiesOf(enc, caster)) {
        if (!affected.has(cellKey(cellOf(foe.pos)))) continue;
        const res = applyHit(
          enc, bc.source, enc.nextAttackId++, foe,
          { ...caster.stats, damage: bc.damage, critChancePct: 0, guaranteedHit: true, forcedElement: 'water', magicOverride: true },
          undefined, 'cryomancer-boreal-collapse', true, false, false,
        );
        if (res && !res.immune && living(foe)) {
          const slowPct = foe.boss ? Math.min(BOREAL_COLLAPSE.slowPct, SKILL_TUNING.frostNova.bossSlowPct) : BOREAL_COLLAPSE.slowPct;
          if (!(foe.enchantFrost && foe.enchantFrost.untilMs > enc.timeMs && foe.enchantFrost.slowPct > slowPct)) {
            foe.enchantFrost = { slowPct, untilMs: enc.timeMs + BOREAL_COLLAPSE.slowMs };
          }
        }
      }
    }
    enc.pendingBorealCollapses = kept.length > 0 ? kept : undefined;
  }
  if (enc.pendingPiercingFangs && enc.pendingPiercingFangs.length > 0) {
    const kept: PendingPiercingFang[] = [];
    for (const pf of enc.pendingPiercingFangs) {
      if (enc.timeMs < pf.dueMs) { kept.push(pf); continue; }
      const caster = enc.actors.find((a) => a.id === pf.source);
      if (!caster) continue;
      const tip = {
        gx: pf.origin.gx + pf.aim.gx * DRAGONS_PIERCING_FANG.rangeTiles * 0.5,
        gy: pf.origin.gy + pf.aim.gy * DRAGONS_PIERCING_FANG.rangeTiles * 0.5,
      };
      enc.events.push({ t: enc.timeMs, type: 'dragons-piercing-fang', source: pf.source, at: tip, facing: pf.facing });
      for (const foe of enemiesOf(enc, caster)) {
        const rx = foe.pos.gx - pf.origin.gx;
        const ry = foe.pos.gy - pf.origin.gy;
        const along = rx * pf.aim.gx + ry * pf.aim.gy;
        const perp = Math.abs(rx * -pf.aim.gy + ry * pf.aim.gx);
        if (along < -0.2 || along > DRAGONS_PIERCING_FANG.rangeTiles + bodyRadius(foe) + 1e-6) continue;
        if (perp > DRAGONS_PIERCING_FANG.halfWidth + bodyRadius(foe) + 1e-6) continue;
        applyHit(
          enc, pf.source, pf.attackId, foe,
          { ...caster.stats, damage: pf.damage, critChancePct: 0, guaranteedHit: true, defBypassPct: DRAGONS_PIERCING_FANG.defBypassPct },
          undefined, 'dragoon-piercing-fang', true, false, false,
        );
      }
    }
    enc.pendingPiercingFangs = kept.length > 0 ? kept : undefined;
  }
  if (enc.pendingDragonfalls && enc.pendingDragonfalls.length > 0) {
    const kept: PendingDragonfall[] = [];
    for (const df of enc.pendingDragonfalls) {
      if (enc.timeMs < df.dueMs) { kept.push(df); continue; }
      const caster = enc.actors.find((a) => a.id === df.source);
      if (!caster) continue;
      enc.events.push({ t: enc.timeMs, type: 'sovereign-dragonfall', source: df.source, at: { ...df.center }, radius: SOVEREIGN_DRAGONFALL.radius });
      for (const foe of enemiesOf(enc, caster)) {
        if (dist(foe.pos, df.center) > SOVEREIGN_DRAGONFALL.radius + bodyRadius(foe) + 1e-6) continue;
        applyHit(
          enc, df.source, enc.nextAttackId++, foe,
          { ...caster.stats, damage: df.damage, critChancePct: 0, guaranteedHit: true },
          undefined, 'dragoon-sovereign-dragonfall', true, false, false,
        );
      }
    }
    enc.pendingDragonfalls = kept.length > 0 ? kept : undefined;
  }
  if (enc.primordialForests && enc.primordialForests.length > 0) {
    const kept: PrimordialForestZone[] = [];
    for (const pf of enc.primordialForests) {
      if (enc.timeMs >= pf.nextTickMs) {
        const caster = enc.actors.find((a) => a.id === pf.source);
        if (caster) {
          for (const foe of enemiesOf(enc, caster)) {
            if (dist(foe.pos, pf.center) > pf.radius + bodyRadius(foe) + 1e-6) continue;
            const res = applyHit(
              enc, pf.source, enc.nextAttackId++, foe,
              { ...caster.stats, damage: pf.tickDamage, critChancePct: 0, guaranteedHit: true, forcedElement: 'earth', magicOverride: true },
              undefined, 'druid-primordial-forest', true, false, true,
            );
            if (res && !res.immune && living(foe)) {
              const slowPct = foe.boss ? Math.min(PRIMORDIAL_FOREST.slowPct, SKILL_TUNING.frostNova.bossSlowPct) : PRIMORDIAL_FOREST.slowPct;
              if (!(foe.enchantFrost && foe.enchantFrost.untilMs > enc.timeMs && foe.enchantFrost.slowPct > slowPct)) {
                foe.enchantFrost = { slowPct, untilMs: enc.timeMs + PRIMORDIAL_FOREST.intervalMs };
              }
            }
          }
        }
        pf.ticksLeft--;
        pf.nextTickMs += PRIMORDIAL_FOREST.intervalMs;
      }
      if (pf.ticksLeft > 0) kept.push(pf);
    }
    enc.primordialForests = kept.length > 0 ? kept : undefined;
  }
  if (enc.pendingGlacialRipostes && enc.pendingGlacialRipostes.length > 0) {
    const kept: PendingGlacialRiposte[] = [];
    for (const gr of enc.pendingGlacialRipostes) {
      if (enc.timeMs < gr.dueMs) { kept.push(gr); continue; }
      const caster = enc.actors.find((a) => a.id === gr.source);
      const target = enc.actors.find((a) => a.id === gr.targetId);
      if (!caster || !target || !living(target)) continue;
      enc.events.push({ t: enc.timeMs, type: 'glacial-riposte', source: gr.source, target: gr.targetId, at: { ...target.pos } });
      const res = applyHit(
        enc, gr.source, gr.attackId, target,
        {
          ...caster.stats,
          damage: gr.damage,
          critChancePct: 0,
          guaranteedHit: true,
          forcedElement: 'water',
          forceCrit: true,
          bonusCritDamagePct: gr.bonusCritDamagePct,
          skipExposed: true,
        },
        undefined, 'fencer-glacial-riposte', true, true, false,
      );
      if (res && !res.immune && living(target)) {
        const slowPct = target.boss ? Math.min(GLACIAL_RIPOSTE.slowPct, SKILL_TUNING.frostNova.bossSlowPct) : GLACIAL_RIPOSTE.slowPct;
        if (!(target.enchantFrost && target.enchantFrost.untilMs > enc.timeMs && target.enchantFrost.slowPct > slowPct)) {
          target.enchantFrost = { slowPct, untilMs: enc.timeMs + GLACIAL_RIPOSTE.slowMs };
        }
      }
    }
    enc.pendingGlacialRipostes = kept.length > 0 ? kept : undefined;
  }
  if (enc.pendingStarpointThrusts && enc.pendingStarpointThrusts.length > 0) {
    const kept: PendingStarpointThrust[] = [];
    for (const st of enc.pendingStarpointThrusts) {
      if (enc.timeMs < st.dueMs) { kept.push(st); continue; }
      const caster = enc.actors.find((a) => a.id === st.source);
      const target = enc.actors.find((a) => a.id === st.targetId);
      if (!caster || !target || !living(target)) continue;
      const exposed = isExposedBy(target, caster, enc.timeMs);
      enc.events.push({ t: enc.timeMs, type: 'thousandfold-execution', source: st.source, target: st.targetId, at: { ...target.pos } });
      applyHit(
        enc, st.source, enc.nextAttackId++, target,
        {
          ...caster.stats,
          damage: st.damage,
          critChancePct: 0,
          guaranteedHit: true,
          skipExposed: true,
          ...(exposed ? { defBypassPct: THOUSANDFOLD_EXECUTION.exposedDefBypassPct } : {}),
        },
        undefined, 'fencer-thousandfold-execution', true, false, false,
      );
    }
    enc.pendingStarpointThrusts = kept.length > 0 ? kept : undefined;
  }
  if (enc.pendingOverclockedBullets && enc.pendingOverclockedBullets.length > 0) {
    const kept: PendingOverclockedBullet[] = [];
    for (const b of enc.pendingOverclockedBullets) {
      if (enc.timeMs < b.dueMs) { kept.push(b); continue; }
      const caster = enc.actors.find((a) => a.id === b.source);
      const target = enc.actors.find((a) => a.id === b.targetId);
      if (!caster || !living(caster) || !target || !living(target)) continue;
      enc.events.push({ t: enc.timeMs, type: 'overclocked-barrage', source: b.source, target: b.targetId, from: { ...caster.pos }, to: { ...target.pos } });
      applyHit(
        enc, b.source, enc.nextAttackId++, target,
        { ...caster.stats, damage: b.damage, projectile: true },
        undefined, 'gunner-overclocked-barrage', true, false, false,
      );
    }
    enc.pendingOverclockedBullets = kept.length > 0 ? kept : undefined;
  }
  if (enc.pendingSovereignArtillery && enc.pendingSovereignArtillery.length > 0) {
    const kept: PendingSovereignArtillery[] = [];
    for (const r of enc.pendingSovereignArtillery) {
      if (enc.timeMs < r.dueMs) { kept.push(r); continue; }
      const caster = enc.actors.find((a) => a.id === r.source);
      if (!caster) continue;
      enc.events.push({ t: enc.timeMs, type: 'sovereign-artillery', source: r.source, at: { ...r.center }, radius: SOVEREIGN_ARTILLERY.radius });
      for (const e of enemiesOf(enc, caster)) {
        if (dist(e.pos, r.center) <= SOVEREIGN_ARTILLERY.radius + bodyRadius(e) + 1e-6) {
          applyHit(
            enc, r.source, enc.nextAttackId++, e,
            { ...caster.stats, damage: r.damage, projectile: true },
            undefined, 'gunner-sovereign-artillery', true, false, false,
          );
        }
      }
      if (r.restoreAmmo && living(caster)) {
        const cur = caster.gunnerCartridges ?? GUNNER_REWORK.startingCartridges;
        caster.gunnerCartridges = Math.min(GUNNER_REWORK.maxCartridges, cur + SOVEREIGN_ARTILLERY.ammoRestore);
      }
    }
    enc.pendingSovereignArtillery = kept.length > 0 ? kept : undefined;
  }
  if (enc.pendingGoldenCrushing && enc.pendingGoldenCrushing.length > 0) {
    const kept: PendingGoldenCrushing[] = [];
    for (const g of enc.pendingGoldenCrushing) {
      if (enc.timeMs < g.dueMs) { kept.push(g); continue; }
      const caster = enc.actors.find((a) => a.id === g.source);
      if (!caster) continue;
      enc.events.push({ t: enc.timeMs, type: 'golden-crushing-blow', source: g.source, at: { ...g.center }, radius: GOLDEN_CRUSHING_BLOW.radius });
      for (const e of enemiesOf(enc, caster)) {
        if (dist(e.pos, g.center) <= GOLDEN_CRUSHING_BLOW.radius + bodyRadius(e) + 1e-6) {
          const res = applyHit(
            enc, g.source, enc.nextAttackId++, e,
            { ...caster.stats, damage: g.damage },
            undefined, 'merchant-golden-crushing-blow', true, false, false,
          );
          if (res && !res.immune && living(e)) {
            e.goldenCrushingDefUntilMs = Math.max(e.goldenCrushingDefUntilMs ?? 0, enc.timeMs + GOLDEN_CRUSHING_BLOW.defMs);
          }
        }
      }
    }
    enc.pendingGoldenCrushing = kept.length > 0 ? kept : undefined;
  }
  if (enc.pendingBullionCataclysm && enc.pendingBullionCataclysm.length > 0) {
    const kept: PendingBullionCataclysm[] = [];
    for (const b of enc.pendingBullionCataclysm) {
      if (enc.timeMs < b.dueMs) { kept.push(b); continue; }
      const caster = enc.actors.find((a) => a.id === b.source);
      if (!caster) continue;
      enc.events.push({ t: enc.timeMs, type: 'bullion-cataclysm', source: b.source, at: { ...b.center }, radius: BULLION_CATACLYSM.radius });
      for (const e of enemiesOf(enc, caster)) {
        if (dist(e.pos, b.center) <= BULLION_CATACLYSM.radius + bodyRadius(e) + 1e-6) {
          applyHit(
            enc, b.source, enc.nextAttackId++, e,
            { ...caster.stats, damage: b.damage },
            undefined, 'merchant-bullion-cataclysm', true, false, false,
          );
        }
      }
    }
    enc.pendingBullionCataclysm = kept.length > 0 ? kept : undefined;
  }
  if (enc.covenantZones && enc.covenantZones.length > 0) {
    const kept: CovenantZone[] = [];
    for (const z of enc.covenantZones) {
      const caster = enc.actors.find((a) => a.id === z.source);
      if (caster) {
        for (const e of enemiesOf(enc, caster)) {
          if (dist(e.pos, z.center) <= z.radius + bodyRadius(e) + 1e-6) {
            e.covenantWeakenUntilMs = Math.max(e.covenantWeakenUntilMs ?? 0, enc.timeMs + 120);
          }
        }
        if (enc.timeMs + 1e-6 >= z.nextTickMs) {
          for (const e of enemiesOf(enc, caster)) {
            if (dist(e.pos, z.center) <= z.radius + bodyRadius(e) + 1e-6) {
              applyHit(
                enc, z.source, enc.nextAttackId++, e,
                { ...caster.stats, damage: z.tickDamage, forcedElement: 'shadow' },
                undefined, 'necromancer-covenant-of-the-abyss', true, false, true,
              );
            }
          }
          z.nextTickMs += COVENANT_OF_THE_ABYSS.intervalMs;
        }
      }
      if (enc.timeMs < z.untilMs) kept.push(z);
    }
    enc.covenantZones = kept.length > 0 ? kept : undefined;
  }
  if (enc.pendingEclipseShurikens && enc.pendingEclipseShurikens.length > 0) {
    const kept: PendingEclipseShuriken[] = [];
    for (const s of enc.pendingEclipseShurikens) {
      if (enc.timeMs < s.dueMs) { kept.push(s); continue; }
      const caster = enc.actors.find((a) => a.id === s.source);
      if (!caster) continue;
      enc.events.push({ t: enc.timeMs, type: 'eclipse-shuriken-storm', source: s.source, at: { ...s.center } });
      for (const e of enemiesOf(enc, caster)) {
        if (dist(e.pos, s.center) <= PHANTOM_AMBUSH.radius + bodyRadius(e) + 1e-6) {
          applyHit(
            enc, s.source, enc.nextAttackId++, e,
            { ...caster.stats, damage: s.damage, projectile: true, forcedElement: 'shadow' },
            undefined, 'ninja-eclipse-shuriken-storm', true, false, false,
          );
        }
      }
    }
    enc.pendingEclipseShurikens = kept.length > 0 ? kept : undefined;
  }
  if (enc.seraphicZones && enc.seraphicZones.length > 0) {
    const kept: SeraphicZone[] = [];
    for (const z of enc.seraphicZones) {
      const caster = enc.actors.find((a) => a.id === z.source);
      if (caster) {
        for (const ally of enc.actors) {
          if (ally.team !== caster.team || !living(ally)) continue;
          if (dist(ally.pos, z.center) <= z.radius + bodyRadius(ally) + 1e-6) {
            ally.seraphicDrUntilMs = Math.max(ally.seraphicDrUntilMs ?? 0, enc.timeMs + 120);
          }
        }
        if (enc.timeMs + 1e-6 >= z.nextTickMs) {
          for (const ally of enc.actors) {
            if (ally.team !== caster.team || !living(ally)) continue;
            if (dist(ally.pos, z.center) <= z.radius + bodyRadius(ally) + 1e-6) {
              const raw = Math.max(1, Math.round(ally.stats.maxHp * SERAPHIC_SANCTUARY.maxHpHealPct));
              const healed = applyOutgoingHeal(enc, caster, ally, raw);
              if (healed > 0) {
                enc.events.push({ t: enc.timeMs, type: 'heal', healId: enc.nextEffectId++, source: caster.id, target: ally.id, skillId: 'priest-seraphic-sanctuary', amount: healed, hpAfter: ally.hp });
              }
            }
          }
          z.nextTickMs += SERAPHIC_SANCTUARY.intervalMs;
        }
      }
      if (enc.timeMs < z.untilMs) kept.push(z);
    }
    enc.seraphicZones = kept.length > 0 ? kept : undefined;
  }
  if (enc.pendingNightshadeSlashes && enc.pendingNightshadeSlashes.length > 0) {
    const kept: PendingNightshadeSlash[] = [];
    for (const s of enc.pendingNightshadeSlashes) {
      if (enc.timeMs < s.dueMs) { kept.push(s); continue; }
      const caster = enc.actors.find((a) => a.id === s.source);
      const target = enc.actors.find((a) => a.id === s.targetId);
      if (!caster || !target || !living(target)) continue;
      enc.events.push({ t: enc.timeMs, type: 'nightshade-massacre', source: s.source, target: s.targetId, at: { ...target.pos } });
      applyHit(
        enc, s.source, enc.nextAttackId++, target,
        { ...caster.stats, damage: s.damage },
        undefined, 'rogue-nightshade-massacre', true, false, false,
      );
    }
    enc.pendingNightshadeSlashes = kept.length > 0 ? kept : undefined;
  }
  if (enc.pendingEmberglassSlashes && enc.pendingEmberglassSlashes.length > 0) {
    const kept: PendingEmberglassSlash[] = [];
    for (const s of enc.pendingEmberglassSlashes) {
      if (enc.timeMs < s.dueMs) { kept.push(s); continue; }
      const caster = enc.actors.find((a) => a.id === s.source);
      const target = enc.actors.find((a) => a.id === s.targetId);
      if (!caster || !target || !living(target)) continue;
      enc.events.push({ t: enc.timeMs, type: 'emberglass-retaliation', source: s.source, target: s.targetId, at: { ...target.pos } });
      applyHit(
        enc, s.source, enc.nextAttackId++, target,
        { ...caster.stats, damage: s.damage, forcedElement: 'fire' },
        undefined, 'warden-emberglass-retaliation', true, false, false,
      );
    }
    enc.pendingEmberglassSlashes = kept.length > 0 ? kept : undefined;
  }
  if (enc.pendingCinderheartBlasts && enc.pendingCinderheartBlasts.length > 0) {
    const kept: PendingCinderheartBlast[] = [];
    for (const c of enc.pendingCinderheartBlasts) {
      if (enc.timeMs < c.dueMs) { kept.push(c); continue; }
      const caster = enc.actors.find((a) => a.id === c.source);
      if (!caster) continue;
      enc.events.push({ t: enc.timeMs, type: 'cinderheart-cataclysm', source: c.source, at: { ...c.center }, radius: CINDERHEART_CATACLYSM.radius });
      for (const e of enemiesOf(enc, caster)) {
        if (dist(e.pos, c.center) <= CINDERHEART_CATACLYSM.radius + bodyRadius(e) + 1e-6) {
          applyHit(
            enc, c.source, enc.nextAttackId++, e,
            { ...caster.stats, damage: c.damage, forcedElement: 'fire' },
            undefined, 'wizard-cinderheart-cataclysm', true, false, false,
          );
        }
      }
    }
    enc.pendingCinderheartBlasts = kept.length > 0 ? kept : undefined;
  }
  if (enc.pendingAstralDetonations && enc.pendingAstralDetonations.length > 0) {
    const kept: PendingAstralDetonation[] = [];
    for (const d of enc.pendingAstralDetonations) {
      if (enc.timeMs < d.dueMs) { kept.push(d); continue; }
      const caster = enc.actors.find((a) => a.id === d.source);
      if (!caster) continue;
      enc.events.push({ t: enc.timeMs, type: 'astral-convergence', source: d.source, at: { ...d.center }, radius: d.radius, element: d.element });
      for (const e of enemiesOf(enc, caster)) {
        if (dist(e.pos, d.center) <= d.radius + bodyRadius(e) + 1e-6) {
          applyHit(
            enc, d.source, enc.nextAttackId++, e,
            { ...caster.stats, damage: d.damage, forcedElement: d.element },
            undefined, 'wizard-astral-convergence', true, false, false,
          );
        }
      }
    }
    enc.pendingAstralDetonations = kept.length > 0 ? kept : undefined;
  }
  if (enc.pendingRelentlessPunches && enc.pendingRelentlessPunches.length > 0) {
    const kept: PendingRelentlessPunch[] = [];
    for (const rp of enc.pendingRelentlessPunches) {
      if (enc.timeMs < rp.dueMs) { kept.push(rp); continue; }
      const caster = enc.actors.find((a) => a.id === rp.source);
      const target = enc.actors.find((a) => a.id === rp.targetId);
      if (!caster || !target || !living(target)) continue;
      enc.events.push({ t: enc.timeMs, type: 'relentless-combination', source: rp.source, target: rp.targetId, at: { ...target.pos } });
      applyHit(
        enc, rp.source, rp.attackId, target,
        { ...caster.stats, damage: rp.damage, critChancePct: 0, guaranteedHit: true },
        undefined, 'brawler-relentless-combination', true, false, false,
      );
    }
    enc.pendingRelentlessPunches = kept.length > 0 ? kept : undefined;
  }
  // Priest Sanctuary 5s 3x3 healing field (auto-triggers when someone in 3x3 range is < 80% HP and off 20s CD).
  const priests = enc.arenaDuel
    ? enc.actors.filter((a) => a.caster === 'priest' && living(a))
    : heroes(enc).filter((a) => a.id === 'priest');
  for (const priest of priests) {
    if (!skillReady(priest, 'priest-sanctuary')) continue;
    const spread = SKILL_TUNING.sanctuary.spread;
    const needsHeal = skillAllies(enc, priest.team).some(
      (a) => a.hp / a.stats.maxHp < 0.8 && skillAreaContains(spread, priest.pos, a.pos),
    );
    if (needsHeal) activateSanctuaryField(enc, priest);
  }
  const keptFields: SanctuaryField[] = [];
  for (const f of enc.sanctuaryFields) {
    const owner = enc.actors.find((a) => a.id === f.source);
    if (!owner || !living(owner) || enc.timeMs >= f.untilMs) continue;
    if (enc.timeMs >= f.nextTickMs) {
      const spread = SKILL_TUNING.sanctuary.spread;
      for (const ally of skillAllies(enc, owner.team)) {
        if (skillAreaContains(spread, owner.pos, ally.pos)) {
          const healed = applyOutgoingHeal(enc, owner, ally, f.amount);
          if (healed > 0) {
            enc.events.push({
              t: enc.timeMs, type: 'heal', healId: enc.nextEffectId++, source: owner.id, target: ally.id,
              skillId: 'priest-sanctuary', amount: healed, hpAfter: ally.hp,
            });
          }
        }
      }
      f.nextTickMs += SKILL_TUNING.sanctuary.healTickMs;
    }
    keptFields.push(f);
  }
  enc.sanctuaryFields = keptFields;
}

/** Release a spell at the cast cue: one projectile with a snapshot of offensive stats. */
function gunnerShotCue(actor: Combatant, atk: AttackInProgress): GunnerShotCue {
  const clip = atk.gunnerSkillClip;
  return {
    position: { ...actor.pos },
    facing: actor.facing,
    clip: clip === 'buckshot' || clip === 'armor-piercing' ? clip : 'attack',
    weaponId: actor.equippedWeaponId,
  };
}

function releaseProjectile(
  enc: Encounter, caster: Combatant, atk: AttackInProgress, target: Combatant,
  shot: {
    visual: Projectile['visual']; skillId: string | null; speed: number; undeadMul: number; damage: number;
    debuff?: Projectile['debuff']; bleed?: Projectile['bleed']; aoeStun?: Projectile['aoeStun']; ignoreDefense?: boolean; pierce?: Projectile['pierce'];
    healAmount?: number;
  },
): void {
  const kind: Projectile['kind'] = caster.samurai ? 'samurai' : caster.bard ? 'bard' : caster.ninja ? 'ninja' : caster.gunner ? 'gunner' : caster.archer ? 'archer' : caster.alchemist ? 'alchemist' : caster.anim === AEGIS_SAGE_ANIM ? 'aegis-sage' : caster.monster === 'dustwisp' ? 'dustwisp' : caster.monster === 'gloomspore-puffball' ? 'gloomspore-puffball' : caster.monster === 'cryowisp' ? 'cryowisp' : caster.monster === 'lanternshade' ? 'lanternshade' : caster.caster!;
  const p: Projectile = {
    id: enc.nextProjectileId++,
    attackId: atk.id,
    source: caster.id,
    releasedMonsterLevel: caster.monsterLevel,
    releasedMonsterBoss: caster.boss !== null,
    target: target.id,
    kind,
    visual: shot.visual,
    ...(atk.fieldAim && (shot.visual === 'miasma-flask' || shot.visual === 'catalytic-flask')
      ? { groundAim: { ...atk.fieldAim } } : enc.duelControls && atk.fieldAim && canAttack(caster, target)
        ? { duelAim: duelShotEnd(caster, atk.fieldAim, shot.skillId) } : {}),
    origin: { ...caster.pos },
    ...(caster.gunner || shot.skillId ? { weaponId: caster.equippedWeaponId } : {}),
    skillId: shot.skillId,
    speed: shot.speed,
    undeadMul: shot.undeadMul,
    ...(shot.debuff ? { debuff: shot.debuff } : {}),
    ...(shot.bleed ? { bleed: shot.bleed } : {}),
    ...(shot.pierce ? { pierce: shot.pierce } : {}),
    contactHits: shot.skillId === 'samurai-scarlet-crescent' || shot.skillId === 'ninja-shuriken-fan'
      ? 1 : skillHitCount(shot.skillId ?? caster.basicSkillId, (shot.skillId ?? caster.basicSkillId) ? enc.skillLevels[(shot.skillId ?? caster.basicSkillId)!] ?? 1 : 1),
    ...(shot.ignoreDefense ? { ignoreDefense: true } : {}),
    ...(shot.healAmount !== undefined ? { healAmount: shot.healAmount } : {}),
    pos: { ...caster.pos },
    travelled: 0,
    lifetimeMs: PROJECTILE.lifetimeMs,
    damage: shot.damage,
    critChancePct: caster.stats.critChancePct,
    critDamagePct: caster.stats.critDamagePct,
  };
  enc.projectiles.push(p);
  const sageVisual = shot.visual === 'gold-dart' || shot.visual === 'ward-ring' ? shot.visual : undefined;
  const sageSocket = sageVisual ? AEGIS_SAGE_SOCKETS[atk.sageCast ? 'cast-release' : 'attack'].sockets[caster.facing][2] : undefined;
  const socket = sageSocket?.spellOrigin ?? sageSocket?.rightPalm;
  enc.events.push({
    t: enc.timeMs, type: 'cast-release', attackId: atk.id, caster: caster.id, target: target.id, projectileId: p.id,
    skillId: shot.skillId ?? caster.basicSkillId,
    ...(sageVisual && socket ? { sageShot: { pos: { ...caster.pos }, socket, visual: sageVisual } } : {}),
    ...(caster.gunner ? { gunnerShot: gunnerShotCue(caster, atk) } : {}),
    ...(caster.archer ? { archerShot: { position: { ...caster.pos }, facing: caster.facing } } : {}),
  });
}

function stepPiercingArrow(enc: Encounter, p: Projectile, pierce: NonNullable<Projectile['pierce']>, dt: number): boolean {
  const d = dist(p.pos, pierce.end);
  const step = Math.min(d, p.speed * dt / 1000);
  const fraction = d > 0 ? step / d : 0;
  const next = {
    gx: p.pos.gx + (pierce.end.gx - p.pos.gx) * fraction,
    gy: p.pos.gy + (pierce.end.gy - p.pos.gy) * fraction,
  };
  if (!lineClear(enc.room, p.pos, next)) return false;
  const radius = pierce.widthRadius ?? ARCHER_RULES.piercing.radius;
  const maxHits = pierce.maxHits ?? 99;
  const candidates = enc.actors
    .filter((enemy) =>
      enemy.team === pierce.team && living(enemy) && !pierce.hitIds.includes(enemy.id)
      && segmentDistance(enemy.pos, p.pos, next) <= radius
      && lineClear(enc.room, p.pos, enemy.pos),
    )
    .sort((a, b) => dist(p.pos, a.pos) - dist(p.pos, b.pos));
  for (const enemy of candidates) {
    if (pierce.hitIds.length >= maxHits) break;
    const isPrimary = pierce.hitIds.length === 0;
    pierce.hitIds.push(enemy.id);
    const hitDamage = isPrimary ? p.damage : (pierce.secondaryDamage ?? p.damage);
    const longshot = p.skillId === HORIZON_PIERCER && pierce.origin !== undefined
      && dist(pierce.origin, enemy.pos) >= ARCHER_REWORK.horizonLongshotDist - 1e-6;
    const defBypassPct = longshot ? ARCHER_REWORK.horizonLongshotDefBypassPct : undefined;
    applyContactHits(
      p.contactHits ?? 1, enc, p.source, p.attackId, enemy,
      { ...p, damage: hitDamage, ...(defBypassPct ? { defBypassPct } : {}), ...(pierce.origin ? { eagleEyeOrigin: pierce.origin } : {}) },
      p.id, p.skillId ?? undefined,
    );
    if (p.skillId === HORIZON_PIERCER) {
      enc.events.push({ t: enc.timeMs, type: 'horizon-piercer-hit', source: p.source, target: enemy.id, at: { ...enemy.pos }, longshot });
      if (isPrimary) {
        const caster = enc.actors.find((a) => a.id === p.source);
        if (caster && caster.equippedWeaponId === FROSTVEIL_RICOCHET.weaponId) {
          const next = enemiesOf(enc, caster)
            .filter((e) => e.id !== enemy.id && dist(enemy.pos, e.pos) <= FROSTVEIL_RICOCHET.radius + bodyRadius(e) + 1e-6)
            .sort((a, b) => dist(enemy.pos, a.pos) - dist(enemy.pos, b.pos))[0];
          if (next) {
            const ricoDmg = Math.max(1, Math.round(hitDamage * FROSTVEIL_RICOCHET.damagePct));
            const res = applyHit(
              enc, p.source, p.attackId, next,
              { ...caster.stats, damage: ricoDmg, critChancePct: 0, guaranteedHit: true, forcedElement: 'water' },
              undefined, 'archer-frostveil-ricochet', true, false, false,
            );
            if (res && !res.immune && living(next)) {
              const slowPct = next.boss ? Math.min(FROSTVEIL_RICOCHET.slowPct, SKILL_TUNING.frostNova.bossSlowPct) : FROSTVEIL_RICOCHET.slowPct;
              if (!(next.enchantFrost && next.enchantFrost.untilMs > enc.timeMs && next.enchantFrost.slowPct > slowPct)) {
                next.enchantFrost = { slowPct, untilMs: enc.timeMs + FROSTVEIL_RICOCHET.slowMs };
              }
            }
            enc.events.push({
              t: enc.timeMs, type: 'frostveil-ricochet', source: p.source, target: next.id,
              from: { ...enemy.pos }, to: { ...next.pos },
            });
          }
        }
      }
    }
  }
  p.pos = next;
  p.travelled += step;
  p.lifetimeMs -= dt;
  return step < d && p.lifetimeMs > 0 && pierce.hitIds.length < maxHits;
}

function duelShotEnd(caster: Combatant, aim: GridPoint, skillId: string | null): GridPoint {
  const dx = aim.gx - caster.pos.gx;
  const dy = aim.gy - caster.pos.gy;
  const range = (skillId ? SKILL_COMBAT_BY_ID[skillId]?.range : 0) || caster.stats.range;
  const scale = Math.min(1, range / Math.max(1e-6, Math.hypot(dx, dy)));
  return { gx: caster.pos.gx + dx * scale, gy: caster.pos.gy + dy * scale };
}

/** Advance projectiles; a hit lands when this step's travel reaches the target's radius. */
function stepProjectiles(enc: Encounter, dt: number): void {
  const kept: Projectile[] = [];
  for (const p of enc.projectiles) {
    if (p.pierce) {
      if (stepPiercingArrow(enc, p, p.pierce, dt)) kept.push(p);
      else enc.events.push({ t: enc.timeMs, type: 'projectile-expire', projectileId: p.id, reason: 'lifetime' });
      continue;
    }
    const target = enc.actors.find((a) => a.id === p.target);
    if (!target || (!p.groundAim && !living(target))) {
      enc.events.push({ t: enc.timeMs, type: 'projectile-expire', projectileId: p.id, reason: 'target-lost' });
      continue;
    }
    const destination = p.duelAim ?? p.groundAim ?? target.pos;
    if ((p.skillId === 'samurai-scarlet-crescent' || p.visual === 'catalytic-flask')
      && !lineClear(enc.room, p.pos, destination)) {
      enc.events.push({ t: enc.timeMs, type: 'projectile-expire', projectileId: p.id, reason: 'lifetime' });
      continue;
    }
    const d = dist(p.pos, destination);
    const step = (p.speed * dt) / 1000;
    const progress = d > 0 ? Math.min(1, step / d) : 0;
    const next = { gx: p.pos.gx + (destination.gx - p.pos.gx) * progress, gy: p.pos.gy + (destination.gy - p.pos.gy) * progress };
    if (p.duelAim && !lineClear(enc.room, p.pos, next)) {
      enc.events.push({ t: enc.timeMs, type: 'projectile-expire', projectileId: p.id, reason: 'contact' });
      continue;
    }
    const contact = p.duelAim ? segmentDistance(target.pos, p.pos, next) <= PROJECTILE.hitRadius + bodyRadius(target)
      : d - PROJECTILE.hitRadius <= step;
    if (contact) {
      p.travelled += p.duelAim ? dist(p.pos, next) : Math.max(0, d - PROJECTILE.hitRadius);
      const undead = target.monster !== null && UNDEAD.has(target.monster);
      const damage = undead && p.undeadMul !== 1 ? Math.round(p.damage * p.undeadMul) : p.damage;
      if (p.aoeStun) {
        const center = { ...target.pos };
        enc.events.push({ t: enc.timeMs, type: 'shuriken-sparks-burst', source: p.source, center });
        for (const e of enc.actors) {
          if (e.team === target.team && living(e) && skillAreaContains(p.aoeStun.spread, center, e.pos)) {
            applyContactHits(p.contactHits ?? 1, enc, p.source, p.attackId, e, { ...p, damage, ignoreDefense: p.ignoreDefense }, p.id, p.skillId ?? undefined);
            applyStun(enc, e, p.aoeStun.stunMs, p.skillId ?? undefined);
          }
        }
        continue;
      }
      if (p.visual === 'ward-ring') {
        const durationMs = SKILL_COMBAT_BY_ID[SAGE.ward].durationMs;
        grantShield(enc, p.source, target, SAGE.ward, p.damage, durationMs);
        const caster = enc.actors.find((a) => a.id === p.source && a.team === target.team);
        if (caster && caster.equippedWeaponId === 'sanctum-grimoire') {
          const center = cellOf(target.pos);
          const lowest = enc.actors
            .filter((a) => a.team === target.team && living(a))
            .filter((a) => {
              const c = cellOf(a.pos);
              return Math.abs(c.gx - center.gx) <= 1 && Math.abs(c.gy - center.gy) <= 1;
            })
            .sort((a, b) => (a.hp / a.stats.maxHp) - (b.hp / b.stats.maxHp))[0];
          if (lowest) {
            const bonusAmt = Math.round(p.damage * 0.25);
            const shieldAmt = lowest.id === target.id ? p.damage + bonusAmt : bonusAmt;
            grantShield(enc, p.source, lowest, 'aegis-sage-sanctuary-aegis', shieldAmt, durationMs);
            enc.events.push({
              t: enc.timeMs, type: 'sanctuary-aegis', source: p.source, target: lowest.id,
              at: { ...lowest.pos }, durationMs,
            });
          }
        }
        enc.events.push({ t: enc.timeMs, type: 'projectile-expire', projectileId: p.id, reason: 'contact' });
        continue;
      }
      if (p.visual === 'tonic-flask') {
        const source = enc.actors.find((a) => a.id === p.source);
        const healed = applyOutgoingHeal(enc, source, target, p.healAmount ?? 0);
        target.poison = null;
        target.bleed = null;
        target.discordDebuff = null;
        target.archerSlow = undefined;
        target.miasmaDebuff = undefined;
        target.enchantBurn = undefined;
        target.enchantFrost = undefined;
        // No hit event lands on an ally, so retire the flask sprite explicitly.
        enc.events.push({ t: enc.timeMs, type: 'projectile-expire', projectileId: p.id, reason: 'contact' });
        enc.events.push({ t: enc.timeMs, type: 'tonic-burst', source: p.source, target: target.id });
        enc.events.push({ t: enc.timeMs, type: 'heal', healId: enc.nextEffectId++, source: p.source, target: target.id, skillId: p.skillId ?? 'alchemist-tonic-toss', amount: healed, hpAfter: target.hp });
        continue;
      }
      if (p.visual === 'catalytic-flask') {
        const id = 'alchemist-catalytic-reaction';
        const rule = SKILL_COMBAT_BY_ID[id];
        const source = enc.actors.find((a) => a.id === p.source);
        const at = { ...destination };
        const poisoned: GridPoint[] = [];
        for (const foe of enc.actors) {
          if (!living(foe) || (!p.groundAim && foe.team !== target.team) || (source && !canAttack(source, foe))
            || !inSkillArea(id, at, foe.pos) || !lineClear(enc.room, at, foe.pos)) continue;
          const poisons = activePoisons(foe, enc.timeMs);
          const bonus = poisons.length ? 1 + rule.extra.poisonedDamagePct / 100 : 1;
          if (poisons.length) poisoned.push({ ...foe.pos });
          const hit = applyHit(enc, p.source, p.attackId, foe, { ...p, damage: damage * bonus }, p.id, id);
          if (hit && !hit.immune && living(foe)) {
            for (const poison of poisons) {
              const duration = poison.skillId === 'alchemist-miasma-pool' ? MIASMA_STATUS.poisonMs
                : skillStatusEffect(poison.skillId ?? '').durationMs;
              poison.untilMs = Math.max(poison.untilMs, enc.timeMs + duration);
            }
          }
        }
        enc.events.push({ t: enc.timeMs, type: 'catalytic-impact', at, poisoned });
        if (source && source.equippedWeaponId === ALCHEMICAL_OVERREACTION.weaponId) {
          (enc.pendingOverreactions ??= []).push({
            source: p.source,
            attackId: p.attackId,
            center: { ...at },
            atMs: enc.timeMs + ALCHEMICAL_OVERREACTION.delayMs,
            damage: Math.max(1, Math.round(damage * ALCHEMICAL_OVERREACTION.damagePct)),
          });
        }
        enc.events.push({ t: enc.timeMs, type: 'projectile-expire', projectileId: p.id, reason: 'contact' });
        continue;
      }
      if (p.visual === 'miasma-flask') {
        const t = SKILL_TUNING.miasmaPool;
        const src = enc.actors.find((a) => a.id === p.source);
        const pow = src?.skillPower['alchemist-miasma-pool'] ?? 1;
        const poolId = enc.nextEffectId++;
        const untilMs = enc.timeMs + t.durationMs;
        enc.miasmaPools.push({
          id: poolId,
          source: p.source,
          team: src?.team ?? 'hero',
          center: { ...destination },
          untilMs,
          nextTickMs: enc.timeMs + t.poisonTickMs,
          poisonDamage: Math.max(1, Math.round(t.poisonTickDamage * pow)),
          armorShredPct: t.armorShredPct,
        });
        enc.events.push({ t: enc.timeMs, type: 'miasma-pool', id: poolId, source: p.source, center: { ...destination }, untilMs });
        const direct = p.groundAim ? enc.actors.find(a => src && living(a) && canAttack(src, a)
          && dist(a.pos, destination) <= PROJECTILE.hitRadius + bodyRadius(a)) : target;
        if (direct) applyContactHits(p.contactHits ?? 1, enc, p.source, p.attackId, direct, { ...p, damage, ignoreDefense: p.ignoreDefense }, p.id, p.skillId ?? undefined);
        else enc.events.push({ t: enc.timeMs, type: 'projectile-expire', projectileId: p.id, reason: 'contact' });
        continue;
      }
      if (p.visual === 'volatile-flask') {
        const t = SKILL_TUNING.volatileFlask;
        const src = enc.actors.find((a) => a.id === p.source);
        const armorBonus = Math.round((target.stats.def ?? 0) * t.armorBonusMul);
        enc.events.push({ t: enc.timeMs, type: 'volatile-impact', source: p.source, target: target.id });
        applyHit(enc, p.source, p.attackId, target, { ...p, damage: damage + armorBonus, ignoreDefense: p.ignoreDefense }, p.id, p.skillId ?? undefined);
        if (living(target) && src) {
          const dx = target.pos.gx - src.pos.gx;
          const dy = target.pos.gy - src.pos.gy;
          const len = Math.hypot(dx, dy);
          if (len > 1e-6) {
            const pushed = { gx: target.pos.gx + (dx / len) * 0.25, gy: target.pos.gy + (dy / len) * 0.25 };
            if (!target.soulBurst?.cast && (target.deathCarouselUntilMs ?? 0) <= enc.timeMs && (target.heavenFistUntilMs ?? 0) <= enc.timeMs && (enc.room.walls.length === 0 || isFloor(enc.room, cellOf(pushed)))) target.pos = pushed;
          }
          if (t.hits > 1) {
            enc.pendingVolatileHits.push({
              source: p.source,
              attackId: p.attackId,
              targetId: target.id,
              remaining: t.hits - 1,
              nextMs: enc.timeMs + t.hitIntervalMs,
              damage: damage + armorBonus,
              skillId: p.skillId ?? 'alchemist-volatile-flask',
            });
          }
        }
        continue;
      }
      const landed = applyContactHits(p.contactHits ?? 1, enc, p.source, p.attackId, target,
        { ...p, damage, ignoreDefense: p.ignoreDefense, ...(p.origin ? { eagleEyeOrigin: p.origin } : {}) }, p.id, p.skillId ?? undefined);
      const dodged = !landed && enc.events.at(-1)?.type === 'dodge';
      const sourceActor = enc.actors.find((actor) => actor.id === p.source);
      if (p.visual === 'gold-dart' && (!p.skillId || p.skillId === SAGE.dart) && landed && !landed.immune && sourceActor && living(target)) {
        tryProcArcaneDownpour(enc, sourceActor, target);
      }
      if (p.skillId === PREDATORS_TETHER && !dodged && living(target)) {
        const isMarked = Boolean(target.archerMark && target.archerMark.untilMs > enc.timeMs
          && (!target.archerMark.sourceId || target.archerMark.sourceId === p.source));
        let rooted = false;
        let slowUntilMs = enc.timeMs + ARCHER_REWORK.tetherSlowDurationMs;
        let slowPct: number = ARCHER_REWORK.tetherSlowPct;
        if (isMarked) {
          // Refresh owning Archer's Marked Prey duration once per successful cast
          const markDur = ARCHER_REWORK.markedPreyDurationMs;
          target.archerMark!.untilMs = Math.max(target.archerMark!.untilMs, enc.timeMs + markDur);
          const ccImmune = target.boss !== null || immovable(target) || Boolean(target.soulBurst?.cast)
            || (target.stunResistUntilMs ?? 0) > enc.timeMs + 1e-6;
          if (!ccImmune) {
            rooted = true;
            const rootUntil = enc.timeMs + ARCHER_REWORK.tetherMarkedRootMs;
            target.rootUntilMs = Math.max(target.rootUntilMs ?? 0, rootUntil);
            // Normal 35% slow applies for 3s after the 1.5s root ends
            slowUntilMs = rootUntil + ARCHER_REWORK.tetherSlowDurationMs;
          } else {
            slowPct = ARCHER_REWORK.tetherBossMarkedSlowPct;
          }
        }
        const nextFactor = 1 - slowPct / 100;
        const prevSlow = target.archerSlow && target.archerSlow.untilMs > enc.timeMs ? target.archerSlow : undefined;
        target.archerSlow = {
          factor: prevSlow ? Math.min(prevSlow.factor, nextFactor) : nextFactor,
          untilMs: Math.max(prevSlow?.untilMs ?? 0, slowUntilMs),
        };
        enc.events.push({ t: enc.timeMs, type: 'archer-pinned', target: target.id, untilMs: slowUntilMs });
        enc.events.push({ t: enc.timeMs, type: 'predators-tether', source: p.source, target: target.id, rooted, untilMs: slowUntilMs });
      }
      if (p.skillId === 'archer-marked-prey' && !dodged && living(target)) {
        const untilMs = enc.timeMs + ARCHER_REWORK.markedPreyDurationMs;
        target.archerMark = { bonusPct: ARCHER_REWORK.markedPreyBonusPct, untilMs, sourceId: p.source };
        enc.events.push({ t: enc.timeMs, type: 'archer-marked', target: target.id, untilMs });
      }
      if (p.debuff && living(target)) {
        const untilMs = enc.timeMs + p.debuff.durationMs;
        const curPct = target.discordDebuff && enc.timeMs <= target.discordDebuff.untilMs ? target.discordDebuff.reductionPct : 0;
        target.discordDebuff = { reductionPct: Math.max(curPct, p.debuff.reductionPct), untilMs };
        if (p.skillId === 'bard-discord') {
          (target.bardDiscordBy ??= new Map()).set(p.source, untilMs);
        }
        enc.events.push({ t: enc.timeMs, type: 'discord-debuff', source: p.source, target: target.id, untilMs });
      }
      const scarlet = p.skillId === 'samurai-scarlet-crescent';
      if (p.bleed && living(target) && (!scarlet || (landed && !landed.immune))) {
        const sameIgnite = p.skillId === 'wizard-ignite' && target.bleed?.skillId === 'wizard-ignite'
          && target.bleed.source === p.source && target.bleed.untilMs > enc.timeMs;
        const untilMs = enc.timeMs + p.bleed.durationMs;
        const bleed = {
          source: p.source,
          skillId: p.skillId ?? undefined,
          damage: p.bleed.damage,
          nextTickMs: sameIgnite ? target.bleed!.nextTickMs : enc.timeMs + (skillStatusEffect(p.skillId ?? '').tickMs || SKILL_TUNING.shadowStar.bleedTickMs),
          untilMs,
        };
        if (scarlet) target.scarletBleed = bleed;
        else target.bleed = bleed;
        if (p.skillId === 'wizard-ignite') {
          (target.ignitedBy ??= new Map()).set(p.source, untilMs);
        }
      }
      continue;
    }
    p.pos = next;
    p.travelled += step;
    p.lifetimeMs -= dt;
    if (p.lifetimeMs <= 0 || (p.duelAim && d <= step)) {
      enc.events.push({ t: enc.timeMs, type: 'projectile-expire', projectileId: p.id, reason: 'lifetime' });
      continue;
    }
    kept.push(p);
  }
  enc.projectiles = kept;
}

/**
 * Start every surviving hero walking to the room entrance and out through the doorway.
 * Paths keep to the floor and avoid props and crystal nodes. Runs on the victory step.
 */
function withdrawTroops(enc: Encounter): void {
  const { entrance, doorway, blocked, startNodes } = enc.room.mining;
  const obstacles = [...blocked, ...startNodes.map((n) => n.cell)];
  const isBlocked = (c: { gx: number; gy: number }) => obstacles.some((o) => o.gx === c.gx && o.gy === c.gy);
  for (const a of enc.actors) {
    if (a.team !== 'hero' || a.state === 'dead') continue;
    const path = findPath(enc.room, cellOf(a.pos), entrance, isBlocked)
      ?? findPath(enc.room, cellOf(a.pos), entrance); // squeeze past nodes rather than stay
    a.exitPath = [...(path ?? [{ gx: entrance.gx + 0.5, gy: entrance.gy + 0.5 }]), { ...doorway }];
  }
}

/** Walk along the exit path; vanish on reaching the doorway. */
function stepLeaving(enc: Encounter, actor: Combatant, dt: number): void {
  const path = actor.exitPath!;
  setState(actor, 'leaving');
  actor.walkMs += dt;
  let budget = (blessedMoveSpeed(actor, enc.timeMs) * dt) / 1000;
  while (budget > 0 && path.length > 0) {
    const next = path[0];
    const dx = next.gx - actor.pos.gx;
    const dy = next.gy - actor.pos.gy;
    const d = Math.hypot(dx, dy);
    if (d > 1e-9) actor.facing = facingFromGridDelta(dx, dy, actor.facing);
    if (d <= budget) {
      actor.pos = { ...next };
      path.shift();
      budget -= d;
    } else {
      actor.pos = { gx: actor.pos.gx + (dx / d) * budget, gy: actor.pos.gy + (dy / d) * budget };
      budget = 0;
    }
  }
  if (path.length === 0) {
    actor.exitPath = null;
    setState(actor, 'gone');
    enc.events.push({ t: enc.timeMs, type: 'left-room', actor: actor.id });
  }
}

/** Attack speed factor from the attack speed bonus. */
export function attackTimeScale(stats: CombatStats, bonusPct = 0): number {
  return attackSpeedMultiplier(stats.attackSpeedPct + bonusPct);
}

/** One seeded crit roll per eligible resolved hit. */
function rollCombatChance(enc: Encounter, chancePct: number): boolean {
  const { state, value } = nextRandom(enc.rngState);
  enc.rngState = state;
  return value * 100 < chancePct;
}

function rollCritical(enc: Encounter, stats: { critChancePct: number }): boolean {
  return rollCombatChance(enc, Math.min(100, Math.max(0, stats.critChancePct)));
}

/**
 * Sweeping Cut's arc covers an enemy within the Warden's reach or within the enemy's own
 * attack range (a melee foe trading blows from its standing distance), plus the reach
 * bonus, capped at `maxReach`. The same test triggers the skill and resolves its hits.
 */
function inCone(actor: Combatant, aim: { pos: GridPoint }, e: Combatant, rangeTiles: number, coneDotMin: number): boolean {
  const d = dist(actor.pos, e.pos);
  if (d > rangeTiles) return false;
  if (d <= 0.6) return true;
  const aimDist = dist(actor.pos, aim.pos);
  const ux = aimDist > 1e-6 ? (aim.pos.gx - actor.pos.gx) / aimDist : 1;
  const uy = aimDist > 1e-6 ? (aim.pos.gy - actor.pos.gy) / aimDist : 0;
  const dot = ((e.pos.gx - actor.pos.gx) / d) * ux + ((e.pos.gy - actor.pos.gy) / d) * uy;
  return dot >= coneDotMin;
}

function inBeam(actor: Combatant, aim: { pos: GridPoint }, e: Combatant, rangeTiles: number, halfWidth: number): boolean {
  return pointInBeam(actor.pos, aim.pos, e.pos, rangeTiles, halfWidth);
}

function pointInBeam(origin: GridPoint, aim: GridPoint, point: GridPoint, rangeTiles: number, halfWidth: number): boolean {
  const aimDist = dist(origin, aim);
  const ux = aimDist > 1e-6 ? (aim.gx - origin.gx) / aimDist : 1;
  const uy = aimDist > 1e-6 ? (aim.gy - origin.gy) / aimDist : 0;
  const rx = point.gx - origin.gx;
  const ry = point.gy - origin.gy;
  const along = rx * ux + ry * uy;
  const perp = Math.abs(rx * -uy + ry * ux);
  return along >= -0.25 && along <= rangeTiles && perp <= halfWidth;
}

function dist(a: GridPoint, b: GridPoint): number {
  return Math.hypot(a.gx - b.gx, a.gy - b.gy);
}

function faceToward(enc: Encounter, actor: Combatant, to: GridPoint): void {
  const p = enc.room.projection;
  const from = project(p, actor.pos);
  const dest = project(p, to);
  actor.facing = facingFromScreenDelta(p, dest.x - from.x, dest.y - from.y, actor.facing);
}

function setState(actor: Combatant, state: ActorState): void {
  if (actor.state === state) return;
  if (actor.regentCastTail) delete actor.regentCastTail;
  if (state === 'walk') actor.walkMs = 0;
  actor.state = state;
  actor.stateMs = 0;
}

function kill(enc: Encounter, actor: Combatant, attacker?: Combatant): void {
  const wasDebuffed = Boolean(actor.poison || actor.miasmaDebuff || actor.discordDebuff || actor.bleed || actor.archerSlow || actor.archerMark || actor.deathMark || (actor.grimDebuffs && actor.grimDebuffs.size > 0));
  actor.grimDebuffs?.clear();
  actor.hp = 0;
  actor.attack = null; // death cancels any pending hit
  if (actor.soulBurst) {
    actor.soulBurst.cast = undefined;
    for (const ally of enc.actors) {
      if (ally.shield?.soulBurstSource === actor.id) ally.shield = null;
      for (const [kind, dot] of ally.soulBurstDot ?? []) {
        if (dot.source === actor.id) ally.soulBurstDot?.delete(kind);
      }
    }
  }
  actor.soulBurstDot = undefined;
  actor.enchantBurn = actor.enchantFrost = actor.enchantShield = undefined;
  actor.enchantRadiance = actor.enchantRupture = actor.enchantMomentum = undefined;
  actor.lifestealRemainder = 0;
  setState(actor, 'dead');
  enc.events.push({ t: enc.timeMs, type: 'death', actor: actor.id });
  lanternDeath(enc, actor, attacker);
  if (actor.summon) return;
  if (wasDebuffed && (enc.arenaDuel || actor.team !== 'hero')) {
    for (const alch of skillAllies(enc, actor.team === 'hero' ? 'crypt' : 'hero')) {
      if (!alch.alchemist || !alch.skillPower['alchemist-volatile-brew']) continue;
      const t = SKILL_TUNING.volatileBrew;
      const dmg = Math.round((t.base + alchemistMatk(alch, enc.timeMs) * t.matkMul) * alch.skillPower['alchemist-volatile-brew']);
      enc.events.push({ t: enc.timeMs, type: 'volatile-brew', source: alch.id, center: { ...actor.pos } });
      for (const e of enemiesOf(enc, alch)) {
        if (inSkillArea('alchemist-volatile-brew', actor.pos, e.pos)) {
          applyContactHits(skillHitCount('alchemist-volatile-brew'), enc, alch.id, enc.nextAttackId++, e,
            { ...alch.stats, damage: dmg }, undefined, 'alchemist-volatile-brew', true, true);
        }
      }
    }
  }
}

/** Body radius in grid tiles used for separation and edge-to-edge melee reach. */
/** Center-to-center spacing for two allies in a wild encounter. */
const FIELD_ALLY_SPACING = 0.25;
const MELEE_REACH_BUFFER = 0.22;
const CROWD_BLOCKED_MS = 350;
const CROWD_COMPRESS_FACTOR = 0.62;
const SEPARATION_STIFFNESS = 14;

function areFieldAllies(enc: Encounter, a: Combatant, b: Combatant): boolean {
  return enc.fieldTargets !== undefined && a.team === 'hero' && b.team === 'hero';
}

/**
 * Edge-to-edge melee reach: keeps base stats untouched while ensuring short-range melee classes
 * (0.5-tile Rogue/Brawler/Crusader) don't stutter at the 0.5-tile collision boundary and can hit
 * large-footprint monsters from their perimeter.
 */
export function effectiveAttackRange(actor: Combatant, target: Combatant): number {
  if (actor.stats.range > 2.2) return actor.stats.range;
  const extraTargetRadius = Math.max(0, bodyRadius(target) - NORMAL_BODY_RADIUS);
  const minCollisionReach = bodyRadius(actor) + bodyRadius(target) + MELEE_REACH_BUFFER;
  return Math.max(actor.stats.range + extraTargetRadius, minCollisionReach);
}

function pushWeight(actor: Combatant, now: number): number {
  if ((actor.deathCarouselUntilMs ?? 0) > now || (actor.heavenFistUntilMs ?? 0) > now || (actor.twinBreathUntilMs ?? 0) > now) return Infinity;
  if (actor.ultimatePoseId !== undefined && actor.attack?.skillId === PETAL_TEMPEST) return Infinity;
  if (immovable(actor) || actor.soulBurst?.cast || actor.exitPath !== null || lanternRooted(actor, now)) return Infinity;
  if (actor.boss || (actor.anim.footprintTiles ?? 1) > 1) return 6;
  if (actor.summon) return actor.state === 'walk' ? 0.3 : 0.4;
  if (actor.team === 'hero') return actor.state === 'walk' ? 1.5 : 3;
  return actor.state === 'walk' ? 1.5 : 2.5;
}

function skipSeparation(actor: Combatant, caughtByVoid?: Set<Combatant>): boolean {
  if (!living(actor) || actor.state === 'gone' || actor.exitPath !== null) return true;
  if (caughtByVoid?.has(actor)) return true;
  if (actor.archerRetreat || actor.emergencyRetreat) return true;
  if (actor.attack && (actor.attack.lunge || actor.attack.feint || actor.attack.iaido || actor.attack.youmuu)) return true;
  return false;
}

function tryNudge(room: RoomDef, actor: Combatant, dx: number, dy: number): void {
  const fp = actor.anim.footprintTiles;
  const full = { gx: actor.pos.gx + dx, gy: actor.pos.gy + dy };
  if (canStand(room, full, fp)) {
    actor.pos.gx = full.gx;
    actor.pos.gy = full.gy;
    return;
  }
  const slideX = { gx: actor.pos.gx + dx, gy: actor.pos.gy };
  if (Math.abs(dx) > 1e-6 && canStand(room, slideX, fp)) {
    actor.pos.gx = slideX.gx;
    return;
  }
  const slideY = { gx: actor.pos.gx, gy: actor.pos.gy + dy };
  if (Math.abs(dy) > 1e-6 && canStand(room, slideY, fp)) {
    actor.pos.gy = slideY.gy;
  }
}

/**
 * Smooth weighted separation across all living actors (heroes, summons, and enemies).
 * Summons have smaller radii and lower weight so they yield to melee heroes; bosses and
 * immovables stay anchored. Overcrowded same-team units compress softly so they can still swing.
 */
function resolveActorSeparation(enc: Encounter, dt: number, caughtByVoid?: Set<Combatant>): void {
  const n = enc.actors.length;
  if (n < 2) return;
  const rate = Math.min(1, (dt / 1000) * SEPARATION_STIFFNESS);
  for (let i = 0; i < n; i++) {
    const a = enc.actors[i];
    if (skipSeparation(a, caughtByVoid)) continue;
    const ra = bodyRadius(a);
    const wa = pushWeight(a, enc.timeMs);
    for (let j = i + 1; j < n; j++) {
      const b = enc.actors[j];
      if (skipSeparation(b, caughtByVoid)) continue;
      const wb = pushWeight(b, enc.timeMs);
      if (wa === Infinity && wb === Infinity) continue;
      const fieldAllies = areFieldAllies(enc, a, b);
      let minSep = fieldAllies ? FIELD_ALLY_SPACING : ra + bodyRadius(b);
      if (!fieldAllies && a.team === b.team
          && ((a.blockedMs ?? 0) >= CROWD_BLOCKED_MS || (b.blockedMs ?? 0) >= CROWD_BLOCKED_MS)) {
        minSep *= CROWD_COMPRESS_FACTOR;
      }
      const dx = a.pos.gx - b.pos.gx;
      const dy = a.pos.gy - b.pos.gy;
      const d = Math.hypot(dx, dy);
      if (d >= minSep) continue;
      // Deterministic tie-break when two actors share an exact point.
      const angle = ((i * 7 + j * 13) % 8) * (Math.PI / 4);
      const ux = d > 1e-9 ? dx / d : Math.cos(angle);
      const uy = d > 1e-9 ? dy / d : Math.sin(angle);
      const overlap = minSep - d;
      const push = overlap * rate;
      const shareA = wa === Infinity ? 0 : wb === Infinity ? 1 : wb / (wa + wb);
      const shareB = 1 - shareA;
      if (shareA > 0) tryNudge(enc.room, a, ux * push * shareA, uy * push * shareA);
      if (shareB > 0) tryNudge(enc.room, b, -ux * push * shareB, -uy * push * shareB);
    }
  }
}

/**
 * Flank steering: when a walking melee unit has an ally or summon directly in front of it along
 * the path to its target, blend a tangential slide around the blocker toward an open side.
 */
function steerAroundCrowd(
  enc: Encounter,
  actor: Combatant,
  target: Combatant,
  ux: number,
  uy: number,
  footprint?: number,
): { ux: number; uy: number; blocked: boolean } {
  const ra = bodyRadius(actor);
  let blockingAhead = false;
  let closestBlockerDist = Infinity;
  for (const other of enc.actors) {
    if (other === actor || other === target || !living(other) || other.state === 'gone') continue;
    // Let heroes push through summons rather than taking huge detours around their own skeletons,
    // unless the summon is right in front of the target.
    const dx = other.pos.gx - actor.pos.gx;
    const dy = other.pos.gy - actor.pos.gy;
    const ahead = dx * ux + dy * uy;
    if (ahead <= 0) continue;
    const fieldAllies = areFieldAllies(enc, actor, other);
    const minClear = fieldAllies ? FIELD_ALLY_SPACING : ra + bodyRadius(other);
    const lookAhead = minClear + 0.55;
    if (ahead > lookAhead) continue;
    const lateral = Math.abs(-dx * uy + dy * ux);
    if (lateral < minClear + (fieldAllies ? 0 : 0.14)) {
      blockingAhead = true;
      const od = Math.hypot(dx, dy);
      if (od < closestBlockerDist) closestBlockerDist = od;
    }
  }
  if (!blockingAhead) {
    actor.flankSign = undefined;
    return { ux, uy, blocked: false };
  }

  // Score left (-uy, ux) vs right (uy, -ux) flanks by openness and floor walkability.
  const scoreSide = (sign: 1 | -1): number => {
    const tx = -uy * sign;
    const ty = ux * sign;
    const probe = { gx: actor.pos.gx + (ux * 0.35 + tx * 0.65) * 0.6, gy: actor.pos.gy + (uy * 0.35 + ty * 0.65) * 0.6 };
    if (!canStand(enc.room, probe, footprint)) return -100;
    let score = 0;
    for (const other of enc.actors) {
      if (other === actor || other === target || !living(other) || other.state === 'gone') continue;
      const d = Math.hypot(other.pos.gx - probe.gx, other.pos.gy - probe.gy);
      if (d < 0.9) score -= (0.9 - d) * 3;
    }
    if (actor.flankSign === sign) score += 0.35; // hysteresis to prevent oscillation
    return score;
  };
  const leftScore = scoreSide(1);
  const rightScore = scoreSide(-1);
  let sign: 1 | -1;
  if (Math.abs(leftScore - rightScore) < 0.15) {
    // Deterministic split so different troops fan left and right.
    let hash = 0;
    for (let k = 0; k < actor.id.length; k++) hash = (hash * 31 + actor.id.charCodeAt(k)) | 0;
    sign = (hash & 1) === 0 ? 1 : -1;
  } else {
    sign = leftScore > rightScore ? 1 : -1;
  }
  actor.flankSign = sign;
  const tx = -uy * sign;
  const ty = ux * sign;
  const blend = closestBlockerDist < ra + 0.4 ? 0.72 : 0.55;
  const bx = ux * (1 - blend) + tx * blend;
  const by = uy * (1 - blend) + ty * blend;
  const len = Math.hypot(bx, by) || 1;
  return { ux: bx / len, uy: by / len, blocked: true };
}

/** Count how many same-team units are already crowding an enemy's melee perimeter. */
function crowdAroundTarget(enc: Encounter, actor: Combatant, enemy: Combatant): number {
  const reach = effectiveAttackRange(actor, enemy) + 0.35;
  let count = 0;
  for (const other of enc.actors) {
    if (other === actor || other.team !== actor.team || !living(other) || other.state === 'gone') continue;
    if (dist(other.pos, enemy.pos) <= reach) count++;
  }
  return count;
}

/** If a melee unit is stuck behind allies on a crowded target, look for another reachable enemy. */
function pickUnblockedTarget(enc: Encounter, actor: Combatant, current: Combatant): Combatant | null {
  const currentCrowd = crowdAroundTarget(enc, actor, current);
  let best: Combatant | null = null;
  let bestScore = Infinity;
  for (const foe of enc.actors) {
    if (foe === current || !living(foe) || !canAttack(actor, foe)) continue;
    const d = dist(actor.pos, foe.pos);
    if (d > actor.stats.aggroRange) continue;
    const crowd = crowdAroundTarget(enc, actor, foe);
    if (crowd >= currentCrowd && d > effectiveAttackRange(actor, foe) + 0.5) continue;
    const score = d + crowd * 1.1;
    if (score < bestScore) {
      bestScore = score;
      best = foe;
    }
  }
  return best;
}

/** Search budget for a chase path: covers routes well beyond any aggro range. */
const CHASE_PATH_NODES = 900;

function canStand(room: RoomDef, pos: GridPoint, footprint?: number): boolean {
  if (footprint === undefined && room.walls.length === 0) return true;
  return fitsFootprint(pos, footprint, (cell) => isFloor(room, cell));
}

function lineClear(room: RoomDef, from: GridPoint, to: GridPoint, footprint?: number): boolean {
  if (footprint === undefined && room.walls.length === 0) return true;
  const d = dist(from, to);
  const steps = Math.ceil(d / 0.5);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const point = { gx: from.gx + (to.gx - from.gx) * t, gy: from.gy + (to.gy - from.gy) * t };
    if (!canStand(room, point, footprint)) return false;
  }
  return true;
}

interface FieldChaseRoute {
  targetPos: GridPoint;
  startCell: string;
  retryAt: number;
  waypoints: GridPoint[] | null;
}

const fieldChaseRoutes = new WeakMap<Combatant, WeakMap<Combatant, FieldChaseRoute>>();
const fieldDetours = new WeakMap<Combatant, { target: Combatant; targetPos: GridPoint }>();

function fieldChaseGoal(enc: Encounter, actor: Combatant, target: Combatant, gap: number) {
  const reach = effectiveAttackRange(actor, target);
  const footprint = actor.anim.footprintTiles;
  const floor = (cell: ReturnType<typeof cellOf>) => isFloor(enc.room, cell);
  const canStrikeFrom = (pos: GridPoint) =>
    dist(pos, target.pos) <= reach && lineClear(enc.room, pos, target.pos);
  if (canStrikeFrom(actor.pos)) return { target, goal: target.pos, routed: false };
  if (gap > reach && lineClear(enc.room, actor.pos, target.pos)) {
    const t = 1 - reach * 0.95 / gap;
    const approach = {
      gx: actor.pos.gx + (target.pos.gx - actor.pos.gx) * t,
      gy: actor.pos.gy + (target.pos.gy - actor.pos.gy) * t,
    };
    if (walkSegmentClear(actor.pos, approach, floor, footprint)) return { target, goal: approach, routed: false };
  }

  let routes = fieldChaseRoutes.get(actor);
  if (!routes) fieldChaseRoutes.set(actor, routes = new WeakMap());
  const start = cellOf(actor.pos);
  const startKey = cellKey(start);
  const cached = routes.get(target);
  if (cached && dist(cached.targetPos, target.pos) < 0.5) {
    if (!cached.waypoints && cached.startCell === startKey && enc.timeMs < cached.retryAt) return null;
    if (cached.waypoints) {
      while (cached.waypoints[0] && dist(actor.pos, cached.waypoints[0]) < 0.04) cached.waypoints.shift();
      const next = cached.waypoints[0];
      if (next && walkSegmentClear(actor.pos, next, floor, footprint)) {
        return { target, goal: next, routed: true };
      }
    }
  }

  // Finish at any reachable attack position. The target's own cell may be too
  // narrow for the chaser or on the far side of a tree.
  const center = cellCenter(start.gx, start.gy);
  const targetCell = cellOf(target.pos);
  const rawWaypoints = findPath8(enc.room, start,
    (cell) => {
      const pos = cellCenter(cell.gx, cell.gy);
      return canStand(enc.room, pos, footprint) && canStrikeFrom(pos);
    },
    (cell) => !canStand(enc.room, cellCenter(cell.gx, cell.gy), footprint),
    CHASE_PATH_NODES,
    (cell) => Math.max(0, Math.hypot(cell.gx - targetCell.gx, cell.gy - targetCell.gy) - reach - 1.5),
  );
  let waypoints = rawWaypoints;
  if (waypoints) {
    if (!waypoints[0] || !walkSegmentClear(actor.pos, waypoints[0], floor, footprint)) {
      waypoints.unshift(center);
    }
    waypoints = smoothPath(actor.pos, waypoints, floor, footprint);
  }
  const first = waypoints?.[0];
  const route = first && walkSegmentClear(actor.pos, first, floor, footprint) ? waypoints : null;
  routes.set(target, { targetPos: { ...target.pos }, startCell: startKey, retryAt: enc.timeMs + 500, waypoints: route });
  return route && first ? { target, goal: first, routed: true } : null;
}

function pickFieldEngagement(enc: Encounter, actor: Combatant, taunter: Combatant | null | undefined) {
  // A route can briefly carry the chaser outside its detection radius. Hold the
  // target through that turn unless it moves away from where it was spotted.
  const detour = fieldDetours.get(actor);
  const following = detour && dist(detour.targetPos, detour.target.pos) < 1.25 ? detour.target : null;
  const candidates: { target: Combatant; gap: number }[] = [];
  for (const target of enc.actors) {
    if (target.hp <= 0 || !living(target) || !canAutoEngage(actor, target)) continue;
    const gap = dist(actor.pos, target.pos);
    if (target === taunter || target === following
        || gap <= Math.max(actor.stats.aggroRange, effectiveAttackRange(actor, target))) {
      candidates.push({ target, gap });
    }
  }
  candidates.sort((a, b) => Number(b.target === taunter) - Number(a.target === taunter) || a.gap - b.gap);
  for (const { target, gap } of candidates) {
    const engagement = fieldChaseGoal(enc, actor, target, gap);
    if (!engagement) continue;
    if (engagement.routed && target !== following) {
      fieldDetours.set(actor, { target, targetPos: { ...target.pos } });
    } else if (!engagement.routed && (target !== following || gap <= actor.stats.aggroRange)) {
      fieldDetours.delete(actor);
    }
    return engagement;
  }
  fieldDetours.delete(actor);
  return null;
}

export const FIELD_LUNGE = 'fencer-piercing-lunge';

export function fieldTargetsForLeader(enc: Encounter, actor: Combatant, skillId?: string): Combatant[] {
  return enc.actors.filter((target) => target.hp > 0 && living(target) && canAttack(actor, target)
    && (skillId === FIELD_BASIC_AIM || (skillId && needsFieldEnemy(skillId))
      || dist(actor.pos, target.pos) <= Math.max(actor.stats.aggroRange, effectiveAttackRange(actor, target))))
    .sort((a, b) => dist(actor.pos, a.pos) - dist(actor.pos, b.pos));
}

export function canBasicHitTarget(enc: Encounter, actor: Combatant, target: Combatant): boolean {
  return dist(actor.pos, target.pos) <= effectiveAttackRange(actor, target) && lineClear(enc.room, actor.pos, target.pos);
}

export function requestFieldBasic(enc: Encounter, targetId?: string, opts?: { persist?: boolean }): boolean {
  const control = enc.fieldControl;
  const actor = enc.actors.find((a) => a.id === control?.leaderId && a.hp > 0 && living(a));
  if (!control || !actor || enc.winner !== null) return false;
  if (targetId !== undefined) {
    const target = enc.actors.find((a) => a.id === targetId && a.hp > 0 && living(a) && canAttack(actor, a));
    if (!target) {
      control.feedback = 'Target lost';
      return false;
    }
    cancelFieldCast(enc);
    control.moveRoute = undefined;
    control.reservedSkill = null;
    const inRange = canBasicHitTarget(enc, actor, target);
    const persist = Boolean(opts?.persist);
    control.targetId = target.id;
    control.attackTargetId = target.id;
    control.attackPersist = persist;
    control.attackPursue = true;
    control.attackUntil = Number.POSITIVE_INFINITY;
    control.feedback = inRange ? '' : 'Moving into range';
    return true;
  }
  control.moveRoute = undefined;
  const targets = fieldTargetsForLeader(enc, actor);
  const target = targets.find((a) => a.id === control.targetId) ?? targets[0];
  const inRange = target && canBasicHitTarget(enc, actor, target);
  if (!target || (!inRange && (!control.automation.movement || manualFieldMovement(control)))) {
    control.feedback = target ? 'Out of range' : 'No target in reach';
    return false;
  }
  control.attackPersist = false;
  control.attackPursue = false;
  control.attackUntil = enc.timeMs + (inRange ? 250 : 3000);
  control.attackTargetId = target.id;
  control.feedback = inRange ? '' : 'Moving into range';
  return true;
}

function fieldAimShape(id: string) {
  switch (id) {
    case 'ninja-ninpou-flame': return { kind: 'circle' as const, radius: 1.45, snap: false };
    case 'aegis-sage-volcano':
    case 'aegis-sage-deluge':
    case 'aegis-sage-gale': return { kind: 'circle' as const, radius: 1.65, snap: false };
    case METEOR_KNUCKLE: return { kind: 'circle' as const, radius: BRAWLER_REWORK.meteorRadius + 0.05, snap: false };
    case TEMPO_BREAK: return { kind: 'circle' as const, radius: BARD_REWORK.tempoBreakRadius + 0.05, snap: false };
    case 'samurai-crimson-iaido': return { kind: 'beam' as const, ...SKILL_TUNING.crimsonIaido };
    case GALE_PRISM_BARRAGE:
    case TWIN_BREATH_CATACLYSM:
    case RUNAWAY_FORTUNE:
    case TRINITY_SEVERANCE: return { kind: 'beam' as const, lineReachTiles: SKILL_COMBAT_BY_ID[id].range!,
      halfWidth: id === TRINITY_SEVERANCE ? 0.75 : SKILL_COMBAT_BY_ID[id].spread!.width / 2 };
    case 'alchemist-potion-pitcher': return { kind: 'square' as const, width: POTION_PITCHER_WIDTH, snap: false };
    case 'necromancer-corpse-explosion':
    case 'druid-bloom':
    case GLACIAL_CATACLYSM: return { kind: 'tiles' as const, spread: { shape: 'rectangle' as const, width: 3, length: 3 } };
    case 'alchemist-miasma-pool':
    case 'alchemist-catalytic-reaction': {
      const spread = SKILL_COMBAT_BY_ID[id].spread!;
      return spread.shape === 'circle' ? { kind: 'circle' as const, radius: spread.width / 2, snap: false }
        : { kind: 'square' as const, width: spread.width, snap: false };
    }
    case 'dragoon-skyward-leap':
    case 'reaper-deaths-arrival':
    case CATASTROPHIC_REACTION:
    case PHANTOM_CLONE_AMBUSH:
    case STARPOINT_CONSTELLATION:
    case LAST_REAPING:
    case SERAPHIM_SANCTUARY:
    case RUNIC_CONVERGENCE:
    case BRIAR_THORN_MAELSTROM:
    case ABYSSAL_DAMNATION: return { kind: 'circle' as const, radius: SKILL_COMBAT_BY_ID[id].spread!.width / 2, snap: false };
    case HEAVENS_WRATH: return { kind: 'circle' as const, radius: WRATH.radius, snap: false };
    case 'priest-consecrated-nova':
    case 'bard-resonant-chord':
    case 'ninja-caltrops': return { kind: 'circle' as const, radius: SKILL_COMBAT_BY_ID[id].spread!.width / 2, snap: false };
    case 'druid-entangling-roots': return { kind: 'circle' as const, radius: 1, snap: false };
    case 'necromancer-bone-prison': return { kind: 'circle' as const, radius: NECROMANCER_REWORK.bonePrisonRadius, snap: false };
    case OATHBLADE_FLURRY: return { kind: 'cone' as const, rangeTiles: WARDEN_REWORK.flurryRange + 0.05, coneDotMin: 0 };
    case COMET_DRIVE: return { kind: 'dash' as const, length: BRAWLER_REWORK.cometMaxDashTiles };
    case HORIZON_PIERCER: return { kind: 'beam' as const, lineReachTiles: ARCHER_RULES.piercing.length, halfWidth: ARCHER_REWORK.horizonHalfWidth };
    case 'cryomancer-frost-lance': return { kind: 'beam' as const, lineReachTiles: 5, halfWidth: 0.4 };
    case 'wizard-storm-rain': return { kind: 'tiles' as const, spread: SKILL_TUNING.stormRain.spread };
    case 'wizard-meteor-storm': return { kind: 'tiles' as const, spread: SKILL_TUNING.meteorStorm.spread };
    case 'cryomancer-frozen-ground': return { kind: 'tiles' as const, spread: { shape: 'rectangle' as const, width: 3, length: 3 } };
    case SKYFALL_ARROWSTORM: return { kind: 'circle' as const, radius: ARCHER_REWORK.arrowstormRadius + 0.05, snap: false };
    case GRAVEBIND_FIELD: return { kind: 'circle' as const, radius: NECROMANCER_REWORK.gravebindRadius, snap: true };
    case 'warden-moon-slice': return { kind: 'cone' as const, ...SKILL_TUNING.moonSlice };
    case 'merchant-greataxe-cleave': return { kind: 'cone' as const, ...SKILL_TUNING.greataxeCleave };
    case 'dragoon-piercing-skewer': return { kind: 'beam' as const, ...SKILL_TUNING.piercingSkewer };
    default: return RETREAT_BY_ID[id] ? { kind: 'retreat' as const, profile: RETREAT_BY_ID[id] } : null;
  }
}

export function cancelFieldCast(enc: Encounter, actorId = enc.fieldControl?.leaderId): void {
  const control = fieldControlFor(enc, actorId);
  if (!control) return;
  enc.queuedSkills = enc.queuedSkills.filter(q => q.actorId !== control.leaderId);
  control.feedback = '';
}

export function canAimFieldSkill(id: string): boolean {
  return fieldAimShape(id) !== null;
}

const FIELD_ALLY_SKILLS = new Set([
  'priest-mend', 'priest-purifying-light', 'alchemist-tonic-toss', 'crusader-divine-intervention',
  'druid-rejuvenation', 'druid-barkskin', 'druid-guardian-of-thorns', SAGE.ward,
]);

export function needsFieldEnemy(id: string): boolean {
  const skill = SKILL_BY_ID[id];
  return (skill?.category === 'single' || skill?.category === 'debuff'
    || id === 'cryomancer-glacial-burst' || id === 'cryomancer-frostbite-chain')
    && !canAimFieldSkill(id) && !FIELD_SELF_CASTS.has(id) && !FIELD_ALLY_SKILLS.has(id);
}

export function canAimFieldAlly(id: string): boolean {
  return FIELD_ALLY_SKILLS.has(id);
}

export function fieldAimReach(actor: Combatant, id: string): number {
  const shape = fieldAimShape(id);
  if (shape?.kind === 'beam') return shape.lineReachTiles;
  if (shape?.kind === 'cone') return shape.rangeTiles;
  if (shape?.kind === 'dash') return shape.length;
  if (shape?.kind === 'retreat') return shape.profile.distance;
  return id === HEAVENS_WRATH ? WRATH.range : SKILL_COMBAT_BY_ID[id]?.range || actor.stats.range;
}

function fieldSkillAllies(enc: Encounter, actor: Combatant, id: string): Combatant[] {
  const aimedAt = leaderControl(enc, actor) && queuedSkill(enc, actor, id)?.aim?.allyId;
  const allies = supportAllies(enc, actor);
  return aimedAt ? allies.filter((ally) => ally.id === aimedAt) : allies;
}

export function fieldAimPreview(enc: Encounter, actor: Combatant, id: string, point: GridPoint):
  { cells?: GridPoint[]; polygons?: GridPoint[][]; range?: number; center?: GridPoint; areaRadius?: number;
    arrow?: GridPoint; walk?: boolean; valid: boolean } | null {
  if (id === FIELD_BASIC_AIM) {
    const range = actor.stats.range;
    const valid = dist(actor.pos, point) <= range + 1e-9 && lineClear(enc.room, actor.pos, point);
    return { range, center: point, valid, walk: !valid };
  }
  if (needsFieldEnemy(id) || canAimFieldAlly(id)) {
    const range = fieldAimReach(actor, id);
    const valid = dist(actor.pos, point) <= range + 1e-9 && lineClear(enc.room, actor.pos, point);
    return { range, center: point, valid, walk: !valid };
  }
  const shape = fieldAimShape(id);
  if (!shape) return null;
  const angle = Math.atan2(point.gy - actor.pos.gy, point.gx - actor.pos.gx);
  const at = (length: number, offset = 0) => ({
    gx: actor.pos.gx + length * Math.cos(angle + offset), gy: actor.pos.gy + length * Math.sin(angle + offset),
  });
  if (shape.kind === 'tiles' || shape.kind === 'circle' || shape.kind === 'square') {
    const range = fieldAimReach(actor, id);
    const at = shape.kind === 'tiles' || shape.snap ? cellCenter(cellOf(point).gx, cellOf(point).gy) : point;
    const valid = dist(actor.pos, at) <= range + 1e-9
      && isFloor(enc.room, cellOf(at)) && lineClear(enc.room, actor.pos, at);
    const walk = !valid && isFloor(enc.room, cellOf(at));
    if (shape.kind === 'tiles') {
      const cells = id === GLACIAL_CATACLYSM ? glacialSnowflakeCells(at) : skillAreaCells(shape.spread, at);
      const areaRadius = cells.reduce((radius, cell) => Math.max(radius,
        Math.abs(cell.gx + 0.5 - at.gx) + 0.5, Math.abs(cell.gy + 0.5 - at.gy) + 0.5), 0);
      return { cells, center: at, areaRadius, range, valid, walk };
    }
    if (shape.kind === 'square') return { polygons: [[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y]) =>
      ({ gx: at.gx + x * shape.width / 2, gy: at.gy + y * shape.width / 2 }))],
      center: at, areaRadius: shape.width / 2, range, valid, walk };
    return { polygons: [Array.from({ length: 40 }, (_, i) => ({
      gx: at.gx + shape.radius * Math.cos(Math.PI * i / 20),
      gy: at.gy + shape.radius * Math.sin(Math.PI * i / 20),
    }))], center: at, areaRadius: shape.radius, range, valid, walk };
  }
  if (shape.kind === 'dash') {
    const length = Math.min(shape.length, dist(actor.pos, point));
    const arrow = at(length);
    return { arrow, valid: length > 0.01 && walkSegmentClear(actor.pos, arrow,
      cell => isFloor(enc.room, cell), actor.anim.footprintTiles) };
  }
  if (shape.kind === 'cone') {
    const arc = Math.acos(shape.coneDotMin);
    const edge = Array.from({ length: 17 }, (_, i) => at(shape.rangeTiles, arc * (i / 8 - 1)));
    const close = Array.from({ length: 21 }, (_, i) => at(Math.min(0.6, shape.rangeTiles), Math.PI * i / 10));
    return { arrow: at(shape.rangeTiles), polygons: [[actor.pos, ...edge], close], valid: dist(actor.pos, point) > 1e-6 };
  }
  if (shape.kind === 'beam') {
    const side = at(shape.halfWidth, Math.PI / 2);
    const far = at(shape.lineReachTiles);
    const offset = (p: GridPoint, sign: number) => ({
      gx: p.gx + sign * (side.gx - actor.pos.gx), gy: p.gy + sign * (side.gy - actor.pos.gy),
    });
    return { arrow: far, polygons: [[offset(actor.pos, 1), offset(far, 1), offset(far, -1), offset(actor.pos, -1)]],
      valid: dist(actor.pos, point) > 1e-6 };
  }
  const landing = aimedRetreatLanding(enc, actor, shape.profile, point);
  return { arrow: landing?.to ?? point, cells: [cellOf(landing?.to ?? point)], valid: Boolean(landing) };
}

// These skills resolve around the caster, even with no enemy in detection range.
const FIELD_SELF_CASTS = new Set([
  SWORD_SLASH, LANTERN_BULWARK, 'wizard-frost-nova', 'rogue-fan-of-knives', 'ninja-shuriken-fan',
  'brawler-spinning-kick', IRON_REVERSAL, 'crusader-enrage-call', AEGIS_REPRISAL, SANCTIFIED_BASTION,
  'gunner-buckshot-blast', TRIGGER_RUSH, 'reaper-blood-harvest', 'reaper-crimson-eclipse',
  'dragoon-dragonrend-sweep', 'dragoon-dragons-spirit', STILLWATER_DRAW, 'fencer-en-garde',
  'alchemist-experimental-elixir', 'cryomancer-frozen-heart', 'druid-natures-blessing',
  'bard-battle-song', 'bard-hymn-of-focus', BLESSING_ID, 'rogue-killing-intent',
  'samurai-triple-slash', 'necromancer-soulbound-legion', SHADOW_CLONE_TECHNIQUE, SAGE.enlightenment,
  GUARDIANS_COVENANT, 'bard-grand-symphony', GRAND_CROSS_CATHEDRAL, HEAVEN_SHATTERING_FIST,
  PETAL_TEMPEST, DEATH_CAROUSEL, THOUSAND_CUTS,
]);

function tryAimedFieldSkill(enc: Encounter, actor: Combatant, dt: number): boolean {
  const request = queuedSkill(enc, actor);
  const pursuit = request?.aim?.enemyId ?? request?.aim?.allyId;
  const recipient = pursuit ? enc.actors.find(a => a.id === pursuit && a.hp > 0 && living(a)
    && (request?.aim?.allyId ? a.team === actor.team : canAttack(actor, a))) : undefined;
  if (pursuit && !recipient) {
    cancelFieldCast(enc, actor.id);
    fieldControlFor(enc, actor.id)!.feedback = 'Target lost';
    setState(actor, 'idle');
    return true;
  }
  const manualShot = enc.duelControls && recipient && request?.aim?.point;
  if (manualShot) {
    if (actor.cooldownMs <= 0 && consumeQueuedSkill(enc, actor, request.skillId, undefined, true, true)) {
      faceToward(enc, actor, manualShot);
      startAttack(enc, actor, recipient, request.skillId, undefined, undefined, manualShot);
    }
    return true;
  }
  const point = recipient?.pos ?? request?.aim?.point;
  if (request && FIELD_SELF_CASTS.has(request.skillId)) {
    if (actor.cooldownMs <= 0 && consumeQueuedSkill(enc, actor, request.skillId)) {
      if (isUltimate(request.skillId)) startUltimate(enc, actor, actor, request.skillId, actor.pos);
      else startAttack(enc, actor, actor, request.skillId);
    }
    return true;
  }
  if (!request || !point || RETREAT_BY_ID[request.skillId]) return false;
  const preview = fieldAimPreview(enc, actor, request.skillId, point);
  const control = fieldControlFor(enc, actor.id)!;
  if (!skillReady(actor, request.skillId, enc.timeMs)
    || (request.skillId === METEOR_KNUCKLE && brawlerMomentumCount(actor, enc.timeMs) < BRAWLER_REWORK.meteorMinStacks)) {
    cancelFieldCast(enc, actor.id);
    control.feedback = 'Skill unavailable';
    return true;
  }
  if (!enc.duelControls && preview?.walk && preview.center && preview.range && request.route) {
    const { center, range } = preview;
    const floor = (cell: Cell) => isFloor(enc.room, cell);
    const footprint = actor.anim.footprintTiles;
    let path = request.route;
    while (path.length && dist(actor.pos, path[0]) < 0.001) path.shift();
    // A moving enemy can leave the reach of the planned endpoint.
    const end = path.at(-1);
    if (!end || (recipient && (dist(end, center) > range + 0.5 || !lineClear(enc.room, end, center)))
        || !walkSegmentClear(actor.pos, path[0], floor, footprint)) {
      const start = cellOf(actor.pos);
      // Avoid pushing a bystander all the way to the selected target.
      const occupied = new Set(enc.actors.filter(a => a !== actor && a !== recipient && living(a)
        && a.hp > 0 && dist(a.pos, center) > range).map(a => cellKey(cellOf(a.pos))));
      occupied.delete(cellKey(start));
      const open = (cell: Cell) => floor(cell) && !occupied.has(cellKey(cell));
      const route = () => findPath8(enc.room, start, cell => {
        const pos = cellCenter(cell.gx, cell.gy);
        return dist(pos, center) <= range && lineClear(enc.room, pos, center);
      }, cell => !open(cell) || !canStand(enc.room, cellCenter(cell.gx, cell.gy), footprint),
      4096, cell => Math.max(0, dist(cellCenter(cell.gx, cell.gy), center) - range));
      let raw = route();
      if (!raw && occupied.size) {
        occupied.clear();
        raw = route();
      }
      if (raw && (!raw.length || !walkSegmentClear(actor.pos, raw[0], open, footprint))) {
        raw.unshift(cellCenter(start.gx, start.gy));
      }
      path = request.route = raw ? smoothPath(actor.pos, raw, open, footprint) : [];
    }
    const goal = path[0];
    if (!goal || !walkSegmentClear(actor.pos, goal, floor, footprint)) {
      cancelFieldCast(enc, actor.id);
      control.feedback = 'Cannot reach cast range';
      setState(actor, 'idle');
      return true;
    }
    control.feedback = 'Walking to cast';
    if (lanternRooted(actor, enc.timeMs) || (actor.rootUntilMs ?? 0) > enc.timeMs) {
      setState(actor, 'idle');
      return true;
    }
    const t = Math.min(1, movementStep(enc, actor, dt) / Math.max(1e-9, dist(actor.pos, goal)));
    faceToward(enc, actor, goal);
    actor.pos = { gx: actor.pos.gx + (goal.gx - actor.pos.gx) * t, gy: actor.pos.gy + (goal.gy - actor.pos.gy) * t };
    setState(actor, 'walk');
    actor.walkMs += dt;
    return true;
  }
  if (!preview?.valid || actor.cooldownMs > 0) {
    setState(actor, 'idle');
    return true;
  }
  control.feedback = '';
  const at = preview.center ?? point;
  if (request.skillId === 'samurai-blade-reversal') {
    request.expiresAt = Math.min(request.expiresAt ?? Infinity, enc.timeMs + 3000);
    control.feedback = 'Waiting for a melee strike';
    setState(actor, 'idle');
    return true;
  }
  consumeQueuedSkill(enc, actor, request.skillId, undefined, true, true);
  if (actor !== recipient) faceToward(enc, actor, at);
  if (recipient) {
    startAttack(enc, actor, recipient, request.skillId);
    if (request.skillId === 'fencer-feinting-step' && !actor.attack) control.feedback = 'No room to sidestep';
  } else if (isUltimate(request.skillId)) {
    startUltimate(enc, actor, actor, request.skillId, preview.arrow ?? at);
  } else {
    startAttack(enc, actor, actor, request.skillId, undefined, undefined, preview.arrow ?? at);
    if (request.skillId === 'reaper-deaths-arrival' && actor.attack) {
      beginDeathArrival(enc, actor, actor.attack, at);
    }
  }
  return true;
}

function startBloodPact(enc: Encounter, actor: Combatant): void {
  const id = 'reaper-blood-pact';
  const untilMs = enc.timeMs + skillStatusEffect(id).durationMs;
  actor.bloodPact = { untilMs, remainder: 0 };
  startCooldown(enc, actor, id);
  enc.events.push({ t: enc.timeMs, type: 'skill-cast', actor: actor.id, skillId: id, target: actor.id });
  enc.events.push({ t: enc.timeMs, type: 'blood-pact', source: actor.id, untilMs });
}

function tryDeathArrival(enc: Encounter, actor: Combatant): boolean {
  const id = 'reaper-deaths-arrival';
  if (!skillReady(actor, id)) return false;
  const manual = !automaticSkill(enc, actor, id) || Boolean(leaderControl(enc, actor) && queuedSkill(enc, actor, id));
  if (manual && !enc.queuedSkills.some((cue) => cue.actorId === actor.id && cue.skillId === id)) return false;
  if (!manual && !canAutoCastHpSkill(actor, id)) return false;
  const range = SKILL_COMBAT_BY_ID[id].range!;
  const foes = enemiesOf(enc, actor);
  let best: { foe: Combatant; to: GridPoint; count: number; gap: number } | undefined;
  for (const foe of foes) {
    const d = dist(actor.pos, foe.pos);
    if (d <= 1e-6 || d > Math.min(range + SKILL_COMBAT_BY_ID[id].aoeRange, actor.stats.aggroRange)) continue;
    const reach = Math.max(0, Math.min(range, d - 0.65));
    const tries = Math.ceil(reach / 0.25);
    for (let i = 0; i <= tries; i++) {
      const ratio = Math.max(0, reach - i * 0.25) / d;
      const to = { gx: actor.pos.gx + (foe.pos.gx - actor.pos.gx) * ratio,
        gy: actor.pos.gy + (foe.pos.gy - actor.pos.gy) * ratio };
      if (!lineClear(enc.room, actor.pos, to, actor.anim.footprintTiles)
        || enc.actors.some((other) => other !== actor && other.hp > 0 && living(other) && dist(to, other.pos) < 0.56)) continue;
      const count = foes.filter((other) => inSkillArea(id, to, other.pos) && lineClear(enc.room, to, other.pos)).length;
      const gap = dist(foe.pos, to);
      if (count > 0 && (!best || count > best.count || (count === best.count && gap < best.gap))) {
        best = { foe, to, count, gap };
      }
    }
  }
  if (!best) return false;
  if (manual) consumeQueuedSkill(enc, actor, id);
  faceToward(enc, actor, best.foe.pos);
  startAttack(enc, actor, best.foe, id);
  beginDeathArrival(enc, actor, actor.attack!, best.to);
  return true;
}

function beginDeathArrival(enc: Encounter, actor: Combatant, atk: AttackInProgress, to: GridPoint): void {
  atk.deathArrival = { from: { ...actor.pos }, to, facing: actor.facing };
  enc.events.push({ t: enc.timeMs, type: 'death-arrival-start', source: actor.id, from: atk.deathArrival.from,
    facing: actor.facing, windupMs: atk.impactMs });
}

const RETREAT_BACK: Record<Direction, GridPoint> = {
  se: { gx: -1, gy: 0 }, sw: { gx: 0, gy: -1 }, nw: { gx: 1, gy: 0 }, ne: { gx: 0, gy: 1 },
};

function retreatLandingOpen(enc: Encounter, actor: Combatant, point: GridPoint, moving = false): boolean {
  return isFloor(enc.room, cellOf(point)) && canStand(enc.room, point, actor.anim.footprintTiles)
    && !enc.actors.some((other) => other !== actor && other.hp > 0 && living(other)
      && dist(point, other.pos) < 0.55 && (!moving || dist(point, other.pos) <= dist(actor.pos, other.pos)));
}

function* retreatEndpoints(actor: Combatant, profile: RetreatProfile, facing: Direction): Generator<{ to: GridPoint; distance: number }> {
  const back = RETREAT_BACK[facing];
  const diagonal = Math.PI / 4;
  const angles = profile.mode === 'diagonal' ? [diagonal, -diagonal] : [0, diagonal, -diagonal];
  for (let distance = profile.distance; distance >= 0.75; distance -= 0.25) {
    for (const angle of angles) {
      const gx = back.gx * Math.cos(angle) - back.gy * Math.sin(angle);
      const gy = back.gx * Math.sin(angle) + back.gy * Math.cos(angle);
      yield { to: { gx: actor.pos.gx + gx * distance, gy: actor.pos.gy + gy * distance }, distance };
    }
  }
}

function retreatRouteClear(enc: Encounter, actor: Combatant, to: GridPoint): boolean {
  if (!lineClear(enc.room, actor.pos, to, actor.anim.footprintTiles)) return false;
  const dx = to.gx - actor.pos.gx;
  const dy = to.gy - actor.pos.gy;
  return !enc.actors.some((other) => {
    if (other === actor || other.hp <= 0 || !living(other)) return false;
    const x = other.pos.gx - actor.pos.gx;
    const y = other.pos.gy - actor.pos.gy;
    const progress = Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy));
    return progress > 0 && Math.hypot(x - dx * progress, y - dy * progress) < 0.55;
  });
}

interface RetreatWarning {
  id: string;
  /** First upcoming hit or capture. An open vortex is unsafe even between ticks. */
  impactAt: number | null;
  covers: (pos: GridPoint) => boolean;
}

interface RaidSlamArea {
  id: string;
  center: GridPoint;
  radius: number;
  remainingMs: number;
}

interface RaidSlamWarnings {
  source: Combatant;
  areas: readonly RaidSlamArea[];
}

export function inRaidSlam(area: Pick<RaidSlamArea, 'center' | 'radius'>, pos: GridPoint): boolean {
  return dist(area.center, pos) <= area.radius;
}

function chillMultiplier(actor: Combatant, at: number): number {
  return (actor.ultimateChillUntilMs ?? 0) > at ? 0.7 : 1;
}

function combatClockScale(actor: Combatant, at: number): number {
  const frost = actor.enchantFrost;
  const frostFactor = frost && frost.untilMs > at ? 1 - frost.slowPct / 100 : 1;
  const runic = actor.runicSlow;
  return frostFactor * (runic && runic.untilMs > at ? runic.factor : 1) * (actor.boss ? 1 : chillMultiplier(actor, at));
}

function combatCueAt(actor: Combatant, remaining: number, firstStepAt: number, dt: number, epsilon = 0): number {
  const disabledUntil = Math.max(actor.stunUntilMs ?? 0, actor.freezeUntilMs ?? 0);
  const slowedUntil = Math.max(actor.enchantFrost?.untilMs ?? 0, actor.runicSlow?.untilMs ?? 0, actor.ultimateChillUntilMs ?? 0);
  let at = firstStepAt + Math.max(0, Math.ceil((disabledUntil - firstStepAt) / dt)) * dt;
  while (at < slowedUntil) {
    remaining -= dt * combatClockScale(actor, at);
    if (remaining <= epsilon) return at;
    at += dt;
  }
  return at + Math.max(0, Math.ceil((remaining - epsilon) / dt) - 1) * dt;
}

function retreatWarnings(enc: Encounter, actor: Combatant, dt: number, raid?: RaidSlamWarnings): RetreatWarning[] {
  const warnings: RetreatWarning[] = [];
  const mark = (id: string, impactAt: number, cells: readonly GridPoint[]) => {
    warnings.push({ id, impactAt, covers: (pos) => inMarkedCells(cells, pos) });
  };
  let sourceHasStepped = true;
  for (const source of enc.actors) {
    // Actors before this troop have already advanced their attack clocks this step.
    if (source === actor) { sourceHasStepped = false; continue; }
    const cast = source.attack;
    if (!cast || cast.hitApplied || source.hp <= 0 || !living(source) || !canAttack(source, actor)) continue;
    const { absoluteZero, kharokCast, serpentCast, stormTarget, vharokCast } = cast;
    if (absoluteZero && actor.team === 'hero') {
      mark(`cast-${cast.id}`, absoluteZero.startedAt + ABSOLUTE_ZERO.windupMs, absoluteZero.cells);
    }
    if (vharokCast && actor.team === 'hero') {
      mark(`vharok-${cast.id}`, vharokCast.startedAt + VHAROK_SKILLS[vharokCast.skillId].windupMs, vharokCast.cells);
    }
    if (!kharokCast && !serpentCast && !stormTarget) continue;
    const impactAt = combatCueAt(source, cast.impactMs - cast.elapsedMs,
      enc.timeMs + (sourceHasStepped ? dt : 0), dt, serpentCast ? 1e-9 : 0);
    if (kharokCast && actor.team === 'hero') {
      mark(`cast-${cast.id}`, impactAt, kharokCast.cells);
    }
    if (serpentCast) {
      const { aim } = serpentCast;
      const origin = { ...source.pos };
      warnings.push({ id: `cast-${cast.id}`, impactAt, covers: (pos) => inSerpentCone(enc, origin, aim, pos) });
    }
    if (stormTarget) {
      const tuning = cast.skillId === 'wizard-meteor-storm' ? SKILL_TUNING.meteorStorm : SKILL_TUNING.stormRain;
      mark(`storm-${stormTarget.id}`, impactAt + tuning.warningMs, stormTarget.cells);
    }
  }
  for (const storm of enc.storms) {
    const caster = enc.actors.find((a) => a.id === storm.source);
    if (caster ? canAttack(caster, actor) : actor.team === 'crypt') {
      mark(`storm-${storm.id}`, storm.nextVolleyMs, storm.cells);
    }
  }
  if (actor.team === 'hero') {
    for (const domino of enc.pendingDominoes) {
      if (domino.marked) mark(`domino-${domino.attackId}-${domino.markAtMs}`, domino.eruptAtMs, domino.cells);
    }
    const vortex = enc.voidSingularity;
    if (vortex && enc.timeMs < vortex.endsAt) {
      warnings.push({ id: `void-${vortex.attackId}`, impactAt: vortex.opened ? null : vortex.opensAt,
        covers: (pos) => isInsideVoid(pos, vortex.center, 2.5) });
    }
    if (raid && raid.source.hp > 0 && living(raid.source)) {
      for (const area of raid.areas) {
        warnings.push({ id: area.id, impactAt: enc.timeMs - dt + area.remainingMs, covers: (pos) => inRaidSlam(area, pos) });
      }
    }
  }
  return warnings;
}

function telegraphRetreat(enc: Encounter, actor: Combatant, profile: RetreatProfile,
  warnings: RetreatWarning[], dt: number): boolean {
  const threatening = warnings.filter((warning) => warning.covers(actor.pos));
  if (threatening.length === 0) return false;
  const arrivalAt = combatCueAt(actor, profile.windup + profile.travel, enc.timeMs + dt, dt);
  if (threatening.some(({ impactAt }) => impactAt === null || impactAt <= arrivalAt + 1e-6)) return false;
  let best: { to: GridPoint; distance: number; facing: Direction } | undefined;
  for (const facing of DIRECTIONS) {
    for (const { to, distance } of retreatEndpoints(actor, profile, facing)) {
      if ((best && distance >= best.distance) || warnings.some((warning) => warning.covers(to))
        || !retreatLandingOpen(enc, actor, to)
        || enc.actors.some((other) => other !== actor && other.hp > 0 && living(other)
          && other.emergencyRetreat && dist(to, other.emergencyRetreat.to) < 0.55)
        || (profile.mode !== 'teleport' && !retreatRouteClear(enc, actor, to))) continue;
      best = { to, distance, facing };
    }
  }
  if (!best) return false;
  startEmergencyRetreat(enc, actor, profile, best.facing, best.to);
  actor.retreatAvoidWarnings = threatening.map(({ id }) => id);
  return true;
}

function retreatCue(enc: Encounter, actor: Combatant, retreat: EmergencyRetreat,
  phase: 'prepare' | 'depart' | 'trail' | 'land', to?: GridPoint): void {
  enc.events.push({ t: enc.timeMs, type: 'emergency-retreat-fx', skillId: retreat.profile.id,
    actor: actor.id, facing: retreat.facing, phase, at: { ...actor.pos }, to });
}

function beginEmergencyRetreat(enc: Encounter, actor: Combatant, profile: RetreatProfile,
  threat: Combatant | null): boolean {
  const facing = threat ? facingFromGridDelta(threat.pos.gx - actor.pos.gx, threat.pos.gy - actor.pos.gy, actor.facing) : actor.facing;
  for (const { to } of retreatEndpoints(actor, profile, facing)) {
    if (!retreatLandingOpen(enc, actor, to)
      || (profile.mode !== 'teleport' && !lineClear(enc.room, actor.pos, to, actor.anim.footprintTiles))) continue;
    startEmergencyRetreat(enc, actor, profile, facing, to);
    return true;
  }
  return false;
}

function aimedRetreatLanding(enc: Encounter, actor: Combatant, profile: RetreatProfile, point: GridPoint) {
  const facing = facingFromGridDelta(actor.pos.gx - point.gx, actor.pos.gy - point.gy, actor.facing);
  return [...retreatEndpoints(actor, profile, facing)]
    .filter(({ to }) => retreatLandingOpen(enc, actor, to)
      && (profile.mode === 'teleport' || lineClear(enc.room, actor.pos, to, actor.anim.footprintTiles)))
    .sort((a, b) => dist(a.to, point) - dist(b.to, point))
    .map(({ to }) => ({ to, facing }))[0];
}

function startEmergencyRetreat(enc: Encounter, actor: Combatant, profile: RetreatProfile, facing: Direction, to: GridPoint): void {
  const retreat = { profile, facing, from: { ...actor.pos }, to, elapsed: 0, trail: 0, arrived: false };
  actor.attack = null;
  actor.facing = facing;
  actor.emergencyRetreat = retreat;
  actor.retreatAvoidWarnings = undefined;
  setState(actor, 'idle');
  startCooldown(enc, actor, profile.id);
  enc.events.push({ t: enc.timeMs, type: 'skill-cast', actor: actor.id, target: actor.id, skillId: profile.id });
  if (isLanternClass(actor.anim.id)) lanternFx(enc, actor.anim.id, lanternAction(actor.anim.id, profile.id),
    actor.pos, { actor: actor.id, facing, duration: profile.windup + profile.travel + profile.recovery });
  retreatCue(enc, actor, retreat, 'prepare');
}

function tryEmergencyRetreat(enc: Encounter, actor: Combatant, dt: number, raid?: RaidSlamWarnings,
  telegraphOnly = false): boolean {
  if (actor.hp <= 0 || !living(actor) || lanternRooted(actor, enc.timeMs) || actor.exitPath || enc.winner !== null || enc.waveClearedAt !== null
    || actor.attack?.skillId || (actor.stunUntilMs ?? 0) > enc.timeMs || (actor.freezeUntilMs ?? 0) > enc.timeMs) return false;
  const id = actor.skillStates?.find((state) => RETREAT_BY_ID[state.skillId])?.skillId;
  const profile = id ? RETREAT_BY_ID[id] : undefined;
  if (!profile || !skillReady(actor, profile.id)) return false;
  const control = leaderControl(enc, actor);
  const request = control ? queuedSkill(enc, actor, profile.id) : undefined;
  if (control && (actor.rootUntilMs ?? 0) > enc.timeMs) return false;
  const auto = control ? automaticSkill(enc, actor, profile.id) && !manualFieldMovement(control) : enc.skillMode === 'auto';
  if (auto && !request) {
    const warnings = retreatWarnings(enc, actor, dt, raid);
    if (warnings.some((warning) => warning.covers(actor.pos))) return telegraphRetreat(enc, actor, profile, warnings, dt);
  }
  if (telegraphOnly) return false;
  const threat = nearestEnemy(enc, actor);
  const manual = control ? !auto || Boolean(request) : actor.team === 'hero' && enc.skillMode === 'manual';
  if (manual) {
    if (!enc.queuedSkills.some((q) => q.actorId === actor.id && q.skillId === profile.id)) return false;
  } else if (!threat || dist(actor.pos, threat.pos) > RETREAT_AUTO_RANGE
    || (profile.id === 'crusader-bastion-retreat' && activeShield(enc, actor))
    || actor.hp >= actor.stats.maxHp * (SKILL_COMBAT_BY_ID[profile.id].trigger.hpBelow ?? 1.01)) return false;
  if (request?.aim?.point) {
    const landing = aimedRetreatLanding(enc, actor, profile, request.aim.point);
    if (!landing) return false;
    startEmergencyRetreat(enc, actor, profile, landing.facing, landing.to);
  } else if (!beginEmergencyRetreat(enc, actor, profile, threat)) return false;
  if (manual) consumeQueuedSkill(enc, actor, profile.id);
  return true;
}

function stepEmergencyRetreat(enc: Encounter, actor: Combatant, retreat: EmergencyRetreat, dt: number): void {
  const { profile, from, to } = retreat;
  const was = retreat.elapsed;
  retreat.elapsed += dt;
  if (was < profile.windup && retreat.elapsed >= profile.windup) retreatCue(enc, actor, retreat, 'depart',
    profile.mode === 'teleport' ? to : undefined);
  const progress = retreatProgress(retreat);
  if (progress > 0 && !retreat.arrived) {
    if (profile.mode !== 'teleport') {
      const next = { gx: from.gx + (to.gx - from.gx) * progress, gy: from.gy + (to.gy - from.gy) * progress };
      if (retreatLandingOpen(enc, actor, next, progress < 1 && Boolean(actor.retreatAvoidWarnings))
        && lineClear(enc.room, actor.pos, next, actor.anim.footprintTiles)) {
        actor.pos = next;
        while (retreat.trail < 2 && progress >= (retreat.trail + 1) / 3) {
          retreatCue(enc, actor, retreat, 'trail');
          retreat.trail++;
        }
      } else {
        // Recheck moving blockers, rather than clipping through a unit that entered the route.
        retreat.elapsed = profile.windup + profile.travel;
      }
    } else if (progress >= 1 && retreatLandingOpen(enc, actor, to)) {
      actor.pos = { ...to };
    }
    if (retreatProgress(retreat) >= 1) {
      retreat.arrived = true;
      retreatCue(enc, actor, retreat, 'land');
    }
  }
  if (retreat.elapsed >= profile.windup + profile.travel + profile.recovery) actor.emergencyRetreat = undefined;
}

function dashIaido(enc: Encounter, actor: Combatant, iaido: NonNullable<AttackInProgress['iaido']>): void {
  iaido.dashed = true;
  const distance = dist(iaido.from, iaido.aim);
  if (distance > 0) {
    const limit = Math.min(SKILL_TUNING.crimsonIaido.lineReachTiles, distance + 0.8);
    const steps = Math.ceil(limit / 0.2);
    for (let step = steps; step > 0; step--) {
      const fraction = limit * step / (steps * distance);
      const to = {
        gx: iaido.from.gx + (iaido.aim.gx - iaido.from.gx) * fraction,
        gy: iaido.from.gy + (iaido.aim.gy - iaido.from.gy) * fraction,
      };
      if (!canStand(enc.room, to) || !lineClear(enc.room, iaido.from, to)
        || enc.actors.some((other) => other !== actor && living(other) && dist(other.pos, to) < 0.65)) continue;
      actor.pos = to;
      break;
    }
  }
  enc.events.push({ t: enc.timeMs, type: 'iaido-dash', source: actor.id, facing: actor.facing, from: iaido.from, to: { ...actor.pos } });
}

function nearestEnemy(enc: Encounter, actor: Combatant): Combatant | null {
  let bestTroop: Combatant | null = null;
  let bestTroopD = Infinity;
  let seal: Combatant | null = null;
  let sealD = Infinity;
  for (const other of enc.actors) {
    if (!canAttack(actor, other) || other.state === 'dead' || other.state === 'gone') continue;
    const d = dist(actor.pos, other.pos);
    if (other.sealOwner !== undefined) {
      if (d < sealD) { sealD = d; seal = other; }
    } else if (d < bestTroopD) {
      bestTroopD = d; bestTroop = other;
    }
  }
  // Threat-first: engage enemy troops within aggroRange before hitting the crystal seal.
  if (bestTroop && (bestTroopD <= actor.stats.aggroRange || !seal)) return bestTroop;
  return seal ?? bestTroop;
}

export function startVharokPhaseTransition(enc: Encounter, boss: Combatant): boolean {
  if (enc.winner || boss.monster !== 'abyssal-reaper' || boss.hp <= 0 || !living(boss) || boss.attack) return false;
  const durationMs = VHAROK_TUNING.phaseTransitionDurationMs;
  const attackId = enc.nextAttackId++;
  boss.attack = {
    id: attackId, targetId: boss.id, elapsedMs: 0,
    impactMs: durationMs, lengthMs: durationMs,
    timeScale: 1, windupScale: 1, impactClipMs: durationMs, castMs: durationMs,
    hitApplied: true, skillId: 'phase-transition', skillClip: null,
    vharokPhaseTransition: { startedAt: enc.timeMs },
  };
  setState(boss, 'attack');
  enc.events.push({ t: enc.timeMs, type: 'vharok-phase-transition', source: boss.id, at: { ...boss.pos }, durationMs });
  return true;
}

export function startVharokSkill(
  enc: Encounter,
  boss: Combatant,
  skillId: VharokSkillId,
  target: Combatant,
): boolean {
  if (enc.winner || boss.monster !== 'abyssal-reaper' || boss.hp <= 0 || !living(boss)
    || boss.attack || (boss.stunUntilMs ?? 0) > enc.timeMs || (boss.freezeUntilMs ?? 0) > enc.timeMs) return false;
  const spec = VHAROK_SKILLS[skillId];
  const bossCell = cellOf(boss.pos);
  const targetCell = cellOf(target.pos);
  let cells: { gx: number; gy: number }[];
  if (skillId === 'abyssal-cleave') cells = abyssalCleaveCells(enc.room, boss.pos, target.pos);
  else if (skillId === 'earthbreaker') cells = earthbreakerCells(enc.room, bossCell);
  else if (skillId === 'phantom-reap') cells = phantomReapCells(enc.room, boss.pos, target.pos);
  else if (skillId === 'chains-of-damnation') cells = chainsOfDamnationCells(enc.room, targetCell);
  else if (skillId === 'soul-harvest') cells = soulHarvestCells(enc.room, bossCell);
  else cells = eclipseOfTheDamnedCells(enc.room, bossCell);

  if (cells.length === 0 || !hasSafeEscapeTile(enc.room, bossCell, cells)) return false;

  const clip = (boss.anim.clips as Record<string, ClipDef | undefined>).cast ?? boss.anim.clips.attack;
  const impactClipMs = impactTimeMs(clip);
  const attackId = enc.nextAttackId++;
  boss.facing = facingFromGridDelta(target.pos.gx - boss.pos.gx, target.pos.gy - boss.pos.gy, boss.facing);
  boss.attack = {
    id: attackId, targetId: target.id, elapsedMs: 0,
    impactMs: spec.windupMs, lengthMs: spec.windupMs + spec.recoveryMs,
    timeScale: 1, windupScale: impactClipMs / spec.windupMs, impactClipMs, castMs: spec.windupMs,
    hitApplied: false, skillId, skillClip: null,
    vharokCast: {
      skillId,
      startedAt: enc.timeMs,
      cells,
      origin: { ...boss.pos },
      targetPos: { ...target.pos },
    },
  };
  setState(boss, 'attack');
  enc.events.push({
    t: enc.timeMs,
    type: 'vharok-windup',
    source: boss.id,
    skillId,
    attackId,
    cells,
    origin: { ...boss.pos },
    targetPos: { ...target.pos },
    windupMs: spec.windupMs,
  });
  enc.events.push({
    t: enc.timeMs,
    type: 'warning-tiles',
    source: boss.id,
    cells,
    warningMs: spec.windupMs,
    tone: 'void',
    cancelOnDeath: true,
  });
  warnEnemyArea(enc, boss, skillId, (point) => inMarkedCells(cells, point));
  return true;
}

function resolveVharokSkill(
  enc: Encounter,
  boss: Combatant,
  atk: AttackInProgress,
  cast: NonNullable<AttackInProgress['vharokCast']>,
): void {
  if (enc.winner || !living(boss)) return;
  const spec = VHAROK_SKILLS[cast.skillId];
  const baseStat = spec.kind === 'physical' ? boss.stats.damage : (boss.stats.magicAttack || boss.stats.damage);
  const damage = Math.max(1, Math.round(baseStat * spec.damageMul));
  const hitTargets: GridPoint[] = [];
  let uniqueDamaged = 0;

  for (const target of heroes(enc)) {
    if (!inMarkedCells(cast.cells, target.pos)) continue;
    const hpBefore = target.hp;
    reactToEnemyAttack(enc, boss, target, damage);
    resolveEnemyAreaHit(enc, boss, target, cast.skillId, atk.id, damage);
    hitTargets.push({ ...target.pos });
    if (target.hp < hpBefore) uniqueDamaged += 1;

    if (!living(target)) continue;
    if (cast.skillId === 'earthbreaker') {
      applyStun(enc, target, VHAROK_TUNING.earthbreakerStunMs, cast.skillId);
    } else if (cast.skillId === 'phantom-reap') {
      target.archerSlow = {
        factor: 1 - VHAROK_TUNING.phantomReapSlowPct / 100,
        untilMs: Math.max(target.archerSlow?.untilMs ?? 0, enc.timeMs + VHAROK_TUNING.phantomReapSlowMs),
      };
    } else if (cast.skillId === 'chains-of-damnation') {
      target.rootUntilMs = Math.max(target.rootUntilMs ?? 0, enc.timeMs + VHAROK_TUNING.chainsRootMs);
    } else if (cast.skillId === 'eclipse-of-the-damned') {
      target.discordDebuff = {
        reductionPct: VHAROK_TUNING.eclipseCurseReductionPct,
        untilMs: Math.max(target.discordDebuff?.untilMs ?? 0, enc.timeMs + VHAROK_TUNING.eclipseCurseDurationMs),
      };
    }
  }

  let healed = 0;
  if (cast.skillId === 'soul-harvest' && uniqueDamaged > 0) {
    const rawPct = Math.min(
      VHAROK_TUNING.soulHarvestHealCapPct,
      uniqueDamaged * VHAROK_TUNING.soulHarvestHealPerHeroPct,
    );
    const amount = Math.max(1, Math.round(boss.stats.maxHp * rawPct));
    const before = boss.hp;
    boss.hp = Math.min(boss.stats.maxHp, boss.hp + amount);
    healed = boss.hp - before;
    if (healed > 0) {
      enc.events.push({
        t: enc.timeMs,
        type: 'heal',
        healId: enc.nextEffectId++,
        source: boss.id,
        target: boss.id,
        skillId: 'soul-harvest',
        amount: healed,
        hpAfter: boss.hp,
      });
    }
  }

  enc.events.push({
    t: enc.timeMs,
    type: 'vharok-impact',
    source: boss.id,
    skillId: cast.skillId,
    cells: cast.cells,
    origin: cast.origin,
    targetPos: cast.targetPos,
    hitTargets,
    healed,
  });
}

export function startAbsoluteZero(enc: Encounter, boss: Combatant): boolean {
  if (enc.winner || boss.monster !== 'skarr' || boss.hp <= 0 || !living(boss)
    || boss.attack || (boss.stunUntilMs ?? 0) > enc.timeMs || (boss.freezeUntilMs ?? 0) > enc.timeMs) return false;
  const cells = absoluteZeroFootprint(enc.room, cellOf(boss.pos));
  const targets = heroes(enc);
  if (!targets.some((hero) => inMarkedCells(cells, hero.pos))) return false;
  const clip = (boss.anim.clips as Record<string, ClipDef | undefined>).cast ?? boss.anim.clips.attack;
  const windup = ABSOLUTE_ZERO.windupMs;
  const impactClipMs = impactTimeMs(clip);
  const attackId = enc.nextAttackId++;
  boss.attack = {
    id: attackId, targetId: boss.id, elapsedMs: 0,
    impactMs: windup, lengthMs: windup + clipLengthMs(clip) - impactClipMs,
    timeScale: 1, windupScale: impactClipMs / windup, impactClipMs, castMs: windup,
    hitApplied: false, skillId: ABSOLUTE_ZERO.id, skillClip: null,
    absoluteZero: { startedAt: enc.timeMs, cells },
  };
  setState(boss, 'attack');
  enc.events.push({ t: enc.timeMs, type: 'absolute-zero-windup', source: boss.id, attackId, cells });
  warnEnemyArea(enc, boss, ABSOLUTE_ZERO.id, (point) => inMarkedCells(cells, point));
  return true;
}

function resolveAbsoluteZero(enc: Encounter, boss: Combatant, atk: AttackInProgress, cells: GridPoint[]): void {
  if (enc.winner || !living(boss)) return;
  const { id, damageMultiplier, freezeMs } = ABSOLUTE_ZERO;
  const damage = Math.round(boss.stats.damage * damageMultiplier);
  boss.kharokCastReadyAt = Math.max(boss.kharokCastReadyAt ?? 0, enc.timeMs + freezeMs);
  enc.events.push({ t: enc.timeMs, type: 'absolute-zero-impact', source: boss.id, cells });
  for (const target of heroes(enc)) {
    if (!inMarkedCells(cells, target.pos)) continue;
    reactToEnemyAttack(enc, boss, target, damage);
    resolveEnemyAreaHit(enc, boss, target, id, atk.id, damage);
    applyFreeze(enc, boss.id, target, freezeMs, id);
  }
}

/** Lock the nearest legal 5 × 5 patch that still contains the chosen hero. */
export function startVoidSingularity(enc: Encounter, boss: Combatant, target: Combatant): boolean {
  const tuning = VOID_SINGULARITY;
  if (enc.winner || enc.voidSingularity || boss.monster !== 'hollow-regent'
    || !living(boss) || !living(target) || (boss.stunUntilMs ?? 0) > enc.timeMs) return false;
  const aim = cellOf(target.pos);
  let chosen: { center: GridPoint; cells: { gx: number; gy: number }[]; distance: number } | undefined;
  for (let dx = -2; dx <= 2; dx++) {
    for (let dy = -2; dy <= 2; dy++) {
      const center = cellCenter(aim.gx + dx, aim.gy + dy);
      const distance = dx * dx + dy * dy;
      if (chosen && distance >= chosen.distance) continue;
      const cells = [];
      for (let x = -2; x <= 2; x++) {
        for (let y = -2; y <= 2; y++) cells.push({ gx: aim.gx + dx + x, gy: aim.gy + dy + y });
      }
      if (cells.every((cell) => isFloor(enc.room, cell))) chosen = { center, cells, distance };
    }
  }
  if (!chosen) return false;
  const { center, cells } = chosen;
  const attackId = enc.nextAttackId++;
  const startedAt = enc.timeMs;
  const opensAt = startedAt + tuning.windupMs;
  enc.voidSingularity = {
    attackId, source: boss.id, center, opened: false, startedAt, opensAt,
    endsAt: opensAt + tuning.vortexMs, nextTickAt: opensAt + tuning.tickMs,
    nextTrailAt: opensAt, damage: boss.stats.damage,
  };
  boss.facing = facingFromGridDelta(center.gx - boss.pos.gx, center.gy - boss.pos.gy, boss.facing);
  boss.attack = {
    id: attackId, targetId: target.id, elapsedMs: 0, impactMs: tuning.windupMs, lengthMs: tuning.windupMs,
    timeScale: 1, windupScale: 1, impactClipMs: tuning.windupMs, castMs: tuning.windupMs,
    hitApplied: false, skillId: 'void-singularity', skillClip: null, voidWindup: true,
  };
  setState(boss, 'attack');
  enc.events.push({ t: startedAt, type: 'void-singularity-windup', source: boss.id, cells });
  warnEnemyArea(enc, boss, 'void-singularity', (point) => isInsideVoid(point, center, 2.5));
  return true;
}

function isInsideVoid(pos: GridPoint, center: GridPoint, radius: number): boolean {
  const dx = pos.gx - center.gx, dy = pos.gy - center.gy;
  return dx >= -radius && dx < radius && dy >= -radius && dy < radius;
}

function stepVoidSingularity(enc: Encounter, dt: number): Set<Combatant> | undefined {
  const field = enc.voidSingularity;
  if (!field) return;
  const boss = enc.actors.find((actor) => actor.id === field.source && living(actor));
  if (!boss || enc.winner) {
    enc.voidSingularity = undefined;
    return;
  }
  const tuning = VOID_SINGULARITY;
  const now = enc.timeMs;
  if (now + 1e-7 < field.opensAt) {
    if (boss.attack?.voidWindup) boss.attack.elapsedMs = now - field.startedAt;
    return;
  }
  if (!field.opened) {
    field.opened = true;
    if (boss.attack?.voidWindup) {
      boss.attack = null;
      setState(boss, 'idle');
      boss.regentCastTail = true;
    }
    enc.events.push({ t: now, type: 'void-singularity-open', center: field.center });
  }
  const victims = heroes(enc).filter((hero) => isInsideVoid(hero.pos, field.center, 2.5));
  const span = Math.max(0, Math.min(now, field.endsAt) - Math.max(now - dt, field.opensAt));
  const age = Math.max(0, now - field.opensAt);
  const facing = DIRECTIONS[Math.floor(age / tuning.spinFrameMs) % DIRECTIONS.length];
  const emitTrail = now + 1e-7 >= field.nextTrailAt && now + 1e-7 < field.endsAt;
  const trail: GridPoint[] = [];
  for (const hero of victims) {
    if (emitTrail) trail.push({ ...hero.pos });
    const x = hero.pos.gx - field.center.gx, y = hero.pos.gy - field.center.gy;
    const radius = Math.hypot(x, y);
    const angle = Math.atan2(y, x);
    const spin = tuning.orbitRadiansPerSecond * span / 1000;
    const nextRadius = radius <= tuning.captureRadius
      ? Math.min(0.20, radius)
      : Math.max(0.20, radius - tuning.pullTilesPerSecond * span / 1000);
    const next = {
      gx: field.center.gx + Math.cos(angle + spin) * nextRadius,
      gy: field.center.gy + Math.sin(angle + spin) * nextRadius,
    };
    // At outer corners, use radial motion if the next angular step leaves the marked cells.
    if (hero.soulBurst?.cast) continue;
    hero.pos = isInsideVoid(next, field.center, 2.5) ? next : {
      gx: field.center.gx + Math.cos(angle) * nextRadius,
      gy: field.center.gy + Math.sin(angle) * nextRadius,
    };
    hero.facing = facing;
    hero.attack = null;
    setState(hero, 'idle');
  }
  if (emitTrail) {
    field.nextTrailAt += tuning.trailMs;
    field.trail = { t: now, points: trail };
  }
  const hit = (hero: Combatant, multiplier: number, skillId: string) => {
    applyHit(enc, boss.id, field.attackId, hero, {
      damage: Math.round(field.damage * multiplier), critChancePct: 0, critDamagePct: 100,
    }, undefined, skillId);
  };
  while (field.nextTickAt <= Math.min(now + 1e-7, field.endsAt)) {
    for (const hero of victims) if (living(hero)) hit(hero, tuning.tickMultiplier, 'void-singularity-tick');
    field.nextTickAt += tuning.tickMs;
  }
  if (now + 1e-7 >= field.endsAt) {
    enc.voidSingularity = undefined;
    enc.events.push({ t: now, type: 'void-singularity-collapse', center: field.center });
    for (const hero of victims) {
      if (!living(hero) || !isInsideVoid(hero.pos, field.center, 1.5)) continue;
      reactToEnemyAttack(enc, boss, hero);
      hit(hero, tuning.burstMultiplier, 'void-singularity');
      if (living(hero)) applyStun(enc, hero, tuning.stunMs, 'void-singularity');
    }
  }
  return new Set(victims);
}

function stepDamageOverTime(
  enc: Encounter,
  actor: Combatant,
  effect: DamageOverTime | null | undefined,
  fallbackTickMs: number,
): DamageOverTime | null {
  if (!effect) return null;
  if (enc.timeMs + 1e-6 >= effect.nextTickMs && effect.nextTickMs <= effect.untilMs + 1e-6 && living(actor)) {
    const status = skillStatusEffect(effect.skillId ?? '');
    const source = enc.actors.find((entry) => entry.id === effect.source);
    applyHit(enc, effect.source, enc.nextAttackId++, actor, {
      damage: effect.damage,
      critChancePct: source?.stats.critChancePct ?? 0,
      ultimateProcs: effect.ultimateProcs,
      critDamagePct: source?.stats.critDamagePct ?? BASE_CRIT_DAMAGE_PCT,
    }, undefined, effect.skillId, true, status.ticksCanCrit, true);
    effect.nextTickMs += status.tickMs || fallbackTickMs;
  }
  return enc.timeMs > effect.untilMs || actor.hp <= 0 ? null : effect;
}

function tryNewActive(enc: Encounter, actor: Combatant, target: Combatant | null): boolean {
  const control = leaderControl(enc, actor);
  const legacyManual = actor.team === 'hero' && enc.skillMode === 'manual';
  const canReach = (id: string, unit: Combatant) =>
    withinSkillRange(actor, unit, id) && lineClear(enc.room, actor.pos, unit.pos);
  const pendingPhysical = (foe: Combatant) => {
    if (!foe.attack || foe.attack.hitApplied) return false;
    const skillId = foe.attack.skillId;
    const rule = SKILL_COMBAT_BY_ID[skillId ?? foe.basicSkillId ?? ''];
    return rule ? rule.damageType === 'physical' : !isMagicAttack(foe, skillId ?? undefined);
  };
  const pendingMelee = (foe: Combatant) => pendingPhysical(foe) && foe.stats.range < 2
    && !DIRECT_RANGED_SKILLS.has(foe.attack?.skillId ?? '');
  const candidate = (id: string, manual = false): Combatant | null => {
    if (!NEW_ACTIVE_IDS.has(id) || !skillReady(actor, id, enc.timeMs)) return null;
    if (id === 'gunner-gunners-determination') return target || manual ? actor : null;
    const support = id === 'alchemist-potion-pitcher' || id === 'druid-guardian-of-thorns';
    if (support) {
      const allies = manual && queuedSkill(enc, actor, id)?.aim?.allyId
        ? fieldSkillAllies(enc, actor, id) : enc.actors.filter((ally) => ally.team === actor.team && living(ally));
      const reachable = allies.filter((ally) => canReach(id, ally));
      const byHealth = (a: Combatant, b: Combatant) => a.hp / a.stats.maxHp - b.hp / b.stats.maxHp;
      if (!manual && id === 'alchemist-potion-pitcher') {
        const amount = scaleOutgoingHealing(actor, newSkillBaseAmount(actor, id));
        let best: Combatant | null = null;
        let bestHealing = 0;
        for (const center of reachable) {
          const splash = allies.filter((ally) => inCenteredSquare(center.pos, ally.pos, POTION_PITCHER_WIDTH));
          if (splash.filter((ally) => ally.hp < ally.stats.maxHp * POTION_PITCHER_AUTO_HP).length < 2) continue;
          const healing = splash.reduce((total, ally) => total + Math.min(ally.stats.maxHp - ally.hp,
            soulHealing(enc, ally, amount)), 0);
          if (healing > bestHealing || (best && healing === bestHealing && byHealth(center, best) < 0)) {
            best = center;
            bestHealing = healing;
          }
        }
        return best;
      }
      return reachable.filter((ally) =>
        (id !== 'alchemist-potion-pitcher' || ally.hp < ally.stats.maxHp)
        && (id !== 'druid-guardian-of-thorns' || (ally.newSkillStatus?.thorns?.until ?? 0) <= enc.timeMs)
        && (manual || enemiesOf(enc, actor).some((foe) =>
          foe.attack?.targetId === ally.id && pendingMelee(foe))))
        .sort(byHealth)[0] ?? null;
    }
    if (!manual && id === 'brawler-grand-slam') {
      const enemies = enemiesOf(enc, actor).filter((foe) => canAutoEngage(actor, foe));
      const centers = enemies.filter((foe) => canReach(id, foe)).sort((a, b) =>
        Number(b === target) - Number(a === target));
      return centers.find((center) => enemies.some((foe) => foe !== center
        && dist(center.pos, foe.pos) <= GRAND_SLAM_RADIUS && lineClear(enc.room, center.pos, foe.pos)))
        ?? centers.find((center) => enc.actors.some((ally) => ally !== actor && ally.team === actor.team
          && living(ally) && ally.stats.range < 2 && !isMagicAttack(ally, ally.basicSkillId ?? undefined)
          && dist(ally.pos, center.pos) <= ally.stats.range && lineClear(enc.room, ally.pos, center.pos)))
        ?? null;
    }
    if (!manual && id === 'fencer-disarming-thrust') {
      const frontline = enc.actors.filter((ally) => ally.team === actor.team && living(ally) && ally.stats.range < 2);
      const threat = enemiesOf(enc, actor).filter((foe) => canReach(id, foe) && pendingPhysical(foe)
        && frontline.some((ally) => foe.attack?.targetId === ally.id))
        .sort((a, b) => b.stats.damage - a.stats.damage)[0];
      if (threat) return threat;
    }
    if (!target || !canReach(id, target)) return null;
    if (!manual && id === 'priest-silenctum' && (!target.attack || target.attack.hitApplied
      || !castingSpell(target, target.attack.skillId) || target.boss)) return null;
    return target;
  };
  if (control || legacyManual) {
    const id = consumeQueuedSkill(enc, actor, undefined, (id) => candidate(id, true) !== null, false, true);
    const aim = id ? candidate(id, true) : null;
    if (id && aim) {
      if (aim !== actor) faceToward(enc, actor, aim.pos);
      startAttack(enc, actor, aim, id);
      return true;
    }
    if (!control) return false;
  }
  for (const state of actor.skillStates ?? []) {
    // Keep the established auto-selection order for Tempo Break and Ninpou Flame (prioritized after Shadow Clone / Thunder Seal).
    if (state.skillId === TEMPO_BREAK || state.skillId === 'ninja-ninpou-flame') continue;
    if (!automaticSkill(enc, actor, state.skillId)) continue;
    const aim = candidate(state.skillId);
    if (!aim) continue;
    if (aim !== actor) faceToward(enc, actor, aim.pos);
    startAttack(enc, actor, aim, state.skillId);
    return true;
  }
  return false;
}

function movementStep(enc: Encounter, actor: Combatant, combatDt: number): number {
  const slow = actor.archerSlow && actor.archerSlow.untilMs > enc.timeMs ? actor.archerSlow.factor : 1;
  const chill = actor.boss ? chillMultiplier(actor, enc.timeMs) : 1;
  return blessedMoveSpeed(actor, enc.timeMs) * Math.min(slow * chill, ninjaMoveSlowFactor(actor, enc.timeMs),
    lanternChill(actor, enc.timeMs), petalTempestMoveFactor(enc, actor), heavenFistSlowFactor(actor.heavenFistSlowUntilMs, enc.timeMs),
    phantomAmbushSlowFactor(actor.phantomAmbushSlowUntilMs, enc.timeMs), trinitySlowFactor(actor.trinitySlowUntilMs, enc.timeMs)) * combatDt / 1000;
}

export function requestFieldMove(enc: Encounter, point: GridPoint, actorId = enc.fieldControl?.leaderId): boolean {
  const control = fieldControlFor(enc, actorId);
  const actor = enc.actors.find(a => a.id === control?.leaderId && a.hp > 0 && living(a));
  if (!control || !actor || enc.winner !== null) return false;
  const floor = (cell: Cell) => isFloor(enc.room, cell);
  const footprint = actor.anim.footprintTiles;
  const goal = cellOf(point);
  const destination = canStand(enc.room, point, footprint) ? point : cellCenter(goal.gx, goal.gy);
  let path: GridPoint[] | null = null;
  if (floor(goal) && canStand(enc.room, destination, footprint)) {
    if (walkSegmentClear(actor.pos, destination, floor, footprint)) path = [destination];
    else {
      const start = cellOf(actor.pos);
      const raw = findPath8(enc.room, start, goal,
        cell => !canStand(enc.room, cellCenter(cell.gx, cell.gy), footprint));
      if (raw) {
        raw.unshift(cellCenter(start.gx, start.gy));
        raw.push(destination);
        path = smoothPath(actor.pos, raw, floor, footprint);
      }
    }
  }
  if (!path) {
    control.feedback = 'Cannot walk there';
    return false;
  }
  cancelFieldCast(enc, actorId);
  control.reservedSkill = null;
  control.attackUntil = 0;
  control.attackTargetId = undefined;
  control.attackPersist = false;
  control.attackPursue = false;
  control.targetId = null;
  control.moveRoute = path;
  return true;
}

function stepFieldRoute(enc: Encounter, actor: Combatant, control: FieldControl, dt: number): void {
  const route = control.moveRoute!;
  const goal = route[0];
  if (!walkSegmentClear(actor.pos, goal, cell => isFloor(enc.room, cell), actor.anim.footprintTiles)) {
    control.moveRoute = undefined;
    control.feedback = 'Path blocked';
    setState(actor, 'idle');
    return;
  }
  if (lanternRooted(actor, enc.timeMs) || (actor.rootUntilMs ?? 0) > enc.timeMs) {
    setState(actor, 'idle');
    return;
  }
  const t = Math.min(1, movementStep(enc, actor, dt) / Math.max(1e-9, dist(actor.pos, goal)));
  faceToward(enc, actor, goal);
  actor.pos = { gx: actor.pos.gx + (goal.gx - actor.pos.gx) * t, gy: actor.pos.gy + (goal.gy - actor.pos.gy) * t };
  setState(actor, 'walk');
  actor.walkMs += dt;
  if (t === 1) {
    route.shift();
    if (!route.length) control.moveRoute = undefined;
  }
}

function moveFieldLeader(enc: Encounter, actor: Combatant, control: FieldControl, combatDt: number): boolean {
  if (lanternRooted(actor, enc.timeMs) || (actor.rootUntilMs ?? 0) > enc.timeMs) return false;
  const { x, y } = control.movement;
  const grid = screenDeltaToGrid(enc.room.projection, x, y);
  const length = Math.hypot(grid.gx, grid.gy);
  if (length <= 1e-9) return false;
  const step = movementStep(enc, actor, combatDt) * Math.min(1, Math.hypot(x, y)) / length;
  const dx = grid.gx * step;
  const dy = grid.gy * step;
  const before = actor.pos;
  const floor = (cell: Cell) => isFloor(enc.room, cell);
  const reach = (gx: number, gy: number) => walkSegmentClear(before, { gx, gy }, floor, actor.anim.footprintTiles);
  const next = { gx: before.gx + dx, gy: before.gy + dy };
  if (reach(next.gx, next.gy)) actor.pos = next;
  else if (dx !== 0 && reach(next.gx, before.gy)) actor.pos = { gx: next.gx, gy: before.gy };
  else if (dy !== 0 && reach(before.gx, next.gy)) actor.pos = { gx: before.gx, gy: next.gy };
  else return false;
  actor.facing = facingFromGridDelta(actor.pos.gx - before.gx, actor.pos.gy - before.gy, actor.facing);
  setState(actor, 'walk');
  actor.walkMs += combatDt;
  return true;
}

function stepActor(enc: Encounter, actor: Combatant, dt: number, regenTicks: number, caughtByVoid = false, raid?: RaidSlamWarnings): void {
  const control = leaderControl(enc, actor);
  actor.stateMs += dt;
  if (actor.unequippedSkillCooldowns) {
    for (const [id, state] of actor.unequippedSkillCooldowns) {
      state.remainingMs = Math.max(0, state.remainingMs - dt);
      if (state.remainingMs === 0) actor.unequippedSkillCooldowns.delete(id);
    }
  }
  if (actor.state === 'dead' || actor.state === 'gone') return;
  const { stats } = actor;
  if (actor.bastionOfFaithDisarmed && actor.hp > stats.maxHp * SKILL_TUNING.bastionOfFaith.rearmAbove) {
    actor.bastionOfFaithDisarmed = false;
  }
  const maxMp = stats.maxMp ?? 0;
  if (regenTicks > 0 && actor.hp > 0 && actor.state !== 'leaving' && !actor.exitPath) {
    if (actor.mp < maxMp) actor.mp = Math.min(maxMp, actor.mp + manaRegenPerTick(stats) * regenTicks);
    const troop = !actor.monster && !actor.summon && !immovable(actor)
      && (actor.team === 'hero' || actor.basicSkillId !== undefined);
    if (troop && actor.hp < stats.maxHp) {
      actor.hp = Math.min(stats.maxHp, actor.hp + soulHealing(enc, actor, hpRegenPerTick(stats) * regenTicks, false));
    }
  }
  const symphony = actor.grandSymphony;
  if (symphony) {
    if (actor.hp > 0 && actor.state !== 'leaving' && enc.winner === null) {
      while (symphony.nextTickMs <= symphony.untilMs && symphony.nextTickMs <= enc.timeMs + 1e-6) {
        if (maxMp > 0) actor.mp = Math.min(maxMp, actor.mp + symphony.manaPerTick);
        symphony.nextTickMs += symphony.tickMs;
      }
    }
    if (enc.timeMs + 1e-6 >= symphony.untilMs) actor.grandSymphony = undefined;
  }
  if (actor.enchantShield && enc.timeMs >= actor.enchantShield.untilMs) actor.enchantShield = undefined;
  if (actor.enchantFrost && enc.timeMs >= actor.enchantFrost.untilMs) actor.enchantFrost = undefined;
  if (actor.enlightenment && enc.timeMs >= actor.enlightenment.untilMs) actor.enlightenment = undefined;
  const combatDt = dt * combatClockScale(actor, enc.timeMs) * (1 - soulSlow(enc, actor));
  actor.soulBurstHaste = soulDomain(enc, actor, 'bard', true) ? 20 : undefined;
  for (const [kind, dot] of actor.soulBurstDot ?? []) {
    if (enc.timeMs + 1e-6 >= dot.nextTickMs && dot.nextTickMs <= dot.untilMs + 1e-6) {
      dot.nextTickMs += 1000;
      applyHit(enc, dot.source, enc.nextAttackId++, actor, {
        damage: dot.damage, critChancePct: 0, critDamagePct: 100,
        soul: { magic: kind !== 'rogue', critical: false, bypass: 0, element: kind === 'dragoon' ? 'fire' : kind === 'alchemist' ? 'poison' : 'neutral' },
      }, undefined, SOUL_BURST_ACTION + '-' + kind, true, false, true);
      if (!living(actor)) return;
    }
    if (enc.timeMs > dot.untilMs) actor.soulBurstDot?.delete(kind);
  }
  if (actor.enchantBurn && enc.winner === null) {
    for (const [source, burn] of actor.enchantBurn) {
      if (enc.timeMs < burn.nextMs) continue;
      burn.nextMs += ENCHANT_PROCS.blazing.tickMs;
      if (--burn.ticks === 0) actor.enchantBurn.delete(source);
      applyHit(enc, source, enc.nextAttackId++, actor,
        { damage: burn.damage, critChancePct: 0, critDamagePct: 100 }, undefined, 'enchant-blazing', true);
      if (!living(actor)) return;
    }
    if (!actor.enchantBurn.size) actor.enchantBurn = undefined;
  }
  actor.cooldownMs = Math.max(0, actor.cooldownMs - combatDt);
  for (const st of actor.skillStates ?? []) st.remainingMs = Math.max(0, st.remainingMs - dt);
  if (actor.shield && enc.timeMs > actor.shield.untilMs) actor.shield = null;
  if (actor.guard && enc.timeMs > actor.guard.untilMs) actor.guard = null;
  if (actor.blessing && enc.timeMs >= actor.blessing.untilMs) actor.blessing = undefined;
  if (actor.songBuff && enc.timeMs > actor.songBuff.untilMs) actor.songBuff = null;
  if (actor.triggerRush && enc.timeMs > actor.triggerRush.untilMs) actor.triggerRush = null;
  if (actor.bladeRhythm && enc.timeMs >= actor.bladeRhythm.untilMs) actor.bladeRhythm = undefined;
  if (actor.stillwaterDraw && enc.timeMs >= actor.stillwaterDraw.untilMs) actor.stillwaterDraw = null;
  if (actor.experimentalElixirUntilMs !== undefined && actor.experimentalElixirUntilMs <= enc.timeMs) {
    actor.experimentalElixirUntilMs = undefined;
  }
  if (actor.killingIntentUntilMs !== undefined && actor.killingIntentUntilMs <= enc.timeMs) actor.killingIntentUntilMs = undefined;
  if (actor.alchemistHaste && enc.timeMs >= actor.alchemistHaste.untilMs) actor.alchemistHaste = undefined;
  if (actor.enGarde && enc.timeMs >= actor.enGarde.untilMs) actor.enGarde = undefined;
  if (actor.exposed && enc.timeMs > actor.exposed.untilMs) actor.exposed = undefined;
  if (actor.riposte && enc.timeMs > actor.riposte.untilMs) {
    // No hit landed in the guard window: refund half of Riposte's cooldown.
    if (!actor.riposte.hitTaken) {
      const st = actor.skillStates?.find((x) => x.skillId === 'fencer-riposte')
        ?? actor.unequippedSkillCooldowns?.get('fencer-riposte');
      if (st) {
        const ms = Math.round(st.cooldownMs * SKILL_TUNING.fencer.riposte.missRefundPct / 100);
        st.remainingMs = Math.max(0, st.remainingMs - ms);
        enc.events.push({ t: enc.timeMs, type: 'fencer-refund', actor: actor.id, skillId: 'fencer-riposte', ms });
      }
    }
    actor.riposte = undefined;
  }
  if (actor.miasmaDebuff && enc.timeMs > actor.miasmaDebuff.untilMs) actor.miasmaDebuff = undefined;
  actor.poison = stepDamageOverTime(enc, actor, actor.poison, SKILL_TUNING.miasmaPool.poisonTickMs);
  if (actor.hp <= 0) return;
  if (actor.discordDebuff && enc.timeMs > actor.discordDebuff.untilMs) actor.discordDebuff = null;
  if (actor.tempoBreak && enc.timeMs >= actor.tempoBreak.untilMs) actor.tempoBreak = null;
  if (actor.appraiseMark && enc.timeMs > actor.appraiseMark.untilMs) actor.appraiseMark = null;
  if (actor.heavyOverheadDefUntilMs !== undefined && enc.timeMs > actor.heavyOverheadDefUntilMs) actor.heavyOverheadDefUntilMs = undefined;
  if (actor.goldenCrushingDefUntilMs !== undefined && enc.timeMs > actor.goldenCrushingDefUntilMs) actor.goldenCrushingDefUntilMs = undefined;
  if (actor.bullionCritDmgUntilMs !== undefined && enc.timeMs > actor.bullionCritDmgUntilMs) actor.bullionCritDmgUntilMs = undefined;
  if (actor.covenantWeakenUntilMs !== undefined && enc.timeMs > actor.covenantWeakenUntilMs) actor.covenantWeakenUntilMs = undefined;
  if (actor.seraphicDrUntilMs !== undefined && enc.timeMs > actor.seraphicDrUntilMs) actor.seraphicDrUntilMs = undefined;
  if (actor.emberglassDrUntilMs !== undefined && enc.timeMs > actor.emberglassDrUntilMs) actor.emberglassDrUntilMs = undefined;
  if (actor.dragonrendWeakenUntilMs !== undefined && enc.timeMs > actor.dragonrendWeakenUntilMs) actor.dragonrendWeakenUntilMs = undefined;
  if (actor.evasion && enc.timeMs > actor.evasion.untilMs) actor.evasion = null;
  if (actor.taunt && enc.timeMs > actor.taunt.untilMs) actor.taunt = null;
  if (actor.crusaderDr && enc.timeMs > actor.crusaderDr.untilMs) actor.crusaderDr = null;
  actor.bleed = stepDamageOverTime(enc, actor, actor.bleed, SKILL_TUNING.shadowStar.bleedTickMs);
  if (actor.scarletBleed && actor.hp > 0) actor.scarletBleed = stepDamageOverTime(enc, actor, actor.scarletBleed, 1000);
  if (actor.hp <= 0) return;
  actor.ultimateBleed = stepDamageOverTime(enc, actor, actor.ultimateBleed, 1000);
  if (enc.winner === null && actor.chemicalBurns) {
    actor.chemicalBurns = actor.chemicalBurns.filter(effect => stepDamageOverTime(enc, actor, effect, REACTION_BURN.tickMs));
    if (!actor.chemicalBurns.length) actor.chemicalBurns = undefined;
  }
  if (actor.hp <= 0 || actor.trainingDummy || actor.soulBurst?.cast) return;
  if (actor.stunUntilMs && enc.timeMs >= actor.stunUntilMs) actor.stunUntilMs = null;
  if (actor.freezeUntilMs && enc.timeMs + 1e-6 >= actor.freezeUntilMs) {
    if (actor.freezeSkillId === ABSOLUTE_ZERO.id) {
      enc.events.push({ t: actor.freezeUntilMs, type: 'absolute-zero-thaw', target: actor.id });
    }
    actor.freezeUntilMs = null;
    actor.freezeSkillId = undefined;
  }
  if ((actor.stunUntilMs && enc.timeMs < actor.stunUntilMs) || (actor.freezeUntilMs && enc.timeMs < actor.freezeUntilMs)
    || (actor.newSkillStatus?.sleepUntil ?? 0) > enc.timeMs || (actor.newSkillStatus?.airborneUntil ?? 0) > enc.timeMs) return;

  if (caughtByVoid || actor.attack?.voidWindup) return;
  const pactId = 'reaper-blood-pact';
  if (actor.reaper && enc.winner === null && enc.waveClearedAt === null && !actor.exitPath
    && skillReady(actor, pactId) && ((control && queuedSkill(enc, actor, pactId))
      || actor.hp < actor.stats.maxHp * SKILL_COMBAT_BY_ID[pactId].trigger.hpBelow!)
    && authorizeSkill(enc, actor, pactId)) {
    startBloodPact(enc, actor);
  }
  if (actor.ultimatePoseId !== undefined) {
    if (actor.attack) {
      const fixed = actor.attack.skillId === TRINITY_SEVERANCE || actor.attack.skillId === GALE_PRISM_BARRAGE || actor.attack.skillId === STARPOINT_CONSTELLATION || actor.attack.skillId === PHANTOM_CLONE_AMBUSH || actor.attack.skillId === TWIN_BREATH_CATACLYSM || actor.attack.skillId === SERAPHIM_SANCTUARY || actor.attack.skillId === BRIAR_THORN_MAELSTROM || actor.attack.skillId === GRAND_CROSS_CATHEDRAL || actor.attack.skillId === RUNIC_CONVERGENCE || actor.attack.skillId === ABYSSAL_DAMNATION || actor.attack.skillId === GLACIAL_CATACLYSM || actor.attack.skillId === 'bard-grand-symphony' || actor.attack.skillId === GOLDEN_VERDICT || actor.attack.skillId === CATASTROPHIC_REACTION || actor.attack.skillId === PETAL_TEMPEST || actor.attack.skillId === DEATH_CAROUSEL || actor.attack.skillId === LAST_REAPING || actor.attack.skillId === HEAVEN_SHATTERING_FIST || actor.attack.skillId === THOUSAND_CUTS || actor.attack.skillId === RUNAWAY_FORTUNE;
      actor.attack.elapsedMs += fixed ? dt : combatDt;
      if (actor.attack.skillId === DEATH_CAROUSEL && (actor.deathCarouselUntilMs ?? 0) > enc.timeMs) {
        const locked = enc.actors.find(other => other.id === actor.attack?.targetId && living(other));
        const focus = locked ?? nearestEnemy(enc, actor);
        if (focus) moveSupportToward(enc, actor, focus.pos, 1.6, dt, combatDt * CAROUSEL.move, raid, true);
      }
    }
    return;
  }

  if (actor.emergencyRetreat) {
    if (actor.exitPath || lanternRooted(actor, enc.timeMs) || enc.winner !== null) actor.emergencyRetreat = undefined;
    else { stepEmergencyRetreat(enc, actor, actor.emergencyRetreat, combatDt); return; }
  }

  if (actor.archerRetreat) {
    const retreat = actor.archerRetreat;
    retreat.elapsedMs += combatDt;
    const { progress } = archerQuickstepAt(retreat.elapsedMs);
    actor.pos = {
      gx: retreat.from.gx + (retreat.to.gx - retreat.from.gx) * progress,
      gy: retreat.from.gy + (retreat.to.gy - retreat.from.gy) * progress,
    };
    if (retreat.elapsedMs >= ARCHER_QUICKSTEP_MS) actor.archerRetreat = undefined;
    return;
  }

  if (actor.samurai && (!actor.attack || !actor.attack.skillId) && stepBladeReversal(enc, actor)) return;

  if (tryEmergencyRetreat(enc, actor, dt, raid)) return;

  // Riposte may cut the Fencer's own basic swing short to meet an incoming blow.
  if (actor.fencer && actor.attack && !actor.attack.skillId && !actor.exitPath && tryRiposte(enc, actor)) return;

  if (actor.attack) {
    const atk = actor.attack;
    const previousClipTime = atk.dragoonSkillClip === 'skyward-leap' ? attackClipTime(atk) : 0;
    atk.elapsedMs = atk.absoluteZero
      ? enc.timeMs - atk.absoluteZero.startedAt
      : atk.vharokCast
        ? enc.timeMs - atk.vharokCast.startedAt
        : atk.vharokPhaseTransition
          ? enc.timeMs - atk.vharokPhaseTransition.startedAt
          : atk.elapsedMs + combatDt;
    if (atk.youmuu) stepYoumuu(enc, actor, atk);
    if (atk.lunge) stepLunge(enc, actor, atk);
    if (atk.feint && !atk.hitApplied) stepFeint(enc, actor, atk);
    if (atk.deathArrival && !atk.hitApplied) {
      const { from, to } = atk.deathArrival;
      const progress = Math.max(0, Math.min(1, (atk.elapsedMs / atk.impactMs - 0.15) / 0.69));
      const next = { gx: from.gx + (to.gx - from.gx) * progress, gy: from.gy + (to.gy - from.gy) * progress };
      if (lineClear(enc.room, actor.pos, next, actor.anim.footprintTiles) && dist(actor.pos, next) > 1e-6) {
        actor.pos = next;
        if (!atk.deathArrival.wakeStarted) {
          atk.deathArrival.wakeStarted = true;
          emitNewSkillFx(enc, 'death-wish/dash-wake', from, {
            facing: atk.deathArrival.facing, to, source: actor.id, follow: actor.id, attackId: atk.id, loop: true,
          });
        }
      }
    }
    if (atk.dragoonSkillClip === 'skyward-leap') {
      const clipTime = attackClipTime(atk);
      for (const [type, at] of [['skyward-takeoff', SKYWARD_LEAP_CUES.takeoff], ['skyward-descent', SKYWARD_LEAP_CUES.descent]] as const) {
        if (previousClipTime < at && clipTime >= at) {
          enc.events.push({ t: enc.timeMs, type, source: actor.id, attackId: atk.id, facing: actor.facing, from: { ...actor.pos } });
        }
      }
    }
    // A 900 ms cast spans exactly 54 fixed steps. Allow for accumulated float error.
    const cueTime = atk.elapsedMs + (atk.absoluteZero || atk.vharokCast || atk.serpentCast || atk.sageCast || actor.samurai ? 1e-9 : 0);
    const iaido = atk.iaido;
    if (iaido && !iaido.dashed && cueTime >= iaido.dashMs) dashIaido(enc, actor, iaido);
    const samuraiArea = atk.samuraiSkillClip === 'triple-slash' || !!iaido;
    if (!atk.hitApplied && cueTime >= atk.impactMs) {
      atk.hitApplied = true;
      if (atk.absoluteZero) {
        atk.elapsedMs = Math.max(atk.elapsedMs, atk.impactMs);
        actor.lastAttackActivationMs = enc.timeMs;
        resolveAbsoluteZero(enc, actor, atk, atk.absoluteZero.cells);
      } else if (atk.vharokCast) {
        atk.elapsedMs = Math.max(atk.elapsedMs, atk.impactMs);
        actor.lastAttackActivationMs = enc.timeMs;
        resolveVharokSkill(enc, actor, atk, atk.vharokCast);
      } else if (atk.serpentCast) {
        actor.lastAttackActivationMs = enc.timeMs;
        resolveSerpentCast(enc, actor, atk, atk.serpentCast);
      } else if (atk.kharokCast) {
        actor.lastAttackActivationMs = enc.timeMs;
        resolveKharokRupture(enc, actor, atk, atk.kharokCast);
      } else if (atk.stormTarget || atk.skillId === SAGE.downpour) {
        actor.lastAttackActivationMs = enc.timeMs;
        resolveCue(enc, actor, atk, enc.actors.find((a) => a.id === atk.targetId) ?? actor);
      } else {
        // A dead target loses single-target hits: the clip plays out with no effect and no retarget.
        // Area skills and buffs still land, aimed at where the target fell.
        const locked = enc.actors.find((a) => a.id === atk.targetId);
        const target = locked && living(locked) ? locked : undefined;
        if (target || samuraiArea || (atk.skillId && (RESOLVES_WITHOUT_TARGET.has(atk.skillId) || atk.lanternCenter))) {
          actor.lastAttackActivationMs = enc.timeMs;
          resolveCue(enc, actor, atk, target ?? locked ?? actor);
        }
        if (atk.swordSlashFacing && (actor.swordSlashUntilMs ?? 0) > enc.timeMs
          && enc.winner === null && actor.hp > 0) launchSwordSlash(enc, actor, atk, atk.swordSlashFacing);
      }
    }
    const strikes = atk.strikes;
    while (actor.attack === atk && strikes && cueTime >= strikes.times[strikes.index + 1]) {
      strikes.index++;
      const target = enc.actors.find((a) => a.id === atk.targetId);
      if (samuraiArea || (target && living(target))) {
        actor.lastAttackActivationMs = enc.timeMs;
        resolveCue(enc, actor, atk, target ?? actor);
      }
    }
    //NO IDLE PAUSE ANIMATION DURING BASIC ATTACK
    if (cueTime >= atk.lengthMs) {
      actor.attack = null;
      actor.cooldownMs = (actor.team === 'hero' || enc.duelControls?.has(actor.id)) && !actor.summon && !atk.skillId ? 0 : actor.stats.recoveryMs / atk.timeScale;
      if (atk.skillId) actor.cooldownMs *= postSkillRecoveryMultiplier(actor.stats);
      if (actor.cardCombat?.quickRecovery) {
        actor.cooldownMs *= 0.75;
        actor.cardCombat.quickRecovery = false;
      }
      setState(actor, 'idle');
      if (atk.skillId && tryEmergencyRetreat(enc, actor, dt, raid, true)) return;
    } else {
      return;
    }
  }

  // A swing in progress at victory finishes first, then the troop heads out.
  if (actor.exitPath) { stepLeaving(enc, actor, dt); return; }

  if (control?.moveRoute && enc.winner === null) {
    stepFieldRoute(enc, actor, control, combatDt);
    return;
  }
  const steering = Boolean(control && manualFieldMovement(control));
  const moved = control && steering && moveFieldLeader(enc, actor, control, combatDt);
  const stand = () => {
    if (!moved) setState(actor, 'idle');
  };
  if (control && enc.winner === null) {
    if (steering && queuedSkill(enc, actor)?.route) cancelFieldCast(enc, actor.id);
    if (control.reservedSkill) { stand(); return; }
    if (tryAimedFieldSkill(enc, actor, combatDt)) return;
  } else if (enc.skillMode === 'manual' && actor.team === 'hero' && actor.cooldownMs <= 0
    && enc.winner === null && enc.waveClearedAt === null) {
    const request = queuedSkill(enc, actor);
    if ((request?.skillId === STILLWATER_DRAW || request?.skillId === GUARDIANS_COVENANT)
      && consumeQueuedSkill(enc, actor, request.skillId)) {
      startAttack(enc, actor, actor, request.skillId);
      return;
    }
  }
  const guardian = 'priest-guardian-angel';
  if (actor.caster === 'priest' && actor.cooldownMs <= 0 && enc.winner === null && enc.waveClearedAt === null && skillReady(actor, guardian)) {
    const manual = Boolean(control && queuedSkill(enc, actor, guardian)) || !automaticSkill(enc, actor, guardian);
    if (manual || isTeamInCombat(enc, actor, null)) {
      const ally = guardianAngelTarget(enc, actor);
      if (ally && authorizeSkill(enc, actor, guardian)) {
        faceToward(enc, actor, ally.pos);
        startAttack(enc, actor, ally, guardian);
        return;
      }
    }
  }

  const taunter = actor.taunt && enc.timeMs <= actor.taunt.untilMs
    ? enc.actors.find((a) => a.id === actor.taunt!.targetId && living(a))
    : null;
  const candidates = control ? fieldTargetsForLeader(enc, actor) : [];
  const locked = candidates.find((enemy) => enemy.id === control?.targetId);
  const attackActive = Boolean(control && control.attackTargetId && (control.attackPersist || control.attackPursue || control.attackUntil > enc.timeMs));
  const requestedTarget = attackActive
    ? (control!.attackPersist || control!.attackPursue
      ? enc.actors.find((enemy) => enemy.id === control!.attackTargetId && enemy.hp > 0 && living(enemy) && canAttack(actor, enemy))
      : candidates.find((enemy) => enemy.id === control!.attackTargetId))
    : undefined;
  if (control?.targetId && !locked && !((control.attackPersist || control.attackPursue) && requestedTarget?.id === control.targetId)) control.targetId = null;
  if (control?.attackTargetId && !requestedTarget) {
    if ((control.attackPersist || control.attackPursue) && control.targetId === control.attackTargetId) control.targetId = null;
    control.attackTargetId = undefined;
    control.attackUntil = 0;
    control.attackPersist = false;
    control.attackPursue = false;
    if (control.feedback === 'Moving into range') control.feedback = 'Attack request ended';
  }
  const canPursue = !control || ((control.automation.movement || Boolean((control.attackPersist || control.attackPursue) && requestedTarget)) && !steering);
  // An inspection or target lock alone must not turn into an automatic attack.
  const skillTarget = enc.duelControls && queuedSkill(enc, actor)
    ? candidates.find((enemy) => !enemy.summon && canAttack(actor, enemy))
    : undefined;
  const focus = requestedTarget ?? skillTarget ?? (locked && canAutoEngage(actor, locked) ? locked : undefined);
  const autoTaunter = taunter && canAutoEngage(actor, taunter) ? taunter : null;
  const fieldEngagement = (enc.fieldTargets || control) && canPursue
    ? focus && !autoTaunter
      ? fieldChaseGoal(enc, actor, focus, dist(actor.pos, focus.pos))
      : pickFieldEngagement(enc, actor, autoTaunter)
    : null;
  let target = (enc.fieldTargets || control)
    ? fieldEngagement?.target ?? (control ? autoTaunter ?? focus ?? candidates.find((foe) => canAutoEngage(actor, foe)) ?? null : null)
    : taunter ?? nearestEnemy(enc, actor);
  if (fieldEngagement) enc.fieldTargets?.set(actor, fieldEngagement.target);
  if (control && target && (target === requestedTarget || Boolean(autoTaunter && requestedTarget)) && actor.cooldownMs <= 0
    && (control.duelAttackAim || canBasicHitTarget(enc, actor, target))) {
    const aim = control.duelAttackAim;
    if (!control.attackPersist) {
      control.attackUntil = 0;
      control.attackTargetId = undefined;
      control.attackPursue = false;
    }
    control.duelAttackAim = undefined;
    control.feedback = '';
    faceToward(enc, actor, aim ?? target.pos);
    startAttack(enc, actor, target, null, undefined, undefined, aim);
    return;
  }
  if (!enc.fieldTargets && !control && target && !taunter && actor.stats.range <= 2.2 && (actor.blockedMs ?? 0) >= CROWD_BLOCKED_MS) {
    const alt = pickUnblockedTarget(enc, actor, target);
    if (alt) {
      target = alt;
      actor.blockedMs = 0;
      actor.flankSign = undefined;
    }
  }
  if (target && actor.fencer && tryRiposte(enc, actor)) return;

  // Support-first AI: prioritize heals/shields/buffs and stay tethered to allies.
  let supportTether: { anchor: GridPoint; radius: number } | null = null;
  if (isSupportClass(actor) && enc.winner === null && enc.waveClearedAt === null) {
    const inCombat = isTeamInCombat(enc, actor, target);
    const supportAction = pickSupportAction(enc, actor, inCombat);
    if (supportAction) {
      if (supportAction.kind === 'cast') {
        if (actor.cooldownMs <= 0) {
          if (authorizeSkill(enc, actor, supportAction.skillId)) {
            if (supportAction.ultimate && isUltimate(supportAction.skillId)) {
              startUltimate(enc, actor, supportAction.target, supportAction.skillId, { ...supportAction.target.pos });
            } else {
              if (supportAction.target !== actor) faceToward(enc, actor, supportAction.target.pos);
              startAttack(enc, actor, supportAction.target, supportAction.skillId);
            }
            return;
          }
        } else {
          // Wait briefly in place during recovery so the ready heal/buff fires immediately.
          setState(actor, 'idle');
          return;
        }
      } else if (canPursue) {
        const needsSight = supportAction.requiresLos && !lineClear(enc.room, actor.pos, supportAction.target.pos);
        const stopDist = needsSight ? 0.75 : supportAction.desiredRange;
        moveSupportToward(enc, actor, supportAction.target.pos, stopDist, dt, combatDt, raid);
        return;
      }
    }
    if (inCombat) {
      supportTether = computeSupportTether(enc, actor);
      if (canPursue && supportTether && dist(actor.pos, supportTether.anchor) > supportTether.radius) {
        moveSupportToward(enc, actor, supportTether.anchor, supportTether.radius * 0.75, dt, combatDt, raid);
        return;
      }
    }
  }

  if (target && tryUltimate(enc, actor, target)) return;
  if (actor.cooldownMs <= 0 && enc.winner === null && enc.waveClearedAt === null
    && tryNewActive(enc, actor, target)) return;

  if (actor.crusader && actor.cooldownMs <= 0 && enc.winner === null && enc.waveClearedAt === null
    && skillReady(actor, DIVINE_RETRIBUTION, enc.timeMs)) {
    const ready = (control || enc.skillMode === 'manual') && consumeQueuedSkill(enc, actor, DIVINE_RETRIBUTION)
      || automaticSkill(enc, actor, DIVINE_RETRIBUTION) && enemiesOf(enc, actor).some((foe) => canAutoEngage(actor, foe) && foe.stats.range >= 2
        && dist(foe.pos, actor.pos) <= Math.max(actor.stats.aggroRange, foe.stats.range));
    if (ready) {
      startAttack(enc, actor, actor, DIVINE_RETRIBUTION);
      return;
    }
  }

  if (actor.basicSkillId === 'warden-sword-swing' && actor.cooldownMs <= 0
    && enc.winner === null && enc.waveClearedAt === null && skillReady(actor, SWORD_SLASH, enc.timeMs)) {
    const canCast = (control || enc.skillMode === 'manual') && consumeQueuedSkill(enc, actor, SWORD_SLASH)
      || automaticSkill(enc, actor, SWORD_SLASH) && target && dist(actor.pos, target.pos) <= actor.stats.range + 0.5;
    if (canCast) {
      startAttack(enc, actor, actor, SWORD_SLASH);
      return;
    }
  }

  const intent = 'rogue-killing-intent';
  if (actor.rogue && actor.cooldownMs <= 0 && enc.winner === null && enc.waveClearedAt === null
    && skillReady(actor, intent)
    && authorizeSkill(enc, actor, intent)) {
    startAttack(enc, actor, actor, intent);
    return;
  }

  if (target && actor.samurai && actor.cooldownMs <= 0 && enc.winner === null
    && enc.waveClearedAt === null && tryYoumuu(enc, actor, target)) return;

  if (target && actor.reaper && actor.cooldownMs <= 0 && enc.winner === null && enc.waveClearedAt === null
    && tryDeathArrival(enc, actor)) return;

  // Ninja Smoke Veil: retreat 1 tile opposite facing when an enemy closes in.
  if (target && actor.ninja && actor.cooldownMs <= 0 && skillReady(actor, 'ninja-smoke-veil')
    && dist(actor.pos, target.pos) <= SKILL_TUNING.smokeVeil.triggerRange
    && (!control || authorizeSkill(enc, actor, 'ninja-smoke-veil'))) {
    const dx = actor.pos.gx - target.pos.gx;
    const dy = actor.pos.gy - target.pos.gy;
    const dd = Math.hypot(dx, dy);
    const ux = dd > 1e-6 ? dx / dd : -1;
    const uy = dd > 1e-6 ? dy / dd : 0;
    const dest = { gx: actor.pos.gx + ux * SKILL_TUNING.smokeVeil.retreatTiles, gy: actor.pos.gy + uy * SKILL_TUNING.smokeVeil.retreatTiles };
    if (enc.room.walls.length === 0 || isFloor(enc.room, cellOf(dest))) {
      actor.pos = dest;
    }
    startCooldown(enc, actor, 'ninja-smoke-veil');
    if (actor.skillPower['ninja-shadow-reflex']) {
      const t = SKILL_TUNING.shadowReflex;
      actor.songBuff = {
        attackSpeedPct: t.speedPct,
        castSpeedPct: t.castSpeedPct,
        untilMs: enc.timeMs + t.durationMs,
      };
    }
    enc.events.push({ t: enc.timeMs, type: 'smoke-veil', actor: actor.id });
    startAttack(enc, actor, target, 'ninja-smoke-veil');
    return;
  }

  if (!target) { stand(); return; }
  const d = dist(actor.pos, target.pos);
  const quickstep = ARCHER_RULES.quickstep;
  if (actor.archer && d > 0 && d <= quickstep.triggerRange && skillReady(actor, 'archer-quickstep')) {
    const from = actor.pos;
    const dest = {
      gx: from.gx + (from.gx - target.pos.gx) / d * quickstep.distance,
      gy: from.gy + (from.gy - target.pos.gy) / d * quickstep.distance,
    };
    if (lineClear(enc.room, from, dest) && (!control || authorizeSkill(enc, actor, 'archer-quickstep'))) {
      faceToward(enc, actor, target.pos);
      actor.archerRetreat = { from, to: dest, elapsedMs: 0 };
      actor.archerPoisePct = quickstep.poisePct * actor.skillPower['archer-quickstep'];
      actor.archerQuickstepBonusUntilMs = enc.timeMs + ARCHER_REWORK.quickstepBonusDurationMs;
      startCooldown(enc, actor, 'archer-quickstep');
      setState(actor, 'idle');
      enc.events.push({ t: enc.timeMs, type: 'archer-quickstep', actor: actor.id, from });
      return;
    }
  }
  if ((actor.monster === 'kharok' || actor.monster === 'mycelion' || actor.monster === 'skarr' || actor.monster === 'vaelthorn') && actor.cooldownMs <= 0
    && enc.timeMs >= (actor.kharokCastReadyAt ?? 0)
    && d <= Math.min(4.5, actor.stats.aggroRange)) {
    const party = heroes(enc);
    const isSkarr = actor.monster === 'skarr';
    const clusterRadius = isSkarr ? 2.0 : 1.5;
    let bestAnchor: Combatant = target;
    let bestCount = -1;
    for (const h of party) {
      const count = party.filter((o) => Math.abs(o.pos.gx - h.pos.gx) <= clusterRadius && Math.abs(o.pos.gy - h.pos.gy) <= clusterRadius).length;
      if (count > bestCount) { bestCount = count; bestAnchor = h; }
    }
    const { center, cells } = bossAoeFootprint(enc.room, bestAnchor.pos, isSkarr);
    faceToward(enc, actor, center);
    actor.kharokCastReadyAt = enc.timeMs + 9000;
    const skillId = actor.monster === 'mycelion' ? 'sporefall-bloom'
      : isSkarr ? 'glacial-shatter'
        : actor.monster === 'vaelthorn' ? 'amber-pyre-rupture'
          : 'solar-rupture';
    startAttack(enc, actor, bestAnchor, null, undefined, { skillId, center, cells });
    return;
  }
  if (actor.monster === 'two-headed-serpent' && actor.cooldownMs <= 0
    && enc.timeMs >= (actor.serpentCastReadyAt ?? 0)
    && d <= Math.min(SERPENT_COMBAT.castRange, actor.stats.aggroRange)
    && lineClear(enc.room, actor.pos, target.pos)) {
    faceToward(enc, actor, target.pos);
    const a = nextRandom(enc.rngState);
    enc.rngState = a.state;
    const angle = d > 0
      ? Math.atan2(target.pos.gy - actor.pos.gy, target.pos.gx - actor.pos.gx)
      : actor.anim.rowOrder.indexOf(actor.facing) * Math.PI / 2;
    actor.serpentCastReadyAt = enc.timeMs + SERPENT_COMBAT.castCooldownMs;
    startAttack(enc, actor, target, null, {
      element: a.value < 0.5 ? 'fire' : 'ice',
      aim: { gx: Math.cos(angle), gy: Math.sin(angle) },
    });
    return;
  }
  const reach = effectiveAttackRange(actor, target);
  if (d > reach || fieldEngagement?.routed || (control && !lineClear(enc.room, actor.pos, target.pos))) {
    const scarlet = 'samurai-scarlet-crescent';
    if (actor.samurai && actor.cooldownMs <= 0 && d <= actor.stats.aggroRange
      && withinSkillRange(actor, target, scarlet) && skillReady(actor, scarlet) && lineClear(enc.room, actor.pos, target.pos)
      && authorizeSkill(enc, actor, scarlet)) {
      faceToward(enc, actor, target.pos);
      startAttack(enc, actor, target, scarlet);
      return;
    }
    const iaido = 'samurai-crimson-iaido';
    if (actor.samurai && actor.cooldownMs <= 0
      && d <= actor.stats.aggroRange && withinSkillRange(actor, target, iaido)
      && skillReady(actor, iaido) && lineClear(enc.room, actor.pos, target.pos)
      && authorizeSkill(enc, actor, iaido)) {
      faceToward(enc, actor, target.pos);
      if (automaticSkill(enc, actor, STILLWATER_DRAW)
        && !(actor.stillwaterDraw && actor.stillwaterDraw.untilMs > enc.timeMs)
        && skillReady(actor, STILLWATER_DRAW)) {
        startAttack(enc, actor, actor, STILLWATER_DRAW);
        return;
      }
      startAttack(enc, actor, target, iaido);
      return;
    }
    if (!control && !fieldEngagement && d > actor.stats.aggroRange) { actor.blockedMs = 0; setState(actor, 'idle'); return; }
    if (d > reach && !enc.limitSkillsToBasicRange && actor.cooldownMs <= 0) {
      const choice = chooseSkill(enc, actor, target, true);
      if (choice.skillId) {
        actor.blockedMs = 0;
        faceToward(enc, actor, choice.target.pos);
        startAttack(enc, actor, choice.target, choice.skillId);
        return;
      }
    }
    if (!canPursue || (control && !fieldEngagement)) { stand(); return; }
    if (lanternRooted(actor, enc.timeMs) || (actor.rootUntilMs && enc.timeMs < actor.rootUntilMs)) { setState(actor, 'idle'); return; }
    const speedStep = movementStep(enc, actor, combatDt);
    const step = fieldEngagement ? speedStep : Math.min(speedStep, d - reach * 0.9);
    const footprint = actor.anim.footprintTiles;
    let moveGoal: GridPoint = fieldEngagement?.goal ?? target.pos;
    if (!fieldEngagement && footprint !== undefined) {
      const toward = 1 - reach * 0.95 / d;
      moveGoal = {
        gx: actor.pos.gx + (target.pos.gx - actor.pos.gx) * toward,
        gy: actor.pos.gy + (target.pos.gy - actor.pos.gy) * toward,
      };
      if (!lineClear(enc.room, actor.pos, moveGoal, footprint)) {
        const floor = (cell: ReturnType<typeof cellOf>) => isFloor(enc.room, cell);
        const targetCell = cellOf(target.pos);
        const startCell = cellOf(actor.pos);
        const raw = findPath8(
          enc.room,
          startCell,
          (cell) => dist(cellCenter(cell.gx, cell.gy), target.pos) <= reach,
          (cell) => !canStand(enc.room, cellCenter(cell.gx, cell.gy), footprint),
          CHASE_PATH_NODES,
          (cell) => Math.max(0, Math.hypot(cell.gx - targetCell.gx, cell.gy - targetCell.gy) - reach - 1.5),
        );
        if (raw && raw.length > 0) {
          const candidates = walkSegmentClear(actor.pos, raw[0], floor, footprint)
            ? raw
            : [cellCenter(startCell.gx, startCell.gy), ...raw];
          const smoothed = smoothPath(actor.pos, candidates, floor, footprint);
          const first = smoothed[0];
          moveGoal = first && lineClear(enc.room, actor.pos, first, footprint)
            ? first
            : cellCenter(startCell.gx, startCell.gy);
        }
      }
    } else if (!fieldEngagement && !lineClear(enc.room, actor.pos, target.pos)) {
      // A* chase pathing scales across large 36x36+ maps without hitting the BFS node cap.
      const floor = (cell: ReturnType<typeof cellOf>) => isFloor(enc.room, cell);
      const startCell = cellOf(actor.pos);
      const raw = findPath8(enc.room, startCell, cellOf(target.pos), undefined, CHASE_PATH_NODES);
      if (raw && raw.length > 0) {
        const candidates = walkSegmentClear(actor.pos, raw[0], floor)
          ? raw
          : [cellCenter(startCell.gx, startCell.gy), ...raw];
        const smoothed = smoothPath(actor.pos, candidates, floor);
        if (smoothed.length > 0) moveGoal = smoothed[0];
      }
    }
    const gd = dist(actor.pos, moveGoal);
    let ux = gd > 1e-9 ? (moveGoal.gx - actor.pos.gx) / gd : 0;
    let uy = gd > 1e-9 ? (moveGoal.gy - actor.pos.gy) / gd : 0;
    const moveStep = Math.min(step, gd);
    let crowdBlocked = false;
    if (!fieldEngagement?.routed && actor.stats.range <= 2.2 && gd > 1e-6) {
      const steered = steerAroundCrowd(enc, actor, target, ux, uy, footprint);
      crowdBlocked = steered.blocked;
      const slide = { gx: actor.pos.gx + steered.ux * moveStep, gy: actor.pos.gy + steered.uy * moveStep };
      if (!fieldEngagement || walkSegmentClear(actor.pos, slide, (cell) => isFloor(enc.room, cell), footprint)) {
        ux = steered.ux;
        uy = steered.uy;
      }
    }
    const p = enc.room.projection;
    // Facing comes from the projected (screen-space) movement vector.
    const sx = (ux - uy) * p.halfW;
    const sy = (ux + uy) * p.halfH;
    actor.facing = facingFromScreenDelta(p, sx, sy, actor.facing);
    const next = { gx: actor.pos.gx + ux * moveStep, gy: actor.pos.gy + uy * moveStep };
    if (supportTether
      && dist(next, supportTether.anchor) > supportTether.radius
      && dist(next, supportTether.anchor) > dist(actor.pos, supportTether.anchor)) {
      setState(actor, 'idle');
      return;
    }
    let reentersWarning: ((pos: GridPoint) => boolean) | undefined;
    if (actor.retreatAvoidWarnings) {
      const active = retreatWarnings(enc, actor, dt, raid).filter(({ id }) => actor.retreatAvoidWarnings!.includes(id));
      actor.retreatAvoidWarnings = active.length ? active.map(({ id }) => id) : undefined;
      const outside = active.filter((warning) => !warning.covers(actor.pos));
      if (outside.length) reentersWarning = (pos) => outside.some((warning) => warning.covers(pos));
    }
    if (reentersWarning?.(next)) { setState(actor, 'idle'); return; }
    const prevDist = d;
    if (canStand(enc.room, next, footprint)) {
      actor.pos.gx = next.gx;
      actor.pos.gy = next.gy;
    } else {
      tryNudge(enc.room, actor, ux * moveStep, uy * moveStep);
    }
    if (actor.stats.range <= 2.2 && prevDist <= reach + 1.4) {
      const progress = prevDist - dist(actor.pos, target.pos);
      if (crowdBlocked || progress < moveStep * 0.35) {
        actor.blockedMs = (actor.blockedMs ?? 0) + combatDt;
      } else {
        actor.blockedMs = Math.max(0, (actor.blockedMs ?? 0) - combatDt * 0.5);
      }
    } else {
      actor.blockedMs = 0;
    }
    setState(actor, 'walk');
    actor.walkMs += combatDt;
    return;
  }

  actor.blockedMs = 0;
  actor.flankSign = undefined;
  if (!control) faceToward(enc, actor, target.pos);
  if (actor.cooldownMs > 0) { stand(); return; }

  const choice = chooseSkill(enc, actor, target);
  if (!choice.skillId && control && !control.automation.basic) { stand(); return; }
  faceToward(enc, actor, choice.target.pos);
  startAttack(enc, actor, choice.target, choice.skillId);
}

/**
 * Global health of the player's deployed troops: the sum over every hero-team combatant
 * still in the room (fallen troops count at 0 HP). Troops that left through the entrance
 * are no longer deployed. Workers such as the miner aren't combatants, so never count.
 */
export function troopHealth(enc: Encounter): { hp: number; maxHp: number; deployed: number } {
  let hp = 0;
  let maxHp = 0;
  let deployed = 0;
  for (const a of enc.actors) {
    if (a.team !== 'hero' || a.state === 'gone' || a.summon || a.sealOwner !== undefined) continue;
    hp += a.hp;
    maxHp += a.stats.maxHp;
    deployed++;
  }
  return { hp, maxHp, deployed };
}

function petalWoundFactor(actor: Combatant, now: number) {
  const petal = (actor.petalWoundUntilMs ?? 0) > now ? 1 - PETAL_WOUND_ASPD : 1;
  const briar = (actor.briarSlowAspdUntilMs ?? 0) > now ? 1 - BRIAR_MAELSTROM.aspdSlowPct / 100 : 1;
  const wrath = (actor.wrathElectrocuteUntilMs ?? 0) > now ? 1 - WRATH.electrocuteAspdPct / 100 : 1;
  const tempo = actor.tempoBreak && actor.tempoBreak.untilMs > now ? 1 - actor.tempoBreak.aspdCutPct / 100 : 1;
  return Math.min(petal, briar, wrath, tempo);
}

/** Effective Attack Speed % at which eligible active skills reach instant (0 ms) release windup. */
export const INSTANT_RELEASE_ASPD_PCT = 100;

/**
 * Active physical/ranged skills and non-buff offensive/debuff magic spells (excluding ultimates)
 * have their release windup linearly shortened by Attack Speed down to 0 ms at 100% ASPD.
 */
export function isAspdInstantReleaseSkill(skillId: string | null | undefined): boolean {
  if (!skillId) return false;
  const def = SKILL_BY_ID[skillId];
  return Boolean(def && def.kind === 'active' && !def.ultimate && def.category !== 'buff');
}

/**
 * Linear release-delay factor for ASPD-scaled skills: 1 at 0% ASPD, down to 0 (instant) at 100% ASPD.
 */
export function aspdReleaseFactor(effectiveAttackSpeedPct: number): number {
  return Math.max(0, 1 - Math.max(0, effectiveAttackSpeedPct) / INSTANT_RELEASE_ASPD_PCT);
}

function attackTiming(actor: Combatant, clipOverride?: ClipDef, castMsOverride?: number, now = 0, minionHaste = 0, skillId?: string | null) {
  const clip = clipOverride ?? actor.anim.clips.attack;
  const song = actor.songBuff;
  const harmonicAspd = (actor.harmonicResonanceUntilMs ?? 0) > now ? HARMONIC_RESONANCE.aspdPct : 0;
  const harmonicCspd = (actor.harmonicResonanceUntilMs ?? 0) > now ? HARMONIC_RESONANCE.cspdPct : 0;
  const symphonyAspd = actor.eternalSymphonyActive ? ETERNAL_SYMPHONY.aspdPct : 0;
  const symphonyCspd = actor.eternalSymphonyActive ? ETERNAL_SYMPHONY.cspdPct : 0;
  const intentSpeed = actor.killingIntentUntilMs !== undefined ? skillStatusEffect('rogue-killing-intent').value : 0;
  const triggerRushSpeed = actor.triggerRush && actor.triggerRush.untilMs > now ? GUNNER_REWORK.triggerRushAspdPct : 0;
  const swordSlashSpeed = (actor.swordSlashUntilMs ?? 0) > now ? WARDEN_REWORK.swordSlashAspdPct : 0;
  const bonusSpeed = Math.min(SKILL_CAPS.skillHastePct, intentSpeed + triggerRushSpeed + swordSlashSpeed + (actor.soulBurstHaste ?? 0) + (song?.attackSpeedPct ?? 0) + harmonicAspd + symphonyAspd + (actor.archerPoisePct ?? 0) + (actor.bladeRhythm?.speedPct ?? 0) + (actor.alchemistHaste?.speedPct ?? 0) + (actor.enGarde?.speedPct ?? 0));
  const timeScale = attackTimeScale(actor.stats, actor.summon ? minionHaste : bonusSpeed - (lanternPrisonSlow(actor, now) ? 15 : 0))
    * petalWoundFactor(actor, now);
  // Cast Speed scales windup to release for casters. Attack speed scales the rest of the cycle.
  const isCasterWindup = Boolean(actor.caster || actor.bard || actor.anim === AEGIS_SAGE_ANIM || (isLanternClass(actor.anim.id) && clipOverride));
  const tempoCastMul = actor.tempoBreak && actor.tempoBreak.untilMs > now ? 1 - actor.tempoBreak.castCutPct / 100 : 1;
  const windupScale = isCasterWindup
    ? Math.max(.05, 1 + (Math.max(0, actor.stats.castSpeedPct + (song?.castSpeedPct ?? 0) + harmonicCspd + symphonyCspd) + lanternCastSpeedBonusPct(actor, now) - (lanternPrisonSlow(actor, now) ? 15 : 0)) / 100) * tempoCastMul
    : timeScale;
  const impactClipMs = impactTimeMs(clip);
  let impactMs: number;
  if (castMsOverride !== undefined) {
    impactMs = castMsOverride;
  } else if (isAspdInstantReleaseSkill(skillId) && timeScale > 1) {
    const baseWindupMs = isCasterWindup ? impactClipMs / windupScale : impactClipMs;
    impactMs = baseWindupMs * aspdReleaseFactor((timeScale - 1) * 100);
  } else {
    impactMs = impactClipMs / windupScale;
  }
  const lengthMs = impactMs + (clipLengthMs(clip) - impactClipMs) / timeScale;
  return { impactMs, lengthMs, timeScale, windupScale, impactClipMs, castMs: castMsOverride ?? 0 };
}

/** Attack clip plus recovery: the time between attacks in range. */
export function attackCycleMs(actor: Combatant): number {
  const timing = attackTiming(actor);
  return timing.lengthMs + actor.stats.recoveryMs / timing.timeScale;
}

/** Advance the encounter by one fixed step. */
export function stepEncounter(enc: Encounter, dt: number = STEP_MS, raid?: RaidSlamWarnings): void {
  // Allow for sub-millisecond drift from adding 60 Hz steps to the encounter clock.
  const previousRegenTick = Math.floor((enc.timeMs + 0.001) / REGEN_INTERVAL_MS);
  enc.timeMs += dt;
  if ((enc.fieldControl || enc.duelControls) && enc.queuedSkills.length) {
    enc.queuedSkills = enc.queuedSkills.filter((q) => {
      if (q.expiresAt === undefined || q.expiresAt >= enc.timeMs) return true;
      const control = fieldControlFor(enc, q.actorId);
      if (control) control.feedback = 'Could not cast here';
      return false;
    });
  }
  const regenTicks = enc.winner === null
    ? Math.floor((enc.timeMs + 0.001) / REGEN_INTERVAL_MS) - previousRegenTick : 0;
  enc.fieldTargets?.clear();
  const caughtByVoid = stepVoidSingularity(enc, dt);
  for (const actor of enc.actors) {
    stepActor(enc, actor, dt, regenTicks, caughtByVoid?.has(actor), raid);
    stepCardPassives(enc, actor, dt);
  }
  resolveActorSeparation(enc, dt, caughtByVoid);
  stepProjectiles(enc, dt);
  stepSwordSlashWaves(enc);
  stepNewSkills(enc);
  stepCrusaderZones(enc);
  stepSkyfallArrowstorms(enc);
  stepSageCasts(enc);
  stepLantern(enc, lanternHooks);
  stepSkillEffects(enc);
  stepUltimates(enc, ultimateHooks(enc));
  if (enc.actors.some((actor) => actor.soulBurst)) stepSoulBursts(enc, dt, {
    enemy: canAttack,
    element: attackElement,
    chance: (pct) => rollCombatChance(enc, pct),
    stun: (target, duration) => applyStun(enc, target, duration, SOUL_BURST_ACTION),
    freeze: (source, target) => applyFreeze(enc, source.id, target, 3000, SOUL_BURST_ACTION),
    startPose: (source) => setState(source, 'idle'),
    shield: (source, target, amount) => grantShield(enc, source.id, target, SOUL_BURST_ACTION, Math.round(amount), SOUL_BURST_DURATION),
    heal: (source, target, amount, cap = Infinity) => {
      const healed = Math.min(target.stats.maxHp - target.hp, cap, soulHealing(enc, target, scaleOutgoingHealing(source, Math.round(amount))));
      if (healed <= 0) return 0;
      target.hp += healed;
      enc.events.push({ t: enc.timeMs, type: 'heal', healId: enc.nextEffectId++, source: source.id,
        target: target.id, skillId: SOUL_BURST_ACTION, amount: healed, hpAfter: target.hp });
      return healed;
    },
    hit: (source, target, cast, damage, final) => {
      const before = target.hp;
      const kind = cast.classId;
      const bypass = kind === 'ninja' || kind === 'fencer' ? 15 : kind === 'samurai' && final ? 25 : 0;
      applyHit(enc, source.id, enc.nextAttackId++, target, {
        damage, critChancePct: cast.critChancePct, critDamagePct: cast.critDamagePct,
        soul: { magic: SOUL_BURSTS[kind].attackWeight === 0, critical: kind === 'archer',
          bypass, magicShare: 1 - SOUL_BURSTS[kind].attackWeight, element: cast.element },
        guaranteedHit: true, shot: false,
      }, undefined, SOUL_BURST_ACTION + '-' + kind);
      return before - target.hp;
    },
  });
  // A room with no waves (the lobby) has nothing to win or lose.
  if (enc.winner === null && enc.waves.length > 0) {
    const heroAlive = enc.actors.some((a) => a.team === 'hero' && !a.summon && living(a));
    const cryptAlive = enc.actors.some((a) => a.team === 'crypt' && !a.summon && living(a));
    const moreWaves = enc.waveIndex < enc.waves.length - 1;
    if (heroAlive && !cryptAlive && moreWaves) {
      // Intermediate wave down: wait for the last death animation, then the next wave enters.
      if (enc.waveClearedAt === null) {
        enc.waveClearedAt = enc.timeMs;
        enc.events.push({ t: enc.timeMs, type: 'wave-cleared', wave: enc.waveIndex });
      }
      const deathsDone = enc.actors.every((a) => a.team !== 'crypt' || a.summon || a.stateMs >= clipLengthMs(a.anim.clips.death));
      if (deathsDone) startNextWave(enc);
    } else if (!heroAlive || !cryptAlive) {
      enc.winner = heroAlive ? 'hero' : 'crypt';
      clearLantern(enc);
      enc.events.push({ t: enc.timeMs, type: 'outcome', winner: enc.winner });
      clearUltimates(enc, ultimateHooks(enc));
      clearSoulBursts(enc);
      // Pending projectiles end with the encounter.
      for (const p of enc.projectiles) {
        enc.events.push({ t: enc.timeMs, type: 'projectile-expire', projectileId: p.id, reason: 'encounter-over' });
      }
      enc.projectiles = [];
      enc.swordSlashWaves = undefined;
      enc.storms = [];
      enc.pendingHeals = [];
      enc.miasmaPools = [];
      enc.pendingVolatileHits = [];
      enc.pendingDominoes = [];
      enc.pendingFrozenHarvests = undefined;
      enc.bloodDominions = undefined;
      enc.pendingOverreactions = undefined;
      enc.pendingGrandReactions = undefined;
      enc.celestialArrowfalls = undefined;
  enc.eternalSymphonies = undefined;
  enc.pendingRelentlessPunches = undefined;
  enc.divineBastions = undefined;
  enc.pendingPermafrostShatters = undefined;
  enc.pendingBorealCollapses = undefined;
  enc.pendingPiercingFangs = undefined;
  enc.pendingDragonfalls = undefined;
  enc.primordialForests = undefined;
  enc.pendingGlacialRipostes = undefined;
  enc.pendingStarpointThrusts = undefined;
  enc.pendingOverclockedBullets = undefined;
  enc.pendingSovereignArtillery = undefined;
  enc.pendingGoldenCrushing = undefined;
  enc.pendingBullionCataclysm = undefined;
  enc.covenantZones = undefined;
  enc.pendingEclipseShurikens = undefined;
  enc.seraphicZones = undefined;
  enc.pendingNightshadeSlashes = undefined;
  enc.pendingEmberglassSlashes = undefined;
  enc.pendingCinderheartBlasts = undefined;
  enc.pendingAstralDetonations = undefined;
      enc.sageCasts = [];
      enc.voidSingularity = undefined;
      if (enc.winner === 'hero') {
        for (const m of heroes(enc)) {
          if (m.merchant) {
            const p = m.skillPower['merchant-greed-is-good'] ?? 1;
            const bonusMarks = Math.round(SKILL_TUNING.greedIsGood.bonusMarks * p);
            enc.events.push({ t: enc.timeMs, type: 'greed-pop', source: m.id, bonusMarks });
          }
        }
        if (enc.withdrawOnVictory) withdrawTroops(enc);
      }
    }
  }
}

/** Run until there is a winner and every death clip has finished, or a time limit. */
export function runToCompletion(enc: Encounter, limitMs = 120_000): Encounter {
  while (enc.timeMs < limitMs) {
    stepEncounter(enc);
    if (enc.winner && enc.actors.every((a) => a.state !== 'dead' || a.stateMs > clipLengthMs(a.anim.clips.death))) break;
  }
  return enc;
}

// These passives change combat stats or resources without a distinct visual cue.
const SKILLS_WITHOUT_DEMO = new Set([
  'warden-ember-resolve', 'wizard-arcane-conduit', 'priest-devotion', 'bard-encore', 'merchant-war-chest',
  'archer-eagle-eye', 'rogue-lethality', 'ninja-shadow-reflex', 'brawler-combo-rhythm', 'crusader-retribution', 'gunner-steady-aim',
]);

export function hasSkillDemo(skillId: string): boolean {
  return Boolean(SKILL_BY_ID[skillId]) && !SKILLS_WITHOUT_DEMO.has(skillId);
}

/** Isolated encounter for the menu. The selected move starts once and uses the usual cue and FX events. */
export function createSkillDemo(classId: LiveClassId, skillId: string | null, room: RoomDef) {
  const skill = skillId ? SKILL_BY_ID[skillId] : undefined;
  const id = skill?.troopId === classId && hasSkillDemo(skill.id) ? skill.id : '';
  const canPlay = Boolean(id);
  const greedy = id === 'merchant-greed-is-good';
  const thornDemo = id === 'druid-guardian-of-thorns';
  const lullabyDemo = id === TEMPO_BREAK;
  const heal = ['druid-rejuvenation', 'druid-bloom', 'druid-garden-of-eden', 'alchemist-potion-pitcher'].includes(id) || id === 'priest-mend' || id === 'priest-purifying-light' || id === 'alchemist-tonic-toss';
  const allySkill = heal || id === DIVINE_RETRIBUTION || id === GUARDIANS_COVENANT || id === BLESSING_ID || id === 'druid-barkskin' || id === 'priest-guardian-angel' || id === SAGE.ward || ['bard-inspiring-aura', 'bard-battle-song', 'bard-hymn-of-focus', 'crusader-divine-intervention', 'bard-grand-symphony'].includes(id);
  const ranged = isLanternClass(classId) || ['wizard', 'priest', 'bard', 'ninja', 'gunner', 'alchemist', 'aegis-sage', 'archer'].includes(classId);
  const incoming = ['warden-lantern-guard', 'priest-sanctuary', 'brawler-counter-stance', 'fencer-masterful-parry'].includes(id);
  const self = ['druid-natures-blessing', 'cryomancer-frozen-heart', 'alchemist-experimental-elixir', 'dragoon-dragons-spirit', 'reaper-blood-pact', SAGE.enlightenment, SAGE.barrier, 'wizard-arcane-ward', 'crusader-bastion-of-faith', 'crusader-enrage-call', IRON_REVERSAL, TRIGGER_RUSH, STILLWATER_DRAW, 'fencer-en-garde'].includes(id);
  const closeRange = id === 'wizard-frost-nova' || incoming;
  const distance = id === YOUMUU_STRIKE ? 3.15 : id === SWORD_SLASH ? 0.65 : id === GOLDEN_VERDICT ? 3.5 : id === RUNAWAY_FORTUNE ? 4.0 : id === 'priest-renovatio' ? 1.8
    : id === 'fencer-feinting-step' ? 1.2 : id === 'samurai-scarlet-crescent' ? 3.3 : id === 'dragoon-dragon-fang' ? 1.85 : id === 'reaper-deaths-arrival' ? 3.4 : id === 'archer-quickstep' ? 1.15 : id === 'fencer-piercing-lunge' ? 3.2 : ranged && !closeRange ? 3 : 1.55;
  const heroPos = { gx: self || !canPlay ? 0 : -distance / 2, gy: 0 };
  const targetPos = { gx: distance / 2, gy: 0 };
  const facing = 'se';
  const idleStats = { aggroRange: 0, recoveryMs: 10_000 };
  const enemies: EnemySpawn[] = [];
  if (canPlay && !self && (!allySkill || id === 'alchemist-potion-pitcher')) {
    enemies.push({
      id: 'skeleton', kind: 'skeleton', pos: targetPos, facing: 'nw',
      stats: { ...idleStats, ...(id === DREAD_SKULL ? { element: 'earth' as const } : {}), maxHp: greedy || id === 'alchemist-volatile-brew' ? 1 : 2000, damage: 12 },
      ...(id === 'warden-tempered-strike' || incoming ? { boss: 'mini' } : {})
    });
    if (id === CATASTROPHIC_REACTION) enemies.push(
      { id: 'reaction-middle', kind: 'skeleton', facing: 'nw', pos: { gx: targetPos.gx, gy: 2 },
        stats: { ...idleStats, maxHp: 2000, element: 'neutral' } },
      { id: 'reaction-edge', kind: 'skeleton', facing: 'nw', pos: { gx: targetPos.gx+.3, gy: -3 },
        stats: { ...idleStats, maxHp: 2000, element: 'neutral' } },
    );
    else if (id === SWORD_SLASH) enemies.push({
      id: 'skeleton-2', kind: 'skeleton', facing: 'nw',
      pos: { gx: heroPos.gx + 2.3, gy: heroPos.gy }, stats: { ...idleStats, maxHp: 2000 }
    });
    else if (id === HORIZON_PIERCER) enemies.push({
      id: 'skeleton-2', kind: 'skeleton', facing: 'nw',
      pos: { gx: targetPos.gx + 1, gy: targetPos.gy }, stats: { ...idleStats, maxHp: 2000 }
    });
    else if (id === 'cryomancer-frostbite-chain') {
      for (const [i, pos] of [
        { gx: targetPos.gx + .5, gy: -1.2 }, { gx: targetPos.gx - .8, gy: -1.95 },
        { gx: targetPos.gx - 1.65, gy: -.92 },
      ].entries()) enemies.push({
        id: 'skeleton-' + (i + 2), kind: 'skeleton', facing: 'sw', pos,
        stats: { ...idleStats, maxHp: 2000 },
      });
    } else if (skill?.category === 'aoe' || lullabyDemo) enemies.push({
      id: 'skeleton-2', kind: 'skeleton', facing: 'sw',
      pos: { gx: targetPos.gx - 0.35, gy: -0.85 }, stats: { ...idleStats, ...(id === CATASTROPHIC_REACTION ? { element: 'neutral' as const } : {}), maxHp: 2000 }
    });
  }
  const enc = createEncounter({
    id: 'skill-demo', label: '', warden: { pos: heroPos, facing },
    waves: enemies.length ? [enemies] : []
  }, { room, skillMode: 'manual' });
  const hero = createClassCombatant({
    id: classId, classId, team: 'hero', pos: heroPos, facing,
    stats: { ...idleStats, critChancePct: id === 'rogue-evasion' || id === 'reaper-grim-momentum' || id === 'dragoon-impale' || id === 'samurai-heartseeker' || id === 'fencer-duelists-precision' ? 100 : 0 }
  });
  enc.actors = [hero, ...enc.actors.filter((actor) => actor.team === 'crypt')];
  if (id === 'priest-silenctum' && enc.actors[1]) {
    const previous = enc.actors[1];
    enc.actors[1] = createClassCombatant({ id: previous.id, classId: 'wizard', name: 'Wizard',
      team: 'crypt', pos: targetPos, facing: 'nw', stats: { ...idleStats, maxHp: 2000 } });
  }
  const target = enc.actors[1];
  if (allySkill || thornDemo || lullabyDemo || id === SERAPHIM_SANCTUARY) {
    const ally = createClassCombatant({
      id: 'warden', classId: 'warden', team: 'hero',
      pos: isUltimate(id) ? { gx: heroPos.gx + 0.8, gy: heroPos.gy + 0.5 }
        : thornDemo || lullabyDemo ? { gx: targetPos.gx - .71, gy: targetPos.gy + .42 }
          : id === 'alchemist-potion-pitcher' ? { gx: targetPos.gx - .25, gy: .75 } : targetPos,
      facing: thornDemo || lullabyDemo ? 'ne' : 'sw', stats: idleStats
    });
    if (heal || id === 'priest-guardian-angel' || id === 'priest-renovatio') {
      ally.hp = Math.ceil(ally.stats.maxHp * 0.35);
      if (id === 'alchemist-potion-pitcher') {
        const second = createClassCombatant({ id: 'archer', classId: 'archer', team: 'hero',
          pos: { gx: targetPos.gx - .75, gy: 1.35 }, facing: 'sw', stats: idleStats });
        second.hp = Math.ceil(second.stats.maxHp * .65);
        enc.actors.push(second);
      }
    }
    enc.actors.push(ally);
    if (id === 'bard-grand-symphony') {
      enc.actors.push(createClassCombatant({
        id: 'wizard', classId: 'wizard', team: 'hero',
        pos: { gx: heroPos.gx + 1.15, gy: heroPos.gy - 1.15 }, facing: 'sw', stats: idleStats
      }));
    }
  }
  for (const actor of enc.actors) actor.cooldownMs = idleStats.recoveryMs;
  enc.events = [];
  equipSkills(hero, id ? { [id]: 1 } : {}, classId, true, { [classId]: [id] });
  if (isLanternClass(classId)) {
    hero.mp = hero.stats.maxMp ?? 100;
    hero.stats.hit = 250;
    for (const a of enc.actors) if (a.team === 'crypt') a.stats.element = 'neutral';
  }

  function play(): void {
    if (!canPlay) return;
    if (NEW_ACTIVE_IDS.has(id) || id === 'dragoon-dragons-blood') {
      const ally = enc.actors.find((unit) => unit.id !== hero.id && unit.team === 'hero');
      if (id === 'gunner-gunners-determination') {
        hero.stats.aggroRange = 6;
        hero.stats.recoveryMs = 530;
      }
      if (id === 'dragoon-dragons-blood' && target) {
        const previous = hero.hp;
        hero.hp = Math.floor(hero.stats.maxHp / 3);
        newSkillHealthChanged(enc, hero, previous);
        startAttack(enc, hero, target, 'dragoon-piercing-skewer');
        return;
      }
      if (id === 'priest-silenctum' && target) {
        target.attack = null;
        startAttack(enc, target, hero, 'wizard-firebolt');
        if (target.attack) {
          (target.attack as AttackInProgress).impactMs = 1800;
          (target.attack as AttackInProgress).lengthMs = 2000;
        }
      }
      const castTarget = id === 'alchemist-potion-pitcher' || thornDemo ? ally ?? hero
        : id === 'gunner-gunners-determination' ? hero : target ?? hero;
      if (castTarget !== hero) faceToward(enc, hero, castTarget.pos);
      startAttack(enc, hero, castTarget, id);
      if (ally && target && thornDemo) {
        newSkillAt(enc, 1050, () => { faceToward(enc, target, ally.pos); startAttack(enc, target, ally, null); });
      }
      if (ally && target && lullabyDemo) {
        ally.stats.hit = 1000;
        newSkillAt(enc, 1050, () => { faceToward(enc, ally, target.pos); startAttack(enc, ally, target, null); });
      }
      return;
    }
    const retreat = RETREAT_BY_ID[id];
    if (retreat) {
      beginEmergencyRetreat(enc, hero, retreat, target ?? null);
      return;
    }
    if (isLanternClass(classId)) {
      const aim = target ?? hero;
      if (id === 'necromancer-undead-empowerment' || id === SOULBOUND_LEGION || id === 'necromancer-deaths-servant') {
        const skeleton = lanternHooks.summon(hero, 'skeleton-warrior-demo', { gx: hero.pos.gx + 1, gy: hero.pos.gy },
          hero.facing, { ...hero.stats, maxHp: 25, maxMp: 0, range: 1, damage: 4 });
        skeleton.summon = { owner: hero.id, ultimate: false, until: enc.timeMs + 1700, power: 1 };
        enc.actors.push(skeleton);
      }
      switch (id) {
        case 'druid-flourishing-life': hero.lantern = { heals: 2 }; break;
        case 'druid-natural-recovery': hero.lantern = { healingResources: 3 }; break;
        case 'cryomancer-permafrost': hero.lantern = { shardHits: 1 }; break;
        case 'cryomancer-cold-efficiency':
          aim.lantern = { chill: { [hero.id]: { count: 3, until: enc.timeMs + 5000 } } };
          break;
        case 'necromancer-soul-collector':
          aim.pos.gx = hero.pos.gx + 1;
          aim.hp = 1;
          break;
        case 'necromancer-deaths-servant': return;
      }
      const demoAction = id === 'druid-flourishing-life' || id === 'druid-natural-recovery' ? 'druid-rejuvenation'
        : id === 'cryomancer-cold-efficiency' ? 'cryomancer-ice-prison' : skill?.kind === 'active' ? id : null;
      if (id === 'druid-flourishing-life' || id === 'druid-natural-recovery') hero.hp = Math.round(hero.stats.maxHp / 2);
      faceToward(enc, hero, aim.pos);
      startAttack(enc, hero, aim, demoAction);
      return;
    }
    if (isUltimate(id)) {
      const foe = target ?? hero;
      const center = id === TRINITY_SEVERANCE
        ? hero.pos : ultimateTarget(enc, hero, foe, id)?.center ?? foe.pos;
      if (id === LAST_REAPING && enc.actors[2]) {
        enc.actors[2].hp = Math.floor(enc.actors[2].stats.maxHp * 0.2);
      }
      startUltimate(enc, hero, foe, id, center);
      return;
    }
    switch (id) {
      case YOUMUU_STRIKE:
        if (target) {
          faceToward(enc, hero, target.pos);
          startAttack(enc, hero, target, YOUMUU_STRIKE);
        }
        break;
      case 'reaper-deaths-arrival':
        // Use neutral training opponents so the preview can show the confirmed-hit taunt.
        for (const foe of enemiesOf(enc, hero)) foe.stats.element = 'neutral';
        hero.stats.hit = 1000;
        hero.stats.aggroRange = SKILL_COMBAT_BY_ID[id].range! + SKILL_COMBAT_BY_ID[id].aoeRange;
        queueManualSkill(enc, hero.id, id);
        tryDeathArrival(enc, hero);
        break;
      case 'reaper-blood-pact':
        hero.hp = Math.floor(hero.stats.maxHp * 0.6);
        startBloodPact(enc, hero);
        break;
      case SWORD_SLASH:
        hero.stats.recoveryMs = 600;
        hero.stats.aggroRange = 4;
        startAttack(enc, hero, hero, id);
        break;
      case BLESSING_ID:
      case DIVINE_RETRIBUTION:
        startAttack(enc, hero, hero, id);
        break;
      case 'priest-guardian-angel': {
        const ally = guardianAngelTarget(enc, hero);
        if (ally) {
          faceToward(enc, hero, ally.pos);
          startAttack(enc, hero, ally, id);
        }
        break;
      }
      case 'rogue-killing-intent':
        hero.stats.critChancePct = 85;
        hero.stats.aggroRange = 4;
        hero.stats.recoveryMs = 300;
        startAttack(enc, hero, hero, id);
        break;
      case 'alchemist-experimental-elixir':
        startAttack(enc, hero, hero, id);
        break;
      case SAGE.barrier:
        raiseArcaneBarrier(enc, hero, hero.pos);
        break;
      case SAGE.dart:
        startAttack(enc, hero, target, null);
        break;
      case 'wizard-arcane-ward':
        hero.hp = Math.ceil(hero.stats.maxHp * 0.25);
        tryArcaneWard(enc, hero);
        break;
      case 'crusader-bastion-of-faith':
        hero.hp = Math.ceil(hero.stats.maxHp * 0.25);
        tryBastionOfFaith(enc, hero);
        break;
      case 'bard-inspiring-aura':
        triggerInspiringAura(enc, hero, skillAllies(enc, hero.team));
        break;
      case 'samurai-blade-reversal':
        hero.stats.flee = 0;
        target.stats.hit = 1000;
        startAttack(enc, target, hero, null);
        queueManualSkill(enc, hero.id, id);
        break;
      case 'fencer-feinting-step': {
        const exp = fencerExploitWeaknessScaling(Math.max(1, hero.fencerSkillLevels?.exploit ?? 1));
        target.exposed = { sourceId: hero.id, untilMs: enc.timeMs + 1800, ...exp };
        faceToward(enc, hero, target.pos);
        startAttack(enc, hero, target, id);
        break;
      }
      case 'fencer-riposte':
        startAttack(enc, target, hero, null);
        beginRiposte(enc, hero, target, target.attack ? target.attack.impactMs : 0);
        break;
      case 'fencer-masterful-parry':
        faceToward(enc, hero, target.pos);
        startAttack(enc, target, hero, null);
        break;
      case 'warden-lantern-guard':
      case 'priest-sanctuary':
      case 'brawler-counter-stance':
        if (hero.brawler) hero.hitsTakenForCounter = SKILL_TUNING.counterStance.hitsPerTrigger - 1;
        startAttack(enc, target, hero, null);
        break;
      case 'archer-quickstep':
        hero.cooldownMs = 0;
        stepEncounter(enc);
        break;
      case 'ninja-smoke-veil':
        // Let the real proximity reaction perform the retreat and throw its smoke.
        hero.cooldownMs = 0;
        target.pos.gx = hero.pos.gx + 1.2;
        stepEncounter(enc);
        break;
      default: {
        const opponent = enc.actors[1] ?? hero;
        faceToward(enc, hero, opponent.pos);
        if (id === 'gunner-quick-reload') hero.gunnerBasicCycles = GUNNER_REWORK.quickReloadBasics - 1;
        if (id === 'fencer-exploit-weakness') hero.fencerChain = { targetId: opponent.id, count: SKILL_TUNING.fencer.exposed.hitsPerTrigger - 1 };
        if (id === 'samurai-blade-rhythm') {
          startAttack(enc, hero, opponent, 'samurai-death-mark');
          break;
        }
        if (id === 'alchemist-catalytic-reaction') {
          opponent.poison = { source: hero.id, skillId: 'alchemist-miasma-pool', damage: 3,
            nextTickMs: enc.timeMs + 1000, untilMs: enc.timeMs + MIASMA_STATUS.poisonMs };
        }
        if (id === 'alchemist-volatile-brew') {
          opponent.poison = { source: hero.id, skillId: 'alchemist-miasma-pool', damage: 1, nextTickMs: enc.timeMs + 5000, untilMs: enc.timeMs + 5000 };
          startAttack(enc, hero, opponent, null);
          break;
        }
        if (id === 'alchemist-alchemical-haste') {
          hero.alchemistCasts = SKILL_TUNING.alchemicalHaste.everySkillCasts - 1;
          startAttack(enc, hero, opponent, 'alchemist-miasma-pool');
          break;
        }
        const useBasic = skill?.kind === 'basic' || skill?.kind === 'passive';
        startAttack(enc, hero, opponent, useBasic ? null : id);
      }
    }
  }
  return { encounter: enc, canPlay, play };
}
