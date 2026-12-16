"""Four isolated Chromium profiles exercise Alias over its real local production server.

Seed a disposable Alias database and serve the built client and sockets on loopback
port 3768 or 3769. Run: python docs/alias-redesign/qa/flows.py
Requires Playwright, Chrome and Pillow. No API calls create or advance the game.
"""
import argparse
import io
import json
import platform
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from PIL import Image
from playwright.sync_api import expect, sync_playwright

QA = Path(__file__).resolve().parent
REPO = QA.parents[2]
DESKTOP = (1440, 900)
PHONE = (390, 844)
LOBBY = ".d10-scene--lobby"
REVIEW = ".d10-scene--review"
FINISH = ".d10-scene--finish"
WORD = ".d10-game__word"
TEAMS = ["Сигнал", "Орбита"]
NAMES = ["Ася", "Тимур", "Ника", "Марк"]
LEVELS = {"easy": "Лёгкий", "normal": "Средний", "hard": "Сложный"}


def button(scope, name):
    return scope.get_by_role("button", name=name, exact=True)


def viewport(size):
    return {"width": size[0], "height": size[1]}


def team(page, name):
    return page.locator(".d10-roster__team").filter(has=page.get_by_role("heading", name=name, exact=True))


def dialog(page):
    return page.get_by_role("dialog")


def measure_result_action(page):
    action = page.locator(".v11-room-panel .d10-scene-button--primary")
    metrics = action.evaluate("""button => {
        const box = button.getBoundingClientRect();
        const label = Array.from(button.childNodes).find(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
        const range = document.createRange();
        range.selectNodeContents(label);
        const lines = Array.from(range.getClientRects()).filter(r => r.width && r.height);
        return {
          label: label.textContent.trim(), viewport: innerWidth, lines: lines.length,
          buttonWidth: +box.width.toFixed(2), textWidth: +range.getBoundingClientRect().width.toFixed(2),
          insideFace: lines.every(r => r.left >= box.left + box.width * .125
              && r.right <= box.right - box.width * .035 && r.top >= box.top + box.height * .18
              && r.bottom <= box.bottom - box.height * .18)
        };
    }""")
    assert metrics["lines"] == 1 and metrics["insideFace"], metrics
    return metrics


