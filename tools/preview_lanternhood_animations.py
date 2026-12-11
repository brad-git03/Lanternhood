"""Verify the modular atlases and preview every clip and effect at native scale."""
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from lanternhood_animation_spec import CLASSES

ROOT=Path(__file__).resolve().parents[1]/'assets/characters'
FACES=('se','sw','nw','ne')
VECTORS=((1,.5),(-1,.5),(-1,-.5),(1,-.5))
COLS=('idle','walk','attack','cast','ultimate','retreat','death')
ULTIMATES=('garden-of-eden','army-of-the-dead','absolute-zero')
RETREATS=('petal-drift','spectral-passage','frost-slide')
FONT=ImageFont.truetype('segoeui.ttf',13)
LARGE=ImageFont.truetype('segoeui.ttf',22)
INK='#d8e3ef'


def load(path):
    with Image.open(path) as im:
        assert im.mode=='RGBA',path
        return im.copy()


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def cel(sheet,index,row,w,h):
    return sheet.crop((index*w,row*h,(index+1)*w,(row+1)*h))


def assets(folder):
    out=folder/'modular'
    manifest=read(out/'animation-and-equipment.json')
    fx=read(out/manifest['effectsManifest'])
    effects={}
    for id,spec in fx['effects'].items():
        w,h=spec['frameSize'].values()
        sheet=load(out/'skills'/spec['file'])
        assert sheet.size==(w*spec['frames'],h),id
        effects[id]=[cel(sheet,j,0,w,h) for j in range(spec['frames'])]
    assert len(fx['skills'])==10
    atlas={}
    for action,clip in manifest['clips'].items():
        n=clip['framesPerDirection']
        assert len(clip['durationMs'])==n
        layers=[load(out/manifest[key].format(action=action))
                for key in ('bodySheetPattern','weaponOverlaySheetPattern')]
        assert all(im.size==(64*n,256) for im in layers),action
        rows=[]
        for i,facing in enumerate(FACES):
            frames=manifest['frames'][facing][action]
            assert len(frames)==n
            row=[]
            for f,entry in enumerate(frames):
                body,gear=(cel(im,f,i,64,64) for im in layers)
                assert body.getbbox()[3]==manifest['groundAnchor']['y']
                assert gear.getbbox()
                assert bool(entry['spellOrigin'])==(f==clip.get('releaseIndex'))
                row.append(Image.alpha_composite(body,gear))
            rows.append(row)
        atlas[action]=rows
    return manifest,atlas,fx,effects


def at(durations, t, loop=False):
    if loop:
        t%=sum(durations)
    for i,ms in enumerate(durations):
        if t<ms:
            return i
        t-=ms
    return len(durations)-1


