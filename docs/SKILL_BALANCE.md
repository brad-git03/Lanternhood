# The Last Lantern · Skill balance for 5-troop parties

Balance pass, December 2026. The goal is a party of up to 5 troops where no class pairing multiplies the others. All values remain provisional tuning defaults.

- **Apply:** `node tools/apply_skill_balance.mjs`. It sets values by key and patches code by anchor. Re-running it is a no-op, so it is safe after other tools rewrite the skill configs.
- **Measure:** `npx vite-node tools/balance_sweep.ts --level 10 --troop-level 20 --attr 5 [--targets 4] [--pairs] [--marginal]`. It runs the real fixed-step simulation against neutral training dummies.

## How the party was being broken

Skill levels scale every magnitude by +15% per level (×2.35 at Level 10). For damage that is fine. For effects that reach the whole party, it meant a single support troop multiplied four others.

| Problem | Before (Level 10) | Fix |
| --- | --- | --- |
| Damage-taken marks: Appraise Weakness, Heavy Overhead, Marked Prey, Death Mark | Up to **+70%** damage taken, on the whole party's hits. Merchant was the best 5th pick at **+208 DPS**. | One shared cap of **30%**. Base values lowered: Appraise 20 (4 s, 10 s cooldown), Heavy Overhead 12, Marked Prey 12, Death Mark 18. |
| Enemy damage cuts: Discord, Lullaby, Resonant Chord, Bribe, Lantern Flare | Lullaby reached a **70%** cut, which made bosses harmless. | Shared cap of **30%**. Discord 12, Lullaby 15 (25 max). |
| Battle Song haste stacked additively with Blade Rhythm, Alchemical Haste and Quickstep | Bard + Samurai gave **+94%** attack speed. | Battle Song 15% for 4 s, capped at 30%. Total skill haste on one troop is capped at 50%. Blade Rhythm 15, Alchemical Haste 20, Tailwind 20. |
| **Bug:** Hymn of Focus wrote its crit value into `songBuff` | It gave attack speed instead of crit, with 0 cast speed, and wiped Battle Song, so the Bard's two buffs cancelled each other. | New `focusBuff` adds crit chance in the crit roll. 10% base, 15% max. |
| Crit feedback loops: Grim Momentum, Lethality, Quick Reload | Grim Momentum refunded **3.5 s** of every cooldown per crit. With Hymn or Steady Aim, the Reaper chained skills. | Grim Momentum 700 ms (1 s cap). Lethality 300 ms. Quick Reload 1 s (1.5 s cap). |
| Crit damage passives: Impale, Heartseeker | +82% crit damage | 25 base, capped at +50. |
| Storm Rain freeze chance | 59% per volley, 3 volleys | Capped at 40%. |
| Spinning Kick cancelled any attack in its radius | It interrupted boss windups every 7.5 s. | Interrupts regular enemies only. |
| Defensive stacking: Enrage Call DR, Lantern Guard, Rogue Evasion | 60% / 80% / 60% | 40% / 60% / 40% |
| Alchemist Tonic Toss out-healed the Priest (1.1 × MATK at 75% HP) | — | 0.75 × MATK, triggers below 60%, 9 s cooldown. |

## Per-class damage

Single-target DPS against one dummy over 60 s, with skills at Level 10, troop Level 20 and 5 points in every attribute.

