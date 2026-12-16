"""Capture the production Alias component at the reference pose on disposable preview :3769.

Run python docs/alias-redesign/qa/v11-reference.py while qa/preview.cjs 3769 is running.
All four participants join through the real UI. Only the room this script creates is
seeded in preview.sqlite, with prior-round scores and a deterministic dictionary deck.
"""
import json
import sqlite3
from hashlib import sha256
from contextlib import closing
from io import BytesIO
from pathlib import Path
from tempfile import gettempdir

from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import expect, sync_playwright

from flows import QA, Walkthrough, button, dialog, team, viewport

BASE = "http://127.0.0.1:3769"
OUT = QA / "v11" / "reference"
REFERENCE = QA.parent / "references" / "v11" / "approved-v11.png"
SIZE = (1585, 992)
NAMES = ["Бук", "Даня", "Нико", "Мира"]
TEAMS = ["Ронины", "Тени"]
WORD = ".v11-round__word"
REFERENCE_WORD = "небоскрёб"


def prepare(walk):
    host = walk.open_player(0, "/alias")
    button(host, "Создать комнату").click()
    host.locator('[name="playerName"]').fill(NAMES[0])
    button(host, "Открыть комнату").click()
    walk.create_team(host, TEAMS[0])
    code = host.url.rsplit("/", 1)[1]
    for index in range(1, 4):
        page = walk.open_player(index, "/alias/" + code)
        page.locator('[name="playerName"]').fill(NAMES[index])
        button(page, "Войти в комнату").click()
        if index == 2:
            walk.create_team(page, TEAMS[1])
        else:
            button(team(page, TEAMS[index // 2]), "Вступить в команду").click()
    expect(host.locator(".d10-roster__player")).to_have_count(4)
    return host, code


def set_reference_deck(code):
    db = Path(gettempdir()) / "partychaos-alias-full-preview-3769" / "preview.sqlite"
    with closing(sqlite3.connect(db.resolve().as_uri() + "?mode=rw", uri=True)) as conn, conn:
        room_id, raw_settings = conn.execute(
            "SELECT id,settings FROM AliasRoom WHERE code=? AND status='lobby' AND gameStartedAt IS NULL", (code,)
        ).fetchone()
        roster = conn.execute("SELECT name FROM AliasPlayer WHERE roomId=?", (room_id,)).fetchall()
        assert sorted(name for name, in roster) == sorted(NAMES)
        teams = conn.execute("SELECT name,turnOrder FROM AliasTeam WHERE roomId=? ORDER BY turnOrder", (room_id,)).fetchall()
        assert [name for name, order in teams] == TEAMS
        dictionary = conn.execute(
            "SELECT id,text FROM AliasWord WHERE difficulty='normal' AND isActive=1 ORDER BY text"
        ).fetchall()
        ref_word = next(pair for pair in dictionary if pair[1] == REFERENCE_WORD)
        long_word = max(dictionary, key=lambda pair: len(pair[1]))
        deck = [*dictionary[:5], ref_word, long_word, *dictionary[5:8]]
        assert len(set(word for _, word in deck)) == len(deck)
        settings = json.loads(raw_settings)
        settings.update(skipPenalty=-1, roundNumber=1, lastTurnOrder=teams[-1][1])
        conn.execute("UPDATE AliasRoom SET deck=?,settings=?,gameStartedAt=createdAt WHERE id=?",
                     (json.dumps([key for key, text in deck]), json.dumps(settings), room_id))
        conn.executemany("UPDATE AliasTeam SET score=? WHERE name=? AND roomId=?",
                         [(5, TEAMS[0], room_id), (3, TEAMS[1], room_id)])
    return [word for key, word in deck]


def settle(page):
    page.evaluate("document.fonts.ready")
    page.evaluate("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")


def compare(page):
    reference = Image.open(REFERENCE).convert("RGB")
    actual = Image.open(BytesIO(page.screenshot(animations="disabled", scale="css"))).convert("RGB")
    text_selectors = ".v11-round__word, .v11-round__action-text, .v11-round__stats > span, .v11-round__stats > i"
    hidden_ink = Image.open(BytesIO(page.screenshot(animations="disabled", scale="css",
        style=f"{text_selectors} {{ visibility:hidden !important; }}"))).convert("RGB")
    assert actual.size == reference.size == SIZE
    diff = ImageChops.difference(reference, actual)
    actual.save(OUT / "active-1585.png", optimize=True)
    Image.blend(reference, actual, .5).save(OUT / "overlay-50.png", optimize=True)
    diff.save(OUT / "difference.png", optimize=True)
    anchors = {}
    for selector in [".v11-header", ".v11-header__tab", ".v11-header__code-tab", ".d10-roster__team",
                     ".v11-round__crest", ".v11-round__shell", ".v11-round__roundplate",
                     ".v11-round__clock", WORD, ".v11-round__action", ".v11-round__stats"]:
        anchors[selector] = page.locator(selector).evaluate_all("""items => items.map(el => {
          const r = el.getBoundingClientRect(); return [r.x,r.y,r.width,r.height].map(Math.round);
        })""")
    # Keep the unmodified difference above. The separate ink-aware metric masks
    # only changed glyph pixels, all inside the designated native-text areas.
    ink = Image.new("L", SIZE, 0)
    actual_ink = ImageChops.difference(actual, hidden_ink).convert("L").point(lambda p: 255 if p else 0)
    text_bounds = page.locator(text_selectors).evaluate_all("""elements => elements.map(e => {
      const r=e.getBoundingClientRect(); return [Math.floor(r.left)-2,Math.floor(r.top)-2,Math.ceil(r.right)+2,Math.ceil(r.bottom)+2];
    })""")
    for rect in text_bounds:
        ink.paste(actual_ink.crop(rect), rect[:2])
    # Reference coordinates isolate ink on calm faces, excluding the border and hatches.
    source_text = [(738,395,1251,506), (705,675,907,720), (1075,675,1324,720),
                   (845,793,1132,821), (48,886,320,925)]
    reference_ink = Image.new("L", SIZE, 0)
    for rect in source_text:
        pixels = reference.crop(rect).convert("L").point(lambda p: 255 if p >= 80 else 0)
        reference_ink.paste(pixels, rect[:2])
    ink = ImageChops.lighter(ink, reference_ink)
    ink.save(OUT / "typography-mask.png")
    typography = page.evaluate("""() => Object.fromEntries(['Alias Manrope','Alias Roboto Condensed'].map(
      name => [name, [...document.fonts].some(f => f.family.replaceAll('"','') === name && f.status === 'loaded')]
    ))""")
    assert all(typography.values()), typography
    return {"dimensions": list(SIZE), "nativePixels": True, "rawDifferenceMaskedPixels": 0,
            "typographyExcludedPixels": ink.histogram()[255], "loadedFonts": typography,
            "referenceSHA256": sha256(REFERENCE.read_bytes()).hexdigest(),
            "meanDifferenceOutsideTypographyRGB": [round(x,3) for x in ImageStat.Stat(diff, ImageChops.invert(ink)).mean],
            "rawMeanAbsoluteDifferenceRGB": [round(value, 3) for value in ImageStat.Stat(diff).mean],
            "anchorsXYWH": anchors}


def mobile_check(page, size):
    page.set_viewport_size(viewport(size))
    page.evaluate("window.scrollTo(0,0)")
    settle(page)
    geometry = page.evaluate("""() => {
      const rect = s => document.querySelector(s).getBoundingClientRect();
      const box = rect('.v11-round__word-box'), word = rect('.v11-round__word');
      const r = document.createRange(); r.selectNodeContents(document.querySelector('.v11-round__word'));
      const ink = Array.from(r.getClientRects());
      const header = rect('.v11-header'), copy = rect('.v11-header__copy');
      const buttons = [...document.querySelectorAll('.v11-header button,.v11-round__action')].map(b => {
        const q = b.getBoundingClientRect();
        return {label: b.getAttribute('aria-label') || b.textContent.trim(), target: [q.width,q.height], rect: [q.left,q.top,q.right,q.bottom]};
      });
      return {viewport: innerWidth, scrollWidth: document.documentElement.scrollWidth,
        copyRight: copy.right, headerRight: header.right, word: document.querySelector('.v11-round__word').textContent,
        font: getComputedStyle(document.querySelector('.v11-round__word')).font,
        fits: ink.length > 0 && ink.every(q => q.left >= box.left-1 && q.right <= box.right+1 &&
          q.top >= box.top-2 && q.bottom <= box.bottom+2), lines: ink.length, buttons};
    }""")
    assert geometry["scrollWidth"] == size[0] and geometry["fits"], geometry
    for control in geometry["buttons"]:
        assert min(control["target"]) >= 43.95, (size, control)
    for index, first in enumerate(geometry["buttons"]):
        left, top, right, bottom = first["rect"]
        for second in geometry["buttons"][index + 1:]:
            x, y, x2, y2 = second["rect"]
            assert min(right, x2) - max(left, x) <= .1 or min(bottom, y2) - max(top, y) <= .1, (size, first, second)
    assert geometry["copyRight"] <= geometry["headerRight"] + .1, geometry
    page.screenshot(path=OUT / f"long-word-{size[0]}.png", animations="disabled", scale="css")
    return geometry


def run(browser):
    OUT.mkdir(parents=True, exist_ok=True)
    walk = Walkthrough(browser, BASE, OUT.parent)
    host, code = prepare(walk)
    deck = set_reference_deck(code)
    # A waiting team's reconnect broadcasts a fresh snapshot to both active players.
    # Reloading the active team would legitimately rotate its turn to the waiting team.
    walk.pages[-1].reload()
    expect(walk.pages[-1].locator(".d10-roster__player")).to_have_count(4)
    expect(host.get_by_text("4 онлайн", exact=True)).to_be_visible()
    expect(team(host, TEAMS[0]).locator(".d10-roster__score")).to_contain_text("5")
    for p in walk.pages[:2]:
        button(p, "Я готов").click()
    explainer = next(p for p in walk.pages[:2]
                     if "Объясняет " + NAMES[walk.pages.index(p)] in p.locator(".d10-scene__team-info").inner_text())
    button(explainer, "Начать ход").click()
    host = explainer
    host.set_viewport_size(viewport(SIZE))
    for index, label in enumerate(["Угадано"] * 4 + ["Пропустить"]):
        expect(host.locator(WORD)).to_have_text(deck[index], ignore_case=True)
        button(host, label).click()
    expect(host.locator(WORD)).to_have_text(REFERENCE_WORD, ignore_case=True)
    expect(host.locator(".v11-round__stats")).to_contain_text("Угадано 4")
    expect(host.locator(".v11-round__stats")).to_contain_text("Пропущено 1")
    for index, score in enumerate((8, 3)):
        expect(host.locator(".d10-roster__score").nth(index)).to_have_attribute("aria-label", f"{score} из 30 очков")
    expect(host.locator(".v11-round__roundplate")).to_contain_text("Раунд 2", ignore_case=True)
    host.locator("h2#v11-round-title").focus()
    host.mouse.move(0, 0)
    host.evaluate("window.scrollTo(0,0)")
    settle(host)
    expect(host.locator(".v11-round__timer")).to_have_text("00:45", timeout=20000)
    report = {"browser": browser.version, "origin": BASE,
              "buildAssets": host.evaluate("""performance.getEntriesByType('resource').map(x=>new URL(x.name).pathname)
                .filter(x=>x.startsWith('/assets/AliasPage-'))"""), "fixture": {
        "roomCode": code, "names": NAMES, "teams": TEAMS, "score": [8,3], "turn": 2,
        "timer": "00:45", "word": REFERENCE_WORD, "guessed": 4, "skipped": 1,
        "differencesFromArtwork": "The room code is generated by the server. The live roster also identifies player roles. The artwork caption is omitted; comparison images include every pixel."},
        "comparison": compare(host), "responsive": []}
    host.keyboard.press("ArrowLeft")
    expect(host.locator(WORD)).to_have_text(deck[6], ignore_case=True)
    expect(host.locator(".v11-round__stats")).to_contain_text("Угадано 5")
    for size in [(390,844), (768,1024), (320,800)]:
        report["responsive"].append(mobile_check(host, size))
    host.keyboard.press("ArrowRight")
    expect(host.locator(WORD)).to_have_text(deck[7], ignore_case=True)
    expect(host.locator(".v11-round__stats")).to_contain_text("Пропущено 2")
    report["keyboard"] = "ArrowLeft accepted the reference word. ArrowRight skipped the long word. Both actions advanced exactly one fixture word."
    assert not walk.page_errors, walk.page_errors
    (OUT / "measurements.json").write_text(json.dumps(report, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    for p in reversed(walk.pages):
        button(p.get_by_role("banner"), "Выйти из комнаты").click()
        button(dialog(p), "Выйти").click()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome")
        try:
            run(browser)
        finally:
            browser.close()
