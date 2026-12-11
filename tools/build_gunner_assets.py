"""Pack the Gunner art and bake frame-aligned two-hand carbine overlays."""

import argparse
import json
import math
from statistics import median
from zipfile import ZIP_DEFLATED, ZipFile

import numpy as np
from PIL import Image, ImageDraw

from build_ninja_assets import DIRECTIONS, ROOT, canvas, font, nearest, register, xy

KIT = ROOT / "assets/characters/gunner"
SOURCE = KIT / "source"
OUT = KIT / "modular"
WIDTH, HEIGHT = 64, 56
GROUND = (32, 49)
REFERENCE_GRIPS = ((10, 6), (20, 6))
MUZZLE = (30, 3)
LOCK = (13, 3)
CLIPS = {
    "idle": {"durationMs":[170,140,180,140],"playback":"loop"},
    "walk": {"durationMs":[80,65,72,80,65,72],"playback":"loop"},
    "attack": {"durationMs":[70,90,120,48,88,96,100],"playback":"once","releaseIndex":3},
    "buckshot": {"durationMs":[85,105,110,52,105,105,100],"playback":"once","releaseIndex":3},
    "armor-piercing": {"durationMs":[90,125,170,50,115,107,108],"playback":"once","releaseIndex":3},
    "quick-reload": {"durationMs":[75,80,85,68,90,100],"playback":"once","seatIndex":3},
    "death": {"durationMs":[78,98,105,110,115,126,0],"playback":"hold-last"},
}


def read_sheet(name, spec, source_dir=SOURCE):
    with Image.open(source_dir / f"{name}.png") as im:
        raw = im.convert("RGBA")
    raw.putalpha(raw.getchannel("A").point(lambda a:255 if a>=spec.get("alpha",170) else 0))
    poses = []
    for row, edges in enumerate(spec["x"]):
        top, bottom = spec["y"][row:row+2]
        frames = []
        for left, right in zip(edges, edges[1:]):
            frame = raw.crop((left,top,right,bottom))
            if frame.getbbox() is None:
                raise ValueError(f"Empty {name} pose in row {row} at {left}")
            frames.append(frame.crop(frame.getbbox()))
        poses.append(frames)
    standing = [frame.height for row in poses for frame in row[:spec.get("standing",1)]]
    scale = 35 / median(standing)
    return [[register(frame,scale,name!="death") for frame in row] for row in poses]


def read_front_sheet(name):
    with Image.open(SOURCE/f"se-{name}.png") as im:
        raw = im.convert("RGBA")
    raw.putalpha(raw.getchannel("A").point(lambda a:255 if a>=185 else 0))
    counts = {"motion":(4,4),"fire":(7,),"reload":(6,),"death":(7,)}[name]
    frames = []
    for row,n in enumerate(counts):
        top,bottom = (round(i*raw.height/len(counts)) for i in (row,row+1))
        hits = (np.asarray(raw.getchannel("A"))[top:bottom] > 0).sum(axis=0)
        step = raw.width/n
        columns = [0, *[
            min(range(round(step*(i-.18)),round(step*(i+.18))),
                key=lambda x: (hits[max(0,x-2):x+3].sum(),abs(x-step*i)))
            for i in range(1,n)
        ],raw.width]
        if name == "death":
            columns = [0,280,549,815,1131,1441,1801,2172]
        for left,right in zip(columns,columns[1:]):
            cel = raw.crop((left,top,right,bottom))
            bounds = cel.getbbox()
            if bounds is None:
                raise ValueError(f"Empty southeast {name} pose")
            frames.append(cel.crop(bounds))
    standing = frames[:2] if name == "motion" else frames[:1]
    scale = 35/median(frame.height for frame in standing)
    return [register(frame,scale,name!="death") for frame in frames]


def front_grips():
    path = SOURCE/"se-grips.json"
    return json.loads(path.read_text(encoding="utf-8-sig"))


