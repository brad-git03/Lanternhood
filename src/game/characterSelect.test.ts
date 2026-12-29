import type Phaser from 'phaser';
import { expect, it, vi } from 'vitest';
import camp from '../../assets/ui/char-select/camp-manifest.json';
import { STARTER_HERO_IDS } from '../sim/progression';
import { preloadCombatActors } from './preloadCombatActors';
import { FX } from './SkillFxView';

vi.mock('phaser', () => ({ default: {} }));

it('cycles through the four available camp heroes in stage order', () => {
  expect(STARTER_HERO_IDS).toEqual(Object.keys(camp.heroes));
});

it('loads shared attack effects and default Archer gear for the standalone camp', () => {
  const keys = new Set<string>();
  const record = (key: string) => keys.add(key);
  const scene = {
    load: { spritesheet: record, image: record },
    textures: { exists: (key: string) => keys.has(key) },
  } as unknown as Phaser.Scene;
  preloadCombatActors(scene, ['warden-lantern-flare', 'wizard-frost-nova', 'archer-pinning-shot']);
  expect(keys).toContain(FX.shieldSlam.key);
  expect(keys).toContain(FX.resonantChord.key);
  expect(keys).toContain(FX.pinningArrow.key);
  expect(keys).toContain('archer-bow-attack');
});
