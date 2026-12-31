import { classBoxCharacterId, isExclusiveClass, type RandomClassBoxId } from './classBoxCatalog';
import { canRecruit, grantClass, type GachaTierId } from './gacha';
import type { Applied, Progression, Rejection } from './progression';

export function classBoxTier(classId: string): GachaTierId {
  return isExclusiveClass(classId) ? 'mythic' : 'common';
}

function decrement(items: Progression['items'], id: string): Progression['items'] {
  const next = { ...items };
  if (next[id] === 1) delete next[id];
  else next[id]--;
  return next;
}

export type RandomClassBoxResult =
  | (Applied & {
      classId: string;
      tier: GachaTierId;
      outcome: 'recruited' | 'shards';
      shards: number;
    })
  | Rejection;

/** Apply the server receipt once and directly recruit the rolled class (or convert duplicates to Soul Shards). */
export function creditRandomClassBox(
  p: Progression,
  boxId: RandomClassBoxId,
  openingNumber: number,
  classId: string,
  autoAddToParty = false,
): RandomClassBoxResult {
  if (openingNumber !== (p.classBoxOpenings[boxId] ?? 0) + 1) return { ok: false, reason: 'box-already-opened' };
  if (!(p.items[boxId] > 0)) return { ok: false, reason: 'missing-box' };
  if (!classBoxCharacterId(classId + '-class-box') || (boxId === 'random-exclusive-class-box' && !isExclusiveClass(classId))) {
    return { ok: false, reason: 'invalid-box-reward' };
  }
  const tier = classBoxTier(classId);
  const granted = grantClass(p, classId, tier, autoAddToParty);
  return {
    ok: true,
    classId,
    tier,
    outcome: granted.outcome === 'shards' ? 'shards' : 'recruited',
    shards: granted.shards,
    state: {
      ...granted.state,
      items: decrement(granted.state.items, boxId),
      classBoxOpenings: { ...granted.state.classBoxOpenings, [boxId]: openingNumber },
    },
  };
}

/** Legacy fallback: a named box recruits its matching class and is kept if the class cannot join. */
export function openNamedClassBox(p: Progression, itemId: string, autoAddToParty: boolean): Applied | Rejection {
  const classId = classBoxCharacterId(itemId);
  if (!classId || !(p.items[itemId] > 0)) return { ok: false, reason: 'missing-box' };
  if (!canRecruit(p, classId)) return { ok: false, reason: 'cannot-recruit' };
  const { state } = grantClass(p, classId, classBoxTier(classId), autoAddToParty);
  return { ok: true, state: { ...state, items: decrement(state.items, itemId) } };
}
