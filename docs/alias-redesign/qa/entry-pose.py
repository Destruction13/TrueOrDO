"""Measure the Ronin's hands against the two painted buttons on the live Alias entry.

Run with python docs/alias-redesign/qa/entry-pose.py on preview :3769.
Known-rejected art must demonstrate its original collision to pass baseline mode.
"""
import argparse
import base64
import hashlib
import json
from datetime import datetime, timezone
from io import BytesIO
from math import hypot
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw
from playwright.sync_api import sync_playwright

OUT = Path(__file__).resolve().parent / "v11"
SIZES = [(1440, 900), (1146, 893), (1146, 660), (1585, 992), (1920, 1080),
         (3440, 1440), (1024, 768), (768, 1024), (390, 844), (320, 800), (844, 390)]
BUTTONS = ["Создать комнату", "Войти по коду"]
OLD_SHA = "5512981ffb6a72c82d097eaf24d687001db4b0d4ca10ca40a1c73905bc28d267"
MIN_ALPHA = 24
NEW_SHA = "f6e52fc9920186041ef8ea7e1d83960db2b41220108938601d0789d106227310"

# Glove boundaries are traced in the source image. The render supplies alpha,
# crop, overlap with the metal panel, button endcaps and viewport geometry.
POSES = {
    OLD_SHA: {
        "size": (1024, 1536),
        "regions": {
            "upper_glove": [
                (0, 563), (9, 544), (42, 513), (66, 502), (93, 491), (133, 485),
                (188, 486), (225, 497), (254, 503), (278, 517), (292, 539), (300, 571),
                (297, 590), (288, 599), (273, 594), (261, 581), (250, 551), (210, 552),
                (210, 602), (199, 615), (182, 620), (170, 615), (163, 602), (159, 552),
                (153, 551), (150, 603), (144, 622), (131, 632), (115, 629), (108, 619),
                (106, 550), (97, 558), (96, 594), (89, 610), (72, 617), (56, 610),
                (50, 594), (52, 553), (43, 557), (28, 585), (21, 598), (6, 596), (0, 589),
            ],
            "lower_glove": [
                (132, 804), (151, 791), (181, 783), (213, 783), (247, 790),
                (278, 801), (297, 819), (324, 864), (341, 910), (339, 952),
                (331, 997), (301, 1015), (274, 1016), (245, 1005), (193, 992),
                (153, 988), (139, 979), (134, 965), (136, 947), (148, 939),
                (137, 933), (131, 918), (132, 898), (144, 884), (135, 873),
                (132, 855), (134, 840), (145, 833), (134, 825),
            ],
        },
    },
}

# The accepted master has both hands in view. The armored elbow is distinct
# from the glove on the collar. The left sleeve bends above the hanging hand.
NEW_POSE = {
    "size": (1024, 1536),
    "regions": {
        "collar_glove": [
            (526, 596), (528, 578), (541, 560), (540, 548), (549, 534), (558, 528),
            (561, 516), (576, 506), (590, 503), (606, 508), (635, 526), (652, 551),
            (663, 573), (675, 601), (679, 620), (671, 633), (644, 646), (618, 662),
            (598, 679), (585, 677), (571, 649), (565, 625), (546, 622), (533, 613),
        ],
        "lower_glove": [
            (86, 1300), (108, 1283), (143, 1257), (157, 1251), (173, 1254), (180, 1273),
            (183, 1299), (194, 1322), (199, 1357), (198, 1407), (191, 1421), (181, 1422),
            (169, 1410), (166, 1372), (155, 1350), (146, 1392), (153, 1414), (170, 1454),
            (175, 1475), (171, 1490), (162, 1490), (146, 1474), (123, 1457), (100, 1430),
            (88, 1404), (78, 1350), (80, 1321),
        ],
        "bent_elbow": [
            (692, 863), (719, 879), (745, 877), (778, 858), (820, 823), (872, 811),
            (905, 814), (931, 831), (934, 858), (927, 900), (909, 938), (888, 964),
            (852, 993), (822, 1006), (797, 1008), (764, 997), (730, 978), (702, 946),
        ],
        "lowered_elbow": [
            (103, 866), (116, 846), (145, 834), (173, 828), (206, 833), (232, 852),
            (245, 876), (244, 906), (235, 943), (220, 963), (196, 953), (167, 947),
            (135, 948), (106, 957), (99, 937), (100, 914),
        ],
    },
}

