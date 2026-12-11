"""Build four-way Crusader body, removable equipment, and skill effects."""

import json
import math
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageDraw

from build_gunner_assets import GROUND, HEIGHT, WIDTH, hand_patch, pack, read_sheet
from build_ninja_assets import DIRECTIONS, ROOT, canvas, font, nearest, xy

KIT = ROOT / "assets/characters/crusader"
SOURCE = KIT / "source"
OUT = KIT / "modular"
PIVOTS = {"mace":(6,8),"shield":(8,8)}
MACE_TIP = (23,8)
CLIPS = {
    "idle":{"durationMs":[200,120,180,120],"playback":"loop"},
    "walk":{"durationMs":[87,77,81,87,77,81],"playback":"loop"},
    "attack":{"durationMs":[75,86,90,52,82,80,95,105],"playback":"once","impactIndex":3},
    "enrage-call":{"durationMs":[80,100,105,75,140,102,95],"playback":"once","releaseIndex":4},
    "judgement-smite":{"durationMs":[90,120,145,55,105,107,105,110],"playback":"once","impactIndex":3},
    "bastion-of-faith":{"durationMs":[75,95,70,140,100,95],"playback":"once","releaseIndex":2},
    "death":{"durationMs":[80,95,110,115,120,140,0],"playback":"hold-last"},
}


def plan():
    ready=("motion",0)
    swing=[ready,*[("strike",i) for i in range(1,7)],ready]
    return {
        "idle":[ready,("motion",1),("motion",1),ready],
        "walk":[("motion",i) for i in range(2,8)],
        "attack":swing,
        "enrage-call":[ready,*[("taunt",i) for i in range(1,6)],ready],
        "judgement-smite":swing,
        "bastion-of-faith":[ready,*[("bastion",i) for i in range(1,5)],ready],
        "death":[("death",i) for i in range(7)],
    }


def weapons():
    with Image.open(SOURCE/"gear.png") as raw:
        image=raw.convert("RGBA")
    image.putalpha(image.getchannel("A").point(lambda a:255 if a>=170 else 0))
    split=image.width//2
    pieces={
        "mace":(image.crop((0,0,split,image.height)),(26,16),(24,11),(1,3)),
        "shield":(image.crop((split,0,image.width,image.height)),(18,23),(16,21),(1,1)),
    }
    result={}
    for key,(piece,size,fit,offset) in pieces.items():
        cropped=piece.crop(piece.getbbox()).resize(fit,Image.Resampling.BOX)
        cropped.putalpha(cropped.getchannel("A").point(lambda p:255 if p>=110 else 0))
        art=canvas(*size)
        art.alpha_composite(cropped,offset)
        result[key]=art
    return result


def mount(gear, kind, body, hint, rear):
    result=canvas(WIDTH,HEIGHT)
    if hint is None:
        return result,None
    x,y,angle=hint[:3]
    x,y=x+8,y+4
    pivot=PIVOTS[kind]
    scratch=canvas(104,104)
    scratch.alpha_composite(gear,(52-pivot[0],52-pivot[1]))
    scratch=scratch.rotate(-angle,Image.Resampling.NEAREST,center=(52.5,52.5))
    left,top,right,bottom=scratch.getbbox()
    assert left+x-52>=0 and top+y-52>=0 and right+x-52<=WIDTH and bottom+y-52<=HEIGHT,(kind,hint)
    result.alpha_composite(scratch,(x-52,y-52))
    if len(hint)==4 and hint[3]=="behind":
        result.paste((0,0,0,0),(0,0,WIDTH,HEIGHT),body.getchannel("A"))
    elif kind=="mace" or rear:
        patch,position=hand_patch(body,(x,y),5)
        result.alpha_composite(patch,position)
    socket={"x":x,"y":y,"angleDegrees":angle,
            "layer":"behind-body" if len(hint)==4 and hint[3]=="behind" else "front"}
    if kind=="mace":
        distance=MACE_TIP[0]-pivot[0]
        radians=math.radians(angle)
        socket["head"]=xy((x+round(distance*math.cos(radians)),y+round(distance*math.sin(radians))))
    return result,socket


def mirrored_socket(socket):
    socket={**socket,"x":WIDTH-1-socket["x"],"angleDegrees":-socket["angleDegrees"]}
    if "head" in socket:
        socket["head"]={**socket["head"],"x":WIDTH-1-socket["head"]["x"]}
    return socket


