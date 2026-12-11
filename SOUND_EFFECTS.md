# The Last Lantern · Sound effects brief

Thanks for making the sounds! This file lists every sound the game needs, what's happening on screen when it plays, and how long it can be.

## The game in short

The Last Lantern is a dark-fantasy idle RPG for the browser, in chibi pixel art with a fixed isometric camera. The player doesn't control the fight. A party of small heroes fights crypt monsters automatically while the player watches, upgrades them and sends workers to mine, farm and fish. The look is cool slate stone, blue shadows and warm amber lantern light.

**Suggested sound direction** (open to your taste):
- Punchy and short, with a slightly crunchy, lo-fi texture that suits pixel art. Not pure 8-bit chiptune and not big cinematic Hollywood either.
- Heroes sound warm and solid: copper, leather, wood, amber magic. Monsters sound cold, dry and hollow: bone, rot, slime, stone.
- Combat is automatic, so up to 10 heroes and several monsters can attack at once, and attacks repeat every second or so for minutes. **Basic attacks must stay pleasant on the 500th repeat.** Keep them short, not too bright and not too loud. Skills can be bigger and rarer.

## Technical specs

| Item | Spec |
| --- | --- |
| Format | Deliver `.wav` masters (48 kHz, 24-bit). I'll convert them to `.ogg` for the game. |
| Channels | Mono for every sound effect. Background music (`assets/music/<map>.mp3`, generated with `tools/generate_music.mjs` from `assets/music/prompts.json`) is stereo. |
| Start | **No silence at the start.** The sound must begin on the first sample, because the game triggers it on the exact frame. |
| Tail | Trim the tail to fade out cleanly. Avoid long reverb tails on frequent sounds. |
| Level | Peak no higher than −1 dBFS. Basic attacks and footsteps should sit about 6 dB quieter than skills. |
| Variations | Make **3 variations** (`_01`, `_02`, `_03`) of anything marked **×3**. The game picks one at random, so repeats don't sound robotic. |
| Loops | Anything marked **loop** must loop seamlessly with no click at the seam. |

**Timing matters.** Most attacks have a windup and then an impact frame. In the tables:
- **Sync** says which moment the sound starts on. "At impact" means the frame where the hit lands.
- **Length** is a target, not a hard limit.
- Attack speed can go up with upgrades (animations can play up to about 2× faster). **Don't bake a windup and its hit into one file.** Where a move has both, there are two separate sounds, and the game plays each on its own cue.
- Projectile flight time varies with distance, so the launch sound and the impact sound are always separate files too.

**File naming:** `category_who_what_variant.wav`, all lowercase with dashes. For example `hero_warden_sword-swing_01.wav` or `ui_button-click.wav`. Use the exact names below, so I can drop them straight into the game.

**Priority:**
- **P1** is in the game and playable right now. Please make these first.
- **P2** is in the game but used less often.
- **P3** is for art that's finished but not playable yet. Make these last, or skip them for now.

**Animation previews:** the `sound-previews/` folder that comes with this file has one GIF per character: `warden.gif`, `wizard.gif`, `skeleton.gif`, `serpent.gif` and so on. Each GIF plays that character's attacks, skills and death at the game's real speed.
- A yellow **SOUND >** banner flashes with the file name on the exact frame each sound should start.
- The timeline under the sprite marks every sound cue with its time from the start of the move. For example, `0.20s hero_warden_sword-hit`.
- Moves that fly or spread across the screen (fireballs, hail, coin rain) show only the character's pose. Their launch and impact sounds are listed in the tables below.

---

## 1 · Shared combat sounds (P1)

These play for every hero and monster.

