"""Build swamp monster body sheets, pickup metadata, and modular effects."""

import json
import math
import random
from statistics import median
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageDraw, ImageEnhance

from build_desert_monsters import ACTIONS, BASE, PLAYBACK, effect_atlas, place, read_atlas, save_preview
from build_ninja_assets import DIRECTIONS, canvas, font, nearest, xy

CELL=64
ANCHOR=(32,60)
PREVIEW_SIZE=(748,218)

MONSTERS={
    "sporeling-dasher":("Sporeling Dasher","fast-melee-skirmisher",
                       ("Spotted Cap","Mycelium Tendril"),
                       ([190]*4,[75]*6,[85,95,75,55,110,95],[75,85,95,105,115,0])),
    "blightcap-brute":("Blightcap Brute","armored-bruiser",
                      ("Hardened Shelf Fungus","Bog Slime Gland"),
                      ([220]*4,[105,100,105,105,100,105],[105,115,125,60,120,110,95],[85,95,105,115,125,0])),
    "gloomspore-puffball":("Gloomspore Puffball","ranged-caster",
                          ("Glowing Spore Sac","Fen Mycelium Dust"),
                          ([180]*4,[85]*6,[95,110,115,65,110,100],[75,90,100,110,120,0])),
}
PALETTES={"sporeling-dasher":((99,65,120),(170,131,194),(224,193,233)),
          "blightcap-brute":((29,89,88),(67,166,156),(143,235,204)),
          "gloomspore-puffball":((43,100,111),(81,187,168),(186,243,197))}


