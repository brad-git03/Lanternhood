"""Validate the PIXELFX export and render a condensed overview of the Ultimate effects."""

import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'assets/fx/ultimates'
CATALOG = json.loads((ROOT / 'src/sim/skills.config.json').read_text(encoding='utf-8'))
MANIFEST = json.loads((ASSETS / 'effects.json').read_text(encoding='utf-8'))
SKILLS = MANIFEST['skills']


def load_cells():
    expected = {key for key, value in CATALOG.items() if value.get('ultimate')}
    assert expected == set(SKILLS), 'Effects must match the Ultimate catalog'
    cells = {}
    referenced = set()
    for skill, group in SKILLS.items():
        for name, spec in group['effects'].items():
            relative = spec['file']
            assert relative not in referenced, relative
            referenced.add(relative)
            with Image.open(ASSETS / relative) as image:
                assert image.mode == 'RGBA', relative
                width, height = (spec['frameSize'][key] for key in ('width', 'height'))
                columns, count = spec['columns'], spec['frames']
                directions = spec.get('directionOrder')
                rows = len(directions) if directions else math.ceil(count / columns)
                assert image.size == (width * columns, height * rows), relative
                assert len(spec['durationMs']) == count and min(spec['durationMs']) > 0, relative
                assert 0 <= spec['pivot']['x'] < width and 0 <= spec['pivot']['y'] < height, relative
                if 'hitFrame' in spec:
                    assert 0 <= spec['hitFrame'] < count, relative
                frames = []
                for i in range(count * (len(directions) if directions else 1)):
                    x, y = i % columns * width, i // columns * height
                    frame = image.crop((x, y, x + width, y + height))
                    solid = frame.getchannel('A').point(lambda n: 255 if n >= 80 else 0).getbbox()
                    if solid:
                        left, top, right, bottom = solid
                        assert top > 0 and bottom < height, f'Vertically clipped: {relative} frame {i}'
                        assert (left > 0 and right < width) or spec.get('allowHorizontalEdges'), (
                            f'Horizontally clipped: {relative} frame {i}'
                        )
                    frames.append(frame)
                assert any(frame.getchannel('A').getbbox() for frame in frames), f'No visible frames: {relative}'
                if 'hitFrame' in spec:
                    assert frames[spec['hitFrame']].getchannel('A').getbbox(), f'Empty hit frame: {relative}'
                cells[skill, name] = frames[:count]
    assert referenced == {p.relative_to(ASSETS).as_posix() for p in ASSETS.glob('*/*.png')}
    return cells


def index_at(spec, time):
    total = sum(spec['durationMs'])
    if time < 0:
        return None
    if spec['playback'] in ('loop', 'indexed'):
        time %= total
    elif time >= total:
        return None
    for index, duration in enumerate(spec['durationMs']):
        if time < duration:
            return index
        time -= duration
    return None


def add_effect(image, skill, effect, center, scale, time, *, start=0, end=None, select=None):
    if end is not None and time >= end:
        return
    spec = SKILLS[skill]['effects'][effect]
    index = select if select is not None else index_at(spec, time - start)
    if index is None:
        return
    source = CELLS[skill, effect][index]
    frame = source.resize((round(source.width * scale), round(source.height * scale)), Image.Resampling.NEAREST)
    px = round(center[0] - spec['pivot']['x'] * scale)
    py = round(center[1] - spec['pivot']['y'] * scale)
    image.alpha_composite(frame, (px, py))


def dummy(draw, x, y, tint='#445064'):
    draw.ellipse((x-12,y-5,x+12,y+5), fill='#1c2330')
    draw.polygon([(x-6,y),(x-7,y-9),(x-5,y-14),(x+5,y-14),(x+7,y-9),(x+6,y)], fill=tint)
    draw.rounded_rectangle((x-5,y-23,x+5,y-15), radius=3, fill=tint)
    draw.point((x+3,y-19), fill='#798497')


