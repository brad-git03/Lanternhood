import { BLESSING_ID, blessingAtRank } from './priestBlessing';
import { SAGE } from './aegisSageCombat';
// Node-based skill tree layout and progressive preview stat formatting.
// Pure simulation module (no Phaser or DOM).
import type { CombatStats } from './characters';
import { crimsonEclipseScaling, getSkillCombatConfig, grimMomentumScaling, priestDevotionMp, samuraiHeartseekerCritDamagePct, SKILL_CAPS, skillBaseCastMs, skillBuildMultiplier, skillBuildTerms, skillCastMs, wizardArcaneConduitMp, type SkillScalingStat, type StatusEffectType } from './combatSkills';
import { ELEMENT_LABELS, resolveAttackElement, type Element, type SkillElement } from './elements';
import { RETREAT_BY_ID } from './emergencyRetreats';
import { grandSymphonyDamagePct, isUltimate, ultimateDurationMs } from './ultimateCombat';
import { formatSkillCooldown, formatSkillCost, isEmergencyRetreatSkill, isInnateSkill, isSkillEnabled, SKILL_BY_ID, skillHitCount, skillPowerPct, skillsForTroop, type SkillDef } from './skills';

export interface SkillTreeNode {
  id: string;
  skillId?: string;
  parentId: string | null;
  tier: number;
  /** Column index in a 3-column tree grid (0 = left, 1 = center, 2 = right). */
  col: number;
  isPlaceholder?: boolean;
  placeholderLabel?: string;
}

export type SkillTypeLabel = 'DPS' | 'Buff' | 'Debuff';

export interface SkillPreviewInfo {
  skillId: string;
  name: string;
  description: string;
  effectPerLevel: string;
  kind: SkillDef['kind'];
  typeLabel: SkillTypeLabel;
  level: number;
  maxLevel: number;
  powerPct: number;
  powerBonusPct: number;
  nextPowerDeltaPct: number | null;
  statusEffect: string | null;
  statusNextDeltaPct: number | null;
  damage: string | null;
  damageCurrent: string | null;
  damageNextDelta: number | null;
  aoe: string;
  range: string;
  critical: string;
  cooldown: string;
  castTime: string | null;
  costLabel: 'HP Cost' | 'MP Cost';
  mpCost: string;
  duration: string | null;
  /** Skill element, or null when the skill deals no damage. */
  element: SkillElement | null;
  elementLabel: string | null;
  /** Element a Neutral skill takes from the troop's weapon or ammo, if any. */
  endowedElement: Element | null;
  ultimate?: readonly (readonly [string, string])[];
  /** "How it scales" rows: the formulas behind the numbers above, with this troop's values plugged in. */
  formula: readonly (readonly [string, string])[];
}

const STATUS_LABELS: Record<StatusEffectType, string> = {
  none: 'None',
  partyBuff: 'Party Buff',
  offenseBuff: 'Physical Damage & Critical Chance Up',
  stun: 'Stun',
  bind: 'Bind',
  enlightenment: 'MATK Up & Mana Cost Down',
  bleed: 'Bleed',
  weakness: 'Weakness',
  discord: 'Discord',
  taunt: 'Taunt',
  knockback: 'Knockback',
  shield: 'Shield',
  damageReduction: 'Damage Reduction',
  attackCastBuff: 'ATK & Cast Speed Up',
  evasion: 'Evasion Up',
  blind: 'Blind',
  burn: 'Burn',
  chill: 'Chill',
  freeze: 'Freeze',
  slow: 'Slow',
  poison: 'Poison',
  defenseShred: 'Corrode',
  healingField: 'Healing Field',
  damageRedirect: 'Damage Redirect',
  lifeSiphon: 'Life Siphon',
  rootedChannel: 'Rooted Channel',
  damageField: 'Damage Field',
};

function formatDurationMs(ms: number): string {
  const sec = ms / 1000;
  return `${Number(sec.toFixed(2))}s`;
}

export function formatSkillCastTime(skillId: string, level: number, castSpeedPct: number): string {
  const baseMs = skillBaseCastMs(skillId, level);
  const actualMs = skillCastMs(skillId, level, castSpeedPct);
  const seconds = (ms: number) => `${ms / 1000} s`;
  const savedMs = baseMs - actualMs;
  return savedMs > 0 ? `${seconds(actualMs)} (${seconds(baseMs)} base, −${seconds(savedMs)})` : seconds(actualMs);
}

/** Build a branching 3-column skill tree for `troopId` using `prereq` links when present. */
export function buildTroopSkillTree(troopId: string): SkillTreeNode[] {
  const nodes = buildStandardSkillTree(troopId);
  const ultimate = skillsForTroop(troopId).find((skill) => skill.enabled && skill.ultimate);
  const parent = nodes.find((node) => node.skillId === ultimate?.prereq?.skillId);
  if (!ultimate || !parent) return nodes;
  const tier = 1 + Math.max(...nodes.filter((node) => !node.isPlaceholder).map((node) => node.tier));
  for (const node of nodes) if (node.isPlaceholder) node.tier = tier + 1;
  return [...nodes, {id:ultimate.id,skillId:ultimate.id,parentId:parent.id,tier,col:parent.col}];
}

