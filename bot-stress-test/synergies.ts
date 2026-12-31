import type { Attribute, Progression, StarterHeroId } from '../src/sim/progression';
import { isShopHeroUnlocked, SHOP_OFFER_BY_ID } from '../src/sim/shop';

export interface TeamArchetype {
  id: string;
  label: string;
  starter: StarterHeroId;
  /** Ordered recruitment wishlist as party slots 2..5 unlock. */
  recruitOrder: readonly string[];
  /** Stat allocation ratios per hero role. */
  statSplit: {
    tank: Partial<Record<Attribute, number>>;
    healer: Partial<Record<Attribute, number>>;
    caster: Partial<Record<Attribute, number>>;
    agile: Partial<Record<Attribute, number>>;
    melee: Partial<Record<Attribute, number>>;
  };
}

export const TEAM_ARCHETYPES: readonly TeamArchetype[] = [
  {
    id: 'vanguard-balance',
    label: 'Vanguard Balance (Tank + Healer + Mage + Ranger)',
    starter: 'warden',
    recruitOrder: ['priest', 'wizard', 'archer', 'crusader', 'aegis-sage', 'bard', 'reaper'],
    statSplit: {
      tank: { vit: 0.45, str: 0.45, agi: 0.1 },
      healer: { int: 0.55, vit: 0.35, dex: 0.1 },
      caster: { int: 0.6, vit: 0.25, dex: 0.15 },
      agile: { dex: 0.5, agi: 0.25, vit: 0.25 },
      melee: { str: 0.5, vit: 0.35, agi: 0.15 },
    },
  },
  {
    id: 'arcane-sustain',
    label: 'Arcane Sustain (Tank + Mage + Healer + Sage)',
    starter: 'wizard',
    recruitOrder: ['warden', 'priest', 'aegis-sage', 'druid', 'bard', 'alchemist', 'reaper'],
    statSplit: {
      tank: { vit: 0.5, str: 0.4, agi: 0.1 },
      healer: { int: 0.55, vit: 0.35, dex: 0.1 },
      caster: { int: 0.65, vit: 0.2, dex: 0.15 },
      agile: { dex: 0.5, agi: 0.25, vit: 0.25 },
      melee: { str: 0.5, vit: 0.35, agi: 0.15 },
    },
  },
  {
    id: 'holy-bastion',
    label: 'Holy Bastion (Double Frontline + Priest + Druid)',
    starter: 'priest',
    recruitOrder: ['warden', 'crusader', 'druid', 'wizard', 'aegis-sage', 'archer', 'reaper'],
    statSplit: {
      tank: { vit: 0.5, str: 0.4, agi: 0.1 },
      healer: { int: 0.5, vit: 0.4, dex: 0.1 },
      caster: { int: 0.6, vit: 0.25, dex: 0.15 },
      agile: { dex: 0.5, agi: 0.25, vit: 0.25 },
      melee: { str: 0.5, vit: 0.35, agi: 0.15 },
    },
  },
  {
    id: 'shadow-bruiser',
    label: 'Shadow Bruiser (Rogue + Tank + Healer + Brawler)',
    starter: 'rogue',
    recruitOrder: ['warden', 'priest', 'brawler', 'fencer', 'ninja', 'bard', 'reaper'],
    statSplit: {
      tank: { vit: 0.45, str: 0.45, agi: 0.1 },
      healer: { int: 0.55, vit: 0.35, dex: 0.1 },
      caster: { int: 0.6, vit: 0.25, dex: 0.15 },
      agile: { dex: 0.45, agi: 0.3, vit: 0.25 },
      melee: { str: 0.5, vit: 0.3, agi: 0.2 },
    },
  },
  {
    id: 'ranger-control',
    label: 'Ranger Control (Tank + Healer + Archer + Bard)',
    starter: 'warden',
    recruitOrder: ['priest', 'archer', 'bard', 'gunner', 'druid', 'wizard', 'reaper'],
    statSplit: {
      tank: { vit: 0.5, str: 0.4, agi: 0.1 },
      healer: { int: 0.55, vit: 0.35, dex: 0.1 },
      caster: { int: 0.6, vit: 0.25, dex: 0.15 },
      agile: { dex: 0.55, agi: 0.2, vit: 0.25 },
      melee: { str: 0.5, vit: 0.35, agi: 0.15 },
    },
  },
];

export function archetypeForBot(botIndex: number): TeamArchetype {
  return TEAM_ARCHETYPES[botIndex % TEAM_ARCHETYPES.length];
}

export function heroArchetypeRole(heroId: string): keyof TeamArchetype['statSplit'] {
  if (heroId === 'warden' || heroId === 'crusader') return 'tank';
  if (heroId === 'priest' || heroId === 'druid') return 'healer';
  if (heroId === 'wizard' || heroId === 'aegis-sage' || heroId === 'alchemist' || heroId === 'bard') return 'caster';
  if (heroId === 'rogue' || heroId === 'archer' || heroId === 'gunner' || heroId === 'ninja') return 'agile';
  return 'melee';
}

export function pickNextSynergyRecruit(p: Progression, archetype: TeamArchetype): { id: string; price: number } | null {
  for (const id of archetype.recruitOrder) {
    if (p.activeParty.includes(id)) continue;
    const offer = SHOP_OFFER_BY_ID[id];
    if (!offer) continue;
    if (!isShopHeroUnlocked(p, id)) continue;
    return { id, price: offer.price };
  }
  return null;
}

export function marksReserveForNextHero(p: Progression, archetype: TeamArchetype): number {
  const next = pickNextSynergyRecruit(p, archetype);
  if (next) return next.price;
  // Reserve 80 Marks if a future party slot will open soon
  return p.activeParty.length < 5 ? 80 : 0;
}
