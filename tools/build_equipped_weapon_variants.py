"""Build outlined equipment icons, mounted weapon sheets, and weapon skill variants."""
import argparse
import colorsys
import json
from pathlib import Path
from os.path import relpath

from PIL import Image, ImageDraw

from build_crusader_assets import SOURCE as CRUSADER_SOURCE, mount, plan
from build_fencer_weapon_assets import make_icon, read_image, write_json


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'assets'
CHARACTERS = ASSETS / 'characters'
ICONS = ASSETS / 'ui/items'
ULTIMATES = ASSETS / 'fx/ultimates'
EQUIPMENT = json.loads((ROOT / 'src/sim/equipment.config.json').read_text(encoding='utf-8'))
OUTLINE = '#171420'

# Two materials per equipped design. The values go from shadow to highlight.
GRIMOIRES = {
    'vellum-grimoire': ('#594033', '#dbc8a3', '#7b5d47', '#ffefcb'),
    'copperbound-grimoire': ('#431e29', '#934548', '#873819', '#ffc386'),
    'runeward-grimoire': ('#281e51', '#6d83c8', '#296c68', '#a5ffee'),
    'aetherbound-grimoire': ('#311d59', '#a270db', '#375e9a', '#d0e8ff'),
    'sanctum-grimoire': ('#123830', '#53a983', '#937741', '#fff2bc'),
    'eternal-aegis-grimoire': ('#2c1949', '#9765ce', '#855125', '#ffe6a2'),
}
FLASKS = {
    'cork-and-twine-sling': ('#193b32', '#8de5b1', '#665026', '#d3a56a'),
    'brass-sling-cradle': ('#3f215e', '#d19eff', '#80501b', '#ffdc79'),
    'alembic-bandolier': ('#2b2b5b', '#9abfff', '#79412d', '#f6a879'),
    'copper-coil-launcher': ('#17486e', '#a0ebff', '#7f3b28', '#ffa973'),
    'philosophers-crucible': ('#531948', '#ff98e6', '#392132', '#b28dbe'),
    'elixir-of-the-last-lantern': ('#652716', '#ffd270', '#5b391b', '#ffe6a0'),
}
BOWS = {
    'frostveil-sinew-recurve': ('#203a59', '#c5f5ff', '#206c97', '#ebfeff'),
    'eagle-eye-composite-greatbow': ('#174738', '#7fdf98', '#876126', '#fff0a1'),
}
CRUSADER = ('iron-kite-flail', 'sunlit-bastion-warhammer', 'sanctified-tower-shield-mace')
VFX_COLORS = {
    'frost': ('#225081', '#67d2ff', '#edffff'),
    'eagle': ('#075b50', '#75e195', '#fff3aa'),
    'crucible': ('#4b1461', '#dc389a', '#ffe2a7'),
    'lantern': ('#78360d', '#ff9c32', '#fff4aa'),
    'sanctum': ('#115b47', '#46c997', '#fff5b3'),
    'aegis': ('#422884', '#a884f6', '#fff0a5'),
    'blood': ('#5d133a', '#ee487c', '#ffd1c8'),
    'dawn': ('#8b3f0d', '#ffad3d', '#fff5b1'),
    'tower': ('#196359', '#9cf4cc', '#fff0b2'),
    'titan': ('#3e4373', '#a5c8f3', '#fff2a4'),
}


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def rgb(color):
    return tuple(bytes.fromhex(color[1:]))


def blend(a, b, ratio):
    return tuple(round(x + (y - x) * ratio) for x, y in zip(a, b))


def color_strip(art, recolor):
    palette = {color: recolor(color) for _, color in art.getcolors(1 << 24)}
    pixels = art.get_flattened_data() if hasattr(art, 'get_flattened_data') else art.getdata()
    art.putdata([palette[rgba] for rgba in pixels])
    return art


def gear_palette(colors, kind):
    lo, hi, trim_lo, trim_hi = map(rgb, colors)

    def recolor(rgba):
        r, g, b, a = rgba
        hue, saturation, light = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        if not a or light < .16:
            return rgba
        gold = .05 < hue < .17 and saturation > .25
        # Leave the Archer's warm hand colors on the mounted sheet.
        if kind == 'archer' and .035 < hue < .1 and r > 155 and saturation < .6:
            return rgba
        t = min(1, max(0, (light - .13) / .82))
        if kind == 'archer' and not gold and light < .5:
            t = min(1, t * 1.55)
        color = blend(trim_lo, trim_hi, t) if gold else blend(lo, hi, t)
        return (*color, a)

    return recolor


