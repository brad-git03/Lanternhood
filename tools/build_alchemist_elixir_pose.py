"""Build the four-direction drink pose from the Alchemist's existing body art."""
from pathlib import Path
import sys
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1]
out = root / "assets/characters/alchemist/modular"
source = Path(sys.argv[1]) if len(sys.argv) > 1 else out
idle = Image.open(source / "alchemist-body-idle-4dir.png").convert("RGBA")
body = Image.new("RGBA", (64 * 6, 64 * 4))
gear = Image.new("RGBA", body.size)
outline, sleeve, shade, skin = "#291d2b", "#786247", "#544336", "#c79b73"
bottle = ["#263031", "#47723b", "#a5bf48", "#eddb5c", "#fff9ba"]
positions = [(44,38),(43,34),(41,30),(40,29),(43,33),(44,38)]


def draw_flask(pen, x, y, tip):
    if not tip:
        outline_points = [(-2,-6),(2,-6),(2,-2),(4,0),(4,4),(2,6),(-3,6),(-4,4),(-4,0),(-2,-2)]
        liquid_points = [(-3,1),(3,1),(3,4),(1,5),(-2,5),(-3,4)]
    else:
        outline_points = [(-6,-3),(-4,-5),(1,-5),(3,-3),(4,-2),(6,-2),(6,1),(3,1),(2,3),(-3,4),(-6,2)]
        liquid_points = [(-5,0),(-2,-1),(3,0),(1,2),(-3,3),(-5,2)]
    return outline_points, liquid_points


for row in range(4):
    east = row in (0, 3)
    rear = row in (2, 3)
    sign = 1 if east else -1
    for i, (x, y) in enumerate(positions):
        patch = idle.crop((0, row * 64, 64, (row + 1) * 64))
        arm = ImageDraw.Draw(patch)
        x = 64 - x if not east else x
        ax, ay = (36 if east else 28), 35 if not rear else 37
        elbow = (ax + 6 * sign, ay + 3)
        wrist = (x + (-2 if 2 <= i <= 3 else -4) * sign, y + (2 if 2 <= i <= 3 else 1))
        path = [(ax, ay), elbow, wrist]
        arm.line(path, fill=outline, width=5)
        arm.line(path, fill=shade, width=3)
        arm.line([(ax, ay - 1), (elbow[0], elbow[1] - 1), (wrist[0], wrist[1] - 1)], fill=sleeve, width=2)
        arm.rectangle((wrist[0] - 1, wrist[1] - 1, wrist[0] + 1, wrist[1] + 1), fill=skin)
        body.alpha_composite(patch, (i * 64, row * 64))
        overlay = Image.new("RGBA", (64, 64))
        pen = ImageDraw.Draw(overlay)
        tipped = 2 <= i <= 3
        rim, liquid = draw_flask(pen, x, y, tipped)
        mirror = -sign if tipped else sign
        pen.polygon([(x + u * mirror, y + v) for u, v in rim], fill=bottle[1], outline=bottle[0])
        pen.polygon([(x + u * mirror, y + v) for u, v in liquid], fill=bottle[2])
        pen.line([(x-2, y+1), (x, y), (x+2, y+1)], fill=bottle[3], width=1)
        pen.point((x-1, y-2), fill=bottle[4])
        if tipped:
            pen.point((x - 5 * sign, y), fill=bottle[4])
            pen.point((x - 3 * sign, y - 4), fill=bottle[3])
        else:
            pen.line([(x-1,y-5),(x+1,y-5)], fill="#c3a567")
        gear.alpha_composite(overlay, (i * 64, row * 64))

for layer, image in (("body", body), ("hand-flask", gear)):
    image.save(out / f"alchemist-{layer}-experimental-elixir-4dir.png")
