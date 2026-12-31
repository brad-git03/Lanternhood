import { describe, expect, it } from 'vitest';
import { hasExclusiveTransition } from '../vfx/gacha/shared/transitionRenderer';
import '../vfx/gacha/exclusiveCatalog';
import { EXCLUSIVE_CLASS_IDS } from './classBoxCatalog';
import { creditRandomClassBox, openNamedClassBox } from './classBoxes';
import { DEFAULT_DEV_CONFIG } from './devConfig';
import { creditMail } from './mail';
import { createProgression, normalizeProgression } from './progression';
import { buyShopTroop, isShopClassListed } from './shop';

const boxId = 'random-exclusive-class-box';
const mailId = '12345678-1234-1234-1234-123456789abc';

describe('class boxes', () => {
  it('claims the mail attachment once, recruits directly, and converts duplicates to Soul Shards', () => {
    const claim = creditMail(createProgression(), mailId, [{ kind: 'item', id: boxId, qty: 2 }]);
    if (!claim.ok) throw new Error(claim.reason);
    expect(creditMail(claim.state, mailId, [{ kind: 'item', id: boxId, qty: 2 }])).toMatchObject({ credited: false });

    const first = creditRandomClassBox(claim.state, boxId, 1, 'fencer', false);
    if (!first.ok) throw new Error(first.reason);
    expect(first.state.items[boxId]).toBe(1);
    expect(first.state.items['fencer-class-box']).toBeUndefined();
    expect(first.state.hiredTroops.fencer).toBe(1);
    expect(first.outcome).toBe('recruited');
    expect(first.shards).toBe(0);

    const reloaded = normalizeProgression(first.state);
    expect(creditRandomClassBox(reloaded, boxId, 1, 'fencer')).toEqual({ ok: false, reason: 'box-already-opened' });
    expect(creditRandomClassBox(reloaded, boxId, 2, 'archer')).toEqual({ ok: false, reason: 'invalid-box-reward' });

    // Opening a second box that rolls the already-owned class awards Soul Shards
    const dupe = creditRandomClassBox(reloaded, boxId, 2, 'fencer', false);
    if (!dupe.ok) throw new Error(dupe.reason);
    expect(dupe.state.items[boxId]).toBeUndefined();
    expect(dupe.outcome).toBe('shards');
    expect(dupe.shards).toBeGreaterThan(0);
    expect(dupe.state.gacha.shards).toBe(reloaded.gacha.shards + dupe.shards);
  });

  it('allows standard and lucky exclusive rolls from random-class-box', () => {
    const p = createProgression();
    p.items['random-class-box'] = 2;

    const std = creditRandomClassBox(p, 'random-class-box', 1, 'archer', false);
    if (!std.ok) throw new Error(std.reason);
    expect(std.tier).toBe('common');
    expect(std.outcome).toBe('recruited');
    expect(std.state.hiredTroops.archer).toBe(1);

    const lucky = creditRandomClassBox(std.state, 'random-class-box', 2, 'cryomancer', false);
    if (!lucky.ok) throw new Error(lucky.reason);
    expect(lucky.tier).toBe('mythic');
    expect(lucky.outcome).toBe('recruited');
    expect(lucky.state.hiredTroops.cryomancer).toBe(1);
  });

  it('recruits legacy named class boxes and preserves duplicates that cannot be used', () => {
    const p = createProgression();
    p.items['fencer-class-box'] = 2;
    const result = openNamedClassBox(p, 'fencer-class-box', false);
    if (!result.ok) throw new Error(result.reason);
    expect(result.state.items['fencer-class-box']).toBe(1);
    expect(result.state.hiredTroops.fencer).toBe(1);
    expect(result.state.activeParty).toEqual(p.activeParty);
    expect(openNamedClassBox(result.state, 'fencer-class-box', false)).toEqual({ ok: false, reason: 'cannot-recruit' });
  });

  it('hides exclusive offers and restores purchases with the admin setting', () => {
    const config = { ...DEFAULT_DEV_CONFIG, bypassRankHeroGates: true };
    const p = { ...createProgression(), marks: 5_000 };
    for (const id of EXCLUSIVE_CLASS_IDS) {
      expect(isShopClassListed(id, config)).toBe(false);
      expect(buyShopTroop(p, id, false, config)).toEqual({ ok: false, reason: 'unknown-offer' });
      expect(isShopClassListed(id, { ...config, exclusiveClassShopOpen: true })).toBe(true);
    }
    expect(buyShopTroop(p, 'fencer', false, { ...config, exclusiveClassShopOpen: true }).ok).toBe(true);
    expect(buyShopTroop(p, 'archer', false, config).ok).toBe(true);
  });

  it('registers a custom PixelFX exclusive transition for every exclusive class ID', () => {
    for (const id of EXCLUSIVE_CLASS_IDS) {
      expect(hasExclusiveTransition(id)).toBe(true);
    }
  });
});
