"""Register authored idle poses, rebuild equipment layers, and export the preview."""

import json
from pathlib import Path
from statistics import median
from zipfile import ZIP_DEFLATED, ZipFile

from PIL import Image, ImageDraw

from build_ninja_assets import ROOT, canvas, font, nearest

BASE = ROOT / "assets/characters"
IDLES = {
    "lantern-warden": ((48, 48), [260, 140, 200, 140]),
    "crimson-knight": ((48, 48), [260, 140, 200, 140]),
    "wizard": ((48, 48), [300, 150, 250, 150]),
    "priest": ((48, 48), [330, 170, 245, 170]),
    "bard": ((48, 48), [230, 125, 190, 125]),
    "rogue": ((48, 48), [285, 130, 210, 130]),
    "merchant": ((64, 64), [280, 150, 225, 150]),
    "archer": ((48, 48), [240, 140, 220, 140]),
    "miner": ((48, 48), [270, 145, 210, 145]),
    "farmer": ((48, 48), [280, 150, 205, 150]),
    "fisherman": ((80, 64), [340, 170, 240, 170]),
}


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def update_archive(path, files):
    updates = {f.name:f for f in files}
    temp = path.with_suffix(".zip.tmp")
    with ZipFile(path) as current, ZipFile(temp, "w", ZIP_DEFLATED) as out:
        for entry in current.infolist():
            source = updates.get(Path(entry.filename).name)
            out.writestr(entry, source.read_bytes() if source else current.read(entry))
    temp.replace(path)


def rebuild_catalog_gear(key):
    from generate_weapon_sheets import describe, list_weapons, render, sheet_names

    desc = describe(key)
    desc["clips"] = {"idle": 4}
    weapons, _ = list_weapons(desc)
    outputs = []
    for weapon in weapons:
        paths = sheet_names(desc, weapon["id"])
        if paths is None:
            continue
        art = {slot: Image.open(ROOT/file).convert("RGBA") for slot, file in weapon["art"].items()}
        overlays, warnings = render(desc, art)
        if warnings:
            print(key, weapon["id"], *warnings, sep="\n")
        target = ROOT/paths["idle"]
        targets = {"combined": target}
        if desc["prebaked"]:
            for slot, pattern in desc["outputs"].items():
                if slot != "combined":
                    targets[slot] = target.parent/pattern.format(action="idle")
        for slot, path in targets.items():
            overlays["idle"][slot].save(path)
            outputs.append(path)
    return outputs