function buildStandardSkillTree(troopId: string): SkillTreeNode[] {
  const enabled = skillsForTroop(troopId).filter((s) => !s.ultimate && isSkillEnabled(s.id));
  const basic = enabled.find((s) => s.kind === 'basic');
  const retreat = enabled.find((s) => isEmergencyRetreatSkill(s.id));
  const others = enabled.filter((s) => !isInnateSkill(s));

  const nodes: SkillTreeNode[] = [];
  const rootId = basic ? basic.id : `${troopId}-root`;

  if (basic) {
    nodes.push({ id: basic.id, skillId: basic.id, parentId: null, tier: 0, col: 1 });
  }
  if (retreat) {
    nodes.push({ id: retreat.id, skillId: retreat.id, parentId: null, tier: 0, col: 0 });
  }

  const hasPrereqs = others.some((s) => Boolean(s.prereq));
  if (hasPrereqs) {
    const enabledIds = new Set(enabled.map((s) => s.id));
    const tierOf = new Map<string, number>();
    if (basic) tierOf.set(basic.id, 0);

    const resolveTier = (s: SkillDef, seen = new Set<string>()): number => {
      if (tierOf.has(s.id)) return tierOf.get(s.id)!;
      if (seen.has(s.id)) return 1;
      seen.add(s.id);
      const pid = s.prereq?.skillId;
      const parent = pid && enabledIds.has(pid) ? SKILL_BY_ID[pid] : undefined;
      const t = parent ? resolveTier(parent, seen) + 1 : 1;
      tierOf.set(s.id, t);
      return t;
    };
    for (const s of others) resolveTier(s);

    const tier1 = others.filter((s) => tierOf.get(s.id) === 1);
    const colOf = new Map<string, number>();
    if (basic) colOf.set(basic.id, 1);
    tier1.forEach((s, idx) => colOf.set(s.id, idx === 0 ? 0 : 2));

    const resolveCol = (s: SkillDef, seen = new Set<string>()): number => {
      if (colOf.has(s.id)) return colOf.get(s.id)!;
      if (seen.has(s.id)) return 1;
      seen.add(s.id);
      const pid = s.prereq?.skillId;
      const parent = pid && enabledIds.has(pid) ? SKILL_BY_ID[pid] : undefined;
      const c = parent ? resolveCol(parent, seen) : 1;
      colOf.set(s.id, c);
      return c;
    };

    // Place nodes ordered by tier, spreading siblings in the same tier+branch across cols 0/1/2.
    const sorted = [...others].sort((a, b) => (tierOf.get(a.id) ?? 1) - (tierOf.get(b.id) ?? 1));
    const usedCell = new Set<string>();
    for (const s of sorted) {
      let t = tierOf.get(s.id) ?? 1;
      let c = resolveCol(s);
      // Siblings that share a tier and branch spread to the free columns; when the
      // whole tier is full, the node drops a tier so no two skills share a cell.
      while (usedCell.has(`${t}:${c}`)) {
        const free = [c, 1, c === 0 ? 2 : 0, c === 2 ? 0 : 2].find((col) => !usedCell.has(`${t}:${col}`));
        if (free === undefined) t++;
        else c = free;
      }
      tierOf.set(s.id, t);
      usedCell.add(`${t}:${c}`);
      const pid = s.prereq?.skillId;
      nodes.push({
        id: s.id,
        skillId: s.id,
        parentId: pid && enabledIds.has(pid) ? pid : (basic ? rootId : null),
        tier: t,
        col: c,
      });
    }

    const maxTier = nodes.reduce((m, n) => Math.max(m, n.tier), 0);
    const leftParent = nodes.find((n) => n.tier === maxTier && n.col === 0)?.id ?? nodes[nodes.length - 1]?.id ?? rootId;
    const rightParent = nodes.find((n) => n.tier === maxTier && n.col === 2)?.id ?? nodes[nodes.length - 1]?.id ?? rootId;
    nodes.push(
      { id: `${troopId}-placeholder-1`, parentId: leftParent, tier: maxTier + 1, col: 0, isPlaceholder: true, placeholderLabel: 'Coming Soon' },
      { id: `${troopId}-placeholder-2`, parentId: rightParent, tier: maxTier + 1, col: 2, isPlaceholder: true, placeholderLabel: 'Coming Soon' },
    );
    return nodes;
  }

  // Fallback for troops without prereqs: first two branch left/right, remaining below.
  const tier1 = others.slice(0, 2);
  const tier1Cols = tier1.length === 1 ? [1] : [0, 2];
  tier1.forEach((skill, idx) => {
    nodes.push({
      id: skill.id,
      skillId: skill.id,
      parentId: basic ? rootId : null,
      tier: 1,
      col: tier1Cols[idx],
    });
  });

  // Remaining skills fill rows of two under their branch (left, right), one row per tier,
  // so a third or fourth extra skill gets its own cell instead of sharing one.
  const tier2 = others.slice(2);
  const lastInCol = new Map<number, string>(nodes.filter((n) => n.tier === 1).map((n) => [n.col, n.id]));
  tier2.forEach((skill, idx) => {
    const row = Math.floor(idx / 2);
    const rowSize = Math.min(2, tier2.length - row * 2);
    const col = rowSize === 1 ? 1 : idx % 2 === 0 ? 0 : 2;
    const parentId = lastInCol.get(col) ?? lastInCol.get(0) ?? tier1[0]?.id ?? (basic ? rootId : null);
    nodes.push({ id: skill.id, skillId: skill.id, parentId, tier: 2 + row, col });
    lastInCol.set(col, skill.id);
  });

  const nextTier = nodes.reduce((m, n) => Math.max(m, n.tier), 0) + 1;
  const leftParent = lastInCol.get(0) ?? lastInCol.get(1) ?? (basic ? rootId : null);
  const rightParent = lastInCol.get(2) ?? lastInCol.get(1) ?? lastInCol.get(0) ?? (basic ? rootId : null);

  nodes.push(
    {
      id: `${troopId}-placeholder-1`,
      parentId: leftParent,
      tier: nextTier,
      col: 0,
      isPlaceholder: true,
      placeholderLabel: 'Coming Soon',
    },
    {
      id: `${troopId}-placeholder-2`,
      parentId: rightParent,
      tier: nextTier,
      col: 2,
      isPlaceholder: true,
      placeholderLabel: 'Coming Soon',
    },
  );

  return nodes;
}

export function getParentSkillId(nodes: readonly SkillTreeNode[], skillId: string): string | undefined {
  const node = nodes.find((n) => n.skillId === skillId);
  if (!node?.parentId) return undefined;
  return nodes.find((n) => n.id === node.parentId)?.skillId;
}

export function getChildSkillIds(nodes: readonly SkillTreeNode[], skillId: string): string[] {
  const node = nodes.find((n) => n.skillId === skillId);
  if (!node) return [];
  return nodes
    .filter((n) => n.parentId === node.id && typeof n.skillId === 'string')
    .map((n) => n.skillId!);
}

