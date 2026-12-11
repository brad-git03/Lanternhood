"""Pack Basilisk key poses into the existing four-direction monster kit."""

import json
import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
FOLDER = ROOT / "assets/monsters/two-headed-serpent"
MANIFEST = FOLDER / "serpent-animation.json"
SIZE, GROUND = 96, 90
FACINGS = ("se", "sw", "nw", "ne")
CLOCKS = ("5 o'clock", "7 o'clock", "11 o'clock", "1 o'clock")


def deform(pose, rise=0, lean=0, ripple=0, phase=0):
    """Move the necks and coil in opposite phases while holding the ground line."""
    frame = Image.new("RGBA", pose.size)
    for y in range(SIZE):
        height = max(0, (GROUND - y) / GROUND)
        source_y = round(GROUND - (GROUND - y) / (1 + rise / 80))
        if not 0 <= source_y < SIZE:
            continue
        wave = ripple * math.sin(height * 7 - phase) * math.sin(height * math.pi)
        shift = round(lean * height + wave)
        frame.paste(pose.crop((0, source_y, SIZE, source_y + 1)), (shift, y))
    return frame


def clips(neutral, windup, lunge, fallen, forward):
    idle = [neutral, deform(neutral, 1, -forward), deform(neutral, 2, -2 * forward),
            deform(neutral, 1, -forward, 1, math.pi)]
    walk = []
    for i in range(8):
        phase = i * math.tau / 8
        walk.append(deform(neutral, round(2 * math.sin(phase)), 4 * forward,
                           4 * forward, phase))
    attack = [
        neutral, deform(neutral, 3, -4 * forward),
        deform(windup, 3, -6 * forward), deform(windup, -4, 4 * forward),
        lunge, deform(lunge, -3, forward), deform(lunge, 4, -4 * forward),
        deform(neutral, -5, 3 * forward), neutral,
    ]
    cast = [
        neutral, deform(neutral, 2, -2 * forward),
        deform(windup, 2, -4 * forward), deform(windup, 4, -5 * forward),
        deform(windup, 5, -5 * forward, 1), deform(windup, 3, -4 * forward),
        deform(windup, 1, -2 * forward), deform(lunge, 5, -3 * forward), lunge,
    ]
    death = [
        neutral, deform(neutral, -4, -7 * forward),
        deform(neutral, -12, -6 * forward), deform(lunge, -15, -3 * forward),
        deform(lunge, -24, 2 * forward), deform(fallen, 4, 2 * forward), fallen,
    ]
    return {"idle": idle, "walk": walk, "attack": attack, "cast": cast, "death": death}


def preview(rows, timing):
    labels = ("Idle", "Slither", "Bite", "Cast", "Defeated")
    actions = tuple(rows[0])
    cell = SIZE * 2 + 8
    canvas = Image.new("RGBA", (cell * 5, 66 + cell * 4), "#161d28")
    draw = ImageDraw.Draw(canvas)
    draw.text((12, 8), "THE LAST LANTERN  /  BASILISK", fill="#e6d2a1")
    for c, label in enumerate(labels):
        draw.text((c * cell + 10, 28), label, fill="#cad6dc")
    for r, (facing, clock) in enumerate(zip(FACINGS, CLOCKS)):
        y = 48 + r * cell
        for c in range(5):
            x = c * cell
            draw.rectangle((x + 3, y, x + cell - 4, y + cell - 3), fill="#222d3b")
            draw.text((x + 9, y + 5), f"{facing.upper()} / {clock}", fill="#acbfd1")
    phases = [(action, index) for action in actions for index in range(len(rows[0][action]))]
    hold_frames = (0, 1, 4, 4, 6)

    def render(poses):
        image = canvas.copy()
        for r, row in enumerate(rows):
            for c, (action, index) in enumerate(zip(actions, poses)):
                sprite = row[action][index].resize((SIZE * 2, SIZE * 2), Image.Resampling.NEAREST)
                image.alpha_composite(sprite, (c * cell + 4, r * cell + 54))
        return image

    contact_sheet = render(hold_frames)
    contact_sheet.save(FOLDER / "basilisk-preview.png")
    palette = contact_sheet.convert("RGB").quantize()
    # Show one clip at a time so motion is easy to judge in all four rows.
    frames = []
    delays = []
    for action, index in phases:
        column = actions.index(action)
        poses = list(hold_frames)
        poses[column] = index
        frame = render(poses)
        ImageDraw.Draw(frame).rectangle(
            (column * cell + 3, 43, (column + 1) * cell - 4, 45), fill="#d0a660",
        )
        frames.append(frame.convert("RGB").quantize(palette=palette, dither=Image.Dither.NONE))
        delays.append(timing[action]["durationMs"][index] or 850)
    frames[0].save(FOLDER / "serpent-boss-preview.gif", save_all=True,
                   append_images=frames[1:], duration=delays, loop=0, disposal=1, optimize=True)


def main():
    kit = json.loads(MANIFEST.read_text(encoding="utf-8"))
    key = Image.open(FOLDER / "basilisk-key-poses.png").convert("RGBA")
    assert key.size == (SIZE * 4, SIZE * 4)
    assert kit["rowOrder"] == list(FACINGS)
    rows = []
    for r, facing in enumerate(FACINGS):
        keys = [key.crop((c * SIZE, r * SIZE, (c + 1) * SIZE, (r + 1) * SIZE))
                for c in range(4)]
        rows.append(clips(*keys, forward=1 if facing in ("se", "ne") else -1))

    for action, frames in rows[0].items():
        assert len(frames) == kit["clips"][action]["framesPerDirection"]
        sheet = Image.new("RGBA", (SIZE * len(frames), SIZE * len(rows)))
        for r, row in enumerate(rows):
            for c, frame in enumerate(row[action]):
                bounds = frame.getbbox()
                assert bounds and bounds[0] > 0 and bounds[2] < SIZE, (FACINGS[r], action, c, bounds)
                sheet.paste(frame, (c * SIZE, r * SIZE))
        sheet.save(FOLDER / kit["sheetPattern"].format(action=action))

    # The card uses the same front three-quarter art as the in-game idle.
    portrait = rows[0]["idle"][0]
    portrait.resize((SIZE * 4, SIZE * 4), Image.Resampling.NEAREST).save(
        ROOT / "assets/cards/two-headed-serpent.png",
    )
    preview(rows, kit["clips"])


if __name__ == "__main__":
    main()