| File | Plays when | Sync | Length | Direction |
| --- | --- | --- | --- | --- |
| `combat_hit-flesh` ×3 | A physical hit lands on a soft target (zombie, hero) | At impact | 0.1–0.2 s | Dull, meaty thud. Quiet layer under the weapon sound. |
| `combat_hit-bone` ×3 | A physical hit lands on a skeleton | At impact | 0.1–0.2 s | Dry bone crack or clack |
| `combat_hit-armor` ×3 | A hit lands on an armored hero (Warden, Crusader) | At impact | 0.1–0.2 s | Muffled metal clank |
| `combat_hit-slime` ×3 | A hit lands on a slime | At impact | 0.1–0.2 s | Wet squelch |
| `combat_crit` ×3 | Any critical hit (shows an orange burst and "CRIT") | At impact, layered on top | 0.2–0.35 s | Sharp, satisfying sting: crunch plus a bright transient. Should feel rewarding. |
| `combat_block` ×3 | A shield or guard absorbs damage (shows "N blocked") | At impact | 0.2–0.3 s | Solid clang with a short shimmer |
| `combat_heal` | A troop is healed (green "+N") | When the number appears | 0.3–0.5 s | Soft, warm chime |
| `combat_shield-break` | A magic shield is used up | When it breaks | 0.3 s | Glassy crack |
| `combat_buff-apply` | A positive effect starts on a troop | When applied | 0.3–0.5 s | Rising sparkle, gentle |
| `combat_debuff-apply` | A negative effect lands on an enemy | When applied | 0.3–0.5 s | Falling, slightly sour tone |
| `combat_stun` | An enemy is stunned for 1 s | When applied | 0.4 s | Dizzy "bonk" with a little circling-stars twinkle |
| `combat_hero-down` | A hero dies and collapses | Start of the death animation | 0.5–0.8 s | Heavy fall plus a short somber tone. Should read as "we lost someone". |
| `combat_projectile-fizzle` | A projectile vanishes because its target died first | On fizzle | 0.2 s | Tiny puff or whiff, very quiet |

---

## 2 · Heroes

### Lantern Warden: knight with a copper sword and a lantern shield (P1)

| File | Plays when | Sync | Length | Direction |
| --- | --- | --- | --- | --- |
| `hero_warden_sword-swing` ×3 | **Sword Swing** (basic attack). 0.5 s swing, the hit lands 0.2 s in. | Start of the swing | 0.15–0.2 s | Short blade whoosh |
| `hero_warden_sword-hit` ×3 | Sword Swing connects | At impact | 0.15 s | Copper blade bite. Plays with the target's hit sound. |
| `hero_warden_tempered-windup` | **Tempered Strike**. A heavy overhead blow against bosses. Embers glow during a 0.5 s windup. | Start of the skill | 0.4–0.5 s | Rising forge heat: crackling embers, metal heating up |
| `hero_warden_tempered-impact` | Tempered Strike lands (1.8× damage) | At impact | 0.4–0.6 s | Huge hammer-on-anvil slam with an ember burst. The Warden's biggest hit. |
| `hero_warden_sweeping-cut` | **Sweeping Cut**. A wide arc that hits every enemy in reach, leaving a low teal arc trail. | Impact (0.29 s in) | 0.3–0.4 s | Long, wide whoosh with a clean ringing edge |
| `hero_warden_lantern-guard` | **Lantern Guard**. A copper shield rises when a heavy enemy attack comes. It cuts the next hit by 40% for 1.5 s. | When the shield rises | 0.3 s | Shield snapping up plus a warm lantern hum |
| `hero_warden_lantern-guard-block` | Lantern Guard absorbs that hit (the shield flashes gold) | At the block | 0.3 s | Heavy clang with a gold shimmer |

### Wizard: purple-hooded mage with a wand (P1)