const SCALING_LABELS: Record<SkillScalingStat, string> = {
  str: 'STR', vit: 'VIT', dex: 'DEX', int: 'INT', luk: 'LUK',
  def: 'DEF', maxHp: 'Max HP above base', magicAttack: 'MATK above base',
};

const fmt = (n: number) => String(Number(n.toFixed(2)));

/** Shields and damage reduction store a share (0.2); everything else stores percent points (20). */
const statusPercent = (value: number) => (value > 0 && value < 1 ? value * 100 : value);

/** Modifier keys that cap the status value itself (other max* keys cap side stats such as crit). */
const VALUE_CAP_KEYS = ['maxPct', 'maxReduction', 'maxReductionPct', 'maxSlow', 'maxShieldFraction', 'maxBonusPct'];

/** The ceiling combat applies to a status value, in the same percent units as `statusPercent`. */
function statusValueCap(skillId: string): number | null {
  const status = getSkillCombatConfig(skillId)?.statusEffect;
  if (!status) return null;
  const key = VALUE_CAP_KEYS.find((k) => typeof status.modifiers?.[k] === 'number');
  const own = key ? statusPercent(status.modifiers[key] as number) : null;
  // Party-wide ceilings from SKILL_CAPS apply on top of a skill's own maximum.
  const shared = status.type === 'freeze' ? SKILL_CAPS.freezeChancePct
    : status.type === 'shield' ? SKILL_CAPS.shieldMaxHpPct
    : status.type === 'weakness' ? SKILL_CAPS.weaknessPct
    : status.type === 'discord' ? SKILL_CAPS.discordPct
    : skillId === 'bard-battle-song' ? SKILL_CAPS.partyHastePct
    : null;
  if (own === null) return shared;
  return shared === null ? own : Math.min(own, shared);
}

/** Shown value of a power-scaled status, after its cap. */
function scaledStatus(skillId: string, value: number, powerPct: number, buildPower: number): number {
  const scaled = Math.round(statusPercent(value) * (powerPct / 100) * buildPower);
  const cap = statusValueCap(skillId);
  return cap === null ? scaled : Math.min(Math.round(cap), scaled);
}

/** Ultimates whose levels change a rule of their own instead of scaling power (see their effectPerLevel). */
const CUSTOM_LEVEL_RULE = new Set(['crusader-devotion', 'reaper-grims-reaper']);

interface FormulaInput {
  skillId: string;
  def: SkillDef;
  stats: CombatStats;
  level: number;
  powerPct: number;
  nextPower: number | null;
  buildPower: number;
  ultimate: boolean;
  /** Status value the preview shows, or null when it has none or uses custom text. */
  statusValue: number | null;
}

/** Rows for the collapsed "How it scales" section. Uses the same inputs as the numbers they explain. */
const LIMITED_TARGET_SKILLS = new Set(['bard-resonant-chord', 'rogue-fan-of-knives', 'ninja-shuriken-fan', 'gunner-buckshot-blast']);

function damageHitLabel(id: string, level: number): string {
  if (id === 'gunner-death-carousel') return ' total across 11 hits';
  if (id === 'samurai-thousand-petal-tempest') return ' total across 9 strikes';
  if (id === 'alchemist-catastrophic-reaction') return ' total across 3 blasts';
  const count = skillHitCount(id, level);
  if (id === 'samurai-crimson-iaido' && count > 1) return ` total across ${count} hits`;
  if (LIMITED_TARGET_SKILLS.has(id)) return ` per target · up to ${count}`;
  return count > 1 ? ` × ${count} hits` : '';
}

function skillFormula(input: FormulaInput): [string, string][] {
  const { skillId, def, stats, level, powerPct, nextPower, buildPower, ultimate, statusValue } = input;
  const combat = getSkillCombatConfig(skillId);
  const rows: [string, string][] = [];
  const build = ultimate ? 1 : buildPower;
  const powerTerm = `${fmt(powerPct)}%`;
  const buildTerm = build !== 1 ? ` × ${fmt(build)}` : '';

  const d = combat?.damage;
  if (d && skillId !== SAGE.ward && (d.base > 0 || d.atkMul > 0 || (d.maxHpPct ?? 0) > 0 || d.matkMul > 0)) {
    const terms: string[] = [];
    const capMul = combat?.extra?.atkCapMul;
    const cappedHpBonus = (d.maxHpPct ?? 0) > 0 && capMul !== undefined
      ? Math.min(stats.maxHp * d.maxHpPct! / 100, stats.damage * capMul)
      : 0;
    if (d.base > 0) terms.push(fmt(d.base));
    if (d.atkMul > 0) terms.push(`ATK ${fmt(stats.damage)} × ${fmt(d.atkMul)}`);
    if ((d.maxHpPct ?? 0) > 0 && capMul === undefined) terms.push(`Max HP ${fmt(stats.maxHp)} × ${fmt(d.maxHpPct!)}%`);
    if (d.matkMul > 0) terms.push(`MATK ${fmt(stats.magicAttack)} × ${fmt(d.matkMul)}`);
    const scaledPart = (d.base + stats.damage * d.atkMul + (capMul === undefined ? stats.maxHp * (d.maxHpPct ?? 0) / 100 : 0) + stats.magicAttack * d.matkMul) * powerPct / 100 * build;
    const raw = scaledPart + cappedHpBonus;
    const result = ultimate ? fmt(raw) : String(Math.max(1, Math.round(raw)));
    const hits = ultimate ? '' : damageHitLabel(skillId, level);
    const bonusStr = cappedHpBonus > 0 ? ` + min(${fmt(d.maxHpPct!)}% Max HP, ${fmt(capMul! * 100)}% ATK) [${fmt(cappedHpBonus)}]` : '';
    rows.push(['Damage', `(${terms.join(' + ')}) × ${powerTerm}${buildTerm}${bonusStr} = ${result}${hits}`]);
  } else if (def.kind === 'basic') {
    if ((d?.maxHpPct ?? 0) > 0) {
      rows.push(['Damage', `Max HP ${fmt(stats.maxHp)} × ${fmt(d!.maxHpPct!)}% = ${Math.max(1, Math.round(stats.maxHp * d!.maxHpPct! / 100))}`]);
    } else {
      const caster = stats.magicAttack > stats.damage;
      rows.push(['Damage', caster
        ? `3 + MATK ${fmt(stats.magicAttack)} × 0.5 = ${Math.round(3 + stats.magicAttack * 0.5)}`
        : `ATK ${fmt(stats.damage)}`]);
    }
  }

  if (statusValue !== null && combat) {
    const v = statusPercent(combat.statusEffect.value);
    const raw = v * powerPct / 100 * build;
    const cap = statusValueCap(skillId);
    const capped = cap !== null && Math.round(raw) > Math.round(cap);
    rows.push(['Effect', `${fmt(v)}% × ${powerTerm}${buildTerm} = ${capped ? `${Math.round(raw)}% → capped at ` : ''}${statusValue}%${!capped && cap !== null ? ` · cap ${fmt(cap)}%` : ''}`]);
  }

  if (def.kind === 'basic') {
    rows.push(['Level power', 'Basic attacks stay at 100%']);
  } else if (CUSTOM_LEVEL_RULE.has(skillId)) {
    rows.push(['Per level', def.effectPerLevel]);
  } else {
    const step = skillPowerPct(2, skillId) - 100;
    const next = nextPower !== null ? ` · Next Lv ${level + 1} → ${fmt(nextPower)}% (+${fmt(nextPower - powerPct)}%)` : ' · Max level';
    rows.push(['Level power', `100% + ${fmt(step)}% per level after Lv 1 → Lv ${level} = ${powerTerm}${next}`]);
  }

  if (!ultimate && def.kind !== 'basic') {
    const terms = skillBuildTerms(skillId, stats).filter((t) => t.weight > 0);
    rows.push(['Build bonus', terms.length
      ? `${terms.map((t) => `${fmt(t.weight)}% per ${SCALING_LABELS[t.stat]} (${fmt(t.value)})`).join(' + ')} = +${fmt((buildPower - 1) * 100)}%`
      : 'None · this skill does not scale with attributes']);
  }

  if (rows.some(([label]) => label === 'Damage')) rows.push(['Not included', 'Critical hits, element, enemy DEF and MDEF, buffs and debuffs']);
  return rows;
}