def weapon_folder(weapon):
    kind = EQUIPMENT[weapon]['allowedTroops'][0]
    folder = CHARACTERS / kind / 'weapons' / weapon
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def clip_layers(weapon_id, group, template_folder, pattern, colors, size):
    folder = weapon_folder(weapon_id)
    overlays = {}
    for source in sorted(template_folder.glob(pattern + '*-4dir.png')):
        action = source.name[len(pattern):-len('-4dir.png')]
        art = read_image(source)
        art = mount_flask(art, weapon_id, colors) if group == 'alchemist' else color_strip(art, gear_palette(colors, group))
        filename = f'{action}-4dir.png'
        art.save(folder / filename)
        overlays[action] = filename
    return {'frameSize': {'width': size, 'height': size}, 'overlays': overlays}


def mount_flask(template, weapon, colors):
    # The original 7 × 11 flask is vertical in every pose. Center each miniature on
    # its existing grip so the equipped art follows the authored throw animation.
    shadow, glass, metal, trim = colors
    miniature = Image.new('RGBA', (11, 13))
    draw = ImageDraw.Draw(miniature)
    if weapon == 'philosophers-crucible':
        draw.polygon([(1, 5), (9, 5), (10, 7), (9, 8), (8, 8), (7, 11), (3, 11), (2, 9)], fill=metal, outline=OUTLINE)
        draw.ellipse((1, 4, 9, 7), fill=shadow, outline=OUTLINE)
        draw.line((3, 5, 7, 5), fill=glass)
        draw.point((5, 3), fill=glass)
        draw.point((8, 2), fill=trim)
        draw.line((3, 9, 6, 10), fill=trim)
    elif weapon == 'alembic-bandolier':
        draw.rounded_rectangle((0, 4, 10, 11), radius=2, fill=metal, outline=OUTLINE)
        for x, fluid in [(2, '#71dcae'), (5, glass), (8, '#e27fa9')]:
            draw.point((x, 3), fill=trim)
            draw.line((x, 5, x, 9), fill=fluid, width=2)
        draw.line((2, 10, 8, 10), fill=trim)
    else:
        draw.polygon([(4, 1), (6, 1), (6, 4), (8, 6), (8, 10), (6, 11),
                      (4, 11), (2, 10), (2, 6), (4, 4)], fill=shadow, outline=OUTLINE)
        draw.line((4, 1, 6, 1), fill=trim)
        draw.polygon([(5, 5), (7, 7), (7, 9), (5, 10), (3, 9), (3, 7)], fill=glass)
        draw.line((3, 7, 3, 9), fill='#f3f2cf')
        if weapon == 'cork-and-twine-sling':
            draw.line((1, 4, 1, 9, 3, 11, 6, 11), fill=metal)
            draw.point((3, 10), fill=trim)
        elif weapon == 'brass-sling-cradle':
            draw.line((1, 6, 1, 10, 4, 11, 7, 11, 9, 8), fill=metal, width=2)
            draw.point((2, 9), fill=trim)
            draw.point((7, 10), fill=trim)
        elif weapon == 'copper-coil-launcher':
            draw.rectangle((6, 6, 10, 10), fill=metal, outline=OUTLINE)
            draw.line((7, 6, 7, 10), fill=trim)
            draw.line((9, 6, 9, 10), fill=trim)
        else:
            draw.line((2, 5, 2, 10, 8, 10, 8, 5), fill=metal)
            draw.line((3, 5, 7, 5), fill=trim)
            draw.polygon([(5, 6), (6, 8), (5, 9), (4, 8)], fill='#fff4aa')

    mounted = Image.new('RGBA', template.size)
    mirrored = miniature.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    for row in range(4):
        for col in range(template.width // 64):
            x, y = col * 64, row * 64
            bounds = template.crop((x, y, x + 64, y + 64)).getbbox()
            if bounds:
                left, top, right, bottom = bounds
                mounted.alpha_composite(mirrored if row in (1, 2) else miniature,
                                        (x + (left + right - 11) // 2, y + (top + bottom - 13) // 2))
    return mounted


def crusader_gear(weapon):
    mace, shield = Image.new('RGBA', (26, 16)), Image.new('RGBA', (18, 23))
    draw = ImageDraw.Draw(mace)
    dark_steel, silver = '#476174', '#b4ccdd'
    gold, ivory = '#c48942', '#fff0bd'
    draw.line((2, 8, 22, 8), fill=OUTLINE, width=5)
    if weapon == 'iron-kite-flail':
        draw.line((3, 8, 12, 8), fill='#875a3f', width=3)
        draw.line((12, 8, 20, 8), fill=silver)
        for x in range(12, 20, 3):
            draw.point((x, 7), fill=dark_steel)
        draw.polygon([(17, 7), (19, 4), (22, 5), (23, 3), (24, 7), (25, 9),
                      (22, 10), (21, 12), (19, 10), (17, 10)], fill=dark_steel, outline=OUTLINE)
        draw.line((19, 7, 22, 6), fill=silver)
        points = [(2, 4), (8, 1), (15, 4), (14, 13), (8, 21), (4, 16)]
        face, border, jewel = '#294260', silver, '#99d4f4'
    elif weapon == 'sunlit-bastion-warhammer':
        draw.line((3, 8, 21, 8), fill='#805238', width=3)
        draw.rectangle((17, 2, 24, 13), fill=gold, outline=OUTLINE)
        draw.line((18, 3, 23, 3), fill=ivory)
        draw.line((18, 12, 23, 12), fill='#8f5131')
        draw.ellipse((18, 5, 23, 10), fill='#eab45f', outline='#9b532d')
        draw.point((20, 7), fill=ivory)
        points = [(3, 6), (8, 3), (14, 6), (15, 11), (12, 17), (5, 17), (2, 11)]
        face, border, jewel = '#673e31', gold, ivory
    else:
        draw.line((3, 8, 22, 8), fill=ivory, width=3)
        draw.polygon([(16, 8), (17, 3), (20, 5), (22, 2), (25, 6), (25, 10),
                      (22, 13), (20, 11), (17, 13)], fill=gold, outline=OUTLINE)
        draw.line((17, 8, 23, 8), fill=ivory, width=2)
        draw.point((22, 7), fill='#58dbad')
        points = [(2, 5), (4, 2), (8, 0), (13, 2), (15, 5), (15, 16), (8, 21), (2, 16)]
        face, border, jewel = '#e1d39c', gold, '#4bba91'
    draw = ImageDraw.Draw(shield)
    draw.polygon(points, fill=face, outline=OUTLINE)
    draw.line((3, 6, 3, 13, 8, 19, 13, 14, 14, 6), fill=border)
    draw.line((4, 5, 8, 3, 13, 5), fill=border)
    draw.polygon([(8, 5), (11, 10), (8, 15), (5, 10)], fill=jewel, outline=border)
    draw.point((8, 8), fill='#fff1d0')
    return {'mace': mace, 'shield': shield}


def crusader_layers(weapon):
    folder = weapon_folder(weapon)
    kit_path = CHARACTERS / 'crusader/modular'
    kit = read_json(kit_path / 'animation-and-equipment.json')
    poses = read_json(CRUSADER_SOURCE / 'poses.json')['grips']
    w, h = kit['frameSize']['width'], kit['frameSize']['height']
    gear = crusader_gear(weapon)
    overlays = {}
    for action, steps in plan().items():
        atlas = read_image(kit_path / kit['clips'][action]['bodySheet'])
        sheets = {kind: Image.new('RGBA', atlas.size) for kind in gear}
        for row, facing in enumerate(kit['directionOrder']):
            rear, flip = facing in ('ne', 'nw'), facing in ('sw', 'nw')
            side = 'ne' if rear else 'se'
            for col, (source, index) in enumerate(steps):
                x, y = col * w, row * h
                body = atlas.crop((x, y, x + w, y + h))
                if flip:
                    body = body.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                for slot, kind in enumerate(gear):
                    frame, _ = mount(gear[kind], kind, body, poses[side][source][index][slot], rear)
                    if flip:
                        frame = frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                    sheets[kind].paste(frame, (x, y))
        overlays[action] = {'main': f'mace-{action}-4dir.png', 'offhand': f'shield-{action}-4dir.png'}
        for kind, key in [('mace', 'main'), ('shield', 'offhand')]:
            sheets[kind].save(folder / overlays[action][key])
    return {'frameSize': kit['frameSize'], 'overlays': overlays}


def fx_palette(style):
    low, mid, high = map(rgb, VFX_COLORS[style])

    def recolor(rgba):
        r, g, b, a = rgba
        if not a:
            return (0, 0, 0, 0)
        intensity = max(r, g, b) / 255
        level = (r * .29 + g * .53 + b * .18) / 255 * .72 + intensity * .28
        if level < .56:
            color = blend(low, mid, level / .56)
        else:
            color = blend(mid, high, (level - .56) / .44)
        return (*color, a)

    return recolor


def effect_pixels(source, meta, style, accent=True):
    base = read_image(source)
    variant = color_strip(base.copy(), fx_palette(style))
    if not accent:
        return variant
    w, h = meta['frameSize']['width'], meta['frameSize']['height']
    highlight = rgb(VFX_COLORS[style][-1])
    mid = rgb(VFX_COLORS[style][1])
    for row in range(base.height // h):
        for col in range(base.width // w):
            x, y = col * w, row * h
            cell = base.crop((x, y, x + w, y + h))
            alpha = cell.getchannel('A')
            bounds = alpha.point(lambda a: 255 if a >= 100 else 0).getbbox()
            if not bounds or col % 3 == 0:
                continue
            left, top, right, bottom = bounds
            if min(right - left, bottom - top) < 6:
                continue
            frame = Image.new('RGBA', (w, h))
            draw = ImageDraw.Draw(frame)
            for i in range(min(5, max(1, (right - left) // 15))):
                px = left + (col * 11 + i * 19 + row * 7) % (right - left)
                py = top + (col * 7 + i * 11 + row * 3) % (bottom - top)
                if alpha.getpixel((px, py)) < 80:
                    continue
                opacity = min(225, alpha.getpixel((px, py)) + 35)
                if style in ('frost', 'aegis', 'sanctum', 'tower'):
                    draw.line(((px - 2, py), (px + 2, py)), fill=(*mid, opacity))
                    draw.line(((px, py - 2), (px, py + 2)), fill=(*highlight, opacity))
                    draw.point((px - 1, py - 1), fill=(*highlight, opacity))
                    draw.point((px + 1, py + 1), fill=(*highlight, opacity))
                else:
                    draw.line(((px - 3, py + 2), (px + 1, py - 1)), fill=(*mid, opacity), width=2)
                    draw.line(((px - 1, py + 1), (px + 2, py - 2)), fill=(*highlight, opacity))
            variant.alpha_composite(frame, (x, y))
    return variant


def weapon_effect(weapon, name, source_root, meta, style, accent=True):
    folder = weapon_folder(weapon)
    file = f'{weapon}-{name}.png'
    definition = f'{weapon}-{name}.json'
    effect_pixels(source_root / meta['file'], meta, style, accent).save(folder / file)
    durations = meta.get('durationMs') or [meta['frameMs']] * (meta.get('frames') or meta['frameCount'])
    origin = meta.get('origin') or meta['pivot']
    write_json(folder / definition, {
        'frameSize': meta['frameSize'], 'columns': len(durations), 'playback': meta.get('playback', 'once'),
        'rows': [{'direction': facing, 'origin': origin, 'frames': [{'durationMs': ms} for ms in durations]}
                 for facing in meta.get('directionOrder', [None])],
    })
    return {'file': file, 'metadata': definition}


def effect_variants():
    sage = CHARACTERS / 'aegis-sage/modular/skills'
    barrier = ULTIMATES / 'aegis-sage-arcane-barrier'
    crusader = CHARACTERS / 'crusader/modular'
    archer = CHARACTERS / 'archer/skills'
    alchemist = CHARACTERS / 'alchemist/modular/skills'
    brawler = CHARACTERS / 'brawler/modular'
    sage_meta = read_json(sage / 'effects.json')['effects']
    barrier_meta = read_json(barrier / 'effects.json')['effects']
    smite = read_json(crusader / 'animation-and-equipment.json')['effects']['smite-impact']
    piercing = read_json(archer / 'skill-effects.json')['piercing-shot']
    miasma = read_json(alchemist / 'effects.json')['effects']
    punch = read_json(brawler / 'animation-and-equipment.json')['effects']['punch']
    print('Building active skill and Arcane Barrier variants')
    return {
        'sanctum-grimoire': {'runic-imprisonment': weapon_effect('sanctum-grimoire', 'runic-imprisonment', sage,
                                                                sage_meta['runic-imprisonment'], 'sanctum')},
        'eternal-aegis-grimoire': {f'barrier-{key}': weapon_effect('eternal-aegis-grimoire', f'barrier-{key}',
                                                                 barrier, meta, 'aegis')
                                  for key, meta in barrier_meta.items()},
        'dawnbreaker-mace-aegis': {'judgement-smite': weapon_effect('dawnbreaker-mace-aegis', 'judgement-smite',
                                                                   crusader, smite, 'dawn')},
        'frostveil-sinew-recurve': {
            'piercing-arrow': weapon_effect('frostveil-sinew-recurve', 'piercing-arrow', archer, piercing['projectile'], 'frost', False),
            'piercing-impact': weapon_effect('frostveil-sinew-recurve', 'piercing-impact', archer, piercing['impact'], 'frost'),
        },
        'philosophers-crucible': {key: weapon_effect('philosophers-crucible', key, alchemist, miasma[key], 'crucible')
                                 for key in ('miasma-flask', 'miasma-shatter', 'miasma-pool')},
        'blood-bracers': {f'flurry-impact-{facing}': weapon_effect('blood-bracers', f'flurry-impact-{facing}',
                                                                  brawler, punch[facing], 'blood')
                         for facing in ('se', 'ne')},
    }


def build_ultimate_variants():
    styles = {
        'archer-sharpshoot': ('eagle-eye-composite-greatbow', 'eagle'),
        'alchemist-acid-juggling': ('elixir-of-the-last-lantern', 'lantern'),
        'crusader-devotion': ('sanctified-tower-shield-mace', 'tower'),
        'brawler-final-fist': ('titan-iron-knuckledusters', 'titan'),
    }
    skills = read_json(ULTIMATES / 'effects.json')['skills']
    for skill, (weapon, style) in styles.items():
        for meta in skills[skill]['effects'].values():
            file = ULTIMATES / meta['file']
            effect_pixels(file, meta, style).save(file.with_name(f'{weapon}-{file.name}'))


def build_overlays():
    print('Building mounted weapon sprites')
    out = {}
    for weapon, palette in GRIMOIRES.items():
        out[weapon] = clip_layers(weapon, 'aegis-sage', CHARACTERS / 'aegis-sage/modular', 'aegis-sage-grimoire-', palette, 64)
    for weapon, palette in FLASKS.items():
        out[weapon] = clip_layers(weapon, 'alchemist', CHARACTERS / 'alchemist/modular', 'alchemist-hand-flask-', palette, 64)
    for weapon, palette in BOWS.items():
        out[weapon] = clip_layers(weapon, 'archer', CHARACTERS / 'archer', 'archer-hand-bow-', palette, 48)
    for weapon in CRUSADER:
        out[weapon] = crusader_layers(weapon)
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--concepts', type=Path, help='JSON map of equipment IDs to generated concept PNGs')
    parser.add_argument('--icons-only', action='store_true', help='only import and prepare inventory icons')
    args = parser.parse_args()
    if args.concepts:
        for weapon, path in read_json(args.concepts).items():
            if weapon not in GRIMOIRES.keys() | FLASKS.keys() | BOWS.keys() | set(CRUSADER):
                raise ValueError(f'Unknown weapon icon {weapon}')
            make_icon(Path(path)).save(ICONS / f'{weapon}.png')
    if args.icons_only:
        return
    overlays = build_overlays()
    effects = effect_variants()
    build_ultimate_variants()
    for weapon in sorted(overlays.keys() | effects.keys()):
        folder = weapon_folder(weapon)
        path = (CHARACTERS / 'brawler/modular/weapons/blood_bracers/weapon.json'
                if weapon == 'blood-bracers' else folder / 'weapon.json')
        item = EQUIPMENT[weapon]
        visual = read_json(path) if path.exists() else {
            'id': weapon, 'class': item['allowedTroops'][0], 'name': item['name'],
        }
        visual.update(overlays.get(weapon, {}))
        if weapon in effects:
            visual.setdefault('effects', {}).update({
                name: {field: Path(relpath(folder / filename, path.parent)).as_posix()
                       for field, filename in files.items()}
                for name, files in effects[weapon].items()
            })
        write_json(path, visual)


if __name__ == '__main__':
    main()
