import type { Location } from './overworld';

/** Map-specific tips prioritized when loading into a matching destination. */
const LOCATION_TIPS: Partial<Record<Location, readonly string[]>> = {
  home: [
    'Build and upgrade structures at Home to expand your party and passive economy.',
    'Check your Adventurer Journal whenever a golden badge appears to claim rank rewards.',
    'Deploy workers from Home or Town to keep herbs, ore, and lumber flowing.',
  ],
  crypt: [
    'After clearing a Crypt level, deploy miners to harvest cyan and purple crystals for skill upgrades.',
    'Each Crypt level has waves leading to a mini-boss — HP carries over between waves.',
    'Defeated in the Crypt? Invest Grave Marks into Training and upgrade skills before retrying.',
  ],
  town: [
    'Visit Lanternhold to assign farmers to the Herb Field and Oak Grove and talk to quest NPCs.',
    'The Blacksmith in Town can refine your weapons and armor to boost Combat Power.',
  ],
  steppetown: [
    'Steppe Town is a safe desert hub — regroup, manage your party, and prepare for Sunscar Steppe.',
  ],
  frostveiltown: [
    'Frostveil Town shelters adventurers pushing into the frozen Frostveil Tundra.',
  ],
  fields: [
    'Emberstead Fields is a great place to farm early monster cards, gear drops, and XP.',
    'Higher wild stages scale enemy strength and drop rates — push deeper once your party clears comfortably.',
  ],
  forest: [
    'Gloamroot Forest hides tougher woodland foes — keep a healer or shielder in your formation.',
  ],
  steppe: [
    'Watch your footing around oases and sandstone ruins in Sunscar Steppe as roaming packs converge.',
  ],
  mirewood: [
    'In Mirewood Fen, wooden boardwalks let your party cross the deep bog safely.',
  ],
  frostveil: [
    'Frostveil Tundra enemies hit hard — elemental counters and defensive skills make a big difference.',
  ],
  bossraid: [
    'Boss Raids reward rare loot and monster cards — tune your party formation and elements before engaging.',
    'Watch for heavy boss windups: defensive skills like Lantern Guard and Sanctuary soak massive bursts.',
  ],
  guildwar: [
    'In Guild War, balanced teams with frontline tanks, AoE casters, and healers hold out longest.',
  ],
};

/** General gameplay tips grounded in The Last Lantern's systems. */
const GENERAL_TIPS: readonly string[] = [
  'Elemental advantages deal bonus damage — match your party skills against tough bosses.',
  'Spend Cyan and Purple Crystals in Skill Troops to boost skill power by +15% per level.',
  'Train with Grave Marks to earn XP and unlock stat points shared across your troops.',
  'Equipment drops can roll random bonus options — check your Bag for stronger upgrades.',
  'Collect Monster Cards from wild maps and bosses to unlock permanent Bestiary bonuses.',
  'Activate EXP or Drop Manuals from your Bag before farming wild stages to multiply gains.',
  'Adjust your party formation so melee tanks hold the front while casters and archers stay safe.',
  'AGI speeds up attack cycles, INT powers magic attacks, and DEX accelerates cast speed.',
  'Sign in with a verified account to sync your progress automatically between web and Android.',
  'Use the Lantern Rite altar to summon new hero classes, rare skins, and high-tier gear.',
  'Your Priest automatically casts Mend when an ally drops low and Sanctuary against heavy hits.',
  'Warden skills like Sweeping Cut trigger automatically when multiple enemies crowd in reach.',
  'Wizard’s Storm Rain targets enemy clusters — pair it with a frontline tank to group foes.',
  'Pause or step combat in the Crypt anytime to inspect buffs, damage numbers, and cooldowns.',
  'Refining gear at the Blacksmith increases base stats — prioritize your main damage dealers first.',
  'Check the World Map to track stage progress, boss unlocks, and monster drops per region.',
];

function shuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Returns a shuffled rotation of tips for `where`, placing any location-specific
 * tips first so the player immediately sees relevant advice.
 */
export function getTipsForLocation(where: Location): string[] {
  const specific = shuffle(LOCATION_TIPS[where] ?? []);
  const general = shuffle(GENERAL_TIPS);
  return [...specific, ...general];
}
