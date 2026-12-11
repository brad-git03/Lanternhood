"""Apply a Character Alignment JSON export to a character's default equipment."""

import argparse
from collections import defaultdict
from copy import deepcopy
from io import BytesIO
import json
import math
from pathlib import Path
import tempfile

from PIL import Image

from build_rogue_thrust_effects import rogue_thrust_sheet
from generate_weapon_sheets import ROOT, norm_grip, place_weapon
from preview_character_alignment import SUPPORTED, render_preview

HANDS = {"main": "frames", "off": "offhandFrames"}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def json_bytes(data):
    return (json.dumps(data, indent=2, ensure_ascii=False) + "\n").encode("utf-8")


def placement_key(edit):
    return edit["clip"], edit["facing"], edit["frame"], edit["hand"]


def original_pose(manifest, key):
    clip, direction, frame, hand = key
    return manifest[HANDS[hand]][direction][clip][frame]


def load_edits(path, character, manifest):
    data = read_json(path)
    if data.get("format") != "lantern-character-alignment" or data.get("version") != 1:
        raise ValueError("Choose a JSON file from Character Alignment → Export placements.")
    if data.get("character", character) != character:
        raise ValueError(f"This export belongs to {data['character']}, not {character}.")
    selected = {}
    ignored = set()
    for edit in data["placements"]:
        if edit["character"] != character:
            raise ValueError(f"This export contains placements for {edit['character']}, not {character}.")
        if edit["weapon"] != "default":
            ignored.add(edit["weapon"])
            continue
        key = placement_key(edit)
        frame = edit["frame"]
        if type(frame) is not int or frame < 0:
            raise ValueError(f"Invalid frame in {key}.")
        try:
            pose = original_pose(manifest, key)
        except (KeyError, IndexError) as error:
            raise ValueError(f"No editable grip for {key}.") from error
        if not pose or not pose.get("visible", True):
            raise ValueError(f"The equipment is hidden on {key}. Reset that edit in the editor before applying.")
        for name, limit in (("dx", 64), ("dy", 64), ("angle", 180)):
            value = edit[name]
            if type(value) not in (int, float) or not math.isfinite(value) or abs(value) > limit:
                raise ValueError(f"Invalid {name} in {key}.")
        pivot = edit.get("pivot")
        if pivot is not None and any(
            type(pivot.get(axis)) not in (int, float)
            or not math.isfinite(pivot[axis]) or abs(pivot[axis]) > 1024
            for axis in ("x", "y")
        ):
            raise ValueError(f"Invalid rotation pivot in {key}.")
        if edit["depth"] not in ("default", "front", "back"):
            raise ValueError(f"Unknown layer order in {key}.")
        if key in selected:
            raise ValueError(f"Duplicate edit for {key}.")
        selected[key] = edit
    if not selected and ignored:
        raise ValueError("This export only edits named weapons. This command applies Default equipment.")
    return selected, ignored


def apply_pose(pose, edit):
    angle = math.radians(edit["angle"])
    pivot = edit.get("pivot", pose)
    cosine, sine = math.cos(angle), math.sin(angle)

    def transform(point):
        x, y = point["x"] - pivot["x"], point["y"] - pivot["y"]
        return {
            "x": round(pivot["x"] + edit["dx"] + x * cosine - y * sine),
            "y": round(pivot["y"] + edit["dy"] + x * sine + y * cosine),
        }

    result = {**pose, **transform(pose), "angleDegrees": pose["angleDegrees"] + edit["angle"]}
    if "bladeTip" in pose:
        result["bladeTip"] = transform(pose["bladeTip"])
    if edit["depth"] != "default":
        result["behindBody"] = edit["depth"] == "back"
    return result


def rgba(path):
    with Image.open(path) as image:
        return image.convert("RGBA")


def png_bytes(image):
    output = BytesIO()
    image.save(output, format="PNG")
    return output.getvalue()


