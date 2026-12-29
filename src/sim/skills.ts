// Skill catalog for playable and preview troops, plus crystal upgrade cost scaling.
// Reads skill definitions, level caps, and crystal costs from `skills.config.json`.
// Pure simulation data (no Phaser).
import skillsConfigJson from './skills.config.json';
import { isSkillElement, type SkillElement } from './elements';
import { RETREAT_BY_ID } from './emergencyRetreats';

export type SkillKind = 'basic' | 'active' | 'passive' | 'retreat';
export type SkillCategory = 'single' | 'aoe' | 'buff' | 'debuff';
export type SkillTroopId =
  | 'warden'
  | 'wizard'
  | 'priest'
  | 'bard'
  | 'merchant'
  | 'rogue'
  | 'ninja'
  | 'brawler'
  | 'crusader'
  | 'gunner'
  | 'reaper'
  | 'dragoon'
  | 'samurai'
  | 'alchemist'
  | 'aegis-sage'
  | 'archer'
  | 'fencer' | 'druid' | 'necromancer' | 'cryomancer';

export interface SkillCost {
  cyan: number;
  purple: number;
}

export interface SkillPrereq {
  skillId: string;
  level: number;
}

export interface SkillDef {
  id: string;
  troopId: SkillTroopId;
  name: string;
  /** Damage contacts, pulses, or target limit, depending on the skill. */
  hitCount: number;
  /** Additional hits per skill level above 1, rounded down. */
  hitCountPerLevel?: number;
  kind: SkillKind;
  category: SkillCategory;
  /** Damage property. Neutral can be endowed by a weapon element; forcedNeutral cannot. */
  element: SkillElement;
  /** One Ultimate may occupy any of the troop's normal active slots. */
  ultimate?: boolean;
  enabled: boolean;
  description: string;
  effectPerLevel: string;
  /** Cooldown in ms (0 for basic attack cycle or pure passives). */
  cooldownMs: number;
  /** Mana cost to cast or trigger this skill (0 for basic attacks). */
  manaCost: number;
  /** Optional Max HP percentage cost (e.g. 3 = 3% Max HP). Bypasses shields/DR and never kills the caster. */
  hpCostPct?: number;
  maxLevel: number;
  powerPerLevelPct: number;
  baseCost: SkillCost;
  costStep: SkillCost;
  /** Optional prerequisite skill and minimum level required to unlock this node. */
  prereq?: SkillPrereq;
}

export const SKILL_MIN_LEVEL = 1;
export const SKILL_DEFAULT_MAX_LEVEL = 10;

type RawSkillDef = Omit<SkillDef, 'element'> & { element?: string };
const RAW_SKILLS = skillsConfigJson as Record<string, RawSkillDef>;

export const SKILLS: readonly SkillDef[] = Object.values(RAW_SKILLS).map((s) => {
  const kind: SkillKind = isEmergencyRetreatSkill(s.id) ? 'retreat' : s.kind;
  return {
    ...s,
    kind,
    hitCount: Number.isSafeInteger(s.hitCount) && s.hitCount > 0 ? s.hitCount : 1,
    maxLevel: kind === 'basic' || kind === 'retreat' ? 1 : s.maxLevel,
    category: s.category ?? 'single',
    element: isSkillElement(s.element) ? s.element : 'neutral',
    enabled: s.enabled ?? true,
    manaCost: s.manaCost ?? 0,
    powerPerLevelPct: s.powerPerLevelPct ?? 15,
    baseCost: { ...s.baseCost },
    costStep: { ...s.costStep },
    ...(s.prereq ? { prereq: { ...s.prereq } } : {}),
  };
});

export const SKILL_BY_ID: Readonly<Record<string, SkillDef>> = Object.fromEntries(
  SKILLS.map((s) => [s.id, s]),
);

export function getSkillConfig(id: string): SkillDef | undefined {
  return SKILL_BY_ID[id];
}

export function skillHitCount(id: string | null | undefined, level = SKILL_MIN_LEVEL): number {
  const skill = id ? SKILL_BY_ID[id] : undefined;
  const extra = Math.floor(Math.max(0, level - SKILL_MIN_LEVEL) * (skill?.hitCountPerLevel ?? 0));
  return Math.max(1, (skill?.hitCount ?? 1) + extra);
}

/** Element of a skill (Neutral when the skill is unknown). */
export function skillElement(id: string | undefined): SkillElement {
  return (id ? SKILL_BY_ID[id]?.element : undefined) ?? 'neutral';
}

export function isSkillEnabled(id: string): boolean {
  return SKILL_BY_ID[id]?.enabled ?? true;
}

/** Returns true when `skillId` is a class's innate Emergency Retreat skill. */
export function isEmergencyRetreatSkill(skillId: string): boolean {
  return Boolean(RETREAT_BY_ID[skillId]);
}

/** Returns true for always-unlocked, fixed Lv 1 innate skills (Basic Attack and Emergency Retreat). */
export function isInnateSkill(def: Pick<SkillDef, 'id' | 'kind'>): boolean {
  return def.kind === 'basic' || isEmergencyRetreatSkill(def.id);
}

export function skillsForTroop(troopId: string): SkillDef[] {
  return SKILLS.filter((s) => s.troopId === troopId);
}

/** Crystal cost to upgrade `skill` from `currentLevel` to `currentLevel + 1`, or `null` at max level. */
export function skillUpgradeCost(skill: SkillDef, currentLevel: number): SkillCost | null {
  const lvl = Math.max(SKILL_MIN_LEVEL, Math.floor(currentLevel));
  if (lvl >= skill.maxLevel) return null;
  const step = lvl - SKILL_MIN_LEVEL;
  return {
    cyan: skill.baseCost.cyan + skill.costStep.cyan * step,
    purple: skill.baseCost.purple + skill.costStep.purple * step,
  };
}

/** Effective skill power percentage at `level` (100% at level 1, +powerPerLevelPct per upgrade). */
export function skillPowerPct(level: number, skillId?: string): number {
  const stepPct = (skillId ? SKILL_BY_ID[skillId]?.powerPerLevelPct : undefined) ?? 15;
  return 100 + Math.max(0, Math.floor(level) - SKILL_MIN_LEVEL) * stepPct;
}

/** Human-readable cooldown label for the Skill Troops modal. */
export function formatSkillCooldown(skill: SkillDef): string {
  if (skill.kind === 'basic') return 'Basic cycle';
  if (skill.cooldownMs <= 0) return 'Passive';
  return `CD ${(skill.cooldownMs / 1000).toFixed(1)} s`;
}

/** Human-readable resource cost label (HP% for HP-sacrifice skills, otherwise MP). */
export function formatSkillCost(skill: SkillDef): string {
  return skill.hpCostPct && skill.hpCostPct > 0
    ? `${Number(skill.hpCostPct.toFixed(2))}% Max HP`
    : `${skill.manaCost} MP`;
}
