"""Author palette and motif variants of the game's established weapon FX atlases."""
from copy import deepcopy
import math
import random

from PIL import Image, ImageDraw, ImageOps

from build_equipment_batch import CHARACTERS, read, rgba, write_json

STYLES = {
    "ember": ("#260e1f","#bf3a21","#ffb036","#fff4bd"),
    "gold": ("#281a29","#ab591d","#ffcb57","#fff7c7"),
    "astral": ("#26123b","#784bcc","#e9ae64","#fff2dc"),
    "holy": ("#322448","#c18d4b","#ffe0a0","#fffbea"),
    "bone": ("#271739","#875ea5","#d3addf","#fff5dd"),
    "prism": ("#192f49","#33aab6","#eed37c","#f7ffe2"),
    "venom": ("#132c23","#25885b","#93ec59","#efffb9"),
    "shadow": ("#1b0c2b","#643084","#fb4263","#ffe0c7"),
    "eclipse": ("#171335","#5d41a2","#e2a365","#fff2be"),
}
# Destination key, source sheet, visual treatment, and motif.
FX = {
 "lantern-warden": {
  "emberglass-blade":[("sweeping-cut","lantern-warden-fx-sweeping-cut-4dir","ember","ember")],
  "sovereigns-beacon-blade":[("tempered-strike","lantern-warden-fx-tempered-strike-4dir","gold","pillar")],
 },
 "wizard": {
  "cinderheart-rod":[("firebolt","wizard-firebolt","ember","ember"),("firebolt-impact","wizard-firebolt-impact","ember","cinder-ring")],
  "astral-sovereign-scepter":[("storm-circle","wizard-storm-circle","astral","runes"),("storm-hail","wizard-storm-hail","astral","crystal"),
                             ("storm-impact","wizard-storm-impact","astral","star-ring")],
 },
 "priest": {
  "sunpetal-scepter":[("mend-mote","priest-mend-mote","gold","blossom"),("mend-heal","priest-mend-heal","gold","sunbeam")],
  "seraphic-dawn-staff":[("radiant-bolt","priest-radiant-bolt","holy","wing"),("radiant-cross","priest-radiant-cross","holy","cross"),
                         ("radiant-impact","priest-radiant-impact","holy","feather")],
 },
 "bard": {
  "hollowbone-lute":[("discord","bard-discord","bone","sonic"),("discord-debuff","bard-discord-debuff","bone","skull-note")],
  "resonant-sovereign-lyre":[("battle-song","bard-battle-song","prism","music-ribbon")],
 },
 "merchant": {
  "gilded-ledger-cleaver":[("coin-shockwave","merchant-coin-shockwave","gold","coin-ring"),("coin-rain","merchant-coin-rain","gold","coin"),
                           ("coin-stun-halo","merchant-coin-stun-halo","gold","halo")],
  "bullion-war-greataxe":[("greataxe-cleave","greataxe-cleave","gold","bullion")],
 },
 "rogue": {
  "venomfang-twin-daggers":[("twin-strike","rogue-twin-strike","venom","venom-x")],
  "nightshade-assassin-blades":[("backstab","rogue-backstab","shadow","shadow-x")],
 },
 "ninja": {
  "crimson-crescent-star":[("fan-release","ninja-shuriken-fan-release","shadow","crescent"),
                          ("shuriken-projectile","ninja-shuriken-projectile","shadow","ribbon"),
                          ("shuriken-impact","ninja-shuriken-impact","shadow","spark")],
  "eclipse-shadow-kunai":[("shadow-star-projectile","ninja-shadow-star-projectile","eclipse","eclipse-star"),
                         ("shadow-star-impact","ninja-shadow-star-impact","eclipse","star-ring"),
                         ("shadow-star-bleed","ninja-shadow-star-bleed","shadow","bleed")],
 },
}


def specs_in(value, filename):
    if not isinstance(value, dict):
        return
    file = value.get("file")
    if isinstance(file, str) and file.split("/")[-1] == filename and ("frameSize" in value or "frameWidth" in value):
        yield value
    for entry in value.values():
        yield from specs_in(entry, filename)


