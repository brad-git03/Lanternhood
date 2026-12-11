"""Pack Reaper's painted pose atlases, modular scythe, and exported PIXELFX."""

import json
import math
from pathlib import Path
from statistics import median
from zipfile import ZIP_DEFLATED, ZipFile

import numpy as np
from PIL import Image, ImageDraw

from build_ninja_assets import font

ROOT = Path(__file__).resolve().parent.parent
KIT = ROOT / "assets/characters/reaper"
SOURCE = KIT / "source"
OUT = KIT / "modular"
GUNNER = ROOT / "assets/characters/gunner/modular"
CELL = 88
GROUND = (44, 66)
DIRECTIONS = ("se", "sw", "nw", "ne")
CLIPS = {
    "idle": ("guard", [240, 140, 210, 150], "loop", None),
    "walk": ("walk", [80, 65, 72, 80, 65, 72], "loop", None),
    "attack": ("attack", [100, 90, 85, 65, 100, 90, 95], "once", ("impactIndex", 3)),
    "blood-harvest": ("harvest", [105, 95, 100, 70, 105, 100, 110], "once", ("impactIndex", 3)),
    "executioners-mark": ("execution", [110, 105, 120, 65, 105, 110, 100], "once", ("impactIndex", 3)),
    "cast": ("cast", [105, 110, 120, 85, 105, 95], "once", ("releaseIndex", 3)),
    "death": ("death", [85, 90, 105, 100, 130, 0], "hold-last", None),
}
FX = {
    "scythe-sweep": ("melee/sword-slash", 3, 13, 0.58),
    "blood-harvest": ("melee/scythe-reap", 2, 43, 0.7),
    "executioners-mark": ("shadow/curse", 0, 29, 0.68),
    "execution-hook": ("melee/heavy-cleave", 3, 27, 0.57),
    "cast-charge": ("arcane/spell-charge", 0, 16, 0.57),
    "grim-momentum": ("status/cursed", 0, 14, 0.47),
}


def rgba(path):
    with Image.open(path) as source:
        return source.convert("RGBA")


def crisp(path):
    sprite = rgba(path)
    sprite.putalpha(sprite.getchannel("A").point(lambda a: 255 if a >= 190 else 0))
    return sprite


def blank(size=(CELL, CELL)):
    return Image.new("RGBA", size)


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def point(xy):
    return dict(zip(("x", "y"), xy, strict=True))


def split_axes(projection, count):
    length = len(projection)
    step = length / count
    return [0, *[
        min(range(round(i * step - step * 0.21), round(i * step + step * 0.21)),
            key=lambda p: (projection[max(0, p-2):p+3].sum(), abs(i*step-p)))
        for i in range(1, count)
    ], length]


def register(source_name, count, config, action):
    image = crisp(SOURCE / f"{source_name}.png")
    hits = np.array(image.getchannel("A")) > 0
    row_edges = config.get("rows", split_axes(hits.sum(axis=1), 2))
    raw_rows = []
    for row, (top, bottom) in enumerate(zip(row_edges, row_edges[1:])):
        cols = config.get("columns", {}).get(str(row)) or split_axes(hits[top:bottom].sum(axis=0), count)
        cells = [image.crop((left, top, right, bottom)) for left, right in zip(cols, cols[1:])]
        raw_rows.append([cell.crop(cell.getbbox()) for cell in cells])
    measured = [frames[i].height for frames in raw_rows for i in ([0] if action == "death" else (0, -1))]
    scale = config.get("scale", 36 / median(measured))
    registered = []
    for row, frames in enumerate(raw_rows):
        poses = []
        for i, cell in enumerate(frames):
            w, h = round(cell.width * scale), round(cell.height * scale)
            pose = blank()
            image = cell.resize((w, h), Image.Resampling.NEAREST)
            dx, dy = config.get("offsets", {}).get(str(row), [[0, 0]]*count)[i]
            x, y = GROUND[0] - w//2 + dx, GROUND[1] - h + dy
            assert w and h and x >= 0 and y >= 0 and x+w <= CELL and y+h <= CELL, (action, row, i, w, h)
            pose.alpha_composite(image, (x, y))
            poses.append(pose)
        registered.append(poses)
    return registered