class Walkthrough:
    def __init__(self, browser, base, output):
        self.browser = browser
        self.base = base
        self.output = output
        self.screens = output / "screens"
        self.screens.mkdir(parents=True, exist_ok=True)
        self.pages = []
        self.relay = {}
        self.page_errors = []
        self.report = {
            "origin": base, "startedUTC": datetime.now(timezone.utc).isoformat(),
            "browser": browser.version, "platform": platform.platform(),
            "transport": "Four separate guest browser contexts on a disposable loopback server. Actions through UI.",
            "checks": [], "screens": {}, "observedDictionaryWords": {},
        }
        self.words = {
            key: {word.strip().casefold() for word in (REPO / "server/data/alias" / f"{key}.txt").read_text(encoding="utf-8-sig").splitlines()}
            for key in LEVELS
        }

    def check(self, key, evidence):
        self.report["checks"].append({"id": key, "evidence": evidence})
        print(key, flush=True)

    def open_player(self, index, path, *, motion="reduce", capture_socket=False):
        ctx = self.browser.new_context(locale="ru-RU", viewport=viewport(DESKTOP if index == 0 else PHONE),
                                       color_scheme="dark", reduced_motion=motion,
                                       permissions=["clipboard-read", "clipboard-write"])
        # A dedicated local environment is the only allowed destination for this test.
        ctx.route("**/*", lambda route: route.continue_() if urlsplit(route.request.url).netloc == urlsplit(self.base).netloc else route.abort())
        p = ctx.new_page()
        p.set_default_timeout(9000)
        p.on("pageerror", lambda err: self.page_errors.append(str(err)))
        if index == 3 or capture_socket:
            def intercept(socket):
                self.relay["browser"] = socket
                self.relay["server"] = socket.connect_to_server()
            p.route_web_socket("**/socket.io/**", intercept)
        p.goto(self.base + path)
        self.pages.append(p)
        return p

    def capture(self, p, name, sizes=(DESKTOP, PHONE), *, lossless=False):
        old = p.viewport_size
        for width, height in sizes:
            p.set_viewport_size(viewport((width, height)))
            p.evaluate("document.fonts.ready")
            p.evaluate("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), f"{name}: overflow at {width}"
            if name == "entry":
                layout = p.locator(".v11-entry-panel").evaluate("""panel => {
                    const box = panel.getBoundingClientRect();
                    const figure = panel.closest("main").querySelector(".v11-entry-ronin").getBoundingClientRect();
                    const eye = [figure.left + figure.width * 548 / 1024, figure.top + figure.height * 334 / 1536];
                    const copy = panel.querySelector("p").getBoundingClientRect();
                    const header = document.querySelector("header").getBoundingClientRect();
                    const actions = Array.from(document.querySelectorAll(".d10-entry__actions button"));
                    return {
                      width: innerWidth, height: innerHeight, panelWidth: Math.round(box.width),
                      eyeVisible: eye[0] > 0 && eye[0] < innerWidth && eye[1] >= header.bottom
                        && eye[1] < innerHeight && (eye[0] > box.right || eye[1] < box.top),
                      copyOnPanel: copy.left >= box.left && copy.right <= box.right
                        && copy.top > box.top && copy.bottom < box.bottom,
                      actionsOnScreen: actions.length === 2 && actions.every(button => {
                        const r = button.getBoundingClientRect();
                        return r.height >= 44 && r.top >= 0 && r.bottom <= innerHeight + 1
                          && button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
                      })
                    };
                }""")
                assert layout["eyeVisible"] and layout["copyOnPanel"] and layout["actionsOnScreen"], layout
                self.report.setdefault("entryLayout", []).append(layout)
            if name in ("finished", "review"):
                self.report.setdefault("resultActionLayout", []).append(measure_result_action(p))
            # Redact the temporary invitation visually without painting across a foreground dialog.
            has_dialog = p.get_by_role("dialog").count() > 0
            data = p.screenshot(full_page=not has_dialog, animations="disabled", style="""
                .d10-header__feedback { visibility: hidden !important; }
                input[name=roomCode] { -webkit-text-security: disc; }
                .d10-header__code { color: transparent !important; }
                .d10-header__code::after { content: "QA0001"; position: absolute; inset: 0;
                    display:grid; place-content:center; color:var(--pc-d10-text-primary); }
            """)
            data = Image.open(io.BytesIO(data)).convert("RGB")
            filename = f"{name}-{width}.{'png' if lossless else 'webp'}"
            if lossless:
                data.save(self.screens / filename, "PNG")
            else:
                data.save(self.screens / filename, "WEBP", quality=85, method=4)
            self.report["screens"][filename] = {"viewport": [width, height], "capture": list(data.size)}
        p.set_viewport_size(old)

    def settings(self, host, level):
        host.get_by_role("button", name=re.compile("^Выбрать сложность")).click()
        form = dialog(host)
        expect(form).to_be_visible()
        if not form.locator(f'input[value="{level}"]').is_checked():
            form.locator(f'.d10-difficulty__option:has(input[value="{level}"])').click()
            button(form, "Сохранить").click()
        else:
            button(form, "Отмена").click()
        expect(form).to_have_count(0)
        form = host.get_by_role("form", name="Настройка параметров партии")
        form.get_by_role("spinbutton", name="Время хода").fill("120")
        form.get_by_role("spinbutton", name="Цель по очкам").fill("10")
        penalty = form.get_by_role("radio", name="−1 очко")
        penalty.check()
        expect(button(form, "Сохранить")).to_have_count(0)
        expect(form.get_by_role("spinbutton", name="Время хода")).to_have_value("120")
        expect(form.get_by_role("spinbutton", name="Цель по очкам")).to_have_value("10")
        expect(penalty).to_be_checked()
        for p in self.pages:
            expect(p.locator(LOBBY)).to_contain_text(LEVELS[level])

    def create_team(self, p, title):
        button(p, "Создать команду").click()
        p.get_by_role("textbox", name="Новая команда").fill(title)
        button(p, "Добавить команду").click()
        expect(button(team(p, title), "Покинуть свою команду")).to_be_visible()

    def start_turn(self, members):
        for p in members:
            button(p, "Я готов").click()
        starters = [p for p in members if button(p, "Начать ход").count()]
        if not starters:
            for p in members:
                if "Объясняет " + NAMES[self.pages.index(p)] in p.locator(".d10-scene__team-info").inner_text():
                    starters = [p]
                    break
        assert len(starters) == 1
        starter = starters[0]
        button(starter, "Начать ход").click()
        expect(starter.locator(WORD)).to_be_visible()
        return starter

    def next_word(self, p, level, action):
        current = p.locator(WORD).inner_text().strip().casefold()
        assert current in self.words[level], f"Word absent from {level} seed dictionary"
        self.report["observedDictionaryWords"][level] = self.report["observedDictionaryWords"].get(level, 0) + 1
        button(p, action).click()
        expect(p.locator(WORD)).not_to_have_text(re.compile("^" + re.escape(current) + "$", re.I))

    def host_action(self, host, label):
        if not button(host, label).is_visible():
            button(host.get_by_role("banner"), "Настройки").click()
        button(host, label).click()

    def end_turn(self, host):
        self.host_action(host, "Завершить ход")
        button(dialog(host), "Завершить ход").click()
        for p in self.pages:
            expect(p.locator(REVIEW)).to_be_visible()

    def run(self):
        host = self.open_player(0, "/alias")
        expect(button(host, "Создать комнату")).to_be_visible()
        self.capture(host, "entry", (DESKTOP, PHONE, (320, 568), (360, 800), (768, 1024),
                                     (844, 390), (1024, 768), (1146, 893), (1280, 720),
                                     (1920, 1080), (3440, 1440)))
        expect(host.get_by_role("radio")).to_have_count(0)
        expect(host.get_by_text("Сложность слов", exact=True)).to_have_count(0)
        expect(button(host, "Войти по коду")).to_be_visible()
        button(host, "Создать комнату").click()
        expect(host.locator('input[name="playerName"]')).to_be_focused()
        expect(host.get_by_role("radio")).to_have_count(0)
        self.capture(host, "create")
        button(host, "Открыть комнату").click()
        expect(host.get_by_role("alert")).to_contain_text("Введите имя")
        host.locator('[name="playerName"]').fill(NAMES[0])
        button(host, "Открыть комнату").click()
        expect(host.locator(LOBBY)).to_be_visible()
        expect(host).to_have_url(re.compile(r"/alias/[A-Z0-9]{6}$"))
        self.capture(host, "lobby-empty")
        host.get_by_role("button", name=re.compile("^Выбрать сложность")).click()
        selection = dialog(host)
        expect(selection.locator('input[value="normal"]')).to_be_checked()
        self.capture(host, "difficulty", (DESKTOP, PHONE, (320,800), (768,1024)))
        selection.locator('input[value="normal"]').focus()
        host.keyboard.press("ArrowRight")
        expect(selection.locator('input[value="hard"]')).to_be_checked()
        button(selection, "Сохранить").click()
        expect(selection).to_have_count(0)
        code = host.url.rsplit("/", 1)[-1]
        assert re.fullmatch("[A-Z0-9]{6}", code)
        button(host, "Копировать код комнаты").click()
        assert host.evaluate("navigator.clipboard.readText()") == code
        self.check("creation", "Validated empty name, created a real room, selected hard by keyboard and copied the six-character room code.")
        self.create_team(host, TEAMS[0])
        own_team = team(host, TEAMS[0])
        invite = button(own_team, "Пригласить напарника")
        invite.click()
        expect(own_team.get_by_role("status")).to_contain_text("Ссылка скопирована")
        team_invitation = host.evaluate("navigator.clipboard.readText()")
        assert re.fullmatch(re.escape(self.base + "/alias/" + code) + r"\?team=[a-zA-Z0-9]+", team_invitation)
        form = host.get_by_role("form", name="Настройка параметров партии")
        duration = form.get_by_role("spinbutton", name="Время хода")
        form.get_by_text("Время хода", exact=True).click()
        expect(duration).to_be_focused()
        expect(dialog(host)).to_have_count(0)
        duration.fill("20")
        duration.press("Enter")
        expect(form.get_by_role("alert")).to_contain_text("от 30 до 300")
        duration.press("Escape")
        expect(duration).to_have_value("60")
        expect(duration).to_be_focused()
        expect(button(form, "Готовые наборы")).to_have_count(0)
        duration.fill("90")
        duration.press("Enter")
        expect(duration).to_have_value("90")
        duration.fill("60")
        duration.press("Tab")
        expect(duration).to_have_value("60")
        header_exit = button(host.get_by_role("banner"), "Выйти из комнаты")
        header_exit.click()
        button(dialog(host), "Отмена").click()
        expect(header_exit).to_be_focused()
        expect(host.locator(".d10-roster__player")).to_have_count(1)
        host.mouse.move(0, 0)
        self.capture(host, "lobby-vector", ((1258, 893), (320, 800)), lossless=True)
        self.check("room-navigation", "Roster invite copies the real URL. The settings are editable in the lobby. An invalid duration was rejected, Escape restored the invalid field. Enter and leaving the field committed valid durations directly. Cancelling the header exit preserves the team and restores focus.")
        guest = self.open_player(1, team_invitation.removeprefix(self.base))
        expect(guest.locator('[name="roomCode"]')).to_have_value(code)
        guest.locator('[name="playerName"]').fill(NAMES[1])
        button(guest, "Войти в аккаунт").click()
        expect(dialog(guest)).to_be_visible()
        self.capture(guest, "login")
        guest.keyboard.press("Escape")
        expect(guest.locator('[name="roomCode"]')).to_have_value(code)
        expect(guest.locator('[name="playerName"]')).to_have_value(NAMES[1])
        self.capture(guest, "invitation")
        guest.locator('[name="roomCode"]').fill("1")
        button(guest, "Войти в комнату").click()
        expect(guest.get_by_role("alert")).to_contain_text("6 букв")
        guest.locator('[name="roomCode"]').fill("000000" if code != "000000" else "111111")
        button(guest, "Войти в комнату").click()
        expect(guest.get_by_role("alert")).to_contain_text("Комната не найдена")
        self.capture(guest, "invalid-invitation")
        guest.locator('[name="roomCode"]').fill(code)
        button(guest, "Принять приглашение").click()
        expect(guest.locator(LOBBY)).to_be_visible()
        for p in (host, guest):
            expect(team(p, TEAMS[0]).locator(".d10-roster__player")).to_have_count(2)
            expect(button(team(p, TEAMS[0]), "Пригласить игрока")).to_be_enabled()
        expect(guest).to_have_url(self.base + "/alias/" + code)
        self.check("invitation-auth", "The team invitation survived login cancellation and code corrections. Acceptance placed the guest directly into the inviting team on both devices.")
        own_name = host.get_by_role("textbox", name="Название своей команды")
        own_name.fill("Токио")
        expect(team(guest, "Токио")).to_be_visible()
        expect(dialog(host)).to_have_count(0)
        own_name.fill(TEAMS[0])
        own_name.press("Enter")
        expect(team(guest, TEAMS[0])).to_be_visible()
        self.check("inline-team-name", "Typing updates the team name on another participant's screen without a dialog. Enter commits immediately.")
        for index in (2, 3):
            p = self.open_player(index, "/alias/" + code)
            p.locator('[name="playerName"]').fill(NAMES[index])
            button(p, "Войти в комнату").click()
            expect(p.locator(LOBBY)).to_be_visible()
            if index == 2:
                self.create_team(p, TEAMS[1])
            else:
                button(team(p, TEAMS[1]), "Вступить в команду").click()
        for p in self.pages:
            expect(p.locator(".d10-roster__player")).to_have_count(4)
        expect(host.locator(".d10-scene__settings")).to_contain_text("Сложный")
        guest_parameters = guest.get_by_role("region", name="Параметры партии")
        expect(guest_parameters.get_by_role("spinbutton")).to_have_count(0)
        expect(guest_parameters.get_by_role("radio")).to_have_count(0)
        expect(guest_parameters).to_contain_text("30 очков")
        header_settings = button(host.get_by_role("banner"), "Настройки")
        header_settings.click()
        menu = dialog(host)
        button(menu, "Скопировать ссылку на комнату").click()
        assert host.evaluate("navigator.clipboard.readText()") == self.base + "/alias/" + code
        menu.get_by_role("spinbutton", name="Цель по очкам").fill("31")
        button(menu, "Отмена").click()
        expect(guest_parameters).to_contain_text("30 очков")
        header_settings.click()
        expect(menu.get_by_role("spinbutton", name="Цель по очкам")).to_have_value("30")
        menu.get_by_role("spinbutton", name="Цель по очкам").fill("31")
        button(menu, "Применить").click()
        expect(guest_parameters).to_contain_text("31 очко")
        self.check("settings-dialog", "Copied the general room invite. Cancelling a draft preserved target 30. Applying 31 updated the guest's view.")
        duration.fill("91")
        button(host.locator(".d006-game--lobby"), "Правила Alias").click()
        training = host.get_by_role("main", name="Правила Alias")
        expect(training).to_be_visible()
        expect(guest_parameters).to_contain_text("91 сек")
        expect(dialog(host)).to_have_count(0)
        button(training, "«Это большой маячок»").click()
        expect(training.get_by_role("status")).to_contain_text("общий корень")
        button(training, "«Его свет помогает кораблям найти берег»").click()
        expect(training.get_by_role("status")).to_contain_text("Верно")
        self.capture(host, "rules", (DESKTOP, PHONE, (320, 800)))
        host.keyboard.press("Escape")
        duration.fill("90")
        expect(guest_parameters).to_contain_text("90 сек")
        expect(duration).to_be_focused()
        duration.press("Tab")
        expect(guest_parameters.get_by_text("90 сек", exact=True)).to_be_visible()
        penalty = form.get_by_role("radio", name="Без штрафа")
        penalty.focus()
        penalty.press("ArrowRight")
        expect(guest_parameters).to_contain_text("−1 очко")
        self.capture(host, "settings", (DESKTOP, PHONE, (320, 800), (768, 1024)))
        duration.fill("60")
        duration.press("Enter")
        expect(guest_parameters).to_contain_text("60 сек")
        self.settings(host, "hard")
        expect(guest_parameters).to_contain_text("120 сек")
        expect(guest_parameters).to_contain_text("10 очков")
        expect(guest_parameters).to_contain_text("−1 очко")
        rules_trigger = button(guest.locator(".d006-game--lobby"), "Правила Alias")
        rules_trigger.click()
        training = guest.get_by_role("main", name="Правила Alias")
        button(training, "К подсчёту очков").click()
        expect(training).to_contain_text("таймер на 120 с")
        button(training, "Пропустить").click()
        expect(training.locator(".al-training__scoreboard strong")).to_have_text("−1")
        button(training, "Угадано").click()
        expect(training.locator(".al-training__scoreboard strong")).to_have_text("0")
        button(training, "К концу круга").click()
        expect(training.locator(".al-training__poster-type strong")).to_contain_text("10")
        button(training, "Дать «Порту» доиграть круг").click()
        expect(training.get_by_role("status")).to_contain_text("лидеры делят победу")
        guest.go_back()
        expect(rules_trigger).to_be_focused()
        self.capture(host, "lobby-teams", (DESKTOP, PHONE, (768, 1024)))
        self.check("lobby-permissions", "Two teams of two observed on all clients. Guest settings read-only, host set target 10, turn 120s and -1 for skipping.")
        speaker = self.start_turn(self.pages[:2])
        guesser = guest if speaker == host else host
        waiting = self.pages[3]
        expect(guesser.locator(".d10-game__message")).to_contain_text("угадывайте")
        expect(waiting.locator(".v11-round__message")).to_contain_text("другой команд")
        for p in (guesser, *self.pages[2:]):
            expect(button(p, "Угадано")).to_have_count(0)
            expect(p.locator(WORD)).to_have_count(0)
            assert speaker.locator(WORD).inner_text().casefold() not in p.locator("main").inner_text().casefold()
        self.capture(speaker, "active", ((1585, 992), DESKTOP, PHONE, (320, 800), (768, 1024), (812, 375), (1920, 1080), (3440, 1440)))
        self.capture(speaker, "round-vector", ((1258, 893),), lossless=True)
        self.capture(guesser, "guessing")
        self.capture(waiting, "waiting", (DESKTOP, PHONE))
        self.check("roles", "Only explainer received the word and answer actions. Teammate saw guessing task; opposing team saw waiting state.")
        # A missing decorative file must not remove the live word or its hit areas.
        art = "**/alias-v11/*.webp"
        speaker.route(art, lambda route: route.abort())
        try:
            speaker.reload()
            expect(speaker.locator(WORD)).to_be_visible()
            for label in ("Угадано", "Пропустить"):
                button(speaker, label).click(trial=True)
        finally:
            speaker.unroute(art)
            speaker.reload()
        expect(speaker.locator(WORD)).to_be_visible()
        self.check("art-fallback", "With the V11 WebP requests blocked, the explainer recovered the live word and both native buttons passed a hit test.")
        button(speaker.get_by_role("banner"), "Настройки").click()
        readout = dialog(speaker)
        expect(readout).to_contain_text("120 с")
        expect(readout).to_contain_text("10")
        expect(readout).to_contain_text("−1 очко")
        expect(readout.get_by_role("spinbutton")).to_have_count(0)
        progress = speaker.get_by_role("progressbar", name="Прошедшее время хода", include_hidden=True)
        before = int(progress.get_attribute("value"))
        speaker.keyboard.press("ArrowLeft")
        expect(speaker.locator(".v11-round__stats b")).to_have_text(["0", "0"])
        expect(progress).not_to_have_attribute("value", str(before), timeout=4000)
        speaker.keyboard.press("Escape")
        self.check("round-menu", "The elapsed timer advances while Settings is open. Room settings are read-only in an active turn.")
        prior_word = speaker.locator(WORD).inner_text()
        self.host_action(host, "Пауза")
        expect(speaker.locator(".d10-game__message")).to_have_text("Ход приостановлен")
        self.capture(host, "pause")
        speaker.reload()
        expect(speaker.locator(".d10-game__message")).to_have_text("Ход приостановлен")
        self.host_action(host, "Продолжить")
        expect(speaker.locator(WORD)).to_have_text(prior_word, ignore_case=True)
        expect(speaker.locator(".d10-roster__player")).to_have_count(4)
        # Drop only the waiting player's transport. Messages are never fabricated or modified.
        waiting.context.set_offline(True)
        self.relay["browser"].close(code=1000, reason="offline QA")
        self.relay["server"].close(code=1000, reason="offline QA")
        expect(waiting.locator(".al-connection")).to_be_visible()
        self.capture(waiting, "connection-lost")
        waiting.context.set_offline(False)
        button(waiting, "Повторить").click()
        expect(waiting.locator(".al-connection")).to_have_count(0, timeout=15000)
        expect(waiting.locator(".d10-roster__player")).to_have_count(4)
        self.check("recovery", "Reloaded paused explainer retained word and membership. A disconnected opponent recovered to the same round and four-person roster.")
        speaker.locator("#v11-round-title").focus()
        first_word = speaker.locator(WORD).inner_text()
        speaker.keyboard.press("ArrowRight")
        expect(speaker.locator(".v11-round__stats b")).to_have_text(["0", "1"])
        # The room-wide counters arrive before the next private card and its acknowledgement.
        expect(speaker.locator(WORD)).not_to_have_text(first_word, ignore_case=True)
        expect(button(speaker, "Угадано")).to_be_enabled()
        speaker.keyboard.press("ArrowLeft")
        for p in self.pages:
            expect(p.locator(".v11-round__stats b")).to_have_text(["1", "1"])
        self.check("v11-controls", "Right skipped a word, left scored one. Current-turn counters agreed on all four clients.")
        for _ in range(10):
            self.next_word(speaker, "hard", "Угадано")
        self.end_turn(host)
        expect(host.locator(".d10-review__total > div > strong")).to_have_text("+10")
        correction = host.get_by_role("button", name=re.compile("^Не засчитывать слово")).first
        correction.click()
        expect(host.locator(".d10-review__total > div > strong")).to_have_text("+8")
        host.get_by_role("button", name=re.compile("^Засчитать слово")).nth(1).click()
        expect(host.locator(".d10-review__total > div > strong")).to_have_text("+10")
        self.capture(host, "review")
        button(host, "Подтвердить результат").click()
        expect(host.locator(LOBBY)).to_be_visible()
        expect(team(host, TEAMS[0]).locator(".d10-roster__score b")).to_have_text("10")
        self.check("turn-score", "1 skip at -1 and 11 correct gave +10. One corrected answer changed the report to +8 and back to +10; persisted in scoreboard.")
        self.settings(host, "normal")
        second = self.start_turn(self.pages[2:])
        self.next_word(second, "normal", "Угадано")
        self.end_turn(host)
        button(host, "Подтвердить результат").click()
        for p in self.pages:
            expect(p.locator(FINISH)).to_be_visible()
            expect(p.locator(".d10-finish__winner")).to_contain_text(TEAMS[0])
        scores = [s.strip().split()[0] for s in host.locator(".d10-finish__scores li b").all_text_contents()]
        assert scores == ["10", "1"], scores
        self.capture(host, "finished")
        expect(button(guest, "Сыграть ещё")).to_have_count(0)
        button(host, "Сыграть ещё").click()
        button(dialog(host), "Сбросить и начать").click()
        for p in self.pages:
            expect(p.locator(LOBBY)).to_be_visible()
            expect(p.locator(".d10-roster__player")).to_have_count(4)
            expect(p.locator(".d10-roster__score b")).to_have_text(["0", "0"])
            expect(p.locator(".d10-scene__settings")).to_contain_text("Средний")
        self.capture(host, "replay")
        self.check("finish-replay", "All four clients finished after both turns, 10:1. Host reset; room, teams, four members and settings survived. Both scores reset to zero.")
        self.settings(host, "easy")
        shuffle = button(host, "Перемешать игроков")
        expect(button(guest, "Перемешать игроков")).to_have_count(0)
        shuffle.click()
        button(dialog(host), "Отмена").click()
        expect(team(host, TEAMS[0])).to_contain_text(NAMES[0])
        expect(team(host, TEAMS[0])).to_contain_text(NAMES[1])
        shuffle.click()
        button(dialog(host), "Перемешать").click()
        expect(host.get_by_text("Игроки распределены по командам.", exact=True)).to_be_visible()
        next_players = [i for i, name in enumerate(NAMES) if name in team(host, TEAMS[0]).inner_text()]
        assert len(next_players) == 2 and next_players not in ([0, 1], [2, 3])
        for p in self.pages:
            for i in next_players:
                expect(team(p, TEAMS[0])).to_contain_text(NAMES[i])
        self.check("shuffle", "Host cancelled and then confirmed a redraw. All four clients saw matching two-person teams with different partners. Guests had no shuffle control.")
        third = self.start_turn([self.pages[i] for i in next_players])
        self.next_word(third, "easy", "Угадано")
        self.end_turn(host)
        button(host, "Подтвердить результат").click()
        expect(host.locator(LOBBY)).to_be_visible()
        self.check("replay-playable", "A new turn started after reset, accepted an easy dictionary word, advanced to review and then to the next team.")
        for p in reversed(self.pages):
            self.host_action(p, "Выйти из комнаты")
            button(dialog(p), "Выйти").click()
            expect(button(p, "Создать комнату")).to_be_visible()
        assert not self.page_errors, self.page_errors
        self.check("leave", "All four clients confirmed their exits and reached the entry screen without uncaught browser errors.")
        self.report.update({"passed": True, "pageErrors": self.page_errors, "finalScore": [10, 1],
                            "finishedUTC": datetime.now(timezone.utc).isoformat()})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", choices=[f"http://127.0.0.1:{port}" for port in (3768, 3769)], default="http://127.0.0.1:3768")
    parser.add_argument("--out", type=Path, default=QA / "v11")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        walk = Walkthrough(browser, args.base, args.out)
        try:
            walk.run()
            (args.out / "flow-results.json").write_text(json.dumps(walk.report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        finally:
            browser.close()


if __name__ == "__main__":
    main()
