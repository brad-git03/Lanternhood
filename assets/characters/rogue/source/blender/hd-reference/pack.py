"""Outline and pack the Blender renders. Requires Pillow."""
from pathlib import Path
import json
import sys
from PIL import Image, ImageFilter

tmp = Path(sys.argv[1])
out = Path(__file__).resolve().parent / 'out'
out.mkdir(exist_ok=True)
data = json.loads((tmp/'poses.json').read_text())
times = data['clip']['durationMs']
size = data['frameSize']['width']
assert size == data['frameSize']['height'] == 192
assert data['groundAnchor'] == {'x':96,'y':140}
# The constant ramps encode material IDs directly in the lossless render.
# Ink just the higher-priority side of each four-connected boundary.
# Zero is reserved for eye detail, trim, steel, VFX and transparency.
palette = json.loads((tmp/'palette.json').read_text())
priority = {name:i for i,names in enumerate((
    (), ('Skin',), ('Hide',), ('Boot',), ('Patina',), ('Copper',),
    ('Wine','Velvet'), ('Scarf',), ('Trim',), ('Hair',)
)) for name in names}
ids = {tuple(bytes.fromhex(code))+(255,):priority.get(name,0)
       for name,steps in palette.items() for code in steps}
# Hair has its own lash and brow strokes. Only ink the hair side of skin
# edges. Leave eye whites, glints and the thin mask piping intact.
edges = {(a,b) for a in range(2,10) for b in range(1,a)
         if (a,b) not in {(8,7),(8,6),(9,8),(9,7),(9,6),(5,4)}}

def crease(im):
    pixels = im.load()
    material = im.convert('L')
    material.putdata([ids.get(px,0) for px in (im.get_flattened_data() if hasattr(im,'get_flattened_data') else im.getdata())])
    m = material.load()
    l,t,r,b = im.getbbox()
    assert min(l,t,size-r,size-b)>1
    for y in range(t,b):
        for x in range(l,r):
            a=m[x,y]
            if a and any((a,c) in edges for c in
                         (m[x-1,y],m[x+1,y],m[x,y-1],m[x,y+1])):
                pixels[x,y]=(20,13,16,255)

grids = [Image.new('RGB',(size*2,size*2),'#24232c') for _ in times]
for layer in ('body','preview'):
    sheet = Image.new('RGBA',(size*len(times),size*4))
    for row,d in enumerate(('se','sw','nw','ne')):
        for i,grid in enumerate(grids):
            with Image.open(tmp/f'{layer}-{d}-{i}.png') as src:
                im = src.convert('RGBA')
            alpha = im.getchannel('A').point(lambda a: 255 if a>=128 else 0)
            assert im.size == (size,size)
            im.putalpha(alpha)
            crease(im)
            tile = Image.new('RGBA',im.size,'#140d10')
            tile.putalpha(alpha.filter(ImageFilter.MaxFilter(3)))
            tile.alpha_composite(im)
            l,t,r,b = tile.getbbox()
            assert min(l,t,size-r,size-b)>0, (layer,d,i,tile.getbbox())
            if layer=='body' and i==9:
                print(d,'idle bounds',tile.getbbox(),'height',b-t)
            sheet.paste(tile,(size*i,size*row))
            if layer=='preview':
                grid.paste(tile,(size*(row%2),size*(row//2)),tile)
    sheet.save(out/f'rogue-{layer}-cross-thrust-4dir.png')
(out/'cross-thrust-poses.json').write_text(json.dumps(data,indent=2)+'\n')
frames = [g.resize((size*6,size*6),Image.Resampling.NEAREST) for g in grids]
frames[0].save(out/'rogue-cross-thrust-preview.apng',format='PNG',save_all=True,
               append_images=frames[1:],duration=times,loop=0)
# Distribute half ticks over two loops, keeping cumulative error within 5 ms.
elapsed = 0
delays = []
for ms in times*2:
    delays.append(10*((elapsed+ms+5)//10-(elapsed+5)//10))
    elapsed += ms
frames[0].save(out/'rogue-cross-thrust-preview.gif',save_all=True,
               append_images=(frames*2)[1:],duration=delays,loop=0,optimize=False)
