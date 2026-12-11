"""Paint deterministic 64 × 32 isometric terrain frames for the three overworld maps."""
from pathlib import Path
from random import Random

from PIL import Image, ImageDraw

MAPS = Path(__file__).resolve().parents[1] / "assets" / "maps"
WIDTH, HEIGHT = 64, 32
SURFACE = 128

# The rows follow HOME_TILE_ROWS and terrainRows in the game.
TERRAIN = {
    "emberstead": [
        ("lanternhold", "grass", (54, 62, 46)), ("lanternhold", "flagstone", (91, 100, 106)),
        ("emberstead", "planks", (99, 73, 53)), ("gloamroot-forest", "gravel", (82, 76, 62)),
    ],
    "lanternhold": [
        ("lanternhold", "cobble", (91, 90, 88)), ("lanternhold", "grass", (68, 73, 47)),
        ("lanternhold", "earth", (83, 67, 53)),
    ],
    "gloamroot-forest": [
        ("gloamroot-forest", "gravel", (74, 78, 72)), ("gloamroot-forest", "grass", (43, 63, 56)),
        ("gloamroot-forest", "moss", (45, 70, 61)),
    ],
}


def shade(color, amount):
    return tuple(max(0, min(255, channel + amount)) for channel in color)


def timber_surface(base, rng):
    image = Image.new("RGB", (SURFACE, SURFACE), base)
    draw = ImageDraw.Draw(image)
    course, length = 16, 96
    for y in range(0, SURFACE, course):
        start = -length // 2 if (y // course) % 2 else 0
        for x in range(start, SURFACE, length):
            color = shade(base, rng.randint(-12, 12))
            right, bottom = x + length - 1, y + course - 1
            draw.rectangle((x, y, right, bottom), fill=shade(color, -24))
            draw.rectangle((x + 1, y + 1, right - 1, bottom - 1), fill=color)
            draw.line((x + 2, y + 1, right - 2, y + 1), fill=shade(color, 22), width=2)
            for _ in range(11):
                u = rng.randint(x + 3, right - 4)
                v = rng.randint(y + 4, bottom - 3)
                draw.line((u, v, min(right - 3, u + rng.randint(5, 18)), v + rng.randrange(2)),
                          fill=shade(color, rng.choice((-14, -8, 11))))
    return image


def material_surface(source, kind, palette, rng):
    if kind == "planks":
        return timber_surface(palette, rng)
    with Image.open(MAPS / source / "materials" / f"{kind}.png") as image:
        x = rng.randrange(image.width - SURFACE + 1)
        y = rng.randrange(image.height - SURFACE + 1)
        patch = image.crop((x, y, x + SURFACE, y + SURFACE))
    return Image.blend(patch, Image.new("RGB", patch.size, palette), 0.22)


def isometric_frame(surface):
    # Project at double size so downsampling averages fine surface detail.
    scale = SURFACE / 2
    frame = surface.transform(
        (WIDTH * 2, HEIGHT * 2), Image.Transform.AFFINE,
        (scale / WIDTH, scale / HEIGHT, -scale,
         -scale / WIDTH, scale / HEIGHT, scale),
        Image.Resampling.BICUBIC,
        fillcolor=surface.getpixel((SURFACE // 2, SURFACE // 2)),
    ).resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
    mask = Image.new("L", (WIDTH, HEIGHT))
    draw = ImageDraw.Draw(mask)
    for y in range(HEIGHT):
        half_span = 2 * min(y, HEIGHT - 1 - y) + 1
        draw.line((WIDTH // 2 - half_span, y, WIDTH // 2 + half_span - 1, y), fill=255)
    frame.putalpha(mask)
    return frame


def main():
    for location, rows in TERRAIN.items():
        sheet = Image.new("RGBA", (WIDTH * 4, HEIGHT * len(rows)))
        for row, (source, kind, palette) in enumerate(rows):
            for variant in range(4):
                rng = Random(f"{location}/{kind}/{variant}")
                material = material_surface(source, kind, shade(palette, rng.randint(-4, 4)), rng)
                sheet.paste(isometric_frame(material), (variant * WIDTH, row * HEIGHT))
        sheet.save(MAPS / location / "tileset-detail.png", optimize=True)


if __name__ == "__main__":
    main()