def source_atlas(modular, filename, key):
    source = next(modular.rglob(filename+".png"))
    if key in ("sweeping-cut","tempered-strike") and filename.startswith("lantern-warden"):
        spec=read(modular/"skills/skill-animations.json")
        size=spec["effectFrameSize"]
        times=spec["clips"][key]["durationMs"]
        return source, {
            "image":source.name,"frameSize":size,"columns":len(times),"playback":"once",
            "rows":[{"direction":direction,"origin":{"x":0,"y":0},
                     "frames":[{"x":index*size["width"],"y":row*size["height"],"durationMs":ms}
                               for index,ms in enumerate(times)]}
                    for row,direction in enumerate(spec["rowOrder"])],
        }
    if source.with_suffix(".json").exists():
        return source,read(source.with_suffix(".json"))
    candidates = [*modular.glob("*animation*.json"), *modular.glob("skills/skill-effects.json")]
    matches=[entry for path in candidates for entry in specs_in(read(path),source.name)]
    if not matches:
        raise ValueError(f"No frame data for {source}")
    spec=matches[0]
    size=spec.get("frameSize") or {"width":spec["frameWidth"],"height":spec["frameHeight"]}
    count=spec.get("frameCount",spec.get("frames"))
    origin=spec.get("origin") or spec.get("groundAnchor") or {"x":size["width"]//2,"y":size["height"]//2}
    timing=spec.get("durationMs",spec.get("frameMs",55))
    times=timing if isinstance(timing,list) else [timing]*count
    loops={"storm-circle","storm-hail","firebolt","mend-mote","radiant-bolt","discord",
           "coin-stun-halo","shuriken-projectile","shadow-star-projectile","shadow-star-bleed"}
    playback=spec.get("playback","loop" if key in loops else "once")
    return source,{"image":source.name,"frameSize":size,"columns":count,"playback":playback,
         "rows":[{"origin":origin,"frames":[{"x":i*size["width"],"y":0,"durationMs":ms}
                                           for i,ms in enumerate(times)]}]}


def grade(cell, colors):
    gray=ImageOps.grayscale(cell)
    rgb=ImageOps.colorize(gray,black=colors[0],mid=colors[1],white=colors[3],midpoint=135)
    result=rgb.convert("RGBA")
    result.putalpha(cell.getchannel("A"))
    return result


def motif(cell, index, count, style, colors, facing):
    bbox=cell.getchannel("A").getbbox()
    if not bbox:
        return
    w,h=cell.size
    l,t,r,b=bbox
    cx=(l+r)//2
    cy=(t+b)//2
    phase=index/max(1,count-1)
    ink,mid,light,bright=colors
    layer=Image.new("RGBA",cell.size)
    d=ImageDraw.Draw(layer)
    if style in ("pillar","sunbeam") and .18<=phase<=.77:
        floor=b-3
        peak=max(2,floor-round(h*(.35+.2*math.sin(phase*math.pi))))
        d.polygon(((cx-7,floor),(cx-3,peak+5),(cx,peak),(cx+4,peak+9),(cx+8,floor)),fill=mid)
        d.polygon(((cx-3,floor),(cx,peak+5),(cx+3,floor)),fill=bright)
        d.arc((cx-14,floor-3,cx+14,floor+5),0,360,fill=light)
    if style in ("runes","star-ring","cinder-ring","coin-ring","halo"):
        radius_x=max(4,(r-l)//2-3)
        radius_y=max(2,(b-t)//3)
        for n in range(12 if style=="runes" else 7):
            angle=n*math.tau/(12 if style=="runes" else 7)+phase*1.5
            x=cx+round(math.cos(angle)*radius_x)
            y=cy+round(math.sin(angle)*radius_y)
            if style=="runes":
                d.line((x-2,y,x,y-2,x+1,y),fill=light)
                d.point((x+2,y+1),fill=bright)
            else:
                d.point((x,y),fill=bright)
    if style in ("wing","cross","blossom","crystal","eclipse-star","skull-note","bleed") and .05<=phase<=.85:
        s=max(2,min(5,(r-l)//5))
        if style in ("wing","cross"):
            for sign in (-1,1):
                d.polygon(((cx,cy),(cx+sign*s,cy-s-2),(cx+sign*(s+3),cy-s-3),
                           (cx+sign*(s+1),cy),(cx+sign*2,cy+2)),fill=light,outline=bright)
            if style=="cross":
                d.line((cx,cy-s-3,cx,cy+s+3),fill=bright,width=2)
        elif style=="blossom":
            for x,y in ((cx-4,cy-1),(cx+3,cy-1),(cx,cy-4),(cx,cy+3)):
                d.polygon(((x-2,y),(x,y-2),(x+2,y),(x,y+2)),fill=light)
            d.point((cx,cy),fill=bright)
        elif style=="skull-note":
            d.ellipse((cx-4,cy-4,cx+4,cy+2),fill=light,outline=bright)
            d.rectangle((cx-2,cy+1,cx+2,cy+5),fill=light)
            d.point(((cx-2,cy),(cx+2,cy)),fill=ink)
            d.line((cx+4,cy,cx+4,cy-6,cx+7,cy-5),fill=bright)
        else:
            d.polygon(((cx-s,cy),(cx,cy-2*s),(cx+s,cy),(cx,cy+s)),fill=light,outline=bright)
            d.line((cx,cy-s,cx,cy+s),fill=mid)
            if style=="eclipse-star":
                d.ellipse((cx-4,cy-4,cx+4,cy+4),outline=bright)
    if style in ("venom-x","shadow-x") and phase<.85:
        span=max(4,(r-l)//3)
        rise=max(3,(b-t)//3)
        d.line((cx-span,cy-rise,cx+span,cy+rise),fill=light,width=2)
        d.line((cx-span,cy+rise,cx+span,cy-rise),fill=bright,width=1)
    if style in ("music-ribbon","sonic","ribbon","crescent") and phase<.85:
        span=max(5,(r-l)//3)
        d.line([(cx+x,cy+round(math.sin(x/4-phase*3)*3)) for x in range(-span,span+1)],
               fill=bright,width=1)
    rng=random.Random(1003)
    for n in range(11 if style!="ember" else 17):
        x=rng.randrange(max(0,l-2),min(w,r+2))
        y=rng.randrange(max(0,t-2),min(h,b+2))
        if rng.random() < .27 or phase>.8 and n%3:
            continue
        drift=round(phase*(2+n%3))
        py=y+drift if style=="venom-x" else y-drift
        if not 1<=x<w-2 or not 1<=py<h-3:
            continue
        if style=="coin" and n%2==0:
            d.ellipse((x-1,py-2,x+2,py+2),fill=mid,outline=light)
        elif style in ("feather","bullion","music-ribbon") and n%2==0:
            d.polygon(((x-1,py+1),(x,py-2),(x+2,py-2),(x+1,py+1)),fill=light)
        else:
            d.point((x,py),fill=light if n%4 else bright)
            if style=="ember" and n%5==0:
                d.point((x-1,py+1),fill=mid)
    # Avoid hard cutoffs as the existing atlas settles out.
    if phase>.84 and style not in ("runes","ribbon","eclipse-star"):
        layer.putalpha(layer.getchannel("A").point(lambda value:round(value*(1-phase)*4)))
    cell.alpha_composite(layer)


def generate(kind, weapon, suffix, base, palette, accent):
    kit=CHARACTERS/kind
    folder=kit/"weapons"/weapon
    path,meta=source_atlas(kit/"modular",base,suffix)
    meta=deepcopy(meta)
    pixels=rgba(path)
    width,height=(meta["frameSize"][axis] for axis in ("width","height"))
    output=Image.new("RGBA",pixels.size)
    if kind=="lantern-warden":
        tail="fx-"+suffix+"-4dir"
    else:
        tail=suffix
    name=f"{weapon}-{tail}"
    for row in meta["rows"]:
        for i,frame in enumerate(row["frames"]):
            x,y=frame["x"],frame["y"]
            cell=grade(pixels.crop((x,y,x+width,y+height)),STYLES[palette])
            motif(cell,i,len(row["frames"]),accent,STYLES[palette],row.get("direction"))
            output.paste(cell,(x,y))
            frame.update({"w":width,"h":height})
    output.save(folder/(name+".png"))
    meta["image"]=name+".png"
    write_json(folder/(name+".json"),meta)
    return {"file":name+".png","metadata":name+".json","playback":meta.get("playback","once")}


if __name__=="__main__":
    for kind, weapons in FX.items():
        for weapon,effects in weapons.items():
            manifest=CHARACTERS/kind/"weapons"/weapon/"weapon.json"
            data=read(manifest)
            for spec in effects:
                data["effects"][spec[0]]=generate(kind,weapon,*spec)
                print(data["effects"][spec[0]]["file"])
            write_json(manifest,data)
