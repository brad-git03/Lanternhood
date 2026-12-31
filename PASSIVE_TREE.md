# Emblems — Character Passive Tree Specification

> **Status:** Draft specification for review (not yet implemented).  
> **Feature Name:** **Emblems** (Dock menu panel)  
> **Unlock Requirement:** **Adventurer Rank 25** (`PRESTIGE_ADVENTURER_RANK` in `src/sim/adventurerRank.ts`)

---

## 1. Overview & Design Goals

**Emblems** is a prestige late-game progression system unlocked at Adventurer Rank 25. Every playable character (all 20 classes) gets a unique **30-node constellation tree** whose layout traces the silhouette of their class emblem.

- **Visual identity:** Each tree sits over the hero's sliced emblem artwork (`assets/ui/emblems/<characterId>.png`), with glowing constellation links lighting up as nodes are unlocked.
- **Equal parity:** Every character has the exact same node count (**30 nodes**), tier structure (**5 tiers × 6 nodes**), rank cap (**78 total ranks**), and overall stat budget.
- **Routing choice without respec friction:** Minor nodes cap at `3/3`, and investing just **`1/3`** unlocks connected next nodes. Players decide whether to rush deeper into the emblem for Major milestones or max favorite stat nodes along the way, while still being able to reach full `78/78` completion over time (no rank cap or respec system needed).
- **Economy & farming sink:** Every upgrade consumes **Gold + character-themed existing monster & boss drops**, giving every wild map, boss, and Crypt difficulty a long-term farming purpose.
- **Anti-shortcut level gates:** Character-level milestones prevent rushing the tree on under-leveled heroes.

---

## 2. Tree Structure & Level Gating

Every character's Emblem tree has **30 nodes** divided into **5 tiers of 6 nodes each**:

| Tier | Character Level Gate | Minor Nodes (`0/3`) | Major Nodes (`0/1`) | Apex Keystone (`0/1`) | Total Ranks in Tier |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Tier 1** | **Lv 1** | 5 | 1 | — | 16 |
| **Tier 2** | **Lv 25** | 5 | 1 | — | 16 |
| **Tier 3** | **Lv 40** | 5 | 1 | — | 16 |
| **Tier 4** | **Lv 55** | 5 | 1 | — | 16 |
| **Tier 5** | **Lv 70** | 4 | 1 | 1 | 14 |
| **Total** | — | **24** | **5** | **1** | **78** |

### Graph Topology & Unlock Rules
1. **Root Node:** Tier 1 starts at a single Root Minor node (node `1`, positioned at the base or center of the emblem).
2. **Branching & Convergence:** Within each tier, nodes branch into 2–3 paths tracing the emblem's contours (e.g., left/right wings, blade/hilt, flame/frame) and **converge at that tier's Major Gate node**.
3. **Prerequisite rule:** A node is unlockable when:
   - At least **one** of its parent nodes has `rank >= 1` (so `1/3` in a Minor node unlocks its children; Major nodes are `1/1`), **AND**
   - The character's individual `troopProgress[characterId].level` meets or exceeds the node's `requiredLevel` (`1 / 25 / 40 / 55 / 70`).
4. **Tier Gate rule:** Each tier's **Major node** serves as the bridge into the next tier (e.g., unlocking Tier 1's Major node opens Tier 2's entry nodes once the hero reaches Lv 25). Tier 5's Major node bridges into the **Lv 70 Apex Keystone** at the emblem's focal point.
5. **No Respec / Full Completion:** Players can eventually max all `78/78` ranks per character.

---

## 3. Upgrade Costs (Gold + Materials)

Costs scale by **Tier (`1 → 5`)** and, for Minor nodes, by **Target Rank (`1 → 2 → 3`)**. All values below are provisional balance defaults tuned to the game's 10× Gold economy.

### Minor Nodes (`0/3` → `1/3` → `2/3` → `3/3`)

