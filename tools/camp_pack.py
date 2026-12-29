"""Pack camp renders. Requires Pillow, numpy and imageio-ffmpeg."""
from pathlib import Path
from PIL import Image as I, ImageFilter as B, ImageDraw, ImageChops as Ch
from math import *
import numpy as np
import imageio_ffmpeg as ff
import json, sys
root=Path(__file__).resolve().parents[1]
src=root/'.camp-render'
dst=root/'assets/ui/char-select'
(dst/'heroes').mkdir(exist_ok=True,parents=True)
spots=dict(warden=(.34,.66),wizard=(.46,.59),archer=(.56,.60),rogue=(.68,.67))
size=(1920,1080)
blank=lambda:I.new('RGBA',(384,384))
def layer(mask,color):
    im=I.new('RGBA',mask.size,color)
    im.putalpha(mask)
    return im
def pack(h,clip,i):
    a=blank()
    if clip=='select' and i in [0,9]: return pack(h,'idle',0)
    raw=I.open(src/f'{h}-{clip}{i}.png').convert('RGBA')
    scale=dict(warden=1,wizard=1.06,archer=1.08,rogue=.98)[h]
    if h=='archer':
        raw=raw.transpose(I.Transpose.FLIP_LEFT_RIGHT)
    x0=192-round(256*scale)+(23 if h=='rogue' else 0)
    y0=330-round(dict(warden=412,wizard=404,archer=405,rogue=430)[h]*scale)
    a.alpha_composite(raw.resize((round(512*scale),)*2,I.Resampling.LANCZOS),(x0,y0))
    mask=a.getchannel('A').point(lambda p:0 if p<5 else p)
    a.putalpha(mask)
    shadow=blank()
    ImageDraw.Draw(shadow).ellipse((102,298,282,342),fill=(16,7,24,180))
    out=layer(shadow.getchannel('A').filter(B.GaussianBlur(8)),'#100718')
    out.alpha_composite(layer(mask.filter(B.MaxFilter(7)),'#140d10'))
    rim=Ch.subtract(mask,Ch.offset(mask,-4 if h in ['warden','wizard'] else 4,4))
    a.alpha_composite(layer(rim.point(lambda p:int(.78*p)),'#ffbb60'))
    out.alpha_composite(a)
    c=dict(warden='#ffb43a',wizard='#53ceff',archer='#89ffa9',rogue='#cf75ff')[h]
    fx=blank()
    d=ImageDraw.Draw(fx)
    p=sin(pi*i/9) if clip=='select' else 0
    u=i/9 if p else i/8
    if p:
        if h=='rogue':
            for j in [-1,1]:
                pts=[(192+j*(k-64)*1.82,159+k*1.17) for k in range(max(0,int(195*u)-65),min(128,int(195*u)))]
                d.line(pts,fill=c,width=4)
                d.line(pts[-12:],fill='white',width=2)
        for j in range(9):
            angle=tau*j/9+u
            x,y=192+147*cos(angle),187+133*sin(angle)
            d.ellipse((x-3,y-3,x+3,y+3),fill=c)
    x,y=dict(warden=(108-2*p,199-90*p),wizard=(105,151),archer=(126,109),rogue=(96,261))[h]
    if h=='archer':
        sockets=json.loads((src/f'{h}-{clip}{i}.json').read_text())
        def socket(k):
            sx,sy=sockets[k]
            return x0+scale*sx,y0+scale*sy
        x,y=socket('DrawTip')
        if p and 3<=i<=6:
            nx,ny=socket('Nock')
            if i==6:
                nx,ny=x,y
                x,y=43,280
            d.line((nx,ny,x,y),fill=c,width=6)
            d.line((nx,ny,x,y),fill='white',width=2)
            d.polygon([(x-9,y+4),(x+7,y-10),(x+10,y+6)],fill='#fffacb')
    if h=='wizard':
        red,green,blue,_=np.array(a).transpose(2,0,1)
        py,px=np.where((red<150)&(green>175)&(blue>230))
        if px.size: x,y=int(np.median(px)),int(np.median(py))
    rad=5+3*cos(tau*u)+p*14
    def star(x,y,r):
        d.polygon([(x+r*cos(t)*(.24 if j%2 else 1),y+1.3*r*sin(t)*(.24 if j%2 else 1)) for j in range(8) for t in [j*pi/4]],fill='#fff6cd')
    star(x,y,rad)
    if p: star(284,140+80*p,rad*.6)
    if p:
        fx.putalpha(fx.getchannel('A').point(lambda v:round(v*p)))
    m=fx.getchannel('A')
    for blur in (12,4):
        glow=m.filter(B.GaussianBlur(blur)).point(lambda x:min(224,x*4))
        out.alpha_composite(layer(glow,c))
    out.alpha_composite(fx)
    # Fade the outside of diffuse light only.
    assert all(16<=v<=368 for v in mask.getbbox()), (h,clip,i,mask.getbbox())
    out.putalpha(Ch.multiply(out.getchannel('A'),feather))
    return out
