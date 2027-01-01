import type { Cell } from './room';
import type { FieldStage } from './fieldStages';
import type { MonsterKind } from './monsters';
import type { MapId, WildMapId } from './overworld';
import type { Applied, Progression, Rejection } from './progression';

type QuizQuestion = { prompt: string; choices: readonly [string, string, string, string] };

interface LegacyDefinition {
  id: string;
  classId: string;
  className: string;
  title: string;
  npc: { id: string; name: string; map: MapId; at: Cell; landmark: string };
  map: WildMapId;
  stages: { recognition: string; hunting: string; gathering: string; quiz: string };
  hunt: readonly { monster: MonsterKind; count: number; minStage?: FieldStage; map?: WildMapId }[];
  delivery: Readonly<Record<string, number>>;
  quiz: readonly QuizQuestion[];
  recipe: { id: string; itemId: string; marks: number; items: Readonly<Record<string, number>> };
  dialogue: {
    unavailable: string; offer: string; huntComplete?: string; gathering?: string;
    failure: string; success: string; completed: string;
  };
}

export const CLASS_LEGACIES: readonly LegacyDefinition[] = [
  {
    id: 'crimson-harvester',
    classId: 'reaper',
    className: 'Reaper',
    title: 'Legacy of the Crimson Harvester',
    npc: { id: 'vareth', name: 'Vareth, the Crimson Harvester', map: 'mirewood', at: { gx: 4, gy: 18 }, landmark: 'near the western entrance' },
    map: 'mirewood',
    stages: { recognition: 'Recognition', hunting: 'Trial of Strength', gathering: 'Trial of Dedication', quiz: 'Trial of Knowledge' },
    hunt: [
      { monster: 'fen-wraith', count: 100, minStage: 4 },
      { monster: 'blightcap-brute', count: 75 },
      { monster: 'leech-crawler', count: 50, minStage: 3 },
      { monster: 'mycelion', count: 3, minStage: 5 },
    ],
    delivery: { 'mirewood-bog-stone': 2, 'amber-touched-core': 1 },
    // The first choice is correct. Attempts shuffle choice IDs, including that first choice.
    quiz: [
      {
        prompt: 'How does a Reaper fight?',
        choices: ['In melee with a scythe, trading HP for offensive skills', 'At long range with elemental spells', 'As a dedicated healer for the party', 'With ranged traps that cost no HP'],
      },
      {
        prompt: 'How is the HP cost of a sacrifice skill calculated?',
        choices: ['From the Reaper’s maximum HP, with payment leaving at least 1 HP', 'From the target’s remaining HP', 'From the Reaper’s current mana', 'From damage the Reaper took during the last attack'],
      },
      {
        prompt: 'What sets the bonus HP damage on Blood Harvest?',
        choices: ['A share of the Reaper’s maximum HP, capped by a multiple of attack damage', 'A share of the target’s current HP with no cap', 'The exact amount of HP missing from the Reaper', 'A fixed number that ignores HP and attack damage'],
      },
      {
        prompt: 'What determines healing from Blood Harvest’s lifesteal?',
        choices: ['The HP actually removed from enemies, subject to a per-cast healing cap', 'The displayed damage before shields, even when no HP is lost', 'The HP paid to cast the skill, even if it misses', 'The number of enemies in range, even if the skill does no damage'],
      },
      {
        prompt: 'How does a Reaper build Grim Momentum stacks on an enemy?',
        choices: ['Damaging non-basic skills add up to one stack per cast on each surviving target', 'Every hit of a multi-hit skill always adds a new stack', 'The Reaper gains stacks every second in combat', 'Allies give the Reaper stacks by healing them'],
      },
    ],
    recipe: {
      id: 'forge-frostveil-pale-reaper', itemId: 'frostveil-pale-reaper', marks: 100_000,
      items: { 'mirewood-bog-stone': 5, 'frostveil-glacial-stone': 3, 'amber-touched-core': 2 },
    },
    dialogue: {
      unavailable: 'Turn back, traveler. The dead have nothing to offer you.',
      offer: 'Another soul who walks between life and death? Prove yourself worthy, and I shall share the legacy of my blade.',
      failure: 'You still have much to learn. Return when you are ready.',
      success: 'You understand the price of our power. You are worthy of my legacy.',
      completed: 'My legacy is yours. The blade awaits your hand at the forge.',
    },
  },
  {
    id: 'oath-of-the-emberguard',
    classId: 'warden',
    className: 'Warden',
    title: 'Oath of the Emberguard',
    npc: { id: 'garran', name: 'Garran, the Emberguard', map: 'town', at: { gx: 22, gy: 3 }, landmark: 'near the north gate' },
    map: 'fields',
    stages: {
      recognition: 'The Guardian’s Oath',
      hunting: 'Defend the Frontier',
      gathering: 'Remnants of the Battlefield',
      quiz: 'Wisdom of the Guardian',
    },
    hunt: [
      { monster: 'skeleton', count: 100, minStage: 3 },
      { monster: 'field-boar', count: 75, minStage: 3 },
      { monster: 'moss-beetle', count: 75, minStage: 4 },
      { monster: 'two-headed-serpent', count: 1, minStage: 5 },
    ],
    delivery: { 'chipped-bone': 15, 'rusted-scrap': 10, 'verdant-rune-stone': 1 },
    quiz: [
      {
        prompt: 'What is the Warden’s primary role in battle?',
        choices: ['Fight on the front line and protect the party with defensive skills', 'Heal the party from the back line', 'Attack at long range with elemental spells', 'Avoid melee and set traps behind the party'],
      },
      {
        prompt: 'Which attribute raises both the Warden’s maximum HP and physical DEF?',
        choices: ['Vitality (VIT)', 'Strength (STR)', 'Agility (AGI)', 'Intelligence (INT)'],
      },
      {
        prompt: 'How does DEF contribute to Lantern Bulwark’s damage?',
        choices: ['It adds bonus damage capped by a multiple of the Warden’s attack damage', 'It adds damage based on the target’s DEF', 'It makes the skill ignore all enemy armor', 'It replaces the skill’s entire attack-based damage'],
      },
      {
        prompt: 'What can a critical hit from Oathblade Flurry do?',
        choices: ['Shorten Sword Slash’s remaining cooldown once per cast', 'Refresh Lantern Guard on every critical hit', 'Turn Sword Slash into a ranged spell', 'Restore all of the Warden’s HP'],
      },
      {
        prompt: 'How does the Warden’s ultimate, Trinity Severance, unfold?',
        choices: ['Two sword sweeps followed by a forward crescent wave', 'A single thrust that strikes only one enemy', 'A shield that heals nearby allies in three pulses', 'Three waves of fire falling on random enemies'],
      },
    ],
    recipe: {
      id: 'forge-emberglass-blade', itemId: 'emberglass-blade', marks: 75_000,
      items: { 'rusted-scrap': 25, 'serpent-scale': 10, 'twin-fang': 5, 'verdant-rune-stone': 2 },
    },
    dialogue: {
      unavailable: 'Stay vigilant, traveler. The roads beyond these walls are never truly safe.',
      offer: 'To carry a blade is easy. To stand between danger and those who cannot defend themselves is what makes a true Warden. Are you prepared to uphold that oath?',
      huntComplete: 'You have made the roads safer for our people. But strength alone does not forge a guardian.',
      gathering: 'Even the remnants of a forgotten battlefield may serve a greater purpose. Bring me these materials.',
      failure: 'A guardian must understand their own strength before protecting others. Reflect upon your training and return.',
      success: 'You possess both the strength and wisdom of a true guardian. Your oath is complete.',
      completed: 'The Emberglass Blade carries the fire of those who stood before you. Forge it, Guardian, and let your flame never surrender to the darkness.',
    },
  },
  {
    id: 'flame-beyond-the-frost',
    classId: 'wizard',
    className: 'Wizard',
    title: 'Flame Beyond the Frost',
    npc: { id: 'eldrin', name: 'Eldrin, the Cinder Archmage', map: 'frostveiltown', at: { gx: 31, gy: 34 }, landmark: 'beside the Alchemy House' },
    map: 'frostveil',
    stages: {
      recognition: 'The Archmage’s Invitation',
      hunting: 'Fire Against Frost',
      gathering: 'Essence of Opposing Elements',
      quiz: 'Knowledge of the Arcane',
    },
    hunt: [
      { monster: 'cryowisp', count: 150, minStage: 2 },
      { monster: 'frostback-brute', count: 100 },
      { monster: 'icicle-bat', count: 75, minStage: 3 },
      { monster: 'skarr', count: 3, minStage: 5 },
    ],
    delivery: { 'chilled-essence': 20, 'permafrost-crystal': 10, 'frostveil-glacial-stone': 2 },
    quiz: [
      {
        prompt: 'What is the Wizard’s primary role in battle?',
        choices: [
          'A ranged mage who deals single-target and area elemental magic damage from the back line',
          'A front-line tank who absorbs heavy blows with high DEF',
          'A dedicated healer who restores party HP with holy spells',
          'A melee skirmisher who trades HP to empower scythe strikes',
        ],
      },
      {
        prompt: 'Which attribute increases the Wizard’s Magic Attack (MATK) for spell damage?',
        choices: ['Intelligence (INT)', 'Strength (STR)', 'Vitality (VIT)', 'Agility (AGI)'],
      },
      {
        prompt: 'How does Firebolt deal damage to its target?',
        choices: [
          'It strikes a single target twice with Fire magic damage scaling with MATK',
          'It hits all enemies in a 4×4 area and freezes them for 1 second',
          'It restores MP to the Wizard without dealing damage',
          'It deals physical ATK damage and heals the lowest-HP ally',
        ],
      },
      {
        prompt: 'What effect can Storm Rain inflict on eligible enemies inside its area?',
        choices: [
          'Three Water-element volleys with a 20% chance to freeze each eligible target once per cast',
          'A single Fire strike that guarantees a 4-second Burn on every enemy',
          'A personal shield equal to 20% of the Wizard’s maximum HP',
          'A Wind lightning strike that restores 12 MP on every hit',
        ],
      },
      {
        prompt: 'How does the Wizard’s ultimate, Forbidden Magic: Heaven’s Wrath, unfold?',
        choices: [
          'Eight Wind lightning waves that apply Electrocution, followed by a central bolt that ignores 25% MDEF and stuns',
          'A single Fire meteor that only damages enemies afflicted by Freeze',
          'A defensive ice barrier that blocks all party damage for 5 seconds',
          'A teleport blink that heals the Wizard and resets every skill cooldown',
        ],
      },
    ],
    recipe: {
      id: 'forge-cinderheart-rod', itemId: 'cinderheart-rod', marks: 125_000,
      items: { 'permafrost-crystal': 30, 'mirage-shard': 20, 'sunscar-ember-stone': 3, 'frostveil-glacial-stone': 3 },
    },
    dialogue: {
      unavailable: 'Forgive me, traveler. My research requires concentration. Perhaps another time.',
      offer: 'Magic is more than immense destructive power. A true Wizard commands the elements even in lands where they should not exist. Show me that your flame can survive the eternal frost.',
      huntComplete: 'Impressive. Even the frozen lands could not extinguish your magic. Now, let us discover whether you understand the nature of that power.',
      gathering: 'Fire and frost are opposing forces, yet both obey the same principles of magic. Bring me their essence.',
      failure: 'Power without knowledge invites disaster. Study your magic carefully and return.',
      success: 'You understand the forces you command. Perhaps you are ready to inherit my greatest creation.',
      completed: 'Within every frozen land lies the memory of fire. Forge the Cinderheart Rod, and carry a flame that even the eternal frost cannot extinguish.',
    },
  },
  {
    id: 'melody-of-the-forgotten',
    classId: 'bard',
    className: 'Bard',
    title: 'Melody of the Forgotten',
    npc: { id: 'lyren', name: 'Lyren, the Wandering Minstrel', map: 'steppetown', at: { gx: 25, gy: 19 }, landmark: 'by the market stalls' },
    map: 'steppe',
    stages: {
      recognition: 'The Minstrel’s Invitation',
      hunting: 'Rhythm of Battle',
      gathering: 'Echoes of the Wasteland',
      quiz: 'Trial of Harmony',
    },
    hunt: [
      { monster: 'dustwisp', count: 100, minStage: 2 },
      { monster: 'dune-stalker', count: 100 },
      { monster: 'mirage-jackal', count: 75, minStage: 3 },
      { monster: 'kharok', count: 2, minStage: 5 },
    ],
    delivery: { 'sun-baked-sand-core': 20, 'mirage-shard': 10, 'chipped-bone': 15 },
    quiz: [
      {
        prompt: 'What is the Bard’s primary role in a party?',
        choices: ['Support allies with music and weaken enemies with ranged magic', 'Hold the front line with a shield and taunts', 'Deal physical damage up close with dual blades', 'Summon creatures to fight in the Bard’s place'],
      },
      {
        prompt: 'How does the Bard’s Magic Attack affect Discord and Inspiring Aura?',
        choices: ['It increases Discord’s damage and Inspiring Aura’s shield, which is capped by the ally’s maximum HP', 'It increases Discord’s damage but the shield scales only with the Bard’s physical attack', 'It lengthens both effects without changing their strength', 'It increases the shield but Discord deals a fixed amount of damage'],
      },
      {
        prompt: 'What does Battle Song grant to allies for its duration?',
        choices: ['Faster attacks and faster casting', 'More movement speed and a longer attack range', 'Higher critical damage and resistance to stuns', 'More physical and magical defense'],
      },
      {
        prompt: 'What happens when Discord’s projectile reaches an enemy that survives?',
        choices: ['The enemy temporarily deals less damage', 'The enemy temporarily takes more damage from every source', 'The enemy is forced to attack the Bard', 'The enemy loses all remaining mana'],
      },
      {
        prompt: 'What does Tempo Break do to enemies in its area?',
        choices: ['Deals magic damage and temporarily slows their attacks and casting', 'Silences their skills and drains mana without dealing damage', 'Lowers their movement speed and physical defense', 'Knocks them away and raises the Bard’s attack speed'],
      },
    ],
    recipe: {
      id: 'forge-hollowbone-lute', itemId: 'hollowbone-lute', marks: 95_000,
      items: { 'chipped-bone': 40, 'gnarled-bark': 20, 'mirage-shard': 20, 'sunscar-ember-stone': 2 },
    },
    dialogue: {
      unavailable: 'Every traveler carries a story. Perhaps someday, yours will become a song.',
      offer: 'Ah, a fellow musician! But can your melody inspire courage when the battlefield falls into chaos? Let us find out.',
      failure: 'Even the finest musicians miss a note. Listen closely and try again.',
      success: 'Wonderful! Your understanding of harmony extends far beyond ordinary music.',
      completed: 'Forge the Hollowbone Lute, and let your melody become the voice of those whose stories were forgotten.',
    },
  },
  {
    id: 'covenant-of-the-sacred-light',
    classId: 'priest',
    className: 'Priest',
    title: 'Covenant of the Sacred Light',
    npc: { id: 'seraphine', name: 'Seraphine, the Lightkeeper', map: 'town', at: { gx: 13, gy: 13 }, landmark: 'beside the plaza lantern' },
    map: 'forest',
    stages: {
      recognition: 'The Sacred Covenant',
      hunting: 'Trial of Purification',
      gathering: 'Offerings of the Sacred Light',
      quiz: 'Trial of Divine Wisdom',
    },
    hunt: [
      { monster: 'skeleton', count: 100, minStage: 3, map: 'fields' },
      { monster: 'lanternshade', count: 100, minStage: 2, map: 'forest' },
      { monster: 'hollow-hound', count: 75, minStage: 3, map: 'forest' },
      { monster: 'vaelthorn', count: 1, minStage: 5, map: 'forest' },
    ],
    delivery: { 'sprout-moss': 20, 'golden-sap': 10, 'verdant-rune-stone': 2 },
    quiz: [
      {
        prompt: 'What is the Priest’s primary role in battle?',
        choices: [
          'A back-line support mage who heals allies, shields the party, and provides holy utility',
          'A front-line tank who absorbs heavy blows with high DEF',
          'A melee striker who sacrifices HP to empower scythe attacks',
          'A ranged archer who pins enemies with physical arrows',
        ],
      },
      {
        prompt: 'Which stat directly scales the healing of Priest skills like Mend and Sanctuary?',
        choices: [
          'Magic Attack (MATK), raised by Intelligence (INT)',
          'Physical Attack (ATK), raised by Strength (STR)',
          'Physical Defense (DEF), raised by Vitality (VIT)',
          'Attack Speed (ASPD), raised by Agility (AGI)',
        ],
      },
      {
        prompt: 'How does Mend choose its target and calculate healing?',
        choices: [
          'It heals the ally with the lowest HP percentage for 6 + 100% MATK HP',
          'It heals every enemy and ally on the map for a flat 10% of max HP',
          'It only heals the Priest and never targets other party members',
          'It converts the Priest’s remaining MP into physical damage',
        ],
      },
      {
        prompt: 'What happens when Sanctuary triggers for a nearby living ally below 50% HP?',
        choices: [
          'It projects a 2.5-tile healing field for 5 seconds that restores MATK-scaled HP/s and grants 10% damage reduction',
          'It teleports the ally out of combat and resets all enemy cooldowns',
          'It stacks unlimited permanent shields on the ally until the battle ends',
          'It deals Fire damage in a 4×4 area without healing any allies',
        ],
      },
      {
        prompt: 'What protection does Guardian Angel grant to the lowest-HP living ally below 50% HP?',
        choices: [
          '20% less damage taken and 15% more healing received for 5 seconds',
          'Complete immunity to all damage for 20 seconds',
          'A 100% critical hit chance boost with no defensive effect',
          'An instant resurrection of all fallen allies at full HP',
        ],
      },
    ],
    recipe: {
      id: 'forge-sunpetal-scepter', itemId: 'sunpetal-scepter', marks: 85_000,
      items: { 'sprout-moss': 40, 'golden-sap': 25, 'verdant-rune-stone': 3, 'gloamroot-dusk-stone': 2 },
    },
    dialogue: {
      unavailable: 'May the sacred light guide your journey, traveler.',
      offer: 'To wield sacred light is to carry the responsibility of protecting others. Let us discover whether your devotion is true.',
      failure: 'The light does not abandon those who stumble. Reflect and try again.',
      success: 'Your devotion shines brightly. You are worthy of the sacred scepter.',
      completed: 'May the Sunpetal Scepter become a beacon of hope for those who fight beside you.',
    },
  },
  {
    id: 'the-venomous-path',
    classId: 'rogue',
    className: 'Rogue',
    title: 'The Venomous Path',
    npc: { id: 'nyx', name: 'Nyx, the Silent Fang', map: 'forest', at: { gx: 17, gy: 1 }, landmark: 'behind the dusk pine west of the entrance trail' },
    map: 'forest',
    stages: {
      recognition: 'Secrets of the Shadows',
      hunting: 'The Silent Hunt',
      gathering: 'Instruments of Assassination',
      quiz: 'Trial of Precision',
    },
    hunt: [
      { monster: 'briarstalker', count: 125 },
      { monster: 'hollow-hound', count: 100, minStage: 3 },
      { monster: 'wisp-owl', count: 75, minStage: 5 },
      { monster: 'vaelthorn', count: 2, minStage: 5 },
    ],
    delivery: { 'shadow-thorn-hide': 20, 'split-bone-mask': 10, 'twin-fang': 5 },
    quiz: [
      {
        prompt: 'How does a Rogue fight?',
        choices: ['As a close-range assassin using fast dagger strikes and opening up targets with Backstab', 'As a front-line guardian who shields nearby allies', 'As a ranged caster who bombards groups with spells', 'As a support fighter who heals allies through songs'],
      },
      {
        prompt: 'Which attributes help the Rogue attack faster and land critical hits more often?',
        choices: ['Agility increases attack speed, and Luck milestones increase critical chance', 'Strength increases attack speed, and Vitality milestones increase critical chance', 'Intelligence increases attack speed, and Dexterity milestones increase critical chance', 'Luck increases attack speed, and Agility milestones increase critical chance'],
      },
      {
        prompt: 'What happens when the same Rogue reapplies Venom Coating while its poison is still active?',
        choices: ['It refreshes the poison’s duration and keeps the scheduled next tick', 'It adds a separate poison that ticks alongside the first', 'It restarts the tick timer without extending the duration', 'It cancels the poison and deals all remaining damage at once'],
      },
      {
        prompt: 'What can the Rogue’s Evasion passive grant after an eligible direct critical hit?',
        choices: ['Temporary damage reduction', 'A shield for the lowest-health ally', 'A guaranteed dodge against every attack for the rest of the fight', 'A full heal and a reset of Backstab’s cooldown'],
      },
      {
        prompt: 'Which stats does Killing Intent temporarily raise?',
        choices: ['Attack speed, critical chance, and critical damage', 'Cast speed, Magic Attack, and mana regeneration', 'Movement speed, physical defense, and maximum HP', 'Attack range, Hit, and magic defense'],
      },
    ],
    recipe: {
      id: 'forge-venomfang-twin-daggers', itemId: 'venomfang-twin-daggers', marks: 100_000,
      items: { 'shadow-thorn-hide': 40, 'split-bone-mask': 25, 'twin-fang': 10, 'gloamroot-dusk-stone': 3 },
    },
    dialogue: {
      unavailable: 'You saw nothing. Keep walking.',
      offer: 'Another blade lurking in the shadows? Speed alone does not make an assassin. Show me your precision, and perhaps I shall teach you something worth knowing.',
      failure: 'One mistake is all it takes to become the hunted. Think carefully before you return.',
      success: 'Precise. Calculated. Ruthless when necessary. Perhaps you truly belong among the shadows.',
      completed: 'Forge the Venomfang Twin-Daggers. Let your enemies discover your presence only when it is already too late.',
    },
  },
  {
    id: 'fortune-favors-the-strong',
    classId: 'merchant',
    className: 'Merchant',
    title: 'Fortune Favors the Strong',
    npc: { id: 'doran', name: 'Doran, the Golden Broker', map: 'town', at: { gx: 26, gy: 9 }, landmark: 'by the market stalls' },
    map: 'steppe',
    stages: {
      recognition: 'The Golden Opportunity',
      hunting: 'Secure the Trade Routes',
      gathering: 'A Profitable Investment',
      quiz: 'Trial of Commerce',
    },
    hunt: [
      { monster: 'field-boar', count: 100, minStage: 3, map: 'fields' },
      { monster: 'moss-beetle', count: 75, minStage: 4, map: 'fields' },
      { monster: 'dune-stalker', count: 100, map: 'steppe' },
      { monster: 'kharok', count: 2, minStage: 5, map: 'steppe' },
    ],
    delivery: { 'rich-loam': 25, 'clay-core': 15, 'sunscar-ember-stone': 2 },
    quiz: [
      {
        prompt: 'What is the Merchant’s primary combat identity?',
        choices: [
          'A melee bruiser wielding a two-handed greataxe with utility debuffs and wealth-driven passives',
          'A back-line elemental mage who casts Fire and Water spells',
          'A long-range sniper who pins enemies with arrows',
          'A dedicated healer who restores party HP with holy magic',
        ],
      },
      {
        prompt: 'Which attribute primarily increases the Merchant’s physical Attack (ATK) for greataxe skills?',
        choices: ['Strength (STR)', 'Intelligence (INT)', 'Vitality (VIT)', 'Dexterity (DEX)'],
      },
      {
        prompt: 'What does the Merchant’s passive skill Greed is Good provide?',
        choices: [
          'Coats the axe for +15% physical damage with a 20% stun chance on empowered hits, and grants bonus Grave Marks on crypt victory',
          'Converts all party HP into Gold at the start of each wave',
          'Doubles cast speed for all allied mages in the party',
          'Automatically teleports the Merchant back to town when below 50% HP',
        ],
      },
      {
        prompt: 'How does Heavy Overhead interact with enemies marked by Appraise Weakness?',
        choices: [
          'It deals 220% ATK plus 25% bonus skill damage against Appraised enemies and reduces target DEF by 15% for 5 seconds',
          'It heals the Merchant for 100% of the damage dealt without affecting DEF',
          'It freezes all enemies in a 4×4 area for 3 seconds',
          'It only hits enemies that are currently stunned and deals magic damage',
        ],
      },
      {
        prompt: 'How does the Merchant’s ultimate, Grand Trade Art: Runaway Fortune, unfold?',
        choices: [
          'Launches a reinforced cart that pushes enemies and explodes on arrival or a wall, stunning and applying -25% DEF while the Merchant stays at origin',
          'Teleports the Merchant behind the farthest enemy for a single silent dagger strike',
          'Summons a thunderstorm that strikes eight times with Wind magic damage',
          'Creates a 5-second healing sanctuary that restores allies’ HP based on MATK',
        ],
      },
    ],
    recipe: {
      id: 'forge-gilded-ledger-cleaver', itemId: 'gilded-ledger-cleaver', marks: 150_000,
      items: { 'rich-loam': 40, 'clay-core': 25, 'sunscar-ember-stone': 3, 'amber-touched-core': 1 },
    },
    dialogue: {
      unavailable: "Looking for a profitable deal? I'm afraid I have nothing for you today.",
      offer: 'A fellow entrepreneur! Remember, fortune belongs to those who know when to invest and when to swing their weapon. Care to prove your worth?',
      failure: "A bad investment! Fortunately, knowledge is the only commodity I'm giving away for free.",
      success: "Excellent! You've got the strength of a warrior and the mind of a businessman. Now that's a profitable combination.",
      completed: 'Forge the Gilded Ledger Cleaver. Every fallen enemy is another opportunity, and every opportunity is another fortune waiting to be claimed!',
    },
  },
  {
    id: 'fists-of-unbroken-resolve',
    classId: 'brawler',
    className: 'Brawler',
    title: 'Fists of Unbroken Resolve',
    npc: { id: 'ragnor', name: 'Ragnor, the Crimson Fist', map: 'fields', at: { gx: 4, gy: 17 }, landmark: 'at the training clearing north of the western entrance' },
    map: 'fields',
    stages: {
      recognition: 'The Fighter’s Challenge',
      hunting: 'Trial of Unbroken Resolve',
      gathering: 'Forged Through Hardship',
      quiz: 'Trial of Martial Mastery',
    },
    hunt: [
      { monster: 'field-boar', count: 125, minStage: 3 },
      { monster: 'treant', count: 100, minStage: 2 },
      { monster: 'skeleton', count: 100, minStage: 3 },
      { monster: 'two-headed-serpent', count: 2, minStage: 5 },
    ],
    delivery: { 'gnarled-bark': 20, 'rusted-scrap': 15, 'tanned-wing-leather': 10 },
    quiz: [
      {
        prompt: 'How does a Brawler fight?',
        choices: ['Up close, building Momentum through strikes and counters and spending it on finishers', 'At long range, using mana to sustain elemental spells', 'From the back line, shielding and healing allies', 'Through poison traps that grow stronger while the Brawler waits'],
      },
      {
        prompt: 'How much Momentum do a damaging basic attack cycle and a standard damaging offensive skill cast generate?',
        choices: ['One for the basic attack cycle and two for the skill cast', 'Two for the basic attack cycle and one for the skill cast', 'One for every hit of either attack', 'Two for the basic attack cycle and none for the skill cast'],
      },
      {
        prompt: 'How many Momentum stacks can a Brawler hold at once?',
        choices: ['Six', 'Four', 'Eight', 'Ten'],
      },
      {
        prompt: 'How does Meteor Knuckle use Momentum?',
        choices: ['It requires at least four stacks and spends all of them for stronger damage', 'It requires six stacks and spends only two', 'It spends exactly four stacks and keeps the rest', 'It generates two stacks without spending any'],
      },
      {
        prompt: 'What happens when Heaven-Shattering Fist is cast at full Momentum?',
        choices: ['It spends all six stacks to strengthen the last of its three shockwaves', 'It keeps all six stacks and doubles the first shockwave', 'It spends three stacks to add a fourth shockwave', 'It restores Momentum instead of producing shockwaves'],
      },
    ],
    recipe: {
      id: 'forge-blood-bracers', itemId: 'blood-bracers', marks: 85_000,
      items: { 'tanned-wing-leather': 35, 'rusted-scrap': 30, 'serpent-scale': 15, 'verdant-rune-stone': 2 },
    },
    dialogue: {
      unavailable: "Unless you're here to fight, don't interrupt my training.",
      offer: "So, another warrior who trusts their fists more than steel? Good! Let's see whether you've got the strength and discipline to back it up.",
      failure: "You're swinging without thinking! Strength means nothing without control. Try again.",
      success: "Now that's what I call a fighter! Every strike has purpose, and every combo carries power.",
      completed: 'Forge the Blood Bracers! Let every punch carry the strength of your resolve, and never let defeat break your spirit.',
    },
  },
  {
    id: 'way-of-the-silent-crescent',
    classId: 'ninja',
    className: 'Ninja',
    title: 'The Way of the Silent Crescent',
    npc: { id: 'kage', name: 'Kage, the Crimson Phantom', map: 'forest', at: { gx: 26, gy: 3 }, landmark: 'in the secluded eastern grove' },
    map: 'forest',
    stages: {
      recognition: 'The Phantom’s Teachings',
      hunting: 'Trial of the Silent Crescent',
      gathering: 'Tools of the Hidden Art',
      quiz: 'Trial of Ninjutsu',
    },
    hunt: [
      { monster: 'lanternshade', count: 125, minStage: 2 },
      { monster: 'spore-moth', count: 100, minStage: 3 },
      { monster: 'root-creeper', count: 100, minStage: 4 },
      { monster: 'vaelthorn', count: 2, minStage: 5 },
    ],
    delivery: { 'tattered-bark-shroud': 25, 'flickering-wick-skull': 15, 'charred-heartwood': 10 },
    quiz: [
      {
        prompt: 'How can a Ninja be built in combat?',
        choices: [
          'Either a physical shuriken build scaling with ATK or a magical Ninjutsu build scaling with MATK, with skills supporting both',
          'Only as a front-line tank scaling exclusively with VIT and DEF',
          'Only as a dedicated healer scaling exclusively with healing power',
          'Only as a slow melee bruiser wielding a two-handed greataxe',
        ],
      },
      {
        prompt: 'Which stat powers the Ninja’s Ninjutsu spells such as Ninpou Flame and Ninpou: Thunder Seal?',
        choices: [
          'Magic Attack (MATK), including their Thunder Seal reaction bursts',
          'Physical Defense (DEF), ignoring both ATK and MATK',
          'Maximum HP, spending a share of health on every cast',
          'Only movement speed, with fixed flat damage',
        ],
      },
      {
        prompt: 'What scales a Ninja’s basic Shuriken Throw and physical shuriken attacks?',
        choices: [
          'Physical Attack (ATK), along with attack speed and critical stats for rapid ranged hits',
          'Magic Attack (MATK) and cast speed only',
          'Physical Defense (DEF) and shield strength',
          'Maximum MP and healing potency',
        ],
      },
      {
        prompt: 'How do the clones summoned by Shadow Clone Technique deal damage?',
        choices: [
          'Each clone deals 25% ATK on physical triggers or 25% MATK on magical skill triggers as Shadow damage matching the triggering type',
          'They only scale with ATK and never trigger from Ninjutsu spells',
          'They copy the Ninja’s ultimate skill on every basic throw',
          'They taunt enemies and heal the Ninja instead of dealing damage',
        ],
      },
      {
        prompt: 'How does Shadow Art: Phantom Clone Ambush scale and affect enemies?',
        choices: [
          'Four clones hurl converging shuriken waves and a Shadow Seal Burst using adaptive max(ATK, MATK) damage, reducing enemy accuracy and slowing movement',
          'It always deals physical ATK damage only and ignores MATK completely',
          'It throws a single Fire shuriken at one target without summoning clones',
          'It creates a healing sanctuary that restores party HP for 5 seconds',
        ],
      },
    ],
    recipe: {
      id: 'forge-crimson-crescent-star', itemId: 'crimson-crescent-star', marks: 110_000,
      items: { 'charred-heartwood': 35, 'flickering-wick-skull': 25, 'totem-stone-slab': 15, 'gloamroot-dusk-stone': 3 },
    },
    dialogue: {
      unavailable: 'The forest is vast. Your path lies elsewhere.',
      offer: 'A shadow can conceal your presence, but discipline conceals your intentions. Show me that you understand the true way of the Ninja.',
      failure: 'Your mind is clouded. A true Ninja understands every technique before mastering one.',
      success: 'You understand both the hidden blade and the unseen art. Your training is complete.',
      completed: 'Forge the Crimson Crescent Star. Move without hesitation, strike without warning, and leave nothing but silence in your wake.',
    },
  },
  {
    id: 'the-last-cartridge',
    classId: 'gunner',
    className: 'Gunner',
    title: 'The Last Cartridge',
    npc: { id: 'silas', name: 'Silas, the Brass Gunslinger', map: 'steppetown', at: { gx: 29, gy: 28 }, landmark: 'by the market stall near the forge' },
    map: 'steppe',
    stages: {
      recognition: 'The Gunslinger’s Challenge',
      hunting: 'Marksman of the Frontier',
      gathering: 'Materials of the Gunsmith',
      quiz: 'Trial of Firepower',
    },
    hunt: [
      { monster: 'sunscale-scorpion', count: 125 },
      { monster: 'sand-viper', count: 100, minStage: 3 },
      { monster: 'cactus-golem', count: 100, minStage: 4 },
      { monster: 'kharok', count: 2, minStage: 5 },
    ],
    delivery: { 'cracked-chitin-plate': 25, 'sun-baked-sand-core': 15, 'rusted-scrap': 10 },
    quiz: [
      {
        prompt: 'What is the Gunner’s primary role in combat?',
        choices: ['Deal physical damage from range and spend cartridges to empower shots', 'Hold the front line by blocking hits with a shield', 'Heal and strengthen allies from the back line', 'Fight at close range with daggers and poison'],
      },
      {
        prompt: 'Which stats help the Gunner shoot faster and land critical hits more often?',
        choices: ['Agility raises attack speed, and Luck milestones raise critical chance', 'Dexterity raises attack speed, and Vitality milestones raise critical chance', 'Luck raises attack speed, and Agility milestones raise critical chance', 'Intelligence raises attack speed, and Strength milestones raise critical chance'],
      },
      {
        prompt: 'Which attacks generate cartridges?',
        choices: ['Every two damaging basic attack cycles and each damaging Incendiary Round cast generate one cartridge', 'Every critical hit generates one cartridge, regardless of the attack', 'Every basic attack generates one cartridge, even if it misses', 'Only Incendiary Round’s burn ticks generate cartridges'],
      },
      {
        prompt: 'What does spending two cartridges on Trigger Rush unlock?',
        choices: ['Up to five follow-up shots during its attack-speed buff', 'Three immediate shots that refill the cartridge supply', 'A stronger first shot that consumes all remaining cartridges', 'A longer attack-speed buff without any follow-up shots'],
      },
      {
        prompt: 'What does Gunner’s Determination temporarily increase?',
        choices: ['Critical chance and critical damage', 'Attack speed and movement speed', 'Cartridge capacity and reload rate', 'Magic Attack and Cast Speed'],
      },
    ],
    recipe: {
      id: 'forge-brassfire-carbine', itemId: 'brassfire-carbine', marks: 110_000,
      items: { 'cracked-chitin-plate': 35, 'rusted-scrap': 30, 'sun-baked-sand-core': 20, 'sunscar-ember-stone': 3 },
    },
    dialogue: {
      unavailable: "Unless you've got something worth trading, don't waste my ammunition or my time.",
      offer: "Anyone can pull a trigger. A real gunslinger knows how to make every shot count. Let's see what you've got.",
      failure: 'You missed the mark. A good gunslinger learns from every mistake. Try again.',
      success: "Not bad, rookie. You've got a sharp eye and an even sharper understanding of your weapon.",
      completed: 'Forge the Brassfire Carbine. Keep your aim steady, your ammunition ready, and let the frontier remember your name.',
    },
  },
  {
    id: 'oath-of-the-unyielding-shield',
    classId: 'crusader',
    className: 'Crusader',
    title: 'Oath of the Unyielding Shield',
    npc: { id: 'cedric', name: 'Cedric, the Dawn Sentinel', map: 'frostveil', at: { gx: 4, gy: 17 }, landmark: 'by the abandoned frozen ruins' },
    map: 'frostveil',
    stages: {
      recognition: 'The Sacred Oath',
      hunting: 'Stand Against the Frozen Horde',
      gathering: 'Remnants of the Sacred Shield',
      quiz: 'Trial of the Guardian Protector',
    },
    hunt: [
      { monster: 'frostback-brute', count: 150 },
      { monster: 'glacier-beetle', count: 125, minStage: 4 },
      { monster: 'frost-yeti', count: 100, minStage: 5 },
      { monster: 'skarr', count: 3, minStage: 5 },
    ],
    delivery: { 'glacial-ice-shard': 25, 'frozen-hide': 15, 'frostveil-glacial-stone': 2 },
    quiz: [
      {
        prompt: 'What is the Crusader’s primary role in battle?',
        choices: [
          'A front-line holy tank who shields allies, intercepts damage, and reduces incoming harm',
          'A back-line elemental mage who casts Fire and Wind AoE spells',
          'A stealth assassin who relies on poison daggers and backstabs',
          'A long-range sniper who stays far from enemies with a carbine',
        ],
      },
      {
        prompt: 'How does Guardian’s Covenant shield nearby allies?',
        choices: [
          'Allies entering its 3.5-tile golden aura receive a shield equal to 6% of Crusader Max HP (capped at 15% of the ally’s Max HP, once per cast)',
          'It grants every ally an unlimited shield equal to 100% of their missing MP',
          'It only shields the Crusader and never protects nearby allies',
          'It removes all ally shields to increase the Crusader’s attack speed',
        ],
      },
      {
        prompt: 'How does Guardian’s Covenant intercept damage taken by nearby allies?',
        choices: [
          'It redirects 25% of post-mitigation HP damage to the Crusader (up to 25% Crusader Max HP per cast, stopping at 20% HP) and fuels Stored Retribution',
          'It redirects 100% of damage even if it kills the Crusader immediately',
          'It reflects all intercepted damage straight back as instant true damage',
          'It only intercepts healing and converts it into extra movement speed',
        ],
      },
      {
        prompt: 'What defensive benefits does Sanctified Bastion provide to allies inside its sacred zone?',
        choices: [
          '10% damage reduction and cleansing 1 eligible debuff per cast for allies inside the 2.5-tile zone',
          'Complete immunity to all damage for 15 seconds with no cleansing',
          'A 50% critical damage boost that increases incoming damage taken',
          'An automatic teleport back to town whenever an ally is hit',
        ],
      },
      {
        prompt: 'What protective effects does Paladin Art: Grand Cross Cathedral grant for 5 seconds?',
        choices: [
          'A 25% Max HP shield and 30% DR for the Crusader, plus an 8% caster Max HP shield (capped at 15% ally Max HP) and 10% DR for nearby allies',
          'It sacrifices 50% of every ally’s HP to deal extra Fire damage',
          'It only stuns enemies and provides no shields or damage reduction',
          'It shields only the lowest-HP enemy while boosting the Crusader’s movement speed',
        ],
      },
    ],
    recipe: {
      id: 'forge-dawnbreaker-mace-aegis', itemId: 'dawnbreaker-mace-aegis', marks: 125_000,
      items: { 'glacial-ice-shard': 40, 'frozen-hide': 30, 'runed-permafrost-plate': 5, 'frostveil-glacial-stone': 3 },
    },
    dialogue: {
      unavailable: 'These grounds remain under my protection. Proceed carefully, traveler.',
      offer: 'A shield is not raised for its bearer alone. To become a true Crusader, you must understand what it means to carry the burden of others.',
      failure: 'Protection requires more than courage. Understand your responsibility before you raise your shield again.',
      success: 'You understand that true strength is measured by those we protect. Your oath is worthy of remembrance.',
      completed: 'Forge the Dawnbreaker Mace & Aegis. When darkness surrounds your companions, become the shield that refuses to fall.',
    },
  },
  {
    id: 'beyond-the-horizon',
    classId: 'archer',
    className: 'Archer',
    title: 'Beyond the Horizon',
    npc: { id: 'sylvara', name: 'Sylvara, the Farshot Huntress', map: 'fields', at: { gx: 4, gy: 23 }, landmark: 'at the south edge of the western entrance clearing' },
    map: 'fields',
    stages: {
      recognition: 'The Huntress’s Invitation',
      hunting: 'Trial of the Farshot',
      gathering: 'Craft of the Hunt',
      quiz: 'Trial of Precision',
    },
    hunt: [
      { monster: 'bramble-hare', count: 100, minStage: 3 },
      { monster: 'cinder-crow', count: 100, minStage: 5 },
      { monster: 'field-boar', count: 75, minStage: 3 },
      { monster: 'two-headed-serpent', count: 2, minStage: 5 },
    ],
    delivery: { 'tanned-wing-leather': 20, 'oak-log': 15, 'golden-sap': 10 },
    quiz: [
      {
        prompt: 'What is the Archer’s primary combat role?',
        choices: ['Deal physical damage with a bow while using distance and positioning to line up shots', 'Absorb enemy attacks in melee with a shield', 'Heal and strengthen allies from the back line', 'Cast elemental spells at close range'],
      },
      {
        prompt: 'Which attribute directly adds physical attack damage for the Archer’s ranged role?',
        choices: ['Dexterity (DEX)', 'Intelligence (INT)', 'Vitality (VIT)', 'Luck (LUK)'],
      },
      {
        prompt: 'What does increasing the Archer’s attack speed do to basic attacks?',
        choices: ['Shortens the firing cycle', 'Increases the distance an arrow can travel', 'Makes every arrow a critical hit', 'Increases the damage multiplier of each critical hit'],
      },
      {
        prompt: 'How does Horizon Piercer hit more than one enemy?',
        choices: ['The arrow pierces enemies along the same line of fire', 'The arrow homes in on a new enemy after every hit', 'It drops arrows in a circle around the Archer', 'It splits into projectiles that each select a marked enemy'],
      },
      {
        prompt: 'What does Gale-Prism Barrage do?',
        choices: ['Fires three piercing wind waves that deal bonus damage at long range', 'Drops one stationary rain of arrows centered on the Archer', 'Launches three arrows that seek enemies in different directions', 'Fires a single close-range shot that bounces between targets'],
      },
    ],
    recipe: {
      id: 'forge-frostveil-sinew-recurve', itemId: 'frostveil-sinew-recurve', marks: 95_000,
      items: { 'oak-log': 30, 'frozen-hide': 25, 'glacial-ice-shard': 20, 'frostveil-glacial-stone': 3 },
    },
    dialogue: {
      unavailable: "Keep your footsteps quiet. You'll frighten everything within range.",
      offer: "A skilled Archer sees what others overlook. Distance, timing and precision are your greatest weapons. Show me how well you've mastered them.",
      failure: 'Your arrow missed its target because your mind was unfocused. Take a breath and try again.',
      success: 'You possess the patience and precision of a true hunter. You are ready for a bow worthy of your skill.',
      completed: 'Forge the Frostveil Sinew Recurve. Its arrows will travel beyond the reach of ordinary hunters, guided by your unwavering focus.',
    },
  },
  {
    id: 'oath-of-the-dragonhearted',
    classId: 'dragoon',
    className: 'Dragoon',
    title: 'Oath of the Dragonhearted',
    npc: { id: 'draven', name: 'Draven, the Dragonbound', map: 'steppe', at: { gx: 4, gy: 17 }, landmark: 'by the weathered sandstone ruins' },
    map: 'steppe',
    stages: {
      recognition: 'The Dragon’s Calling',
      hunting: 'Trial of the Dragonhearted',
      gathering: 'Relics of Ancient Beasts',
      quiz: 'Trial of Dragon Mastery',
    },
    hunt: [
      { monster: 'cactus-golem', count: 150, minStage: 4, map: 'steppe' },
      { monster: 'sunscale-scorpion', count: 100, map: 'steppe' },
      { monster: 'kharok', count: 3, minStage: 5, map: 'steppe' },
      { monster: 'two-headed-serpent', count: 2, minStage: 5, map: 'fields' },
    ],
    delivery: { 'cracked-chitin-plate': 25, 'serpent-scale': 10, 'sunscar-ember-stone': 2 },
    quiz: [
      {
        prompt: 'What is the Dragoon’s primary combat identity?',
        choices: [
          'A durable polearm bruiser combining extended melee reach, Max HP bonus scaling, and aerial leaps',
          'A back-line elemental mage who casts spells from afar',
          'A dedicated party healer who restores ally HP with holy light',
          'A stealth rogue who relies on daggers and poison stacks',
        ],
      },
      {
        prompt: 'How does the Dragoon’s maximum HP contribute to bonus skill damage?',
        choices: [
          'A share of the Dragoon’s Max HP adds bonus damage, capped by a percentage of ATK',
          'It adds uncapped damage equal to 100% of the Dragoon’s current HP',
          'It replaces ATK completely so ATK has no effect on Dragoon skills',
          'It only increases healing done to allies and never affects damage',
        ],
      },
      {
        prompt: 'How does Dragon Fang choose its target and penetrate armor?',
        choices: [
          'It strikes the highest maximum HP enemy within 2 tiles for ATK plus capped Max HP damage while ignoring 30% physical defense',
          'It hits only the lowest-HP ally and restores their MP',
          'It deals Water magic damage in a 4×4 area without ignoring defense',
          'It consumes all of the Dragoon’s shields to fire a single ranged arrow',
        ],
      },
      {
        prompt: 'How does the Dragoon’s passive Dragon’s Blood grant personal damage reduction?',
        choices: [
          'Below 50% HP, damage reduction rises linearly from 5% to 15% (alongside +5% to +25% skill damage) as HP falls',
          'It grants permanent 100% damage immunity whenever the Dragoon is above 50% HP',
          'It redirects 25% of all ally damage to the Dragoon while lowering DR',
          'It only activates when the Dragoon casts a healing spell',
        ],
      },
      {
        prompt: 'How does Wyvern Art: Twin-Breath Cataclysm unfold down its 8 × 3 lane?',
        choices: [
          'Five fire-and-gale pulses (the final adding capped Max HP damage) that push enemies back, shred DEF by 25% for 5 s, and grant 30% DR with knockback immunity',
          'A single close-range stab that freezes one target without pushing or shredding DEF',
          'A 5-second party sanctuary that cleanses debuffs and heals allies',
          'A teleport behind the farthest enemy that fires four shadow shurikens',
        ],
      },
    ],
    recipe: {
      id: 'forge-glacial-dragon-lance', itemId: 'glacial-dragon-lance', marks: 150_000,
      items: { 'serpent-scale': 25, 'glacial-ice-shard': 30, 'runed-permafrost-plate': 10, 'frostveil-glacial-stone': 3 },
    },
    dialogue: {
      unavailable: 'Only those who carry the spirit of dragons may understand why I remain here.',
      offer: 'I sense the strength of a dragon within you. But possessing its power and commanding it are entirely different things. Prove yourself.',
      failure: "A dragon's strength without wisdom brings destruction. Master your understanding before returning.",
      success: 'The spirit of the dragon burns within you. You are worthy of bearing its legacy.',
      completed: 'Forge the Glacial Dragon-Lance. Let every strike carry the fury of ancient dragons, and let your resolve remain as unbreakable as their scales.',
    },
  },
  {
    id: 'blade-without-fear',
    classId: 'samurai',
    className: 'Samurai',
    title: 'The Blade Without Fear',
    npc: { id: 'takeshi', name: 'Takeshi, the Wandering Blade', map: 'steppe', at: { gx: 4, gy: 23 }, landmark: 'by the southern sandstone rocks' },
    map: 'steppe',
    stages: {
      recognition: 'The Wandering Swordsman',
      hunting: 'Trial of the Fearless Blade',
      gathering: 'Tempering the Blade',
      quiz: 'Trial of Swordsmanship',
    },
    hunt: [
      { monster: 'dune-stalker', count: 125 },
      { monster: 'sand-viper', count: 100, minStage: 3 },
      { monster: 'sun-scarab', count: 100, minStage: 5 },
      { monster: 'kharok', count: 3, minStage: 5 },
    ],
    delivery: { 'coarse-savanna-pelt': 25, 'jackal-fang': 15, 'runed-sandstone-fragment': 10 },
    quiz: [
      {
        prompt: 'What is the Samurai’s primary combat identity?',
        choices: [
          'A disciplined dual-katana melee striker who chains rapid slashes, iaido dashes, and counter-parries',
          'A back-line elemental mage casting Fire and Water storms',
          'A dedicated support healer restoring ally HP with holy light',
          'A long-range sniper pinning foes with arrows from afar',
        ],
      },
      {
        prompt: 'Which attributes primarily drive the Samurai’s katana damage and rapid critical strikes?',
        choices: [
          'Strength (STR) for ATK, Agility (AGI) for attack speed, and Luck (LUK) for critical chance',
          'Intelligence (INT) for MATK and Cast Speed only',
          'Vitality (VIT) exclusively, ignoring ATK and critical stats',
          'Only movement speed, since katana skills ignore ATK',
        ],
      },
      {
        prompt: 'What does the Samurai’s passive Blade Rhythm provide?',
        choices: [
          'Using active skills grants +20% attack speed for 3 seconds, refreshing duration without stacking',
          'Every basic attack grants a permanent 10% shield that stacks indefinitely',
          'It converts all katana strikes into Wind magic damage scaling with MATK',
          'It restores 15% Max HP to the entire party every 3 seconds',
        ],
      },
      {
        prompt: 'How does Stillwater Draw empower the Samurai’s next Crimson Iaido?',
        choices: [
          'It cuts Crimson Iaido’s charge time from 2 s to 0.8 s and adds +40% ATK total damage across its five strikes (consumed once)',
          'It turns Crimson Iaido into a ranged heal that cleanses allies',
          'It removes Crimson Iaido’s cooldown permanently for the rest of combat',
          'It doubles Crimson Iaido’s charge time in exchange for a party-wide shield',
        ],
      },
      {
        prompt: 'How does Sword Art: Thousand Petal Tempest unfold?',
        choices: [
          'Channels a stationary 4-tile Wind tempest of eight slashes and a final knockback slash, slowing foes, applying Petal Wound (-20% ASPD), and granting 20% DR during execution',
          'Teleports behind the farthest enemy for a single Shadow strike that cannot be interrupted',
          'Launches an exploding merchant cart down a 7-tile lane that shreds DEF',
          'Summons a frozen sanctuary that heals allies and blocks all crowd control',
        ],
      },
    ],
    recipe: {
      id: 'forge-rime-edged-nodachi', itemId: 'rime-edged-nodachi', marks: 130_000,
      items: { 'rusted-scrap': 30, 'glacial-ice-shard': 25, 'permafrost-crystal': 20, 'frostveil-glacial-stone': 3 },
    },
    dialogue: {
      unavailable: 'The wind speaks louder than unnecessary words. Continue your journey.',
      offer: 'A blade without discipline is merely a weapon. A warrior without resolve is merely a wanderer. Show me the purpose behind your sword.',
      failure: 'Your blade may be sharp, but your understanding remains dull. Reflect upon your training.',
      success: 'Your mind and blade are finally moving as one. You are ready to inherit my legacy.',
      completed: 'Forge the Rime-Edged Nodachi. Let your blade remain cold, your spirit steadfast, and every strike free from hesitation.',
    },
  },
  {
    id: 'the-forbidden-transmutation',
    classId: 'alchemist',
    className: 'Alchemist',
    title: 'The Forbidden Transmutation',
    npc: { id: 'mirella', name: 'Mirella, the Mad Chemist', map: 'mirewood', at: { gx: 4, gy: 22 }, landmark: 'at the secluded research camp south of the western entrance' },
    map: 'mirewood',
    stages: {
      recognition: 'The Experimental Invitation',
      hunting: 'Hazardous Research',
      gathering: 'Ingredients of the Unknown',
      quiz: 'Trial of Transmutation',
    },
    hunt: [
      { monster: 'sporeling-dasher', count: 125 },
      { monster: 'gloomspore-puffball', count: 125, minStage: 2 },
      { monster: 'bog-toad', count: 100, minStage: 3 },
      { monster: 'mycelion', count: 3, minStage: 5 },
    ],
    delivery: { 'spotted-cap': 25, 'glowing-spore-sac': 20, 'bog-slime-gland': 15 },
    quiz: [
      {
        prompt: 'What is the Alchemist’s primary combat identity?',
        choices: [
          'A ranged chemical specialist who hurls flasks to poison and debuff foes, trigger reactions, and toss restorative tonics',
          'A front-line tank who absorbs heavy blows with a tower shield',
          'A stealth melee assassin who relies on daggers and backstabs',
          'A long-range sniper who pins enemies with physical arrows',
        ],
      },
      {
        prompt: 'How do physical Attack (ATK) and Magic Attack (MATK) scale the Alchemist’s skills?',
        choices: [
          'Basic Flask Toss scales with both ATK (40%) and MATK (80%), while active chemical skills and healing scale with MATK',
          'Every Alchemist skill scales strictly with physical ATK and ignores MATK',
          'Alchemist flasks scale strictly with physical DEF and maximum HP',
          'Flask Toss deals zero damage unless the target is frozen',
        ],
      },
      {
        prompt: 'How does Catalytic Reaction interact with poisoned enemies?',
        choices: [
          'It targets the most heavily poisoned enemy, deals +30% bonus damage to poisoned foes in its 1.5-tile blast, and refreshes their existing Poison',
          'It removes all Poison from enemies in exchange for restoring their HP',
          'It only damages enemies that have no debuffs and cannot hit poisoned targets',
          'It converts Poison into a personal shield for the Alchemist without dealing damage',
        ],
      },
      {
        prompt: 'What benefits does Experimental Elixir grant to the Alchemist for 8 seconds?',
        choices: [
          '+20% MATK, 15% lower MP costs, and +10% outgoing healing',
          '+50% physical DEF, taunt immunity, and zero basic attack damage',
          'Permanent 100% critical chance until the encounter ends',
          'Resets all allied ultimate cooldowns and teleports the party to town',
        ],
      },
      {
        prompt: 'How does the Alchemist’s ultimate, Catastrophic Reaction, unfold?',
        choices: [
          'Three expanding Fire magic blasts (200%, 250%, and 350% MATK) whose first hit per enemy applies four 25% MATK Chemical Burn ticks and −15% MDEF for 6 s',
          'A single Water splash that heals enemies and freezes allies for 6 s',
          'A melee axe cleave that shreds physical DEF without applying Chemical Burn',
          'A passive aura that automatically crafts potions from fallen enemies',
        ],
      },
    ],
    recipe: {
      id: 'forge-philosophers-crucible', itemId: 'philosophers-crucible', marks: 130_000,
      items: { 'glowing-spore-sac': 40, 'fen-mycelium-dust': 30, 'mycelium-tendril': 20, 'mirewood-bog-stone': 3 },
    },
    dialogue: {
      unavailable: "Don't touch anything! That substance might explode, dissolve your boots, or both.",
      offer: 'Finally, someone who understands the beauty of a perfectly unstable reaction! Care to assist with my greatest experiment?',
      failure: 'Incorrect! Thankfully, this was only a theoretical experiment. Imagine the explosion if we had actually tried that!',
      success: 'Brilliant! Your understanding of alchemy is almost as impressive as mine. Almost.',
      completed: "Forge the Philosopher's Crucible! Remember, every failed experiment is progress, provided you're still alive to record the results.",
    },
  },
  {
    id: 'secrets-of-the-eternal-sanctum',
    classId: 'aegis-sage',
    className: 'Aegis Sage',
    title: 'Secrets of the Eternal Sanctum',
    npc: { id: 'aetherion', name: 'Aetherion, the Arcane Keeper', map: 'frostveiltown', at: { gx: 3, gy: 21 }, landmark: 'at the secluded frozen pond sanctuary west of the gate' },
    map: 'frostveil',
    stages: {
      recognition: 'The Keeper’s Invitation',
      hunting: 'Trial of Arcane Dominion',
      gathering: 'Fragments of the Ancient Seal',
      quiz: 'Trial of Arcane Wisdom',
    },
    hunt: [
      { monster: 'cryowisp', count: 150, minStage: 2 },
      { monster: 'icicle-bat', count: 125, minStage: 3 },
      { monster: 'glacier-beetle', count: 100, minStage: 4 },
      { monster: 'skarr', count: 3, minStage: 5 },
    ],
    delivery: { 'chilled-essence': 25, 'permafrost-crystal': 15, 'frostveil-glacial-stone': 2 },
    quiz: [
      {
        prompt: 'What is the Aegis Sage’s primary role in battle?',
        choices: [
          'A tactical support and control mage who shields frontline allies, binds enemies with Runic Imprisonment, and opens elemental fields',
          'A front-line berserker who trades HP for close-range scythe swings',
          'A stealth melee assassin who relies on poison daggers and backstabs',
          'A physical archer who pins targets from afar with arrows',
        ],
      },
      {
        prompt: 'Which stat scales the Aegis Sage’s spell damage, elemental fields, and shields?',
        choices: [
          'Magic Attack (MATK), raised by Intelligence (INT) and further amplified by Arcane Enlightenment',
          'Physical Attack (ATK), raised exclusively by Strength (STR)',
          'Physical Defense (DEF), ignoring Intelligence and Magic Attack',
          'Movement speed, since grimoire spells deal fixed flat damage',
        ],
      },
      {
        prompt: 'How do the Aegis Sage’s elemental field skills (Volcano, Deluge, and Gale) work?',
        choices: [
          'Each opens a 3-second elemental area that pulses three times for 50% MATK as Fire, Water, or Wind magic damage',
          'They permanently convert every ally’s basic attack into melee physical strikes',
          'They heal enemies inside the zone while draining the Sage’s HP',
          'They deal a single neutral hit to one target and cannot affect areas',
        ],
      },
      {
        prompt: 'How does Aegis Ward protect allies in combat?',
        choices: [
          'It sends a shield to the lowest-health frontline ally in combat, replacing only weaker shields while preserving stronger ones',
          'It shields only the Aegis Sage and can never target frontline allies',
          'It strips all existing shields from the party to boost attack speed',
          'It redirects 100% of enemy damage onto the Sage until defeated',
        ],
      },
      {
        prompt: 'How does the Aegis Sage’s ultimate, Archmage Art: Tri-Elemental Runic Convergence, unfold?',
        choices: [
          'Etches a 4.5-tile golden runic astrolabe firing Fire, Water, and Wind waves (3 × 180% MATK) plus a 260% MATK Supernova, shredding enemy MDEF by 25% for 5 s and granting nearby allies a 15% Max HP Aegis Ward',
          'Fires a single neutral Gold Dart that cannot shred MDEF or shield allies',
          'Teleports the Sage behind the farthest enemy for a close-range shadow strike',
          'Freezes the entire party for 5 seconds in exchange for restoring full mana',
        ],
      },
    ],
    recipe: {
      id: 'forge-sanctum-grimoire', itemId: 'sanctum-grimoire', marks: 130_000,
      items: { 'permafrost-crystal': 30, 'chilled-essence': 25, 'loam-cyan-shard': 5, 'frostveil-glacial-stone': 3 },
    },
    dialogue: {
      unavailable: 'The knowledge contained within these seals is not meant for every traveler.',
      offer: 'Magic need not exist solely to destroy. A true Sage shapes the battlefield, protects their companions and commands the forces surrounding them.',
      failure: 'Knowledge without understanding is merely repetition. Study the relationship between magic and protection.',
      success: 'You understand the balance between destruction and preservation. The secrets of the Sanctum are yours.',
      completed: 'Forge the Sanctum Grimoire. Let its ancient inscriptions become your shield, and its forgotten knowledge become your strength.',
    },
  },
  {
    id: 'the-art-of-the-perfect-thrust',
    classId: 'fencer',
    className: 'Fencer',
    title: 'The Art of the Perfect Thrust',
    npc: { id: 'lucien', name: 'Lucien, the Silver Thorn', map: 'steppetown', at: { gx: 12, gy: 14 }, landmark: 'beside the training yard' },
    map: 'steppe',
    stages: {
      recognition: 'The Duelist’s Invitation',
      hunting: 'Trial of the Armor Breaker',
      gathering: 'The Anatomy of Armor',
      quiz: 'Trial of the Perfect Counter',
    },
    hunt: [
      { monster: 'cactus-golem', count: 150, minStage: 4 },
      { monster: 'sunscale-scorpion', count: 125 },
      { monster: 'sun-scarab', count: 100, minStage: 5 },
      { monster: 'kharok', count: 3, minStage: 5 },
    ],
    delivery: { 'cracked-chitin-plate': 25, 'venomous-stinger': 15, 'runed-sandstone-fragment': 10 },
    quiz: [
      {
        prompt: 'What is the Fencer’s primary combat identity?',
        choices: [
          'A precision melee duelist and tank-killer who exposes armored foes, pierces DEF, and punishes attacks with guaranteed-crit counters',
          'A back-line elemental mage who casts Fire and Water storms',
          'A dedicated healer who restores party HP with holy magic',
          'A long-range sniper who fires arrows from the back line',
        ],
      },
      {
        prompt: 'How does Exploit Weakness apply the Exposed debuff, and how does it behave?',
        choices: [
          'Every 3rd consecutive basic thrust on the same target (or skills like Piercing Lunge and Riposte) leaves it Exposed for 5 s; it is refreshable and non-stacking',
          'Every hit stacks Exposed infinitely with no duration limit',
          'Only ranged spells can apply Exposed, and it lasts 1 second',
          'Exposed heals the target while lowering the Fencer’s attack speed',
        ],
      },
      {
        prompt: 'How does the Fencer’s target Max HP bonus physical damage against Exposed foes scale and cap?',
        choices: [
          '1.5% target Max HP (capped at 0.8× ATK) at Lv.1 up to 2% target Max HP (capped at 1.0× ATK) at Lv.10, once per target per cast; respects DEF and cannot crit',
          '10% target Max HP with no ATK cap and guaranteed critical strikes on every tick',
          'A fixed flat bonus that ignores target Max HP, ATK, and enemy DEF',
          'It scales with the Fencer’s missing MP rather than target Max HP',
        ],
      },
      {
        prompt: 'What happens when Riposte guards an incoming enemy swing within 1.2 s?',
        choices: [
          'Cuts the hit by 70% (50% vs bosses), counters for 2.5× damage as a guaranteed crit (+50 pp crit damage), ignores 35% DEF vs Exposed foes, and applies or refreshes Exposed',
          'Blocks 100% of all party damage for 5 seconds without counterattacking',
          'Counters for 0.5× magic damage that cannot critically strike',
          'Consumes Exposed from the enemy to restore the Fencer’s mana without dealing damage',
        ],
      },
      {
        prompt: 'What debuffs does Disarming Thrust inflict, and how does Duelist Art: Starpoint Constellation finish Exposed foes?',
        choices: [
          'Disarming Thrust deals 135% ATK and applies −15% physical damage dealt and −15% DEF for 4 s; Starpoint Constellation’s final detonation deals min(4% target Max HP, 2.5× ATK) bonus physical damage to Exposed targets',
          'Disarming Thrust freezes the target for 4 s, and Starpoint Constellation heals nearby allies',
          'Disarming Thrust only lowers enemy movement speed, and Starpoint Constellation ignores Exposed',
          'Both skills deal purely Water magic damage scaled by MATK and cannot apply debuffs',
        ],
      },
    ],
    recipe: {
      id: 'forge-rimefrost-epee', itemId: 'rimefrost-epee', marks: 125_000,
      items: { 'rusted-scrap': 30, 'glacial-ice-shard': 25, 'permafrost-crystal': 20, 'frostveil-glacial-stone': 3 },
    },
    dialogue: {
      unavailable: 'I only entertain those who understand the finer art of swordsmanship.',
      offer: 'Brute strength is admirable, but even the strongest armor has a weakness. Show me that your blade knows where to strike.',
      failure: "You've struck the armor instead of its weakness. Precision begins with understanding. Try again.",
      success: 'Magnificent! You understand that a single perfect thrust can accomplish more than a hundred reckless swings.',
      completed: 'Forge the Rimefrost Épée. Let your opponents hide behind their armor, for no defense is perfect against a blade guided by precision.',
    },
  },
  {
    id: 'the-heart-of-the-ancient-grove',
    classId: 'druid',
    className: 'Druid',
    title: 'The Heart of the Ancient Grove',
    npc: { id: 'sylvaris', name: 'Sylvaris, the Ancient Rootkeeper', map: 'forest', at: { gx: 20, gy: 25 }, landmark: 'beneath the Giant Ancient Gloamwood Tree' },
    map: 'forest',
    stages: {
      recognition: 'Whispers of the Ancient Grove',
      hunting: 'Purification of Gloamroot',
      gathering: 'Seeds of Restoration',
      quiz: 'Trial of Nature’s Wisdom',
    },
    hunt: [
      { monster: 'briarstalker', count: 125 },
      { monster: 'gnarlroot-sentinel', count: 125 },
      { monster: 'root-creeper', count: 100, minStage: 4 },
      { monster: 'vaelthorn', count: 3, minStage: 5 },
    ],
    delivery: { 'charred-heartwood': 25, 'gnarled-bark': 15, 'golden-sap': 10 },
    quiz: [
      {
        prompt: 'What is the Druid’s primary combat and battlefield role?',
        choices: [
          'A ranged nature caster who heals allies over time, roots or slows enemies, and shields companions with thorns',
          'A front-line melee tank who blocks blows with a heavy tower shield',
          'A close-range assassin who relies on poison daggers and backstabs',
          'A physical gunner who spends cartridges to fire rapid carbine volleys',
        ],
      },
      {
        prompt: 'Which stat scales the Druid’s Nature Bolt, Entangling Roots, healing, and retaliation damage?',
        choices: [
          'Magic Attack (MATK), raised by Intelligence (INT)',
          'Physical Attack (ATK), raised exclusively by Strength (STR)',
          'Physical Defense (DEF), ignoring Intelligence and Magic Attack',
          'Attack speed alone, since nature spells deal fixed flat damage',
        ],
      },
      {
        prompt: 'How does Entangling Roots control enemies in its area?',
        choices: [
          'Deals 1.20× MATK Earth damage and roots regular enemies for 1.5 s (they can still attack), while slowing bosses by 20% for 2 s instead',
          'Stuns all enemies including bosses for 6 seconds so they cannot attack',
          'Pushes enemies backward across the entire map without dealing damage',
          'Silences allies and converts their HP into extra mana',
        ],
      },
      {
        prompt: 'How does Bloom scale its 3 × 3 area healing?',
        choices: [
          'Heals for 1.30× MATK plus 0.20× per consumed Growth stack (up to 1.90×), consuming all Growth stacks on cast',
          'Heals only a single enemy and never consumes Growth stacks',
          'Deals Fire damage to enemies and never heals allies',
          'Stacks unlimited Growth indefinitely without ever consuming it',
        ],
      },
      {
        prompt: 'What do Guardian of Thorns and Verdant Art: Briar-Thorn Maelstrom do in battle?',
        choices: [
          'Guardian of Thorns reduces an ally’s melee damage taken by 10% for 5 s with up to three 45% MATK retaliations; Briar-Thorn Maelstrom conjures a 4-tile bramble vortex dealing Earth damage, Venomous Thorns DoT, and −25% enemy attack speed',
          'Guardian of Thorns freezes the entire party, and Briar-Thorn Maelstrom heals enemies',
          'Both skills deal purely physical ATK damage at melee range with no debuffs or retaliation',
          'Guardian of Thorns teleports allies away, and Briar-Thorn Maelstrom only boosts movement speed',
        ],
      },
    ],
    recipe: {
      id: 'forge-eldergrove-spire', itemId: 'heart-of-yggdrasil', marks: 120_000,
      items: { 'charred-heartwood': 40, 'golden-sap': 30, 'woven-gloamroot-bark': 10, 'gloamroot-dusk-stone': 3 },
    },
    dialogue: {
      unavailable: 'Listen carefully, traveler. Even the smallest leaf carries the memory of this forest.',
      offer: 'The roots whisper of your arrival. Yet the forest is suffering beneath the weight of corruption. Will you help restore its balance?',
      failure: 'Nature cannot be rushed. Let your understanding grow before you attempt to command its power.',
      success: 'The forest recognizes your wisdom. You understand that strength comes not from dominating nature, but from working in harmony with it.',
      completed: 'Forge the Eldergrove Spire. May its roots anchor your spirit, its branches protect your companions, and its ancient strength restore balance wherever you travel.',
    },
  },
  {
    id: 'whispers-of-the-forgotten-dead',
    classId: 'necromancer',
    className: 'Necromancer',
    title: 'Whispers of the Forgotten Dead',
    npc: { id: 'malachar', name: 'Malachar, the Soul Keeper', map: 'mirewood', at: { gx: 0, gy: 23 }, landmark: 'by the shadowed ruins at the southwest edge of the entrance clearing' },
    map: 'mirewood',
    stages: {
      recognition: 'Beyond the Veil',
      hunting: 'Trial of the Restless Dead',
      gathering: 'Remnants of Departed Souls',
      quiz: 'Trial of Forbidden Knowledge',
    },
    hunt: [
      { monster: 'fen-wraith', count: 150, minStage: 4 },
      { monster: 'gloomspore-puffball', count: 125, minStage: 2 },
      { monster: 'mire-snapper', count: 100, minStage: 5 },
      { monster: 'mycelion', count: 3, minStage: 5 },
    ],
    delivery: { 'fen-mycelium-dust': 25, 'chipped-bone': 20, 'glowing-spore-sac': 15 },
    quiz: [
      {
        prompt: 'What is the Necromancer’s primary combat identity?',
        choices: [
          'A ranged Shadow caster who stacks Decay DoTs, brands foes with MDEF and healing debuffs, detonates residual souls, and raises Skeleton Warriors',
          'A front-line melee tank who intercepts ally damage with a heavy shield',
          'A dedicated party healer who restores ally HP with holy light',
          'A physical archer who pins enemies from afar with arrows',
        ],
      },
      {
        prompt: 'Which stat scales the Necromancer’s Soul Bolt, Decay DoT ticks, Withering Brand, Corpse Explosion, and Abyssal Damnation?',
        choices: [
          'Magic Attack (MATK), raised by Intelligence (INT)',
          'Physical Attack (ATK), raised exclusively by Strength (STR)',
          'Physical Defense (DEF), ignoring Intelligence and Magic Attack',
          'Movement speed, since Shadow spells deal fixed flat damage',
        ],
      },
      {
        prompt: 'What debuffs does Withering Brand apply to enemies in its 2-tile radius?',
        choices: [
          'Applies 2 Decay stacks and reduces MDEF by 15% (10% vs bosses) and incoming healing by 15% for 6 s',
          'Freezes all enemies for 6 seconds and increases their MDEF',
          'Removes all Decay stacks to heal the Necromancer’s party',
          'Only slows movement speed without applying Decay or reducing MDEF',
        ],
      },
      {
        prompt: 'How does Raise Skeleton manage active Skeleton Warrior summons?',
        choices: [
          'Summons one Skeleton Warrior for 22 s with a maximum of two normal summons, replacing the oldest normal summon when at the limit',
          'Summons an unlimited army of permanent skeletons that never expire',
          'Sacrifices an allied hero to summon a single ranged mage',
          'Summons five skeletons at once that only heal the Necromancer',
        ],
      },
      {
        prompt: 'How does the Necromancer’s ultimate, Abyssal Damnation, unfold?',
        choices: [
          'Opens a 4-tile underworld gateway where giant shadow tendrils deal 150% MATK, add 2 Decay stacks, Root enemies for 3 s, extract souls (6 × 50% MATK), then pull movable foes into a 450% MATK singularity with −20% MDEF for 5 s',
          'Fires a single Fire bolt at one enemy without rooting or pulling targets',
          'Creates a 5-second healing sanctuary that cleanses party debuffs',
          'Teleports the Necromancer into melee range for a physical scythe sweep',
        ],
      },
    ],
    recipe: {
      id: 'forge-gravewarden-grimoire', itemId: 'codex-of-the-fallen', marks: 135_000,
      items: { 'chipped-bone': 40, 'fen-mycelium-dust': 30, 'ancient-mycelium-bark': 10, 'mirewood-bog-stone': 3 },
    },
    dialogue: {
      unavailable: 'The voices of the departed are restless. Leave before they notice you.',
      offer: "You hear them too, don't you? The whispers of forgotten souls. Death is not the end of knowledge. Let me show you what lies beyond the veil.",
      failure: 'The dead remember every mistake. Study their secrets, and return when your understanding deepens.',
      success: 'The veil no longer conceals its secrets from you. You are ready to command the forgotten.',
      completed: 'Forge the Gravewarden Grimoire. Let every inscription carry the memory of the fallen, and every page remind your enemies that death is not always their final escape.',
    },
  },
  {
    id: 'beyond-absolute-zero',
    classId: 'cryomancer',
    className: 'Cryomancer',
    title: 'Beyond Absolute Zero',
    npc: { id: 'isolde', name: 'Isolde, the Eternal Frost', map: 'frostveil', at: { gx: 4, gy: 23 }, landmark: 'by the frost crystals south of the western entrance' },
    map: 'frostveil',
    stages: {
      recognition: 'The Frozen Invitation',
      hunting: 'Trial of Eternal Winter',
      gathering: 'Essence of the Eternal Frost',
      quiz: 'Trial of Absolute Zero',
    },
    hunt: [
      { monster: 'cryowisp', count: 150, minStage: 2 },
      { monster: 'frost-fox', count: 125, minStage: 3 },
      { monster: 'frost-yeti', count: 100, minStage: 5 },
      { monster: 'skarr', count: 3, minStage: 5 },
    ],
    delivery: { 'chilled-essence': 25, 'permafrost-crystal': 20, 'frostveil-glacial-stone': 2 },
    quiz: [
      {
        prompt: 'What is the Cryomancer’s primary combat identity?',
        choices: [
          'A ranged ice mage who stacks Chill on enemies, locks down targets with slows and Freeze, and shatters Chill stacks for burst Water/Ice magic damage',
          'A front-line melee bruiser who swings a two-handed greataxe',
          'A dedicated party healer who restores ally HP with holy spells',
          'A close-range stealth assassin who relies on poison daggers',
        ],
      },
      {
        prompt: 'Which stat scales the Cryomancer’s Ice Shard, Frost Lance, Frozen Ground, Glacial Burst, and Glacial Cataclysm damage?',
        choices: [
          'Magic Attack (MATK), raised by Intelligence (INT) and further amplified by Frozen Heart',
          'Physical Attack (ATK), raised exclusively by Strength (STR)',
          'Physical Defense (DEF), ignoring Intelligence and Magic Attack',
          'Maximum HP alone, spending health on every ice spell',
        ],
      },
      {
        prompt: 'How does Ice Prison interact with regular enemies and bosses?',
        choices: [
          'Applies 2 Chill stacks and Freezes regular enemies for 1.5 s (2 s if already Frostbitten before impact), while bosses receive −15% attack and cast speed for 3 s instead',
          'Freezes bosses permanently for 10 seconds without applying Chill',
          'Removes all Chill stacks to heal the target and increase its attack speed',
          'Only slows movement speed and can never Freeze any enemy',
        ],
      },
      {
        prompt: 'How does Glacial Burst consume Chill stacks, and how does Frostbite Chain scale its Freeze chance?',
        choices: [
          'Glacial Burst consumes the primary target’s Chill for 1.50× + 0.25× MATK per stack (up to 2.75×) while splashing 1 Chill to nearby foes; Frostbite Chain’s 1 s Freeze chance rises from 40% (0–2) to 60% (3–4) and 100% at 5 Chill',
          'Glacial Burst never consumes Chill stacks, and Frostbite Chain always has a 0% Freeze chance',
          'Glacial Burst heals enemies based on Chill stacks, and Frostbite Chain only hits one target',
          'Both skills deal purely Fire damage and cleanse Chill from every enemy',
        ],
      },
      {
        prompt: 'How does the Cryomancer’s ultimate, Glacial Cataclysm, unfold?',
        choices: [
          'Forms a 5-tile snowflake frost pattern that erupts after 1.5 s for 450% MATK Ice (2 Chill, 3 s Freeze or −15% ASPD/cast vs bosses, and −20% MDEF Glacial Fracture for 5 s), then shatters after 3 s for 400% MATK',
          'Fires a single neutral Ice Shard at one enemy without freezing or shredding MDEF',
          'Summons two Skeleton Warriors that deal Shadow damage for 22 seconds',
          'Creates a 5-second healing sanctuary that cleanses party debuffs',
        ],
      },
    ],
    recipe: {
      id: 'forge-permafrost-scepter', itemId: 'shard-of-permafrost', marks: 135_000,
      items: { 'glacial-ice-shard': 40, 'permafrost-crystal': 30, 'runed-permafrost-plate': 10, 'frostveil-glacial-stone': 3 },
    },
    dialogue: {
      unavailable: 'You are not accustomed to this cold. Leave before the frost claims you.',
      offer: 'The frost recognizes its own. Yet creating ice is not the same as commanding winter itself. Show me whether you are worthy of its eternal power.',
      failure: 'Your understanding is as fragile as thin ice. Return when your knowledge can withstand the cold.',
      success: 'You understand the silence of winter and the power concealed beneath it. The eternal frost has accepted you.',
      completed: 'Forge the Permafrost Scepter. Let the battlefield fall silent beneath your winter, and let even the strongest flames surrender to your frost.',
    },
  },
];