| File | Plays when | Sync | Length | Direction |
| --- | --- | --- | --- | --- |
| `hero_wizard_fireball-cast` ×3 | **Fireball** (basic). The flame leaves the wand. | At release | 0.2 s | Small fiery "fwoomp" |
| `hero_wizard_fireball-impact` ×3 | The fireball hits | At contact | 0.2–0.3 s | Small fire burst |
| `hero_wizard_channel` loop | The Wizard channels a cast bar, 2–3.5 s before Firebolt or Storm Rain. Can be cut short. | While channeling | 1–2 s loop | Low arcane hum building tension. Must loop seamlessly. |
| `hero_wizard_firebolt-cast` | **Firebolt** releases. A fast orange lance of flame. | At release | 0.3 s | Sharper, hotter, faster than the fireball. A "zhhhwip". |
| `hero_wizard_firebolt-impact` | Firebolt hits | At contact | 0.3–0.4 s | Hard fire explosion |
| `hero_wizard_storm-mark` | **Storm Rain**. A blue magic circle marks a 3×3 area and warns for 0.45 s. | When the circle appears | 0.45 s | Icy magical charge-up, ominous |
| `hero_wizard_storm-volley` ×3 | Hailstones crash down. 3 volleys, 0.29 s apart. | Each volley | 0.25–0.3 s | Cluster of ice shards smashing. Each volley is a separate play. |
| `hero_wizard_arcane-ward` | **Arcane Ward**. A violet barrier forms when the Wizard drops below 50% HP and lasts 5 s. | When it forms | 0.5 s | Shimmering glassy dome forming |

### Priest: healer with a holy wand (P1)

| File | Plays when | Sync | Length | Direction |
| --- | --- | --- | --- | --- |
| `hero_priest_spark-cast` ×3 | **Sacred Spark** (basic). A consecrated flame bolt. | At release | 0.2 s | Gentle holy "fwip", softer than the Wizard's fireball |
| `hero_priest_spark-impact` ×3 | The spark hits | At contact | 0.2 s | Small bright burst |
| `hero_priest_mend-release` | **Mend**. A healing mote flies to the most injured ally (0.26 s flight). | At release | 0.25 s | Airy rising whoosh with a chime |
| `hero_priest_mend-land` | The mote reaches the ally: a ring plus rising motes, green "+N" | On arrival | 0.5–0.7 s | Warm, soothing heal chord. Bigger than `combat_heal`. |
| `hero_priest_radiant-windup` | **Radiant Bolt**. A gold holy cross appears over the target during windup. | When the cross appears | 0.3–0.4 s | Angelic choir swell, short |
| `hero_priest_radiant-impact` | Radiant Bolt hits (extra damage vs undead), and the cross flashes | At contact | 0.4 s | Bright holy strike, a "shing" with a choir tail |
| `hero_priest_sanctuary` | **Sanctuary**. A gold shield wraps an ally about to take a heavy hit (lasts 2.5 s). | When it forms | 0.4 s | Warm golden bell plus a shield hum |

### Bard: lute player with sonic attacks (P2)

| File | Plays when | Sync | Length | Direction |
| --- | --- | --- | --- | --- |
| `hero_bard_sound-wave` ×3 | **Sound Wave** (basic). Strums and launches a cyan-gold sonic pulse. | At release (0.21 s in) | 0.25 s | A plucked lute chord with a "woom" push. Vary the chord across the 3 versions. |
| `hero_bard_sound-wave-impact` ×3 | The pulse hits | At contact | 0.15 s | Soft sonic thump |
| `hero_bard_battle-song` | **Battle Song**. The party gets +20% attack and cast speed for 5 s, with a music ring on each ally. | At release (0.2 s in) | 0.8–1.2 s | Short heroic lute flourish, upbeat. A 3–5 note riff. |
| `hero_bard_discord` | **Discord**. A violet sour-note projectile. | At release (0.18 s in) | 0.3 s | Detuned, harsh string scrape |
| `hero_bard_discord-impact` | Discord hits, and the enemy deals 15% less damage for 4 s | At contact | 0.4 s | Dissonant clash, wobbling |
| `hero_bard_inspiring-aura` | **Inspiring Aura** (passive). A small shield on every ally at the start of each wave. | Wave start | 0.5–0.7 s | Gentle uplifting strum with a shimmer |

### Merchant: greedy trader with a two-handed greataxe (P2)

