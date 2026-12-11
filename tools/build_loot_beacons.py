"""Draw pixel-art loot beams, isometric floor rings, and a rarity comparison."""

import json
import math
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageDraw

from build_ninja_assets import ROOT, canvas, font, nearest, xy

OUT=ROOT/"assets/ui/loot-beacons"
SIZE=(64,112)
GROUND=(32,97)
ITEM=(32,93)
FRAME_COUNT=16
FRAME_MS=60
RINGS=(23,11.5)
PALETTES={
    "common":("Sky blue",(41,95,159),(78,169,243),(162,224,255),(225,247,255)),
    "uncommon":("Dark purple",(61,28,91),(117,56,180),(165,106,231),(211,170,252)),
    "rare":("Gold",(139,70,17),(222,140,37),(255,202,81),(255,242,176)),
    "mythic":("Red",(115,24,49),(214,45,64),(255,99,102),(255,180,173)),
}


def rgba(rgb,alpha):
    return (*rgb,max(0,min(255,round(alpha))))


def sparkle(draw,x,y,size,color):
    draw.line((x-size,y,x+size,y),fill=color)
    draw.line((x,y-size,x,y+size),fill=color)


def beam(palette,n):
    _,shadow,mid,light,white=palette
    frame=canvas(*SIZE)
    draw=ImageDraw.Draw(frame)
    xc,yc=GROUND
    theta=n*math.tau/FRAME_COUNT
    flash=(0,0,0,0,0,0,0,.25,1,.70,.38,.15,0,0,0,0)[n]
    rx,ry=RINGS
    # The shaft broadens toward the floor. Diminish its top and outer edge into alpha.
    for y in range(4,yc):
        f=(y-4)/(yc-4)
        fade=min(1,(y-4)/18)
        reach=5+8*f
        for x in range(xc-14,xc+15):
            dx=abs(x-xc)
            if dx>reach:
                continue
            falloff=(1-dx/reach)**1.6
            alpha=(68+51*f+27*flash)*fade*falloff
            if abs(x-xc)<=1:
                draw.point((x,y),fill=rgba(light,alpha))
            elif alpha>=6:
                draw.point((x,y),fill=rgba(mid if dx<=5 else shadow,alpha))

    floor=canvas(*SIZE)
    d=ImageDraw.Draw(floor)
    for ring in range(4):
        inset=ring*2
        d.ellipse((xc-rx-inset,yc-ry-inset/2,xc+rx+inset,yc+ry+inset/2),
                  outline=rgba(shadow,41+18*flash-6*ring),width=2)
    d.ellipse((xc-rx,yc-ry,xc+rx,yc+ry),fill=rgba(shadow,38+31*flash))
    d.ellipse((xc-rx,yc-ry,xc+rx,yc+ry),outline=rgba(mid,209+35*flash))
    d.ellipse((xc-rx+3,yc-ry+2,xc+rx-3,yc+ry-2),outline=rgba(light,80+69*flash))
    d.ellipse((xc-10,yc-4,xc+10,yc+4),fill=rgba(mid,45+40*flash))
    start=round(360*n/FRAME_COUNT)
    bounds=(xc-rx,yc-ry,xc+rx,yc+ry)
    d.arc(bounds,start,start+54,fill=rgba(light,236),width=2)
    d.arc(bounds,start+173,start+220,fill=rgba(light,150+45*flash),width=1)
    for k in (0,1,2,3):
        a=math.pi/4+k*math.pi/2
        px=xc+round(rx*math.cos(a))
        py=yc+round(ry*math.sin(a))
        d.point((px,py),fill=rgba(white,179+35*math.cos(theta+k)))
    frame.alpha_composite(floor)

    # Each moving highlight travels downward. It fades out before its phase wraps.
    motes=canvas(*SIZE)
    d=ImageDraw.Draw(motes)
    for k,(offset,phase) in enumerate(((-5,0),(5,6),(-9,11),(9,4),(-3,13),(3,8))):
        progress=((n+phase)%FRAME_COUNT)/FRAME_COUNT
        x=xc+offset+round(math.sin(2*theta+k)*1.5)
        y=9+round(progress*82)
        opacity=(math.sin(progress*math.pi)**.62)*(178 if k<2 else 116)
        d.line((x,y-3-(k%2),x,y),fill=rgba(light,opacity*.65))
        d.point((x,y),fill=rgba(white,opacity))
        if k<2 and (n+k)%4==1:
            sparkle(d,x,y,1,rgba(white,opacity*.88))
    phase=n/FRAME_COUNT
    y=8+round(86*min(1,phase/.5))
    if phase<.59:
        strength=math.sin(math.pi*min(.99,phase/.59))**.65
        d.line((xc,y-11,xc,y),fill=rgba(light,218*strength),width=1)
        d.line((xc-1,y-7,xc-1,y-1),fill=rgba(mid,125*strength))
        sparkle(d,xc,y,2,rgba(white,240*strength))
    for k,(x,y,peak) in enumerate(((14,89,2),(49,101,6),(27,105,10),(45,91,14),(19,101,9))):
        distance=min(abs(n-peak),FRAME_COUNT-abs(n-peak))
        if distance<3:
            sparkle(d,x,y,2 if distance==0 else 1,rgba(white,221-63*distance+k*2))
    if flash:
        d.ellipse((xc-4,yc-2,xc+4,yc+2),fill=rgba(light,128*flash))
        sparkle(d,xc,yc-2,3,rgba(white,191*flash))
    frame.alpha_composite(motes)
    return frame


