import { fieldPreferences } from './fieldControls';
import { configureFieldControls, fieldParty, selectFieldLeader } from './partySession';
import { describe, expect, it } from 'vitest';
import { canAttack, fieldTargetsForLeader, STEP_MS } from './encounter';
import {
  createGuildWar,
  GUILD_WAR_CONSTANTS,
  issueGuildWarMove,
  startGuildWarFight,
  stepGuildWar,
} from './guildWar';
import { createProgression, getTroopProgress } from './progression';
import { SKILL_BY_ID } from './skills';

describe('guildWar simulation', () => {
  it('initializes with 1000 Guild HP each, 180s timer, neutral crystal, and rival class squad', () => {
    const prog = createProgression();
    const war = createGuildWar(1, prog, { seed: 42 });
    expect(war.phase).toBe('prep');
    expect(war.playerGuildHp).toBe(1000);
    expect(war.enemyGuildHp).toBe(1000);
    expect(war.remainingMs).toBe(180_000);
    expect(war.crystal.owner).toBe('neutral');
    expect(war.encounter.actors.some((a) => a.id === 'crystal-seal')).toBe(true);
    const heroes = war.encounter.actors.filter((a) => a.team === 'hero' && a.id !== 'crystal-seal');
    const enemies = war.encounter.actors.filter((a) => a.team === 'crypt' && a.id !== 'crystal-seal');
    expect(enemies.length).toBe(heroes.length);
  });

  it('auto-marches idle heroes toward the crystal and obeys manual move orders', () => {
    const prog = createProgression();
    const war = createGuildWar(1, prog, { seed: 42 });
    startGuildWarFight(war);

    const leader = war.encounter.actors.find((a) => a.team === 'hero')!;
    const startGx = leader.pos.gx;
    for (let i = 0; i < 30; i++) stepGuildWar(war, STEP_MS);
    expect(leader.pos.gx).toBeGreaterThan(startGx);

    expect(issueGuildWarMove(war, { gx: 8, gy: 4 })).toBe(true);
    expect(war.playerMoveOrder).toEqual({ gx: 8, gy: 4 });
  });

  it('flips crystal ownership when seal breaks and drains opponent Guild HP', () => {
    const prog = createProgression();
    const war = createGuildWar(1, prog, { seed: 42 });
    startGuildWarFight(war);

    const seal = war.encounter.actors.find((a) => a.id === 'crystal-seal')!;
    seal.hp = 0;
    seal.state = 'dead';
    stepGuildWar(war, 1000);

    expect(war.crystal.owner).toBe('player');
    expect(seal.team).toBe('hero');
    expect(seal.state).toBe('idle');
    expect(war.enemyGuildHp).toBe(1000 - GUILD_WAR_CONSTANTS.guildHpDrainPerSec);
  });

  it('respawns fallen troops at base after 6s with full HP', () => {
    const prog = createProgression();
    const war = createGuildWar(1, prog, { seed: 42 });
    startGuildWarFight(war);

    const hero = war.encounter.actors.find((a) => a.team === 'hero')!;
    hero.pos = { gx: 19, gy: 13 };
    hero.hp = 0;
    hero.state = 'dead';

    for (let i = 0; i < 6; i++) stepGuildWar(war, 1000);
    expect(hero.state).not.toBe('dead');
    expect(hero.hp).toBe(hero.stats.maxHp);
    expect(hero.pos.gx).toBeLessThan(8);
  });

  it('ends in victory when enemy Guild HP reaches 0 or timer expires with higher player Guild HP', () => {
    const prog = createProgression();
    const war = createGuildWar(1, prog, { seed: 42 });
    startGuildWarFight(war);
    war.enemyGuildHp = 5;
    war.crystal.owner = 'player';
    stepGuildWar(war, 1000);
    expect(war.phase).toBe('victory');
    expect(war.winner).toBe('player');

    const war2 = createGuildWar(1, prog, { seed: 43 });
    startGuildWarFight(war2);
    war2.remainingMs = 500;
    war2.playerGuildHp = 700;
    war2.enemyGuildHp = 600;
    stepGuildWar(war2, 1000);
    expect(war2.phase).toBe('victory');
    expect(war2.winner).toBe('player');
  });

  it('enemy AI focuses and claims the crystal when no hero is in range', () => {
    const prog = createProgression();
    const war = createGuildWar(1, prog, { seed: 44 });
    startGuildWarFight(war);

    // Move heroes far away at base and clear manual order
    for (const h of war.encounter.actors) {
      if (h.team === 'hero') h.state = 'gone';
    }
    // Position an enemy right at the crystal and step until claimed
    const enemy = war.encounter.actors.find((a) => a.team === 'crypt' && a.id !== 'crystal-seal')!;
    enemy.pos = { gx: war.crystal.pos.gx + 1, gy: war.crystal.pos.gy };
    for (let i = 0; i < 1800 && war.crystal.owner === 'neutral'; i++) {
      stepGuildWar(war, STEP_MS);
    }
    expect(war.crystal.owner).toBe('enemy');
  });

  it('enemy troops break a neutral seal with real attacks, and owners never hit their own seal', () => {
    const war = createGuildWar(1, createProgression(), { seed: 44 });
    startGuildWarFight(war);
    for (const h of war.encounter.actors) {
      if (h.team === 'hero' && h.id !== 'crystal-seal') h.state = 'gone';
    }
    const seal = war.encounter.actors.find((a) => a.id === 'crystal-seal')!;
    const enemy = war.encounter.actors.find((a) => a.team === 'crypt' && a.id !== 'crystal-seal')!;
    enemy.pos = { gx: war.crystal.pos.gx + 1, gy: war.crystal.pos.gy };
    for (let i = 0; i < 60 * 60 && war.crystal.owner === 'neutral'; i++) stepGuildWar(war, STEP_MS);
    expect(war.crystal.owner).toBe('enemy');
    expect(seal.sealOwner).toBe('crypt');
    const sealHits = war.encounter.events.filter((e) => e.type === 'hit' && e.target === 'crystal-seal');
    expect(sealHits.length).toBeGreaterThan(0);
    expect(sealHits.every((e) => e.type === 'hit' && e.attacker.startsWith('enemy-'))).toBe(true);

    // The enemy now owns it: its troops stop attacking it and it stays at full HP.
    expect(canAttack(enemy, seal)).toBe(false);
    const before = war.encounter.events.length;
    for (let i = 0; i < 60 * 5; i++) stepGuildWar(war, STEP_MS);
    expect(war.encounter.events.slice(before).some((e) => e.type === 'hit' && e.target === 'crystal-seal')).toBe(false);
    expect(seal.hp).toBe(seal.stats.maxHp);
  });

  it('hands the seal to the team whose hit breaks it', () => {
    const war = createGuildWar(1, createProgression(), { seed: 42 });
    startGuildWarFight(war);
    const seal = war.encounter.actors.find((a) => a.id === 'crystal-seal')!;
    seal.sealLastHitBy = 'crypt';
    seal.hp = 0;
    seal.state = 'dead';
    stepGuildWar(war, STEP_MS);
    expect(war.crystal.owner).toBe('enemy');
    expect(seal.team).toBe('crypt');
    const hero = war.encounter.actors.find((a) => a.team === 'hero' && a.id !== 'crystal-seal')!;
    expect(canAttack(hero, seal)).toBe(true);
  });

  it('gives rival troops a mana pool and holds their skills when mana runs out', () => {
    const war = createGuildWar(3, createProgression(), { seed: 9 });
    const enemies = war.encounter.actors.filter((a) => a.team === 'crypt' && a.id !== 'crystal-seal');
    for (const e of enemies) {
      expect(e.stats.maxMp).toBeGreaterThan(0);
      expect(e.mp).toBe(e.stats.maxMp);
    }
    startGuildWarFight(war);
    const rivalIds = new Set(enemies.map((e) => e.id));
    const paid = (from: number) => war.encounter.events.slice(from).filter((e) => e.type === 'skill-cast'
      && rivalIds.has(e.actor) && (SKILL_BY_ID[e.skillId]?.manaCost ?? 0) > 0);
    // Disable passive refills to isolate the mana requirement from the encounter clock.
    for (const e of enemies) e.stats.mpRegenPerSec = 0;
    for (let i = 0; i < 60 * 40; i++) {
      for (const e of enemies) e.mp = 0;
      stepGuildWar(war, STEP_MS);
    }
    expect(paid(0)).toHaveLength(0);
    // Refilled: they cast again and pay for it.
    const mark = war.encounter.events.length;
    for (const e of enemies) e.mp = e.stats.maxMp!;
    for (let i = 0; i < 60 * 40 && paid(mark).length === 0; i++) stepGuildWar(war, STEP_MS);
    const cast = paid(mark)[0];
    expect(cast).toBeDefined();
  }, 20_000);

  it('lets player troops use only the active skills set in their hotkeys (passives stay automatic)', () => {
    const prog = createProgression();
    prog.activeParty = ['warden', 'wizard', 'priest', 'rogue', 'gunner'];
    for (const skill of Object.values(SKILL_BY_ID)) prog.skillLevels[skill.id] = 3;
    const hotkey: Record<string, string> = {
      warden: 'warden-moon-slice', wizard: 'wizard-firebolt', priest: 'priest-mend',
      rogue: 'rogue-backstab', gunner: 'gunner-bullet-rain',
    };
    prog.troopProgress = { ...prog.troopProgress };
    for (const id of prog.activeParty) {
      prog.troopProgress[id] = { ...getTroopProgress(prog, id), activeSkillSlots: [hotkey[id], null, null] };
    }
    const war = createGuildWar(1, prog, { seed: 7 });
    startGuildWarFight(war);
    for (let i = 0; i < 60 * 120; i++) stepGuildWar(war);
    const heroes = new Set(prog.activeParty);
    const used = new Set<string>();
    for (const ev of war.encounter.events) {
      const who = ev.type === 'skill-cast' ? ev.actor : ev.type === 'hit' ? ev.attacker : undefined;
      const sid = ev.type === 'skill-cast' || ev.type === 'hit' ? ev.skillId : undefined;
      if (who && sid && heroes.has(who) && SKILL_BY_ID[sid]?.kind === 'active') {
        expect(sid).toBe(hotkey[who]);
        used.add(sid);
      }
    }
    expect(used.size).toBeGreaterThan(0);
  }, 20_000);
});

