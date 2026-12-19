"""Package a four-direction monster kit (default ember-regent), standalone viewer and flattened ACT/SPR pair."""
import json
from pathlib import Path
import sys
from struct import pack
from zipfile import ZipFile, ZIP_DEFLATED
from PIL import Image

root = Path(__file__).resolve().parents[1]
slug = sys.argv[1] if len(sys.argv)>1 else 'ember-regent'
art = root / 'assets/monsters' / slug
out = root / 'previews' / slug
out.mkdir(exist_ok=True)
manifest = art / f'{slug}-animation.json'
kit = json.loads(manifest.read_text())
w, h = (kit['frameSize'][k] for k in ('width','height'))
ax, ay = (kit['groundAnchor'][k] for k in ('x','y'))
template = Path(__file__).with_name('ember-regent-preview.html').read_text(encoding='utf-8-sig')
def viewer(prefix):
    config = dict(kit, sheetPattern=prefix+kit['sheetPattern'])
    return template.replace('Ember Regent', kit['name']).replace('/*KIT*/null',json.dumps(config))
(out/'index.html').write_text(viewer(f'../../assets/monsters/{slug}/'),encoding='utf-8')

# Keep all RGBA values using the uncompressed true-colour SPR 2.1 section.
sprites = []
indices = {}
actions = bytearray(pack('<4sH10x',b'AC\x05\x02',40))
delays = []
files = [manifest]
demo = []
durations = []
for name in ('idle','walk','attack','hurt','death'):
    clip = kit['clips'][name]
    count = clip['framesPerDirection']
    ms = sum(clip['durationMs'])/count
    assert len(clip['durationMs']) == count and all(abs(t-ms)<1 for t in clip['durationMs'])
    path = art / kit['sheetPattern'].replace('{action}',name)
    files.append(path)
    sheet = Image.open(path).convert('RGBA')
    assert sheet.size == (w*count,h*4)
    rows = {}
    for row, direction in enumerate(kit['rowOrder']):
        frames = rows[direction] = []
        for n in range(count):
            image = sheet.crop((w*n,h*row,w*(n+1),h*(row+1)))
            bounds = image.getbbox()
            if bounds is None:
                assert name=='death'
                frames.append(None)
                continue
            x,y,r,b = bounds
            assert x>0 and y>0 and r<w and b<h, (name,direction,n,bounds)
            piece = image.crop(bounds)
            pw,ph = piece.size
            key = (pw,ph,piece.tobytes())
            index = indices.get(key)
            mirrored = False
            if index is None:
                reverse = piece.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                index = indices.get((pw,ph,reverse.tobytes()))
                mirrored = index is not None
            if index is None:
                index = indices[key] = len(sprites)
            # The ACT mirror reflects around the layer origin, not a pixel centre.
            pivot = pw-pw//2 if mirrored else pw//2
            frames.append((x+pivot-ax,y+ph//2-ay+16,index,mirrored,pw,ph))
            if index < len(sprites):
                continue
            a,bch,g,red = reversed(piece.split())
            abgr = Image.merge('RGBA',(a,bch,g,red)).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
            sprites.append(pack('<HH',pw,ph)+abgr.tobytes())
    # ACT requires eight slots. Cardinal slots reuse the adjacent diagonal.
    for direction in ('se','sw','sw','nw','nw','ne','ne','se'):
        actions += pack('<i',count)
        delays.append(ms/25)
        for n, layer in enumerate(rows[direction]):
            actions += pack('<32xi',int(layer is not None))
            if layer:
                x,y,index,mirror,pw,ph = layer
                actions += pack('<5i2f4i',x,y,index,mirror,-1,1,1,0,1,pw,ph)
            cue = 0 if name=='attack' and n==clip.get('impactIndex') else -1
            actions += pack('<ii',cue,0)
    if name in ('idle','walk','attack'):
        for n in range(count):
            board = Image.new('RGB',(2*w,2*h),'#211e28')
            for k,direction in enumerate(('nw','ne','sw','se')):
                j = kit['rowOrder'].index(direction)
                cell = sheet.crop((n*w,j*h,(n+1)*w,(j+1)*h))
                board.paste(cell,(k%2*w,k//2*h),cell)
            demo.append(board.quantize(256, dither=Image.Dither.NONE))
            durations.append(10*(round((n+1)*ms/10)-round(n*ms/10)))
actions += pack('<i40s40f',1,b'atk',*delays)
spr = pack('<4sHH',b'SP\x01\x02',0,len(sprites))+b''.join(sprites)+bytes(1024)
demo[0].save(out/'preview.gif',save_all=True,append_images=demo[1:],duration=durations,loop=0,optimize=False)
with ZipFile(out/(slug.title()+'.zip'),'w',ZIP_DEFLATED) as archive:
    for path in files:
        archive.write(path,path.name)
    archive.writestr('index.html',viewer(''))
    archive.writestr(slug.replace('-','_')+'.act',actions)
    archive.writestr(slug.replace('-','_')+'.spr',spr)
print('Packaged',len(sprites),'unique sprites')
