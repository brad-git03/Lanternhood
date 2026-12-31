import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
meta=json.loads(Path('hollow-regent-animation.json').read_text())
raw=Path('frames.bin').read_bytes()
assert len(raw)==240*36864
proof=Image.new('RGB',(960,672),'#655f72')
offset=0
for row,(act,clip) in enumerate(meta['clips'].items()):
    n=clip['framesPerDirection']
    sheet=Image.new('RGBA',(96*n,384))
    for d in range(4):
        for i in range(n):
            pos=(d*60+offset+i)*36864
            im=Image.frombytes('RGBA',(96,96),raw[pos:pos+36864])
            box=im.getbbox()
            assert box and min(box[:2])>0 and max(box[2:])<96,(act,d,i,box)
            sheet.paste(im,(96*i,96*d))
            if d==0:proof.paste(im,(96*i,96*row),im)
    sheet.save(meta['sheetPattern'].replace('{action}',act))
    offset+=n
proof.save('proof.png')
