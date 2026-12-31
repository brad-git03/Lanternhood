# 00 · 3D-Ready A-Pose Concept Prompt — Vharok, the Abyssal Reaper (`abyssal-reaper` · `200×186`)

**Generator**: Astra GPT 6.3 (or Nano Banana)  
**Purpose**: Feeds into 3D mesh/rig generation → crisp `200×186` cel-pixel boss sheets (`idle 6f`, `walk 8f`, `hurt 4f`, `attack 10f`, `attack-hook 8f`, `attack-guillotine 10f`, `cast 8f`, `phase-transition 8f`, `death 10f`).  
**Attach**: `style-reference-sheet.png`  
**Save output to**: `assets/monsters/abyssal-reaper/source/concept-3d.png`  
**Drop finished Codex sheets into**: `assets/monsters/abyssal-reaper/codex/` (`abyssal-reaper-{idle,walk,hurt,attack,attack-hook,attack-guillotine,cast,phase-transition,death}-4dir.png`)

---

## Prompt (Copy & Paste into Astra GPT 6.3)

```text
Create a clean, high-resolution, full-body 3D-modeling concept sheet of a single fantasy RPG raid boss character: Vharok, the Abyssal Reaper.

POSE & FRAMING (STRICT — REQUIRED FOR 3D AUTO-RIGGING):
- Single character only, centered, full body visible from horned hood/crown to armored greaves/boots with margin around all edges.
- Strict front-facing orthographic view, standing upright in a symmetrical neutral A-POSE:
  - Both long armored reaper arms angled ~35 degrees downward and clearly separated away from the torso (right hand gripping a massive curved obsidian war-scythe held cleanly outward to the right away from the body, OR empty clawed gauntlets with the scythe modeled separately so rigging is 100% clean).
  - Both heavy armored legs straight and slightly apart (clear gap between thighs, knees, and boots; shredded dark reaper mantle hangs cleanly behind without fusing the legs).
- NO perspective distortion, NO floating dark smoke/purple aura/particles, NO ground platform, NO cast shadow.

CREATURE DESIGN — Vharok, the Abyssal Reaper (Endgame Shadow Boss, 200x186 pixel scale):
- Proportions: Towering, terrifying armored abyssal grim-reaper silhouette with huge sweeping jagged pauldrons, gaunt broad-shouldered skeletal armor, and monumental presence readable at 200x186 pixel scale.
- Head: Deep angular midnight-slate reaper cowl/hood with curved dark-iron horns piercing the hood, shadowed skull-mask face, and piercing glowing violet-crimson eyes.
- Torso & Shoulders: Layered obsidian-black rib-plate cuirass with a glowing abyssal-violet rune slit down the sternum, oversized asymmetrical-trimmed spiky obsidian pauldrons, tattered dark indigo-charcoal mantle.
- Weapon & Limbs: Long articulated obsidian-clawed gauntlets; massive curved crescent obsidian-and-bone war-scythe with a jagged hooked inner edge; heavy dark-iron greaves and clawed armored boots.

SHADING & TEXTURE (CRITICAL FOR CLEAN 3D-TO-PIXEL CONVERSION):
- Clean stylized 3D game-asset / hand-painted matte clay-cel aesthetic with bold sculpted armor edges and clear silhouette breaks (avoid noisy smoke, blurred shadows, or mirror gloss).
- Even, soft, flat studio lighting with NO harsh dark shadows baked onto the character.
- Palette: deep obsidian-charcoal armor, midnight indigo-slate tattered cloak, weathered pale bone trim & scythe spine, sharp glowing abyssal-violet/magenta rune accents and eyes.
- Solid flat pure light-gray/white background (#F4F4F4), zero text, zero labels, zero vignette.
```

---

## Body-Only Animation Direction (NO Baked VFX / NO Shadow Trails, Smoke, or Shockwaves)

> **STRICT RULE**: Animate **body & skeleton mechanics ONLY** — zero violet slash arcs, zero dark smoke, zero abyssal portals, zero ground cracks. In-game VFX overlays trigger separately on `impactIndex` / `releaseIndex`.

