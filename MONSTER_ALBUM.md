# Monster Album Design Spec

The **Monster Album** is the single unified Bestiary, Album Level (Lv. 1–20), and Monster Card collection binder (replacing the redundant Monster Codex dock button and modal). It unlocks in Chapter I (`Step 1-3`), covers all **22 monsters** across five zones, combines encounter-driven Bestiary discovery with rare Monster Card collection, and grants permanent account-wide power independent of equipment socketing.

> Equipment socketing is intentionally deferred from the Album UI for now while keeping existing `sockets` save data and combat hooks intact for future equipment updates.

---

## 1. Roster & Zone Sets (22 Monsters)

Each monster belongs to one Zone Set in the Album:

| Zone Set | Monsters | Bosses | Zone Mastery Bonus (All Cards Collected) |
| --- | --- | --- | --- |
| **The Crypt & Dungeons** (`crypt`) | Zombie, Slime, Bat Familiar | Hollow Regent, Abyssal Reaper *(Raid)* | `+2%` Max HP & `+2%` DMG |
| **Emberstead Fields** (`fields`) | Earthlime, Earthliar, Crypt Skeleton, Treant | Basilisk *(Two-Headed Serpent)* | `+3%` Max HP |
| **Sunscar Steppe** (`steppe`) | Dune Stalker, Dustwisp, Sunscale Scorpion | Kharok | `+2%` DMG & `+2%` Move Speed |
| **Mirewood Fen** (`mirewood`) | Sporeling Dasher, Blightcap Brute, Gloomspore Puffball | Mycelion | `+3%` MATK |
| **Frostveil Field** (`frostveil`) | Rimefang Wolf, Frostback Brute, Cryowisp | Skarr the Glacial Monarch | `+2 pp` ASPD & `+2 pp` CSPD |

*All numeric values in this document are provisional balance defaults.*

---

## 2. Two-Layer Progression

### A. Bestiary Layer (Kill Tracking & Discovery)
- **Discovery:** Defeating a monster once (in Wild Fields, The Crypt, or Boss Raids) permanently discovers its Bestiary entry, revealing its sprite, lore, element & weaknesses, base combat stats, and full drop table.
- **Lifetime Kill Counter:** Every defeat increments `monsterAlbum.kills[monsterId]`.
- **Kill Milestones (Claimable Rewards):**
  - **Standard monsters (Rare / Epic):** `10`, `50`, `200` kills
    - Tier 1 (`10` kills): `15` Grave Marks + `1` Cyan Crystal
    - Tier 2 (`50` kills): `35` Grave Marks + `2` Cyan Crystals
    - Tier 3 (`200` kills): `75` Grave Marks + `4` Cyan Crystals + `1` Purple Crystal
  - **Bosses (Legendary / Raid Bosses):** `1`, `5`, `20` kills
    - Tier 1 (`1` kill): `25` Grave Marks + `2` Cyan Crystals
    - Tier 2 (`5` kills): `60` Grave Marks + `4` Cyan Crystals + `1` Purple Crystal
    - Tier 3 (`20` kills): `150` Grave Marks + `6` Cyan Crystals + `3` Purple Crystals
  - Milestones can be claimed individually on a monster's detail sheet or in bulk via **Claim All** in the Album header.

### B. Card Collection Layer (Rare Drops, Fusion & Dismantle)
- **Drop Rates:**
  - Normal / Wild kills keep RO-style rare rates: `0.175%` Rare, `0.075%` Epic, `0.05%` Legendary (scaled by active drop-rate buffs).
  - Limited / Boss fights (Crypt MVP, Hollow Regent, Abyssal Reaper Raid) use an elevated boss drop rate (`5%` for Boss Raids / Crypt MVP) so every monster's card is obtainable where it spawns.
- **3-to-1 Fusion:**
  - `3` free copies of `1★` → `1` copy of `2★`.
  - `3` free copies of `2★` → `1` copy of `3★` (`9` total `1★` copies for `3★`).