export type ClassLegacyDefinition = LegacyDefinition;
export type LegacyStage = 'hunting' | 'gathering' | 'quiz' | 'completed';
export interface LegacyProgress {
  stage: LegacyStage;
  kills: Partial<Record<MonsterKind, number>>;
  crafts: number;
}
export type ClassLegacyLog = Record<string, LegacyProgress | undefined>;

export function legacyHuntComplete(def: LegacyDefinition, entry: LegacyProgress): boolean {
  return def.hunt.every(({ monster, count }) => (entry.kills[monster] ?? 0) >= count);
}

export function legacyHasMaterials(p: Progression, def: LegacyDefinition): boolean {
  return Object.entries(def.delivery).every(([id, count]) => (p.items[id] ?? 0) >= count);
}

export function legacyNpcMarker(p: Progression, def: LegacyDefinition): string {
  if (!p.activeParty.includes(def.classId)) return '';
  const entry = p.classLegacies[def.id];
  if (!entry) return '!';
  if (entry.stage === 'hunting' && legacyHuntComplete(def, entry)
    || entry.stage === 'gathering' && legacyHasMaterials(p, def)
    || entry.stage === 'quiz') return '?';
  return '';
}

export function normalizeClassLegacies(raw: unknown): ClassLegacyLog {
  const log: ClassLegacyLog = {};
  if (!raw || typeof raw !== 'object') return log;
  const count = (value: unknown, max: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(max, Math.floor(value))) : 0;
  for (const def of CLASS_LEGACIES) {
    const entry = (raw as ClassLegacyLog)[def.id];
    if (!entry || !['hunting', 'gathering', 'quiz', 'completed'].includes(entry.stage)) continue;
    const kills = Object.fromEntries(def.hunt.map(({ monster, count: max }) => [monster, count(entry.kills?.[monster], max)]));
    log[def.id] = { stage: entry.stage, kills, crafts: entry.stage === 'completed' ? count(entry.crafts, Number.MAX_SAFE_INTEGER) : 0 };
  }
  return log;
}

