"""Bake Gunner's two new weapon sets and six weapon-specific skill effects."""
import json
import math
import random

from PIL import Image, ImageDraw

from build_gunner_assets import hand_patch
from build_samurai_weapons import ROOT, item_icon, opaque, pair, point, rgba, write_json

GUNNER = ROOT / "assets/characters/gunner"
ITEMS = ROOT / "assets/ui/items"
REPEATER = "twin-barrel-steppe-repeater"
SIEGE = "sovereign-siege-musket"
BRASSFIRE = "brassfire-carbine"


def mounted(art, muzzle, trigger_x, grip, body):
    if grip is None:
        return Image.new("RGBA", body.size)
    mx, my = pair(grip["muzzle"])
    lx, ly = pair(grip["lock"])
    tx, ty = pair(grip["trigger"])
    distance = math.hypot(mx - lx, my - ly)
    ux, uy = (mx - lx) / distance, (my - ly) / distance
    side = 1 if ux >= 0 else -1
    vx, vy = -uy * side, ux * side
    px, py = muzzle
    length = max(9, (mx - tx) * ux + (my - ty) * uy)
    forward = (px - trigger_x) / length
    norm = max(.72, min(1.06, length / 19))
    a, b, c, d = ux * forward, uy * forward, vx / norm, vy / norm
    scale = 3
    # Anchor the visible muzzle pixel to the exact existing release location.
    coeffs = (a,b,scale*(px+.5-a*(mx+.5)-b*(my+.5)),
              c,d,scale*(py+.5-c*(mx+.5)-d*(my+.5)))
    pixels = art.transform((body.width*scale,body.height*scale),Image.Transform.AFFINE,coeffs,
                           resample=Image.Resampling.NEAREST)
    return opaque(pixels.resize(body.size, Image.Resampling.BOX))


def muzzle_pixel(art):
    xmax = art.getchannel("A").getbbox()[2] - 1
    barrel = [y for y in range(art.height) if art.getpixel((xmax, y))[3]]
    return xmax, barrel[0]


def build_gear(weapon, kit, display_name):
    folder = GUNNER / "weapons" / weapon
    filename = f"{weapon}.png"
    art = rgba(folder / filename)
    high_res = art.resize((art.width * 3, art.height * 3), Image.Resampling.NEAREST)
    muzzle = muzzle_pixel(art)
    trigger_x = round(art.width * .29)
    width, height = (kit["frameSize"][axis] for axis in ("width", "height"))
    overlays = {}
    for action, clip in kit["clips"].items():
        body = rgba(GUNNER / "modular" / clip["bodySheet"])
        overlay = Image.new("RGBA", body.size)
        for row, facing in enumerate(kit["directionOrder"]):
            for index, grip in enumerate(clip["grips"][facing]):
                x, y = index * width, row * height
                cuff = body.crop((x,y,x+width,y+height))
                layer = mounted(high_res, muzzle, trigger_x, grip, cuff)
                if grip is not None:
                    tx,ty = pair(grip["trigger"])
                    mx,my = pair(grip["muzzle"])
                    if facing in ("nw","ne"):
                        # Mask the stock under the rear coat on the side opposite the muzzle.
                        edge = (0,0,tx,height) if mx > tx else (tx+1,0,width,height)
                        layer.paste((0,0,0,0), edge, cuff.getchannel("A").crop(edge))
                    elif action != "quick-reload":
                        edge = (0,0,tx,ty-2) if mx > tx else (tx+1,0,width,ty-2)
                        if edge[3] > 0:
                            layer.paste((0,0,0,0), edge, cuff.getchannel("A").crop(edge))
                    for hand in ("support","trigger") if grip.get("triggerHandVisible", True) else ("support",):
                        patch, position = hand_patch(cuff, pair(grip[hand]), 5)
                        layer.alpha_composite(patch, position)
                    if clip.get("releaseIndex") == index and not layer.getpixel((mx,my))[3]:
                        raise ValueError(f"{weapon} {action} {facing}: release muzzle is transparent")
                overlay.paste(layer,(x,y))
        sheet = f"{action}-main-4dir.png"
        overlay.save(folder / sheet)
        overlays[action] = {"framesPerDirection": clip["framesPerDirection"], "playback": clip["playback"],
                            "durationMs": clip["durationMs"], "files": {"main": sheet}}
    data = {"id": weapon, "class": "gunner", "name": display_name, "art": {"main": filename},
            "frameSize": kit["frameSize"], "rowOrder": kit["directionOrder"], "groundAnchor": kit["groundAnchor"],
            "sockets": {"main": {"gripPivot": {"x": trigger_x, "y": round(art.height * .62)},
                                 "activeOrigin": point(muzzle)}}, "overlays": overlays, "effects": {}}
    if weapon == SIEGE:
        data["effects"] = {spec[0]: write_strip(folder, weapon, spec) for spec in SIEGE_EFFECTS}
    write_json(folder / "weapon.json", data)
    item_icon({"main": art}, crossed=False).save(ITEMS / filename)