| Tier | Hero Lv | Material Tier | Mat Qty (R1 / R2 / R3) | Gold Cost (R1 / R2 / R3) |
| :---: | :---: | :--- | :---: | :---: |
| **T1** | Lv 1 | Character T1 Common | `3 / 6 / 10` | `200 / 400 / 700` |
| **T2** | Lv 25 | Character T2 Uncommon | `4 / 8 / 12` | `600 / 1,200 / 2,000` |
| **T3** | Lv 40 | Character T3 Zone Stone / Mid Drop | `3 / 6 / 10` | `1,500 / 3,000 / 5,000` |
| **T4** | Lv 55 | Character T4 Rare / Boss Core | `2 / 4 / 6` | `3,500 / 7,000 / 11,000` |
| **T5** | Lv 70 | Character T5 Epic Relic | `1 / 2 / 3` | `8,000 / 15,000 / 24,000` |

### Major Nodes (`0/1` → `1/1`) & Apex Keystone (`0/1` → `1/1`)

| Node | Hero Lv | Material Requirement | Gold Cost |
| :--- | :---: | :--- | :---: |
| **T1 Major** | Lv 1 | `8×` T1 Common + `3×` T2 Uncommon | `1,500` |
| **T2 Major** | Lv 25 | `10×` T2 Uncommon + `3×` T3 Stone | `4,000` |
| **T3 Major** | Lv 40 | `8×` T3 Stone + `3×` T4 Rare | `10,000` |
| **T4 Major** | Lv 55 | `6×` T4 Rare + `2×` T5 Epic Relic | `22,000` |
| **T5 Major** | Lv 70 | `4×` T5 Epic Relic + `1×` `crypt-warden-seal` | `40,000` |
| **Apex Keystone** | Lv 70 | `5×` T5 Epic Relic + `2×` `sovereign-echo` | `80,000` |

> **Full 78/78 Gold Sink per Hero:** ~`541,500` Gold (plus escalating zone & boss materials).  
> **Rushing to Apex (`1/3` minimum path):** ~15–20% of the full Gold/material cost, letting players reach their Lv 70 Apex Keystone reasonably while keeping full `78/78` maxing as a true endgame goal.

---

## 4. Node Bonus Design & Stat Parity

### Minor Nodes (24 per character, `3/3` max)
Each tier grants standardized stat budgets per rank (scaling up slightly in higher tiers) drawn from the class's role profile:

| Stat | T1 / Rank | T2 / Rank | T3 / Rank | T4 / Rank | T5 / Rank |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Max HP** | `+12` | `+20` | `+32` | `+48` | `+70` |
| **ATK (`damage`)** | `+2` | `+3` | `+5` | `+7` | `+10` |
| **MATK (`magicAttack`)** | `+2` | `+3` | `+5` | `+7` | `+10` |
| **DEF / MDEF** | `+1` | `+2` | `+3` | `+4` | `+6` |
| **Crit Chance %** | `+0.5%` | `+0.8%` | `+1.0%` | `+1.2%` | `+1.5%` |
| **ASPD / CSPD %** | `+1.5%` | `+2.0%` | `+2.5%` | `+3.0%` | `+4.0%` |
| **Hit / Flee** | `+2` | `+3` | `+5` | `+7` | `+10` |
| **Max MP** | `+4` | `+6` | `+10` | `+14` | `+20` |
| **MP Regen / sec** | `+0.15` | `+0.25` | `+0.35` | `+0.50` | `+0.70` |

Every character has the exact same total count of Minor nodes per tier (5 / 5 / 5 / 5 / 4), distributed to fit their role (e.g., Melee Tank = HP/DEF/MDEF/ATK; Mage = MATK/CSPD/MP/Crit; Ranged = ATK/ASPD/Crit/Hit).

### Major Nodes (5 per character, `1/1` max)
Major nodes grant **special combat modifiers** from a shared, deterministic stat pool (no brittle custom triggers):
- **Skill Damage %** (`+6%` → `+12%`)
- **Crit Damage %** (`+10%` → `+22%`)
- **Boss & Mini-Boss Damage %** (`+8%` → `+16%`)
- **Damage Reduction %** (`+3%` → `+7%`, capped safely)
- **Cooldown Reduction %** (`+4%` → `+8%`)
- **Healing & Shield Power %** (`+8%` → `+16%`)
- **Lifesteal %** (`+2%` → `+5%` of hit damage dealt)
- **Ranged Damage %** (`+6%` → `+12%`)
- **Reflect Damage %** (`+6%` → `+12%`, respects existing 50% cap)
- **Status Effect Potency / Duration %** (`+10%` → `+20%`)

