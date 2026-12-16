"""Exercise real 30 s turn and 60 s review deadlines, background tab, offline client and saved effects."""
import json
import argparse
import os
import re
import shutil
import subprocess
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from flows import LOBBY, REVIEW, WORD, QA, Walkthrough, button, dialog, team

@contextmanager
def native_tab(pw):
    # Playwright's ordinary page focus emulation keeps even inactive tabs "visible".
    # Attaching to native Chrome without the emulation gives genuine Page Visibility transitions.
    system_chrome = Path(os.environ.get("ProgramFiles", "")) / "Google/Chrome/Application/chrome.exe"
    executable = str(system_chrome) if system_chrome.is_file() else (shutil.which("google-chrome") or pw.chromium.executable_path)
    with tempfile.TemporaryDirectory(prefix="alias-timing-browser-") as directory:
        cmd = [executable, "--headless=new", "--remote-debugging-port=0", "--no-first-run",
               "--no-default-browser-check", f"--user-data-dir={directory}", "about:blank"]
        process = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                   creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        try:
            port_file = Path(directory) / "DevToolsActivePort"
            for _ in range(120):
                if port_file.exists():
                    break
                time.sleep(.1)
            port = port_file.read_text().splitlines()[0]
            browser = pw.chromium.connect_over_cdp(f"http://127.0.0.1:{port}", no_defaults=True)
            try:
                yield browser.contexts[0].pages[0]
            finally:
                browser.new_browser_cdp_session().send("Browser.close")
        finally:
            try:
                process.wait(timeout=4)
            except subprocess.TimeoutExpired:
                process.terminate()
                process.wait(timeout=5)


def motion(page, toggle):
    button(page.get_by_role("banner"), "Настройки").click()
    settings = dialog(page)
    action = button(settings, "Анимация интерфейса")
    if toggle:
        action.click()
    pressed = action.get_attribute("aria-pressed") == "true"
    button(settings, "Закрыть").click()
    expect(page.locator(".alias-d10")).to_have_attribute("data-alias-effects", "enabled" if pressed else "static")
    return pressed


