# Monster Cards

> **Note:** The Monster Album has been expanded into a full 22-monster Bestiary & Card Collection binder (decoupled from equipment socketing in the UI for now). See [MONSTER_ALBUM.md](MONSTER_ALBUM.md) for the current Album spec, Zone Mastery bonuses, Kill Milestones, and `1★→3★` Codex scaling. This file remains the reference for card socket passives and illustration prompts.

Each defeat rolls independently in its listed zone. Normal/Wild kills use rare RO-style drop rates (`0.175%` rare, `0.075%` epic, `0.05%` legendary), while Crypt MVP and Boss Raid fights use elevated boss rates (`5%`). The first copy also activates the permanent Monster Album Codex bonus. Copies can be fused (`1★ → 2★ → 3★`) or dismantled into crystals.

The numbers are initial balance values. HP, DMG, MATK and DEF are flat. ASPD, CSPD, crit chance and crit damage on sockets are percentage points. Move is in tiles per second and range is in tiles. Recovery is in milliseconds. Each signature passive has the same power at all three ranks.

## Catalog

| Card | Slot | Rarity | 1★ | 2★ | 3★ | Signature passive | Account-wide Codex bonus |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Emberstead Fields** | | | | | | | |
| Earthlime | Armor | Rare | +4 HP | +6 HP | +8 HP | **Gel Renewal** heals 2% max HP per second while below half health after 5 s without HP loss. | +1% max HP |
| Earthliar | Helm | Rare | +1 DEF, +2 HP | +1 DEF, +4 HP | +2 DEF, +5 HP | **Stone Nerves** reduces incoming critical damage by 12% before armor. | +1% max HP |
| Crypt Skeleton | Weapon | Rare | +1 DMG, +4 crit damage | +2 DMG, +6 crit damage | +3 DMG, +8 crit damage | **Grave Edge** ignores up to 2 armor on physical hits. | +1% DMG |
| Treant | Armor | Epic | +5 HP, +1 DEF | +8 HP, +1 DEF | +10 HP, +2 DEF | **Deep Roots** reduces incoming melee damage by 10% after standing still for 2 s. | +1% max HP |
| Two-Headed Serpent | Accessory | Legendary | +2 crit chance, +3 CSPD | +3 crit chance, +5 CSPD | +4 crit chance, +7 CSPD | **Twin Focus** adds 12% damage on a hit that switches targets. 4 s cooldown. | +2 pp ASPD |
| **Sunscar Steppe** | | | | | | | |
| Dune Stalker | Boots | Rare | +0.10 move | +0.15 move | +0.20 move | **Sand Ambush** adds 12% damage against a full-health enemy. | +1% move |
| Dustwisp | Helm | Rare | +3 CSPD, +1 MATK | +5 CSPD, +1 MATK | +7 CSPD, +2 MATK | **Dust Veil** opens a 2 s window of 15% projectile mitigation after projectile damage. 8 s cooldown. | +1 pp CSPD |
| Sunscale Scorpion | Weapon | Epic | +1 DMG, +3 ASPD | +2 DMG, +4 ASPD | +3 DMG, +6 ASPD | **Barbed Carapace** adds 15% to the next physical hit within 3 s after taking melee damage. 6 s cooldown. | +1% DMG |
| Kharok | Armor | Legendary | +1 DEF, +6 HP | +2 DEF, +9 HP | +2 DEF, +12 HP | **Dune Titan** reduces a hit by 20% if it would remove at least 25% max HP after other defenses. 8 s cooldown. | +2% max HP |
| **Mirewood Fen** | | | | | | | |
| Sporeling Dasher | Boots | Rare | +0.08 move, −15 ms recovery | +0.12 move, −25 ms recovery | +0.16 move, −35 ms recovery | **Spore Step** shortens attack recovery by 25% on a killing hit. 5 s cooldown. | +1% move |
| Blightcap Brute | Armor | Epic | +5 HP, +1 DEF | +7 HP, +2 DEF | +9 HP, +2 DEF | **Blight Hide** reduces incoming magic damage by 10% while above half health. | +1% max HP |
| Gloomspore Puffball | Accessory | Rare | +1 MATK, +2 HP | +2 MATK, +3 HP | +3 MATK, +4 HP | **Spore Reserve** restores 6% max MP on a magic critical hit. 6 s cooldown. | +1% MATK |
| Mycelion | Helm | Legendary | +2 MATK, +3 CSPD | +3 MATK, +5 CSPD | +4 MATK, +7 CSPD | **Mycelial Link** heals the nearest other injured ally within 3 tiles for 4% of their max HP on a magic hit. 8 s cooldown. | +2% MATK |
| **Frostveil Field** | | | | | | | |
| Rimefang Wolf | Boots | Rare | +0.09 move, +1 crit chance | +0.13 move, +2 crit chance | +0.18 move, +3 crit chance | **Pack Hunt** adds 8% damage with another living ally within 1.5 tiles of the target. | +1% move |
| Frostback Brute | Armor | Epic | +1 DEF, +4 HP | +2 DEF, +6 HP | +3 DEF, +8 HP | **Glacier Bulk** reduces incoming damage by 12% with two or more living enemies within 1.75 tiles. | +1% max HP |
| Cryowisp | Accessory | Rare | +1 MATK, +0.08 range | +2 MATK, +0.12 range | +3 MATK, +0.16 range | **Frost Lens** adds 10% damage on a magic projectile hit from 3 or more tiles. | +1 pp CSPD |
| Skarr the Glacial Monarch | Weapon | Legendary | +1 DMG, +2 MATK | +2 DMG, +3 MATK | +3 DMG, +4 MATK | **Monarch’s Challenge** makes each boss take 10% more damage from the wearer for 5 s after the wearer’s first damaging hit. | −2% recovery |

