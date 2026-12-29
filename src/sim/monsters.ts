// Monster database loader: reads base stats and drop tables from `monsters.config.json`
// and pairs each entry with its animation kit JSON. Mini-bosses and the MVP reuse these
// kits with stat overrides and their own names (Dungeon_progression.md).
import skeletonJson from '../../assets/monsters/crypt-skeleton/crypt-skeleton-animation.json';
import zombieJson from '../../assets/monsters/zombie/zombie-animation.json';
import slimeJson from '../../assets/monsters/slime/slime-animation.json';
import batJson from '../../assets/monsters/bat-familiar/bat-familiar-animation.json';
import earthliarJson from '../../assets/monsters/earthliar/earthliar-animation.json';
import earthlimeJson from '../../assets/monsters/earthlime/earthlime-animation.json';
import treantJson from '../../assets/monsters/treant/treant-animation.json';
import duneStalkerJson from '../../assets/monsters/dune-stalker/dune-stalker-animation.json';
import sunscaleScorpionJson from '../../assets/monsters/sunscale-scorpion/sunscale-scorpion-animation.json';
import dustwispJson from '../../assets/monsters/dustwisp/dustwisp-animation.json';
import kharokJson from '../../assets/monsters/kharok/kharok-animation.json';
import sporelingDasherJson from '../../assets/monsters/sporeling-dasher/sporeling-dasher-animation.json';
import blightcapBruteJson from '../../assets/monsters/blightcap-brute/blightcap-brute-animation.json';
import gloomsporePuffballJson from '../../assets/monsters/gloomspore-puffball/gloomspore-puffball-animation.json';
import mycelionJson from '../../assets/monsters/mycelion/mycelion-animation.json';
import rimefangWolfJson from '../../assets/monsters/rimefang-wolf/rimefang-wolf-animation.json';
import frostbackBruteJson from '../../assets/monsters/frostback-brute/frostback-brute-animation.json';
import cryowispJson from '../../assets/monsters/cryowisp/cryowisp-animation.json';
import skarrJson from '../../assets/monsters/skarr/skarr-animation.json';
import hollowRegentJson from '../../assets/monsters/hollow-regent/hollow-regent-animation.json';
import abyssalReaperJson from '../../assets/monsters/abyssal-reaper/abyssal-reaper-animation.json';
import briarstalkerJson from '../../assets/monsters/briarstalker/briarstalker-animation.json';
import gnarlrootSentinelJson from '../../assets/monsters/gnarlroot-sentinel/gnarlroot-sentinel-animation.json';
import lanternshadeJson from '../../assets/monsters/lanternshade/lanternshade-animation.json';
import vaelthornJson from '../../assets/monsters/vaelthorn/vaelthorn-animation.json';
import fieldBoarJson from '../../assets/monsters/field-boar/field-boar-animation.json';
import brambleHareJson from '../../assets/monsters/bramble-hare/bramble-hare-animation.json';
import mossBeetleJson from '../../assets/monsters/moss-beetle/moss-beetle-animation.json';
import cinderCrowJson from '../../assets/monsters/cinder-crow/cinder-crow-animation.json';
import sporeMothJson from '../../assets/monsters/spore-moth/spore-moth-animation.json';
import hollowHoundJson from '../../assets/monsters/hollow-hound/hollow-hound-animation.json';
import rootCreeperJson from '../../assets/monsters/root-creeper/root-creeper-animation.json';
import wispOwlJson from '../../assets/monsters/wisp-owl/wisp-owl-animation.json';
import sandViperJson from '../../assets/monsters/sand-viper/sand-viper-animation.json';
import mirageJackalJson from '../../assets/monsters/mirage-jackal/mirage-jackal-animation.json';
import cactusGolemJson from '../../assets/monsters/cactus-golem/cactus-golem-animation.json';
import sunScarabJson from '../../assets/monsters/sun-scarab/sun-scarab-animation.json';
import bogToadJson from '../../assets/monsters/bog-toad/bog-toad-animation.json';
import leechCrawlerJson from '../../assets/monsters/leech-crawler/leech-crawler-animation.json';
import fenWraithJson from '../../assets/monsters/fen-wraith/fen-wraith-animation.json';
import mireSnapperJson from '../../assets/monsters/mire-snapper/mire-snapper-animation.json';
import icicleBatJson from '../../assets/monsters/icicle-bat/icicle-bat-animation.json';
import frostFoxJson from '../../assets/monsters/frost-fox/frost-fox-animation.json';
import glacierBeetleJson from '../../assets/monsters/glacier-beetle/glacier-beetle-animation.json';
import frostYetiJson from '../../assets/monsters/frost-yeti/frost-yeti-animation.json';
import { SERPENT_KIT } from './serpent';
import monsterConfigJson from './monsters.config.json';
import dungeonRewardsConfig from './dungeonRewards.config.json';
import { isElement, type Element } from './elements';
import type { CharacterId, CombatStats } from './characters';
import type { Action, ActorAnimDef, ClipDef, Direction } from './clips';
import { effectiveDropRate } from './levelDifference';
import { nextRandom } from './rng';

