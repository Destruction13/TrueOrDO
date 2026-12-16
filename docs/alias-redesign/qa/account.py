"""Verify a real password login, invited room, profile and another game on the disposable preview.

Run after starting qa/preview.cjs on port 3768 or 3769. The port selects the
matching disposable SQLite under TEMP. The form authenticates over loopback.
Requires the same dependencies as flows.py plus bcrypt.
"""
import argparse
import json
import re
import secrets
import sqlite3
import tempfile
import time
import uuid
from pathlib import Path

import bcrypt
from playwright.sync_api import expect, sync_playwright
from flows import DESKTOP, PHONE, QA, Walkthrough, button, dialog

NICKNAME = "Кира Тест"
HEADER_WIDTHS = (320, 360, 390, 520, 720, 768, 900, 960, 1000, 1258, 1440, 1585, 1920, 3440)


def check_header(page, walk, state):
    original_size = page.viewport_size
    header = page.get_by_role("banner")
    defects = []
    for width in HEADER_WIDTHS:
        page.set_viewport_size({"width": width, "height": 900})
        header.scroll_into_view_if_needed()
        problems = header.evaluate("""header => {
            const {left, right} = header.getBoundingClientRect();
            const controls = [...header.querySelectorAll('a,button')].filter(element => element.getClientRects().length).map(element => ({
              element, box: element.getBoundingClientRect(), name: element.getAttribute('aria-label') || element.textContent
            }));
            return controls.flatMap(({element,box,name}, index) => {
              const problems = [];
              if (box.width < 43.99 || box.height < 43.99 || box.left < left-.1 || box.right > right+.1)
                problems.push(name + ': size or bounds');
              for (const x of [box.left+1, box.right-1]) {
                for (const y of [box.top+1, box.bottom-1]) {
                  if (!element.contains(document.elementFromPoint(x,y))) problems.push(name + ': blocked pointer target');
                }
              }
              for (const next of controls.slice(index+1)) {
                const overlapX = Math.min(box.right,next.box.right) - Math.max(box.left,next.box.left);
                const overlapY = Math.min(box.bottom,next.box.bottom) - Math.max(box.top,next.box.top);
                if (overlapX > .1 && overlapY > .1) problems.push(name + ' overlaps ' + next.name);
              }
              return problems;
            });
        }""")
        if problems:
            defects.append({"state": state, "width": width, "problems": problems})
    page.set_viewport_size(original_size)
    walk.report.setdefault("headerDefects", []).extend(defects)
    if not defects:
        walk.check("header-" + state, f"Header controls are at least 44×44, do not overlap, and receive pointer hits inside all four corners at {HEADER_WIDTHS}.")


def fixture(origin):
    storage = {
        "http://127.0.0.1:3768": "partychaos-alias-full-preview",
        "http://127.0.0.1:3769": "partychaos-alias-full-preview-3769",
    }
    if origin not in storage:
        raise ValueError("Use a loopback origin served by qa/preview.cjs.")
    temp = Path(tempfile.gettempdir()).resolve()
    db_path = temp / storage[origin] / "preview.sqlite"
    if not db_path.is_file() or db_path.resolve() != db_path:
        raise RuntimeError("Seed and start the dedicated alias preview first.")
    email = f"alias-{uuid.uuid4().hex}@example.invalid"
    password = secrets.token_urlsafe(24)
    password_hash = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()
    now = int(time.time() * 1000)
    with sqlite3.connect(db_path.as_uri() + "?mode=rw", uri=True) as db:
        db.execute("""INSERT INTO User (id, email, nickname, passwordHash, emailVerifiedAt, updatedAt)
                      VALUES (?, ?, ?, ?, ?, ?)""", (uuid.uuid4().hex, email, NICKNAME, password_hash, now, now))
    return email, password