POSES[NEW_SHA] = NEW_POSE
NEW_POSE["regions"]["forearm_to_fingertips"] = [
    (80, 1305), (85, 1270), (87, 1232), (79, 1205), (89, 1185), (94, 1172),
    (96, 1103), (93, 1072), (95, 1047), (92, 1029), (100, 1008), (99, 983),
    (98, 944), (115, 915), (123, 894), (105, 866), (104, 855), (116, 840),
    (139, 827), (162, 822), (205, 829), (236, 841), (256, 853), (253, 888),
    (249, 922), (246, 960), (239, 990), (227, 1012), (222, 1041), (222, 1061),
    (205, 1091), (193, 1128), (184, 1171), (181, 1192), (178, 1211), (174, 1231),
    (177, 1256),
] + NEW_POSE["regions"]["lower_glove"][5:]

# These temporary proof renders preserve the real layout, transforms, image alpha,
# frame occlusion and responsive CSS border-image. Only pigment becomes white.
MASK_CSS = """
html[data-pose-mask],html[data-pose-mask] body {background:#000!important}
html[data-pose-mask] body *, html[data-pose-mask] body *::before, html[data-pose-mask] body *::after {
  visibility:hidden!important;
}
html[data-pose-mask=figure] body .v11-entry-ronin,
html[data-pose-mask=create] body .d10-entry__actions > button:nth-of-type(1)::before,
html[data-pose-mask=join] body .d10-entry__actions > button:nth-of-type(2)::before {
  visibility:visible!important; filter:brightness(0) invert(1)!important;
}
html[data-pose-mask=figure] body .v11-entry-panel__art::before,
html[data-pose-mask=figure] body .v11-entry-panel__art::after {
  visibility:visible!important; filter:brightness(0)!important;
}
"""


def painted_mask(page, layer):
    page.evaluate("(name) => document.documentElement.dataset.poseMask = name", layer)
    shot = Image.open(BytesIO(page.screenshot())).convert("L")
    return shot.point(lambda alpha: 255 if alpha >= MIN_ALPHA else 0)


def intervals(mask):
    """Return inclusive runs of painted pixel centers, grouped by scanline."""
    rows = []
    box = mask.getbbox()
    if not box:
        return rows
    left, top, right, bottom = box
    width = right - left
    data = mask.crop(box).tobytes()
    for y in range(bottom - top):
        row = data[y * width:(y + 1) * width]
        start = row.find(b"\xff")
        runs = []
        while start >= 0:
            end = row.find(b"\0", start)
            if end < 0:
                end = width
            runs.append((left + start, left + end - 1))
            start = row.find(b"\xff", end)
        if runs:
            rows.append((top + y, runs))
    return rows


def distance(first, second):
    """Minimum edge-to-edge Euclidean distance between square CSS pixels."""
    a, b = intervals(first), intervals(second)
    if not a or not b:
        return None
    best = float("inf")
    for y, segments in a:
        for other_y, other_segments in b:
            dy = max(0, abs(y - other_y) - 1)
            if dy >= best:
                continue
            for l, r in segments:
                for other_l, other_r in other_segments:
                    dx = max(0, other_l - r - 1, l - other_r - 1)
                    best = min(best, hypot(dx, dy))
                    if best == 0:
                        return 0
    return round(best, 1)


def encode_mask(image):
    stream = BytesIO()
    image.convert("1").save(stream, "PNG")
    return base64.b64encode(stream.getvalue()).decode("ascii")