def build_sheets(config,sources,equipment):
    clips,visual={},{}
    selections=plan()
    for action,definition in CLIPS.items():
        sheets={"body":[],"mace":[],"shield":[]}
        visual[action]=[]
        sockets={}
        for row,direction in enumerate(DIRECTIONS):
            rear=row>=2
            opposite=direction in ("sw","nw")
            side="ne" if rear else "se"
            body_frames,mace_frames,shield_frames,combined=[],[],[],[]
            sockets[direction]=[]
            for source,index in selections[action]:
                body=canvas(WIDTH,HEIGHT)
                body.alpha_composite(sources[source][row//2][index],(8,4))
                hands=config["grips"][side][source][index]
                mace,mace_socket=mount(equipment["mace"],"mace",body,hands[0],rear)
                shield,shield_socket=mount(equipment["shield"],"shield",body,hands[1],rear)
                if opposite:
                    body,mace,shield=[f.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for f in (body,mace,shield)]
                    mace_socket=mirrored_socket(mace_socket) if mace_socket else None
                    shield_socket=mirrored_socket(shield_socket) if shield_socket else None
                sockets[direction].append({"mace":mace_socket,"shield":shield_socket})
                body_frames.append(body)
                mace_frames.append(mace)
                shield_frames.append(shield)
                combined.append(Image.alpha_composite(Image.alpha_composite(body,mace),shield))
            visual[action].append(combined)
            for key,frames in zip(sheets,(body_frames,mace_frames,shield_frames),strict=True):
                sheets[key].append(frames)
        names={"body":f"crusader-body-{action}-4dir.png","mace":f"crusader-hand-mace-{action}-4dir.png",
               "shield":f"crusader-hand-shield-{action}-4dir.png"}
        for key,rows in sheets.items():
            assert len(rows[0])==len(definition["durationMs"])
            pack(rows).save(OUT/names[key])
        clips[action]={**definition,"framesPerDirection":len(definition["durationMs"]),
                       "bodySheet":names["body"],"maceSheet":names["mace"],"shieldSheet":names["shield"],
                       "grips":sockets}
    return clips,visual


def strike_fx(i, holy=False):
    frame=canvas(36,38)
    d=ImageDraw.Draw(frame)
    alpha=(255,224,175,104,42)[i]
    steel=(182,205,222,alpha)
    gold=(242,170,72,alpha)
    start=278+8*i
    d.arc((2,2,31,34),start,start+101,fill=gold if holy else steel,width=2 if i<2 else 1)
    d.arc((6,5,27,31),start+26,start+83,fill=(255,234,183,alpha) if holy else (231,245,253,alpha))
    for k in range(5):
        theta=(k*math.tau/5)+i*.13
        x=21+round((4+i*2)*math.cos(theta))
        y=22+round((4+i*2)*math.sin(theta))
        d.point((x,y),fill=gold if holy else steel)
    if holy and i<3:
        d.line((21,14,21,30),fill=(255,236,182,alpha))
        d.line((16,22,26,22),fill=(255,246,211,alpha))
    return frame


def enrage_ring(i):
    frame=canvas(128,70)
    d=ImageDraw.Draw(frame)
    w=12+i*7
    h=6+round(i*3.5)
    a=(234,250,242,213,179,143,99,52)[i]
    d.ellipse((64-w,35-h,64+w,35+h),outline=(232,153,56,a),width=2)
    d.ellipse((64-w+3,35-h+2,64+w-3,35+h-2),outline=(255,222,149,a))
    for k in range(10):
        theta=k*math.tau/10+.12
        x=64+round((w-1)*math.cos(theta))
        y=35+round(h*math.sin(theta))
        d.line((x,y-3,x,y),fill=(230,127,42,a))
        d.point((x,y-3),fill=(255,239,178,a))
    return frame


def anger_icon(i):
    frame=canvas(18,17)
    d=ImageDraw.Draw(frame)
    y=2 if i in (0,3) else 1
    d.polygon([(8,y),(13,y+3),(15,y+8),(11,y+12),(6,y+12),(3,y+8),(5,y+3)],
              fill="#2d1820")
    d.polygon([(8,y+1),(12,y+4),(13,y+8),(10,y+11),(7,y+11),(5,y+8),(6,y+4)],
              fill="#ba4b38" if i%2 else "#e27542")
    d.line((6,y+5,8,y+7),fill="#ffe4a2",width=1)
    d.line((11,y+5,9,y+7),fill="#ffe4a2",width=1)
    d.line((7,y+9,10,y+9),fill="#652735")
    return frame


def ward_cell(i, forming=False):
    frame=canvas(58,56)
    d=ImageDraw.Draw(frame)
    t=i if forming else 5
    a=(90,128,169,202,222,206)[t] if forming else (153,167,185,173,165,157)[i]
    inset=8-i if forming else 0
    pts=[(29,4+inset),(48-inset,14),(49-inset,31),(40,43-inset),(29,50-inset),
         (18,43-inset),(9+inset,31),(10+inset,14),(29,4+inset)]
    d.polygon(pts,fill=(126,153,172,30 if forming else 45))
    d.line(pts,fill=(138,185,205,a),width=2)
    d.line(pts[1:5],fill=(247,197,100,a))
    d.line((26,47-inset,29,49-inset),fill=(252,222,146,a))
    for j in range(4):
        x=(19,30,39,29)[j]
        y=(16,10,21,40)[j]+((i+j)%3)-1
        d.point((x,y),fill=(255,224,155,a))
    if forming and i in (2,3):
        d.line((29,10,29,18),fill=(255,232,163,a))
        d.line((26,14,32,14),fill=(255,236,180,a))
    return frame


def effects():
    data={
        "strike-arc":([strike_fx(i) for i in range(5)],43,(21,22),"once"),
        "smite-impact":([strike_fx(i,True) for i in range(5)],54,(21,22),"once"),
        "taunt-ring":([enrage_ring(i) for i in range(8)],47,(64,35),"once"),
        "taunt-icon":([anger_icon(i) for i in range(4)],135,(9,16),"loop"),
        "ward-form":([ward_cell(i,True) for i in range(6)],48,(29,50),"once"),
        "ward-loop":([ward_cell(i) for i in range(6)],115,(29,50),"loop"),
    }
    sprites,manifest={},{}
    for name,(frames,ms,origin,mode) in data.items():
        w,h=frames[0].size
        atlas=canvas(w*len(frames),h)
        for i,frame in enumerate(frames):
            atlas.paste(frame,(i*w,0))
        file=f"crusader-{name}.png"
        atlas.save(OUT/file)
        sprites[name]=frames
        manifest[name]={"file":file,"frames":len(frames),"frameSize":{"width":w,"height":h},
                        "frameMs":ms,"origin":xy(origin),"playback":mode}
    return sprites,manifest


def draw_effect(scene,sprites,metadata,name,t,x,y,mirror=False,scale=1):
    if t<0:
        return
    data=metadata[name]
    i=t//data["frameMs"]
    if data["playback"]=="loop":
        i%=data["frames"]
    if i>=data["frames"]:
        return
    frame=sprites[name][i]
    origin=data["origin"]
    px=origin["x"]
    if mirror:
        frame=frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        px=frame.width-1-px
    scene.alpha_composite(nearest(frame,scale),(x-round(px*scale),y-round(origin["y"]*scale)))


def preview(visual,clips,sprites,fx,body,mace,shield):
    phases=[("idle","Guard",2),("walk","March",2),("attack","Righteous Strike",1),
            ("enrage-call","Enrage Call",1),("judgement-smite","Judgement Smite",1),
            ("bastion-of-faith","Bastion of Faith",1),("death","Death",1)]
    output,timing,samples=[],[],[]
    for action,label,loops in phases:
        definition=clips[action]
        durations=definition["durationMs"]
        cycle=sum(durations)
        extra={"death":650,"enrage-call":730,"bastion-of-faith":680}.get(action,160)
        for elapsed in range(0,cycle*loops+extra,40):
            t=elapsed%cycle if loops>1 else elapsed
            index=next((i for i in range(len(durations)) if t<sum(durations[:i+1])),len(durations)-1)
            scene=Image.new("RGBA",(828,230),"#201f28")
            d=ImageDraw.Draw(scene)
            d.text((14,12),f"CRUSADER  /  {label.upper()}",font=font(20),fill="#eee2d7")
            for row,direction in enumerate(DIRECTIONS):
                left=12+row*204
                x,y=left+99,145
                mirrored=direction in ("sw","nw")
                d.rounded_rectangle((left,44,left+193,179),radius=5,fill="#302f39")
                d.polygon([(x-36,y),(x,y-18),(x+36,y),(x,y+18)],outline="#625766")
                d.text((left+8,155),direction.upper(),font=font(13),fill="#cbbcc9")
                cue=definition.get("releaseIndex",definition.get("impactIndex",0))
                since=t-sum(durations[:cue])
                if action=="enrage-call":
                    draw_effect(scene,sprites,fx,"taunt-ring",since,x,y,scale=1)
                    if since>=200:
                        for tx,ty in ((x-49,y-19),(x+50,y-32)):
                            d.ellipse((tx-6,ty-3,tx+6,ty+3),fill="#534446")
                            draw_effect(scene,sprites,fx,"taunt-icon",since-200,tx,ty-6,scale=1.2)
                scene.alpha_composite(nearest(visual[action][row][index],2),(x-64,y-98))
                if action in ("attack","judgement-smite"):
                    head=definition["grips"][direction][cue]["mace"]["head"]
                    e="strike-arc" if action=="attack" else "smite-impact"
                    draw_effect(scene,sprites,fx,e,since,x-64+head["x"]*2,y-98+head["y"]*2,mirrored,1.35)
                if action=="bastion-of-faith":
                    draw_effect(scene,sprites,fx,"ward-form",since,x,y,scale=1.6)
                    draw_effect(scene,sprites,fx,"ward-loop",since-288,x,y,scale=1.6)
            d.line((12,184,816,184),fill="#514955")
            scene.alpha_composite(body,(11,171))
            scene.alpha_composite(nearest(mace,1.3),(237,192))
            scene.alpha_composite(nearest(shield,1.15),(278,190))
            d.text((63,198),"Weaponless body",font=font(14),fill="#cbbcc9")
            d.text((310,198),"Independent mace and shield",font=font(14),fill="#cbbcc9")
            d.text((603,198),"Separate skill effects",font=font(14),fill="#cbbcc9")
            rgb=scene.convert("RGB")
            output.append(rgb)
            timing.append(40)
            if elapsed%160==0:
                samples.append(rgb)
    sheet=Image.new("RGB",(828,230*len(samples)))
    for i,im in enumerate(samples):
        sheet.paste(im,(0,i*230))
    palette=sheet.quantize(colors=256)
    output=[im.quantize(palette=palette,dither=Image.Dither.NONE) for im in output]
    output[0].save(KIT/"crusader-preview.gif",save_all=True,append_images=output[1:],
                   duration=timing,loop=0,disposal=2)


def main():
    OUT.mkdir(parents=True,exist_ok=True)
    config=json.loads((SOURCE/"poses.json").read_text(encoding="utf-8-sig"))
    sources={name:read_sheet(name,spec,SOURCE) for name,spec in config["sources"].items()}
    equipment=weapons()
    for kind,art in equipment.items():
        art.save(OUT/f"crusader-{kind}.png")
    clips,visual=build_sheets(config,sources,equipment)
    rests={}
    for kind in equipment:
        with Image.open(OUT/clips["idle"][f"{kind}Sheet"]) as atlas:
            ready=atlas.crop((0,0,WIDTH,HEIGHT))
        ready.save(OUT/f"crusader-hand-{kind}.png")
        rests[kind]=ready.crop(ready.getbbox())
    sprites,fx=effects()
    manifest={
        "name":"Crusader","role":"melee","favoredAttributes":["VIT","STR"],
        "frameSize":{"width":WIDTH,"height":HEIGHT},"directionOrder":DIRECTIONS,
        "groundAnchor":xy(GROUND),
        "patterns":{"body":"crusader-body-{action}-4dir.png",
                    "mace":"crusader-hand-mace-{action}-4dir.png",
                    "shield":"crusader-hand-shield-{action}-4dir.png"},
        "equipment":{
            "mace":{"file":"crusader-mace.png","handFile":"crusader-hand-mace.png",
                    "gripPivot":xy(PIVOTS["mace"]),"head":xy(MACE_TIP)},
            "shield":{"file":"crusader-shield.png","handFile":"crusader-hand-shield.png",
                      "gripPivot":xy(PIVOTS["shield"])},
            "restingFacing":"se","compositeOrder":["body","mace","shield"],
        },
        "movement":{"tilesPerSecond":1.4,"preferredTarget":"frontmost-enemy"},
        "basicAttack":{"name":"Righteous Strike","clip":"attack","rangeTiles":1.35,
                       "recoveryMs":500,"impactFx":"strike-arc"},
        "skills":{
            "enrage-call":{"name":"Enrage Call","type":"active","clip":"enrage-call","cooldownMs":8000,
                           "trigger":{"minimumEnemiesInRadius":2,"orEnemyTargetsNonTankAlly":True},
                           "radiusTiles":2.75,"tauntDurationMs":3750,
                           "tauntTarget":"crusader","damageReduction":.25,
                           "damageReductionDurationMs":3750,"ringFx":"taunt-ring","statusFx":"taunt-icon"},
            "judgement-smite":{"name":"Judgement Smite","type":"active","clip":"judgement-smite",
                               "cooldownMs":6000,"damageMultiplier":1.5,"undeadBonusMultiplier":1.25,
                               "undeadEnemyFamilies":["skeleton","zombie"],"impactFx":"smite-impact"},
            "bastion-of-faith":{"name":"Bastion of Faith","type":"passive","clip":"bastion-of-faith",
                                "cooldownMs":10000,"triggerHpBelowFraction":.4,
                                "shieldMaxHpFraction":.2,"activationFx":"ward-form","activeFx":"ward-loop"},
        },
        "effects":fx,"clips":clips,
    }
    (OUT/"animation-and-equipment.json").write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")
    preview(visual,clips,sprites,fx,sources["motion"][0][0],rests["mace"],rests["shield"])
    with ZipFile(KIT/"crusader-modular-kit.zip","w",ZIP_DEFLATED) as kit:
        for file in sorted(OUT.glob("*")):
            kit.write(file,f"crusader/modular/{file.name}")
        kit.write(KIT/"crusader-preview.gif","crusader/crusader-preview.gif")


if __name__=="__main__":
    main()