yy,xx=np.indices((384,384))
feather=I.fromarray(np.clip((np.minimum.reduce([xx,yy,383-xx,383-yy])-16)*24,0,255).astype('uint8'))
manifest=dict(stage=dict(width=1920,height=1080),backdrop=dict(poster='camp-bg.webp',video='camp-bg.mp4'),heroes={})
frames={}
for h,(x,y) in spots.items():
    rec=manifest['heroes'][h]=dict(anchorX=x,anchorY=y,feetOffsetY=.86,scale=.78125,zoomScale=2.15,
        zoomTarget=dict(x=x,y=round(y-105/1080,7),screenX=.5,screenY=.54))
    for clip,n,fps in [('idle',8,10),('select',10,14)]:
        sheet=I.new('RGBA',(384*n,384))
        for i in range(n):
            f=pack(h,clip,i)
            frames[h,clip,i]=f.resize((300,300),I.Resampling.LANCZOS)
            sheet.paste(f,(384*i,0))
        path=f'heroes/{h}-{clip}.png'
        sheet.save(dst/path)
        rec[clip]=dict(sheet=path,frames=n,frameWidth=384,frameHeight=384,fps=fps)
(dst/'camp-manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
Y,X=np.indices((270,480),dtype=float)*4
def pool(x,y,w,h):
    return np.exp(-((X-x)/w)**2-((Y-y)/h)**2)
def wash(m,c):
    return I.fromarray(np.clip(m[:,:,None]*np.array(c),0,255).astype('uint8')).resize(size,I.Resampling.BILINEAR)
vignette=wash(.55+.45*pool(960,520,1060,660),(255,247,255))
halo=wash(pool(960,350,270,238)*.56+pool(1715,550,180,174)*.55+pool(960,365,69,96)+pool(1715,550,42,52)+pool(960,611,416,115)*.19,(255,116,19))
haze=wash(pool(1310,335,324,80)*.36+pool(540,350,440,100)*.28,(128,139,205))
def bg(i):
    a=I.open(src/f'bg{i+1:04d}.png').convert('RGB')
    t=tau*i/144
    a=Ch.multiply(a,vignette)
    a=Ch.screen(a,haze)
    a=Ch.screen(a,halo.point(lambda p:int(p*(.89+.06*sin(11*t)+.05*sin(17*t)))))
    return a
def draw(a,i=0):
    for h,(x,y) in spots.items():
        j=round((i/24-list(spots).index(h)*1.4)*14)
        f=frames[h,'select',j] if 0<j<9 else frames[h,'idle',int(i*10/24)%8]
        a.paste(f,(round(x*1920)-150,round(y*1080)-258),f)
    return a
a=bg(0)
a.save(dst/'camp-bg.webp',quality=88)
wide=draw(I.open(dst/'camp-bg.webp').convert('RGB'))
wide.save(dst/'preview-wide.png')
qa=I.new('RGB',size)
safe=I.new('RGB',size)
mobile=I.new('RGB',(375*4,812),'#171827')
for j,(h,(x,y)) in enumerate(spots.items()):
    scene=I.open(dst/'camp-bg.webp').convert('RGB')
    for other,(ox,oy) in spots.items():
        f=frames[other,'idle',0]
        opacity=1 if other==h else .35
        scene.paste(f,(round(ox*1920)-150,round(oy*1080)-258),f.getchannel('A').point(lambda v:int(v*opacity)))
    cx,cy=x*1920,y*1080-105
    def focus(w,height):
        ratio=1080/(height*2.15)
        return scene.transform((w,height),I.Transform.AFFINE,(ratio,0,cx-w*.5*ratio,0,ratio,cy-height*.54*ratio),I.Resampling.BICUBIC)
    shot=focus(960,540)
    pos=j%2*960,j//2*540
    qa.paste(shot,pos)
    d=ImageDraw.Draw(shot,'RGBA')
    for left in (0,672):
        d.rectangle((left,0,left+287,539),fill=(12,16,33,174),outline='#ddb16c')
    safe.paste(shot,pos)
    mobile.paste(focus(375,325),(375*j,0))
    d=ImageDraw.Draw(mobile)
    d.rectangle((375*j,325,375*j+374,811),outline='#866841')
    d.text((375*j+24,355),h.upper()+'   /   375 x 812',fill='#ffce86',font_size=18)
    d.text((375*j+24,394),'Reserved for Hero & Name / Skill Preview',fill='#afb4cc',font_size=15)
safe.save(dst/'preview-safe-zones.png')
mobile.save(dst/'preview-mobile.png')
qa.save(dst/'preview-zoom-qa.png')
if 'movie' in sys.argv:
    def writer(name,res):
        w=ff.write_frames(str(dst/name),res,fps=24,codec='libx264',quality=None,macro_block_size=1,output_params=['-crf','13','-movflags','+faststart','-threads','4'])
        w.send(None)
        return w
    loop=writer('camp-bg.mp4',size)
    demo=writer('preview-camp.mp4',(1280,720))
    for i in range(144):
        a=bg(i)
        loop.send(a.tobytes())
        demo.send(draw(a,i).resize((1280,720)).tobytes())
    loop.close()
    demo.close()

