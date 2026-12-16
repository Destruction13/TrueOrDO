"""Validate source vectors, editor sizes and standalone HTML, including the phone layout."""
import argparse
import io
import json
import tempfile
from pathlib import Path
from xml.etree import ElementTree as ET

from PIL import Image
from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[3]
UI = ROOT / "client/src/components/alias/studio"
STORE = "partychaos.alias.page-studio.v1"


def validate_catalog():
    assets = [entry for source in UI.glob("catalog*.json") for entry in json.loads(source.read_text(encoding="utf8"))]
    assert len(assets) >= 100 and len(set(e["id"] for e in assets)) == len(assets)
    for entry in assets:
        path = ROOT / "client/public" / entry["src"].lstrip("/")
        svg = ET.parse(path).getroot()
        assert list(map(float, svg.get("viewBox").split())) == [0, 0, entry["width"], entry["height"]], path
        tags = [node.tag.split("}")[-1] for node in svg.iter()]
        assert "image" not in tags and "foreignObject" not in tags and "script" not in tags, path
        assert any(tag in tags for tag in ("path", "rect", "circle", "polygon", "line", "polyline")), path
    return assets


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def numeric(page, name):
    return page.get_by_role("spinbutton", name=name, exact=True)


def assign(locator, value):
    locator.fill(str(value))
    locator.press("Enter")


def saved(page):
    return page.evaluate("(key) => JSON.parse(localStorage.getItem(key))", STORE)

def centre(locator):
    box = locator.bounding_box()
    return (box["x"] + box["width"]/2, box["y"] + box["height"]/2)


