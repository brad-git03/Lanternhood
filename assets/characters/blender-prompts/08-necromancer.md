# GPT Astra 6.3 Prompt · Necromancer (Eerie Hover-Glide & Clawed Death-Caller)

Build the **full Necromancer kit + all 8 equippable 3D dark codices** using our locked Blender-to-pixel-art pipeline (`ortho` 2:1 isometric camera, `BLENDER_EEVEE_NEXT`, `filter_size = 0.01`, `taa_render_samples = 1`, `CONSTANT` stepped toon shading, crisp 1 px `#140d10` outline, `Holdout` body occlusion for codex overlays, and `se / sw / nw / ne` row order).

Channel a **sinister, eerie Death-Caller / Lich-Acolyte**: dark hooded robes with a haunting **low hover-glide walk**, holding a cursed dark codex low in one hand while the free **clawed hand rips upward to raise skeletons, snaps downward to detonate corpses, and phases ethereally on `spectral-passage`** — unmistakably darker and creepier than Aegis Sage!

---

## 1. Visual Reference & Character Design
Inspect these local reference files first:
- `assets/characters/necromancer/modular/necromancer-body-idle-4dir.png` (silhouette, dark hooded necrotic robes, bone/violet trim, and scale inside `64×64`)
- `assets/characters/necromancer/modular/animation-and-equipment.json` (exact `64×64` frame size, `groundAnchor = (32, 53)`, clip timings, and socket schema)
- `assets/characters/necromancer/weapons/<id>/` (the 8 equippable dark codex designs)

Match our existing Necromancer closely:
- **Frame Size & Scale:** **`64 × 64` px** (`ortho_scale = 64`), `groundAnchor = (32, 53)`. Standing height ~39–41 px.
- **Silhouette & Outfit:** Deep charcoal/obsidian hooded necromancer robes with pale bone accents & eerie violet/spectral-green lining, shadowed face with faint glowing eyes under the cowl, tattered lower robe hem (`Hem_L`, `Hem_R`, `Hem_Back` rigged to drift eerily).
- **Codex Rig:** `Bone_Codex` held in `Hand_L` + `Socket_CastHand` on `Hand_R` (free clawed casting hand!).

---

## 2. All 13 Necromancer Actions in `necromancer-rig.blend`
*(Note: To keep authoring fast and cohesive while giving every skill distinct personality, build distinct poses for core actions + skill families below, and export all 13 action names cleanly!)*
Store all actions with `use_fake_user = True`:

1. **`idle`** — `6 frames`, `playback: "loop"`, `durationMs: [190, 160, 185, 160, 185, 160]`
   - Sinister poised stance at `(32, 53)`: slightly hunched, dark codex clutched low at left hip, right clawed hand crooked ominously at chest height, slow floating rise-and-fall in the robe hem.
2. **`walk` (Eerie Hover-Glide!)** — `8 frames`, `playback: "loop"`, `durationMs: [75, 75, 75, 75, 75, 75, 75, 75]`
   - **Haunting low hover-glide:** Feet barely skim the floor with a smooth sinusoidal float (`~2–3 px` hover wave), torso leaning eerily forward, tattered robe hem trailing behind like smoke! Smooth cyclic loop.
3. **`attack` & `soul-bolt`** — `6 frames`, `playback: "once"`, `releaseIndex: 2`, `durationMs: [75, 80, 70, 80, 85, 90]`
   - Whips clawed right hand forward in a sharp **necrotic bolt-hurl at f3 (`index 2`)** while holding the open codex steady.
4. **`cast` & `soul-curse`** — `7 frames`, `playback: "once"`, `durationMs: [80, 85, 85, 80, 85, 90, 90]`
   - Extends clawed hand forward and twists wrist downward in a **malevolent hex-weaving curse gesture** across f3–f5.
