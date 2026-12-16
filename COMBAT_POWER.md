# Combat Power (CP) Specification

> **Status:** Implemented.  
> **Target Module:** `src/sim/combatPower.ts`  
> **Related Docs:** [COMBAT_AND_UI.md](COMBAT_AND_UI.md) · [CHAPTER_PROGRESSION.md](CHAPTER_PROGRESSION.md) · [MONSTER_CARDS.md](MONSTER_CARDS.md) · [ELEMENTS.md](ELEMENTS.md)

This document defines the unified **Combat Power (CP)** formula for *The Last Lantern*, covering every progression system that contributes to battle readiness: Hero Stats & Levels, Equipment Tiers & Blacksmith Temper, Weapon Enchants, Monster Cards & Album Mastery, Monster Codex, Character Skills, Adventurer Rank, and Temporary Alchemy Buffs.

---

## 1. Design Goals & Principles

1. **Active Party Battle Readiness:** Headline CP represents the permanent combat power of the player's **deployed Active Party** (`activeParty`, 1–5 slots unlocked via Adventurer Rank). Reserve heroes do not inflate headline CP.
2. **Stats-First, Zero Wild Double-Counting:** Every stat-granting system (Attributes, Level Growth, Equipment base stats, Blacksmith Temper `+0..+5`, Weapon Enchant stat lines, Monster Card stats, Album Zone Mastery %, and Monster Codex Lv 1–20) flows through `deriveStats(...)` once and is scored by a single **role-aware** stat weight table. Only **non-stat mechanics** (Equipment Rarity Tier, Elemental Endowments, Enchant Procs, Card Passives) receive explicit flat bonuses.
3. **Honest Power:** No artificial CP inflation from Hero Shop Tier (`starter`..`mythic2`) or cosmetic/economy systems (Skins, Titles, Town, Workers).
4. **Stable Permanent Headline + Transparent Buff Delta:** Temporary Alchemy buffs (Elixirs & Tonics) are excluded from the permanent headline CP so progression stays stable, and are surfaced as a separate **`+Buff CP`** delta when active.
5. **Medium RPG Scale:**
   - **Fresh Lv 1 Starter (1 hero, Rank 1):** ~**500 CP**
   - **Mid-Game (3-hero party, Lv 15, Rank 15):** ~**15,000 – 25,000 CP**
   - **Endgame (5-hero party, Lv 30+, Rank 30):** ~**100,000 – 130,000+ CP**

---

## 2. Master Formula

Total permanent Combat Power for a player's `Progression` state is:

$$\text{Total CP} = \text{round}\Big(\big(\sum_{h \in \text{ActiveParty}} \text{HeroCP}(h) + \text{RankFlatCP}\big) \times \text{RankAuraMult}\Big)$$

Where each deployed hero $h$'s power is the sum of four additive components:

$$\text{HeroCP}(h) = \text{StatsCP}(h) + \text{LevelCP}(h) + \text{GearEffectsCP}(h) + \text{SkillsCP}(h)$$

When an Alchemy Elixir and/or Tonic is active, the optional buff delta is computed cleanly as:

$$\text{BuffDeltaCP} = \text{TotalCP}_{\text{with potions}} - \text{TotalCP}_{\text{permanent}}$$

### Breakdown Structure (`CombatPowerBreakdown`)

| Field | Description |
| :--- | :--- |
| `stats` | Sum of `StatsCP(h) + LevelCP(h)` across `activeParty` (includes all derived stats from base, level growth, attributes, gear, temper, enchant stat lines, card stats, album mastery, and codex). |
| `gearEffects` | Sum of non-stat flat bonuses across `activeParty`: Equipment Rarity Tier, Elemental Endowments, Weapon Enchant Procs, and Socketed Monster Card Passives. |
| `skills` | Sum of `SkillsCP(h)` across `activeParty` (slotted Actives, Ultimates, learned Passives, Emergency Retreat). |
| `adventurerRank` | Direct Adventurer Rank contribution (`RankFlatCP` + the net CP gained from `RankAuraMult`). |
| `total` | Final permanent headline CP (`stats + gearEffects + skills + adventurerRank`). |
| `buffDelta` | Optional temporary CP added by active Alchemy Elixir/Tonic (`0` when no potion is active). |
| `byHero` | Per-hero breakdown keyed by `troopId` for the Party Breakdown modal. |

