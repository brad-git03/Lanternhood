# The Last Lantern · Character logic

## Character config

Edit [the character catalog](src/sim/characters.ts) to set a character’s stable `id`, display name, combat `role`, base stats, and list of `skillIds`. The live encounter and the Status roster read their defaults from this typed TypeScript config. IndexedDB stores player progression, including shared attributes. Keep animation timing in [clips.ts](src/sim/clips.ts) and room-specific stat overrides in [encounter.ts](src/sim/encounter.ts).

| Character | Basic attack | Base HP | Base damage per hit | Range (tiles) | Recovery | Availability |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| Lantern Warden | Sword swing | 40 | 7 physical | 1.35 | 450 ms | Playable |
| Wizard | Fireball | 26 | 7 at 8 MATK | 3.5 | 650 ms | Playable |
| Priest | Fireball | 30 | 6 at 6 MATK | 3.5 | 700 ms | Playable |
| Crypt Skeleton | Claw swipe | 21 | 5 physical | 1.35 | 650 ms | Enemy |
| Bard | Sound Wave | — | `round(2 + 0.5 × MATK)` | 3.0 | 600 ms | Modular kit ready |
| Ranged troop | Projectile, planned | 30 | 6 physical | 4 | 550 ms | Status preview |
| Mage troop | Cast projectile, planned | 26 | 3 basic damage, 8 MATK | 3.5 | 650 ms | Status preview |

These values are prototype defaults. Derived allied stats are snapshotted at encounter start. STR adds melee damage, DEX adds ranged damage or mage cast speed, INT adds MATK for mages, AGI increases basic attack speed, VIT adds max HP, and LUK increases critical chance and damage. See [Combat and UI](COMBAT_AND_UI.md) for the full coefficients. Encounter overrides apply after derivation. The empowered Skeleton uses 80 HP and 11 damage. The Crimson Knight skin uses the Warden’s combat stats.

## Automatic melee attacks

1. Find the nearest living enemy by logical grid distance. Approach if it is outside attack range but within aggro range. Face the target once in range and start an attack when recovery has elapsed.
2. Lock target and facing through the swing. Apply HP loss once, at the first simulation step that reaches the impact cue. At base speed, frame index `2` begins at 200 ms for the Warden and 250 ms for the Skeleton. The full clips last 500 ms and 550 ms, followed by their respective recoveries. AGI scales the clip, impact timing, and recovery together.
3. A strike checks range at windup and checks that the locked target is alive at impact. An attacker that dies before impact loses its pending strike. At 0 HP, play the death clip and hold its final pose.

## Ranged and spell projectiles

The Wizard and Priest use this flow for their basic fireballs in live Crypt combat. The Archer's projectiles are available in the skill preview.

1. Begin the attack in range. At the release frame, spawn one projectile with a unique ID, its source and target IDs, launch position, speed, lifetime, and a snapshot of offensive stats. Use the authored release cue for the clip. For the Wizard and Priest cast art, the cue is frame index `2` and the visual starts at the transformed wand `spellOrigin`.
2. Advance the projectile in the fixed-step simulation. For a first implementation, track the living locked target and check whether the projectile’s travel segment reaches its logical hit radius during the step. This also catches a fast projectile that would cross the target between ticks. Render the same flight in Phaser so the projectile visibly reaches the target on the impact tick.
3. Apply damage and consume the projectile on contact. Windup, release, and flight leave the target’s HP intact. A projectile expires harmlessly when its lifetime runs out or its target dies or disappears. As an initial rule, an already released projectile can still hit if its source dies while the encounter is active. Clear pending projectiles when the encounter ends or restarts.

For example, a basic ranged shot with 6 damage against a 21 HP Skeleton leaves it at 21 HP through release and flight. The first contact leaves it at 15 HP and consumes the projectile.

## Damage and feedback

- Physical hits use the attacker’s effective `damage`. The Warden deals 7 at base stats or 8 with one invested STR point. The default Skeleton takes three base Warden hits.
- Damaging spells will use `round(baseSpellDamage + MATK × matkCoefficient)`. For example, a spell with 4 base damage and a coefficient of 1.5 deals 16 damage at the preview mage’s 8 MATK before a critical roll. The preview mage’s basic damage is 3.
- Roll critical chance once per resolved hit using the encounter seed. Clamp chance to 0–100%. A critical hit uses `round(damage × critDamagePct / 100)`. At the base 150% multiplier, a 7-damage hit becomes 11.
- Clamp HP at zero. The combat event carries `damage`, `hpLost`, `hpAfter`, and `critical`. The HUD shows actual `hpLost`, so a 7-damage strike against a target with 4 HP displays `−4`.
- Keep HP and hit resolution in the 60 Hz simulation. Phaser reads the simulation state and hit events for animation and effects. Replay and display speed should produce the same events for identical starting stats and seed.

## Skill icons

In the crypt, the Warden, Wizard, and Priest each have a 24 × 24 icon above their health bar. The shaded portion clears clockwise over the current automatic attack's windup, follow-through, and recovery. The border flashes at a resolved Warden strike or when a caster releases a fireball. Both effects use fixed-step simulation time. When additional skills in `actor.skillStates` are cast or cooling down at the same time, [SkillIconView.ts](src/game/SkillIconView.ts) groups their 24 × 24 icons side-by-side together in one centered tray above the health bar, each with its own cooldown sweep and activation flash.

[The UI assets](assets/ui/skills/) contain individual 24 × 24 PNGs grouped by class. The original [class skill sheet](assets/ui/skills/class-skills.png) follows the table below in row order. The named preview skills still need live combat definitions.

| Class | Preview skills | Live icon |
| --- | --- | --- |
| [Lantern Warden](assets/ui/skills/lantern-warden/) | Tempered Strike, Lantern Guard, Sweeping Cut | Sword Swing |
| [Wizard](assets/ui/skills/wizard/) | Firebolt, Storm Rain, Arcane Ward | Fireball |
| [Priest](assets/ui/skills/priest/) | Mend, Sanctuary, Radiant Bolt | Fireball |
| [Archer](assets/ui/skills/archer/) | Pinning Shot, Piercing Shot, Quickstep | |
| [Bard](assets/ui/skills/bard/) | Sound Wave, Battle Song, Discord, Inspiring Aura | |

## Character skills

All twelve class skills plus basic attacks are cataloged in [src/sim/skills.ts](src/sim/skills.ts) and wired to each character's `skillIds` in [src/sim/characters.ts](src/sim/characters.ts) with icons in [src/game/assets.ts](src/game/assets.ts). Skills start at Level 1 (max Level 10), scale power by +15% per level, and are upgraded in the **Skill Troops** modal using Cyan and Purple crystals whose required cost increases each level (`Progression.skillLevels` in [src/sim/progression.ts](src/sim/progression.ts)). Live Crypt combat resolves the Warden, Wizard and Priest skills below with the triggers listed; their provisional values are in [combatSkills.ts](src/sim/combatSkills.ts). Crystal upgrades scale each skill, and each basic attack, by +15% per level. Archer is a live ranged recruit available for 30 Grave Marks. Her live shots use the authored draw and release sockets in every facing.

| Troop | Skill | Planned automatic trigger and effect | Preview playback |
| --- | --- | --- | --- |
| Lantern Warden | **Tempered Strike** | Use against an elite or boss. Apply bonus damage at the heavy swing's impact. | Ember during the overhead windup, then a copper slash and impact spark. |
| Lantern Warden | **Lantern Guard** | Raise the shield when an enemy begins a heavy attack. Reduce damage from the next hit. | A separate copper shield rises and flashes gold on the block. |
| Lantern Warden | **Sweeping Cut** | Use when at least two enemies are in reach. Damage each enemy in the arc once per swing. | A low teal arc fades during the follow-through. |
| Wizard | **Firebolt** | Cast at a single enemy after a 2.0 s base cast (+0.3 s/level, reduced by Cast Speed). Apply MATK-scaled damage on projectile contact. | An orange bolt leaves the wand tip on release and bursts on impact. |
| Wizard | **Storm Rain** | Cast over a cluster of enemies after a 3.0 s base cast (+0.5 s/level, reduced by Cast Speed). Mark the ground, then drop hail across the area. | A blue magic circle marks **3 × 3 tiles**. After a short warning, three volleys drop 18 hailstones across the nine tiles, with ice bursts on landing. Storm Rain replaces Frost Orb. |
| Wizard | **Arcane Ward** | Raise a temporary shield when the Wizard's HP falls below a threshold. | A violet barrier pulses around the Wizard and fades. |
| Priest | **Mend** | Heal the lowest-health ally once they fall below a health threshold. | A healing mote flies to the ally, followed by a ring and rising motes. |
| Priest | **Sanctuary** | Shield an ally when an enemy starts a heavy attack against them. | A gold shield wraps the ally and flashes on the block. |
| Priest | **Radiant Bolt** | Use when no ally needs support. Deal damage on projectile contact, with a bonus against undead. | A gold holy cross hovers above the targeted monster during windup and flight, then flashes and fades on impact. The bolt has its own contact burst. |
| Archer | **Pinning Shot** | Fire at a nearby enemy that is closing in. Slow it when the arrow hits. | A separate teal arrow hits with a flash and leaves a slow ring at the target's feet. |
| Archer | **Piercing Shot** | Fire when at least two enemies line up. Use one fast arrow that damages each enemy it crosses once. | After release, a thick amber trail grows behind the arrow from the bow to the arrow tip, then fades. Each contact has its own flash. |
| Archer | **Quickstep** | Step away when an enemy enters melee range to create room for the next shot. | A backward step with dust and an afterimage. |
| Bard | **Sound Wave** | Basic attack. Release a sonic pulse at frame 2 (`round(2 + 0.5 × MATK)`). | Cyan-gold sonic arc projectile from the lute's `spellOrigin`. |
| Bard | **Battle Song** | Grant +20 pp Attack Speed and Cast Speed to the living party for 5 s (refreshes). | Cyan-gold musical ring overlay on each living ally. |
| Bard | **Discord** | Release a dissonant pulse (`round(2 + 0.55 × MATK)`) and cut enemy outgoing damage by 15% for 4 s. | Violet sonic projectile followed by a purple debuff ring on contact. |
| Bard | **Inspiring Aura** | Grant 4 shield HP to each living ally at wave start while the Bard is alive. | Cyan-gold protective aura ring on each shielded ally. |

