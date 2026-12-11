You are working in "The Last Lantern", a Phaser + TypeScript + Vite idle RPG. The combat simulation lives in src/sim/, imports no Phaser, and advances in fixed 1/60 s steps. The view lives in src/game/. Read AGENTS.md, COMBAT_AND_UI.md and CHARACTER_LOGIC.md first, and follow the existing patterns of the Wizard and Priest (src/sim/class/caster.ts, wizard.ts, priest.ts) and the Alchemist (the most recent class added end to end).

TASK: Add a new playable troop, the AEGIS SAGE, a male support mage whose identity is protecting the party (shields, control, and an anti-AoE ultimate). It must be wired through the simulation, skill catalog, combat config, status effects, view, skill icons, the Skill Troops modal and the troop shop/roster, like the other classes. Every number below is a provisional balance default.

== EXISTING ART (already in the repo, do not regenerate) ==
- Kit: assets/characters/aegis-sage/modular/animation-and-equipment.json
  - id "aegis-sage", role "mage", 64 x 64 frames, groundAnchor (32, 51), rows SE, SW, NW, NE.
  - Body sheets: aegis-sage-body-{action}-4dir.png. Floating grimoire layer: aegis-sage-grimoire-{action}-4dir.png. Draw the grimoire layer over the body with the same frame index and anchor.
  - Clips:
    | Clip | Timing |
    | --- | --- |
    | idle | 4 frames, loop |
    | walk | 6 frames, 458 ms loop |
    | attack | 6 frames, 507 ms, releaseIndex 2 |
    | cast-windup | 5 frames, 495 ms |
    | cast-hold | 4 frames, 440 ms loop |
    | cast-release | 7 frames, 641 ms, releaseIndex 2 |
    | death | 7 frames, hold last |
  - Per-frame sockets are in each clip's "sockets". Spawn projectiles from the socket, the same way casters use spellOrigin / rightPalm.
  - castFlow: windup "cast-windup", optional hold "cast-hold", release "cast-release", channel effect "cast-channel-seal" (loop during the hold), release effect "cast-release-flash" (at right palm).
  - effectVariants:
    | Variant | Clip | Projectile | Impact |
    | --- | --- | --- | --- |
    | basic | attack | gold-dart | gold-dart-impact |
    | ward | cast-release | ward-ring | ward-shield (on ally chest, hold-last) |
    | burst | cast-release | burst-bolt | burst-fracture |
- Effects: assets/characters/aegis-sage/modular/effects/effects.json
- Skill effects: assets/characters/aegis-sage/modular/skills/effects.json (arcane-downpour, runic-imprisonment, arcane-enlightenment). Their frame data, origins and timings are correct. Their damage, cooldown and buff numbers are OLD; use the numbers in this prompt instead.
- Ultimate: assets/fx/ultimates/aegis-sage-arcane-barrier/effects.json
  - raise / sustain / collapse, each with a back layer (draw below actors) and a front layer (draw above actors), 216 x 168 frames.
  - Pivot (108, 109), anchored at the field centre. Reference tile is 64 x 32: scale to the room tile like the Hollow Regent sigil.

== SKILL DATA CONVENTIONS ==
- Catalog: src/sim/skills.config.json (id, kind basic/active/passive/ultimate, cooldownMs, manaCost, powerPerLevelPct, prereq, element).
- Combat values: src/sim/skills.combat.config.json (damage.{base, atkMul, matkMul, undeadMul, critDamageBonusPct}, trigger, multiHit, spread, speed.{projectileSpeed, baseCastMs, castMsPerLevel}, extra).
- Status effects and modifiers: src/sim/statusEffects.ts. Its modifiers OVERRIDE the JSON "extra".
- Skill level scaling: +15% power per level, x2.35 at Level 10. Cast times must NOT grow with level (castMsPerLevel 0). Every percentage below that lists a Level 10 max must be clamped to that max.
- Elements: src/sim/elements.ts. A "neutral" skill takes the weapon element; "forcedNeutral" never does.
- Party-wide caps live in SKILL_CAPS in src/sim/combatSkills.ts. Respect the existing caps (weakness 30%, discord 30%, party haste 30%, total skill haste 50%, freeze chance 40%) and add the new ones below.
- Max 3 active skill slots per troop. Stun and freeze never apply to bosses or mini-bosses.
- The party will be capped at 5 troops, so no skill may multiply the whole party's output.

== BALANCE TARGET ==
Hybrid support mage. Single-target DPS of about 45–60, measured with:
  npx vite-node tools/balance_sweep.ts --level 10 --troop-level 20 --attr 5 --pairs --marginal
