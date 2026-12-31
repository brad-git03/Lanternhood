import { describe, expect, it } from 'vitest';
import { createEncounter, SETUPS, stepEncounter } from './encounter';
import { generateFields } from './fields';
import { createFieldsEncounter, stepFieldsEncounter, syncFieldCardLoadout } from './fieldsEncounter';
import { getMapConfig } from './maps';
import {
  availableCardCount,
  claimAllMonsterMilestones,
  claimMonsterMilestone,
  collectMonsterCards,
  computeAlbumCodexTotals,
  countClaimableMilestones,
  diffBestiaryProgress,
  dismantleMonsterCard,
  fuseMonsterCards,
  getCardHighestRank,
  getZoneMasteryProgress,
  isMonsterDiscovered,
  normalizeMonsterAlbum,
  recordMonsterKills,
  socketMonsterCard,
} from './monsterAlbum';
import { ALBUM_ZONES, CARD_DROP_CHANCE, MONSTER_CARDS, getZoneCards } from './monsterCards';
import { MONSTERS, rollMonsterDrops } from './monsters';
import { createProgression, normalizeProgression, unequipItem, type Applied, type Rejection } from './progression';
import { nextRandom } from './rng';
import { WARDEN_TROOP, deriveStats } from './troops';

function saved(result: Applied | Rejection) {
  if (!result.ok) throw new Error(result.reason);
  return result.state;
}

