// Ultimate effect strips by skill: the generated PIXELFX manifest plus ultimates that ship their own
// authored manifest (Fencer's Thousandfold Thrust, whose kit strips live with the Fencer's skills).
import manifest from '../../assets/fx/ultimates/effects.json';
import bardUltimate from '../../assets/fx/ultimates/bard-grand-symphony/effects.json';
import fencerUltimate from '../../assets/fx/ultimates/fencer-thousandfold-thrust/effects.json';
import fencerKit from '../../assets/characters/fencer/modular/skills/skill-effects.json';
import type { Direction } from '../sim/clips';

export interface UltimateStrip {
  /** Path relative to assets/fx/ultimates/ (may climb out to a kit's own folder). */
  file: string;
  frameSize: { width: number; height: number };
  pivot: { x: number; y: number };
  frames: number;
  directionOrder?: Direction[];
  durationMs: number[];
  playback: string;
  layer: string;
  anchor: string;
}

interface AuthoredStrip {
  file: string;
  frameSize: { width: number; height: number };
  origin: { x: number; y: number };
  frames: number;
  directionOrder?: string[];
  durationMs: number[];
  playback: string;
  layer?: string;
  attachTo: string;
}

const authored = (file: string, strip: AuthoredStrip, layer = 'above'): UltimateStrip => ({
  file,
  frameSize: strip.frameSize,
  pivot: strip.origin,
  frames: strip.frames,
  ...(strip.directionOrder ? { directionOrder: strip.directionOrder as Direction[] } : {}),
  durationMs: strip.durationMs,
  playback: strip.playback,
  layer: strip.layer ?? layer,
  anchor: strip.attachTo,
});

/** Kit strips the Thousandfold Thrust timeline plays alongside its field art. */
const FENCER_KIT_ULTIMATE_STRIPS = ['charge-tip', 'initiation-ring', 'needle-thrust', 'finishing-thrust', 'final-starburst', 'recovery-wisps'] as const;
const kitEffects = fencerKit.effects as unknown as Record<string, AuthoredStrip>;
const ultEffects = fencerUltimate.effects as unknown as Record<string, AuthoredStrip>;

export const ULTIMATE_FX_SKILLS: Readonly<Record<string, { effects: Record<string, UltimateStrip> }>> = {
  ...(manifest.skills as Record<string, { effects: Record<string, UltimateStrip> }>),
  'bard-grand-symphony': bardUltimate as { effects: Record<string, UltimateStrip> },
  'fencer-thousandfold-thrust': {
    effects: {
      ...Object.fromEntries(Object.entries(ultEffects).map(([id, strip]) =>
        [id, authored(`fencer-thousandfold-thrust/${strip.file}`, strip)])),
      ...Object.fromEntries(FENCER_KIT_ULTIMATE_STRIPS.map((id) =>
        [id, authored(`../../characters/fencer/modular/skills/${kitEffects[id].file}`, kitEffects[id])])),
    },
  },
};

/** Equipped variants share frame timing, placement and simulation cues with the originals. */
const weaponUltimateArt = {
  'thousandfold-starpoint': { skillId: 'fencer-thousandfold-thrust', prefix: 'starpoint', effects: ['sword-barrage', 'final-thrust'] },
  'eagle-eye-composite-greatbow': { skillId: 'archer-sharpshoot', effects: ['bow-charge', 'target-lock', 'release-shock', 'aimed-arrow', 'impact-star'] },
  'elixir-of-the-last-lantern': { skillId: 'alchemist-acid-juggling', effects: ['flask', 'hop-trail', 'acid-splash', 'acid-stain'] },
  'sanctified-tower-shield-mace': { skillId: 'crusader-devotion', effects: ['gold-chain', 'holy-sigil', 'transfer-pulse', 'chain-break'] },
  'titan-iron-knuckledusters': { skillId: 'brawler-final-fist', effects: ['ground-shadow', 'cast-flare', 'spirit-fist', 'ground-slam'] },
} satisfies Record<string, { skillId: string; effects: string[]; prefix?: string }>;

export const WEAPON_ULTIMATE_STRIPS: Readonly<Record<string, { skillId: string; effects: Record<string, UltimateStrip> }>> =
  Object.fromEntries(Object.entries(weaponUltimateArt).map(([weaponId, art]) => {
    const prefix = 'prefix' in art ? art.prefix : weaponId;
    const effects = Object.fromEntries(art.effects.map((effect) => {
      const strip = ULTIMATE_FX_SKILLS[art.skillId].effects[effect];
      const file = strip.file.replace(/[^/]+$/, (name) => `${prefix}-${name}`);
      return [effect, { ...strip, file }];
    }));
    return [weaponId, { skillId: art.skillId, effects }];
  }));