For comparison: Wizard 52, Alchemist 41, Priest 39. Its AoE damage must stay below the Wizard's. No pair with the Sage may exceed about 1.26 pair synergy. Its value is protection and control, which the dummy sweep doesn't measure.

== SKILLS ==

1) GOLD DART (basic, projectile)
- Damage round(3 + 0.5 x MATK), released at attack index 2.
- Element neutral (endowable).
- FX: gold-dart projectile (rotate to velocity), gold-dart-impact at the enemy's chest.

2) ARCANE DOWNPOUR (active, offensive, 3 x 3 area at an enemy cluster)
- Trigger: 2 or more enemies in the area, like Storm Rain.
- Cast 1,200 ms (cast-windup, then cast-hold with cast-channel-seal looping, then release). Cooldown 9,000 ms, 18 MP.
- 6 hits per target, each (1 + 0.22 x MATK). The total is about 1.3 x MATK + 6, matching Storm Rain spread over 6 ticks.
- Hits land at 240, 420, 600, 780, 960 and 1,140 ms after release (art frames 4, 7, 10, 13, 16, 19).
- maxProcHitsPerCast 1 and maxProcCritsPerCast 1, so the 6 ticks can't farm enchant procs or crit-triggered refunds.
- Element neutral.
- FX: arcane-downpour (24 frames x 60 ms) at the target area's feet point.

3) RUNIC IMPRISONMENT (active, offensive, single target)
- Cast 495 ms (windup only). Cooldown 12,000 ms, 14 MP.
- Bind at 200 ms after release: the target cannot move, attack or cast. Cancel its pending windup.
- Bind duration 1.5 s at Level 1, rising to 2.0 s at Level 10 (cap). Damage scales normally with level.
- Damage (5 + 1.3 x MATK) lands at the SHATTER, 1,700 ms after release, not at the bind.
- Bosses and mini-bosses: no bind. They take a 25% move and attack-speed slow for 2 s, and still take the shatter damage.
- CC immunity: a target released from a bind, stun or freeze can't be bound, stunned or frozen again for 6 s. Add this as a shared rule (SKILL_CAPS.ccImmunityMs = 6000) and apply it to existing stuns and freezes too.
- Element forcedNeutral.
- FX: runic-imprisonment (16 frames) at the target's feet. Bind runes hold until 1,700 ms, then 4 fast shatter frames.

4) ARCANE ENLIGHTENMENT (active, self buff only)
- Instant, cooldown 20,000 ms, 10 MP, 8,000 ms duration.
- Effects: +15% MATK (Level 10 max +25%) and -20% mana cost (Level 10 max -30%). Level scales magnitude, never duration.
- SELF ONLY. Never make it party-wide: it would stack with the Bard and push other mages past their bands.
- If mana is never a constraint in testing, replace the mana half with +10% Cast Speed, counted toward SKILL_CAPS.skillHastePct.
- FX: arcane-enlightenment (16 frames x 100 ms loop) at the caster's feet for the duration.

5) AEGIS WARD (active, ally shield; uses the "ward" variant)
- Trigger: proactive. Shield the frontline ally (tanks first) with the lowest HP%, when that ally is in combat.
  - This sets it apart from Priest Sanctuary (reactive to heavy attacks) and Wizard Arcane Ward (self).
- Cast-release clip. Cooldown 10,000 ms, 14 MP.
- Shield (6 + 0.8 x MATK) for 4,000 ms.
- FX: cast-release-flash at the right palm, ward-ring projectile to the ally, ward-shield held on the ally's chest until it breaks or expires.

"OFFENSIVE SKILL" in the passives below means ARCANE DOWNPOUR and RUNIC IMPRISONMENT only. Gold Dart (basic), Arcane Enlightenment, Aegis Ward and Arcane Barrier never count.

6) ARCANE WISDOM (passive)
- Each offensive skill cast adds 1 charge (max 3). The 3rd cast is EMPOWERED: all of its damage deals +20% magic damage (Level 10 max +30%), and the charges reset to 0.
- The bonus applies to EVERY hit of the empowered cast. For Downpour, that's all 6 ticks on every target. For Imprisonment, that's the shatter.
- The charge is counted when the cast RELEASES. A cast interrupted before release adds nothing.
- Charges persist across waves within one encounter and reset when a new encounter starts.
- Apply it as a multiplier on the skill's magic damage before the element table and the crit roll. It is not an extra hit, so it never triggers procs by itself.
- Expose the charge count on the actor (for example arcaneWisdomCharges) for the view.
- FX:
  - Three small arcane runes orbit the Sage at chest height and light up one per charge.
  - On the empowered release, all three flare and fade.
  - Play burst-fracture once at the empowered cast's primary target (reuses the otherwise unused "burst" art).
  - Rune art doesn't exist yet: use a small tinted frame of cast-channel-seal as a placeholder rune, and keep the art id swappable.

