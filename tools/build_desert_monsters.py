"""Build game-size desert monster sheets, effects, manifests, and previews."""

import argparse
import json
import math
from statistics import median
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageDraw

from build_ninja_assets import ANCHOR, CELL, DIRECTIONS, ROOT, canvas, font, nearest, pack_rows, xy

MONSTERS = {
    "dune-stalker":{
        "name":"Dune Stalker","role":"fast-melee-skirmisher",
        "drops":("Coarse Savanna Pelt","Jackal Fang"),
        "idle":[200]*4,"walk":[75]*6,"attack":[85,95,75,55,110,95],"death":[75,85,95,105,115,0],
    },
    "sunscale-scorpion":{
        "name":"Sunscale Scorpion","role":"armored-bruiser",
        "drops":("Cracked Chitin Plate","Venomous Stinger"),
        "idle":[210]*4,"walk":[95]*6,"attack":[100,115,120,60,120,110,95],"death":[80,95,105,115,125,0],
    },
    "dustwisp":{
        "name":"Dustwisp","role":"ranged-caster",
        "drops":("Sun-Baked Sand Core","Mirage Shard"),
        "idle":[170]*4,"walk":[85]*6,"attack":[95,110,115,65,110,100],"death":[75,90,100,110,120,0],
    },
}
ACTIONS = ("idle","walk","attack","death")
PLAYBACK = ("loop","loop","once","hold-last")
BASE = ROOT/"assets/monsters"


def read_atlas(folder,kind,spec):
    with Image.open(folder/"source"/f"{kind}.png") as image:
        atlas=image.convert("RGBA")
    atlas.putalpha(atlas.getchannel("A").point(lambda a:255 if a>=spec.get("alpha",178) else 0))
    rows=[]
    for row,edges in enumerate(spec["x"]):
        top,bottom=spec["y"][row:row+2]
        poses=[]
        for left,right in zip(edges,edges[1:]):
            cell=atlas.crop((left,top,right,bottom))
            if cell.getbbox() is None:
                raise ValueError(f"Empty {folder.name} {kind} pose in row {row}, x={left}.")
            poses.append(cell.crop(cell.getbbox()))
        rows.append(poses)
    return rows


def tint_glow(im, monster, step):
    """Animate just the luminous colors already painted into each monster."""
    boosted=im.copy()
    pixels=boosted.load()
    for y in range(im.height):
        for x in range(im.width):
            r,g,b,a=pixels[x,y]
            teal=monster=="dustwisp" and b>100 and g>r+22
            venom=monster=="sunscale-scorpion" and g>110 and g>=r-18 and g>b+65
            if a and (teal or venom):
                pixels[x,y]=(min(255,r+step),min(255,g+step),min(255,b+step),a)
    return boosted


def ground_shadow(frame,bob,moving):
    d=ImageDraw.Draw(frame)
    w=(11 if moving else 10)-int(bob>1)
    x,y=ANCHOR
    d.ellipse((x-w,y-2,x+w,y+1),fill=(32,23,29,100))
    if moving:
        d.arc((x-11,y-5,x+11,y+1),190+bob*39,350+bob*39,fill=(179,137,77,154))
        d.point((x-w-1,y-1),fill=(192,152,89,137))
        d.point((x-w-4,y),fill=(170,127,67,75))


def render_pose(im,scale,monster,action,i):
    w,h=(max(1,round(n*scale)) for n in im.size)
    if w>46 or h>41:
        raise ValueError(f"{monster} {action} pose out of bounds at {w}×{h}")
    sprite=im.resize((w,h),Image.Resampling.NEAREST)
    frame=canvas()
    hover=monster=="dustwisp"
    y=ANCHOR[1]
    if hover and (action!="death" or i<4):
        bob=(0,1,2,1,0,1,2)[i]
        if action=="death":
            lift=(6,5,3,1)[i]
        else:
            lift=5+bob
        ground_shadow(frame,bob,action=="walk")
        y-=lift
    x=ANCHOR[0]-w//2
    if monster=="dune-stalker" and action=="attack":
        x+=(-1,-2,-2,4,3,1)[i]
    x=max(1,min(CELL-w-1,x))
    if hover or monster=="sunscale-scorpion":
        sprite=tint_glow(sprite,monster,(0,8,15,8,3,0,3)[i])
    frame.alpha_composite(sprite,(x,y-h))
    return frame