# Register the authored Gunner strides under Reaper's coat at the same scale.
# At the overlap the coat covers the leg roots, and both boots retain their
# original screen positions relative to Gunner's ground anchor.
WALK_HEM = 60
BOOT_VALUES = (10, 24, 43, 63, 93, 134)
BOOT_RAMP = np.array(((12, 7, 14), (21, 13, 23), (33, 22, 34),
                      (46, 30, 45), (63, 43, 62), (85, 59, 79)))


def gunner_walk(poses, grips, timings):
    kit = read(GUNNER/"animation-and-equipment.json")
    clip = kit["clips"]["walk"]
    assert timings == clip["durationMs"]
    w, h = (kit["frameSize"][axis] for axis in ("width", "height"))
    ax, ay = (kit["groundAnchor"][axis] for axis in ("x", "y"))
    sheet = rgba(SOURCE/"gunner-walk-reference.png")
    output, sockets = [], []
    for direction, reference, grips_by_frame in zip(("se", "ne"), poses, grips, strict=True):
        row = kit["directionOrder"].index(direction)
        frames = [sheet.crop((i*w, row*h, (i+1)*w, (row+1)*h))
                  for i in range(clip["framesPerDirection"])]
        top = min(frame.getbbox()[1] for frame in frames)
        torso = reference[0].crop((0, 0, CELL, WALK_HEM))
        row_frames, row_grips = [], []
        for frame in frames:
            pose = blank()
            left, upper, right, lower = ax-6, ay-9, ax+13, ay+1
            pixels = np.array(frame.crop((left, upper, right, lower))).astype(int)
            tone = (pixels[..., 0]*2 + pixels[..., 1]*3 + pixels[..., 2]) / 6
            for channel in range(3):
                pixels[..., channel] = np.rint(np.interp(tone, BOOT_VALUES, BOOT_RAMP[:, channel]))
            pose.alpha_composite(Image.fromarray(pixels.astype(np.uint8)),
                                 (GROUND[0]+left-ax, GROUND[1]+upper-ay))
            bob = frame.getbbox()[1]-top
            pose.alpha_composite(torso, (0,bob))
            x0, y0, x1, y1 = grips_by_frame[0]
            row_frames.append(pose)
            row_grips.append([x0, y0+bob, x1, y1+bob])
        output.append(row_frames)
        sockets.append(row_grips)
    return output, sockets


def atlas(rows):
    result = blank((CELL * len(rows[0]), CELL * len(rows)))
    for r, row in enumerate(rows):
        for c, pose in enumerate(row):
            result.paste(pose, (c * CELL, r * CELL))
    return result


def mirror(image):
    return image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)


def facing_rows(front, back):
    return [front, list(map(mirror, front)), list(map(mirror, back)), back]


def write_grid(bodies, name, grips=None):
    rows = len(bodies)
    width = max(map(len, bodies))
    grid = Image.new("RGBA", (width*148, rows*170), "#303848")
    draw = ImageDraw.Draw(grid)
    for r, line in enumerate(bodies):
        for c, pose in enumerate(line):
            x, y = c*148+20, r*170+19
            for j in range(25, 66, 5):
                xx = x+2*(j-16)
                yy = y+2*(j-11)
                draw.line((xx,y,xx,y+144),fill="#454e61")
                draw.line((x,yy,x+126,yy),fill="#454e61")
                draw.text((xx-7,y-15),str(j),font=font(10))
                draw.text((x-17,yy),str(j),font=font(10))
            pic = pose.crop((16,11,80,83)).resize((128,144), Image.Resampling.NEAREST)
            grid.alpha_composite(pic,(x,y))
            if grips:
                for gx,gy in grips[r][c]:
                    draw.rectangle((x+2*(gx-16)-2,y+2*(gy-11)-2,x+2*(gx-16)+2,y+2*(gy-11)+2),outline="#93edb2")
    grid.convert("RGB").save(SOURCE/f".{name}-grid.jpg")


