"""Run after knight.py -- export. Uses proof.py and imageio-ffmpeg."""
from proof import *
import imageio_ffmpeg as ff
tile=192
atlas=Image.new('RGBA',(tile*32,tile*8))
for row in range(8):
    for f in range(32):
        im=render(0,f+1,row*45,tile,6.45,(0,0,2.57))
        box=im.getchannel('A').point(lambda x:255 if x>20 else 0).getbbox()
        assert min(box)>0 and max(box)<tile,box
        atlas.paste(im,(tile*f,tile*row))
atlas.save(out/'Idle_Stand.png')
def font(size,bold=False):
    return ImageFont.truetype('C:/Windows/Fonts/'+('arialbd' if bold else 'arial')+'.ttf',size)
def panel(w,h):
    bg=Image.new('RGB',(w,h),'#141623')
    d=ImageDraw.Draw(bg)
    for i in range(0,w,48):d.line((i,0,i,h),'#1d2030')
    for i in range(0,h,48):d.line((0,i,w,i),'#1d2030')
    return bg
def add(bg,im,x,y):
    bg.paste(im,(round(x-im.width/2),round(y-im.height/2)),im)
def label(bg,x,y,text,size=16,fill='#bad1e1'):
    ImageDraw.Draw(bg).text((x,y),text,font=font(size,True),anchor='mm',fill=fill)
names=['Idle','Walk','Combat stance','Left guard','Right guard','Dash crouch','High guard','Rested plant','Downward slash','Horizontal cleave','Thrust lunge','Kneel plant','Aura burst']
views=[(0,6.5),(60,6.9),(20,6.5),(0,6.6),(0,6.6),(48,7.4),(32,7.35),(0,6.6),(67,8.75),(24,8.9),(80,8.9),(64,6.7),(0,8.5)]
def pose(i,f,s):
    a,span=views[i]
    return render(i,f,a,s,span,(0,-1.15 if i==10 else 0,2.71 if i in (6,8,12) else 2.36))
sheet=panel(1600,1190)
label(sheet,800,45,'CRIMSON KNIGHT',32,'#fff2e6')
for j in range(8):
    add(sheet,render(0,1,45*j,212,6.45,(0,0,2.57)),100+200*j,188)
    label(sheet,100+200*j,307,str(45*j)+'°')
for j,(i,f) in enumerate([(1,1),(1,7),(2,1),(3,4),(4,4),(5,4),(6,4),(7,4)]):
    x=j*200+100
    add(sheet,pose(i,f,214),x,450)
    label(sheet,x,573,names[i] if i!=1 else ('Contact' if f==1 else 'Passing'))
for j,(i,f) in enumerate([(8,10),(9,10),(10,10),(11,22),(12,18)]):
    x=270+j%3*530 if j<3 else 530+530*(j-3)
    y=718 if j<3 else 1000
    add(sheet,pose(i,f,346 if i!=11 else 304),x,y)
    label(sheet,x,y+156,names[i],19,'#79e7ff')
sheet.save(out/'Lineup.png')
writer=ff.write_frames(str(out/'Crimson-Knight.mp4'),(960,640),fps=24,quality=9,macro_block_size=16)
writer.send(None)
for i,c in enumerate(clips):
    pictures=[]
    for f in range(1,clips[c]+1):
        bg=panel(960,640)
        d=ImageDraw.Draw(bg)
        d.rectangle((0,0,960,65),'#10111b')
        d.text((34,22),'CRIMSON KNIGHT',font=font(20,True),fill='#fff1e4')
        d.text((926,22),c,font=font(20,True),anchor='ra',fill='#7ceeff')
        if i==0:
            for j in range(8):
                x=j%4*240+120;y=195+j//4*249
                im=atlas.crop(((f-1)*tile,j*tile,f*tile,(j+1)*tile))
                add(bg,im.resize((234,234)),x,y)
                label(bg,x,y+110,str(j*45)+'°')
        else:
            im=pose(i,f,553)
            box=im.getchannel('A').point(lambda x:255 if x>24 else 0).getbbox()
            if min(box)==0 or max(box)==553:print('Check framing',c,f,box)
            add(bg,im,480,331)
        label(bg,91,608,'24 FPS',16)
        label(bg,865,608,'%02d / %02d'%(f,clips[c]),16)
        d.rectangle((161,606,798,610),'#373745')
        d.rectangle((161,606,161+637*f/clips[c],610),'#f04a5c')
        pictures.append(bg.tobytes())
    for _ in range(2 if i<=2 or 8<=i<=10 else 1):
        for data in pictures:writer.send(data)
    for _ in range(17 if 3<=i<=7 or i>=11 else 0):writer.send(pictures[-1])
writer.close()
