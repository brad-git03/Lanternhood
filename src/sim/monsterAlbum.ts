import { CHARACTERS } from './characters';
import { EQUIP_SLOTS, getEquipmentDef, slotToEquipKind, type EquipSlot } from './equipment';
import type { CombatStats } from './characters';
import {
  ALBUM_ZONES,
  CARD_FUSION_COST,
  CARD_RANKS,
  CODEX_RANK_MULTIPLIER,
  MONSTER_CARDS,
  getKillMilestones,
  getMonsterCard,
  getZoneCards,
  type AlbumZoneId,
  type CardRank,
  type CodexStat,
  type MonsterCardId,
} from './monsterCards';
import { MONSTERS, type MonsterKind } from './monsters';
import type { Applied, Materials, Progression, Rejection } from './progression';

export interface CardCopy {
  monsterId: MonsterCardId;
  rank: CardRank;
}

export interface MonsterAlbumSave {
  unlocked: MonsterCardId[];
  highestRank: Partial<Record<MonsterCardId, CardRank>>;
  counts: Partial<Record<MonsterCardId, Partial<Record<CardRank, number>>>>;
  kills: Partial<Record<MonsterKind, number>>;
  claimedMilestones: Partial<Record<MonsterCardId, number[]>>;
  sockets: Record<string, Partial<Record<EquipSlot, CardCopy>>>;
}

export function createMonsterAlbum(): MonsterAlbumSave {
  return {
    unlocked: [],
    highestRank: {},
    counts: {},
    kills: {},
    claimedMilestones: {},
    sockets: {},
  };
}