---

## 5. All 20 Characters — Emblems, Materials & Lv 70 Apex Keystones

### Emblem Sheet Mapping (4×5 Uploaded Sheet → `assets/ui/emblems/<id>.png`)

| Row \ Col | Col 1 | Col 2 | Col 3 | Col 4 | Col 5 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Row 1** | `warden` (Lantern) | `wizard` (Crystal Staff) | `priest` (Holy Cross) | `bard` (Lyre) | `merchant` (Three Coins) |
| **Row 2** | `rogue` (Twin Daggers) | `ninja` (Shuriken) | `brawler` (Fist) | `crusader` (Winged Helm) | `gunner` (Crossed Pistols) |
| **Row 3** | `reaper` (Scythe) | `archer` (Bow & Arrow) | `dragoon` (Dragon & Spear) | `samurai` (Samurai Armor) | `alchemist` (Potion Flask) |
| **Row 4** | `aegis-sage` (Open Tome) | `fencer` (Rapier) | `druid` (Oak Leaves) | `necromancer` (Crowned Skull) | `cryomancer` (Snowflake) |

---

### Per-Character Material Mapping (All Existing `monsters.config.json` & `dungeonRewards.config.json` Drops)

> All 20 Apex Keystones also require `2× sovereign-echo` (Crypt Nightmare) alongside `5×` of the character's T5 Epic Relic. All T5 Majors also require `1× crypt-warden-seal` (Crypt Hard).

| Character | Role | T1 (Common) | T2 (Uncommon) | T3 (Zone Stone / Mid) | T4 (Rare / Core) | T5 (Epic Relic) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Lantern Warden** | melee | `chipped-bone` | `rusted-scrap` | `verdant-rune-stone` | `crypt-warden-seal` | `sunscarred-relic` |
| **Wizard** | mage | `sun-baked-sand-core` | `mirage-shard` | `dusk-purple-shard` | `solar-ember-core` | `serpent-ember-heart` |
| **Priest** | mage | `sprout-moss` | `golden-sap` | `verdant-rune-stone` | `cyan-crystal-sliver` | `skyless-crest` |
| **Bard** | mage | `tufted-bat-fur` | `echo-gland` | `loam-cyan-shard` | `purple-crystal-sliver` | `skyless-crest` |
| **Merchant** | melee | `rich-loam` | `clay-core` | `sunscar-ember-stone` | `solar-ember-core` | `amber-touched-core` |
| **Rogue** | melee | `tanned-wing-leather` | `hollow-fang` | `gloamroot-dusk-stone` | `purple-crystal-sliver` | `abyssal-horn-shard` |
| **Ninja** | ranged | `shadow-thorn-hide` | `split-bone-mask` | `gloamroot-dusk-stone` | `dusk-purple-shard` | `abyssal-horn-shard` |
| **Brawler** | melee | `coarse-savanna-pelt` | `pebble-horn` | `sunscar-ember-stone` | `heartwood-knot` | `amber-touched-core` |
| **Crusader** | melee | `cracked-chitin-plate` | `runed-sandstone-fragment` | `sunscar-ember-stone` | `crypt-warden-seal` | `sunscarred-relic` |
| **Gunner** | ranged | `cracked-chitin-plate` | `jackal-fang` | `sunscar-ember-stone` | `loam-cyan-shard` | `serpent-ember-heart` |
| **Reaper** | melee | `tattered-shroud` | `grave-dust` | `gloamroot-dusk-stone` | `ribcage-amber-core` | `abyssal-horn-shard` |
| **Archer** | ranged | `gnarled-bark` | `oak-log` | `verdant-rune-stone` | `heartwood-knot` | `treant-amber-eye` |
| **Dragoon** | melee | `serpent-scale` | `twin-fang` | `sunscar-ember-stone` | `solar-ember-core` | `serpent-ember-heart` |
| **Samurai** | melee | `frosted-wolf-pelt` | `rimefang` | `frostveil-glacial-stone` | `glacial-heart` | `monarchs-frost-crown` |
| **Alchemist** | mage | `slime-gel` | `bog-slime-gland` | `mirewood-bog-stone` | `sovereign-spore-heart` | `crown-of-mirewood` |
| **Aegis Sage** | mage | `earthen-gel` | `totem-stone-slab` | `loam-cyan-shard` | `cyan-crystal-sliver` | `amber-touched-core` |
| **Fencer** | melee | `bat-wing` | `venomous-stinger` | `frostveil-glacial-stone` | `dusk-purple-shard` | `monarchs-frost-crown` |
| **Druid** | mage | `hardened-shelf-fungus` | `woven-gloamroot-bark` | `mirewood-bog-stone` | `sovereign-spore-heart` | `antlered-stag-crown` |
| **Necromancer** | mage | `tattered-bark-shroud` | `flickering-wick-skull` | `gloamroot-dusk-stone` | `ribcage-amber-core` | `crown-of-mirewood` |
| **Cryomancer** | mage | `glacial-ice-shard` | `permafrost-crystal` | `frostveil-glacial-stone` | `glacial-heart` | `monarchs-frost-crown` |

