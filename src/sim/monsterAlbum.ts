import { CHARACTERS } from './characters';
import { EQUIP_SLOTS, EQUIP_STAT_KEYS, getEquipmentDef, slotToEquipKind, type EquipSlot } from './equipment';
import type { CombatStats } from './characters';
import { CARD_FUSION_COST, CARD_RANKS, MONSTER_CARDS, getMonsterCard, type CardRank, type CodexStat, type MonsterCardId } from './monsterCards';
import type { Applied, Materials, Progression, Rejection } from './progression';

export interface CardCopy {
  monsterId: MonsterCardId;
  rank: CardRank;
}

export interface MonsterAlbumSave {
  unlocked: MonsterCardId[];
  counts: Partial<Record<MonsterCardId, Partial<Record<CardRank, number>>>>;
  sockets: Record<string, Partial<Record<EquipSlot, CardCopy>>>;
}

export function createMonsterAlbum(): MonsterAlbumSave {
  return { unlocked: [], counts: {}, sockets: {} };
}

export function normalizeMonsterAlbum(raw: unknown): MonsterAlbumSave {
  const album = createMonsterAlbum();
  if (!raw || typeof raw !== 'object') return album;
  const saved = raw as Partial<MonsterAlbumSave>;
  const unlocked = Array.isArray(saved.unlocked) ? saved.unlocked : [];
  for (const { monsterId } of MONSTER_CARDS) {
    const counts = saved.counts?.[monsterId];
    if (!counts && !unlocked.includes(monsterId)) continue;
    const valid: Partial<Record<CardRank, number>> = {};
    for (const rank of CARD_RANKS) {
      const count = counts?.[rank];
      if (count && count > 0 && Number.isSafeInteger(count)) valid[rank] = count;
    }
    if (Object.keys(valid).length) album.counts[monsterId] = valid;
    if (album.counts[monsterId] || unlocked.includes(monsterId)) album.unlocked.push(monsterId);
  }
  for (const troopId of Object.keys(CHARACTERS)) {
    for (const slot of EQUIP_SLOTS) {
      const copy = saved.sockets?.[troopId]?.[slot];
      if (!copy || !CARD_RANKS.includes(copy.rank) ||
        getMonsterCard(copy.monsterId)?.slot !== slotToEquipKind(slot) ||
        availableCardCount(album, copy) < 1) continue;
      (album.sockets[troopId] ??= {})[slot] = { monsterId: copy.monsterId, rank: copy.rank };
    }
  }
  return album;
}

export function availableCardCount(album: MonsterAlbumSave, copy: CardCopy): number {
  let count = album.counts[copy.monsterId]?.[copy.rank] ?? 0;
  for (const sockets of Object.values(album.sockets)) {
    for (const assigned of Object.values(sockets)) {
      if (assigned?.monsterId === copy.monsterId && assigned.rank === copy.rank) count--;
    }
  }
  return count;
}

function adjustCount(album: MonsterAlbumSave, copy: CardCopy, delta: number): MonsterAlbumSave {
  const ranks = { ...album.counts[copy.monsterId] };
  ranks[copy.rank] = (ranks[copy.rank] ?? 0) + delta;
  if (ranks[copy.rank] === 0) delete ranks[copy.rank];
  const counts = { ...album.counts, [copy.monsterId]: ranks };
  if (!Object.keys(ranks).length) delete counts[copy.monsterId];
  return { ...album, counts };
}

export function collectMonsterCards(p: Progression, drops: readonly MonsterCardId[]): Applied {
  let album = p.monsterAlbum;
  for (const monsterId of drops) {
    album = adjustCount(album, { monsterId, rank: 1 }, 1);
    if (!album.unlocked.includes(monsterId)) album.unlocked = [...album.unlocked, monsterId];
  }
  return { ok: true, state: { ...p, monsterAlbum: album } };
}

