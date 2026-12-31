import json
from PIL import Image
from pathlib import Path
raw=Path('frames.bin').read_bytes()
assert len(raw)==168*144*144*4
clips=json.loads(Path('model.json').read_text())['timings']
proof=Image.new('RGB',(1440,720),'#88808a')
offset=0
for row,(act,ts) in enumerate(clips.items()):
    sheet=Image.new('RGBA',(len(ts)*144,576))
    for d in range(4):
        for j in range(len(ts)):
            pos=(d*42+offset+j)*82944
            im=Image.frombytes('RGBA',(144,144),raw[pos:pos+82944])
            box=im.getbbox()
            assert box and min(box[:2])>0 and max(box[2:])<144,(act,d,j,box)
            sheet.paste(im,(144*j,144*d))
            if not d:proof.paste(im,(144*j,144*row),im)


    sheet.save('vaelthorn-'+act+'-4dir.png')
    offset+=len(ts)
proof.save('proof.png')

