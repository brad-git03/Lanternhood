import { describe, expect, it } from 'vitest';
import { ProgressionStore } from './save';
import { starterWeaponForHero } from '../sim/adventurerRank';
import { offerStock } from '../sim/shop';
import { completeGuestOnboarding, normalizeProgression, setPlayerName } from '../sim/progression';

describe('ProgressionStore save export/import', () => {
  it('round-trips a save through exportJson and importJson', async () => {
    const src = new ProgressionStore();
    await src.load();
    await src.commit((p) => setPlayerName({ ...p, marks: 777 }, 'LanternHero'));

    const exported = src.exportJson();
    const parsed = JSON.parse(exported);
    expect(parsed.format).toBe('last-lantern-save');
    expect(parsed.version).toBe(1);

    const dst = new ProgressionStore();
    await dst.load();
    const res = await dst.importJson(exported);
    expect(res).toEqual({ ok: true });
    expect(dst.state.marks).toBe(777);
    expect(dst.state.playerName).toBe('LanternHero');
    expect(dst.state.worldSeed).toBe(src.state.worldSeed);
  });

  it('rejects malformed or unrelated JSON files', async () => {
    const store = new ProgressionStore();
    await store.load();

    expect((await store.importJson('{not json')).ok).toBe(false);
    expect((await store.importJson('[]')).ok).toBe(false);
    expect((await store.importJson('{"name":"unrelated"}')).ok).toBe(false);
  });

  it('resets progression cleanly', async () => {
    const store = new ProgressionStore();
    await store.load();
    await store.commit((p) => ({ ok: true, state: { ...p, marks: 999 } }));
    expect(store.state.marks).toBe(999);

    await store.reset();
    expect(store.state.marks).toBe(0);
    expect(store.state.worldSeed).not.toBeNull();
    expect(store.state.onboarded).toBe(false);
  });

  it('completes guest onboarding with chosen starter hero and name', async () => {
    const store = new ProgressionStore();
    await store.load();
    expect(store.state.onboarded).toBe(false);

    const badName = await store.commit((p) => completeGuestOnboarding(p, 'wizard', '   '));
    expect(badName.ok).toBe(false);

    const res = await store.commit((p) => completeGuestOnboarding(p, 'wizard', 'Merlin'));
    expect(res.ok).toBe(true);
    expect(store.state.onboarded).toBe(true);
    expect(store.state.starterHeroId).toBe('wizard');
    expect(store.state.playerName).toBe('Merlin');
    expect(store.state.activeParty).toEqual(['wizard']);
  });

  it('keeps an Archer starter and its bow after a save round trip', async () => {
    const store = new ProgressionStore();
    await store.load();
    await store.commit(p => completeGuestOnboarding(p, 'archer', '  Fern  '));
    const saved = new ProgressionStore();
    await saved.load();
    await saved.importJson(store.exportJson());
    expect(saved.state).toMatchObject({
      playerName: 'Fern', starterHeroId: 'archer', activeParty: ['archer'], onboarded: true,
    });
    expect(offerStock(saved.state, 'archer')).toBe(0);
    expect(starterWeaponForHero(saved.state.starterHeroId)).toBe('yew-shortbow');
  });

  it('preserves the original Priest starter on existing saves', () => {
    const saved = normalizeProgression({
      onboarded: true, rosterOwnershipV2: true, starterHeroId: 'priest', activeParty: ['priest'],
    });
    expect(saved.starterHeroId).toBe('priest');
    expect(saved.activeParty).toEqual(['priest']);
    expect(starterWeaponForHero(saved.starterHeroId)).toBe('birch-prayer-staff');
  });

  it('treats legacy saves with progress as already onboarded', () => {
    const legacy = normalizeProgression({ marks: 50, playerName: 'OldHero' });
    expect(legacy.onboarded).toBe(true);

    const fresh = normalizeProgression({ worldSeed: 12345, onboarded: false });
    expect(fresh.onboarded).toBe(false);
  });
});
