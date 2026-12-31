# Lanternhood hybrid party controls

Let the player directly control one living deployed troop while up to four companions continue using their existing AI. The player can switch leaders or return the whole party to Idle during the same encounter. The same controls now apply to every map in WILD_MAPS, including Tutorial Field, Emberstead Fields, Gloamroot Forest, Sunscar Steppe, Mirewood Fen and Frostveil Field.

## Agreed behavior

| Preset | Leader movement | Basic attack | Active skills | Ultimate |
| --- | --- | --- | --- | --- |
| Manual | Manual | Manual | Manual | Manual |
| Hybrid | Manual | Automatic | Manual by default, with per-skill opt-in | Manual by default |
| Idle | Existing AI | Automatic | Existing automatic rules and settings | Existing automatic rules and settings |

Presets set the defaults for independent automation controls. Persist the selected mode and per-troop overrides. Existing saves without a control preference start in Idle. New saves start in Hybrid.

- **Out-of-range basic attack.** With Auto Movement off, stay in place and show “Out of range.” With Auto Movement on, use existing pursuit and recheck the target, range, and recovery before starting the attack. Manual movement takes precedence while input is held.
- **Leader switch.** Any living deployed troop can take control immediately. Use the existing actor ID and keep the troop's state, including HP, MP, cooldowns, recovery, buffs, summons, and actions already in progress. Update camera follow, the portrait highlight, and the skill controls together. Release movement and cancel uncommitted aiming from the old leader at handoff.
- **Leader defeat.** Select the next living deployed troop in party order, wrapping at the end. Keep the replacement selected when the former leader respawns. A full wipe uses the existing failure or respawn rules.
- **Skills and targeting.** Support quick cast with existing targeting rules and manual aim for compatible skills. Lock only valid targets, use the same geometry for aim previews and hit detection, and reserve only the skill being aimed. A canceled or invalid action spends no resources or cooldown unless the existing skill specifies otherwise.

Use the existing sprite directions, class rules, formulas, companion AI, and formation layouts. Introduce no Soul Burst work, new formations, companion behavior profiles, hazard avoidance, classes, damage bonuses, progression changes, or competitive PvP changes.

## Repository findings