| Class | Role | Before | After | Main changes |
| --- | --- | ---: | ---: | --- |
| Dragoon | melee AoE | 111 | 83 | Leap 1.25, Skewer 1.0 (7.5 s), Dragonrend 1.05, Impale 25 |
| Brawler | melee | 112 | 97 | Flurry 0.55, Spinning Kick 1.0 (2+ targets), Charging Wave 1.0, Combo Rhythm 0.6 |
| Archer | ranged | 110 | 81 | Volley 0.55 (9 s), Eagle Eye 10% (20% max) |
| Samurai | melee | 106 | 75 | Triple Slash 0.55, Iaido 1.45, Heartseeker 25 |
| Rogue | melee assassin | 95 | 99 | Lethality 300 ms. It is the lowest-HP melee, so it keeps top single-target DPS. |
| Merchant | melee / debuff | 88 | 70 | Weakness changes above |
| Gunner | ranged | 84 | 80 | Armor-Piercing 1.55, Quick Reload capped |
| Warden | tank | 76 | 76 | Lantern Guard cap 60% |
| Crusader | tank | 71 | 71 | Enrage DR cap 40% |
| Ninja | ranged | 70 | 70 | — |
| Reaper | melee | 79 | 69 | Grim Momentum capped |
| Wizard | AoE mage | 26 | 52 | Cast times no longer grow with skill level (Storm Rain went from 3 s to 7.5 s at Level 10). Firebolt 6 + 1.5 × MATK, Storm Rain 0.45, Meteor 0.65. |
| Alchemist | hybrid | 33 | 41 | Flask Toss 0.8 × MATK, Volatile Flask 0.7, Miasma base 4 |
| Priest | healer | 39 | 39 | — |
| Bard | support | 36 | 30 | Buffs as above |

The spread among damage dealers went from 26–118 to 52–99. Against a 4-dummy pack, Dragoon (180), Archer (170), Wizard (159) and Brawler (156) lead, which fits their AoE roles. Before, Dragoon reached 253 and Archer 257, while the Wizard managed 104.

## Party synergy

**Pair synergy** is a pair's damage divided by the sum of both troops' solo damage. The highest pair fell from **1.38** (Merchant + Archer) to **1.26** (Bard + Archer). The top 15 now sit between 1.12 and 1.26. A Bard leads most of them, which is expected for a buffer.

**5th-troop value** is the damage a class adds when it joins a 4-troop core, averaged over four cores:

| | Before | After |
| --- | --- | --- |
| Best | Merchant +208, Samurai +192 | Brawler +113, Archer +108, Merchant +106 |
| Bard | +99 | +70 |
| Spread among damage dealers | 30 – 208 | 55 – 113 |

Tanks (Warden, Crusader) and healers (Priest, Alchemist) score lower on these damage tests by design. Their value is survival, which the dummy tests don't measure.

## Long-run scaling pass (Dec 7)

A second sweep measured each class at troop Lv 1 / skill Lv 1, troop Lv 15 / skill Lv 5 and troop Lv 40 / skill Lv 10, with every point spent on the class's first recommended build, against one dummy and four. Values are DPS relative to the class average. All numbers are provisional.

| Class | Problem | Change | Before (early / mid / late, 1 target) | After |
| --- | --- | --- | --- | --- |
| Dragoon | `maxHp` skill weight counted level growth, gear and potions | scaling `str 1.5, vit 1.5` | 0.98 / 1.20 / 1.42 (×4 late 1.81) | 1.04 / 1.06 / 1.02 (×4 late 1.20) |
| Crusader | Same, and full VIT counted twice | scaling `vit 4` | 0.77 / 0.77 / 1.03 | 0.82 / 0.72 / 0.88 |
| Alchemist | All MATK damage but `ranged` role, so no MATK per level | role `mage`, base MATK 6, Volatile Flask 0.55 | 1.59 / 0.79 / 0.58 | 1.39 / 1.09 / 0.91 |
| Aegis Sage | No skill scaled with any stat | Downpour, Imprisonment, Aegis Ward `magicAttack 2` | 0.83 / 0.49 / 0.30 (×4 late 0.60) | 0.88 / 0.60 / 0.51 (×4 late 1.34) |
| Brawler | Combo Rhythm scaled with attack speed and STR and cut every cooldown 1 s per proc | Combo Rhythm 0.35, cooldown cut 600 ms, Flurry 0.45 | 1.06 / 1.58 / 1.85 | 1.02 / 1.45 / 1.61 |
| Fencer | Basic thrusts hit about twice as hard as other melee basics | damage 5, recovery 850 ms, Precision crit 5% (max 8%) | 1.31 / 1.61 / 1.41 | 1.10 / 1.35 / 1.32 |
| Rogue | Strongest class at Lv 1 | damage 6, Venom Coating 0.8 | 1.59 / 1.14 / 0.94 | 1.47 / 1.10 / 0.93 |
| Samurai | Area damage at late levels | Triple Slash 0.45, Crimson Iaido 1.3 | ×4 late 1.72 | ×4 late 1.61 |
| Wizard | About 2× average against groups at every stage | Meteor Storm 0.5, Storm Rain 0.38 | ×4 1.92 / 2.05 / 2.16 | ×4 1.86 / 1.90 / 1.95 |

