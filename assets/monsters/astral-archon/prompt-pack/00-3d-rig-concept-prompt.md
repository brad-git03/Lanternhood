# 00 · 3D-Ready A-Pose Concept Prompt — Aurelion, the Astral Archon (`astral-archon` · `180×180`)

**Generator**: Astra GPT 6.3 (or Nano Banana)  
**Purpose**: Feeds into 3D mesh/rig generation → crisp `180×180` cel-pixel boss sheets (`idle 6f`, `walk 8f`, `hurt 4f`, `attack 10f`, `attack-thrust 8f`, `attack-judgement 10f`, `cast 8f`, `phase-transition 8f`, `death 10f`).  
**Attach**: `style-reference-sheet.png`  
**Save output to**: `assets/monsters/astral-archon/source/concept-3d.png`  
**Drop finished Codex sheets into**: `assets/monsters/astral-archon/codex/` (`astral-archon-{idle,walk,hurt,attack,attack-thrust,attack-judgement,cast,phase-transition,death}-4dir.png`)

---

## Prompt (Copy & Paste into Astra GPT 6.3)

```text
Create a clean, high-resolution, full-body 3D-modeling concept sheet of a single fantasy RPG dungeon boss character: Aurelion, the Astral Archon.

POSE & FRAMING (STRICT — REQUIRED FOR 3D AUTO-RIGGING):
- Single character only, centered, full body visible from floating astrolabe halo crown to armored temple boots with margin around all edges.
- Strict front-facing orthographic view, standing upright in a symmetrical neutral A-POSE:
  - Both heavy armored arms angled ~35 degrees downward and clearly separated away from the torso (right hand gripping a towering gilded celestial greatsword held cleanly outward to the right away from the body, OR empty gauntlets with the greatsword modeled separately so rigging is 100% clean).
  - Six layered ivory-and-gold feathered wings fanned symmetrically behind the shoulders (clear silhouette separation from the arms).
  - Both heavy armored legs straight and slightly apart (clear gap between thighs, knees, and boots; starry indigo war-cloak hangs cleanly behind without fusing the legs).
- NO perspective distortion, NO floating light beams/sparkles/particles, NO ground platform, NO cast shadow.

CREATURE DESIGN — Aurelion, the Astral Archon (Holy Astral Temple Boss, 180x180 pixel scale):
- Proportions: Monumental, regal six-winged celestial sovereign silhouette readable at 180x180 pixel scale (broad cathedral-arch pauldrons, commanding armored stature, bold simplified shapes matching the chunky clarity of the attached style reference).
- Head: Smooth alabaster-marble and tarnished-gold winged temple helm crowned by a floating geometric golden astrolabe ring halo; piercing glowing starlight-cyan eyes inside a dark visor slit.
- Torso & Wings: Layered ivory-marble and antique-gold breastplate with a glowing starlight-cyan compass/sun emblem on the sternum; six symmetrical feathered ivory-and-gold wings behind the back; deep starry astral-indigo war-cloak draped from the shoulders.
- Weapon & Limbs: Heavy ornate gold-trimmed gauntlets gripping a towering broad celestial greatsword with a cross-star hilt; segmented ivory-and-gold tassets, armored greaves, and heavy temple sabaton boots.

SHADING & TEXTURE (CRITICAL FOR CLEAN 3D-TO-PIXEL CONVERSION):
- Clean stylized 3D game-asset / hand-painted matte clay-cel aesthetic with bold sculpted armor planes and crisp feather clusters (avoid mirror chrome reflections or wispy lens-flare glow).
- Even, soft, flat studio lighting with NO harsh dark shadows baked onto the character.
- Palette: warm alabaster marble, tarnished antique gold, deep astral indigo cloak, pale cream feathers, crisp glowing starlight-cyan eyes & chest/blade core.
- Solid flat pure light-gray/white background (#F4F4F4), zero text, zero labels, zero vignette.
```

---

## Body-Only Animation Direction (NO Baked VFX / NO Light Beams, Sparkles, or Slash Trails)

> **STRICT RULE**: Animate **body & skeleton mechanics ONLY** — zero holy beams, zero golden slash arcs, zero star particles, zero ground runes. In-game VFX overlays trigger separately on `impactIndex` / `releaseIndex`.