### Previews and asset manifests

Run `npm run dev` and open the preview pages on the Vite server. The manifests hold the frame timing, attachment points, and effect cues.

| Troop | Browser preview | Asset manifest |
| --- | --- | --- |
| Lantern Warden | [Warden skills](previews/warden-skills.html) | [Warden animations](assets/characters/lantern-warden/modular/skills/skill-animations.json) |
| Wizard | [Wizard skills](previews/wizard-skills.html) | [Wizard effects](assets/characters/wizard/modular/skills/skill-effects.json) |
| Priest | [Priest and Archer skills](previews/priest-archer-skills.html) | [Priest effects](assets/characters/priest/modular/skills/skill-effects.json) |
| Archer | [Priest and Archer skills](previews/priest-archer-skills.html) | [Archer effects](assets/characters/archer/skills/skill-effects.json) and [Archer animation and equipment](assets/characters/archer/archer-modular-animation.json) |
| Bard | [Bard preview GIF](assets/characters/bard/modular/bard-preview.gif) | [Bard effects](assets/characters/bard/modular/skills/skill-effects.json) and [Bard animation and equipment](assets/characters/bard/modular/animation-and-equipment.json) |

- The Warden has four-direction body sheets, sword grips, shield placement, and separate effect overlays.
- The Wizard and Priest reuse their existing cast clips and release at index `2`. Radiant Bolt's target cross starts earlier in its windup.
- **Wizard skill casting:** **Storm Rain** (`3000 ms + 500 ms × (level − 1)`) and **Firebolt** (`2000 ms + 300 ms × (level − 1)`) channel a cast bar before releasing. Base cast times assume 0 DEX and are reduced by `castSpeedPct` via `effectiveCastMs(baseCastMs, castSpeedPct) = round(baseCastMs / (1 + max(0, castSpeedPct) / 100))`. While casting, the Wizard holds the `cast` sprite pose (`attack` action prior to `releaseIndex`) and renders a cast progress bar above its HP bar, then plays the release and follow-through frames when the cast completes.
- The Archer's weaponless body and equipped cuff sheets share the same frame grid. Skills can choose a separate weapon layer. The preview uses the Field Bow for Pinning Shot and the Ironwood Bow for Piercing Shot. The preview shows Quickstep with the weaponless body. In combat Quickstep retreats up to 1.15 tiles when the path is clear and speeds up the next attack. The shot clip nocks at index `2` and releases at index `3`. [Pinning arrow](assets/characters/archer/skills/archer-pinning-arrow.png) and [Piercing arrow](assets/characters/archer/skills/archer-piercing-arrow.png) are independent projectile files.

### Live combat definitions

When wiring the skills into combat, use the fixed-step simulation to resolve automatic triggers and the existing [spell formulas](src/sim/troops.ts) for damage scaling. Damage, healing, thresholds, cooldowns, status effects, and unlocks still need gameplay values. Define these fields as applicable when adding the live skill catalog.

| Field | What to define |
| --- | --- |
| ID, name, unlock | Stable ID, player-facing name, and level or class upgrade required |
| Target and trigger | Self, ally, enemy, or area, plus the condition and priority for automatic use |
| Effect and scaling | Base damage or healing, attribute coefficient, or status duration |
| Delivery | Melee impact, projectile impact, or immediate effect, with the matching clip cue |
| Timing and cost | Range, windup, cooldown, optional resource cost, and interruption rules |

## Ultimate effect-animation specs

The [skill catalog](src/sim/skills.config.json), [combat config](src/sim/skills.combat.config.json), and [status catalog](src/sim/statusEffects.ts) contain the 13 live Ultimate definitions. Unlock each Ultimate after its Tier 2 prerequisite reaches Lv 5, then equip it in one of the troop’s existing three active slots. The [icon sheet](art-drafts/ultimate-skill-icons.png) previews the individual 24 × 24 PNGs in [the Ultimate icon directory](assets/ui/skills/ultimates).

The [exported effect manifest](assets/fx/ultimates/effects.json) indexes the transparent PIXELFX sheets and records per-frame timings, hit frames, pivots, draw layers, and placement anchors. The [animated overview](art-drafts/ultimate-skill-effects.gif) condenses the casts for visual review. Run `node tools/build_ultimate_effects.mjs` with the adjacent PIXELFX checkout, then `python -B tools/preview_ultimate_effects.py` to rebuild and validate the previews.

### Assumptions and timing

- Renovatio heals allies, including the Priest, and damages undead-class enemies. Its damage is Holy and passes through the normal element table once. Healing has no element. Lead Hail is a separate entry from Bullet Rain. Sword Spin uses 2.5 × 2.5 tiles and omits the optional damage reduction. Grim’s Reaper lasts 15 s. Sonic Slash includes the optional final-slash Bleed.
- Acid Juggling uses 4.5 tiles for the initial cast and a 3-tile bounce radius. It lands once against a lone target and alternates A → B → A → B → A against two targets. A bounce excludes the immediately previous target and may revisit an earlier target. Its specified 12 s cooldown is an exception to the general 14 s floor. A successful, non-immune contact applies Corrode. An immune contact still uses a bounce. Pick the closest eligible next enemy in bounce range and break ties by actor ID.
- A troop can equip one Ultimate in its existing three active slots. Each prerequisite is a current Tier 2 skill at Lv 5. Authored crystal cost starts at 6 Cyan and 3 Purple with a step of +2 Cyan and +1 Purple. The current game spends Skill Points through its existing upgrade flow.
- Unspecified single-target cast ranges inherit the caster’s attack range. Sonic Slash uses a 5-tile range for either target path. It prefers the lowest current HP among enemies with attack range ≥ 2 and uses the current target as fallback. Power Swing’s boss exception requires the boss to be inside the swing radius. Thunderstorm takes the densest eligible area in cast range at windup and locks that center through release. Break cluster ties by distance to the current target and then by grid order.
- Use `1 + powerPerLevelPct × (level − 1) / 100` for damage or healing specified as scaling with skill power. Use the existing ATK and MATK stats directly in the authored formulas. Samurai Will uses +15/+10 percentage points at Lv 1 and +24/+19 at Lv 10, with the supplied +25/+20 caps. Its +20% damage taken applies before Devotion splits damage. Add its haste to Blade Rhythm and Battle Song under the 50% total skill-haste cap. Renovatio only scales healing. Its heal per ally is `maxHp × min(0.035, 0.025 × healPower) + 0.15 × MATK × healPower`.
- Continuous effects tick at `interval`, `2 × interval`, and so on through the last scheduled tick at or before expiry. Thunderstorm lasts `2000 + 200 × (level − 1)` ms from release and has four ticks at Lv 1 and seven at Lv 10. Cast Speed shortens its 1500 ms base cast only. Shuriken Overthrow lasts `3000 + 150 × (level − 1)` ms from landing and has six ticks at Lv 1 and eight at Lv 10. Its slow lasts 500 ms from last occupancy. Renovatio, Lead Hail, and Sword Spin tick 10, 12, and 20 times on a full duration, respectively.
- Give every activation one cast ID. Apply damage and eligible crit rolls per contact, but spend the cast’s on-hit and on-crit proc allowances at most once each across all targets and ticks. Counter Stance can register a given incoming cast once per defender. Carry the cast ID into projectiles, delayed hits, and the optional Sonic Slash bleed. Lead Hail registers zero shots for Quick Reload or Steady Aim. Dragoon’s Impale does not modify Dragon Dash. Effects for mini-bosses and bosses leave their attacks running and skip stun and knockback. Any stun ends into 2000 ms of stun immunity. Recasting a ground zone from the same caster refreshes it. Zones owned by different troops can overlap.
- Devotion targets the lowest current HP allies in range, excluding the Crusader. Link count is `min(4, 1 + floor(level / 3))`. Evaluate break conditions for every link before redirecting. Apply the ally’s own defenses and shields first, transfer half of the resulting damage to the Crusader, and skip the Crusader’s defenses, reductions, shields, and further redirects on that transfer. On integer hit totals, assign any odd point to the ally. Link breaks and transfers are visual events of their own.
- Grim’s Reaper samples current HP before draining it. Apply `min(ATK, currentHp × min(0.15, 0.06 + 0.01 × (level − 1)))` as a separate Forced Neutral, non-critical component once per damaging cast or basic attack, then drain 3% of current HP down to the 20% Max HP floor. Carry fractional amounts through the calculation so rounding preserves the worked example over repeated attacks. The normal hit keeps its element. The bonus and self-drain generate no extra combat procs.