export type MonsterKind =
  | 'skeleton'
  | 'zombie'
  | 'slime'
  | 'bat'
  | 'earthliar'
  | 'earthlime'
  | 'treant'
  | 'two-headed-serpent'
  | 'dune-stalker'
  | 'sunscale-scorpion'
  | 'dustwisp'
  | 'kharok'
  | 'sporeling-dasher'
  | 'blightcap-brute'
  | 'gloomspore-puffball'
  | 'mycelion'
  | 'rimefang-wolf'
  | 'frostback-brute'
  | 'cryowisp'
  | 'skarr'
  | 'hollow-regent'
  | 'abyssal-reaper'
  | 'briarstalker'
  | 'gnarlroot-sentinel'
  | 'lanternshade'
  | 'vaelthorn'
  | 'field-boar'
  | 'bramble-hare'
  | 'moss-beetle'
  | 'cinder-crow'
  | 'spore-moth'
  | 'hollow-hound'
  | 'root-creeper'
  | 'wisp-owl'
  | 'sand-viper'
  | 'mirage-jackal'
  | 'cactus-golem'
  | 'sun-scarab'
  | 'bog-toad'
  | 'leech-crawler'
  | 'fen-wraith'
  | 'mire-snapper'
  | 'icicle-bat'
  | 'frost-fox'
  | 'glacier-beetle'
  | 'frost-yeti'
  | 'tutorial-earthlime'
  | 'tutorial-earthliar';

export type DropRarity = 'common' | 'uncommon' | 'rare' | 'epic';

export interface MonsterDropEntry {
  itemId: string;
  name: string;
  rarity: DropRarity;
  /** Probability in [0, 1] (e.g. 0.55 = 55% chance). */
  dropRate: number;
  minQty: number;
  maxQty: number;
  wildOnly?: boolean;
}

export interface RolledDrop {
  itemId: string;
  name: string;
  rarity: DropRarity;
  qty: number;
}

export interface MonsterConfigEntry {
  id: MonsterKind;
  name: string;
  /** Base monster level (used on wild maps + stage bonus, Adventure Guide, and fallback). */
  level: number;
  isBoss?: boolean;
  element?: Element;
  attackElement?: Element;
  /** Optional class whose equipment pool this monster targets on wild equipment drops. */
  equipDropClass?: CharacterId;
  /** Base character EXP awarded when defeated (scaled by Wild stage or Crypt floor/boss/difficulty). */
  exp: number;
  stats: CombatStats;
  drops: MonsterDropEntry[];
}

interface RawMonster {
  id: string;
  isBoss?: boolean;
  footprintTiles?: number;
  footprint?: number;
  frameSize: { width: number; height: number };
  groundAnchor: { x: number; y: number };
  rowOrder: string[];
  clips: Record<string, unknown>;
}

const anim = (raw: RawMonster): ActorAnimDef => {
  const footprintTiles = raw.footprintTiles ?? (!raw.isBoss && raw.footprint && raw.footprint > 1 ? raw.footprint : undefined);
  return {
    id: raw.id,
    ...(footprintTiles !== undefined ? { footprintTiles } : {}),
    frameSize: raw.frameSize,
    groundAnchor: raw.groundAnchor,
    rowOrder: raw.rowOrder as Direction[],
    clips: raw.clips as Record<Action, ClipDef>,
  };
};

