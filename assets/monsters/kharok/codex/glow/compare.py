from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import shutil,json
original=Path('original')
original.mkdir(exist_ok=True)
clips=json.loads(Path('model.json').read_text())['timings']
for clip,ts in clips.items():
    name='kharok-'+clip+'-4dir.png'
    shutil.copy2(Path('../textured')/name,original/name)
    img=Image.open(name)
    assert img.size==(96*len(ts),384)
    assert set(img.getchannel('A').get_flattened_data())=={0,255}
h=Path('../qa-preview.html').read_text(encoding='utf8')
h=h.replace('Kharok-Codex.blend','Kharok-Glow.blend').replace('Codex　·','Codex　/　Solar pulse　·')
h=h.replace('<section>',"""<section><button id="version">Show static</button>""")
h=h.replace('const images={},buttons=', 'let images={}\nconst textured=images, original={},buttons=')
h=h.replace(' const img=images[name]',""" original[name]=new Image()
 original[name].src='original/kharok-'+name+'-4dir.png'
 const img=images[name]""")
h=h.replace("choose('idle');", """$('#version').onclick=async()=>{
 const target=images===textured?original:textured
 await Promise.all(Object.values(target).map(img=>img.decode()))
 images=target
 $('#version').textContent=images===textured?'Show static':'Show pulse'
 $('#sheet').href=images[clip].src
 frames.forEach((btn,i)=>paint(btn.querySelector('canvas').getContext('2d'),i,0))
 draw()
}
choose('idle');""")
h=h.replace('Space to pause　·　','').replace('<a id="sheet">','<a href="detail.png">3D render</a><a id="sheet">')
Path('qa-preview.html').write_text(h,encoding='utf8')
font=ImageFont.truetype('C:/Windows/Fonts/consolab.ttf',18)
frames=[]
for clip in ['idle','walk','attack','cast']:
    name='kharok-'+clip+'-4dir.png'
    for j,ms in enumerate(clips[clip]):
        page=Image.new('RGB',(768,420),'#24212a')
        draw=ImageDraw.Draw(page)
        for k,src in enumerate([original/name,Path(name)]):
            cell=Image.open(src).crop((96*j,0,96*(j+1),96)).resize((384,384),0)
            page.paste(cell,(384*k,0),cell)
            draw.text((384*k+192,392),['STATIC','SOLAR PULSE'][k],fill='#ffc685',anchor='mm',font=font)
        frames.append(page)
frames[0].save('compare.gif',save_all=True,append_images=frames[1:],duration=sum(list(clips.values())[:4],[]),loop=0)