### Sheet conventions

Use transparent RGBA cells, nearest-neighbor sampling, and 2:1 ground-plane footprints at the 64 × 32 reference tile size. Export effect-only PIXELFX strips or atlases with the pivot and per-frame durations in the manifest. The source names below refer to the adjacent PIXELFX library. Use the reference effect’s palette and shape as a starting point, then fit the specified cells and cues. Use zero-based local frame indices. Effect onset and impact follow fixed-step simulation events. A pre-impact sprite starts early enough for its stated impact frame to line up with that event. Arcs, spark positions, foliage, and casing scatter may use cosmetic seeded variation without consuming combat RNG.

### 1. Rogue · Sonic Slash

| Strip | Cell px | Frames and timing | Cue and draw layer |
| --- | --- | --- | --- |
| Dash afterimage | 64 × 64 | 5 × 30 ms | Above actors. Dark-teal streak from the Rogue’s original position, reappearing at 150 ms. Blink only if the cell behind the target is floor. |
| Cyan crescent atlas | 64 × 64 | 8 authored cells, played as nine 3-frame arcs at 40 ms/frame | Above actors at the victim’s torso. Use cells 0–2 for early arcs, 3–5 for stronger arcs, and 5–7 for the ninth. Mirror or rotate each arc to alternate ±35°. Start the first at 150 ms and space arc starts 110 ms apart. Each arc hits on its local frame 1, from 190 to 1070 ms. |
| Finisher | 64 × 64 | 4 × 40 ms | Above actors. White crescent, speed lines, and bright flash. Frame 1 aligns with slash 9 and its Bleed application. |

PIXELFX references `melee/dagger-flurry`, `melee/sword-slash`, `status/bleeding`.

### 2. Alchemist · Acid Juggling

| Strip | Cell px | Frames and timing | Cue and draw layer |
| --- | --- | --- | --- |
| Spinning flask | 32 × 32 | 4 × 55 ms per hop | Above actors, along a 220 ms parabola. Use a 24 px peak above the traveling ground projection. A thin green dotted trail uses the same hop path. |
| Splash and hiss | 64 × 48 | 6 × 60 ms | Above actors, bottom-center at impact. Damage and Corrode resolve on frame 1. Start frame 0 60 ms before scheduled contact. First contact is at 220 ms, then every 220 ms while a next target exists. |
| Acid stain | 64 × 32 | 3-frame loop at 120 ms for 1 s | Below actors at the struck cell. Start on splash frame 1. |

PIXELFX references `nature/acid-splash`, `nature/toxic-puddle`, `impacts/ricochet`.

### 3. Brawler · Final Fist

| Strip | Cell px | Frames and timing | Cue and draw layer |
| --- | --- | --- | --- |
| Growing shadow | 64 × 32 | 6 × 100 ms | Below actors at the victim’s feet. Start immediately and scale from 0.3 to 1.0 by 600 ms. |
| Spirit fist | 128 × 128 | 6 × 100 ms | Above actors. Start at 200 ms. Frames 0–1 fade in two tiles above the victim, 2–3 drop with motion lines, frame 4 hits at 600 ms, frame 5 breaks apart. |
| Ground slam | 128 × 128 | 6 × 100 ms | Below actors. Start on fist frame 4 with white ground flash, shockwave, radial cracks, and dust. The same event applies stun and knockback to regular enemies. |

PIXELFX references `melee/hammer-smash`, `impacts/ground-slam`, `impacts/blunt-hit`.

### 4. Merchant · Power Swing

| Strip | Cell px | Frames and timing | Cue and draw layer |
| --- | --- | --- | --- |
| Greataxe spin | 192 × 128 | 6 × 60 ms | Above actors, pivot at Merchant’s feet. The spin completes by 300 ms with 100%, 60%, and 30% axe silhouettes. Damage and eligible stun land on frame 3 at 180 ms. Final frame holds the release tail. |
| Gold crack and coin glints | 192 × 128 | 6 × 60 ms, synchronized to axe | Below actors. Ground line peaks on frame 3 and follows the 1.25-tile radius. |
| Stun stars | 32 × 24 | 4 × 100 ms, loop for applied stun | Above the target’s head. Start at the landed stun event. |

PIXELFX references `melee/spin-slash`, `melee/heavy-cleave`, `status/stunned`. The swing applies no mark.

### 5. Wizard · Thunderstorm

| Strip | Cell px | Frames and timing | Cue and draw layer |
| --- | --- | --- | --- |
| Clouds | 208 × 112 | 4 × 120 ms, loop | Above actors over the locked field center. Start on cast release. |
| Ground runes | 208 × 112 | 4 × 120 ms, loop | Below actors. Trace the exact 3 × 3 cell boundary. |
| Lightning bolt | 32 × 96 | 5 × 40 ms | Above actors, bottom-center at a highlighted cell. Each tick deals damage and rolls Shock on frame 1. Draw 2–3 cosmetic bolts per tick and also show a spark on each damaged victim. |
| Spark and scorch | 48 × 32 | 4 × 50 ms | Below actors, aligned with bolt frame 1. |
| Dissipating clouds | 208 × 112 | 5 × 60 ms | Above actors after the final field tick. |

PIXELFX references `lightning/storm-cloud`, `lightning/lightning-strike`, `lightning/zap-hit`.

### 6. Ninja · Shuriken Overthrow

| Strip | Cell px | Frames and timing | Cue and draw layer |
| --- | --- | --- | --- |
| Steel shuriken | 96 × 96 | 8 × 40 ms, loop | Above actors. Fly for 250 ms from the hand socket, scale from 0.4 to 1.0, and hold the projected center until expiry. Return and fade over 250 ms. |
| Blade shadow | 96 × 48 | 4 × 80 ms, loop | Below actors, directly beneath the blade projection. |
| Grinding sparks | 48 × 48 | 4 × 50 ms per damaged target | Above actors. Frame 0 starts on every 500 ms damage tick. Chill begins on field occupancy and refreshes while inside. |

PIXELFX references `projectiles/energy-disc`, `impacts/hit-spark`, `status/slowed`.

### 7. Priest · Renovatio

| Strip | Cell px | Frames and timing | Cue and draw layer |
| --- | --- | --- | --- |
| Tree growth / sway / wither | 128 × 160 | Growth 6 × 100 ms, sway 4 × 150 ms loop, wither 4 × 100 ms | Pivot at the base and sort by ground Y like a prop, so actors can pass in front of or behind it. Grow from activation, wither at field expiry. |
| Ground halo | 224 × 120 | 4 × 150 ms, loop | Below actors. Mark the 2.25-tile radius from activation. |
| Healing mote / undead flare | 32 × 48 each | 4 × 75 ms for each variant | Above actors. Frame 0 starts on each 1 s resolution. Show green +N over each healed ally and a white-gold impact on undead. |

PIXELFX references `nature/healing-bloom`, `weather/falling-leaves`, `holy/heal`, `holy/smite`. The field timer runs independently of Mend and Sanctuary.

### 8. Samurai · Samurai Will

| Strip | Cell px | Frames and timing | Cue and draw layer |
| --- | --- | --- | --- |
| Crimson activation | 96 × 96 | 6 × 60 ms | Below actors at the feet. Apply the buff and drawback on frame 0. |
| Eyes and katana glint | 64 × 64 | 6 × 60 ms, synchronized with activation | Above actors. Eyes flash on frame 1 and the katana sheen runs on frames 2–4. |
| Aura loop | 96 × 96 | 4 × 120 ms | Below actors, behind the Samurai through the 8 s buff. Apply a faint red 1 px body outline. |
| Cracked-shield indicator | 24 × 24 | 1 frame held for the buff | Above actors in the skill-icon tray. |

PIXELFX references `status/rage`, `status/haste`, `fire/spirit-flame`.

### 9. Crusader · Devotion

| Strip | Cell px | Frames and timing | Cue and draw layer |
| --- | --- | --- | --- |
| Chain | 32 × 16 repeating segment | 3 × 90 ms, loop | Below actors. Repeat the segment between caster chest and linked ally, keeping endpoint alignment when either moves. Create links on frame 0. |
| Holy shield sigil | 24 × 24 | 4 × 100 ms, loop | Above the linked ally’s head. Enter and exit with the link. |
| Transfer pulse | 24 × 24 | 3 × 50 ms | Below actors on the chain. Start frame 0 at damage transfer and move from ally to Crusader over 150 ms. |
| Chain break | 48 × 48 | 5 × 50 ms | Below actors near the link midpoint. Start on the break event. |

