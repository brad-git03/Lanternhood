# The Last Lantern · Combat and UI

Use this spec when working on stats, combat feedback, and the fixed-room HUD. The browser prototype already has a two-actor encounter, health bars, Replay, floating damage numbers, a stats panel, and a combat log. The next progression pass adds Grave Marks, training, and shared army attributes.

## Grave Marks and training

**Grave Mark** is the singular currency name. Use **Grave Marks** for wallet balances and plural rewards. The icon is a lantern stamped into a bronze coin. Use the transparent [32 × 32 coin icon](assets/ui/grave-mark.png) in the top HUD, reward summary, and training offer. Render it with nearest-neighbor sampling.

- A completed gameplay dungeon awards **Grave Marks**. Keep the XP bar at its prior value when the loot is credited. In the one-room prototype, use a successful gameplay clear of the skeleton room as a dungeon completion and award **10 Grave Marks**. Show `+10 Grave Marks` in the completion summary. Defeat and QA Replay give zero rewards.
- In Status, offer **Train** with the price and XP shown before purchase. The initial offer is **10 Grave Marks → 25 XP**. Debit the wallet, add XP, and resolve all resulting level-ups together. Disable Train when the balance is below its price and validate funds against saved progression when committing. Keep the currency spend explicit so players may save Marks for future economy purchases.
- The reward and exchange amounts are proposed balance defaults. Keep the existing `100 × currentLevel` XP threshold and one point per level. Award each dungeon reward once per gameplay run ID, including AFK completions. Persist the wallet with progression so retries leave currency, XP, and points consistent.

## Troop attributes and experience

Each troop's progression stores its own six attributes. The Status and Troops panels stage increases for the selected troop and commit the entire allocation on Save. Enemies use their own encounter stats. Each troop has a combat role of `melee`, `ranged`, or `mage`. The role determines which attributes it benefits from, including the Luck multiplier.

| Attribute | Troops affected | Effect | Proposed bonus per point |
| --- | --- | --- | --- |
| STR · Strength | Melee | Increases damage of melee attacks | +1 melee damage |
| AGI · Agility | All | Increases basic attack speed | +1% attack speed |
| VIT · Vitality | All | Increases maximum HP and DEF | +2 max HP and +0.5 DEF before rounding |
| DEX · Dexterity | All | Improves Hit and shortens variable skill casts. Ranged troops also gain damage | +1 Hit, +0.5% Cast Speed up to 40%, +1 ranged damage on ranged troops |
| INT · Intelligence | All | Increases MATK and MDEF | +1 MATK and +0.5 MDEF before rounding |
| LUK · Luck | All | Increases Critical Chance | +1 percentage point for melee and ranged, +1.5 for mages |

Treat the effects and Luck ratios as design requirements. The per-point bonuses and XP curve are starting values for tuning. Use these rules for the first implementation.

- Start at **level 1**, with **0 Grave Marks**, **0 XP**, **0 unspent points**, and **0 invested points** in each attribute. Gain shared XP by spending Grave Marks on Training. Each level gives **1 unspent stat point**. Keep XP overflow and handle multiple levels from one purchase.
- Spend whole stat points on one attribute at a time. Validate the unspent balance in progression state before committing. Persist the wallet, level, XP toward the next level, unspent points, invested attributes, and dungeon reward claims.
- Derive troop combat stats from base stats, equipment, class bonuses, and shared attributes. Snapshot the derived values when an encounter starts. Spending points updates the roster preview immediately and affects combat from the next encounter onward.
- Apply AGI to basic attack windup, impact timing, follow-through, and recovery using `duration / (1 + attackSpeedPct / 100)`. Use the same scaled timing for simulation and visuals. Apply DEX cast speed to mage spell windup through the Cast Speed formula below.
- LUK raises Critical Chance. Gear, cards, and affixes can raise Critical Damage above its 175% base.

## Current combat stats