export function classLegacyHuntsAtKill(p: Progression, map: WildMapId, deployed: readonly string[]): string[] {
  return CLASS_LEGACIES.filter((def) => def.hunt.some((h) => (h.map ?? def.map) === map) && deployed.includes(def.classId)
    && p.classLegacies[def.id]?.stage === 'hunting').map((def) => def.id);
}

export function recordLegacyKills(
  p: Progression, map: WildMapId, kills: Partial<Record<MonsterKind, number>>, eligible: readonly string[],
): Progression {
  let next = p;
  for (const def of CLASS_LEGACIES) {
    const entry = next.classLegacies[def.id];
    if (!eligible.includes(def.id) || entry?.stage !== 'hunting') continue;
    const counters = { ...entry.kills };
    let changed = false;
    for (const { monster, count, map: targetMap } of def.hunt) {
      if ((targetMap ?? def.map) !== map) continue;
      const added = kills[monster] ?? 0;
      if (!Number.isSafeInteger(added) || added <= 0) continue;
      const before = counters[monster] ?? 0;
      const total = Math.min(count, before + added);
      if (total <= before) continue;
      counters[monster] = total;
      changed = true;
    }
    if (changed) next = { ...next, classLegacies: { ...next.classLegacies, [def.id]: { ...entry, kills: counters } } };
  }
  return next;
}