PIXELFX references `lightning/chain-lightning`, `holy/divine-shield`, `impacts/hit-spark`.

### 10. Dragoon · Dragon Dash

| Strip | Cell px | Frames and timing | Cue and draw layer |
| --- | --- | --- | --- |
| Dragon wrap | 128 × 96 | 6 frames at 40, 40, 40, 40, 40, and 50 ms | Above actors, attached to the moving Dragoon. Drive the swept hit area from simulated movement. Each victim is hit once at first contact and only on the unblocked part of the path. |
| Fire streak | 128 × 64 segment | 6 frames with the same 250 ms timing | Below actors along the traversed 3 × 1 line. Clip past the wall or last traversable floor cell. |
| Fire impact | 48 × 48 | 4 × 50 ms | Above actors at the victim. Frame 0 starts on its actual contact step and carries its sideways knockback cue if eligible. |
| Dust and landing embers | 64 × 32 | 4 × 50 ms | Below actors. Start on knockback endpoints and when the Dragoon stops. |

PIXELFX references `fire/fire-breath`, `melee/thrust`, `impacts/heavy-landing`.

### 11. Reaper · Grim’s Reaper

| Strip | Cell px | Frames and timing | Cue and draw layer |
| --- | --- | --- | --- |
| Blood mist | 96 × 96 | 6 × 60 ms | Above actors, from chest to the scythe. Apply the buff on frame 0 and raise the ghost scythe behind the body. |
| Foot smoke | 96 × 48 | 4 × 120 ms, loop | Below actors. Dim the blade glow by current HP share and tint the smoke grey at the drain floor. |
| Windup ribbon | 64 × 64 | 5 × 40 ms | Above actors over the last 200 ms before a triggering attack’s impact. Anchor to chest and equipped blade socket. |
| Slash and self-drain pop | 64 × 64 slash, 24 × 32 drip | 4 × 50 ms per strip | Above actors. Start frame 0 at the triggering hit. Draw the muted red −N and drip over the Reaper only when HP is actually drained. |

PIXELFX references `shadow/life-steal`, `shadow/soul-drain`, `melee/scythe-reap`.

### 12. Gunner · Lead Hail

| Strip | Cell px | Frames and timing | Cue and draw layer |
| --- | --- | --- | --- |
| Muzzle and casing | 32 × 32 flash, 24 × 24 casing | Flash 2 × 60 ms loop, casing 4 × 50 ms | Above actors at the muzzle socket. Use 1 px recoil per flash. Flash and casing timing are cosmetic. |
| Cone tint | 384 × 192 | 4 × 120 ms, loop | Below actors, facing locked at channel start. Clip to 7 tiles long, 3.5 tiles wide, with a 0.45 directional dot threshold. Apply both the width limit and the threshold. |
| Tracers and dirt impact | 64 × 24 tracer segment, 48 × 32 impact | Tracer 2 × 60 ms, impact 4 × 50 ms | Tracers draw above actors and dirt sparks below. Impact frame 0 marks each 250 ms damage tick. Cancel future ticks on stun and finish with 4 × 60 ms of muzzle smoke above actors. |

PIXELFX references `projectiles/muzzle-smg`, `projectiles/bullet-tracer`, `impacts/bullet-impact`.

### 13. Warden · Sword Spin

| Strip | Cell px | Frames and timing | Cue and draw layer |
| --- | --- | --- | --- |
| Copper sword | 24 × 16 | 8 orientation frames sampled every 100 ms | Reuse the Warden’s sword silhouette. Draw four equally phase-spaced blades, with one revolution every 800 ms. Each blade sorts by its own ground Y. |
| Amber trail | 96 × 48 segment | 8 × 100 ms, loop | Below actors on the orbit path, fading behind each blade. |
| Cut sparks | 32 × 32 | 4 × 50 ms | Above actors at each victim. Frame 0 starts on each 500 ms damage tick. |
| End fade | Same sword and trail cells | 5 × 60 ms | Slow and fade the blades over 300 ms after the final tick, retaining ground-Y sorting. |

PIXELFX references `melee/spin-slash`, `impacts/hit-spark`. The damage circle follows the Warden’s simulated position.

## Rogue and Bard kits

These are modular art kits and combat specifications for the next roster integration. Each kit has weaponless bodies, cuff bodies, a neutral hand-and-weapon PNG, prealigned equipment sheets, and independent effect sheets. The [Rogue manifest](assets/characters/rogue/modular/animation-and-equipment.json) and [Bard manifest](assets/characters/bard/modular/animation-and-equipment.json) carry the action and weapon data.

The source atlases and wrist coordinates live in each character's `source/` folder. Run `python -B tools/build_rogue_bard_assets.py rogue` to refresh the Rogue kit, or omit the character argument to refresh both kits. The Rogue retains the burgundy-hood design from `assets/characters/rogue/source/combat.png`. Dagger Slash, Backstab, and Twin Strike each have their own attack source atlas.

Both use 48 × 48 cells, rows SE, SW, NW, NE, and anchor (24, 45). Use the body sheet when unequipped. Equip by drawing the matching `hand-gear` cell over the cuff cell. The Bard's walnut lute overlay includes the moving strum hand and the manifest records the transformed soundboard origin per cast frame. The Rogue also has independent `hand-main-dagger` and `hand-off-dagger` sheets. Layer off-hand first. For swapped gear, use each slot's cuff pivot, frame rotation, flip, and `behindBody` setting. The death clips hold their final pose and the equipment overlays become transparent after the stagger.

### Rogue

- Role `melee`. Shared AGI and LUK drive speed and critical hits. Start with 16% base crit chance, a 1.25-tile reach, 1.9 tiles/s movement, and 320 ms recovery after Dagger Slash.
- **Dagger Slash** uses both blades in the motion. The main dagger applies one melee hit at frame index 2, and the off-hand moves through guard and follow-through. Approach the nearest enemy to get into range.
- **Backstab** selects the lowest-HP enemy in reach (or nearest eligible target when blinking into range, breaking ties by distance), blinks/dashes to the open cell directly behind the target, and faces back toward them before striking. If the cell behind the target is blocked or out of bounds, strike from the current position (or nearest adjacent open cell). The main hand drives a straight thrust at frame 2 and retracts along the same path while the off-hand guards. It deals 1.5× damage. On a crit, add 25 percentage points to the crit multiplier.
- **Twin Strike** uses one seven-frame clip. Resolve the low main-hand thrust at frame 2 and the higher off-hand thrust at frame 4. Frame 3 is a 75 ms recoil with both blades drawn back. Roll crit separately for each hit. The proposed first balance value is 0.75× attack damage per strike.
- **Evasion** triggers after the Rogue lands a crit. It reduces incoming damage by 20% for 2 seconds. Further crits refresh the timer. Play the Evasion overlay when it activates.

### Bard

- Role `mage`. INT scales pulse damage through MATK and DEX shortens the cast windup. Keep a 3.0-tile attack reach and 600 ms recovery. Approach from beyond range and hold position once in range.
- Clips in [the Bard manifest](assets/characters/bard/modular/animation-and-equipment.json): `idle` (1 frame, hold), `walk` (4 frames, loop), `death` (5 frames, hold-last), `attack` (5 frames, 450 ms total, `releaseIndex: 2`), `battle-song` (6 frames, 570 ms total, `releaseIndex: 2`), and `discord` (5 frames, 420 ms total, `releaseIndex: 2`). All six clips have `bard-body`, `bard-cuff`, and `bard-hand-gear` 4-dir sheets plus `bard-lute-with-grip.png`.
- **Sound Wave** (basic) releases a separate `sound-wave` projectile (30 × 20, 4 frames @ 60 ms, loop) at frame index 2 from `spellOrigin`. The pulse resolves a single hit on contact for `round(2 + 0.5 × MATK)`.
- **Battle Song** (active) uses the `battle-song` clip and applies +20 percentage points of Attack Speed and Cast Speed to the living party at frame 2 for 5 seconds. Refresh the timer on reapplication. Play the `battle-song` target-overlay (80 × 46, 6 frames @ 75 ms, once) on each affected ally.
- **Discord** (active) uses the `discord` clip and releases a separate `discord` projectile (30 × 20, 4 frames @ 60 ms, loop) at frame 2. On contact it deals `round(2 + 0.55 × MATK)` and reduces the affected enemy's outgoing damage by 15% for 4 seconds. Play the `discord-debuff` target-overlay (44 × 26, 5 frames @ 70 ms, once) on the enemy after contact.
- **Inspiring Aura** (passive) grants 4 shield HP to each living ally at the start of each wave while the Bard is alive. Play the `inspiring-aura` target-overlay (42 × 26, 5 frames @ 85 ms, once) on each shielded ally. The shield amount is a provisional balance value.
- 24 × 24 skill icons live in [assets/ui/skills/bard/](assets/ui/skills/bard/) (`sound-wave.png`, `battle-song.png`, `discord.png`, `inspiring-aura.png`), generated by [build_bard_skill_icons.py](tools/build_bard_skill_icons.py).

