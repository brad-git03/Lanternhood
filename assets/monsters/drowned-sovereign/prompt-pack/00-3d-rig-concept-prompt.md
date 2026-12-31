# 00 · 3D-Ready A-Pose Concept Prompt — Thalassor, the Drowned Sovereign (`drowned-sovereign` · `180×180`)

**Generator**: Astra GPT 6.3 (or Nano Banana)  
**Purpose**: Feeds into 3D mesh/rig generation → crisp `180×180` cel-pixel boss sheets (`idle 6f`, `walk 8f`, `hurt 4f`, `attack 10f`, `attack-thrust 8f`, `attack-maelstrom 10f`, `cast 8f`, `phase-transition 8f`, `death 10f`).  
**Attach**: `style-reference-sheet.png`  
**Save output to**: `assets/monsters/drowned-sovereign/source/concept-3d.png`  
**Drop finished Codex sheets into**: `assets/monsters/drowned-sovereign/codex/` (`drowned-sovereign-{idle,walk,hurt,attack,attack-thrust,attack-maelstrom,cast,phase-transition,death}-4dir.png`)

---

## Prompt (Copy & Paste into Astra GPT 6.3)

```text
Create a clean, high-resolution, full-body 3D-modeling concept sheet of a single fantasy RPG dungeon boss character: Thalassor, the Drowned Sovereign.

POSE & FRAMING (STRICT — REQUIRED FOR 3D AUTO-RIGGING):
- Single character only, centered, full body visible from jagged coral sea-crown to heavy armored boots with margin around all edges.
- Strict front-facing orthographic view, standing upright in a symmetrical neutral A-POSE:
  - Both heavy armored arms angled ~35 degrees downward and clearly separated away from the torso (right hand gripping a massive gilded-and-verdigris abyssal war-trident held cleanly outward to the right away from the body, OR empty clawed gauntlets with the trident modeled separately so rigging is 100% clean).
  - Both heavy armored legs straight and slightly apart (clear gap between thighs, knees, and boots; tattered abyssal-teal kelp war-cloak hangs cleanly behind without fusing the legs).
- NO perspective distortion, NO floating water splashes/bubbles/mist particles, NO ground platform, NO cast shadow.

CREATURE DESIGN — Thalassor, the Drowned Sovereign (Cursed Atlantis Boss, 180x180 pixel scale):
- Proportions: Towering, imposing cursed Atlantean Sea-King silhouette readable at 180x180 pixel scale (broad barnacle-encrusted pauldrons, commanding royal stature, bold sculpted armor shapes matching the chunky clarity of the attached style reference).
- Head: Shadowed sunken-bronze sea-king war-helm crowned with jagged antique-gold and crimson-coral spikes; piercing glowing bioluminescent seafoam-cyan eyes inside the dark visor slit.
- Torso & Shoulders: Layered corroded verdigris-bronze and weathered bleached-marble breastplate with a glowing seafoam-cyan abyssal pearl core set in the chest; massive ridged bronze-and-coral pauldrons; tattered deep abyssal-teal kelp mantle draped behind the shoulders.
- Weapon & Limbs: Heavy bronze-and-marble gauntlets gripping a massive three-pronged gilded abyssal trident; segmented bronze tassets, barnacle-trimmed armored greaves, and heavy sunken-iron sabaton boots.

SHADING & TEXTURE (CRITICAL FOR CLEAN 3D-TO-PIXEL CONVERSION):
- Clean stylized 3D game-asset / hand-painted matte clay-cel aesthetic with bold sculpted armor plates and coral ridges (avoid wet specular mirror reflections or translucent water droplets).
- Even, soft, flat studio lighting with NO harsh dark shadows baked onto the character.
- Palette: corroded verdigris-bronze, weathered sunken ivory-marble, deep abyssal-teal kelp cloak, muted rust-coral crown accents, bright bioluminescent seafoam-cyan eyes & chest/trident core.
- Solid flat pure light-gray/white background (#F4F4F4), zero text, zero labels, zero vignette.
```

---

## Body-Only Animation Direction (NO Baked VFX / NO Water Splashes, Bubbles, or Wave Trails)

> **STRICT RULE**: Animate **body & skeleton mechanics ONLY** — zero water splashes, zero glowing cyan slash arcs, zero whirlpool rings, zero bubbles. In-game VFX overlays trigger separately on `impactIndex` / `releaseIndex`.

