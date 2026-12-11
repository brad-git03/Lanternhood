"""Pack the painted Brawler poses and build modular fist and combat FX sheets."""

import json
import math
from statistics import median
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageDraw

from build_ninja_assets import ANCHOR, CELL, DIRECTIONS, ROOT, canvas, font, nearest, pack_rows, register, xy

KIT = ROOT / "assets/characters/brawler"
SOURCE = KIT / "source"
OUT = KIT / "modular"
CLIPS = {
    "idle": ([135, 110, 100, 130], "loop", []),
    "walk": ([75, 65, 70, 75, 65, 70], "loop", []),
    "attack": ([55, 50, 55, 50, 75, 80], "once", [1, 3]),
    "flurry": ([55, 45, 55, 45, 58, 52, 72, 80], "once", [1, 3, 5]),
    "spinning-kick": ([70, 75, 85, 65, 80, 85, 90], "once", [3]),
    "counter": ([45, 55, 72, 85], "once", [1]),
    "death": ([75, 95, 100, 110, 115, 125, 0], "hold-last", []),
}


def read_sources(config):
    sources = {}
    for name, spec in config["sources"].items():
        with Image.open(SOURCE / f"{name}.png") as raw:
            sheet = raw.convert("RGBA")
        sheet.putalpha(sheet.getchannel("A").point(lambda a:255 if a >= spec.get("alpha", 170) else 0))
        rows = []
        for row, edges in enumerate(spec["x"]):
            top, bottom = spec["y"][row:row+2]
            frames = []
            for left, right in zip(edges, edges[1:]):
                cell = sheet.crop((left, top, right, bottom))
                box = cell.getbbox()
                if not box:
                    raise ValueError(f"Missing {name} pose in row {row}, x={left}–{right}")
                frames.append(cell.crop(box))
            rows.append(frames)
        baseline = spec.get("baseline", 1)
        scale = 35 / median(frame.height for row in rows for frame in row[:baseline])
        sources[name] = [
            [register(frame, scale, name != "death") for frame in row]
            for row in rows
        ]
    return sources


def pose_plan(spec):
    ready, dip, *walk = spec["movement"]
    punches = spec["punches"]
    return {
        "idle": [ready, dip, dip, ready],
        "walk": walk,
        "attack": [ready, punches[1], punches[2], punches[3], punches[4], ready],
        "flurry": [ready, *punches[1:7], ready],
        "spinning-kick": [ready, *spec["kick"][1:6], ready],
        "counter": [punches[2], punches[3], punches[4], ready],
        "death": spec["death"],
    }


def hand_bracer():
    """Side profile of the wrapped hand and studded iron wrist cuff."""
    hand = canvas(12, 10)
    d = ImageDraw.Draw(hand)
    d.polygon([(2, 3), (5, 3), (6, 2), (9, 2), (10, 4), (10, 6), (8, 7), (3, 7), (2, 6)], fill="#1d202b")
    d.polygon([(5, 4), (7, 3), (9, 3), (9, 6), (6, 6)], fill="#a7a1a0")
    d.line((7, 3, 7, 6), fill="#ddd8cd")
    d.point((9, 4), fill="#e6dfcf")
    d.polygon([(3, 4), (5, 4), (5, 6), (3, 6)], fill="#535d71")
    d.line((3, 4, 5, 4), fill="#939eb0")
    d.point((4, 5), fill="#dce2e7")
    d.point((5, 6), fill="#2d3443")
    return hand


