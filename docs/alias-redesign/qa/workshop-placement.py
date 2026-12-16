"""Drag a real library card across the scaled iframe and measure its final on-screen center."""
import argparse
import math

from playwright.sync_api import expect, sync_playwright


PART = "Добавить: Панель с тремя метками"


def position(page, route, device, ratio):
    page.goto(route)
    scene = page.frame_locator(".ronin-studio-stage__frame")
    svg = scene.locator("svg[data-ronin-hardware]")
    expect(svg).to_be_visible()
    page.get_by_role("button", name=device, exact=True).click()
    source = page.get_by_role("button", name=PART, exact=True)
    expect(source).to_have_attribute("draggable", "true")
    source.scroll_into_view_if_needed()
    expect(svg).to_be_visible()
    # Browser-space boxes include the iframe and its CSS scale. The app must
    # convert the destination back to game coordinates, then render at this point.
    rect = svg.bounding_box()
    dest = (round(rect["x"] + ratio[0] * rect["width"]), round(rect["y"] + ratio[1] * rect["height"]))
    src = source.bounding_box()
    start = (src["x"] + src["width"]/2, src["y"] + src["height"]/2)
    assert 0 <= dest[0] < page.viewport_size["width"] and 0 <= dest[1] < page.viewport_size["height"], (rect, dest)
    items = scene.locator("[data-part-id]")
    count = items.count()
    page.mouse.move(*start)
    page.mouse.down()
    page.mouse.move(start[0]+12, start[1], steps=4)
    expect(page.locator(".ronin-studio-stage__drop")).to_be_visible()
    page.mouse.move(*dest, steps=12)
    page.mouse.move(dest[0]+1, dest[1])
    page.mouse.move(*dest)
    page.mouse.up()
    expect(items).to_have_count(count + 1)
    expect(page.locator(".ronin-studio-stage__drop")).to_have_count(0)
    shape = items.last.bounding_box()
    center = (shape["x"] + shape["width"]/2, shape["y"] + shape["height"]/2)
    error = math.dist(center, dest)
    assert error < 2.2, f"{device}: released at {dest}, drawn at {center}, error {error:.2f}px"
    page.get_by_role("button", name="Отменить действие", exact=True).click()
    expect(items).to_have_count(count)
    print(f"{route.split('/')[-1]} · {device}: dropped within {error:.2f} screen px; undo removed one layer.")


def click_fallbacks(browser, base):
    desktop = browser.new_context(viewport={"width": 1170, "height": 900})
    page = desktop.new_page()
    page.goto(base + "/alias/studio/page")
    source = page.get_by_role("button", name=PART, exact=True)
    scene = page.frame_locator("iframe")
    source.focus()
    source.press("Enter")
    expect(scene.locator("[data-part-id]")).to_have_count(1)
    card = source.bounding_box()
    x, y = card["x"] + card["width"]/2, card["y"] + card["height"]/2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 14, y, steps=4)
    expect(page.locator(".ronin-studio-stage__drop")).to_be_visible()
    page.mouse.up()
    expect(page.locator(".ronin-studio-stage__drop")).to_have_count(0)
    expect(scene.locator("[data-part-id]")).to_have_count(1)
    desktop.close()

    phone = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    page = phone.new_page()
    page.goto(base + "/alias/studio/page")
    page.get_by_role("button", name=PART, exact=True).tap()
    expect(page.frame_locator("iframe").locator("[data-part-id]")).to_have_count(1)
    phone.close()
    print("Enter and phone tap each placed one part; releasing outside the canvas preserved the layout.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:3768")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        try:
            ctx = browser.new_context(viewport={"width": 1170, "height": 930}, device_scale_factor=2)
            page = ctx.new_page()
            for route, device, ratio in (
                ("page", "Компьютер", (.5, .5)),
                ("page", "Телефон", (.61, .34)),
                ("ronin", "Компьютер", (.67, .51)),
                ("ronin", "Телефон", (.68, .39)),
            ):
                position(page, f"{args.base}/alias/studio/{route}", device, ratio)
            ctx.close()
            click_fallbacks(browser, args.base)
        finally:
            browser.close()
