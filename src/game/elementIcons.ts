import type Phaser from 'phaser';
import { ELEMENTS, type SkillElement } from '../sim/elements';

const icons = import.meta.glob<string>('../../assets/ui/elements/*.png', { eager: true, import: 'default' });

function iconId(element: SkillElement): string {
  return element === 'forcedNeutral' ? 'neutral' : element;
}

export function elementIconUrl(element: SkillElement): string {
  return icons[`../../assets/ui/elements/${iconId(element)}.png`];
}

export function elementIconKey(element: SkillElement): string {
  return `element-icon-${iconId(element)}`;
}

export function preloadElementIcons(scene: Phaser.Scene): void {
  for (const element of ELEMENTS) {
    const key = elementIconKey(element);
    if (!scene.textures.exists(key)) scene.load.image(key, elementIconUrl(element));
  }
}
