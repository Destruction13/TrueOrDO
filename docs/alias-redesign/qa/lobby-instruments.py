"""Exercise the imported Ronin lobby with two real clients of a local preview."""
import argparse
import io
import json
import re
from importlib import import_module
from pathlib import Path
from urllib.parse import urlsplit

from PIL import Image
from playwright.sync_api import expect, sync_playwright

from flows import QA, REPO, button, dialog, viewport


WORKSHOP_LAYOUT = QA.parent / "references/d006/ronin-lobby-layout.json"
contrast = import_module("art-check").contrast


def workshop_artwork(frame):
    """Count only images painted in the lobby, including external SVGs used in an inline SVG."""
    return frame.evaluate("""frame => Array.from(frame.querySelectorAll('img,image')).flatMap(el => {
        const src = el.getAttribute('href') || el.getAttribute('src');
        if (!src) return [];
        const path = new URL(src, el.ownerDocument.baseURI).pathname;
        const box = el.getBoundingClientRect(), bounds = frame.getBoundingClientRect();
        if (!path.startsWith('/alias-workshop/') || !box.width || !box.height ||
            getComputedStyle(el).visibility === 'hidden' || box.right <= bounds.left ||
            box.left >= bounds.right || box.bottom <= bounds.top || box.top >= bounds.bottom) return [];
        return [path];
    })""")


def frame_materials(frame):
    image = Image.open(io.BytesIO(frame.screenshot(animations="disabled"))).convert("RGB")
    w, h = image.size
    def crimson(rgb):
        r, g, b = rgb
        return r >= 98 and r > g * 1.8 and r > b * 1.3

    blade = image.crop((round(.96*w), round(.24*h), w, round(.84*h)))
    red = sum(n for n, rgb in blade.getcolors(blade.width * blade.height) if crimson(rgb))
    left = image.crop((round(.015*w), round(.18*h), round(.096*w), round(.85*h)))
    area = left.width * left.height
    inks = left.getcolors(area)
    lacquer = sum(n for n, rgb in inks if crimson(rgb))
    steel = sum(n for n, rgb in inks if min(rgb) > 88 and max(rgb)-min(rgb) < 37)
    return red / (blade.width * blade.height), lacquer / area, steel / area


def compare_workshop(browser, game, origin, output):
    layout = json.loads(WORKSHOP_LAYOUT.read_text(encoding="utf8"))
    catalog_dir = REPO / "client/src/components/alias/studio"
    catalog = {asset["id"]: asset for file in catalog_dir.glob("catalog*.json")
               for asset in json.loads(file.read_text(encoding="utf8"))}
    paths = {catalog[item["type"]]["src"] for item in layout["parts"]}
    runtime_layout = REPO / "client/src/components/alias/d10/lobbyWorkshopLayout.json"
    assert layout == json.loads(runtime_layout.read_text(encoding="utf8")), "Changed handoff geometry"
    assert len(paths) == len(layout["parts"]) == 12

    # Exercise the actual editor import in a disposable profile separate from the game.
    with browser.new_context(viewport={"width": 1680, "height": 950}, locale="ru-RU") as profile:
        studio = profile.new_page()
        studio.goto(origin + "/alias/studio/ronin")
        studio.locator('input[type=file][accept*="json"]').set_input_files(WORKSHOP_LAYOUT)
        preview = studio.frame_locator(".ronin-studio-stage__frame")
        expect(preview.locator("[data-part-id]")).to_have_count(12)
        reference = preview.locator(".d006-game--lobby")
        assert set(workshop_artwork(reference)) == paths
        # The imported paths are mounted before Chrome paints their external SVGs in the iframe.
        reference.evaluate("""async frame => {
            await Promise.all([...frame.querySelectorAll('image[href*="/alias-workshop/"]')].map(el => {
                const loaded = new Image();
                loaded.src = el.href.baseVal;
                return loaded.decode();
            }));
            await frame.ownerDocument.fonts.ready;
            await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        }""")
        ref_red, _, _ = frame_materials(reference)
        expect(reference.locator(".d006-hud-art__right-spine")).to_have_count(1)
        if output:
            # Only editor selection grips are hidden in the reference capture.
            capture = Image.open(io.BytesIO(reference.screenshot(animations="disabled",
                style=".ronin-edit-overlay { visibility: hidden; }")))
            capture.save(output / "lobby-studio-original.webp", "WEBP", lossless=True)

    # An independent copy of a redrawn path cannot pass these checks by reusing the filename.
    for path in paths:
        response = game.request.get(origin + path)
        assert response.ok
        assert response.body() == (REPO / "client/public" / path.lstrip("/")).read_bytes(), path
    field = game.locator(".d006-game--lobby")
    actual = set(workshop_artwork(field))
    assert actual == paths, f"Game vs imported SVGs: missing {paths-actual}, extra {actual-paths}"
    expect(field.locator(".d006-hud-art__right-spine")).to_have_count(1)
    expect(field.locator('[data-workshop-part="signal-triangle-frame"]')).to_have_count(1)
    live_red, left_red, left_steel = frame_materials(field)
    assert ref_red > .15 and live_red > ref_red * .65, f"Right red side obscured: {ref_red=}, {live_red=}"
    assert .05 < left_red < .6 and .015 < left_steel < .2, (
        f"Expected lacquered panels with steel restricted to the left rail's bevels: {left_red=}, {left_steel=}"
    )
    rail = field.locator('[data-workshop-part="signal-rail-ribs"] image').bounding_box()
    for kind in ("signal-receiver", "signal-chevron"):
        part = field.locator(f'[data-workshop-part="{kind}"] image').bounding_box()
        overlap = [min(rail[k] + rail[d], part[k] + part[d]) - max(rail[k], part[k])
                   for k, d in (("x", "width"), ("y", "height"))]
        assert min(overlap) > 2, f"Detached left fitting {kind}: {overlap}"
    print(f"12 source SVGs, joined left rail. Visible red flank {live_red:.0%} (studio {ref_red:.0%}), "
          f"left lacquer {left_red:.0%}, steel {left_steel:.0%}.")
    return paths


