import { describe, expect, it } from 'vitest';
import { CHARACTERS, type CharacterId } from './characters';
import { buildTroopSkillTree, computeSkillPreviewStats } from './skillTree';
import { deriveStats, ROSTER } from './troops';
import { isSkillEnabled, skillsForTroop } from './skills';

describe('troop skill tree layout', () => {
  it('gives every enabled skill its own cell for every troop', () => {
    for (const troopId of Object.keys(CHARACTERS) as CharacterId[]) {
      const nodes = buildTroopSkillTree(troopId);
      const cells = nodes.map((n) => `${n.tier}:${n.col}`);
      expect(new Set(cells).size, `${troopId} overlapping nodes`).toBe(cells.length);
      const shown = new Set(nodes.flatMap((n) => (n.skillId ? [n.skillId] : [])));
      for (const skill of skillsForTroop(troopId).filter((s) => isSkillEnabled(s.id))) {
        expect(shown.has(skill.id), `${skill.id} missing from tree`).toBe(true);
      }
    }
  });
});

describe('skill preview "How it scales" formula', () => {
  const attrs = { str: 12, agi: 6, vit: 10, dex: 9, int: 14, luk: 7 };
  const result = (row: string | undefined) => row?.match(/= ([\d.]+)/)?.[1];

  it('shows cast time at the skill level, including seconds saved and authored zero casts', () => {
    const wizard = { ...CHARACTERS.wizard.base, castSpeedPct: 20 };
    expect(computeSkillPreviewStats('wizard-meteor-storm', 1, wizard)?.castTime).toBe('2 s (2.5 s base, −0.5 s)');
    expect(computeSkillPreviewStats('wizard-meteor-storm', 4, wizard)?.castTime).toBe('2.96 s (3.7 s base, −0.74 s)');
    expect(computeSkillPreviewStats('wizard-jupitel-blast', 1, wizard)?.castTime).toBe('0 s');
    expect(computeSkillPreviewStats('wizard-heavens-wrath', 1, { ...wizard, castSpeedPct: 100 })?.castTime).toBe('1.2 s');
    expect(computeSkillPreviewStats('wizard-meteor-storm', 1, { ...wizard, castSpeedPct: 100 })?.castTime).toBe('0.9 s (2.5 s base, −1.6 s)');
    expect(computeSkillPreviewStats('wizard-firebolt', 1, { ...wizard, castSpeedPct: 100 })?.castTime).toBe('0 s (0.25 s base, −0.25 s)');
  });

  it('reproduces the shown damage, effect and level power for every skill', () => {
    for (const troop of ROSTER) {
      const stats = deriveStats(troop, attrs, undefined, undefined, undefined, undefined, 20);
      for (const skill of skillsForTroop(troop.id)) {
        for (const level of new Set([1, Math.min(4, skill.maxLevel), skill.maxLevel])) {
          const preview = computeSkillPreviewStats(skill.id, level, stats)!;
          const rows = new Map(preview.formula);
          const tag = `${skill.id} Lv ${level}`;
          if (preview.damageCurrent && !/=/.test(rows.get('Damage') ?? '=')) continue;
          if (preview.damageCurrent && rows.has('Damage') && skill.kind !== 'basic') {
            expect(result(rows.get('Damage')), tag).toBe(preview.damageCurrent.split(' ')[0]);
          }
          const effect = rows.get('Effect');
          // The shown value is the last percent, after any "→ capped at".
          if (effect) expect(preview.statusEffect, tag).toContain(effect.replace(/ · cap [\d.]+%$/, '').match(/([\d.]+)%$/)![0]);
          const power = rows.get('Level power');
          if (power && skill.kind !== 'basic') expect(power, tag).toContain(`Lv ${level} = ${preview.powerPct}%`);
          if (skill.kind !== 'basic' && !rows.has('Per level')) expect(power, `${tag} level row`).toBeDefined();
        }
      }
    }
  });

  it('lists each scaling attribute with the troop\'s value', () => {
    const crusader = ROSTER.find((t) => t.id === 'crusader')!;
    const stats = deriveStats(crusader, attrs, undefined, undefined, undefined, undefined, 20);
    const rows = new Map(computeSkillPreviewStats('crusader-judgement-smite', 3, stats)!.formula);
    expect(rows.get('Build bonus')).toMatch(/^4% per VIT \(25\) = \+100%$/);
    expect(rows.get('Level power')).toContain('Next Lv 4');
  });
});