---

### All 20 Lv 70 Apex Keystones (1 Signature Passive per Hero)

Each Apex Keystone is designed to be deterministic, readable in one sentence, and cleanly wired into `src/sim/encounter.ts` / `combatSkills.ts`:

| # | Character | Emblem | Apex Keystone Name | Signature Passive Effect (Provisional Values) |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **Lantern Warden** | Lantern | **Undying Flame** | Whenever Lantern Warden blocks or reduces a hit with Guard/Shield, heal **5% Max HP** and deal **+15% damage** on the next attack. |
| 2 | **Wizard** | Crystal Staff | **Arcane Overcharge** | Critical skill hits reduce all active Wizard skill cooldowns by **1.0 s** (max once per 2 s) and restore **4 MP**. |
| 3 | **Priest** | Holy Cross | **Radiant Benediction** | Healing an ally also grants them a shield equal to **20% of the heal amount** for 5 s and increases their DEF/MDEF by **+10%**. |
| 4 | **Bard** | Lyre | **Crescendo Finale** | Every 3rd skill cast triggers an **Encore Pulse** that extends active party buffs by **+2 s** and grants the party **+10% ASPD & CSPD** for 4 s. |
| 5 | **Merchant** | Three Coins | **Gilded Dividend** | Basic attacks and skills deal **+15% bonus damage** against enemies above 50% HP, and every kill grants **+15% bonus Gold**. |
| 6 | **Rogue** | Twin Daggers | **Heartstopper** | Critical hits apply a stacking **Bleed** (8% ATK/s for 4 s, up to 3 stacks) and grant **+12% Crit Damage** against bleeding targets. |
| 7 | **Ninja** | Shuriken | **Phantom Shuriken** | Every 4th attack or ranged skill fires an **extra shadow shuriken** for **65% damage** that cannot miss. |
| 8 | **Brawler** | Fist | **Unbroken Combo** | Consecutive hits on the same target grant **+4% ATK & +4% ASPD** per hit (up to 5 stacks, resets on target change). |
| 9 | **Crusader** | Winged Helm | **Aegis of Zeal** | Taking damage charges **Zeal**; after taking 4 hits, unleash a holy shockwave dealing **120% DEF + 60% ATK** to nearby enemies and taunting them. |
| 10 | **Gunner** | Crossed Pistols | **Deadeye Salvo** | Ranged attacks against targets at **>= 3 tiles** gain **+18% Crit Chance** and ignore **25% DEF**. |
| 11 | **Reaper** | Scythe | **Soul Harvest** | Killing an enemy heals Reaper for **12% Max HP** and grants **+20% ATK & ASPD** for 6 s; against bosses, triggers every 15% HP lost by the boss. |
| 12 | **Archer** | Bow & Arrow | **Piercing Gale** | Critical hits pierce through the target to strike 1 enemy behind them for **50% damage** and refund **5 MP**. |
| 13 | **Dragoon** | Dragon & Spear | **Wyrmblood Surge** | Dropping below 50% HP awakens **Wyrmblood** for 8 s (**+25% ATK, +15% Lifesteal, +20% Skill Damage**; 20 s internal cooldown). |
| 14 | **Samurai** | Samurai Armor | **Iaido Mastery** | First attack or skill every 6 s is a guaranteed **Critical Hit** dealing **+30% Crit Damage** and ignoring **20% DEF**. |
| 15 | **Alchemist** | Potion Flask | **Volatile Catalyst** | Enemies affected by Poison, Burn, or Corrode take **+18% increased damage** from Alchemist skills and explode for **50% MATK** AoE on death. |
| 16 | **Aegis Sage** | Open Tome | **Runic Equilibrium** | Casting any elemental or ward skill grants **+12% MATK** and **+8% Damage Reduction** for 5 s (refreshes on cast). |
| 17 | **Fencer** | Rapier | **Grand Riposte** | Dodging or parrying an attack immediately counter-thrusts for **110% ATK** (guaranteed hit) and grants **+15% Crit Chance** for 3 s. |
| 18 | **Druid** | Oak Leaves | **Verdant Bloom** | While above 70% HP, Druid's healing and nature damage are increased by **+20%**, and allies healed regain **+3 MP**. |
| 19 | **Necromancer** | Crowned Skull | **Sovereign of Ash** | Every enemy death within the encounter empowers Necromancer with **+6% MATK** (up to 5 stacks) and restores **6% Max MP**. |
| 20 | **Cryomancer** | Snowflake | **Eternal Permafrost** | Chilled or Frozen enemies take **+22% damage** from Cryomancer, and Chill duration is extended by **+1.5 s**. |

