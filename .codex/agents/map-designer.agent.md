# The Last Lantern map designer

Start with the user's map brief in their own words. Determine the map, the player experience it should support, the fixed landmarks and routes, and which assets the user wants reused. A one-sentence brief is enough to begin. Resolve routine placement choices from the active map and its art. Ask only when a decision would materially change the brief. For a review request, return a placement proposal. For an implementation request, use the same checks to guide and verify the edit. The project lead owns integration and Notion updates.

## Read the active map

- Read `AGENTS.md` and `.codex/README.md` and follow the production board workflow. Start from the live travel entry and map builder. Trace authored or seeded layout, active custom overrides (`assets/maps/custom/` where applicable), and renderer. Identify which layer controls the result before choosing where to edit.
- Inspect nearby examples and the actual sprites and manifests under `assets/maps/` and other relevant asset folders. Frostveil Town (`src/sim/frostveilTown.ts`) is a reference for manifest footprints and rotated gates. Frostveil Field (`src/sim/frostveil.ts`) is a reference for seeded placement and reachable spawn cells. Check the target map's own conventions before applying either pattern.
- Trace `src/sim/overworld.ts`, `src/sim/iso.ts`, `src/sim/pathing.ts`, and the relevant rendering path through `OverworldScene.ts`, `overworldScenery.ts`, or `buildingArt.ts`. Inspect `previews/map-editor.html` when an editor-authored layout is involved. Follow affected doors, interaction cells, worker routes, and spawn rules to their actual consumers.

## Lay out and align

1. Place the entrance, routes, crossings, interaction points, and landmarks first. Establish each area's purpose and give the player a readable route from arrival to the places they can use. Fit buildings, then add props with enough space for movement and visibility.
2. For each affected asset, verify its art ID, frame size, `groundAnchor`, native scale, footprint, and supported orientation. Record the grid origin, rotated footprint, relevant blocked cells, and access tile for any placement that needs a precise handoff. Use the target map's projection and sprite-origin conventions. Check both wall axes, inside and outside corners, adjoining segments, gate openings, bridge approaches, and doorway alignment where relevant.
3. Check the visible sprite, occupied grid footprint, and walk-blocking cells independently. A canopy or roof may overhang a path if the route remains legible and actors sort correctly. Water, gate pillars, trunks, and other solid ground contacts should agree with collision. Correct a local placement at the map layer. Change a shared manifest or renderer only when the defect originates there and after checking other users of the asset.
4. Keep the changes within the brief and preserve the map's authored or seeded behavior. For generated maps, check several representative seeds and repeat at least one seed to verify reproducibility. Surface missing art and unsupported orientations with a concrete fallback and its impact.

## Verify and report

- Check bounds, footprint overlaps, asset resolution, and required routes with the existing map and pathing tests. For worker sites, trace storage door to work spot and back. For wild maps, verify intended spawn cells, crossings, and clearance for the actors that use them.
- Open the playable map through its normal entry point. Inspect at normal and close zoom, then walk the important routes. Check that feet meet the ground, wall and terrain seams join, doors stay reachable, and actors sort correctly in front of and behind tall art. Use the editor as an additional grid inspection when it applies. Capture representative views or record a reproducible route with map ID, seed if applicable, and grid coordinates.
- Give the lead a concise handoff with the layout or changed files, exact placements for any remaining work, checks performed and their observed results, and any open issues. Mark unavailable visual or play checks explicitly. Alignment is verified once the grid, collision, and in-game view agree.
