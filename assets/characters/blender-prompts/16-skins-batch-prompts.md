# GPT 6.3 Astra — 16 Character Skins Batch Prompts

All 16 existing character skins reuse their base class's `<class>-rig.blend` armature and actions — **zero weapon re-renders needed** (all existing equippable weapons align automatically!).

Run **one batch at a time** in GPT 6.3 Astra (4 skins per batch). After each batch finishes, ask Antigravity to wire those 4 skins into `assets/characters/<class>/skins/<skin-id>/modular/`.

> **Note:** Wait until `alchemist-rig.blend` is generated before running Batch 4 (`valkyrie-alchemist`).

---

## Batch 1 · Showcase Martial Skins (`raijin-samurai`, `ivory-rogue`, `dragonslayer-dragoon`, `blood-shinobi-ninja`)

```markdown
Following Section 7 of `character-style-bible.md` (**Character Skins Pipeline**), build and export **4 full-costume Blender skins** by reusing each class's existing `<class>-rig.blend` (keeping 100% of existing armatures, actions, frame counts, `frameSize`, `groundAnchor`, camera, and `se / sw / nw / ne` row order so all existing weapons align automatically!).

For each skin below, first inspect `assets/characters/<class>/skins/<skin-id>/<skin-id>-preview.png` (and `README.md` if present), replace materials + sculpt the skin's signature 3D headwear, armor, and cape/accessory meshes onto the existing bones, **hide all weapons**, and export `<skin-id>-body-{action}-4dir.png` (crisp 1 px `#140d10` outline, zero border clipping) + `<skin-id>-animations.gif` (3× nearest-neighbor) into `assets/characters/<class>/skins/<skin-id>/source/blender/out/`:

1. **`raijin-samurai`** (base: `samurai`, `128×96`, 9 actions):
   - Thunder-god samurai: dramatic **floating Raijin ring of mini taiko lightning drums** behind the shoulders, horned storm-oni mask/helm or thunder-crest kasa, deep storm-indigo & radiant electric-gold/cyan armor with unlit `Emission` lightning accents and glowing cyan eyes.
2. **`ivory-rogue`** (base: `rogue`, `96×96`, 10 actions):
   - Regal white-assassin rogue: crisp **ivory-white & pale-silver pointed hood** with bright **gold trim**, pale ivory face mask & flowing split white-and-gold scarf tails, slate-white leather tunic with gilded bronze pauldrons.
3. **`dragonslayer-dragoon`** (base: `dragoon`, `112×96`, 8 actions):
   - Crimson-and-obsidian dragonslayer: jagged **horned black-iron dragon-skull helm** with glowing molten-amber eyes, dark charcoal-obsidian scale plate armor with crimson-ember pauldrons and a tattered fiery-crimson waist cape.
4. **`blood-shinobi-ninja`** (base: `ninja`, `48×48`, 5 actions):
   - Crimson-moon assassin shinobi: dark charcoal-crimson cowl with glowing red eyes, sharp blood-red cheek/oni half-mask, sleek black-and-scarlet shinobi armor wraps, and a long vivid **blood-crimson trailing scarf**.

Verify exact sheet dimensions and zero border clipping for all 4 skins.
```

---

## Batch 2 · Heavy & Agile Combat Skins (`lich-reaper`, `shadow-guardian-crusader`, `chaos-fencer`, `ashfang-brawler`)

```markdown
Following Section 7 of `character-style-bible.md` (**Character Skins Pipeline**), build and export **4 full-costume Blender skins** by reusing each class's existing `<class>-rig.blend` (keeping 100% of existing armatures, actions, frame counts, `frameSize`, `groundAnchor`, camera, and `se / sw / nw / ne` row order!).

Inspect each skin's `<skin-id>-preview.png` and `README.md`, swap materials + sculpt each skin's signature 3D headwear/armor/accessories, **hide all weapons**, and export `<skin-id>-body-{action}-4dir.png` (1 px `#140d10` outline, zero clipping) + `<skin-id>-animations.gif` into `assets/characters/<class>/skins/<skin-id>/source/blender/out/`:

1. **`lich-reaper`** (base: `reaper`, `88×88`, 7 actions):
   - Undead Lich Reaper: **bleached pale-bone skull face** with glowing unlit **spectral-cyan eyes**, jagged tattered dark-teal & bone crown-hood, exposed pale ribcage armor plates over ragged necromantic mantle and spectral-edged tattered shroud.
2. **`shadow-guardian-crusader`** (base: `crusader`, `64×56`, 7 actions):
   - Dark Void Paladin: heavy **obsidian-black & deep-violet horned knight helm** with glowing violet visor slit, dark-iron spike-trimmed plate armor, and a tattered deep-purple/shadow tabard & cape.
3. **`chaos-fencer`** (base: `fencer`, `96×96`, 9 actions):
   - Abyssal Chaos Duelist: asymmetric **crimson-and-black chaos doublet** with glowing violet-magenta arcane cracks/trim, windswept silver/dark hair with a sharp dark-gold half-mask or demon hornlet, and a jagged tattered crimson-black shoulder capelet.
