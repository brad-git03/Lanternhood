import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
meta=json.loads(Path('abyssal-reaper-animation.json').read_text())
raw=Path('frames.bin').read_bytes()
assert len(raw)==288*148800
proof=Image.new('RGB',(2000,1674),'#655f72')
offset=0
for row,(act,clip) in enumerate(meta['clips'].items()):
    n=clip['framesPerDirection']
    sheet=Image.new('RGBA',(200*n,744))
    for d in range(4):
        for i in range(n):
            pos=(d*72+offset+i)*148800
            im=Image.frombytes('RGBA',(200,186),raw[pos:pos+148800])
            box=im.getbbox()
            assert box and min(box[:2])>0 and box[2]<200 and box[3]<186,(act,d,i,box)
            sheet.paste(im,(200*i,186*d))
            if d==0:proof.paste(im,(200*i,186*row),im)
    sheet.save(meta['sheetPattern'].replace('{action}',act))
    offset+=n
proof.save('proof.png')