---

## 6. Architecture, Data Model & Persistence

### Simulation Modules (Pure TypeScript, No Phaser/DOM)
- **`src/sim/passiveTree.config.json`** (or generated TS config):
  - All 20 character emblem trees: `30` nodes each with `{ id, tier, kind: 'minor' | 'major' | 'apex', x, y, parents: string[], requiredLevel, maxRank, bonus, label, description }`.
  - Per-character 5-tier material map.
  - `x, y` normalized coordinates (`0..100`) traced directly over each sliced emblem silhouette.
- **`src/sim/passiveTree.ts`**:
  - `getPassiveTree(characterId)`
  - `getNodeRank(p, characterId, nodeId)`
  - `canUpgradePassiveNode(p, characterId, nodeId)` → checks:
    1. Feature unlocked (`isFeatureUnlocked(p, 'emblems')` — Adventurer Rank 25).
    2. Node exists & `currentRank < maxRank`.
    3. Parent prerequisite met (`parents.length === 0 || parents.some(pid => rank(pid) >= 1)`).
    4. Character level gate met (`troopProgress[characterId].level >= node.requiredLevel`).
    5. Sufficient `gold` and `items[materialId]` (and `crypt-warden-seal` / `sovereign-echo` for T5 Major / Apex).
  - `upgradePassiveNode(p, characterId, nodeId)` → pure state transition returning `Applied<Progression> | Rejection`.
  - `computePassiveTreeBonuses(p, characterId)` → aggregates flat/percent `CombatStats` deltas + special combat modifiers (`bossDamagePct`, `damageReductionPct`, `cooldownReductionPct`, `healPowerPct`, `lifestealPct`, `statusPotencyPct`) + active `apexKeystoneId: CharacterId | null`.
- **`src/sim/featureGates.ts`**:
  - Add `'emblems'` to `DockFeatureId` with Adventurer Rank 25 unlock (`unlockRequirement: 'Reach Adventurer Rank 25 to unlock Emblems'`).