def equipment_frame(body, anchors, striking, stamped_hand):
    overlay = canvas()
    wrist_patch = stamped_hand.crop((2, 3, 6, 8))
    d = ImageDraw.Draw(overlay)
    for j, (x, y, angle) in enumerate(anchors):
        patch = wrist_patch.rotate(-angle, Image.Resampling.NEAREST, expand=True)
        overlay.alpha_composite(patch, (x-patch.width//2, y-patch.height//2))
        if striking and j == 0:
            d.point((x, y), fill="#eff4ff")
    # The painted wraps provide each pose's silhouette. Keep iron pixels on the hands.
    mask = body.getchannel("A")
    overlay.putalpha(Image.composite(overlay.getchannel("A"), Image.new("L", body.size), mask))
    return overlay


def build_sheets(sources, config, hand):
    plans = {}
    for row, direction in enumerate(("se", "ne")):
        spec = {name: [(name, i) for i in range(len(rows[row]))] for name, rows in sources.items()}
        plans[direction] = pose_plan(spec)
    visual, manifest = {}, {}
    for action,(timing, playback, impacts) in CLIPS.items():
        body_rows, gear_rows, grips, contacts = [], [], {}, {}
        for row, direction in enumerate(DIRECTIONS):
            facing = "se" if row < 2 else "ne"
            mirror = direction in ("sw", "nw")
            irow = 0 if facing == "se" else 1
            bodies, gear = [], []
            grips[direction], contacts[direction] = [], {}
            for i,(source,k) in enumerate(plans[facing][action]):
                body = sources[source][irow][k]
                anchors = config["wrists"][facing][source][k]
                is_hit = i in impacts
                layer = equipment_frame(body, anchors, is_hit and action != "spinning-kick", hand)
                if mirror:
                    body = body.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                    layer = layer.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                bodies.append(body)
                gear.append(layer)
                grips[direction].append([
                    {"x":CELL-1-x if mirror else x,"y":y,"angleDegrees":-angle if mirror else angle}
                    for x,y,angle in anchors
                ])
                if is_hit:
                    point = config["impactPoints"][facing][action][str(i)]
                    contacts[direction][i] = xy((CELL-1-point[0] if mirror else point[0],point[1]))
            body_rows.append(bodies)
            gear_rows.append(gear)
        body_sheet = f"brawler-body-{action}-4dir.png"
        gear_sheet = f"brawler-bracers-{action}-4dir.png"
        pack_rows(body_rows).save(OUT / body_sheet)
        pack_rows(gear_rows).save(OUT / gear_sheet)
        visual[action] = [[Image.alpha_composite(body, overlay) for body,overlay in zip(b,g,strict=True)]
                          for b,g in zip(body_rows,gear_rows,strict=True)]
        manifest[action] = {"bodySheet":body_sheet,"optionalBracerSheet":gear_sheet,
                            "framesPerDirection":len(timing),"durationMs":timing,
                            "playback":playback,"impactIndices":impacts,
                            "wrists":grips,"impactOrigins":contacts}
    return visual, manifest


def punch_cell(i, rear, counter=False):
    frame = canvas(24, 18)
    d = ImageDraw.Draw(frame)
    rise = -1 if rear else 1
    base = 184 if counter else 106
    opacity = (255, 215, 154, 78)[i]
    for j in range(3):
        x, y = 5 + j * 3, 5 + 3 * j + rise * i
        d.line((x+i, y, x+8+i, y+rise*3), fill=(base, 149+j*13, 178+j*16, opacity))
        d.line((x+3+i, y+rise, x+9+i, y+rise*3), fill=(208, 221, 234, opacity))
    if i < 2:
        d.line((14, 8, 20, 8), fill=(250,248,242,opacity))
        d.line((17, 5, 17, 11), fill=(250,248,242,opacity))
        if counter:
            d.point((11, 12), fill=(255, 196, 111, opacity))
    return frame


def kick_cell(i):
    frame = canvas(64, 36)
    d = ImageDraw.Draw(frame)
    opacity = (236,219,189,145,105,62,27)[i]
    span = 77 + 16*i
    start = 4 + i*18
    d.arc((6, 5, 57, 30), start, start+span, fill=(191,180,165,opacity), width=2)
    d.arc((9, 8, 54, 27), start+12, start+span, fill=(238,228,210,opacity), width=1)
    d.arc((2, 1, 61, 33), start+25, start+span-15, fill=(122,125,135,opacity), width=1)
    for j in range(7):
        heading = math.radians(start+17+j*9)
        x = 32+round((25+i*.55)*math.cos(heading))
        y = 17+round((12+i*.3)*math.sin(heading))
        d.rectangle((x,y,x+1,y+1),fill=(206,196,183,opacity))
    return frame


def effect_strip(name, frames, timing, origin):
    w,h = frames[0].size
    sheet = canvas(w*len(frames), h)
    for i,frame in enumerate(frames):
        sheet.paste(frame, (w*i,0))
    file = f"brawler-{name}.png"
    sheet.save(OUT / file)
    return {"file":file,"frameSize":{"width":w,"height":h},"frames":len(frames),
            "frameMs":timing,"origin":xy(origin),"playback":"once"}


def build_effects():
    effects = {
        "punch": [[punch_cell(i,rear) for i in range(4)] for rear in (False,True)],
        "counter": [[punch_cell(i,rear,True) for i in range(4)] for rear in (False,True)],
        "kick": [kick_cell(i) for i in range(7)],
    }
    kick = effect_strip("spinning-kick-dust",effects["kick"],55,(32,18))
    kick["flipXFacings"] = ["sw","nw"]
    kick["flipYFacings"] = ["ne","nw"]
    data = {"kick":kick}
    for key in ("punch","counter"):
        data[key] = {
            direction:effect_strip(f"{key}-impact-{direction}",frames,45,(17,8))
            for direction,frames in zip(("se","ne"),effects[key],strict=True)
        }
        data[key]["mirrorFacings"] = {"sw":"se","nw":"ne"}
    return effects, data


def preview(visual, clip_data, effects, hand):
    phases = [("idle","Boxing guard",2), ("walk","Walk",2), ("attack","One-Two Jab",1),
              ("flurry","Flurry of Blows",1), ("spinning-kick","Spinning Kick",1),
              ("counter","Counter Stance",1), ("death","Death",1)]
    frames, timing, samples = [], [], []
    for action, label, loops in phases:
        clip = clip_data[action]
        durations = clip["durationMs"]
        cycle = sum(durations)
        length = cycle*loops + (650 if action=="death" else 165 if clip["impactIndices"] else 0)
        for elapsed in range(0,length,40):
            at = elapsed % cycle if loops>1 else elapsed
            i = len(durations)-1
            end = 0
            for index,duration in enumerate(durations):
                end += duration
                if at < end:
                    i = index
                    break
            scene = Image.new("RGBA",(700,220),"#201f29")
            d = ImageDraw.Draw(scene)
            d.text((14,12),f"BRAWLER  /  {label.upper()}",font=font(20),fill="#e8dbe1")
            for row,direction in enumerate(DIRECTIONS):
                panel = 12+row*170
                x,y = panel+82,145
                d.rounded_rectangle((panel,45,panel+164,176),radius=5,fill="#302e3a")
                d.polygon([(x-36,y),(x,y-18),(x+36,y),(x,y+18)],outline="#5b5362")
                d.text((panel+8,151),direction.upper(),font=font(13),fill="#c8baca")
                sprite = nearest(visual[action][row][i],2)
                rear_kick = action=="spinning-kick" and row>=2
                if not rear_kick:
                    scene.alpha_composite(sprite,(x-48,y-90))
                for j in clip["impactIndices"]:
                    since = at-sum(durations[:j])
                    if action=="spinning-kick":
                        if 0<=since<7*55:
                            dust = effects["kick"][since//55]
                            if direction in ("sw","nw"):
                                dust = dust.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                            if direction in ("ne","nw"):
                                dust = dust.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
                            scene.alpha_composite(nearest(dust,2),(x-64,y-36))
                    elif 0<=since<4*45:
                        kind = "counter" if action=="counter" else "punch"
                        spark = effects[kind][row//2][since//45]
                        origin = 17
                        if direction in ("sw","nw"):
                            spark = spark.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                            origin = spark.width-1-origin
                        contact = clip["impactOrigins"][direction][j]
                        scene.alpha_composite(nearest(spark,1.5),
                                              (x-48+2*contact["x"]-round(origin*1.5),
                                               y-90+2*contact["y"]-12))
                if rear_kick:
                    scene.alpha_composite(sprite,(x-48,y-90))
            d.line((12,186,688,186),fill="#544957")
            scene.alpha_composite(nearest(hand,2),(12,192))
            footer = "Wrapped hands  /  Optional iron bracers"
            if action=="counter":
                footer = "Retaliates against the attacker on every third melee hit taken"
            d.text((45,195),footer,font=font(14),fill="#c8baca")
            rgb = scene.convert("RGB")
            frames.append(rgb)
            timing.append(40)
            if elapsed==0 or elapsed%160==0:
                samples.append(rgb)
    sheet = Image.new("RGB",(700,220*len(samples)))
    for i,sample in enumerate(samples):
        sheet.paste(sample,(0,i*220))
    palette = sheet.quantize(colors=256)
    indexed = [f.quantize(palette=palette,dither=Image.Dither.NONE) for f in frames]
    indexed[0].save(KIT/"brawler-preview.gif",save_all=True,append_images=indexed[1:],
                    duration=timing,loop=0,disposal=2)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    config = json.loads((SOURCE/"poses.json").read_text(encoding="utf-8-sig"))
    hand = hand_bracer()
    hand.save(OUT/"brawler-hand-with-bracer.png")
    visual, clips = build_sheets(read_sources(config),config,hand)
    effects, fx = build_effects()
    manifest = {
        "name":"Brawler",
        "role":"melee",
        "frameSize":{"width":CELL,"height":CELL},
        "directionOrder":DIRECTIONS,
        "groundAnchor":xy(ANCHOR),
        "bodySheetPattern":"brawler-body-{action}-4dir.png",
        "optionalBracerSheetPattern":"brawler-bracers-{action}-4dir.png",
        "optionalEquipment":{"file":"brawler-hand-with-bracer.png","includesWrappedHand":True,
                             "wristPivot":xy((4,5)),"layout":"apply-matching-bracer-cell"},
        "movement":{"tilesPerSecond":1.8},
        "basicAttack":{"name":"One-Two Jab","clip":"attack","rangeTiles":1.25,
                       "recoveryMs":340,"effects":"punch"},
        "skills":{
            "flurry-of-blows":{"name":"Flurry of Blows","type":"active","clip":"flurry",
                              "target":"current-target","hits":3,"effects":"punch"},
            "spinning-kick":{"name":"Spinning Kick","type":"active","clip":"spinning-kick",
                             "target":"enemies-in-radius","radiusTiles":1.6,
                             "stagger":True,"interrupt":True,"effects":"kick"},
            "counter-stance":{"name":"Counter Stance","type":"passive","clip":"counter",
                              "trigger":"every-third-melee-hit-taken",
                              "hitsTakenPerTrigger":3,"target":"triggering-attacker","effects":"counter"},
        },
        "effects":fx,
        "clips":clips,
    }
    (OUT/"animation-and-equipment.json").write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")
    preview(visual,clips,effects,hand)
    with ZipFile(KIT/"brawler-modular-kit.zip","w",ZIP_DEFLATED) as kit:
        for file in sorted(OUT.glob("*")):
            kit.write(file,f"brawler/modular/{file.name}")
        kit.write(KIT/"brawler-preview.gif","brawler/brawler-preview.gif")


if __name__=="__main__":
    main()