Use simulation time for the skill effects and advance each cue once per activation. The Rogue's crit tuning, Twin Strike split, Evasion reduction, Bard pulse coefficients, and aura shield are first-pass defaults. The [Rogue effect manifest](assets/characters/rogue/modular/skills/skill-effects.json) and [Bard effect manifest](assets/characters/bard/modular/skills/skill-effects.json) define individual frame sizes, origins and playback.

## Merchant kit

The Merchant is a melee character. The art kit uses 64 × 64 transparent cells to fit the overhead greataxe at the existing character scale. Row order is SE, SW, NW, NE and the ground anchor is (32, 54). The [Merchant manifest](assets/characters/merchant/modular/animation-and-equipment.json) records the body and equipment filenames, both hand anchors, axe rotation, blade-tip socket, and Appraise release socket. Regenerate the kit from the painted source atlases with `python -B tools/build_merchant_assets.py`.

Use the weaponless sheet when the axe is hidden. Equip by drawing the matched `merchant-hand-axe` cell over the cuff cell. The neutral asset is available as an axe alone and as an axe with both hands. For a replacement axe, place its lead pivot on the lead hand, point the shaft through the lower hand, then apply the frame's flip and angle. The Appraise clip uses one hand to steady the axe during frames 1–3. It layers the appraisal tag separately. The last frame of every combat clip matches equipped idle.

The `death` clip has seven poses. Play frames 0–5 for 100 ms each, then hold frame 6 until the body is removed. The axe drops on frame 2 of the equipped animation. From that frame on, draw the baked equipment cell or use its `dropAnchor` and angle. Hand grips are null once the axe leaves the hands.

| Action | Cue and effects |
| --- | --- |
| **Two-Handed Axe Swing** | Coil the body, lift the axe overhead, and drive both hands into a diagonal cut at frame 2. Emit the slate-white arc at the blade-tip socket, mirrored for the left-facing rows. |
| **Appraise Weakness** | At frame 2, emit the hand glint and place the crack reticle on the highest-HP living enemy. Play the cast pop, loop the mark for 5 seconds, and emit a separate gold spark on each hit while the mark is active. |
| **Coin Burst** | Reuse the swing body and gear cells. The aligned gold head layer charges on frames 0–1 and fades after impact. Frame 2 sends a ground shockwave and nine falling coins over 350 ms. Freeze the target animation for 1 second and play the separate three-coin halo above its head. |
| **Greed is Good** | Keep the supplied passive icon lit. On a bonus-item, crystal, or Grave Mark drop in a dungeon or Emberstead Fields, play the separate coin-and-sparkle pop above the Merchant. |

The three combat clips are seven frames at 100 ms each. Frame 2 is the zero-based hit or release cue, 200 ms after clip start. The [Merchant effects manifest](assets/characters/merchant/modular/skills/skill-effects.json) provides native frame sizes, playback times, and attachment points. This is an art kit and integration spec. Combat triggers, bonus damage, stun and loot are resolved by the game simulation when the Merchant is wired in.

## Ninja, Brawler, Crusader, and Gunner kits

All four kits are wired into `src/sim/class/{ninja,brawler,crusader,gunner}.ts`, `src/sim/encounter.ts`, `src/sim/skills.ts`, `src/sim/combatSkills.ts`, `src/sim/shop.ts`, and `src/game/`, with 24 × 24 UI skill icons in `assets/ui/skills/{ninja,brawler,crusader,gunner}/` generated by [build_new_hero_skill_icons.py](tools/build_new_hero_skill_icons.py).

- **Ninja** (`ranged`, `48 × 48` cells, ground `(24, 45)`): Basic **Shuriken Throw** (`range: 3.4`); **Shuriken Fan** fires 3 shurikens at nearby enemies (`0.8×`, per-projectile crit); **Shadow Star** targets the lowest-HP enemy (`1.6×` + `3 s` bleed); **Smoke Veil** retreats `1` tile opposite facing when an enemy closes within `1.35` tiles.
- **Brawler** (`melee`, `48 × 48` cells, ground `(24, 45)`): Basic **Jab Cross** lands 2 hits (`0.55×` each); **Flurry of Blows** lands 3 hits (`0.65×` each); **Spinning Kick** cleaves `1.6` tiles (`1.2×`) and interrupts active enemy attacks; **Counter Stance** counters the attacker (`1.1×`) every 3rd melee hit taken.
- **Crusader** (`melee`, `64 × 56` cells, ground `(32, 49)`): Basic **Mace Strike**; **Enrage Call** taunts enemies within `2.75` tiles for `3.75 s` and grants `25%` damage reduction; **Judgement Smite** deals `1.5×` damage (`1.25×` bonus vs `skeleton` and `zombie`); **Bastion of Faith** grants a `20%` max-HP shield below `40%` HP.
- **Gunner** (`ranged`, `64 × 56` cells, ground `(32, 49)`): Basic **Carbine Shot** (`range: 3.8`); **Buckshot Blast** hits up to 3 enemies within `2.6` tiles (`1.15×`) with `0.35`-tile knockback; **Armor-Piercing Round** targets `mvp > mini-boss > highest max HP` (`1.75×`, ignores guard/shields); **Quick Reload** reduces active cooldowns by `1500 ms` every 4th basic shot.

## Reaper kit

The **Reaper** (`melee`, `88 × 88` cells, ground `(44, 66)`, reach `1.5` tiles) is wired into `src/sim/class/reaper.ts`, `src/sim/encounter.ts`, `src/sim/skills.ts`, `src/sim/combatSkills.ts`, `src/sim/shop.ts`, and `src/game/`, with 24 × 24 UI skill icons in `assets/ui/skills/reaper/` generated by [build_reaper_skill_icons.py](tools/build_reaper_skill_icons.py).

- **Scythe Sweep** (Basic): Sweeps the Crescent War-Scythe across foes within `1.5` tiles (`impactIndex: 3`).
- **Blood Harvest** (Active, `7.5 s` CD, `14 MP`): Cleaves all enemies within `reach + 0.3` tiles when 2+ enemies are in reach (`1.25×` ATK) and heals the Reaper for `30%` of total damage dealt.
- **Executioner's Mark** (Active, `7.0 s` CD, `12 MP`): Strikes a single target for `1.35×` ATK, or `1.9×` ATK when the target is below `50%` HP.
- **Grim Momentum** (Passive): Critical hits refund `1500 ms` from active skill cooldowns and emit `'grim-momentum'`.

The six named scythes under `assets/characters/reaper/weapons/` use the same two-handed pose and cuff sheets as the Crescent War-Scythe. Rebuild their equipped overlays, item icons and VFX with `python -B tools/build_reaper_weapons.py`. Frostveil Pale Reaper plays one frost crescent at the Blood Harvest cue even when the attack hits multiple enemies. Crimson Eclipse Greatscythe overrides the effect at the Crimson Eclipse cue.

## Ninja kit

The Ninja is a female ranged character. The art kit uses transparent 48 × 48 cells, with SE, SW, NW, NE rows and a ground anchor at (24, 45). Use the standalone body sheet for the weaponless pose. For an equipped pose, draw the matching cuff and hand-and-shuriken cells at the same coordinates. The separate hand-and-shuriken PNG and per-frame grip data support alternate equipment art.

| Clip | Frames | Animation cue |
| --- | ---: | --- |
| Idle | 4 | Loop a subtle breath in the low ready stance. |
| Walk | 6 | Loop the agile stride. |
| Attack | 8 | Release one projectile on frame 3 from that direction's `projectileOrigin`. The grip overlay returns on frame 7. |
| Smoke Veil | 7 | Start the departure puff on frame 1, hide the actor on frame 2, move one tile opposite facing on frame 3, and reveal the actor with an arrival puff on frame 4. |
| Death | 7 | Play the collapse once and hold the final prone pose. |

Frame indices are zero-based. The [Ninja manifest](assets/characters/ninja/modular/animation-and-equipment.json) records timings, grip offsets, projectile spin, impact sparks and smoke. The smoke effect deals no damage. Smoke Veil activation, retreat cell eligibility, and projectile damage belong to the future gameplay integration. Regenerate the sheets from the source atlases with `python -B tools/build_ninja_assets.py`.

Both active skills use the Ninja's eight-frame throw. Spawn their projectiles from the facing's `projectileOrigin` on frame 3.

| Skill | Intended combat behavior | Effects |
| --- | --- | --- |
| Shuriken Fan | Throw three shurikens in a spread across nearby enemies. Roll crit independently for each projectile. | Play the cyan release flash at the throw socket, angled toward the spread, and one steel hit spark at each projectile contact. |
| Shadow Star | Throw one infused shuriken at the enemy with the lowest current HP. At impact deal 1.6× damage and apply a three-second bleed. | Spin the larger violet projectile in flight. Play the violet impact burst once, then loop the crimson bleed particles on the target until the bleed expires. |