function computeRawDamage(
  base: number,
  atkMul: number,
  matkMul: number,
  maxHpPct: number,
  stats: CombatStats,
  powerPct: number,
  atkCapMul?: number,
): number {
  const hpBonus = atkCapMul !== undefined && maxHpPct > 0
    ? Math.min(stats.maxHp * maxHpPct / 100, stats.damage * atkCapMul)
    : 0;
  const scaled = (base + stats.damage * atkMul + stats.magicAttack * matkMul + (atkCapMul === undefined ? stats.maxHp * maxHpPct / 100 : 0)) * (powerPct / 100);
  return Math.max(1, Math.round(scaled + hpBonus));
}

export function ultimateDetails(id: string, level: number, stats: CombatStats): SkillPreviewInfo['ultimate'] {
  const matk = stats.magicAttack * skillPowerPct(level, id) / 100;
  if (id === 'druid-garden-of-eden') return [
    ['Healing', Math.round(.4 * matk) + ' base HP per second for 8 s'],
    ['Area', '5 × 5 tiles · 10% allied damage reduction'],
  ];
  if (id === 'necromancer-army-of-the-dead') return [
    ['Damage', Math.round(2.2 * matk) + ' base Undead magic damage · one hit per enemy'],
    ['Moving area', '3 × 3 tiles · up to 12 tiles forward · stops at walls'],
    ['Slow', '30% movement Slow for 0.9 s after a damaging hit · capped at 20% on bosses'],
    ['Soul Fragments', '+4% skull damage per consumed fragment · up to +20%'],
  ];
  if (id === 'cryomancer-absolute-zero') return [
    ['Damage', Math.round(.55 * matk) + ' base damage per second for 8 s'],
    ['Area', '5 × 5 tiles · one Chill per tick · freezes regular enemies after 3 s inside'],
  ];
  if (id === SAGE.barrier) {
    const status = getSkillCombatConfig(id)!.statusEffect;
    const bossPct = Math.min(status.modifiers.maxPct, status.value * skillPowerPct(level, id) / 100);
    return [['Area damage', `Blocks 100% from regular enemies and ${bossPct}% from bosses and mini-bosses`],
      ['Protection', 'Starts at 0.4 s · ends at 5 s · prevents area stuns and freezes'],
      ['Trigger', 'At least two allies in an enemy area telegraph']];
  }
  if (!isUltimate(id)) return;
  const c = getSkillCombatConfig(id)!;
  const s = c.statusEffect, m = s.modifiers;
  const power = skillPowerPct(level,id)/100;
  const seconds = (ms: number) => `${Number((ms/1000).toFixed(2))} s`;
  const amount = (n: number) => String(Number(n.toFixed(2)));
  const d = (c.damage.base + c.damage.atkMul*stats.damage + (c.damage.maxHpPct ?? 0)/100*stats.maxHp + c.damage.matkMul*stats.magicAttack)*power;
  switch (id) {
    case 'rogue-thousand-cuts': return [
      ['Neutral physical damage', amount(d) + ' total across 8 rapid slashes (65% ATK) and circular finisher (280% ATK)'],
      ['Area', 'Self · 3.5-tile radius around Rogue'],
      ['Deep Wound', '30% ATK/s bleed and −25% incoming healing for 5 s'],
      ['Protection', '30% damage reduction during execution'],
    ];
    case 'alchemist-catastrophic-reaction': return [
      ['Fire magic damage', amount(d) + ' total across all three blasts'],
      ['Blast radii', '1.5, 2.5, and 3.5 tiles'],
      ['First damaging blast', 'Chemical Burn for 4 s · −15% MDEF for 6 s'],
    ];
    case 'brawler-heaven-shattering-fist': return [
      ['Earth physical damage', amount(d) + ' base (350% / 250% / 200% ATK) · at 6 Momentum consumes all stacks for 300% final wave (+100% ATK, +6 MP refund)'],
      ['Radii', '1.5, 2.5, and 4 tiles · 1 s fixed windup'],
      ['Crowd control', '2 s stun on Wave 1 (regular enemies) · 35% slow for 4 s on Wave 3'],
      ['Fractured Armor', '−20% DEF for 5 s · Brawler is knockback-immune'],
    ];
    case 'merchant-runaway-fortune': return [
      ['Neutral physical damage', amount(d) + ' max (400% ATK cart charge + 550% ATK explosion)'],
      ['Path & Blast', '7-tile range · 2.5-tile cart width · 3-tile explosion · crashes at walls'],
      ['Disruption', '1-tile forward push on cart hit · 1.5 s stun on explosion (regular enemies)'],
      ['Broken Equipment', '−25% DEF for 6 s · Merchant remains at origin'],
    ];
    case 'wizard-heavens-wrath': return [
      ['Wind magic damage', `${amount(d)} base (8 × 80% waves + 400% divine strike ignoring 25% MDEF)`],
      ['Cast & Storm', '1.2 s windup (resumes combat after cast) · 8-tile range · 4.5-tile radius'],
      ['Electrocution & Stun', '−25% enemy ASPD (5 s) · 1.0 s Stun on final strike · Mythic: +6 branching bolts (+180% MATK)'],
    ];
    case 'ninja-phantom-clone-ambush': {
      const adaptiveStat = Math.max(stats.damage, stats.magicAttack);
      const adaptiveTotal = adaptiveStat * 9 * power;
      const mode = stats.magicAttack > stats.damage ? 'magic' : 'physical';
      return [
        [`Shadow ${mode} damage`, `${amount(adaptiveTotal)} total (6 × 95% waves + 330% seal burst · adaptive max(ATK, MATK))`],
        ['Cast & Area', '0.6 s hand-seal windup · 6-tile range · 4-tile radius · 4 Shadow Clones'],
        ['Shadow Veil', '−25% enemy accuracy for 5 s · −30% movement speed for 4 s'],
      ];
    }
    case 'priest-seraphim-sanctuary': return [
      ['Sanctuary Heal', `12% Max HP + ${amount(0.8 * stats.magicAttack * power)} across 5 pulses · cleanses 1 debuff · 15% ally DR`],
      ['Holy Smite', `${amount(d)} Holy magic damage across 5 pulses (+50% vs Undead/Dark)`],
      ['Cast & Area', '0.8 s windup · 6-tile range · 4.5-tile radius · 4 s duration'],
    ];
    case 'druid-briar-thorn-maelstrom': return [
      ['Earth magic damage', `${amount(d)} total (6 × 100% MATK vortex + 200% MATK Briar Shatter)`],
      ['Venomous Thorns', `${amount(0.3 * stats.magicAttack * power)}/s Earth DoT for 5 s · −25% enemy attack speed for 5 s`],
      ['Cast & Area', '0.7 s windup · 6-tile range · 4-tile radius · 3.2 s vortex'],
    ];
    case 'bard-grand-symphony': return [
      ['Target', 'All living allies, including the Bard'],
      ['Damage', `+${grandSymphonyDamagePct(level)}% physical and magic damage`],
      ['Protection', `${m.damageReductionPct}% damage reduction`],
      ['Mana', `+${m.manaPerTick} MP every ${seconds(s.tickMs)}`],
    ];
    case 'samurai-thousand-petal-tempest': return [
      ['Wind physical damage', amount(d) + ' total across 8 slashes and the finisher'],
      ['Tempest', '3 s · 4-tile radius · 30% movement slow · interruptible by hard control'],
      ['Petal Wound', '20% slower attacks for 5 s · refreshes on damaging slashes'],
      ['Samurai', '20% damage reduction during the tempest'],
      ['Finisher', 'Knocks eligible enemies back 1 tile'],
    ];
    case 'crusader-grand-cross-cathedral': {
      const adaptive = Math.max(stats.damage, stats.magicAttack) * 7.2 * power;
      const mode = stats.magicAttack > stats.damage ? 'magic' : 'physical';
      return [
        [`Holy ${mode} damage`, `${amount(adaptive)} total (4 × 180% adaptive max(ATK, MATK) · +40% vs Undead/Shadow)`],
        ['Cast & Cross', '0.7 s windup · 4.5-tile Grand Cross arms · 1.5 s stun on regular enemies (Wave 1)'],
        ['Radiant Bastion', 'Self: 25% Max HP shield + 30% DR (5 s) · Nearby allies: 8% caster Max HP shield (cap 15% ally Max HP) + 10% DR (5 s)'],
      ];
    }
    case 'aegis-sage-runic-convergence': return [
      ['Tri-Elemental magic damage', `${amount(d)} total (Fire, Water, Wind 3 × 180% MATK + 260% MATK Supernova)`],
      ['Cast & Astrolabe', '0.8 s windup · 6-tile range · 4.5-tile golden runic astrolabe'],
      ['Runic Aegis', '−25% enemy MDEF for 5 s · 15% Max HP Aegis Ward on nearby allies'],
    ];
    case 'necromancer-abyssal-damnation': return [
      ['Dark magic damage', `${amount(d)} base (150% eruption + 6 × 50% extraction + 450% implosion)`],
      ['Cast & Entanglement', '1.0 s windup (resumes combat) · 7-tile range · 4-tile radius · 2 Decay on eruption · 3.0 s Root · 1.5-tile pull'],
      ['Abyssal Implosion', '−20% MDEF for 5 s on implosion'],
      ['Mythic · Eternal Torment', '+800 ms after implosion: 4 spectral tendrils slam for +200% MATK & −25% healing (5 s)'],
    ];
    case 'cryomancer-glacial-cataclysm': return [
      ['Ice magic damage', `${amount(d)} total (450% crystal eruption + 400% simultaneous shatter)`],
      ['Snowflake Pattern', '1.5 s windup · 7-tile range · 5-tile snowflake formation · +2 Chill on eruption · unmarked tiles stay safe'],
      ['Glacial Fracture', '3.0 s Freeze on eligible targets (−15% ASPD/cast vs bosses 3 s) · −20% MDEF for 5 s'],
    ];
    case 'dragoon-twin-breath-cataclysm': return [
      ['Fire physical damage', `${amount(d)} base (4 × 160% ATK + final 160% ATK + min(6% Max HP, 120% ATK) · Impale excluded)`],
      ['Cast & Lane', '0.8 s windup · 8 × 3 tile forward corridor · Rooted, knockback-immune & 30% DR'],
      ['Cataclysm', '1.5-tile pushback on regular enemies · −25% DEF for 5 s'],
    ];
    case 'reaper-last-reaping': return [
      ['Dark physical damage', `${amount(d)} base ATK (250% + 450% ATK, or 675% below 25% HP) + capped Max HP bonuses (2%/5% Max HP, capped at 50%/100% ATK)`],
      ['Cast & Area', '1.2 s fixed windup · 5-tile range · 4-tile radius'],
      ['Protection', '25% damage reduction during execution'],
      ['On kill', '+2% Max HP (cap 8%) · −2 s cooldown (cap 8 s)'],
      ["Death's Curse", '−40% incoming healing for 5 s on survivors'],
    ];
    case 'gunner-death-carousel': return [
      ['Neutral physical damage', amount(d) + ' total across 10 × 55% bursts and 300% shockwave'],
      ['Barrage', '4-tile moving radius · 300 ms between bursts'],
      ['Accuracy', '−30% for 4 s on damaging gunfire'],
      ['Channel', '80% movement speed · 25% damage reduction · knockback immunity'],
      ['Finisher', '1.5-tile knockback on regular enemies'],
    ];
    case 'archer-gale-prism-barrage': return [
      ['Wind physical damage', amount(d) + ' across 3 piercing fan waves (3 × 260% ATK) · 25% DEF pierce'],
      ['Fan & Range', '1.1 s fixed windup · 8 × 3 tile piercing fan · +20% bonus > 4 tiles'],
      ['Finisher', '1-tile knockback on regular enemies on Wave 3'],
    ];
    case 'fencer-starpoint-constellation': return [
      ['Neutral physical damage', amount(d) + ' base (5 × 110% star lunges + 250% Starpoint detonation)'],
      ['Area & Return', '5-tile range · 3.5-tile 5-point star · returns to origin'],
      ['Exposed & DR', 'Replaces standard Exposed procs with min(4% target Max HP, 2.5× ATK) on final impact · applies Exposed (5 s) · 25% DR'],
    ];
    case 'warden-trinity-severance': return [
      ['Neutral physical damage', `${amount(d)} total (200% + 250% rotational sweeps + 400% ATK + min(120% DEF, 100% ATK) forward crescent)`],
      ['Three-stage reach', '3.0 t clockwise · 3.5 t reverse · 5.0 t forward 120° cone · locked facing'],
      ['Combo effects', '−20% move speed (4 s) · −15% DEF (5 s) · 1.5 s Stun · 25% DR during combo'],
    ];
  }
}