def scythe_sprite():
    raw = crisp(SOURCE / "scythe.png")
    raw = raw.crop(raw.getbbox())
    height = 47
    size = (round(raw.width * height / raw.height), height)
    weapon = raw.resize(size, Image.Resampling.NEAREST)
    # The lower half of the source contains only the straight shaft.
    y = round(height * 0.68)
    left, _, right, _ = weapon.getchannel("A").crop((0, y, size[0], y+1)).getbbox()
    return weapon, ((left+right-1)//2, 18)


def mount(weapon, pivot, anchor, angle, blade_flipped):
    middle = CELL
    staging = blank((2*CELL, 2*CELL))
    px, py = pivot
    if blade_flipped:
        weapon = mirror(weapon)
        px = weapon.width-1-px
    staging.alpha_composite(weapon, (middle-px, middle-py))
    rendered = staging.rotate(-angle, resample=Image.Resampling.NEAREST,
                              center=(middle+0.5, middle+0.5))
    x, y = (middle-anchor[0], middle-anchor[1])
    result = rendered.crop((x, y, x+CELL, y+CELL))
    assert rendered.getchannel("A").histogram()[255] == result.getchannel("A").histogram()[255], (anchor, angle)
    return result


def pack_grips(body, weapon, pivot, grip, action, index):
    if grip is None:
        xy = (34, 65)
        angle = -82
        gear = mount(weapon, pivot, xy, angle, True)
        # Sink the dropped shaft under the body at the points where they overlap.
        alpha = np.array(gear.getchannel("A"))
        alpha[np.array(body.getchannel("A")) > 0] = 0
        gear.putalpha(Image.fromarray(alpha))
        return body.copy(), gear, {"dropped": True, "dropAnchor": point(xy), "angleDegrees": angle}

    lead, lower = grip[:2], grip[2:]
    rear_carry = action in ("idle", "walk", "death") or index == 0 or index == len(CLIPS[action][1])-1
    if action in ("walk", "death"):
        lead, lower = lower, lead
    angle = math.degrees(math.atan2(lead[0]-lower[0], lower[1]-lead[1]))
    flip = lead[0] > GROUND[0] if rear_carry else index < 3 or index >= 5 or action == "cast"
    gear = mount(weapon, pivot, lead, angle, flip)
    # The longest spread requires more of the shaft below the lead grip.
    assert math.dist(lead, lower) <= weapon.height-pivot[1]-1
    cuffs = body.copy()
    for x,y in (lead, lower):
        for py in range(y-2,y+3):
            for px in range(x-2,x+3):
                r,g,b,a = body.getpixel((px,py))
                if a and r >= 120 and g >= 89 and b >= 87:
                    gear.putpixel((px,py), (r,g,b,a))
                    cuffs.putpixel((px,py), (0,0,0,0))
    return cuffs, gear, {"leadGrip": point(lead), "lowerGrip": point(lower),
                         "angleDegrees": round(angle, 2), "flipX": flip}


def reflected_grip(grip):
    data = {**grip, "angleDegrees": -grip["angleDegrees"]}
    for key in ("leadGrip", "lowerGrip", "dropAnchor"):
        if key in data:
            p = data[key]
            data[key] = {"x": CELL-1-p["x"], "y": p["y"]}
    if "flipX" in data:
        data["flipX"] = not data["flipX"]
    return data


def build_effects():
    output = OUT/"skills"
    output.mkdir(parents=True, exist_ok=True)
    effects = {}
    previews = {}
    for name, (fx, start_frame, maximum, scale) in FX.items():
        folder = SOURCE/"pixelfx"/fx
        meta = read(folder/(folder.name+".json"))
        source_meta = meta["meta"]["pixelfx"]
        png = rgba(folder/(folder.name+".png"))
        frames = []
        duration = []
        # Retain transparent breath and residual wisps without importing stock characters.
        entries = meta["frames"][:maximum]
        for index, entry in enumerate(entries):
            cell = entry["frame"]
            frame = png.crop((cell["x"], cell["y"], cell["x"]+cell["w"], cell["y"]+cell["h"]))
            remaining = len(entries)-1-index
            if maximum < len(meta["frames"]) and remaining < 5:
                frame.putalpha(frame.getchannel("A").point(lambda a: round(a*remaining/5)))
            frames.append(frame)
            duration.append(entry["duration"])
        w,h = frames[0].size
        cols = 8
        packed = blank((cols*w, math.ceil(len(frames)/cols)*h))
        for i, frame in enumerate(frames):
            packed.paste(frame, (i%cols*w, i//cols*h))
        file = f"{name}.png"
        packed.save(output/file)
        anchor = source_meta["pivot"]
        effects[name] = {
            "source": f"PIXELFX / {fx}", "file": f"skills/{file}",
            "frameSize": {"width": w, "height": h}, "frames": len(frames),
            "columns": cols, "durationMs": duration, "playback": "once",
            "groundAnchor": point(anchor), "startFrame": start_frame, "scale": scale,
        }
        previews[name] = frames
    (output/"effects.json").write_text(json.dumps(effects, indent=2)+"\n", encoding="utf-8")
    return effects, previews


def draw_review(bodies, gear, effects, effect_frames):
    size = (774, 362)
    clips_to_effects = {
        "attack": ("scythe-sweep",), "blood-harvest": ("blood-harvest",),
        "executioners-mark": ("executioners-mark","execution-hook"), "cast": ("cast-charge",),
    }
    names = {"idle":"Idle", "walk":"Walk", "attack":"Scythe Sweep",
             "blood-harvest":"Blood Harvest", "executioners-mark":"Executioner's Mark",
             "cast":"Cast", "death":"Death"}

    def compose(action, i, elapsed=0, with_fx=True):
        bg = Image.new("RGBA", size, "#232733")
        draw = ImageDraw.Draw(bg)
        draw.text((14,9), "Reaper · Hexblade", font=font(20), fill="#f4e6e5")
        draw.text((14,35), names[action], font=font(14), fill="#cabecb")
        for r, face in enumerate(DIRECTIONS):
            x, y = 100+191*r, 165
            draw.rounded_rectangle((x-90,60,x+90,330),6,fill="#313749")
            draw.text((x-9,63), face.upper(), font=font(13), fill="#d5cbda")
            for equipped, anchor_y in ((True, y),(False, y+137)):
                sprite = bodies[action][r][i].copy()
                if equipped:
                    sprite = gear[action][r][i][0].copy()
                    sprite.alpha_composite(gear[action][r][i][1])
                pic = sprite.resize((176,176), Image.Resampling.NEAREST)
                bg.alpha_composite(pic, (x-2*GROUND[0],anchor_y-2*GROUND[1]))
                if equipped and with_fx:
                    for effect in clips_to_effects.get(action, ()):
                        meta = effects[effect]
                        cue = sum(CLIPS[action][1][:meta["startFrame"]])
                        if elapsed < cue:
                            continue
                        frames = effect_frames[effect]
                        idx = (elapsed-cue)//meta["durationMs"][0]
                        if idx >= len(frames):
                            continue
                        factor = 2 * meta["scale"]
                        fx = frames[idx]
                        px = round(factor*meta["groundAnchor"]["x"])
                        py = round(factor*meta["groundAnchor"]["y"])
                        fx = fx.resize((round(fx.width*factor),round(fx.height*factor)), Image.Resampling.NEAREST)
                        if face in ("sw","nw"):
                            fx = mirror(fx)
                            px = fx.width-1-px
                        target = 23 if effect in ("executioners-mark", "execution-hook") else 0
                        xoff = target if face in ("se","ne") else -target
                        bg.alpha_composite(fx, (x+xoff-px,anchor_y-py))
            draw.text((x-30,190), "Equipped", font=font(13),fill="#d5cbda")
            draw.text((x-34,315), "Weaponless", font=font(13),fill="#d5cbda")
        return bg.convert("RGB")

    compose("idle",0,with_fx=False).save(KIT/"reaper-preview.png")
    frames = []
    times = []
    for action, (_, durations, playback, _) in CLIPS.items():
        repeats = 2 if playback == "loop" else 1
        boundaries = np.cumsum(durations)
        total = max(1,int(boundaries[-1]))
        fx_end = max([0, *[
            sum(durations[:effects[name]["startFrame"]])+sum(effects[name]["durationMs"])
            for name in clips_to_effects.get(action, ())
        ]])
        end = max(total*repeats, fx_end) + (800 if playback == "hold-last" else 200)
        for elapsed in range(0, end, 70):
            clock = elapsed%total if playback == "loop" else min(elapsed,total)
            idx = min(len(durations)-1,int(np.searchsorted(boundaries, clock, side="right")))
            frames.append(compose(action,idx,elapsed))
            times.append(70)
    # One shared palette avoids colour shimmer as the cloth moves.
    palette_src = Image.new("RGB", (size[0],size[1]*8))
    for j,image in enumerate(frames[::max(1,len(frames)//7)][:8]):
        palette_src.paste(image,(0,j*size[1]))
    palette = palette_src.quantize(colors=256)
    frames = [frame.quantize(palette=palette,dither=Image.Dither.NONE) for frame in frames]
    frames[0].save(KIT/"reaper-animation-preview.gif", save_all=True,
                   append_images=frames[1:], duration=times, loop=0, disposal=2)


def draw_walk_review(rows):
    images = []
    times = []
    durations = CLIPS["walk"][1]
    for step in range(18):
        screen = Image.new("RGBA", (600, 422), "#232733")
        draw = ImageDraw.Draw(screen)
        draw.text((13, 8), "Reaper · Four-direction walk", font=font(20), fill="#f4e6e5")
        for row, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            left, top = 10+(row%2)*296, 42+(row//2)*187
            draw.rounded_rectangle((left, top, left+284, top+176), 6, fill="#313749")
            draw.text((left+12, top+8), DIRECTIONS[row].upper(), font=font(14), fill="#d5cbda")
            cx, cy = left+142, top+118
            for i in (-27, 0, 27):
                draw.line((cx-105, cy-52*sy*sx+i, cx+105, cy+52*sy*sx+i), fill="#505a70")
            x = cx+5*sx*(step-9)
            y = cy+round(2.5*sy*(step-9))
            draw.ellipse((x-16, y-4, x+16, y+4), fill="#222839")
            cuff, gear = rows[row][step % len(durations)]
            sprite = Image.alpha_composite(cuff, gear).resize((2*CELL, 2*CELL), Image.Resampling.NEAREST)
            screen.alpha_composite(sprite, (x-2*GROUND[0], y-2*GROUND[1]))
        images.append(screen.convert("RGB"))
        times.append(durations[step % len(durations)])
    images[0].save(KIT/"reaper-walk-preview.gif", save_all=True,
                   append_images=images[1:], duration=times, loop=0, disposal=2)


def build():
    OUT.mkdir(parents=True, exist_ok=True)
    values = read(SOURCE/"grips.json")
    weapon,pivot = scythe_sprite()
    weapon.save(OUT/"crescent-war-scythe.png")
    frames = {}
    bodies = {}
    equipped = {}
    clips = {}
    ready_rows = register(CLIPS["idle"][0],4,{},"idle")
    for action,(source,times,playback,cue) in CLIPS.items():
        poses = register(source,len(times),{},action)
        grips = values[action]
        if action == "walk":
            poses, grips = gunner_walk(poses, grips, times)
        if action in ("attack","blood-harvest","executioners-mark","cast"):
            for r in range(2):
                poses[r][0] = ready_rows[r][0]
                poses[r][-1] = ready_rows[r][0]
                grips[r][0] = values["idle"][r][0]
                grips[r][-1] = values["idle"][r][0]
        pairs = [[pack_grips(pose,weapon,pivot,g,action,i)
                  for i,(pose,g) in enumerate(zip(row,points,strict=True))]
                 for row,points in zip(poses,grips,strict=True)]
        body_rows = facing_rows(*poses)
        cuff_rows = facing_rows(*[[item[0] for item in row] for row in pairs])
        gear_rows = facing_rows(*[[item[1] for item in row] for row in pairs])
        for label, images in (("body",body_rows),("cuff",cuff_rows),("hand-scythe",gear_rows)):
            atlas(images).save(OUT / f"reaper-{label}-{action}-4dir.png")
        bodies[action] = body_rows
        equipped[action] = [list(zip(cuff,gear,strict=True)) for cuff,gear in zip(cuff_rows,gear_rows,strict=True)]
        for direction,row in zip(DIRECTIONS, (0,0,1,1), strict=True):
            data = [item[2] for item in pairs[row]]
            frames.setdefault(direction,{})[action] = list(map(reflected_grip,data)) if direction in ("sw","nw") else data
        clips[action] = {"framesPerDirection": len(times), "durationMs": times, "playback": playback}
        if cue:
            clips[action][cue[0]] = cue[1]
        if action == "cast":
            clips[action]["effect"] = "cast-charge"
    effects,effect_frames = build_effects()
    manifest = {
        "id": "reaper", "name": "Reaper", "class": "Hexblade", "role": "melee",
        "rangeTiles": 1.5, "attributes": ["str","agi","luk"],
        "frameSize": {"width": CELL, "height": CELL}, "groundAnchor": point(GROUND),
        "rowOrder": DIRECTIONS, "clips": clips,
        "bodySheetPattern": "reaper-body-{action}-4dir.png",
        "equippedBodySheetPattern": "reaper-cuff-{action}-4dir.png",
        "equipmentSheetPattern": "reaper-hand-scythe-{action}-4dir.png",
        "weapon": {"name": "Crescent War-Scythe", "file": "crescent-war-scythe.png",
                   "leadPivot": point(pivot), "hands": 2},
        "frames": frames,
        "skills": {
            "scythe-sweep": {"kind": "basic", "clip": "attack", "effect": "scythe-sweep",
                            "description": "Physical strike on the primary target with a narrow cleave."},
            "blood-harvest": {"kind": "active", "clip": "blood-harvest", "effect": "blood-harvest",
                              "description": "Hits all enemies in reach and heals for a portion of damage dealt per target."},
            "executioners-mark": {"kind": "active", "clip": "executioners-mark",
                                   "effects": ["executioners-mark","execution-hook"], "bonusBelowHpFraction": 0.5,
                                   "description": "An overhead hook that deals bonus damage below half health."},
            "grim-momentum": {"kind": "passive", "effect": "grim-momentum", "trigger": "critical-hit",
                              "description": "Critical hits refund part of both active skill cooldowns."},
        },
        "effects": effects,
    }
    (OUT/"animation-and-equipment.json").write_text(json.dumps(manifest,indent=2)+"\n", encoding="utf-8")
    draw_review(bodies,equipped,effects,effect_frames)
    draw_walk_review(equipped["walk"])
    with ZipFile(KIT/"reaper-modular-kit.zip","w",ZIP_DEFLATED) as archive:
        for path in sorted(OUT.rglob("*")):
            if path.is_file():
                archive.write(path,path.relative_to(KIT))
        for name in ("reaper-preview.png","reaper-animation-preview.gif","reaper-walk-preview.gif","README.md"):
            path = KIT/name
            if path.exists():
                archive.write(path,name)
        archive.write(SOURCE/"pixelfx/LICENSE.txt","PIXELFX-LICENSE.txt")


if __name__ == "__main__":
    build()
