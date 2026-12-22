"""Pack raw Blender frames. Usage: pack.py raw_dir actions... --weapons ids..."""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageChops, ImageFilter

tmp=Path(sys.argv[1])
split=sys.argv.index('--weapons')
actions=sys.argv[2:split]
weapons=sys.argv[split+1:]
out=Path(__file__).resolve().parent/'out'
out.mkdir(exist_ok=True)
prefix='archer'
width,height=48,48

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

def pack(name):
    src=tmp/name
    data=json.loads((src/'poses.json').read_text())
    n=data['framesPerDirection']
    assert len(data['durationMs'])==n and 0<=data.get('launchIndex',0)<n
    assert data['rowOrder']==['se','sw','nw','ne']
    for d in data['rowOrder']:
        frames=data['sockets'][d]
        assert len(frames)==n
        for frame in frames:
            for tag in ('nock','bow','drawTip','launch'):
                assert 0<=frame[tag]['x']<width and 0<=frame[tag]['y']<height
    if name=='attack':
        projectile={k:data[k] for k in ('drawIndex','launchIndex')}
        projectile['sockets']={}
        for d,poses in data['sockets'].items():
            draw=poses[data['drawIndex']]
            release=poses[data['launchIndex']]
            projectile['sockets'][d]=dict(nock=draw['nock'],drawBow=draw['bow'],
                drawTip=draw['drawTip'],launch=release['launch'])
        (out/'projectile-sockets.json').write_text(json.dumps(projectile,indent=2)+'\n')
    masks={}
    margin=height
    for layer in ['body','default','preview',*weapons]:
        sheet=Image.new('RGBA',(width*n,height*4))
        with Image.open(src/f'{layer}.png') as raw:
            assert raw.mode=='RGBA' and raw.size==sheet.size
            atlas=raw.copy()
        for row,d in enumerate(data['rowOrder']):
            for i in range(n):
                x,y=i*width,row*height
                im=atlas.crop((x,y,x+width,y+height))
                tile,alpha=outlined(im,masks[row,i] if layer not in ('body','preview') else None)
                if layer=='body':
                    masks[row,i]=alpha
                assert tile.size==(width,height) and tile.getbbox(),(name,d,i,layer,'empty')
                l,t,r,b=tile.getbbox()
                margin=min(margin,l,t,width-r,height-b)
                assert margin>0,(name,d,i,layer,'border')
                sheet.paste(tile,(x,y))
        if layer in weapons:
            dest=out/'weapons'/layer
            dest.mkdir(parents=True,exist_ok=True)
            sheet.save(dest/f'{name}-combined-4dir.png')
        else:
            if layer=='body':
                base=sheet
            elif layer=='default':
                layer='hand-bow'
                composite=Image.alpha_composite(base,sheet)
            else:
                assert composite.tobytes()==sheet.tobytes(), (name,'Holdout composite mismatch')
            sheet.save(out/f'{prefix}-{layer}-{name}-4dir.png')
    (out/f'{name}-poses.json').write_text(json.dumps(data,indent=2)+'\n')
    print(f'{name:18} {n} frames {sheet.width} x {sheet.height} | {len(weapons)} equippable sets + default | margin {margin}')

def grid_frame(sheet,i,clip):
    grid=Image.new('RGB',(96,96),'#262633')
    for row in range(4):
        tile=sheet.crop((48*i,48*row,48*i+48,48*row+48))
        # As in the game, the arrow is separate from the bow and only shown at draw.
        if i==clip.get('drawIndex'):
            pose=clip['sockets'][clip['rowOrder'][row]][i]
            a,b=[tuple(round(p[k]) for k in ('x','y')) for p in (pose['nock'],pose['drawTip'])]
            arrow=Image.new('RGBA',tile.size)
            pen=ImageDraw.Draw(arrow)
            pen.line([a,b],'#d8b277')
            pen.point(b,'#e6f7ff')
            pen.line([a,tuple(round(.8*x+.2*y) for x,y in zip(a,b))],'#faf2da')
            tile=Image.alpha_composite(tile,arrow) if row<2 else Image.alpha_composite(arrow,tile)
        grid.paste(tile,(48*(row%2),48*(row//2)),tile)
    return grid.resize((384,384),Image.Resampling.NEAREST)

def gif(path,frames,times):
    # Round cumulative times so half ticks never accumulate drift.
    cycles=2 if sum(times)%10 else 1
    elapsed=0
    delays=[]
    for ms in times*cycles:
        delays.append(10*((elapsed+ms+5)//10-(elapsed+5)//10))
        elapsed+=ms
    frames[0].save(path,save_all=True,append_images=(frames*cycles)[1:],
                   duration=delays,loop=0,optimize=False)


def showcase():
    frames,times=[],[]
    for name in actions:
        clip=json.loads((out/f'{name}-poses.json').read_text())
        with Image.open(out/f'{prefix}-preview-{name}-4dir.png') as sheet:
            for i,ms in enumerate(clip['durationMs']):
                frames.append(grid_frame(sheet,i,clip))
                times.append(ms or 900)
    gif(out/'archer-full-kit-preview.gif',frames,times)
    frames,times=[],[]
    name="attack"
    for wid in weapons:
        clip=json.loads((out/f'{name}-poses.json').read_text())
        with Image.open(out/f'{prefix}-body-{name}-4dir.png') as base, \
             Image.open(out/'weapons'/wid/f'{name}-combined-4dir.png') as layer:
            sheet=Image.alpha_composite(base,layer)
            for i,ms in enumerate(clip['durationMs']):
                frames.append(grid_frame(sheet,i,clip))
                times.append(ms)
    gif(out/'archer-weapons-preview.gif',frames,times)

for action in actions:
    pack(action)
showcase()

print(f'Checked {len(actions)*(3+len(weapons))} sheets, {len(actions)*len(weapons)} equipment overlays. No warnings.')