const ANIM_KITS: Record<MonsterKind, ActorAnimDef> = {
  skeleton: anim(skeletonJson),
  zombie: anim(zombieJson),
  slime: anim(slimeJson),
  bat: anim(batJson),
  earthliar: anim(earthliarJson),
  earthlime: anim(earthlimeJson),
  treant: anim(treantJson),
  'two-headed-serpent': anim(SERPENT_KIT),
  'dune-stalker': anim(duneStalkerJson),
  'sunscale-scorpion': anim(sunscaleScorpionJson),
  dustwisp: anim(dustwispJson),
  kharok: anim(kharokJson),
  'sporeling-dasher': anim(sporelingDasherJson),
  'blightcap-brute': anim(blightcapBruteJson),
  'gloomspore-puffball': anim(gloomsporePuffballJson),
  mycelion: anim(mycelionJson),
  'rimefang-wolf': anim(rimefangWolfJson),
  'frostback-brute': anim(frostbackBruteJson),
  cryowisp: anim(cryowispJson),
  skarr: anim(skarrJson),
  'hollow-regent': anim(hollowRegentJson),
  'abyssal-reaper': anim(abyssalReaperJson),
  briarstalker: anim(briarstalkerJson),
  'gnarlroot-sentinel': anim(gnarlrootSentinelJson),
  lanternshade: anim(lanternshadeJson),
  vaelthorn: anim(vaelthornJson),
  'field-boar': anim(fieldBoarJson),
  'bramble-hare': anim(brambleHareJson),
  'moss-beetle': anim(mossBeetleJson),
  'cinder-crow': anim(cinderCrowJson),
  'spore-moth': anim(sporeMothJson),
  'hollow-hound': anim(hollowHoundJson),
  'root-creeper': anim(rootCreeperJson),
  'wisp-owl': anim(wispOwlJson),
  'sand-viper': anim(sandViperJson),
  'mirage-jackal': anim(mirageJackalJson),
  'cactus-golem': anim(cactusGolemJson),
  'sun-scarab': anim(sunScarabJson),
  'bog-toad': anim(bogToadJson),
  'leech-crawler': anim(leechCrawlerJson),
  'fen-wraith': anim(fenWraithJson),
  'mire-snapper': anim(mireSnapperJson),
  'icicle-bat': anim(icicleBatJson),
  'frost-fox': anim(frostFoxJson),
  'glacier-beetle': anim(glacierBeetleJson),
  'frost-yeti': anim(frostYetiJson),
  'tutorial-earthlime': anim(earthlimeJson),
  'tutorial-earthliar': anim(earthliarJson),
};

export interface MonsterDef {
  kind: MonsterKind;
  name: string;
  level: number;
  isBoss: boolean;
  exp: number;
  equipDropClass?: CharacterId;
  anim: ActorAnimDef;
  base: CombatStats;
  drops: readonly MonsterDropEntry[];
}

const RAW_CONFIG = monsterConfigJson as Record<MonsterKind, MonsterConfigEntry>;

function buildMonsterDef(kind: MonsterKind): MonsterDef {
  const entry = RAW_CONFIG[kind];
  if (!entry) {
    throw new Error(`Missing monster config entry for "${kind}" in monsters.config.json`);
  }
  return {
    kind,
    name: entry.name,
    level: Math.max(1, Math.round(entry.level)),
    isBoss: Boolean(entry.isBoss),
    exp: Math.max(0, Math.round(entry.exp)),
    ...(entry.equipDropClass ? { equipDropClass: entry.equipDropClass } : {}),
    anim: ANIM_KITS[kind],
    base: {
      ...entry.stats,
      element: isElement(entry.element) ? entry.element : 'neutral',
      ...(isElement(entry.attackElement) ? { attackElement: entry.attackElement } : {}),
    },
    drops: entry.drops.map((d) => ({ ...d })),
  };
}