def preview(variants):
    output=[]
    tile_sheet=Image.open(ROOT/"assets/crypt/crypt-floor-tiles.png").convert("RGBA")
    tile=tile_sheet.crop((0,0,64,32))
    item=Image.open(ROOT/"assets/ui/items/templar-broadsword.png").convert("RGBA")
    item=item.crop(item.getbbox())
    item.thumbnail((14,14),Image.Resampling.NEAREST)
    for i in range(FRAME_COUNT):
        screen=Image.new("RGBA",(764,294),"#222630")
        d=ImageDraw.Draw(screen)
        d.text((16,10),"LOOT BEACONS",font=font(20),fill="#e7e6ed")
        for j,(key,frames) in enumerate(variants.items()):
            x=16+j*186
            y=240
            d.rounded_rectangle((x,43,x+173,260),radius=5,fill="#303645")
            screen.alpha_composite(nearest(tile,2),(x+22,y-34))
            screen.alpha_composite(nearest(frames[i],1.8),(x+86-round(GROUND[0]*1.8),
                                                         y-round(GROUND[1]*1.8)))
            shown=nearest(item,1.8)
            screen.alpha_composite(shown,(x+86-shown.width//2,y-7-shown.height))
            d.text((x+9,270),key.capitalize(),font=font(16),fill=PALETTES[key][3])
        output.append(screen.convert("RGB"))
    sample=Image.new("RGB",(764,294*4))
    for i,n in enumerate((2,6,9,13)):
        sample.paste(output[n],(0,i*294))
    palette=sample.quantize(colors=256)
    frames=[f.quantize(palette=palette,dither=Image.Dither.NONE) for f in output]
    frames[0].save(OUT/"loot-beacons-preview.gif",save_all=True,append_images=frames[1:],
                   duration=FRAME_MS,loop=0,disposal=2)


def main():
    OUT.mkdir(parents=True,exist_ok=True)
    w,h=SIZE
    variants={key:[beam(palette,n) for n in range(FRAME_COUNT)] for key,palette in PALETTES.items()}
    files=[]
    rarities={}
    for key,frames in variants.items():
        sheet=canvas(w*FRAME_COUNT,h)
        for i,image in enumerate(frames):
            sheet.paste(image,(i*w,0))
        file=f"loot-beacon-{key}.png"
        sheet.save(OUT/file)
        files.append(file)
        rarities[key]={"file":file,"color":PALETTES[key][0]}
    manifest={
        "id":"loot-beacons","frameSize":{"width":w,"height":h},
        "frameCount":FRAME_COUNT,"frameMs":FRAME_MS,"playback":"loop","layout":"horizontal",
        "groundAnchor":xy(GROUND),"itemAnchor":xy(ITEM),
        "groundRing":{"width":46,"height":23,"projection":"2:1"},
        "rarities":rarities,
    }
    (OUT/"loot-beacons.json").write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")
    preview(variants)
    with ZipFile(OUT/"loot-beacon-kit.zip","w",ZIP_DEFLATED) as archive:
        for file in (*files,"loot-beacons.json","loot-beacons-preview.gif"):
            archive.write(OUT/file,f"loot-beacons/{file}")


if __name__=="__main__":
    main()