def signal(page, mode, value, total):
    instrument = page.locator(".alias-lobby-signal")
    expect(instrument).to_have_attribute("data-mode", mode)
    expect(instrument).to_have_attribute("data-total", str(total))
    expect(instrument).to_have_attribute("data-value", str(value))


def players(page, online, enrolled):
    track = page.locator(".alias-player-track")
    expect(track).to_have_attribute("data-online", str(online))
    expect(track).to_have_attribute("data-players", str(enrolled))
    expect(track.locator('.alias-player-track__slot[data-online="true"]')).to_have_count(online)
    expect(track.locator('.alias-player-track__slot[data-online="false"]')).to_have_count(enrolled - online)


def lit_stripes(page):
    image = Image.open(io.BytesIO(page.locator(".alias-lobby-signal__plate").screenshot())).convert("RGB")
    # Sample the engraved stripe window of the original 285 × 70 SVG.
    window = image.crop((round(169 * image.width / 285), round(27 * image.height / 70),
                         round(275 * image.width / 285), round(40 * image.height / 70)))
    pixels = window.getcolors(window.width * window.height)
    return sum(n for n, (r, g, b) in pixels if r > 150 and r > g * 1.7 and r > b * 1.25) / (
        window.width * window.height)


def check_frame(page, output, label):
    page.evaluate("document.fonts.ready")
    frame = page.locator(".d006-game--lobby")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), label
    if label == "lobby-hard-1258":
        case = frame.bounding_box()
        # The handoff frame is 824 × 580.5. Allow room for live text while
        # guarding against another extra row below both of its instruments.
        assert abs(case["height"] / case["width"] - 580.5 / 824) < .06, f"Lobby changed proportions: {case}"
    hero = frame.locator(".d006-lobby-hero").bounding_box()
    plate = frame.locator(".alias-lobby-signal").bounding_box()
    assert plate["x"] >= hero["x"] and plate["x"] + plate["width"] <= hero["x"] + hero["width"] + 1, (
        f"{label}: hero clips readiness widget"
    )
    geometry = frame.locator(".alias-lobby-signal").evaluate("""node => {
        const bounds = node.getBoundingClientRect();
        const label = node.querySelector('.alias-lobby-signal__label');
        const count = node.querySelector('.alias-lobby-signal__count');
        // Check the ink's line boxes. A full-width wrapper can fit while its glyphs overflow.
        function ink(element) {
            const range = new Range();
            range.selectNodeContents(element);
            const box = range.getBoundingClientRect();
            return {left:box.left, top:box.top, width:box.width, height:box.height, right:box.right, bottom:box.bottom};
        }
        const caption = ink(label), number = ink(count);
        const drawing = node.querySelector('.alias-lobby-signal__plate').getBoundingClientRect();
        return {caption, number, inside:[caption,number].every(b =>
            b.left >= bounds.left-1 && b.right <= bounds.right+1 &&
            b.top >= bounds.top-1 && b.bottom <= bounds.bottom+1),
            separate: caption.bottom <= number.top+1 || number.bottom <= caption.top+1 ||
                caption.right <= number.left+1 || number.right <= caption.left+1,
            clearOfHatching:Math.max(caption.right, number.right) <= drawing.left + 164 * drawing.width / 285 - 4,
            actionSize:parseFloat(getComputedStyle(label).fontSize), countSize:parseFloat(getComputedStyle(count).fontSize)};
    }""")
    assert (geometry["inside"] and geometry["separate"] and geometry["clearOfHatching"]
            and min(geometry["countSize"], geometry["actionSize"]) >= 12), (
        f"{label}: unreadable or clipped status/count: {geometry}"
    )
    clearance = frame.evaluate("""frame => {
        const rect = s => frame.querySelector(s).getBoundingClientRect();
        const rules = rect('.d006-guide-button'), team = rect('.d10-game__team');
        const hero = rect('.d006-lobby-hero'), copy = rect('.d006-lobby-body h2');
        const receiver = rect('[data-workshop-part="signal-receiver"] image');
        return [rules.left-team.right, hero.top-rules.bottom, copy.left-receiver.right];
    }""")
    assert min(clearance) >= -1, f"{label}: header/hero/upright overlap ({clearance})"
    level = frame.locator(".d006-level-select")
    if level.count():
        assert level.evaluate("""button => {
            const text = document.createRange();
            text.selectNodeContents(button.firstChild);
            const rects = text.getClientRects(), hero = button.closest('.d006-lobby-hero').getBoundingClientRect();
            return rects.length === 1 && rects[0].left >= hero.left - 1 &&
                button.getBoundingClientRect().right <= hero.right + 1;
        }"""), f"{label}: difficulty label wrapped or clipped"
    for control in (button(frame, "Правила Alias"), frame.locator(".alias-lobby-signal")):
        expect(control).to_be_visible()
        if control.evaluate("node => node.tagName === 'BUTTON'"):
            control.scroll_into_view_if_needed()
            assert control.evaluate("""node => {
                const r = node.getBoundingClientRect();
                return node.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
            }"""), f"{label}: control covered"
    if output:
        output.mkdir(parents=True, exist_ok=True)
        data = frame.screenshot(animations="disabled")
        Image.open(io.BytesIO(data)).save(output / (label + ".webp"), "WEBP", lossless=True)


