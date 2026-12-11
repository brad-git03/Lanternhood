"""Draw the Rogue's two-frame thrust trails at the authored dagger tips."""

from io import BytesIO
from math import hypot

from PIL import Image, ImageDraw


FRAME_SIZE = (72, 64)
HAND_STYLE = {
    "main": (-1, ("#c37d4e", "#f7cd91", "#fff3dc")),
    "offhand": (1, ("#9167c1", "#c5a6ef", "#fcf0ff")),
}


def draw_trail(pose, facing, hand, anchor, follow):
    tile = Image.new("RGBA", FRAME_SIZE)
    draw = ImageDraw.Draw(tile)
    bend, (edge, highlight, core) = HAND_STYLE[hand]
    tip = pose["bladeTip"]
    dx, dy = tip["x"] - pose["x"], tip["y"] - pose["y"]
    length = hypot(dx, dy)
    if not length or not pose.get("visible", True):
        return tile
    ux, uy = dx / length, dy / length
    sign = 1 if facing in ("se", "ne") else -1
    origin_x, origin_y = 36 - anchor["x"], 50 - anchor["y"]

    def point(forward, across):
        return (
            round(origin_x + tip["x"] + ux * forward - uy * sign * across),
            round(origin_y + tip["y"] + uy * forward + ux * sign * across),
        )

    if follow:
        draw.line([point(2, 2 * bend), point(5, bend), point(9, 0)], fill=edge)
        draw.point(point(6, bend), fill=highlight)
    else:
        outline = [(-7, 2.3 * bend), (-2, 1.4 * bend), (9, 0), (3, -1.2 * bend), (-4, .3 * bend)]
        draw.polygon([point(*vertex) for vertex in outline], fill=edge)
        draw.line([point(-4, bend), point(2, 0), point(7, 0)], fill=highlight, width=2)
        draw.line([point(0, 0), point(5, 0)], fill=core)
        draw.line([point(-4, 4 * bend), point(1, 3 * bend)], fill=highlight)
    return tile


def rogue_thrust_sheet(current, original):
    """Pack impact/fade, directions, then hands, with a second bank for named daggers."""
    width, height = FRAME_SIZE
    image = Image.new("RGBA", (2 * width, 16 * height))
    for bank, kit in enumerate((current, original)):
        main_index = kit["clips"]["attack"]["impactIndex"]
        off_index = kit["clips"]["twin-strike"]["impactIndices"][1]
        for row, facing in enumerate(kit["rowOrder"]):
            poses = (
                ("main", kit["frames"][facing]["attack"][main_index]),
                ("offhand", kit["offhandFrames"][facing]["twin-strike"][off_index]),
            )
            for grip_row, (hand, pose) in enumerate(poses):
                y = (bank * 8 + grip_row * 4 + row) * height
                for frame in range(2):
                    trail = draw_trail(pose, facing, hand, kit["groundAnchor"], follow=bool(frame))
                    image.paste(trail, (frame * width, y))
    output = BytesIO()
    image.save(output, format="PNG", optimize=True)
    return output.getvalue()