- **Permanent Highest Star Rank (`highestRank`):**
  - Obtaining a card locks in `highestRank = 1`.
  - Fusing to `2★` or `3★` permanently upgrades `highestRank` to `2` or `3`.
  - Even if copies are dismantled later, the monster's `highestRank` and its upgraded Codex bonus persist forever.
- **Dismantling:**
  - Consumes one free copy for Cyan / Purple Crystals (`1` Cyan for Rare, `2` Cyan for Epic, `2` Cyan + `1` Purple for Legendary; multiplied by `3` at `2★` and `9` at `3★`).
  - Dismantling a card whose `highestRank < 3` shows an inline confirmation warning so players do not accidentally scrap fusion material.

---

## 3. Account-Wide Codex & Zone Mastery Bonuses

- **Per-Card Codex Scaling:**
  - `1★`: `1.0×` base Codex bonus
  - `2★`: `1.5×` base Codex bonus
  - `3★`: `2.0×` base Codex bonus
- **New Crypt / Raid Card Codex Defaults:**
  - **Zombie** (`crypt`, Rare, Armor): `+1%` Max HP
  - **Slime** (`crypt`, Rare, Accessory): `+1 pp` CSPD
  - **Bat Familiar** (`crypt`, Rare, Boots): `+1%` Move Speed
  - **Hollow Regent** (`crypt`, Legendary, Helm): `+2%` DMG
  - **Abyssal Reaper** (`crypt`, Legendary, Weapon): `+2%` MATK
- **Zone Mastery Bonuses:** Activate automatically when every monster card in that Zone Set has `highestRank >= 1`.
- **Stat Application:** Both per-card Codex bonuses and Zone Mastery bonuses apply in `applyMonsterAlbumStats` before stat rounding.

---

## 4. Save Schema (`MonsterAlbumSave`)

```ts
export interface MonsterAlbumSave {
  unlocked: MonsterCardId[];                                      // Permanent card unlocks (highestRank >= 1)
  highestRank: Partial<Record<MonsterCardId, CardRank>>;          // Permanent highest rank reached (1 | 2 | 3)
  counts: Partial<Record<MonsterCardId, Partial<Record<CardRank, number>>>>;
  kills: Partial<Record<MonsterCardId, number>>;                  // Lifetime Bestiary defeats
  claimedMilestones: Partial<Record<MonsterCardId, number[]>>;    // Claimed kill milestone tiers (e.g. [10, 50])
  sockets: Record<string, Partial<Record<EquipSlot, CardCopy>>>;  // Preserved for future equipment rework
}
```

Older saves normalize cleanly: existing `unlocked` entries default to `highestRank: 1` (or higher if `counts` contains `2★`/`3★`), and missing `kills`/`claimedMilestones` initialize to `{}`.

---

## 5. Visual Tiers, UI Layout & Art

### Three Visual States
1. **Undiscovered** (`kills === 0 && !unlocked`): Dark silhouette inside an etched obsidian frame, name masked as `???`, stats & drops hidden.
2. **Discovered** (`kills > 0 && !unlocked`): Crisp monster sprite inside a weathered slate/parchment Bestiary frame, full Bestiary info & drop table visible, Codex bonus shown as locked.
3. **Collected** (`unlocked`): Full 3:4 illustrated card art (or ornate biome fallback frame) with rarity border glow, `★ / ★★ / ★★★` star pips, and active Codex bonus.

