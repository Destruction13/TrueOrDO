"""Build editable Spine rigs and browser sprite sheets from one timeline."""

import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter


SOURCE = Path(__file__).resolve().parent
IMAGES = SOURCE / "images"
OUTPUT = SOURCE.parents[2] / "client/public/illustrations/alias/frame-fx"
FPS = 16
COLUMNS = 8
ROWS = 4
FRAME_COUNT = COLUMNS * ROWS
DURATION = 2.0


def gauss(value, spread):
    return math.exp(-0.5 * (value / spread) ** 2)


def painted_light(size, painter):
    image = Image.new("RGBA", size)
    width, height = size
    image.putdata([
        painter(column - (width - 1) / 2, row - (height - 1) / 2)
        for row in range(height)
        for column in range(width)
    ])
    return image


def sun_halo(x, y):
    ray = gauss(x + y * 1.4, 32) * gauss(y, 10)
    amber = gauss(x + y * 0.24, 60) * gauss(y, 4.1)
    heat = max(ray * .49, amber * .67)
    return 239, round(148 + 25 * ray), round(62 + 22 * ray), round(255 * heat)


def sun_star(x, y):
    diag = x + .47 * y
    horizontal = gauss(diag, 37) * gauss(y, 1.35)
    vertical = gauss(diag, 1.35) * gauss(y, 8.7)
    center = gauss(diag, 5.5) * gauss(y, 3.7)
    alpha = max(horizontal * .94, vertical * .89, center)
    return 255, round(239 + 13 * center), round(194 + 58 * center), round(255 * alpha)


def sun_prism(x, y):
    distance = math.hypot(x / 1.3, y)
    edge = gauss(distance - 10.2, 1.25)
    edge *= gauss(x + y * .82, 9.2)
    if x < 0:
        return 234, 138, 79, round(145 * edge)
    return 143, 171, 240, round(94 * edge)


def red_scan(x, y):
    falloff = gauss(x + y * -.34, 27)
    volume = gauss(y, 5.2) * falloff
    core = gauss(y, 1.0) * falloff
    return 255, round(31 + 171 * core), round(50 + 147 * core), round(255 * max(volume * .52, core * .94))


def grid_texture():
    lines = Image.new("RGBA", (192, 77))
    draw = ImageDraw.Draw(lines)
    cutout = [(7, 14), (119, 14), (127, 6), (183, 6), (183, 49), (165, 67), (7, 67), (7, 14)]
    draw.polygon(cutout[:-1], fill=(38, 4, 12, 131))
    draw.line(cutout, fill=(229, 48, 61, 206), width=1)
    draw.line([(7, 14), (34, 14), (40, 8), (67, 8)], fill=(255, 104, 103, 233), width=2)
    draw.line([(141, 6), (183, 6), (183, 24)], fill=(255, 69, 74, 240), width=2)
    draw.line([(27, 63), (139, 63), (148, 54), (166, 54)], fill=(255, 104, 103, 154), width=1)
    for y in range(21, 59, 4):
        draw.line([(10, y), (173, y)], fill=(224, 36, 57, 42), width=1)
    for x in range(12, 172, 7):
        height = max(4, round((math.sin(x * .71) + math.sin(x * .21)) ** 2 * 7))
        draw.line([(x, 52 - height), (x, 52)], fill=(255, 53, 70, 176 if x < 88 else 89), width=2)
    draw.line([(151, 50), (170, 50)], fill=(153, 246, 255, 185), width=1)
    draw.ellipse((174, 49, 177, 52), fill=(147, 253, 236, 214))
    aura = lines.filter(ImageFilter.GaussianBlur(3.1))
    aura.alpha_composite(lines)
    return aura


def lock_texture():
    image = Image.new("RGBA", (62, 39))
    draw = ImageDraw.Draw(image)
    draw.line([(3, 27), (3, 11), (14, 0), (33, 0)], fill=(255, 70, 76, 231), width=1)
    draw.line([(58, 14), (58, 28), (49, 37), (34, 37)], fill=(255, 93, 86, 231), width=1)
    draw.polygon([(22, 19), (31, 10), (40, 19), (31, 28)], outline=(255, 156, 154, 210))
    draw.line([(28, 19), (30, 21), (34, 17)], fill=(187, 255, 248, 242), width=1)
    aura = image.filter(ImageFilter.GaussianBlur(1.65))
    aura.alpha_composite(image)
    return aura


