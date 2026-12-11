"""Register the Warden, caster, Bard, Merchant, Rogue, and Ninja equipment batch."""
import argparse
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageOps

from build_samurai_weapons import ROOT, alpha_trim, opaque, pair, point, rgba, write_json
from generate_weapon_sheets import describe, render, draw_grip
from build_merchant_assets import paint_hand
from build_ninja_assets import hand_with_weapon, mounted

CHARACTERS = ROOT / "assets/characters"
ITEMS = ROOT / "assets/ui/items"
KITS = {
    "lantern-warden": ("watchmans-shortsword", "wick-iron-bastard-sword", "mire-tempered-broadblade", "sovereigns-beacon-blade"),
    "wizard": ("quartz-tipped-focus", "mire-amber-spellstaff", "astral-sovereign-scepter"),
    "priest": ("silver-ringed-crosier", "frost-glass-sanctuary-rod", "seraphic-dawn-staff"),
    "bard": ("cedar-travel-mandolin", "frost-stringed-harp", "resonant-sovereign-lyre"),
    "merchant": ("brass-bound-hammer", "caravan-halberd-axe", "bullion-war-greataxe"),
    "rogue": ("crypt-steel-stiletto", "sunscar-curved-kris", "nightshade-assassin-blades"),
    "ninja": ("iron-wind-shuriken", "frost-edge-throwing-glaive", "eclipse-shadow-kunai"),
}


def read(path):
    return json.loads(path.read_bytes())


def fit(image, width, height):
    return opaque(image.resize((width, height), Image.Resampling.BOX), 105)


def orient(image, horizontal):
    image = alpha_trim(image)
    if horizontal and image.height > image.width * 1.2:
        return image.transpose(Image.Transpose.ROTATE_270)
    if not horizontal and image.width > image.height * 1.25:
        return image.transpose(Image.Transpose.ROTATE_90)
    return image


