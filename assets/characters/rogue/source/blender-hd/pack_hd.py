"""Assemble transparent HD frames and parchment previews with Pillow and NumPy."""
import sys,json
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
src=Path(sys.argv[1])
out=Path(__file__).resolve().parent/'out'
out.mkdir(exist_ok=True)
paper='#f9e3cd'
metadata={}
frames=[]
times=[]

def finish(key):
    im=Image.open(src/(key+'.png')).convert('RGBA')
    ids=np.asarray(Image.open(src/(key+'-id.png')).getchannel('R'))
    arr=np.array(im)
    line=np.zeros_like(ids,dtype=bool)
    for axis in (0,1):
        other=np.roll(ids,1,axis)
        line |= (ids>0)&(other>0)&(other!=ids)
    arr[line,:3]=arr[line,:3]*.65
    mint=(arr[:,:,1]>248)&(arr[:,:,2]>208)&(arr[:,:,0]<240)
    glow=Image.fromarray(mint.astype('uint8')*225).filter(ImageFilter.GaussianBlur(6))
    glow=np.asarray(glow,dtype=float)/255
    glow[ids!=25]=0
    arr[:,:,:3]+=np.minimum(255-arr[:,:,:3],glow[:,:,None]*[23,142,113]).astype('uint8')
    return Image.fromarray(arr)

def card(cell,width=480):
    tile=Image.new('RGB',(width,432),paper)
    draw=ImageDraw.Draw(tile)
    for i in range(12):
        a=width//2
        draw.ellipse((a-119+i*3,377+i,a+119-i*3,413-i),fill=(245-i*3,218-i*3,191-i*3))
    box=cell.getbbox()
    assert box[1]>=137 and box[3]<=569 and min(box[:2])>0 and max(box[2:])<672,box
    x=width//2-336
    if box[0]+x<0 or box[2]+x>width:
        x=(width-box[0]-box[2])//2
    assert x+box[0]>=0 and x+box[2]<=width,box
    tile.paste(cell,(x,-137),cell)
    return tile

sheet=finish('turnaround-preview')
turn=Image.new('RGB',(1600,864),paper)
for i in range(8):
    x,y=i//4*672,i%4*672
    turn.paste(card(sheet.crop((x,y,x+672,y+672)),400),(400*(i%4),432*(i//4)))
turn.save(out/'rogue-hd-turnaround.png')
compare=Image.new('RGB',(1920,1728),paper)
for j,action in enumerate(('idle','attack','attack-off','twin-strike')):
    data=json.loads((src/(action+'.json')).read_text())
    metadata[action]=data
    for layer in ('body','preview'):
        sheet=finish(action+'-'+layer)
        sheet.save(out/f'rogue-hd-{layer}-{action}-4dir.png',compress_level=2)
    for i,ms in enumerate(data['durationMs']):
        grid=Image.new('RGB',(960,864),paper)
        for row in range(4):
            cell=sheet.crop((672*i,672*row,672*i+672,672*row+672))
            tile=card(cell)
            grid.paste(tile,(480*(row%2),432*(row//2)))
            if i==data.get('impactIndex',0):
                compare.paste(tile,(480*row,432*j))
        frames.append(grid)
        times.append(ms+(250 if j and i==len(data['durationMs'])-1 else 0))
(out/'rogue-hd.json').write_text(json.dumps(metadata,indent=2))
compare.save(out/'rogue-hd-contacts.png')
ends=np.rint(np.cumsum(times)/10).astype(int)*10
frames[0].save(out/'rogue-hd-preview.gif',save_all=True,append_images=frames[1:],
               duration=np.diff(ends,prepend=0).tolist(),loop=0,disposal=2)