| File | Plays when | Sync | Length | Direction |
| --- | --- | --- | --- | --- |
| `hero_merchant_axe-swing` ×3 | **Two-Handed Axe Swing** (basic). A heavy overhead chop. | Start of the swing | 0.2 s | Heavy, slow whoosh |
| `hero_merchant_axe-hit` ×3 | The axe lands | At impact (0.2 s in) | 0.2 s | Deep chunky chop |
| `hero_merchant_appraise` | **Appraise Weakness**. A glint and a gold crack reticle mark the toughest enemy for 5 s. | At release | 0.4 s | "Ka-ching" appraisal: a price-tag snap, a magnifier ting, a coin flick |
| `hero_merchant_appraise-spark` ×3 | A hit lands on the marked enemy (gold spark) | At impact | 0.15 s | Small coin "tink", quiet |
| `hero_merchant_coin-burst` | **Coin Burst**. A gilded axe slam with a ground shockwave. Nine coins rain down over 0.35 s and the target is stunned. | At impact | 0.6–0.9 s | Slam plus a shockwave plus a cascade of coins jingling down |
| `hero_merchant_greed-pop` | **Greed is Good** (passive). A coin-and-sparkle pop over the Merchant when loot drops. | On the drop | 0.4 s | Cheerful coin "bling" |

### Rogue: hooded dual-dagger assassin (P2)

| File | Plays when | Sync | Length | Direction |
| --- | --- | --- | --- | --- |
| `hero_rogue_dagger-slash` ×3 | **Dagger Slash** (basic). A very fast thrust, 0.28 s clip. | At impact (0.115 s in) | 0.1–0.15 s | Thin, quick blade swish and stab. Very short. |
| `hero_rogue_backstab-blink` | **Backstab**. The Rogue blinks behind the weakest enemy. | Start of the skill | 0.2 s | Shadowy "shff" teleport |
| `hero_rogue_backstab-hit` | The backstab lands (1.5× damage) | At impact (0.16 s in) | 0.25 s | Vicious stab, a meaty puncture |
| `hero_rogue_twin-strike` ×3 | **Twin Strike**. Two thrusts, 0.14 s apart; each one plays this sound. | Each thrust | 0.1 s | Crisp steel stab, slightly higher than Dagger Slash |
| `hero_rogue_evasion` | **Evasion** (passive). After a crit the Rogue takes 20% less damage for 2 s. | On trigger | 0.3 s | Quick airy dodge whoosh with a shimmer |

### Ninja: female ranged shuriken thrower (P2)

| File | Plays when | Sync | Length | Direction |
| --- | --- | --- | --- | --- |
| `hero_ninja_shuriken-throw` ×3 | **Shuriken Throw** (basic) | At release (0.245 s in) | 0.15 s | Fast spinning "whsst" |
| `hero_ninja_shuriken-hit` ×3 | A shuriken hits (steel spark) | At contact | 0.1 s | Sharp metallic "tchk" |
| `hero_ninja_shuriken-fan` | **Shuriken Fan**. 3 shurikens at once with a cyan flash. Each one also plays the hit sound. | At release | 0.25 s | Triple spinning whoosh |
| `hero_ninja_shadow-star-throw` | **Shadow Star**. A big violet spinning star thrown at the weakest enemy. | At release | 0.3 s | Deep, menacing spinning hum |
| `hero_ninja_shadow-star-impact` | Shadow Star hits (1.6× damage plus bleed) | At contact | 0.35 s | Dark violet burst with a slicing edge |
| `hero_ninja_bleed-tick` ×3 | Bleed damage ticks once a second for 3 s | Each tick | 0.1 s | Tiny wet drip or slice. **Very quiet.** |
| `hero_ninja_smoke-veil` | **Smoke Veil**. A smoke puff, she vanishes, moves back 1 tile and reappears in a second puff about 0.2 s later. | Departure puff | 0.4 s | Smoke-bomb "poof" with a whoosh. One file covers both puffs. |

### Brawler: bare-knuckle fighter with iron bracers (P2)