def panel(image, skill, x, y, t):
    box = ImageDraw.Draw(image)
    box.rounded_rectangle((x+3,y+3,x+221,y+151), radius=4, fill='#191c29', outline='#44313a')
    box.text((x+111,y+139), CATALOG[skill]['name'], font=FONT, anchor='mt', fill='#f5d9aa')
    cx, cy = x+112, y+104
    box.polygon([(cx,cy-31),(cx+83,cy),(cx,cy+30),(cx-83,cy)], fill='#272c37', outline='#3d4555')
    for dx in (-53,-28,0,28,53):
        box.line((cx+dx-18,cy+6,cx+dx+15,cy-7), fill='#303742')

    def fx(name, px=0, py=0, size=.85, *, start=0, end=None, select=None):
        add_effect(image, skill, name, (cx+px,cy+py), size, t, start=start, end=end, select=select)

    if skill == 'archer-sharpshoot':
        fx('bow-charge',-54,-16,.83,end=3000)
        fx('target-lock',50,16,.83,end=3000)
        dummy(box,cx-54,cy-16)
        dummy(box,cx+50,cy+16)
        if 3000 <= t < 3180:
            progress = (t-3000)/180
            fx('aimed-arrow',-43+93*progress,-30+32*progress,.84,start=3000)
        fx('release-shock',-43,-30,.86,start=3000)
        fx('impact-star',50,0,.86,start=3180)
    elif skill == 'rogue-sonic-slash':
        fx('dash-afterimage',-23,-15,1.15)
        dummy(box,cx+15,cy+1)
        if t >= 150:
            hit = (t-150) // 110
            if hit < 9:
                phase = min(2,(t - 150 - hit*110) // 40)
                first = 6 if hit == 8 else hit % 2 * 3
                fx('crescent-atlas',15,-17,1.35,select=first + phase)
        fx('finisher',15,-17,1.45,start=1070)
        fx('bleed-drip',17,-12,1.15,start=1110)
    elif skill == 'alchemist-acid-juggling':
        hop = t//220
        if hop < 5:
            u = (t%220)/220
            start, end = [(-56,14),(14,47),(47,14),(14,47),(47,14)][hop]
            dx = start+(end-start)*u
            fx('hop-trail',dx-12,-13-25*math.sin(u*math.pi),1)
            fx('flask',dx,-16-26*math.sin(u*math.pi),1.2)
        for stage in range(1,6):
            target = 14 if stage % 2 else 47
            fx('acid-stain',target,1,.8,start=stage*220,end=stage*220+1000)
            fx('acid-splash',target,1,1.1,start=stage*220-60)
    elif skill == 'brawler-final-fist':
        fx('ground-shadow',-55,-24,.8,end=600)
        fx('ground-slam',36,14,.73,start=600)
        dummy(box,cx-55,cy-24)
        dummy(box,cx+36,cy+14)
        fx('cast-flare',-43,-37,.62,end=600)
        fx('spirit-fist',-42,-36,.88,start=600)
    elif skill == 'merchant-power-swing':
        fx('coin-crack',size=.86,start=470)
        dummy(box,cx,cy)
        fx('greataxe-spin',size=.96,start=290)
        fx('stun-stars',46,-24,1.12,start=470,end=1470)
    elif skill == 'wizard-thunderstorm':
        fx('ground-runes',size=.72,end=2200)
        fx('cloud-ring',0,-38,.8,end=2200)
        for hit in (490, 990, 1490):
            fx('field-pulse',size=.9,start=hit)
        for x1,y1,start in [(-42,-5,450),(25,4,450),(-9,-3,950),(35,13,950),(-30,9,1450),(18,-9,1450)]:
            fx('lightning-bolt',x1,y1,.8,start=start)
            fx('scorch-spark',x1,y1,.9,start=start+40)
        fx('cloud-dissipate',0,-38,.8,start=2200)
    elif skill == 'ninja-shuriken-overthrow':
        s = min(1,t/250)
        fx('blade-shadow',-55+55*s,2,.82,end=2180)
        fx('steel-shuriken',-55+55*s,-20,.44+.47*s,end=2180)
        for start in (750,1250,1750):
            fx('grinding-sparks',33,-4,.85,start=start)
            fx('grinding-sparks',-24,-4,.9,start=start)
    elif skill == 'priest-renovatio':
        fx('ground-halo',size=.69,end=2400)
        fx('tree-growth',size=.72)
        fx('tree-sway',size=.72,start=600,end=2400)
        fx('tree-wither',size=.72,start=2400)
        for start in (900,1550,2150):
            fx('healing-pulse',size=.69,start=start)
            fx('healing-mote',-53,0,1.03,start=start)
            fx('undead-flare',50,-4,1.03,start=start)
    elif skill == 'samurai-samurai-will':
        fx('crimson-activation',size=1.03,start=70)
        fx('aura-loop',size=1.02,start=430,end=2510)
        dummy(box,cx,cy)
        fx('eyes-and-katana',size=1.04,start=70)
        fx('cracked-shield',35,-39,.9,start=70,end=2510)
    elif skill == 'crusader-devotion':
        for dx in (-46,-24,0,24,46):
            fx('gold-chain',dx,-16,.88,end=2250)
        for dx in (-68,0,68):
            dummy(box,cx+dx,cy)
        for dx in (-68,68):
            fx('holy-sigil',dx,-32,1,start=20,end=2250)
        for start in (420,870,1390,1800):
            if start <= t < start+150:
                u = (t-start)/150
                fx('transfer-pulse',68*(1-u),-16,1.2,start=start)
        fx('chain-break',33,-16,1.15,start=2250)
    elif skill == 'dragoon-dragon-dash':
        for start in (240,1100,1920):
            u = min(1,max(0,(t-start)/250))
            fx('fire-streak',-23+38*u,0,.92,start=start)
            fx('spectral-dragon',-30+57*u,-9,.95,start=start)
            fx('flame-impact',39,-3,.99,start=start+155)
            fx('landing-embers',50,4,.87,start=start+250)
    elif skill == 'reaper-grims-reaper':
        fx('foot-smoke',size=1.12,start=70,end=2500)
        fx('ghost-scythe',size=1.1,start=70)
        dummy(box,cx,cy)
        fx('blood-mist',size=1.1,start=70)
        for start in (560,1210,1890):
            fx('windup-ribbon',-6,0,1.05,start=start)
            fx('blood-slash',45,-14,1.25,start=start+200)
            fx('drain-drip',-9,-15,1.1,start=start+200)
    elif skill == 'gunner-lead-hail':
        fx('cone-tint',-62,-44,.53,end=2130)
        dummy(box,cx-62,cy-4)
        fx('muzzle-flash',-49,-26,1,end=2130)
        fx('muzzle-smoke',-45,-24,.86,start=2130)
        for i in range(1,10):
            start=i*220
            fx('brass-casing',-52,-29,.9,start=start)
            fx('tracer',-25+7*(i%3),-20+7*(i%3),1.45,start=start)
            fx('dirt-sparks',43+6*(i%3),10,1,start=start)
    elif skill == 'warden-sword-spin':
        if t < 2400:
            for j in range(4):
                fx('amber-orbit-trail',size=1.35,select=(t//100+j*2)%8)
            for j in range(4):
                a=math.tau*(t/800+j/4)
                if math.sin(a) < 0:
                    fx('copper-sword',math.cos(a)*55,math.sin(a)*22,1.32,select=int((a%math.tau)/math.tau*8))
        dummy(box,cx,cy)
        if t < 2400:
            for j in range(4):
                a=math.tau*(t/800+j/4)
                if math.sin(a) >= 0:
                    fx('copper-sword',math.cos(a)*55,math.sin(a)*22,1.32,select=int((a%math.tau)/math.tau*8))
        for start in (500,1000,1500,2000):
            fx('cut-spark',32,-10,1.1,start=start)
        fx('trail-fade',size=1.35,start=2400)
        fx('orbit-fade',32,7,1.25,start=2400)


def overview(times):
    canvas = Image.new('RGBA',(900,620),'#10121b')
    for i, skill in enumerate(SKILLS):
        row_count = min(4, len(SKILLS) - (i//4)*4)
        x = (900 - 225 * row_count)//2 + (i%4)*225
        panel(canvas,skill,x,(i//4)*155,times[i])
    return canvas.convert('RGB')


if __name__ == '__main__':
    CELLS = load_cells()
    FONT = ImageFont.load_default()
    key_frames = [1075,220,600,470,500,755,925,320,500,375,760,885,1020,3210]
    overview(key_frames).save(ROOT / 'art-drafts/ultimate-skill-effects.png')
    images = [overview([t]*len(SKILLS)) for t in range(0,3920,80)]
    images[0].save(ROOT / 'art-drafts/ultimate-skill-effects.gif', save_all=True,
                   append_images=images[1:], duration=80, loop=0, optimize=True)
    print(f'Validated {len(CELLS)} sheets and wrote still and animated overviews.')
