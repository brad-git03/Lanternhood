import type Phaser from 'phaser';
import type { ClipDef, Direction } from '../sim/clips';
import apothecaryAnim from '../../assets/characters/lanternhold-apothecary/lanternhold-apothecary-animation.json';
import apothecaryIdle from '../../assets/characters/lanternhold-apothecary/lanternhold-apothecary-idle-4dir.png';
import keeperAnim from '../../assets/characters/lanternhold-lantern-keeper/lanternhold-lantern-keeper-animation.json';
import keeperIdle from '../../assets/characters/lanternhold-lantern-keeper/lanternhold-lantern-keeper-idle-4dir.png';
import blacksmithAnim from '../../assets/characters/lanternhold-blacksmith/lanternhold-blacksmith-animation.json';
import blacksmithIdle from '../../assets/characters/lanternhold-blacksmith/lanternhold-blacksmith-idle-4dir.png';

export interface LanternNpcArt {
  id: string;
  idle: string;
  frameSize: { width: number; height: number };
  groundAnchor: { x: number; y: number };
  rows: readonly Direction[];
  clip: ClipDef;
}

function idleArt(anim: typeof apothecaryAnim, idle: string): LanternNpcArt {
  return { id: anim.id, idle, frameSize: anim.frameSize, groundAnchor: anim.groundAnchor,
    rows: anim.rowOrder as Direction[], clip: anim.clips.idle as ClipDef };
}

export const LANTERN_NPC_ART = {
  'lanternhold-apothecary': idleArt(apothecaryAnim, apothecaryIdle),
  'lanternhold-lantern-keeper': idleArt(keeperAnim, keeperIdle),
  'lanternhold-blacksmith': idleArt(blacksmithAnim, blacksmithIdle),
};

export function preloadLanternNpcArt(load: Phaser.Loader.LoaderPlugin): void {
  for (const { id, idle, frameSize } of Object.values(LANTERN_NPC_ART)) {
    load.spritesheet(id, idle, { frameWidth: frameSize.width, frameHeight: frameSize.height });
  }
}
