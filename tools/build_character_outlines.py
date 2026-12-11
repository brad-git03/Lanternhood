"""Bake the approved inset pixel outline into the modular game sheets."""

import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "assets/characters"
OUTPUT = ROOT / "assets/generated/character-outlines"
GEAR = {
    "bard": ("hand-gear",),
    "gunner": ("hand-carbine",),
    "merchant": ("hand-axe",),
    "brawler": ("bracers",),
    "crusader": ("hand-mace", "hand-shield"),
}
INK = np.array((21, 16, 24))


def pixels(path):
    with Image.open(path) as image:
        return np.array(image.convert("RGBA"))


def contour(mask, width, height):
    # Pad every cell independently so an adjacent animation frame cannot affect its edge.
    rows, columns = np.array(mask.shape) // (height, width)
    cells = mask.reshape(rows, height, columns, width).transpose(0, 2, 1, 3)
    pad = np.pad(cells, ((0, 0), (0, 0), (1, 1), (1, 1)))
    inside = pad[..., :-2, 1:-1] & pad[..., 2:, 1:-1] & pad[..., 1:-1, :-2] & pad[..., 1:-1, 2:]
    return (cells & ~inside).transpose(0, 2, 1, 3).reshape(mask.shape)


def bake(path, size, under=None):
    original = pixels(path)
    solid = original[..., 3] >= 128
    edge = contour(solid, *size)
    strength = edge * 0.83
    if under is not None:
        outside = solid & contour(solid | under, *size)
        seam = edge & under & (original[..., 0] < 150)
        strength = np.where(outside, 0.83, np.where(seam, 0.61, 0))
    result = original.copy()
    result[..., :3] = np.rint(original[..., :3] * (1-strength[..., None]) + INK * strength[..., None])
    target = OUTPUT / path.relative_to(SOURCE)
    target.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(result).save(target)
    return solid


def build_character(name, gear_types):
    folder = SOURCE / name
    modular = folder / "modular"
    kit_path = next(path for path in modular.glob("*.json") if "animation" in path.name)
    kit = json.loads(kit_path.read_text(encoding="utf-8-sig"))
    size = kit["frameSize"]["width"], kit["frameSize"]["height"]
    for pattern in ("body", "cuff"):
        for path in modular.glob(f"{name}-{pattern}-*-4dir.png"):
            bake(path, size)
    for location in [modular, *sorted(folder.glob("**/weapons/*"))]:
        for action in kit["clips"]:
            body = modular / f"{name}-cuff-{action}-4dir.png"
            if not body.exists():
                body = modular / f"{name}-body-{action}-4dir.png"
            if not body.exists():
                continue
            under = pixels(body)[..., 3] >= 128
            for gear_type in gear_types:
                path = location / f"{name}-{gear_type}-{action}-4dir.png"
                if name == "brawler" and location.name == "blood_bracers":
                    path = location / f"blood-bracers-{action}-4dir.png"
                if path.exists():
                    under |= bake(path, size, under)
                elif location != modular:
                    default = modular / path.name
                    if default.exists():
                        under |= pixels(default)[..., 3] >= 128


if __name__ == "__main__":
    for name, gear_types in GEAR.items():
        build_character(name, gear_types)
