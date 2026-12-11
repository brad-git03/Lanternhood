"""Validate the Fencer kit and render its four facings with the skill effects."""
import json
import math

from PIL import Image, ImageDraw, ImageFont

from build_fencer import FACES, GROUND, OUT, ROOT, SIZE, load

META = json.loads((OUT/'animation-and-equipment.json').read_text(encoding='utf-8'))
FX_PATH = OUT/'skills'
FX = json.loads((FX_PATH/'skill-effects.json').read_text(encoding='utf-8'))
ORDER = tuple(META['clips'])
VECTORS = {'se':(1,.5),'sw':(-1,.5),'nw':(-1,-.5),'ne':(1,-.5)}
WIDTH, HEIGHT = 145, 108


def index_for(durations, elapsed, loop):
    if loop:
        elapsed %= sum(durations)
    for i, timing in enumerate(durations):
        if elapsed < timing:
            return i
        elapsed -= timing
    return len(durations)-1


def body_sheets():
    sheets = {}
    for action, clip in META['clips'].items():
        n = clip['framesPerDirection']
        assert len(clip['durationMs']) == n
        parts = [load(OUT/META[path].format(action=action)) for path in
                 ('bodySheetPattern', 'equippedBodySheetPattern', 'weaponOverlaySheetPattern')]
        assert all(part.size == (SIZE*n,SIZE*4) for part in parts)
        sheets[action] = {}
        for row,facing in enumerate(FACES):
            sockets = META['frames'][facing][action]
            assert len(sockets) == n
            composed = []
            for i,socket in enumerate(sockets):
                region = (SIZE*i,SIZE*row,SIZE*(i+1),SIZE*(row+1))
                body,cuff,gear = (part.crop(region) for part in parts)
                assert all(layer.getbbox() for layer in (body,cuff,gear))
                assert body.getbbox()[3] == GROUND[1], (action,facing,i)
                for key in ('grip','bladeTip'):
                    x,y = (socket[key][coordinate] for coordinate in ('x','y'))
                    assert gear.crop((x-2,y-2,x+3,y+3)).getbbox(), (action,facing,i,key,(x,y))
                composed.append(Image.alpha_composite(cuff,gear))
            sheets[action][facing] = composed
    return sheets


def effect_frames():
    frames = {}
    for key,meta in FX['effects'].items():
        w,h = meta['frameSize'].values()
        atlas = load(FX_PATH/meta['file'])
        rows = len(meta.get('directionOrder', [])) or 1
        assert atlas.size == (w*meta['frames'],h*rows)
        frames[key] = [atlas.crop((w*i,h*row,w*(i+1),h*(row+1)))
                       for row in range(rows) for i in range(meta['frames'])]
        assert frames[key][0].getbbox(), key
        if meta['playback']=='once' and rows == 1:
            assert not frames[key][-1].getbbox(), key
    return frames


SHEETS = body_sheets()
EFFECTS = effect_frames()


