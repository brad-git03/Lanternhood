# The Last Lantern · Element guide

Reference for the elemental property system in [src/sim/elements.ts](src/sim/elements.ts). Generated from the configs; all assignments are provisional balance defaults.

## How elements work

- **Attack element** comes from the skill. A **Neutral** skill takes the element of the troop's weapon (or ammo, which wins over the weapon). A **Forced Neutral** skill always stays Neutral.
- **Target element** is the monster's `element`, or for a troop the element of their equipped armor (Neutral when none).
- Damage is multiplied by the table below before the crit roll, on every hit against an enemy, damage-over-time ticks included. At **0%** the hit deals nothing and shows **Immune**.
- ▲ = bonus damage, ▼ = reduced, ✕ = immune.

## Damage table

Rows are the **target** element, columns the **attacking** element.

| Target ↓ / Attack → | Neutral | Water | Earth | Fire | Wind | Poison | Holy | Shadow | Ghost | Undead |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Neutral** | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 100% | 70% ▼ | 100% |
| **Water** | 100% | 25% ▼ | 100% | 90% ▼ | **175%** ▲ | 100% | 100% | 100% | 100% | 100% |
| **Earth** | 100% | 100% | 25% ▼ | **150%** ▲ | 90% ▼ | **125%** ▲ | 100% | 100% | 100% | 100% |
| **Fire** | 100% | **150%** ▲ | 90% ▼ | 25% ▼ | 100% | **125%** ▲ | 100% | 100% | 100% | 100% |
| **Wind** | 100% | 90% ▼ | **150%** ▲ | 100% | 25% ▼ | **125%** ▲ | 100% | 100% | 100% | 100% |
| **Poison** | 100% | 100% | 100% | 100% | 100% | **0%** ✕ | 100% | 50% ▼ | 100% | 50% ▼ |
| **Holy** | 100% | 75% ▼ | 75% ▼ | 75% ▼ | 75% ▼ | 75% ▼ | **0%** ✕ | **125%** ▲ | 75% ▼ | 100% |
| **Shadow** | 100% | 100% | 100% | 100% | 100% | 50% ▼ | **125%** ▲ | **0%** ✕ | 75% ▼ | **0%** ✕ |
| **Ghost** | 70% ▼ | 100% | 100% | 100% | 100% | 100% | 100% | 100% | **125%** ▲ | 100% |
| **Undead** | 100% | 100% | 100% | **125%** ▲ | 100% | **0%** ✕ | **150%** ▲ | **0%** ✕ | 100% | **0%** ✕ |

## Quick matchups

| Attack | Strong against | Weak against (or immune) |
| --- | --- | --- |
| Neutral | — | Ghost 70% |
| Water | Fire 150% | Water 25%, Wind 90%, Holy 75% |
| Earth | Wind 150% | Earth 25%, Fire 90%, Holy 75% |
| Fire | Earth 150%, Undead 125% | Water 90%, Fire 25%, Holy 75% |
| Wind | Water 175% | Earth 90%, Wind 25%, Holy 75% |
| Poison | Earth 125%, Fire 125%, Wind 125% | Poison 0%, Holy 75%, Shadow 50%, Undead 0% |
| Holy | Shadow 125%, Undead 150% | Holy 0% |
| Shadow | Holy 125% | Poison 50%, Shadow 0%, Undead 0% |
| Ghost | Ghost 125% | Neutral 70%, Holy 75%, Shadow 75% |
| Undead | — | Poison 50%, Shadow 0%, Undead 0% |

## Troop skills

Only skills that deal damage are listed. Buffs, heals and shields have no element.

