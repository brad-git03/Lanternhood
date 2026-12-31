import json
from PIL import Image
from pathlib import Path
raw=Path('frames.bin').read_bytes()
assert len(raw)==168*96*96*4
clips=json.loads(Path('model.json').read_text())['timings']
proof=Image.new('RGB',(960,480),'#88808a')
offset=0
for row,(act,ts) in enumerate(clips.items()):
    sheet=Image.new('RGBA',(len(ts)*96,384))
    for d in range(4):
        for j in range(len(ts)):
            pos=(d*42+offset+j)*36864
            im=Image.frombytes('RGBA',(96,96),raw[pos:pos+36864])
            box=im.getbbox()
            assert box and min(box[:2])>0 and max(box[2:])<96,(act,d,j,box)
            sheet.paste(im,(96*j,96*d))
            if not d:proof.paste(im,(96*j,96*row),im)


    sheet.save('serpent-'+act+'-4dir.png')
    offset+=len(ts)
proof.save('proof.png')


