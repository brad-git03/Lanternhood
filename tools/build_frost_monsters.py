"""Pack frost monster action sheets, separate effects, and previews."""

import json
import math
import random
from statistics import median
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageDraw

from build_desert_monsters import ACTIONS, BASE, PLAYBACK, core_position, effect_atlas, place, read_atlas, save_preview
from build_ninja_assets import ANCHOR, CELL, DIRECTIONS, canvas, font, nearest, xy

MONSTERS={
    "rimefang-wolf":("Rimefang Wolf","fast-melee-skirmisher",
                    ("Frosted Wolf Pelt","Rimefang"),
                    ([200]*4,[75]*6,[85,95,75,55,110,95],[75,85,95,105,115,0])),
    "frostback-brute":("Frostback Brute","armored-bruiser",
                      ("Glacial Ice Shard","Frozen Hide"),
                      ([220]*4,[105,100,105,105,100,105],[105,115,125,60,120,110,95],[85,95,105,115,125,0])),
    "cryowisp":("Cryowisp","ranged-caster",
                ("Chilled Essence","Permafrost Crystal"),
                ([180]*4,[85]*6,[95,110,115,65,110,100],[75,90,100,110,120,0])),
}
FOOTPRINTS={"rimefang-wolf":1.5,"frostback-brute":2}


def glint(sprite,i):
    shift=(0,9,17,7,2,0,4)[i]
    frame=sprite.copy()
    px=frame.load()
    for y in range(frame.height):
        for x in range(frame.width):
            r,g,b,a=px[x,y]
            if a and b>110 and b>r+22 and g>r+14:
                px[x,y]=(min(255,r+shift),min(255,g+shift),min(255,b+shift),a)
    return frame


