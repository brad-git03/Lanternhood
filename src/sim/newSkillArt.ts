import art0 from '../../assets/characters/reaper/modular/skills/death-wish/effects.json';
import art1 from '../../assets/characters/ninja/modular/skills/ninpou-flame/effects.json';
import art2 from '../../assets/characters/gunner/modular/skills/gunners-determination/effects.json';
import art3 from '../../assets/characters/dragoon/modular/skills/dragons-blood/effects.json';
import art4 from '../../assets/characters/bard/modular/skills/lullaby/effects.json';
import art5 from '../../assets/characters/priest/modular/skills/silenctum/effects.json';
import art6 from '../../assets/characters/aegis-sage/modular/skills/elemental-fields/effects.json';
import art7 from '../../assets/characters/archer/skills/double-strafing/effects.json';
import art8 from '../../assets/characters/wizard/modular/skills/jupitel-blast/effects.json';
import art9 from '../../assets/characters/brawler/modular/skills/grand-slam/effects.json';
import art10 from '../../assets/characters/alchemist/modular/skills/potion-pitcher/effects.json';
import art11 from '../../assets/characters/fencer/modular/skills/disarming-thrust/effects.json';
import art12 from '../../assets/characters/druid/modular/skills/guardian-of-thorns/effects.json';
import art13 from '../../assets/characters/necromancer/modular/skills/grave-eruption/effects.json';
import art14 from '../../assets/characters/cryomancer/modular/skills/frostbite-chain/effects.json';

export interface TimedSkillArt {
  file: string;
  frameSize: { width: number; height: number };
  frameCount: number;
  pivot: { x: number; y: number };
  rows: readonly string[];
  durationMs: readonly number[];
  cueFrames: Readonly<Record<string, number>>;
  layer: string;
  playback?: string;
  activeMs?: number;
}

export const newSkillManifests = {
  'death-wish': art0,
  'ninpou-flame': art1,
  'determination': art2,
  'dragons-blood': art3,
  'lullaby': art4,
  'silenctum': art5,
  'fields': art6,
  'double-strafing': art7,
  'jupitel-blast': art8,
  'grand-slam': art9,
  'potion-pitcher': art10,
  'disarming-thrust': art11,
  'guardian-of-thorns': art12,
  'grave-eruption': art13,
  'frostbite-chain': art14,
} as const;

export const newSkillArt: Readonly<Record<string, TimedSkillArt>> = Object.fromEntries(
  Object.entries(newSkillManifests).flatMap(([pack, manifest]) =>
    Object.entries(manifest.effects).map(([name, art]) => [pack + '/' + name, art])),
);

export function artDuration(key: string): number {
  return newSkillArt[key].durationMs.reduce((total, ms) => total + ms, 0);
}

export function artCue(key: string, cue: string): number {
  const art = newSkillArt[key];
  return art.durationMs.slice(0, art.cueFrames[cue]).reduce((total, ms) => total + ms, 0);
}
