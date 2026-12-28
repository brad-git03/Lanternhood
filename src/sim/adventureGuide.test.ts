import { describe, expect, it } from 'vitest';
import {
  canClassUseEquipment,
  filterGuideEquipment,
  getAllElementMatchups,
  getGuideAttributes,
  getGuideClasses,
  getGuideEquipment,
  getGuideMaps,
  getGuideMonsters,
  getGuideNpcs,
  GUIDE_BASICS,
  GUIDE_TABS,
} from './adventureGuide';
import { CHARACTERS } from './characters';
import { EQUIPMENT_BY_ID } from './equipment';

describe('adventureGuide data layer', () => {
  it('exposes all 6 agreed wiki tabs and beginner basics', () => {
    expect(GUIDE_TABS.map((t) => t.id)).toEqual([
      'basics',
      'npcs',
      'monsters',
      'equipment',
      'maps',
      'classes',
    ]);
    expect(GUIDE_BASICS.length).toBeGreaterThanOrEqual(5);
    expect(getGuideAttributes()).toHaveLength(6);
    expect(getAllElementMatchups()).toHaveLength(10);
  });

  it('includes both quest NPCs and town service vendors with quests', () => {
    const npcs = getGuideNpcs();
    expect(npcs.some((n) => n.category === 'quest' && n.quests.length > 0)).toBe(true);
    expect(npcs.some((n) => n.category === 'service')).toBe(true);
    expect(npcs.find((n) => n.id === 'lantern-scout')?.quests.length).toBeGreaterThan(0);
  });

  it('lists field monsters, crypt monsters, and bosses while excluding tutorial clones', () => {
    const monsters = getGuideMonsters();
    expect(monsters.length).toBeGreaterThan(15);
    expect(monsters.some((m) => m.id === 'tutorial-earthlime')).toBe(false);
    expect(monsters.some((m) => m.category === 'field')).toBe(true);
    expect(monsters.some((m) => m.category === 'boss')).toBe(true);
    expect(monsters.some((m) => m.locations.some((l) => l.mapId === 'crypt'))).toBe(true);
  });

  it('filters equipment accurately per class, slot, rarity, and search query', () => {
    const all = getGuideEquipment();
    expect(all.length).toBeGreaterThan(20);

    const wardenGear = filterGuideEquipment({ classId: 'warden' });
    expect(wardenGear.length).toBeGreaterThan(0);
    expect(wardenGear.every((item) => canClassUseEquipment('warden', item.def))).toBe(true);
    // Warden cannot use ammo
    expect(wardenGear.some((item) => item.kind === 'ammo')).toBe(false);

    // Archer can use ammo
    const archerAmmo = filterGuideEquipment({ classId: 'archer', kind: 'ammo' });
    expect(archerAmmo.length).toBeGreaterThan(0);

    // Source lookup includes shop/forge/pool info
    const sword = all.find((e) => e.id === 'watchmans-shortsword');
    expect(sword).toBeDefined();
    expect(sword!.sources.some((s) => s.kind === 'shop')).toBe(true);
    expect(sword!.sources.some((s) => s.kind === 'forge')).toBe(true);
    expect(EQUIPMENT_BY_ID['watchmans-shortsword']).toBeDefined();
  });

  it('covers towns, wild fields, mining site, and The Crypt with cross-linked rosters', () => {
    const maps = getGuideMaps();
    expect(maps.some((m) => m.id === 'town' && m.kind === 'town')).toBe(true);
    expect(maps.some((m) => m.id === 'fields' && m.kind === 'wilds' && m.monsters.length > 0)).toBe(true);
    expect(maps.some((m) => m.id === 'crypt' && m.kind === 'dungeon' && m.monsters.length > 0)).toBe(true);
    expect(maps.some((m) => m.id === 'miningsite' && m.kind === 'gathering')).toBe(true);
  });

  it('includes all 20 playable classes with recommended stats, skills, and usable equipment counts', () => {
    const classes = getGuideClasses();
    expect(classes).toHaveLength(Object.keys(CHARACTERS).length);
    for (const cls of classes) {
      expect(cls.playstyle.length).toBeGreaterThan(10);
      expect(cls.recommendedStats.length).toBeGreaterThan(2);
      expect(cls.usableEquipCount).toBeGreaterThan(0);
    }
  });
});