def rogue_sheets(folder, manifest, keys, edits, baseline_dir, writes):
    paths = {"combined": manifest["weaponOverlaySheetPattern"], **manifest["weaponOverlaySlots"]}
    armory = {hand: (rgba(folder / weapon["file"]), tuple(weapon["cuffPivot"][axis] for axis in ("x", "y")))
              for hand, weapon in manifest["weapons"].items()}
    cells = defaultdict(set)
    for clip, direction, frame, _ in keys:
        cells[clip].add((direction, frame))
    width, height = (manifest["frameSize"][axis] for axis in ("width", "height"))
    for clip, poses in cells.items():
        named = {hand: folder / pattern.format(action=clip) for hand, pattern in paths.items()}
        sheets = {hand: rgba(path) for hand, path in named.items()}
        originals = {}
        for hand, path in named.items():
            saved = baseline_dir / path.name
            if not saved.exists():
                writes[saved] = path.read_bytes()
            originals[hand] = rgba(saved if saved.exists() else path)
        body_path = folder / manifest["equippedBodySheetPattern"].format(action=clip)
        body = rgba(body_path)
        if any(image.size != body.size for image in sheets.values()):
            raise ValueError(f"The {clip} body and dagger sheets have different sizes.")
        for direction, frame in poses:
            x, y = frame * width, manifest["rowOrder"].index(direction) * height
            box = (x, y, x + width, y + height)
            if not any((clip, direction, frame, hand) in edits for hand in HANDS):
                for hand, sheet in sheets.items():
                    sheet.paste(originals[hand].crop(box), (x, y))
                continue
            cuff = body.crop(box)
            combined = Image.new("RGBA", (width, height))
            layers = []
            for hand in ("off", "main"):
                grip = norm_grip(original_pose(manifest, (clip, direction, frame, hand)))
                slot = "offhand" if hand == "off" else hand
                art, pivot = armory[slot]
                layer = place_weapon(art, pivot, grip, cuff, [], f"{direction} {clip} {frame + 1}")
                sheets[slot].paste(layer, (x, y))
                layers.append((grip["behindBody"], layer))
            for _, layer in sorted(layers, key=lambda item: not item[0]):
                combined.alpha_composite(layer)
            sheets["combined"].paste(combined, (x, y))
        for hand, sheet in sheets.items():
            if sheet.tobytes() != rgba(named[hand]).tobytes():
                writes[named[hand]] = png_bytes(sheet)


def commit(writes):
    originals = {path: path.read_bytes() if path.exists() else None for path in writes}
    replaced = []
    with tempfile.TemporaryDirectory(dir=ROOT) as staging:
        staged = {}
        for index, (path, content) in enumerate(writes.items()):
            temporary = Path(staging) / str(index)
            temporary.write_bytes(content)
            staged[path] = temporary
        try:
            for path, temporary in staged.items():
                path.parent.mkdir(parents=True, exist_ok=True)
                temporary.replace(path)
                replaced.append(path)
        except OSError:
            for path in reversed(replaced):
                if originals[path] is None:
                    path.unlink(missing_ok=True)
                else:
                    path.write_bytes(originals[path])
            raise


def plan(character, alignment):
    root = ROOT / "assets" / "characters" / character
    marker = root / "weapons" / "in-game.json"
    if marker.exists() and read_json(marker).get("id", "default") != "default":
        raise ValueError("Select Default equipment → Use in game in the Weapon Editor first.")
    folder = root / "modular"
    target = folder / "animation-and-equipment.json"
    baseline_dir = root / "source" / "equipment-alignment-base"
    saved_manifest = baseline_dir / target.name
    applied = baseline_dir / "applied.json"
    current = read_json(target)
    original = read_json(saved_manifest) if saved_manifest.exists() else current
    edits, ignored = load_edits(alignment, character, original)
    previous = {tuple(key) for key in read_json(applied)} if applied.exists() else set()
    affected = previous | edits.keys()
    if not affected:
        return {}, edits, ignored
    updated = deepcopy(current)
    for key in affected:
        clip, direction, frame, hand = key
        pose = original_pose(original, key)
        updated[HANDS[hand]][direction][clip][frame] = apply_pose(pose, edits[key]) if key in edits else pose
    writes = {}
    if not saved_manifest.exists():
        writes[saved_manifest] = target.read_bytes()
    if current != updated:
        writes[target] = json_bytes(updated)
    if character == "rogue":
        rogue_sheets(folder, updated, affected, edits, baseline_dir, writes)
        effects_path = folder / "skills" / "rogue-thrust-impact.png"
        effects = rogue_thrust_sheet(updated, original)
        if not effects_path.exists() or effects != effects_path.read_bytes():
            writes[effects_path] = effects
    if previous != edits.keys() or not applied.exists():
        writes[applied] = json_bytes(sorted(edits))
    return writes, edits, ignored


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("character", choices=SUPPORTED)
    parser.add_argument("--alignment", type=Path, help="export path; defaults to the character's source folder")
    parser.add_argument("--check", action="store_true", help="validate and report without writing files")
    parser.add_argument("--preview", action="store_true", help="also generate the equipped character's four-direction GIF")
    args = parser.parse_args()
    alignment = args.alignment or (
        ROOT / "assets" / "characters" / args.character / "source" / f"{args.character}-equipment-placements.json"
    )
    try:
        writes, edits, ignored = plan(args.character, alignment)
        if args.preview:
            root = ROOT / "assets" / "characters" / args.character
            target = root / f"{args.character}-alignment-preview.gif"
            writes[target] = render_preview(root / "modular", args.character, writes)
        if writes and not args.check:
            commit(writes)
    except (ValueError, TypeError, KeyError, IndexError, AttributeError, OSError) as error:
        parser.exit(1, f"{args.character}: {error}\n")
    if ignored:
        print("Skipped named weapons:", ", ".join(sorted(ignored)))
    verb = "would update" if args.check else "updated"
    print(f"{args.character}: {len(edits)} placements, {verb} {len(writes)} files.")
    for path in writes:
        print(f"  {path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
