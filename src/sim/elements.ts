// Elemental properties: the attack-vs-target damage table, endowment rules and labels.
// Pure simulation data (no Phaser). All element assignments in the configs are provisional.

export const ELEMENTS = [
  'neutral', 'water', 'earth', 'fire', 'wind', 'poison', 'holy', 'shadow', 'ghost', 'undead',
] as const;

export type Element = (typeof ELEMENTS)[number];
export type ElementResistancePct = Partial<Record<Element, number>>;
export const EQUIPMENT_ELEMENT_RESISTANCE_CAP_PCT = 20;

/** Skills may also be Forced Neutral: never endowed by a weapon element. */
export type SkillElement = Element | 'forcedNeutral';

type Row = Record<Element, number>;

function row(...pct: number[]): Row {
  return Object.fromEntries(ELEMENTS.map((e, i) => [e, pct[i]])) as Row;
}

/**
 * Damage percentage, indexed `[targetElement][attackElement]`.
 * Rows are the target's property, columns are the attacking property, in `ELEMENTS` order:
 *                 neu  wat  ear  fir  win  poi  hol  sha  gho  und
 */
export const ELEMENT_TABLE: Readonly<Record<Element, Row>> = {
  neutral: row(100, 100, 100, 100, 100, 100, 100, 100, 70, 100),
  water: row(100, 25, 100, 90, 175, 100, 100, 100, 100, 100),
  earth: row(100, 100, 25, 150, 90, 125, 100, 100, 100, 100),
  fire: row(100, 150, 90, 25, 100, 125, 100, 100, 100, 100),
  wind: row(100, 90, 150, 100, 25, 125, 100, 100, 100, 100),
  poison: row(100, 100, 100, 100, 100, 0, 100, 50, 100, 50),
  holy: row(100, 75, 75, 75, 75, 75, 0, 125, 75, 100),
  shadow: row(100, 100, 100, 100, 100, 50, 125, 0, 75, 0),
  ghost: row(70, 100, 100, 100, 100, 100, 100, 100, 125, 100),
  undead: row(100, 100, 100, 125, 100, 0, 150, 0, 100, 0),
};

export function elementPct(attack: Element, target: Element): number {
  return ELEMENT_TABLE[target][attack];
}

export function elementMultiplier(attack: Element, target: Element): number {
  return elementPct(attack, target) / 100;
}

export function isElement(value: unknown): value is Element {
  return typeof value === 'string' && (ELEMENTS as readonly string[]).includes(value);
}

export function isSkillElement(value: unknown): value is SkillElement {
  return value === 'forcedNeutral' || isElement(value);
}

/** Neutral attacks take the weapon's element (endow); Forced Neutral never does; other elements stay. */
export function resolveAttackElement(skillElement: SkillElement | undefined, weaponElement?: Element): Element {
  if (skillElement === 'forcedNeutral') return 'neutral';
  if (!skillElement || skillElement === 'neutral') return weaponElement ?? 'neutral';
  return skillElement;
}

export const ELEMENT_LABELS: Readonly<Record<SkillElement, string>> = {
  neutral: 'Neutral',
  water: 'Water',
  earth: 'Earth',
  fire: 'Fire',
  wind: 'Wind',
  poison: 'Poison',
  holy: 'Holy',
  shadow: 'Shadow',
  ghost: 'Ghost',
  undead: 'Undead',
  forcedNeutral: 'Forced Neutral',
};

/** Elements of monster and boss spells that hit troops. Anything unlisted uses the monster's attack element. */
export const MONSTER_SKILL_ELEMENTS: Readonly<Record<string, Element>> = {
  'serpent-fire': 'fire',
  'serpent-ice': 'water',
  'solar-rupture': 'fire',
  'glacial-shatter': 'water',
  'absolute-zero': 'water',
  'phantom-reap': 'shadow',
  'chains-of-damnation': 'shadow',
  'soul-harvest': 'shadow',
  'eclipse-of-the-damned': 'shadow',
  'glacial-quake': 'water',
  'sporefall-bloom': 'poison',
  'void-singularity': 'ghost',
  'amber-pyre-rupture': 'shadow',
};
