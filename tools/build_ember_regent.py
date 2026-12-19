"""Bake the Ember Regent from the supplied ACT 2.5 / SPR 2.1 pair. Pass its directory as argv[1]."""
from pathlib import Path
from struct import unpack,calcsize
from io import BytesIO
from PIL import Image,ImageDraw
import sys, math,json
base=Path(sys.argv[1] if len(sys.argv)>1 else '../2DGAME-EFFECTS/sprite-monster')/'lord_of_death'
def read(fmt):
    return unpack('<'+fmt,stream.read(calcsize('<'+fmt)))
data=base.with_suffix('.spr').read_bytes()
stream=BytesIO(data)
assert read('4sHH')==(b'SP\x01\x02',75,0)
pal=[tuple(data[i:i+3]) for i in range(len(data)-1024,len(data),4)]
sprites=[]
for i in range(75):
    w,h,n=read('HHH')
    buf=iter(stream.read(n))
    raw=bytearray()
    for c in buf:
        if c: raw.append(c)
        else: raw.extend(bytes(next(buf) or 1))
    pic=Image.frombytes('P',(w,h),bytes(raw))
    pic.putpalette(bytes(v for rgb in pal for v in rgb))
    pic.info['transparency']=0
    sprites.append(pic)
stream=BytesIO(base.with_suffix('.act').read_bytes())
assert read('4sH10x')==(b'AC\x05\x02',40)
acts=[]
for i in range(40):
    act=[]
    for _ in range(read('i')[0]):
        act.append([read('iiii4Bffiiii') for _ in range(read('32xi')[0])])
        stream.read(16*read('4xi')[0])
    acts.append(act)
stream.read(40*read('i')[0])
times=read('40f')

out=Path(__file__).resolve().parents[1]/'assets/monsters/ember-regent'
out.mkdir(exist_ok=True,parents=True)
ink='#120d21'
gold='#ffbb52'
hot='#fff6ad'
red='#ff5125'
ruby='#a81e39'
def ramp(start, colors):
    for n,c in enumerate(colors.split()):
        pal[start+n]=tuple(bytes.fromhex(c))
ramp(40,'fff7bd ffbe48 f07526 a43137 61213d 3b1631 25132b 100c21')
ramp(120,'fff4a1 ffc23f ff6723 e52b21 991037 581638 37142f 170f28')
ramp(160,'ffec90 e78d33 a73d24 6c2330 401b2a 2c1524 1b1028')
ramp(200,'fffccd ffe25e ff9a20 e44518 96212c 612736 331528 170f28')
ramp(208,'c5ebff 88aed9 6579ac 474875 34305b 24193f 181329 0a0818')
ramp(8,'fffdcd ffa637 ea5125 912a2a 572338 35203e 211630 0e0918')
ramp(90,'ffec70 ff8c26 e43829 9c1d39 601432 2f112b')
ramp(240,'fffa94 ffb136 ff661c ff3325')
pal[1]=pal[19]=(255,249,185)
for i,s in enumerate(sprites):
    s.putpalette(bytes(v for rgb in pal for v in rgb))
    sprites[i]=s.convert('RGBA')

def polygon(draw,x,y,sign):
    def poly(color,*pts,edge=None):
        draw.polygon([(round(x+sign*a),round(y+b)) for a,b in pts],fill=color,outline=edge,width=2)
    return poly