def build_warden_idle():
    """Register the approved painted poses and reattach each catalog sword."""
    key = "lantern-warden"
    folder = BASE/key
    location = folder/"modular"
    with Image.open(folder/"source/redrawn-idle-atlas.png") as im:
        source = im.convert("RGBA")
    source.putalpha(source.getchannel("A").point(lambda a:255 if a>=178 else 0))
    columns = (0,440,874,1310,1774)
    rows = []
    for top,bottom in ((0,440),(440,887)):
        cells = [source.crop((left,top,right,bottom)) for left,right in zip(columns,columns[1:])]
        rows.append([cell.crop(cell.getbbox()) for cell in cells])
    scale = 36/median(cell.height for row in rows for cell in row)
    poses = []
    for row in rows:
        registered = []
        for cell in row:
            w,h = round(cell.width*scale), round(cell.height*scale)
            pose = canvas()
            pose.alpha_composite(cell.resize((w,h),Image.Resampling.NEAREST),(24-w//2,45-h))
            registered.append(pose)
        poses.append(registered)
    se,ne = poses
    flip = lambda row:[pose.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for pose in row]
    atlas = canvas(192,192)
    for row,frames in enumerate((se,flip(se),flip(ne),ne)):
        for col,pose in enumerate(frames):
            atlas.paste(pose,(col*48,row*48))
    path = location/"lantern-warden-body-idle-4dir.png"
    atlas.save(path)

    front = [(18,34,132),(18,34,126),(19,34,123),(18,34,130)]
    rear = [(32,36,46),(33,36,42),(33,34,37),(33,35,43)]
    meta = location/"weapon-grips.json"
    kit = read(meta)
    for direction,grips in (("se",front),("sw",front),("ne",rear),("nw",rear)):
        mirrored = direction in ("sw","nw")
        kit["frames"][direction]["idle"] = [
            {"x":47-x if mirrored else x,"y":y,"angleDegrees":-angle if mirrored else angle,
             "flipX":mirrored} for x,y,angle in grips
        ]
    write(meta,kit)

    rebuild_catalog_gear(key)
    update_archive(location/"lantern-warden-modular-kit.zip",[path,meta])
    return path


FACING = ("se", "sw", "nw", "ne")


def open_rgba(path):
    with Image.open(path) as image:
        return image.convert("RGBA")


def base_facing(direction):
    return "se" if direction in ("se", "sw") else "ne"


def reflected(direction):
    return direction in ("sw", "nw")


def save_poses(path, poses):
    w, h = poses["se"][0].size
    sheet = canvas(4*w, 4*h)
    for row, direction in enumerate(FACING):
        for column, pose in enumerate(poses[base_facing(direction)]):
            if reflected(direction):
                pose = pose.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            sheet.paste(pose, (column*w, row*h))
    sheet.save(path)
    return path


def register_atlas(folder, size, config):
    source = open_rgba(folder/"source/redrawn-idle-atlas.png")
    source.putalpha(source.getchannel("A").point(lambda a: 255 if a >= config.get("alpha", 185) else 0))
    columns = config.get("columns", [round(i*source.width/4) for i in range(5)])
    rows = config.get("rows", [0, round(source.height/2), source.height])
    cells = {}
    for direction, top, bottom in zip(("se", "ne"), rows, rows[1:]):
        cells[direction] = []
        for left, right in zip(columns, columns[1:]):
            cell = source.crop((left, top, right, bottom))
            cells[direction].append(cell.crop(cell.getbbox()))
    scale = config["height"]/median(cell.height for row in cells.values() for cell in row)
    ground_x, ground_y = config["ground"]
    poses = {}
    for direction, row in cells.items():
        poses[direction] = []
        for i, cell in enumerate(row):
            w, h = round(cell.width*scale), round(cell.height*scale)
            sprite = cell.resize((w, h), Image.Resampling.NEAREST)
            foot_center = (w-1)/2
            if config.get("centerOnFeet"):
                left, _, right, _ = sprite.crop((0, h-5, w, h)).getbbox()
                foot_center = (left+right-1)/2
            dx, dy = config.get("nudge", {}).get(direction, [(0, 0)]*4)[i]
            pose = canvas(*size)
            x, y = round(ground_x-foot_center)+dx, ground_y-h+dy
            assert 0 <= x and x+w <= size[0] and 0 <= y and y+h <= size[1], folder
            pose.alpha_composite(sprite, (x, y))
            poses[direction].append(pose)
    return poses


def cursor(point, width, mirror):
    x, y = point
    return {"x": width-1-x if mirror else x, "y": y}


def reanchor(table, points, width):
    for direction in FACING:
        template = table[direction]["idle"][0]
        frames = []
        for point in points[base_facing(direction)]:
            at = cursor(point, width, reflected(direction))
            dx, dy = at["x"]-template["x"], at["y"]-template["y"]
            grip = {**template, **at}
            for key in ("spellOrigin", "bladeTip"):
                if key in grip:
                    grip[key] = {"x": template[key]["x"]+dx, "y": template[key]["y"]+dy}
            frames.append(grip)
        table[direction]["idle"] = frames


def remove_hand(cuff, point):
    x, y = point
    for py in range(y-2, y+3):
        for px in range(x-2, x+3):
            r, g, b, a = cuff.getpixel((px, py))
            # Remove the palm highlights that the equipped layer supplies.
            if a and max(r, g, b) >= 88 and r >= b+4 and r >= g-9:
                cuff.putpixel((px, py), (0, 0, 0, 0))


def build_merchant_gear(folder, location, poses, config, kit, clip):
    from build_merchant_assets import fit_gear, mirror_metadata

    variants = [(location/"merchant-greataxe.png", location/"merchant-hand-axe-idle-4dir.png", None)]
    for path in sorted(folder.glob("weapons/*/weapon.json")):
        data = read(path)
        overlay = data["overlays"]["idle"]
        overlay.update(clip)
        write(path, data)
        variants.append((path.parent/data["art"]["main"], path.parent/overlay["files"]["main"], path))
    sockets = kit["weapon"]
    pivot, tip = (tuple(sockets[name][axis] for axis in ("x", "y")) for name in ("leadGrip", "strikeTip"))
    outputs = []
    for weapon_path, overlay_path, manifest in variants:
        gear, cuffs = {}, {}
        metadata = {}
        weapon = open_rgba(weapon_path)
        head = weapon.getchannel("A")
        for direction, frames in poses.items():
            gear[direction], cuffs[direction], metadata[direction] = [], [], []
            for i, body in enumerate(frames):
                pose = {"lead": config["grips"][direction][i],
                        "lower": config["offhand"][direction][i], "behind": direction == "ne"}
                cuff, axe, _, _, grip = fit_gear(body, pose, weapon, pivot, tip, head)
                gear[direction].append(axe)
                cuffs[direction].append(cuff)
                metadata[direction].append(grip)
        outputs.append(save_poses(overlay_path, gear))
        if manifest is None:
            outputs.append(save_poses(location/"merchant-cuff-idle-4dir.png", cuffs))
            for direction in FACING:
                grips = metadata[base_facing(direction)]
                kit["frames"][direction]["idle"] = list(map(mirror_metadata, grips)) if reflected(direction) else grips
    return outputs


def build_archer_gear(folder, poses, cuffs_path, config, clip):
    # Keep the original hand, bow and string pixels as a one-frame reference per bow.
    paths = sorted(path for path in folder.rglob("*bow-idle-4dir.png") if "source" not in path.parts)
    original_wrist = {"se": (31, 35), "ne": (31, 35)}
    w, h = poses["se"][0].size
    outputs = []
    for path in paths:
        relative = path.relative_to(folder)
        seed = folder/"source/idle-bows"/relative
        if not seed.exists():
            old = open_rgba(path)
            first_column = old.crop((0, 0, w, 4*h))
            seed.parent.mkdir(parents=True, exist_ok=True)
            first_column.save(seed)
        original = open_rgba(seed)
        mounted = {}
        for row, direction in ((0, "se"), (3, "ne")):
            bow = original.crop((0, row*h, w, (row+1)*h))
            x, y = original_wrist[direction]
            mounted[direction] = []
            for px, py in config["grips"][direction]:
                frame = canvas(w, h)
                frame.alpha_composite(bow, (px-x, py-y))
                mounted[direction].append(frame)
        outputs.append(save_poses(path, mounted))
        manifest = path.parent/"weapon.json"
        if manifest.exists():
            weapon = read(manifest)
            weapon["overlays"]["idle"].update(clip)
            reanchor(weapon["equipment"]["wrist"], config["grips"], w)
            write(manifest, weapon)
    equipped = folder/"archer-idle-4dir.png"
    Image.alpha_composite(open_rgba(cuffs_path), open_rgba(folder/"archer-hand-bow-idle-4dir.png")).save(equipped)
    return [*outputs, equipped]


def build_authored_idle(key, size, timing):
    folder = BASE/key
    location = folder/"modular" if (folder/"modular").exists() else folder
    config = read(folder/"source/redrawn-idle-poses.json")
    poses = register_atlas(folder, size, config)
    main = location/f"{key}-body-idle-4dir.png"
    if not main.exists():
        main = location/f"{key}-idle-4dir.png"
    outputs = [save_poses(main, poses)]
    clip = {"framesPerDirection": 4, "durationMs": timing, "playback": "loop"}
    width = size[0]
    for path in location.glob("*animation*.json"):
        kit = read(path)
        kit["clips"]["idle"] = clip
        if key == "merchant":
            outputs.extend(build_merchant_gear(folder, location, poses, config, kit, clip))
        elif "grips" in config:
            if "frames" in kit:
                reanchor(kit["frames"], config["grips"], width)
            if "offhandFrames" in kit:
                reanchor(kit["offhandFrames"], config["offhand"], width)
            if "wrist" in kit.get("equipment", {}):
                reanchor(kit["equipment"]["wrist"], config["grips"], width)
        if "rodTip" in config:
            reanchor(kit["line"]["rodTip"], config["rodTip"], width)
        write(path, kit)
        outputs.append(path)

    if key not in ("merchant", "farmer", "fisherman"):
        cuffs = {}
        for direction, frames in poses.items():
            cuffs[direction] = []
            for i, pose in enumerate(frames):
                cuff = pose.copy()
                remove_hand(cuff, config["grips"][direction][i])
                if "offhand" in config:
                    remove_hand(cuff, config["offhand"][direction][i])
                cuffs[direction].append(cuff)
        cuffs_path = save_poses(location/f"{key}-cuff-idle-4dir.png", cuffs)
        outputs.append(cuffs_path)
        if key == "archer":
            outputs.extend(build_archer_gear(folder, poses, cuffs_path, config, clip))
        else:
            outputs.extend(rebuild_catalog_gear(key))
    for archive in location.glob("*.zip"):
        update_archive(archive, [path for path in outputs if path.parent == location])
    if key in ("bard", "merchant"):
        from build_character_outlines import GEAR, build_character

        build_character(key, GEAR[key])
    return main


def build_crimson_idle():
    from recolor_crimson import recolor_body

    source = BASE/"lantern-warden/modular"
    location = BASE/"crimson-knight/modular"
    main = location/"crimson-knight-body-idle-4dir.png"
    recolor_body(source/"lantern-warden-body-idle-4dir.png", main)
    warden = read(source/"weapon-grips.json")
    meta = location/"weapon-grips.json"
    kit = read(meta)
    kit["clips"]["idle"] = warden["clips"]["idle"]
    for direction in FACING:
        kit["frames"][direction]["idle"] = warden["frames"][direction]["idle"]
    write(meta, kit)
    rebuild_catalog_gear("crimson-knight")
    update_archive(location/"crimson-knight-modular-kit.zip", [main, meta])
    return main


def build(key, size, timing):
    if key=="lantern-warden":
        return build_warden_idle()
    if key == "crimson-knight":
        return build_crimson_idle()
    return build_authored_idle(key, size, timing)


def preview(sheets):
    labels = {
        "lantern-warden":"Lantern Warden","crimson-knight":"Crimson Knight",
        **{k:k.title() for k in IDLES if "-" not in k},
    }
    images = {k:Image.open(p).convert("RGBA") for k,p in sheets.items()}
    output=[]
    for t in range(0,2400,50):
        pic=Image.new("RGBA",(776,574),"#212530")
        d=ImageDraw.Draw(pic)
        d.text((13,10),"CHARACTER IDLES",font=font(20),fill="#e3e1dc")
        for j,(key,(size,timing)) in enumerate(IDLES.items()):
            w,h=size
            i=0
            elapsed=(t+j*89)%sum(timing)
            while elapsed>=timing[i]:
                elapsed-=timing[i]
                i+=1
            x,y=12+(j%3)*254,42+(j//3)*131
            d.rounded_rectangle((x,y,x+242,y+121),radius=5,fill="#303645")
            d.text((x+9,y+8),labels[key],font=font(15),fill="#d9dce4")
            for row in (0,3):
                cell=images[key].crop((w*i,h*row,w*(i+1),h*(row+1)))
                scaled=nearest(cell,2)
                pic.alpha_composite(scaled,(x+(65 if row==0 else 176)-scaled.width//2,y+111-round(h*.9)*2))
        output.append(pic.convert("RGB"))
    sample=Image.new("RGB",(776,574*4))
    for i,frame in enumerate(output[::12]):
        sample.paste(frame,(0,574*i))
    palette=sample.quantize(colors=256)
    indexed=[f.quantize(palette=palette,dither=Image.Dither.NONE) for f in output]
    indexed[0].save(ROOT/"previews/character-idles.gif",save_all=True,
                    append_images=indexed[1:],duration=50,loop=0,disposal=2)


if __name__ == "__main__":
    preview({key:build(key,*args) for key,args in IDLES.items()})