The manifest records the skill rules and FX timing. Targeting, damage, crits, and bleed ticks still need live combat integration. Bleed tick rate and damage are pending balance.

## Brawler kit

The Brawler is a male melee troop with a move speed of 1.8 tiles/s. Transparent 48 × 48 body cells use SE, SW, NW, NE row order and a ground anchor at (24, 45). Pale hand-wraps are baked into the body poses. Draw the matching bracer cell over the body to equip the iron studs. The standalone hand-and-bracer PNG supplies a modular hand reference with a wrist pivot.

| Clip | Frames | Cues and planned combat behavior |
| --- | ---: | --- |
| Idle | 4 | Loop a small bounce from a tight boxing guard. |
| Walk | 6 | Loop the forward stride with the fists raised. |
| One-Two Jab | 6 | Contact on frames 1 and 3 within 1.25 tiles. Recovery is 340 ms after the clip. |
| Flurry of Blows | 8 | Three contacts on frames 1, 3, and 5 against the current target. |
| Spinning Kick | 7 | Hit enemies within 1.6 tiles on frame 3 and briefly stagger or interrupt them. Place the dust arc on the Brawler's ground anchor. |
| Counter Stance | 4 | Every third melee hit taken triggers one counter against the attacker who landed that hit. Counter contact is on frame 1. |
| Death | 7 | Play the collapse once and hold the final prone frame. |

Frame indices are zero-based. Use each facing's impact sockets for the punch and counter streaks. The [Brawler manifest](assets/characters/brawler/modular/animation-and-equipment.json) records per-frame durations, wrist anchors, and effect filenames. These are art and timing cues for future live combat integration. Regenerate the kit with `python -B tools/build_brawler_assets.py`.

Run `python -B tools/build_brawler_weapons.py` to rebuild the Cestus, Ember-Forged Gauntlets, and Titan overlays and icons in addition to their weapon-specific effects. Blood Bracers replaces the two Jab Cross impacts with separate front and rear sheets, mirrored for SW and NW. Titan's Charging Wave override packs all four directions and their origins into one sheet.

## Gunner kit

The Gunner is a female ranged troop. Transparent 64 × 56 cells keep the carbine and its recoil inside the sheet while preserving the Wizard's character scale. Row order is SE, SW, NW, NE, with a ground anchor at (32, 49). Equip the carbine by drawing the matching hand-and-carbine cell over the weaponless body. Both hands are aligned to the carbine in the firing poses. The trigger hand comes off the grip during Quick Reload, while the other hand supports the carbine. The standalone carbine includes reference grip, muzzle, and lock sockets.

| Clip | Frames | Cues and planned combat behavior |
| --- | ---: | --- |
| Idle | 4 | Loop a subtle marksman crouch. |
| Walk | 6 | Loop with the carbine cradled. |
| Flintlock Shot | 7 | Release on frame 3. Range is 4.0 tiles, speed is 10 tiles/s, and recovery is 600 ms. |
| Buckshot Blast | 7 | Release the cone on frame 3. Hit up to three nearby enemies in a short-to-mid cone and knock them back slightly. |
| Armor-Piercing Round | 7 | Release on frame 3 after a longer aim. Prioritize MVPs, then mini-bosses, then other enemies, with highest max HP first within each tier. Deal 1.75× damage and bypass defense and guard. |
| Quick Reload | 6 | Every fourth basic shot reduces all active skill cooldowns by 1.5 s and cues a reload after the shot. Play the lock glint on reload frame 3. |
| Death | 7 | Play the weaponless collapse and hold the final prone pose. |

Indices are zero-based. Read the per-frame muzzle and lock sockets from the [Gunner manifest](assets/characters/gunner/modular/animation-and-equipment.json). Start muzzle flash, gunsmoke, and the appropriate round or cone at the release socket. The target impact is separate from the muzzle effects. Cone dimensions and knockback distance are pending balance. Combat rules are documented for future integration. Regenerate with `python -B tools/build_gunner_assets.py`.

The Steppe Repeater and Sovereign Siege Musket use the existing Gunner sockets across all four facings. Run `python -B tools/build_gunner_weapons.py` to rebuild their named overlays and icons and the six special effect strips. Brassfire Carbine replaces the muzzle flash, cone, and smoke specifically for Buckshot Blast. Sovereign Siege Musket supplies the Armor-Piercing Round flash, in-flight tracer, and impact.

## Crusader kit

The Crusader is a male VIT/STR melee frontliner. He advances at 1.4 tiles/s toward the frontmost enemy to hold the approach to his allies. The transparent 64 × 56 cells face SE, SW, NW, NE and use a ground anchor at (32, 49). Composite the weaponless body, mace overlay, and kite shield overlay in that order. Each overlay includes the matching grip and any occlusion needed for the pose. Loose equipment PNGs and per-frame wrist pivots support future loadouts.

| Clip | Frames | Cues and planned combat behavior |
| --- | ---: | --- |
| Idle / walk | 4 / 6 | Loop the guarded stance or armored march. |
| Righteous Strike | 8 | Contact on frame 3 at up to 1.35 tiles. Recovery is 500 ms. |
| Enrage Call | 7 | Release on frame 4. Use when at least two enemies are within the radius or when an enemy targets a non-tank ally. The pulse taunts enemies within 2.75 tiles for 3.75 s and gives the Crusader 25% damage reduction for that duration. Cooldown is 8 s. |
| Judgement Smite | 8 | Contact on frame 3 after a longer overhead windup. Deal 1.5× damage, multiplied by 1.25 against Skeletons and Zombies. Cooldown is 6 s. |
| Bastion of Faith | 6 | Below 40% HP, brace and create a temporary shield worth 20% of max HP. The ward forms from frame 2. Cooldown is 10 s. |
| Death | 7 | Play the collapse once and hold the final prone frame. |

Frame indices are zero-based. Read grip, mace-head, and effect sockets from the [Crusader manifest](assets/characters/crusader/modular/animation-and-equipment.json). Center the taunt ring on the Crusader's ground anchor and scale it to the logical 2.75-tile radius. Show the anger icon on each affected enemy for its taunt duration. Loop the Bastion ward while the shield remains active. Bastion shield duration is pending balance. Combat rules are recorded for future integration. Regenerate the art with `python -B tools/build_crusader_assets.py`.

## Desert monster kits

The three desert monsters use transparent 48 × 48 cells, SE/SW/NW/NE rows, and the standard (24, 45) ground anchor. Each has a four-frame idle, six-frame movement loop, and six-frame death sequence that holds its final pose. All strike or release cues use zero-based frame 3. The manifests include the frame timings and effect placement.

| Monster | Attack and combat role | Common / uncommon drops |
| --- | --- | --- |
| [Dune Stalker](assets/monsters/dune-stalker/dune-stalker-animation.json) | Six-frame pounce and bite. Separate claw arc and collapse dust. Fast melee skirmisher that threatens the backline. | Coarse Savanna Pelt / Jackal Fang |
| [Sunscale Scorpion](assets/monsters/sunscale-scorpion/sunscale-scorpion-animation.json) | Seven-frame tail strike and pincer snap with a separate venom flash. Its heavy strike should qualify for Lantern Guard and Sanctuary reactions. | Cracked Chitin Plate / Venomous Stinger |
| [Dustwisp](assets/monsters/dustwisp/dustwisp-animation.json) | Six-frame cast. Frame 3 releases a separate sand bolt at the facing's `releaseOrigins` socket. Apply damage on projectile contact and play the separate impact puff. | Sun-Baked Sand Core / Mirage Shard |

Dustwisp's hover, floor shadow, and movement dust ring are baked into the body frames. Enemy stats, drop rates, spawn placements, and combat integration are pending. Regenerate all three kits with `python -B tools/build_desert_monsters.py`.

## Kharok kit

Kharok, the Sunscarred Colossus, is a field boss with `isBoss: true`. His body sheets use 96 × 96 transparent cells, SE/SW/NW/NE rows, and a ground anchor at (48, 90). The kit includes four idle frames, six walk frames, seven frames each for melee and Solar Rupture, and seven death frames with the settled rubble pose held. The [Kharok manifest](assets/monsters/kharok/kharok-animation.json) lists exact timings, footfall and melee effect anchors, and the three drops in uncommon, rare, and epic order.

Solar Rupture has opening priority over the basic slam, then repeats whenever its cooldown is ready. Lock a 3 × 3 logical tile footprint around the largest party cluster, using the primary target as fallback. Start the 500 ms telegraph when the cast begins. Hold cast pose 0 for an extra 130 ms before starting the supplied 370 ms clip windup. Detonate on zero-based cast frame 3. Deal heavy damage once to each party member inside the locked footprint at that moment.

| Effect | Cell | Placement |
| --- | --- | --- |
| Solar Rupture telegraph | 192 × 96, four frames | Center the diamond on the marked ground cell at (96, 48). |
| Solar Rupture eruption | 192 × 128, five frames | Keep the same world position using anchor (96, 80). The extra 32 px is above the ground plane. |
| Slam shockwave and footfall dust | Separate sheets | Use the per-facing sockets in the attack and walk clips. |