def run(browser, base, assets):
    ctx = browser.new_context(viewport={"width": 1170, "height": 850}, accept_downloads=True)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto(base + "/alias/studio/page")
    scene = page.frame_locator("iframe")
    expect(scene.locator(".workshop-page-plane")).to_be_visible()
    assert saved(page)["parts"] == [] and saved(page)["scene"] == "page"
    expand = button(page, "Развернуть библиотеку")
    expand.click()
    picker = page.get_by_role("dialog", name="Библиотека деталей")
    expect(picker).to_be_visible()
    expect(picker.get_by_role("button", name="Добавить: " + assets[0]["label"], exact=True)).to_have_count(1)
    page.evaluate("document.fonts.ready")
    picker.locator("img").first.evaluate("img => img.decode()")
    screenshot = Image.open(io.BytesIO(page.screenshot(animations="disabled")))
    screenshot.save(Path(__file__).parent / "screens" / "workshop-library.webp", "WEBP", quality=92)
    page.keyboard.press("Escape")
    expect(expand).to_be_focused()

    entry = next(e for e in assets if e["category"] == "Кольца" and e["id"].startswith("signal-"))
    search = page.get_by_role("searchbox", name="Поиск деталей")
    search.fill(entry["label"])
    button(page, "Добавить: " + entry["label"]).click()
    size = {name: numeric(page,name) for name in ("Ширина", "Высота")}
    lock = page.get_by_role("checkbox", name="Сохранять пропорции")
    lock.check()
    original_ratio = float(size["Ширина"].input_value()) / float(size["Высота"].input_value())
    assign(size["Ширина"], 240)
    page.wait_for_function("value=>Math.abs(Number(document.querySelector('input[aria-label=Высота]').value)-value)<1", arg=240/original_ratio)
    lock.uncheck()
    assign(size["Высота"], 130)
    assert float(size["Ширина"].input_value()) == 240
    top_left = scene.locator("[data-size-handle='nw']")
    x, y = centre(top_left)
    opposite = scene.locator("[data-size-handle='se']")
    fixed = centre(opposite)
    page.mouse.move(x,y)
    page.mouse.down()
    page.mouse.move(x-18,y-15,steps=5)
    page.mouse.up()
    assert float(size["Ширина"].input_value()) > 250 and float(size["Высота"].input_value()) > 140
    assert all(abs(p-q)<2 for p,q in zip(fixed, centre(opposite)))
    button(page,"Отменить действие").click()
    assert float(size["Ширина"].input_value()) == 240
    image = Image.open(io.BytesIO(page.screenshot(animations="disabled")))
    image.save(Path(__file__).parent / "screens" / "workshop-edit-1170.webp", "WEBP", quality=92)
    target = scene.locator("[data-size-handle='se']")
    rect = target.bounding_box()
    x,y = rect["x"]+rect["width"]/2, rect["y"]+rect["height"]/2
    page.mouse.move(x,y)
    page.mouse.down()
    page.mouse.move(x+22,y+17, steps=4)
    page.mouse.up()
    assert float(size["Ширина"].input_value()) > 255 and float(size["Высота"].input_value()) > 140
    desktop = saved(page)["parts"][0].copy()
    button(page, "Телефон").click()
    expect(scene.locator(".workshop-page-plane")).to_have_css("width", "390px")
    item = scene.locator("[data-part-id]").first
    bounds, canvas = item.bounding_box(), scene.locator(".workshop-page-plane").bounding_box()
    assert canvas["x"]-2 <= bounds["x"] < canvas["x"]+canvas["width"]-5
    assign(size["Ширина"], 155)
    phone_part = saved(page)["parts"][0]
    assert phone_part["mobile"]["width"] == 155 and phone_part["width"] == desktop["width"]
    button(page, "Компьютер").click()
    assert float(size["Ширина"].input_value()) == round(desktop["width"], 2) or abs(float(size["Ширина"].input_value()) - desktop["width"]) < 1

    search.fill("Надпись")
    button(page, "Добавить: Надпись").click()
    assign(page.get_by_role("textbox", name="Текст", exact=True), "В каталог")
    assign(page.get_by_role("textbox", name="Ссылка", exact=True), "https://example.com/collection")
    with page.expect_download() as exported:
        button(page, "Скачать HTML").click()
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "page.html"
        exported.value.save_as(path)
        html = path.read_text(encoding="utf8")
        assert "data:image/svg+xml" in html and entry["src"] not in html and "<script" not in html
        independent = browser.new_context(offline=True, viewport={"width": 1200, "height": 810})
        standalone = independent.new_page()
        requests = []
        standalone.on("request", lambda request: requests.append(request.url))
        standalone.goto(path.as_uri())
        for width, device in ((1200, "desktop"), (390, "mobile")):
            standalone.set_viewport_size({"width":width,"height":850})
            actual = standalone.locator(f"main > svg.{device}")
            expect(actual).to_be_visible()
            expect(actual.get_by_text("В каталог", exact=True)).to_be_visible()
            expect(actual.locator("a")).to_have_attribute("href", "https://example.com/collection")
            expect(actual.locator("image")).to_have_count(1)
            picture = actual.locator("image").bounding_box()
            assert 0 < picture["width"] and picture["x"] < width
        assert not any(url.startswith(("http://", "https://")) for url in requests), requests
        independent.close()
    before = saved(page)
    page.reload()
    expect(scene.locator("[data-part-id]")).to_have_count(2)
    assert saved(page) == before

    page.goto(base + "/alias/studio/atlas")
    expect(scene.locator("[data-part-id]")).to_have_count(len(assets))
    figures = scene.locator("[data-ronin-hardware] image")
    expect(figures).to_have_count(len(assets))
    # All artwork has its own on-canvas target on both editions of the sheet.
    for device in ("Компьютер", "Телефон"):
        button(page, device).click()
        frame_width = 1200 if device == "Компьютер" else 390
        expect(scene.locator(".workshop-page-plane")).to_have_css("width", f"{frame_width}px")
        assert figures.evaluate_all("""items=>items.every(item=>{
            const a=item.getBoundingClientRect(), b=item.closest('.workshop-page-plane').getBoundingClientRect();
            return a.width>0 && a.height>0 && a.left>=b.left-1 && a.top>=b.top-1 && a.right<=b.right+1 && a.bottom<=b.bottom+1
        })""")
        if device == "Компьютер":
            figures.first.evaluate("""async first => {
                const urls = [...first.closest('svg').querySelectorAll('image')].map(el=>el.getAttribute('href'));
                await Promise.all(urls.map(src=>{ const img=new Image(); img.src=src; return img.decode() }));
            }""")
            page.evaluate("document.fonts.ready")
            board_image = Image.open(io.BytesIO(page.screenshot(animations="disabled")))
            board_image.save(Path(__file__).parent / "screens" / "workshop-atlas.webp", "WEBP", quality=94)
    assert saved(page) == before
    # Recreate the old atlas showing all 107 parts over the lobby, including an edited sample.
    atlas_key = "partychaos.alias.atlas-studio.v1"
    old_sheet = page.evaluate("""key=>{
        const sheet=JSON.parse(localStorage.getItem(key));
        sheet.scene='lobby'; sheet.parts[0].rotation=12; sheet.parts[0].x+=3;
        localStorage.setItem(key,JSON.stringify(sheet)); return sheet;
    }""", atlas_key)
    page.reload()
    expect(scene.locator(".workshop-page-plane")).to_be_visible()
    expect(scene.locator(".d006-lobby-art")).to_have_count(0)
    expect(page.get_by_role("link", name="Перейти к моему макету")).to_be_visible()
    sample = old_sheet["parts"][0]
    scene.locator(f'[data-part-id="{sample["id"]}"]').click()
    button(page, "В мой макет").click()
    page.wait_for_url(base + "/alias/studio/page")
    expect(scene.locator("[data-part-id]")).to_have_count(len(before["parts"])+1)
    copied = saved(page)["parts"]
    assert copied[:-1] == before["parts"] and copied[-1]["id"] != sample["id"]
    assert all(copied[-1].get(k) == sample.get(k) for k in ("type","width","height","scale","rotation","flip"))
    page.reload()
    expect(scene.locator("[data-part-id]")).to_have_count(len(copied))
    assert page.evaluate("(key)=>JSON.parse(localStorage.getItem(key)).parts",atlas_key) == old_sheet["parts"]
    assert not errors, errors
    ctx.close()
    print(f"OK: {len(assets)} distinct SVGs, aspect lock, two-axis resize, corner drag, independent phone override, text, link, autosave, offline HTML.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://127.0.0.1:3768")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        try:
            run(browser, args.base, validate_catalog())
        finally:
            browser.close()