def flash(frame, size, arcane=False):
    image = Image.new("RGBA", size)
    draw = ImageDraw.Draw(image)
    x,y = 5,size[1]//2
    reach = (27,48,57,48,38,29)[frame]
    half = (8,14,13,9,5,3)[frame]
    colors = ("#27346b","#3dbeed","#f7bc53","#e8ffff") if arcane else ("#8e2b22","#ee5330","#ffb338","#fff1b5")
    if frame < 5:
        shape = ((x,y),(x+10,y-half//2),(x+reach//2,y-half),(x+reach-4,y-half-2),
                 (x+reach-12,y-3),(x+reach,y),(x+reach-17,y+4),(x+reach-8,y+half-2),
                 (x+reach//2,y+half),(x+9,y+4))
        draw.polygon(shape,fill=colors[0],outline=colors[1])
        draw.polygon(((x,y),(x+13,y-4),(x+reach-5,y-2),(x+reach//2,y+6)),fill=colors[2])
        draw.line(((x,y),(x+16,y-2),(x+reach-13,y-1)),fill=colors[3],width=2)
    for j in range(7):
        px=x+19+j*7
        py=y+(j%4-2)*(frame+2)
        draw.line((px,py,px+2,py),fill=colors[1 if frame>3 else 2])
    return image


def incendiary(frame,size):
    image=Image.new("RGBA",size)
    draw=ImageDraw.Draw(image)
    rng=random.Random(922)
    for n in range(27):
        speed=rng.uniform(.46,1)
        spread=rng.uniform(-.38,.38)
        life=rng.randrange(3,8)
        if frame>life:
            continue
        reach=(16+frame*16)*speed
        x,y=5+round(reach),33+round(spread*reach)
        color=("#fbe6a4","#ffa948","#e45a31")[(n+frame)//4%3]
        draw.line((max(6,x-5-frame//2),y-round(spread*5),x,y),fill=color,width=2 if n%5==0 else 1)
        if frame<5 and n%4==0:
            draw.point((x,y-2),fill="#fff5cc")
    return image


def ember_smoke(frame,size):
    image=Image.new("RGBA",size)
    draw=ImageDraw.Draw(image)
    rng=random.Random(56)
    for n in range(12):
        dx=rng.uniform(.2,1)
        dy=rng.uniform(-1,.6)
        life=rng.randrange(4,9)
        if frame>life:
            continue
        x,y=5+round(dx*(8+frame*7)),32+round(dy*(5+frame*3))-frame
        r=4+min(frame,4)-max(0,frame-5)
        draw.polygon(((x-r,y+1),(x-r+1,y-r//2),(x-1,y-r),(x+r-2,y-r//2),(x+r,y+1),(x+1,y+r)),
                     fill=(35,28,38,max(88,230-frame*18)),outline=(94,50,43,max(80,250-frame*20)))
        if n%2==0:
            draw.line((x-2,y+1,x+1,y), fill="#ef853d" if frame<5 else "#9f4830")
            if frame<5:
                draw.point((x+3,y-3),fill="#ffc36b")
    return image


def rail_tracer(frame,size):
    image=Image.new("RGBA",size)
    draw=ImageDraw.Draw(image)
    y=11
    draw.polygon(((2,y+1),(18,y-2),(43,y-3),(56,y),(48,y+4),(20,y+2)),
                 fill="#213769",outline="#44bedc")
    draw.line((8+frame*3,y+1,53,y),fill="#78eeff",width=3)
    draw.line((24-frame,y-1,55,y),fill="#ffdc77",width=1)
    draw.line((42,y,55,y),fill="#f6ffff")
    draw.point((36-frame*3,y-4),fill="#ffbb56")
    return image


def shatter(frame,size):
    image=Image.new("RGBA",size)
    draw=ImageDraw.Draw(image)
    cx,cy=64,46
    radius=(11,20,29,38,46,52,56,61)[frame]
    if frame<6:
        draw.ellipse((cx-radius,cy-radius*.53,cx+radius,cy+radius*.53),outline="#2a659e",width=3)
        draw.ellipse((cx-radius+1,cy-radius*.53+1,cx+radius-1,cy+radius*.53-1),
                     outline="#86eef7" if frame<4 else "#468eb8")
    if frame<3:
        draw.polygon(((cx-19,cy),(cx-3,cy-3),(cx,cy-22),(cx+3,cy-4),(cx+19,cy),
                      (cx+3,cy+4),(cx,cy+16),(cx-3,cy+3)),fill="#fff7b8",outline="#61dafe")
    rng=random.Random(173)
    for n in range(17):
        angle=rng.uniform(0,math.tau)
        life=rng.randrange(4,8)
        if frame>life:
            continue
        dx,dy=math.cos(angle),math.sin(angle)
        x,y=round(cx+dx*radius*.85),round(cy+dy*radius*.65)
        if frame<6:
            draw.polygon(((x-2,y+2),(x+round(dx*7),y+round(dy*6)),(x+3,y),(x+1,y+4)),
                         fill="#b4d4eb" if n%2 else "#e9ab58",outline="#367baf")
        draw.point((x,y),fill="#a8fbff" if n%2 else "#ffd685")
    return image


BRASS_EFFECTS = (
    ("muzzle-flash",lambda f,s:flash(f,s), (70,42),(5,21),(26,28,30,32,35,40),"once"),
    ("buckshot-cone",incendiary,(148,70),(5,33),(30,34,38,44,50,55,65,75),"once"),
    ("gunsmoke",ember_smoke,(90,66),(5,32),(35,40,45,50,55,65,75,80,85),"once"),
)
SIEGE_EFFECTS = (
    ("ap-flash",lambda f,s:flash(f,s,True),(70,42),(5,21),(25,28,30,34,39,44),"once"),
    ("ap-bullet",rail_tracer,(58,22),(53,11),(42,42,42,42),"loop"),
    ("ap-impact",shatter,(128,94),(64,46),(30,35,40,45,50,55,60,68),"once"),
)


def write_strip(folder, weapon, spec):
    key, draw, size, origin, times, playback = spec
    width,height=size
    name=f"{weapon}-{key}"
    strip=Image.new("RGBA",(width*len(times),height))
    for frame in range(len(times)):
        strip.paste(draw(frame,size),(width*frame,0))
    strip.save(folder/f"{name}.png")
    write_json(folder/f"{name}.json",{
        "frameSize":{"width":width,"height":height},"columns":len(times),"playback":playback,"facing":"right",
        "rows":[{"origin":point(origin),"frames":[
            {"x":width*i,"y":0,"w":width,"h":height,"durationMs":ms} for i,ms in enumerate(times)]}],
    })
    return {"file":f"{name}.png","metadata":f"{name}.json","playback":playback}


def update_brassfire():
    folder=GUNNER/"weapons"/BRASSFIRE
    path=folder/"weapon.json"
    manifest=json.loads(path.read_bytes())
    effects=manifest["effects"]
    if "standard-muzzle" not in effects:
        original=effects["muzzle-flash"]
        normal=f"{BRASSFIRE}-standard-muzzle"
        (folder/f"{normal}.png").write_bytes((folder/original["file"]).read_bytes())
        (folder/f"{normal}.json").write_bytes((folder/original["metadata"]).read_bytes())
        effects["standard-muzzle"]={"file":f"{normal}.png","metadata":f"{normal}.json","playback":"once"}
    effects.update({spec[0]:write_strip(folder,BRASSFIRE,spec) for spec in BRASS_EFFECTS})
    write_json(path,manifest)


if __name__ == "__main__":
    kit=json.loads((GUNNER/"modular/animation-and-equipment.json").read_bytes())
    items=json.loads((ROOT/"src/sim/equipment.config.json").read_bytes())
    for identity in (REPEATER,SIEGE):
        build_gear(identity,kit,items[identity]["name"])
    update_brassfire()
