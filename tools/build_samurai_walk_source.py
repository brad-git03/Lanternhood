"""Build the Samurai's registered, unarmed SE/NE production walk source."""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ASSETS = Path(__file__).resolve().parents[1] / 'assets'
SAMURAI = ASSETS / 'characters/samurai'
SOURCE = SAMURAI / 'source'
CELL = (64, 56)
ANCHOR = (32, 46)
FACINGS = ('se', 'ne')
PHASES = ('right-contact', 'right-down', 'right-passing', 'left-contact', 'left-down', 'left-passing')
# Screen Y increases down. Both support points stay fixed through contact, down and passing.
BOB = (0, 1, -1, 0, 1, -1)
# Each entry is boot sole (x, y) at 1x. The contact vectors are (+10, +5) and (+10, -5).
FEET = {
    'se': (
        ((37,46),(27,41)), ((37,46),(28,40)), ((37,46),(33,39)),
        ((28,39),(38,44)), ((29,38),(38,44)), ((33,40),(38,44)),
    ),
    'ne': (
        ((37,41),(27,46)), ((37,41),(28,45)), ((37,41),(33,44)),
        ((28,45),(38,40)), ((29,44),(38,40)), ((33,42),(38,40)),
    ),
}
INK = '#141018'
FAR = ('#242030','#373043','#4e4358','#302934','#4e4049')
NEAR = ('#2b2638','#41384e','#544960','#3c323c','#5b4b53')
MOOD = {'sash-dark':'#46232d','sash-mid':'#67343e','sash-light':'#854651'}

with Image.open(SAMURAI/'modular/samurai-body-idle-4dir.png') as atlas:
    ORIGINALS = {
        f: atlas.crop((0, j*96,128,(j+1)*96)).convert('RGBA')
        for f,j in zip(FACINGS,(0,3),strict=True)
    }

def torso(facing):
    # Use the approved body pixels for the kasa, hair, face and chest.
    clip = ORIGINALS[facing].crop((32,20,96,58))
    pixels = clip.load()
    for y in range(23,clip.height):
        for x in range(clip.width):
            if (x <= 25 and y <= 33) or (x >= 39 and y >= 30):
                pixels[x,y] = (0,0,0,0)
    draw = ImageDraw.Draw(clip)
    draw.polygon([(26,34),(30,32),(35,32),(38,34),(37,37),(27,37)],fill=INK)
    draw.line((27,34,36,34),fill='#65313b',width=2)
    draw.point((32,34),fill='#b08154')
    return clip

TORSOS = {f:torso(f) for f in FACINGS}


def boot_patch(side, lifted):
    art = Image.new('RGBA',(8,7))
    d = ImageDraw.Draw(art)
    _,_,_,dark,light = NEAR if side == 'right' else FAR
    if lifted:
        d.polygon([(1,1),(4,1),(5,3),(6,4),(5,6),(2,6),(1,4)],fill=INK)
        d.line((2,2,4,4),fill=dark,width=2)
        d.point((4,5),fill=light)
    else:
        d.polygon([(1,1),(4,1),(5,2),(5,3),(7,4),(7,5),(6,6),(1,6),(0,4),(1,3)],fill=INK)
        d.polygon([(2,2),(4,2),(4,4),(6,4),(6,5),(1,5),(1,4)],fill=dark)
        d.line((3,4,6,4),fill=light)
    return art


def leg(canvas, facing, side, step, foot, lifted):
    x, y = foot
    bob = BOB[step]
    back = facing == 'ne'
    hip = (33 if side=='right' else 30, 34+bob)
    dark, middle, light, boot_dark, _ = NEAR if side=='right' else FAR
    bend = 2 if lifted else 0
    knee_x = round((hip[0]+x)/2)+bend
    knee_y = round((hip[1]+y-3)/2)-(1 if lifted else 0)
    outline = ImageDraw.Draw(canvas)
    points = [
        (hip[0]-4,hip[1]-1),(hip[0]+3,hip[1]-1),
        (knee_x+4,knee_y-1),(knee_x+4,knee_y+2),
        (x+2,y-3),(x-3,y-3),(knee_x-4,knee_y+1),
    ]
    outline.polygon(points,fill=INK)
    outline.polygon([
        (hip[0]-3,hip[1]),(hip[0]+2,hip[1]),(knee_x+3,knee_y),
        (knee_x+2,knee_y+2),(x+1,y-3),(x-2,y-3),(knee_x-3,knee_y+1),
    ],fill=middle)
    outline.line((hip[0]-2,hip[1]+1,knee_x-1,knee_y+2),fill=dark)
    outline.line((knee_x+1,knee_y-1,knee_x+2,knee_y+1),fill=light)
    boot=boot_patch(side,lifted)
    if back:
        # A low back highlight makes the grounded heel read in the rear view.
        d=ImageDraw.Draw(boot)
        d.point((1,5),fill=boot_dark)
        d.point((2,5),fill=middle)
    canvas.alpha_composite(boot,(x-3,y-6))