def aegis(t):
    s=Image.new('RGBA',(96,134))
    d=ImageDraw.Draw(s)
    for sign in [-1,1]:
        p=polygon(d,47,62,sign)
        for j in range(3):
            y=-33+j*23
            p(ink,(16,y),(46-j*4,y-22),(39-j*4,y+9),(20,y+33))
            p(gold,(19,y+3),(43-j*4,y-16),(33-j*4,y+8),(19,y+24))
            p(ruby,(22,y+9),(40-j*4,y-9),(31-j*4,y+9),(19,y+26))
    p=polygon(d,47,62,1)
    for r,h,c in [(34,61,ink),(31,55,gold),(29,48,'#a34223'),(25,43,ink),(20,34,'#37254a')]:
        p(c,(0,-h),(r,-h//2),(r-5,12),(0,h),(-r+5,12),(-r,-h//2))
    for r,h,c in [(23,18,red),(18,13,hot),(8,16,ink),(3,9,red)]:
        p(c,(-r,0),(0,-h),(r,0),(0,h))
    for sign in [-1,1]:
        y=sign*(31+3*math.sin(t))
        p(hot,(0,y-8),(4,y),(0,y+8),(-4,y))
    return s

def helm(s,i,t):
    # Anchor to each source plume, including the wind-up and extended lance.
    x={43:105,44:110,45:109,46:176,47:174,51:153,52:152}.get(i)
    if not x:
        a,_,b,_=s.crop((0,0,s.width,12)).getbbox()
        x=(a+b)//2
    rear=8<=i<=15 or 35<=i<=42 or 48<=i<=52 or i==60
    base=Image.new('RGBA',(s.width+120,s.height+70))
    base.paste(s,(60,70))
    x+=60
    y=70
    d=ImageDraw.Draw(base)
    d.rectangle((x-13,y-1,x+13,y+18),(0,0,0,0))
    for sign in [-1,1]:
        p=polygon(d,x,y,sign)
        for j in range(3):
            a=15+9*j
            b=-21+j*16
            q=5*math.sin(t+j)
            p(ink,(7,26+j*4),(a+8,b+24),(a+14+q,b-8),(a+18,b+25),(10,40+j*3))
            p(red,(9,26+j*4),(a+9,b+25),(a+14+q,b),(a+15,b+25),(10,36+j*3))
            p(gold,(9,29+j*4),(a+12,b+21),(a+10,b+27),(10,34+j*3))
    p=polygon(d,x,y,1)
    q=math.sin(t*2)*5
    for col,z in [(ruby,1),(red,.79),(gold,.57),(hot,.36)]:
        p(col,(-13*z,23),(-23*z,0),(-14*z,6),(-12*z,-25+q),(-6*z,-13),(z*(6+q),-51*z),(12*z,-16),(20*z,-28-q),(17*z,4),(10*z,23))
    p(ink,(-19,12),(0,19),(18,9),(15,36),(-1,48),(-17,36))
    p(gold,(-19,8),(-4,21),(0,5),(6,20),(19,6),(13,24),(0,31),(-15,24))
    p('#9d3528',(-13,21),(0,27),(13,21),(0,33))
    p(hot,(0,13),(4,22),(0,28),(-4,22))
    if not rear:
        p(red,(-24,27),(-7,34),(13,29),(-6,40))
        p(hot,(-19,30),(-7,35),(8,32),(-6,38))
    else:
        p('#554675',(-14,26),(0,35),(14,26),(11,36),(0,42),(-10,35))
    return base

def compose(frame,j,action):
    t=math.tau*j/16
    pic=Image.new('RGBA',(640,440))
    for x,y,i,flip,r,g,b,a,sx,sy,angle,*_ in frame:
        if i<0: continue
        s=sprites[i]
        if i<24 or 35<=i<=53 or i==60:
            s=helm(s,i,t)
            y-=35
        if i in (71,73): s=aegis(t)
        # Orbiting ghost layers become sharply faceted fire motes.
        if 31<=i<=34:
            s=Image.new("RGBA",s.size)
            p=polygon(ImageDraw.Draw(s),s.width//2,s.height//2,1)
            h=round(9+3*math.sin(t+i))
            p(red,(0,-h),(6,0),(0,h),(-6,0))
            p(hot,(0,-h+4),(3,0),(0,h-4),(-3,0))
        if flip: s=s.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        if sx!=1 or sy!=1:
            s=s.resize((round(s.width*sx),round(s.height*sy)),Image.Resampling.NEAREST)
        if angle: s=s.rotate(-angle,expand=True)
        if a!=255:
            s=s.copy()
            s.putalpha(s.getchannel('A').point([round(v*a/255) for v in range(256)]))
        pic.alpha_composite(s,(320+x-s.width//2,300+y-s.height//2))
    d=ImageDraw.Draw(pic)
    for k in range(22):
        u=((j+7*k)%32)/32
        if action=='death' and j>=5+k: continue
        x=320+round((79+19*math.sin(t+k))*(1 if k%2 else -1)+15*math.sin(5*k))
        y=300-round(211*u)
        h=1+round(4*math.sin(math.pi*u))
        d.polygon([(x-2,y),(x,y-h),(x+2,y),(x,y+h)],gold if k%3 else red)
    bbox=pic.getbbox()
    if bbox:
        assert bbox[0]>64 and bbox[1]>28 and bbox[2]<576 and bbox[3]<380,bbox
    pic=pic.crop((64,28,576,380)).resize((256,176),Image.Resampling.BOX)
    return pic

manifest=dict(id='ember-regent',name='Ember Regent',frameSize=dict(width=256,height=176),
              groundAnchor=dict(x=128,y=136),rowOrder=['se','sw','nw','ne'],
              sheetPattern='ember-regent-{action}-4dir.png',clips={})
for index,action in enumerate(['idle','walk','attack','hurt','death']):
    start=index*8
    n=len(acts[start])
    sheet=Image.new('RGBA',(n*256,4*176))
    for row,direction in enumerate([7,1,3,5]):
        frames=acts[start+direction]
        assert len(frames)==n
        for j,frame in enumerate(frames):
            sheet.paste(compose(frame,j,action),(256*j,176*row))
    sheet.save(out/manifest['sheetPattern'].format(action=action),compress_level=3)
    ms=times[start]*25
    clip=dict(framesPerDirection=n,durationMs=[round(ms*(i+1))-round(ms*i) for i in range(n)],
              playback='loop' if index<2 else 'once')
    if action=='attack': clip['impactIndex']=16
    manifest['clips'][action]=clip
(out/'ember-regent-animation.json').write_text(json.dumps(manifest,indent=2)+'\n')