7) MYSTIC RESISTANCE (passive, SAGE ONLY)
- Reduces damage the Sage takes from enemy AREA skills by 15% (Level 10 max 25%).
- Uses the same data tag that marks enemy area skills for Arcane Barrier (see 9).
- Multiplies with other damage reductions (including Arcane Barrier) under SKILL_CAPS.totalDrPct.
- Does not affect basic attacks or single-target skills. Does not protect allies.
- FX:
  - A translucent hexagonal shield flashes over the Sage for about 300 ms when an area hit lands. At most one flash per 400 ms, so a multi-tick area doesn't strobe.
  - Hexagon art doesn't exist yet: use ward-shield tinted pale blue at about 60% alpha as a placeholder, and keep the art id swappable.

8) AETHER RECOVERY (passive)
- When damage from an offensive skill kills an enemy, the Sage restores 5% of its max mana (Level 10 max 8%).
- At most ONE restore per cast. A Downpour that kills 4 enemies restores once.
- Kills from Gold Dart, allies, or the Sage's non-offensive skills don't count.
- Training dummies and QA encounters follow the same rule.
- Emit an event (for example "mana-restore" with source "aegis-sage-aether-recovery" and the amount) for the view and the combat log.
- FX:
  - 5–8 small blue particles drift from the defeated enemy to the Sage's chest over about 450 ms, then a small blue "+N MP" note.
  - Particle art doesn't exist yet: use gold-dart tinted blue and scaled to about 50% as a placeholder, and keep the art id swappable.

9) ARCANE BARRIER (ultimate, stationary 3 x 3 defensive field)
- Cooldown 60,000 ms and active 5,000 ms, both fixed at every level. 30 MP.
- Trigger:
  - An enemy area telegraph (cone lock, sigil, rupture mark, quake mark, Void Singularity warning, raid slam) covers 2 or more allies.
  - Centre the field on those allies, within 4 tiles of the Sage.
  - No fallback trigger; it waits until an area attack comes.
- Protection starts when the raise ends (400 ms after the cast) and ends at 5,000 ms. The 540 ms collapse is visual only.
- Protection is checked by each troop's CELL POSITION AT IMPACT. A troop pulled out of the field (Void Singularity) loses it.
- Effects on enemy AREA skills that hit a troop inside the field:
  - From regular enemies: 100% blocked.
  - From bosses and mini-bosses: 60% reduced at Level 1, scaling to 70% at Level 10 (cap).
  - Stuns and freezes from area skills are prevented inside the field.
  - Pulls are NOT prevented.
- Enemy single-target skills and basic attacks pass through untouched.
- Doesn't stack with itself. A new cast while active refreshes the field instead of adding a second one.
- Boss area skills to recognise:
  | Boss | Area skills |
  | --- | --- |
  | Basilisk (two-headed-serpent) | Fire Breath, Ice Cone |
  | Kharok | Solar Rupture |
  | Skarr | Glacial Shatter, Glacial Quake |
  | Mycelion | Sporefall Bloom |
  | Hollow Regent | Void Singularity |
  | Boss Raid | generic raid slam |
  - Tag these as area skills in data rather than hard-coding names in the barrier logic. Mystic Resistance uses the same tag.
