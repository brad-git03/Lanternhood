"""Pack EEVEE sheets and composite them in the game's per-frame hand order."""
from PIL import Image, ImageFilter, ImageChops, ImageDraw
import json
from math import gcd
from pathlib import Path
import sys

tmp=Path(sys.argv[1])
split=sys.argv.index('--weapons')
actions=sys.argv[2:split]
weapons=sys.argv[split+1:]
out=Path(__file__).resolve().parent/'out'
out.mkdir(exist_ok=True)
dirs=('se','sw','nw','ne')

def outlined(src,cut):
    alpha=src.getchannel('A').point(lambda x: 255 if x>=128 else 0)
    src.putalpha(alpha)
    outline=alpha.filter(ImageFilter.MaxFilter(3))
    if cut is not None:
        # Never dilate the holdout seam into visible armor.
        outline=ImageChops.subtract(outline,cut)
    tile=Image.new('RGBA',src.size,'#140d10')
    tile.putalpha(outline)
    tile.alpha_composite(src)
    return tile,alpha

def gif(path,frames,times):
    # Keep the sprint exact across five loops. Round the longer showcases once.
    cycles=10//gcd(sum(times),10) if len(frames)==8 else 1
    elapsed=0
    delays=[]
    for ms in times*cycles:
        delays.append(10*((elapsed+ms+5)//10-(elapsed+5)//10))
        elapsed+=ms
    frames[0].save(path,save_all=True,append_images=(frames*cycles)[1:],
                   duration=delays,loop=0,optimize=False)



def box(i,row):
    return (128*i,96*row,128*i+128,96*row+96)

def pack(name):
    src=tmp/name
    clip=json.loads((src/'poses.json').read_text())
    n=clip['framesPerDirection']
    masks={}
    def layer(group,path):
        sheet=Image.new('RGBA',(128*n,384))
        with Image.open(src/(group+'.png')) as raw:
            assert raw.size==sheet.size
            for j,d in enumerate(dirs):
                for i in range(n):
                    rect=box(i,j)
                    tile,alpha=outlined(raw.crop(rect).convert('RGBA'),masks.get((j,i)))
                    if group=='Character_Body': masks[j,i]=alpha
                    bounds=tile.getbbox()
                    if not bounds:
                        print('Fully occluded',name,group,d,i)
                        assert group!='Character_Body'
                    else:
                        l,t,r,b=bounds
                        assert min(l,t,128-r,96-b)>0,(name,group,d,i,bounds)
                    sheet.paste(tile,rect)
        sheet.save(path)
        return sheet

    base=layer('Character_Body',out/f'samurai-body-{name}-4dir.png')
    for wid in ['default',*weapons]:
        overlays={}
        for hand in ('main','off'):
            if wid=='default':
                path=out/f'samurai-{hand}-hand-katana-{name}-4dir.png'
            else:
                dest=out/'weapons'/wid
                dest.mkdir(exist_ok=True,parents=True)
                suffix='main' if hand=='main' else 'offhand'
                path=dest/f'{name}-{suffix}-4dir.png'
            overlays[hand]=layer(wid+'_'+hand.title(),path)
        if wid=='default':
            composite(base,overlays,clip).save(out/f'samurai-preview-{name}-4dir.png')
    (out/f'{name}-poses.json').write_text(json.dumps(clip,indent=2)+'\n')
    print(name,n,base.size)

def composite(base,overlays,clip):
    sheet=base.copy()
    for j,d in enumerate(dirs):
        for i,socket in enumerate(clip['sockets'][d]):
            rect=box(i,j)
            for hand in socket['drawOrder']:
                sheet.alpha_composite(overlays[hand].crop(rect),rect[:2])
    return sheet

def showcase(filename,sequence):
    frames,times=[],[]
    for name,wid in sequence:
        clip=json.loads((out/f'{name}-poses.json').read_text())
        if wid:
            layers={hand:Image.open(out/'weapons'/wid/f'{name}-{suffix}-4dir.png')
                    for hand,suffix in [('main','main'),('off','offhand')]}
            sheet=composite(Image.open(out/f'samurai-body-{name}-4dir.png'),layers,clip)
        else:
            sheet=Image.open(out/f'samurai-preview-{name}-4dir.png')
        for i,ms in enumerate(clip['durationMs']):
            grid=Image.new('RGB',(256,192),'#24232d')
            for j in range(4):
                tile=sheet.crop(box(i,j))
                grid.paste(tile,(128*(j%2),96*(j//2)),tile)
            scaled=grid.resize((768,576),Image.Resampling.NEAREST)
            if wid:
                label=wid.replace('-',' ').title()
                ImageDraw.Draw(scaled).text((384,288),label,anchor='mm',fill='#f0d4ad',font_size=16)
            frames.append(scaled)
            times.append(ms or 900)
    gif(out/f'samurai-{filename}-preview.gif',frames,times)

for action in actions:
    pack(action)
showcase('walk',[('walk',None)])
showcase('full-kit',[(name,None) for name in actions])
showcase('weapons',[(name,wid) for wid in weapons for name in ('idle','triple-slash')])
