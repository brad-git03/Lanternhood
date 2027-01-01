# The Last Lantern weapon catalog

## Editing weapons

Open [src/sim/equipment.config.json](src/sim/equipment.config.json) and search for the item ID from the table.
Edit `bonuses` for equipment bonuses and `description` for the text shown in the equipment inspector.

For example, `watchmans-shortsword` has `"bonuses": [["damage", 4], ["maxHp", 6], ["attackSpeedPct", 4]]`.
`["attackSpeedPct", 4]` gives 4% Attack Speed. See [EQUIPMENT.md](EQUIPMENT.md#editing-equipment) for all keys and conditional bonus examples. Saved custom stat overrides can replace the flat catalog values for an item.

## Base weapon stats

158 weapons across 20 troop classes. Values are the base catalog bonuses before custom overrides, tempering, and rolled options. A blank Element cell means the weapon has no element configured.

**HP** = Max HP · **DMG** = Damage · **MATK** = Magic Attack · **DEF** = Defense · **ASPD** = Attack Speed · **CSPD** = Cast Speed · **CRIT** = Crit Chance · **CDMG** = Crit Damage · **SPD** = Move Speed · **RNG** = Range · **REC** = Recovery (ms)

### Aegis Sage

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Vellum Grimoire | `vellum-grimoire` | +12 MATK, +8% CSPD, +2 INT |  |
| Common | Copperbound Grimoire | `copperbound-grimoire` | +10 MATK, +20 HP, +2 DEF, +2 VIT |  |
| Common | Arcane Script Tome | `arcane-script-tome` | +15 MATK, +4% CRIT, +2 INT |  |
| Rare | Runeward Grimoire | `runeward-grimoire` | +26 MATK, +14% CSPD, +10% After-Skill Delay Reduction · −12% Aegis Ward CD |  |
| Rare | Aetherbound Grimoire | `aetherbound-grimoire` | +25 MATK, +40 HP, +4 DEF, +4% Max HP, +5% Crit Defense · +20% Aegis Ward absorption |  |
| Rare | Astral Inscription Tome | `astral-inscription-tome` | +32 MATK, +4% MATK, +8% CRIT, +20% Arcane Downpour DMG |  |
| Legendary | Sanctum Grimoire | `sanctum-grimoire` | +48 MATK, +60 HP, +6 DEF, +14% CSPD, +5% MATK, +8% Crit Defense · Sanctuary Aegis |  |
| Mythic | Eternal Aegis Grimoire | `eternal-aegis-grimoire` | +70 MATK, +85 HP, +8% MATK, +6% Max HP, +18% CSPD, +15% After-Skill Delay Reduction · Eternal Sanctuary |  |

### Alchemist

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Cork-and-Twine Sling | `cork-and-twine-sling` | +14 DMG, +0.2 RNG, +2 DEX |  |
| Common | Brass Sling Cradle | `brass-sling-cradle` | +7 DMG, +7 MATK, +6% CSPD |  |
| Common | Glass-Vial Projector | `glass-vial-projector` | +15 MATK, +8% CSPD, +2 INT |  |
| Rare | Copper-Coil Launcher | `copper-coil-launcher` | +32 DMG, +10% ASPD, +0.4 RNG, +8% DEF Penetration, +20% Flask Toss DMG |  |
| Rare | Alembic Bandolier | `alembic-bandolier` | +15 DMG, +15 MATK, +12% CSPD, +8% Healing Power · +15% Tonic Toss Heal (mult) |  |
| Rare | Volatile Flask Cannon | `volatile-flask-cannon` | +30 MATK, +4% MATK, +14% CSPD, +20% Miasma Pool DMG |  |
| Legendary | Philosopher's Crucible | `philosophers-crucible` | +25 DMG, +25 MATK, +14% CSPD, +8% CRIT, +10% After-Skill Delay Reduction · Alchemical Overreaction |  |
| Mythic | Elixir of the Last Lantern | `elixir-of-the-last-lantern` | +36 DMG, +36 MATK, +18% CSPD, +12% CRIT, +12% Healing Power, +15% After-Skill Delay Reduction · Grand Catalytic Reaction |  |

### Archer

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Oak Longbow | `oak-longbow` | +15 DMG, +0.4 RNG, +2 DEX |  |
| Common | Yew Shortbow | `yew-shortbow` | +12 DMG, +8% ASPD, +2 AGI |  |
| Common | Hunter's Recurve | `hunters-recurve` | +13 DMG, +5% CRIT, +10% CDMG |  |
| Rare | Fenwood Longbow | `fenwood-longbow` | +32 DMG, +0.5 RNG, +8% Ranged DMG, +4 DEX, +25% Horizon Piercer DMG |  |
| Rare | Windrunner Shortbow | `windrunner-shortbow` | +26 DMG, +14% ASPD, +10% After-Skill Delay Reduction, +4 AGI, +20% Double Strafing DMG |  |
| Rare | Sunscar Hornbow | `sunscar-hornbow` | +30 DMG, +8% CRIT, +20% CDMG, +6% DEF Penetration, +20% Skyfall Arrowstorm DMG |  |
| Legendary | Frostveil Sinew Recurve | `frostveil-sinew-recurve` | +50 DMG, +0.5 RNG, +14% ASPD, +10% Ranged DMG, +6 DEX · Frostveil Ricochet |  |
| Mythic | Eagle-Eye Composite Greatbow | `eagle-eye-composite-greatbow` | +75 DMG, +0.6 RNG, +12% CRIT, +35% CDMG, +12% Ranged DMG, +10% DMG vs. Bosses · Celestial Arrowfall |  |

### Bard

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Pinewood Lute | `pinewood-lute` | +12 MATK, +8% CSPD, +2 INT |  |
| Common | Cedar Travel Mandolin | `cedar-travel-mandolin` | +10 MATK, +20 HP, +0.15 SPD, +2 VIT |  |
| Common | Silverstring Lyre | `silverstring-lyre` | +15 MATK, +5% CRIT, +2 LUK |  |
| Rare | Gilded Oasis Lute | `gilded-oasis-lute` | +26 MATK, +14% CSPD, +12% After-Skill Delay Reduction · −12% Battle Song CD |  |
| Rare | Oakheart Mandolin | `oakheart-mandolin` | +25 MATK, +40 HP, +4% Max HP, +5% Crit Defense · +25% Hymn of Focus duration |  |
| Rare | Frost-Stringed Harp | `frost-stringed-harp` | +32 MATK, +4% MATK, +8% CRIT, +18% CDMG, +25% Discord DMG | Water |
| Legendary | Hollowbone Lute | `hollowbone-lute` | +48 MATK, +5% MATK, +16% CSPD, +60 HP, +15% After-Skill Delay Reduction · Harmonic Resonance |  |
| Mythic | Resonant Sovereign Lyre | `resonant-sovereign-lyre` | +70 MATK, +8% MATK, +20% CSPD, +85 HP, +6% Max HP, +20% After-Skill Delay Reduction · Eternal Symphony |  |

### Brawler

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Wrapped Knuckle Wraps | `wrapped-knuckle-wraps` | +12 DMG, +8% ASPD, +2 AGI |  |
| Common | Studded Leather Cestus | `studded-leather-cestus` | +10 DMG, +20 HP, +2 DEF, +2 VIT |  |
| Common | Iron Impact Fists | `iron-impact-fists` | +15 DMG, +12% CDMG, +2 STR |  |
| Rare | Rimeclaw Wraps | `rimeclaw-wraps` | +26 DMG, +14% ASPD, +10% After-Skill Delay Reduction, +4 AGI · +1 Flurry stack |  |
| Rare | Ember-Forged Gauntlets | `ember-forged-gauntlets` | +32 DMG, +22% CDMG, +8% DEF Penetration, +4 STR, +25% Meteor Knuckle DMG | Fire |
| Rare | Stonehide Cestus | `stonehide-cestus` | +25 DMG, +45 HP, +4% Max HP, +4 DEF, +5% Crit Defense · +25% Iron Reversal duration |  |
| Legendary | Blood Bracers | `blood-bracers` | +50 DMG, +16% ASPD, +8% CRIT, +15% After-Skill Delay Reduction, +6 STR · Relentless Combination |  |
| Mythic | Titan-Iron Knuckledusters | `titan-iron-knuckledusters` | +75 DMG, +90 HP, +18% ASPD, +30% CDMG, +12% DEF Penetration, +20% After-Skill Delay Reduction · Titan's Final Impact |  |

### Crusader

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Templar Broadsword | `templar-broadsword` | +15 DMG, +10 HP, +2 STR | Holy |
| Common | Iron Kite & Flail | `iron-kite-flail` | +10 DMG, +15 HP, +3 DEF |  |
| Common | Pilgrim's Warhammer | `pilgrims-warhammer` | +12 DMG, +20 HP, +3 VIT |  |
| Rare | Permafrost Morning-Star & Bulwark | `permafrost-morning-star-bulwark` | +25 DMG, +35 HP, +6 DEF, +8% Crit Defense · +20% Guardian's Covenant shield |  |
| Rare | Sunlit Bastion Warhammer | `sunlit-bastion-warhammer` | +28 DMG, +45 HP, +5% Max HP, +4 VIT · +25% Guardian's Covenant duration | Holy |
| Rare | Consecrated Greatblade | `consecrated-greatblade` | +32 DMG, +25 HP, +10% Holy DMG, +4 STR, +25% Aegis Reprisal DMG | Holy |
| Legendary | Dawnbreaker Mace & Aegis | `dawnbreaker-mace-aegis` | +48 DMG, +70 HP, +7% Max HP, +9 DEF, +12% Crit Defense · Dawnbreaker's Protection |  |
| Mythic | Sanctified Tower-Shield & Mace | `sanctified-tower-shield-mace` | +70 DMG, +100 HP, +10% Max HP, +14 DEF, +18% Crit Defense, +8 VIT · Divine Bastion |  |

### Cryomancer

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Frostwood Staff | `frostwood-staff` | +15 MATK, +3 INT | Water |
| Common | Winter Rod | `winter-rod` | +12 MATK, +8% CSPD, +2 INT | Water |
| Common | Icicle Scepter | `icicle-scepter` | +13 MATK, +5% CRIT, +2 LUK | Water |
| Rare | Glacial Scepter | `glacial-scepter` | +32 MATK, +4% MATK, +8% Water DMG, +25% Glacial Burst DMG | Water |
| Rare | Winter's Fang | `winters-fang` | +30 MATK, +8% CRIT, +20% CDMG, +4 INT, +25% Frost Lance DMG | Water |
| Rare | Snowveil | `snowveil` | +26 MATK, +14% CSPD, +12% After-Skill Delay Reduction · +20% Ice Prison freeze | Water |
| Legendary | Shard of Permafrost | `shard-of-permafrost` | +52 MATK, +6% MATK, +14% CSPD, +12% Water DMG · Permafrost Shatter | Water |
| Mythic | Borealis, Heart of Eternal Winter | `borealis-heart-of-eternal-winter` | +78 MATK, +10% MATK, +18% CSPD, +12% CRIT, +15% Water DMG, +15% After-Skill Delay Reduction · Boreal Collapse | Water |

### Dragoon

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Ash-Shafted Partisan | `ash-shafted-partisan` | +10 DMG, +20 HP, +3 VIT |  |
| Common | Iron-Tipped Pike | `iron-tipped-pike` | +15 DMG, +0.3 RNG, +2 STR |  |
| Common | Windpiercer Lance | `windpiercer-lance` | +12 DMG, +8% ASPD, +2 AGI |  |
| Rare | Steppe-Wind Halberd | `steppe-wind-halberd` | +26 DMG, +14% ASPD, +0.3 RNG, +10% After-Skill Delay Reduction, +20% Halberd Thrust DMG | Wind |
| Rare | Mire-Scale Glaive | `mire-scale-glaive` | +25 DMG, +45 HP, +5% Max HP, +4 DEF · +20% Dragon Fang HP bonus (capped) |  |
| Rare | Dragonbone Pike | `dragonbone-pike` | +32 DMG, +0.4 RNG, +10% DMG vs. Bosses, +8% DEF Penetration, +25% Piercing Skewer DMG |  |
| Legendary | Glacial Dragon-Lance | `glacial-dragon-lance` | +50 DMG, +65 HP, +7% Max HP, +0.4 RNG, +12% DEF Penetration · Dragon's Piercing Fang |  |
| Mythic | Skyrend Sovereign Halberd | `skyrend-sovereign-halberd` | +75 DMG, +95 HP, +9% Max HP, +0.5 RNG, +15% DMG vs. Bosses, +15% DEF Penetration, +25% CDMG · Sovereign Dragonfall |  |

### Druid

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Willow Staff | `willow-staff` | +15 MATK, +3 INT | Earth |
| Common | Vinewood Branch | `vinewood-branch` | +10 MATK, +20 HP, +3 VIT | Earth |
| Common | Herbalist's Rod | `herbalists-rod` | +12 MATK, +8% CSPD, +2 INT | Earth |
| Rare | Verdant Blossom | `verdant-blossom` | +32 MATK, +4% MATK, +8% Earth DMG, +25% Entangling Roots DMG | Earth |
| Rare | Ancient Oak | `ancient-oak` | +25 MATK, +45 HP, +5% Max HP, +4 DEF · +25% Barkskin duration | Earth |
| Rare | Sylvan Whisper | `sylvan-whisper` | +26 MATK, +14% CSPD, +12% After-Skill Delay Reduction · −15% Entangling Roots CD | Earth |
| Legendary | Heart of Yggdrasil | `heart-of-yggdrasil` | +50 MATK, +6% MATK, +70 HP, +6% Max HP, +14% CSPD, +10% Earth DMG · Yggdrasil's Embrace | Earth |
| Mythic | Everbloom, Root of Creation | `everbloom-root-of-creation` | +72 MATK, +8% MATK, +100 HP, +8% Max HP, +18% CSPD, +18% After-Skill Delay Reduction, +12% Earth DMG · Primordial Forest | Earth |

### Fencer

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Practice Foil | `practice-foil` | +12 DMG, +8% ASPD, +2 AGI |  |
| Common | Silvered Smallsword | `silvered-smallsword` | +13 DMG, +5% CRIT, +10% CDMG |  |
| Common | Ironpiercer Estoc | `ironpiercer-estoc` | +15 DMG, +4% DEF Penetration, +2 DEX |  |
| Rare | Duelist's Swept Rapier | `duelists-swept-rapier` | +30 DMG, +8% CRIT, +22% CDMG, +4 LUK, +25% Riposte DMG |  |
| Rare | Windthread Foil | `windthread-foil` | +26 DMG, +14% ASPD, +12% After-Skill Delay Reduction, +4 AGI · −12% Piercing Lunge CD |  |
| Rare | Sunscar Estoc | `sunscar-estoc` | +32 DMG, +0.2 RNG, +12% DEF Penetration, +8% DMG vs. Bosses · +20% Exposed HP bonus (capped) | Fire |
| Legendary | Rimefrost Épée | `rimefrost-epee` | +50 DMG, +14% ASPD, +25% CDMG, +15% DEF Penetration · Glacial Riposte | Water |
| Mythic | Thousandfold Starpoint | `thousandfold-starpoint` | +72 DMG, +18% ASPD, +14% CRIT, +35% CDMG, +20% DEF Penetration, +15% After-Skill Delay Reduction · Thousandfold Execution |  |

### Gunner

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Brass Carbine | `brass-carbine` | +15 DMG, +12% CDMG, +2 STR |  |
| Common | Flintlock Pistol | `flintlock-pistol` | +13 DMG, +5% CRIT, +2 DEX |  |
| Common | Sparkshot Repeater | `sparkshot-repeater` | +12 DMG, +8% ASPD, +2 AGI |  |
| Rare | Cryo-Lock Rifle | `cryo-lock-rifle` | +32 DMG, +0.4 RNG, +8% Ranged DMG, +6% DEF Penetration · +25% Deadeye Cannon DMG |  |
| Rare | Twin-Barrel Steppe Repeater | `twin-barrel-steppe-repeater` | +26 DMG, +14% ASPD, +12% After-Skill Delay Reduction, +4 AGI · +1 Cartridge on Trigger Rush |  |
| Rare | Longshot Marksman's Rifle | `longshot-marksmans-rifle` | +30 DMG, +8% CRIT, +22% CDMG, +4 DEX · +25% Backstep Shot DMG |  |
| Legendary | Brassfire Carbine | `brassfire-carbine` | +50 DMG, +16% ASPD, +10% CRIT, +10% Ranged DMG, +15% After-Skill Delay Reduction · Overclocked Barrage |  |
| Mythic | Sovereign Siege Musket | `sovereign-siege-musket` | +76 DMG, +20% ASPD, +12% CRIT, +30% CDMG, +12% Ranged DMG, +15% DEF Penetration · Sovereign Artillery |  |

### Merchant

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Iron Scale Mace | `iron-scale-mace` | +16 DMG, +3 STR |  |
| Common | Brass-Bound Hammer | `brass-bound-hammer` | +12 DMG, +20 HP, +2 VIT |  |
| Common | Trader's Cleaver | `traders-cleaver` | +14 DMG, +15% CDMG, +2 LUK |  |
| Rare | Ironwood Woodsman Axe | `ironwood-woodsman-axe` | +34 DMG, +8% DEF Penetration, +5 STR · +25% Heavy Overhead DMG |  |
| Rare | Caravan Halberd-Axe | `caravan-halberd-axe` | +28 DMG, +45 HP, +4 DEF, +4% Max HP · +25% Greed is Good duration |  |
| Rare | Goldweight Warhammer | `goldweight-warhammer` | +30 DMG, +8% CRIT, +25% CDMG, +4 LUK · +25% Coin Burst DMG |  |
| Legendary | Gilded Ledger Cleaver | `gilded-ledger-cleaver` | +55 DMG, +10% CRIT, +30% CDMG, +12% DEF Penetration, +6 STR · Golden Crushing Blow |  |
| Mythic | Bullion War-Greataxe | `bullion-war-greataxe` | +82 DMG, +85 HP, +40% CDMG, +18% DEF Penetration, +12% Boss DMG, +8 STR · Bullion Cataclysm |  |

### Necromancer

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Forgotten Tome | `forgotten-tome` | +15 MATK, +3 INT | Shadow |
| Common | Bonebound Codex | `bonebound-codex` | +10 MATK, +20 HP, +3 VIT | Shadow |
| Common | Whispering Grimoire | `whispering-grimoire` | +12 MATK, +8% CSPD, +2 INT | Shadow |
| Rare | Soulkeeper's Codex | `soulkeepers-codex` | +32 MATK, +4% MATK, +8% Shadow DMG · +25% Soul Bolt DMG | Shadow |
| Rare | Testament of Bones | `testament-of-bones` | +25 MATK, +45 HP, +4% Max HP, +6% Crit Defense · +25% Gravebind Field duration | Shadow |
| Rare | Phantom Scripture | `phantom-scripture` | +28 MATK, +14% CSPD, +12% After-Skill Delay Reduction · −15% Withering Brand CD | Shadow |
| Legendary | Codex of the Fallen | `codex-of-the-fallen` | +52 MATK, +6% MATK, +14% CSPD, +12% Shadow DMG, +60 HP · Contagion of the Fallen | Shadow |
| Mythic | Necronomicon, Covenant of the Abyss | `necronomicon-covenant-of-the-abyss` | +78 MATK, +10% MATK, +18% CSPD, +15% Shadow DMG, +18% After-Skill Delay Reduction, +80 HP · Covenant of the Abyss | Shadow |

### Ninja

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Steel Kunai | `steel-kunai` | +15 DMG, +8% ASPD, +2 AGI |  |
| Common | Iron Wind-Shuriken | `iron-wind-shuriken` | +7 DMG, +7 MATK, +5% CRIT | Wind |
| Common | Spiritbound Kunai | `spiritbound-kunai` | +15 MATK, +8% CSPD, +2 INT |  |
| Rare | Gloomspore Kunai-Star | `gloomspore-kunai-star` | +32 DMG, +14% ASPD, +8% DEF Penetration, +4 AGI · +25% Shadow Star DMG |  |
| Rare | Frost-Edge Throwing Glaive | `frost-edge-throwing-glaive` | +16 DMG, +16 MATK, +10% ASPD, +6% CRIT · +25% Shadow Clone duration |  |
| Rare | Elemental Seal Shuriken | `elemental-seal-shuriken` | +32 MATK, +5% MATK, +14% CSPD, +10% After-Skill Delay Reduction · +25% Ninpou Flame DMG |  |
| Legendary | Crimson Crescent Star | `crimson-crescent-star` | +26 DMG, +26 MATK, +14% ASPD, +14% CSPD, +15% After-Skill Delay Reduction · Crimson Shadow Formation |  |
| Mythic | Eclipse Shadow-Kunai | `eclipse-shadow-kunai` | +38 DMG, +38 MATK, +18% ASPD, +18% CSPD, +10% CRIT, +20% After-Skill Delay Reduction · Eclipse Shuriken Storm | Shadow |

### Priest

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Birch Prayer Staff | `birch-prayer-staff` | +15 MATK, +3% Healing Power, +2 INT |  |
| Common | Silver-Ringed Crosier | `silver-ringed-crosier` | +12 MATK, +8% CSPD, +2 INT |  |
| Common | Blessed Oak Rod | `blessed-oak-rod` | +10 MATK, +20 HP, +2 DEF, +2 VIT |  |
| Rare | Mirebloom Staff-Wand | `mirebloom-staff-wand` | +32 MATK, +4% MATK, +8% Healing Power · +20% Mend healing |  |
| Rare | Frost-Glass Sanctuary Rod | `frost-glass-sanctuary-rod` | +25 MATK, +45 HP, +4% Max HP, +6% Crit Defense · +25% Blessing duration |  |
| Rare | Choirlight Crosier | `choirlight-crosier` | +26 MATK, +14% CSPD, +12% After-Skill Delay Reduction, +5% Healing Power · −12% Mend CD |  |
| Legendary | Sunpetal Scepter | `sunpetal-scepter` | +50 MATK, +6% MATK, +12% Healing Power, +14% CSPD, +60 HP · Sunpetal Grace |  |
| Mythic | Seraphic Dawn Staff | `seraphic-dawn-staff` | +72 MATK, +8% MATK, +15% Healing Power, +18% CSPD, +85 HP, +18% After-Skill Delay Reduction · Seraphic Sanctuary |  |

### Reaper

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Rusted Field Scythe | `rusted-field-scythe` | +10 DMG, +20 HP, +2 VIT |  |
| Common | Grave-Iron Crescent Scythe | `grave-iron-crescent-scythe` | +14 DMG, +5% CRIT, +10% CDMG |  |
| Common | Bonehook Scythe | `bonehook-scythe` | +12 DMG, +8% ASPD, +2 AGI |  |
| Rare | Bog-Moss Bone Harvester | `bog-moss-bone-harvester` | +25 DMG, +45 HP, +4% Max HP, +3 DEF, +18% Blood Harvest DMG |  |
| Rare | Sunbleached Executioner Scythe | `sunbleached-executioner-scythe` | +32 DMG, +8% CRIT, +20% CDMG, +8% DMG vs. Bosses, +20% Crimson Eclipse DMG |  |
| Rare | Soulrend Crescent | `soulrend-crescent` | +28 DMG, +12% ASPD, +25 HP, +10% After-Skill Delay Reduction, +15% Scythe Sweep DMG |  |
| Legendary | Frostveil Pale-Reaper | `frostveil-pale-reaper` | +48 DMG, +65 HP, +6% Max HP, +14% ASPD, +6% Crit Defense · Frozen Harvest | Water |
| Mythic | Crimson Eclipse Greatscythe | `crimson-eclipse-greatscythe` | +70 DMG, +90 HP, +8% Max HP, +12% CRIT, +30% CDMG, +15% After-Skill Delay Reduction · Blood Dominion |  |

### Rogue

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Iron Parrying Dagger | `iron-parrying-dagger` | +12 DMG, +8% ASPD, +2 AGI |  |
| Common | Crypt-Steel Stiletto | `crypt-steel-stiletto` | +15 DMG, +5% CRIT, +2 LUK |  |
| Common | Viper's Fang | `vipers-fang` | +13 DMG, +0.15 SPD, +10% CDMG |  |
| Rare | Frostglass Shivs | `frostglass-shivs` | +30 DMG, +8% CRIT, +22% CDMG, +4 LUK · +25% Backstab DMG |  |
| Rare | Sunscar Curved Kris | `sunscar-curved-kris` | +26 DMG, +14% ASPD, +12% After-Skill Delay Reduction, +4 AGI · −12% Fan of Knives CD |  |
| Rare | Toxic Crescent Blades | `toxic-crescent-blades` | +28 DMG, +10% ASPD, +10% Poison DMG, +6% DEF Penetration · +25% Venom Coating DMG | Poison |
| Legendary | Venomfang Twin-Daggers | `venomfang-twin-daggers` | +50 DMG, +16% ASPD, +10% CRIT, +12% Poison DMG, +10% DEF Penetration · Venomfang Rupture | Poison |
| Mythic | Nightshade Assassin Blades | `nightshade-assassin-blades` | +72 DMG, +18% ASPD, +12% CRIT, +35% CDMG, +15% DEF Penetration, −30ms REC · Nightshade Massacre |  |

### Samurai

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Lacquered Practice Katana | `lacquered-practice-katana` | +4 DMG, +6% ASPD, +4% CRIT |  |
| Common | Folded-Iron Uchigatana | `folded-iron-uchigatana` | +5 DMG, +8% ASPD, +6% CRIT |  |
| Rare | Twin-Edge Wakizashi & Blade | `twin-edge-wakizashi-blade` | +6 DMG, +10% ASPD, +15% CDMG |  |
| Rare | Sunscar Tempered Tachi | `sunscar-tempered-tachi` | +7 DMG, +8% CRIT, +20% CDMG |  |
| Legendary | Rime-Edged Nodachi | `rime-edged-nodachi` | +8 DMG, +0.2 RNG, +10% ASPD | Water |
| Mythic | Crimson Iaido Muramasa | `crimson-iaido-muramasa` | +9 DMG, +12% ASPD, +10% CRIT, +25% CDMG |  |

### Warden

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Watchman's Shortsword | `watchmans-shortsword` | +10 DMG, +15 HP, +3 DEF, +2 VIT |  |
| Common | Wick-Iron Bastard Sword | `wick-iron-bastard-sword` | +13 DMG, +2 DEF, +5% CRIT |  |
| Common | Sentinel's Warblade | `sentinels-warblade` | +15 DMG, +6% ASPD, +2 STR |  |
| Rare | Frostbite Gladius | `frostbite-gladius` | +25 DMG, +40 HP, +6 DEF, +8% Crit Defense · +25% Lantern Bulwark DR duration | Water |
| Rare | Mire-Tempered Broadblade | `mire-tempered-broadblade` | +28 DMG, +5 DEF, +8% CRIT, +18% CDMG · +20% Shielded Lunge DMG |  |
| Rare | Vowkeeper Greatsword | `vowkeeper-greatsword` | +32 DMG, +3 DEF, +12% ASPD, +8% DEF Penetration · +25% Moon Slice DMG |  |
| Legendary | Emberglass Blade | `emberglass-blade` | +48 DMG, +10 DEF, +60 HP, +10% CRIT, +25% CDMG · Emberglass Retaliation | Fire |
| Mythic | Sovereign's Beacon Blade | `sovereigns-beacon-blade` | +70 DMG, +15 DEF, +90 HP, +8% Max HP, +15% Crit Defense, +12% ASPD, +8 VIT · Sovereign's Judgment |  |

### Wizard

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Ashwood Wand | `ashwood-wand` | +12 MATK, +8% CSPD, +2 INT |  |
| Common | Quartz-Tipped Focus | `quartz-tipped-focus` | +14 MATK, +5% CRIT, +2 LUK |  |
| Common | Embercore Staff | `embercore-staff` | +16 MATK, +3 INT |  |
| Rare | Glacial Spire Wand | `glacial-spire-wand` | +28 MATK, +14% CSPD, +12% After-Skill Delay Reduction · −15% Jupitel Blast CD |  |
| Rare | Mire-Amber Spellstaff | `mire-amber-spellstaff` | +34 MATK, +5% MATK, +0.3 RNG, +4 INT · +25% Firebolt DMG |  |
| Rare | Astral Crystal Focus | `astral-crystal-focus` | +30 MATK, +8% CRIT, +25% CDMG, +4 LUK · +25% Meteor Storm DMG |  |
| Legendary | Cinderheart Rod | `cinderheart-rod` | +56 MATK, +8% MATK, +14% CSPD, +12% Fire DMG, +25% CDMG · Cinderheart Cataclysm |  |
| Mythic | Astral Sovereign Scepter | `astral-sovereign-scepter` | +82 MATK, +12% MATK, +18% CSPD, +12% CRIT, +35% CDMG, +18% After-Skill Delay Reduction · Astral Convergence |  |