The full Album grants +7% max HP, +2% DMG, +3% MATK, +3% move, +2 percentage points each of attack and cast speed, and −2% recovery before the game’s usual stat rounding. Identical passives apply once per wearer even if two copies contribute stats through the two accessory slots. Cooldowns are per wearer and use simulation time. Direct hits drive card procs. Enchant follow-ups cannot chain into them. Positioning, armor penetration, mana recovery and ally healing keep the cards distinct from Burn, Frost Slow, Lifesteal, Chain Lightning, Execute and Shield. Gel Renewal is time-based, and Dune Titan mitigates a qualifying hit without creating a shield pool.

## Save and equipment

- `MonsterCardDef` uses the simulation’s monster ID, zone, gear kind and `EquipStats`. Rank stats, passive descriptions and Codex bonuses live in `src/sim/monsterCards.ts`, and combat rules live in `src/sim/cardCombat.ts`.
- `Progression.monsterAlbum` stores permanent `unlocked` IDs, owned `counts[monsterId][rank]`, and reserved `sockets[troopId][slot]`. Older saves get an empty Album. Cards use troop slots while equipment keeps its existing stackable catalog IDs.
- Socketing or replacing a card is free. The old copy becomes available when replaced or unsocketed. Switching equipment in a slot keeps the assignment. An empty slot suppresses the card and keeps its copy reserved until unsocketed. Both accessory slots accept accessories. Ammo has no socket.
- Fusion consumes three **free** copies of the same monster and rank for one copy of the next rank. Rank 3 is the cap and costs nine rank-1 copies in total. Dismantling consumes one free copy. Rank-1 payouts are 1 Cyan for rare, 2 Cyan for epic, and 2 Cyan + 1 Purple for legendary. Multiply by 3 at rank 2 or 9 at rank 3. The Codex unlock persists at zero inventory. Inventory and crystal changes commit together.
- A field death rolls a separate seeded card stream once. The app chooses a fresh seed for each live field deployment. The reveal queues immediately while the existing field clock keeps running. Field loot and card unlocks bank together through the progression store.
- Card images resolve from `assets/cards/<monsterId>.png`. Album entries without a dedicated illustration show their monster sprite. Zombie, Slime, Bat Familiar, and Hollow Regent have standalone illustrations for use in the project.

## Crypt Skeleton illustration

Generated with built-in ImageGen using `assets/monsters/crypt-skeleton/crypt-skeleton-idle-4dir.png` as the character reference. The output is a 1086 × 1448 PNG.

> Stylized concept art, an original vertical 3:4 collectible monster card for the dark-fantasy pixel RPG The Last Lantern. Subject is the Crypt Skeleton, based on the supplied sprite reference for character design only: oversized weathered ivory skull, deep black sockets, ragged dark leather and cloth, muted red-brown accents. One large centered skeleton in an aggressive three-quarter pose looming out of a shadowy crypt arch, a trace of warm lantern light across the skull and cool shadows. Crisp detailed dark fantasy pixel-art and painted hybrid with deliberate pixel clusters, high contrast silhouette and large readable forms at thumbnail size. A complete narrow ornate Gothic medieval card frame in weathered gold and iron, faint glowing arcane corner filigree without glyphs, dark vignette. Frame tight to all four edges with no page background. No words, letters, numbers, stat boxes, banners, logos, or watermarks. One card, edge-to-edge composition.