---

## 3. Layer 1 — Derived Combat Stats (`StatsCP`)

### 3.1 Inputs Flowing into `deriveStats`

For permanent CP, `deriveStats` MUST be called with **all permanent modifiers** enabled and **temporary potions omitted**:

- Base class stats (`char_status.config.json`)
- Hero level growth (`LEVEL_GROWTH` with accelerated compounding up to Lv 30)
- Allocated attributes (`STR`, `AGI`, `VIT`, `DEX`, `INT`, `LUK`) + role milestones
- Equipped gear across all 7 slots (`helm`, `armor`, `weapon`, `ammo`, `boots`, `accessory1`, `accessory2`) + `customEquipStats`
- **Blacksmith Temper** (`itemTemper`, `+0..+5`, scaling gear stats by `+10%` per level) *(fixes omission in current `combatPower.ts`)*
- **Weapon Enchant Stat Lines** (`weaponEnchants`, 2 affix slots, `Common..Mythic`) *(fixes omission in current `combatPower.ts`)*
- **Monster Album** (socketed card stats + unlocked card codex % + completed zone mastery %)
- **Monster Codex** (cumulative party-wide bonuses for Codex Lv 1–20)
- *Excluded from permanent pass:* `activeElixir` and `activeTonic` (passed only for `buffDelta`).

### 3.2 Role-Aware Stat Weight Table

Because base `attackSpeedPct` can be negative (e.g., `-50` for Lantern Warden, `-75` for Wizard/Priest) and standard baseline `recoveryMs` is `750 ms`, two normalized terms are used:

- `effectiveAspd = max(0, 100 + stats.attackSpeedPct)`
- `effectiveCspd = max(0, stats.castSpeedPct)`
- `critDamageBonus = max(0, stats.critDamagePct - 175)` *(above `BASE_CRIT_DAMAGE_PCT`)*
- `recoveryBonus = max(0, 750 - stats.recoveryMs)`

| Stat | Melee Weight | Ranged Weight | Mage Weight | Notes |
| :--- | :---: | :---: | :---: | :--- |
| `maxHp` | **3.0** | **3.0** | **3.0** | Core survivability for all roles |
| `maxMp` | **1.0** | **1.0** | **1.5** | Higher mana reliance for mages |
| `mpRegenPerSec` | **8.0** | **8.0** | **12.0** | Sustained skill cadence |
| `damage` (ATK) | **16.0** | **16.0** | **3.0** | Primary offense for melee/ranged; minor for mages |
| `magicAttack` (MATK) | **3.0** | **3.0** | **16.0** | Primary offense for mages; minor for physical roles |
| `def` | **18.0** | **18.0** | **18.0** | Flat physical mitigation |
| `mdef` | **18.0** | **18.0** | **18.0** | Flat magic mitigation |
| `hit` | **3.0** | **3.0** | **3.0** | Accuracy |
| `flee` | **3.0** | **3.0** | **3.0** | Evasion |
| `effectiveAspd` | **2.0** | **2.0** | **0.5** | Scales full basic attack cycle for physical; recovery-only for mages |
| `effectiveCspd` | **0.5** | **0.5** | **2.5** | Scales spell windup for mages |
| `critChancePct` | **8.0** | **8.0** | **8.0** | 0–100% cap |
| `critDamageBonus` | **1.5** | **1.5** | **1.5** | Points above 150% base crit damage |
| `moveSpeed` | **15.0** | **15.0** | **15.0** | Positioning & chase uptime |
| `range` | **8.0** | **8.0** | **8.0** | Engagement reach |
| `recoveryBonus` | **0.2** | **0.2** | **0.2** | +20 CP per 100 ms faster recovery below 750 ms |