/** Compute live progressive skill preview fields from config + current troop stats. */
export function computeSkillPreviewStats(
  skillId: string,
  level: number,
  stats: CombatStats,
): SkillPreviewInfo | null {
  const def = SKILL_BY_ID[skillId];
  if (!def) return null;

  const combat = getSkillCombatConfig(skillId);
  const effectiveLevel = Math.max(1, Math.min(def.maxLevel, level));
  const powerPct = skillPowerPct(effectiveLevel, skillId);
  const buildPower = skillBuildMultiplier(skillId, stats);
  const powerBonusPct = Math.max(0, powerPct - 100);
  const canUpgrade = effectiveLevel < def.maxLevel && def.kind !== 'basic';
  const nextPower = canUpgrade ? skillPowerPct(effectiveLevel + 1, skillId) : null;
  const nextPowerDeltaPct = nextPower !== null ? nextPower - powerPct : null;
  const ultimate = ultimateDetails(skillId,effectiveLevel,stats);

  const typeLabel: SkillTypeLabel =
    def.category === 'buff' ? 'Buff' : def.category === 'debuff' ? 'Debuff' : 'DPS';

  // Status effect
  let statusEffect: string | null = null;
  let statusNextDeltaPct: number | null = null;
  let statusValue: number | null = null;
  if (!ultimate && combat && combat.statusEffect.type !== 'none') {
    const label = STATUS_LABELS[combat.statusEffect.type] ?? combat.statusEffect.type;
    const parts: string[] = [label];
    if (combat.statusEffect.value > 0) {
      const scaledVal = scaledStatus(skillId, combat.statusEffect.value, powerPct, buildPower);
      parts.push(`${scaledVal}%`);
      statusValue = scaledVal;
      if (nextPower !== null) {
        const nextScaledVal = scaledStatus(skillId, combat.statusEffect.value, nextPower, buildPower);
        if (nextScaledVal !== scaledVal) statusNextDeltaPct = nextScaledVal - scaledVal;
      }
    }
    if (combat.statusEffect.durationMs > 0) {
      parts.push(formatDurationMs(combat.statusEffect.durationMs));
    }
    statusEffect = parts.join(' · ');
  }

  const retreat = RETREAT_BY_ID[skillId];
  if (retreat) {
    statusEffect = `Reposition up to ${retreat.distance} tiles`;
  } else if (skillId === BLESSING_ID) {
    const rank = blessingAtRank(effectiveLevel);
    statusEffect = `+${rank.damagePct}% physical damage · +${rank.movePct}% movement speed`;
    if (canUpgrade) {
      const next = blessingAtRank(effectiveLevel + 1);
      statusEffect += ` (Next Lv: +${next.damagePct}% damage, +${next.movePct}% movement speed)`;
    }
  } else if (skillId === 'crusader-guardians-covenant') {
    statusEffect = '6% Max HP party shield (cap 15% ally Max HP) · 25% damage interception (cap 25% Max HP, stops at 20% HP) · 6s';
    statusValue = null;
  } else if (skillId === 'priest-guardian-angel') {
    statusEffect = '20% less damage taken · +15% healing received · 5s';
    statusValue = null;
  } else if (skillId === 'rogue-killing-intent') {
    statusEffect = '+20% attack speed · +15 pp critical chance · +15 pp critical damage · 6s';
    statusValue = null;
  } else if (combat && skillId === 'fencer-feinting-step') {
    const status = combat.statusEffect;
    statusEffect = `+${status.value} pp evasion · ${formatDurationMs(status.durationMs)} · +50% Exposed bonus damage & cap`;
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (combat && skillId === 'alchemist-experimental-elixir') {
    const effect = combat.statusEffect;
    statusEffect = `+${effect.value}% MATK · −${effect.modifiers.manaCostPct}% MP cost · +${effect.modifiers.healingPct}% healing · ${formatDurationMs(effect.durationMs)}`;
    statusValue = null;
  } else if (combat && skillId === 'alchemist-catalytic-reaction') {
    statusEffect = `+${combat.extra.poisonedDamagePct}% damage against poisoned targets · refreshes Poison`;
  } else if (combat && skillId === 'samurai-blade-reversal') {
    statusEffect = `0.6 s counter window · reduces triggering melee hit by ${combat.statusEffect.value}%`;
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (combat && skillId === 'samurai-scarlet-crescent') {
    statusEffect = `Bleed · ${combat.extra.bleedAtkPct}% ATK per second · ${formatDurationMs(combat.durationMs)}`;
  } else if (skillId === 'samurai-death-mark') {
    statusEffect = '+20% damage from owning Samurai · +10% from other allies · 5s (non-stacking)';
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'samurai-stillwater-draw') {
    statusEffect = 'Next Crimson Iaido within 5s charges in 0.8s and gains +40% ATK across 5 strikes';
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'samurai-blade-rhythm') {
    statusEffect = '+20% attack speed for 3s on active skill use (refreshes without stacking)';
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'samurai-heartseeker') {
    const pp = Number(samuraiHeartseekerCritDamagePct(effectiveLevel).toFixed(1));
    statusEffect = `+${pp} pp critical damage (Lv.1–10: +25 to +35 pp)`;
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (combat && skillId === 'merchant-heavy-overhead') {
    statusEffect = `−${combat.extra.defReductionPct}% DEF · ${formatDurationMs(combat.durationMs)} · +${combat.extra.appraisedBonusPct}% vs Appraised`;
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (combat && skillId === 'merchant-greed-is-good') {
    statusEffect = `+${combat.extra.physicalDamagePct}% physical damage · ${formatDurationMs(combat.extra.coatDurationMs)} · ${combat.extra.stunChancePct}% stun (${formatDurationMs(combat.extra.stunDurationMs)})`;
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'bard-battle-song') {
    statusEffect = '+20% Attack Speed & Cast Speed · 6s (refreshes without stacking)';
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'bard-hymn-of-focus') {
    statusEffect = '+15 pp Crit Chance · 4s (refreshes without stacking)';
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'bard-discord') {
    statusEffect = '−10% enemy outgoing damage · 4s (fixed)';
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'bard-resonant-chord') {
    statusEffect = '+20% bonus damage vs targets affected by this Bard’s Discord';
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'bard-inspiring-aura') {
    statusEffect = 'Battle Song & Hymn of Focus shield allies for min(60% Bard MATK, 8% ally Max HP) · 5s (15s per-ally ICD)';
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'bard-encore') {
    statusEffect = 'Every 3 regular active casts: +5 MP to Bard, −1s regular active CD to other allies (4s ICD)';
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'priest-purifying-light') {
    statusEffect = 'Cleanses up to 2 debuffs · 15% DR for 4 s (strongest Priest DR applies)';
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'priest-silenctum') {
    statusEffect = 'Interrupts spell casts · 2 s silence · Sacred Mark (+15% Holy dmg from this Priest, 6 s)';
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'priest-devotion') {
    statusEffect = `Restores ${priestDevotionMp(effectiveLevel)} MP once per successful healing cast (2 s ICD)`;
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'priest-sanctuary') {
    statusEffect = 'Triggers below 50% ally HP · 2.5-tile field · 15% MATK/s + 10% DR for 5 s (max 1 field)';
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'wizard-frost-nova') {
    statusEffect = '25% movement slow (10% vs bosses) · 3 s (fixed)';
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'wizard-ignite') {
    statusEffect = 'Burn · 25% MATK/s for 4 s (refreshes without stacking)';
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'wizard-jupitel-blast') {
    statusEffect = 'Fixed 3 hits · ignores 15% target MDEF';
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'wizard-meteor-storm') {
    statusEffect = '+15% damage vs targets affected by this Wizard’s Ignite · min 0.9 s cast';
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'wizard-storm-rain') {
    statusEffect = '20% freeze chance for 1 s (rolled once per target per cast)';
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'wizard-arcane-conduit') {
    statusEffect = `Every 4 regular active casts: +${wizardArcaneConduitMp(effectiveLevel)} MP (Lv.1–10: 6–12 MP; 4 s ICD)`;
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'wizard-arcane-ward') {
    statusEffect = 'Triggers below 50% HP · shield min(5 + 70% MATK, 20% Max HP) · 4 s';
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'reaper-crimson-eclipse') {
    const s = crimsonEclipseScaling(effectiveLevel);
    statusEffect = `Crimson Awakening: +${s.awakeningDamagePct}% total dmg (${formatDurationMs(s.awakeningDurationMs)}, every ${s.awakeningCasts} casts) · Blood Retribution: ${s.retributionChancePct}% proc per direct enemy hit (no ICD)`;
    statusValue = null;
    statusNextDeltaPct = null;
  } else if (skillId === 'reaper-grim-momentum') {
    const cur = grimMomentumScaling(effectiveLevel);
    const dmgPct = Number((cur.damagePerStack * 100).toFixed(2));
    const maxDmgPct = Number((cur.damagePerStack * cur.maxStacks * 100).toFixed(2));
    const baseLsPct = Number((cur.baseLifesteal * 100).toFixed(2));
    const maxLsPct = Number(((cur.baseLifesteal + cur.lifestealPerStack * cur.maxStacks) * 100).toFixed(2));
    statusEffect = `+${dmgPct}% dmg/stack (max +${maxDmgPct}%) · ${baseLsPct}%–${maxLsPct}% lifesteal (+10% Blood Harvest) · ${formatDurationMs(cur.durationMs)}`;
    statusValue = null;
    statusNextDeltaPct = null;
  }

  if (combat && def.troopId === 'aegis-sage') {
    const status = combat.statusEffect;
    const modifiers = status.modifiers;
    const scaled = (base: number, cap: number) => Number(Math.min(cap, base * powerPct / 100).toFixed(1));
    const details: Record<string, string> = {
      [SAGE.imprisonment]: `Bind ${formatDurationMs(Math.min(modifiers.maxBindMs, status.durationMs * powerPct / 100))} · 25% boss slow for 2s`,
      [SAGE.enlightenment]: `+${scaled(status.value, modifiers.maxMatkPct)}% MATK · −${scaled(modifiers.manaCostPct, modifiers.maxManaCostPct)}% mana cost · 8s`,
      [SAGE.ward]: 'Strongest shield applies · capped at 30% max HP',
      [SAGE.wisdom]: `+${scaled(status.value, modifiers.maxPct)}% magic damage every third offensive release`,
      [SAGE.resistance]: `−${scaled(status.value, modifiers.maxPct)}% area damage taken`,
      [SAGE.recovery]: `Restores ${scaled(status.value, modifiers.maxPct)}% max MP on an offensive kill, once per cast`,
    };
    statusEffect = details[skillId] ?? statusEffect;
    statusNextDeltaPct = null;
    if (details[skillId]) statusValue = null;
  }

  // Damage
  let damage: string | null = null;
  let damageCurrent: string | null = null;
  let damageNextDelta: number | null = null;
  if (skillId !== SAGE.ward && combat && (combat.damage.base > 0 || combat.damage.atkMul > 0 || (combat.damage.maxHpPct ?? 0) > 0 || combat.damage.matkMul > 0)) {
    const dmg = computeRawDamage(combat.damage.base, combat.damage.atkMul, combat.damage.matkMul, combat.damage.maxHpPct ?? 0, stats, powerPct * buildPower, combat.extra.atkCapMul);
    const hitCount = damageHitLabel(skillId, effectiveLevel);
    damageCurrent = `${dmg}${hitCount}`;
    if (nextPower !== null) {
      const nextDmg = computeRawDamage(combat.damage.base, combat.damage.atkMul, combat.damage.matkMul, combat.damage.maxHpPct ?? 0, stats, nextPower * buildPower, combat.extra.atkCapMul);
      damage = `${dmg}${hitCount} (Next Lv: ${nextDmg}${damageHitLabel(skillId, effectiveLevel + 1)})`;
      damageNextDelta = nextDmg - dmg;
    } else {
      damage = `${dmg}${hitCount}`;
    }
  } else if (def.kind === 'basic') {
    const isCaster = stats.magicAttack > stats.damage;
    const baseBasic = isCaster ? Math.round(3 + stats.magicAttack * 0.5) : stats.damage;
    damage = `${baseBasic}${damageHitLabel(skillId, effectiveLevel)}`;
    damageCurrent = damage;
  }

  // AoE
  const spread = combat?.spread;
  const aoe = (skillId === 'samurai-thousand-petal-tempest' || skillId === 'gunner-death-carousel' || skillId === 'reaper-last-reaping') ? '4-tile radius' : (skillId === 'rogue-thousand-cuts' || skillId === 'fencer-starpoint-constellation') ? '3.5-tile radius' : skillId === 'archer-gale-prism-barrage' ? '8 × 3 tile piercing fan' : skillId === 'merchant-runaway-fortune' ? '2.5-tile cart · 3-tile blast' : skillId === 'brawler-heaven-shattering-fist' ? '1.5, 2.5, 4 tile shockwaves' : skillId === BLESSING_ID ? 'Whole party' : skillId === 'alchemist-catastrophic-reaction' ? '1.5, 2.5, 3.5 tile blast radii'
    : spread ? `${Number(spread.width.toFixed(2))} × ${Number(spread.length.toFixed(2))} tiles` : 'Single target';
  const rangeTiles = combat?.range ?? stats.range;
  const range = rangeTiles === 0 ? 'Self' : `${rangeTiles} tiles`;
  const critical = damage === null ? '—' : combat?.critical ? 'Enabled' : 'Disabled';

  // Cooldown & Resource Cost
  const cooldown = formatSkillCooldown(def);
  const costLabel = def.hpCostPct && def.hpCostPct > 0 ? 'HP Cost' : 'MP Cost';
  const mpCost = formatSkillCost(def);

  // Duration (shown if Buff or Debuff)
  let duration: string | null = null;
  if (typeLabel === 'Buff' || typeLabel === 'Debuff') {
    const durMs = (combat?.durationMs ?? 0) > 0 ? combat!.durationMs : (combat?.statusEffect.durationMs ?? 0);
    duration = durMs > 0 ? formatDurationMs(durMs) : (def.kind === 'passive' ? 'Passive' : 'Instant');
  }
  if (isUltimate(skillId)) {
    const durationMs = ultimateDurationMs(skillId,effectiveLevel);
    duration = durationMs > 0 ? formatDurationMs(durationMs) : null;
  }

  return {
    skillId: def.id,
    name: def.name,
    description: def.description,
    effectPerLevel: def.effectPerLevel,
    kind: def.kind,
    typeLabel,
    level,
    maxLevel: def.maxLevel,
    powerPct,
    powerBonusPct,
    nextPowerDeltaPct,
    statusEffect,
    statusNextDeltaPct,
    damage: ultimate ? null : damage,
    damageCurrent: ultimate ? null : damageCurrent,
    damageNextDelta: ultimate ? null : damageNextDelta,
    aoe,
    range,
    critical,
    cooldown,
    castTime: def.kind === 'active' ? formatSkillCastTime(skillId, effectiveLevel, stats.castSpeedPct) : null,
    costLabel,
    mpCost,
    duration,
    element: damage === null ? null : def.element,
    elementLabel: damage === null ? null : ELEMENT_LABELS[def.element],
    endowedElement: damage !== null && def.element === 'neutral' && stats.weaponElement
      ? resolveAttackElement(def.element, stats.weaponElement)
      : null,
    ultimate,
    formula: skillFormula({
      skillId, def, stats, level: effectiveLevel, powerPct, nextPower, buildPower,
      ultimate: !!ultimate, statusValue,
    }),
  };
}