| File | Plays when | Sync | Length | Direction |
| --- | --- | --- | --- | --- |
| `hero_brawler_punch` ×3 | **Jab Cross** (basic, 2 punches 0.1 s apart). Also used by Flurry of Blows (3 punches). Plays once per punch. | Each punch | 0.08–0.12 s | Tight, snappy punch. Must sound good played 3 times quickly. |
| `hero_brawler_spinning-kick` | **Spinning Kick**. Hits all nearby enemies, interrupts their attacks, leaves a dust arc. | At impact (0.23 s in) | 0.35 s | Whirling whoosh plus a heavy kick thud plus a dust scuff |
| `hero_brawler_counter` | **Counter Stance**. Every 3rd hit taken, he counter-punches instantly. | At impact | 0.2 s | Sharp parry clap and punch, "ha!" energy without a voice |

### Crusader: holy knight with a mace and kite shield (P2)

| File | Plays when | Sync | Length | Direction |
| --- | --- | --- | --- | --- |
| `hero_crusader_mace-strike` ×3 | **Mace Strike** (basic) | At impact (0.25 s in) | 0.2 s | Blunt, heavy flanged-mace thud with a metal ring |
| `hero_crusader_enrage-call` | **Enrage Call**. A taunt ring pulses out and enemies get an anger icon for 3.75 s. | At release (0.36 s in) | 0.6–0.8 s | Shield bash plus a deep war-horn or shout-like blast. No real words. |
| `hero_crusader_smite` | **Judgement Smite**. A holy overhead mace slam with a long windup. | At impact (0.355 s in) | 0.5–0.7 s | Huge holy slam: a church-bell strike and a thunderous crack |
| `hero_crusader_bastion` | **Bastion of Faith**. A golden ward forms below 40% HP. | Ward forms | 0.5 s | Rising holy shield, organ-like swell |
| `hero_crusader_bastion-loop` loop | The ward stays up (up to 6 s) | While active | 1–2 s loop | Very quiet holy hum (optional) |

### Gunner: female marksman with a flintlock carbine (P2)

| File | Plays when | Sync | Length | Direction |
| --- | --- | --- | --- | --- |
| `hero_gunner_carbine-shot` ×3 | **Carbine Shot** (basic). Muzzle flash and smoke. | At release (0.28 s in) | 0.3 s | Flintlock crack with a powdery puff. Not too loud, since it repeats often. |
| `hero_gunner_bullet-hit` ×3 | The bullet hits | At contact | 0.1 s | Small hard impact |
| `hero_gunner_buckshot` | **Buckshot Blast**. A cone hitting up to 3 enemies with knockback. | At release (0.3 s in) | 0.5 s | Big shotgun boom with scattered pellet whizzes |
| `hero_gunner_ap-round` | **Armor-Piercing Round**. A long aim, then a heavy shot that ignores shields. | At release (0.385 s in) | 0.5 s | Deep, punchy, high-caliber crack with a metallic zing |
| `hero_gunner_ap-impact` | The AP round hits | At contact | 0.3 s | Metal-piercing "ptank" |
| `hero_gunner_reload` | **Quick Reload** (passive). Every 4th shot she reloads, and the lock glints. | Reload click (0.24 s in) | 0.4 s | Mechanical click-clack plus a ramrod. Satisfying. |

### Archer: not playable yet (P3)

| File | Plays when | Length | Direction |
| --- | --- | --- | --- |
| `hero_archer_bow-draw` | Nocking an arrow | 0.3 s | Wood creak and string tension |
| `hero_archer_arrow-release` ×3 | Arrow fired | 0.2 s | String twang and whoosh |
| `hero_archer_arrow-hit` ×3 | Arrow lands | 0.1 s | "Thunk" |
| `hero_archer_pinning-shot` | A teal arrow that slows the target (slow ring at its feet) | 0.4 s | Thunk plus a sticky, binding sound |
| `hero_archer_piercing-shot` | An amber arrow that goes through several enemies | 0.4 s | Powerful twang plus a long piercing whoosh |
| `hero_archer_quickstep` | A quick backstep with dust | 0.25 s | Light dash scuff |

