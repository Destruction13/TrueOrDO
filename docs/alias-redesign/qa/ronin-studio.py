"""Exercise the actual local Ronin editor, including handing a layout to a fresh browser."""
import argparse
import io
import json
from pathlib import Path

from PIL import Image
from playwright.sync_api import expect, sync_playwright


def snapshot(page):
    return page.evaluate("JSON.parse(localStorage.getItem('partychaos.alias.ronin-studio.v1'))")


def by_name(page, name):
    return page.get_by_role("button", name=name, exact=True)

def show_geometry(page):
    field = page.get_by_role("spinbutton", name="Поворот")
    if not field.is_visible():
        page.get_by_text("Положение и поворот", exact=True).click()


def run(browser, base):
    ctx = browser.new_context(viewport={"width": 1440, "height": 940}, accept_downloads=True)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto(base + "/alias/studio/ronin")
    scene = page.frame_locator(".ronin-studio-stage__frame")
    built_in = scene.locator("[data-part-id='upper-trim']")
    expect(built_in).to_be_visible()
    expect(scene.locator(".d006-lobby-art")).to_be_visible()
    original = snapshot(page)
    assert len(original["parts"]) == len(scene.locator("[data-part-id]").all())
    bounds = built_in.bounding_box()
    x, y = bounds["x"] + bounds["width"] / 2, bounds["y"] + bounds["height"] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 38, y + 41, steps=8)
    page.mouse.up()
    moved = snapshot(page)
    old = next(p for p in original["parts"] if p["id"] == "upper-trim")
    new = next(p for p in moved["parts"] if p["id"] == "upper-trim")
    assert new["x"] > old["x"] + 20 and new["y"] > old["y"] + 20
    by_name(page, "Отменить действие").click()
    assert snapshot(page) == original
    by_name(page, "Повторить действие").click()
    assert snapshot(page) == moved

    mark = b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 20"><path fill="#16ef87" d="M0 0h64l-8 20H0z"/></svg>'
    page.locator('input[type=file][accept*="svg"]').set_input_files(
        {"name": "Мой зажим.svg", "mimeType": "image/svg+xml", "buffer": mark})
    part = scene.get_by_role("button", name="Мой зажим", exact=True)
    expect(part).to_be_visible()
    # The new drawing comes from the exact vector embedded in the portable layout.
    expect(scene.locator('[data-ronin-hardware] image')).to_have_count(1)
    custom_before = part.bounding_box()
    show_geometry(page)
    page.get_by_role("radio", name="Справа снизу").check()
    custom_after = part.bounding_box()
    assert abs(custom_before["x"] - custom_after["x"]) < 2 and abs(custom_before["y"] - custom_after["y"]) < 2
    by_name(page, "Копия").click()
    expect(scene.get_by_role("button", name="Мой зажим", exact=True)).to_have_count(2)
    by_name(page, "Удалить").click()
    show_geometry(page)
    rotation = page.get_by_role("spinbutton", name="Поворот")
    rotation.fill("90")
    rotation.press("Enter")
    by_name(page, "Телефон").click()
    assert scene.locator("html").evaluate("e=>e.clientWidth") == 360
    by_name(page, "Компьютер").click()
    assert scene.locator("html").evaluate("e=>e.clientWidth") == 840
    with page.expect_download() as event:
        by_name(page, "Скачать раскладку").click()
    file = event.value.path()
    handed_off = json.loads(Path(file).read_text(encoding="utf-8"))
    assert handed_off == snapshot(page)
    page.reload()
    expect(scene.get_by_role("button", name="Мой зажим", exact=True)).to_be_visible()
    assert snapshot(page) == handed_off

    fresh = browser.new_context(viewport={"width": 390, "height": 844})
    recipient = fresh.new_page()
    recipient.goto(base + "/alias/studio/ronin")
    recipient.locator('input[type=file][accept*="json"]').set_input_files(file)
    new_frame = recipient.frame_locator(".ronin-studio-stage__frame")
    expect(new_frame.get_by_role("button", name="Мой зажим", exact=True)).to_be_visible()
    assert snapshot(recipient) == handed_off
    assert recipient.evaluate("document.documentElement.scrollWidth <= innerWidth")
    fresh.close()

    # The published screenshot shows the starting design, after undoing test edits.
    page.evaluate("localStorage.removeItem('partychaos.alias.ronin-studio.v1')")
    page.reload()
    expect(built_in).to_be_visible()
    expect(scene.locator(".d006-lobby-art")).to_be_visible()
    scene.locator(".d006-lobby-art").evaluate("img=>img.decode()")
    page.evaluate("document.fonts.ready")
    scene.locator("html").evaluate("root=>root.ownerDocument.fonts.ready")
    image = Image.open(io.BytesIO(page.screenshot(animations="disabled"))).convert("RGB")
    image.save(Path(__file__).parent / "screens" / "ronin-studio.webp", "WEBP", quality=92)
    assert not errors, errors
    print("OK: drag, undo/redo, SVG upload, anchors, copy/remove, rotation, two preview sizes, autosave, JSON round trip, phone layout.")
    ctx.close()


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--base", default="http://127.0.0.1:3768")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        try:
            run(browser, args.parse_args().base)
        finally:
            browser.close()
