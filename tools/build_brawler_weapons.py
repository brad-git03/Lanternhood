"""Build fitted Brawler gloves, inventory icons, and the named punch effects."""
import json
import math
import random

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

from build_samurai_weapons import ROOT, alpha_trim, opaque, point, rgba, write_json

BRAWLER = ROOT / "assets/characters/brawler"
GLOVES = {
    "studded-leather-cestus": (7, 6),
    "ember-forged-gauntlets": (8, 7),
    "titan-iron-knuckledusters": (9, 7),
}
TITAN = "titan-iron-knuckledusters"
BLOOD = "blood-bracers"


def item_icon(art):
    icon = Image.new("RGBA",(32,32))
    factor = 28 / max(art.size)
    small = alpha_trim(opaque(art.resize(tuple(round(d * factor) for d in art.size), Image.Resampling.BOX)))
    border = Image.new("RGBA",(small.width+2,small.height+2))
    border.alpha_composite(small,(1,1))
    outline=Image.new("RGBA",border.size,"#0b0810")
    outline.putalpha(border.getchannel("A").filter(ImageFilter.MaxFilter(3)))
    outline.alpha_composite(border)
    icon.alpha_composite(outline,((32-outline.width)//2,(32-outline.height)//2))
    return icon


def equipped_cell(art, body, wrists, facing, claws):
    layer = Image.new("RGBA", body.size)
    mirrored = facing in ("sw", "nw")
    glove = ImageOps.mirror(art) if mirrored else art
    for wrist in wrists:
        patch = glove.rotate(-wrist["angleDegrees"], Image.Resampling.NEAREST, expand=True)
        x,y = wrist["x"],wrist["y"]
        layer.alpha_composite(patch,(x-patch.width//2,y-patch.height//2))
    body_mask = body.getchannel("A")
    # Allow a thin edge for the plates while keeping the stamping around the rendered fists.
    visible = body_mask.filter(ImageFilter.MaxFilter(5 if claws else 3))
    layer.putalpha(ImageChops.multiply(layer.getchannel("A"),visible))
    return layer


def punch_frame(index, rear):
    frame = Image.new("RGBA", (62, 52))
    draw = ImageDraw.Draw(frame)
    x,y = 14,25
    direction = -1 if rear else 1
    reach = (17,27,36,41,37,28)[index]
    shade = ("#351125","#861637","#ed3050","#ffd1ba")
    if index < 5:
        edge = ((x-3,y),(x+9,y-5),(x+reach//2,y-8+direction*4),
                (x+reach-3,y+direction*(reach//3)-6),(x+reach,y+direction*(reach//3)),
                (x+reach-7,y+direction*(reach//3)+5),(x+reach//2,y+9+direction*4),(x+10,y+4))
        draw.polygon(edge,fill=shade[0],outline=shade[1])
        draw.polygon((edge[0],edge[1],edge[3],edge[4],edge[6]),fill=shade[1])
        draw.line((edge[0],(x+reach//2,y+direction*(reach//6)),edge[4]),fill=shade[2],width=3 if index<2 else 1)
        for j in range(2):
            at = x + 7 + index*3 + j*7
            cy = y + direction * round((at-x)*.34)
            zigzag = ((at-4,cy-7),(at+1,cy-10),(at+7,cy-7),(at+4,cy-3),
                      (at+8,cy+1),(at+5,cy+7),(at-1,cy+9),(at-4,cy+5))
            draw.line(zigzag,fill=shade[3] if index<2 else shade[2],width=1)
    rng=random.Random(563)
    for j in range(13):
        px=x+round(rng.uniform(.15,1)*(reach+2))
        py=y+direction*round((px-x)*.31)+rng.randint(-8,8)
        if j%3==0 or index<5:
            draw.point((px,py),fill=shade[2] if index<4 else shade[1])
    return frame


def wave_frame(index, facing):
    width,height=192,112
    rear = facing in ("ne","nw")
    x,y=20,94 if rear else 24
    slope=-.43 if rear else .43
    frame=Image.new("RGBA",(width,height))
    draw=ImageDraw.Draw(frame)
    length=(25,48,71,92,113,136,147,152)[index]
    gold,white,bronze,shadow="#efb954","#fff6d2","#a56832","#3b292b"
    for col in range(7):
        advance=length-col*15
        if advance<3:
            break
        cx=x+advance
        cy=y+round(advance*slope)
        radius=max(6,19-col*2)
        if index<7:
            outline=((cx-radius,cy),(cx-radius//2,cy-5),(cx-1,cy-2),(cx+radius//2,cy-7),
                     (cx+radius,cy-2),(cx+radius//2,cy+4),(cx,cy+7),(cx-radius//2,cy+3))
            draw.polygon(outline,fill=shadow)
            draw.line(outline[:5],fill=gold if col<4 else bronze,width=2 if col<2 else 1)
            draw.line(((cx-9,cy+4),(cx-3,cy+1),(cx+1,cy-4),(cx+10,cy-3)),fill=white if col<2 else gold)
            draw.line(((cx-2,cy+2),(cx+4,cy+7),(cx+7,cy+8)),fill=bronze)
        rng=random.Random(90+col)
        for spark in range(6):
            dx=rng.randrange(-13,14)
            dy=rng.randrange(-13,-4)
            px,py=cx+dx,cy+dy-(index%3)*3
            draw.point((px,py),fill=white if index<5 and spark%2 else gold if index<7 else bronze)
            if index<6 and spark%3==0:
                draw.line(((px,py+2),(px+2,py)),fill=gold)
    # The shock front is a tall crescent that races along the fracture.
    if index<7:
        fx,fy=x+length,y+round(length*slope)
        draw.arc((fx-15,fy-30,fx+12,fy+8),-103,96,fill=bronze,width=4)
        draw.arc((fx-14,fy-29,fx+11,fy+7),-100,98,fill=gold,width=3)
        draw.arc((fx-13,fy-25,fx+10,fy+6),-95,92,fill=white,width=1)
    if facing in ("sw","nw"):
        frame=ImageOps.mirror(frame)
        x=width-1-x
    return frame,(x,y)


def write_effect(folder, filename, timings, render, specs):
    first, _ = render(0, specs[0])
    width,height=first.size
    sheet=Image.new("RGBA",(width*len(timings),height*len(specs)))
    rows=[]
    for row, facing in enumerate(specs):
        frames=[]
        for index, duration in enumerate(timings):
            fx, origin=render(index,facing)
            x,y=index*width,row*height
            sheet.paste(fx,(x,y))
            frames.append({"x":x,"y":y,"w":width,"h":height,"durationMs":duration})
        rows.append({"direction":facing,"origin":point(origin),"frames":frames})
    sheet.save(folder/(filename+".png"))
    write_json(folder/(filename+".json"),{"frameSize":{"width":width,"height":height},
               "columns":len(timings),"playback":"once","rows":rows})
    return {"file":filename+".png","metadata":filename+".json","playback":"once"}


def build_gloves(kit, weapon, name, size):
    folder=BRAWLER/"weapons"/weapon
    icon_art=rgba(folder/(weapon+".png"))
    hand=opaque(icon_art.resize(size,Image.Resampling.BOX))
    overlays={}
    width,height=(kit["frameSize"][a] for a in ("width","height"))
    for action,clip in kit["clips"].items():
        body=rgba(BRAWLER/"modular"/clip["bodySheet"])
        gear=Image.new("RGBA",body.size)
        for row,facing in enumerate(kit["directionOrder"]):
            for index,wrists in enumerate(clip["wrists"][facing]):
                x,y=index*width,row*height
                layer=equipped_cell(hand,body.crop((x,y,x+width,y+height)),wrists,facing,weapon==TITAN)
                gear.paste(layer,(x,y))
        filename=f"brawler-bracers-{action}-4dir.png"
        gear.save(folder/filename)
        overlays[action]={"files":{"main":filename},"framesPerDirection":clip["framesPerDirection"],
                          "durationMs":clip["durationMs"],"playback":clip["playback"]}
    effects={}
    if weapon==TITAN:
        effects["charging-wave"]=write_effect(folder,weapon+"-charging-wave",
            (50,48,50,55,60,65,75,90),wave_frame,("se","sw","nw","ne"))
    write_json(folder/"weapon.json",{"id":weapon,"class":"brawler","name":name,"art":{"main":weapon+".png"},
        "frameSize":kit["frameSize"],"groundAnchor":kit["groundAnchor"],"rowOrder":kit["directionOrder"],
        "overlays":overlays,"effects":effects})
    item_icon(icon_art).save(ROOT/"assets/ui/items"/(weapon+".png"))


def build_blood():
    folder=BRAWLER/"weapons"/BLOOD
    folder.mkdir(parents=True,exist_ok=True)
    manifest=BRAWLER/"modular/weapons/blood_bracers/weapon.json"
    value=json.loads(manifest.read_bytes())
    for facing in ("se","ne"):
        key=f"punch-impact-{facing}"
        info=write_effect(folder,f"{BLOOD}-{key}",(35,42,48,56,67,75),
                          lambda i,d: (punch_frame(i,d=="ne"),(14,25)),(facing,))
        value["effects"][key]={**info,
            "file":f"../../../weapons/{BLOOD}/{info['file']}",
            "metadata":f"../../../weapons/{BLOOD}/{info['metadata']}"}
    write_json(manifest,value)


if __name__=="__main__":
    kit=json.loads((BRAWLER/"modular/animation-and-equipment.json").read_bytes())
    items=json.loads((ROOT/"src/sim/equipment.config.json").read_bytes())
    for weapon,size in GLOVES.items():
        build_gloves(kit,weapon,items[weapon]["name"],size)
    build_blood()