Scale the FX from their 64 × 32 source tile projection to the runtime projection. The Solar effects-only preview shows the two phases without the boss. Cooldown length, damage, drop rates, and live encounter integration are pending. Regenerate the kit with `python -B tools/build_kharok_assets.py`.

## Frost monster kits

The frost creatures use transparent cells and SE/SW/NW/NE row order. Rimefang Wolf uses 72 × 72 cells, a (36, 68) ground anchor, and a 1.5 × 1.5 tile terrain footprint. Frostback Brute uses 96 × 96 cells, a (48, 90) anchor, and a 2 × 2 tile terrain footprint. Cryowisp uses 48 × 48 cells and a (24, 45) anchor. Each has a four-frame idle, six-frame movement, and six-frame death sequence that holds the last pose. Attack or release uses zero-based frame 3. Timings and FX sockets are in the animation manifests.

| Monster | Combat role and effects | Common / uncommon drops |
| --- | --- | --- |
| [Rimefang Wolf](assets/monsters/rimefang-wolf/rimefang-wolf-animation.json) | Fast backline skirmisher. Cold breath appears in idle and windup, with snow flecks on footfalls, an icy bite arc, and a collapse puff. | Frosted Wolf Pelt / Rimefang |
| [Frostback Brute](assets/monsters/frostback-brute/frostback-brute-animation.json) | Slow armored bruiser. Its seven-frame claw smash uses its own frost arc and should qualify for Lantern Guard and Sanctuary reactions. Ice shatters during collapse. | Glacial Ice Shard / Frozen Hide |
| [Cryowisp](assets/monsters/cryowisp/cryowisp-animation.json) | Ranged caster. Play the release flash and spawn the separate ice-lance sprite from the core socket on frame 3. Resolve damage on projectile contact and play the impact effect once. | Chilled Essence / Permafrost Crystal |

Cryowisp's hover shadow and movement sparkles are included in the body sheets. Combat stats, drop rates, and live encounter integration are pending. Regenerate with `python -B tools/build_frost_monsters.py`.

## Skarr kit

Skarr, the Glacial Monarch, is a frost field boss with `isBoss: true`. The frozen great-maul is drawn into his 144 × 144 body frames, resampled directly from the painted source. Rows are SE, SW, NW, NE, and the ground anchor is (72, 135). The four idle frames pulse the cyan runes, the six walk frames have separate snow footfalls, and the two seven-frame strike clips use frame 3 for contact. His seven-frame death holds the settled rubble pose.

Glacial Shatter opens combat before any basic attack and repeats when its cooldown is ready. Lock a 4 × 4 tile block at telegraph start, using the largest party cluster or the primary target as fallback. Center both effects on the intersection of the four middle tiles. The 500 ms warning includes a 130 ms anticipation hold before the supplied 370 ms windup. Apply heavy AoE damage to each party member in the locked area on zero-based cast frame 3.

| Effect | Frame size | Ground anchor |
| --- | --- | --- |
| Glacial Shatter telegraph, four frames | 256 × 128 | (128, 64) |
| Glacial Shatter ice-spire eruption, five frames | 256 × 176 | (128, 112), aligned to the same world position |

The FX footprint uses 64 × 32 source tiles. Scale it to the runtime projection. The [Skarr manifest](assets/monsters/skarr/skarr-animation.json) includes the exact timings, feet and slam sockets, and drop rarities for Runed Permafrost Plate, Glacial Heart, and Monarch's Frost Crown. Cooldown length, damage, drop rates, and live encounter integration are pending. Rebuild the body sheets, previews, and kit ZIP from the installed PixelFX sheets with `python -B tools/build_skarr_assets.py`.

## Swamp monster kits

The swamp creatures use transparent 64 × 64 cells resampled from the original artwork, SE/SW/NW/NE rows, and a ground anchor at (32, 60). Each kit includes four idle frames, six movement frames, and six death frames that hold the last pose. Use zero-based frame 3 for attack contact or projectile release.

| Monster | Combat role and effects | Common / uncommon drops |
| --- | --- | --- |
| [Sporeling Dasher](assets/monsters/sporeling-dasher/sporeling-dasher-animation.json) | Fast melee skirmisher that pressures casters. Its six-frame headbutt and swipe releases violet spores. The movement uses mud kicks, and the death settles on a fallen cap. | Spotted Cap / Mycelium Tendril |
| [Blightcap Brute](assets/monsters/blightcap-brute/blightcap-brute-animation.json) | Sturdy bruiser. Its seven-frame double-arm slam emits teal spores and should qualify for Lantern Guard and Sanctuary reactions. | Hardened Shelf Fungus / Bog Slime Gland |
| [Gloomspore Puffball](assets/monsters/gloomspore-puffball/gloomspore-puffball-animation.json) | Ranged caster with a six-frame attack. Spawn the separate spore bolt at the facing's release socket and apply damage on projectile contact. Play the impact effect on contact. | Glowing Spore Sac / Fen Mycelium Dust |

The Puffball's shadow, hover offset, and drifting trail are baked into the body cells. The manifests list exact frame timings, effects, sockets, and drops. Combat stats, drop rates, and live encounter integration are pending. Regenerate with `python -B tools/build_swamp_monsters.py`.

## Mycelion kit

Mycelion, the Bog Sovereign, is a swamp field boss with `isBoss: true`. The transparent 144 × 144 body frames use the same pixel scale as the 64 × 64 swamp monsters, SE/SW/NW/NE row order, and a ground anchor at (72, 135). The art has four idle poses, six walks, separate seven-frame melee and cast clips, and seven death frames with the fallen canopy held. The [animation manifest](assets/monsters/mycelion/mycelion-animation.json) records exact timings, footfalls, slam and canopy-spore sockets, and drop rarities.

Sporefall Bloom opens combat before any basic attack and repeats when its cooldown is ready. Lock the 3 × 3 logical footprint when the warning starts, using the largest party cluster or the primary target as fallback. Start the telegraph at cast start. Hold the first pose for 130 ms before starting the 370 ms clip windup so the eruption occurs after a full 500 ms warning on zero-based cast frame 3. Resolve heavy damage once per ally inside the locked mark at impact.

| Effect | Frame size | Ground anchor |
| --- | --- | --- |
| Mycelium web and budding mushrooms, four frames | 192 × 96 | (96, 48) |
| Spore geysers and fungal tendrils, five frames | 192 × 128 | (96, 80), at the same world position |

The separate effect sheets use 64 × 32 source tiles. Scale the footprint to the runtime projection independently of the body. The kit records Ancient Mycelium Bark (uncommon), Sovereign Spore Heart (rare), and Crown of Mirewood (epic). Live combat, damage, cooldown duration, and drop rates are pending. Regenerate the kit with `python -B tools/build_mycelion_assets.py`.

## Suggested additions as combat grows

- **Targeting and movement.** Define tie-breaking, target switching, line of sight, and whether ranged actors keep distance.
- **Hit rules.** Define hit radii, wall and ally collision, piercing, area damage, and simultaneous impacts before adding multi-target encounters.
- **Defense and status effects.** Define where armor, resistance, shields, and critical hits fit in the damage calculation. Specify how timed effects stack, refresh, and end.
- **Equipment and upgrades.** Give items and upgrades explicit stat modifiers, and decide when changes take effect in an expedition.
- **Combat verification.** Record sample hit sequences for base melee, critical overkill, and a ranged shot that arrives once. Add cases for a target dying in flight, pausing or replaying with a projectile active, and deterministic catch-up when AFK progress is implemented.
## Dragoon effect assets

The [Dragoon effect manifest](assets/characters/dragoon/modular/skills/effects.json) defines 11 transparent PIXELFX sheets for Basic Thrust, Skyward Leap, Piercing Skewer, Dragonrend Sweep, Tailwind Stride and Impale. The four-direction sheets use SE, SW, NW and NE. The source projection uses 64 × 32 floor tiles.

Use the authored attachment socket and frame duration from the manifest. Register each sheet with its frame size and use the documented frame index for each facing. Skyward Leap starts the takeoff streak at the launch tile, follows the spear tip with the comet on descent, and plays both landing sheets at impact. Piercing Skewer plays the streak once and the spark on each enemy contact. Dragonrend Sweep plays both layers on the same clock, one before and one after the actor is drawn. Tailwind Stride loops for 2 seconds after a movement skill triggers the buff. Impale emits its white-gold spear-tip flash on a qualifying crit at 1.5–1.8 tiles.

The [effects preview](assets/characters/dragoon/modular/skills/dragoon-effects-preview.gif) shows the effects against a 2:1 grid. The PNGs are the VFX handoff for the character and combat implementation. The exporter is [build_dragoon_effects.mjs](tools/build_dragoon_effects.mjs), and [preview_dragoon_effects.py](tools/preview_dragoon_effects.py) verifies the sheets and builds the previews.

