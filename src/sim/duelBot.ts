import { canBasicHitTarget, fieldSkillAvailability } from './encounter';
import { defaultDuelBuild, duelInput, duelSkills, stepDuelMatch, type DuelEntrant, type DuelMatch } from './duel';

export const DUEL_BOT_DIFFICULTIES = {
  easy: { label: 'Easy', reactionMs: 850, skillEveryMs: Infinity },
  hard: { label: 'Hard', reactionMs: 320, skillEveryMs: 3600 },
  insane: { label: 'Insane', reactionMs: 110, skillEveryMs: 850 },
} as const;
export type DuelBotDifficulty = keyof typeof DUEL_BOT_DIFFICULTIES;

export function duelBotEntrant(difficulty: DuelBotDifficulty): DuelEntrant {
  const build = defaultDuelBuild('warden');
  if (difficulty === 'insane') {
    const guard = duelSkills(build.classId).find(({ id }) => id === 'warden-lantern-guard');
    if (guard) build.skills[2] = guard.id;
  }
  return { name: `Warden Bot · ${DUEL_BOT_DIFFICULTIES[difficulty].label}`, build };
}

export function createDuelBot(difficulty: DuelBotDifficulty) {
  const profile = DUEL_BOT_DIFFICULTIES[difficulty];
  let round: DuelMatch['round'] | undefined;
  let thinkAt = 0;
  let skillAt = 0;

  return (match: DuelMatch) => {
    if (match.round !== round) {
      round = match.round;
      thinkAt = profile.reactionMs;
      skillAt = profile.skillEveryMs;
    }
    const { encounter, fighters, controls } = round;
    const now = encounter.timeMs;
    if (!match.result && match.countdownMs === 0 && now >= thinkAt) {
      thinkAt = now + profile.reactionMs;
      const [player, bot] = fighters.map(({ actor }) => actor);
      const control = controls.get(bot.id)!;
      if (!bot.attack && !control.reservedSkill && !encounter.queuedSkills.some(({ actorId }) => actorId === bot.id)) {
        if (canBasicHitTarget(encounter, bot, player)) {
          control.moveRoute = undefined;
          const skills = match.entrants[1].build.skills;
          const guard = skills.indexOf('warden-lantern-guard');
          const slot = guard >= 0 && (player.attack || bot.hp <= bot.stats.maxHp * .6)
            && fieldSkillAvailability(encounter, bot, skills[guard]) === ''
            ? guard : skills.findIndex((id, index) => index !== guard && fieldSkillAvailability(encounter, bot, id) === '');
          if (now >= skillAt && slot >= 0) {
            duelInput(match, 1, { type: 'skill', slot });
            skillAt = now + profile.skillEveryMs;
          } else {
            duelInput(match, 1, { type: 'attack' });
          }
        } else {
          duelInput(match, 1, { type: 'walk', point: player.pos });
        }
      }
    }
    stepDuelMatch(match);
  };
}
