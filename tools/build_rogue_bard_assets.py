"""Build the Rogue and Bard modular 48px character kits."""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageChops, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
CELL = 48
DIRECTIONS = ("se", "sw", "nw", "ne")


def canvas(width=CELL, height=CELL):
    return Image.new("RGBA", (width, height))


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def coordinate(point):
    return {"x": point[0], "y": point[1]}


def draw_grip(draw, x, y):
    draw.point((x-1,y+1),fill="#563640")
    draw.line((x-1,y,x+1,y),fill="#ad765e")
    draw.line((x,y,x+1,y),fill="#e3b899")
    draw.point((x,y-1),fill="#f2c39e")


def sample_gear(raw, size, hold, tip):
    """Export the painted source as a small, opaque-edged game sprite."""
    alpha = raw.getchannel("A").point(lambda a: 255 if a>=168 else 0)
    left,top,right,bottom=alpha.getbbox()
    raw.putalpha(alpha)
    sprite=raw.crop((left,top,right,bottom)).resize(size,Image.Resampling.BOX)
    sprite.putalpha(sprite.getchannel("A").point(lambda a:255 if a>=90 else 0))
    # Preserve dark outlines while recovering small steel and brass highlights lost at 48px scale.
    for y in range(sprite.height):
        for x in range(sprite.width):
            r,g,b,a=sprite.getpixel((x,y))
            light=max(r,g,b)
            if a and light>40:
                factor=1+min(.46,(light-40)/115)
                sprite.putpixel((x,y),tuple(min(255,round(v*factor)) for v in (r,g,b))+(a,))
    out=canvas(size[0]+4,size[1]+4)
    out.alpha_composite(sprite,(2,2))
    def project(point):
        return (2+round((point[0]-left)*(size[0]-1)/(right-left-1)),
                2+round((point[1]-top)*(size[1]-1)/(bottom-top-1)))
    pivot=project(hold)
    origin=project(tip)
    assert out.getpixel(pivot)[3]
    draw_grip(ImageDraw.Draw(out),*pivot)
    return out,pivot,origin


def load_gear(kind):
    folder=ROOT/"assets"/"characters"/kind/"source"
    if kind=="bard":
        raw=Image.open(folder/"lute.png").convert("RGBA")
        return {"main":sample_gear(raw,(10,21),(425,746),(420,1127))}
    source=Image.open(folder/"daggers.png").convert("RGBA")
    split=source.width//2
    return {
        "main":sample_gear(source.crop((0,0,split,source.height)),(8,16),(470,708),(457,171)),
        "offhand":sample_gear(source.crop((split,0,source.width,source.height)),(7,14),
                              (1065-split,707),(1065-split,278)),
    }

def clip(ms, cue=None):
    playback = "loop" if len(ms)==4 else "hold" if len(ms)==1 else "hold-last" if not ms[-1] else "once"
    return {"framesPerDirection":len(ms), "durationMs":ms, "playback":playback, **(cue or {})}


COMBAT = {
    "rogue":{"role":"melee","primaryAttributes":["agi","luk"],"attackRangeTiles":1.25,"moveSpeedTilesPerSecond":1.9,"recoveryMs":320,
        "baseCritChancePct":16,"skills":{
            "dagger-slash":{"clip":"attack","effect":"slash","hit":"melee-contact"},
            "backstab":{"clip":"backstab","effect":"backstab","target":"lowest-hp-enemy-in-reach","blinkBehindTarget":True,"fallbackToCurrentIfBlocked":True,"damageMultiplier":1.5,"critDamageBonusPct":25},
            "twin-strike":{"clip":"twin-strike","effect":"twin-strike","hitMultipliers":[0.75,0.75]},
            "evasion":{"passive":True,"effect":"evasion","trigger":"after-own-crit","durationMs":2000,"damageReductionPct":20}}},
    "bard":{"role":"mage","primaryAttributes":["int","dex"],"attackRangeTiles":3.0,"recoveryMs":600,"skills":{
        "sound-wave":{"clip":"attack","projectile":"sound-wave","hit":"projectile-contact","baseDamage":2,"matkCoefficient":0.5},
        "battle-song":{"clip":"battle-song","effect":"battle-song","target":"living-party","durationMs":5000,"attackSpeedPct":20,"castSpeedPct":20},
        "discord":{"clip":"discord","projectile":"discord","effect":"discord-debuff","target":"enemy-on-contact",
                   "durationMs":4000,"outgoingDamageReductionPct":15,"baseDamage":2,"matkCoefficient":0.55},
        "inspiring-aura":{"passive":True,"effect":"inspiring-aura","trigger":"wave-start","target":"living-party","shieldHp":4}}},
}