Still high, by design or for a later pass: Wizard against groups (its whole kit is area damage), Brawler late (mostly fast basic hits), Rogue at Lv 1 (high base crit). Reaper's area skills are centred on the Reaper with a radius of about 2 tiles, so they only reach enemies around it. Shields, damage reduction, heals and crowd control all stay within `SKILL_CAPS` and their own maximums.

`tools/apply_skill_balance.mjs` sets all of these values. Its older code patches now run only with `--code`, because `encounter.ts` has changed since they were written.

## Not covered

- Defensive balance in real fights, such as boss raids with a full 5-troop party, still needs a playtest pass.
- The active party is not capped at 5 yet: new saves still default to all 14 troops.
- Wizard Ignite and Frost Nova rarely fire, because Storm Rain and Meteor take the Wizard's casting time first.

## Class ASPD & scaling rebalance pass (Dec 28)

After negative base `attackSpeedPct` values were introduced (`-25` for fast melee vs. `-75` for mages), mages operated at `0.25×` recovery speed and gained `0%` ASPD per level, causing Rogue/Brawler to dominate Lv 1 (3–4× over other starters) and all mages (especially Cryomancer, Necromancer, Alchemist, Wizard, and Bard) to fall behind physical classes by Lv 20. Additionally, Cryomancer and Necromancer active skills had empty `scaling: {}` objects.

### Key changes
- **Tightened base `attackSpeedPct` bands** (`char_status.config.json`): Rogue/Brawler `-38`, medium/ranged DPS `-40` (Fencer `-42`), heavy melee/tanks `-45`, all mages `-50`.
- **Mage level scaling** (`src/sim/troops.ts`): `LEVEL_GROWTH.mage.attackSpeedPct` set to `0.5`/level so mages don't stagnate relative to physical classes at Lv 20–50.
- **Early outlier smoothing**: Rogue `critChancePct 16 → 10`, `flee 14 → 12`, `venom-coating 0.7` + `str 3, agi 1.5` scaling, `fan-of-knives 0.85` + `str 3, agi 1.5` scaling; Brawler `critChancePct 10 → 6`, `combo-rhythm 0.25` (400 ms CDR), `charging-wave 0.85`, `spinning-kick 0.85`; Ninja `critChancePct 14 → 10`, `flee 14 → 12`; Archer `volley 0.45`, `piercing-shot 1.1`; Gunner `bullet-rain 0.95`, `armor-piercing-round 1.35`.
- **Underwhelming class lifts**: Added MATK scaling to Cryomancer (`magicAttack: 1.2`), Necromancer (`magicAttack: 2`), and Druid `entangling-roots` (`magicAttack: 1.5`); tuned Druid Lv 1 (`magicAttack 8 → 6`, `recoveryMs 620 → 750`); buffed Wizard (`magicAttack 8 → 9`, `firebolt` base `8`, `matkMul 1.25`) and Warden (`tempered-strike 2.0`, `sweeping-cut 1.15`, `moon-slice 1.25`).

### Sweep summary (1-target neutral dummy, 60 s)
- **Lv 1 / Skill Lv 1 / Attr 0**: mean `6.24` (range `2.20` Bard – `9.58` Rogue; starters: Rogue `9.58`, Priest `5.93`, Warden `4.77`, Wizard `4.62`).
- **Lv 20 / Skill Lv 5 / Attr 15**: mean `217.5` (Pure DPS `254–336`, AoE Mages `232–244`, Bruisers `189–270`, Tanks `131–169`, Supports `92–224` with Bard adding `+328.0` marginal 5th-troop DPS).
- **Lv 50 / Skill Lv 10 / Attr 35**: mean `1316.6` (DPS/Mages `1332–2273`, Bruisers/Hybrids `1123–1514`, Tanks/Supports `591–1275`).