5. **`raise-skeleton` & `army-of-the-dead`** — `7 frames`, `playback: "once"`, `durationMs: [80, 90, 95, 90, 85, 90, 95]`
   - Drops hand low toward the earth (f1–f2) → **violently rips clawed hand (and both arms on `army-of-the-dead`) straight skyward across f3–f5** pulling the dead out of the ground as robes billow upward!
6. **`corpse-explosion`** — `7 frames`, `playback: "once"`, `durationMs: [75, 85, 70, 85, 90, 90, 95]`
   - Clenches clawed hand tight in front of face (f1–f2) → **snaps fingers/hand violently open & downward at f3–f4** detonating the corpse with dramatic recoil!
7. **`bone-prison`** — `7 frames`, `playback: "once"`, `durationMs: [80, 85, 85, 85, 85, 90, 90]`
   - Sweeps clawed hand in a tight enclosing upward-clamping cage gesture (f2–f5) trapping the target.
8. **`undead-empowerment`** — `7 frames`, `playback: "once"`, `durationMs: [80, 90, 95, 95, 90, 90, 90]`
   - Lifts the cursed codex high with `Hand_L` while `Hand_R` channels dark energy outward over minions (f2–f5).
9. **`spectral-passage` (Ethereal Phase Dash!)** — `8 frames`, `playback: "once"`, `durationMs: [65, 65, 65, 65, 65, 65, 70, 75]`
   - Leans sharply horizontal in a **ghostly high-speed wraith glide**, arms swept back & hood low, robe tails streaming straight out behind like a phantom!
10. **`death`** — `7 frames`, `playback: "hold-last"`, `durationMs: [80, 95, 100, 105, 110, 115, 0]`
    - Hooded figure collapses downward into an empty-looking crumpled dark shroud on the floor inside `64×64` with codex fallen beside it (f1–f7).

---

## 3. 3D Meshes for Default + All 8 Equippable Dark Codices (Option A)
Create swappable codex collections parented to `Bone_Codex` (stepped `CONSTANT` toon shading):
- `Weapon_default` — Dark obsidian & bone-clasped Necromancer Codex (`necromancer-equipment-*`).
- `Weapon_forgotten-tome` — Tattered dark-gray dusty ancient tome.
- `Weapon_whispering-grimoire` — Deep violet leather grimoire with pale spectral runes.
- `Weapon_bonebound-codex` — Rib-bone clasped ivory & charcoal codex.
- `Weapon_codex-of-the-fallen` — Rusted iron-bound battlefield death ledger.
- `Weapon_phantom-scripture` — Translucent-look ghostly cyan-green floating scripture.
- `Weapon_soulkeepers-codex` — Dark teal & glowing soul-lantern emerald codex.
- `Weapon_testament-of-bones` — Ornate skull-medallion & bleached-bone heavy grimoire.
- `Weapon_necronomicon-covenant-of-the-abyss` — Sinister black-obsidian & vivid glowing crimson-violet abyssal Necronomicon.

---

## 4. Export Spec into `assets/characters/necromancer/source/blender/out/`
Save scripts & rig to `assets/characters/necromancer/source/blender/` (`necromancer.py`, `pack.py`, `necromancer-rig.blend`) and export at **`64 × 64` per frame** (`(64 * framesPerDirection) × 256`) for all 13 actions:
1. `necromancer-body-{action}-4dir.png` — body only, 1 px `#140d10` outline.
2. `necromancer-equipment-{action}-4dir.png` — default codex with `Character_Body` set to **`Holdout`** (`holdout = True`).
3. `necromancer-preview-{action}-4dir.png` — combined preview.
4. All 8 equippable codices: `weapons/{weaponId}/{action}-4dir.png` (with `Character_Body` holdout).
5. `{action}-poses.json` matching `animation-and-equipment.json` + `necromancer-full-kit-preview.gif` (3× nearest-neighbor).
6. Verify exact dimensions `(64 * framesPerDirection) × 256` and zero border clipping.
