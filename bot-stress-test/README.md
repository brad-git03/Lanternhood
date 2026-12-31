# The Last Lantern · Multi-Bot Stress Test (v2)

Headless multi-core Node.js / TypeScript bot runner that simulates real players playing **The Last Lantern** from fresh onboarding through **Chapter 5 (Skarr Lv 20)** against your live **Cloudflare Workers + Supabase** stack.

## What Each Bot Does
1. **Cloudflare Workers boot** (`cf:html`, `cf:asset`): Fetches `index.html` and discovered JS/CSS bundles from `VITE_PUBLIC_SITE_URL`.
2. **Supabase boot**: Signs in with normal player credentials (`VITE_SUPABASE_ANON_KEY`), reads `profiles`, `server_reset_state` (`wipe_epoch`), `game_config`, and initial `player_saves`.
3. **Authentic Player AI (`src/sim/`, zero balance-wall skipping by default)**:
   - **Team Synergies (`synergies.ts`)**: Each bot follows one of 5 distinct team archetypes (*Vanguard Balance*, *Arcane Sustain*, *Holy Bastion*, *Shadow Bruiser*, *Ranger Control*) and buys matching Shop heroes as Party Slots 2–5 unlock (Ranks 5, 10, 15, 20).
   - **Field Review / Scouting**: Before committing to a leveling field, bots run a level pre-check + live 45 s scout probe requiring **0 party wipes**, **≤1 hero death**, and **≥2 kills**.
   - **Grind & Full Economy Loop**: Farms the highest approved safe leveling spot, collects & auto-equips drops, sells surplus loot for gold, buys Shop equipment upgrades (reserving Marks for the next hero slot), forges & tempers at the Blacksmith, and uses Enchanting, Alchemy, Workers, Mail, and Live Config sync.
   - **Campaign**: Plays **Ch 1** (Emberstead) → **Ch 2** (Gloamroot / Vaelthorn) → **Ch 3** (Sunscar Steppe / Kharok) → **Ch 4** (Mirewood / Mycelion) → **Ch 5** (Frostveil / Skarr).
4. **Multi-Core Workers**: Runs bots across parallel OS worker processes (`--workers`) so 10+ bots simulate concurrently at full speed.
5. **Cloud Save Integrity & Auto-Cleanup**: Flushes & re-fetches `player_saves` to verify exact JSON integrity, and auto-deletes `loadtest-bot-*@loadtest.invalid` accounts afterward (unless `--keep-bots` is passed).

## Commands

```bash
# 1. Local dry-run (10 bots across CPU cores, 100% real combat, up to Ch 5)
npm run bot-test -- --dry-run --bots 10 --max-grinds 60 --max-minutes 10

# 2. Live 10-bot stress test through Ch 5 (auto-cleans afterward)
npm run bot-test -- --bots 10 --chapter 5

# 3. Live test + keep bots to inspect them in /admin
npm run bot-test -- --bots 10 --chapter 5 --keep-bots

# 4. Sweep any kept or orphaned loadtest-bot-* accounts
npm run bot-test -- --cleanup-only
```

Reports are written to `output/bot-stress-test-<runId>.md` and `output/bot-stress-test-<runId>.json`.