---

## 3 · Monsters

Monster attacks have a windup and then a hit. The attack sound starts at the swing, and the target's hit sound (from section 1) plays at impact.

| File | Monster | Plays when | Length | Direction |
| --- | --- | --- | --- | --- |
| `monster_skeleton_swipe` ×3 | Crypt Skeleton (P1) | Claw swipe start (hit at 0.25 s) | 0.2 s | Dry, rattly bone swish |
| `monster_skeleton_death` | Crypt Skeleton | Collapses | 0.5–0.7 s | Pile of bones clattering to the floor |
| `monster_zombie_attack` ×3 | Zombie (P1) | Slam start (hit at 0.29 s) | 0.3 s | Groaning lunge, wet and heavy |
| `monster_zombie_death` | Zombie | Collapses | 0.6 s | Moaning slump, a wet thud |
| `monster_slime_attack` ×3 | Slime (P1) | Hop attack (hit at 0.265 s) | 0.25 s | Bouncy, gooey "blorp" |
| `monster_slime_death` | Slime | Melts | 0.5 s | Splattering deflate |
| `monster_bat_attack` ×3 | Bat Familiar (P1) | Bite dive (hit at 0.2 s) | 0.2 s | Leathery flap plus a high screech |
| `monster_bat_death` | Bat Familiar | Falls | 0.4 s | Squeak and flutter down |
| `monster_bat_flap` loop | Bat Familiar | While hovering (optional) | 0.3–0.5 s loop | Soft wingbeats, very quiet |
| `monster_earthlime_attack` ×3 | Earthlime, a mud slime (P2, Emberstead Fields) | Hop attack | 0.25 s | Muddier, heavier version of the slime |
| `monster_earthliar_attack` ×3 | Earthliar, a sandy bat (P2, Fields) | Bite dive | 0.2 s | Drier, dustier bat screech |
| `monster_treant_attack` ×3 | Treant (P2, Fields) | Branch claw (hit at 0.255 s) | 0.3 s | Creaking wood swing, leaves rustling |
| `monster_treant_death` | Treant | Collapses | 0.7 s | Splintering, cracking timber |
| `monster_serpent_bite` | Two-Headed Serpent (P2, boss) | Bite (hit at 0.27 s) | 0.3 s | Hissing snap of fangs |
| `monster_serpent_windup` | Two-Headed Serpent | A ground sigil marks the cone for 0.9 s before the breath | 0.9 s | Deep inhale plus a rising hiss |
| `monster_serpent_fire-breath` | Two-Headed Serpent | Fire Breath cone released | 0.8–1 s | Roaring flame jet |
| `monster_serpent_ice-cone` | Two-Headed Serpent | Ice Cone released | 0.8–1 s | Freezing blast, crackling frost |
| `monster_serpent_death` | Two-Headed Serpent | Dies | 1 s | Double death hiss and a heavy coil collapse |
| `monster_boss_roar` | Mini-bosses (Skeleton Guard, Slime Brute, Grave Sentinel and others) and **The Crypt Sovereign** (giant zombie MVP) | When the boss wave enters | 1–1.5 s | Deep, threatening roar. Pitched down for the Sovereign. |
| `monster_boss_death` | Same bosses | Final boss dies | 1–1.5 s | Big collapse with a dramatic tail |
| `monster_regent_slam` | Hollow Regent (P3, not in game yet) | Censer slam | 0.4 s | Heavy chain-and-censer smash |
| `monster_regent_sigil` | Hollow Regent | A violet fire sigil warns, then erupts | 1 s | Ominous chant swell, then a flame burst |

Mini-bosses reuse their normal kit sounds pitched lower. I'll handle the pitch in code.

---

## 4 · Battle flow (P1)