- **`idle` (6f loop)**: Towering predatory stillness — spiked pauldrons rise slowly on F2–F4, horned hood dips menacingly, war-scythe held angled across/beside body with subtle grip shift, tattered cloak sways gently.
- **`walk` (8f loop)**: Ominous stalking reaper stride — F1 right armored boot plants firm → F2 heavy glide/settle → F3–F4 left leg steps forward while scythe trails low-right and cloak streams behind → F5 left boot plants → F6 settle → F7–F8 right leg steps through into F1.
- **`hurt` (4f once)**: F1 sharp armored flinch back (left gauntlet raises defensively) → F2 brief stagger back, head dips → F3 plants boot to absorb force → F4 snaps back into menacing guard.
- **`attack` (10f once · `impactIndex: 4` = F5) — *Attack 1 · Two-Handed Abyssal Scythe Cleave*** *(wide sweeping horizontal reap)*:
  - **F1**: Menacing two-handed scythe guard.
  - **F2–F3**: Twists torso hard right, swinging the massive war-scythe high and wide behind the right shoulder with both gauntlets.
  - **F4**: Coiled apex windup — shoulders fully cocked back, scythe blade poised high-right, lead foot planted.
  - **F5 (IMPACT)**: Whipping diagonal-horizontal reaping cleave — drives the scythe blade in a massive wide arc from high-right all the way across to low-left in front of the body, torso hunched violently into the swing.
  - **F6–F7**: Heavy follow-through hold — scythe extended far left, tattered cloak sweeping around with momentum.
  - **F8–F10**: Twirls/draws the scythe back across torso and rises cleanly into F1 guard.
- **`attack-hook` (8f once · `impactIndex: 3` = F4) — *Attack 2 · Reverse Scythe Hook & Yank*** *(gap-closing pull/hook)*:
  - **F1**: Ready guard.
  - **F2–F3**: Lunges forward extending both arms and thrusting the scythe shaft straight out toward the target, angled so the curved inner blade hooks behind the target.
  - **F4 (IMPACT)**: Violent backward yank — pulls elbows hard back to ribs, jerking the hooked scythe blade sharply inward toward its own chest while leaning back on rear boot.
  - **F5–F6**: Heavy pull-through hold with torso leaned back and scythe hooked tightly across front.
  - **F7–F8**: Steps forward cleanly into F1 ready guard.
- **`attack-guillotine` (10f once · `impactIndex: 4` = F5) — *Attack 3 · Leaping Overhead Guillotine Chop*** *(vertical crusher with air-hang telegraph)*:
  - **F1**: Ready guard.
  - **F2**: Drops into a deep predatory crouch gripping the war-scythe with both gauntlets low across knees.
  - **F3–F4**: Springs slightly upward off the ground (3–5px lift), lifting the massive war-scythe straight vertically overhead behind its horned hood, cloak flaring beneath (unmistakable vertical telegraph).
  - **F5 (IMPACT)**: Crashes back down onto both armored boots, driving the scythe blade straight vertically down into the stone in front of its feet with torso crunched low.
  - **F6–F7**: Heavy blade-buried ground hold while cloak settles forward.
  - **F8–F10**: Wrenches the scythe cleanly out of the stone and rises back into F1 guard.
- **`cast` (8f once · `releaseIndex: 4` = F5) — *Abyssal Scythe-Plant & Invocation***:
  - **F1**: Ready guard.
  - **F2–F4**: Drives the scythe butt-end straight down beside right boot while raising the free left clawed gauntlet high skyward, horned hood tilted up.
  - **F5 (RELEASE)**: Clenches left clawed gauntlet downward and thrusts chest/shoulders forward in a commanding dark invocation pose (no spell FX drawn).
  - **F6**: Hold commanding release posture.
  - **F7–F8**: Lifts scythe back into two-handed F1 guard.
- **`phase-transition` (8f once) — *Abyssal Ascension Roar***:
  - **F1**: Guard.
  - **F2–F3**: Drops into a deep predatory crouch, wrapping tattered cloak tight around torso and holding scythe close across knees, head bowed low.
  - **F4–F5 (PEAK)**: Explodes upright to full towering height — flings BOTH arms and scythe wide outward, throws horned head straight back in a silent roar, cloak flaring wide behind.
  - **F6–F7**: Holds towering empowered roar posture.
  - **F8**: Drops smoothly into aggressive F1 combat guard.
- **`death` (10f hold-last)**: F1–F2 violent recoil clutching glowing sternum slit → F3–F4 war-scythe slips from grip and falls to the side → F5–F6 drops onto both armored knees, hood slumping forward → F7–F8 towering armored frame collapses face-down onto the stone → F9 tattered cloak drapes flat → F10 motionless defeated reaper.