def make_pose(raw,size,key,action,i):
    w,h=size
    scale=FOOTPRINTS.get(key,1)
    cell=round(CELL*scale)
    sprite=raw.resize(size,Image.Resampling.BOX if scale>1 else Image.Resampling.NEAREST)
    if scale>1:
        sprite.putalpha(sprite.getchannel("A").point(lambda a:255 if a>=126 else 0))
    ox,oy=(round(n*scale) for n in ANCHOR)
    frame=canvas(cell,cell)
    if key=="cryowisp" and (action!="death" or i<4):
        step=(0,1,2,1,0,1)[i]
        lift=(6,5,3,1)[i] if action=="death" else 5+step
        d=ImageDraw.Draw(frame)
        d.ellipse((14,43,34,46),fill=(28,36,55,108))
        if action=="walk":
            for j in range(4):
                d.point((10+3*j+(i%3),45-j%2),fill=(151,216,232,146-j*22))
        oy-=lift
    if action=="attack":
        ox+=round((-1,-2,-2,4,2,0,0)[i]*scale)
    x=max(1,min(cell-1-w,ox-w//2))
    if key!="rimefang-wolf":
        sprite=glint(sprite,i)
    frame.alpha_composite(sprite,(x,oy-h))
    return frame


def body_sheets(folder,key,spec,timings):
    motion=read_atlas(folder,"motion",spec["motion"])
    combat=read_atlas(folder,"combat",spec["combat"])
    result={}
    for action,raw,ms in zip(ACTIONS,(motion[:2],motion[2:],combat[:2],combat[2:]),timings,strict=True):
        pick=spec.get("select",{}).get(action,[list(range(len(ms)))]*2)
        selected=[[row[i] for i in indices] for row,indices in zip(raw,pick,strict=True)]
        minimum=[f for row in selected for f in row]
        reference=[r[0] for r in selected]
        if key=="rimefang-wolf":
            target=35/median(f.width for f in reference)
        else:
            target=(35 if key=="frostback-brute" else 31)/median(f.height for f in reference)
        scale=min(target,45/max(f.width for f in minimum),38/max(f.height for f in minimum))
        sizes=spec.get("poseSizes",{}).get(action,[[None]*len(ms)]*2)
        front,rear=[
            [make_pose(frame,tuple(round(n*FOOTPRINTS.get(key,1)) for n in
                                   (size or tuple(max(1,round(d*scale)) for d in frame.size))),key,action,i)
             for i,(frame,size) in enumerate(zip(row,overrides,strict=True))]
            for row,overrides in zip(selected,sizes,strict=True)
        ]
        result[action]=[front,[f.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for f in front],
                        [f.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for f in rear],rear]
    for idle,attack in zip(result["idle"],result["attack"],strict=True):
        attack[0]=idle[0]
        attack[-1]=idle[0]
    return result


def ice_arc(i):
    image=canvas(34,32)
    d=ImageDraw.Draw(image)
    alpha=(255,216,162,108,52)[i]
    for j in range(3):
        x,y=2+j*5+i,3+j*4
        d.arc((x,y,x+19-j,y+19),290,75,fill=(115,207,238,alpha),width=2 if i<2 else 1)
        d.arc((x+3,y+3,x+17-j,y+16),310,54,fill=(225,252,255,alpha),width=1)
        d.point((x+16,y+1),fill=(196,244,255,alpha))
    return image


def flecks(i,mode):
    frame=canvas(38,26)
    d=ImageDraw.Draw(frame)
    a=(222,206,165,116,53)[i]
    rng=random.Random(21857)
    if mode=="puff":
        for j in range(4):
            x=19+(j-2)*(4+i)
            y=20-j%2-i
            r=3+(i+j%2)//2
            d.ellipse((x-r,y-r,x+r,y+r),fill=(126,169,194,a))
            d.ellipse((x-r+1,y-r+1,x+r-1,y+r-3),fill=(208,232,240,a))
    for j in range(7):
        s=rng.randrange(-3,4)
        x=max(3,min(34,19+(j-3)*(2+i)+s))
        y=max(6,18-i-(j%3)*(2+i))
        if mode=="ice":
            d.polygon([(x-2,y+1),(x,y-5),(x+2,y+2),(x,y+3)],fill=(126,182,214,a))
            d.line((x,y-4,x,y+1),fill=(225,250,254,a))
        elif mode=="mist":
            r=2+i//2
            x=8+j*3+i
            y=14-j%3-i
            d.ellipse((x-r,y-r,x+r,y+r),fill=(167,211,224,a//2))
        else:
            d.rectangle((x,y,x+(i<2),y+1),fill=(212,246,251,a))
            if j%2==0:
                d.point((x-2,y+2),fill=(140,201,222,a//2))
    return frame


def ice_bolt(i):
    frame=canvas(28,14)
    d=ImageDraw.Draw(frame)
    d.polygon([(1+i,7),(10,3),(19,2),(26,7),(19,10),(10,11)],fill="#3a657e")
    d.polygon([(6+i,7),(13,4),(20,4),(25,7),(19,9),(12,9)],fill="#78d5e8")
    d.polygon([(11+i,7),(19,5),(24,7),(19,8)],fill="#d7fcff")
    d.point((8+i,4+i%2),fill="#aadbeb")
    return frame


def flash(i):
    frame=canvas(26,24)
    d=ImageDraw.Draw(frame)
    a=(255,218,156,91,43)[i]
    r=min(10,4+2*i)
    for j in range(8):
        t=j*math.tau/8
        x,y=13+round((r-2)*math.cos(t)),12+round((r-2)*math.sin(t))
        u,v=13+round((r+3)*math.cos(t)),12+round((r+3)*math.sin(t))
        d.line((x,y,u,v),fill=(128,219,242,a))
    if i<2:
        d.line((9,12,17,12),fill=(232,254,255,a))
        d.line((13,8,13,16),fill=(232,254,255,a))
    return frame


def build_fx(folder,key):
    defs={}
    if key in ("rimefang-wolf","frostback-brute"):
        defs["frost-arc"]=([ice_arc(i) for i in range(5)],45,(18,16),False)
    if key=="rimefang-wolf":
        defs["cold-breath"]=([flecks(i,"mist") for i in range(5)],48,(9,14),False)
        defs["snow-puff"]=([flecks(i,"snow") for i in range(5)],47,(19,19),False)
        defs["collapse-snow"]=([flecks(i,"puff") for i in range(5)],52,(19,20),False)
    else:
        defs["ice-shatter"]=([flecks(i,"ice") for i in range(5)],55,(19,19),False)
    if key=="cryowisp":
        defs["ice-lance"]=([ice_bolt(i) for i in range(4)],38,(23,7),True)
        defs["release-flash"]=([flash(i) for i in range(5)],34,(13,12),False)
        defs["ice-impact"]=([flash(i) for i in range(5)],47,(13,12),False)
    frames={k:v[0] for k,v in defs.items()}
    meta={k:effect_atlas(folder,k,*args) for k,args in defs.items()}
    return frames,meta


def facing_sockets(front,rear,scale=1):
    front,rear=[tuple(round(n*scale) for n in point) for point in (front,rear)]
    right=round(CELL*scale)-1
    return dict(zip(DIRECTIONS,map(xy,(front,(right-front[0],front[1]),
                                      (right-rear[0],rear[1]),rear)),strict=True))


def pack_rows(rows):
    cell=rows[0][0].width
    atlas=canvas(cell*len(rows[0]),cell*len(rows))
    for row,frames in enumerate(rows):
        for i,frame in enumerate(frames):
            atlas.paste(frame,(i*cell,row*cell))
    return atlas


def preview(key,name,sheets,clips,fx,effects):
    output,timing,samples=[],[],[]
    footprint=FOOTPRINTS.get(key,1)
    anchor=tuple(round(v*footprint) for v in ANCHOR)
    extra=round(CELL*(footprint-1))
    width,height=748+extra*4,192+extra*2
    for action in ACTIONS:
        clip=clips[action]
        ms=clip["durationMs"]
        cycle=sum(ms)
        loops=2 if action in ("idle","walk") else 1
        end=cycle*loops+(650 if action=="death" else 235 if action=="attack" else 0)
        for elapsed in range(0,end,40):
            t=elapsed%cycle if loops==2 else elapsed
            i=next((j for j in range(len(ms)) if t<sum(ms[:j+1])),len(ms)-1)
            scene=Image.new("RGBA",(width,height),"#242531")
            d=ImageDraw.Draw(scene)
            d.text((14,10),name.upper()+"  /  "+action.upper(),font=font(20),fill="#e1edf2")
            for row,direction in enumerate(DIRECTIONS):
                left=12+row*(183+extra)
                mirror=direction in ("sw","nw")
                x,y=left+88+extra//2,145+extra*2
                ax,ay=x-2*anchor[0],y-2*anchor[1]
                rx,ry=round(32*footprint),round(16*footprint)
                d.rounded_rectangle((left,43,left+176+extra,177+extra*2),radius=5,fill="#303746")
                d.polygon([(x-rx,y),(x,y-ry),(x+rx,y),(x,y+ry)],outline="#5a7180")
                d.text((left+8,153+extra*2),direction.upper(),font=font(13),fill="#b7c8d2")
                scene.alpha_composite(nearest(sheets[action][row][i],2),(ax,ay))
                if action=="attack":
                    point=(clip["releaseOrigins"] if key=="cryowisp" else clip["impactOrigins"])[direction]
                    px,py=ax+2*point["x"],ay+2*point["y"]
                    since=t-sum(ms[:3])
                    if key=="cryowisp":
                        place(scene,fx,effects,"release-flash",since,px,py,scale=1.15)
                        span=min(44,max(0,round(since*.38)))
                        sx=px+span*(-1 if mirror else 1)
                        sy=py+round(span*(.32 if row<2 else -.32))
                        if since<120:
                            place(scene,fx,effects,"ice-lance",since,sx,sy,mirror,1.2)
                        else:
                            place(scene,fx,effects,"ice-impact",since-120,sx,sy,scale=1.1)
                    else:
                        place(scene,fx,effects,"frost-arc",since,px,py,mirror,1.45)
                    if key=="rimefang-wolf":
                        snout=clip["windupFx"]["origins"][direction]
                        place(scene,fx,effects,"cold-breath",t-ms[0],
                              ax+2*snout["x"],ay+2*snout["y"],mirror,1)
                if action=="idle" and key=="rimefang-wolf":
                    nose=clip["breathFx"]["origins"][direction]
                    place(scene,fx,effects,"cold-breath",t-ms[0],ax+2*nose["x"],ay+2*nose["y"],mirror)
                if action=="walk" and key=="rimefang-wolf":
                    for cue in (0,3):
                        place(scene,fx,effects,"snow-puff",t-sum(ms[:cue]),x+(-12 if mirror else 12),y,scale=.8)
                if action=="death":
                    cue=clip["effect"]["cueIndex"]
                    place(scene,fx,effects,clip["effect"]["name"],t-sum(ms[:cue]),x,
                          y if key=="rimefang-wolf" else y-20,scale=1.45)
            rgb=scene.convert("RGB")
            output.append(rgb)
            timing.append(40)
            if elapsed%160==0:
                samples.append(rgb)
    palette=Image.new("RGB",(width,height*len(samples)))
    for i,frame in enumerate(samples):
        palette.paste(frame,(0,height*i))
    palette=palette.quantize(colors=256)
    return [im.quantize(palette=palette,dither=Image.Dither.NONE) for im in output],timing


def build(key):
    name,role,drops,timings=MONSTERS[key]
    folder=BASE/key
    spec=json.loads((folder/"source/poses.json").read_text(encoding="utf-8-sig"))
    footprint=FOOTPRINTS.get(key,1)
    cell=round(CELL*footprint)
    sheets=body_sheets(folder,key,spec,timings)
    fx,effects=build_fx(folder,key)
    clips={}
    files=[]
    for action,ms,kind in zip(ACTIONS,timings,PLAYBACK,strict=True):
        file=f"{key}-{action}-4dir.png"
        pack_rows(sheets[action]).save(folder/file)
        files.append(file)
        clips[action]={"framesPerDirection":len(ms),"durationMs":ms,"playback":kind}
    attack=clips["attack"]
    attack["impactIndex"]=3
    clips["death"]["effect"]={"name":"collapse-snow" if key=="rimefang-wolf" else "ice-shatter",
                             "cueIndex":{"rimefang-wolf":3,"frostback-brute":2,"cryowisp":1}[key],
                             "anchor":"ground" if key=="rimefang-wolf" else "body"}
    if key=="cryowisp":
        points=spec.get("releaseOrigins") or [core_position(sheets["attack"][r][3]) for r in (0,3)]
        attack.update({"releaseIndex":3,"releaseOrigins":facing_sockets(*points),"projectile":"ice-lance",
                       "releaseFx":"release-flash","hitFx":"ice-impact","contact":"on-projectile-hit"})
    else:
        attack.update({"impactFx":"frost-arc","impactOrigins":facing_sockets(*spec["impactOrigins"],footprint)})
    if key=="frostback-brute":
        attack["heavyHitReactions"]=["lantern-guard","sanctuary"]
    if key=="rimefang-wolf":
        nose=facing_sockets(*spec["breathOrigins"],footprint)
        clips["idle"]["breathFx"]={"name":"cold-breath","cueIndex":1,"origins":nose}
        clips["walk"]["footfallFx"]={"name":"snow-puff","cueIndices":[0,3],"anchor":"ground"}
        attack["windupFx"]={"name":"cold-breath","cueIndex":1,"origins":nose}
    data={"id":key,"name":name,"combatRole":role,"frameSize":{"width":cell,"height":cell},
          "groundAnchor":xy(tuple(round(v*footprint) for v in ANCHOR)),"rowOrder":DIRECTIONS,"sheetPattern":f"{key}-{{action}}-4dir.png",
          "clips":clips,"effects":effects,
          "drops":[{"itemId":label.lower().replace(" ","-"),"name":label,"rarity":rarity}
                   for label,rarity in zip(drops,("common","uncommon"),strict=True)]}
    if key in FOOTPRINTS:
        data["footprintTiles"]=footprint
    manifest=f"{key}-animation.json"
    (folder/manifest).write_text(json.dumps(data,indent=2)+"\n",encoding="utf-8")
    frames,ms=preview(key,name,sheets,clips,fx,effects)
    demo=f"{key}-preview.gif"
    save_preview(folder/demo,frames,ms)
    files.extend([manifest,demo,*(e["file"] for e in effects.values())])
    with ZipFile(folder/f"{key}-kit.zip","w",ZIP_DEFLATED) as archive:
        for file in files:
            archive.write(folder/file,f"{key}/{file}")
    return files


if __name__=="__main__":
    with ZipFile(BASE/"frost-monster-kits.zip","w",ZIP_DEFLATED) as bundle:
        for monster in MONSTERS:
            for path in build(monster):
                bundle.write(BASE/monster/path,f"{monster}/{path}")