def front_body(pose):
    body = canvas(WIDTH,HEIGHT)
    body.alpha_composite(pose,(8,4))
    return body


def hat_width(body):
    top = body.getbbox()[1]
    left, _, right, _ = body.crop((0,top+1,WIDTH,top+12)).getbbox()
    return right-left


def match_walk_size(body, hint, target_width):
    """Match the authored skill silhouette to the walk without scaling its height."""
    scale = target_width/hat_width(body)
    if scale == 1:
        return body,hint
    center = GROUND[0]
    body = body.transform(body.size,Image.Transform.AFFINE,
                          (1/scale,0,center*(1-1/scale),0,1,0),Image.Resampling.NEAREST)
    grip_center = center-8
    grips = [[round(grip_center+(x-grip_center)*scale),y] for x,y in hint[:2]]
    return body,[*grips,*hint[2:]]


def pose_indices():
    ready = ("motion",0)
    fire = [ready,*[("fire",i) for i in range(1,6)],ready]
    return {
        "idle":[ready,("motion",1),("motion",1),ready],
        "walk":[("motion",i) for i in range(2,8)],
        "attack":fire,
        "buckshot":fire,
        "armor-piercing":fire,
        "quick-reload":[ready,*[("reload",i) for i in range(1,5)],ready],
        "death":[("death",i) for i in range(7)],
    }


def carbine_art():
    with Image.open(SOURCE / "carbine.png") as raw:
        image = raw.convert("RGBA")
    image.putalpha(image.getchannel("A").point(lambda a:255 if a>=165 else 0))
    image = image.crop(image.getbbox())
    image = image.resize((31,9),Image.Resampling.BOX)
    image.putalpha(image.getchannel("A").point(lambda a:255 if a>=105 else 0))
    carbine = canvas(32,12)
    carbine.alpha_composite(image,(0,1))
    return carbine