def glitch_texture():
    image = Image.new("RGBA", (170, 24))
    draw = ImageDraw.Draw(image)
    segments = [(8, 2, 79), (101, 2, 149), (22, 10, 66), (73, 10, 164), (49, 18, 103), (122, 19, 150)]
    for left, y, right in segments:
        draw.line([(left + 3, y + 1), (right + 3, y + 1)], fill=(71, 194, 223, 113), width=1)
        draw.line([(left, y + 2), (right, y + 2)], fill=(255, 50, 75, 205), width=2)
    return image


TEXTURES = {
    "sun-halo": painted_light((210, 54), sun_halo),
    "sun-star": painted_light((155, 56), sun_star),
    "sun-prism": painted_light((46, 38), sun_prism),
    "holo-grid": grid_texture(),
    "holo-lock": lock_texture(),
    "holo-glitch": glitch_texture(),
    "holo-scan": painted_light((119, 25), red_scan),
}


def layer(name, texture, start, alpha, position=None, scale=None):
    return {
        "name": name, "texture": texture, "start": start,
        "alpha": alpha, "position": position or [(0.0, *start)],
        "scale": scale or [(0.0, 1.0, 1.0)],
    }


SUN = [
    layer(
        "traveling-amber-halo", "sun-halo", (51, 40),
        [(0, 0), (.29, .88), (1.28, .91), (1.91, 0)],
        [(0, 51, 40), (1.96, 508, 40)],
    ),
    layer(
        "center-crest-flare", "sun-halo", (279, 39),
        [(0, 0), (.69, 0), (.93, .86), (1.19, .34), (1.53, 0)],
        scale=[(0, .52, .9), (.93, 1.09, 1.58), (1.54, .64, .92)],
    ),
    layer(
        "traveling-solar-core", "sun-star", (51, 40),
        [(0, 0), (.23, .70), (.93, 1), (1.46, .79), (1.93, 0)],
        [(0, 51, 40), (1.96, 508, 40)],
        [(0, .66, .72), (.95, 1.13, 1.31), (1.9, .72, .73)],
    ),
    layer(
        "crest-prismatic-reflection", "sun-prism", (290, 36),
        [(0, 0), (.72, 0), (.96, .86), (1.14, .81), (1.52, 0)],
        [(0, 268, 32), (.74, 282, 29), (1.47, 327, 32)],
    ),
]

HOLO = [
    layer(
        "projected-waveform", "holo-grid", (115, 53),
        [(0, 0), (.18, .73), (.42, .72), (.77, .94), (1.38, .84), (1.91, 0)],
        [(0, 119, 62), (.24, 118, 52), (1.65, 115, 49), (1.94, 115, 57)],
        [(0, .85, .13), (.26, .93, .92), (1.57, .93, .92), (1.95, .89, .3)],
    ),
    layer(
        "spectral-scan", "holo-scan", (131, 75),
        [(0, 0), (.24, .69), (.53, .83), (.96, .82), (1.14, 0)],
        [(0, 113, 79), (.22, 118, 77), (1.12, 138, 27)],
        [(0, 1.1, .64), (.6, 1.48, 1.0), (1.16, .9, .57)],
    ),
    layer(
        "signal-reacquisition", "holo-glitch", (117, 47),
        [(0, 0), (.38, 0), (.48, .64), (.63, .41), (.77, 0)],
        [(0, 121, 54), (.45, 114, 56), (.59, 128, 52), (.77, 122, 52)],
    ),
    layer(
        "optical-lock", "holo-lock", (173, 51),
        [(0, 0), (.79, 0), (1.06, .88), (1.54, .83), (1.89, 0)],
        [(0, 176, 56), (1.42, 180, 50), (1.93, 182, 48)],
        [(0, 1.42, 1.42), (.86, 1.29, 1.32), (1.23, .85, .85), (1.95, .87, .87)],
    ),
]


