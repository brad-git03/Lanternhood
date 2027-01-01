import { describe, expect, it } from 'vitest';
import { createDuelMatch, defaultDuelBuild, validateDuelBuild, type DuelEntrant } from './duel';
import { createDuelBot, DUEL_BOT_DIFFICULTIES, duelBotEntrant, type DuelBotDifficulty } from './duelBot';

function practice(difficulty: DuelBotDifficulty) {
  const entrants: [DuelEntrant, DuelEntrant] = [
    { name: 'Player', build: defaultDuelBuild('warden') }, duelBotEntrant(difficulty),
  ];
  const match = createDuelMatch({ visibility: 'private', theme: 'fields', target: 5, seconds: 150 }, entrants, 7);
  const tick = createDuelBot(difficulty);
  return { match, tick };
}

describe('duel practice bot', () => {
  it('uses valid loadouts and walks into basic attack range without controlling the player', () => {
    for (const difficulty of Object.keys(DUEL_BOT_DIFFICULTIES) as DuelBotDifficulty[]) {
      const { match, tick } = practice(difficulty);
      expect(() => validateDuelBuild(match.entrants[1].build)).not.toThrow();
      const [player, bot] = match.round.fighters.map(({ actor }) => actor);
      const spawn = player.pos;
      let struck = false;
      for (let n = 0; n < 900 && !struck; n++) {
        tick(match);
        struck = match.round.encounter.events.some((event) => event.type === 'hit' && event.attacker === bot.id);
      }
      expect(struck, difficulty).toBe(true);
      expect(player.pos).toEqual(spawn);
      expect(player.attack).toBeFalsy();
    }
  });

  it('reacts faster on higher difficulties and uses equipped skills on Hard and Insane', () => {
    const attacks = Object.fromEntries((Object.keys(DUEL_BOT_DIFFICULTIES) as DuelBotDifficulty[]).map((difficulty) => {
      const { match, tick } = practice(difficulty);
      const [player, bot] = match.round.fighters.map(({ actor }) => actor);
      player.pos = { gx: 14.5, gy: 15.5 };
      bot.pos = { gx: 15.2, gy: 15.5 };
      let firstAttack = Infinity;
      let cast = false;
      for (let n = 0; n < 420; n++) {
        tick(match);
        if (bot.attack) firstAttack = Math.min(firstAttack, match.round.encounter.timeMs);
        cast ||= match.round.encounter.events.splice(0).some((event) => event.type === 'skill-cast' && event.actor === bot.id);
      }
      expect(cast, difficulty).toBe(difficulty !== 'easy');
      return [difficulty, firstAttack];
    }));
    expect(attacks.insane).toBeLessThan(attacks.hard);
    expect(attacks.hard).toBeLessThan(attacks.easy);
  });
});