def poses(folder,key,spec):
    motion=read_atlas(folder,"motion",spec["motion"])
    combat=read_atlas(folder,"combat",spec["combat"])
    outputs={}
    for action in ACTIONS:
        rows=motion if action in ("idle","walk") else combat
        row_ids=(0,1) if action in ("idle","attack") else (2,3)
        chosen=[rows[r] for r in row_ids]
        selected=spec.get("select",{}).get(action)
        if selected is None:
            selected=[list(range(len(MONSTERS[key][action])))]*2
        chosen=[[row[i] for i in pick] for row,pick in zip(chosen,selected,strict=True)]
        target_width=34 if key=="dune-stalker" else 38 if key=="sunscale-scorpion" else 31
        reference=[f for row in chosen for f in (row if action in ("idle","walk") else row[:1])]
        all_frames=[f for row in chosen for f in row]
        scale=min(target_width/median(f.width for f in reference),
                  45/max(f.width for f in all_frames), (35 if key=="dustwisp" else 40)/max(f.height for f in all_frames))
        front,rear=[[render_pose(img,scale,key,action,i) for i,img in enumerate(row)] for row in chosen]
        outputs[action]=[front,[f.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for f in front],
                         [f.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for f in rear],rear]
    for idle,attack in zip(outputs["idle"],outputs["attack"],strict=True):
        attack[0]=idle[0]
        attack[-1]=idle[0]
    return outputs


def spark_frame(i,venom):
    frame=canvas(28,26)
    d=ImageDraw.Draw(frame)
    alpha=(255,214,166,107,50)[i]
    color=(184,229,91,alpha) if venom else (255,229,187,alpha)
    if venom:
        for j in range(7):
            a=j*math.tau/7
            x,y=14+round((3+i)*math.cos(a)),13+round((3+i)*math.sin(a))
            u,v=14+round((8+i)*math.cos(a)),13+round((8+i)*math.sin(a))
            d.line((x,y,u,v),fill=color)
        if i<2:
            d.line((10,13,18,13),fill=(251,241,161,alpha))
            d.line((14,9,14,17),fill=(251,241,161,alpha))
    else:
        for j in range(3):
            x=3+j*3+i
            y=5+j*5
            d.arc((x,y,x+13,y+11),288,68,fill=color,width=2 if i<2 else 1)
            d.point((x+10,y),fill=(233,184,127,alpha))
    return frame


def dust_frame(i):
    frame=canvas(42,24)
    d=ImageDraw.Draw(frame)
    alpha=(190,207,171,123,74,36)[i]
    for j,offset in enumerate((-9,-3,4,10)):
        x=21+offset+round(offset*i*.08)
        y=16-j%2-i
        r=3+(i+j%2)//2
        d.ellipse((x-r,y-r,x+r,y+r),fill=(155,103,57,alpha))
        d.arc((x-r,y-r,x+r,y+r),184,310,fill=(214,159,91,alpha))
    return frame


def bolt_frame(i):
    frame=canvas(24,14)
    d=ImageDraw.Draw(frame)
    d.polygon([(4+i%3,7),(11,3),(17,2+i%2),(22,7),(17,10),(12,11)],
              fill="#594738")
    d.polygon([(5+i,7),(13,4),(17,3),(21,7),(17,9),(12,9)],fill="#bd8650")
    d.polygon([(12,7),(16,4),(20,7),(16,9)],fill="#64b7aa")
    d.line((15,7,19,7),fill="#d7ecd0")
    d.point((8,i%3+4),fill="#d8a361")
    d.point((4,8+i%2),fill="#af7443")
    return frame