export type LegacyAction = 'accept' | 'report' | 'deliver' | 'pass-quiz';

export function advanceClassLegacy(
  p: Progression, def: LegacyDefinition, action: LegacyAction, answers: Readonly<Record<number, number>> = {},
): Applied | Rejection {
  if (!p.activeParty.includes(def.classId)) return { ok: false, reason: 'class-not-deployed' };
  const entry = p.classLegacies[def.id];
  let progress: LegacyProgress;
  let items = p.items;
  if (action === 'accept' && !entry) {
    progress = { stage: 'hunting', kills: {}, crafts: 0 };
  } else if (action === 'report' && entry?.stage === 'hunting' && legacyHuntComplete(def, entry)) {
    progress = { ...entry, stage: 'gathering' };
  } else if (action === 'deliver' && entry?.stage === 'gathering' && legacyHasMaterials(p, def)) {
    items = { ...p.items };
    for (const [id, count] of Object.entries(def.delivery)) {
      items[id] -= count;
      if (items[id] === 0) delete items[id];
    }
    progress = { ...entry, stage: 'quiz' };
  } else if (action === 'pass-quiz' && entry?.stage === 'quiz') {
    if (!def.quiz.every((_, i) => answers[i] === 0)) return { ok: false, reason: 'quiz-failed' };
    progress = { ...entry, stage: 'completed' };
  } else {
    return { ok: false, reason: 'legacy-objective-not-ready' };
  }
  return { ok: true, state: { ...p, items, classLegacies: { ...p.classLegacies, [def.id]: progress } } };
}

export function newLegacyQuiz(def: LegacyDefinition, random = Math.random) {
  function shuffle<T>(list: T[]): T[] {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  return shuffle(def.quiz.map(({ prompt, choices }, id) => ({
    id, prompt, choices: shuffle(choices.map((label, index) => ({ label, index }))),
  })));
}
