"""Build one animated GIF per character for the sound designer (see SOUND_EFFECTS.md).

Each GIF plays the character's attacks, skills and death facing south-east at a readable zoom,
with the real per-frame timing from the kit manifests. A timeline under the sprite marks the
exact frame each sound starts on, and the sound's file name flashes when that frame plays.

    python -B tools/build_sound_previews.py            # writes sound-previews/*.gif
    python -B tools/build_sound_previews.py warden     # only the named previews

Weapons drawn at runtime (Warden sword and shield, Wizard and Priest wands, Miner pickaxe) are
placed from the same grip data as tools/generate_weapon_sheets.py, unclipped like in game.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))
import generate_weapon_sheets as weapons  # noqa: E402

OUT = ROOT / "sound-previews"
CHAR = ROOT / "assets" / "characters"
MON = ROOT / "assets" / "monsters"

BG = (24, 27, 36)
STAGE = (34, 38, 50)
FLOOR = (46, 52, 66)
TEXT = (232, 226, 210)
DIM = (140, 146, 160)
CUE = (255, 196, 64)
BAR = (70, 78, 96)
FILL = (120, 170, 220)
WIDTH = 560
PAUSE_MS = 700
HOLD_DEATH_MS = 900


def font(size: int):
    for name in ("arialbd.ttf", "arial.ttf", "DejaVuSans-Bold.ttf", "DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)


F_TITLE, F_TEXT, F_SMALL, F_CUE = font(20), font(15), font(12), font(17)


def rgba(path: Path) -> Image.Image:
    return Image.open(path).convert("RGBA")


def cell(sheet: Image.Image, index: int, w: int, h: int, row: int = 0) -> Image.Image:
    return sheet.crop((index * w, row * h, (index + 1) * w, (row + 1) * h))


# ---------------------------------------------------------------- frame sources
# A source returns (frames, durations, anchor): frames are RGBA images that share one origin,
# and anchor is the ground point inside them.

def layered(folder: Path, patterns: list[str], action: str, durations: list[int], size, anchor):
    w, h = size
    sheets = [rgba(folder / p.format(action=action)) for p in patterns]
    frames = []
    for i in range(len(durations)):
        frame = Image.new("RGBA", (w, h))
        for sheet in sheets:
            frame.alpha_composite(cell(sheet, i, w, h))
        frames.append(frame)
    return frames, durations, anchor


def manifest(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def kit_source(folder: Path, manifest_name: str, patterns: list[str]):
    data = manifest(folder / manifest_name)
    size = (data["frameSize"]["width"], data["frameSize"]["height"])
    anchor = (data["groundAnchor"]["x"], data["groundAnchor"]["y"])

    def source(action: str, sheet_action: str | None = None):
        return layered(folder, patterns, sheet_action or action, data["clips"][action]["durationMs"], size, anchor)
    return source


PAD = 40  # room around a 48 px cell for weapons that reach outside it


def runtime_source(kind: str, durations_for):
    """Warden, Wizard, Priest, Miner: body sheet plus a weapon rotated onto each frame's grip."""
    kit = weapons.describe(kind)
    kit = kit.get("kit", kit)
    slot = kit["slots"]["main"]
    art = rgba(ROOT / slot["file"])
    pivot = (slot["pivot"]["x"], slot["pivot"]["y"])
    skills = manifest(CHAR / "lantern-warden/modular/skills/skill-animations.json") if kind == "lantern-warden" else None

    def place(canvas: Image.Image, image: Image.Image, pivot_xy, grip):
        if not grip.get("visible", True):
            return
        px, py = pivot_xy
        if grip.get("flipX"):
            image = image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            px = image.width - 1 - px
        pad = 2 * (max(image.size) + 8)
        c = pad // 2
        padded = Image.new("RGBA", (pad, pad))
        padded.alpha_composite(image, (c - px, c - py))
        rotated = padded.rotate(-grip.get("angleDegrees", 0), Image.Resampling.NEAREST, center=(c + 0.5, c + 0.5))
        canvas.alpha_composite(rotated, (PAD + grip["x"] - c, PAD + grip["y"] - c))

    def source(action: str):
        count = kit["clips"][action]
        durations = durations_for(action, count)
        body = rgba(ROOT / kit["bodySheets"][action])
        grips = kit["grips"]["main"]["se"][action]
        skill = skills["clips"].get(action) if skills else None
        fx = rgba(CHAR / "lantern-warden/modular/skills" / skill["effectSheet"]) if skill else None
        shield = rgba(CHAR / "lantern-warden/modular/skills/copper-lantern-shield.png") if skill else None
        frames = []
        for i in range(count):
            frame = Image.new("RGBA", (48 + 2 * PAD, 48 + 2 * PAD))
            body_cell = cell(body, i, 48, 48)
            behind = grips[i].get("behindBody")
            if behind:
                place(frame, art, pivot, grips[i])
            frame.alpha_composite(body_cell, (PAD, PAD))
            if not behind:
                place(frame, art, pivot, grips[i])
            if skill:
                s = skill["frames"]["se"][i].get("shield")
                if s:
                    img = shield.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if s.get("flipX") else shield
                    frame.alpha_composite(img, (PAD + s["x"] - skills["shield"]["pivot"]["x"],
                                                PAD + s["y"] - skills["shield"]["pivot"]["y"]))
                ew, eh = skills["effectFrameSize"]["width"], skills["effectFrameSize"]["height"]
                frame.alpha_composite(cell(fx, i, ew, eh),
                                      (PAD + skills["effectOffset"]["x"], PAD + skills["effectOffset"]["y"]))
            frames.append(frame)
        return frames, durations, (PAD + 24, PAD + 45)
    return source