def verify(walk, email, password):
    host = walk.open_player(0, "/alias")
    expect(host.locator(".alias-page.alias-v11")).to_be_visible()
    check_header(host, walk, "entry")
    support = host.get_by_role("navigation", name="Управление интерфейсом")
    sound = button(support, "Звук игры")
    previous_sound = sound.get_attribute("aria-pressed")
    assert previous_sound in ("true", "false")
    sound.focus()
    host.keyboard.press("Space")
    expect(sound).not_to_have_attribute("aria-pressed", previous_sound)
    host.keyboard.press("Enter")
    expect(sound).to_have_attribute("aria-pressed", previous_sound)
    button(host, "Правила Alias").click()
    expect(host.get_by_role("main", name="Правила Alias")).to_be_visible()
    host.keyboard.press("Escape")
    expect(button(host, "Правила Alias")).to_be_focused()
    walk.check("entry-controls", "Rules opened directly from the entry screen. Its sound control changed in both directions with Space and Enter.")
    button(host.get_by_role("banner"), "Настройки").click()
    settings = dialog(host)
    themes = settings.get_by_role("group", name="Тема сайта")
    day = button(themes, "Дневная тема сайта")
    night = button(themes, "Ночная тема сайта")
    day.focus()
    host.keyboard.press("Space")
    expect(day).to_have_attribute("aria-pressed", "true")
    expect(night).to_have_attribute("aria-pressed", "false")
    expect(host.locator(".alias-page.alias-v11")).to_have_attribute("data-alias-theme", "night")
    day.focus()
    host.keyboard.press("Tab")
    expect(night).to_be_focused()
    host.keyboard.press("Enter")
    expect(night).to_have_attribute("aria-pressed", "true")
    expect(day).to_have_attribute("aria-pressed", "false")
    button(settings, "Закрыть").click()
    expect(button(host.get_by_role("banner"), "Настройки")).to_be_focused()
    walk.check("alias-theme", "Day and night site preferences changed by keyboard in settings. The game surface kept the approved night theme.")
    button(host, "Создать комнату").click()
    host.locator("input[name=playerName]").fill("Ведущий")
    button(host, "Открыть комнату").click()
    expect(host.locator(".d10-scene--lobby")).to_be_visible()
    expect(host).to_have_url(re.compile(r"/alias/[A-Z0-9]{6}$"))
    check_header(host, walk, "room")
    code = host.url.rsplit("/", 1)[-1]
    assert re.fullmatch("[A-Z0-9]{6}", code)
    copy = button(host.get_by_role("banner"), "Копировать код комнаты")
    copy.focus()
    host.keyboard.press("Enter")
    expect(host.get_by_role("banner").get_by_role("status")).to_contain_text("Код скопирован")
    assert host.evaluate("navigator.clipboard.readText()") == code
    walk.create_team(host, "Команда Киры")
    button(host, "Пригласить напарника").click()
    expect(host.locator(".d10-roster__invite-slot [role=status]")).to_contain_text("Ссылка скопирована")
    invite = host.evaluate("navigator.clipboard.readText()")
    assert invite.startswith(walk.base + "/alias/" + code + "?team=")
    walk.check("room-header", "Keyboard copy returned the six-character code. The roster returned a same-room invitation targeting the host's actual team.")
    invited = walk.open_player(1, invite[len(walk.base):])
    expect(invited.locator("input[name=roomCode]")).to_have_value(code)
    button(invited, "Войти в аккаунт").click()
    login = dialog(invited)
    expect(login).to_be_visible()
    walk.capture(invited, "login")
    login.get_by_label("Email").fill(email)
    login.get_by_label("Пароль", exact=True).fill(password)
    login.locator("button[type=submit]").click()
    expect(login).to_have_count(0, timeout=12000)
    expect(invited).to_have_url(invite)
    expect(invited.locator("input[name=roomCode]")).to_have_value(code)
    expect(invited.locator(".d10-entry__identity")).to_contain_text(NICKNAME)
    expect(invited.locator("input[name=playerName]")).to_have_count(0)
    walk.check("real-password-login", "Local bcrypt fixture authenticated through the real site login form. Modal returned to the original invite, code intact, with profile nickname in place of guest name.")
    button(invited, "Принять приглашение").click()
    expect(invited).to_have_url(walk.base + "/alias/" + code)
    expect(host.locator(".d10-roster__members")).to_contain_text(NICKNAME)
    expect(invited.locator(".d10-roster__player")).to_have_count(2)
    for page in (host, invited):
        expect(button(page, "Пригласить игрока")).to_be_enabled()
        expect(page.get_by_role("list", name="Игроки команды «Команда Киры»")).to_contain_text(NICKNAME)
    player_id = invited.evaluate("localStorage.getItem('alias:playerId')")
    assert player_id
    invited.reload()
    expect(invited.locator(".d10-roster__player")).to_have_count(2)
    assert invited.evaluate("localStorage.getItem('alias:playerId')") == player_id
    expect(invited.get_by_role("list", name="Игроки команды «Команда Киры»")).to_contain_text(NICKNAME)
    for page in (host, invited):
        expect(page.locator(".v11-room-presence")).to_contain_text("2 онлайн")
    walk.check("team-invite-and-restore", "Two profiles saw the signed-in participant in the invited team. Reload restored the same player record and team with both members online.")
    for player in (host, invited):
        original_size = player.viewport_size
        for width in (DESKTOP[0], PHONE[0]):
            player.set_viewport_size({"width": width, "height": 844})
            rules = button(player.locator(".d006-game--lobby"), "Правила Alias")
            rules.focus()
            player.keyboard.press("Enter")
            expect(player.get_by_role("main", name="Правила Alias")).to_be_visible()
            player.keyboard.press("Escape")
            expect(rules).to_be_focused()
        player.set_viewport_size(original_size)
    walk.check("room-rules", "Both the host and a guest opened and dismissed the rules from the illustrated lobby scene on desktop and mobile.")
    check_header(invited, walk, "account")
    button(invited.get_by_role("banner"), "Настройки").click()
    opener = dialog(invited).get_by_role("button", name="Меню профиля: " + NICKNAME)
    opener.click()
    profile = invited.get_by_role("dialog", name="Карточка вашего профиля")
    expect(profile).to_be_visible()
    expect(profile.get_by_role("button", name="Редактировать профиль")).to_be_visible(timeout=10000)
    expect(profile).to_contain_text(NICKNAME)
    walk.capture(invited, "account-profile", (PHONE,))
    button(profile, "Закрыть карточку").click()
    expect(profile).to_have_count(0)
    expect(button(invited.get_by_role("banner"), "Настройки")).to_be_focused()
    walk.check("account-profile", "Authenticated nickname appeared in the host roster. Reload preserved membership. The profile menu loaded the real self-profile with nickname and edit-profile action, then closed.")
    for p in (invited, host):
        button(p.get_by_role("banner"), "Выйти из комнаты").click()
        button(dialog(p), "Выйти").click()
        expect(button(p, "Создать комнату")).to_be_visible()
    invited.set_viewport_size({"width": DESKTOP[0], "height": DESKTOP[1]})
    invited.get_by_role("navigation", name="Управление интерфейсом").get_by_role("link", name="К играм").click()
    expect(invited).to_have_url(walk.base + "/games")
    expect(invited.get_by_role("heading", name="Во что играем?")).to_be_visible()
    invited.locator('a.catalog-game__play[href="/codenames"]').click()
    expect(invited).to_have_url(walk.base + "/codenames")
    expect(invited.get_by_role("heading", name="Codenames", exact=True)).to_be_visible()
    expect(invited.get_by_role("tabpanel", name="Создать комнату")).to_contain_text(NICKNAME)
    invited.get_by_role("tab", name="Войти по коду").click()
    expect(invited.get_by_role("tabpanel", name="Войти по коду").get_by_role("textbox")).to_be_visible()
    walk.check("catalog-codenames", "After leaving Alias, the real catalogue opened Codenames under the same account. Both its create panel and join-by-code form worked; no Codenames session was created.")
    assert not walk.page_errors, walk.page_errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:3769")
    parser.add_argument("--out", type=Path, default=QA / "v11")
    options = parser.parse_args()
    base = options.base.rstrip("/")
    email, password = fixture(base)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome")
        try:
            walk = Walkthrough(browser, base, options.out)
            verify(walk, email, password)
            report = {k: walk.report[k] for k in ("origin", "browser", "startedUTC", "checks", "screens", "headerDefects")}
            report.update({"passed": not report["headerDefects"], "pageErrors": walk.page_errors,
                           "fixture": "Synthetic verified user, random password, dedicated preview SQLite only."})
            (options.out / "account-results.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            assert report["passed"], report["headerDefects"]
        finally:
            browser.close()
