// Ultimate effect strips by skill: the generated PIXELFX manifest plus ultimates that ship their own
// authored manifest (Fencer's Thousandfold Thrust, whose kit strips live with the Fencer's skills).
import manifest from '../../assets/fx/ultimates/effects.json';
import wardenTrinityUltimate from '../../assets/fx/ultimates/warden-trinity-severance/effects.json';
import alchemistUltimate from '../../assets/fx/ultimates/alchemist-catastrophic-reaction/effects.json';
import carouselUltimate from '../../assets/fx/ultimates/gunner-death-carousel/effects.json';
import reaperUltimate from '../../assets/fx/ultimates/reaper-last-reaping/effects.json';
import brawlerUltimate from '../../assets/fx/ultimates/brawler-heaven-shattering-fist/effects.json';
import rogueUltimate from '../../assets/fx/ultimates/rogue-thousand-cuts/effects.json';
import merchantUltimate from '../../assets/fx/ultimates/merchant-runaway-fortune/effects.json';
import archerUltimate from '../../assets/fx/ultimates/archer-gale-prism-barrage/effects.json';
import fencerStarpointUltimate from '../../assets/fx/ultimates/fencer-starpoint-constellation/effects.json';
import ninjaAmbushUltimate from '../../assets/fx/ultimates/ninja-phantom-clone-ambush/effects.json';
import dragoonCataclysmUltimate from '../../assets/fx/ultimates/dragoon-twin-breath-cataclysm/effects.json';
import priestSanctuaryUltimate from '../../assets/fx/ultimates/priest-seraphim-sanctuary/effects.json';
import druidMaelstromUltimate from '../../assets/fx/ultimates/druid-briar-thorn-maelstrom/effects.json';
import crusaderGrandCrossUltimate from '../../assets/fx/ultimates/crusader-grand-cross-cathedral/effects.json';
import aegisSageConvergenceUltimate from '../../assets/fx/ultimates/aegis-sage-runic-convergence/effects.json';
import necromancerAbyssalUltimate from '../../assets/fx/ultimates/necromancer-abyssal-damnation/effects.json';
import cryomancerCataclysmUltimate from '../../assets/fx/ultimates/cryomancer-glacial-cataclysm/effects.json';
import wizardWrathUltimate from '../../assets/fx/ultimates/wizard-heavens-wrath/effects.json';
import samuraiUltimate from '../../assets/fx/ultimates/samurai-thousand-petal-tempest/effects.json';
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
  'warden-trinity-severance': wardenTrinityUltimate as { effects: Record<string, UltimateStrip> },
  'alchemist-catastrophic-reaction': alchemistUltimate as { effects: Record<string, UltimateStrip> },
  'gunner-death-carousel': carouselUltimate as { effects: Record<string, UltimateStrip> },
  'reaper-last-reaping': reaperUltimate as { effects: Record<string, UltimateStrip> },
  'brawler-heaven-shattering-fist': brawlerUltimate as { effects: Record<string, UltimateStrip> },
  'rogue-thousand-cuts': rogueUltimate as { effects: Record<string, UltimateStrip> },
  'merchant-runaway-fortune': merchantUltimate as { effects: Record<string, UltimateStrip> },
  'archer-gale-prism-barrage': archerUltimate as { effects: Record<string, UltimateStrip> },
  'fencer-starpoint-constellation': fencerStarpointUltimate as { effects: Record<string, UltimateStrip> },
  'ninja-phantom-clone-ambush': ninjaAmbushUltimate as { effects: Record<string, UltimateStrip> },
  'dragoon-twin-breath-cataclysm': dragoonCataclysmUltimate as { effects: Record<string, UltimateStrip> },
  'priest-seraphim-sanctuary': priestSanctuaryUltimate as { effects: Record<string, UltimateStrip> },
  'druid-briar-thorn-maelstrom': druidMaelstromUltimate as { effects: Record<string, UltimateStrip> },
  'crusader-grand-cross-cathedral': crusaderGrandCrossUltimate as { effects: Record<string, UltimateStrip> },
  'aegis-sage-runic-convergence': aegisSageConvergenceUltimate as { effects: Record<string, UltimateStrip> },
  'necromancer-abyssal-damnation': necromancerAbyssalUltimate as { effects: Record<string, UltimateStrip> },
  'cryomancer-glacial-cataclysm': cryomancerCataclysmUltimate as { effects: Record<string, UltimateStrip> },
  'wizard-heavens-wrath': wizardWrathUltimate as { effects: Record<string, UltimateStrip> },
  'samurai-thousand-petal-tempest': samuraiUltimate as { effects: Record<string, UltimateStrip> },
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
  'elixir-of-the-last-lantern': { skillId: 'alchemist-catastrophic-reaction', effects: ['reaction-flask'] },
  'sanctified-tower-shield-mace': { skillId: 'crusader-devotion', effects: ['gold-chain', 'holy-sigil', 'transfer-pulse', 'chain-break'] },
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
