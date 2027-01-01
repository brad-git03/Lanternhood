# The Last Lantern weapon catalog

## Editing weapons

Open [src/sim/equipment.config.json](src/sim/equipment.config.json) and search for the item ID from the table.
Edit `bonuses` for equipment bonuses and `description` for the text shown in the equipment inspector.

For example, `watchmans-shortsword` has `"bonuses": [["damage", 4], ["maxHp", 6], ["attackSpeedPct", 4]]`.
`["attackSpeedPct", 4]` gives 4% Attack Speed. See [EQUIPMENT.md](EQUIPMENT.md#editing-equipment) for all keys and conditional bonus examples. Saved custom stat overrides can replace the flat catalog values for an item.

## Base weapon stats

144 weapons across 20 troop classes. Values are the base catalog bonuses before custom overrides, tempering, and rolled options. A blank Element cell means the weapon has no element configured.

**HP** = Max HP · **DMG** = Damage · **MATK** = Magic Attack · **DEF** = Defense · **ASPD** = Attack Speed · **CSPD** = Cast Speed · **CRIT** = Crit Chance · **CDMG** = Crit Damage · **SPD** = Move Speed · **RNG** = Range · **REC** = Recovery (ms)

### Aegis Sage

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Vellum Grimoire | `vellum-grimoire` | +2 MATK, 0% CSPD |  |
| Common | Copperbound Grimoire | `copperbound-grimoire` | +3 MATK, +3% CSPD |  |
| Rare | Runeward Grimoire | `runeward-grimoire` | +5 MATK, +6% CSPD |  |
| Rare | Aetherbound Grimoire | `aetherbound-grimoire` | +6 MATK, +5% CSPD |  |
| Legendary | Sanctum Grimoire | `sanctum-grimoire` | +9 MATK, +10% CSPD |  |
| Mythic | Eternal Aegis Grimoire | `eternal-aegis-grimoire` | +13 MATK, +14% CSPD |  |

### Alchemist

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Cork-and-Twine Sling | `cork-and-twine-sling` | +3 DMG, +2 MATK, +0.2 RNG |  |
| Common | Brass Sling Cradle | `brass-sling-cradle` | +4 DMG, +3 MATK, +3% CSPD |  |
| Rare | Alembic Bandolier | `alembic-bandolier` | +5 DMG, +5 MATK, +6% CSPD |  |
| Rare | Copper-Coil Launcher | `copper-coil-launcher` | +6 DMG, +4 MATK, +0.4 RNG, +5% ASPD |  |
| Legendary | Philosopher's Crucible | `philosophers-crucible` | +8 DMG, +9 MATK, +10% CSPD, +3% CRIT |  |
| Mythic | Elixir of the Last Lantern | `elixir-of-the-last-lantern` | +11 DMG, +13 MATK, +14% CSPD, +15% CDMG |  |

### Archer

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Oak Longbow | `oak-longbow` | +5 DMG, +0.4 RNG |  |
| Common | Yew Shortbow | `yew-shortbow` | +4 DMG, +0.35 RNG |  |
| Rare | Fenwood Longbow | `fenwood-longbow` | +6 DMG, +0.5 RNG, +6% ASPD |  |
| Rare | Sunscar Hornbow | `sunscar-hornbow` | +7 DMG, +6% CRIT, +15% CDMG |  |
| Legendary | Frostveil Sinew Recurve | `frostveil-sinew-recurve` | +8 DMG, +0.45 RNG, +8% ASPD |  |
| Mythic | Eagle-Eye Composite Greatbow | `eagle-eye-composite-greatbow` | +9 DMG, +0.6 RNG, +8% CRIT, +20% CDMG |  |

### Bard

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Pinewood Lute | `pinewood-lute` | +3 MATK, +5% ASPD, +6% CSPD |  |
| Common | Cedar Travel Mandolin | `cedar-travel-mandolin` | +4 MATK, +8% CSPD, +0.15 SPD |  |
| Rare | Gilded Oasis Lute | `gilded-oasis-lute` | +5 MATK, +12% CSPD, +6% ASPD |  |
| Rare | Frost-Stringed Harp | `frost-stringed-harp` | +6 MATK, +14% CSPD, +6% CRIT | Water |
| Legendary | Hollowbone Lute | `hollowbone-lute` | +6 MATK, +5% CRIT, +2 DMG |  |
| Mythic | Resonant Sovereign Lyre | `resonant-sovereign-lyre` | +8 MATK, +16% CSPD, +10% ASPD, +10% CDMG |  |

### Brawler

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Wrapped Knuckle Wraps | `wrapped-knuckle-wraps` | +4 DMG, +8% ASPD |  |
| Common | Studded Leather Cestus | `studded-leather-cestus` | +5 DMG, +8 HP, +6% ASPD |  |
| Rare | Rimeclaw Wraps | `rimeclaw-wraps` | +6 DMG, +8% ASPD, +1 DEF |  |
| Rare | Ember-Forged Gauntlets | `ember-forged-gauntlets` | +7 DMG, +10% ASPD, +15% CDMG | Fire |
| Legendary | Blood Bracers | `blood-bracers` | +6 DMG, +10% ASPD, +5% CRIT |  |
| Mythic | Titan-Iron Knuckledusters | `titan-iron-knuckledusters` | +9 DMG, +14 HP, +2 DEF, +8% CRIT |  |

### Crusader

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Templar Broadsword | `templar-broadsword` | +6 DMG, +6 HP | Holy |
| Common | Iron Kite & Flail | `iron-kite-flail` | +5 DMG, +10 HP, +1 DEF |  |
| Rare | Permafrost Morning-Star & Bulwark | `permafrost-morning-star-bulwark` | +6 DMG, +12 HP, +3 DEF |  |
| Rare | Sunlit Bastion Warhammer | `sunlit-bastion-warhammer` | +7 DMG, +18 HP, +2 DEF | Holy |
| Legendary | Dawnbreaker Mace & Aegis | `dawnbreaker-mace-aegis` | +6 DMG, +14 HP, +2 DEF |  |
| Mythic | Sanctified Tower-Shield & Mace | `sanctified-tower-shield-mace` | +8 DMG, +24 HP, +4 DEF |  |

### Cryomancer

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Frostbound Staff | `frostbound-staff` | +3 MATK, +4% CSPD | Water |
| Common | Rimewood Rod | `rimewood-rod` | +2 MATK, +2% CSPD | Water |
| Common | Frostwood Staff | `frostwood-staff` | +13 MATK | Water |
| Common | Winter Rod | `winter-rod` | +11 MATK, +4% CSPD | Water |
| Common | Icicle Scepter | `icicle-scepter` | +12 MATK, +2% CRIT | Water |
| Rare | Hoarfrost Spire | `hoarfrost-spire` | +5 MATK, +6% CSPD | Water |
| Rare | Glacier Lance Staff | `glacier-lance-staff` | +6 MATK, +5% CSPD | Water |
| Rare | Glacial Scepter | `glacial-scepter` | +30 MATK, +6% CSPD | Water |
| Rare | Winter's Fang | `winters-fang` | +28 MATK, +7% CRIT | Water |
| Rare | Snowveil | `snowveil` | +27 MATK, +14% CSPD | Water |
| Legendary | Permafrost Scepter | `permafrost-scepter` | +9 MATK, +10% CSPD | Water |
| Legendary | Shard of Permafrost | `shard-of-permafrost` | +46 MATK, +12% CSPD, +5% CRIT | Water |
| Mythic | Absolute Zero Spire | `absolute-zero-spire` | +13 MATK, +14% CSPD | Water |
| Mythic | Borealis, Heart of Eternal Winter | `borealis-heart-of-eternal-winter` | +62 MATK, +18% CSPD, +10% CRIT | Water |

### Dragoon

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Ash-Shafted Partisan | `ash-shafted-partisan` | +4 DMG, +0.2 RNG, +6 HP |  |
| Common | Iron-Tipped Pike | `iron-tipped-pike` | +6 DMG, +0.3 RNG, +8 HP |  |
| Rare | Steppe-Wind Halberd | `steppe-wind-halberd` | +7 DMG, +0.35 RNG, +6% ASPD | Wind |
| Rare | Mire-Scale Glaive | `mire-scale-glaive` | +8 DMG, +0.3 RNG, +12 HP, +1 DEF |  |
| Legendary | Glacial Dragon-Lance | `glacial-dragon-lance` | +9 DMG, +0.4 RNG, +6% CRIT |  |
| Mythic | Skyrend Sovereign Halberd | `skyrend-sovereign-halberd` | +10 DMG, +0.45 RNG, +14 HP, +15% CDMG |  |

### Druid

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Livingwood Staff | `livingwood-staff` | +3 MATK, +4% CSPD | Earth |
| Common | Mossbark Crook | `mossbark-crook` | +2 MATK, +2% CSPD | Earth |
| Common | Willow Staff | `willow-staff` | +12 MATK | Earth |
| Common | Vinewood Branch | `vinewood-branch` | +10 MATK, +12 HP | Earth |
| Common | Herbalist's Rod | `herbalists-rod` | +11 MATK, +4% CSPD | Earth |
| Rare | Briarbloom Staff | `briarbloom-staff` | +5 MATK, +6% CSPD | Earth |
| Rare | Verdant Heartwood Staff | `verdant-heartwood-staff` | +6 MATK, +5% CSPD | Earth |
| Rare | Verdant Blossom | `verdant-blossom` | +25 MATK, +18 HP | Earth |
| Rare | Ancient Oak | `ancient-oak` | +23 MATK, +42 HP | Earth |
| Rare | Sylvan Whisper | `sylvan-whisper` | +28 MATK, +8% CSPD | Earth |
| Legendary | Eldergrove Spire | `eldergrove-spire` | +9 MATK, +10% CSPD | Earth |
| Legendary | Heart of Yggdrasil | `heart-of-yggdrasil` | +42 MATK, +36 HP, +8% CSPD | Earth |
| Mythic | Worldseed Staff | `worldseed-staff` | +13 MATK, +14% CSPD | Earth |
| Mythic | Everbloom, Root of Creation | `everbloom-root-of-creation` | +58 MATK, +54 HP, +12% CSPD | Earth |

### Fencer

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Practice Foil | `practice-foil` | +4 DMG, +6% ASPD, +4% CRIT |  |
| Common | Silvered Smallsword | `silvered-smallsword` | +5 DMG, +8% ASPD, +6% CRIT |  |
| Rare | Duelist's Swept Rapier | `duelists-swept-rapier` | +6 DMG, +8% CRIT, +15% CDMG |  |
| Rare | Sunscar Estoc | `sunscar-estoc` | +7 DMG, +0.2 RNG, +20% CDMG | Fire |
| Legendary | Rimefrost Épée | `rimefrost-epee` | +8 DMG, +10% ASPD, +8% CRIT | Water |
| Mythic | Thousandfold Starpoint | `thousandfold-starpoint` | +9 DMG, +12% ASPD, +10% CRIT, +25% CDMG |  |

### Gunner

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Brass Carbine | `brass-carbine` | +6 DMG, +20% CDMG |  |
| Common | Flintlock Pistol | `flintlock-pistol` | +5 DMG, +15% CDMG |  |
| Rare | Cryo-Lock Rifle | `cryo-lock-rifle` | +7 DMG, +0.4 RNG, +15% CDMG |  |
| Rare | Twin-Barrel Steppe Repeater | `twin-barrel-steppe-repeater` | +8 DMG, +10% ASPD, +20% CDMG |  |
| Legendary | Brassfire Carbine | `brassfire-carbine` | +7 DMG, +6% CRIT, +20% CDMG |  |
| Mythic | Sovereign Siege Musket | `sovereign-siege-musket` | +10 DMG, +0.5 RNG, +8% CRIT, +25% CDMG |  |

### Merchant

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Iron Scale Mace | `iron-scale-mace` | +5 DMG, +10% CDMG |  |
| Common | Brass-Bound Hammer | `brass-bound-hammer` | +6 DMG, +8 HP, +15% CDMG |  |
| Rare | Ironwood Woodsman Axe | `ironwood-woodsman-axe` | +8 DMG, +1 DEF |  |
| Rare | Caravan Halberd-Axe | `caravan-halberd-axe` | +7 DMG, +0.2 RNG, +6% ASPD |  |
| Legendary | Gilded Ledger Cleaver | `gilded-ledger-cleaver` | +6 DMG, +6% CRIT, +0.15 SPD |  |
| Mythic | Bullion War-Greataxe | `bullion-war-greataxe` | +10 DMG, +2 DEF, +12% CDMG |  |

### Necromancer

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Soulbound Grimoire | `soulbound-grimoire` | +3 MATK, +4% CSPD | Shadow |
| Common | Ash-Parchment Codex | `ash-parchment-codex` | +2 MATK, +2% CSPD | Shadow |
| Common | Forgotten Tome | `forgotten-tome` | +13 MATK | Shadow |
| Common | Bonebound Codex | `bonebound-codex` | +11 MATK, +12 HP | Shadow |
| Common | Whispering Grimoire | `whispering-grimoire` | +12 MATK, +4% CSPD | Shadow |
| Rare | Crypt Vesper Tome | `crypt-vesper-tome` | +5 MATK, +6% CSPD | Shadow |
| Rare | Ossuary Lexicon | `ossuary-lexicon` | +6 MATK, +5% CSPD | Shadow |
| Rare | Soulkeeper's Codex | `soulkeepers-codex` | +28 MATK, +6% CSPD | Shadow |
| Rare | Testament of Bones | `testament-of-bones` | +25 MATK, +30 HP | Shadow |
| Rare | Phantom Scripture | `phantom-scripture` | +30 MATK, +8% CSPD | Shadow |
| Legendary | Gravewarden Grimoire | `gravewarden-grimoire` | +9 MATK, +10% CSPD | Shadow |
| Legendary | Codex of the Fallen | `codex-of-the-fallen` | +45 MATK, +24 HP, +12% CSPD | Shadow |
| Mythic | Sovereign Necronomicon | `sovereign-necronomicon` | +13 MATK, +14% CSPD | Shadow |
| Mythic | Necronomicon, Covenant of the Abyss | `necronomicon-covenant-of-the-abyss` | +60 MATK, +36 HP, +16% CSPD | Shadow |

### Ninja

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Steel Kunai | `steel-kunai` | +4 DMG, +10% ASPD |  |
| Common | Iron Wind-Shuriken | `iron-wind-shuriken` | +5 DMG, +8% ASPD, +5% CRIT | Wind |
| Rare | Gloomspore Kunai-Star | `gloomspore-kunai-star` | +6 DMG, +10% ASPD, +0.25 RNG |  |
| Rare | Frost-Edge Throwing Glaive | `frost-edge-throwing-glaive` | +7 DMG, +12% ASPD, +15% CDMG |  |
| Legendary | Crimson Crescent Star | `crimson-crescent-star` | +6 DMG, +7% CRIT, +8% ASPD |  |
| Mythic | Eclipse Shadow-Kunai | `eclipse-shadow-kunai` | +8 DMG, +14% ASPD, +9% CRIT, +0.3 RNG | Shadow |

### Priest

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Birch Prayer Staff | `birch-prayer-staff` | +4 MATK, +8% CSPD |  |
| Common | Silver-Ringed Crosier | `silver-ringed-crosier` | +5 MATK, +8% CSPD, +6 HP |  |
| Rare | Mirebloom Staff-Wand | `mirebloom-staff-wand` | +6 MATK, +10% CSPD, +8 HP |  |
| Rare | Frost-Glass Sanctuary Rod | `frost-glass-sanctuary-rod` | +7 MATK, +10% CSPD, +12 HP, +1 DEF |  |
| Legendary | Sunpetal Scepter | `sunpetal-scepter` | +7 MATK, +12% CSPD |  |
| Mythic | Seraphic Dawn Staff | `seraphic-dawn-staff` | +9 MATK, +15% CSPD, +14 HP |  |

### Reaper

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Rusted Field Scythe | `rusted-field-scythe` | +4 DMG, +5% CRIT, +10% CDMG |  |
| Common | Grave-Iron Crescent Scythe | `grave-iron-crescent-scythe` | +6 DMG, +6% CRIT, +15% CDMG |  |
| Rare | Bog-Moss Bone Harvester | `bog-moss-bone-harvester` | +7 DMG, +0.25 RNG, +8% ASPD |  |
| Rare | Sunbleached Executioner Scythe | `sunbleached-executioner-scythe` | +8 DMG, +8% CRIT, +20% CDMG |  |
| Legendary | Frostveil Pale-Reaper | `frostveil-pale-reaper` | +8 DMG, +10% ASPD, +25% CDMG | Water |
| Mythic | Crimson Eclipse Greatscythe | `crimson-eclipse-greatscythe` | +10 DMG, +10% CRIT, +30% CDMG |  |

### Rogue

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Iron Parrying Dagger | `iron-parrying-dagger` | +4 DMG, +8% ASPD, +4% CRIT |  |
| Common | Crypt-Steel Stiletto | `crypt-steel-stiletto` | +5 DMG, +7% CRIT, +0.1 SPD |  |
| Rare | Frostglass Shivs | `frostglass-shivs` | +6 DMG, +8% CRIT, +20% CDMG |  |
| Rare | Sunscar Curved Kris | `sunscar-curved-kris` | +7 DMG, +10% ASPD, +18% CDMG |  |
| Legendary | Venomfang Twin-Daggers | `venomfang-twin-daggers` | +6 DMG, +12% ASPD, +5% CRIT | Poison |
| Mythic | Nightshade Assassin Blades | `nightshade-assassin-blades` | +8 DMG, +10% CRIT, +25% CDMG, −30ms REC |  |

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
| Common | Watchman's Shortsword | `watchmans-shortsword` | +4 DMG, +6 HP, +4% ASPD |  |
| Common | Wick-Iron Bastard Sword | `wick-iron-bastard-sword` | +6 DMG, +10 HP, +1 DEF |  |
| Rare | Frostbite Gladius | `frostbite-gladius` | +7 DMG, +1 DEF, +8% ASPD | Water |
| Rare | Mire-Tempered Broadblade | `mire-tempered-broadblade` | +8 DMG, +12 HP, +5% CRIT |  |
| Legendary | Emberglass Blade | `emberglass-blade` | +7 DMG, +5% CRIT, +6% ASPD | Fire |
| Mythic | Sovereign's Beacon Blade | `sovereigns-beacon-blade` | +9 DMG, +16 HP, +2 DEF, +8% ASPD |  |

### Wizard

| Rarity | Weapon | Item ID | Base bonuses | Element |
|---|---|---|---|---|
| Common | Ashwood Wand | `ashwood-wand` | +4 MATK, +6% CSPD |  |
| Common | Quartz-Tipped Focus | `quartz-tipped-focus` | +5 MATK, +8% CSPD, +4% CRIT |  |
| Rare | Glacial Spire Wand | `glacial-spire-wand` | +6 MATK, +14% CSPD, +5% CRIT |  |
| Rare | Mire-Amber Spellstaff | `mire-amber-spellstaff` | +7 MATK, +12% CSPD, +0.3 RNG |  |
| Legendary | Cinderheart Rod | `cinderheart-rod` | +7 MATK, +10% CSPD, +15% CDMG |  |
| Mythic | Astral Sovereign Scepter | `astral-sovereign-scepter` | +9 MATK, +16% CSPD, +8% CRIT, +20% CDMG |  |