$$\text{StatsCP}(h) = \text{round}\left(\sum_{k} \text{stat}_k(h) \times w_k(\text{role}_h)\right)$$

> **Hybrid Class Note:** Because off-role offense (`damage` on Mage, `magicAttack` on Melee/Ranged) retains a `3.0` weight instead of `0`, hybrid classes (e.g., Crusader, Bard, Alchemist, Aegis Sage) still gain modest CP from secondary offensive stats without letting off-role gear outscore primary-role gear.

---

## 4. Layer 2 — Hero Level & Non-Stat Modifiers

### 4.1 Hero Level (`LevelCP`)

In addition to the stats gained through `LEVEL_GROWTH`, each hero level grants a flat combat readiness step:

$$\text{LevelCP}(h) = \max(0, \text{level}_h - 1) \times 40$$

### 4.2 Equipment Rarity Tier & Elemental Endowments

Equipment base stats and Blacksmith Temper (`+0..+5`) are already scored in `StatsCP`. To recognize higher-tier gear and elemental utility without double-counting stats:

| Equipment Rarity (`EquipRarity`) | Flat CP per Equipped Item |
| :--- | :---: |
| `common` | **+15** |
| `rare` | **+45** |
| `legendary` | **+110** |
| `mythic` | **+220** |

- **Elemental Endowment Bonus:** **+25 CP** per non-neutral elemental slot (up to 2 per hero: offensive `weaponElement` from weapon/ammo, and defensive `element` from armor).

### 4.3 Weapon Enchant Procs (`weaponEnchants`)

Enchant stat lines (`damagePct`, `speedPct`, `critChancePct`, `critDamagePct`, `armorFlat`, `maxHp`) already flow through `applyEnchantStats` into `StatsCP`. Affixes of **Rare** rarity or higher also unlock combat procs (`Burn`, `Frost Slow`, `Lifesteal`, `Chain Lightning`, `Execute`, `Protective Shield`), scored per affix slot:

| Enchant Affix Rarity | Has Combat Proc? | Flat Proc CP (per affix slot) |
| :--- | :---: | :---: |
| `common` | No | **+0** |
| `uncommon` | No | **+0** |
| `rare` | Yes (Tier 1 proc) | **+80** |
| `epic` | Yes (Tier 2 proc) | **+180** |
| `mythic` | Yes (Tier 3 proc) | **+350** |

*(Maximum 2 affix slots per weapon → up to +700 CP for a double-Mythic enchanted weapon.)*

### 4.4 Socketed Monster Card Passives (`monsterAlbum.sockets`)

Card stat bonuses, card codex %, and zone mastery % already flow through `applyMonsterAlbumStats` into `StatsCP`. Each card socketed into an **equipped** gear slot (up to 6 slots: `helm`, `armor`, `weapon`, `boots`, `accessory1`, `accessory2`) also grants a combat passive, scored by card rarity and fusion rank:

$$\text{CardPassiveCP} = \text{BaseRarityCP} \times \text{RankMult}$$

| Card Rarity | Base CP | Rank 1 (`1.0×`) | Rank 2 (`1.5×`) | Rank 3 (`2.0×`) |
| :--- | :---: | :---: | :---: | :---: |
| `rare` | 40 | **+40** | **+60** | **+80** |
| `epic` | 90 | **+90** | **+135** | **+180** |
| `legendary` | 180 | **+180** | **+270** | **+360** |

> **Rule:** A card socketed in an empty gear slot (no item equipped in that slot) contributes **0 CP** (matching `applyMonsterAlbumStats`, which requires an equipped item in the slot).

---