def evaluate(timeline, time, smooth=True):
    for previous, current in zip(timeline, timeline[1:]):
        if time <= current[0]:
            ratio = (time - previous[0]) / (current[0] - previous[0])
            if smooth:
                ratio = ratio * ratio * (3 - 2 * ratio)
            return tuple(a + (b - a) * ratio for a, b in zip(previous[1:], current[1:]))
    return timeline[-1][1:]


def render_frame(size, layers, time):
    frame = Image.new("RGBA", size)
    if time >= DURATION:
        return frame
    for item in layers:
        opacity, = evaluate(item["alpha"], time)
        if opacity < .006:
            continue
        smooth_motion = not item["name"].startswith("traveling")
        x, y = evaluate(item["position"], time, smooth=smooth_motion)
        sx, sy = evaluate(item["scale"], time)
        source = TEXTURES[item["texture"]]
        width, height = max(1, round(source.width * sx)), max(1, round(source.height * sy))
        region = source.resize((width, height), Image.Resampling.BICUBIC)
        region.putalpha(region.getchannel("A").point(lambda value: round(value * opacity)))
        frame.alpha_composite(region, (round(x - width / 2), round(y - height / 2)))
    return frame


def timeline_for_spine(timeline, channels, smooth=True):
    keys = []
    for index, (time, *values) in enumerate(timeline):
        key = {"time": time, **dict(zip(channels, values))}
        if smooth and index + 1 < len(timeline):
            # Spine 3.8 stores normalized Bezier handles. These are smoothstep.
            key.update(curve=0.333333, c2=0, c3=0.666667, c4=1)
        keys.append(key)
    return keys


def write_rig(name, size, layers):
    width, height = size
    rig = {
        "skeleton": {
            "spine": "3.8.75", "x": 0, "y": 0, "width": width,
            "height": height, "fps": FPS, "images": "./images/",
        },
        "bones": [{"name": "root"}],
        "slots": [],
        "skins": [{"name": "default", "attachments": {}}],
        "animations": {name: {"bones": {}, "slots": {}}},
    }
    for item in layers:
        key = item["name"]
        texture = item["texture"]
        x, y = item["start"]
        rig["bones"].append({"name": key, "parent": "root", "x": x, "y": height - y})
        rig["slots"].append({"name": key, "bone": key, "attachment": texture, "color": "ffffff00"})
        image = TEXTURES[texture]
        rig["skins"][0]["attachments"][key] = {texture: {"width": image.width, "height": image.height}}
        relative_positions = [(time, px - x, y - py) for time, px, py in item["position"]]
        rig["animations"][name]["bones"][key] = {
            "translate": timeline_for_spine(relative_positions, ["x", "y"], not key.startswith("traveling")),
            "scale": timeline_for_spine(item["scale"], ["x", "y"]),
        }
        opacity_keys = [(time, f"ffffff{round(value * 255):02x}") for time, value in (*item["alpha"], (DURATION, 0))]
        rig["animations"][name]["slots"][key] = {
            "color": timeline_for_spine(opacity_keys, ["color"]),
        }
    (SOURCE / f"{name}.spine.json").write_text(
        json.dumps(rig, indent=2, ensure_ascii=False) + "\n", encoding="utf-8",
    )


def build_sheet(name, size, layers):
    width, height = size
    atlas = Image.new("RGBA", (width * COLUMNS, height * ROWS))
    for index in range(FRAME_COUNT):
        # The first and last cells are transparent to bookend one replay.
        time = index / FPS if index != FRAME_COUNT - 1 else DURATION
        atlas.paste(
            render_frame(size, layers, time),
            (index % COLUMNS * width, index // COLUMNS * height),
        )
    atlas.save(OUTPUT / f"{name}.webp", "WEBP", quality=89, method=6)


def main():
    IMAGES.mkdir(parents=True, exist_ok=True)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for name, texture in TEXTURES.items():
        texture.save(IMAGES / f"{name}.png", optimize=True)
    for name, size, layers in (
        ("sun-glint", (560, 80), SUN),
        ("holo-sync", (240, 110), HOLO),
    ):
        write_rig(name, size, layers)
        build_sheet(name, size, layers)


if __name__ == "__main__":
    main()