- **`idle` (6f loop)**: Heavy drowned-king presence — broad barnacle-crusted shoulders rise slowly on F2–F4, coral-crowned helm tilts slightly, tattered kelp mantle sways subtly, massive abyssal trident held steady in royal war-guard.
- **`walk` (8f loop)**: Commanding heavy seafloor march — F1 right armored boot plants firm → F2 heavy settle → F3–F4 left leg strides forward with trident counterbalance and trailing kelp cloak → F5 left boot plants → F6 settle → F7–F8 right leg steps through into F1.
- **`hurt` (4f once)**: F1 sharp armored flinch back (left gauntlet raises defensively) → F2 brief stagger back, crowned head dips → F3 plants boot to absorb force → F4 snaps back into sovereign guard.
- **`attack` (10f once · `impactIndex: 4` = F5) — *Attack 1 · Abyssal Trident Sweeping Cleave*** *(signature wide horizontal/diagonal slash)*:
  - **F1**: Regal two-handed trident guard.
  - **F2–F3**: Twists broad shoulders hard right, swinging the massive trident shaft high and wide behind the right shoulder with both gauntlets.
  - **F4**: Coiled apex windup — torso cocked back, trident prongs poised high-right, lead boot planted.
  - **F5 (IMPACT)**: Whipping diagonal-horizontal sweeping cleave — drives the three-pronged trident in a wide arc from high-right all the way across to low-left in front of the body; torso crunches violently forward-left.
  - **F6–F7**: Heavy follow-through hold — trident extended far left, tattered kelp mantle sweeping around with momentum.
  - **F8–F10**: Draws trident cleanly back across torso and rises into F1 guard.
- **`attack-thrust` (8f once · `impactIndex: 3` = F4) — *Attack 2 · Riptide Lunge Impale*** *(fast linear piercer)*:
  - **F1**: Ready guard.
  - **F2–F3**: Drops low into a coiled predator's stance, pulling the trident shaft tight back beside the right hip with all three prongs aimed straight horizontally forward at the target.
  - **F4 (IMPACT)**: Explosive forward step-lunge — drives front boot forward and shoots the trident straight out at full horizontal reach, torso leaned aggressively into the skewer.
  - **F5–F6**: Brief impale hold at full extension, cloak streaming behind.
  - **F7–F8**: Wrenches trident sharply back and steps upright into F1 guard.
- **`attack-maelstrom` (10f once · `impactIndex: 4` = F5) — *Attack 3 · Crushing Overhead Trident Slam*** *(heavy telegraphed vertical smash)*:
  - **F1**: Ready guard.
  - **F2–F3**: Grips the trident shaft with BOTH gauntlets and hoists it straight vertically high overhead behind its jagged coral crown.
  - **F4**: Peak towering windup — chest arched back, elbows high, trident held straight overhead (unmistakable heavy telegraph).
  - **F5 (IMPACT)**: Slams the trident prongs straight down vertically into the sunken marble in front of its boots, knees bending deep and shoulders hunched heavily into the crush.
  - **F6–F7**: Heavy trident-planted ground hold while kelp cloak settles forward.
  - **F8–F10**: Wrenches the massive trident back up off the floor and returns to F1 guard.
- **`cast` (8f once · `releaseIndex: 4` = F5) — *Sovereign Trident-Plant & Tide Decree***:
  - **F1**: Guard.
  - **F2–F4**: Drives the trident butt-end straight down beside its right boot like a royal scepter, raises free left gauntlet straight skyward, tilts coral-crowned head up.
  - **F5 (RELEASE)**: Clenches left gauntlet sharply forward/downward in a commanding sovereign decree gesture while chest thrusts forward (no water FX drawn).
  - **F6**: Hold commanding release posture.
  - **F7–F8**: Lifts trident back into two-handed F1 guard.
- **`phase-transition` (8f once) — *Abyssal Trench Ascension Roar***:
  - **F1**: Guard.
  - **F2–F3**: Drops onto one armored knee, pulling tattered kelp mantle tight around torso and bracing trident shaft diagonally across knees, crowned head bowed low.
  - **F4–F5 (PEAK)**: Explodes upright to full towering height — throws BOTH arms and massive trident wide outward, flings coral-crowned head back in a silent drowned-king roar, kelp cloak flaring wide behind.
  - **F6–F7**: Holds towering empowered roar posture.
  - **F8**: Drops smoothly into aggressive F1 combat guard.
- **`death` (10f hold-last)**: F1–F2 violent recoil clutching glowing chest pearl → F3–F4 massive trident slips from gauntlets and crashes to the side → F5–F6 drops onto both armored knees, coral crown tilting forward → F7–F8 towering bronze-and-marble frame crashes face-down onto the sunken floor → F9 tattered kelp cloak drapes flat → F10 motionless defeated Sea-King.