def effect_atlas(folder,name,frames,ms,origin,loop=False):
    w,h=frames[0].size
    atlas=canvas(w*len(frames),h)
    for i,frame in enumerate(frames):
        atlas.paste(frame,(w*i,0))
    file=f"{folder.name}-{name}.png"
    atlas.save(folder/file)
    return {"file":file,"frames":len(frames),"frameSize":{"width":w,"height":h},"frameMs":ms,
            "origin":xy(origin),"playback":"loop" if loop else "once"}


def fx_assets(folder,key):
    if key=="dune-stalker":
        definitions={"claw-arc":([spark_frame(i,False) for i in range(5)],45,(14,13),False),
                     "death-dust":([dust_frame(i) for i in range(6)],55,(21,17),False)}
    elif key=="sunscale-scorpion":
        definitions={"venom-flash":([spark_frame(i,True) for i in range(5)],45,(14,13),False)}
    else:
        definitions={"sand-bolt":([bolt_frame(i) for i in range(4)],40,(19,7),True),
                     "sand-impact":([dust_frame(i) for i in range(6)],45,(21,12),False)}
    sprites,metadata={},{}
    for name,(frames,ms,at,loop) in definitions.items():
        sprites[name]=frames
        metadata[name]=effect_atlas(folder,name,frames,ms,at,loop)
    return sprites,metadata


