import anvil from '../../assets/ui/icons/anvil.svg?raw';
import equipAccessory from '../../assets/ui/icons/equip-accessory.svg?raw';
import equipAmmo from '../../assets/ui/icons/equip-ammo.svg?raw';
import equipArmor from '../../assets/ui/icons/equip-armor.svg?raw';
import equipBoots from '../../assets/ui/icons/equip-boots.svg?raw';
import equipHelm from '../../assets/ui/icons/equip-helm.svg?raw';
import equipWeapon from '../../assets/ui/icons/equip-weapon.svg?raw';
import flask from '../../assets/ui/icons/flask.svg?raw';
import fullscreen from '../../assets/ui/icons/fullscreen.svg?raw';
import minimapFit from '../../assets/ui/icons/minimap-fit.svg?raw';
import minimapMinus from '../../assets/ui/icons/minimap-minus.svg?raw';
import minimapPlus from '../../assets/ui/icons/minimap-plus.svg?raw';
import minimapRadar from '../../assets/ui/icons/minimap-radar.svg?raw';
import raidShield from '../../assets/ui/icons/raid-shield.svg?raw';
import wrench from '../../assets/ui/icons/wrench.svg?raw';

/**
 * Monochrome UI chrome icons stored as standalone `.svg` files under `assets/ui/icons/`
 * and inlined via Vite `?raw` so CSS `currentColor` styling works without extra requests.
 */
export const UI_ICONS = {
  anvil,
  equipAccessory,
  equipAmmo,
  equipArmor,
  equipBoots,
  equipHelm,
  equipWeapon,
  flask,
  fullscreen,
  minimapFit,
  minimapMinus,
  minimapPlus,
  minimapRadar,
  raidShield,
  wrench,
} as const;

export type UiIconName = keyof typeof UI_ICONS;

export function uiIcon(name: UiIconName): string {
  return UI_ICONS[name];
}
