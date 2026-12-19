import { describe, expect, it } from 'vitest';
import { creditMail, parseMailAttachments } from './mail';
import { createProgression, normalizeProgression } from './progression';

const id = 'df952884-d78c-4f82-b34c-6834264dbaa8';

describe('mail attachments', () => {
  const rewards = [
    { kind: 'marks', qty: 10 },
    { kind: 'material', id: 'cyanCrystal', qty: 3 },
    { kind: 'material', id: 'purpleCrystal', qty: 7 },
    { kind: 'material', id: 'oakLog', qty: 1 },
    { kind: 'item', id: 'a-future-item', qty: 2 },
    { kind: 'item', id: 'a-future-item', qty: 1 },
    { kind: 'ticket', id: 'rite-ticket', qty: 1 },
    { kind: 'gacha-material', id: 'chilled-essence', qty: 2 },
    { kind: 'shards', qty: 5 },
  ];

  it('credits every reward type in a single save and does not credit the same mail again after reload', () => {
    const start = createProgression();
    const result = creditMail(start, id, rewards);
    expect(result).toMatchObject({
      ok: true, credited: true,
      state: {
        claimedMail: [id], marks: 10,
        materials: { cyanCrystal: 3, purpleCrystal: 7 },
        town: { goods: { oakLog: 1 } },
        items: { 'a-future-item': 3, 'rite-ticket': 1, 'chilled-essence': 2 },
        gacha: { shards: 5 },
      },
    });
    if (!result.ok) throw new Error(result.reason);
    const reloaded = normalizeProgression({ ...result.state, marks: 2 });
    expect(creditMail(reloaded, id, rewards)).toEqual({ ok: true, credited: false, state: reloaded });
    expect(start.claimedMail).toEqual([]);
    expect(start.marks).toBe(0);
  });

  it('migrates older saves with an empty receipt list and preserves their balances', () => {
    const { claimedMail: _missing, ...legacy } = createProgression();
    expect(normalizeProgression({ ...legacy, marks: 22 })).toMatchObject({ marks: 22, claimedMail: [] });
    expect(normalizeProgression({ ...legacy, claimedMail: [id, id, 1] }).claimedMail).toEqual([id]);
  });

  it.each([
    { kind: 'xp', qty: 10 }, { kind: 'troop', id: 'warden', qty: 1 }, { kind: 'skin', qty: 1 },
    { kind: 'material', id: 'missing', qty: 1 }, { kind: 'item', id: '__proto__', qty: 1 },
    { kind: 'item', id: 'constructor', qty: 1 }, { kind: 'ticket', qty: 1 },
    { kind: 'gacha-material', id: ' ', qty: 1 }, { kind: 'shards', qty: 0 },
    { kind: 'marks', qty: '1' }, { kind: 'marks', qty: 0.5 }, { kind: 'marks', qty: 1_000_001 },
    { kind: 'marks', id: 'unexpected', qty: 1 },
  ])('rejects invalid attachments in an otherwise valid reward: %o', (attachment) => {
    expect(parseMailAttachments([...rewards, attachment])).toBeNull();
    expect(creditMail(createProgression(), id, [...rewards, attachment])).toEqual({ ok: false, reason: 'invalid-attachments' });
  });
});