| File | Plays when | Length | Direction |
| --- | --- | --- | --- |
| `battle_wave-start` | A wave of enemies enters ("Wave 1 of 3") | 0.6–1 s | Short drum hit or horn: "here they come" |
| `battle_boss-wave` | The mini-boss wave or MVP battle starts | 1–1.5 s | Heavier, darker version of wave start |
| `battle_wave-cleared` | A wave is defeated | 0.5–0.8 s | Short positive sting |
| `battle_victory` | The level is cleared | 2–3 s | Triumphant fanfare, lantern-warm |
| `battle_defeat` | The whole party is wiped out | 2–3 s | Somber descending phrase |
| `battle_troops-leave` | After victory, the party walks out through the arch | 0.5 s | Soft footsteps fading (optional) |

---

## 5 · Workers

### Miner: mines crystals after a dungeon is cleared (P1)

| File | Plays when | Sync | Length | Direction |
| --- | --- | --- | --- | --- |
| `worker_miner_pick-hit` ×3 | The pickaxe strikes a crystal. 0.76 s swing, impact at 0.49 s. | At impact | 0.2 s | Bright crystalline chink with a rock tick |
| `worker_miner_crystal-break` | The crystal shatters (after 3 hits) | When it breaks | 0.5 s | Glassy shatter, magical sparkle |
| `worker_miner_pickup` | A crystal icon flies into the miner's bag | Icon lands | 0.2 s | Small collect "pling" |
| `worker_miner_unload` | The miner unloads crystals at the entrance (5 s) | Start of unloading | 0.5 s | Crystals clinking into a crate |
| `worker_miner_unload-done` | Unloading finishes and crystals are banked | End of unloading | 0.3 s | Satisfying "deposited" chime |
| `worker_miner_deploy` | The player presses **Deploy miners** | On click | 0.5 s | Pickaxe on shoulder plus boots: "off to work" |
| `worker_crystal-respawn` | A new crystal grows back (every 60 s) | On spawn | 0.6 s | Soft magical crystallizing shimmer |
| `worker_mining-complete` | The 3-minute timer ends: "Dungeon completely conquered" | Results show | 1.5–2 s | Rewarding fanfare, smaller than victory |

### Farmer: works the Herb Field and Oak Grove in town (P2)

| File | Plays when | Sync | Length | Direction |
| --- | --- | --- | --- | --- |
| `worker_farmer_plant` ×3 | Scatters seeds (seeds land at 0.38 s) | When the seeds land | 0.3 s | Light seed patter on soil |
| `worker_farmer_chop` ×3 | Axe hits an oak (impact at 0.54 s) | At impact | 0.25 s | Classic wood chop "tok" |
| `worker_farmer_harvest` | Cuts a grown herb | At impact | 0.25 s | Leafy snip and rustle |
| `worker_farmer_tree-fall` | The oak becomes logs | When the tree falls | 0.6 s | Creak plus a soft wooden crash. Small and cute, not epic. |
| `worker_item-collect` | An herb or log is collected and banked | On pickup | 0.2 s | Soft "pop" collect |

### Fisherman (P2)

| File | Plays when | Length | Direction |
| --- | --- | --- | --- |
| `worker_fisher_cast` | Casts the line | 0.4 s | Rod whip and line zip |
| `worker_fisher_splash` | The hook lands in water | 0.3 s | Small "plip" splash |
| `worker_fisher_bite` | A fish bites (the catch wiggles for 1.44 s) | 0.3 s | Tug plus a splashy flick |
| `worker_fisher_reel` loop | Reeling in | 0.5–1 s loop | Reel clicking |
| `worker_fisher_catch` | The fish is caught and stowed | 0.4 s | Wet flop plus a reward ding. A gold salmon could use a sparkle variation: `worker_fisher_catch-gold`. |

---

## 6 · Home raid (P2)

| File | Plays when | Length | Direction |
| --- | --- | --- | --- |
| `raid_hall-hit` ×3 | Monsters hit the Town Hall during a raid | 0.2 s | Wooden and stone impact on a building |
| `raid_hall-regen` | The Town Hall heals back to full | 0.6 s | Warm restoring chime |