## 5. Layer 3 — Character Skills (`SkillsCP`)

Only skills that can **actually fire or apply in combat** contribute to CP. Learned but unslotted active skills contribute **0 CP**, rewarding thoughtful 3-slot loadout selection.

| Skill Type (`SkillDef`) | Condition to Count | Formula | Lv 1 | Lv 10 |
| :--- | :--- | :--- | :---: | :---: |
| `basic` | Always innate | `0` *(scored via base stats)* | 0 | 0 |
| `active` (Normal) | Equipped in `activeSkillSlots` (max 3) & `level ≥ 1` | `level × 90` | 90 | 900 |
| `active` (`ultimate: true`) | Equipped in `activeSkillSlots` & `level ≥ 1` | `level × 180` | 180 | 1,800 |
| `passive` | Learned (`level ≥ 1`, always active) | `level × 75` | 75 | 750 |
| `retreat` (Emergency Retreat) | Unlocked (`level ≥ 1`) | `+120` flat | 120 | 120 |
| Unslotted `active` / `ultimate` | Learned, NOT in `activeSkillSlots` | `0` | 0 | 0 |

$$\text{SkillsCP}(h) = \sum_{s \in \text{ActiveInCombat}(h)} \text{SkillNodeCP}(s, \text{level}_s)$$

---

## 6. Layer 4 — Adventurer Rank (`adventurerRank`, Ranks 1–30)

Adventurer Rank contributes to Combat Power in **two ways**:

1. **Indirectly (Party Size):** Ranks **1, 5, 10, 15, and 20** unlock Active Party Slots 1–5, multiplying total party capacity.
2. **Directly (Flat + Milestone + Party Aura):** Every rank-up from Rank 1 to Rank 30 directly increases party CP so both early progression and endgame prestige Ranks 21–30 feel impactful.

### Direct Adventurer Rank Formula

- **Per-Rank Flat CP:** `(rank - 1) × 60`
- **Milestone Bonus CP:** `+150` for each major milestone reached at Ranks **5, 10, 15, 20, 25, 30** (`milestonesReached × 150`)
- **Party Aura Multiplier:** `1 + (rank - 1) × 0.01` (`+1%` total party CP per rank above Rank 1)

| Adventurer Rank | Party Slots | Milestones | `RankFlatCP` | `RankAuraMult` |
| :---: | :---: | :---: | :---: | :---: |
| **Rank 1** (Lantern Initiate) | 1 | 0 | 0 | `1.00×` |
| **Rank 5** (Lantern Recruit) | 2 | 1 | 390 | `1.04×` |
| **Rank 10** (Frontier Warden) | 3 | 2 | 840 | `1.09×` |
| **Rank 15** (Vanguard Captain) | 4 | 3 | 1,290 | `1.14×` |
| **Rank 20** (Soul Reaper) | 5 | 4 | 1,740 | `1.19×` |
| **Rank 25** (Lantern Paragon) | 5 | 5 | 2,190 | `1.24×` |
| **Rank 30** (Master of the Lantern) | 5 | 6 | 2,640 | `1.29×` |

In the breakdown UI, `adventurerRank` reports the **net CP added by Adventurer Rank**:

$$\text{adventurerRank} = \text{TotalCP} - (\text{stats} + \text{gearEffects} + \text{skills})$$

so `stats + gearEffects + skills + adventurerRank === total` always holds cleanly with no rounding drift.

---

## 7. Temporary Buffs & Explicit Exclusions

### Temporary Alchemy Buffs (`+Buff CP`)
- Active **Elixirs** (`activeElixir`) and **Tonics** (`activeTonic`) are **not** included in permanent `total`.
- When at least one potion is active, the UI computes `buffDelta = TotalCP(withPotions) - TotalCP(permanent)` and displays it alongside the headline score (e.g., `CP 22,450 (+1,180)`).

