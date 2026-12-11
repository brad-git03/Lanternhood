"""Export the Merchant's painted source atlases, two-hand equipment and skill effects."""

from __future__ import annotations

import json
import math
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets/characters/merchant/source"
OUT = SOURCE.parent / "modular"
CELL = 64
GROUND = (32, 54)
DIRECTIONS = ("se", "sw", "nw", "ne")
ACTIONS = {"idle": 1, "walk": 4, "attack": 7, "appraise-weakness": 7, "death": 7}
SKILL_ACTIONS = ("attack", "appraise-weakness", "coin-burst")


def canvas(width=CELL, height=CELL):
    return Image.new("RGBA", (width, height))


def coord(point):
    return dict(zip(("x", "y"), point))


def save_json(file, data):
    file.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def read_grid(file, columns, column_edges=None):
    image = Image.open(SOURCE / file).convert("RGBA")
    edges=column_edges or [i*image.width//columns for i in range(columns+1)]
    return [[image.crop((edges[i], j*image.height//2, edges[i+1], (j+1)*image.height//2))
             for i in range(columns)] for j in range(2)]


def alpha_sprite(raw):
    cutoff = raw.getchannel("A").point(lambda a: 255 if a >= 168 else 0)
    raw.putalpha(cutoff)
    return raw.crop(cutoff.getbbox())


def normalize_bodies(rows, first_frame_is_standing=False):
    clipped = [[alpha_sprite(raw) for raw in row] for row in rows]
    heights = sorted(im.height for row in clipped for im in (row[:1] if first_frame_is_standing else row))
    scale = 36 / heights[len(heights)//2]
    result = []
    for row in clipped:
        frames = []
        for cropped in row:
            width, height = round(cropped.width*scale), round(cropped.height*scale)
            assert width < CELL and height < GROUND[1]
            body = cropped.resize((width, height), Image.Resampling.NEAREST)
            boots = body.getchannel("A").crop((0,round(height*.72),width,height)).getbbox()
            x = round(GROUND[0]-(boots[0]+boots[2])/2)
            frame = canvas()
            frame.alpha_composite(body,(x,GROUND[1]-height))
            frames.append(frame)
        result.append(frames)
    return result


def source_bodies():
    walk = normalize_bodies(read_grid("locomotion.png",5))
    attack = normalize_bodies(read_grid("swing.png",7))
    appraise = normalize_bodies(read_grid("appraise.png",7))
    # Prone poses are wider than upright poses. Crop along the actual transparent gutters.
    death = normalize_bodies(read_grid("death.png",7,[0,300,590,880,1185,1505,1830,2172]),first_frame_is_standing=True)
    return {d:{"idle":walk[i][:1],"walk":walk[i][1:],"attack":attack[i][:-1]+walk[i][:1],
               "appraise-weakness":appraise[i][:-1]+walk[i][:1],"death":death[i]} for i,d in enumerate(("se","ne"))}


def load_axe():
    raw = Image.open(SOURCE / "greataxe.png").convert("RGBA")
    setup = json.loads((SOURCE/"axe-source.json").read_text(encoding="utf-8"))
    alpha = raw.getchannel("A").point(lambda a:255 if a>=168 else 0)
    x0,y0,x1,y1 = alpha.getbbox()
    raw.putalpha(alpha)
    w,h=setup["nativeSize"]
    weapon=raw.crop((x0,y0,x1,y1)).resize((w,h),Image.Resampling.BOX)
    weapon.putalpha(weapon.getchannel("A").point(lambda a:255 if a>=90 else 0))
    def project(point):
        return (round((point[0]-x0)*(w-1)/(x1-x0-1)),round((point[1]-y0)*(h-1)/(y1-y0-1)))
    tip=project(setup["rawBladeTip"])
    lead=project(setup["rawLeadGrip"])
    lower=project(setup["rawLowerGrip"])
    assert lead[0]==lower[0] and lead[1]<lower[1] and weapon.getpixel(lead)[3] and weapon.getpixel(lower)[3]
    head=weapon.getchannel("A").copy()
    ImageDraw.Draw(head).rectangle((0,project((x0,setup["rawHeadBottom"]))[1],w,h),fill=0)
    return weapon,tip,lead,lower,head


def paint_hand(image, point):
    x,y=point
    d=ImageDraw.Draw(image)
    d.polygon([(x-1,y-2),(x+1,y-2),(x+2,y),(x+1,y+1),(x-1,y+1),(x-2,y)],fill="#34272a")
    d.line((x-1,y,x+1,y),fill="#795a4a",width=2)
    d.line((x-1,y-1,x+1,y-1),fill="#af8663")
    d.point((x,y-1),fill="#cca17a")


def erase_palm(cuff, point):
    x,y=point
    for py in range(y-2,y+3):
        for px in range(x-2,x+3):
            r,g,b,a=cuff.getpixel((px,py))
            if a and r>g+13 and g>b+8 and r>102:
                cuff.putpixel((px,py),(0,0,0,0))


def mount_layer(image, pivot, point, degrees):
    center=48
    workspace=canvas(96,96)
    workspace.alpha_composite(image,(center-pivot[0],center-pivot[1]))
    rotated=workspace.rotate(-degrees,Image.Resampling.NEAREST,center=(48.5,48.5))
    dx,dy=point[0]-center,point[1]-center
    left,top,right,bottom=rotated.getbbox()
    assert left+dx>=0 and top+dy>=0 and right+dx<=CELL and bottom+dy<=CELL,(point,degrees,(left+dx,top+dy,right+dx,bottom+dy))
    out=canvas()
    out.alpha_composite(rotated,(dx,dy))
    return out


def transform(point,pivot,anchor,degrees):
    x,y=point[0]-pivot[0],point[1]-pivot[1]
    angle=math.radians(degrees)
    return anchor[0]+round(x*math.cos(angle)-y*math.sin(angle)),anchor[1]+round(x*math.sin(angle)+y*math.cos(angle))


def fit_gear(body, pose, weapon, pivot, tip, head):
    if pose.get("dropped"):
        at=tuple(pose["anchor"])
        angle=pose["angle"]
        axe=mount_layer(weapon,pivot,at,angle)
        # The dropped axe is behind the body wherever the sprites overlap.
        visible=ImageChops.multiply(axe.getchannel("A"),ImageChops.invert(body.getchannel("A")))
        axe.putalpha(visible)
        return body.copy(),axe,canvas(),canvas(),{
            "leadGrip":None,"lowerGrip":None,"angleDegrees":angle,"flipX":False,"behindBody":True,
            "weaponState":"dropped","dropAnchor":coord(at),
        }
    lead=tuple(pose["lead"])
    lower=tuple(pose["lower"]) if pose.get("lower") else None
    degrees=pose.get("angle",0)
    if lower:
        dx,dy=lead[0]-lower[0],lead[1]-lower[1]
        assert 2<=math.hypot(dx,dy)<=weapon.height-1-pivot[1],(lead,lower)
        degrees=math.degrees(math.atan2(dx,-dy))
    cuff=body.copy()
    for point in (lead,lower):
        if point:
            erase_palm(cuff,point)
    axe=mount_layer(weapon,pivot,lead,degrees)
    if lower:
        x,y=lower
        assert axe.getchannel("A").crop((x-1,y-1,x+2,y+2)).getbbox(), (lead,lower,"haft")
    head_layer=canvas(*weapon.size)
    head_layer.paste((255,198,70),(0,0),head)
    glow=mount_layer(head_layer,pivot,lead,degrees)
    if pose.get("behind"):
        region=ImageChops.invert(cuff.getchannel("A"))
        for layer in (axe,glow):
            layer.putalpha(ImageChops.multiply(layer.getchannel("A"),region))
    for point in (lead,lower):
        if point:
            # Each hand is drawn over the same rigid haft.
            paint_hand(axe,point)
    tag=canvas()
    if pose.get("tag"):
        x,y=pose["tag"]
        d=ImageDraw.Draw(tag)
        d.line((x,y+1,x-1,y+3),fill="#84604a")
        d.ellipse((x-2,y-2,x+2,y+2),fill="#37272b",outline="#d59f55")
        d.point((x-1,y-1),fill="#ffe4a2")
        d.point((x,y),fill="#b6a276")
    metadata={"leadGrip":coord(lead),"lowerGrip":coord(lower) if lower else None,
              "angleDegrees":round(degrees,2),"flipX":False,"behindBody":bool(pose.get("behind")),
              "strikeTip":coord(transform(tip,pivot,lead,degrees))}
    if pose.get("tag"):
        metadata["appraiseOrigin"]=coord(pose["tag"])
    return cuff,axe,glow,tag,metadata


def mirror_metadata(meta):
    reflected={**meta,"angleDegrees":-meta["angleDegrees"],"flipX":True}
    for key in ("leadGrip","lowerGrip","strikeTip","appraiseOrigin","dropAnchor"):
        point=reflected.get(key)
        if point:
            reflected[key]={"x":CELL-1-point["x"],"y":point["y"]}
    return reflected


def sheet(rows):
    count=len(rows[0])
    out=canvas(CELL*count,CELL*len(rows))
    for j,row in enumerate(rows):
        for i,frame in enumerate(row):
            out.paste(frame,(i*CELL,j*CELL))
    return out


FX_SPECS = {
    "axe-slash": (58,48,5,55,"strikeTip"),
    "appraise-release-glint": (22,20,5,60,"appraiseOrigin"),
    "appraise-cast-pop": (40,34,5,60,"targetChest"),
    "appraise-mark-loop": (36,30,6,100,"targetChest"),
    "appraise-mark-hit": (24,22,5,45,"targetChest"),
    "coin-shockwave": (76,46,7,55,"targetGround"),
    "coin-rain": (68,62,7,50,"targetGround"),
    "coin-stun-halo": (54,26,10,100,"targetHead"),
    "greed-pop": (32,40,7,70,"merchantHead"),
}


def sparkle(draw,x,y,color):
    draw.line((x-2,y,x+2,y),fill=color)
    draw.line((x,y-2,x,y+2),fill=color)


def coin(draw,x,y,spin,opacity=255):
    edge=(89,48,27,opacity)
    brass=(203,135,52,opacity)
    soft=(253,207,110,opacity)
    w=(2,1,0,1)[spin%4]
    if not w:
        draw.line((x,y-2,x,y+2),fill=soft)
        return
    draw.ellipse((x-w,y-2,x+w,y+2),fill=brass,outline=edge)
    draw.point((x,y-1),fill=soft)
    draw.point((x,y),fill=(177,102,41,opacity))


def mark_shape(draw,x,y,r,opacity):
    gold=(245,179,76,opacity)
    white=(255,228,154,opacity)
    draw.polygon([(x,y-r),(x+r,y),(x,y+r),(x-r,y)],outline=gold)
    for dx,dy in ((-r,0),(r,0),(0,r),(0,-r)):
        draw.line((x+dx*.7,y+dy*.7,x+dx*1.13,y+dy*1.13),fill=white)
    draw.line([(x-3,y-5),(x+1,y-2),(x-1,y+1),(x+3,y+4),(x+1,y+6)],fill=white,width=1)


def effect_cell(name,w,h,i,count):
    im=canvas(w,h)
    d=ImageDraw.Draw(im)
    x,y=w//2,h//2
    t=i/max(1,count-1)
    fade=round(255*(1-.85*t))
    gold=(246,185,76,fade)
    light=(255,230,160,fade)
    if name=="axe-slash":
        theta=(-1.37+i*.16)
        angles=[theta+j*.14 for j in range(13)]
        radius=21+i
        rim=[(round(x+radius*math.cos(a)),round(y+radius*.82*math.sin(a))) for a in angles]
        inside=[(round(x+(radius-4*math.sin(j*math.pi/12))*math.cos(a)),
                 round(y+(radius-4*math.sin(j*math.pi/12))*.82*math.sin(a))) for j,a in enumerate(angles)]
        d.polygon(rim+inside[::-1],fill=(152,170,197,fade))
        d.line(rim[1:-1],fill=(235,243,247,fade),width=1)
        for j in (3,6,9):
            px,py=rim[j]
            d.point((px+2,py+1),fill=(217,225,243,fade))
    elif name in ("appraise-cast-pop","appraise-mark-loop"):
        if name=="appraise-cast-pop":
            radius=6+min(i,3)*2
            opacity=max(125,fade)
        else:
            radius=9+(1 if i in (2,3) else 0)
            opacity=190+round(43*math.sin(i*math.pi/5))
            y-= (0,1,2,2,1,0)[i]
        mark_shape(d,x,y,radius,opacity)
        d.point((x-radius-3,y+2+i%3),fill=(221,138,50,opacity))
        d.point((x+radius+2,y-2-i%3),fill=(253,215,137,opacity))
    elif name in ("appraise-release-glint","appraise-mark-hit"):
        sparkle(d,x,y,light)
        for j in range(5):
            a=j*math.tau/5+.4
            distance=2+i*1.8
            d.point((x+math.cos(a)*distance,y+math.sin(a)*distance),fill=gold)
    elif name=="coin-shockwave":
        rx=5+round(27*t)
        ry=2+round(15*t)
        d.ellipse((x-rx,y-ry,x+rx,y+ry),outline=gold,width=2)
        d.arc((x-rx+2,y-ry+1,x+rx-2,y+ry-1),15,171,fill=light,width=2)
        for j in range(8):
            a=j*math.tau/8
            d.point((x+round((rx+3)*math.cos(a)),y+round((ry+2)*math.sin(a))),fill=light)
    elif name=="coin-rain":
        for j in range(9):
            elapsed=max(0,i-(j%3)*.33)
            xx=x+round((j-4)*(3+elapsed*.55))
            floor=h-8-(j%3)*3
            fall=3+(j%4)*4+elapsed**2*2.4
            yy=min(fall,floor) if fall<=floor else floor-min(7,(fall-floor)*.24)
            opacity=255 if i<5 else (215,140)[i-5]
            coin(d,xx,round(yy),i+j,opacity)
    elif name=="coin-stun-halo":
        d.ellipse((x-17,y-6,x+17,y+6),outline=(181,113,40,100))
        for j in range(3):
            angle=math.tau*(i/count+j/3)
            coin(d,x+round(17*math.cos(angle)),y+round(6*math.sin(angle)),i+j)
    elif name=="greed-pop":
        yy=29-round(22*t)
        coin(d,x,yy,i,fade)
        sparkle(d,x+6,yy-3,light)
        d.point((x-5,yy+3),fill=gold)
    return im


def make_effects():
    skill_dir=OUT/"skills"
    skill_dir.mkdir(parents=True,exist_ok=True)
    all_frames,descriptions={},{}
    for name,(w,h,count,ms,space) in FX_SPECS.items():
        strip=canvas(w*count,h)
        cells=[effect_cell(name,w,h,i,count) for i in range(count)]
        for i,cell in enumerate(cells):
            strip.paste(cell,(w*i,0))
        filename=f"merchant-{name}.png"
        strip.save(skill_dir/filename)
        origin=(w//2,h-8) if name=="coin-rain" else (w//2+13,h//2) if name=="axe-slash" else (w//2,h//2)
        descriptions[name]={"file":filename,"frameWidth":w,"frameHeight":h,"frameCount":count,
                            "frameMs":ms,"origin":coord(origin),"attachTo":space,
                            "playback":"loop" if name in ("appraise-mark-loop","coin-stun-halo") else "once"}
        if name=="coin-rain":
            descriptions[name].update(coinCount=9,durationMs=350)
        if name=="coin-stun-halo":
            descriptions[name].update(coinCount=3,durationMs=1000)
        if name=="appraise-mark-loop":
            descriptions[name]["durationMs"]=5000
        all_frames[name]=cells
    icon=canvas(24,24)
    paint=ImageDraw.Draw(icon)
    paint.rounded_rectangle((1,1,22,22),radius=3,fill="#31232b",outline="#9e6a3e",width=1)
    paint.ellipse((5,6,18,19),fill="#ac6a33",outline="#ffcc6b",width=2)
    paint.line((10,14,13,10,14,14),fill="#ffe3a1",width=2)
    sparkle(paint,18,6,"#fff0b1")
    icon.save(skill_dir/"greed-is-good-icon.png")
    save_json(skill_dir/"skill-effects.json",{"id":"merchant","effects":descriptions})
    return all_frames


def pulse_head(layer, index):
    opacity=(128,225,184,108,65,31,0)[index]
    if not opacity:
        return canvas()
    alpha=layer.getchannel("A")
    rim=ImageChops.subtract(alpha.filter(ImageFilter.MaxFilter(3)),alpha)
    warm=canvas()
    warm.paste((217,125,33),(0,0),rim)
    warm.putalpha(rim.point(lambda a:a*opacity//510))
    surface=Image.new("RGBA",(CELL,CELL),(255,198,64))
    surface.putalpha(alpha.point(lambda a:a*opacity//255))
    warm.alpha_composite(surface)
    shine=ImageDraw.Draw(warm)
    marks=[(x,y) for y in range(CELL) for x in range(CELL-1) if alpha.getpixel((x,y)) and rim.getpixel((x+1,y))]
    if marks and index<3:
        x,y=marks[min(len(marks)-1,len(marks)*(index+1)//4)]
        sparkle(shine,x,y,(255,232,158,min(255,opacity+25)))
    return warm


def preview(rows,effects):
    font=ImageFont.truetype("C:/Windows/Fonts/consola.ttf",14)
    title=ImageFont.truetype("C:/Windows/Fonts/consolab.ttf",17)
    labels={"idle":"Two-handed ready","walk":"Walk","attack":"Two-Handed Axe Swing",
            "appraise-weakness":"Appraise Weakness","coin-burst":"Coin Burst","greed":"Greed is Good","death":"Death"}
    icon=Image.open(OUT/"skills/greed-is-good-icon.png").convert("RGBA")
    sequence,timing=[],[]
    for action in ("idle","walk",*SKILL_ACTIONS,"greed","death"):
        count=7 if action in ("coin-burst","greed") else ACTIONS[action]
        for index in range(count):
            image=Image.new("RGBA",(668,350),"#232933")
            draw=ImageDraw.Draw(image)
            draw.text((16,9),"Merchant",font=title,fill="#f0d8aa")
            draw.text((648,11),labels[action],font=font,fill="#ebd4ab",anchor="rt")
            for col,direction in enumerate(DIRECTIONS):
                x=8+164*col
                draw.rectangle((x,40,x+153,183),fill="#353f4d")
                draw.line((x+15,158,x+136,158),fill="#4c5863")
                pose=rows["idle"][direction][0] if action=="greed" else rows[action][direction][index]
                image.alpha_composite(pose[5].resize((128,128),Image.Resampling.NEAREST),(x+12,50))
                if action=="attack" and 2<=index<=4:
                    tip=pose[6]["strikeTip"]
                    arc=effects["axe-slash"][index-2]
                    if direction in ("sw","nw"):
                        arc=arc.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                    # A native-sized contact arc stays inside the preview card.
                    face=1 if direction in ("se","ne") else -1
                    strike_x=x+12+2*tip["x"]
                    strike_y=50+2*tip["y"]
                    image.alpha_composite(arc,(strike_x-arc.width//2-13*face,strike_y-arc.height//2))
                if action=="appraise-weakness" and index==2:
                    origin=pose[6]["appraiseOrigin"]
                    sparkle(draw,x+12+2*origin["x"],50+2*origin["y"],"#ffe5a2")
                if action=="greed":
                    image.alpha_composite(icon,(x+59,44))
                    image.alpha_composite(effects["greed-pop"][index],(x+73,56))
                draw.text((x+76,187),direction.upper(),font=font,fill="#cfc5b8",anchor="mt")
            if action in SKILL_ACTIONS and index==2:
                draw.text((334,213),"RELEASE" if action=="appraise-weakness" else "IMPACT",font=title,fill="#f6d283",anchor="mt")
            draw.line((16,235,651,235),fill="#5a5660")
            draw.text((17,242),"Weaponless",font=font,fill="#d3c6b6")
            frame=rows["idle"]["se"][0] if action=="greed" else rows[action]["se"][index]
            image.alpha_composite(frame[0].resize((96,96),Image.Resampling.NEAREST),(16,249))
            draw.text((136,242),"Hand + axe",font=font,fill="#d3c6b6")
            image.alpha_composite(frame[2].resize((96,96),Image.Resampling.NEAREST),(128,249))
            if action in ("attack","coin-burst","appraise-weakness"):
                names={"attack":("axe-slash",),"coin-burst":("coin-shockwave","coin-rain","coin-stun-halo"),
                       "appraise-weakness":("appraise-release-glint","appraise-cast-pop","appraise-mark-loop")}[action]
                if index>=2:
                    for j,name in enumerate(names):
                        fx=effects[name][min(len(effects[name])-1,index-2)]
                        image.alpha_composite(fx,(269+126*j,276))
                        draw.text((291+126*j,253),name.replace("appraise-","").replace("coin-","").replace("-"," "),
                                  font=font,fill="#dfccad",anchor="mt")
            if action=="greed":
                draw.text((260,242),"Bonus loot pop",font=font,fill="#dfccad")
                image.alpha_composite(effects["greed-pop"][index],(290,267))
            sequence.append(image.convert("RGB"))
            timing.append(850 if action=="death" and index==count-1 else 650 if action=="idle" else 70 if action=="greed" else 100)
    sequence[0].save(OUT/"merchant-preview.gif",save_all=True,append_images=sequence[1:],duration=timing,loop=0,disposal=2)


def main():
    OUT.mkdir(parents=True,exist_ok=True)
    bodies=source_bodies()
    poses=json.loads((SOURCE/"grip-poses.json").read_text(encoding="utf-8"))
    weapon,tip,lead,lower,head=load_axe()
    weapon.save(OUT/"merchant-greataxe.png")
    with_hands=weapon.copy()
    for point in (lead,lower):
        paint_hand(with_hands,point)
    with_hands.save(OUT/"merchant-greataxe-with-hands.png")
    rows={}
    clips={}
    frame_grips={d:{} for d in DIRECTIONS}
    for action,count in ACTIONS.items():
        poses_for_action={}
        for direction in DIRECTIONS:
            base="se" if direction in ("se","sw") else "ne"
            reverse=direction in ("sw","nw")
            frames=[]
            assert len(poses[base][action])==count
            for i,(body,pose) in enumerate(zip(bodies[base][action],poses[base][action])):
                if action in ("attack","appraise-weakness") and i==count-1:
                    pose=poses[base]["idle"][0]
                cuff,axe,head_layer,tag,grip=fit_gear(body,pose,weapon,lead,tip,head)
                if reverse:
                    body,cuff,axe,head_layer,tag=(im.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for im in (body,cuff,axe,head_layer,tag))
                    grip=mirror_metadata(grip)
                composed=Image.alpha_composite(Image.alpha_composite(cuff,axe),tag)
                frames.append((body,cuff,axe,head_layer,tag,composed,grip))
            poses_for_action[direction]=frames
            frame_grips[direction][action]=[frame[6] for frame in frames]
        rows[action]=poses_for_action
        for layer,suffix in ((0,"body"),(1,"cuff"),(2,"hand-axe")):
            sheet([[frame[layer] for frame in poses_for_action[d]] for d in DIRECTIONS]).save(OUT/f"merchant-{suffix}-{action}-4dir.png")
        if action=="appraise-weakness":
            sheet([[frame[4] for frame in poses_for_action[d]] for d in DIRECTIONS]).save(OUT/"merchant-appraisal-tag-4dir.png")
        clips[action]={"framesPerDirection":count,"durationMs":[0] if action=="idle" else [100]*count,
                       "playback":"hold" if action=="idle" else "loop" if action=="walk" else "once"}
    clips["attack"]["impactIndex"]=2
    clips["appraise-weakness"]["releaseIndex"]=2
    clips["death"].update(durationMs=[100]*6+[0],playback="hold-last",equipmentDropIndex=2)
    clips["coin-burst"]={**clips["attack"],"bodyAction":"attack","gearAction":"attack","weaponGlow":"merchant-axe-gold-glow-4dir.png"}
    rows["coin-burst"]={}
    glows=[]
    for direction in DIRECTIONS:
        glow_frames,coin_frames=[],[]
        for i,frame in enumerate(rows["attack"][direction]):
            glow=pulse_head(frame[3],i)
            glow_frames.append(glow)
            coined=Image.alpha_composite(frame[5],glow)
            coin_frames.append((*frame[:5],coined,frame[6]))
        glows.append(glow_frames)
        rows["coin-burst"][direction]=coin_frames
    sheet(glows).save(OUT/"merchant-axe-gold-glow-4dir.png")
    manifest={
        "id":"merchant","name":"Merchant","role":"melee","frameSize":{"width":CELL,"height":CELL},
        "rowOrder":list(DIRECTIONS),"groundAnchor":coord(GROUND),
        "bodySheetPattern":"merchant-body-{action}-4dir.png","equippedBodySheetPattern":"merchant-cuff-{action}-4dir.png",
        "equipmentSheetPattern":"merchant-hand-axe-{action}-4dir.png","appraisalTagSheet":"merchant-appraisal-tag-4dir.png",
        "clips":clips,"frames":frame_grips,
        "weapon":{"file":"merchant-greataxe.png","withHandsFile":"merchant-greataxe-with-hands.png",
                  "width":weapon.width,"height":weapon.height,"leadGrip":coord(lead),"defaultLowerGrip":coord(lower),
                  "strikeTip":coord(tip),"headDirection":"up","handles":"two-handed"},
        "attachment":{"units":"frame pixels from top left","angle":"clockwise from blade-upright",
            "layerOrder":["cuff","hand-axe","appraisal-tag or axe-gold-glow"],
            "flip":"Flip the neutral axe around its width, including its source pivots, before rotation on SW/NW.",
            "coinBurstPose":"Use attack frames and layer the matching axe head glow.",
            "appraisePose":"One hand steadies axe in frames 1 to 3 while the free hand appraises."},
        "skills":{
            "two-handed-axe-swing":{"action":"attack","cueFrame":2,"effects":["axe-slash"]},
            "appraise-weakness":{"action":"appraise-weakness","cueFrame":2,"target":"highest-hp-enemy",
                 "durationMs":5000,"effects":["appraise-release-glint","appraise-cast-pop","appraise-mark-loop"],
                 "onMarkedTargetHit":"appraise-mark-hit"},
            "coin-burst":{"action":"coin-burst","cueFrame":2,"effects":["coin-shockwave","coin-rain","coin-stun-halo"],
                          "rainDurationMs":350,"stunDurationMs":1000,"stunFreezesTargetAnimation":True},
            "greed-is-good":{"passive":True,"alwaysLit":True,"icon":"skills/greed-is-good-icon.png",
                             "onBonusLoot":"greed-pop","triggerLocations":["dungeon","emberstead-fields"]}},
        "effectsManifest":"skills/skill-effects.json",
    }
    save_json(OUT/"animation-and-equipment.json",manifest)
    preview(rows,make_effects())
    archive=OUT/"merchant-modular-kit.zip"
    with ZipFile(archive,"w",ZIP_DEFLATED) as kit:
        for file in sorted(OUT.rglob("*")):
            if file.is_file() and file!=archive:
                kit.write(file,file.relative_to(OUT).as_posix())
    with ZipFile(archive) as kit:
        assert kit.testzip() is None
    print("Merchant: four directions, two-hand equipped sheets, three 700 ms combat clips and nine effects.")


if __name__=="__main__":
    main()
