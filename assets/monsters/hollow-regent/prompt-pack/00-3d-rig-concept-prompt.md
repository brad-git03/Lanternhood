# 00 · 3D-Ready A-Pose Concept Prompt — Hollow Regent (`hollow-regent` · `96×96`)

**Generator**: Astra GPT 6.3 (or Nano Banana)  
**Purpose**: Feeds into 3D mesh/rig generation → crisp `96×96` cel-pixel boss sheets (`idle 6f`, `walk 8f`, `attack 10f`, `attack-thrust 8f`, `attack-slam 10f`, `cast 8f`, `death 10f`).  
**Attach**: `style-reference-sheet.png`  
**Save output to**: `assets/monsters/hollow-regent/source/concept-3d.png`  
**Drop finished Codex sheets into**: `assets/monsters/hollow-regent/codex/` (`hollow-regent-{idle,walk,attack,attack-thrust,attack-slam,cast,death}-4dir.png`)

---

## Prompt (Copy & Paste into Astra GPT 6.3)

```text
Create a clean, high-resolution, full-body 3D-modeling concept sheet of a single fantasy RPG boss character: Hollow Regent, the Spectral Undead Crypt Sovereign.

POSE & FRAMING (STRICT — REQUIRED FOR 3D AUTO-RIGGING):
- Single character only, centered, full body visible from jagged iron crown to armored boots/tattered hem with margin around all edges.
- Strict front-facing orthographic view, standing upright in a symmetrical neutral A-POSE:
  - Both armored spectral arms angled ~35 degrees downward and clearly separated away from the torso (right hand gripping an ornate notched royal broadsword angled cleanly outward/downward away from body, OR empty gauntlets so blade can be rigged cleanly).
  - Both armored legs straight and slightly apart (clear gap between thighs, knees, and boots; tattered royal cloak hangs cleanly behind without fusing the legs).
- NO perspective distortion, NO floating ghost flames/wisps, NO ground platform, NO cast shadow.

CREATURE DESIGN — Hollow Regent (Crypt Boss, 96x96 pixel scale):
- Proportions: Regal, imposing undead knight-king silhouette readable at 96x96 pixel scale (broad layered pauldrons, tall jagged crown, bold geometric armor silhouettes matching the chunky clarity of the attached style reference).
- Head: Shadowed hollow iron helm topped with a cracked tarnished-gold royal crown; two eerie pale spectral-cyan eyes glowing inside the dark visor slit.
- Torso & Shoulders: Weathered dark charcoal-iron ribcage breastplate with a faint pale-cyan hollow core behind the ribs, tattered deep royal-burgundy mantle draped over broad spiked iron pauldrons.
- Arms & Legs: Segmented bone-gray and dark-iron gauntlets, tarnished gold royal belt & tassets, heavy dark iron greaves and sabaton boots.

SHADING & TEXTURE (CRITICAL FOR CLEAN 3D-TO-PIXEL CONVERSION):
- Clean stylized 3D game-asset / hand-painted matte clay-cel aesthetic with bold simplified armor planes (avoid noisy metallic mirror reflections or wispy translucent smoke).
- Even, soft, flat studio lighting with NO harsh dark shadows baked onto the character.
- Palette: dark charcoal iron, weathered bone-gray, deep muted royal burgundy cloak, tarnished antique gold crown/trim, pale spectral-cyan eye & core accents.
- Solid flat pure light-gray/white background (#F4F4F4), zero text, zero labels, zero vignette.
```

---

## Body-Only Animation Direction (NO Baked VFX / NO Ghost Flames or Slash Trails)

> **STRICT RULE**: Animate **body & skeleton mechanics ONLY** — zero spectral flames, zero slash arcs, zero purple/cyan mist, zero ground runes. In-game VFX overlays trigger separately on `impactIndex` / `releaseIndex`.

- **`idle` (6f loop)**: Regal menacing hover-stance — broad iron shoulders rise subtly on F2–F4, tarnished crown tilts slightly, tattered burgundy cloak shifts gently, sword held steady at right side.
- **`walk` (8f loop)**: Measured royal undead march — F1 right armored boot plants firm → F2 stately weight settle → F3–F4 left leg strides forward with slight cloak sway and sword arm counterbalance → F5 left boot plants → F6 weight settle → F7–F8 right leg strides through into F1.
- **`attack` (10f once · `impactIndex: 4` = F5) — *Attack 1 · Royal Diagonal Cleave*** *(signature wide slash)*:
  - **F1**: Regal ready guard (sword held low-right).
  - **F2–F3**: Pivots shoulders right, raising the royal broadsword high above the right shoulder with a commanding windup, left clawed gauntlet extended for balance.
  - **F4**: Coiled apex windup — torso twisted back, blade poised high behind shoulder.
  - **F5 (IMPACT)**: Sweeps the broadsword forward and diagonally down across the front in a sharp, decisive royal execution cleave; torso snaps forward-left.
  - **F6–F7**: Heavy follow-through — blade extended low-left, cloak whipping forward with momentum.
  - **F8–F10**: Lifts blade cleanly back across body and straightens into F1 guard.
- **`attack-thrust` (8f once · `impactIndex: 3` = F4) — *Attack 2 · Sovereign Lunge Impale*** *(fast linear piercer)*:
  - **F1**: Ready guard.
  - **F2–F3**: Drops low into a coiled fencer's crouch, pulling the broadsword hilt tight back to the right hip with the blade pointed straight horizontally forward at the target; left arm sweeps back for counterbalance.
  - **F4 (IMPACT)**: Explosive forward step-lunge — drives right boot forward and shoots the broadsword straight out at full horizontal arm extension, torso leaned aggressively forward.
  - **F5–F6**: Brief impale follow-through hold at full reach, cloak trailing behind.
  - **F7–F8**: Pulls blade sharply back and steps upright into F1 guard.
- **`attack-slam` (10f once · `impactIndex: 4` = F5) — *Attack 3 · Crown-Breaker Overhead Guillotine*** *(heavy telegraphed vertical smash)*:
  - **F1**: Ready guard.
  - **F2–F3**: Grips the broadsword hilt with BOTH gauntlets and hoists the blade straight vertically up overhead behind its jagged crown.
  - **F4**: Peak towering windup — chest arched back, elbows high, blade held straight back overhead (unmistakable heavy telegraph).
  - **F5 (IMPACT)**: Slams the broadsword straight down vertically to ground level in front of its boots, knees bending deep and shoulders hunched heavily into the crush.
  - **F6–F7**: Heavy blade-planted ground hold.
  - **F8–F10**: Wrenches the broadsword back up off the stone and returns to F1 guard.
- **`cast` (8f once · `releaseIndex: 4` = F5) — *Sovereign Decree Thrust***:
  - **F1**: Ready stance.
  - **F2–F4**: Draws left clawed hand to hollow chest while raising the broadsword vertically straight skyward in right hand, crowned head tilted up.
  - **F5 (RELEASE)**: Thrusts left clawed hand sharply forward at target while driving sword pommel/blade downward in a commanding royal decree pose (no spell FX drawn).
  - **F6**: Hold commanding release posture.
  - **F7–F8**: Lowers arms smoothly back into F1 guard.
- **`death` (10f hold-last)**: F1–F2 stiff armored recoil backward → F3–F4 drops broadsword to the ground and clutches hollow chest → F5 drops heavily onto one knee → F6–F7 crowned torso topples forward onto the crypt floor → F8 tattered cloak drapes flat → F9–F10 motionless defeated armor heap.