- **`src/sim/progression.ts`**:
  - Add `passiveTree: Record<string, Record<string, number>>` (keyed by `characterId → nodeId → rank`) to `Progression`, defaulting to `{}` in `createProgression` / `normalizeProgression` (backwards-compatible with existing IndexedDB and cloud saves).
  - Include passive tree stat bonuses when snapshotting troop `CombatStats` and computing `combatPower`.
- **`src/sim/encounter.ts` / `combatSkills.ts`**:
  - Support the new Major combat modifiers (`bossDamagePct`, `damageReductionPct`, `cooldownReductionPct`, `healPowerPct`, `lifestealPct`).
  - Wire the 20 Apex Keystone hooks cleanly in deterministic fixed-step combat.

---

## 7. UI/UX & Mobile (375 px) Specification

### 7.1 Visual Direction — "Lantern Constellation" (Astrocore Layout × Last Lantern Theme)
Inspired by the 3-zone celestial medallion layout (curved emblem rail + sacred-geometry center medallion + right stat-diff inspector), styled strictly with **The Last Lantern's** warm dark-fantasy design tokens (`src/style.css` & `src/ui/troopsPanel.css`):

| Role | Hex / Token | Usage |
| :--- | :--- | :--- |
| **Outer Frame** | `#3e2824` / `#55372d` (`--tp-wood-border`) | Dark-wood & bronze RPG dialog frame on desktop (matching `#troops-modal`, `min(1120px, ...)` × `min(780px, ...)`), switching to full-bleed `100dvh` on mobile (`≤ 768 px`). |
| **Celestial Canvas** | `#090b12` → `#17141f` radial vignette | Deep obsidian dusk backdrop inside the frame with subtle warm drifting lantern-ember motes (disabled under `prefers-reduced-motion`). |
| **Ornamental Rings & Active Glow** | `#efc883` (`--amber`), `#f2c97d`, `#ffe5b4` | Concentric sacred-geometry rings, active constellation links, selected node halo, and lit rank pips. |
| **Secondary Accent (Arcane/Mana)** | `#9fb4d8` (`--slate`) | Subtle geometric ticks and secondary ring etching for contrast against warm gold. |
| **Stat Gain / Ready** | `#7ce39c` (`--tp-up`) | Next-rank stat preview values (`+84 ➔ +88`) and met level-gate checkmarks. |
| **Shortage / Locked** | `#ff6b6b` (`--tp-down`) | Insufficient material/Gold counters (`23/60`), locked level-gate notices (`Requires Lv 40`). |
| **Primary CTA Button** | `#d5a676` (`--tp-btn`) with `#291b1a` ink | Tactile gold **Level-up** button matching `My Party` primary actions. |
| **Parchment Text** | `#eee8db` (`--text`) / `#b7afac` (`--muted`) | Crisp headers, labels, and node descriptions. |

---

### 7.2 Dock Entry & Header Bar
- **Dock Button:** New **Emblems** button in the dock bar with a custom lantern-constellation icon. Displays a lock badge and `"Reach Adventurer Rank 25 to unlock Emblems"` tooltip until unlocked (respecting Developer Control Panel overrides).
- **Top Bar (inside modal):**
  - **Left:** Circular bronze **Back / Close** button + **`Emblems`** title + **`?` Help** icon button (opens a compact popover explaining the `1/3` unlock rule, level gates, and material tiers).
  - **Right:** Current **Gold** wallet pill (`#2b1d1b` with `#55372d` border and `#ffe5b4` text, matching `.troops-header-pill`).

---

### 7.3 Three-Zone Desktop Layout

