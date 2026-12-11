"""Paint separate pixel effect strips for the three Lanternhood classes."""
import json
import math
from pathlib import Path

from PIL import Image, ImageColor, ImageDraw

from lanternhood_animation_spec import CLASSES, EFFECT_CUES, FOOTPRINTS, TICKS

ROOT = Path(__file__).resolve().parents[1] / 'assets/characters'
TAU = math.tau
HOLD = {'flower', 'roots', 'bark', 'leaf-orbit', 'curse', 'bone-cage', 'flames',
        'garden', 'frost-field', 'ice-cage', 'crystal-orbit', 'crystal', 'blizzard'}
TRAJECTORY = {'leaf-orb','trail','pulse','seed','droplets','soul','soul-wisp','soul-stream','shard','lance'}
RETREAT = {'petal-drift','spectral-drift','frost-slide'}


def painter(size, origin, palette):
    image = Image.new('RGBA',size)
    draw = ImageDraw.Draw(image)
    ox,oy = origin
    colors = [ImageColor.getrgb(c) for c in palette]
    def color(c,a):
        return (*(colors[c] if isinstance(c,int) else ImageColor.getrgb(c)),max(0,min(255,round(a*255))))
    def line(points, c, a=1, width=1):
        draw.line([(round(x+ox),round(y+oy)) for x,y in points],fill=color(c,a),width=width)
    def poly(points, c, a=1):
        draw.polygon([(round(x+ox),round(y+oy)) for x,y in points],fill=color(c,a))
    return image,line,poly


