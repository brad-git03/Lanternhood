"""Pack the rendered 7x atlases. Requires Pillow and NumPy."""
from pathlib import Path
from PIL import Image
import numpy as np
import sys,json
src=Path(sys.argv[1])
out=Path(__file__).resolve().parent/'out'
out.mkdir(exist_ok=True)
paper='#b5c4d6'
size=672
frames=[]
times=[]
metadata={}
comparison=Image.new('RGB',(1800,912),paper)

def ink(key):
    rgba=np.array(Image.open(src/(key+'.png')).convert('RGBA'))
    ids=np.asarray(Image.open(src/(key+'-id.png')).getchannel('R'))
    solid=rgba[:,:,3]>127
    edge=np.zeros_like(solid)
    line=np.zeros_like(solid)
    for axis in (0,1):
        for step in (-1,1):
            other=np.roll(ids,step,axis)
            edge |= ~solid & np.roll(solid,step,axis)
            line |= solid & (other>0) & (ids>other)
    rgba[edge]=(20,12,34,255)
    rgba[line,:3]=rgba[line,:3]//4+[24,17,40]
    return Image.fromarray(rgba)

for action,impact in [('idle',0),('walk',None),('piercing-lunge',3)]:
    data=json.loads((src/(action+'.json')).read_text())
    metadata[action]=data
    for layer in ('body','preview'):
        sheet=ink(action+'-'+layer)
        sheet.save(out/f'fencer-hd-{layer}-{action}-4dir.png',compress_level=2)
    for i,ms in enumerate(data['durationMs']):
        grid=Image.new('RGB',(1344,912),paper)
        for row in range(4):
            cell=sheet.crop((size*i,size*row,size*(i+1),size*(row+1)))
            box=cell.getbbox()
            assert min(box[:2])>0 and max(box[2:])<size,(action,i,row,box)
            assert box[1]>=136 and box[3]<=592,box
            tile=cell.crop((0,136,672,592))
            grid.paste(tile,(672*(row%2),456*(row//2)),tile)
            if impact==i:
                tile=tile.crop((box[0],0,box[2],456))
                comparison.paste(tile,(450*row+(450-tile.width)//2,456*int(action!='idle')),tile)
        frames.append(grid)
        times.append(ms)
(out/'fencer-hd.json').write_text(json.dumps(metadata,indent=2))
comparison.save(out/'fencer-hd-closeup-sheet.png')
ends=np.rint(np.cumsum(times)/10).astype(int)*10
frames[0].save(out/'fencer-hd-preview.gif',save_all=True,append_images=frames[1:],
               duration=np.diff(ends,prepend=0).tolist(),loop=0,disposal=2)

sheet=ink('turnaround-preview')
turn=Image.new('RGB',(1440,456),paper)
for row in range(4):
    cell=sheet.crop((0,row*672+136,672,row*672+592))
    l,_,r,_=cell.getbbox()
    tile=cell.crop((l,0,r,456))
    turn.paste(tile,(row*360+(360-tile.width)//2,0),tile)
turn.save(out/'fencer-hd-turnaround.png')