def measure(page, pose, size, witness=None):
    w, h = size
    page.set_viewport_size({"width": w, "height": h})
    page.evaluate("window.scrollTo(0,0)")
    box = page.locator(".v11-entry-ronin").bounding_box()
    screenshot = None
    if witness is None and size in ((1146, 893), (3440, 1440)):
        screenshot = f"screens/entry-pose-{w}x{h}.webp"
        with Image.open(BytesIO(page.screenshot(animations="disabled"))) as capture:
            capture.convert("RGB").save(OUT / screenshot, "WEBP", quality=92, method=5)
    figure = painted_mask(page, "figure")
    buttons = [painted_mask(page, name) for name in ("create", "join")]
    assert figure.getbbox() and all(mask.getbbox() for mask in buttons), "Empty render mask"
    page.evaluate("delete document.documentElement.dataset.poseMask")
    report = {}
    for name, outline in pose["regions"].items():
        area = Image.new("L", size)
        vertices = [(box["x"] + x * box["width"] / pose["size"][0],
                     box["y"] + y * box["height"] / pose["size"][1]) for x, y in outline]
        ImageDraw.Draw(area).polygon(vertices, fill=255)
        exposed = ImageChops.multiply(figure, area)
        if witness is not None and size == SIZES[0] and name == "lower_glove":
            button = buttons[1]
            crop = ImageChops.lighter(exposed, button).getbbox()
            witness.update({"viewport": size, "region": name, "cta": BUTTONS[1], "crop": crop,
                            "glove_png": encode_mask(exposed.crop(crop)), "cta_png": encode_mask(button.crop(crop))})
        report[name] = {
            "painted_px": exposed.histogram()[255],
            "cta_overlap_px": [ImageChops.multiply(exposed, mask).histogram()[255] for mask in buttons],
            "cta_gap_px": [distance(exposed, mask) for mask in buttons],
        }
    nearest = min(
        (gap, name, BUTTONS[i]) for name, part in report.items()
        for i, gap in enumerate(part["cta_gap_px"]) if gap is not None
    )
    result = {"viewport": size, "parts": report, "nearest": {
        "gap_css_px": nearest[0], "part": nearest[1], "button": nearest[2],
    }}
    if screenshot:
        result["screenshot"] = screenshot
    return result


def run(browser, base, baseline):
    context = browser.new_context(device_scale_factor=1, reduced_motion="reduce", locale="ru-RU")
    try:
        page = context.new_page()
        page.goto(base.rstrip("/") + "/alias")
        figure = page.locator(".v11-entry-ronin")
        figure.wait_for()
        meta = figure.evaluate("""async img => {
          await img.decode(); await document.fonts.ready;
          return {url:img.currentSrc, w:img.naturalWidth, h:img.naturalHeight};
        }""")
        sha = hashlib.sha256(context.request.get(meta["url"]).body()).hexdigest()
        if sha not in POSES:
            raise ValueError(f"Glove outlines require measurement for art {sha}")
        pose = POSES[sha]
        assert pose["size"] == (meta["w"], meta["h"])
        assert baseline == (sha == OLD_SHA), "Use --baseline only with the original rejected pose"
        assert page.locator(".d10-entry__actions button").all_text_contents() == BUTTONS
        page.add_style_tag(content=MASK_CSS)
        witness = {} if baseline else None
        cases = [measure(page, pose, size, witness) for size in SIZES]
        if baseline:
            assert cases[0]["parts"]["lower_glove"]["cta_overlap_px"][1] > 0, cases[0]
        else:
            for case in cases:
                for part in case["parts"].values():
                    assert not any(part["cta_overlap_px"]), case
                    assert all(gap is None or gap >= 4 for gap in part["cta_gap_px"]), case
        report = {
            "origin": base, "utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "browser": browser.version, "figure_sha256": sha, "source_size": pose["size"],
            "buttons": BUTTONS, "mask_min_alpha": MIN_ALPHA, "min_clearance_css_px": 4,
            "baseline_reproduced": baseline, "cases": cases,
        }
        if baseline:
            report["regression_witness"] = witness
        else:
            # Replay the rejected version's two recorded silhouettes even when
            # the old art and CSS are no longer served by the current preview.
            old = json.loads((OUT / "entry-pose-baseline.json").read_text(encoding="utf-8"))
            witness = old["regression_witness"]
            masks = [Image.open(BytesIO(base64.b64decode(witness[k]))).convert("L")
                     for k in ("glove_png", "cta_png")]
            hit = ImageChops.multiply(*masks).histogram()[255]
            assert hit == old["cases"][0]["parts"]["lower_glove"]["cta_overlap_px"][1] > 0
            report["replayed_old_overlap_px"] = hit
        destination = OUT / ("entry-pose-baseline.json" if baseline else "entry-pose.json")
        destination.write_text(json.dumps(report, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        print(destination)
    finally:
        context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:3769")
    parser.add_argument("--baseline", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome")
        try:
            run(browser, args.base, args.baseline)
        finally:
            browser.close()
