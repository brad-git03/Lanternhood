"""Build Kharok's four-direction boss sheets and separately playable ground FX."""

import json
import math
import random
from statistics import median
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageDraw

from build_desert_monsters import read_atlas
from build_ninja_assets import DIRECTIONS, ROOT, canvas, font, nearest, xy

KIT = ROOT / "assets/monsters/kharok"
SOURCE = KIT / "source"
CELL = 96
GROUND = (48,90)
CLIPS = {
    "idle":{"durationMs":[240]*4,"playback":"loop"},
    "walk":{"durationMs":[120,110,120,120,110,120],"playback":"loop","footfallIndices":[0,3]},
    "attack":{"durationMs":[120,130,140,65,135,125,110],"playback":"once","impactIndex":3},
    "cast":{"durationMs":[110,125,135,65,130,120,105],"playback":"once","impactIndex":3},
    "death":{"durationMs":[95,105,115,125,130,135,0],"playback":"hold-last"},
}
WARNING_MS = 500
WINDUP_MS = sum(CLIPS["cast"]["durationMs"][:3])
PRE_ROLL_MS = WARNING_MS-WINDUP_MS


def glow(im, amount):
    out=im.copy()
    pixels=out.load()
    for y in range(out.height):
        for x in range(out.width):
            r,g,b,a=pixels[x,y]
            if a and r>=145 and r>=g+25 and g>=b+27:
                pixels[x,y]=(max(16,min(255,r+amount)),max(12,min(255,g+amount//2)),
                             max(8,min(255,b+amount//4)),a)
    return out


def register_pose(im, scale, action, index, color_runes=glow, size=None, *, cell=CELL, ground=GROUND):
    ratio=cell/CELL
    width,height=size or tuple(max(1,round(n*scale)) for n in im.size)
    assert width<=cell-2 and height<=ground[1]-2
    sprite=im.resize((width,height),Image.Resampling.NEAREST)
    tint={"idle":(-16,7,21,1),"attack":(0,8,18,8,0,0,0),
          "cast":(3,19,42,32,14,4,0),"death":(2,14,-15,-25,-40,-54,-64)}.get(action)
    if tint:
        sprite=color_runes(sprite,tint[index])
    frame=canvas(cell,cell)
    x=ground[0]-width//2
    if action in ("attack","cast"):
        x+=round((-1,-1,-2,5,3,1,0)[index]*ratio)
        x=max(1,min(cell-1-width,x))
    frame.alpha_composite(sprite,(x,ground[1]-height))
    return frame


def make_body(spec, kit=KIT, color_runes=glow, *, cell=CELL, ground=GROUND):
    motion=read_atlas(kit,"motion",spec["motion"])
    strike=read_atlas(kit,"strike",spec["strike"])
    death=read_atlas(kit,"death",spec["death"])
    groups={"idle":motion[:2],"walk":motion[2:],"attack":strike[:2],"cast":strike[2:],"death":death}
    for action,substitutions in spec.get("substitute",{}).items():
        for row,index,source in substitutions:
            groups[action][row][index]=groups[source][row][index]
    sheets={}
    for action,rows in groups.items():
        n=len(CLIPS[action]["durationMs"])
        selection=spec.get("select",{}).get(action,[list(range(n))]*2)
        chosen=[[row[i] for i in order] for row,order in zip(rows,selection,strict=True)]
        intended=(67 if action!="death" else 65)*cell/CELL
        glyphs=[f for row in chosen for f in row]
        baseline=[row[0] for row in chosen]
        scale=min(intended/median(f.height for f in baseline),
                  (cell-2)/max(f.width for f in glyphs),(ground[1]-2)/max(f.height for f in glyphs))
        overrides=spec.get("poseSizes",{}).get(action,[[None]*n]*2)
        front,rear=[[register_pose(im,scale,action,i,color_runes,size,cell=cell,ground=ground)
                     for i,(im,size) in enumerate(zip(row,sizes,strict=True))]
                    for row,sizes in zip(chosen,overrides,strict=True)]
        sheets[action]=[front,[f.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for f in front],
                        [f.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for f in rear],rear]
    for row,idle in enumerate(sheets["idle"]):
        for action in ("attack","cast"):
            sheets[action][row][0]=idle[0]
            sheets[action][row][-1]=idle[0]
    return sheets


def iso(u,v,cy):
    return (96+round((u-v)*32),cy+round((u+v)*16))


def telegraph(i):
    frame=canvas(192,96)
    d=ImageDraw.Draw(frame)
    edge=[(96,0),(191,48),(96,95),(0,48),(96,0)]
    alpha=(158,186,214,247)[i]
    d.polygon(edge,fill=(148,61,21,23+i*9))
    d.line(edge,fill=(214,106,30,alpha),width=2)
    for u in (-.5,.5):
        d.line((iso(u,-1.5,48),iso(u,1.5,48)),fill=(192,101,34,alpha//2))
        d.line((iso(-1.5,u,48),iso(1.5,u,48)),fill=(192,101,34,alpha//2))
    for u in (-1,0,1):
        for v in (-1,0,1):
            x,y=iso(u,v,48)
            rng=random.Random(239+(u+1)*29+(v+1)*13)
            direction=1 if rng.randrange(2) else -1
            offsets=[(-14,rng.randint(0,4)),(-8,1),(-4,rng.randint(2,5)),
                     (2,-1),(7,rng.randint(-2,1)),(14,-rng.randint(2,5))]
            bends=[(x+dx,y+dy*direction) for dx,dy in offsets]
            d.line(bends,fill=(108,45,24,alpha),width=3)
            d.line(bends,fill=(231,116+i*16,35,alpha))
            d.line((bends[2],(x-7,y-5*direction)),fill=(226,112+i*14,33,alpha))
            if i>=1:
                d.point(bends[3],fill=(255,224,130,alpha))
    for deg in range(0,360,25):
        a=math.radians(deg+i*3)
        px=96+round(69*math.cos(a))
        py=48+round(33*math.sin(a))
        d.line((px-2,py,px,py-1,px+3,py),fill=(255,169,70,alpha))
    return frame


def eruption(i):
    frame=canvas(192,128)
    d=ImageDraw.Draw(frame)
    decay=(255,247,204,139,65)[i]
    w=(43,61,77,88,94)[i]
    h=round(w*.5)
    d.ellipse((96-w,80-h,96+w,80+h),outline=(237,144,49,decay),width=1 if i>2 else 2)
    rng=random.Random(17295)
    cells=sorted(((u,v) for u in (-1,0,1) for v in (-1,0,1)),key=lambda c:sum(c))
    for u,v in cells:
        x,y=iso(u,v,80)
        j=rng.randrange(4)
        lift=min(y-5,(20,44,37,26,14)[i]+j*3)
        half=(5,9,10,7,5)[i]
        d.polygon([(x-half,y),(x-half+2,y-11),(x-3,y-lift+7),(x+1,y-lift),
                   (x+2,y-lift+10),(x+half,y-9),(x+half,y+2),(x,y+5)],fill=(213,91,27,decay))
        d.polygon([(x-4,y+1),(x-3,y-lift+12),(x+1,y-lift+6),
                   (x+2,y-16),(x+4,y-5),(x+2,y+1)],fill=(255,165,52,decay))
        d.line((x,y-lift+12,x-1,y-3),fill=(255,234,151,decay),width=2)
        for k in (-1,1):
            sx,sy=x+k*(9+j+i*2),y-i*4-2-j
            d.polygon([(sx-3,sy+3),(sx-2,sy),(sx+1,sy-6-j),(sx+3,sy+1)],
                      fill=(163,98+j*8,54,decay))
            d.line((sx-2,sy,sx+1,sy-6-j),fill=(255,189,100,decay))
            d.point((sx+k*3,sy-7),fill=(255,221,131,decay))
    return frame


def dust(i,slamming):
    w,h=(112,68) if slamming else (34,23)
    frame=canvas(w,h)
    d=ImageDraw.Draw(frame)
    x,y=(w//2,37) if slamming else (w//2,15)
    rx=(13+i*7) if slamming else (4+i)
    ry=round(rx*.5)
    alpha=(223,224,180,128,76,32)[i]
    d.ellipse((x-rx,y-ry,x+rx,y+ry),outline=(240,169,83,alpha),width=2 if slamming else 1)
    for j in range(8):
        a=j*math.tau/8+i*.10
        px=x+round(rx*math.cos(a))
        py=y+round(ry*math.sin(a))-i
        r=2+(j%2)
        d.ellipse((px-r,py-r,px+r,py+r),fill=(166,107,63,alpha))
        d.point((px,py-2),fill=(224,165,94,alpha))
    return frame


def export_effect(name,frames,origin,times,kit=KIT):
    w,h=frames[0].size
    sheet=canvas(w*len(frames),h)
    for i,frame in enumerate(frames):
        sheet.paste(frame,(i*w,0))
    file=f"{kit.name}-{name}.png"
    sheet.save(kit/file)
    return {"file":file,"frameSize":{"width":w,"height":h},"frames":len(frames),
            "durationMs":times,"groundAnchor":xy(origin),"playback":"once"}


def pack(rows):
    w,h=rows[0][0].size
    out=canvas(w*len(rows[0]),h*len(rows))
    for row,frames in enumerate(rows):
        for i,frame in enumerate(frames):
            out.paste(frame,(i*w,row*h))
    return out


def fx_frame(times,time):
    end=0
    for i,ms in enumerate(times):
        end+=ms
        if time<end:
            return i
    return None


def draw_fx(scene,frames,meta,name,time,x,y,scale=1):
    if time<0:
        return
    times=meta[name]["durationMs"]
    index=fx_frame(times,time)
    if index is None:
        return
    px,py=meta[name]["groundAnchor"].values()
    scene.alpha_composite(nearest(frames[name][index],scale),
                          (x-round(px*scale),y-round(py*scale)))


def save_gif(path,frames,timing,samples):
    w,h=frames[0].size
    swatch=Image.new("RGB",(w,h*len(samples)))
    for i,sample in enumerate(samples):
        swatch.paste(sample,(0,h*i))
    palette=swatch.quantize(colors=256)
    cells=[f.quantize(palette=palette,dither=Image.Dither.NONE) for f in frames]
    cells[0].save(path,save_all=True,append_images=cells[1:],duration=timing,loop=0,disposal=2)


def effect_preview(frames,meta,kit=KIT,skill_id="solar-rupture",skill_name="Solar Rupture"):
    output,timing=[],[]
    tele=f"{skill_id}-telegraph"
    blast=f"{skill_id}-eruption"
    seq=[(tele,i,ms) for i,ms in enumerate(meta[tele]["durationMs"])]
    seq.extend((blast,i,ms) for i,ms in enumerate(meta[blast]["durationMs"]))
    seq.append((None,0,460))
    for name,i,ms in seq:
        screen=Image.new("RGBA",(392,234),"#24212a")
        d=ImageDraw.Draw(screen)
        d.text((14,11),skill_name.upper(),font=font(20),fill="#eedccd")
        d.text((14,38),"3 × 3 tiles  /  effects only",font=font(15),fill="#beacb3")
        x,y=196,154
        for u in (-1,0,1):
            for v in (-1,0,1):
                a,b=iso(u,v,y)
                a+=x-96
                d.polygon([(a-32,b),(a,b-16),(a+32,b),(a,b+16)],outline="#5c4d50")
        if name:
            draw_fx(screen,frames,meta,name,sum(meta[name]["durationMs"][:i]),x,y)
        phase="500 ms warning" if name==tele else "Eruption" if name==blast else ""
        d.text((14,209),phase,font=font(14),fill="#d6ba9e")
        output.append(screen.convert("RGB"))
        timing.append(ms)
    save_gif(kit/f"{kit.name}-{skill_id}-effects-preview.gif",output,timing,output)


def boss_preview(sheets,frames,meta,clips,kit=KIT,skill_id="solar-rupture",
                 skill_name="Solar Rupture",attack_name="Double-Fist Slam",skill_target_offset=33,
                 ground=GROUND):
    output,timing,samples=[],[],[]
    scale=1.25
    extra_space=sheets["idle"][0][0].width-CELL
    panel_step=203+extra_space
    anchor_x,anchor_y=(round(v*scale) for v in ground)
    for action,label in (("idle","Idle"),("walk","Stomp"),("attack",attack_name),
                         ("cast",skill_name),("death","Collapse")):
        c=clips[action]
        times=c["durationMs"]
        cycle=sum(times)
        pre=PRE_ROLL_MS if action=="cast" else 0
        end=pre+cycle+(700 if action=="death" else 420 if action in ("cast","attack") else 0)
        for elapsed in range(0,end,40):
            t=max(0,elapsed-pre)
            i=fx_frame(times,t)
            if i is None:
                i=len(times)-1
            screen=Image.new("RGBA",(824+4*extra_space,220+extra_space),"#28242b")
            d=ImageDraw.Draw(screen)
            d.text((14,11),kit.name.upper()+"  /  "+label.upper(),font=font(20),fill="#eedccd")
            for row,direction in enumerate(DIRECTIONS):
                left=12+row*panel_step
                x,y=left+96+extra_space//2,161+extra_space
                sign=1 if direction in ("se","ne") else -1
                d.rounded_rectangle((left,44,left+191+extra_space,206+extra_space),radius=5,fill="#38323a")
                d.polygon([(x-32,y),(x,y-16),(x+32,y),(x,y+16)],outline="#695657")
                d.text((left+8,185+extra_space),direction.upper(),font=font(13),fill="#ccb7bd")
                since=t-sum(times[:3])
                aimx,aimy=x+sign*skill_target_offset,y+(8 if row<2 else -12)
                if action=="cast":
                    draw_fx(screen,frames,meta,f"{skill_id}-telegraph",elapsed,aimx,aimy,.65)
                if action=="walk":
                    for cue in c["footfallIndices"]:
                        clock=t-sum(times[:cue])
                        point=c["footfallOrigins"][direction][str(cue)]
                        draw_fx(screen,frames,meta,"footfall-dust",clock,x-anchor_x+round(point["x"]*scale),
                                y-anchor_y+round(point["y"]*scale),.8)
                screen.alpha_composite(nearest(sheets[action][row][i],scale),(x-anchor_x,y-anchor_y))
                if "bodyFx" in c:
                    attachment=c["bodyFx"]
                    point=attachment["origins"][direction]
                    for cue in attachment["cueIndices"]:
                        clock=elapsed-pre-sum(times[:cue])
                        draw_fx(screen,frames,meta,attachment["name"],clock,
                                x-anchor_x+round(point["x"]*scale),
                                y-anchor_y+round(point["y"]*scale),.9)
                if action=="attack":
                    point=c["impactOrigins"][direction]
                    draw_fx(screen,frames,meta,"slam-shockwave",since,x-anchor_x+round(point["x"]*scale),
                            y-anchor_y+round(point["y"]*scale),.9)
                if action=="cast":
                    draw_fx(screen,frames,meta,f"{skill_id}-eruption",elapsed-WARNING_MS,aimx,aimy,.65)
            rgb=screen.convert("RGB")
            output.append(rgb)
            timing.append(40)
            if elapsed%160==0:
                samples.append(rgb)
    save_gif(kit/f"{kit.name}-preview.gif",output,timing,samples)


def facing_points(front,rear,cell=CELL):
    right=cell-1
    return dict(zip(DIRECTIONS,map(xy,(front,(right-front[0],front[1]),(right-rear[0],rear[1]),rear)),strict=True))


def main():
    spec=json.loads((SOURCE/"poses.json").read_text(encoding="utf-8-sig"))
    sheets=make_body(spec)
    clips={name:{**data,"framesPerDirection":len(data["durationMs"])} for name,data in CLIPS.items()}
    points=spec["slamOrigins"]
    clips["attack"]["impactOrigins"]=facing_points(*points)
    clips["attack"]["impactFx"]="slam-shockwave"
    clips["attack"]["isHeavy"]=True
    clips["cast"].update({"skillId":"solar-rupture","releaseIndex":3})
    feet=[facing_points(*points) for points in spec["footfallOrigins"]]
    clips["walk"]["footfallOrigins"]={d:{"0":feet[0][d],"3":feet[1][d]} for d in DIRECTIONS}
    clips["walk"]["footfallFx"]="footfall-dust"
    files=[]
    for action,rows in sheets.items():
        file=f"kharok-{action}-4dir.png"
        pack(rows).save(KIT/file)
        files.append(file)
    definitions={
        "solar-rupture-telegraph":([telegraph(i) for i in range(4)],(96,48),[120,130,120,130]),
        "solar-rupture-eruption":([eruption(i) for i in range(5)],(96,80),[60,85,90,95,100]),
        "slam-shockwave":([dust(i,True) for i in range(6)],(56,37),[45,50,60,70,80,85]),
        "footfall-dust":([dust(i,False) for i in range(6)],(17,15),[38,42,48,55,65,75]),
    }
    effects={name:export_effect(name,*args) for name,args in definitions.items()}
    data={
        "id":"kharok","name":"Kharok, the Sunscarred Colossus","isBoss":True,
        "combatRole":"field-boss-heavy-anchor","frameSize":{"width":96,"height":96},
        "groundAnchor":xy(GROUND),"rowOrder":DIRECTIONS,"sheetPattern":"kharok-{action}-4dir.png",
        "clips":clips,"effects":effects,
        "skills":{"solar-rupture":{
            "name":"Solar Rupture","clip":"cast","openingPriority":"first-action-before-basic-attacks",
            "repeat":"whenever-cooldown-ready","area":{"widthTiles":3,"heightTiles":3,"tileShapePx":[64,32]},
            "centerPriority":["largest-party-cluster","primary-target"],"lockCenterAtTelegraphStart":True,
            "warningMs":WARNING_MS,"anticipationHoldMs":PRE_ROLL_MS,"clipWindupMs":WINDUP_MS,
            "impactIndex":3,"hits":"every-party-member-in-mark-at-impact","isHeavy":True,
            "telegraphFx":"solar-rupture-telegraph","eruptionFx":"solar-rupture-eruption",
        }},
        "drops":[
            {"itemId":"runed-sandstone-fragment","name":"Runed Sandstone Fragment","rarity":"uncommon"},
            {"itemId":"solar-ember-core","name":"Solar Ember Core","rarity":"rare"},
            {"itemId":"sunscarred-relic","name":"Sunscarred Relic","rarity":"epic"},
        ],
    }
    manifest="kharok-animation.json"
    (KIT/manifest).write_text(json.dumps(data,indent=2)+"\n",encoding="utf-8")
    frames={name:args[0] for name,args in definitions.items()}
    boss_preview(sheets,frames,effects,clips)
    effect_preview(frames,effects)
    files.extend([manifest,"kharok-preview.gif","kharok-solar-rupture-effects-preview.gif",
                  *(e["file"] for e in effects.values())])
    with ZipFile(KIT/"kharok-kit.zip","w",ZIP_DEFLATED) as bundle:
        for file in files:
            bundle.write(KIT/file,f"kharok/{file}")


if __name__=="__main__":
    main()
