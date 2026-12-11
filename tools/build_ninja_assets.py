"""Export the Ninja's painted animation, modular throwing hand and effects."""

import json
import math
from pathlib import Path
from statistics import median
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets/characters/ninja/modular"
SOURCE = OUT.parent / "source"
CELL = 48
ANCHOR = (24,45)
DIRECTIONS = ("se","sw","nw","ne")
CLIPS = {
    "idle": {"durationMs":[210,135,210,135],"playback":"loop"},
    "walk": {"durationMs":[75,65,70,75,65,70],"playback":"loop"},
    "attack": {"durationMs":[70,85,90,55,75,65,70,80],"playback":"once","releaseIndex":3},
    "smoke-veil": {"durationMs":[75,90,65,55,70,80,95],"playback":"once",
                   "smokeIndex":1,"hideIndex":2,"retreatIndex":3,"reappearIndex":4},
    "death": {"durationMs":[75,90,100,110,110,120,0],"playback":"hold-last"},
}
for definition in CLIPS.values():
    definition["framesPerDirection"] = len(definition["durationMs"])


def canvas(w=CELL,h=CELL):
    return Image.new("RGBA",(w,h))


def xy(point):
    return {"x":point[0],"y":point[1]}


def write_json(name,data):
    (OUT/name).write_text(json.dumps(data,indent=2)+"\n",encoding="utf-8")


def alpha_crop(raw):
    opaque=raw.getchannel("A").point(lambda value:255 if value>=170 else 0)
    box=opaque.getbbox()
    if box is None:
        raise ValueError("Missing Ninja pose or weapon.")
    raw.putalpha(opaque)
    return raw.crop(box)


