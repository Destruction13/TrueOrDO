"""Run python docs/alias-redesign/qa/entry-lights.py against the preview on :3769."""
import argparse
import json
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path

from PIL import Image
from playwright.sync_api import expect, sync_playwright

VENTS = ".v11-entry-metal__vent"
OUTPUT = Path(__file__).with_name("v11") / "entry-lights.json"


def settings(page):
    page.get_by_role("banner").get_by_role("button", name="Настройки").click()
    dialog = page.get_by_role("dialog", name="Настройки")
    expect(dialog).to_be_visible()
    return dialog


def pixels(page):
    centers = page.locator(VENTS).evaluate_all("""vents => vents.map(el => {
      const shape = el.lastElementChild, box = shape.getBBox();
      const point = new DOMPoint(box.x + box.width/2, box.y + box.height/2)
        .matrixTransform(shape.getScreenCTM());
      return [Math.round(point.x), Math.round(point.y)];
    })""")
    image = Image.open(BytesIO(page.screenshot())).convert("RGB")
    return [image.getpixel(tuple(point)) for point in centers]


def animation_state(page):
    return page.locator(VENTS).evaluate_all("""els => ({
      animations: els.reduce((n,e) => n + e.getAnimations().length, 0),
      opacity: els.map(e => +Number(getComputedStyle(e).opacity).toFixed(3)),
    })""")


def static_sample(page):
    expect(page.locator(".alias-page.alias-v11").first).to_have_attribute("data-alias-effects", "static")
    state = animation_state(page)
    assert state["animations"] == 0 and len(set(state["opacity"])) == 1 and state["opacity"][0] > 0, state
    before = pixels(page)
    page.wait_for_timeout(650)
    after = pixels(page)
    assert before == after and all(r - g > 40 for r, g, b in after), (before, after)
    return {**state, "stable_ms": 650, "rgb": after}


def sequence(page, width, height):
    page.set_viewport_size({"width": width, "height": height})
    page.locator(".v11-entry-metal").scroll_into_view_if_needed()
    assert animation_state(page)["animations"] == 3
    samples = []
    for t, peak in [(280, 0), (730, 1), (1180, 2), (3130, 0)]:
        page.locator(VENTS).evaluate_all("""(els,t) => els.forEach(el => {
          const a = el.getAnimations()[0]; a.pause(); a.currentTime = t;
        })""", t)
        colors = pixels(page)
        red = [r - g for r, g, b in colors]
        assert red[peak] > max(n for j, n in enumerate(red) if j != peak) + 15, (t, colors)
        samples.append({"ms": t, "peak": peak + 1, "red_minus_green": red})
    return {"viewport": [width, height], "samples": samples}


def run(browser, base):
    context = browser.new_context(viewport={"width": 1585, "height": 992}, device_scale_factor=1,
                                  reduced_motion="no-preference")
    try:
        page = context.new_page()
        page.goto(base.rstrip("/") + "/alias")
        expect(page.locator(VENTS)).to_have_count(3)
        page.evaluate("document.fonts.ready")
        root = page.locator(".alias-page.alias-v11").first
        expect(root).to_have_attribute("data-alias-effects", "enabled")
        first_time = page.locator(VENTS).first.evaluate("e => e.getAnimations()[0].currentTime")
        page.wait_for_function("(t) => document.querySelector('.v11-entry-metal__vent').getAnimations()[0].currentTime > t+120", arg=first_time)
        result = {"origin": base, "route": "/alias", "chrome": browser.version,
                  "utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                  "natural_clock_advanced_ms": 120,
                  "sequence": [sequence(page, 1585, 992), sequence(page, 390, 844)]}
        toggle = settings(page).get_by_role("button", name="Анимация интерфейса")
        expect(toggle).to_have_attribute("aria-pressed", "true")
        toggle.click()
        page.keyboard.press("Escape")
        result["settings_off"] = static_sample(page)
        page.reload()
        expect(page.locator(VENTS)).to_have_count(3)
        expect(root).to_have_attribute("data-alias-effects", "static")
        toggle = settings(page).get_by_role("button", name="Анимация интерфейса")
        expect(toggle).to_have_attribute("aria-pressed", "false")
        toggle.click()
        page.keyboard.press("Escape")
        expect(root).to_have_attribute("data-alias-effects", "enabled")
        assert animation_state(page)["animations"] == 3
        result["settings_persisted_and_resumed"] = True
        page.emulate_media(reduced_motion="reduce")
        result["prefers_reduced_motion"] = static_sample(page)
        toggle = settings(page).get_by_role("button", name="Анимация интерфейса")
        expect(toggle).to_be_disabled()
        expect(toggle).to_have_attribute("aria-pressed", "false")
        result["reduced_motion_disables_toggle"] = True
        return result
    finally:
        context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:3769")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome")
        try:
            report = run(browser, parser.parse_args().base)
        finally:
            browser.close()
    OUTPUT.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(OUTPUT)