def pose_grip(wrist, mirrored):
    if wrist is None:
        return {"x":24,"y":38,"angleDegrees":0,"flipX":False,"visible":False,"behindBody":False}
    x,y,angle,flip,*behind=wrist
    return {"x":CELL-1-x if mirrored else x,"y":y,"angleDegrees":-angle if mirrored else angle,
            "flipX":flip!=mirrored,"visible":True,"behindBody":bool(behind and behind[0])}


def forward_dagger_grip(action, frame_index, base, slot, wrist):
    """Point downward-hanging ready/idle/walk dagger grips forward-upward."""
    if wrist is None or action == "death":
        return wrist
    x, y, angle, flip, *behind = wrist
    if abs(angle) <= 95:
        return wrist
    # Keep backstab's off-hand guard tuck at impact frame 2.
    if action == "backstab" and slot == "offhand" and frame_index == 2:
        return wrist
    # Point blade forward-upward (~35..60 deg) instead of hanging downward (>100 deg).
    if base == "se":
        new_angle = 55 if slot == "main" else 42
    else:
        new_angle = 45 if slot == "main" else -42
    return [x, y, new_angle, flip, *behind]


def transformed_point(point, pivot, grip):
    dx,dy=point[0]-pivot[0],point[1]-pivot[1]
    if grip["flipX"]:
        dx=-dx
    angle=math.radians(grip["angleDegrees"])
    return (grip["x"]+round(dx*math.cos(angle)-dy*math.sin(angle)),
            grip["y"]+round(dx*math.sin(angle)+dy*math.cos(angle)))


def erase_palm(cuff, x, y):
    for py in range(y-2,y+3):
        for px in range(x-2,x+3):
            red,green,blue,alpha=cuff.getpixel((px,py))
            if alpha and red>green+12 and green>blue+6 and red>94:
                cuff.putpixel((px,py),(0,0,0,0))


def equipment_frame(gear, grip, cuff, strum=None):
    if not grip["visible"]:
        return canvas()
    weapon,pivot,origin=gear
    pid_x,pid_y=pivot
    if grip["flipX"]:
        weapon=weapon.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        pid_x=weapon.width-1-pid_x
    padded=canvas(80,80)
    padded.alpha_composite(weapon,(40-pid_x,40-pid_y))
    rotated=padded.rotate(-grip["angleDegrees"],Image.Resampling.NEAREST,center=(40.5,40.5))
    output=canvas()
    offset_x,offset_y=grip["x"]-40,grip["y"]-40
    left,top,right,bottom=rotated.getbbox()
    assert left+offset_x>=0 and top+offset_y>=0 and right+offset_x<=CELL and bottom+offset_y<=CELL,grip
    output.alpha_composite(rotated,(offset_x,offset_y))
    if strum is not None:
        # Place the picking hand on the strings as the neck hand tilts the instrument.
        point=(origin[0],origin[1]+strum)
        draw_grip(ImageDraw.Draw(output),*transformed_point(point,pivot,grip))
    if grip["behindBody"]:
        visible=ImageChops.multiply(output.getchannel("A"),ImageChops.invert(cuff.getchannel("A")))
        output.putalpha(visible)
    return output