def glow(frame,shift):
    for y in range(frame.height):
        for x in range(frame.width):
            r,g,b,a=frame.getpixel((x,y))
            if a and g>=105 and g>=r+18 and b>=92:
                frame.putpixel((x,y),(max(0,min(255,r+shift//2)),max(0,min(255,g+shift)),
                                      max(0,min(255,b+shift)),a))


def pose(raw,size,key,action,i):
    w,h=size
    out=canvas(CELL,CELL)
    sprite=raw.resize(size,Image.Resampling.BOX)
    # Retain detail from the painted source while keeping crisp, solid pixel edges.
    alpha=sprite.getchannel("A").point(lambda a:255 if a>=126 else 0)
    sprite=ImageEnhance.Color(sprite).enhance(1.13)
    sprite.putalpha(alpha)
    x,y=ANCHOR
    if key=="gloomspore-puffball" and (action!="death" or i<4):
        d=ImageDraw.Draw(out)
        d.ellipse((19,57,45,62),fill=(31,26,45,111))
        y-=(9,11,12,11,9,11)[i] if action!="death" else (8,5,3,1)[i]
        if action=="walk":
            for j in range(4):
                d.point((14+j*4+i%3,49-j%3),fill=(120,203,169,146-j*23))
    if key=="sporeling-dasher":
        if action=="walk":
            y-=(0,2,4,2,0,3)[i]
        if action=="idle":
            y-=(0,1,3,1)[i]
    if action=="attack":
        x+=(-1,-3,-3,7,3,0,0)[i]
    if key!="sporeling-dasher":
        shift={"idle":(0,9,17,8),"walk":(0,4,10,5,0,7),
               "attack":(0,8,18,23,9,0,0),"death":(0,6,-8,-16,-23,-31)}[action][i]
        glow(sprite,shift)
    out.alpha_composite(sprite,(max(1,min(CELL-1-w,x-w//2)),y-h))
    return out


def body_sheets(folder,key,spec,timing):
    motion=read_atlas(folder,"motion",spec["motion"])
    combat=read_atlas(folder,"combat",spec["combat"])
    groups=(motion[:2],motion[2:],combat[:2],combat[2:])
    output={}
    height={"sporeling-dasher":34,"blightcap-brute":45,"gloomspore-puffball":40}[key]
    for action,rows,ms in zip(ACTIONS,groups,timing,strict=True):
        pick=spec.get("select",{}).get(action,[list(range(len(ms)))]*2)
        sizes=spec.get("poseSizes",{}).get(action,[[None]*len(ms)]*2)
        source=[[row[i] for i in indices] for row,indices in zip(rows,pick,strict=True)]
        flat=[im for row in source for im in row]
        scale=min(height/median(row[0].height for row in source),
                  (CELL-2)/max(im.width for im in flat),48/max(im.height for im in flat))
        front,rear=[
            [pose(im,size or tuple(max(1,round(d*scale)) for d in im.size),key,action,i)
             for i,(im,size) in enumerate(zip(row,overrides,strict=True))]
            for row,overrides in zip(source,sizes,strict=True)
        ]
        output[action]=[front,[f.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for f in front],
                        [f.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for f in rear],rear]
    for idle,attack in zip(output["idle"],output["attack"],strict=True):
        attack[0]=idle[0]
        attack[-1]=idle[0]
    return output


def pack_rows(rows):
    out=canvas(CELL*len(rows[0]),CELL*len(rows))
    for row,frames in enumerate(rows):
        for i,frame in enumerate(frames):
            out.paste(frame,(i*CELL,row*CELL))
    return out


def facing_sockets(front,rear):
    opposite=lambda p:(CELL-1-p[0],p[1])
    return dict(zip(DIRECTIONS,map(xy,(front,opposite(front),opposite(rear),rear)),strict=True))


def cloud(key,frame,burst,sludge=False):
    w,h=(42,28) if burst else (30,20)
    out=canvas(w,h)
    d=ImageDraw.Draw(out)
    rng=random.Random(1673)
    deep,mid,light=((62,46,40),(112,86,60),(158,126,76)) if sludge else PALETTES[key]
    a=(216,211,162,107,48)[frame]
    center=w//2
    for j in range(8 if burst else 5):
        theta=j*math.tau/(8 if burst else 5)+.15
        spread=(5 if burst else 4)+frame*(2 if burst else 1)
        x=center+round(spread*math.cos(theta))
        y=h-9+round(spread*.40*math.sin(theta))-frame
        r=(3 if burst else 2)+rng.randrange(2)-(frame>2)
        if burst or sludge:
            d.ellipse((x-r,y-r,x+r,y+r),fill=(*deep,a))
            d.arc((x-r+1,y-r+1,x+r-1,y+r-1),170,350,fill=(*mid,a))
        d.point((x,y-2),fill=(*light,a))
        if j%2==0:
            d.point((x+2,y-4),fill=(*light,a//2))
    return out


def bolt(i):
    out=canvas(22,14)
    d=ImageDraw.Draw(out)
    d.polygon([(2+i,7),(9,4),(13,2),(18,4),(20,7),(17,11),(12,12),(8,10)],fill="#315451")
    d.polygon([(6+i,7),(12,4),(16,3),(19,7),(16,10),(11,10)],fill="#69ba9f")
    d.ellipse((12,5,17,9),fill="#a5e1b5")
    d.point((16,6),fill="#fff5c3")
    d.point((5+i,8),fill="#d2b275")
    return out


def fx_assets(folder,key):
    defs={
        "collapse-spores":([cloud(key,i,True) for i in range(5)],56,(21,22),False),
    }
    if key!="gloomspore-puffball":
        defs["spore-impact"]=([cloud(key,i,True) for i in range(5)],43,(21,17),False)
        defs["mud-step"]=([cloud(key,i,False,True) for i in range(5)],44,(15,14),False)
    if key=="sporeling-dasher":
        defs["idle-spores"]=([cloud(key,i,False) for i in range(5)],50,(15,13),False)
    if key=="gloomspore-puffball":
        defs["spore-bolt"]=([bolt(i) for i in range(4)],44,(17,7),True)
        defs["spore-impact"]=([cloud(key,i,True) for i in range(5)],44,(21,17),False)
    return ({k:v[0] for k,v in defs.items()},
            {k:effect_atlas(folder,k,*v) for k,v in defs.items()})


def preview(key,name,sheets,clips,fx,effects):
    output,delays,samples=[],[],[]
    for action in ACTIONS:
        clip=clips[action]
        ms=clip["durationMs"]
        total=sum(ms)
        looping=action in ("idle","walk")
        end=total*2 if looping else total+(620 if action=="death" else 240)
        for elapsed in range(0,end,40):
            t=elapsed%total if looping else elapsed
            i=next((j for j in range(len(ms)) if t<sum(ms[:j+1])),len(ms)-1)
            scene=Image.new("RGBA",PREVIEW_SIZE,"#20272a")
            d=ImageDraw.Draw(scene)
            d.text((14,10),name.upper()+"  /  "+action.upper(),font=font(20),fill="#dbe9df")
            for row,direction in enumerate(DIRECTIONS):
                left=12+row*183
                mirror=direction in ("sw","nw")
                x,y=left+88,171
                d.rounded_rectangle((left,43,left+176,203),radius=5,fill="#303b41")
                d.polygon([(x-32,y),(x,y-16),(x+32,y),(x,y+16)],outline="#6b7e77")
                d.text((left+8,179),direction.upper(),font=font(13),fill="#b9cbc9")
                origin_x,origin_y=x-2*ANCHOR[0],y-2*ANCHOR[1]
                scene.alpha_composite(nearest(sheets[action][row][i],2),(origin_x,origin_y))
                if action=="idle" and key=="sporeling-dasher":
                    place(scene,fx,effects,"idle-spores",t-ms[0],x,y+2*clip["effect"]["offset"]["y"],mirror,1.25)
                if action=="walk" and key!="gloomspore-puffball":
                    for cue in (0,3):
                        place(scene,fx,effects,"mud-step",t-sum(ms[:cue]),
                              x-(7 if cue else -7)*(-1 if mirror else 1),y,mirror)
                if action=="attack":
                    caster=key=="gloomspore-puffball"
                    point=clip["releaseOrigins" if caster else "impactOrigins"][direction]
                    px,py=origin_x+2*point["x"],origin_y+2*point["y"]
                    since=t-sum(ms[:3])
                    if caster:
                        progress=min(1,max(0,since/116))
                        travel=round(42*progress)
                        fx_x=px+travel*(-1 if mirror else 1)
                        lift=4*clip["projectileArcHeightPx"]*2*progress*(1-progress)
                        fx_y=py+round(travel*(.30 if row<2 else -.30)-lift)
                        if since<116:
                            place(scene,fx,effects,"spore-bolt",since,fx_x,fx_y,mirror,1.35)
                        else:
                            place(scene,fx,effects,"spore-impact",since-116,fx_x,fx_y,scale=1.25)
                    else:
                        place(scene,fx,effects,"spore-impact",since,px,py,mirror,1.35)
                if action=="death":
                    cue=clip["effect"]["cueIndex"]
                    place(scene,fx,effects,"collapse-spores",t-sum(ms[:cue]),x,y-6,mirror,1.4)
            rgb=scene.convert("RGB")
            output.append(rgb)
            delays.append(40)
            if elapsed%160==0:
                samples.append(rgb)
    w,h=PREVIEW_SIZE
    swatch=Image.new("RGB",(w,h*len(samples)))
    for i,im in enumerate(samples):
        swatch.paste(im,(0,h*i))
    palette=swatch.quantize(colors=256)
    return [im.quantize(palette=palette,dither=Image.Dither.NONE) for im in output],delays


def build(key):
    name,role,drops,timing=MONSTERS[key]
    folder=BASE/key
    spec=json.loads((folder/"source/poses.json").read_text(encoding="utf-8-sig"))
    sheets=body_sheets(folder,key,spec,timing)
    fx,effects=fx_assets(folder,key)
    files=[]
    clips={}
    for action,ms,mode in zip(ACTIONS,timing,PLAYBACK,strict=True):
        file=f"{key}-{action}-4dir.png"
        pack_rows(sheets[action]).save(folder/file)
        files.append(file)
        clips[action]={"framesPerDirection":len(ms),"durationMs":ms,"playback":mode}
    attack=clips["attack"]
    attack["impactIndex"]=3
    attack["impactFx"]="spore-impact"
    clips["death"]["effect"]={"name":"collapse-spores",
                             "cueIndex":1 if key=="gloomspore-puffball" else 3,"anchor":"ground"}
    if key=="gloomspore-puffball":
        sources=spec["releaseOrigins"]
        attack.update({"releaseIndex":3,"projectile":"spore-bolt","contact":"on-projectile-hit",
                       "projectileArcHeightPx":7,
                       "releaseOrigins":facing_sockets(*sources)})
    else:
        attack["impactOrigins"]=facing_sockets(*spec["impactOrigins"])
        clips["walk"]["footfallFx"]={"name":"mud-step","cueIndices":[0,3],"anchor":"ground"}
    if key=="blightcap-brute":
        attack["heavyHitReactions"]=["lantern-guard","sanctuary"]
    if key=="sporeling-dasher":
        clips["idle"]["effect"]={"name":"idle-spores","cueIndex":1,"offset":xy((0,-27))}
    manifest={"id":key,"name":name,"combatRole":role,"frameSize":{"width":CELL,"height":CELL},
              "rowOrder":DIRECTIONS,"groundAnchor":xy(ANCHOR),"sheetPattern":f"{key}-{{action}}-4dir.png",
              "clips":clips,"effects":effects,
              "drops":[{"itemId":label.lower().replace(" ","-"),"name":label,"rarity":rarity}
                       for label,rarity in zip(drops,("common","uncommon"),strict=True)]}
    file=f"{key}-animation.json"
    (folder/file).write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")
    gif=f"{key}-preview.gif"
    save_preview(folder/gif,*preview(key,name,sheets,clips,fx,effects))
    files.extend([file,gif,*(e["file"] for e in effects.values())])
    with ZipFile(folder/f"{key}-kit.zip","w",ZIP_DEFLATED) as archive:
        for f in files:
            archive.write(folder/f,f"{key}/{f}")
    return files


if __name__=="__main__":
    with ZipFile(BASE/"swamp-monster-kits.zip","w",ZIP_DEFLATED) as bundle:
        for monster in MONSTERS:
            for path in build(monster):
                bundle.write(BASE/monster/path,f"{monster}/{path}")
