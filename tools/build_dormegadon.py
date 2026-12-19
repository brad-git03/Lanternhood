"""Dormegadon, the triune thunder wyrm. Draw at native pixel resolution."""
import json
from pathlib import Path
from math import sin, cos, tau, pi
from PIL import Image, ImageDraw, ImageOps, ImageFilter

out = Path(__file__).resolve().parents[1]/'assets/monsters/dormegadon'
W,H=304,224
X,Y=152,151
ink,abyss,dark,mid,rock,edge,light,wine,rust,gold,sun,bone,sea,blue,cyan,ice,white=[
    '#'+s for s in '080819 17132c 28203e 3a3255 52496d 756b90 afa6bd 521d38 9c4932 e49942 ffd876 fff1c2 0c435c 008eac 19e6ee b5ffff ffffff'.split()]
clips={'idle':(16,95),'walk':(16,65),'attack':(20,65),'hurt':(7,60),'death':(22,80)}

def ease(x):
    x=max(0,min(1,x))
    return x*x*(3-2*x)

def paint(action,i,rear):
    canvas=Image.new('RGBA',(W,H))
    draw=ImageDraw.Draw(canvas)
    def origin(x,y,flip=1):
        def pts(coords):
            return [(round(X+x+a*flip),round(Y+y+b)) for a,b in zip(coords[::2],coords[1::2])]
        def p(c,*v):
            draw.polygon(pts(v),fill=c)
        def l(c,*v):
            draw.line(pts(v),fill=c)
        def o(c,a,b,r,h=None):
            h=r if h is None else h
            draw.ellipse(pts((a-flip*r,b-h,a+flip*r,b+h)),fill=c)
        return p,l,o
    s=-1 if rear else 1
    walk=action=='walk'
    a=i if action=='attack' else -1
    d=i if action=='death' else -1
    t=tau*i/clips[action][0] if walk or action=='idle' else 0
    pain=[0,.8,1,.65,.36,.12,0][i] if action=='hurt' else 0
    load=ease(a/8)-ease((a-8)/2)
    shoot=ease((a-8)/2)-ease((a-13)/6)
    recoil=sin(pi*ease((a-10)/4))
    fall=ease((d-8)/6)
    burst=ease(d/8)-ease((d-8)/3)
    shake=sin(d*4)*burst
    x=-4-6*load+4*shoot-7*pain+3*shake
    y=-34+2*sin(t*(2 if walk else 1))+5*pain+4*load-4*burst+25*fall
    P,L,O=origin(0,0)

    def shard(u,v,r,h):
        p,l,o=origin(u,v)
        p(ink,-r,0,0,-h,r,0,0,h)
        p(blue,1-r,0,0,1-h,r-1,0,0,h-1)
        p(cyan,1-r,0,0,1-h,1,h-2)
        l(ice,1-r,0,0,1-h,0,0)

    def shell(u,v,r,h,f=1):
        p,l,o=origin(round(u),round(v),f)
        o(ink,0,0,r,h)
        o(dark,0,-1,r-1,h-1)
        p(mid,1-r,-1,-r//2,2-h,2,1-h,r-2,-2,r//2,1,-2,h//2)
        p(rock,1-r,-1,-r//2,2-h,2,1-h,r//2,-h//2,-2,-2,-4,1)
        l(edge,2-r,-2,-r//2,2-h,2,1-h)
        l(abyss,2-r,1,-2,h//2+1,r-2,0)

    def leg(k,f):
        q=t+pi*(k+(f==1))
        reach=8*cos(q) if walk else 0
        lift=8*max(0,sin(q)) if walk else 0
        u=x+k*24-f*s*14
        v=y+s*k*9+f*8
        foot=k*25-f*s*17+reach-5*fall
        base=s*k*10+f*14-lift
        knee=u+3+reach*.6+fall*6
        elbow=(base+v)*.5-lift*.5
        shell(u,v+3,13,13)
        L(gold,u-9,v+1,u-3,v+6,u+7,v+1)
        L(blue,u-7,v-2,u-3,v+2,u+5,v-2)
        L(cyan,u-5,v-2,u-3,v,u+1,v-2)
        shell(knee,elbow,10,10)
        p,l,o=origin(foot,base)
        p(ink,-9,0,-8,-11,knee-foot-6,elbow-base,knee-foot+7,elbow-base,7,-6,12,0,0,4)
        p(mid,-7,-2,-6,-11,knee-foot-4,elbow-base,knee-foot+4,elbow-base,3,-6)
        p(rust,-7,-10,5,-12,6,-8,-6,-6)
        l(sun,-7,-10,0,-10,5,-12)
        l(gold,-6,-7,0,-7,5,-9)
        for j in range(3):
            b=-6+j*6
            h=2-j*2
            o(ink,b,-2-h,5,5)
            o(rock,b,-4-h,4,2)
            p(rust,b,-4-h,b+4,-3-h,b+6,3-h,b,1-h)
            p(bone,b,-4-h,b+3,-3-h,b+5,1-h,b,-1-h)
        shard(knee,elbow,3,5)

    def tail():
        for j in range(22):
            z=j/21
            u=x-20-61*z-6*sin(z*pi)
            v=y-s*8+(19*s+9)*sin(z*pi)-16*z+7*z*sin(t-z*4)+fall*17*z
            r=round(12-8*z)
            shell(u,v,r,r)
            if j%3==0:
                P(ink,u-5,v-r+2,u-10,v-r-7,u+2,v-r+1)
                L(edge,u-8,v-r-5,u,v-r)
                L(cyan,u-4,v-1,u-1,v-4,u+2,v-3)
        for dx,dy in [(-6,5),(6,4),(5,-4),(-6,-4)]:
            P(ink,u,v,u+dx*3,v+dy*3,u+dx,v-dy)
            P(gold,u,v,u+dx*2.5,v+dy*2.5,u+dx,v)
        shell(u,v,10,10)
        shard(u,v,7,11)

    def wing(f):
        u=x-6-f*s*10
        v=y-8+f*5
        flap=sin(t+.5)*5+load*7-12*shoot+fall*46+8*pain
        h=-56+flap+f*s*6
        w=-23+f*s*22
        p,l,o=origin(u,v)
        p(ink,0,0,w,h,w-24,h+9,w-44,h+37,w-29,h+33,w-34,h+47,w-21,h+40,w-18,h+42,w-22,h+54,w-9,h+46,-12,4)
        p(wine,-3,-3,w,h+3,w-22,h+11,w-40,h+34,w-26,h+29,w-30,h+43,w-20,h+36,w-15,h+40,w-19,h+50,w-8,h+42,-13,1)
        for j,end in enumerate([-41,-31,-20,-7]):
            b=h+34+7*min(j,2)
            p(abyss,w,h,w+end,b,w+end+6,b-9,w+end//2+6,h+13)
            l(rock,w,h+1,w+end//2,h+12,w+end,b)
            l(rust,w-4,h+11,w+end//2+1,h+19,w+end+5,b-9)
        p(ink,-5,6,-14,2,w-7,h+8,w+1,h-13,w+6,h+1,4,-6)
        p(mid,-6,3,-11,1,w-4,h+7,w+1,h-10,w+4,h+2,2,-5)
        l(edge,w+1,h-9,w+3,h+2,2,-5)
        l(blue,w,h+6,-7,-6,-4,-6)
        l(cyan,w,h+6,-9,-10)
        shard(u+w,v+h+3,5,8)

    mouths=[]
    def head(k):
        u=x+[51,40,26][k+1]+3*sin(t+k)-9*load+13*shoot-6*recoil+10*fall
        v=y+s*14+[-31,-54,-9][k+1]+3*cos(t+k)-12*load+shoot*(9+3*k+(8 if k==-1 and not rear else 0))+pain*7-burst*10
        if rear:
            v+=9
            if k==1: u+=27; v+=6
        v+=(s*18+18*k-9-v)*fall
        for j in range(12):
            z=j/11
            b=x+13-9*k*s+(u-x-21+9*k*s)*z-7*sin(z*pi)
            c=y+s*6+6*k+(v-y-s*6-6*k)*z+6*sin(z*pi)
            shell(b,c,10 if j<4 else 8,9)
            if j%2==0:
                P(ink,b-8,c+3,b-15,c-10,b-3,c-6)
                L(edge,b-13,c-8,b-4,c-5)
                L(gold,b-6,c+4,b,c+7,b+6,c+3)
                L(cyan,b-5,c,b-2,c+2,b+1,c)
        p,l,o=origin(round(u),round(v))
        jaw=round(7*shoot+3*load+4*pain+5*burst)
        tip=4*s
        for b,h in [(6,-6),(-5,-4),(-8,4)]:
            p(ink,b+5,h,b-5,h+3,b-16,h-7,b-20,h-17-3*(k==0),b-10,h-10,b+6,h-8)
            p(rust,b+3,h,b-4,h+1,b-15,h-7,b-18,h-14,b-10,h-8,b+4,h-7)
            l(sun,b-17,h-13,b-10,h-9,b+4,h-7)
            l(gold,b-14,h-8,b-6,h-4,b+3,h-3)
            l(wine,b-5,h-7,b-7,h-3)
        p(ink,-11,-7,-4,-13,6,-11,12,-5,21,tip-5,22,tip+3,19,tip+9+jaw,8,tip+10+jaw,-8,8,-14,12)
        p(wine,1,3,20,tip,18,tip+7+jaw,9,tip+7+jaw)
        p(rock,-2,6,12,tip+5+jaw,19,tip+4+jaw,18,tip+8+jaw,10,tip+8+jaw)
        l(gold,6,tip+5+jaw,12,tip+7+jaw,18,tip+6+jaw)
        for b in [8,12,17]:
            p(bone,b,tip,b+3,tip,b+1,tip+5)
        p(mid,-10,-6,-3,-11,5,-10,11,-4,20,tip-4,20,tip+1,10,tip+1,2,3,-10,7)
        p(rock,-8,-6,-3,-11,5,-10,11,-4,20,tip-4,13,tip-2,5,-4)
        l(edge,-4,-10,4,-10,11,-4,19,tip-4)
        p(ink,-4,-6,9,-2,6,2,0,1)
        p(cyan,-2,-4,8,-2,5,0,2,0)
        l(white,1,-3,6,-2)
        l(gold,-5,-8,2,-5,9,-4)
        l(sun,-5,-9,0,-6)
        l(ink,16,tip-2,18,tip-2,17,tip)
        p(dark,-12,-5,-2,2,5,3,-6,8,-12,10,-8,5)
        l(edge,-11,-4,-2,3,4,3)
        l(gold,-10,8,-3,5,3,4)
        shard(u-7,v,3,5)
        if k==0:
            shard(u+4,v-11,4,9)
        if rear:
            shell(u-8,v+1,8,9)
            shard(u-9,v,4,6)
        mouths.append((u+19,v+tip+4+jaw*.4))

    if rear:
        for k in [-1,0,1]: head(k)
    for k in range(-1,2): leg(k,-1)
    wing(-1)
    if not rear: tail()
    for j in range(7):
        b=x-24+8*j
        c=y+s*(j-3)*3
        shell(b,c,18,18)
        for m in range(3):
            r=b-4*m
            h=c-14+9*m
            P(ink,r-12,h-9,r+3,h-5,r+8,h+3,r-5,h+8,r-10,h+3)
            P(rock,r-10,h-7,r+2,h-4,r+6,h+2,r-5,h+6)
            P(mid,r-10,h-7,r+5,h+2,r-5,h+6)
            L(edge,r-9,h-7,r+2,h-4,r+6,h+2)
            L(gold if m==1 else blue,r-6,h+4,r-3,h+5,r+5,h+2)
        shard(b,c-21,4,8+j%3*2)
    if not rear: head(-1)
    for k in range(-1,2): leg(k,1)
    wing(1)
    if rear: tail()
    else:
        head(0)
        head(1)
    if a>=2 and a<=16:
        for j,(u,v) in enumerate(mouths):
            r=round(7*(load+shoot))
            O(blue,u,v,r+2)
            O(cyan,u,v,r)
            O(white,u,v,r*.65)
            for k in range(5):
                q=tau*k/5+a*.7
                L(ice,u,v,u+cos(q)*r*2,v+sin(q)*r*2,u+cos(q+.4)*r*2.5,v+sin(q+.4)*r*2.5)
            if 10<=a<=15:
                slope=.44*s+([-.03,-.19,.15] if rear else [.09,-.23,.23])[j]
                length=min(143-u,abs((65*s-v)/slope) if s>0 else (v+143)/abs(slope))*[.84,1,1,.95,.82,.53][a-10]
                for color,width in [(blue,10),(cyan,7),(white,4)]:
                    pts=[(round(X+u+length*k/10),round(Y+v+length*k*.1*slope+sin(k*12.8+k*k+a+j)*4)) for k in range(11)]
                    draw.line(pts,fill=color,width=max(1,width-max(0,a-12)*2))
    alpha=canvas.getchannel('A')
    outline=Image.new('RGBA',canvas.size,ink)
    outline.putalpha(alpha.filter(ImageFilter.MaxFilter(3)))
    outline.alpha_composite(canvas)
    canvas=outline
    if d>=1:
        draw=ImageDraw.Draw(canvas)
        for j in range(13):
            q=j*2.4
            r=min(42,d*5)
            path=[(X+x+cos(q)*k+sin(k)*4,Y+y+sin(q)*k*.65) for k in range(0,r,4)]
            if d<14:
                draw.line(path,fill=cyan,width=2)
                draw.line(path,fill=white)
            if 8<=d<20:
                h=(d-8)/12
                b=x+cos(q)*h*94
                c=y-85*sin(h*pi)*(.55+.45*cos(j))+sin(q)*h*26
                shard(b,c,round(6*(1-h)),round(11*(1-h)))
        if 8<=d<13:
            r=round(30*sin((d-7)*pi/6))
            O(blue,x,y,r)
            O(cyan,x,y,r-2)
            O(white,x,y,r-4)
        if d>13:
            alpha=canvas.getchannel('A')
            canvas=Image.blend(canvas,ImageOps.colorize(canvas.convert('L'),'#080819','#877995').convert('RGBA'),.85*ease((d-13)/7))
            canvas.putalpha(alpha)
    canvas.paste((0,0,0,0),mask=ImageOps.invert(canvas.getchannel('A')))
    return canvas

def indexed(sheet):
    """Store the exact hand-drawn palette, including the death fade."""
    colors = sheet.getcolors(256)
    if not colors:
        return sheet
    palette = [color for count,color in sorted(colors, reverse=True)]
    lookup = {color:i for i,color in enumerate(palette)}
    pixels = sheet.load()
    data = bytes(lookup[pixels[x,y]] for y in range(sheet.height) for x in range(sheet.width))
    result = Image.frombytes('P', sheet.size, data)
    result.putpalette(bytes(c for color in palette for c in color[:3]))
    result.info['transparency'] = bytes(color[3] for color in palette)
    assert result.convert('RGBA').tobytes() == sheet.tobytes()
    return result

if __name__=='__main__':
    out.mkdir(parents=True,exist_ok=True)
    data=dict(id='dormegadon',name='Dormegadon',frameSize=dict(width=W,height=H),
              groundAnchor=dict(x=X,y=Y),rowOrder=['se','sw','nw','ne'],
              sheetPattern='dormegadon-{action}-4dir.png',clips={})
    for action,(n,ms) in clips.items():
        sheet=Image.new('RGBA',(W*n,H*4))
        for i in range(n):
            for rear in (False,True):
                frame=paint(action,i,rear)
                box=frame.getbbox()
                if min(box[0],box[1],W-box[2],H-box[3])<2:
                    print(action,i,rear,box)
                sheet.paste(frame,(W*i,H*(3 if rear else 0)))
                sheet.paste(ImageOps.mirror(frame),(W*i,H*(2 if rear else 1)))
        indexed(sheet).save(out/f'dormegadon-{action}-4dir.png',optimize=True)
        clip=dict(framesPerDirection=n,durationMs=[ms]*n,playback='loop' if action in ('idle','walk') else 'once')
        if action=='attack': clip['impactIndex']=10
        data['clips'][action]=clip
    (out/'dormegadon-animation.json').write_text(json.dumps(data,indent=2)+'\n')