### Dragoon character sheets

The [animation and equipment manifest](assets/characters/dragoon/modular/animation-and-equipment.json) points to separate unarmed body and hand-and-halberd PNGs for idle, walk, basic thrust, cast, Skyward Leap, Piercing Skewer, Dragonrend Sweep, and death. Each transparent cell is 112 × 96 with a ground anchor at (56, 72). The revised Wizard-style body is 36 visible source pixels tall, matching the Wizard and Alchemist. Its shorter limbs, horned silver dragon helm and near-black contour keep the cobalt scales and crimson shoulder plume readable at that scale. Composite matching frame indices from both layers. Row order is SE, SW, NW, NE. In the rear views, baked shaft occlusion lets the body cover the portion of the halberd held in front. The sweep has a per-frame art facing for the turn, and death holds its last pose with the halberd on the floor.

The per-frame rear grip, forward grip and spear tip let the view register the halberd and attach the PIXELFX. The cast clip is a lead-in whose release is frame 3. Skyward Leap lands on frame 6, Piercing Skewer hits on frame 3, and Dragonrend Sweep hits on frame 6. The [animation preview](assets/characters/dragoon/dragoon-animation-preview.gif) shows the layers and FX together. The kit provides art and cues for future live combat wiring. Rebuild the sheets with the [character builder](tools/build_dragoon_character.py) and verify them with the [preview script](tools/preview_dragoon_character.py).

The six named polearms under `assets/characters/dragoon/weapons/` have independent weapon art and two-handed overlays for every clip. Rebuild those sheets after changing Dragoon's grips with `python -B tools/build_dragoon_weapons.py`. Glacial Dragon-Lance overrides the Piercing Skewer cone and the spark at each target. Skyrend Sovereign Halberd overrides Skyward Leap's takeoff on frame 1, descent from frame 3, and dust and ring on the frame 6 landing. Use `--effects-only` to rebuild these six sheets and their metadata without generating art or icons again.

## Alchemist character and effects

The [Alchemist animation manifest](assets/characters/alchemist/modular/animation-and-equipment.json) defines eight clips in SE, SW, NW and NE order. Each 64 × 64 cell shares a ground anchor of (32, 51). Her unarmed idle stands 36 source pixels tall, matching the Wizard. Composite the body and hands-and-flask sheet at the same cell index. The held flask clears on the overhand release frame and returns during the final ready pose. The locked death pose holds on its last frame.

Use the manifest's per-direction spell origin on the release frame to start each lob. [PIXELFX sheets and anchors](assets/characters/alchemist/modular/skills/effects.json) define the basic splash, the Miasma flask, its glass shatter and looping 192 × 96 toxic pool, the Tonic Toss flask and restorative burst, the smoking Volatile Flask and five impact pulses, Volatile Brew's six sparks, and Haste's rising cyan bubbles. Volatile Flask cues are 25, 125, 225, 325 and 425 ms after the impact effect starts. The poison, defense debuff, cleanse, armor scaling and buffs are described for the live-combat integration pass.

The [animation preview](assets/characters/alchemist/alchemist-animation-preview.gif) shows the body, equipped layer and FX together. Rebuild with [build_alchemist_effects.mjs](tools/build_alchemist_effects.mjs), [build_alchemist_character.py](tools/build_alchemist_character.py), and [preview_alchemist.py](tools/preview_alchemist.py), in that order.

## Samurai character and effects

The [Samurai animation manifest](assets/characters/samurai/modular/animation-and-equipment.json) defines 36-pixel standing art across SE, SW, NW and NE. The ten clips use 128 × 96 transparent cells with a ground anchor at (64, 66). The unarmed body, main-hand katana and off-hand katana each have their own PNG sheets. Each frame records both grips, blade tips and layer order. The 32-pixel katana sprites retain their original hilts and guards. In SE and SW, the main blade points forward and slightly up while the off-hand blade rises behind the shoulder. In NW and NE, both blades point forward and the near silhouette covers the tucked steel. The last death frame holds with both swords on the ground.

Cycle the two separate basic attack clips after resolved strikes. The combined attack sheet is for showing the full alternating sequence. Triple Slash lands at three cues 100 ms apart and draws the ring over a 2 × 2 tile footprint. Death Mark emits the target floor seal and skull overlay for a nominal 5.5 seconds. Crimson Iaido has a 2-second charge at base speed, three afterimage attachment points along the dash, and three slashes 90 ms apart. The ground flash and the Japanese character 殺 trigger 45 ms after the last contact. The [PIXELFX manifest](assets/characters/samurai/modular/skills/effects.json) records these effects, both passive effects, and their anchors. Skill damage and status values are for the live-combat integration pass.

Build the character sheets, effects, and preview in order with [build_samurai_character.py](tools/build_samurai_character.py), [build_samurai_effects.mjs](tools/build_samurai_effects.mjs), and [preview_samurai.py](tools/preview_samurai.py).

### Samurai katana alignment editor

From the Weapon editor, open **Samurai kit editor**. Select a clip, facing, frame and hand. Drag the cyan grip to change position and the amber tip to rotate around it. The pixel and degree fields allow precise edits. Mirror copies the horizontal reflection to the opposite facing. **Force blade in front of the body** exposes steel that the hat or shoulders would cover in a rear pose.

The editor saves a browser draft and imports or exports placements as JSON. Put the exported `samurai-alignment.json` in the Samurai `source` folder to use it in subsequent builds, or pass it explicitly to `python -B tools/build_samurai_character.py --alignment <path>`. Add `--check` to validate the placements before writing sheets. Edits to the combined attack preview also apply to the matching main-hand and off-hand gameplay frames. Direct edits to either gameplay clip take precedence. Rebuild the effects and previews afterwards so the Iaido afterimages and the asset archive use the latest placements.

Run `python -B tools/build_samurai_weapons.py` after changing Samurai's grips if you want the six named weapons rebuilt from those positions. Each set under `assets/characters/samurai/weapons/` has separate main and off-hand art and overlays. Rime-Edged Nodachi replaces Triple Slash's ring and hit effects with one frost atlas timed to the three hits. Crimson Iaido Muramasa replaces Crimson Iaido's impact slashes with its ink and sakura atlas. Add `--effects-only` to rebuild just these effect sheets and metadata. Item icons are under `assets/ui/items/`.

### Character equipment alignment editor

Open [Character Equipment Alignment](previews/character-alignment.html) on the Vite dev server, or choose **Align character equipment** in the Weapon editor. Select a character, weapon, clip, direction and layer. Drag the cyan grip or amber tip, or enter pixel offsets and degrees. **Mirror edits** reflects an adjustment into the opposite direction. Kits with no separate equipment sheet or loose sprite can still preview their body clips.

The catalog refreshes every five seconds. Put new character kits under `assets/characters/<id>/` with an animation manifest and its referenced sheets. Save named weapons with the Weapon editor or put their `weapon.json` and referenced art under the character's `weapons/<id>/` folder. Use **Refresh library** to reload changed files that kept their original names.

Under **Layer order**, choose **Use kit order**, **In front of body**, or **Behind body** independently for each available hand on the current frame. On dual-wield kits such as Rogue, the main hand can be in front while the off hand is behind, or vice versa. Mirroring copies the choice to the corresponding hand and frame in the opposite direction. When a kit supplies the original weapon and grip, moving a rear weapon in front can restore pixels that were hidden in the baked overlay.

Edits are saved in this browser. **Export placements** makes a portable JSON draft and **Download layer PNG** exports the selected layer and clip using the original frame grid and direction order. These exports can be applied through the character's asset pipeline. The dedicated Samurai editor exports the format consumed directly by the Samurai builder.

The command below applies **Default equipment** edits for Rogue, Wizard, or Priest. Substitute the character ID and the path to the JSON exported for that character.

```powershell
python -B tools/apply_character_alignment.py rogue --alignment "$env:USERPROFILE/Downloads/rogue-equipment-placements.json" --check
python -B tools/apply_character_alignment.py rogue --alignment "$env:USERPROFILE/Downloads/rogue-equipment-placements.json"
```

The command treats the export as the full set of default-equipment edits for that character and keeps the original assets in its `source/equipment-alignment-base/` directory. Reapplying the same export keeps the same positions. To undo a placement, reset it in the editor, export the remaining placements, and rerun the command. Rogue's changed dagger cells and combined overlay are built in the same pass. Wizard and Priest use the updated grip metadata directly, including the wand's projectile origin. Reload the game after applying.

For a repeatable build, keep the export as `assets/characters/<id>/source/<id>-equipment-placements.json`. Then run `python -B tools/apply_character_alignment.py <id>` from the project root.

Add `--preview` to the apply command to write `assets/characters/<id>/<id>-alignment-preview.gif` alongside the game asset changes. The GIF shows each equipped clip in all four directions at native sprite scale on a 64 × 32 isometric grid. Skill effect sheets play at their hit or release cues. Standalone scenes show triggered effects on idle or reused attack poses. To preview the current kit without applying an export, run `python -B tools/preview_character_alignment.py <id>`.