### Collector's Card Binder Layout (Desktop + 375 px Mobile)
- **Header Bar:** Title, overall discovery & card counts (`X/22 Discovered · Y/22 Cards`), crystal balance, **Total Bonuses** expandable summary drawer, and **Claim All** milestone button (with badge count).
- **Navigation & Filters:** Zone tabs (`All`, `The Crypt`, `Emberstead`, `Sunscar`, `Mirewood`, `Frostveil`) + quick filter pills (`All`, `Collected`, `Discovered`, `Claimable`, `Bosses`).
- **Zone Sections:** Each visible zone shows a **Zone Mastery Banner** (`X/Y Cards` + Zone Set bonus status) above a responsive 3:4 card grid (4–5 columns on desktop, 2–3 columns on 375 px mobile).
- **Bestiary & Card Detail Sheet:** Clicking any card opens a rich inspection overlay with Prev/Next navigation:
  - **Left column:** 3D pointer-tilt card artwork (or Bestiary sprite / silhouette), rarity & zone badges, star rank pips, and short lore blurb.
  - **Right column:** Element & Elemental Weaknesses/Resistances, Base Combat Stats, Full Drop Table (items + card drop rate), Kill Count & claimable Milestone cards, `1★ → 2★ → 3★` Codex Bonus progression, and **Fuse / Dismantle** controls.
  - Equipment-socketing UI is omitted.

### Notifications & Reveals
- **First-Time Card Drop:** Full-screen dramatic reveal modal with spinning light rays and card details.
- **Duplicate Card Drop, New Bestiary Discovery, & Kill Milestone Reached:** Non-blocking toast banners stacked cleanly at top-center/bottom-right so combat is never interrupted.
- **HUD Badge:** A pulsing gold notification dot appears on the floating dock's **Monster Album** button whenever any Kill Milestone is ready to claim.

---

## 6. Missing Card Art Fallback & Future Art Prompts (9 Monsters)

13 of 22 monsters already have 3:4 `.webp` illustrations in `assets/cards/`. The remaining 9 use an ornate Gothic fallback card frame (rarity border, biome gradient backdrop, monster sprite, and corner filigree) until dedicated illustrations are generated:

- `sporeling-dasher.png` *(standard, Mirewood Fen)* — A nimble mushroom-capped swamp sprinter with luminescent teal gills, fibrous root legs, and trailing spore clouds leaping across a mossy boardwalk in a misty fen.
- `blightcap-brute.png` *(standard, Mirewood Fen)* — A hulking fungal colossus with layered violet-and-olive toadstool pauldrons, dripping venom spores, and gnarled bark fists towering in a boggy forest.
- `gloomspore-puffball.png` *(standard, Mirewood Fen)* — A floating bulbous swamp spore-fiend with glowing chartreuse vents, drifting toxic pollen motes, and eerie slit eyes hovering over dark peat water.
- `mycelion.png` *(boss, Mirewood Fen)* — An ancient sovereign fungal horror crowned with bioluminescent mycelial antlers, weeping glowing sap tendrils across sunken swamp ruins. Dramatic boss-tier rim lighting.
- `rimefang-wolf.png` *(standard, Frostveil Field)* — A ferocious frost-maned tundra wolf with jagged icicle spine plates, pale-blue spectral eyes, and frosted jaws lunging across wind-swept snow.
- `frostback-brute.png` *(standard, Frostveil Field)* — A massive glacial yeti-golem armored in cracked permafrost slabs and frozen pine timber, frost mist pouring from its shoulders in a blizzard.
- `cryowisp.png` *(standard, Frostveil Field)* — A crystalline ice elemental spirit of orbiting frost prisms and swirling snowlight with a piercing sapphire core floating over a frozen lake.
- `skarr.png` *(boss, Frostveil Field)* — Skarr the Glacial Monarch: a towering crowned frost tyrant clad in jagged glacier-plate armor, wielding a colossal rime-forged warblade amidst aurora-lit tundra ruins. Dramatic boss-tier rim lighting.
- `abyssal-reaper.png` *(boss, The Crypt & Dungeons)* — A towering abyssal wraith lord draped in tattered void-black vestments and spectral chains, brandishing a crescent soul-reaping scythe blazing with crimson-violet rift fire. Dramatic boss-tier rim lighting.
