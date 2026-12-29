import { describe, expect, it } from 'vitest';
import { clipLengthMs, impactTimeMs, type ClipDef } from './clips';
import {
  getMonsterConfig,
  getMonsterDrops,
  MONSTERS,
  rollDropsFromTable,
  rollMonsterDrops,
  type MonsterDropEntry,
  type MonsterKind,
} from './monsters';

const ALL_KINDS: MonsterKind[] = [
  'skeleton',
  'zombie',
  'slime',
  'bat',
  'earthliar',
  'earthlime',
  'treant',
  'two-headed-serpent',
  'dune-stalker',
  'sunscale-scorpion',
  'dustwisp',
  'kharok',
  'sporeling-dasher',
  'blightcap-brute',
  'gloomspore-puffball',
  'mycelion',
  'rimefang-wolf',
  'frostback-brute',
  'cryowisp',
  'skarr',
  'briarstalker',
  'gnarlroot-sentinel',
  'lanternshade',
  'vaelthorn',
  'tutorial-earthlime',
  'tutorial-earthliar',
];

describe('monster DB config', () => {
  it.each([
    ['two-headed-serpent', 270, 590],
    ['kharok', 360, 880],
    ['mycelion', 390, 825],
    ['vaelthorn', 375, 795],
  ] as const)('keeps %s combat timing on the expanded four-direction sheets', (id, impact, length) => {
    const { clips, rowOrder } = MONSTERS[id].anim;
    expect(rowOrder).toEqual(['se', 'sw', 'nw', 'ne']);
    const cast = (clips as Record<string, ClipDef>).cast;
    const actions = [clips.idle, clips.walk, clips.attack, cast, clips.death];
    expect(actions.map(c => c.framesPerDirection)).toEqual([6, 8, 10, 8, 10]);
    for (const clip of actions) expect(clip.durationMs).toHaveLength(clip.framesPerDirection);
    expect(clips.attack.impactIndex).toBe(4);
    expect(impactTimeMs(clips.attack)).toBe(impact);
    expect(clipLengthMs(clips.attack)).toBe(length);
    if (id !== 'two-headed-serpent') expect(cast.impactIndex).toBe(4);
  });

  it('loads stats, anim, and drops for every monster ID', () => {
    for (const kind of ALL_KINDS) {
      const def = getMonsterConfig(kind);
      expect(def.kind).toBe(kind);
      expect(def.name.length).toBeGreaterThan(0);
      expect(def.level).toBeGreaterThanOrEqual(1);
      expect(def.base.maxHp).toBeGreaterThan(0);
      expect(def.base.damage).toBeGreaterThan(0);
      expect(def.anim.clips.idle).toBeDefined();
      expect(def.drops.length).toBeGreaterThanOrEqual(2);
    }
    expect(MONSTERS['two-headed-serpent'].isBoss).toBe(true);
    expect(MONSTERS.kharok.isBoss).toBe(true);
    expect(MONSTERS.mycelion.isBoss).toBe(true);
    expect(MONSTERS.skarr.isBoss).toBe(true);
    expect(MONSTERS.vaelthorn.isBoss).toBe(true);
    expect(MONSTERS.briarstalker.anim.footprintTiles).toBe(1.5);
    expect(MONSTERS['gnarlroot-sentinel'].anim.footprintTiles).toBe(2);
    expect(MONSTERS.lanternshade.anim.footprintTiles).toBeUndefined();
    expect(MONSTERS.vaelthorn.anim.footprintTiles).toBeUndefined();
    expect(MONSTERS.earthlime.isBoss).toBe(false);
    expect(MONSTERS['tutorial-earthlime'].name).toBe('Young Earthlime');
    expect(MONSTERS['tutorial-earthlime'].base.maxHp).toBe(18);
    expect(MONSTERS['tutorial-earthliar'].name).toBe('Young Earthliar');
    expect(MONSTERS['tutorial-earthliar'].base.maxHp).toBe(22);
    expect(MONSTERS['tutorial-earthlime'].drops.every((d) => d.rarity === 'common')).toBe(true);
    expect(MONSTERS['tutorial-earthliar'].drops.every((d) => d.rarity === 'common')).toBe(true);
  });

  it('gives Earthlime, Treant, and Earthliar at least 5 configured drops each', () => {
    expect(getMonsterDrops('earthlime').length).toBeGreaterThanOrEqual(5);
    expect(getMonsterDrops('treant').length).toBeGreaterThanOrEqual(5);
    expect(getMonsterDrops('earthliar').length).toBeGreaterThanOrEqual(5);
  });

  it('rolls drops deterministically from a seed', () => {
    const first = rollMonsterDrops('treant', 12345);
    const second = rollMonsterDrops('treant', 12345);
    expect(first).toEqual(second);
  });

  it('respects dropRate boundaries and min/max quantities', () => {
    const table: MonsterDropEntry[] = [
      { itemId: 'never', name: 'Never', rarity: 'common', dropRate: 0, minQty: 1, maxQty: 1 },
      { itemId: 'always', name: 'Always', rarity: 'rare', dropRate: 1, minQty: 2, maxQty: 4 },
    ];
    for (let seed = 1; seed <= 25; seed++) {
      const { drops } = rollDropsFromTable(table, seed);
      expect(drops.some((d) => d.itemId === 'never')).toBe(false);
      const always = drops.find((d) => d.itemId === 'always');
      expect(always).toBeDefined();
      expect(always!.qty).toBeGreaterThanOrEqual(2);
      expect(always!.qty).toBeLessThanOrEqual(4);
    }
    expect(MONSTERS.earthlime.base.maxHp).toBeGreaterThan(0);
  });
});