export function normalizeMonsterAlbum(raw: unknown): MonsterAlbumSave {
  const album = createMonsterAlbum();
  if (!raw || typeof raw !== 'object') return album;
  const saved = raw as Partial<MonsterAlbumSave>;
  const unlocked = Array.isArray(saved.unlocked) ? saved.unlocked : [];
  for (const card of MONSTER_CARDS) {
    const { monsterId } = card;
    const counts = saved.counts?.[monsterId];
    const valid: Partial<Record<CardRank, number>> = {};
    let maxCountRank: CardRank | undefined;
    for (const rank of CARD_RANKS) {
      const count = counts?.[rank];
      if (count && count > 0 && Number.isSafeInteger(count)) {
        valid[rank] = count;
        maxCountRank = rank;
      }
    }
    if (Object.keys(valid).length) album.counts[monsterId] = valid;

    const savedRank = saved.highestRank?.[monsterId];
    const validSavedRank = savedRank && CARD_RANKS.includes(savedRank) ? savedRank : undefined;
    const isUnlocked = Boolean(album.counts[monsterId] || validSavedRank || unlocked.includes(monsterId));
    if (isUnlocked) {
      album.unlocked.push(monsterId);
      const best = Math.max(1, validSavedRank ?? 1, maxCountRank ?? 1) as CardRank;
      album.highestRank[monsterId] = best;
    }

    const killCount = saved.kills?.[monsterId];
    if (typeof killCount === 'number' && Number.isSafeInteger(killCount) && killCount > 0) {
      album.kills[monsterId] = killCount;
    }

    const rawClaimed = saved.claimedMilestones?.[monsterId];
    if (Array.isArray(rawClaimed)) {
      const validThresholds = new Set(getKillMilestones(card).map((m) => m.kills));
      const cleaned = [...new Set(rawClaimed.filter((k): k is number => typeof k === 'number' && validThresholds.has(k)))].sort((a, b) => a - b);
      if (cleaned.length) album.claimedMilestones[monsterId] = cleaned;
    }
  }
  if (saved.kills && typeof saved.kills === 'object') {
    for (const [id, killCount] of Object.entries(saved.kills)) {
      if (Object.hasOwn(MONSTERS, id) && typeof killCount === 'number' && Number.isSafeInteger(killCount) && killCount > 0) {
        album.kills[id as MonsterKind] = killCount;
      }
    }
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

export function getCardHighestRank(album: MonsterAlbumSave, monsterId: MonsterCardId): CardRank | 0 {
  if (album.highestRank[monsterId]) return album.highestRank[monsterId]!;
  return album.unlocked.includes(monsterId) ? 1 : 0;
}

export function isMonsterDiscovered(album: MonsterAlbumSave, monsterId: MonsterCardId): boolean {
  return (album.kills[monsterId] ?? 0) > 0 || album.unlocked.includes(monsterId);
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
  let unlocked = album.unlocked;
  let highestRank = album.highestRank;
  for (const monsterId of drops) {
    if (!getMonsterCard(monsterId)) continue;
    album = adjustCount(album, { monsterId, rank: 1 }, 1);
    if (!unlocked.includes(monsterId)) unlocked = [...unlocked, monsterId];
    if (!highestRank[monsterId]) highestRank = { ...highestRank, [monsterId]: 1 };
  }
  return { ok: true, state: { ...p, monsterAlbum: { ...album, unlocked, highestRank } } };
}

export function recordMonsterKills(
  p: Progression,
  killsByKind: Partial<Record<MonsterKind, number>>,
): Applied {
  const entries = Object.entries(killsByKind).filter(
    ([id, count]) => Object.hasOwn(MONSTERS, id) && typeof count === 'number' && Number.isSafeInteger(count) && count > 0,
  ) as [MonsterKind, number][];
  if (!entries.length) return { ok: true, state: p };

  const kills = { ...p.monsterAlbum.kills };
  for (const [monsterId, count] of entries) {
    kills[monsterId] = (kills[monsterId] ?? 0) + count;
  }
  return {
    ok: true,
    state: { ...p, monsterAlbum: { ...p.monsterAlbum, kills } },
  };
}

export interface BestiaryKillDelta {
  newlyDiscovered: MonsterCardId[];
  newlyReachedMilestones: Array<{ monsterId: MonsterCardId; kills: number }>;
}

/** Computes newly discovered entries and newly reached kill milestones between two album states. */
export function diffBestiaryProgress(before: MonsterAlbumSave, after: MonsterAlbumSave): BestiaryKillDelta {
  const newlyDiscovered: MonsterCardId[] = [];
  const newlyReachedMilestones: Array<{ monsterId: MonsterCardId; kills: number }> = [];
  for (const card of MONSTER_CARDS) {
    const id = card.monsterId;
    const prevKills = before.kills[id] ?? 0;
    const nextKills = after.kills[id] ?? 0;
    if (nextKills <= prevKills) continue;
    if (!isMonsterDiscovered(before, id) && isMonsterDiscovered(after, id)) {
      newlyDiscovered.push(id);
    }
    const claimed = after.claimedMilestones[id] ?? [];
    for (const m of getKillMilestones(card)) {
      if (prevKills < m.kills && nextKills >= m.kills && !claimed.includes(m.kills)) {
        newlyReachedMilestones.push({ monsterId: id, kills: m.kills });
      }
    }
  }
  return { newlyDiscovered, newlyReachedMilestones };
}

export function getClaimableMilestones(album: MonsterAlbumSave, monsterId: MonsterCardId): number[] {
  const card = getMonsterCard(monsterId);
  if (!card) return [];
  const kills = album.kills[monsterId] ?? 0;
  const claimed = album.claimedMilestones[monsterId] ?? [];
  return getKillMilestones(card)
    .filter((m) => kills >= m.kills && !claimed.includes(m.kills))
    .map((m) => m.kills);
}

export function countClaimableMilestones(album: MonsterAlbumSave): number {
  let total = 0;
  for (const card of MONSTER_CARDS) {
    total += getClaimableMilestones(album, card.monsterId).length;
  }
  return total;
}

export function claimMonsterMilestone(
  p: Progression,
  monsterId: MonsterCardId,
  milestoneKills: number,
): Applied | Rejection {
  const card = getMonsterCard(monsterId);
  if (!card) return { ok: false, reason: 'Unknown monster.' };
  const milestone = getKillMilestones(card).find((m) => m.kills === milestoneKills);
  if (!milestone) return { ok: false, reason: 'Invalid kill milestone.' };
  const kills = p.monsterAlbum.kills[monsterId] ?? 0;
  if (kills < milestone.kills) return { ok: false, reason: 'Kill milestone not reached yet.' };
  const prevClaimed = p.monsterAlbum.claimedMilestones[monsterId] ?? [];
  if (prevClaimed.includes(milestone.kills)) return { ok: false, reason: 'Milestone already claimed.' };

  const claimedMilestones = {
    ...p.monsterAlbum.claimedMilestones,
    [monsterId]: [...prevClaimed, milestone.kills].sort((a, b) => a - b),
  };
  return {
    ok: true,
    state: {
      ...p,
      marks: p.marks + milestone.graveMarks,
      materials: {
        cyanCrystal: p.materials.cyanCrystal + milestone.cyanCrystal,
        purpleCrystal: p.materials.purpleCrystal + milestone.purpleCrystal,
      },
      monsterCodex: {
        ...p.monsterCodex,
        xp: (p.monsterCodex?.xp ?? 0) + milestone.codexXp,
      },
      monsterAlbum: { ...p.monsterAlbum, claimedMilestones },
    },
  };
}

export function claimAllMonsterMilestones(p: Progression): Applied | Rejection {
  let graveMarks = 0;
  let codexXp = 0;
  let cyanCrystal = 0;
  let purpleCrystal = 0;
  const claimedMilestones = { ...p.monsterAlbum.claimedMilestones };
  let claimedCount = 0;

  for (const card of MONSTER_CARDS) {
    const claimable = getClaimableMilestones(p.monsterAlbum, card.monsterId);
    if (!claimable.length) continue;
    const prev = claimedMilestones[card.monsterId] ?? [];
    for (const threshold of claimable) {
      const def = getKillMilestones(card).find((m) => m.kills === threshold);
      if (!def) continue;
      graveMarks += def.graveMarks;
      codexXp += def.codexXp;
      cyanCrystal += def.cyanCrystal;
      purpleCrystal += def.purpleCrystal;
      claimedCount++;
    }
    claimedMilestones[card.monsterId] = [...prev, ...claimable].sort((a, b) => a - b);
  }

  if (claimedCount === 0) return { ok: false, reason: 'No kill milestones ready to claim.' };
  return {
    ok: true,
    state: {
      ...p,
      marks: p.marks + graveMarks,
      materials: {
        cyanCrystal: p.materials.cyanCrystal + cyanCrystal,
        purpleCrystal: p.materials.purpleCrystal + purpleCrystal,
      },
      monsterCodex: {
        ...p.monsterCodex,
        xp: (p.monsterCodex?.xp ?? 0) + codexXp,
      },
      monsterAlbum: { ...p.monsterAlbum, claimedMilestones },
    },
  };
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
  const nextRank: CardRank = copy.rank === 1 ? 2 : 3;
  const remaining = adjustCount(p.monsterAlbum, copy, -CARD_FUSION_COST);
  const fused = adjustCount(remaining, { ...copy, rank: nextRank }, 1);
  const prevBest = getCardHighestRank(fused, copy.monsterId);
  const highestRank = nextRank > prevBest
    ? { ...fused.highestRank, [copy.monsterId]: nextRank }
    : fused.highestRank;
  return { ok: true, state: { ...p, monsterAlbum: { ...fused, highestRank } } };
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

export interface ZoneMasteryProgress {
  zone: AlbumZoneId;
  collected: number;
  discovered: number;
  total: number;
  complete: boolean;
}

export function getZoneMasteryProgress(album: MonsterAlbumSave, zone: AlbumZoneId): ZoneMasteryProgress {
  const cards = getZoneCards(zone);
  let collected = 0;
  let discovered = 0;
  for (const card of cards) {
    if (album.unlocked.includes(card.monsterId)) collected++;
    if (isMonsterDiscovered(album, card.monsterId)) discovered++;
  }
  return {
    zone,
    collected,
    discovered,
    total: cards.length,
    complete: cards.length > 0 && collected === cards.length,
  };
}

export function cardCodexPercent(monsterId: MonsterCardId, rank: CardRank): number {
  const card = getMonsterCard(monsterId);
  if (!card) return 0;
  return card.codex.percent * CODEX_RANK_MULTIPLIER[rank];
}

export function computeAlbumCodexTotals(album: MonsterAlbumSave): Map<CodexStat, number> {
  const totals = new Map<CodexStat, number>();
  for (const id of album.unlocked) {
    const card = getMonsterCard(id);
    if (!card) continue;
    const rank = getCardHighestRank(album, id) || 1;
    const value = card.codex.percent * CODEX_RANK_MULTIPLIER[rank];
    totals.set(card.codex.stat, (totals.get(card.codex.stat) ?? 0) + value);
  }
  for (const zone of ALBUM_ZONES) {
    if (!getZoneMasteryProgress(album, zone.id).complete) continue;
    for (const bonus of zone.masteryBonuses) {
      totals.set(bonus.stat, (totals.get(bonus.stat) ?? 0) + bonus.percent);
    }
  }
  return totals;
}

const CARD_DIRECT_STAT_KEYS = [
  'maxHp', 'damage', 'magicAttack', 'armorFlat', 'attackSpeedPct', 'castSpeedPct', 'critChancePct',
  'critDamagePct', 'moveSpeed', 'range', 'recoveryMs', 'afterSkillDelayReductionPct',
] as const;

export function applyMonsterAlbumStats(
  stats: CombatStats, album: MonsterAlbumSave, troopId: string, equipped?: Partial<Record<EquipSlot, string>>,
): number {
  const passives = new Set<MonsterCardId>();
  let socketCastSpeedPct = 0;
  for (const slot of EQUIP_SLOTS) {
    const copy = album.sockets[troopId]?.[slot];
    const itemId = equipped?.[slot];
    if (!itemId || !copy) continue;
    const card = getMonsterCard(copy.monsterId);
    if (!card || getEquipmentDef(itemId)?.kind !== card.slot || card.slot !== slotToEquipKind(slot)) continue;
    socketCastSpeedPct += card.stats[copy.rank].castSpeedPct ?? 0;
    for (const key of CARD_DIRECT_STAT_KEYS) {
      const stat = key === 'armorFlat' ? 'def' : key;
      stats[stat] = (stats[stat] ?? 0) + (card.stats[copy.rank][key] ?? 0);
    }
    passives.add(copy.monsterId);
  }
  if (passives.size) stats.monsterCardPassives = [...passives];

  const totals = computeAlbumCodexTotals(album);
  for (const [stat, percent] of totals) {
    stats[stat] += stat === 'attackSpeedPct' || stat === 'castSpeedPct'
      ? percent
      : stats[stat] * percent / (stat === 'recoveryMs' ? -100 : 100);
  }
  return socketCastSpeedPct;
}