def source_grid(mapping,file,rows,columns):
    with Image.open(SOURCE/file) as raw:
        original=raw.convert("RGBA")
    edges=mapping.get("cropEdges",{}).get(file,{})
    xs=edges.get("x",[i*original.width//columns for i in range(columns+1)])
    ys=edges.get("y",[i*original.height//rows for i in range(rows+1)])
    assert len(xs)==columns+1 and len(ys)==rows+1
    return [[alpha_crop(original.crop((xs[i],ys[j],xs[i+1],ys[j+1])))
             for i in range(columns)] for j in range(rows)]


def register(raw, scale, ground_centered):
    w,h=max(1,round(raw.width*scale)),max(1,round(raw.height*scale))
    fit=min(1,46/w,44/h)
    w,h=round(w*fit),round(h*fit)
    sprite=raw.resize((w,h),Image.Resampling.NEAREST)
    feet=sprite.getchannel("A").crop((0,round(h*.72),w,h)).getbbox()
    center=(feet[0]+feet[2])/2 if ground_centered and feet else w/2
    left=max(1,min(CELL-w-1,round(ANCHOR[0]-center)))
    frame=canvas()
    frame.alpha_composite(sprite,(left,ANCHOR[1]-h))
    return frame


def read_poses(mapping):
    motion=source_grid(mapping,"locomotion.png",2,7)
    attack=source_grid(mapping,"throw.png",2,7)
    veil=source_grid(mapping,"smoke-veil.png",2,7)
    defeat=source_grid(mapping,"death.png",2,7)
    scale=34/median(cell.height for row in motion for cell in row)
    attacks=34/median(cell.height for row in attack for cell in row)
    smoke=34/median(row[0].height for row in veil)
    death=34/median(row[0].height for row in defeat)
    poses={}
    for i,d in enumerate(("se","ne")):
        ready=register(motion[i][0],scale,True)
        inhale=ready.copy()
        split=25
        inhale.paste(ready.crop((0,1,CELL,split+1)),(0,0))
        poses[d]={"idle":[ready,inhale,inhale,ready],"walk":[register(f,scale,True) for f in motion[i][1:]],
                  "attack":[register(f,attacks,True) for f in attack[i]],
                  "smoke-veil":[register(f,smoke,True) for f in veil[i]],
                  "death":[register(f,death,False) for f in defeat[i]]}
        poses[d]["attack"].append(ready.copy())
        poses[d]["smoke-veil"][-1]=ready.copy()
    return poses


def weapon_art():
    with Image.open(SOURCE/"shuriken.png") as raw:
        source=alpha_crop(raw.convert("RGBA"))
    size=round(source.height*11/source.width)
    compact=source.resize((11,size),Image.Resampling.BOX)
    compact.putalpha(compact.getchannel("A").point(lambda p:255 if p>=86 else 0))
    assert compact.width==11 and compact.getbbox()
    standalone=canvas(16,16)
    standalone.alpha_composite(compact,((16-compact.width)//2,(16-compact.height)//2))
    return standalone


def glove(draw,x,y):
    draw.polygon([(x-2,y),(x-1,y-2),(x+1,y-2),(x+2,y-1),(x+2,y+1),(x-1,y+1)],
                 fill="#211d30")
    draw.line((x-1,y,x+1,y),fill="#6b6680")
    draw.line((x,y-1,x+1,y-1),fill="#9e9db0")


def hand_with_weapon(projectile):
    hand=canvas(16,16)
    cropped=projectile.crop(projectile.getbbox()).resize((8,8),Image.Resampling.NEAREST)
    hand.alpha_composite(cropped,(7,3))
    glove(ImageDraw.Draw(hand),6,9)
    return hand,(6,9),(11,7)


def mounted(gear, pivot, origin, x, y, degrees, flip):
    px,py=pivot
    rx,ry=origin
    if flip:
        gear=gear.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        px,rx=gear.width-1-px,gear.width-1-rx
    work=canvas(64,64)
    work.alpha_composite(gear,(32-px,32-py))
    work=work.rotate(-degrees,resample=Image.Resampling.NEAREST,center=(32.5,32.5))
    left,top,right,bottom=work.getbbox()
    assert left+x-32>=0 and top+y-32>=0 and right+x-32<=CELL and bottom+y-32<=CELL,(x,y,degrees,flip)
    output=canvas()
    output.alpha_composite(work,(x-32,y-32))
    theta=math.radians(degrees)
    dx,dy=rx-px,ry-py
    release=(x+round(dx*math.cos(theta)-dy*math.sin(theta)),y+round(dx*math.sin(theta)+dy*math.cos(theta)))
    return output,release


def pack_rows(rows):
    out=canvas(CELL*len(rows[0]),CELL*len(rows))
    for row,cells in enumerate(rows):
        for i,cell in enumerate(cells):
            out.paste(cell,(CELL*i,CELL*row))
    return out


def smoke_cell(n):
    frame=canvas(48,40)
    d=ImageDraw.Draw(frame)
    draw_count=7
    shade=(37,40,51,60,57,43,29,14)[n]
    opacity=(185,235,255,235,195,145,95,46)[n]
    for i in range(draw_count):
        angle=i*math.tau/draw_count+n*.09
        spread=4+n*1.8
        x=24+round(math.cos(angle)*spread)
        y=23+round(math.sin(angle)*spread*.64)-n
        r=(7+i%3)-max(0,n-4)
        d.ellipse((x-r,y-r,x+r,y+r),fill=(shade,shade+4,shade+13,opacity))
        d.ellipse((x-r+2,y-r+1,x+r-1,y+r-2),fill=(shade+36,shade+40,shade+46,opacity))
        d.line((x-r+3,y-r+3,x+1,y-r+2),fill=(shade+62,shade+65,shade+73,opacity))
    for i in range(4):
        d.point((8+i*9,25-i%2*8-n),fill=(132,139,151,opacity))
    return frame


def impact_cell(n):
    frame=canvas(20,18)
    d=ImageDraw.Draw(frame)
    a=255-49*n
    for k in range(5):
        theta=k*math.tau/5
        x=10+round((2+n)*math.cos(theta))
        y=9+round((2+n)*math.sin(theta))
        u=10+round((5+n)*math.cos(theta))
        v=9+round((5+n)*math.sin(theta))
        d.line((x,y,u,v),fill=(166,229,239,a))
    if n<2:
        d.line((8,9,12,9),fill=(232,250,250,a))
        d.line((10,7,10,11),fill=(232,250,250,a))
    return frame


def fan_release_cell(n):
    frame=canvas(28,24)
    d=ImageDraw.Draw(frame)
    for heading in (-37,0,37):
        angle=math.radians(heading)
        inner=3+n*2
        outer=9+n
        start=(5+round(inner*math.cos(angle)),12+round(inner*math.sin(angle)))
        tip=(5+round(outer*math.cos(angle)),12+round(outer*math.sin(angle)))
        d.line((start,tip),fill=(153,230,244,240-65*n),width=1)
        if n<2:
            d.point(tip,fill=(239,251,255,255-65*n))
    return frame


def shadow_star_art(shuriken):
    star=shuriken.crop(shuriken.getbbox()).resize((19,19),Image.Resampling.NEAREST)
    core=canvas(32,32)
    pixels=star.load()
    for y in range(star.height):
        for x in range(star.width):
            r,g,b,a=pixels[x,y]
            if a:
                value=round((r+g+b)/3)
                pixels[x,y]=(min(255,round(value*1.18)+16),
                             round(value*.74),min(255,round(value*1.25)+31),a)
    core.alpha_composite(star,(7,7))
    d=ImageDraw.Draw(core)
    d.line((14,16,18,16),fill="#faabf8")
    d.line((16,14,16,18),fill="#faabf8")
    d.point((16,16),fill="#fff1fd")
    frames=[]
    for i in range(8):
        frame=core.rotate(-i*11.25,Image.Resampling.NEAREST,center=(16.5,16.5))
        d=ImageDraw.Draw(frame)
        for j in range(4):
            phase=i*math.pi/16+j*math.tau/4
            x=16+round((12+j%2)*math.cos(phase))
            y=16+round((12+j%2)*math.sin(phase))
            d.point((x,y),fill="#ac58c9")
            d.point(((x+16)//2,(y+16)//2),fill="#f3b1f9")
        frames.append(frame)
    return frames


def shadow_impact_cell(n):
    frame=canvas(32,28)
    d=ImageDraw.Draw(frame)
    for i in range(8):
        angle=i*math.tau/8
        r=3+n*2
        start=(16+round(r*math.cos(angle)),14+round(r*math.sin(angle)*.8))
        tip=(16+round((r+5)*math.cos(angle)),14+round((r+5)*math.sin(angle)*.8))
        d.line((start,tip),fill=(187,91,223,255-42*n))
        d.point(tip,fill=(251,208,255,255-42*n))
    if n<2:
        d.line((12,14,20,14),fill="#fbcfff")
        d.line((16,10,16,18),fill="#fff2fa")
    return frame


def bleed_cell(n):
    frame=canvas(16,18)
    d=ImageDraw.Draw(frame)
    for j,(x,y) in enumerate(((5,7),(11,4),(8,12))):
        progress=(n+j*2)%6
        y+=progress
        d.point((x,y-1),fill=(251,148,161,235-27*progress))
        d.rectangle((x-1,y,x+1,y+1),fill=(192,45,83,220-25*progress))
        d.point((x,y+2),fill=(118,34,70,205-25*progress))
    return frame


def strip(frames,name):
    w,h=frames[0].size
    im=canvas(w*len(frames),h)
    for i,f in enumerate(frames):
        im.paste(f,(i*w,0))
    im.save(OUT/name)


def build_sheets(poses, mapping, gear, pivot, origin):
    clip_data={}
    visual={}
    for action,definition in CLIPS.items():
        body_rows,cuff_rows,gear_rows=[],[],[]
        anchors={}
        for direction in DIRECTIONS:
            front=direction in ("se","sw")
            mirror=direction in ("sw","nw")
            source="se" if front else "ne"
            bodies=[]
            cuffs=[]
            overlays=[]
            anchors[direction]=[]
            hints=mapping["grips"][source][action]
            assert len(hints)==definition["framesPerDirection"]
            for i,(body,hint) in enumerate(zip(poses[source][action],hints,strict=True)):
                cuff=body.copy()
                overlay=canvas()
                anchor=None
                release=i==definition.get("releaseIndex")
                if hint:
                    x,y,angle=hint
                    if mirror:
                        x=CELL-1-x
                        angle=-angle
                    visible=not release
                    if visible:
                        ImageDraw.Draw(cuff).ellipse(
                            ((CELL-1-x if mirror else x)-1,y-1,
                             (CELL-1-x if mirror else x)+1,y+1),fill=(0,0,0,0))
                    gear_frame,spawn=mounted(gear,pivot,origin,x,y,angle,mirror)
                    if visible:
                        overlay=gear_frame
                    anchor={"x":x,"y":y,"angleDegrees":angle,"flipX":mirror,"visible":visible}
                    if release:
                        anchor["projectileOrigin"]=xy(spawn)
                elif release:
                    raise ValueError(f"Missing release wrist for {direction}")
                if mirror:
                    body=body.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                    cuff=cuff.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                bodies.append(body)
                cuffs.append(cuff)
                overlays.append(overlay)
                anchors[direction].append(anchor)
            body_rows.append(bodies)
            cuff_rows.append(cuffs)
            gear_rows.append(overlays)
        names={
            "bodySheet":f"ninja-body-{action}-4dir.png",
            "equippedBodySheet":f"ninja-cuff-{action}-4dir.png",
            "weaponOverlaySheet":f"ninja-hand-shuriken-{action}-4dir.png",
        }
        for rows,name in zip((body_rows,cuff_rows,gear_rows),names.values(),strict=True):
            pack_rows(rows).save(OUT/name)
        clip_data[action]={**definition,**names,"grips":anchors}
        visual[action]=[(
            body_rows[row],
            [Image.alpha_composite(b,g) for b,g in zip(cuff_rows[row],gear_rows[row],strict=True)]
        ) for row in range(4)]
    return clip_data,visual


def nearest(frame,scale):
    return frame.resize((round(frame.width*scale),round(frame.height*scale)),Image.Resampling.NEAREST)


def font(size):
    path=Path("C:/Windows/Fonts/consola.ttf")
    return ImageFont.truetype(str(path),size) if path.exists() else ImageFont.load_default()


def preview_effect(screen,frame,x,y,scale=1):
    enlarged=nearest(frame,scale)
    screen.alpha_composite(enlarged,(x-enlarged.width//2,y-enlarged.height//2))


def preview(visual,clips,effects,gear):
    frames,timing=[],[]
    phases=[("idle","Ready",8),("walk","Walk",12),("attack","Shuriken throw",15),
            ("attack","Shuriken Fan",13),("attack","Shadow Star",37),
            ("smoke-veil","Smoke Veil",14),("death","Death",10)]
    color_samples=[]
    for action,label,count in phases:
        n=CLIPS[action]["framesPerDirection"]
        start_frame=len(frames)
        for t in range(count):
            i=t%n if CLIPS[action]["playback"]=="loop" else min(t,n-1)
            screen=Image.new("RGBA",(708,236),"#201f2a")
            draw=ImageDraw.Draw(screen)
            draw.text((15,12),"NINJA  /  "+label.upper(),font=font(20),fill="#e6dce8")
            for row,direction in enumerate(DIRECTIONS):
                panel_x=13+row*172
                draw.rounded_rectangle((panel_x,48,panel_x+163,183),radius=5,fill="#2d2c3a")
                x=panel_x+82
                ground=150
                positive=direction in ("se","ne")
                dx=32 if positive else -32
                dy=16 if direction in ("se","sw") else -16
                if action=="smoke-veil":
                    draw.polygon([(x-dx,ground-dy-15),(x-dx+30,ground-dy),(x-dx,ground-dy+15),
                                  (x-dx-30,ground-dy)],outline="#535365")
                draw.polygon([(x,ground-15),(x+30,ground),(x,ground+15),(x-30,ground)],outline="#646075")
                draw.text((panel_x+8,163),direction.upper(),font=font(14),fill="#c1b9cf")
                retreat=action=="smoke-veil" and t>=3
                ground_x=x-dx if retreat else x
                ground_y=ground-dy if retreat else ground
                if not(action=="smoke-veil" and 2<=t<4):
                    screen.alpha_composite(nearest(visual[action][row][1][i],2),
                                           (ground_x-48,ground_y-90))
                if action=="attack" and t>=3:
                    p=clips[action]["grips"][direction][3]["projectileOrigin"]
                    progress=min(t-3,5)/5
                    release_x=x-48+2*p["x"]
                    release_y=ground-90+2*p["y"]
                    if label=="Shuriken Fan":
                        if t<7:
                            flash=effects["fanRelease"][t-3]
                            if not positive:
                                flash=flash.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                            screen.alpha_composite(flash,(release_x-5 if positive else release_x-22,release_y-12))
                        for j,spread in enumerate((-20,0,20)):
                            tx=release_x+round(dx*progress*(.75 if j!=1 else 1))
                            ty=release_y+round((dy*.45+spread)*progress)
                            if t<8:
                                preview_effect(screen,effects["projectile"][(t*2+j)%8],tx,ty)
                            elif t<12:
                                preview_effect(screen,effects["impact"][t-8],tx,ty)
                    elif label=="Shadow Star":
                        tx=release_x+round(dx*progress*.84)
                        ty=release_y+round(dy*.45*progress)
                        if t<8:
                            preview_effect(screen,effects["shadowProjectile"][(t*2)%8],tx,ty,1.25)
                        if 8<=t<13:
                            preview_effect(screen,effects["shadowImpact"][t-8],tx,ty,1.25)
                        if 8<=t<36:
                            preview_effect(screen,effects["bleed"][(t-8)%6],tx,ty+10,1.25)
                    elif t<9:
                        tx=release_x+round(dx*progress)
                        ty=release_y+round(dy*.45*progress)
                        shot=effects["projectile"][(t*2)%8] if t<7 else effects["impact"][t-7]
                        preview_effect(screen,shot,tx,ty,1.5)
                if action=="smoke-veil":
                    for start,cx,cy in ((1,x,ground),(4,x-dx,ground-dy)):
                        k=t-start
                        if 0<=k<len(effects["smoke"]):
                            screen.alpha_composite(nearest(effects["smoke"][k],1.5),(cx-36,cy-51))
            draw.line((13,192,694,192),fill="#4d4a5c")
            screen.alpha_composite(visual["idle"][0][0][0],(10,188))
            screen.alpha_composite(nearest(gear,1.5),(230,199))
            screen.alpha_composite(nearest(effects["projectile"][0],1.5),(455,199))
            draw.text((63,203),"Weaponless body",font=font(14),fill="#c1b9cf")
            draw.text((263,203),"Hand + shuriken",font=font(14),fill="#c1b9cf")
            draw.text((488,203),"Separate projectile & FX",font=font(14),fill="#c1b9cf")
            rgb=screen.convert("RGB")
            frames.append(rgb)
            duration=CLIPS[action]["durationMs"][i]
            timing.append(110 if label=="Shadow Star" and 8<=t<36 else duration or 260)
        color_samples.extend(frames[start_frame+i] for i in (0,min(7,count-1),min(10,count-1)))
    # A single palette keeps colors stable across all loops.
    sample=Image.new("RGB",(708,236*len(color_samples)))
    for idx,rgb in enumerate(color_samples):
        sample.paste(rgb,(0,236*idx))
    palette=sample.quantize(colors=256)
    indexed=[f.quantize(palette=palette,dither=Image.Dither.NONE) for f in frames]
    indexed[0].save(OUT.parent/"ninja-preview.gif",save_all=True,append_images=indexed[1:],
                    duration=timing,loop=0,disposal=2)


def effect_data(file,frames,frame_ms,origin,playback="once"):
    strip(frames,file)
    w,h=frames[0].size
    return {"file":file,"frameSize":{"width":w,"height":h},"frames":len(frames),
            "frameMs":frame_ms,"origin":xy(origin),"playback":playback}


def main():
    OUT.mkdir(parents=True,exist_ok=True)
    mapping=json.loads((SOURCE/"poses.json").read_text(encoding="utf-8-sig"))
    poses=read_poses(mapping)
    shuriken=weapon_art()
    gear,pivot,origin=hand_with_weapon(shuriken)
    gear.save(OUT/"ninja-shuriken-with-grip.png")
    shuriken.save(OUT/"ninja-shuriken.png")
    effects={
        "projectile":[shuriken.rotate(-i*11.25,Image.Resampling.NEAREST,center=(7.5,7.5))
                      for i in range(8)],
        "impact":[impact_cell(i) for i in range(4)],
        "smoke":[smoke_cell(i) for i in range(8)],
        "fanRelease":[fan_release_cell(i) for i in range(4)],
        "shadowProjectile":shadow_star_art(shuriken),
        "shadowImpact":[shadow_impact_cell(i) for i in range(5)],
        "bleed":[bleed_cell(i) for i in range(6)],
    }
    projectile=effect_data("ninja-shuriken-projectile.png",effects["projectile"],45,(8,8),"loop")
    impact=effect_data("ninja-shuriken-impact.png",effects["impact"],55,(10,9))
    fan=effect_data("ninja-shuriken-fan-release.png",effects["fanRelease"],45,(5,12))
    shadow=effect_data("ninja-shadow-star-projectile.png",effects["shadowProjectile"],45,(16,16),"loop")
    shadow_impact=effect_data("ninja-shadow-star-impact.png",effects["shadowImpact"],55,(16,14))
    bleed=effect_data("ninja-shadow-star-bleed.png",effects["bleed"],110,(8,8),"loop")
    strip(effects["smoke"],"ninja-smoke-veil-fx.png")
    clips,visual=build_sheets(poses,mapping,gear,pivot,origin)
    write_json("animation-and-equipment.json",{
        "name":"Ninja","role":"ranged","frameSize":{"width":48,"height":48},
        "groundAnchor":xy(ANCHOR),"directionOrder":DIRECTIONS,
        "bodySheetPattern":"ninja-body-{action}-4dir.png",
        "equippedBodySheetPattern":"ninja-cuff-{action}-4dir.png",
        "weaponOverlaySheetPattern":"ninja-hand-shuriken-{action}-4dir.png",
        "weapon":{"file":"ninja-shuriken-with-grip.png","includesGrippingHand":True,
                  "gripPivot":xy(pivot),"releaseSocket":xy(origin)},
        "projectile":projectile,
        "impact":impact,
        "skills":{
            "shuriken-fan":{"name":"Shuriken Fan","type":"active","clip":"attack",
                            "releaseIndex":clips["attack"]["releaseIndex"],
                            "targeting":"nearby-enemies","projectileCount":3,
                            "critRoll":"per-projectile","releaseFx":fan,
                            "projectile":projectile,"impactFx":impact},
            "shadow-star":{"name":"Shadow Star","type":"active","clip":"attack",
                           "releaseIndex":clips["attack"]["releaseIndex"],
                           "targeting":"lowest-current-hp-enemy","projectileCount":1,
                           "damageMultiplier":1.6,"projectile":shadow,"impactFx":shadow_impact,
                           "bleed":{"durationMs":3000,"fx":bleed}},
        },
        "smokeVeil":{"file":"ninja-smoke-veil-fx.png","frameSize":{"width":48,"height":40},
                     "frames":8,"frameMs":50,"groundAnchor":xy((24,34)),
                     "departureCue":"smokeIndex","arrivalCue":"reappearIndex",
                     "retreat":{"tiles":1,"direction":"opposite-facing"},"damage":False},
        "clips":clips,
    })
    preview(visual,clips,effects,gear)
    with ZipFile(OUT.parent/"ninja-modular-kit.zip","w",ZIP_DEFLATED) as kit:
        for file in sorted(OUT.glob("*")):
            kit.write(file,f"ninja/modular/{file.name}")
        kit.write(OUT.parent/"ninja-preview.gif","ninja/ninja-preview.gif")


if __name__=="__main__":
    main()
