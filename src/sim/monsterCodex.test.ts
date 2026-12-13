import { describe, expect, it } from 'vitest';
import {
  BOSS_CODEX_MILESTONES,
  CODEX_LEVELS,
  CODEX_MAPS,
  CODEX_MONSTERS,
  NORMAL_CODEX_MILESTONES,
  applyMonsterCodexStats,
  claimAllCodexMilestones,
  claimCodexMilestone,
  countClaimableCodexMilestones,
  createMonsterCodex,
  getCodexLevelInfo,
  getCodexPartyBonuses,
  isCodexMonsterUnlocked,
  normalizeMonsterCodex,
  recordCodexWildKills,
} from './monsterCodex';
import { createProgression } from './progression';
import { WARDEN_TROOP, deriveStats } from './troops';

describe('Monster Codex simulation', () => {
  it('defines the 4 wild field maps with 17 total monsters and exact milestone goals', () => {
    expect(CODEX_MAPS.map((m) => m.id)).toEqual(['fields', 'steppe', 'mirewood', 'frostveil']);
    expect(CODEX_MONSTERS).toHaveLength(17);
    expect(NORMAL_CODEX_MILESTONES.map((m) => m.kills)).toEqual([1, 500, 1000, 5000, 10000, 20000]);
    expect(BOSS_CODEX_MILESTONES.map((m) => m.kills)).toEqual([1, 50, 100, 250, 1000]);
  });

  it('records kills ONLY on the 4 wild field maps and ignores tutorial/crypt/other maps', () => {
    let p = createProgression();
    p = recordCodexWildKills(p, 'tutorial', { earthlime: 5 }).state;
    p = recordCodexWildKills(p, 'crypt', { skeleton: 10 }).state;
    p = recordCodexWildKills(p, 'town', { earthliar: 2 }).state;
    expect(p.monsterCodex.kills).toEqual({});

    p = recordCodexWildKills(p, 'fields', { earthlime: 3, 'two-headed-serpent': 1 }).state;
    p = recordCodexWildKills(p, 'steppe', { 'dune-stalker': 4 }).state;
    expect(p.monsterCodex.kills.earthlime).toBe(3);
    expect(p.monsterCodex.kills['two-headed-serpent']).toBe(1);
    expect(p.monsterCodex.kills['dune-stalker']).toBe(4);
  });

  it('keeps a monster silhouetted until its 1-kill milestone is claimed', () => {
    let p = createProgression();
    expect(isCodexMonsterUnlocked(p.monsterCodex, 'earthlime')).toBe(false);

    p = recordCodexWildKills(p, 'fields', { earthlime: 1 }).state;
    expect(isCodexMonsterUnlocked(p.monsterCodex, 'earthlime')).toBe(false);
    expect(countClaimableCodexMilestones(p.monsterCodex)).toBe(1);

    const res = claimCodexMilestone(p, 'earthlime', 1);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    p = res.state;
    expect(isCodexMonsterUnlocked(p.monsterCodex, 'earthlime')).toBe(true);
    expect(p.monsterCodex.xp).toBe(50);
    expect(countClaimableCodexMilestones(p.monsterCodex)).toBe(0);

    // Duplicate claim is rejected.
    expect(claimCodexMilestone(p, 'earthlime', 1).ok).toBe(false);
  });

  it('levels up Monster Codex and applies cumulative party-wide bonus stats in deriveStats', () => {
    let p = createProgression();
    const baseStats = deriveStats(WARDEN_TROOP, p.attributes, undefined, undefined, undefined, p, 1);

    // Claiming 1 boss kill gives 150 XP -> Level 2 (+25 HP).
    p = recordCodexWildKills(p, 'fields', { 'two-headed-serpent': 1 }).state;
    const claimed = claimCodexMilestone(p, 'two-headed-serpent', 1);
    expect(claimed.ok).toBe(true);
    if (!claimed.ok) return;
    p = claimed.state;

    const lvInfo = getCodexLevelInfo(p.monsterCodex.xp);
    expect(lvInfo.level).toBe(2);
    expect(getCodexPartyBonuses(p.monsterCodex)).toEqual({
      maxHp: 25,
      damage: 0,
      magicAttack: 0,
      def: 0,
      mdef: 0,
      critChancePct: 0,
    });

    const boostedStats = deriveStats(WARDEN_TROOP, p.attributes, undefined, undefined, undefined, p, 1);
    expect(boostedStats.maxHp).toBe(baseStats.maxHp + 25);
    expect(boostedStats.damage).toBe(baseStats.damage);
  });

  it('supports Claim All across multiple maps and normalizes older/corrupt saves safely', () => {
    let p = createProgression();
    p = recordCodexWildKills(p, 'fields', { earthlime: 500, earthliar: 1 }).state;
    p = recordCodexWildKills(p, 'frostveil', { skarr: 50 }).state;
    // Claimable: earthlime (1, 500 = 200), earthliar (1 = 50), skarr (1, 50 = 450) -> 700 XP (Lv 3)
    expect(countClaimableCodexMilestones(p.monsterCodex)).toBe(5);

    const res = claimAllCodexMilestones(p);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    p = res.state;
    expect(p.monsterCodex.xp).toBe(700);
    expect(getCodexLevelInfo(p.monsterCodex.xp).level).toBe(3);
    expect(countClaimableCodexMilestones(p.monsterCodex)).toBe(0);

    // Normalized older save without monsterCodex defaults cleanly.
    expect(normalizeMonsterCodex(undefined)).toEqual(createMonsterCodex());

    // Normalizer recalculates XP if saved xp is missing or too low.
    const repaired = normalizeMonsterCodex({
      kills: { earthlime: 600, invalid: 99 },
      claimedMilestones: { earthlime: [1, 500, 999999] },
      xp: 0,
    });
    expect(repaired.kills).toEqual({ earthlime: 600 });
    expect(repaired.claimedMilestones).toEqual({ earthlime: [1, 500] });
    expect(repaired.xp).toBe(200);
  });

  it('reaches Level 20 with full bonuses when maxed out', () => {
    const maxXp = CODEX_LEVELS[CODEX_LEVELS.length - 1].requiredXp;
    const info = getCodexLevelInfo(maxXp);
    expect(info.level).toBe(20);
    expect(info.isMax).toBe(true);
    const stats = { ...WARDEN_TROOP.base };
    applyMonsterCodexStats(stats, { kills: {}, claimedMilestones: {}, xp: maxXp });
    expect(stats.maxHp).toBe(WARDEN_TROOP.base.maxHp + 165);
    expect(stats.damage).toBe(WARDEN_TROOP.base.damage + 14);
    expect(stats.magicAttack).toBe(WARDEN_TROOP.base.magicAttack + 14);
    expect(stats.critChancePct).toBe(WARDEN_TROOP.base.critChancePct + 4);
  });
});