Treat these as prototype defaults. Base stats live in [the character catalog](src/sim/characters.ts), with room-specific overrides in the encounter setup. Replay starts both actors at full health. See [Character Logic](CHARACTER_LOGIC.md) for melee timing and projectile impacts, and [Character Skills](CHARACTER_LOGIC.md#character-skills) for skill previews and planned automatic triggers.

| Stat | Lantern Warden | Crypt Skeleton | Meaning |
| --- | ---: | ---: | --- |
| Max HP | 40 | 21 | Health at the start of the encounter |
| Damage | 7 | 5 | HP removed by a normal resolved hit before remaining HP is considered |
| Attack range | 1.35 | 1.35 | Grid tiles from the target at windup |
| Move speed | 1.60 | 1.20 | Grid tiles per second |
| Aggro range | 99 | 2.50 | Grid tiles at which an actor starts approaching. The Warden's value covers the prototype room. |
| Attack clip | 500 ms | 550 ms | Total windup, impact, and follow-through |
| Recovery | 750 ms | 650 ms | Time after the clip ends before another attack can start |
| Impact from windup start | 200 ms | 250 ms | First instant of the zero-based impact frame `2` |

The default skeleton takes three Warden hits. The empowered guard scenario keeps the existing 80 HP and 11 damage overrides so the Warden's defeat can be inspected. The stat panel reads the active setup, including overrides.

## Additional status stats

Offensive ultimate hits skip the Hit vs Flee roll, including temporary evasion. Every strike that reaches a valid target follows the usual rules for damage, shields, and immunity.

Add these fields to the status panel and combat stat model. The proposed defaults keep the first melee encounter's outcomes reproducible. Gear and class upgrades can raise them when those systems are added.

| Status label | Field | Warden | Skeleton | Meaning |
| --- | --- | ---: | ---: | --- |
| Critical Chance | `critChancePct` | 0% | 0% | Chance for an eligible hit to deal critical damage |
| Critical Damage | `critDamagePct` | 175% | 175% | Total damage multiplier on a critical hit |
| Magic Attack (MATK) | `magicAttack` | 0 | 0 | Power used to calculate spell damage |
| Cast Speed | `castSpeedPct` | +0% | +0% | Bonus applied to spell windup speed |

- **Critical hits.** Clamp the effective chance to 0–100%. Roll once per eligible resolved hit using seeded randomness so identical replays and AFK simulations agree. A skill’s `critical` flag controls whether its damaging hits can crit. Resolve a critical as `Math.round(normalDamage * critDamagePct / 100)` before HP is clamped. At the base 175% multiplier, a 7-damage hit becomes 12. Include a `critical` flag on the hit event and mark the damage with `CRIT`.
- **Magic Attack (MATK).** Spell damage uses `Math.round(baseSpellDamage + magicAttack * matkCoefficient)`. For example, a spell with 4 base damage and a coefficient of `1.5` deals 13 damage at 6 MATK. Keep each spell's base damage and coefficient with its definition. Physical attacks continue to use the existing Damage stat.
- **Cast Speed.** DEX gives 0.5% per point up to 40%. Equipment Cast Speed caps at 60%, including rolls, tempering, socketed cards, and weapon enchants. The two sources add and reduce variable cast time linearly. A 10 s base cast at 20% displays `8 s (10 s base, −2 s)`. Passive and temporary haste can shorten the time left after those sources. Reaching a zero variable cast requires both sources to reach their caps. Authored fixed and minimum cast times still apply. Skills with no cast timer, such as Jupitel Blast, keep their animation windup.
- **Passive regen.** At each 10-second boundary on the encounter clock, living troops recover ten times their configured MP per second and 5% of max HP, rounded to the nearest whole HP. Both resources cap at their maxima. Wave changes keep the clock. Pause freezes it, and a new encounter starts it from zero. Skill heals and mana gained from attacks keep their own timing.

## Damage resolution

- Assign physical or magic damage to each skill. The matching DEF or MDEF reduces damage after percentage mitigation and before shields. Existing equipment saves store physical defense as `armorFlat`.
- Edit critical eligibility, cast range, spread dimensions, and class scaling in [the combat skill config](src/sim/skills.combat.config.json). Edit durations, effect magnitudes, and tick intervals in [the status effect catalog](src/sim/statusEffects.ts).
- Edit a troop skill's `hitCount` in [the skill catalog](src/sim/skills.config.json). Use a positive integer. For skills that distribute hits across targets, this is the target limit. For pulse skills with `hitCountPerLevel`, add that value for each level above 1 and round the added hits down. Damage-over-time status effects use their own duration and tick interval.

- Keep HP and outcome in the fixed-step simulation. Start an attack against a living target in range, lock its facing through the clip, and apply damage once at the scheduled impact. A dead actor loses its pending strike.
- Clamp the target's HP at zero. The current hit event exposes nominal `damage`, `hpAfter`, and `hpLost = hpBefore - hpAfter`. Show `hpLost` in floating numbers. A 7-damage hit against 4 HP leaves 0 HP and displays `−4`. Keep nominal damage available for logs and debugging.
- At 0 HP, give death priority and hold the final pose. Show the encounter result once. Reset actors, hit feedback, and the combat log on Replay.
- Keep the initial fight deterministic with the default 0% Critical Chance. Equipment in the current prototype is a visual swap. When progression is added, calculate combat stats from the actor's base values plus explicitly defined equipment and class bonuses, then pass those values to the same simulation.

## Player-facing UI

### Top HUD

Use [the HUD mockup](previews/top-hud.html) as the visual reference. Keep the top edge compact so the room remains easy to watch.

| Area | Contents |
| --- | --- |
| Left | Active troop portrait, name, and `current / max HP` with a health bar |
| Center | Dungeon name, floor, and current run state such as Exploring, Fighting, or Paused |
| Right | Grave Mark coin icon and wallet balance, Choose dungeon, Pause/Resume, Skill Troops, and Status |
| Progress strip | Player level and `current / required XP` directly below the main row |

On narrow screens, move the dungeon context onto a second line and let the controls wrap. Put unspent stat points, Train, detailed attributes, and troop stats in Status. Use the **Skill Troops** modal to inspect troop skills and spend mined Cyan and Purple crystals on per-level skill upgrades. Keep Replay, combat log, and animation inspection controls available in the QA panel.

### Combat feedback and status

| Element | Behavior |
| --- | --- |
| Health | Show actor name, bar, and numeric `current / max` in the HUD. Keep the compact world-space bars near actors. Use amber for the Warden and muted blue for the skeleton. The name and number provide a cue alongside color. |
| Floating damage | Spawn one `−N` above the target's ground-projected position plus a vertical offset when a live `hit` event resolves. Give critical hits the burst treatment below. Hold the number briefly, then rise and fade over about 650 ms. Use high-contrast text with a dark outline. Keep the final hit visible during the death animation and clear feedback on Replay. |
| Outcome | Show `Warden victory` or `Warden defeated` from the simulation. Keep the result visible until Replay or a new setup. |
| Stats panel | Show player level, XP progress, the Grave Mark balance and Train offer, unspent points, and all six shared attributes with a short effect description and a `+` control. Disable point spending at zero unspent points. Show the selected troop's derived Max HP, Damage, Attack Speed, Critical Chance, Critical Damage, MATK, Cast Speed, Attack range, Move speed, and Attack cycle time. Cycle time is attack clip plus recovery, so the unmodified Warden shows `1.32 s`. Keep current HP in the main health display. |
| Combat log | Keep the existing recent-event log available for inspection. Show who hit whom and the target's HP after the hit. Keep frame, facing, pause, step, and direction-check controls available for animation QA. |

Use `src/ui/hud.ts` and `src/style.css` for the HTML HUD and stats panel. Use `src/game/CryptScene.ts` for world-space floating damage and read the existing event stream. Consume new hit events once, including when one update processes multiple fixed steps. Label controls for keyboard and screen-reader use. Keep the HUD legible at a narrow browser width and preserve the unobstructed center of the crypt view. During future AFK catch-up, show a summary of results and loot.

### Critical hit burst

Use the supplied orange [critical hit burst](assets/ui/critical-hit-burst.png) as the background of the floating damage number. The source PNG is **70 × 60 px** with transparency.

- When `hit.critical` is true, center the burst behind the actual HP lost and add a small `CRIT` label above the number. Use light text with a dark outline. Normal hits display the standard floating number.
- Start at **56 × 48 game pixels** at 1×. Keep the source aspect ratio and use nearest-neighbor sampling. Scale the burst uniformly if needed to keep the label and outlined number clear of the spikes. Check both single-digit and three-digit damage values.
- Center the art on the text group and round its position to whole game pixels. Move and fade the burst, label, and number together as one popup. Clear the whole popup on Replay.

## Progression after the first fight

Start with one class upgrade that changes combat enough to matter. The early grave-iron upgrade example added `+4 Damage`, raising the Warden's basic hit from 7 to 11 and cutting a standard skeleton fight from three hits to two. The current [Tempered Strike skill design](CHARACTER_LOGIC.md#character-skills) calls for bonus damage on an automatic heavy swing against an elite or boss. Its bonus, unlock, and cost are open tuning decisions.

## Acceptance checks

- The first Warden hit takes the standard skeleton from 21 to 14 HP and shows one `−7`. The third hit brings it to 0, plays death, and leaves its corpse in place.
- A 7-damage hit against 4 HP shows `−4` once. Pressing Replay mid-fight or after defeat clears existing damage text and restores both actors to the active setup's starting HP.
- Pause and step preserve the combat timeline. Replay at a different display speed produces the same hit sequence and outcome. The stats panel and health bars reflect simulation values in both the default and empowered encounters.
- When Critical Chance is implemented, verify that 0% gives normal damage and 100% makes every eligible hit critical. A 7-damage hit with 100% chance resolves to 12 before the HP clamp and emits one critical hit event.
- Verify that a critical hit produces one burst with a readable number and `CRIT` label, and that a normal hit uses the standard number. Check popup fit at 1× and 2× zoom, including a critical killing blow.
- When spells are implemented, verify that the example spell deals 13 damage at 6 MATK and that +25% Cast Speed turns a 1,000 ms cast into an 800 ms cast without changing basic attacks.
- Verify that one STR point boosts melee damage, one DEX point boosts ranged damage or mage cast speed by role, and one INT point boosts mage MATK. Verify that AGI and VIT apply to all allied roles.
- With 10 LUK, verify the Critical Chance and Critical Damage examples above for melee, ranged, and mage. Verify that a damaging spell can use the mage's effective critical values.
- Verify that a dungeon clear credits 10 Marks and leaves XP intact. Replaying the QA fight or processing the same completion twice leaves the wallet intact. Training spends 10 Marks for 25 XP, and the purchase stays disabled when funds are insufficient. Reaching 100 XP at level 1 grants one point. Extra XP carries forward, and spending the point updates the appropriate troop profiles.
- Verify at a narrow viewport that health, the encounter result, and Replay remain readable and usable.