| Troop | Skill | Kind | Element |
| --- | --- | --- | --- |
| Warden | Sword Swing | basic | Neutral |
| Warden | Tempered Strike | active | Fire |
| Warden | Sweeping Cut | active | Neutral |
| Warden | Moon Slice | active | Shadow |
| Warden | Lantern Flare | active | Fire |
| Warden | Shielded Lunge | active | Neutral |
| Wizard | Fireball | basic | Fire |
| Wizard | Firebolt | active | Fire |
| Wizard | Storm Rain | active | Water |
| Wizard | Meteor Storm | active | Fire |
| Wizard | Arcane Ward | passive | Neutral |
| Wizard | Ignite | active | Fire |
| Wizard | Frost Nova | active | Water |
| Priest | Sacred Spark | basic | Holy |
| Priest | Mend | active | Neutral |
| Priest | Sanctuary | passive | Neutral |
| Priest | Radiant Bolt | active | Holy |
| Priest | Purifying Light | active | Neutral |
| Priest | Consecrated Nova | active | Holy |
| Bard | Sound Wave | basic | Wind |
| Bard | Discord | active | Shadow |
| Bard | Resonant Chord | active | Wind |
| Bard | Lullaby | active | Neutral |
| Merchant | Two-Handed Axe Swing | basic | Neutral |
| Merchant | Coin Burst | active | Forced Neutral |
| Merchant | Greataxe Cleave | active | Neutral |
| Merchant | Bribe | active | Forced Neutral |
| Merchant | Heavy Overhead | active | Neutral |
| Rogue | Dagger Slash | basic | Neutral |
| Rogue | Backstab | active | Neutral |
| Rogue | Twin Strike | active | Neutral |
| Rogue | Fan of Knives | active | Neutral |
| Rogue | Venom Coating | active | Poison |
| Rogue | Shadow Step | active | Shadow |
| Ninja | Shuriken Throw | basic | Neutral |
| Ninja | Shuriken Fan | active | Neutral |
| Ninja | Shadow Star | active | Shadow |
| Ninja | Shuriken Sparks | active | Fire |
| Ninja | Kunai Barrage | active | Neutral |
| Ninja | Caltrops | active | Neutral |
| Brawler | Jab Cross | basic | Neutral |
| Brawler | Flurry of Blows | active | Neutral |
| Brawler | Spinning Kick | active | Wind |
| Brawler | Charging Wave | active | Wind |
| Brawler | Counter Stance | passive | Neutral |
| Brawler | Concussive Blow | active | Neutral |
| Brawler | Combo Rhythm | passive | Neutral |
| Crusader | Mace Strike | basic | Neutral |
| Crusader | Judgement Smite | active | Holy |
| Crusader | Shield Slam | active | Neutral |
| Crusader | Consecrated Ground | active | Holy |
| Crusader | Retribution | passive | Holy |
| Gunner | Carbine Shot | basic | Neutral |
| Gunner | Buckshot Blast | active | Neutral |
| Gunner | Armor-Piercing Round | active | Forced Neutral |
| Gunner | Bullet Rain | active | Neutral |
| Gunner | Incendiary Round | active | Fire |
| Gunner | Backstep Shot | active | Neutral |
| Archer | Pinning Shot | active | Neutral |
| Archer | Piercing Shot | active | Neutral |
| Archer | Volley | active | Neutral |
| Archer | Longbow Shot | basic | Neutral |
| Archer | Marked Prey | active | Neutral |
| Reaper | Scythe Sweep | basic | Neutral |
| Reaper | Blood Harvest | active | Shadow |
| Reaper | Crimson Eclipse | active | Shadow |
| Reaper | Executioner's Mark | active | Ghost |
| Dragoon | Halberd Thrust | basic | Neutral |
| Dragoon | Skyward Leap | active | Wind |
| Dragoon | Piercing Skewer | active | Neutral |
| Dragoon | Dragonrend Sweep | active | Fire |
| Samurai | Twin Katana | basic | Neutral |
| Samurai | Triple Slash | active | Neutral |
| Samurai | Death Mark | active | Shadow |
| Samurai | Crimson Iaido | active | Neutral |
| Alchemist | Flask Toss | basic | Neutral |
| Alchemist | Miasma Pool | active | Poison |
| Alchemist | Tonic Toss | active | Neutral |
| Alchemist | Volatile Flask | active | Fire |
| Alchemist | Volatile Brew | passive | Fire |