it('respects manual control and excludes the captured seal from the party', () => {
  const war = createGuildWar(1, createProgression(), { seed: 42 });
  startGuildWarFight(war);
  configureFieldControls(war, fieldPreferences('manual'));
  const leader = fieldParty(war)[0];
  const start = { ...leader.pos };
  for (let i = 0; i < 10; i++) stepGuildWar(war);
  expect(leader.pos).toEqual(start);
  const seal = war.encounter.actors.find(a => a.id === 'crystal-seal')!;
  expect(fieldTargetsForLeader(war.encounter, leader, 'wizard-firebolt')).toContain(seal);
  seal.hp = 0;
  seal.sealLastHitBy = 'hero';
  stepGuildWar(war);
  expect(war.crystal.owner).toBe('player');
  expect(fieldParty(war)).not.toContain(seal);
  expect(selectFieldLeader(war, seal.id)).toBe(false);
  expect(fieldTargetsForLeader(war.encounter, leader, 'wizard-firebolt')).not.toContain(seal);
  configureFieldControls(war, {
    ...fieldPreferences('hybrid'),
    overrides: { hybrid: { [leader.id]: { movement: true } } },
  });
  for (let i = 0; i < 10; i++) stepGuildWar(war);
  expect(leader.pos).not.toEqual(start);
});