### Explicitly Excluded from Combat Power
- **Hero Shop Tier (`HeroShopTier`):** Starter, Common, Uncommon, Rare I/II, Mythic I/II add **0** artificial bonus. Higher-tier heroes earn their CP through their actual base stats and kits.
- **Reserve / Bench Heroes:** Heroes not in `activeParty` are excluded from headline CP.
- **Cosmetics & Economy:** Troop Skins, Earned Titles, Lanternhold Town, Workers, Grave Marks, and Crystal balances do not add CP.

---

## 8. Worked Examples

### Example A — Fresh Lv 1 Starter (Adventurer Rank 1, No Gear, Innate Retreat Only)

- **Lantern Warden (`melee`, Lv 1):**
  - `StatsCP`: `maxHp` 40×3 (120) + `maxMp` 35×1 (35) + `mpRegen` 2.5×8 (20) + `damage` 7×16 (112) + `hit` 10×3 (30) + `flee` 6×3 (18) + `effectiveAspd` 50×2 (100) + `moveSpeed` 1.6×15 (24) + `range` 0.75×8 (6) = **465 CP**
  - `SkillsCP`: Innate Emergency Retreat (`warden-iron-backslide`) = **+120 CP**
  - **Total:** **585 CP**
- **Wizard (`mage`, Lv 1):** `StatsCP` **457** + Retreat **120** = **577 CP**
- **Priest (`mage`, Lv 1):** `StatsCP` **437** + Retreat **120** = **557 CP**

### Example B — Mid-Game 3-Hero Party (Lv 15, Adventurer Rank 15)

Assume 3 deployed heroes, each at Lv 15 with full Rare +3 gear (6 slots), 1 Rare weapon enchant proc, 3 socketed Rank 1–2 Rare/Epic cards, Codex Lv 6, and skills: 2 slotted Normal Actives (Lv 5) + 1 slotted Ultimate (Lv 5) + 2 learned Passives (Lv 4) + Emergency Retreat:

| Component | Per Hero (est.) | 3-Hero Party |
| :--- | :---: | :---: |
| `StatsCP` (incl. Attributes, Rare +3 gear, enchant stats, cards, Codex) | ~2,500 | ~7,500 |
| `LevelCP` (`14 × 40`) | 560 | 1,680 |
| `GearEffectsCP` (6 Rare = 270 + 1 Rare proc = 80 + 3 cards ≈ 240 + 1 elem = 25) | ~615 | ~1,845 |
| `SkillsCP` (`2×5×90 + 5×180 + 2×4×75 + 120`) | 2,520 | 7,560 |
| **Party Subtotal** | **~6,195** | **~18,585** |
| **Adventurer Rank 15** (`+1,290` flat, then `×1.14` aura) | — | **+4,072** |
| **Total Headline CP** | — | **~22,657 CP** |

### Example C — Endgame 5-Hero Party (Lv 30, Adventurer Rank 30)

Assume 5 deployed heroes, each at Lv 30 with Mythic/Legendary +5 gear (6 slots, elemental weapon & armor), 2 Epic/Mythic weapon enchants, 6 socketed Rank 3 Epic/Legendary cards, Full Album Mastery, Codex Lv 20, and maxed skills (2 Normal Actives Lv 10 + Ultimate Lv 10 + 3 Passives Lv 10 + Retreat):

| Component | Per Hero (est.) | 5-Hero Party |
| :--- | :---: | :---: |
| `StatsCP` (Lv 30 stats, Mythic +5 gear, enchants, Album + Codex Lv 20) | ~7,500 | ~37,500 |
| `LevelCP` (`29 × 40`) | 1,160 | 5,800 |
| `GearEffectsCP` (6 gear ≈ 1,020 + 2 elem = 50 + 2 procs ≈ 530 + 6 R3 cards ≈ 1,440) | ~3,040 | ~15,200 |
| `SkillsCP` (`2×10×90 + 10×180 + 3×10×75 + 120`) | 5,970 | 29,850 |
| **Party Subtotal** | **~17,670** | **~88,350** |
| **Adventurer Rank 30** (`+2,640` flat, then `×1.29` aura) | — | **+29,027** |
| **Total Headline CP** | — | **~117,377 CP** |