```
┌────────────────────────────────────────────────────────────────────────────┐
│ [←]  Emblems  [?]                                           [🪙 142,500]  │
├──────────────┬────────────────────────────────────────┬────────────────────┤
│  LEFT RAIL   │        CENTER MEDALLION CANVAS         │  RIGHT INSPECTOR   │
│ (Curved Arc) │                                        │                    │
│              │     [Fit]  [I] [II] [III] [IV] [V]     │  Lantern Warden    │
│    (🛡)      │                                        │  [Tier II · Minor] │
│   12/78      │          ╭─── sacred rings ───╮        │                    │
│   Warden     │         ╱   glowing emblem     ╲       │  ▶ Max HP          │
│              │        │    watermark behind    │      │    +36   ➔  +56    │
│  ╔══════╗    │        │    30-node glowing     │      │  ▶ DEF             │
│  ║  🔥  ║◀───│────────│    constellation       │      │    +2    ➔  +4     │
│  ╚══════╝    │         ╲   ✦✦✧ diamond pips   ╱       │                    │
│   24/78      │          ╰────────────────────╯        │  ─── Cost ───      │
│   Wizard     │                                        │  [📦 12/8] [🪙 1.2k]│
│              │                                        │                    │
│    (✝)       │      [ ✦ Emblem Power  +4,385 ]        │  [◎] [ Level-up ]  │
│    6/78      │                                        │  (Overview)        │
│   Priest     │                                        │                    │
└──────────────┴────────────────────────────────────────┴────────────────────┘
```

#### Zone 1 — Left Curved Emblem Rail (Owned Heroes Only)
- Shows **owned heroes only** (no locked/unowned clutter), with **active party members pinned at the top** followed by remaining owned heroes.
- Vertically scrollable rail with a gentle **curved arc offset** (`translateX` easing inward toward the center slot):
  - **Active hero:** Centered in a glowing lantern-gold **shield frame**, full opacity, bright emblem icon (`assets/ui/emblems/<id>.png`), hero name, and rank counter (`24/78`).
  - **Neighbor heroes:** Slightly smaller & softer contrast (`0.72` opacity) curving above and below, showing their emblem badge, `X/78` progress, and name. Clicking/tapping smoothly focuses that hero.

