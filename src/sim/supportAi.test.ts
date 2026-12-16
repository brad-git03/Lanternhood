import { describe, expect, it } from 'vitest';
import { SAGE } from './aegisSageCombat';
import {
  createClassCombatant,
  createEncounter,
  queueManualSkill,
  SETUPS,
  STEP_MS,
  stepEncounter,
  type Combatant,
  type Encounter,
  type EncounterEvent,
} from './encounter';
import { cellCenter, CRYPT_ROOM, type RoomDef } from './room';

const OPEN_ROOM: RoomDef = {
  ...CRYPT_ROOM,
  bounds: { minGx: -20, maxGx: 20, minGy: -10, maxGy: 10 },
  walls: [],
};

type Ev<T extends EncounterEvent['type']> = Extract<EncounterEvent, { type: T }>;
const ofType = <T extends EncounterEvent['type']>(enc: Encounter, type: T) =>
  enc.events.filter((e): e is Ev<T> => e.type === type);

function runUntil(enc: Encounter, pred: (e: Encounter) => boolean, limitMs = 8000): void {
  while (!pred(enc) && enc.timeMs < limitMs) stepEncounter(enc);
}

function makeRoomEncounter(
  party: ('warden' | 'wizard' | 'priest' | 'bard' | 'alchemist' | 'aegis-sage' | 'druid')[],
  enemies: { id: string; gx: number; gy: number; maxHp?: number; damage?: number; moveSpeed?: number; aggroRange?: number }[],
  opts: { skillMode?: 'auto' | 'manual'; equippedActiveSkills?: Record<string, string[]>; fieldMode?: boolean } = {},
): Encounter {
  const base = SETUPS.find((s) => s.id === 'crypt-party')!;
  const enc = createEncounter(
    {
      ...base,
      waves: enemies.length
        ? [
          enemies.map((e) => ({
            id: e.id,
            kind: 'skeleton' as const,
            pos: cellCenter(e.gx, e.gy),
            facing: 'sw' as const,
            stats: {
              maxHp: e.maxHp ?? 400,
              damage: e.damage ?? 0,
              moveSpeed: e.moveSpeed ?? 0,
              aggroRange: e.aggroRange ?? 99,
              element: 'neutral' as const,
            },
          })),
        ]
        : [],
    },
    {
      seed: 7,
      room: OPEN_ROOM,
      activeParty: party,
      skillMode: opts.skillMode ?? 'auto',
      equippedActiveSkills: opts.equippedActiveSkills,
    },
  );
  if (opts.fieldMode) {
    enc.fieldTargets = new Map();
  }
  return enc;
}

const byId = (enc: Encounter, id: string): Combatant => enc.actors.find((a) => a.id === id)!;