/** Monster catalog built from `monsters.config.json` + animation kits. */
export const MONSTERS: Record<MonsterKind, MonsterDef> = {
  skeleton: buildMonsterDef('skeleton'),
  zombie: buildMonsterDef('zombie'),
  slime: buildMonsterDef('slime'),
  bat: buildMonsterDef('bat'),
  earthliar: buildMonsterDef('earthliar'),
  earthlime: buildMonsterDef('earthlime'),
  treant: buildMonsterDef('treant'),
  'two-headed-serpent': buildMonsterDef('two-headed-serpent'),
  'dune-stalker': buildMonsterDef('dune-stalker'),
  'sunscale-scorpion': buildMonsterDef('sunscale-scorpion'),
  dustwisp: buildMonsterDef('dustwisp'),
  kharok: buildMonsterDef('kharok'),
  'sporeling-dasher': buildMonsterDef('sporeling-dasher'),
  'blightcap-brute': buildMonsterDef('blightcap-brute'),
  'gloomspore-puffball': buildMonsterDef('gloomspore-puffball'),
  mycelion: buildMonsterDef('mycelion'),
  'rimefang-wolf': buildMonsterDef('rimefang-wolf'),
  'frostback-brute': buildMonsterDef('frostback-brute'),
  cryowisp: buildMonsterDef('cryowisp'),
  skarr: buildMonsterDef('skarr'),
  'hollow-regent': buildMonsterDef('hollow-regent'),
  'abyssal-reaper': buildMonsterDef('abyssal-reaper'),
  briarstalker: buildMonsterDef('briarstalker'),
  'gnarlroot-sentinel': buildMonsterDef('gnarlroot-sentinel'),
  lanternshade: buildMonsterDef('lanternshade'),
  vaelthorn: buildMonsterDef('vaelthorn'),
  'field-boar': buildMonsterDef('field-boar'),
  'bramble-hare': buildMonsterDef('bramble-hare'),
  'moss-beetle': buildMonsterDef('moss-beetle'),
  'cinder-crow': buildMonsterDef('cinder-crow'),
  'spore-moth': buildMonsterDef('spore-moth'),
  'hollow-hound': buildMonsterDef('hollow-hound'),
  'root-creeper': buildMonsterDef('root-creeper'),
  'wisp-owl': buildMonsterDef('wisp-owl'),
  'sand-viper': buildMonsterDef('sand-viper'),
  'mirage-jackal': buildMonsterDef('mirage-jackal'),
  'cactus-golem': buildMonsterDef('cactus-golem'),
  'sun-scarab': buildMonsterDef('sun-scarab'),
  'bog-toad': buildMonsterDef('bog-toad'),
  'leech-crawler': buildMonsterDef('leech-crawler'),
  'fen-wraith': buildMonsterDef('fen-wraith'),
  'mire-snapper': buildMonsterDef('mire-snapper'),
  'icicle-bat': buildMonsterDef('icicle-bat'),
  'frost-fox': buildMonsterDef('frost-fox'),
  'glacier-beetle': buildMonsterDef('glacier-beetle'),
  'frost-yeti': buildMonsterDef('frost-yeti'),
  'tutorial-earthlime': buildMonsterDef('tutorial-earthlime'),
  'tutorial-earthliar': buildMonsterDef('tutorial-earthliar'),
};

/** Look up a monster definition by its ID. */
export function getMonsterConfig(kind: MonsterKind): MonsterDef {
  return MONSTERS[kind];
}

/** Return the configured drop table for a monster ID. */
export function getMonsterDrops(kind: MonsterKind): readonly MonsterDropEntry[] {
  return MONSTERS[kind].drops;
}

/** Roll drops from any drop table using the seeded PRNG. */
export function rollDropsFromTable(
  table: readonly MonsterDropEntry[],
  rngState: number,
  wild = false,
  dropBonusPct = 0,
  serverMult = 1,
  dropFactorPct = 100,
): { drops: RolledDrop[]; rngState: number } {
  let state = rngState;
  const drops: RolledDrop[] = [];
  const manualMult = Math.max(0, 1 + dropBonusPct / 100);

  for (const entry of table) {
    if (entry.wildOnly && !wild) continue;
    const roll = nextRandom(state);
    state = roll.state;
    const rate = effectiveDropRate(entry.dropRate, serverMult, dropFactorPct, manualMult);
    if (roll.value >= rate) continue;

    const min = Math.max(1, Math.floor(entry.minQty));
    const max = Math.max(min, Math.floor(entry.maxQty));
    let qty = min;
    if (max > min) {
      const qtyRoll = nextRandom(state);
      state = qtyRoll.state;
      qty = min + Math.floor(qtyRoll.value * (max - min + 1));
    }
    drops.push({
      itemId: entry.itemId,
      name: entry.name,
      rarity: entry.rarity,
      qty,
    });
  }

  return { drops, rngState: state };
}

/** Roll item drops for a defeated monster ID using the seeded PRNG. */
export function rollMonsterDrops(
  kind: MonsterKind,
  rngState: number,
  dropBonusPct = 0,
  serverMult = 1,
  dropFactorPct = 100,
): { drops: RolledDrop[]; rngState: number } {
  return rollDropsFromTable(MONSTERS[kind].drops, rngState, true, dropBonusPct, serverMult, dropFactorPct);
}

export interface ItemMeta {
  itemId: string;
  name: string;
  rarity: DropRarity;
}

/** Item metadata lookup built from all configured monster drops. */
export const ITEM_CATALOG: Record<string, ItemMeta> = (() => {
  const out: Record<string, ItemMeta> = {};
  for (const def of Object.values(MONSTERS)) {
    for (const d of def.drops) {
      if (!out[d.itemId]) out[d.itemId] = { itemId: d.itemId, name: d.name, rarity: d.rarity };
    }
  }
  for (const [itemId, item] of Object.entries(dungeonRewardsConfig.items)) {
    out[itemId] = { itemId, name: item.name, rarity: item.rarity as DropRarity };
  }
  return out;
})();

export function getItemMeta(itemId: string): ItemMeta {
  return ITEM_CATALOG[itemId] ?? { itemId, name: itemId, rarity: 'common' };
}