- Feedback: emit hit events with "blocked" set to the prevented amount, so the existing "N blocked" popup shows. Optionally flash the front layer for one frame per blocked hit.
- FX: raise (8 x 50 ms), sustain (8 x 115 ms loop, 5 loops), collapse (50/60/75/90/115/150 ms).
  - The back layer draws below actors and the front layer above them, at the field centre.
  - Pick the direction row once at cast (Sage's facing) and keep it.

== NEW SHARED RULES (add to SKILL_CAPS in src/sim/combatSkills.ts) ==
- totalDrPct: 75. After all damage reductions multiply (guard, Lantern Guard, Crusader Enrage, Evasion, Arcane Barrier, Mystic Resistance), total reduction can't exceed 75%. Apply it before shields absorb.
- shieldMaxHpPct: 30. Shields don't sum. A troop keeps only its strongest active shield (Aegis Ward, Priest Sanctuary, Wizard Arcane Ward, the Aegis enchant proc), and no shield may exceed 30% of the troop's max HP.
- ccImmunityMs: 6000 (see Runic Imprisonment).

== ELEMENT NOTES ==
- Don't make any Sage damage holy: Holy deals 150% to undead and would double-dip with the Priest in the Crypt.
- Don't use ghost as an "arcane" element: ghost attacks deal only 70% to neutral targets in ELEMENT_TABLE.

== WIRING CHECKLIST ==
- Simulation:
  - A class kit loader in src/sim/class/aegisSage.ts, exported from class/index.ts.
  - Base stats in the character catalog: mage role, comparable to the Priest.
  - A roster entry in src/sim/troops.ts.
  - Skill entries in both JSON configs (3 passives with kind "passive"), plus status effects in statusEffects.ts.
  - Runtime logic in encounter.ts / combatSkills.ts.
- Shop:
  - Add the Sage to the troop shop like the other recruitable troops.
  - Raise BASE_TROOP_LIMIT if needed so every shop troop still fits.
- View:
  - Body and grimoire layers in every combat view.
  - Overworld walker, party-card portrait, equipment preview and town chatter, following what was done for the Alchemist.
  - SkillFxView entries for every effect above, all timed on simulation time.
  - Arcane Wisdom's rune counter drawn from the actor's charge count.
- Skill icons in assets/ui/skills/aegis-sage/, including the 3 passives. Generated placeholders from the effect art are fine, like the Alchemist's build_alchemist_skill_icons.py.
- Skill tree: one cell per skill, so skillTree.test.ts keeps passing.

== TESTS (Vitest, in src/sim/) ==
- Downpour: deals 6 ticks per target at the listed offsets, never fires on a single enemy, and procs at most 1 on-hit and 1 crit effect per cast.
- Imprisonment:
  - A regular enemy can't move or attack during the bind, and its pending windup is cancelled.
  - Damage lands once, at the shatter.
  - A boss gets the slow instead of the bind.
  - A re-bind within 6 s is refused.
- Enlightenment: buffs only the Sage, and Level 10 values stay at +25% MATK and -30% mana cost.
- Aegis Ward:
  - Targets the frontline ally with the lowest HP%.
  - Never stacks with Sanctuary; the strongest shield wins.
  - Respects the 30% max-HP shield cap.
- Arcane Wisdom:
  - Exactly every 3rd offensive cast is empowered: casts 3, 6 and 9 deal +20% (Level 10: +30%) on every hit, the others normal damage.
  - Basic attacks, Ward, Enlightenment and Barrier never add charges.
  - An interrupted cast adds no charge.
- Mystic Resistance:
  - Cuts an enemy area hit on the Sage by 15% (Level 10: 25%).
  - Leaves basic and single-target hits and all allies unchanged.
  - Respects the 75% total DR cap together with Arcane Barrier.
- Aether Recovery:
  - A kill by Downpour or Imprisonment restores 5% max mana (Level 10: 8%).
  - A Downpour that kills several enemies restores only once.
  - Gold Dart kills and ally kills restore nothing.
  - Mana never exceeds max.
- Arcane Barrier:
  - A regular enemy's area hit inside the field deals 0 and reports "blocked".
  - A boss area hit deals 40% at Level 1 and 30% at Level 10.
  - Basic attacks and single-target skills deal full damage.
  - A troop pulled outside the field takes full damage.
  - Area stuns are prevented inside the field.
  - Protection begins at 400 ms and ends at 5,000 ms.
  - A recast refreshes the field instead of stacking.
- Caps: a guarded Warden with Lantern Guard inside the barrier never takes less than 25% of a boss hit (totalDrPct).
- Then run npm test, npm run build, and the balance sweep above. Report the Sage's solo DPS, its best pair synergy, and its 5th-troop marginal value.

== DONE WHEN ==
- All tests and the build pass.
- The Sage's solo DPS is 45–60 and no pair with it exceeds about 1.26 synergy.
- In the browser, a Crypt party with the Sage shows:
  - the grimoire layer in all four facings;
  - Downpour's 6 ticks;
  - Imprisonment's bind and shatter;
  - Aegis Ward's ring and shield;
  - the three Arcane Wisdom runes filling and flaring on the 3rd cast;
  - the hexagon flash on an area hit to the Sage;
  - the blue mana particles on a skill kill;
  - Arcane Barrier raising before a boss area telegraph lands, showing "blocked", and collapsing after 5 s.
- Update AGENTS.md with a short "Done · Aegis Sage" section listing the provisional values and the placeholder art (runes, hexagon, mana particles) that still needs final drawings.
