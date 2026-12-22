"""Package EEVEE atlases without changing sprite alpha or painting outlines."""
import sys
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

out=Path(__file__).resolve().parent/'out'
out.mkdir(exist_ok=True)
src=Path(sys.argv[1]) if len(sys.argv)>1 else out
prefix='rogue-runegard'
manifest=prefix+'.json'
data=json.loads((src/manifest).read_text())
(out/manifest).write_text(json.dumps(data,indent=2))
peach='#f5e1d2'
def card(sprite):
    tile=Image.new('RGBA',(288,288),peach)
    shadow=Image.new('L',tile.size)
    ImageDraw.Draw(shadow).ellipse((77,226,211,242),255)
    tile.paste('#d9c1b0',(0,0,288,288),shadow.filter(ImageFilter.GaussianBlur(2)))
    tile.alpha_composite(sprite.resize(tile.size,Image.Resampling.NEAREST))
    return tile.convert('RGB')

frames=[]
times=[]
sheet=Image.new('RGB',(864,576),peach)
for action,clip in data['clips'].items():
    for layer in ('body','preview'):
        name=f'{prefix}-{layer}-{action}-4dir.png'
        atlas=Image.open(src/(name if src==out else f'{action}-{layer}.png'))
        assert atlas.mode=='RGBA' and atlas.size==(96*len(clip['durationMs']),384)
        atlas.load()
        if src!=out:
            atlas.save(out/name)
    for i,ms in enumerate(clip['durationMs']):
        frame=Image.new('RGB',(576,576),peach)
        for j,d in enumerate(data['rowOrder']):
            sprite=atlas.crop((96*i,96*j,96*i+96,96*j+96))
            x,y,u,v=sprite.getbbox()
            assert min(x,y,96-u,96-v)>0,(action,i,d,sprite.getbbox())
            tile=card(sprite)
            frame.paste(tile,(288*(j%2),288*(j//2)))
            if (action=='idle' and i==0) or (action=='twin-strike' and i==2 and j<2):
                k=j if action=='idle' else j+4
                label=f'{d.upper()}    /    {action.upper()}   {i+1:02}'
                ImageDraw.Draw(tile).text((144,265),label,fill='#67414a',anchor='mm',font=ImageFont.load_default(size=12))
                sheet.paste(tile,(288*(k%3),288*(k//3)))
                print(action,d,sprite.getbbox(),v-y)
        frames.append(frame)
        times.append(ms)
sheet.save(out/(prefix+'-card-sheet.png'))
# GIF delays are centiseconds. Round cumulative time to keep the loop in sync.
ends=[round(sum(times[:i])/10)*10 for i in range(len(times)+1)]
frames[0].save(out/(prefix+'-preview.gif'),save_all=True,append_images=frames[1:],
               loop=0,duration=[b-a for a,b in zip(ends,ends[1:])],disposal=2)

# Keep the full-size render separate from the unretouched in-game sprite.
if src!=out:
    Image.open(src/'detail.png').crop((0,0,384,384)).save(out/'rogue-runegard-detail.png')
ref=Image.open(out.parent.parent/'runegard-style-ref.jpg')
board=Image.new('RGB',(1120,320),'#f5e1d2')
for j,(label,tile) in enumerate([
    ('Thief   /   reference',ref.crop((277,275,417,415)).resize((240,240))),
    ('Rogue   /   SE detail',Image.open(out/'rogue-runegard-detail.png').crop((52,60,332,340))),
    ('Rogue   /   96 px sprite',Image.open(out/'rogue-runegard-preview-idle-4dir.png').crop((13,15,83,85)).resize((280,280),0)),
    ('Assassin   /   reference',ref.crop((513,503,653,643)).resize((240,240)))]):
    board.paste(tile,(280*j+(280-tile.width)//2,31 if tile.width==240 else 0),tile if tile.mode=='RGBA' else None)
    ImageDraw.Draw(board).text((280*j+140,294),label,anchor='mm',fill='#583644',font=ImageFont.load_default(size=16))
board.save(out/'rogue-runegard-comparison.png')