## Monsters

| Monster | Element | Boss |
| --- | --- | --- |
| Crypt Skeleton | Undead |  |
| Zombie | Undead |  |
| Slime | Water |  |
| Bat Familiar | Shadow |  |
| Earthlime | Earth |  |
| Treant | Earth |  |
| Earthliar | Earth |  |
| Two-Headed Serpent | Fire | Yes |
| Dune Stalker | Earth |  |
| Sunscale Scorpion | Poison |  |
| Dustwisp | Wind |  |
| Kharok, the Sunscarred Colossus | Fire | Yes |
| Sporeling Dasher | Poison |  |
| Blightcap Brute | Poison |  |
| Gloomspore Puffball | Poison |  |
| Mycelion, the Bog Sovereign | Earth | Yes |
| Rimefang Wolf | Water |  |
| Frostback Brute | Water |  |
| Cryowisp | Water |  |
| Skarr, the Glacial Monarch | Water | Yes |
| Hollow Regent | Ghost | Yes |

The Crypt Sovereign (Level 10 MVP) uses the Zombie kit, so it is Undead.

### Monster and boss spells

| Spell | Element |
| --- | --- |
| Two-Headed Serpent · Fire Breath | Fire |
| Two-Headed Serpent · Ice Cone | Water |
| Kharok · Solar Rupture | Fire |
| Skarr · Glacial Shatter | Water |
| Mycelion · Sporefall Bloom | Poison |
| Hollow Regent · Void Singularity | Ghost |

## Elemental equipment

Weapons and ammo endow Neutral skills. Armor sets the wearer's own element for incoming hits. Untagged items are Neutral.

| Item | Slot | Element | Effect |
| --- | --- | --- | --- |
| Ember Staff | weapon | Fire | Neutral skills deal Fire |
| Ember Shells | ammo | Fire | Neutral skills deal Fire |
| White Linen Vestment | armor | Holy | Wearer becomes Holy |
| Charcoal Wrap Gi | armor | Shadow | Wearer becomes Shadow |
| Templar Broadsword | weapon | Holy | Neutral skills deal Holy |
| Emberglass Blade | weapon | Fire | Neutral skills deal Fire |
| Frostbite Gladius | weapon | Water | Neutral skills deal Water |
| Venomfang Twin-Daggers | weapon | Poison | Neutral skills deal Poison |
| Frost-Stringed Harp | weapon | Water | Neutral skills deal Water |
| Iron Wind-Shuriken | weapon | Wind | Neutral skills deal Wind |
| Eclipse Shadow-Kunai | weapon | Shadow | Neutral skills deal Shadow |
| Ember-Forged Gauntlets | weapon | Fire | Neutral skills deal Fire |
| Sunlit Bastion Warhammer | weapon | Holy | Neutral skills deal Holy |
| Frostveil Pale-Reaper | weapon | Water | Neutral skills deal Water |
| Steppe-Wind Halberd | weapon | Wind | Neutral skills deal Wind |
| Rime-Edged Nodachi | weapon | Water | Neutral skills deal Water |

## Adding elements

- **Skill:** set `"element"` in `src/sim/skills.config.json` to one of `neutral`, `water`, `earth`, `fire`, `wind`, `poison`, `holy`, `shadow`, `ghost`, `undead`, or `forcedNeutral`.
- **Monster:** set `"element"` (and optionally `"attackElement"`) in `src/sim/monsters.config.json`.
- **Equipment:** set `"element"` on a `weapon`, `ammo` or `armor` entry in `src/sim/equipment.config.json`. Other slots ignore it.
- **Boss spell:** add the skill ID to `MONSTER_SKILL_ELEMENTS` in `src/sim/elements.ts`.
