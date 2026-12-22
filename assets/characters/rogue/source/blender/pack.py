"""Outline and pack the Blender renders. Requires Pillow."""
from pathlib import Path
import json
import sys
from PIL import Image, ImageFilter, ImageChops

tmp = Path(sys.argv[1])
action = sys.argv[2]
out = Path(__file__).resolve().parent / 'out'
out.mkdir(exist_ok=True)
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

def grid_frame(sheet,i):
    grid=Image.new('RGB',(192,192),'#24232c')
    for row in range(4):
        tile=sheet.crop((96*i,96*row,96*i+96,96*row+96))
        grid.paste(tile,(96*(row%2),96*(row//2)),tile)
    return grid.resize((576,576),Image.Resampling.NEAREST)

if action=='showcase':
    split=sys.argv.index('--weapons')
    frames,times=[],[]
    for name in sys.argv[3:split]:
        clip=json.loads((out/f'{name}-poses.json').read_text())['clip']
        with Image.open(out/f'rogue-preview-{name}-4dir.png') as sheet:
            for i,ms in enumerate(clip['durationMs']):
                frames.append(grid_frame(sheet,i))
                times.append(ms or 900)  # showcase pause only, death holds forever in game
    gif(out/'rogue-full-kit-preview.gif',frames,times)
    frames,times=[],[]
    durations=json.loads((out/'twin-strike-poses.json').read_text())['clip']['durationMs']
    with Image.open(out/'rogue-body-twin-strike-4dir.png') as body:
        for wid in sys.argv[split+1:]:
            with Image.open(out/'weapons'/wid/'twin-strike-combined-4dir.png') as overlay:
                composite=Image.alpha_composite(body,overlay)
                for i,ms in enumerate(durations):
                    frames.append(grid_frame(composite,i))
                    times.append(ms)
    gif(out/'rogue-weapons-preview.gif',frames,times)
    sys.exit(0)

data = json.loads((tmp/'poses.json').read_text())
times = data['clip']['durationMs']
grids = [Image.new('RGB',(192,192),'#24232c') for _ in times]
weapons=sys.argv[3:]
body_masks={}
composite=None
for layer in ('body','hand-gear','preview',*weapons):
    sheet = Image.new('RGBA',(96*len(times),384))
    for row,d in enumerate(('se','sw','nw','ne')):
        for i,grid in enumerate(grids):
            with Image.open(tmp/f'{layer}-{d}-{i}.png') as src:
                im = src.convert('RGBA')
            alpha = im.getchannel('A').point(lambda a: 255 if a>=128 else 0)
            im.putalpha(alpha)
            tile = Image.new('RGBA',im.size,'#140d10')
            outline=alpha.filter(ImageFilter.MaxFilter(3))
            if layer=='body':
                body_masks[row,i]=alpha
            elif layer!='preview':
                # Holdout already removed hidden steel. Never grow the outline
                # across the cut onto the character. Restore exposed steel last.
                outline=ImageChops.subtract(outline,body_masks[row,i])
            tile.putalpha(outline)
            tile.alpha_composite(im)
            assert tile.size==(96,96) and tile.getbbox(), (action,layer,d,i)
            l,t,r,b = tile.getbbox()
            assert min(l,t,96-r,96-b)>0, (layer,d,i,tile.getbbox())
            sheet.paste(tile,(96*i,96*row))
            if layer=='preview':
                grid.paste(tile,(96*(row%2),96*(row//2)),tile)
    if layer=='body':
        composite=sheet.copy()
    elif layer=='hand-gear':
        composite.alpha_composite(sheet)
    elif layer=='preview':
        diff=ImageChops.difference(composite,sheet)
        if action=='cross-thrust':
            # Only these three frames contain baked slash effects.
            diff.paste((0,0,0,0),(288,0,576,384))
        assert not any(band.getbbox() for band in diff.split()), (action,'holdout mismatch')
    if layer in weapons:
        dest=out/'weapons'/layer
        dest.mkdir(parents=True,exist_ok=True)
        sheet.save(dest/f'{action}-combined-4dir.png')
    else:
        sheet.save(out/f'rogue-{layer}-{action}-4dir.png')
(out/f'{action}-poses.json').write_text(json.dumps(data,indent=2)+'\n')
print(f"{action:16} {len(times):2} frames, {sheet.width} x {sheet.height}, {3+len(weapons)} sheets OK")
if action not in ('idle','walk','cross-thrust'):
    sys.exit(0)
frames = [g.resize((576,576),Image.Resampling.NEAREST) for g in grids]
frames[0].save(out/f'rogue-{action}-preview.apng',format='PNG',save_all=True,
               append_images=frames[1:],duration=times,loop=0)
gif(out/f'rogue-{action}-preview.gif',frames,times)