---

## 7 · Interface (P1)

Keep UI sounds short, soft and consistent. They'll be heard constantly.

| File | Plays when | Length | Direction |
| --- | --- | --- | --- |
| `ui_button-click` | Any normal button | 0.05–0.1 s | Soft wooden or leather click |
| `ui_modal-open` | A window opens (Status, Skill Troops, Choose dungeon, Bag, Shop) | 0.2 s | Parchment or book opening |
| `ui_modal-close` | A window closes | 0.15 s | Softer, reversed feel |
| `ui_tab-switch` | Switching troop tabs | 0.08 s | Light page flick |
| `ui_error` | Not enough Marks or crystals, or a locked level | 0.2 s | Dull "nope" thunk, not harsh |
| `ui_marks-gain` | Grave Marks are credited (+10) | 0.4 s | Bronze coins clinking |
| `ui_crystal-gain` | Crystals are added to the inventory | 0.4 s | Crystal chimes |
| `ui_buy` | An item is bought in the shop | 0.4 s | Coin purse plus a "ka-ching" |
| `ui_equip` | Equipping gear | 0.3 s | Leather and metal fitting on |
| `ui_train` | **Train**: 10 Marks for 25 XP | 0.4 s | Effort plus a rising XP tick |
| `ui_level-up` | The player level goes up | 1–1.5 s | Bright, proud level-up jingle. One of the most rewarding sounds. |
| `ui_stat-point` | Spending a stat point (+) | 0.2 s | Solid upgrade "thunk-ding" |
| `ui_skill-upgrade` | A skill upgraded with crystals | 0.6 s | Magical power-up chime with a crystal flavor |
| `ui_level-select` | Picking a dungeon level / **Start expedition** | 0.5 s | Gate or door opening, lantern flicker |
| `ui_level-unlock` | A new dungeon level unlocks | 0.8 s | Lock clicking open plus a short chime |
| `ui_travel` | Travelling between maps (Home, Lanternhold, Fields, Crypt) | 0.5 s | Soft whoosh and footsteps or wind |
| `ui_pause` / `ui_resume` | Pause and Resume | 0.15 s each | Down tone and up tone |

### Home and town builder (P2)

| File | Plays when | Length | Direction |
| --- | --- | --- | --- |
| `build_place` | Placing a building or decoration | 0.3 s | Wooden thunk and dust settle |
| `build_move` | Picking up a piece to move it | 0.2 s | Light lift |
| `build_remove` | Removing a piece | 0.3 s | Reverse thunk, slightly hollow |
| `build_expand` | Expanding the buildable area | 0.6 s | Ground rumble plus a positive chime |

---

## 8 · Optional extras (P3, nice to have)

| File | What | Length | Direction |
| --- | --- | --- | --- |
| `step_armor` ×3 | Footstep for armored troops (Warden, Crusader) | 0.1 s | Metal-boot step, very quiet |
| `step_cloth` ×3 | Footstep for light troops (casters, Rogue, Ninja) | 0.1 s | Soft step |
| `step_bone` ×3 | Skeleton footstep | 0.1 s | Bony click |

---

## Checklist

- **P1** (please do first): sections 1, 2 (Warden, Wizard, Priest), 3 (Skeleton, Zombie, Slime, Bat, boss roar and death), 4, 5 (Miner) and 7 (without the builder).
- **P2:** the other heroes, the Fields monsters and the Serpent, the Farmer and Fisherman, the home raid and the builder.
- **P3:** Archer, Hollow Regent and footsteps.

Send the files in folders matching the sections (`combat/`, `heroes/`, `monsters/`, `battle/`, `workers/`, `raid/`, `ui/`, `build/`, `extras/`).

If something in a description doesn't make sense, or you have a better idea for how something should sound, go for it and tell me. These descriptions are suggestions, not rules.
