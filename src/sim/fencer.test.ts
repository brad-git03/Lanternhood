// Fencer: Exposed marks, Masterful Parry, Riposte, Piercing Lunge, En Garde and Thousandfold Thrust.
import { describe, expect, it } from 'vitest';
import { FENCER_SKILL_CLIPS, THOUSANDFOLD_HIT_OFFSETS_MS } from './class/fencer';
import { clipLengthMs } from './clips';
import { SKILL_TUNING } from './combatSkills';
import {
  createClassCombatant, createEncounter, createSkillDemo, SETUPS, stepEncounter,
  type Combatant, type Encounter, type EncounterEvent,
} from './encounter';
import { CRYPT_ROOM } from './room';
import { SKILLS } from './skills';

const room = { ...CRYPT_ROOM, walls: [] };
const run = (e: Encounter, ms: number) => { const end = e.timeMs + ms; while (e.timeMs < end) stepEncounter(e); };
type Hit = Extract<EncounterEvent, { type: 'hit' }>;
const hitsBy = (e: Encounter, attacker: string, skillId?: string) => e.events.filter((x): x is Hit =>
  x.type === 'hit' && x.attacker === attacker && (skillId === undefined ? !x.skillId : x.skillId === skillId));
const fencerLevels = Object.fromEntries(SKILLS.filter((s) => s.troopId === 'fencer').map((s) => [s.id, 1]));

function duel(skills: (string | null)[], foeStats: Partial<Combatant['stats']> = {}) {
  const enc = createEncounter({
    id: 'fencer-duel', label: '', warden: { pos: { gx: -1, gy: 0 }, facing: 'se' },
    waves: [[{ id: 'skeleton', kind: 'skeleton', pos: { gx: 0.4, gy: 0 }, facing: 'nw', stats: { maxHp: 5000, hit: 300, ...foeStats } }]],
  }, { room, skillLevels: fencerLevels, activeParty: ['fencer'], equippedActiveSkills: { fencer: skills } });
  const fencer = enc.actors.find((a) => a.id === 'fencer')!;
  fencer.pos = { gx: -1, gy: 0 };
  fencer.stats.hit = 300;
  return { enc, fencer, foe: enc.actors.find((a) => a.team === 'crypt')! };
}

