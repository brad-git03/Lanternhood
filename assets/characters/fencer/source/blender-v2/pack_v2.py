"""Pack Blender colour and flat region atlases. Requires Pillow and NumPy."""
import sys, json
from pathlib import Path
import numpy as np
from PIL import Image

src=Path(sys.argv[1])
out=Path(__file__).resolve().parent/'out'
out.mkdir(exist_ok=True)
paper='#f0eadf'
nearest=Image.Resampling.NEAREST
close=Image.new('RGB',(384,192),paper)
frames=[]
times=[]
manifest={}

def ink(path,eyes):
    rgba=np.array(Image.open(src/(path+'.png')).convert('RGBA'))
    ids=np.rint(np.asarray(Image.open(src/(path+'-id.png')))[:,:,0]/25).astype(int)
    solid=rgba[:,:,3]>127
    edge=np.zeros_like(solid)
    crease=np.zeros_like(solid)
    for axis in (0,1):
        for step in (-1,1):
            other=np.roll(ids,step,axis)
            edge |= ~solid & np.roll(solid,step,axis)
            crease |= solid & (ids!=8) & (other>0) & (ids>other)
    rgba[~solid]=0
    rgba[edge]=(24,17,28,255)
    rgba[crease,:3]=(rgba[crease,:3].astype(int)+3*np.array([36,25,40]))//4
    for x,y,s in eyes:
        # Snap the sculpted eye to one column, even when it spans two samples.
        patch=rgba[y-2:y+2,x-1:x+2,:3]
        blue=(patch[:,:,2]>=210)&(patch[:,:,0]<=102)
        patch[blue]=(243,174,124)
        rgba[y-2,x,:3]=(65,31,39)
        rgba[y-1,x,:3]=(102,178,255)
        rgba[y,x,:3]=(43,107,212)
        rgba[y,x-s,:3]=255
    return Image.fromarray(rgba)

for action,index in [('idle',0),('walk',None),('piercing-lunge',3)]:
    data=json.loads((src/(action+'.json')).read_text())
    eyes=data.pop('eyes')
    manifest[action]=data
    for layer in ('body','preview'):
        sheet=ink(action+'-'+layer,eyes)
        sheet.save(out/f'fencer-v2-{layer}-{action}-4dir.png')
    for i,ms in enumerate(data['durationMs']):
        grid=Image.new('RGB',(192,192),paper)
        for row in range(4):
            cell=sheet.crop((96*i,96*row,96*i+96,96*row+96))
            grid.paste(cell,(96*(row%2),96*(row//2)),cell)
            if index==i:
                close.paste(cell,(96*row,96*int(action!='idle')),cell)
        frames.append(grid.resize((576,576),nearest))
        times.append(ms)

(out/'fencer-v2.json').write_text(json.dumps(manifest,indent=2))
close.resize((1536,768),nearest).save(out/'fencer-v2-closeup-sheet.png')
# GIF timestamps are centiseconds. Round cumulative time to avoid drift.
ends=np.rint(np.cumsum(times)/10).astype(int)*10
frames[0].save(out/'fencer-v2-preview.gif',save_all=True,append_images=frames[1:],
               duration=np.diff(ends,prepend=0).tolist(),loop=0,disposal=2)