def with_outline(image, rotation):
    # Fit the rotated silhouette inside the 32 px cell and reserve a real 1 px outline.
    turned = alpha_trim(image.rotate(rotation, Image.Resampling.NEAREST, expand=True))
    scale = 28 / max(turned.size)
    core = alpha_trim(fit(turned, *(max(1, round(d * scale)) for d in turned.size)))
    edge = Image.new("RGBA", (core.width + 2, core.height + 2))
    edge.alpha_composite(core, (1, 1))
    outline = Image.new("RGBA", edge.size, "#0c0910")
    outline.putalpha(edge.getchannel("A").filter(ImageFilter.MaxFilter(3)))
    outline.alpha_composite(edge)
    icon = Image.new("RGBA", (32, 32))
    icon.alpha_composite(outline, ((32-outline.width)//2, (32-outline.height)//2))
    return icon


def dagger_pair(source):
    # Generated twins usually arrive as two horizontal rows with a transparent gutter.
    alpha = source.getchannel("A")
    gaps = [y for y in range(source.height // 4, source.height * 3 // 4)
            if not alpha.crop((0,y,source.width,y+1)).getbbox()]
    if gaps:
        y = min(gaps, key=lambda v: abs(v - source.height // 2))
        top = source.crop((0,0,source.width,y))
        bottom = source.crop((0,y,source.width,source.height))
        if top.getbbox() and bottom.getbbox():
            return orient(top,False),orient(bottom,False)
    return orient(source,False),orient(source,False)


def crossed_daggers(source):
    icon=Image.new("RGBA",(32,32))
    primary, secondary=dagger_pair(source)
    for dagger, angle in ((secondary,42),(primary,-42)):
        icon.alpha_composite(with_outline(dagger,angle))
    return icon


def reference_art(source, slot, kind, hand):
    width,height=slot["width"],slot["height"]
    pivot=pair(slot["pivot"])
    art=Image.new("RGBA",(width,height))
    if kind=="lantern-warden":
        blade=fit(orient(source,True),24,10)
        art.alpha_composite(blade,(0,3))
    elif kind=="rogue":
        blade=fit(orient(source,False),width-2,height-2)
        art.alpha_composite(blade,(1,1))
        draw_grip(ImageDraw.Draw(art),*pivot)
    else:
        if kind in ("wizard","priest"):
            upright=orient(source,False)
            body_width=max(6,min(width-2,round(upright.width*27/upright.height)))
            body=fit(upright,body_width,height-4)
            center=body_width//2
            art.alpha_composite(body,(max(0,min(width-body_width,pivot[0]-center+1)),2))
        else:
            body=fit(orient(source,False),width-2,height-2)
            art.alpha_composite(body,(1,1))
        draw_grip(ImageDraw.Draw(art),*pivot)
    return art


def merchant_art(source, spec):
    # Fit the head above the grip and retain a continuous straight handle through both hands.
    upright=orient(source,False)
    scaled=fit(upright,15,32)
    art=Image.new("RGBA",(15,34))
    head=scaled.crop((0,0,15,17))
    art.paste(head,(0,0))
    pivot=pair(spec["leadGrip"])
    opaque_at_handle=[x for x in range(15) if head.getpixel((x,15))[3]]
    source_center=opaque_at_handle[len(opaque_at_handle)//2] if opaque_at_handle else 7
    draw=ImageDraw.Draw(art)
    draw.line(((source_center,14),(pivot[0],19),(pivot[0],33)),fill="#211924",width=3)
    draw.line(((source_center,14),(pivot[0],19),(pivot[0],32)),fill="#906047")
    draw.line((pivot[0],24,pivot[0],29),fill="#bc824d")
    return art


def merchant_sheet(modular, kit, action, clip, art):
    width,height=(kit["frameSize"][k] for k in ("width","height"))
    body=rgba(modular/kit["equippedBodySheetPattern"].format(action=action))
    out=Image.new("RGBA",body.size)
    px,py=pair(kit["weapon"]["leadGrip"])
    for row,direction in enumerate(kit["rowOrder"]):
        for frame,grip in enumerate(kit["frames"][direction][action]):
            x,y=frame*width,row*height
            box=(x,y,x+width,y+height)
            dropped=grip.get("weaponState")=="dropped"
            anchor=grip.get("dropAnchor") if dropped else grip.get("leadGrip")
            if not anchor:
                continue
            gx,gy=pair(anchor)
            stamp=ImageOps.mirror(art) if grip["flipX"] else art
            pivot_x=art.width-1-px if grip["flipX"] else px
            a=math.radians(grip["angleDegrees"])
            co,si=math.cos(a),math.sin(a)
            placed=stamp.transform((width,height),Image.Transform.AFFINE,
                (co,si,pivot_x-co*gx-si*gy,-si,co,py+si*gx-co*gy),Image.Resampling.NEAREST)
            if grip["behindBody"]:
                placed.paste((0,0,0,0),mask=body.crop(box).getchannel("A"))
            if not dropped:
                for hand in (grip.get("leadGrip"),grip.get("lowerGrip")):
                    if hand:
                        paint_hand(placed,pair(hand))
            out.paste(placed,(x,y))
    return out


def ninja_sheet(kit, clip, art, pivot, origin):
    count=clip["framesPerDirection"]
    out=Image.new("RGBA",(48*count,48*4))
    for row,direction in enumerate(kit["directionOrder"]):
        for frame,grip in enumerate(clip["grips"][direction]):
            if grip and grip.get("visible",True):
                stamp,_=mounted(art,pivot,origin,grip["x"],grip["y"],grip["angleDegrees"],grip["flipX"])
                out.paste(stamp,(48*frame,48*row))
    return out


def equipment(kind, weapon, source, item, folder):
    modular=CHARACTERS/kind/"modular"
    manifest=next(modular.glob("*animation*.json"),modular/"weapon-grips.json")
    kit=read(manifest)
    count=kit.get("clips",{})
    art_files={"main":weapon+".png"}
    rows=kit.get("rowOrder") or kit["directionOrder"]
    overlays={}
    if kind in ("merchant","ninja"):
        if kind=="merchant":
            art=merchant_art(source,kit["weapon"])
            pivot=pair(kit["weapon"]["leadGrip"])
            origin=None
        else:
            art,pivot,origin=hand_with_weapon(fit(source,16,16))
        art.save(folder/art_files["main"])
        for action,clip in count.items():
            if kind=="merchant" and clip.get("gearAction"):
                continue
            sheet=(merchant_sheet(modular,kit,action,clip,art) if kind=="merchant"
                   else ninja_sheet(kit,clip,art,pivot,origin))
            filename=f"{action}-main-4dir.png"
            sheet.save(folder/filename)
            overlays[action]={"files":{"main":filename},"framesPerDirection":clip["framesPerDirection"]}
        if kind=="merchant":
            for action,clip in count.items():
                if clip.get("gearAction"):
                    overlays[action]=dict(overlays[clip["gearAction"]])
    else:
        desc=describe(kind)
        source_pair=dagger_pair(source) if kind=="rogue" else (source,)
        art={}
        sockets={}
        for (slot,info),image in zip(desc["slots"].items(),source_pair,strict=True):
            if slot=="offhand":
                art_files[slot]=weapon+"-offhand.png"
            art[slot]=reference_art(image,info,kind,slot)
            art[slot].save(folder/art_files[slot])
            sockets[slot]={"gripPivot":info["pivot"],"activeOrigin":info["origin"]}
        sheets,_=render(desc,art)
        for action,layers in sheets.items():
            roles=("combined","main","offhand") if kind=="rogue" else ("combined",)
            files={}
            for role in roles:
                filename=f"{action}-{role}-4dir.png"
                layers[role].save(folder/filename)
                files[role]=filename
            overlays[action]={"files":files,"framesPerDirection":desc["clips"][action]}
        pivot=pair(desc["slots"]["main"]["pivot"])
    rotation=38 if kind=="lantern-warden" else -26 if kind in ("wizard","priest","rogue","merchant") else 0
    icon = crossed_daggers(source) if weapon=="nightshade-assassin-blades" else with_outline(source,rotation)
    icon.save(ITEMS/(weapon+".png"))
    data={"id":weapon,"name":item["name"],"class":kind,"frameSize":kit["frameSize"],
          "groundAnchor":kit.get("groundAnchor",{"x":24,"y":45}),"rowOrder":rows,"art":art_files,"overlays":overlays,
          "sockets":sockets if kind not in ("merchant","ninja") else {"main":{"gripPivot":point(pivot)}},
          "effects":{}}
    for action,entry in overlays.items():
        if action in count:
            entry.update({key:count[action][key] for key in ("durationMs","playback")})
    return data


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source_map",type=Path,help="JSON object mapping the 22 item IDs to transparent source art")
    args=parser.parse_args()
    sources=read(args.source_map)
    items=read(ROOT/"src/sim/equipment.config.json")
    for kind, weapons in KITS.items():
        for weapon in weapons:
            folder=CHARACTERS/kind/"weapons"/weapon
            folder.mkdir(parents=True,exist_ok=True)
            source=alpha_trim(opaque(rgba(sources[weapon]),148))
            data=equipment(kind,weapon,source,items[weapon],folder)
            manifest=folder/"weapon.json"
            if manifest.exists():
                data["effects"]=read(manifest).get("effects",{})
            write_json(manifest,data)
            print(kind,weapon,len(data["overlays"]))


if __name__=="__main__":
    main()