def caster_durations(kind: str):
    data = manifest(CHAR / kind / "modular/animation-and-equipment.json")
    return lambda action, count: data["clips"][action]["durationMs"]


def warden_durations(action: str, count: int):
    skills = manifest(CHAR / "lantern-warden/modular/skills/skill-animations.json")["clips"]
    if action in skills:
        return skills[action]["durationMs"]
    return [100] * count  # AGENTS.md: the Warden's base clips run at 100 ms per frame


def monster_source(name: str, prefix: str, manifest_name: str):
    folder = MON / name
    data = manifest(folder / manifest_name)
    size = (data.get("frameSize", {}).get("width", 48), data.get("frameSize", {}).get("height", 48))
    ga = data.get("groundAnchor", {"x": size[0] // 2, "y": size[1] - 3})
    anchor = (ga["x"], ga["y"])

    def source(action: str):
        return layered(folder, [prefix + "-{action}-4dir.png"], action, data["clips"][action]["durationMs"], size, anchor)
    return source, data


# ---------------------------------------------------------------- clip specs
# Each clip: title, note, source call, cues [(frame index, sound file)], optional hold
# (frame index, ms, sound) to stretch a frame, used for the Wizard's channelled casts.

def clip(title, note, frames, cues, hold=None, repeat=2):
    return {"title": title, "note": note, "frames": frames, "cues": cues, "hold": hold, "repeat": repeat}


def warden():
    src = runtime_source("lantern-warden", warden_durations)
    return "Lantern Warden", [
        clip("Sword Swing (basic attack)", "Whoosh at the start, hit on frame 3", src("attack"),
             [(0, "hero_warden_sword-swing"), (2, "hero_warden_sword-hit")]),
        clip("Tempered Strike", "Ember windup, heavy impact", src("tempered-strike"),
             [(0, "hero_warden_tempered-windup"), (4, "hero_warden_tempered-impact")]),
        clip("Sweeping Cut", "Wide arc, hits every enemy in reach", src("sweeping-cut"),
             [(3, "hero_warden_sweeping-cut")]),
        clip("Lantern Guard", "Shield rises, then blocks the next hit", src("lantern-guard"),
             [(2, "hero_warden_lantern-guard"), (3, "hero_warden_lantern-guard-block")]),
        clip("Death", "Hero falls", src("death"), [(0, "combat_hero-down")], repeat=1),
    ]


def wizard():
    src = runtime_source("wizard", caster_durations("wizard"))
    return "Wizard", [
        clip("Fireball (basic attack)", "Fireball leaves the wand on frame 3", src("cast"),
             [(2, "hero_wizard_fireball-cast")]),
        clip("Firebolt", "Channels a cast bar (2 s+), then releases a fast bolt", src("cast"),
             [(2, "hero_wizard_firebolt-cast")], hold=(1, 1600, "hero_wizard_channel (loop)"), repeat=1),
        clip("Storm Rain", "Channels (3 s+), marks a 3x3 area, then 3 hail volleys 0.29 s apart",
             src("cast"), [(2, "hero_wizard_storm-mark")], hold=(1, 1600, "hero_wizard_channel (loop)"), repeat=1),
        clip("Death", "Hero falls", src("death"), [(0, "combat_hero-down")], repeat=1),
    ]


def priest():
    src = runtime_source("priest", caster_durations("priest"))
    return "Priest", [
        clip("Sacred Spark (basic attack)", "Holy bolt leaves the wand on frame 3", src("cast"),
             [(2, "hero_priest_spark-cast")]),
        clip("Mend", "Healing mote flies to an ally (0.26 s), then lands", src("cast"),
             [(2, "hero_priest_mend-release")]),
        clip("Radiant Bolt", "Gold cross appears over the target, bolt released on frame 3", src("cast"),
             [(0, "hero_priest_radiant-windup"), (2, "hero_priest_radiant-impact (on contact)")]),
        clip("Death", "Hero falls", src("death"), [(0, "combat_hero-down")], repeat=1),
    ]


def miner():
    src = runtime_source("miner", caster_durations("miner"))
    return "Miner", [
        clip("Mining a crystal", "Pickaxe hits on frame 4; 3 hits break a crystal", src("mine"),
             [(3, "worker_miner_pick-hit")], repeat=3),
        clip("Walking", "Optional footsteps", src("walk"), [], repeat=3),
    ]


def bard():
    src = kit_source(CHAR / "bard/modular", "animation-and-equipment.json",
                     ["bard-cuff-{action}-4dir.png", "bard-hand-gear-{action}-4dir.png"])
    return "Bard", [
        clip("Sound Wave (basic attack)", "Strum releases a sonic pulse", src("attack"), [(2, "hero_bard_sound-wave")]),
        clip("Battle Song", "Party speed buff for 5 s", src("battle-song"), [(2, "hero_bard_battle-song")]),
        clip("Discord", "Sour-note projectile", src("discord"), [(2, "hero_bard_discord")]),
        clip("Death", "Hero falls", src("death"), [(0, "combat_hero-down")], repeat=1),
    ]


def merchant():
    src = kit_source(CHAR / "merchant/modular", "animation-and-equipment.json",
                     ["merchant-cuff-{action}-4dir.png", "merchant-hand-axe-{action}-4dir.png"])
    return "Merchant", [
        clip("Two-Handed Axe Swing (basic attack)", "Heavy chop lands on frame 3", src("attack"),
             [(0, "hero_merchant_axe-swing"), (2, "hero_merchant_axe-hit")]),
        clip("Appraise Weakness", "Marks the toughest enemy for 5 s", src("appraise-weakness"),
             [(2, "hero_merchant_appraise")]),
        clip("Coin Burst", "Gilded slam, coins rain, target stunned", src("coin-burst", "attack"),
             [(2, "hero_merchant_coin-burst")]),
        clip("Death", "Hero falls, the axe drops", src("death"), [(0, "combat_hero-down")], repeat=1),
    ]


def rogue():
    src = kit_source(CHAR / "rogue/modular", "animation-and-equipment.json",
                     ["rogue-cuff-{action}-4dir.png", "rogue-hand-gear-{action}-4dir.png"])
    return "Rogue", [
        clip("Dagger Slash (basic attack)", "Very fast stab", src("attack"), [(2, "hero_rogue_dagger-slash")], repeat=3),
        clip("Backstab", "Blinks behind the target, then stabs", src("backstab"),
             [(0, "hero_rogue_backstab-blink"), (2, "hero_rogue_backstab-hit")]),
        clip("Twin Strike", "Two thrusts, one sound each", src("twin-strike"),
             [(2, "hero_rogue_twin-strike"), (4, "hero_rogue_twin-strike")]),
        clip("Death", "Hero falls", src("death"), [(0, "combat_hero-down")], repeat=1),
    ]


def ninja():
    src = kit_source(CHAR / "ninja/modular", "animation-and-equipment.json",
                     ["ninja-cuff-{action}-4dir.png", "ninja-hand-shuriken-{action}-4dir.png"])
    return "Ninja", [
        clip("Shuriken Throw (basic attack)", "Shuriken released on frame 4", src("attack"),
             [(3, "hero_ninja_shuriken-throw")]),
        clip("Shuriken Fan", "Same throw, 3 shurikens at once", src("attack"), [(3, "hero_ninja_shuriken-fan")], repeat=1),
        clip("Shadow Star", "Same throw, big violet star", src("attack"), [(3, "hero_ninja_shadow-star-throw")], repeat=1),
        clip("Smoke Veil", "Puff, vanish, step back, reappear", src("smoke-veil"), [(1, "hero_ninja_smoke-veil")]),
        clip("Death", "Hero falls", src("death"), [(0, "combat_hero-down")], repeat=1),
    ]


def brawler():
    src = kit_source(CHAR / "brawler/modular", "animation-and-equipment.json",
                     ["brawler-body-{action}-4dir.png", "brawler-bracers-{action}-4dir.png"])
    return "Brawler", [
        clip("Jab Cross (basic attack)", "Two punches", src("attack"),
             [(1, "hero_brawler_punch"), (3, "hero_brawler_punch")]),
        clip("Flurry of Blows", "Three punches", src("flurry"),
             [(1, "hero_brawler_punch"), (3, "hero_brawler_punch"), (5, "hero_brawler_punch")]),
        clip("Spinning Kick", "Hits everything nearby", src("spinning-kick"), [(3, "hero_brawler_spinning-kick")]),
        clip("Counter Stance", "Instant counter-punch", src("counter"), [(1, "hero_brawler_counter")]),
        clip("Death", "Hero falls", src("death"), [(0, "combat_hero-down")], repeat=1),
    ]


def crusader():
    src = kit_source(CHAR / "crusader/modular", "animation-and-equipment.json",
                     ["crusader-body-{action}-4dir.png", "crusader-hand-mace-{action}-4dir.png",
                      "crusader-hand-shield-{action}-4dir.png"])
    return "Crusader", [
        clip("Mace Strike (basic attack)", "Mace lands on frame 4", src("attack"), [(3, "hero_crusader_mace-strike")]),
        clip("Enrage Call", "Taunt pulse", src("enrage-call"), [(4, "hero_crusader_enrage-call")]),
        clip("Judgement Smite", "Holy overhead slam", src("judgement-smite"), [(3, "hero_crusader_smite")]),
        clip("Bastion of Faith", "Golden ward forms", src("bastion-of-faith"), [(2, "hero_crusader_bastion")]),
        clip("Death", "Hero falls", src("death"), [(0, "combat_hero-down")], repeat=1),
    ]


def gunner():
    src = kit_source(CHAR / "gunner/modular", "animation-and-equipment.json",
                     ["gunner-body-{action}-4dir.png", "gunner-hand-carbine-{action}-4dir.png"])
    return "Gunner", [
        clip("Carbine Shot (basic attack)", "Fires on frame 4", src("attack"), [(3, "hero_gunner_carbine-shot")]),
        clip("Buckshot Blast", "Cone blast", src("buckshot"), [(3, "hero_gunner_buckshot")]),
        clip("Armor-Piercing Round", "Long aim, heavy shot", src("armor-piercing"), [(3, "hero_gunner_ap-round")]),
        clip("Quick Reload", "Every 4th shot", src("quick-reload"), [(3, "hero_gunner_reload")]),
        clip("Death", "Hero falls", src("death"), [(0, "combat_hero-down")], repeat=1),
    ]


def archer():
    src = kit_source(CHAR / "archer", "archer-modular-animation.json",
                     ["archer-cuff-{action}-4dir.png", "archer-hand-bow-{action}-4dir.png"])
    return "Archer (not playable yet)", [
        clip("Bow shot", "Nock on frame 3, release on frame 4", src("attack"),
             [(2, "hero_archer_bow-draw"), (3, "hero_archer_arrow-release")]),
        clip("Death", "Hero falls", src("death"), [(0, "combat_hero-down")], repeat=1),
    ]


def farmer():
    src = kit_source(CHAR / "farmer", "farmer-animation.json", ["farmer-{action}-4dir.png"])
    return "Farmer", [
        clip("Planting", "Seeds land on frame 4", src("plant"), [(3, "worker_farmer_plant")]),
        clip("Chopping", "Axe hits on frame 4", src("chop"), [(3, "worker_farmer_chop")], repeat=3),
    ]


def fisherman():
    src = kit_source(CHAR / "fisherman", "fisherman-animation.json", ["fisherman-{action}-4dir.png"])
    return "Fisherman", [
        clip("Cast", "Line released on frame 4", src("cast"), [(3, "worker_fisher_cast")]),
        clip("Waiting", "Hook in the water", src("fish"), [(0, "worker_fisher_splash")], repeat=1),
        clip("Bite", "A fish bites and wiggles", src("caught"), [(0, "worker_fisher_bite")], repeat=4),
        clip("Reel in", "Reeling the catch", src("reel"), [(0, "worker_fisher_reel (loop)")]),
    ]


def monster(title, folder, prefix, manifest_name, attack_sound, death_sound, cast=None):
    def build():
        src, data = monster_source(folder, prefix, manifest_name)
        impact = data["clips"]["attack"].get("impactIndex", 2)
        clips = [clip("Attack", f"Hit lands on frame {impact + 1}", src("attack"),
                      [(0, attack_sound), (impact, "target hit sound (combat_hit-*)")])]
        if cast:
            n = data["clips"]["cast"]["framesPerDirection"]
            clips.append(clip(cast[0], cast[1], src("cast"), [(0, cast[2]), (n - 1, cast[3])]))
        clips.append(clip("Death", "Collapses and stays down", src("death"), [(0, death_sound)], repeat=1))
        return title, clips
    return build


PREVIEWS = {
    "warden": warden, "wizard": wizard, "priest": priest, "bard": bard, "merchant": merchant,
    "rogue": rogue, "ninja": ninja, "brawler": brawler, "crusader": crusader, "gunner": gunner,
    "archer": archer, "miner": miner, "farmer": farmer, "fisherman": fisherman,
    "skeleton": monster("Crypt Skeleton", "crypt-skeleton", "crypt-skeleton", "crypt-skeleton-animation.json",
                        "monster_skeleton_swipe", "monster_skeleton_death"),
    "zombie": monster("Zombie", "zombie", "zombie", "zombie-animation.json",
                      "monster_zombie_attack", "monster_zombie_death"),
    "slime": monster("Slime", "slime", "slime", "slime-animation.json",
                     "monster_slime_attack", "monster_slime_death"),
    "bat": monster("Bat Familiar", "bat-familiar", "bat-familiar", "bat-familiar-animation.json",
                   "monster_bat_attack", "monster_bat_death"),
    "earthlime": monster("Earthlime", "earthlime", "earthlime", "earthlime-animation.json",
                         "monster_earthlime_attack", "monster_slime_death"),
    "earthliar": monster("Earthliar", "earthliar", "earthliar", "earthliar-animation.json",
                         "monster_earthliar_attack", "monster_bat_death"),
    "treant": monster("Treant", "treant", "treant", "treant-animation.json",
                      "monster_treant_attack", "monster_treant_death"),
    "serpent": monster("Basilisk (boss)", "two-headed-serpent", "serpent", "serpent-animation.json",
                       "monster_serpent_bite", "monster_serpent_death",
                       cast=("Breath cast", "0.9 s windup, then Fire Breath or Ice Cone",
                             "monster_serpent_windup", "monster_serpent_fire-breath / ice-cone")),
    "hollow-regent": monster("Hollow Regent (not in game yet)", "hollow-regent", "hollow-regent",
                             "hollow-regent-animation.json", "monster_regent_slam", "monster_boss_death",
                             cast=("Sigil cast", "Violet sigil warns, then erupts",
                                   "monster_regent_sigil", "sigil erupts")),
}


# ---------------------------------------------------------------- rendering

def fit_text(draw, text, fnt, width):
    while draw.textlength(text, font=fnt) > width and len(text) > 4:
        text = text[:-2]
    return text


def render(name: str, title: str, clips: list[dict]) -> Path:
    # One zoom and stage for the whole GIF, sized to the biggest frame.
    # Zoom from the first clip's opening pose, so effect overlays don't shrink the character.
    first = clips[0]["frames"][0][0].getbbox()
    body_w, body_h = first[2] - first[0], first[3] - first[1]
    scale = max(2, min(6, 190 // max(body_h, 1), (WIDTH - 120) // max(body_w, 1)))
    stage_h = 300
    header, footer = 78, 86
    height = header + stage_h + footer
    ground_x, ground_y = WIDTH // 2, header + stage_h - 34

    out_frames, out_durations = [], []
    for c in clips:
        frames, durations, anchor = c["frames"]
        steps = []  # (frame index, ms, active cue label or None)
        for i, ms in enumerate(durations):
            ms = ms or 120
            cue = next((s for idx, s in c["cues"] if idx == i), None)
            steps.append((i, ms, cue))
            if c["hold"] and c["hold"][0] == i:
                steps.append((i, c["hold"][1], c["hold"][2]))
        total = sum(ms for _, ms, _ in steps)
        cue_marks = []
        t = 0
        for i, ms, cue in steps:
            if cue:
                cue_marks.append((t, cue))
            t += ms

        for rep in range(c["repeat"]):
            t = 0
            for step_no, (i, ms, cue) in enumerate(steps):
                im = Image.new("RGB", (WIDTH, height), BG)
                d = ImageDraw.Draw(im)
                d.text((16, 10), title, font=F_TITLE, fill=TEXT)
                d.text((16, 36), fit_text(d, c["title"], F_TEXT, WIDTH - 140), font=F_TEXT, fill=CUE)
                d.text((16, 56), fit_text(d, c["note"], F_SMALL, WIDTH - 32), font=F_SMALL, fill=DIM)
                d.text((WIDTH - 16, 38), f"clip {total / 1000:.2f} s", font=F_SMALL, fill=DIM, anchor="ra")
                d.rectangle((0, header, WIDTH, header + stage_h), fill=STAGE)
                d.ellipse((ground_x - 60, ground_y - 10, ground_x + 60, ground_y + 10), fill=FLOOR)

                sprite = frames[i].resize((frames[i].width * scale, frames[i].height * scale), Image.NEAREST)
                im.paste(sprite, (ground_x - anchor[0] * scale, ground_y - anchor[1] * scale), sprite)

                # The cue banner stays up for ~350 ms from the frame its sound starts on.
                live = [(ct, s) for ct, s in cue_marks if ct <= t < ct + max(350, ms)]
                if live:
                    label = "SOUND >  " + live[-1][1]
                    w = d.textlength(label, font=F_CUE)
                    d.rounded_rectangle((WIDTH / 2 - w / 2 - 12, header + 10, WIDTH / 2 + w / 2 + 12, header + 40),
                                        radius=6, fill=CUE)
                    d.text((WIDTH / 2, header + 25), label, font=F_CUE, fill=(30, 22, 8), anchor="mm")

                # Timeline with a tick per sound cue.
                bx0, bx1, by = 20, WIDTH - 20, header + stage_h + 22
                d.rectangle((bx0, by, bx1, by + 10), fill=BAR)
                px = bx0 + (bx1 - bx0) * (t + ms) / total
                d.rectangle((bx0, by, px, by + 10), fill=FILL)
                for n, (ct, s) in enumerate(cue_marks):
                    x = bx0 + (bx1 - bx0) * ct / total
                    d.polygon([(x - 6, by - 9), (x + 6, by - 9), (x, by - 1)], fill=CUE)
                    row = by + 18 + (n % 2) * 18
                    anchor_side = "la" if x < WIDTH * 0.7 else "ra"
                    d.text((x, row), f"{ct / 1000:.2f}s  {s}", font=F_SMALL, fill=CUE if ct <= t else DIM,
                           anchor=anchor_side)
                d.text((bx0, by - 22), f"frame {i + 1}/{len(durations)}", font=F_SMALL, fill=DIM)
                out_frames.append(im)
                out_durations.append(max(20, round(ms / 10) * 10))
                t += ms
            out_durations[-1] += HOLD_DEATH_MS if c["title"] == "Death" else PAUSE_MS

    OUT.mkdir(exist_ok=True)
    path = OUT / f"{name}.gif"
    palette = [f.quantize(colors=255, method=Image.Quantize.MEDIANCUT) for f in out_frames]
    palette[0].save(path, save_all=True, append_images=palette[1:], duration=out_durations, loop=0,
                    disposal=1, optimize=False)
    return path


def main(argv: list[str]) -> None:
    names = argv or list(PREVIEWS)
    unknown = [n for n in names if n not in PREVIEWS]
    if unknown:
        sys.exit(f"Unknown preview(s): {', '.join(unknown)}. Choose from: {', '.join(PREVIEWS)}")
    for name in names:
        title, clips = PREVIEWS[name]()
        path = render(name, title, clips)
        print(f"{path.relative_to(ROOT)}  ({path.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main(sys.argv[1:])