def draw_fx(canvas,fx,effects,key,t,position,angle=0,scale=1):
    if t<0:
        return
    spec=fx['effects'][key]
    times=spec['durationMs']
    if t>=sum(times):
        if spec['playback']!='loop':
            return
        start,end=spec['loopRange']
        t=sum(times[:start])+t%sum(times[start:end+1])
    image=effects[key][at(times,t)]
    ox,oy=spec['origin'].values()
    if scale!=1:
        image=image.resize((max(1,round(image.width*scale)),max(1,round(image.height*scale))),Image.Resampling.NEAREST)
        ox,oy=round(ox*scale),round(oy*scale)
    if angle:
        d=max(image.size)*2
        centered=Image.new('RGBA',(d,d))
        centered.alpha_composite(image,(d//2-ox,d//2-oy))
        image=centered.rotate(-math.degrees(angle),resample=Image.Resampling.NEAREST)
        ox=oy=d//2
    canvas.alpha_composite(image,(round(position[0]-ox),round(position[1]-oy)))


def preview(manifest,atlases,fx,effects,actions,title,times,basic,summons):
    cell=(164,134); mini=(82,67)
    canvas=Image.new('RGBA',(cell[0]*len(actions),56+cell[1]*4),'#141e2b')
    draw=ImageDraw.Draw(canvas)
    draw.text((10,6),title,font=LARGE,fill='#efdbad')
    for col,(action,t) in enumerate(zip(actions,times)):
        clip=manifest['clips'][action]
        draw.text((col*cell[0]+8,35),action.replace('-',' ').title(),font=FONT,fill=INK)
        for row,(dx,dy) in enumerate(VECTORS):
            pos=col*cell[0],56+row*cell[1]
            panel=Image.new('RGBA',mini,'#253347')
            grid=ImageDraw.Draw(panel)
            for gx in range(-72,145,16):
                grid.line((gx,35,gx+90,80),fill='#34475b')
                grid.line((gx,35,gx-90,80),fill='#34475b')
            x,y=41,51
            if action=='walk':
                distance=((t%950)/950-.5)*28
                x,y=x+dx*distance,y+dy*distance
            if 'moveStartIndex' in clip:
                progress=min(1,max(0,(t-100)/200))
                x,y=x-dx*progress*24,y-dy*progress*24
            if action=='attack':
                x,y=x-dx*9,y-dy*4
            i=at(clip['durationMs'],t,clip['playback']=='loop')
            sprite=atlases[action][row][i]
            bx,by=round(x-manifest['groundAnchor']['x']),round(y-manifest['groundAnchor']['y'])
            if action in fx['skills']:
                layers=fx['skills'][action]['effects']
                first=layers[0]
                spec=fx['effects'][first]
                if spec['attachTo'].endswith('ground'):
                    if 'moveStartIndex' in clip:
                        draw_fx(panel,fx,effects,first,t,(x+dx*11,y+dy*4),math.atan2(dy,dx),.65)
                    else:
                        cue=sum(clip['durationMs'][:clip.get('releaseIndex',0)])
                        draw_fx(panel,fx,effects,first,t-cue,(x+dx*10,y-.5),scale=.22)
            panel.alpha_composite(sprite,(bx,by))
            if action=='army-of-the-dead' and t>=950:
                for j,(along,across) in enumerate(((1,0),(.66,-.83),(.66,.83))):
                    sx=x+along*dx*22+across*7
                    sy=y+along*dy*10+across*9
                    summon=summons[row][at([105,140,105,80,95],t-950+j*65,True)]
                    summon=summon.resize((44,44),Image.Resampling.NEAREST)
                    draw_fx(panel,fx,effects,'army-skeleton-rise',t-950,(sx,sy),scale=.46)
                    panel.alpha_composite(summon,(round(sx-22),round(sy-36)))
            if action=='attack':
                cue=clip['releaseIndex']
                elapsed=t-sum(clip['durationMs'][:cue])
                socket=manifest['frames'][FACES[row]][action][cue]['spellOrigin']
                start=bx+socket['x'],by+socket['y']
                flight=190
                dest=(x+dx*39,y+dy*16-17)
                if 0<=elapsed<flight:
                    u=elapsed/flight
                    aim=(dest[0]-start[0],dest[1]-start[1])
                    draw_fx(panel,fx,effects,basic[0],elapsed,
                            (start[0]+u*aim[0],start[1]+u*aim[1]),math.atan2(aim[1],aim[0]),.64)
                elif elapsed>=flight:
                    draw_fx(panel,fx,effects,basic[1],elapsed-flight,dest,scale=.66)
            canvas.alpha_composite(panel.resize(cell,Image.Resampling.NEAREST),pos)
            if col==0:
                draw.text((pos[0]+8,pos[1]+4),FACES[row].upper(),font=FONT,fill=INK)
    return canvas


def fx_gallery(folder,fx,effects):
    entries=list(fx['effects'].items())
    width,height,cols=214,114,5
    canvas=Image.new('RGBA',(cols*width,45+math.ceil(len(entries)/cols)*height),'#141e2b')
    draw=ImageDraw.Draw(canvas)
    draw.text((10,7),f'{folder.name.title()} skill effects',font=LARGE,fill='#efdbad')
    tiles=[]
    for i,(id,spec) in enumerate(entries):
        x,y=i%cols*width,45+i//cols*height
        draw.rounded_rectangle((x+3,y+3,x+width-3,y+height-3),radius=4,fill='#253347')
        frame=max(effects[id],key=lambda art:sum(art.getchannel('A').histogram()[96:]))
        boxes=[im.getbbox() for im in effects[id] if im.getbbox()]
        coverage=(min(b[0] for b in boxes),min(b[1] for b in boxes),
                  max(b[2] for b in boxes),max(b[3] for b in boxes))
        w,h=coverage[2]-coverage[0],coverage[3]-coverage[1]
        scale=min(2,175/w,78/h)
        tiles.append((id,frame,coverage,(round(w*scale),round(h*scale)),(x,y)))
        draw.text((x+9,y+5),id.replace('-',' ').title(),font=FONT,fill=INK)

    def render(phase=None):
        page=canvas.copy()
        for id,frame,crop,size,(x,y) in tiles:
            if phase is not None:
                frames=effects[id]
                frame=frames[round(phase*(len(frames)-1))]
            art=frame.crop(crop).resize(size,Image.Resampling.NEAREST)
            page.alpha_composite(art,(x+(width-art.width)//2,y+22+(82-art.height)//2))
        return page

    still=render()
    still.save(folder/'skill-effects-preview.png')
    palette=still.convert('RGB').quantize()
    pages=[render(i/18).convert('RGB').quantize(palette=palette,dither=Image.Dither.NONE) for i in range(19)]
    pages[0].save(folder/'skill-effects-preview.gif',save_all=True,append_images=pages[1:],
                  duration=70,loop=0,disposal=1,optimize=True)


def main():
    summon_folder=ROOT/'necromancer/summons/skeleton-warrior'
    summon_meta=read(summon_folder/'animation.json')
    summon_atlases={}
    for action,clip in summon_meta['clips'].items():
        image=load(summon_folder/summon_meta['sheetPattern'].format(action=action))
        n=clip['framesPerDirection']
        assert image.size==(n*64,256)
        summon_atlases[action]=[[cel(image,i,row,64,64) for i in range(n)] for row in range(4)]
    actions=('idle','walk','attack','death')
    # The summon contact sheet shows the base attack without caster effects.
    summon_preview=Image.new('RGBA',(656,430),'#182434')
    draw=ImageDraw.Draw(summon_preview)
    draw.text((12,8),'Skeleton Warrior',font=LARGE,fill='#efdbad')
    for c,action in enumerate(actions):
        draw.text((c*164+10,39),action.title(),font=FONT,fill=INK)
        for r,facing in enumerate(FACES):
            if c==0:
                draw.text((10,60+r*90),facing.upper(),font=FONT,fill=INK)
            frames=summon_atlases[action][r]
            y=47+r*90
            for i,frame in enumerate(frames):
                summon_preview.alpha_composite(frame,(c*164+3+i*27,y))
    summon_preview.save(summon_folder/'animation-preview.png')
    for row,(id,_) in enumerate(CLASSES.items()):
        folder=ROOT/id
        manifest,atlases,fx,effects=assets(folder)
        actions=tuple(ULTIMATES[row] if a=='ultimate' else RETREATS[row] if a=='retreat' else a for a in COLS)
        basic=next(iter(fx['skills'].values()))['effects']
        summons=summon_atlases['attack']
        still=preview(manifest,atlases,fx,effects,actions,id.title(),(210,250,255,350,1190,210,800),basic,summons)
        still.save(folder/'animation-preview.png')
        palette=still.convert('RGB').quantize()
        timeline=list(range(0,1501,50))
        pages=[preview(manifest,atlases,fx,effects,actions,id.title(),[t]*len(actions),basic,summons)
               .convert('RGB').quantize(palette=palette,dither=Image.Dither.NONE) for t in timeline]
        pages[0].save(folder/'animation-preview.gif',save_all=True,append_images=pages[1:],
                      duration=[50]*(len(pages)-1)+[500],loop=0,disposal=1,optimize=True)
        fx_gallery(folder,fx,effects)
        print(id,len(atlases),'clips',len(effects),'effects')


if __name__=='__main__':
    main()