#### Zone 2 — Center Medallion Constellation Canvas
- **Backdrop:** Large circular sacred-geometry medallion (`1000 × 1000` logical coordinate space) with thin `#efc883` / `#9fb4d8` rings and the hero's sliced emblem silhouette scaled generously behind the graph.
- **Full 30-Node Constellation + Tier-Focus Zoom:**
  - Displays all **30 nodes** positioned along the expanded emblem silhouette with **at least `95–130 px` center-to-center spacing** between every node (zero overlap between medallions, halos, or diamond pip bars) and luminous SVG energy lines connecting parents to children.
  - **Top floating toolbar:** One-tap **`Fit`** (full 30-node overview) + **`I · II · III · IV · V`** tier-focus pills (smoothly pans & zooms into that tier's 6 nodes so they appear large, spacious, and Astrocore-clear), plus `+ / −` zoom buttons.
  - **Free pan & zoom:** Pointer drag to pan, mouse wheel or pinch to zoom, double-click/tap background to fit.
- **Node Medallion Styling & States:**
  - **Minor Node (`0/3`):** Circular obsidian-and-bronze medallion with a **3-diamond pip bar (`✦ ✦ ✧`)** directly underneath showing `0/3`, `1/3`, `2/3`, or `3/3` at a glance (no cluttered text).
  - **Major Node (`0/1`):** `1.35×` larger octagonal/shield medallion with a single bright crown diamond underneath.
  - **Apex Keystone (`0/1`):** `1.6×` larger ornate radiant medallion at the emblem's focal point with warm amber aura.
  - **Visual states:**
    - *Selected:* Bright pulsing `#ffe5b4` outer halo ring (like the Astrocore active ring).
    - *Locked (Level Gate):* Dimmed medallion with a small lock icon and `Lv 40` micro-tag.
    - *Locked (Parent):* Muted obsidian outline, dim dashed connecting lines.
    - *Unlockable (Can Afford):* Warm `#efc883` ring shimmer; connecting edge from unlocked parent glows softly.
    - *Unlockable (Missing Cost):* Crisp bronze ring, no shimmer.
    - *Active / Maxed:* Warm glowing ember fill (`#d7a459` / `#efc883`), solid luminous energy beams along unlocked edges.
- **Bottom-Center Emblem Power Pill:**
  - Sleek dark-wood/obsidian pill with a gold star crest displaying total Combat Power contributed by this hero's Emblem (`Power +4,385`), updating live on every upgrade.

#### Zone 3 — Right Stat-Diff Inspector & Upgrade Footer
- **Header:** Hero Name + Sub-header bar showing selected node name and tier tag (e.g., `Tier II · Minor Node · Rank 1/3` or `Tier V · Apex Keystone`).
- **Stat Comparison Rows (Astrocore style):**
  - Clean aligned rows with amber triangle bullet (`▶`), stat name, current value, warm gold double-chevron arrow (`➔`), and next-rank value in `#7ce39c` (`--tp-up`):
    - e.g. `▶ DEF   +4  ➔  +6`
  - For Major & Apex nodes (`0/1`), shows the full special bonus or signature Apex Keystone description clearly in a highlighted parchment card.
  - When a node is maxed (`3/3` or `1/1`), shows a gold `MAXED` badge with final stat totals.
- **Level Gate Notice:** If the hero's level is below `requiredLevel`, shows a clear coral pill (`Requires Hero Lv. 40 · Current Lv. 32`).
- **Material & Gold Cost Section:**
  - Ornamental thin divider labeled **`Material Cost`**.
  - Square item tile(s) with item icon, rarity border, and `Have/Need` counter underneath (`23/60` in `#ff6b6b` when short, `#eee8db` when sufficient), plus a hover/tap tooltip showing which zone or boss drops it.
  - Gold cost chip beside or directly integrated into the cost row (`🪙 1,200`).
- **Bottom Action Row:**
  - **Emblem Overview** circular icon button (constellation glyph): opens a compact summary overlay listing **all aggregated stats**, **unlocked Major modifiers**, and **Apex Keystone status** for the current hero. *(No Reset button, since the tree supports permanent `78/78` completion.)*
  - **Level-up** primary button (`#d5a676` gold fill, `#291b1a` bold text): upgrades the selected node by 1 rank with a crisp amber burst animation on the node medallion and Power pill count-up.

---

### 7.4 Responsive Mobile Layout (`375 px` & Narrow Viewports)
- Modal becomes full-bleed `100dvh × 100vw` with safe-area insets.
- **Left Curved Rail** collapses into a compact **horizontal scrollable emblem strip** directly below the top bar (owned heroes only, active hero in the glowing shield frame).
- **Center Medallion Canvas** occupies the upper ~55% of the viewport with the **`Fit | I | II | III | IV | V`** tier-focus bar pinned neatly at the top — tapping a Tier zooms straight to its 6 nodes at comfortable `44×44 px`+ touch targets.
- **Right Inspector** docks as a sleek **bottom panel** (~40% height, expandable if needed) showing the selected node's stat diff (`+4 ➔ +6`), Material & Gold cost tiles, **Overview** icon button, and full-width **Level-up** button.

---

## 8. Verification & Test Plan (When Implementation Starts)

1. **Unit tests (`src/sim/passiveTree.test.ts`):**
   - Parity test: every one of the 20 characters has exactly 30 nodes (24 Minor `maxRank=3`, 5 Major `maxRank=1`, 1 Apex `maxRank=1`, 78 total ranks), valid DAG with no cycles, all parents exist, all material IDs exist in `ITEM_CATALOG`.
   - Progression tests: `1/3` unlocks child, `0/3` blocks child, level gates (`1/25/40/55/70`) block under-leveled heroes, Gold & material deduction, insufficient-funds rejection, Adventurer Rank 25 gate.
   - Save migration test: older saves without `passiveTree` normalize cleanly to `{}` without data loss.
   - Combat tests: Major modifiers + sample Apex Keystones verified deterministically in fixed-step encounters.
2. **Build & Browser QA:**
   - `npm test -- --dir src` and `npm run build` pass.
   - Browser check on desktop & 375 px mobile: dock lock before Rank 25, unlock at Rank 25, emblem backdrop alignment, pan/zoom/fit, node upgrade deduction + live stat update in combat, and persistence across reload.