## Additional illustrations

Generated with built-in ImageGen using `assets/cards/skeleton.png` as the style and frame reference. Each PNG is 1086 × 1448.

**Shared prompt**

> Generate one finished standalone vertical 3:4 trading card PNG for the dark-fantasy 2D RPG The Last Lantern. The supplied Crypt Skeleton card is a reference only for set continuity, the edge-to-edge layout, and visible pixel clusters with painted lighting. Replace its subject and environment entirely. Center the new monster inside the frame in a clear portrait or action pose. Crisp, detailed high-contrast dark-fantasy pixel-art and painted hybrid, with a dark vignette and a strong readable silhouette at thumbnail size. Keep the complete card frame tight to all four canvas edges, with no surrounding page or margin. No text, letters, numbers, titles, banners, stat boxes, logos, or watermarks.

**Frame directions**

- Standard. Weathered gold and iron Gothic-medieval border with subtle glowing corner filigree.
- Boss. Gothic-medieval boss frame in gilded gold and obsidian with glowing arcane corner filigree.

**Subject and lighting directions**

- `earthlime.png` (standard). Subject: Earthlime — A translucent mossy-green and earthen-brown slime creature with pebbles, roots, and glowing amber specks suspended inside its gelatinous body, oozing across a forest stone. Rich lighting in a moody forest.
- `earthliar.png` (standard). Subject: Earthliar — A deceptive ambush monster disguised as a jagged moss-covered boulder and gnarled root cluster, with glowing yellow predator eyes peering from a cracked maw of sharp stone teeth. Rich lighting in a moody forest. The recognizable mass is angular rock, not a jelly shape.
- `treant.png` (standard). Subject: Treant — An ancient towering twisted oak guardian with bark armor, glowing emerald sap veins, gnarled branch claws, and a stern hollow-eyed wooden visage draped in hanging moss. Rich lighting in a moody forest.
- `two-headed-serpent.png` (boss). Subject: Two-Headed Serpent — A massive menacing twin-headed forest viper boss. Exactly two clearly separated snake heads, both with flared hoods, dripping venom fangs and glowing golden slit eyes, branch from one coiling body of iridescent dark-emerald scales wrapped around ancient ruins. Dramatic boss-tier rim lighting in moody forest wilderness.
- `zombie.png` (standard). Subject: Zombie — A shambling grave-risen corpse wrapped in decaying burial shrouds and mud-stained rags, with outstretched clawed hands and eerie sickly-green eyes glowing in the gloom. Rich lighting in a moody graveyard. Keep a gaunt flesh-covered face distinct from the reference skeleton.
- `slime.png` (standard). Subject: Slime — A vibrant glossy dungeon slime of translucent cyan-blue jelly, bubbling with trapped air pockets and faint arcane luminescence on damp stone flagstones. Rich lighting in a moody dungeon.
- `bat.png` (standard). Subject: Bat Familiar — A sleek demonic nocturnal bat with wide leathery dark-violet wings, razor-sharp fangs, oversized ears, and piercing crimson eyes swooping through cavern mist. Rich lighting in a moody cavern. Keep both wing silhouettes inside the card.
- `hollow-regent.png` (boss). Subject: Hollow Regent — A regal undead monarch wearing a tarnished jagged iron crown and tattered royal crimson cloak over an armored skeletal frame, wielding a cursed greatsword radiating pale spectral mist. Dramatic boss-tier rim lighting in a moody crypt throne room.
- `dune-stalker.png` (standard). Subject: Dune Stalker — A lean predatory desert hound-beast with sun-baked bronze hide, jagged dorsal spines, tattered sand-colored fur, and glowing amber eyes crouching on cracked red sandstone. Rich warm sunset lighting in a moody desert.
- `dustwisp.png` (standard). Subject: Dustwisp — A swirling desert elemental spirit formed of golden-ochre sandstorms, floating sandstone shards etched with abstract arcane shapes, and a blazing solar-orange core with spectral eyes. Rich lighting in a moody desert twilight.
- `sunscale-scorpion.png` (standard). Subject: Sunscale Scorpion — An armored giant desert scorpion with burnished gold-and-obsidian chitin plates, two massive crushing pincers, and a raised segmented tail dripping glowing amber venom. Rich warm lighting in a moody arid canyon.
- `kharok.png` (boss). Subject: Kharok — A colossal sun-scorched desert warlord colossus of cracked obsidian and brass armor, wreathed in embers and swirling sand, wielding a massive jagged sun-forged cleaver. Dramatic boss-tier rim lighting in moody desert ruins.