4. **`ashfang-brawler`** (base: `brawler`, `48×48`, 7 actions):
   - Volcanic Beast-Fang Monk: wild spiky **ash-white hair** with a glowing **molten-ember headband** & trailing tails, charred dark-ash sleeveless martial gi with **bone/fang shoulder & belt trophies** and glowing ember tattoo/scar accents on bare arms.

Verify exact sheet dimensions and zero border clipping for all 4 skins.
```

---

## Batch 3 · Caster & Minstrel Skins (`invoker-wizard`, `bishop-priest`, `doom-aegis-sage`, `jester-bard`)

```markdown
Following Section 7 of `character-style-bible.md` (**Character Skins Pipeline**), build and export **4 full-costume Blender skins** by reusing each class's existing `<class>-rig.blend` (keeping 100% of existing armatures, actions, frame counts, `frameSize`, `groundAnchor`, camera, and `se / sw / nw / ne` row order!).

Inspect each skin's `<skin-id>-preview.png` and `README.md`, swap materials + sculpt each skin's signature 3D headwear/costume details, **hide all weapons**, and export `<skin-id>-body-{action}-4dir.png` (1 px `#140d10` outline, zero clipping) + `<skin-id>-animations.gif` into `assets/characters/<class>/skins/<skin-id>/source/blender/out/`:

1. **`invoker-wizard`** (base: `wizard`, `48×48`, 4 actions):
   - Grand Elemental Invoker: **unhooded swept blonde/platinum hair** with a high regal **crimson-and-gold collared arcane cape** (floating tiny elemental orbs optional if inside `48×48` bounds!), ivory-white & deep-royal-blue grand magus robes with ornate gold trim.
2. **`bishop-priest`** (base: `priest`, `48×48`, 4 actions):
   - High Cathedral Bishop: tall sculpted **white-and-gold papal bishop miter hat** with glowing golden cross crest, lavish ivory, crimson-velvet, and gold-brocade cathedral vestments & stole.
3. **`doom-aegis-sage`** (base: `aegis-sage`, `64×64`, 7 actions):
   - Forbidden Doom Scholar: dark **charcoal-obsidian & glowing crimson-rune hooded/horned scholar mantle**, ominous dark-iron circlet with glowing red rune-eye, and tattered dark-violet/crimson arcane coat-tails.
4. **`jester-bard`** (base: `bard`, `48×48`, 6 actions):
   - Court Harlequin Jester: iconic **two-pronged motley jester hat with bouncing gold bells** (`JesterTip_L/R` rigged!), mischievous half-mask, vibrant **harlequin diamond-checkered crimson/gold/purple doublet** with ruffled jester collar & pointed curl-toe shoes!

Verify exact sheet dimensions and zero border clipping for all 4 skins.
```

---

## Batch 4 · Ranged & Specialist Skins (`crystal-archer`, `agent-w-gunner`, `beastmaster-merchant`, `valkyrie-alchemist`)

```markdown
Following Section 7 of `character-style-bible.md` (**Character Skins Pipeline**), build and export **4 full-costume Blender skins** by reusing each class's existing `<class>-rig.blend` (keeping 100% of existing armatures, actions, frame counts, `frameSize`, `groundAnchor`, camera, and `se / sw / nw / ne` row order!).

Inspect each skin's `<skin-id>-preview.png` and `README.md`, swap materials + sculpt each skin's signature 3D headwear/armor/accessories, **hide all weapons**, and export `<skin-id>-body-{action}-4dir.png` (1 px `#140d10` outline, zero clipping) + `<skin-id>-animations.gif` into `assets/characters/<class>/skins/<skin-id>/source/blender/out/`:

1. **`crystal-archer`** (base: `archer`, `48×48`, 4 actions):
   - Crystalline Frost-Prism Ranger: glowing **ice-blue & pale-diamond crystal circlet/hood**, frost-white & sapphire ranger cloak with crystalline shoulder shards, and a crystal-rimmed quiver packed with glowing cyan-fletched arrows.
2. **`agent-w-gunner`** (base: `gunner`, `64×56`, 7 actions):
   - Sleek Spec-Ops Agent W: sharp **dark-noir fedora or tactical visor-goggles** over slicked hair, crisp high-collar **jet-black & crimson-lined secret-agent trenchcoat** with silver tactical harness & glowing red visor glint.
3. **`beastmaster-merchant`** (base: `merchant`, `64×64`, 6 actions):
   - Wild Beastmaster Trader: rugged **wolf/bear-pelt fur hood & fang mantle** draped over the shoulders, warm leather-and-fur frontier coat, tribal bone-clasp cross-belt, and a rugged beast-hide supply satchel.
4. **`valkyrie-alchemist`** (base: `alchemist`, `64×64`, 8 actions — run after `alchemist-rig.blend` is ready):
   - Celestial Valkyrie Alchemist: gleaming **ivory-and-gold winged valkyrie helm** (feathered side wings framing the brow!), radiant white, sky-blue, and gold-trimmed battle-apothecary coat, glowing golden-cyan potion bandolier, and subtle **small folded celestial shoulder wing-accents** inside `64×64`.

Verify exact sheet dimensions and zero border clipping for all 4 skins.
```
