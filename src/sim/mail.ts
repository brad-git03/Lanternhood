import { addLootItems, addTownGoods, GOODS, type Applied, type Materials, type Progression, type Rejection } from './progression';
import type { GoodsId } from './townWork';

export const MAIL_CATEGORIES = {
  'in-game': { label: 'In-game', icon: '⚑' },
  system: { label: 'System', icon: '⚙' },
  admin: { label: 'Admin', icon: '✦' },
} as const;
export type MailCategory = keyof typeof MAIL_CATEGORIES;

const CRYSTALS = ['cyanCrystal', 'purpleCrystal'] as const satisfies readonly (keyof Materials)[];
export const MAIL_MATERIALS = [...CRYSTALS, ...GOODS];
export const MATERIAL_LABELS: Record<keyof Materials | GoodsId, string> = {
  cyanCrystal: 'Cyan crystals', purpleCrystal: 'Purple crystals',
  redHerb: 'Red herbs', blueHerb: 'Blue herbs', woodLog: 'Wood', oakLog: 'Oak logs',
  salmon: 'Salmon', goldSalmon: 'Gold salmon',
};

export const MAIL_ATTACHMENT_KINDS = {
  marks: 'Grave Marks',
  material: 'Material or crystal',
  item: 'Bag item',
  shards: 'Soul Shards',
  ticket: 'Summon ticket',
  'gacha-material': 'Gacha material',
} as const;
type BagRewardKind = 'item' | 'ticket' | 'gacha-material';
export type MailAttachment = { qty: number } & (
  { kind: 'marks' | 'shards' } |
  { kind: 'material'; id: keyof typeof MATERIAL_LABELS } |
  { kind: BagRewardKind; id: string }
);

export const MAX_MAIL_ATTACHMENTS = 20;
export const MAX_MAIL_QUANTITY = 1_000_000;
export const MAIL_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseMailAttachments(raw: unknown): MailAttachment[] | null {
  if (!Array.isArray(raw) || raw.length > MAX_MAIL_ATTACHMENTS) return null;
  const attachments: MailAttachment[] = [];
  for (const value of raw) {
    if (!value || typeof value !== 'object') return null;
    const { kind, id, qty } = value;
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_MAIL_QUANTITY) return null;
    if (kind === 'marks' || kind === 'shards') {
      if (id !== undefined) return null;
      attachments.push({ kind, qty });
    } else if (kind === 'material' && MAIL_MATERIALS.includes(id)) {
      attachments.push({ kind, qty, id });
    } else if ((kind === 'item' || kind === 'ticket' || kind === 'gacha-material')
      && typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,119}$/.test(id) && id !== 'constructor') {
      attachments.push({ kind, qty, id });
    } else {
      return null;
    }
  }
  return attachments;
}

/** Commit the reward and its receipt in the same save transaction. */
export function creditMail(p: Progression, mailId: string, raw: unknown): Applied<{ credited: boolean }> | Rejection {
  if (!MAIL_UUID.test(mailId)) return { ok: false, reason: 'invalid-mail' };
  if (p.claimedMail.includes(mailId)) return { ok: true, state: p, credited: false };
  const rewards = parseMailAttachments(raw);
  if (!rewards?.length) return { ok: false, reason: 'invalid-attachments' };

  let state = { ...p, materials: { ...p.materials }, gacha: { ...p.gacha } };
  const items: Record<string, number> = {};
  const goods: Partial<Record<GoodsId, number>> = {};
  for (const reward of rewards) {
    const { qty } = reward;
    if (reward.kind === 'marks') state.marks += qty;
    else if (reward.kind === 'shards') state.gacha.shards += qty;
    else if (reward.kind === 'material') {
      const { id } = reward;
      if (id === 'cyanCrystal' || id === 'purpleCrystal') state.materials[id] += qty;
      else goods[id] = (goods[id] ?? 0) + qty;
    } else if ('id' in reward) {
      items[reward.id] = (items[reward.id] ?? 0) + qty;
    }
  }
  const town = addTownGoods(state, goods);
  if (town.ok) state = town.state;
  const bag = addLootItems(state, items);
  if (bag.ok) state = bag.state;
  return { ok: true, credited: true, state: { ...state, claimedMail: [...state.claimedMail, mailId] } };
}