def read_source_grid(path, rows, columns=5):
    source = Image.open(path).convert("RGBA")
    return [
        [
            source.crop((col*source.width//columns, row*source.height//rows,
                         (col+1)*source.width//columns, (row+1)*source.height//rows))
            for col in range(columns)
        ]
        for row in range(rows)
    ]


def prepare_pose(raw, scale, death=False):
    opaque = raw.getchannel("A").point(lambda a: 255 if a >= 170 else 0)
    bounds = opaque.getbbox()
    if not bounds:
        raise ValueError("An art source cell has no sprite.")
    raw.putalpha(opaque)
    cropped = raw.crop(bounds)
    width = round(cropped.width*scale)
    height = round(cropped.height*scale)
    if width > 44 or height > 42:
        ratio = min(44/width,42/height)
        width,height = round(width*ratio),round(height*ratio)
    sprite = cropped.resize((width,height),Image.Resampling.NEAREST)
    center = width/2
    if not death and height > 16:
        body = sprite.getchannel("A").crop((0,round(height*.65),width,round(height*.90))).getbbox()
        if body:
            center = (body[0]+body[2])/2
    x = max(1,min(CELL-1-width,round(24-center)))
    frame = canvas()
    frame.alpha_composite(sprite,(x,45-height))
    return frame


def standing_scale(rows):
    heights=[]
    for row in rows:
        for sprite in row:
            bounds=sprite.getchannel("A").point(lambda a:255 if a>=170 else 0).getbbox()
            if bounds:
                heights.append(bounds[3]-bounds[1])
    heights.sort()
    return 34/heights[len(heights)//2]


def rogue_attacks(src):
    attacks={}
    for action,file,columns in (("backstab","backstab.png",5),("twin-strike","twin-strike.png",7)):
        rows=read_source_grid(src/file,2,columns)
        scale=standing_scale(rows)
        attacks[action]=[[prepare_pose(raw,scale) for raw in row] for row in rows]
    # Use twin-strike's quick standing main-hand jab [0, 1, 2, 3, 6] for basic attack.
    attacks["attack"]=[[row[i].copy() for i in (0,1,2,3,6)] for row in attacks["twin-strike"]]
    return attacks


def source_frames(kind):
    src = ROOT/"assets"/"characters"/kind/"source"
    walk_rows = read_source_grid(src/"locomotion.png",2)
    combat_rows = read_source_grid(src/"combat.png",4)
    walk_scale=standing_scale(walk_rows)
    combat_scale=standing_scale(combat_rows[:2])
    attacks=rogue_attacks(src) if kind=="rogue" else {}
    if attacks:
        placement_path=src/"attack-placement.json"
        placement=json.loads(placement_path.read_text(encoding="utf-8")) if placement_path.exists() else {}
    clips = action_setup(kind)
    packed={}
    for row,direction in enumerate(("se","ne")):
        walk = [prepare_pose(frame,walk_scale) for frame in walk_rows[row]]
        attack = [prepare_pose(frame,combat_scale) for frame in combat_rows[row]]
        death = [prepare_pose(frame,combat_scale,True) for frame in combat_rows[row+2]]
        packed[direction]={"idle":walk[:1],"walk":walk[1:],"attack":attack,"death":death}
        if kind=="rogue":
            for action,frames in attacks.items():
                source_action="twin-strike" if action=="attack" else action
                raw_shifts=placement.get(direction,{}).get(source_action,[0]*(7 if source_action=="twin-strike" else len(frames[row])))
                shifts=[raw_shifts[i] for i in (0,1,2,3,6)] if action=="attack" else raw_shifts
                placed=[]
                for i,frame in enumerate(frames[row]):
                    shift=shifts[i]
                    if shift:
                        left,_,right,_=frame.getbbox()
                        assert left+shift>=0 and right+shift<=CELL,(action,direction,i,shift)
                        shifted=canvas()
                        shifted.alpha_composite(frame,(shift,0))
                        frame=shifted
                    placed.append(frame)
                packed[direction][action]=placed
        else:
            packed[direction]["battle-song"]=[attack[i].copy() for i in (0,1,2,3,2,4)]
            packed[direction]["discord"]=[attack[i].copy() for i in (0,1,2,3,4)]
    return packed,clips


def action_setup(kind):
    clips = {"idle":clip([0]),"walk":clip([90,85,90,85]),"death":clip([75,105,105,125,0])}
    if kind=="rogue":
        clips.update({
            "attack":clip([55,60,45,55,65],{"impactIndex":2}),
            "backstab":clip([75,85,55,75,65],{"impactIndex":2}),
            "twin-strike":clip([50,50,65,75,65,55,70],{"impactIndex":2,"impactIndices":[2,4]}),
        })
    else:
        clips.update({
            "attack":clip([100,110,65,100,75],{"releaseIndex":2}),
            "battle-song":clip([90,105,100,90,100,85],{"releaseIndex":2}),
            "discord":clip([85,95,80,85,75],{"releaseIndex":2}),
        })
    return clips


def frames_for(kind):
    art,clips=source_frames(kind)
    gear=load_gear(kind)
    folder=ROOT/"assets"/"characters"/kind/"source"
    sockets=json.loads((folder/"wrist-poses.json").read_text(encoding="utf-8"))
    extra=json.loads((folder/("offhand-poses.json" if kind=="rogue" else "strum-poses.json")).read_text(encoding="utf-8"))
    rows={}
    for direction in DIRECTIONS:
        base="se" if direction in ("se","sw") else "ne"
        mirrored=direction in ("nw","sw")
        row={}
        for action in clips:
            frames=[]
            for i,source in enumerate(art[base][action]):
                body=source.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if mirrored else source.copy()
                cuff=body.copy()
                wrist_list=sockets[base]["twin-strike"] if (kind=="rogue" and action=="attack") else sockets[base][action]
                wrist=wrist_list[(0,1,2,3,6)[i]] if (kind=="rogue" and action=="attack") else wrist_list[i]
                if kind=="rogue":
                    wrist=forward_dagger_grip(action,i,base,"main",wrist)
                main=pose_grip(wrist,mirrored)
                aux_list=extra[base]["twin-strike"] if (kind=="rogue" and action=="attack") else extra[base][action]
                auxiliary=aux_list[(0,1,2,3,6)[i]] if (kind=="rogue" and action=="attack") else aux_list[i]
                if kind=="rogue":
                    auxiliary=forward_dagger_grip(action,i,base,"offhand",auxiliary)
                off=pose_grip(auxiliary if kind=="rogue" else None,mirrored)
                if kind=="bard":
                    main["behindBody"]=base=="ne"
                for grip in (main,off):
                    if grip["visible"] and not grip["behindBody"]:
                        erase_palm(cuff,grip["x"],grip["y"])
                strum=None
                if kind=="bard" and main["visible"] and auxiliary:
                    x,y=auxiliary
                    erase_palm(cuff,CELL-1-x if mirrored else x,y)
                    strum=(0,-1,0,1,0,-1,0)[i]
                main_layer=equipment_frame(gear["main"],main,cuff,strum)
                off_layer=equipment_frame(gear["offhand"],off,cuff) if kind=="rogue" else canvas()
                assert not main["visible"] or main_layer.getbbox(),(direction,action,i,"main")
                assert not off["visible"] or off_layer.getbbox(),(direction,action,i,"offhand")
                combined=Image.alpha_composite(off_layer,main_layer)
                equipped=Image.alpha_composite(cuff,combined)
                if kind=="bard" and main["visible"]:
                    _,pivot,origin=gear["main"]
                    main["spellOrigin"]=coordinate(transformed_point(origin,pivot,main))
                if kind=="rogue":
                    for slot,grip in (("main",main),("offhand",off)):
                        if grip["visible"]:
                            _,pivot,origin=gear[slot]
                            grip["bladeTip"]=coordinate(transformed_point(origin,pivot,grip))
                frames.append((body,cuff,main,equipped,combined,off,main_layer,off_layer))
            row[action]=list(zip(*frames))
        rows[direction]=row
    return rows,clips,gear

def slash(d, cell, frame, colors, reverse=False):
    cx,cy=cell[0]//2,cell[1]//2
    angle0=math.radians(22 if not reverse else 158)-.45*frame
    angle1=angle0+1.27
    outer,inner=[],[]
    for step in range(13):
        t=step/12
        angle=angle0+(angle1-angle0)*t
        radius=21+frame
        thickness=max(0,4*math.sin(math.pi*t))
        outer.append((round(cx+radius*math.cos(angle)),round(cy+radius*.68*math.sin(angle))))
        inner.append((round(cx+(radius-thickness)*math.cos(angle)),round(cy+(radius-thickness)*.68*math.sin(angle))))
    d.polygon(outer+inner[::-1],fill=colors[0])
    d.line(outer[2:-2],fill=colors[1])


def spark(d,x,y,color):
    d.line((x-2,y,x+2,y),fill=color)
    d.line((x,y-2,x,y+2),fill=color)


def effect(kind, name, phase, size, count):
    image=canvas(*size)
    d=ImageDraw.Draw(image)
    cx,cy=size[0]//2,size[1]//2
    fade=round(255*(1-.7*phase/max(1,count-1)))
    rose=(220,110,133,fade)
    frost=(237,223,236,fade)
    blue=(107,213,210,fade)
    gold=(251,206,121,fade)
    if name in ("slash","backstab","twin-strike"):
        tail=cx-12+phase*4 if name=="slash" else cx-16+phase*4
        tip=cx+16 if name=="slash" else cx+20
        d.polygon([(tail,cy),(tip,cy),(cx+9,cy+2),(tail+5,cy+2)],fill=rose)
        d.line((tail+4,cy,tip-1,cy),fill=frost)
        if phase<(1 if name=="slash" else 2):
            spark(d,tip-1,cy,frost)
    elif name in ("sound-wave","discord"):
        width=6+(phase%3)
        colors=(blue,gold) if name=="sound-wave" else ((190,111,212,fade),frost)
        d.arc((cx-width,cy-7,cx+10,cy+7),275,85,fill=colors[0],width=2)
        d.arc((cx-width-6,cy-4,cx+2,cy+4),275,85,fill=colors[0])
        d.line((cx-6,cy,cx+5,cy),fill=colors[1])
        d.point((cx-12,cy-3+phase%3),fill=colors[1])
    else:
        colors=(blue,gold) if kind=="bard" else ((187,127,194,fade),frost)
        if name=="discord-debuff":
            colors=((178,112,208,fade),frost)
        rx=round(size[0]*(.30+.14*phase/max(1,count-1)))
        ry=round(rx/2)
        d.ellipse((cx-rx,cy-ry,cx+rx,cy+ry),outline=colors[0])
        d.arc((cx-rx+3,cy-ry+2,cx+rx-3,cy+ry-2),25,153,fill=colors[1])
        for spoke in range(4):
            theta=phase*.42+spoke*math.pi/2
            x=cx+round(rx*math.cos(theta))
            y=cy+round(ry*math.sin(theta))
            spark(d,x,y,colors[1])
        if name=="inspiring-aura":
            d.polygon([(cx-4,cy-4),(cx+4,cy-4),(cx+3,cy),(cx,cy+4),(cx-3,cy)],outline=gold)
        if name=="battle-song":
            d.line((cx+2,cy-9,cx+2,cy-2),fill=gold)
            d.line((cx+1,cy-9,cx+5,cy-7),fill=gold)
            d.rectangle((cx-1,cy-3,cx+2,cy-1),fill=gold)
    return image


FX = {
    "rogue":{"slash":(56,36,4,44,"melee-overlay"),"backstab":(60,32,5,40,"melee-overlay"),
             "twin-strike":(56,36,6,43,"melee-overlay"),"evasion":(42,26,5,80,"self-overlay")},
    "bard":{"sound-wave":(30,20,4,60,"projectile"),"discord":(30,20,4,60,"projectile"),
            "battle-song":(80,46,6,75,"target-overlay"),"discord-debuff":(44,26,5,70,"target-overlay"),
            "inspiring-aura":(42,26,5,85,"target-overlay")},
}


def make_effects(kind, root):
    folder=root/"skills"
    folder.mkdir(parents=True,exist_ok=True)
    records, data={},{}
    for name,(width,height,count,duration,space) in FX[kind].items():
        sheet=canvas(width*count,height)
        cells=[]
        for i in range(count):
            cell=effect(kind,name,i,(width,height),count)
            sheet.paste(cell,(i*width,0))
            cells.append(cell)
        filename=f"{kind}-{name}.png"
        sheet.save(folder/filename)
        records[name]={"file":filename,"frameWidth":width,"frameHeight":height,"frameCount":count,
                       "frameMs":duration,"origin":coordinate((width//2,height//2)),
                       "space":space,"playback":"loop" if space=="projectile" else "once"}
        if space=="projectile":
            records[name]["facing"]="right"
        data[name]=cells
    write_json(folder/"skill-effects.json",{"id":kind,"effects":records})
    return data


def make_preview(kind, rows, clips, gear, effects, path):
    font=ImageFont.truetype("C:/Windows/Fonts/consola.ttf",13)
    title=ImageFont.truetype("C:/Windows/Fonts/consolab.ttf",16)
    actions=("idle","walk","attack","backstab","twin-strike","death") if kind=="rogue" else ("idle","walk","attack","battle-song","discord","death")
    icons=("slash","backstab","twin-strike","evasion") if kind=="rogue" else ("sound-wave","battle-song","discord","discord-debuff","inspiring-aura")

    def page(action,index):
        image=Image.new("RGBA",(600,346),"#252934")
        d=ImageDraw.Draw(image)
        d.text((16,12),kind.title(),font=title,fill="#ebd5af")
        display_action={"attack":"Dagger Slash" if kind=="rogue" else "Sound Wave"}.get(action,action.replace("-"," ").title())
        d.text((580,15),display_action,font=font,fill="#e2cdaa",anchor="rt")
        for i,direction in enumerate(DIRECTIONS):
            x=17+146*i
            d.rounded_rectangle((x,44,x+129,174),radius=5,fill="#353c49")
            if kind=="rogue" and action in ("attack","backstab","twin-strike"):
                target_x=44 if direction in ("se","ne") else 3
                target_y=33 if direction in ("se","sw") else 20
                px,py=x+16+2*target_x,62+2*target_y
                d.line((px,py+9,px,153),fill="#495362",width=2)
                d.rounded_rectangle((px-5,py-13,px+5,py+13),radius=3,fill="#434954",outline="#73818d")
            source=rows[direction][action][3][index]
            image.alpha_composite(source.resize((96,96),Image.Resampling.NEAREST),(x+16,62))
            if kind=="rogue" and action in ("attack","backstab","twin-strike"):
                clip_data=clips[action]
                impacts=clip_data.get("impactIndices",[clip_data["impactIndex"]])
                if index in impacts:
                    slots=clip_data.get("impactSlots",[clip_data.get("impactSlot","main")])
                    grip_index=2 if slots[impacts.index(index)]=="main" else 5
                    tip=rows[direction][action][grip_index][index]["bladeTip"]
                    spark(d,x+16+tip["x"]*2,62+tip["y"]*2,"#f5d197")
            d.text((x+57,180),direction.upper(),font=font,fill="#bfb8c7",anchor="mt")
        d.line((16,205,581,205),fill="#555464")
        d.text((16,213),"Weaponless",font=font,fill="#d7c9c2")
        d.text((128,213),"Hand + gear",font=font,fill="#d7c9c2")
        d.text((244,213),"Separate effects",font=font,fill="#d7c9c2")
        image.alpha_composite(rows["se"][action][0][index].resize((96,96),Image.Resampling.NEAREST),(16,224))
        for slot,(weapon,_,_) in enumerate(gear.values()):
            image.alpha_composite(weapon.resize((weapon.width*3,weapon.height*3),Image.Resampling.NEAREST),(130+slot*48,237))
        for j,name in enumerate(icons):
            frames=effects[name]
            active=frames[index%len(frames)]
            active.thumbnail((64,58),Image.Resampling.NEAREST)
            image.alpha_composite(active,(239+j*68+(64-active.width)//2,252-active.height//2))
            for line,word in enumerate(name.split("-")):
                d.text((271+j*68,285+line*13),word,font=font,fill="#bbb5c6",anchor="mt")
        return image.convert("RGB")

    sequence,times=[],[]
    for action in actions:
        duration=clips[action]["durationMs"]
        for i,time in enumerate(duration):
            sequence.append(page(action,i))
            times.append(time or 760)
    sequence[0].save(path,save_all=True,append_images=sequence[1:],duration=times,loop=0,disposal=2)


def save_kit(kind):
    folder=ROOT/"assets"/"characters"/kind/"modular"
    folder.mkdir(parents=True,exist_ok=True)
    rows, clips, gear=frames_for(kind)
    manifest={"id":kind,"name":kind.title(),"role":COMBAT[kind]["role"],"frameSize":{"width":48,"height":48},
              "groundAnchor":{"x":24,"y":45},"rowOrder":list(DIRECTIONS),
              "bodySheetPattern":f"{kind}-body-{{action}}-4dir.png",
              "equippedBodySheetPattern":f"{kind}-cuff-{{action}}-4dir.png",
              "weaponOverlaySheetPattern":f"{kind}-hand-gear-{{action}}-4dir.png",
              "coordinates":"Frame-local pixels. Rotate clockwise from the neutral PNG after mirroring gear and pivot when flipX is true. The prealigned gear overlays include the Bard's moving strum hand.",
              "clips":clips,"frames":{},"combat":COMBAT[kind],"effects":"skills/skill-effects.json"}
    descriptions={}
    for slot,(image,pivot,origin) in gear.items():
        suffix="lute" if kind=="bard" else "dagger" if slot=="main" else "off-dagger"
        filename=f"{kind}-{suffix}-with-grip.png"
        image.save(folder/filename)
        descriptions[slot]={"file":filename,"width":image.width,"height":image.height,"cuffPivot":coordinate(pivot),
                            "includesGrippingHand":True,"headDirection":"up",
                            "strikeTip" if kind=="rogue" else "spellOrigin":coordinate(origin)}
    manifest["weapon"]=descriptions["main"]
    if kind=="rogue":
        manifest["weapons"]=descriptions
        manifest["offhandFrames"]={}
        manifest["weaponOverlaySlots"]={"main":"rogue-hand-main-dagger-{action}-4dir.png",
                                        "offhand":"rogue-hand-off-dagger-{action}-4dir.png"}
        clips["attack"]["impactSlot"]="main"
        clips["twin-strike"]["impactSlots"]=["main","offhand"]
        clips["backstab"]["impactSlot"]="main"
    layers=[(0,"body"),(1,"cuff"),(4,"hand-gear")]
    if kind=="rogue":
        layers.extend([(6,"hand-main-dagger"),(7,"hand-off-dagger")])
    for action,definition in clips.items():
        for layer,sheet_type in layers:
            width=definition["framesPerDirection"]*CELL
            sheet=canvas(width,CELL*len(DIRECTIONS))
            for row,direction in enumerate(DIRECTIONS):
                suffix_frames=rows[direction][action][layer]
                for i,frame in enumerate(suffix_frames):
                    if layer in (0,1) or (layer!=7 and rows[direction][action][2][i]["visible"]):
                        assert frame.getbbox()
                    sheet.paste(frame,(i*CELL,row*CELL))
            sheet.save(folder/f"{kind}-{sheet_type}-{action}-4dir.png")
    for direction in DIRECTIONS:
        manifest["frames"][direction]={action:rows[direction][action][2] for action in clips}
        if kind=="rogue":
            manifest["offhandFrames"][direction]={action:rows[direction][action][5] for action in clips}
    write_json(folder/"animation-and-equipment.json",manifest)
    effects=make_effects(kind,folder)
    preview=folder/f"{kind}-preview.gif"
    make_preview(kind,rows,clips,gear,effects,preview)
    kit=folder/f"{kind}-modular-kit.zip"
    with ZipFile(kit,"w",ZIP_DEFLATED) as bundle:
        for file in sorted(folder.rglob("*")):
            if file.is_file() and file.suffix!=".zip":
                bundle.write(file,file.relative_to(folder).as_posix())
    with ZipFile(kit) as bundle:
        assert bundle.testzip() is None
    print(f"{kind}: {len(clips)} action grids, {len(effects)} separate effects, four directions")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("character",nargs="?",choices=("rogue","bard"))
    args=parser.parse_args()
    for character in (args.character,) if args.character else ("rogue","bard"):
        save_kit(character)