describe('Support-first AI prioritization and anti-separation', () => {
  it('Priest walks toward an out-of-range injured ally to cast Mend instead of attacking a nearby enemy', () => {
    const enc = makeRoomEncounter(['warden', 'priest'], [{ id: 'foe', gx: 2, gy: 0 }]);
    const warden = byId(enc, 'warden');
    const priest = byId(enc, 'priest');
    warden.pos = cellCenter(-12, 0);
    warden.stats.moveSpeed = 0;
    warden.stats.aggroRange = 0;
    warden.hp = Math.floor(warden.stats.maxHp * 0.55);
    priest.pos = cellCenter(0, 0);
    priest.mp = 100;

    // Foe is right in Priest's basic attack range (2 tiles), while Warden is 12 tiles away (> Mend range 9).
    runUntil(enc, (e) => ofType(e, 'skill-cast').some((c) => c.actor === 'priest' && c.skillId === 'priest-mend'), 5000);

    const casts = ofType(enc, 'skill-cast').filter((c) => c.actor === 'priest');
    expect(casts[0]).toMatchObject({ skillId: 'priest-mend', target: 'warden' });
    // Priest moved west toward Warden instead of attacking the nearby foe first.
    expect(priest.pos.gx).toBeLessThan(-1);
    const priestHitsBeforeMend = ofType(enc, 'hit').filter((h) => h.attacker === 'priest' && h.t <= casts[0].t);
    expect(priestHitsBeforeMend).toHaveLength(0);
  });

  it('Priest heals an injured ally between fights (out of combat on field maps) by walking into range', () => {
    const enc = makeRoomEncounter(['warden', 'priest'], [], { fieldMode: true });
    const warden = byId(enc, 'warden');
    const priest = byId(enc, 'priest');
    warden.pos = cellCenter(-11, 0);
    warden.stats.moveSpeed = 0;
    warden.hp = Math.floor(warden.stats.maxHp * 0.45);
    priest.pos = cellCenter(0, 0);
    priest.mp = 100;

    runUntil(enc, (e) => ofType(e, 'heal').some((h) => h.source === 'priest' && h.target === 'warden'), 6000);
    expect(ofType(enc, 'heal').some((h) => h.source === 'priest' && h.target === 'warden' && h.skillId === 'priest-mend')).toBe(true);
  });

  it('Bard casts Battle Song immediately when an ally is in combat even before Bard is in enemy range, and holds buffs out of combat', () => {
    // Out of combat on a field map: Bard does not waste Battle Song.
    const idleEnc = makeRoomEncounter(['warden', 'bard'], [], { fieldMode: true });
    byId(idleEnc, 'bard').mp = 100;
    runUntil(idleEnc, (e) => e.timeMs >= 1000);
    expect(ofType(idleEnc, 'skill-cast').filter((c) => c.actor === 'bard')).toHaveLength(0);

    // In combat: enemy is 12 tiles away (far outside Bard's range 3), yet Bard buffs immediately.
    const enc = makeRoomEncounter(['warden', 'bard'], [{ id: 'foe', gx: 12, gy: 0 }]);
    const bard = byId(enc, 'bard');
    bard.pos = cellCenter(0, 0);
    bard.mp = 100;
    runUntil(enc, (e) => ofType(e, 'skill-cast').some((c) => c.actor === 'bard'), 500);
    const firstCast = ofType(enc, 'skill-cast').find((c) => c.actor === 'bard');
    expect(firstCast?.skillId).toBe('bard-battle-song');
    expect(firstCast!.t).toBeLessThanOrEqual(100);
  });

  it('Druid walks toward an out-of-range injured ally to heal instead of attacking a closer enemy', () => {
    const enc = makeRoomEncounter(
      ['warden', 'druid'],
      [{ id: 'foe', gx: 3, gy: 0 }],
      { equippedActiveSkills: { druid: ['druid-rejuvenation', 'druid-barkskin', 'druid-entangling-roots'] } },
    );
    const warden = byId(enc, 'warden');
    const druid = byId(enc, 'druid');
    warden.pos = cellCenter(-8, 0);
    warden.stats.moveSpeed = 0;
    warden.stats.aggroRange = 0;
    warden.hp = Math.floor(warden.stats.maxHp * 0.5);
    druid.pos = cellCenter(0, 0);
    druid.mp = 100;

    runUntil(enc, (e) => ofType(e, 'skill-cast').some((c) => c.actor === 'druid' && c.skillId === 'druid-rejuvenation'), 5000);
    const first = ofType(enc, 'skill-cast').find((c) => c.actor === 'druid');
    expect(first).toMatchObject({ skillId: 'druid-rejuvenation', target: 'warden' });
    expect(druid.pos.gx).toBeLessThan(-2);
  });

  it('Alchemist prioritizes Tonic Toss over Experimental Elixir and offensive skills when an ally is low HP', () => {
    const enc = makeRoomEncounter(
      ['warden', 'alchemist'],
      [{ id: 'foe', gx: 2, gy: 0 }],
      { equippedActiveSkills: { alchemist: ['alchemist-experimental-elixir', 'alchemist-tonic-toss', 'alchemist-volatile-flask'] } },
    );
    const warden = byId(enc, 'warden');
    const alch = byId(enc, 'alchemist');
    warden.pos = cellCenter(-11, 0);
    warden.stats.moveSpeed = 0;
    warden.stats.aggroRange = 0;
    warden.hp = Math.floor(warden.stats.maxHp * 0.4);
    alch.pos = cellCenter(0, 0);
    alch.mp = 100;

    runUntil(enc, (e) => ofType(e, 'skill-cast').some((c) => c.actor === 'alchemist'), 5000);
    const first = ofType(enc, 'skill-cast').find((c) => c.actor === 'alchemist');
    expect(first).toMatchObject({ skillId: 'alchemist-tonic-toss', target: 'warden' });
    expect(alch.pos.gx).toBeLessThan(-1);
  });

  it('Aegis Sage prioritizes Aegis Ward over Enlightenment and shields a low-HP ranged ally by moving into range', () => {
    const enc = makeRoomEncounter(
      ['wizard', 'aegis-sage'],
      [{ id: 'foe', gx: 3, gy: 0 }],
      { equippedActiveSkills: { 'aegis-sage': [SAGE.enlightenment, SAGE.ward, SAGE.imprisonment] } },
    );
    const wizard = byId(enc, 'wizard');
    const sage = byId(enc, 'aegis-sage');
    wizard.pos = cellCenter(-7, 0);
    wizard.stats.moveSpeed = 0;
    wizard.stats.aggroRange = 0;
    wizard.hp = Math.floor(wizard.stats.maxHp * 0.5);
    sage.pos = cellCenter(0, 0);
    sage.mp = 100;

    runUntil(enc, (e) => ofType(e, 'skill-cast').some((c) => c.actor === 'aegis-sage'), 5000);
    const first = ofType(enc, 'skill-cast').find((c) => c.actor === 'aegis-sage');
    expect(first).toMatchObject({ skillId: SAGE.ward, target: 'wizard' });
    expect(sage.pos.gx).toBeLessThan(-2);
  });

  it('tethers support near an injured ally when skills are on cooldown instead of chasing a distant enemy, and falls back to normal combat when solo', () => {
    const enc = makeRoomEncounter(['warden', 'priest'], [{ id: 'foe', gx: 12, gy: 0 }]);
    const warden = byId(enc, 'warden');
    const priest = byId(enc, 'priest');
    warden.pos = cellCenter(-4, 0);
    warden.stats.moveSpeed = 0;
    warden.stats.aggroRange = 0;
    warden.hp = Math.floor(warden.stats.maxHp * 0.7); // < 80% injured tether, >= 60% so Mend doesn't trigger
    priest.pos = cellCenter(0, 0);
    // Put all Priest active skills on cooldown so only tethering/movement is tested.
    for (const s of priest.skillStates ?? []) s.remainingMs = 30_000;

    runUntil(enc, (e) => e.timeMs >= 2000);
    // Priest must stay within tether radius (5 tiles) of injured Warden instead of chasing foe at gx=12.
    expect(Math.hypot(priest.pos.gx - warden.pos.gx, priest.pos.gy - warden.pos.gy)).toBeLessThanOrEqual(5.05);
    expect(priest.pos.gx).toBeLessThanOrEqual(warden.pos.gx + 5.05);

    // Once Warden is gone (solo Priest), Priest falls back to normal ranged combat and advances toward foe.
    warden.hp = 0;
    warden.state = 'dead';
    const gxBefore = priest.pos.gx;
    runUntil(enc, (e) => e.timeMs >= 4000);
    expect(priest.pos.gx).toBeGreaterThan(gxBefore + 1.5);
  });

  it('in manual skill mode, still tethers near an injured ally and walks into range to cast a queued heal', () => {
    const enc = makeRoomEncounter(['warden', 'priest'], [{ id: 'foe', gx: 10, gy: 0 }], { skillMode: 'manual' });
    const warden = byId(enc, 'warden');
    const priest = byId(enc, 'priest');
    warden.pos = cellCenter(-12, 0);
    warden.stats.moveSpeed = 0;
    warden.stats.aggroRange = 0;
    warden.hp = Math.floor(warden.stats.maxHp * 0.55);
    priest.pos = cellCenter(0, 0);
    priest.mp = 100;

    // Without queuing, Priest does not auto-cast Mend, yet still moves toward the injured Warden (tether).
    runUntil(enc, (e) => e.timeMs >= 1000);
    expect(ofType(enc, 'skill-cast').filter((c) => c.actor === 'priest')).toHaveLength(0);
    expect(priest.pos.gx).toBeLessThan(-0.5);

    // Queue Mend manually: Priest finishes closing into range and casts Mend.
    expect(queueManualSkill(enc, 'priest', 'priest-mend')).toBe(true);
    runUntil(enc, (e) => ofType(e, 'skill-cast').some((c) => c.actor === 'priest' && c.skillId === 'priest-mend'), 5000);
    expect(ofType(enc, 'skill-cast')).toContainEqual(expect.objectContaining({ actor: 'priest', skillId: 'priest-mend', target: 'warden' }));
  });

  it('works symmetrically for enemy-team supports in Arena / Guild War style fights', () => {
    const enc = makeRoomEncounter(['warden'], []);
    const hero = byId(enc, 'warden');
    hero.pos = cellCenter(6, 0);
    hero.stats.moveSpeed = 0;
    hero.stats.aggroRange = 0;

    const enemyTank = createClassCombatant({
      id: 'enemy-warden', classId: 'warden', team: 'crypt', pos: cellCenter(-10, 0), facing: 'se',
      stats: { moveSpeed: 0, aggroRange: 0, maxHp: 100 },
    });
    enemyTank.hp = 55;
    const enemyPriest = createClassCombatant({
      id: 'enemy-priest', classId: 'priest', team: 'crypt', pos: cellCenter(0, 0), facing: 'se',
      stats: { aggroRange: 99, maxMp: 100 },
    });
    enemyPriest.mp = 100;
    enc.actors.push(enemyTank, enemyPriest);
    enc.arenaDuel = true;

    for (let i = 0; i < 240 && !ofType(enc, 'skill-cast').some((c) => c.actor === 'enemy-priest' && c.skillId === 'priest-mend'); i++) {
      stepEncounter(enc, STEP_MS);
    }
    expect(ofType(enc, 'skill-cast')).toContainEqual(
      expect.objectContaining({ actor: 'enemy-priest', skillId: 'priest-mend', target: 'enemy-warden' }),
    );
  });
});
