"""Compose body sheets + weapon via weapon-grips.json into a side-by-side preview."""
import json, math, sys
from pathlib import Path
from PIL import Image
def load(dirp, prefix_pattern):
    d = Path(dirp); g = json.loads((d / 'weapon-grips.json').read_text())
    w = Image.open(d / g['weaponTemplate']['file']).convert('RGBA'); piv = g['weaponTemplate']['pivot']
    return d, g, w, piv
def frame(d, g, w, piv, action, row, idx):
    sheet = Image.open(d / g['bodySheetPattern'].format(action=action)).convert('RGBA')
    cell = sheet.crop((idx * 48, row * 48, idx * 48 + 48, row * 48 + 48))
    grip = g['frames'][g['rowOrder'][row]][action][idx]
    big = Image.new('RGBA', (w.width * 3, w.height * 3)); px, py = w.width * 1.5 - piv['x'], w.height * 1.5 - piv['y']
    big.alpha_composite(w, (int(px), int(py)))
    rot = big.rotate(-grip['angleDegrees'], resample=Image.NEAREST, center=(w.width * 1.5, w.height * 1.5))
    out = Image.new('RGBA', (48, 48)); out.alpha_composite(cell)
    out.alpha_composite(rot, (int(grip['x'] - w.width * 1.5), int(grip['y'] - w.height * 1.5))) if False else None
    canvas = Image.new('RGBA', (96, 96)); canvas.alpha_composite(cell, (24, 24))
    canvas.alpha_composite(rot, (int(24 + grip['x'] - w.width * 1.5), int(24 + grip['y'] - w.height * 1.5)))
    return canvas.crop((12, 12, 84, 84))
if __name__ == '__main__':
    sets = [load(p, None) for p in sys.argv[2:]]
    acts = [('idle', 1), ('walk', 4), ('attack', 5), ('death', 5)]
    cols = sum(n for _, n in acts)
    out = Image.new('RGBA', (cols * 72, 4 * 72 * len(sets)), (46, 52, 64, 255))
    for si, s in enumerate(sets):
        c = 0
        for a, n in acts:
            for i in range(n):
                for r in range(4):
                    out.alpha_composite(frame(*s, a, r, i), (c * 72, (si * 4 + r) * 72))
                c += 1
    out.resize((out.width * 2, out.height * 2), Image.NEAREST).save(sys.argv[1])
