import { describe, expect, it } from 'vitest';
import {
  getSkillCombatConfig,
  LIVE_SKILLS,
  SKILL_COMBAT_BY_ID,
  SKILL_TUNING,
  skillBaseCastMs,
} from './combatSkills';
import {
  getSkillConfig,
  isInnateSkill,
  isSkillEnabled,
  SKILL_BY_ID,
  SKILLS,
  skillPowerPct,
  skillUpgradeCost,
} from './skills';
import { buildTroopSkillTree, computeSkillPreviewStats } from './skillTree';
import { WARDEN_TROOP } from './troops';
import { CHARACTERS } from './characters';
import { createProgression, setActiveSkillSlot, upgradeSkill } from './progression';

describe('skills DB configs', () => {
  it('loads upgrade, costing, and category metadata for every skill from skills.config.json', () => {
    expect(SKILLS.length).toBeGreaterThanOrEqual(40);
    for (const s of SKILLS) {
      expect(getSkillConfig(s.id)).toBeDefined();
      expect(['single', 'aoe', 'buff', 'debuff']).toContain(s.category);
      expect(s.maxLevel).toBeGreaterThanOrEqual(1);
      expect(s.cooldownMs).toBeGreaterThanOrEqual(0);
      expect(s.baseCost.cyan).toBeGreaterThanOrEqual(0);
      expect(s.baseCost.purple).toBeGreaterThanOrEqual(0);
      if (isInnateSkill(s)) {
        expect(s.maxLevel).toBe(1);
        expect(skillUpgradeCost(s, 1)).toBeNull();
      } else {
        expect(skillUpgradeCost(s, 1)).not.toBeNull();
      }
      expect(skillUpgradeCost(s, s.maxLevel)).toBeNull();
      expect(skillPowerPct(2, s.id)).toBe(100 + s.powerPerLevelPct);
    }
    expect(isSkillEnabled('archer-pinning-shot')).toBe(true);
    expect(isSkillEnabled('warden-tempered-strike')).toBe(true);
  });

  it('loads combat tuning for every live skill from skills.combat.config.json', () => {
    const liveIds = Object.values(LIVE_SKILLS).flat();
    for (const id of liveIds) {
      expect(SKILL_BY_ID[id]).toBeDefined();
      const combat = getSkillCombatConfig(id);
      expect(combat).toBeDefined();
      expect(combat!.aoeRange).toBeGreaterThanOrEqual(0);
      expect(combat!.speed.projectileSpeed).toBeGreaterThanOrEqual(0);
      expect(combat!.multiHit.count).toBeGreaterThanOrEqual(1);
      expect(SKILL_COMBAT_BY_ID[id]).toBe(combat);
    }
    expect(SKILL_TUNING.coinBurst.stunMs).toBe(1000);
    expect(skillBaseCastMs('wizard-firebolt', 1)).toBe(2000);
    expect(skillBaseCastMs('wizard-storm-rain', 2)).toBe(2200);
  });

  it('builds a node-based skill tree with basic and retreat roots and Coming Soon placeholders', () => {
    const tree = buildTroopSkillTree('warden');
    expect(tree[0]).toMatchObject({ skillId: 'warden-sword-swing', tier: 0, col: 1, parentId: null });
    expect(tree[1]).toMatchObject({ skillId: 'warden-iron-backslide', tier: 0, col: 0, parentId: null });
    const placeholders = tree.filter((n) => n.isPlaceholder);
    expect(placeholders).toHaveLength(2);
  });

  it('requires a Level 5 prerequisite for every Ultimate and uses the existing hotkeys', () => {
    const ultimates = SKILLS.filter((skill) => skill.ultimate);
    const p = createProgression();
    expect(ultimates).toHaveLength(20);
    expect(new Set(ultimates.map((skill) => skill.troopId)).size).toBe(20);
    for (const skill of ultimates) {
      expect(skill).toMatchObject({ kind: 'active', enabled: true, maxLevel: 10, prereq: { level: 5 } });
      expect(CHARACTERS[skill.troopId].skillIds).toContain(skill.id);
      const parent = buildTroopSkillTree(skill.troopId).find((node) => node.skillId === skill.prereq?.skillId);
      expect(parent?.tier, skill.id).toBe(skill.id === 'archer-gale-prism-barrage' || skill.id === 'fencer-starpoint-constellation' ? 3 : 2);
      const combat = getSkillCombatConfig(skill.id);
      expect(combat?.extra).toMatchObject({ maxProcHitsPerCast: 1, maxProcCritsPerCast: 1 });
      expect(upgradeSkill(p, skill.id)).toEqual({ ok: false, reason: 'prerequisite-not-met' });
      expect(setActiveSkillSlot(p, skill.troopId, 0, skill.id).ok).toBe(false);
      const ready = {...p,skillLevels:{[skill.prereq!.skillId]:5}};
      const unlocked = upgradeSkill(ready,skill.id);
      expect(unlocked.ok && unlocked.state.troopProgress[skill.troopId].activeSkillSlots).toContain(skill.id);
    }
    expect(SKILL_BY_ID['alchemist-catastrophic-reaction'].cooldownMs).toBe(45000);
    expect(skillBaseCastMs('wizard-thunderstorm', 10)).toBe(1500);
    expect(getSkillCombatConfig('wizard-thunderstorm')).toMatchObject({
      statusEffect: { type: 'stun', value: 12, durationMs: 500, modifiers: { stunImmunityMs: 6000 } },
    });
  });

  it('computes progressive preview stats from config and troop stats', () => {
    const lv1 = computeSkillPreviewStats('warden-tempered-strike', 1, WARDEN_TROOP.base)!;
    const lv2 = computeSkillPreviewStats('warden-tempered-strike', 2, WARDEN_TROOP.base)!;
    expect(lv1.typeLabel).toBe('DPS');
    expect(lv1.aoe).toBe('Single target');
    expect(lv1.mpCost).toBe('12 MP');
    expect(lv1.damage).not.toBeNull();
    expect(lv1.powerBonusPct).toBe(0);
    expect(lv1.nextPowerDeltaPct).toBe(15);
    expect(lv1.damageNextDelta).toBeGreaterThan(0);
    expect(lv2.powerPct).toBeGreaterThan(lv1.powerPct);
    expect(lv2.powerBonusPct).toBe(15);
    expect(lv2.damage).not.toBe(lv1.damage);

    const guard = computeSkillPreviewStats('warden-lantern-guard', 1, WARDEN_TROOP.base)!;
    expect(guard.typeLabel).toBe('Buff');
    expect(guard.duration).not.toBeNull();
  });
});
