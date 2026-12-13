import { describe, expect, it } from 'vitest';
import { createEncounter, SETUPS, stepEncounter } from './encounter';
import { generateFields } from './fields';
import { createFieldsEncounter, stepFieldsEncounter, syncFieldCardLoadout } from './fieldsEncounter';
import { getMapConfig } from './maps';
import {
  availableCardCount, collectMonsterCards, dismantleMonsterCard, fuseMonsterCards, socketMonsterCard,
} from './monsterAlbum';
import { CARD_DROP_CHANCE, MONSTER_CARDS } from './monsterCards';
import { rollMonsterDrops } from './monsters';
import { createProgression, normalizeProgression, unequipItem, type Applied, type Rejection } from './progression';
import { nextRandom } from './rng';
import { WARDEN_TROOP, deriveStats } from './troops';

function saved(result: Applied | Rejection) {
  if (!result.ok) throw new Error(result.reason);
  return result.state;
}

describe('Monster Cards', () => {
  it('matches each card to a configured monster in its wild zone', () => {
    expect(new Set(MONSTER_CARDS.map((card) => card.monsterId)).size).toBe(17);
    for (const card of MONSTER_CARDS) {
      const zone = getMapConfig(card.zone);
      const spawns = card.rarity === 'legendary' ? zone.bosses : zone.monsters;
      expect(spawns.some((spawn) => spawn.kind === card.monsterId)).toBe(true);
    }
  });

  it('rolls a card-only drop once when a field monster dies and uses an independent stream', () => {
    const fe = createFieldsEncounter(createProgression(), generateFields(42), 42);
    const skeleton = fe.encounter.actors.find((actor) => actor.monster === 'skeleton')!;
    fe.encounter.actors = [fe.encounter.actors[0], skeleton];
    // A card hit is reproducible regardless of how many random draws the loot table uses.
    fe.rngState = Array.from({ length: 100 }, (_, i) => i)
      .find((seed) => rollMonsterDrops('skeleton', seed).drops.length === 0)!;
    fe.cardRngState = Array.from({ length: 1000 }, (_, i) => i)
      .find((seed) => nextRandom(seed).value < CARD_DROP_CHANCE.rare)!;
    skeleton.state = 'dead';
    skeleton.hp = 0;
    stepFieldsEncounter(fe);
    expect(fe.pendingDrops).toEqual([expect.objectContaining({ monsterKind: 'skeleton', card: 'skeleton', drops: [] })]);
    const after = fe.cardRngState;
    stepFieldsEncounter(fe);
    expect(fe.pendingDrops).toHaveLength(1);
    expect(fe.cardRngState).toBe(after);
  });

  it('reserves copies per troop and gear slot and suppresses empty-slot stats in live fields', () => {
    const copy = { monsterId: 'earthlime', rank: 1 } as const;
    let p = createProgression();
    p.equipped = { warden: { armor: 'leather-coat' }, wizard: { armor: 'leather-coat' } };
    p = saved(collectMonsterCards(p, ['earthlime']));
    p = saved(socketMonsterCard(p, 'warden', 'armor', copy));
    expect(socketMonsterCard(p, 'wizard', 'armor', copy).ok).toBe(false);
    expect(socketMonsterCard(p, 'warden', 'weapon', copy).ok).toBe(false);
    expect(dismantleMonsterCard(p, copy).ok).toBe(false);
    p = saved(collectMonsterCards(p, ['earthlime']));
    p = saved(socketMonsterCard(p, 'wizard', 'armor', copy));
    expect(availableCardCount(p.monsterAlbum, copy)).toBe(0);
    const fe = createFieldsEncounter(p, generateFields(42), 42);
    const hero = fe.encounter.actors[0];
    expect(hero.stats.monsterCardPassives).toEqual(['earthlime']);
    p = normalizeProgression(saved(unequipItem(p, 'warden', 'armor')));
    syncFieldCardLoadout(fe, p);
    expect(hero.stats.monsterCardPassives).toBeUndefined();
    expect(availableCardCount(p.monsterAlbum, copy)).toBe(0);
    p = saved(socketMonsterCard(p, 'warden', 'armor', null));
    expect(availableCardCount(p.monsterAlbum, copy)).toBe(1);
  });

  it('uses only spare cards for fusion, saves crystals atomically and preserves the Codex at zero copies', () => {
    const copy = { monsterId: 'skarr', rank: 1 } as const;
    let p = saved(collectMonsterCards(createProgression(), Array(9).fill('skarr')));
    expect(p.monsterAlbum.unlocked).toEqual(['skarr']);
    for (let i = 0; i < 3; i++) p = saved(fuseMonsterCards(p, copy));
    p = saved(fuseMonsterCards(p, { ...copy, rank: 2 }));
    expect(fuseMonsterCards(p, { ...copy, rank: 3 }).ok).toBe(false);
    p = normalizeProgression(saved(dismantleMonsterCard(p, { ...copy, rank: 3 })));
    expect(p.monsterAlbum).toEqual({ unlocked: ['skarr'], counts: {}, sockets: {} });
    expect(p.materials).toEqual({ cyanCrystal: 18, purpleCrystal: 9 });
    expect(deriveStats(WARDEN_TROOP, p.attributes, undefined, undefined, undefined, p).recoveryMs)
      .toBe(Math.round(WARDEN_TROOP.base.recoveryMs * 0.98));
  });

  it('applies Grave Edge before flat armor in the fixed-step combat resolver', () => {
    const setup = SETUPS.find((entry) => entry.id === 'vein-guard')!;
    function firstHit(withCard: boolean) {
      const enc = createEncounter(setup, {
        seed: 42,
        heroStats: { ...WARDEN_TROOP.base, monsterCardPassives: withCard ? ['skeleton'] : undefined },
      });
      const skeleton = enc.actors.find((actor) => actor.team === 'crypt')!;
      skeleton.stats.def = 3;
      for (let tick = 0; tick < 300; tick++) {
        stepEncounter(enc);
        const event = enc.events.find((e) => e.type === 'hit' && e.attacker === 'warden');
        if (event?.type === 'hit') return event.hpLost;
      }
      throw new Error('No hit landed');
    }
    expect(firstHit(true)).toBe(firstHit(false) + 2);
  });
});