describe('Fencer', () => {
  it('fights in the QA party setup and wins', () => {
    const enc = createEncounter(SETUPS.find((s) => s.id === 'crypt-party-fencer')!, { room: CRYPT_ROOM, skillLevels: fencerLevels });
    expect(enc.actors.find((a) => a.id === 'fencer')?.fencer).toBe(true);
    run(enc, 60_000);
    expect(enc.winner).toBe('hero');
    expect(hitsBy(enc, 'fencer').length).toBeGreaterThan(0);
  });

  it('Exploit Weakness exposes the target on every 3rd basic in a row, for that Fencer only', () => {
    const { enc, fencer, foe } = duel([null, null, null], { damage: 0 });
    run(enc, 8000);
    const basics = hitsBy(enc, 'fencer');
    const exposed = enc.events.filter((x) => x.type === 'fencer-exposed');
    expect(basics.length).toBeGreaterThanOrEqual(3);
    expect(exposed.length).toBe(Math.floor(basics.length / SKILL_TUNING.fencer.exposed.hitsPerTrigger));
    expect(foe.exposed?.sourceId).toBe(fencer.id);
    expect(foe.exposed!.bonusPct).toBe(SKILL_TUNING.fencer.exposed.bonusPct);
  });

  it('Riposte guards an incoming swing, cuts it, and counters for 2x', () => {
    const { enc, fencer } = duel(['fencer-riposte', null, null], { damage: 20 });
    run(enc, 3000);
    const guard = enc.events.find((x) => x.type === 'fencer-riposte-guard');
    const block = enc.events.find((x) => x.type === 'fencer-riposte-block');
    const counter = hitsBy(enc, 'fencer', 'fencer-riposte');
    expect(guard).toBeDefined();
    expect(block).toBeDefined();
    expect(counter.length).toBe(1);
    const cut = enc.events.find((x): x is Hit => x.type === 'hit' && x.target === fencer.id && x.t === block!.t);
    expect(cut?.blocked).toBeGreaterThan(0);
  });

  it('Riposte refunds half its cooldown when no hit lands', () => {
    const { enc, fencer, foe } = duel(['fencer-riposte', null, null], { damage: 0 });
    const st = fencer.skillStates!.find((s) => s.skillId === 'fencer-riposte')!;
    st.remainingMs = st.cooldownMs;
    fencer.riposte = { attackerId: foe.id, reductionPct: 70, untilMs: enc.timeMs + 10, hitTaken: false };
    run(enc, 50);
    expect(fencer.riposte).toBeUndefined();
    expect(st.remainingMs).toBeLessThanOrEqual(st.cooldownMs / 2);
    expect(enc.events.some((x) => x.type === 'fencer-refund' && x.skillId === 'fencer-riposte')).toBe(true);
  });

  it('Masterful Parry cuts one frontal physical hit every 8 s', () => {
    const { enc, fencer } = duel([null, null, null], { damage: 20 });
    run(enc, 9000);
    const parries = enc.events.filter((x) => x.type === 'fencer-parry');
    expect(parries.length).toBeGreaterThanOrEqual(1);
    for (let i = 1; i < parries.length; i++) expect(parries[i].t - parries[i - 1].t).toBeGreaterThanOrEqual(8000 - 1);
    const parried = enc.events.find((x): x is Hit => x.type === 'hit' && x.target === fencer.id && x.t === parries[0].t);
    expect(parried?.blocked).toBeGreaterThan(0);
  });

  it('Piercing Lunge dashes in from range, hits for 1.5x and exposes the target', () => {
    const { enc, fencer, foe } = duel(['fencer-piercing-lunge', null, null], { damage: 0 });
    foe.pos = { gx: 2.2, gy: 0 };
    foe.stats.moveSpeed = 0;
    const start = { ...fencer.pos };
    run(enc, 1200);
    const lunge = hitsBy(enc, 'fencer', 'fencer-piercing-lunge');
    expect(lunge.length).toBe(1);
    expect(fencer.pos.gx - start.gx).toBeGreaterThan(1);
    expect(foe.exposed?.sourceId).toBe(fencer.id);
  });

  it('En Garde raises attack speed and crit for 8 s', () => {
    const { enc, fencer } = duel(['fencer-en-garde', null, null], { damage: 0 });
    run(enc, 1500);
    expect(fencer.enGarde?.speedPct).toBe(SKILL_TUNING.fencer.enGarde.speedPct);
    expect(fencer.enGarde?.critPct).toBe(SKILL_TUNING.fencer.enGarde.critPct);
    run(enc, SKILL_TUNING.fencer.enGarde.durationMs);
    expect(fencer.enGarde).toBeUndefined();
  });

  it('Thousandfold Thrust lands 8 needles and a 2x finisher while standing still', () => {
    const hero = createClassCombatant({ id: 'fencer', classId: 'fencer', team: 'hero', pos: { gx: -0.7, gy: 0 }, facing: 'se',
      skillLevels: { 'fencer-thousandfold-thrust': 1 } });
    const demo = createSkillDemo('fencer', 'fencer-thousandfold-thrust', room);
    const enc = demo.encounter;
    const fencer = enc.actors[0];
    fencer.stats.hit = 300;
    // High enough that rounding the 0.5× needles cannot skew the 2× finisher ratio.
    fencer.stats.damage = 20;
    expect(hero.skillStates?.some((s) => s.skillId === 'fencer-thousandfold-thrust')).toBe(true);
    const from = { ...fencer.pos };
    demo.play();
    run(enc, clipLengthMs(FENCER_SKILL_CLIPS['thousandfold-thrust']) + 200);
    const hits = hitsBy(enc, 'fencer', 'fencer-thousandfold-thrust');
    expect(hits.length).toBe(THOUSANDFOLD_HIT_OFFSETS_MS.length);
    const needle = hits.slice(0, -1).find((h) => !h.critical)!.damage; // crits from Precision would skew the ratio
    const finisher = hits.at(-1)!.damage;
    expect(finisher).toBeGreaterThanOrEqual(needle * 3);
    expect(fencer.pos).toEqual(from);
    expect(enc.events.some((x) => x.type === 'ultimate-end' && x.skillId === 'fencer-thousandfold-thrust' && !x.cancelled)).toBe(true);
  });

  it('every Fencer skill has a playable preview', () => {
    for (const skill of SKILLS.filter((s) => s.troopId === 'fencer')) {
      const demo = createSkillDemo('fencer', skill.id, room);
      expect(demo.canPlay, skill.id).toBe(true);
      demo.play();
      run(demo.encounter, 2500);
      expect(demo.encounter.events.length, skill.id).toBeGreaterThan(0);
    }
  });
});