def draw_effect(panel, id, pos, age, aim, scale, facing):
    cfg = FX['effects'][id]
    ms = cfg['durationMs']
    if age < 0 or age >= sum(ms) and cfg['playback']=='once':
        return
    if 'loopRange' in cfg and age >= sum(ms):
        first,last = cfg['loopRange']
        age = sum(ms[:first]) + (age-sum(ms[:first])) % sum(ms[first:last+1])
    i = index_for(ms,age,cfg['playback']=='loop')
    if 'directionOrder' in cfg:
        i += cfg['directionOrder'].index(facing) * cfg['frames']
    sprite = EFFECTS[id][i]
    ox,oy = cfg['origin'].values()
    if scale != 1:
        sprite = sprite.resize(tuple(max(1,round(d*scale)) for d in sprite.size),Image.Resampling.NEAREST)
        ox,oy = round(ox*scale),round(oy*scale)
    if cfg.get('rotateToVelocity'):
        extent = 2*max(sprite.size)
        centered = Image.new('RGBA',(extent,extent))
        centered.alpha_composite(sprite,(extent//2-ox,extent//2-oy))
        sprite = centered.rotate(-math.degrees(math.atan2(aim[1],aim[0])))
        ox = oy = extent//2
    panel.alpha_composite(sprite,(round(pos[0]-ox),round(pos[1]-oy)))


def panel(action,facing,elapsed):
    image = Image.new('RGBA',(WIDTH,HEIGHT),'#253143')
    d = ImageDraw.Draw(image)
    for x in range(-144,286,32):
        d.line((x,60,x+128,124),fill='#324257')
        d.line((x,60,x-128,124),fill='#324257')
    clip = META['clips'][action]
    i = index_for(clip['durationMs'],elapsed,clip['playback']=='loop')
    dx,dy = VECTORS[facing]
    strike = action in FX['timeline']
    gx,gy = round(WIDTH/2-14*dx if strike else WIDTH/2),80
    if action=='walk':
        distance = (elapsed%1020)/1020*36-18
        gx,gy = round(gx+dx*distance),round(gy+dy*distance)
    start = gx,gy
    if action == 'piercing-lunge':
        points = clip['motion']['keyframes']
        progress = 0 if elapsed < points[0]['atMs'] else 1
        for a,b in zip(points, points[1:]):
            if a['atMs'] <= elapsed < b['atMs']:
                q = (elapsed-a['atMs'])/(b['atMs']-a['atMs'])
                progress = a['progress']+(b['progress']-a['progress'])*q
                break
        gx,gy = round(gx+38*dx*progress),round(gy+38*dy*progress)
    bx,by = gx-GROUND[0],gy-GROUND[1]
    sockets = META['frames'][facing][action][i]
    events = FX['timeline'].get(action,[])
    for event in events:
        id = event['effect']
        cfg = FX['effects'][id]
        if cfg.get('layer') == 'below' and cfg['attachTo'] == 'field-center':
            at = start[0]+45*dx,start[1]+45*dy
            draw_effect(image,id,at,elapsed-event['atMs'],(dx,dy),.83,facing)
    image.alpha_composite(SHEETS[action][facing][i],(bx,by))
    for event in events:
        id = event['effect']
        cfg = FX['effects'][id]
        if cfg.get('layer') == 'below' and cfg['attachTo'] == 'field-center':
            continue
        timing = event['atMs'] if 'atMs' in event else sum(clip['durationMs'][:event['frame']])
        if 'holdMs' in event and elapsed-timing >= event['holdMs']:
            continue
        anchor = cfg['attachTo']
        if anchor in ('grip','bladeTip'):
            x,y = sockets[anchor]['x'],sockets[anchor]['y']
            at = bx+x,by+y
        elif anchor == 'ground':
            at = gx,gy
        elif anchor == 'chest':
            at = gx,gy-17
        elif anchor == 'field-center':
            at = start[0]+45*dx,start[1]+45*dy
        elif anchor == 'caster-ground':
            at = start
        elif anchor == 'target-ground':
            at = start[0]+52*dx,start[1]+52*dy
        else:
            at = gx+42*dx,gy-19+28*dy
        for repeat in range(event.get('repeat',1)):
            age = elapsed-timing-repeat*event.get('intervalMs',0)
            pos = at
            aim = dx,dy
            if id == 'needle-thrust':
                pos = at[0]-24*dx, at[1]+(repeat%4-1.5)*4
                aim = dx,dy+(repeat%3-1)*.12
            draw_effect(image,id,pos,age,aim,event.get('scale',.83 if anchor!='ground' else 1),facing)
    return image


def draw(times, caption=True):
    image = Image.new('RGBA',(len(ORDER)*WIDTH,59+len(FACES)*HEIGHT),'#151e2b')
    write = ImageDraw.Draw(image)
    if caption:
        try:
            font = ImageFont.truetype('segoeui.ttf',20)
        except OSError:
            font = ImageFont.load_default()
        write.text((10,8),'Fencer',font=font,fill='#ecd5aa')
    for col,(action,t) in enumerate(zip(ORDER,times)):
        x = col*WIDTH
        write.text((x+7,37),action.replace('-',' ').title(),fill='#cad5e4')
        for row,facing in enumerate(FACES):
            y = 59+row*HEIGHT
            image.alpha_composite(panel(action,facing,t),(x,y))
            if col==0:
                write.text((x+7,y+4),facing.upper(),fill='#c5d3e4')
    return image


if __name__ == '__main__':
    still = draw([40,175,195,312,385,495,390,1500,790])
    still.save(ROOT/'fencer-preview.png')
    palette = still.convert('RGB').quantize()
    timeline = range(0,2101,50)
    samples = [draw([t]*len(ORDER)).convert('RGB').quantize(palette=palette,dither=Image.Dither.NONE)
               for t in timeline]
    samples[0].save(ROOT/'fencer-animation-preview.gif',save_all=True,append_images=samples[1:],
                    duration=[50]*(len(samples)-1)+[600],loop=0,disposal=1,optimize=True)