def draw_frame(kind, size, origin, palette, t, phase='loop', field=None):
    image,line,poly = painter(size,origin,palette)
    w,h=size
    ground = min(w/2-6, (h-45)*.95)
    alpha = (1-t)**.55 if phase=='out' else .36+.64*t if phase=='in' else 1
    cycle = t*TAU

    def point(x,y,c=3,a=1):
        line([(x,y),(x,y)],c,a*alpha)

    def ring(rx,ry,c=2,y=0,turn=0,a=1,steps=44):
        line([(math.cos(turn+i*TAU/steps)*rx,y+math.sin(turn+i*TAU/steps)*ry)
              for i in range(steps+1)],c,a*alpha)

    def leaf(x,y,dx=1,c=2,s=1):
        poly([(x-3*s*dx,y+2*s),(x-1*s*dx,y-2*s),(x+4*s*dx,y-3*s),
              (x+2*s*dx,y+1*s)],c,alpha)
        point(x,y,3)

    def flake(x,y,s,c=3):
        for i in range(6):
            a=i*TAU/6
            dx,dy=math.cos(a),math.sin(a)
            line([(x,y),(x+s*dx,y+s*dy)],c,alpha)
            for sign in (-1,1):
                a2=a+sign*2.2
                line([(x+.73*s*dx,y+.73*s*dy),
                      (x+.73*s*dx+s*.30*math.cos(a2),y+.73*s*dy+s*.30*math.sin(a2))],2,alpha)

    def crystal(x,y,s):
        poly([(x-3*s,y-s),(x+1*s,y-7*s),(x+4*s,y-2*s),(x+2*s,y+3*s),(x-2*s,y+3*s)],0,alpha)
        poly([(x-2*s,y-s),(x+s,y-6*s),(x+3*s,y-2*s),(x+s,y+2*s)],2,alpha)
        line([(x+s,y-5*s),(x,y-s),(x+s,y+s)],3,alpha)

    def flower(x,y,s):
        for i in range(5):
            a=i*TAU/5+cycle*.14
            dx,dy=math.cos(a)*s,math.sin(a)*s*.62
            poly([(x,y-5),(x+dx-dy,y-5+dy+dx*.32),(x+1.3*dx,y-5+1.35*dy),
                  (x+dx+dy,y-5+dy-dx*.32)],4,alpha)
        poly([(x-2,y-5),(x,y-7),(x+2,y-5),(x,y-3)],3,alpha)

    if kind in TRAJECTORY:
        if kind in ('shard','lance'):
            reach= (21 if kind=='lance' else 11)
            poly([(-reach,-2),(-3,-5),(reach,0),(-3,5)],1,alpha)
            poly([(-reach*.76,0),(-3,-3),(reach,0),(-3,3)],2,alpha)
            line([(-reach*.7,0),(reach-2,0)],3,alpha)
        elif kind in ('soul-wisp','soul-stream'):
            for offset in (-4,4,0):
                arc=[(i,math.sin(i/4+cycle+offset)*2+offset*(.32-abs(i)/60))
                     for i in range(-w//2+4,6)]
                line(arc,2 if offset==0 else 1,alpha*.85,2 if offset==0 else 1)
            c=4 if kind=='soul-wisp' else 7
            poly([(-c,-2),(0,-6),(c,-2),(c//2,5),(-c//2,4)],1,alpha)
            line([(-1,-3),(2,0),(0,2)],3,alpha,2)
        else:
            trail=min(w*.35,19)
            for i in range(5):
                x=-i*trail/5
                yy=math.sin(i+cycle)*2
                line([(x-5,yy),(x+2,yy)], min(3,max(0,3-i)),alpha*(1-i*.14),1+i%2)
            poly([(-5,0),(-2,-4),(3,-4),(6,0),(1,4),(-3,3)],1,alpha)
            poly([(-3,0),(0,-3),(4,0),(0,2)],3,alpha)
            if kind=='leaf-orb':
                for side in (-1,1):
                    leaf(math.cos(cycle)*side*9,math.sin(cycle)*side*7,side,2,.72)
            if kind=='seed':
                leaf(4,-5,1,2,.72)
            if kind=='pulse':
                ring(13,5,2,a=.65)
            if kind=='droplets':
                for x in (-10,-15):
                    poly([(x,-4),(x+2,0),(x,3),(x-2,0)],3,alpha)
    elif kind in ('garden','frost-field','blizzard','rune'):
        rx,ry=(field[0]*32-3,field[1]*16-3) if field else (ground,ground/2)
        reveal=1 if phase=='loop' else .78+.22*(t if phase=='in' else 1-t)
        rx,ry=rx*reveal,ry*reveal
        poly([(0,-ry),(rx,0),(0,ry),(-rx,0)],0,.38*alpha)
        line([(0,-ry),(rx,0),(0,ry),(-rx,0),(0,-ry)],1,.8*alpha)
        ring(rx*.78,ry*.80,2,a=.75)
        for i in range(17):
            a=i*2.399963
            r=(i%5+2)/7
            x,y=math.cos(a)*rx*r,math.sin(a)*ry*r
            if kind=='garden':
                flower(x,y,3+i%4)
                leaf(x-4,y+3,-1,1,.8)
            elif kind in ('frost-field','blizzard'):
                line([(x-9,y+2),(x-2,y),(x+3,y+3),(x+8,y-2)],2,.6*alpha)
                if i%3==0:
                    crystal(.98*x,.98*y,1.0+i%4*.23)
                if kind=='blizzard':
                    flake(x+4*math.sin(cycle+i),y-9-(t+i*.11)%1*16,2+i%3)
            else:
                line([(x-3,y),(x,y-3),(x+3,y),(x,y+3),(x-3,y)],2,.8*alpha)
    elif kind=='ice-cage':
        growth = .26+.74*t if phase=='in' else 1-t*.85 if phase=='out' else 1
        ring(25,8,1)
        for x,s in ((-17,.68),(15,.82),(0,1.17),(-9,.91),(9,.94)):
            y=-3
            top=y-36*s*growth
            shape=[(x-7*s,y),(x-8*s,y-17*s*growth),(x-2*s,top),
                   (x+7*s,y-27*s*growth),(x+8*s,y),(x,y+4)]
            poly(shape,1,.48*alpha)
            line(shape+shape[:1],2,.83*alpha)
            line([(x-2*s,top),(x+2*s,y-21*s*growth),(x,y+2)],3,.65*alpha)
            line([(x-6*s,y-15*s*growth),(x+2*s,y-12*s*growth),(x+6*s,y-17*s*growth)],2,.75*alpha)
    elif kind=='bark':
        for j,(x,y) in enumerate(((-15,-11),(14,-11),(-8,0),(7,0),(-3,13))):
            g=(.4+.6*t) if phase=='in' else 1-t*.8 if phase=='out' else 1
            x*=g;y*=g
            pts=[(x-8*g,y+5*g),(x-7*g,y-7*g),(x,y-10*g),(x+6*g,y-5*g),(x+7*g,y+5*g),(x,y+9*g)]
            poly(pts,'#684731' if j%2 else '#856044',.83*alpha)
            line(pts+pts[:1],'#c49a63',.9*alpha)
            line([(x-3,y-5),(x-4,y),(x,y+4),(x+1,y+7)],'#44362a',.92*alpha)
            line([(x-5,y+2),(x-1,y),(x+5,y+2)],1,.9*alpha)
            if j%2==0:
                leaf(x+4,y+2,1,2,.66)
    elif kind in ('roots','bone-cage','summon'):
        ring(w*.34,w*.12,1)
        growth = .16+.84*t if phase=='in' else 1-t*.8 if phase=='out' else 1
        for i in range(5):
            x=(i-2)*w*.135
            y=abs(i-2)*2
            rise=(18+(i%3)*9)*growth
            bend=math.sin(i*1.5)
            shape=[(x,y),(x+bend*5,y-rise*.4),(x+bend*8,y-rise*.8),(x-bend*3,y-rise)]
            line(shape,'#463126' if kind=='roots' else 0,alpha,5)
            line(shape,'#96724c' if kind=='roots' else 4,alpha,2)
            if kind=='roots':
                xx=x+bend*5
                line([(xx,y-rise*.4),(xx+6,y-rise*.48),(xx+11,y-rise*.66)],'#80553b',alpha,2)
                leaf(x+bend*6,y-rise*.72,1 if bend>0 else -1,2,.68)
            elif kind=='summon':
                for j in range(3):
                    line([(x,y-rise*.6),(x+(j-1)*4,y-rise-4)],4,alpha,1)
        if kind=='bone-cage':
            ring(w*.26,w*.09,2,y=-13*growth)
    elif kind in ('leaf-orbit','soul-orbit','crystal-orbit','flames'):
        ring(w*.35,w*.13,1,a=.75)
        for i in range(3 if kind!='soul-orbit' else 5):
            a=i*TAU/(3 if kind!='soul-orbit' else 5)+cycle
            x,y=math.cos(a)*w*.28,math.sin(a)*w*.12-14
            if kind=='leaf-orbit':
                leaf(x,y,1 if math.sin(a)>0 else -1,2,1.2)
            elif kind=='crystal-orbit':
                crystal(x,y,1.05)
            else:
                poly([(x-4,y+4),(x-3,y-2),(x+2,y-8),(x+1,y-2),(x+4,y+2),(x+2,y+5)],1,alpha)
                point(x,y,3)
    elif kind in ('curse','skull'):
        s=1.2 if kind=='curse' else 1.45
        y=-10
        poly([(-11*s,y-6),(-7*s,y-12),(7*s,y-12),(11*s,y-6),(9*s,y+2),(5*s,y+2),
              (5*s,y+8),(-5*s,y+8),(-5*s,y+2),(-9*s,y+2)],1,.9*alpha)
        poly([(-8*s,y-6),(-5*s,y-9),(5*s,y-9),(8*s,y-6),(6*s,y+1),(-6*s,y+1)],2,alpha)
        for side in (-1,1):
            poly([(side*2,y-4),(side*7,y-5),(side*5,y+1)],0,alpha)
        for n in range(3):
            ring(4,2,4,y+5+n*5,turn=.2,a=.7,steps=8)
        if kind=='skull':
            crack=max(1,round(t*20))
            line([(-4,y-10),(0,y-5),(-2,y),(crack//3,y+7)],3,.95*alpha)
            for i in range(9):
                a=i*2.399963
                x,y2=math.cos(a)*w*.35*t,math.sin(a)*h*.27*t-6
                line([(x,y2),(x+4*math.cos(a),y2+4*math.sin(a))],4,alpha,2)
        for i in range(3):
            line([(i*3-3,y+4),(i*3-3,y+7)],3,alpha)
    elif kind=='flower':
        rx,ry=(field[0]*32-5,field[1]*16-4) if field else (w*.37,w*.15)
        pulse=.88+.10*math.sin(cycle)
        ring(rx*pulse,ry*pulse,1)
        flower(0,0,min(19,w*.15)*pulse)
        for i in range(7):
            a=i*TAU/7+cycle
            leaf(math.cos(a)*rx*.73,math.sin(a)*ry*.78-3,1,2,1)
    elif kind=='crystal':
        for i in range(3):
            crystal(i*7-7,2-i%2*2, .57+i%2*.2)
    elif kind=='fracturing-crystal':
        crystal(0,6,1.5+t*1.6)
        line([(-3,-12),(3,-8),(0,-3),(4,3)],3,.95*alpha)
        for i in range(5):
            a=i*TAU/5+cycle
            point(math.cos(a)*(7+t*13),math.sin(a)*(5+t*9)-6)
    elif kind=='snowflake':
        flake(0,0,6+t*9)
    else:
        # Bursts, trails and their exit particles share a palette, not silhouettes.
        reach=min(w*.39,h*.48)*(t*.69+.22)
        if kind not in RETREAT:
            ring(reach,reach*.42,1,y=1,a=.85)
        elif kind=='frost-slide':
            line([(-w*.38,1),(-w*.23,-2),(-w*.11,2),(w*.22,0)],2,.78*alpha,2)
        else:
            ring(w*.32,w*.11,1,y=2,a=.64)
        for i in range(13):
            a=i*2.399963
            u=(i%5+2)/7
            x=math.cos(a)*reach*u
            y=math.sin(a)*reach*u*.62-4
            if kind in RETREAT:
                x=-w*.33+i*w*.05-t*11
                y+=math.sin(cycle+a)*3
                line([(x-6,y+3),(x,y),(x+5,y)],1,.65*alpha)
            if kind in ('leaves','petal-drift'):
                leaf(x,y,1 if i%2==0 else -1,2 if i%3 else 4,.7)
            elif kind=='ice-burst':
                crystal(x,y,.41+i%3*.12)
            elif kind=='frost-slide':
                flake(x,y,1.5+i%3)
            elif kind=='spectral-drift':
                poly([(x-4,y+2),(x-1,y-2),(x+5,y-5),(x+3,y),(x-1,y+3)],1,.61*alpha)
                line([(x-4,y+2),(x+1,y),(x+4,y-4)],2,.82*alpha)
            else:
                line([(x-4*math.cos(a),y-4*math.sin(a)),(x,y)],2,alpha)
                point(x,y)
        if t<.45 and kind not in RETREAT:
            line([(-8,0),(8,0)],3,.82*alpha)
            line([(0,-7),(0,7)],3,.75*alpha)
    return image


def write_effect(folder, palette, entry, skill):
    id,kind,attach,size,lifetime=entry
    field=FOOTPRINTS.get(skill) if size[0]>=192 else None
    is_ground=attach.endswith('-ground')
    origin=(size[0]//2, size[1]-8 if is_ground and size[0]<100 and kind not in RETREAT|{'flower'} else
            size[1]//2+min(12,size[1]//7) if is_ground and size[0]<150 else size[1]//2)
    phases = [('loop',8)] if attach=='projectile' or lifetime==0 else (
        [('in',5),('loop',8),('out',6)] if kind in HOLD or lifetime>=1500 else
        [('out',8)] if kind not in ('summon','rune') else [('in',5),('out',6)])
    frames=[]; spans={}
    for phase,count in phases:
        start=len(frames)
        for i in range(count):
            p=i/count if phase=='loop' else (i+1)/count
            frames.append(draw_frame(kind,size,origin,palette,p,phase,field))
        spans[phase]=[start,len(frames)-1]
    w,h=size
    columns=len(frames)
    sheet=Image.new('RGBA',(columns*w,h))
    for i,frame in enumerate(frames):
        assert frame.getbbox() or i==len(frames)-1,(id,i)
        sheet.paste(frame,(i*w,0))
    sheet.save(folder/f'{id}.png')
    step=50 if len(phases)>1 or not lifetime else max(1,lifetime//columns)
    return {'file':f'{id}.png','frameSize':{'width':w,'height':h},'columns':columns,
            'frames':columns,'origin':{'x':origin[0],'y':origin[1]},'attachTo':attach,
            'playback':'loop' if 'loop' in spans else 'once','phaseFrames':spans,
            'durationMs':[step]*columns,'lifetimeMs':lifetime,
            **({'loopRange':spans['loop']} if 'loop' in spans else {}),
            **({'footprintTiles':field} if field else {}),
            **({'facing':'right','rotateToVelocity':True} if attach=='projectile' else {})}


def main():
    for id,config in CLASSES.items():
        folder=ROOT/id/'modular/skills'
        folder.mkdir(parents=True,exist_ok=True)
        effects={}; skills={}
        for skill,(clip,entries) in config['skills'].items():
            skills[skill]={'clip':skill if clip else None,'effects':[entry[0] for entry in entries]}
            if skill in TICKS:
                skills[skill]['tickIntervalMs']=TICKS[skill]
            if skill in FOOTPRINTS:
                skills[skill]['footprintTiles']=FOOTPRINTS[skill]
            flying=entries[0][2]=='projectile'
            timeline=[]
            for i,entry in enumerate(entries):
                effect=entry[0]
                effects[effect]=write_effect(folder,config['palette'],entry,skill)
                cue=EFFECT_CUES.get(effect,'contact' if i and flying else 'release')
                timeline.append({'effect':effect,'cue':cue})
            skills[skill]['timeline']=timeline
        (folder/'skill-effects.json').write_text(json.dumps({'character':id,'tileSize':{'width':64,'height':32},
            'skills':skills,'effects':effects},indent=2)+'\n',encoding='utf-8')


if __name__=='__main__':
    main()
