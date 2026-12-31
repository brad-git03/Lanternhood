# Weapon Enchantments

The Last Lantern has six weapon enchantments. A weapon can have two different enchants, called runes in the Arcane Enchanting Altar. Every rarity grants a passive bonus. Rare, Epic and Mythic runes also unlock a combat effect.

## Passive bonuses and rarity odds

| Enchant | Passive bonus | Common (60%) | Uncommon (25%) | Rare (10%) | Epic (4%) | Mythic (1%) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Blazing | Damage | +6% | +10% | +15% | +21% | +28% |
| Frostbite | Damage | +6% | +10% | +15% | +21% | +28% |
| Vampiric | Damage | +6% | +10% | +15% | +21% | +28% |
| Tempest | Attack speed and cast speed | +4% each | +7% each | +10% each | +14% each | +19% each |
| Executioner | Crit chance / crit damage | +2 / +5 pp | +3 / +8 pp | +5 / +12 pp | +7 / +17 pp | +10 / +24 pp |
| Aegis | Armor / max HP | +0 / +4 | +0 / +7 | +1 / +11 | +1 / +16 | +2 / +22 |

Rarity odds apply independently to each newly rolled rune. `pp` means percentage points. Damage bonuses from both runes add together on eligible hits. For example, Rare Blazing and Epic Frostbite give +36% damage before other combat modifiers.

## Combat effects

| Enchant | Effect | Rare | Epic | Mythic | Cooldown |
| --- | --- | --- | --- | --- | --- |
| Blazing | **Burn** ticks once per second for three ticks. Each tick scales from the HP lost on the triggering hit. | 18% chance, 12% per tick | 23% chance, 16% per tick | 30% chance, 22% per tick | 4 s |
| Frostbite | **Frost Slow** slows the target's movement and attacks for 2.2 s. | 20% chance, 16% slow | 26% chance, 22% slow | 33% chance, 30% slow | 4 s |
| Vampiric | **Lifesteal** heals the attacker based on the HP lost on an eligible hit. | 5% lifesteal | 8% lifesteal | 12% lifesteal | None |
| Tempest | **Chain Lightning** hits the nearest other enemy within 2.5 tiles of the target, or hits the original target again if it is still alive. Damage scales from the HP lost on the triggering hit. | 14% chance, 30% damage | 20% chance, 42% damage | 27% chance, 55% damage | 3 s |
| Executioner | **Execute** adds damage when the target starts the hit at 30% HP or lower. | +12% damage | +20% damage | +30% damage | None |
| Aegis | **Protective Shield** shields the attacker for 3 s based on their max HP. | 15% chance, 8% of max HP | 21% chance, 12% of max HP | 28% chance, 17% of max HP | 5 s |

HP lost means the HP the target actually lost after mitigation and overkill. Vampiric and Executioner trigger automatically when their conditions are met. The on-hit effects require an eligible hit that takes HP off the target. Secondary hits and Soul Burst hits are excluded from direct-hit enchant bonuses and effects. Executioner also skips ultimate proc hits.

## How to enchant a weapon

1. Claim the Steppe Town briefing at Chapter 3, Step 3-2. Open **Enchanting** from the HUD dock to reach the **Arcane Enchanting Altar**.
2. Select an owned weapon and a zone stone. Each roll costs **1 zone stone and 3 Cyan Crystals**. You can lock one existing rune for **2 additional Purple Crystals** to preserve its enchant and rarity.
3. Roll and compare the offer. **Keep Old** discards the offer. **Equip New** applies it. Materials are spent when you roll and stay spent if you keep the old runes. A pending offer is saved and must be resolved before you roll again.

A roll without a lock draws its first rune from the stone's pool and its second from all six enchants, excluding the first rune. With a lock, the only rune rolled comes from the stone's pool, excluding the locked enchant. The current save stores enchants by base weapon ID, so copies of the same base weapon share the accepted runes.

## Zone stones

| Stone | Wild zone | Enchants in the stone's pool |
| --- | --- | --- |
| Verdant Rune Stone | Emberstead Fields | Tempest, Aegis, Executioner |
| Sunscar Ember Stone | Sunscar Steppe | Blazing, Executioner, Tempest |
| Mirewood Bog Stone | Mirewood Fen | Vampiric, Aegis, Blazing |
| Frostveil Glacial Stone | Frostveil Field | Frostbite, Aegis, Tempest |

Each zone's regular monsters and bosses have a **0.75% base drop rate** for their stone in wild combat. Zone stones can also appear as **Forged Finds** from skin banners.

## Implementation references

- [Enchant catalog, roll costs, odds and save logic](src/sim/enchanting.ts)
- [Status values](src/sim/statusEffects.ts) and [combat resolution](src/sim/encounter.ts)
- [Altar UI](src/ui/enchantModal.ts) and [feature unlock](src/sim/featureGates.ts)
- [Monster drop tables](src/sim/monsters.config.json) and [skin banner reward rules](src/sim/gacha.config.ts)
- [Enchant regression tests](src/sim/enchanting.test.ts)