- **`idle` (6f loop)**: Regal celestial poise — six feathered wings breathe gently open/closed 1–2px on F2–F4, floating astrolabe halo bobs subtly, starry cloak shifts, radiant greatsword held steady in noble guard.
- **`walk` (8f loop)**: Commanding armored sovereign march — F1 right boot plants firm → F2 stately settle → F3–F4 left leg strides forward while wings glide smoothly and cloak trails → F5 left boot plants → F6 settle → F7–F8 right leg steps through into F1.
- **`hurt` (4f once)**: F1 sharp armored flinch back (wings flare defensively) → F2 brief stagger back, head dips → F3 plants boot to steady → F4 snaps back into sovereign guard.
- **`attack` (10f once · `impactIndex: 4` = F5) — *Attack 1 · Radiant Greatsword Sweeping Cleave*** *(signature wide slash)*:
  - **F1**: Regal two-handed greatsword guard.
  - **F2–F3**: Pivots shoulders right, hoisting the towering greatsword wide behind the right shoulder while upper wings flare back for counterbalance.
  - **F4**: Coiled apex windup — torso twisted back, blade poised high-right, lead boot braced.
  - **F5 (IMPACT)**: Sweeping diagonal-horizontal sovereign cleave — drives the greatsword in a wide, commanding arc from high-right across to low-left in front of the body; torso snaps forward-left.
  - **F6–F7**: Heavy follow-through hold — blade extended low-left, cloak and wings sweeping forward with momentum.
  - **F8–F10**: Lifts greatsword cleanly back across torso and rises into F1 guard.
- **`attack-thrust` (8f once · `impactIndex: 3` = F4) — *Attack 2 · Starlight Lunge Impale*** *(fast linear piercer)*:
  - **F1**: Ready guard.
  - **F2–F3**: Drops into a low coiled duelist's lunge, tucking wings tight behind back and drawing the greatsword hilt tight to the right hip with the blade pointed straight horizontally forward.
  - **F4 (IMPACT)**: Explosive forward step-lunge — drives front boot forward and shoots the greatsword straight out at full horizontal reach, wings snapping swept back like a dart.
  - **F5–F6**: Brief impale follow-through hold at full extension.
  - **F7–F8**: Retracts blade sharply and steps upright into F1 guard.
- **`attack-judgement` (10f once · `impactIndex: 4` = F5) — *Attack 3 · Six-Winged Overhead Judgement Guillotine*** *(heavy airborne vertical crusher)*:
  - **F1**: Ready guard.
  - **F2**: Drops into a deep spring crouch gripping the greatsword with both gauntlets.
  - **F3–F4**: Beats all six wings downward to hover-leap slightly off the ground (4–6px lift), hoisting the towering greatsword straight vertically overhead behind the floating astrolabe halo (unmistakable vertical telegraph).
  - **F5 (IMPACT)**: Crashes down onto both armored boots, driving the greatsword blade straight vertically into the temple floor in front of its feet with wings flared high and torso crunched low.
  - **F6–F7**: Heavy blade-planted ground hold as cloak settles.
  - **F8–F10**: Wrenches the greatsword free and rises cleanly into F1 guard.
- **`cast` (8f once · `releaseIndex: 4` = F5) — *Astrolabe Decree & Blade Plant***:
  - **F1**: Guard.
  - **F2–F4**: Drives the greatsword tip straight down beside its right boot as a pillar, raises free left gauntlet straight skyward, tilts crowned head up, and fans all six wings wide.
  - **F5 (RELEASE)**: Snaps left gauntlet decisively forward/downward in a sovereign decree gesture while chest thrusts forward (no spell FX drawn).
  - **F6**: Hold commanding release posture.
  - **F7–F8**: Grips greatsword back into two-handed F1 guard.
- **`phase-transition` (8f once) — *Celestial Ascension Roar***:
  - **F1**: Guard.
  - **F2–F3**: Drops onto one armored knee, folding all six wings tightly inward like a cocoon around its torso and bowing crowned head over the greatsword hilt.
  - **F4–F5 (PEAK)**: Explodes upright hovering 2–3px — throws all six wings wide to full span, raises greatsword high in right hand, throws crowned head back in a silent celestial roar.
  - **F6–F7**: Holds towering full-wingspan posture.
  - **F8**: Drops smoothly into aggressive F1 combat guard.
- **`death` (10f hold-last)**: F1–F2 violent armored stagger clutching glowing chest emblem → F3–F4 greatsword slips from gauntlets to the side, floating astrolabe halo tilts and falls → F5–F6 drops onto both knees as all six wings fold limp → F7–F8 crashes forward onto the marble temple floor → F9 starry cloak & wings drape flat → F10 motionless defeated Archon.
