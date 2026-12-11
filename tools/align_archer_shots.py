"""Align Archer's bow, hands, and shot sockets to the four isometric facings."""

import shutil

import numpy as np
from PIL import Image

from build_character_idles import read, write, update_archive
from build_ninja_assets import ROOT

KIT = ROOT/"assets/characters/archer"
SOURCE = KIT/"source/shot-alignment-original"
SIZE = 48
WEAPONLESS = "archer-body-attack-4dir.png"
CUFF = "archer-cuff-attack-4dir.png"
BOW = "archer-hand-bow-attack-4dir.png"


def original(path):
    """Keep the unwarped cells and sockets as reproducible input."""
    backup = SOURCE/path.relative_to(KIT)
    if not backup.exists():
        backup.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path,backup)
    return backup


def draw_axis(sockets, wrist, slope):
    nock = sockets["nock"]
    reach = wrist["x"]-nock["x"]
    return (wrist["x"]+nock["x"])/2, slope-(wrist["y"]-nock["y"])/reach


def align_point(point, center, change, fraction=1):
    return {**point, "y":round(point["y"]+(point["x"]-center)*change*fraction)}


def tilt(cell, center, change, fraction, is_bow):
    x,y = np.meshgrid(np.arange(SIZE),np.arange(SIZE))
    # Keep the head and the foot anchor registered while the two arms turn.
    weight = 1 if is_bow else np.minimum(np.clip((y-12)/9,0,1),np.clip((44-y)/12,0,1))
    src_y = np.rint(y-(x-center)*change*fraction*weight).astype(int)
    valid = (src_y>=0)&(src_y<SIZE)
    source = np.asarray(cell)
    rgba = np.zeros((SIZE,SIZE,4),dtype=np.uint8)
    rgba[valid] = source[src_y[valid],x[valid]]
    return Image.fromarray(rgba)


def mirrored(point):
    return {**point,"x":SIZE-1-point["x"]}


def build():
    main = KIT/"archer-modular-animation.json"
    kit = read(original(main))
    projectile = kit["projectile"]
    draw,release = projectile["drawIndex"],projectile["launchIndex"]
    rows = kit["rowOrder"]
    fractions = {1:.45,draw:1,release:1}
    wrist_by_direction = kit["equipment"]["wrist"]
    axes = {}
    for facing, opposite, slope in (("se","sw",.5),("ne","nw",-.5)):
        sockets = projectile["sockets"][facing]
        wrist = wrist_by_direction[facing]["attack"]
        center,change = draw_axis(sockets,wrist[draw],slope)
        axes[facing] = center,change
        nock = align_point(sockets["nock"],center,change)
        for frame,fraction in fractions.items():
            wrist[frame] = align_point(wrist[frame],center,change,fraction)
            wrist_by_direction[opposite]["attack"][frame] = mirrored(wrist[frame])
        # The arrowhead clears the bow rest by one native pixel.
        bow = wrist[draw]
        launch = wrist[release]
        tip_x = bow["x"]+1
        sockets = {
            "nock":nock,"drawBow":bow,
            "drawTip":{"x":tip_x,"y":nock["y"]+round(slope*(tip_x-nock["x"]))},
            "launch":{"x":launch["x"]+1,"y":launch["y"]},
        }
        projectile["sockets"][facing] = sockets
        projectile["sockets"][opposite] = {key:mirrored(value) for key,value in sockets.items()}
    write(main,kit)
    legacy = KIT/"archer-animation.json"
    data = read(original(legacy))
    data["projectile"] = projectile
    write(legacy,data)

    paths = [KIT/WEAPONLESS,KIT/CUFF,KIT/BOW,KIT/"skills/archer-hand-ironwood-bow-attack-4dir.png"]
    paths.extend(sorted(KIT.glob(f"weapons/*/{BOW}")))
    for path in paths:
        with Image.open(original(path)) as art:
            result = art.convert("RGBA")
        for facing, opposite in (("se","sw"),("ne","nw")):
            center,change = axes[facing]
            row = rows.index(facing)
            for frame,fraction in fractions.items():
                x,y = frame*SIZE,row*SIZE
                cell = result.crop((x,y,x+SIZE,y+SIZE))
                aligned = tilt(cell,center,change,fraction,"hand-" in path.name)
                result.paste(aligned,(x,y))
                result.paste(aligned.transpose(Image.Transpose.FLIP_LEFT_RIGHT),(x,rows.index(opposite)*SIZE))
        result.save(path)
        variant = path.parent/"weapon.json"
        if variant.exists():
            data = read(original(variant))
            for facing in rows:
                data["equipment"]["wrist"][facing]["attack"] = wrist_by_direction[facing]["attack"]
            if "projectile" in data and "sockets" in data["projectile"]:
                data["projectile"]["sockets"] = projectile["sockets"]
            write(variant,data)
    equipped = KIT/"archer-attack-4dir.png"
    with Image.open(KIT/CUFF) as cuffs, Image.open(KIT/BOW) as bows:
        Image.alpha_composite(cuffs.convert("RGBA"),bows.convert("RGBA")).save(equipped)
    pack = [main,legacy,equipped,*paths]
    for archive in KIT.glob("*.zip"):
        update_archive(archive,[file for file in pack if file.parent in (KIT,KIT/"skills")])


if __name__ == "__main__":
    build()