def hand_patch(frame, point, width):
    x,y = point
    crop = frame.crop((x-width//2,y-2,x+width//2+1,y+3))
    mask = Image.new("L",crop.size)
    ImageDraw.Draw(mask).ellipse((0,0,crop.width-1,crop.height-1),fill=255)
    crop.putalpha(Image.composite(crop.getchannel("A"),Image.new("L",crop.size),mask))
    return crop,(x-width//2,y-2)


def project_front_carbine(carbine, trigger, support):
    """Project each barrel column onto the same straight 2:1 screen axis."""
    lx, ly = REFERENCE_GRIPS[0]
    sx = max(.80, min(1.08, (support[0]-trigger[0])/10))
    x = trigger[0]+8
    y = round((trigger[1]+support[1]-(support[0]-trigger[0])/2)/2)+4
    overlay = canvas(WIDTH, HEIGHT)
    for column in range(WIDTH):
        src = round(lx+(column-x)/sx)
        if 0 <= src < carbine.width:
            strip = carbine.crop((src,0,src+1,carbine.height))
            overlay.alpha_composite(strip,(column,y-ly+(column-x)//2))

    def socket(point):
        dx = round((point[0]-lx)*sx)
        return x+dx, y+dx//2+point[1]-ly

    return overlay, socket


def mount(carbine, body, hint, rear, front_carry=False):
    """Map the two art sockets to the two wrist anchors with a single affine transform."""
    overlay = canvas(WIDTH,HEIGHT)
    if hint is None:
        return overlay,None
    trigger, support = [tuple(p) for p in hint[:2]]
    stow = len(hint)==3
    dx,dy = support[0]-trigger[0],support[1]-trigger[1]
    reach=math.hypot(dx,dy)
    if not 3<=reach<=16:
        raise ValueError(f"Invalid grip separation {hint}")
    # The forward hand can slide along the fore-end without resizing the stock.
    scale=max(.88,min(1.10,reach/10))
    x,y = trigger[0]+8,trigger[1]+4
    if front_carry and not stow:
        overlay,socket = project_front_carbine(carbine,trigger,support)
        # Keep the near edge of the face visible where the stock sits behind it.
        head = body.getchannel("A").crop((0,0,x,y-2))
        overlay.paste((0,0,0,0),(0,0,x,y-2),head)
    else:
        vx,vy=dx*scale/reach,dy*scale/reach
        lx,ly = REFERENCE_GRIPS[0]
        a,b = vx/(scale*scale),vy/(scale*scale)
        overlay = carbine.transform((WIDTH,HEIGHT),Image.Transform.AFFINE,
                                    (a,b,lx-a*x-b*y,-b,a,ly+b*x-a*y),
                                    Image.Resampling.NEAREST)

        def socket(p):
            u,v = p[0]-lx,p[1]-ly
            return (round(x+vx*u-vy*v),round(y+vy*u+vx*v))
    if rear:
        # On rear facings, the coat occludes the part of the stock behind the trigger wrist.
        coat = body.getchannel("A").crop((0,0,x,HEIGHT))
        overlay.paste((0,0,0,0),(0,0,x,HEIGHT),coat)
    muzzle = socket(MUZZLE)
    if rear:
        barrel = overlay.getchannel("A")
        tip_x = barrel.getbbox()[2]-1
        column = barrel.crop((tip_x,0,tip_x+1,HEIGHT)).getbbox()
        muzzle = tip_x, (column[1]+column[3]-1)//2
    for point in ([support] if stow else [support,trigger]):
        patch,(left,top) = hand_patch(body,(point[0]+8,point[1]+4),5)
        overlay.alpha_composite(patch,(left,top))
    return overlay,{"muzzle":muzzle,"lock":socket(LOCK),
                    "trigger":(trigger[0]+8,trigger[1]+4),"support":(support[0]+8,support[1]+4),
                    "triggerHandVisible":not stow}


def pack(rows):
    sheet = canvas(WIDTH*len(rows[0]),HEIGHT*len(rows))
    for row,frames in enumerate(rows):
        for i,im in enumerate(frames):
            sheet.paste(im,(i*WIDTH,row*HEIGHT))
    return sheet


def front_carry_pose(action, source):
    return action != "quick-reload" or source == "motion"


def build_sheets(config, sources, carbine):
    clips,visual = {},{}
    plan=pose_indices()
    walk_widths = [round(median(hat_width(front_body(pose)) for pose in row[2:]))
                   for row in sources["motion"]]
    for action,definition in CLIPS.items():
        names = {"bodySheet":f"gunner-body-{action}-4dir.png",
                 "equipmentSheet":f"gunner-hand-carbine-{action}-4dir.png"}
        body_rows,gear_rows = [],[]
        grips = {}
        for row,direction in enumerate(DIRECTIONS):
            rear = row>=2
            mirrored = direction in ("sw","nw")
            side = "ne" if rear else "se"
            bodies,gear,grips[direction] = [],[],[]
            for source,i in plan[action]:
                body = front_body(sources[source][row//2][i])
                hint = config["grips"][side][source][i]
                if source in ("fire","reload"):
                    body,hint = match_walk_size(body,hint,walk_widths[row//2])
                layer,points = mount(carbine,body,hint,rear,
                                     front_carry=not rear and front_carry_pose(action, source))
                if mirrored:
                    body = body.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                    layer = layer.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                bodies.append(body)
                gear.append(layer)
                grips[direction].append({k:xy((WIDTH-1-v[0],v[1]) if mirrored else v)
                                          if isinstance(v,tuple) else v for k,v in points.items()}
                                         if points else None)
            body_rows.append(bodies)
            gear_rows.append(gear)
        n = len(definition["durationMs"])
        assert all(len(row)==n for row in body_rows)
        pack(body_rows).save(OUT/names["bodySheet"])
        pack(gear_rows).save(OUT/names["equipmentSheet"])
        clips[action] = {**definition,**names,"framesPerDirection":n,"grips":grips}
        visual[action] = [[Image.alpha_composite(b,g) for b,g in zip(body,gear,strict=True)]
                          for body,gear in zip(body_rows,gear_rows,strict=True)]
    return clips,visual


def flash_frame(i, heavy=False):
    frame=canvas(28,24)
    d=ImageDraw.Draw(frame)
    if i<3:
        size=(9,13,7)[i]+(3 if heavy else 0)
        a=(255,224,125)[i]
        d.polygon([(5,12),(10,9),(10+size//2,5),(12+size//2,10),(10+size,12),
                   (11+size//2,14),(10+size//2,18),(10,14)],fill=(240,139,51,a))
        d.polygon([(5,12),(12,10),(11+size//2,12),(10,14)],fill=(255,235,177,a))
        if heavy:
            d.line((7,12,23,12),fill=(229,247,252,a))
    return frame


def smoke_frame(i):
    frame=canvas(30,24)
    d=ImageDraw.Draw(frame)
    a=(183,191,175,143,103,57)[i]
    for j in range(3):
        x,y=8+j*4+i,12-i-j
        r=2+(i+1)//2+(j%2)
        d.ellipse((x-r,y-r,x+r,y+r),fill=(90,101,114,a))
        d.ellipse((x-r+1,y-r+1,x+r-1,y+r-1),fill=(144,152,160,a))
    return frame


def cone_frame(i):
    frame=canvas(48,38)
    d=ImageDraw.Draw(frame)
    a=(255,222,176,120,64)[i]
    for j,heading in enumerate((-24,-12,0,12,24)):
        theta=math.radians(heading)
        r=9+i*5+(j%2)*3
        x,y=5+round(r*math.cos(theta)),19+round(r*math.sin(theta))
        u,v=5+round((r+8)*math.cos(theta)),19+round((r+8)*math.sin(theta))
        d.line((x,y,u,v),fill=(229,137+j*12,64+j*13,a),width=2 if i<2 else 1)
        d.point((u,v),fill=(255,239,184,a))
        if i>1:
            d.point((x-3,y+j%2),fill=(148,149,154,a))
    return frame


def bullet_frame(i, heavy=False):
    frame=canvas(18,8)
    d=ImageDraw.Draw(frame)
    if heavy:
        d.line((1+i,4,13,4),fill="#7f9ba7")
        d.polygon([(8,3),(13,2),(16,4),(13,5),(8,5)],fill="#b7ced2")
        d.line((12,3,15,4),fill="#f1ffff")
        d.point((10-i,5),fill="#dfb16a")
    else:
        d.line((4+i,4,13,4),fill="#d28a45")
        d.line((12,4,15,4),fill="#ffe6ad")
        d.point((13-i,3),fill="#bca482")
    return frame


def hit_frame(i, heavy=False):
    frame=canvas(24,22)
    d=ImageDraw.Draw(frame)
    a=(255,213,165,97)[i]
    for j in range(6):
        theta=j*math.tau/6
        r=2+i*2
        s=5+i
        p=(12+round(r*math.cos(theta)),11+round(r*math.sin(theta)))
        q=(12+round((r+s)*math.cos(theta)),11+round((r+s)*math.sin(theta)))
        d.line((*p,*q),fill=(181,218,229,a) if heavy else (229,163,103,a))
        if i<2:
            d.point(q,fill=(255,246,214,a))
    if i==0:
        d.line((9,11,15,11),fill="#fff6d6")
        d.line((12,8,12,14),fill="#fff6d6")
    return frame


def reload_frame(i):
    frame=canvas(16,14)
    d=ImageDraw.Draw(frame)
    c=(255,215,151,88)[i]
    r=(2,4,3,2)[i]
    d.line((8-r,7,8+r,7),fill=(235,172,76,c))
    d.line((8,7-r,8,7+r),fill=(235,172,76,c))
    d.point((8,7),fill=(255,235,184,c))
    d.point((6-i,4-i),fill=(211,192,147,c))
    return frame


def build_effects():
    frames = {
        "muzzle-flash":[flash_frame(i) for i in range(3)],
        "gunsmoke":[smoke_frame(i) for i in range(6)],
        "buckshot-cone":[cone_frame(i) for i in range(5)],
        "bullet":[bullet_frame(i) for i in range(4)],
        "armor-piercing-bullet":[bullet_frame(i,True) for i in range(4)],
        "armor-piercing-flash":[flash_frame(i,True) for i in range(3)],
        "bullet-impact":[hit_frame(i) for i in range(4)],
        "armor-piercing-impact":[hit_frame(i,True) for i in range(4)],
        "reload-glint":[reload_frame(i) for i in range(4)],
    }
    timing = {
        "muzzle-flash":(30,(5,12)),"gunsmoke":(55,(5,12)),"buckshot-cone":(38,(5,19)),
        "bullet":(35,(14,4)),"armor-piercing-bullet":(35,(14,4)),
        "armor-piercing-flash":(30,(5,12)),"bullet-impact":(45,(12,11)),
        "armor-piercing-impact":(45,(12,11)),"reload-glint":(42,(8,7)),
    }
    data={}
    for name,sprites in frames.items():
        w,h=sprites[0].size
        atlas=canvas(w*len(sprites),h)
        for i,sprite in enumerate(sprites):
            atlas.paste(sprite,(i*w,0))
        file=f"gunner-{name}.png"
        atlas.save(OUT/file)
        ms,origin=timing[name]
        data[name]={"file":file,"frameSize":{"width":w,"height":h},
                    "frames":len(sprites),"frameMs":ms,"origin":xy(origin),
                    "playback":"loop" if name in ("bullet","armor-piercing-bullet") else "once"}
    return frames,data


def stamp(scene, frame, origin, x, y, angle=0, scale=1):
    # Re-center before rotation so the muzzle or target socket stays in place.
    radius=max(frame.size)
    layer=canvas(radius*2,radius*2)
    layer.alpha_composite(frame,(radius-origin["x"],radius-origin["y"]))
    if angle:
        layer=layer.rotate(-angle,Image.Resampling.NEAREST,center=(radius+.5,radius+.5))
    layer=nearest(layer,scale)
    scene.alpha_composite(layer,(x-layer.width//2,y-layer.height//2))


def show_fx(scene, effects, data, name, tick, x, y, angle=0, scale=1.5):
    if tick<0:
        return
    definition=data[name]
    i=tick//definition["frameMs"]
    if definition["playback"]=="loop":
        i%=definition["frames"]
    if i<definition["frames"]:
        stamp(scene,effects[name][i],definition["origin"],x,y,angle,scale)


def preview(visual, clips, effects, fx, unarmed, gear):
    phases=[("idle","Marksman guard",2),("walk","Walk",2),("attack","Flintlock Shot",1),
            ("buckshot","Buckshot Blast",1),("armor-piercing","Armor-Piercing Round",1),
            ("quick-reload","Quick Reload",1),("death","Death",1)]
    frames,timing,samples=[],[],[]
    for action,label,loops in phases:
        definition=clips[action]
        durations=definition["durationMs"]
        cycle=sum(durations)
        for elapsed in range(0,cycle*loops+(650 if action=="death" else 240 if "releaseIndex" in definition else 0),40):
            t=elapsed%cycle if loops>1 else elapsed
            frame=len(durations)-1
            for i in range(len(durations)):
                if t<sum(durations[:i+1]):
                    frame=i
                    break
            scene=Image.new("RGBA",(828,226),"#201f2a")
            d=ImageDraw.Draw(scene)
            d.text((14,12),f"GUNNER  /  {label.upper()}",font=font(20),fill="#ece0dd")
            for row,direction in enumerate(DIRECTIONS):
                left=12+row*204
                x,y=left+101,146
                d.rounded_rectangle((left,45,left+194,176),radius=5,fill="#302f3b")
                d.polygon([(x-34,y),(x,y-17),(x+34,y),(x,y+17)],outline="#58505f")
                d.text((left+8,154),direction.upper(),font=font(13),fill="#c8baca")
                scene.alpha_composite(nearest(visual[action][row][frame],2),(x-64,y-98))
                if "releaseIndex" in definition:
                    release=definition["releaseIndex"]
                    since=t-sum(durations[:release])
                    grip=definition["grips"][direction][release]
                    muzzle=grip["muzzle"]
                    trigger,support=grip["trigger"],grip["support"]
                    lock=grip["lock"]
                    heading=math.atan2(muzzle["y"]-lock["y"],muzzle["x"]-lock["x"]) if row<2 else math.atan2(
                        support["y"]-trigger["y"],support["x"]-trigger["x"])
                    angle=math.degrees(heading)
                    mx,my=x-64+2*muzzle["x"],y-98+2*muzzle["y"]
                    heavy=action=="armor-piercing"
                    flash="armor-piercing-flash" if heavy else "muzzle-flash"
                    show_fx(scene,effects,fx,"gunsmoke",since-24,mx,my,angle,1)
                    show_fx(scene,effects,fx,flash,since,mx,my,angle,1)
                    if action=="buckshot":
                        show_fx(scene,effects,fx,"buckshot-cone",since,mx,my,angle,1)
                    else:
                        start=max(0,since)
                        dist=min(34,round(start*.40))
                        px,py=mx+round(dist*math.cos(heading)),my+round(dist*math.sin(heading))
                        if since<90:
                            shot="armor-piercing-bullet" if heavy else "bullet"
                            show_fx(scene,effects,fx,shot,since,px,py,angle,1)
                        else:
                            impact="armor-piercing-impact" if heavy else "bullet-impact"
                            show_fx(scene,effects,fx,impact,since-90,px,py,0,1)
                if action=="quick-reload":
                    since=t-sum(durations[:definition["seatIndex"]])
                    lock=definition["grips"][direction][frame]["lock"]
                    show_fx(scene,effects,fx,"reload-glint",since,x-64+2*lock["x"],y-98+2*lock["y"])
            d.line((12,186,816,186),fill="#534b59")
            scene.alpha_composite(unarmed,(8,170))
            scene.alpha_composite(nearest(gear,2),(240,192))
            d.text((63,198),"Weaponless pose",font=font(14),fill="#c8baca")
            d.text((315,198),"Two hands + carbine",font=font(14),fill="#c8baca")
            d.text((580,198),"Separate bullets and FX",font=font(14),fill="#c8baca")
            rgb=scene.convert("RGB")
            frames.append(rgb)
            timing.append(40)
            if elapsed%160==0:
                samples.append(rgb)
    colors=Image.new("RGB",(828,226*len(samples)))
    for i,sample in enumerate(samples):
        colors.paste(sample,(0,i*226))
    palette=colors.quantize(colors=256)
    frames=[f.quantize(palette=palette,dither=Image.Dither.NONE) for f in frames]
    frames[0].save(KIT/"gunner-preview.gif",save_all=True,append_images=frames[1:],
                   duration=timing,loop=0,disposal=2)


def write_kit():
    with ZipFile(KIT/"gunner-modular-kit.zip","w",ZIP_DEFLATED) as kit:
        for file in sorted(OUT.glob("*")):
            kit.write(file,f"gunner/modular/{file.name}")
        kit.write(KIT/"gunner-preview.gif","gunner/gunner-preview.gif")


def refresh_sheets(front_angles=False):
    """Refit skill proportions, or also regenerate the rest of the front poses."""
    from build_character_outlines import GEAR, build_character

    manifest_path = OUT/"animation-and-equipment.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8-sig"))
    front = {name:read_front_sheet(name) for name in ("motion","fire","reload","death")}
    grips = front_grips()
    config = json.loads((SOURCE/"poses.json").read_text(encoding="utf-8-sig"))
    rear_skill_poses = {name:read_sheet(name,config["sources"][name])[1] for name in ("fire","reload")}
    with Image.open(OUT/manifest["clips"]["walk"]["bodySheet"]) as walk:
        walk_widths = {
            row:round(median(hat_width(walk.crop((i*WIDTH,row*HEIGHT,(i+1)*WIDTH,(row+1)*HEIGHT)))
                             for i in range(manifest["clips"]["walk"]["framesPerDirection"])))
            for row in (0,3)
        }
    variants = []
    for path in sorted(KIT.glob("weapons/*/weapon.json")):
        definition = json.loads(path.read_text(encoding="utf-8-sig"))
        variants.append((path.parent,definition,Image.open(path.parent/definition["art"]["main"]).convert("RGBA")))
    base_carbine = Image.open(OUT/"gunner-carbine.png").convert("RGBA")
    visual = {}
    for action, plan in pose_indices().items():
        clip = manifest["clips"][action]
        if "releaseIndex" in clip:
            clip["rearMuzzles"] = {}
        body_path = OUT/clip["bodySheet"]
        body = Image.open(body_path).convert("RGBA")
        gear_path = OUT/clip["equipmentSheet"]
        gear = Image.open(gear_path).convert("RGBA")
        overlays = [(gear_path,gear,base_carbine)]
        for folder, definition, carbine in variants:
            path = folder/definition["overlays"][action]["files"]["main"]
            overlays.append((path,Image.open(path).convert("RGBA"),carbine))
        updated = False
        for frame, (source,i) in enumerate(plan):
            left = frame*WIDTH
            skill = source in rear_skill_poses
            if not skill and not front_angles:
                continue
            updated = True
            source_rows = [(0,1,front[source][i],grips[source][i])]
            if skill:
                source_rows.append((3,2,rear_skill_poses[source][i],config["grips"]["ne"][source][i]))
            for row,mirror,base,hint in source_rows:
                pose = front_body(base)
                if skill:
                    pose,hint = match_walk_size(pose,hint,walk_widths[row])
                body.paste(pose,(left,row*HEIGHT))
                body.paste(pose.transpose(Image.Transpose.FLIP_LEFT_RIGHT),(left,mirror*HEIGHT))
                for path, sheet, carbine in overlays:
                    layer,points = mount(carbine,pose,hint,rear=row==3,
                                         front_carry=row==0 and front_carry_pose(action,source))
                    sheet.paste(layer,(left,row*HEIGHT))
                    sheet.paste(layer.transpose(Image.Transpose.FLIP_LEFT_RIGHT),(left,mirror*HEIGHT))
                    if path == gear_path:
                        for facing,flip in ((DIRECTIONS[row],False),(DIRECTIONS[mirror],True)):
                            clip["grips"][facing][frame] = {
                                key:xy((WIDTH-1-value[0],value[1]) if flip else value)
                                if isinstance(value,tuple) else value for key,value in points.items()
                            } if points else None
                    elif row == 3 and points and frame == clip.get("releaseIndex"):
                        x, y = points["muzzle"]
                        clip["rearMuzzles"][path.parent.name] = {"ne":xy((x,y)),"nw":xy((WIDTH-1-x,y))}
        if updated:
            body.save(body_path)
            for path, sheet, _ in overlays:
                sheet.save(path)
        combined = Image.alpha_composite(body,gear)
        visual[action] = [
            [combined.crop((frame*WIDTH,row*HEIGHT,(frame+1)*WIDTH,(row+1)*HEIGHT))
             for frame in range(clip["framesPerDirection"])] for row in range(4)
        ]
    manifest_path.write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")
    gear = Image.open(OUT/manifest["clips"]["idle"]["equipmentSheet"]).crop((0,0,WIDTH,HEIGHT))
    gear.save(OUT/"gunner-hand-carbine.png")
    effects = {}
    for name, entry in manifest["effects"].items():
        atlas = Image.open(OUT/entry["file"]).convert("RGBA")
        w,h = (entry["frameSize"][axis] for axis in ("width","height"))
        effects[name] = [atlas.crop((i*w,0,(i+1)*w,h)) for i in range(entry["frames"])]
    idle_body = Image.open(OUT/manifest["clips"]["idle"]["bodySheet"]).crop((8,4,56,52))
    preview(visual,manifest["clips"],effects,manifest["effects"],idle_body,gear.crop(gear.getbbox()))
    write_kit()
    build_character("gunner",GEAR["gunner"])


def main():
    OUT.mkdir(parents=True,exist_ok=True)
    config=json.loads((SOURCE/"poses.json").read_text(encoding="utf-8-sig"))
    sources={name:read_sheet(name,spec) for name,spec in config["sources"].items()}
    config["grips"]["se"] = front_grips()
    for name in sources:
        sources[name][0] = read_front_sheet(name)
    carbine=carbine_art()
    carbine.save(OUT/"gunner-carbine.png")
    clips,visual=build_sheets(config,sources,carbine)
    with Image.open(OUT/clips["idle"]["equipmentSheet"]) as atlas:
        gear=atlas.crop((0,0,WIDTH,HEIGHT))
    gear.save(OUT/"gunner-hand-carbine.png")
    effects,fx=build_effects()
    manifest={
        "name":"Gunner","role":"ranged","frameSize":{"width":WIDTH,"height":HEIGHT},
        "groundAnchor":xy(GROUND),"directionOrder":DIRECTIONS,
        "bodySheetPattern":"gunner-body-{action}-4dir.png",
        "equipmentSheetPattern":"gunner-hand-carbine-{action}-4dir.png",
        "equipment":{"weaponFile":"gunner-carbine.png","handAndWeaponFile":"gunner-hand-carbine.png",
                     "restingFacing":"se","grips":{"trigger":xy(REFERENCE_GRIPS[0]),
                     "support":xy(REFERENCE_GRIPS[1]),"muzzle":xy(MUZZLE),"lock":xy(LOCK)}},
        "basicAttack":{"name":"Flintlock Shot","clip":"attack","projectileSpeedTilesPerSecond":10,
                       "rangeTiles":4.0,"recoveryMs":600,"projectile":"bullet","hitFx":"bullet-impact",
                       "muzzleFx":["muzzle-flash","gunsmoke"]},
        "skills":{
            "buckshot-blast":{"name":"Buckshot Blast","type":"active","clip":"buckshot",
                             "targeting":"nearby-cone","maxTargets":3,"knockback":"slight",
                             "muzzleFx":["muzzle-flash","gunsmoke","buckshot-cone"]},
            "armor-piercing-round":{"name":"Armor-Piercing Round","type":"active","clip":"armor-piercing",
                                    "targetOrder":["mvp","mini-boss","highest-max-hp"],
                                    "tieBreaker":"highest-max-hp","damageMultiplier":1.75,
                                    "ignores":["defense","guard"],"projectile":"armor-piercing-bullet",
                                    "muzzleFx":["armor-piercing-flash","gunsmoke"],
                                    "hitFx":"armor-piercing-impact"},
            "quick-reload":{"name":"Quick Reload","type":"passive","clip":"quick-reload",
                            "trigger":"every-fourth-basic-shot-release","basicShotsPerTrigger":4,
                            "activeCooldownReductionMs":1500,"seatFx":"reload-glint"},
        },
        "effects":fx,"clips":clips,
    }
    (OUT/"animation-and-equipment.json").write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")
    preview(visual,clips,effects,fx,sources["motion"][0][0],gear.crop(gear.getbbox()))
    write_kit()


if __name__=="__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--front-angles",action="store_true",help="Also regenerate the front-facing walk, idle and death poses")
    parser.add_argument("--skill-scale",action="store_true",help="Match skill poses to the walk width")
    args = parser.parse_args()
    if args.front_angles or args.skill_scale:
        refresh_sheets(front_angles=args.front_angles)
    else:
        main()