def core_position(frame):
    points=[]
    for y in range(9,39):
        for x in range(6,43):
            r,g,b,a=frame.getpixel((x,y))
            if a and g>=115 and b>100 and g>r+20:
                points.append((x,y,g-r))
    if not points:
        x0,y0,x1,y1=frame.getbbox()
        return ((x0+x1)//2,(y0+y1)//2-3)
    mass=sum(p[2] for p in points)
    return tuple(round(sum(p[axis]*p[2] for p in points)/mass) for axis in (0,1))


def impact_sockets(key,sheets,spec):
    front,rear=spec.get("impactOrigins",[(39,27),(39,22)])
    if key=="dustwisp":
        front=core_position(sheets["attack"][0][3])
        rear=core_position(sheets["attack"][3][3])
    return dict(zip(DIRECTIONS,map(xy,(front,(CELL-1-front[0],front[1]),
                                      (CELL-1-rear[0],rear[1]),rear)),strict=True))


def place(scene,frames,effects,name,t,x,y,flipped=False,scale=1):
    data=effects[name]
    index=t//data["frameMs"]
    if t<0:
        return
    if data["playback"]=="loop":
        index%=data["frames"]
    if index>=data["frames"]:
        return
    im=frames[name][index]
    px,py=data["origin"].values()
    if flipped:
        im=im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        px=im.width-1-px
    scene.alpha_composite(nearest(im,scale),(x-round(px*scale),y-round(py*scale)))


def preview(key,data,sheets,fx,effects,points):
    output,timing,sample=[],[],[]
    for action in ACTIONS:
        durations=data[action]
        cycle=sum(durations)
        duration=cycle*2 if action in ("idle","walk") else cycle+(650 if action=="death" else 230)
        for elapsed in range(0,duration,40):
            t=elapsed%cycle if action in ("idle","walk") else elapsed
            choice=next((i for i in range(len(durations)) if t<sum(durations[:i+1])),len(durations)-1)
            scene=Image.new("RGBA",(748,192),"#24212a")
            d=ImageDraw.Draw(scene)
            d.text((15,11),f'{data["name"].upper()}  /  {action.upper()}',font=font(20),fill="#ede0d1")
            for row,direction in enumerate(DIRECTIONS):
                left=12+row*183
                x,y=left+88,143
                mirror=direction in ("sw","nw")
                d.rounded_rectangle((left,43,left+176,176),radius=5,fill="#322e3a")
                d.polygon([(x-32,y),(x,y-16),(x+32,y),(x,y+16)],outline="#5b505e")
                d.text((left+9,153),direction.upper(),font=font(13),fill="#cbbdc8")
                scene.alpha_composite(nearest(sheets[action][row][choice],2),(x-48,y-90))
                if action=="attack":
                    dx,dy=points[direction].values()
                    px,py=x-48+2*dx,y-90+2*dy
                    since=t-sum(durations[:3])
                    if key=="dustwisp":
                        travel=min(46,max(0,round(since*.35)))
                        sx=px+travel*(-1 if mirror else 1)
                        sy=py+round(travel*(.29 if row<2 else -.29))
                        if since<132:
                            place(scene,fx,effects,"sand-bolt",since,sx,sy,mirror,1.35)
                        else:
                            place(scene,fx,effects,"sand-impact",since-132,sx,sy,scale=1.15)
                    else:
                        name="claw-arc" if key=="dune-stalker" else "venom-flash"
                        place(scene,fx,effects,name,since,px,py,mirror,1.55)
                if action=="death" and key=="dune-stalker":
                    place(scene,fx,effects,"death-dust",t-sum(durations[:3]),x,y,scale=1.7)
            rgb=scene.convert("RGB")
            output.append(rgb)
            timing.append(40)
            if elapsed%160==0:
                sample.append(rgb)
    colors=Image.new("RGB",(748,192*len(sample)))
    for i,im in enumerate(sample):
        colors.paste(im,(0,192*i))
    palette=colors.quantize(256)
    return [f.quantize(palette=palette,dither=Image.Dither.NONE) for f in output],timing


def save_preview(path,frames,timing):
    frames[0].save(path,save_all=True,append_images=frames[1:],duration=timing,loop=0,disposal=2)


def build(key):
    folder=BASE/key
    data=MONSTERS[key]
    spec=json.loads((folder/"source/poses.json").read_text(encoding="utf-8-sig"))
    sheets=poses(folder,key,spec)
    effects,effect_data=fx_assets(folder,key)
    points=impact_sockets(key,sheets,spec)
    clips={}
    files=[]
    for action,mode in zip(ACTIONS,PLAYBACK,strict=True):
        duration=data[action]
        name=f"{key}-{action}-4dir.png"
        pack_rows(sheets[action]).save(folder/name)
        files.append(name)
        assert all(len(row)==len(duration) for row in sheets[action])
        clips[action]={"framesPerDirection":len(duration),"durationMs":duration,"playback":mode}
    attack=clips["attack"]
    attack["impactIndex"]=3
    if key=="dustwisp":
        attack.update({"releaseIndex":3,"releaseOrigins":points,"projectile":"sand-bolt",
                       "hitFx":"sand-impact","contact":"on-projectile-hit"})
    else:
        attack.update({"impactOrigins":points,
                       "impactFx":"claw-arc" if key=="dune-stalker" else "venom-flash"})
    if key=="dune-stalker":
        clips["death"]["effect"]={"name":"death-dust","cueIndex":3,"anchor":"ground"}
    if key=="sunscale-scorpion":
        attack["heavyHitReactions"]=["lantern-guard","sanctuary"]
    manifest={"id":key,"name":data["name"],"combatRole":data["role"],
              "frameSize":{"width":CELL,"height":CELL},"groundAnchor":xy(ANCHOR),
              "rowOrder":DIRECTIONS,"sheetPattern":f"{key}-{{action}}-4dir.png",
              "clips":clips,"effects":effect_data,
              "drops":[{"itemId":name.lower().replace(" ","-"),"name":name,"rarity":rarity}
                       for name,rarity in zip(data["drops"],("common","uncommon"),strict=True)]}
    file=f"{key}-animation.json"
    (folder/file).write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")
    frames,timing=preview(key,data,sheets,effects,effect_data,points)
    save_preview(folder/f"{key}-preview.gif",frames,timing)
    files.extend([file,f"{key}-preview.gif",*(e["file"] for e in effect_data.values())])
    with ZipFile(folder/f"{key}-kit.zip","w",ZIP_DEFLATED) as archive:
        for f in files:
            archive.write(folder/f,f"{key}/{f}")
    return files


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("monster",nargs="?",choices=tuple(MONSTERS))
    selected=parser.parse_args().monster
    if selected:
        build(selected)
        return
    with ZipFile(BASE/"desert-monster-kits.zip","w",ZIP_DEFLATED) as bundle:
        for key in MONSTERS:
            for name in build(key):
                bundle.write(BASE/key/name,f"{key}/{name}")


if __name__=="__main__":
    main()
