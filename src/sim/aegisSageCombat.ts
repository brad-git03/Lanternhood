import { ABSOLUTE_ZERO } from './absoluteZero';
import type { Direction } from './clips';
import type { Combatant } from './encounter';
import type { GridPoint } from './iso';
import { skillStatusEffect } from './statusEffects';
import type { UltimateProcs } from './ultimateCombat';

export const SAGE = {
  dart: 'aegis-sage-gold-dart',
  downpour: 'aegis-sage-arcane-downpour',
  imprisonment: 'aegis-sage-runic-imprisonment',
  enlightenment: 'aegis-sage-arcane-enlightenment',
  ward: 'aegis-sage-aegis-ward',
  wisdom: 'aegis-sage-arcane-wisdom',
  resistance: 'aegis-sage-mystic-resistance',
  recovery: 'aegis-sage-aether-recovery',
  barrier: 'aegis-sage-arcane-barrier',
} as const;

export const AREA_SKILLS: ReadonlySet<string> = new Set([
  ABSOLUTE_ZERO.id, 'serpent-fire', 'serpent-ice', 'solar-rupture', 'glacial-shatter', 'glacial-quake',
  'sporefall-bloom', 'void-singularity', 'void-singularity-tick', 'raid-slam',
  'wizard-storm-rain', 'wizard-meteor-storm', 'wizard-frost-nova', 'wizard-thunderstorm', 'samurai-thousand-petal-tempest',
  'merchant-runaway-fortune', 'rogue-thousand-cuts', 'ninja-phantom-clone-ambush', 'ninja-shuriken-sparks', 'gunner-death-carousel',
  'samurai-youmuus-strike',  'ninja-ninpou-flame', 'aegis-sage-volcano', 'aegis-sage-deluge', 'aegis-sage-gale',
  'brawler-grand-slam', 'necromancer-grave-eruption', 'cryomancer-frostbite-chain',
  'brawler-spinning-kick', 'aegis-sage-arcane-downpour', 'alchemist-catalytic-reaction', 'alchemist-catastrophic-reaction',
  'reaper-last-reaping', 'brawler-heaven-shattering-fist', 'archer-gale-prism-barrage', 'fencer-starpoint-constellation',
  'dragoon-twin-breath-cataclysm', 'priest-seraphim-sanctuary', 'druid-briar-thorn-maelstrom',
  'crusader-grand-cross-cathedral', 'aegis-sage-runic-convergence',
  'necromancer-eternal-damnation', 'cryomancer-glacial-cataclysm',
]);

export interface SageCast {
  source: Combatant;
  id: typeof SAGE.downpour | typeof SAGE.imprisonment;
  target: Combatant;
  center: GridPoint;
  releasedAt: number;
  attackId: number;
  damage: number;
  nextCue: number;
  procs: UltimateProcs & { restored?: boolean };
}

export interface ArcaneBarrier {
  source: string;
  center: GridPoint;
  facing: Direction;
  startedAt: number;
  protectsAt: number;
  endsAt: number;
  bossReduction: number;
}

export function sagePower(actor: Combatant, id: string): number {
  const status = skillStatusEffect(id);
  return Math.min(status.modifiers.maxPct ?? status.modifiers.maxMatkPct ?? Infinity,
    status.value * (actor.skillPower[id] ?? 0));
}