def run(origin, output):
    if urlsplit(origin).hostname not in ("127.0.0.1", "localhost"):
        raise ValueError("Supply a local Alias preview.")
    with sync_playwright() as pw, pw.chromium.launch(channel="chrome") as browser:
        contexts = [browser.new_context(viewport=viewport(size), locale="ru-RU", color_scheme="dark",
                                        reduced_motion="reduce") for size in ((1258, 893), (390, 844))]
        errors = []
        for context in contexts:
            context.on("page", lambda page: page.on("pageerror", lambda error: errors.append(str(error))))
        host, guest = [context.new_page() for context in contexts]
        host.goto(origin + "/alias")
        button(host, "Создать комнату").click()
        host.locator('[name="playerName"]').fill("Ася")
        button(host, "Открыть комнату").click()
        expect(host.locator(".d006-game--lobby")).to_be_visible()
        signal(host, "team", 0, 2)
        players(host, 1, 1)
        # The photo and engraved backing sit at different positions at these two widths.
        # Sample the background directly under the glyphs, including the compact mobile label.
        for width in (320, 1258):
            host.set_viewport_size(viewport((width, 893)))
            host.evaluate("document.fonts.ready")
            for selector in (".alias-lobby-signal__label", ".alias-lobby-signal__count",
                             ".alias-player-track__caption strong"):
                sample = contrast(host, selector)
                assert sample["pass"], f"{selector} at {width}px: {sample}"

        button(host, "Создать команду").click()
        host.get_by_role("textbox", name="Новая команда").fill("Ронины")
        button(host, "Добавить команду").click()
        signal(host, "team", 1, 2)
        expect(host.locator(".alias-lobby-signal__label")).to_have_text("Ждём")
        expect(host.locator(".alias-lobby-signal__sr")).to_contain_text("Ждём напарника")
        host.get_by_role("button", name=re.compile("^Выбрать сложность")).click()
        picker = dialog(host)
        picker.locator('.d10-difficulty__option:has(input[value="hard"])').click()
        button(picker, "Сохранить").click()
        expect(picker).to_have_count(0)
        button(host, "Ночная тема сайта").click()
        check_frame(host, output, "lobby-hard-1258")
        paths = compare_workshop(browser, host, origin, output)
        for width in (1024, 768, 390, 320):
            host.set_viewport_size(viewport((width, 844)))
            check_frame(host, output, f"lobby-hard-{width}")
            assert set(workshop_artwork(host.locator(".d006-game--lobby"))) == paths, f"Missing artwork at {width}"
        host.set_viewport_size(viewport((1258, 893)))
        button(host, "Дневная тема сайта").click()
        expect(button(host, "Дневная тема сайта")).to_have_attribute("aria-pressed", "true")
        check_frame(host, output, "lobby-day-1258")
        button(host, "Ночная тема сайта").click()

        # A second participant entering without a team only changes the room-wide count.
        room_url = host.url
        assert re.search(r"/alias/[A-Z0-9]{6}$", room_url)
        guest.goto(room_url)
        guest.locator('[name="playerName"]').fill("Лев")
        button(guest, "Войти в комнату").click()
        for page in (host, guest):
            players(page, 2, 2)
        signal(host, "team", 1, 2)
        signal(guest, "team", 0, 2)
        guest.get_by_role("button", name=re.compile("^Посмотреть сложности")).click()
        expect(dialog(guest).locator('input[value="hard"]')).to_be_checked()
        expect(dialog(guest).locator('input[value="normal"]')).to_be_disabled()
        button(dialog(guest), "Закрыть").click()
        button(guest, "Вступить в команду").click()
        for page in (host, guest):
            signal(page, "ready", 0, 2)
            expect(button(page, "Я готов")).to_be_enabled()
        turn_time = host.get_by_role("spinbutton", name="Время хода")
        turn_time.fill("90")
        turn_time.press("Enter")
        guest_parameters = guest.get_by_role("region", name="Параметры партии")
        expect(guest_parameters.get_by_role("spinbutton")).to_have_count(0)
        expect(guest_parameters).to_contain_text("90 сек")
        rules = button(guest.locator(".d006-game--lobby"), "Правила Alias")
        rules.click()
        training = guest.get_by_role("main", name="Правила Alias")
        button(training, "«Его свет помогает кораблям найти берег»").click()
        expect(training.get_by_role("status")).to_contain_text("Верно")
        guest.keyboard.press("Escape")
        expect(rules).to_be_focused()

        # Closing a tab keeps the teammate in the roster during reconnection.
        guest.close()
        players(host, 1, 2)
        signal(host, "team", 1, 2)
        guest = contexts[1].new_page()
        guest.goto(room_url)
        players(host, 2, 2)
        signal(guest, "ready", 0, 2)
        empty_stripes = lit_stripes(host)
        button(guest, "Я готов").click()
        for page in (host, guest):
            signal(page, "ready", 1, 2)
        half_stripes = lit_stripes(host)
        check_frame(host, output, "lobby-ready-1258")
        check_frame(guest, output, "lobby-ready-390")
        guest.set_viewport_size(viewport((320, 844)))
        check_frame(guest, output, "lobby-ready-320")
        difficulty = guest.locator(".d006-game--lobby .d006-parameter--difficulty .d006-parameter__value")
        assert difficulty.evaluate("""el => {
            const text = document.createRange();
            text.selectNodeContents(el.firstChild);
            return text.getClientRects().length === 1;
        }"""), "Do not orphan the last letter of the level on a narrow phone"
        button(guest, "Отменить готовность").click()
        signal(host, "ready", 0, 2)
        for page in (host, guest):
            button(page, "Я готов").click()
        for page in (host, guest):
            signal(page, "ready", 2, 2)
        full_stripes = lit_stripes(host)
        assert empty_stripes + .05 < half_stripes < full_stripes - .05, (
            f"Stripe aperture did not respond to actual team readiness: {empty_stripes, half_stripes, full_stripes}"
        )
        print("Lit stripe area at 0 / 1 / 2 ready:", ", ".join(
            f"{area:.0%}" for area in (empty_stripes, half_stripes, full_stripes)))
        starters = [page for page in (host, guest) if button(page, "Начать ход").count()]
        assert len(starters) == 1, "Only the explainer can start a turn"
        button(starters[0], "Начать ход").click()
        expect(starters[0].locator(".d10-game__word")).to_be_visible()
        expect(starters[0].locator(".d006-game--active .d006-hud-art__right-spine")).to_have_count(1)
        other = guest if starters[0] is host else host
        expect(other.locator(".d10-game__message")).to_contain_text("угадывайте")
        assert not errors, errors
        print("OK: team vs room count, hard difficulty, rules, guest permissions, inline settings, reconnect, "
              "ready/cancel/start with two real players, 320/390/768/1024/1258px and day/night.")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--base", default="http://127.0.0.1:3769")
    cli.add_argument("--screens", type=Path, help="Optional directory for lossless screenshots of the room frame.")
    args = cli.parse_args()
    run(args.base.rstrip("/"), args.screens)