def run(walk, guest):
    host = walk.open_player(0, "/alias", motion="no-preference", capture_socket=True)
    expect(button(host, "Создать комнату")).to_be_visible()
    assert motion(host, False)
    assert not motion(host, True)
    host.reload()
    expect(button(host, "Создать комнату")).to_be_visible()
    assert not motion(host, False)
    button(host, "Создать комнату").click()
    host.locator("[name=playerName]").fill("Ася")
    button(host, "Открыть комнату").click()
    expect(host).to_have_url(re.compile(r"/alias/[A-Z0-9]{6}$"))
    assert not motion(host, False)
    assert motion(host, True)
    host.reload()
    expect(host.locator(LOBBY)).to_be_visible()
    assert motion(host, False)
    walk.create_team(host, "Дежурные")
    form = host.get_by_role("form", name="Настройка параметров партии")
    duration = form.get_by_role("spinbutton", name="Время хода")
    duration.fill("30")
    duration.press("Enter")
    expect(button(form, "Сохранить")).to_have_count(0)
    expect(duration).to_have_value("30")
    guest.goto(host.url)
    guest.locator('[name=playerName]').fill("Тимур")
    button(guest, "Войти в комнату").click()
    button(team(guest, "Дежурные"), "Вступить в команду").click()
    button(guest, "Я готов").click()
    button(host, "Я готов").click()
    expect(button(host, "Начать ход")).to_be_visible()
    guest.bring_to_front()
    guest.wait_for_function("!document.hidden")
    # Observe the real DOM; no game state, date or browser timer is overridden.
    guest.evaluate("""window.aliasTiming = {visibility:[], phases:[]};
        document.addEventListener('visibilitychange', () => aliasTiming.visibility.push([document.visibilityState, Date.now()]));
        let previous;
        new MutationObserver(() => {
          const phase = document.querySelector('.d10-scene--review') ? 'review' :
            document.querySelector('.v11-round__timer') ? 'playing' : document.querySelector('.d10-scene--lobby') ? 'lobby' : '';
          if (phase && phase !== previous) {
            aliasTiming.phases.push([phase, Date.now(), document.visibilityState]); previous = phase;
          }
        }).observe(document.body,{childList:true,subtree:true});""")
    with guest.expect_popup() as opening:
        guest.evaluate("window.open('about:blank','_blank')")
    cover = opening.value
    cover.bring_to_front()
    guest.wait_for_function("document.hidden")
    button(host, "Начать ход").click()
    expect(host.locator(WORD)).to_be_visible()
    assert not motion(host, True)
    assert motion(host, True)
    walk.check("saved-motion", "Manual off persisted across entry reload and room creation; turning back on persisted across lobby reload. The active round could turn off/on independently of its running clock.")
    expect(host.get_by_role("timer")).to_have_text("00:02", timeout=35000)
    word = host.locator(WORD).inner_text().casefold()
    walk.next_word(host, "normal", "Угадано")
    unanswered = host.locator(WORD).inner_text().casefold()
    assert word != unanswered
    clock_on_ack = host.get_by_role("timer").inner_text()
    host.context.set_offline(True)
    walk.relay["browser"].close(code=1000, reason="deadline QA")
    walk.relay["server"].close(code=1000, reason="deadline QA")
    expect(host.locator(".al-connection")).to_be_visible()
    expect(button(host, "Угадано")).to_be_disabled()
    expect(guest.locator(REVIEW)).to_be_attached(timeout=10000)
    assert guest.evaluate("document.hidden")
    guest.bring_to_front()
    guest.wait_for_function("!document.hidden")
    expect(guest.locator(REVIEW)).to_be_visible()
    host.context.set_offline(False)
    reconnect = button(host, "Повторить")
    if reconnect.is_visible():
        reconnect.click()
    expect(host.locator(REVIEW)).to_be_visible(timeout=12000)
    expect(host.locator(".d10-review__total > div > strong")).to_have_text("+1")
    expect(host.locator(".d10-review__words li")).to_have_count(2)
    review = host.locator(".d10-review__words li")
    assert [i.casefold() for i in review.locator("strong").all_text_contents()] == [word, unanswered]
    assert review.locator("small").all_text_contents() == ["Угадано", "Не успели · без штрафа"]
    expect(button(host, "Угадано")).to_have_count(0)
    walk.check("deadline-network", f"An answer acknowledged at {clock_on_ack} counted once. The next word was unanswered (0), with the explainer offline as server time expired. Both clients recovered the same review.")
    print("Waiting for real automatic confirmation", flush=True)
    expect(host.locator(LOBBY)).to_be_visible(timeout=68000)
    expect(guest.locator(LOBBY)).to_be_visible()
    guest.wait_for_function("aliasTiming.phases.at(-1)?.[0] === 'lobby'")
    expect(team(host, "Дежурные").locator(".d10-roster__score b")).to_have_text("1")
    observations = guest.evaluate("aliasTiming")
    phases = {phase: (stamp, state) for phase, stamp, state in observations["phases"]}
    turn_duration = phases["review"][0] - phases["playing"][0]
    review_duration = phases["lobby"][0] - phases["review"][0]
    assert phases["playing"][1] == phases["review"][1] == "hidden", phases
    assert 28000 <= turn_duration <= 33500, turn_duration
    assert 59000 <= review_duration <= 63000, review_duration
    # Runtime queries before and after bring_to_front establish the foreground return;
    # Chromium may coalesce visibilitychange delivery while the renderer is throttled.
    assert not guest.evaluate("document.hidden")
    walk.check("hidden-tab-deadlines", f"Native background tab observed playing and review while hidden over {turn_duration} ms. It returned to the correct phase; automatic confirmation followed {review_duration} ms later, score 1.")
    for p in (guest, host):
        walk.host_action(p, "Выйти из комнаты")
        button(dialog(p), "Выйти").click()
        expect(button(p, "Создать комнату")).to_be_visible()
    cover.close()
    return {"turnMs": turn_duration, "reviewMs": review_duration, "ackTimer": clock_on_ack,
            "phases": observations["phases"], "visibility": observations["visibility"]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", choices=[f"http://127.0.0.1:{p}" for p in (3768, 3769)], default="http://127.0.0.1:3769")
    parser.add_argument("--out", type=Path, default=QA / "v11")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        try:
            with native_tab(pw) as native_guest:
                walk = Walkthrough(browser, args.base, args.out)
                proof = run(walk, native_guest)
                assert not walk.page_errors, walk.page_errors
                report = {k: walk.report[k] for k in ("origin", "browser", "startedUTC", "checks")}
                report.update({"passed": True, "measurements": proof, "pageErrors": walk.page_errors,
                               "clock": "Real server wall clock and renderer Date.now; no time travel or synthetic game events."})
                (args.out / "timing-results.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        finally:
            browser.close()