def sash(canvas,step):
    bob=BOB[step]
    lag=(0,1,2,0,1,2)[step]
    tail=21+lag
    y=37+bob
    d=ImageDraw.Draw(canvas)
    d.polygon([(29,y-3),(32,y-2),(29,y+1),(tail+3,y+2),(tail,y+4),(tail+1,y+1),(tail-1,y+1),(24,y-2)],fill=INK)
    d.polygon([(29,y-2),(30,y-1),(27,y+1),(tail+2,y+2),(tail+3,y),(tail+1,y),
               (25,y-1)],fill=MOOD['sash-mid'])
    d.line((tail+3,y,28,y-2),fill=MOOD['sash-light'])
    d.line((tail+4,y+1,27,y),fill=MOOD['sash-dark'])


def arm(canvas, step, side):
    bob=BOB[step]
    # The counter-swing is independent of the torso bob; wrists stay below the chest.
    sway=(0,1,1,0,-1,-1)[step] * (1 if side=='main' else -1)
    if side=='main':
        shoulder=(36,28+bob)
        elbow=(38,32+bob)
        fist=(39+sway,36+bob)
    else:
        shoulder=(27,28+bob)
        elbow=(25,32+bob)
        fist=(24+sway,37+bob)
    d=ImageDraw.Draw(canvas)
    d.line((shoulder,elbow,fist),fill=INK,width=5)
    d.line((shoulder,elbow),fill='#3c2d37',width=3)
    d.line((elbow,fist),fill='#baac9e' if side=='main' else '#998c83',width=3)
    d.rounded_rectangle((fist[0]-2,fist[1]-2,fist[0]+1,fist[1]+1),1,fill='#4f414a',outline=INK)
    d.point((fist[0]-1,fist[1]-1),fill='#6b5960')
    return fist


def cell(facing, step):
    art=Image.new('RGBA',CELL)
    feet=FEET[facing][step]
    planted='right' if step<3 else 'left'
    for side in ('left','right'):
        i=0 if side=='right' else 1
        leg(art,facing,side,step,feet[i],side!=planted and step%3!=0)
    art.alpha_composite(TORSOS[facing],(0,BOB[step]))
    sash(art,step)
    grips={h:arm(art,step,h) for h in ('main','off')}
    return art,grips


def point(xy):
    return dict(zip(('x','y'),xy,strict=True))


def write_preview(pose_rows,timing):
    try:
        title=ImageFont.truetype('segoeuib.ttf',14)
    except OSError:
        title=ImageFont.load_default()
    preview=[]
    for i in range(6):
        panel=Image.new('RGB',(500,162),'#222c3e')
        d=ImageDraw.Draw(panel)
        for row,face in enumerate(FACINGS):
            x=250*row
            d.text((x+10,8),f'{face.upper()}   {PHASES[i].replace("-", " ")}',font=title,fill='#e7edf9')
            d.line((x+90,136,x+160,136),fill='#495a73')
            d.point((x+125,136),fill='#a9c6dd')
            art=pose_rows[row][i].crop((14,9,50,49)).resize((108,120),Image.Resampling.NEAREST)
            panel.paste(art,(x+71,25),art)
        preview.append(panel)
    preview[0].save(SAMURAI/'samurai-production-walk-preview.gif',save_all=True,
                    append_images=preview[1:],duration=timing,loop=0,optimize=False)


def main():
    gunner=ASSETS/'characters/gunner/modular/animation-and-equipment.json'
    timing=json.loads(gunner.read_text(encoding='utf-8'))['clips']['walk']['durationMs']
    atlas=Image.new('RGBA',(CELL[0]*6,CELL[1]*2))
    poses=[]
    contact_info={}
    for row,face in enumerate(FACINGS):
        contact_info[face]=[]
        strip=[]
        for i,phase in enumerate(PHASES):
            frame,grips=cell(face,i)
            assert frame.getbbox() and frame.getpixel((0,0))[3]==0
            atlas.paste(frame,(CELL[0]*i,CELL[1]*row))
            strip.append(frame)
            contact_info[face].append({
                'phase':phase,'supportFoot':'right' if i<3 else 'left',
                'rightSole':point(FEET[face][i][0]),'leftSole':point(FEET[face][i][1]),
                'torsoBobPx':BOB[i],'grips':{hand:point(grip) for hand,grip in grips.items()},
            })
        assert len({frame.tobytes() for frame in strip})==6
        heads=[frame.crop((19,9+bob,47,23+bob)).tobytes() for frame,bob in zip(strip,BOB,strict=True)]
        assert len(set(heads))==1,face
        for phase,foot in ((range(3),0),(range(3,6),1)):
            assert len({FEET[face][i][foot] for i in phase})==1
            for i in phase:
                x,y=FEET[face][i][foot]
                assert strip[i].getpixel((x,y))[3],(face,i)
        poses.append(strip)
    atlas.save(SOURCE/'samurai-walk-6x2-native.png')
    atlas.resize((atlas.width*5,atlas.height*5),Image.Resampling.NEAREST).save(SOURCE/'samurai-walk-6x2-source.png')
    manifest={
        'nativeFrameSize':{'width':CELL[0],'height':CELL[1]},'sourceScale':5,
        'columns':6,'rowOrder':FACINGS,'groundAnchor':point(ANCHOR),'playback':'loop',
        'durationMs':timing,'frames':contact_info,
    }
    (SOURCE/'samurai-walk-6x2.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8')
    write_preview(poses,timing)
    print(f'Exported {atlas.width} × {atlas.height} native, 6 × 2, rigid upper poses and planted sole positions.')

if __name__=='__main__':
    main()