---

## 9. HUD & Party Breakdown Modal Specification

1. **Top HUD (`hud.ts` / `floatingHud.ts`):**
   - Displays `CP {total.toLocaleString()}` using the permanent headline CP.
   - If `buffDelta > 0` (active Alchemy Elixir/Tonic), appends a subtle green pill or suffix: `+{buffDelta.toLocaleString()}` with tooltip `"Active Alchemy Buffs"`.
   - Clicking/tapping the CP badge opens the **Combat Power Breakdown** modal (or expands the breakdown section in the Status panel).
2. **Party Breakdown Modal:**
   - **Summary Bar:** Shows `Total CP` (and `+Buff CP` when active).
   - **Category Breakdown:** Four clean rows with icons and percentages:
     - **Stats & Levels** (`stats`)
     - **Gear, Enchants & Cards** (`gearEffects`)
     - **Combat Skills** (`skills`)
     - **Adventurer Rank** (`adventurerRank`, showing `Rank N · +X% Aura`)
   - **Active Party List:** One row per deployed hero (1–5) showing their individual `HeroCP` and mini-split (`Stats` / `Gear` / `Skills`).
3. **Mobile / 375 px Layout:** Compact single-column modal with `tabular-nums` alignment and no horizontal overflow.

---

## 10. Implementation Checklist (Next Phase)

When implementing this spec in code, update:

1. **`src/sim/combatPower.ts`**:
   - Switch party iteration from hardcoded `PARTY` to `p.activeParty` (resolved via `ROSTER`, so Archer, Aegis Sage, Fencer, and Lantern classes are included).
   - Pass `p.itemTemper` and `p.weaponEnchants` into `deriveStats` (fixing both current omissions).
   - Replace universal `combatStatsPower(s)` with role-aware `combatStatsPower(s, role)` (defaulting `role = 'melee'` or keeping a backwards-compatible overload for `equipUpgrade.ts` and `battleArena.ts`).
   - Add `gearEffects`, `adventurerRank`, `buffDelta`, and `byHero` to `CombatPowerBreakdown`.
   - Score only active-in-combat skills (`activeSkillSlots`, learned `passive`, unlocked `retreat`).
2. **Downstream Callers**:
   - `src/sim/equipUpgrade.ts` — pass `troop.role` into `combatStatsPower` so auto-equip suggestions respect physical vs magic roles.
   - `src/sim/battleArena.ts` — pass fighter role into `combatStatsPower`.
   - `src/ui/hud.ts`, `src/ui/floatingHud.ts`, `src/game/overworld.ts` — render formatted `CP`, optional `+Buff CP` delta, and the Party Breakdown modal.
3. **Deterministic Unit Tests (`src/sim/combatPower.test.ts`)**:
   - Fresh Lv 1 starter lands near ~500 CP (Warden/Wizard/Priest).
   - Reserve/unowned heroes do not change headline CP.
   - Role-aware weights: MATK boosts Wizard more than Warden; ATK boosts Warden more than Wizard.
   - Blacksmith Temper (`+1..+5`), Weapon Enchant stats & Rare/Epic/Mythic procs, and socketed Card passives each raise CP; cards in empty slots add `0`.
   - Unslotted active skills add `0`; slotting an Active or Ultimate, learning a Passive, or unlocking Retreat raises CP.
   - Adventurer Rank increases CP both via Rank Flat/Aura and when deploying an additional party slot.
   - Active Alchemy Elixir/Tonic leaves `total` unchanged and populates `buffDelta > 0`.
   - Breakdown invariant: `stats + gearEffects + skills + adventurerRank === total`.
