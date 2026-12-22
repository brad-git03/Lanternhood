import { describe, expect, it } from 'vitest';
import { createHomeRaidEncounter, RAID_STALL_TIMEOUT_MS, RAID_STEP_MS, stepHomeRaid } from './homeRaidEncounter';
import { claimRaidOutcome, createProgression, normalizeProgression, setRaidsDisabled } from './progression';
import {
  canTriggerRaid, computePlunderLoss, generateRaid, RAID_DEFEAT_SAFE_MS, RAID_VICTORY_SAFE_MS,
} from './raids';

describe('Home Raids & Progression', () => {
  it('credits victory rewards once and sets raidSafeUntil', () => {
    const p = createProgression();
    const safeUntil = 1_000_000 + RAID_VICTORY_SAFE_MS;
    const res = claimRaidOutcome(p, 'raid-1', 'victory', { marks: 15, cyan: 2, purple: 1 }, { marks: 0, cyan: 0, purple: 0 }, safeUntil);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.marksDelta).toBe(15);
    expect(res.state.marks).toBe(15);
    expect(res.state.materials).toEqual({ cyanCrystal: 2, purpleCrystal: 1 });
    expect(res.state.raidSafeUntil).toBe(safeUntil);
    expect(canTriggerRaid(res.state, 1_000_000)).toBe(false);
    expect(canTriggerRaid(res.state, safeUntil)).toBe(true);

    const dup = claimRaidOutcome(res.state, 'raid-1', 'victory', { marks: 15, cyan: 2, purple: 1 }, { marks: 0, cyan: 0, purple: 0 }, safeUntil);
    expect(dup).toEqual({ ok: false, reason: 'already-claimed' });
  });

  it('deducts defeat plunder clamped at zero and sets post-defeat safe cooldown', () => {
    const base = { ...createProgression(), marks: 6, materials: { cyanCrystal: 1, purpleCrystal: 0 } };
    const safeUntil = 2_000_000 + RAID_DEFEAT_SAFE_MS;
    const res = claimRaidOutcome(base, 'raid-2', 'defeat', { marks: 0, cyan: 0, purple: 0 }, { marks: 20, cyan: 3, purple: 1 }, safeUntil);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.marksDelta).toBe(-6);
    expect(res.cyanDelta).toBe(-1);
    expect(res.purpleDelta).toBe(0);
    expect(res.state.marks).toBe(0);
    expect(res.state.materials).toEqual({ cyanCrystal: 0, purpleCrystal: 0 });
    expect(res.state.raidSafeUntil).toBe(safeUntil);
  });

  it('normalizes claimedRaids and raidSafeUntil from saved data', () => {
    const norm = normalizeProgression({ claimedRaids: ['r1', 42], raidSafeUntil: 999_999 });
    expect(norm.claimedRaids).toEqual(['r1']);
    expect(norm.raidSafeUntil).toBe(999_999);

    const empty = normalizeProgression({});
    expect(empty.claimedRaids).toEqual([]);
    expect(empty.raidSafeUntil).toBe(0);
  });

  it('generates both monster and rival raids and computes plunder loss', () => {
    const p = { ...createProgression(), marks: 40, materials: { cyanCrystal: 2, purpleCrystal: 2 } };
    const kinds = new Set<string>();
    let seed = 12345;
    for (let i = 1; i <= 15; i++) {
      const { plan, nextSeed } = generateRaid(p, seed, i);
      seed = nextSeed;
      kinds.add(plan.kind);
      expect(plan.enemies.length).toBeGreaterThan(0);
      const loss = computePlunderLoss(p, plan);
      expect(loss.marks).toBeGreaterThan(0);
      expect(loss.marks).toBeLessThanOrEqual(p.marks);
    }
    expect(kinds.has('monster')).toBe(true);
    expect(kinds.has('rival')).toBe(true);
  });

  it('regenerates Town Hall HP on victory', () => {
    const base = createProgression();
    const p = {
      ...base,
      attributes: { str: 15, agi: 10, vit: 10, dex: 5, int: 10, luk: 5 },
      skillLevels: { 'warden-sweeping-cut': 1, 'warden-tempered-strike': 1 },
      troopProgress: {
        ...base.troopProgress,
        warden: {
          ...base.troopProgress.warden,
          activeSkillSlots: ['warden-sweeping-cut', 'warden-tempered-strike', null],
        },
      },
    };
    const { plan } = generateRaid(p, 777, 1);
    const enc = createHomeRaidEncounter(p, plan, 777);
    // Simulate minor damage to Town Hall before victory to verify regen.
    enc.townHall.hp = enc.townHall.maxHp - 25;

    for (let i = 0; i < 60 * 30 && !enc.outcome; i++) {
      stepHomeRaid(enc, RAID_STEP_MS);
    }
    expect(enc.outcome?.winner).toBe('hero');
    expect(enc.townHall.regenerated).toBe(true);
    expect(enc.townHall.hp).toBe(enc.townHall.maxHp);
    expect(enc.hallEvents.some((e) => e.type === 'hall-regen')).toBe(true);
    const warden = enc.encounter.actors.find((a) => a.id === 'warden');
    expect(warden?.skillStates?.length).toBeGreaterThan(0);
    expect(enc.encounter.events.some((e) => e.type === 'skill-cast')).toBe(true);
  });

  it('targets and destroys the Main Town Hall when defenders fall', () => {
    const p = createProgression();
    const { plan } = generateRaid(p, 999, 1);
    // Overpower raiders so defenders fall quickly and raiders attack the Town Hall.
    for (const e of plan.enemies) {
      e.maxHp = 500;
      e.damage = 60;
    }
    const enc = createHomeRaidEncounter(p, plan, 999);
    for (let i = 0; i < 60 * 45 && !enc.outcome; i++) {
      stepHomeRaid(enc, RAID_STEP_MS);
    }
    expect(enc.outcome?.winner).toBe('raid');
    expect(enc.townHall.hp).toBe(0);
    expect(enc.hallEvents.some((e) => e.type === 'hall-hit')).toBe(true);
  });

  it('toggles and normalizes raidsDisabled and blocks canTriggerRaid', () => {
    const base = createProgression();
    expect(base.raidsDisabled).toBe(false);
    expect(canTriggerRaid(base, 1_000_000)).toBe(true);

    const disabled = setRaidsDisabled(base, true);
    expect(disabled.ok).toBe(true);
    if (!disabled.ok) return;
    expect(disabled.state.raidsDisabled).toBe(true);
    expect(canTriggerRaid(disabled.state, 1_000_000)).toBe(false);

    const reenabled = setRaidsDisabled(disabled.state, false);
    expect(reenabled.ok).toBe(true);
    if (!reenabled.ok) return;
    expect(reenabled.state.raidsDisabled).toBe(false);
    expect(canTriggerRaid(reenabled.state, 1_000_000)).toBe(true);

    expect(normalizeProgression({ raidsDisabled: true }).raidsDisabled).toBe(true);
    expect(normalizeProgression({}).raidsDisabled).toBe(false);
  });

  it('resolves all rival and monster raids across threat levels without stalling', () => {
    const base = createProgression();
    for (let threat = 0; threat <= 8; threat += 4) {
      const p = {
        ...base,
        cryptHighestCleared: threat,
        attributes: { str: 12, agi: 8, vit: 10, dex: 6, int: 12, luk: 5 },
      };
      let seed = 4242 + threat * 101;
      for (let i = 1; i <= 4; i++) {
        const { plan, nextSeed } = generateRaid(p, seed, i);
        seed = nextSeed;
        const enc = createHomeRaidEncounter(p, plan, seed ^ i);
        for (let step = 0; step < 60 * 150 && !enc.outcome; step++) {
          stepHomeRaid(enc, RAID_STEP_MS);
        }
        if (!enc.outcome) {
          const summary = enc.encounter.actors.map((a) => ({
            id: a.id,
            team: a.team,
            state: a.state,
            hp: a.hp,
            pos: { gx: Number(a.pos.gx.toFixed(2)), gy: Number(a.pos.gy.toFixed(2)) },
            attack: a.attack?.skillId ?? (a.attack ? 'basic' : null),
          }));
          throw new Error(`Raid stalled (${plan.kind}: ${plan.title}, threat=${plan.threatLevel}): ${JSON.stringify(summary)}`);
        }
        expect(enc.outcome).not.toBeNull();
      }
    }
  }, 15_000);

  it('auto-resolves a deadlocked raid after the inactivity timeout', () => {
    const p = createProgression();
    const { plan } = generateRaid(p, 777, 1);
    const enc = createHomeRaidEncounter(p, plan, 777);
    // Freeze all actors' aggro and movement to simulate an unrecoverable deadlock.
    for (const a of enc.encounter.actors) {
      a.stats.aggroRange = 0;
      a.stats.moveSpeed = 0;
    }
    const maxSteps = Math.ceil((RAID_STALL_TIMEOUT_MS + 1000) / RAID_STEP_MS);
    for (let step = 0; step < maxSteps && !enc.outcome; step++) {
      stepHomeRaid(enc, RAID_STEP_MS);
    }
    expect(enc.outcome?.winner).toBe('hero');
    expect(enc.townHall.regenerated).toBe(true);
  });
});