| Area | Existing behavior and extension point |
| --- | --- |
| Fields simulation | [fieldsEncounter.ts](src/sim/fieldsEncounter.ts#L607) calls the shared encounter step. Between fights it marches behind the first living hero and maps companions to formation slots by roster position. During fights it stops the march and lets actors engage independently. Both branches need to respect input ownership so the field and combat steps cannot move the controlled troop twice. |
| Combat | [encounter.ts](src/sim/encounter.ts#L3314) already accepts a manual skill request by actor and skill ID. The queue carries no explicit aiming geometry, and its existing auto/manual skill mode applies to the encounter. Extend the request and actor-level decision points where needed. Reuse the existing attack start, release, recovery, and validation paths. Leave legacy callers on their existing behavior. |
| Scene and HUD | [OverworldScene.ts](src/game/OverworldScene.ts#L1449) already follows a party slot with the camera. [overworld.ts](src/ui/overworld.ts#L91) wires party portraits to that camera action. Keep the selected actor ID as the source of truth and derive the current slot for camera and HUD display. Reuse [partySkillHud.ts](src/ui/partySkillHud.ts) for portraits and skill state where it fits. |
| Saves | [save.ts](src/game/save.ts) normalizes IndexedDB reads and imports. [cloudSave.ts](src/auth/cloudSave.ts) also normalizes cloud payloads. Account for the distinction between a missing save and an older saved object with missing control settings. Use [progression.ts](src/sim/progression.ts#L1774) normalization for whatever preferences are stored in the save. |

## Fields implementation order

| Step | Deliverable | Verification |
| --- | --- | --- |
| 1. Record a baseline | Use a disposable save and a repeatable Fields seed. Capture current Idle movement, companion formation, attack and skill events, XP and loot, respawns, and frame performance. Inventory existing skill targeting, cast restrictions, controls, and shortcut conflicts before choosing bindings. | Run the Fields and encounter tests. Record a desktop and mobile Idle run with seed, party, build, and viewport for comparison. |
| 2. Route movement through the fixed step | Collect keyboard and joystick input as a normalized screen-space vector. Convert it using the map projection. On the fixed step, give the controlled actor one movement owner across pursuit, formation march, and rejoining. Use current terrain, footprint, movement speed, cast, and crowd-control checks. Feed manual movement into the existing formation trail outside combat. | Match travel distance over equal simulation time in straight and diagonal directions on open ground. Check walls, corners, roots, freezes, cast restrictions, release, pointer cancellation, focus loss, and a movement-to-combat-to-movement transition. Run with one troop, then with companions. |
| 3. Add basic attacks, skill requests, and automation | Route manual and AI actions through the same validation and execution. Apply leader-specific preset gates before new actions start. Add assisted target selection, lock and clear, targeted requests, and aim reservation. Keep the current companion rules and allow manual cast of an opted-in skill when ready. | Reproduce the out-of-range Warden case with Auto Movement on and off. With Hybrid active, walk away from a target while automatic attacks are enabled. Race a queued or aimed cast against an automatic selection. Expect one execution and one resource and cooldown debit. Check target death, range, cooldown, resource failure, aim cancellation, and valid effects already in flight. |
| 4. Complete leader handoff and field following | Publish the controlled actor ID to the camera, HUD, and field march. Give the former leader a valid companion formation slot without changing party order. Use living party order for defeat fallback and keep existing engagement targets and effects. | Switch Warden to Wizard during windup and projectile flight. Check that the original action resolves at most once, camera and controls follow the Wizard, and actor state stays with each troop. Try rapid switching, switching while rooted, defeat and respawn, full wipe, and formations with five troops. |
| 5. Finish the responsive controls | Integrate the joystick, primary attack, real equipped skill and ultimate buttons, available reposition and interaction controls, automation states, and targeting feedback. Reuse existing icons and make original art only for controls that need it. Check conflicts with existing number shortcuts and native browser or dialog keys. | Use keyboard and mouse, touch portrait and landscape, and a 375 px layout. Move and aim with simultaneous touches. Confirm readable cooldown and availability cues, accessible names and focus, and working buttons without covering critical HUD areas. Background and restore the browser or PWA while holding an input. |
| 6. Persist preferences and verify Idle parity | Persist the mode, eligible leader preference, per-troop automation settings, and configurable controls. Fall back to a living deployed troop when the preferred actor is unavailable. Clear live input on scene exit, app backgrounding, and reload. Keep elapsed-time reward calculations independent of controller state. | Open an older save in Idle and a new save in Hybrid. Reload preferences and exercise the existing cloud or import path with disposable data. Compare a seeded untouched Idle run with the baseline. Run the source regression suite and build. Compare frame performance and duplicated action or reward events. |

## Later compatibility checks

The Fields milestone should prove the input-to-simulation path. Broaden coverage after it passes the milestone checks.

- **Other wild maps and field bosses.** Exercise walkable terrain, existing boss warning areas, class-specific resources, passive effects, summon behavior, and at least one boss fight with manual dodging. Companions retain their current reactions.
- **Crypt.** Trace the expedition scene and its HUD through the shared encounter commands. Verify wave changes, HP carryover, retry, pause and step, rewards, mining handoff, and QA Replay isolation.
- **Story and towns.** Check quest and NPC interactions, tap-to-walk where supported, contextual prompts, and transitions into and out of combat. Prevent commands from leaking to the next activity.
- **PvE boss raids.** Verify telegraphs, existing retreats, damage and shield rules, spell and ultimate effects, and reward handling. Audit authority and validation for connected play before enabling controls there.
- **Saves and elapsed-time systems.** Check older saves, import and cloud sync, device-specific bindings, elapsed worker rewards, and installed PWA suspend and restore. Validate the actual offline systems in source before making claims about combat accrual while the app is closed.

## Milestone sign-off

In Emberstead Fields, a player can deploy, move with keyboard or touch, attack, aim or quick cast real skills, switch to a living companion without losing state, recover from leader defeat, and return to Idle during the same run. A repeatable Idle run keeps its existing combat and reward behavior. Review source test and build results alongside desktop and touch playtests before adding other activities.

## Fields implementation notes

- **Control layout.** Use Settings > Wild map controls to switch layouts. The saved layout is independent of Manual, Hybrid and Idle. Controller is the default. On wide screens, the party panel sits beside the player card. Narrow portrait screens keep a compact strip below it.
- **Desktop mode.** Left-click walkable ground to move. Click an enemy to select it. A attacks, Q/W/R activate the three equipped skills in order, E aims the troop's reposition skill, and backtick switches to the next living troop. An aimed ground spell uses the next click for placement. Click open ground during a pending pursuit to cancel it and walk elsewhere.
- **Controller mode.** Move with WASD or the arrows. Space attacks, 1 through 3 select normal skills, R selects the equipped ultimate, and E aims a reposition. SW cycles through living troops in party order. Click a portrait or use Shift plus the party number for a specific leader. Q cycles enemy targets and G toggles Idle.
- **Manual targeting.** Press once to aim, then click or tap the map. Green is in range, yellow requests a walk into casting range, and red marks invalid ground. The walk ignores the basic attack Auto Movement preference. Movement, another skill, Escape, right-click, or changing leaders cancels a pending ground cast. Self casts need no second input. Single-target attacks ask for an enemy if none is selected.
- **Touch controls.** Drag the joystick to move. Tap a ground or directional skill and then tap the map, or drag from the button. Drag an ally skill onto a portrait to specify the recipient. Joystick dead zone, size, and opacity are in Automation.
- **Aim geometry.** Single-target skills show reach and follow the chosen enemy or ally. Select an ally on the map or by portrait. Blade Reversal still requires an incoming melee strike. Ground areas and placed ultimates use the clicked location, including empty ground. Directional attacks use arrows, and self-centered effects activate on press. Frostbite Chain and Glacial Burst need a primary enemy. The skill's resource and cooldown rules still apply.
- **Verification.** Focused control tests pass, including seeded Idle parity, movement restrictions, cast arbitration, invalid aim, and leader handoff. The production build passes. Browser checks covered keyboard start and release, portrait switching, persisted mode and leader on reload, and touch joystick start and release at 375 px. The encounter, Fields, and save regression group still shows the same 14 failures observed before implementation. Physical-device performance and the later PvE rollout checks remain pending.