describe('Monster Album & Cards', () => {
  it('covers all 26 configured monsters across 6 zones and matches wild zone spawns', () => {
    expect(new Set(MONSTER_CARDS.map((card) => card.monsterId)).size).toBe(26);
    expect(ALBUM_ZONES).toHaveLength(6);
    for (const card of MONSTER_CARDS) {
      expect(MONSTERS[card.monsterId]).toBeDefined();
      expect(card.lore.length).toBeGreaterThan(10);
      if (card.zone === 'crypt') continue;
      const zone = getMapConfig(card.zone);
      const spawns = card.rarity === 'legendary' ? zone.bosses : zone.monsters;
      expect(spawns.some((spawn) => spawn.kind === card.monsterId)).toBe(true);
    }
  });

  it('rolls a card-only drop once when a field monster dies and tracks per-monster kills', () => {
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
    expect(fe.pendingMonsterKills).toEqual({ skeleton: 1 });
    const after = fe.cardRngState;
    stepFieldsEncounter(fe);
    expect(fe.pendingDrops).toHaveLength(1);
    expect(fe.cardRngState).toBe(after);
  });

  it('tracks Bestiary discovery, kill milestones, and bulk claiming', () => {
    let p = createProgression();
    expect(isMonsterDiscovered(p.monsterAlbum, 'earthlime')).toBe(false);
    const before = p.monsterAlbum;
    p = saved(recordMonsterKills(p, { earthlime: 10, 'hollow-regent': 1 }));
    expect(isMonsterDiscovered(p.monsterAlbum, 'earthlime')).toBe(true);
    expect(isMonsterDiscovered(p.monsterAlbum, 'hollow-regent')).toBe(true);

    const diff = diffBestiaryProgress(before, p.monsterAlbum);
    expect(diff.newlyDiscovered).toEqual(expect.arrayContaining(['earthlime', 'hollow-regent']));
    expect(diff.newlyReachedMilestones).toEqual(expect.arrayContaining([
      { monsterId: 'earthlime', kills: 10 },
      { monsterId: 'hollow-regent', kills: 1 },
    ]));
    expect(countClaimableMilestones(p.monsterAlbum)).toBe(2);

    // Unreached milestone is rejected
    expect(claimMonsterMilestone(p, 'earthlime', 50).ok).toBe(false);

    // Claim individual milestone (credits Marks, Crystals, and Album/Codex EXP)
    const marksBefore = p.marks;
    p = saved(claimMonsterMilestone(p, 'earthlime', 10));
    expect(p.marks).toBe(marksBefore + 15);
    expect(p.materials.cyanCrystal).toBe(1);
    expect(p.monsterCodex.xp).toBe(50);
    expect(claimMonsterMilestone(p, 'earthlime', 10).ok).toBe(false);

    // Claim remaining via Claim All
    p = saved(claimAllMonsterMilestones(p));
    expect(p.marks).toBe(marksBefore + 15 + 25);
    expect(p.materials.cyanCrystal).toBe(3);
    expect(p.monsterCodex.xp).toBe(200);
    expect(countClaimableMilestones(p.monsterAlbum)).toBe(0);
    expect(claimAllMonsterMilestones(p).ok).toBe(false);

    // Legacy Monster Codex kills migrate into unified Monster Album kills
    const migrated = normalizeProgression({
      ...p,
      monsterAlbum: { ...p.monsterAlbum, kills: {} },
      monsterCodex: { kills: { treant: 42 }, claimedMilestones: {}, xp: 200 },
    });
    expect(migrated.monsterAlbum.kills.treant).toBe(42);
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

  it('persists permanent highestRank after fusion and scales Codex bonus even at zero copies', () => {
    const copy = { monsterId: 'skarr', rank: 1 } as const;
    let p = saved(collectMonsterCards(createProgression(), Array(9).fill('skarr')));
    expect(p.monsterAlbum.unlocked).toEqual(['skarr']);
    expect(getCardHighestRank(p.monsterAlbum, 'skarr')).toBe(1);

    // 1★ Skarr gives -2% recovery
    expect(deriveStats(WARDEN_TROOP, p.attributes, undefined, undefined, undefined, p).recoveryMs)
      .toBe(Math.round(WARDEN_TROOP.base.recoveryMs * 0.98));

    for (let i = 0; i < 3; i++) p = saved(fuseMonsterCards(p, copy));
    expect(getCardHighestRank(p.monsterAlbum, 'skarr')).toBe(2);
    // 2★ Skarr gives -3% recovery (2 * 1.5)
    expect(deriveStats(WARDEN_TROOP, p.attributes, undefined, undefined, undefined, p).recoveryMs)
      .toBe(Math.round(WARDEN_TROOP.base.recoveryMs * 0.97));

    p = saved(fuseMonsterCards(p, { ...copy, rank: 2 }));
    expect(getCardHighestRank(p.monsterAlbum, 'skarr')).toBe(3);
    expect(fuseMonsterCards(p, { ...copy, rank: 3 }).ok).toBe(false);

    // Dismantling the 3★ copy keeps highestRank: 3 and -4% recovery permanently
    p = normalizeProgression(saved(dismantleMonsterCard(p, { ...copy, rank: 3 })));
    expect(p.monsterAlbum).toEqual({
      unlocked: ['skarr'],
      highestRank: { skarr: 3 },
      counts: {},
      kills: {},
      claimedMilestones: {},
      sockets: {},
    });
    expect(p.materials).toEqual({ cyanCrystal: 18, purpleCrystal: 9 });
    expect(deriveStats(WARDEN_TROOP, p.attributes, undefined, undefined, undefined, p).recoveryMs)
      .toBe(Math.round(WARDEN_TROOP.base.recoveryMs * 0.96));
  });

  it('activates Zone Mastery bonus when all cards in a zone are collected and normalizes legacy saves', () => {
    const legacy = normalizeMonsterAlbum({ unlocked: ['earthlime'], counts: { earthlime: { 2: 1 } }, sockets: {} });
    expect(legacy.highestRank.earthlime).toBe(2);
    expect(legacy.kills).toEqual({});

    let p = createProgression();
    const fieldsIds = getZoneCards('fields').map((c) => c.monsterId);
    p = saved(collectMonsterCards(p, fieldsIds));
    expect(getZoneMasteryProgress(p.monsterAlbum, 'fields').complete).toBe(true);
    const totals = computeAlbumCodexTotals(p.monsterAlbum);
    // Fields cards: Earthlime (+1% HP), Earthliar (+1% HP), Treant (+1% HP) + Fields Zone Mastery (+3% HP) = +6% maxHp
    expect(totals.get('maxHp')).toBe(6);
  });

  it('applies Grave Edge before flat armor in the fixed-step combat resolver', () => {
    const setup = SETUPS.find((entry) => entry.id === 'vein-guard')!;
    function firstHit(withCard: boolean) {
      const enc = createEncounter(setup, {
        seed: 42,
        skillMode: 'manual',
        heroStats: { ...WARDEN_TROOP.base, monsterCardPassives: withCard ? ['skeleton'] : undefined },
      });
      const skeleton = enc.actors.find((actor) => actor.team === 'crypt')!;
      skeleton.stats.def = 3;
      for (let tick = 0; tick < 600; tick++) {
        stepEncounter(enc);
        const event = enc.events.find((e) => e.type === 'hit' && e.attacker === 'warden');
        if (event?.type === 'hit') return event.hpLost;
      }
      throw new Error('No hit landed');
    }
    expect(firstHit(true)).toBe(firstHit(false) + 2);
  });

  it('activates Gloamroot Forest zone mastery and card passives in cardCombat', async () => {
    const { cardAttackMultiplier, cardCritDamageMultiplier, cardDefenseMultiplier, cardOutgoingAtkCutPct, onCardDamageDealt, stepCardPassives } = await import('./cardCombat');
    let p = createProgression();
    const forestIds = getZoneCards('forest').map((c) => c.monsterId);
    expect(forestIds).toEqual(['briarstalker', 'gnarlroot-sentinel', 'lanternshade', 'vaelthorn']);
    p = saved(collectMonsterCards(p, forestIds));
    expect(getZoneMasteryProgress(p.monsterAlbum, 'forest').complete).toBe(true);

    const enc = createEncounter(SETUPS[0], {
      seed: 42,
      heroStats: { ...WARDEN_TROOP.base, monsterCardPassives: ['briarstalker', 'gnarlroot-sentinel', 'lanternshade', 'vaelthorn'] },
    });
    const hero = enc.actors.find((a) => a.id === 'warden')!;
    const enemy = enc.actors.find((a) => a.team === 'crypt')!;

    stepCardPassives(enc, hero, 16);
    hero.pos = { gx: hero.pos.gx + 2, gy: hero.pos.gy };
    stepCardPassives(enc, hero, 16);
    expect(cardAttackMultiplier(enc, hero, enemy, { magic: false, projectile: false, melee: true })).toBeCloseTo(1.1);

    expect(cardDefenseMultiplier(enc, hero, { magic: false, projectile: false, melee: true, element: 'shadow' })).toBeCloseTo(0.88);
    expect(cardDefenseMultiplier(enc, hero, { magic: false, projectile: false, melee: true, element: 'fire' })).toBe(1);

    enemy.hp = Math.floor(enemy.stats.maxHp * 0.4);
    expect(cardCritDamageMultiplier(enc, hero, enemy, { magic: true, projectile: true, melee: false, critical: true })).toBeCloseTo(1.1);

    enemy.hp = 1000;
    enemy.stats = { ...enemy.stats, maxHp: 1000 };
    for (let i = 0; i < 4; i++) {
      onCardDamageDealt(enc, hero, enemy, { magic: false, projectile: false, melee: true, hpLost: 100 });
    }
    expect(enemy.hp).toBe(985);
    expect(cardOutgoingAtkCutPct(enc, enemy)).toBe(8);
  });
});