export function socketMonsterCard(
  p: Progression, troopId: string, slot: EquipSlot, copy: CardCopy | null,
): Applied | Rejection {
  if (!Object.hasOwn(CHARACTERS, troopId) || !EQUIP_SLOTS.includes(slot) || slot === 'ammo') {
    return { ok: false, reason: 'Invalid troop or socket.' };
  }
  const album = p.monsterAlbum;
  const sockets = { ...album.sockets[troopId] };
  if (copy) {
    if (getMonsterCard(copy.monsterId)?.slot !== slotToEquipKind(slot) || !p.equipped[troopId]?.[slot]) {
      return { ok: false, reason: 'Equip matching gear first.' };
    }
    const current = sockets[slot];
    if (current?.monsterId === copy.monsterId && current.rank === copy.rank) return { ok: true, state: p };
    if (!CARD_RANKS.includes(copy.rank) || availableCardCount(album, copy) < 1) {
      return { ok: false, reason: 'No spare copy at this rank.' };
    }
    sockets[slot] = { ...copy };
  } else {
    delete sockets[slot];
  }
  return { ok: true, state: { ...p, monsterAlbum: { ...album, sockets: { ...album.sockets, [troopId]: sockets } } } };
}

export function fuseMonsterCards(p: Progression, copy: CardCopy): Applied | Rejection {
  if ((copy.rank !== 1 && copy.rank !== 2) || availableCardCount(p.monsterAlbum, copy) < CARD_FUSION_COST) {
    return { ok: false, reason: 'Fusion requires three spare copies of the same card and rank below 3★.' };
  }
  const rank = copy.rank === 1 ? 2 : 3;
  const remaining = adjustCount(p.monsterAlbum, copy, -CARD_FUSION_COST);
  return { ok: true, state: { ...p, monsterAlbum: adjustCount(remaining, { ...copy, rank }, 1) } };
}

export function cardSalvage(copy: CardCopy): Materials {
  const factor = [0, 1, 3, 9][copy.rank];
  const rarity = getMonsterCard(copy.monsterId)?.rarity;
  return {
    cyanCrystal: factor * (rarity === 'rare' ? 1 : 2),
    purpleCrystal: rarity === 'legendary' ? factor : 0,
  };
}

export function dismantleMonsterCard(p: Progression, copy: CardCopy): Applied | Rejection {
  if (!CARD_RANKS.includes(copy.rank) || availableCardCount(p.monsterAlbum, copy) < 1) {
    return { ok: false, reason: 'No spare copy at this rank.' };
  }
  const reward = cardSalvage(copy);
  return {
    ok: true,
    state: {
      ...p,
      monsterAlbum: adjustCount(p.monsterAlbum, copy, -1),
      materials: {
        cyanCrystal: p.materials.cyanCrystal + reward.cyanCrystal,
        purpleCrystal: p.materials.purpleCrystal + reward.purpleCrystal,
      },
    },
  };
}

export function applyMonsterAlbumStats(
  stats: CombatStats, album: MonsterAlbumSave, troopId: string, equipped?: Partial<Record<EquipSlot, string>>,
): void {
  const passives = new Set<MonsterCardId>();
  for (const slot of EQUIP_SLOTS) {
    const copy = album.sockets[troopId]?.[slot];
    const itemId = equipped?.[slot];
    if (!itemId || !copy) continue;
    const card = getMonsterCard(copy.monsterId);
    if (!card || getEquipmentDef(itemId)?.kind !== card.slot || card.slot !== slotToEquipKind(slot)) continue;
    for (const key of EQUIP_STAT_KEYS) {
      const stat = key === 'armorFlat' ? 'def' : key;
      stats[stat] = (stats[stat] ?? 0) + (card.stats[copy.rank][key] ?? 0);
    }
    passives.add(copy.monsterId);
  }
  if (passives.size) stats.monsterCardPassives = [...passives];

  const totals = new Map<CodexStat, number>();
  for (const id of album.unlocked) {
    const bonus = getMonsterCard(id)?.codex;
    if (bonus) totals.set(bonus.stat, (totals.get(bonus.stat) ?? 0) + bonus.percent);
  }
  for (const [stat, percent] of totals) {
    stats[stat] += stat === 'attackSpeedPct' || stat === 'castSpeedPct'
      ? percent
      : stats[stat] * percent / (stat === 'recoveryMs' ? -100 : 100);
  }
}
