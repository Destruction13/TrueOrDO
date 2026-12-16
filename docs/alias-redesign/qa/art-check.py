"""Run against the disposable built Alias origin with Python, Playwright, Chrome and Pillow."""
import argparse
import hashlib
import io
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import expect, sync_playwright


def luminance(rgb):
    channels = [v / 255 for v in rgb]
    return sum(k * (c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)
               for k, c in zip((.2126, .7152, .0722), channels))


def contrast(page, selector):
    """Measure the rendered background under actual glyphs, including the SVG Ronin gradient."""
    element = page.locator(selector)
    css = element.evaluate("""e => {const s=getComputedStyle(e);return {
      foreground:s.color,font:s.fontFamily,size:parseFloat(s.fontSize),weight:Number(s.fontWeight)}}""")
    fg = tuple(map(int, re.findall(r'\d+', css['foreground'])[:3]))
    original = element.screenshot(animations="disabled")
    # This screenshot-only paint override exposes the background directly under each glyph.
    # The separate checks for failed WebP requests never alter markup, styles or application state.
    masked = element.screenshot(animations="disabled", style=(
        f'{selector}, {selector} * {{ color:transparent !important;-webkit-text-fill-color:transparent !important }}'))
    original = Image.open(io.BytesIO(original)).convert('RGB')
    masked = Image.open(io.BytesIO(masked)).convert('RGB')
    def pixels(picture):
        return picture.get_flattened_data() if hasattr(picture, 'get_flattened_data') else picture.getdata()
    points = {back for real, back in zip(pixels(original), pixels(masked))
              if max(abs(a - b) for a, b in zip(real, back)) > 48}
    if not points:
        raise AssertionError(f'No visible text found for {selector}')
    def ratio(rgb):
        a, b = sorted([luminance(fg), luminance(rgb)])
        return (b + .05) / (a + .05)
    worst = min(points, key=ratio)
    minimum = 3 if css['size'] >= 24 or (css['size'] >= 56 / 3 and css['weight'] >= 700) else 4.5
    return {**css, 'backgroundAtLowestContrast': list(worst), 'ratio': round(ratio(worst), 3),
            'threshold': minimum, 'pass': ratio(worst) >= minimum}


QA = Path(__file__).resolve().parent
SIZES = {1440: 900, 768: 1024, 390: 844, 320: 800}
ART = re.compile(r'/alias-art/(easy|normal|hard)(?:-1536)?\.webp$')
LEVEL_DIALOG = '.d10-difficulty-dialog[open]'


def button(scope, name):
    return scope.get_by_role('button', name=name, exact=True)


def resize(page, width):
    page.set_viewport_size({'width': width, 'height': SIZES[width]})
    page.evaluate('document.fonts.ready')
    page.evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')


def capture(page, stage, width):
    path = QA / 'd006' / f'{stage}-{width}.webp'
    path.parent.mkdir(parents=True, exist_ok=True)
    # Mask the temporary room code in the background of the modal.
    raw = page.screenshot(animations='disabled', scale='css', style='.d10-header__code { visibility: hidden !important; }')
    Image.open(io.BytesIO(raw)).convert('RGB').save(path, 'WEBP', quality=85)
    return str(path.relative_to(QA).as_posix())


def dimensions(page, selector):
    return page.locator(selector).evaluate_all('elements => elements.map(e => [e.offsetWidth, e.offsetHeight])')


def guide_layout(page):
    measurements = {}
    samples = {}
    page.locator('.d10-scene--lobby h2').focus()
    page.mouse.move(0, 0)
    for width in (320, 390, 540, 620, 768, 900, 1040, 1258, 1440):
        page.set_viewport_size({'width': width, 'height': 900})
        page.evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))')
        guide = button(page.locator('.d006-game--lobby'), 'Правила Alias')
        measurement = guide.evaluate("""b => {
            const field = b.closest('.d10-game'), rect = b.getBoundingClientRect();
            const box = selector => field.querySelector(selector).getBoundingClientRect();
            const face = box('.d006-guide-socket__face');
            return {
                label: b.innerText || '?', width: rect.width, height: rect.height,
                photoClearance: box('.d006-lobby-hero').top - rect.bottom,
                teamClearance: rect.left - box('.d10-game__team').right,
                frameContainsFace: face.width > 0 && face.height > 0 && rect.left <= face.left &&
                    rect.top <= face.top && rect.right >= face.right && rect.bottom >= face.bottom
            }
        }""")
        assert measurement['frameContainsFace'] and min(measurement['width'], measurement['height']) >= 44, measurement
        assert min(measurement['photoClearance'], measurement['teamClearance']) >= 0, measurement
        measurements[width] = measurement
        if width in (320, 620, 1258):
            field = page.locator('.d006-game--lobby .d10-game__field')
            image = Image.open(io.BytesIO(field.screenshot(animations='disabled'))).convert('RGB')
            samples[width] = image.crop((max(0, image.width - 300), 0, image.width, 120))
    assert {sample['label'] for sample in measurements.values()} == {'Правила Alias', 'Правила', '?'}
    sheet = Image.new('RGB', (948, 168), '#0a0a0d')
    labels = ImageDraw.Draw(sheet)
    font = ImageFont.load_default(size=16)
    for index, width in enumerate((1258, 620, 320)):
        x = 12 + 312 * index
        labels.text((x, 7), f'{width} px', font=font, fill='#eae1dc')
        sheet.paste(samples[width], (x, 35))
    destination = QA / 'screens' / 'guide-responsive.webp'
    destination.parent.mkdir(exist_ok=True)
    sheet.save(destination, lossless=True)
    return measurements


def check_art(page, selector, loaded, count):
    expect(page.locator(selector)).to_have_count(count)
    page.wait_for_function('''([selector, loaded]) => [...document.querySelectorAll(selector)].every(
        e => loaded ? !e.hidden && e.complete && e.naturalWidth > 0 : e.hidden && e.naturalWidth === 0)''',
        arg=[selector, loaded])

def sources(page, selector):
    return page.locator(selector).evaluate_all("els => els.map(e => new URL(e.currentSrc).pathname)")


def open_rules(page, trigger):
    expect(trigger).to_have_count(1)
    trigger.click()
    rules = page.get_by_role('main', name='Правила Alias')
    expect(rules.get_by_role('heading', name='Как объяснить слово?')).to_be_visible()
    page.keyboard.press('Escape')
    expect(trigger).to_be_focused()


def tab_to(page, selector, limit=35):
    for _ in range(limit):
        if page.evaluate("s=>document.activeElement?.matches(s)", selector):
            return
        page.keyboard.press('Tab')
    raise AssertionError(f'Keyboard focus never reached {selector}')


def social_cards(page, origin, room_code):
    def tags(path):
        result = page.request.get(origin + path)
        assert result.ok
        return page.evaluate("""html => Object.fromEntries([...new DOMParser().parseFromString(html,'text/html')
          .querySelectorAll('meta[property^="og:"],meta[name^="twitter:"]')].map(e=>
          [e.getAttribute('property') || e.name,e.content]))""", result.text())
    primary, invitation = tags('/alias'), tags('/alias/' + room_code + '?private=alias-art-qa')
    assert primary == invitation and primary['og:url'] == origin + '/alias'
    assert not any(room_code in value or 'alias-art-qa' in value for value in invitation.values())
    cards = {}
    for path, expected in [(urlsplit(primary['og:image']).path, (1200, 630)), ('/alias-art/result-example.jpg', (1080, 1080))]:
        response = page.request.get(origin + path)
        picture = Image.open(io.BytesIO(response.body()))
        picture.load()
        assert response.ok and picture.size == expected and picture.format == 'JPEG'
        local = Path(__file__).resolve().parents[3] / 'client' / 'public' / path.lstrip('/')
        assert response.body() == local.read_bytes() and not picture.getexif()
        cards[path] = {'width': picture.width, 'height': picture.height, 'format': picture.format,
                       'bytes': len(response.body()), 'sha256': hashlib.sha256(response.body()).hexdigest(),
                       'matchesPublicStaticAsset': True, 'exifEntries': len(picture.getexif())}
    return {'meta': primary, 'invitationMatchesGenericPage': True, 'assets': cards}


def run(origin):
    if urlsplit(origin).hostname not in ('127.0.0.1', 'localhost'):
        raise ValueError('Choose the local QA server')
    report = {'origin': origin, 'utc': datetime.now(timezone.utc).isoformat(), 'viewports': {}, 'contrast': {}}
    with sync_playwright() as api, api.chromium.launch(channel='chrome') as browser:
        report['browser'] = browser.version
        context = browser.new_context(locale='ru-RU', reduced_motion='reduce', color_scheme='dark',
                                      permissions=['clipboard-read', 'clipboard-write'])
        host = context.new_page()
        host.set_default_timeout(10000)
        host.goto(origin + '/alias')
        entry = host.locator('main.d10-entry')
        expect(entry.locator('.d10-entry__actions button')).to_have_text(['Создать комнату', 'Войти по коду'])
        expect(entry).not_to_contain_text(re.compile('сложност', re.I))
        expect(entry.locator('input[type=radio]')).to_have_count(0)
        expect(entry.locator('.d10-entry__connection')).to_have_text('')
        primary = '.d10-entry__actions .d10-entry__action:not(.d10-entry__action--secondary)'
        for width in SIZES:
            resize(host, width)
            report['viewports'][width] = {'entry': capture(host, 'entry', width)}
            report['contrast'][f'primaryCreate-{width}'] = contrast(host, primary)
            report['contrast'][f'entryDescription-{width}'] = contrast(host, '.d10-entry__title p')
            report['contrast'][f'entryRules-{width}'] = contrast(host, '.d10-entry__rules')
            host.locator(primary).hover()
            report['contrast'][f'primaryCreate-hover-{width}'] = contrast(host, primary)
            host.mouse.move(0, 0)
        resize(host, 1440)
        open_rules(host, button(host, 'Правила Alias'))
        tab_to(host, primary)
        host.keyboard.press('Enter')
        expect(host.locator('[name=playerName]')).to_be_focused()
        host.locator('[name=playerName]').fill('Артпроверка')
        open_rules(host, button(host, 'Правила Alias'))
        expect(host.locator('[name=playerName]')).to_have_value('Артпроверка')
        button(host, 'Открыть комнату').click()
        hero = '.d006-lobby-hero'
        lobby_img = '.d006-lobby-art'
        art = '.d10-difficulty__image img'
        bounds = '.d10-difficulty__option, .d10-difficulty__image'
        host_open = button(host, 'Выбрать сложность')
        expect(host.locator(hero).get_by_role('heading')).to_have_text('Средний', ignore_case=True)
        check_art(host, lobby_img, True, 1)
        expect(host).to_have_url(re.compile(r'/alias/[A-Z0-9]{6}$'))
        code = host.url.rsplit('/', 1)[1]
        expect(button(host, 'Пригласить напарника')).to_have_count(0)
        button(host, 'Создать команду').click()
        host.get_by_role('textbox', name='Новая команда').fill('Маяк')
        button(host, 'Добавить команду').click()
        clipboard = host.locator('#alias-roster [role=status]')
        button(host.locator('.d10-roster__team'), 'Пригласить напарника').click()
        expect(clipboard).to_contain_text('Ссылка скопирована')
        invitation = host.evaluate('navigator.clipboard.readText()')
        assert re.fullmatch(re.escape(origin + '/alias/' + code) + r'\?team=[A-Za-z0-9]+', invitation)
        open_rules(host, button(host.locator('.d006-game--lobby'), 'Правила Alias'))
        report['guideOnFrame'] = guide_layout(host)
        report['socialCards'] = social_cards(host, origin, code)
        report['responsiveArt'] = {'standardHero': sources(host, lobby_img)}
        for width in SIZES:
            resize(host, width)
            report['viewports'][width]['lobbySize'] = dimensions(host, hero)[0]
        host_open.click()
        dialog = host.locator(LEVEL_DIALOG)
        expect(dialog.locator('[value=normal]')).to_be_checked()
        expect(button(dialog, 'Сохранить')).to_be_disabled()
        check_art(host, art, True, 3)
        report['responsiveArt']['standardCards'] = sources(host, art)
        small_cards = [f'/alias-art/{level}.webp' for level in ('easy', 'normal', 'hard')]
        # Chrome may reuse the larger normal illustration it just decoded for the banner.
        standard = report['responsiveArt']['standardCards']
        assert standard[::2] == small_cards[::2] and standard[1] in (small_cards[1], '/alias-art/normal-1536.webp'), standard
        assert report['responsiveArt']['standardHero'] == ['/alias-art/normal-1536.webp']
        for width in SIZES:
            resize(host, width)
            report['viewports'][width]['cardsAndArtSizes'] = dimensions(host, bounds)
            report['viewports'][width]['difficulty'] = capture(host, 'difficulty', width)
        button(dialog, 'Отмена').click()
        guest = browser.new_page(viewport={'width': 1440, 'height': 900}, device_scale_factor=2,
                                 locale='ru-RU', reduced_motion='reduce', permissions=[])
        guest.goto(origin + '/alias/' + code)
        guest.locator('[name=playerName]').fill('Артгость')
        open_rules(guest, button(guest, 'Правила Alias'))
        expect(guest.locator('[name=roomCode]')).to_have_value(code)
        expect(guest.locator('[name=playerName]')).to_have_value('Артгость')
        button(guest, 'Войти в комнату').click()
        check_art(guest, lobby_img, True, 1)
        report['responsiveArt']['retinaHero'] = sources(guest, lobby_img)
        button(guest, 'Создать команду').click()
        guest.get_by_role('textbox', name='Новая команда').fill('Волна')
        button(guest, 'Добавить команду').click()
        button(guest, 'Пригласить напарника').click()
        denied = guest.locator('#alias-roster [role=status]')
        expect(denied).to_contain_text('Скопируйте ссылку вручную')
        manual_url = guest.get_by_role('textbox', name='Ссылка для приглашения в команду')
        expect(manual_url).to_have_value(re.compile(re.escape(origin + '/alias/' + code) + r'\?team=[A-Za-z0-9]+$'))
        assert manual_url.input_value() != invitation
        button(guest, 'Посмотреть сложности').click()
        guest_dialog = guest.locator(LEVEL_DIALOG)
        expect(guest_dialog.get_by_role('radio')).to_have_count(3)
        expect(guest_dialog.locator('input:disabled')).to_have_count(3)
        expect(guest_dialog.locator('[value=normal]')).to_be_checked()
        expect(button(guest_dialog, 'Сохранить')).to_have_count(0)
        check_art(guest, art, True, 3)
        report['responsiveArt']['retinaCards'] = sources(guest, art)
        assert all(path.endswith('-1536.webp') for path in report['responsiveArt']['retinaCards'] + report['responsiveArt']['retinaHero'])
        # Check the actual pixels of each served master-size variant, then simulate loss of only that variant.
        for path in report['responsiveArt']['retinaCards']:
            response = guest.request.get(origin + path)
            with Image.open(io.BytesIO(response.body())) as high_res:
                assert response.ok and high_res.format == 'WEBP' and high_res.size == (1536, 1024)
        guest.route('**/alias-art/*-1536.webp', lambda route: route.abort('failed'))
        guest.reload()
        check_art(guest, lobby_img, True, 1)
        button(guest, 'Посмотреть сложности').click()
        check_art(guest, art, True, 3)
        report['responsiveArt']['retinaFallbackHero'] = sources(guest, lobby_img)
        report['responsiveArt']['retinaFallbackCards'] = sources(guest, art)
        assert report['responsiveArt']['retinaFallbackCards'] == small_cards
        assert report['responsiveArt']['retinaFallbackHero'] == ['/alias-art/normal.webp']
        resize(guest, 390)
        # A fresh phone-sized view on the same 2x display can use the smaller sources for every illustration.
        guest.unroute('**/alias-art/*-1536.webp')
        guest.reload()
        check_art(guest, lobby_img, True, 1)
        button(guest, 'Посмотреть сложности').click()
        check_art(guest, art, True, 3)
        report['responsiveArt']['phone2xHero'] = sources(guest, lobby_img)
        report['responsiveArt']['phone2xCards'] = sources(guest, art)
        assert report['responsiveArt']['phone2xCards'] == small_cards
        assert report['responsiveArt']['phone2xHero'] == ['/alias-art/normal.webp']
        report['rulesOnEntryCreateJoinAndLobby'] = True
        report['localClipboardSuccessAndDenial'] = True
        # Only these image requests fail. All game requests and transport are real.
        failures = []
        def fail_art(route):
            failures.append(urlsplit(route.request.url).path)
            route.abort('failed')
        host.route(ART, fail_art)
        host.reload()
        check_art(host, lobby_img, False, 1)
        for width in SIZES:
            resize(host, width)
            assert dimensions(host, hero)[0] == report['viewports'][width]['lobbySize']
        host_open.click()
        check_art(host, art, False, 3)
        expect(dialog.locator('[value=normal]')).to_be_focused()
        host.keyboard.press('ArrowRight')
        expect(dialog.locator('[value=hard]')).to_be_checked()
        focus = dialog.locator('.d10-difficulty__option:has([value=hard])').evaluate(
            "e => ({width:getComputedStyle(e).outlineWidth,style:getComputedStyle(e).outlineStyle,visible:e.matches(':has(:focus-visible)')})")
        assert focus['visible'] and focus['style'] != 'none' and float(focus['width'][:-2]) >= 2
        report['keyboardFocus'] = focus
        for width in SIZES:
            resize(host, width)
            assert dimensions(host, bounds) == report['viewports'][width]['cardsAndArtSizes']
            report['viewports'][width]['sameSizeWithoutWebP'] = True
            selectors = {'selectedLevel': '.d10-difficulty__option:has([value=hard]) strong',
                         'description': '.d10-difficulty__option:has([value=hard]) .d10-difficulty__text > span',
                         'save': '.d10-difficulty-dialog[open] .alias-button--primary'}
            for name, selector in selectors.items():
                report['contrast'][f'{name}-{width}'] = contrast(host, selector)
        report['fallbackScreenshot'] = capture(host, 'difficulty-fallback', 320)
        assert {f'/alias-art/{level}.webp' for level in ('easy', 'normal', 'hard')} <= set(failures)
        report['failedRequests'] = sorted(set(failures))
        button(dialog, 'Отмена').click()
        expect(host.locator(hero).get_by_role('heading')).to_have_text('Средний', ignore_case=True)
        expect(host_open).to_be_focused()
        host_open.click()
        expect(dialog.locator('[value=normal]')).to_be_checked()
        host.keyboard.press('ArrowRight')
        tab_to(host, LEVEL_DIALOG + ' .alias-button--primary')
        host.keyboard.press('Enter')
        expect(host.locator(hero).get_by_role('heading')).to_have_text('Сложный', ignore_case=True)
        expect(guest_dialog.locator('[value=hard]')).to_be_checked()
        expect(guest_dialog.locator('input:disabled')).to_have_count(3)
        report['hostCanCancelThenSaveWithFailedArt'] = True
        report['guestReceivesSavedValueReadOnly'] = True
        report['guestScreenshot'] = capture(guest, 'difficulty-guest', 390)
        button(guest_dialog, 'Закрыть').click()
        # The previous level fails but the newly selected level has an available illustration.
        host.unroute(ART, fail_art)
        host.route('**/alias-art/hard.webp', fail_art)
        host.reload()
        check_art(host, lobby_img, False, 1)
        host_open.click()
        dialog.locator('.d10-difficulty__option[data-level=easy]').click()
        button(dialog, 'Сохранить').click()
        check_art(host, lobby_img, True, 1)
        expect(guest.locator(hero).get_by_role('heading')).to_have_text('Лёгкий', ignore_case=True)
        report['newLevelRecoversArtAfterSingleFailedImage'] = True
        button(guest, 'Вступить в команду').click()
        for member in (host, guest):
            button(member, 'Я готов').click()
        button(host, 'Начать ход').click()
        host.locator('.d10-game__word').wait_for()
        real_word = host.locator('.d10-game__word').inner_text()
        turn_points = host.locator('.d006-turn-tools > span').inner_text()
        active_rules = button(host.locator('.alias-room-tools'), 'Правила Alias')
        active_rules.click()
        training = host.get_by_role('main', name='Правила Alias')
        host.keyboard.press('ArrowRight')
        button(training, 'К подсчёту очков').click()
        button(training, 'Угадано').click()
        expect(training.locator('.al-training__scoreboard strong')).to_have_text('1')
        host.keyboard.press('Escape')
        expect(active_rules).to_be_focused()
        expect(host.locator('.d10-game__word')).to_have_text(real_word, ignore_case=True)
        expect(host.locator('.d006-turn-tools > span')).to_have_text(turn_points)
        report['practiceIsolatedFromLiveTurn'] = True
        for width in (1440, 390):
            resize(host, width)
            host.mouse.move(0, 0)
            expect(button(host, 'Пригласить игрока')).to_have_count(0)
            expect(button(host, 'Копировать ссылку на игру')).to_be_enabled()
            open_rules(host, button(host.locator('.alias-room-tools'), 'Правила Alias'))
            report['contrast'][f'activeCorrect-{width}'] = contrast(host, '.d10-game__action--correct')
            report['contrast'][f'rosterCaption-{width}'] = contrast(host, '.d10-roster__total')
            host.locator('.d10-game__action--correct').hover()
            report['contrast'][f'activeCorrect-hover-{width}'] = contrast(host, '.d10-game__action--correct')
        for member in (guest, host):
            button(member, 'Выйти из комнаты').click()
            button(member.get_by_role('dialog'), 'Выйти').click()
            expect(button(member, 'Создать комнату')).to_be_visible()
    return report


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--origin', default='http://127.0.0.1:3768')
    args = parser.parse_args()
    result = run(args.origin.rstrip('/'))
    output = Path(__file__).with_suffix('.json')
    output.write_text(json.dumps(result, indent=2, ensure_ascii=False) + '\n', encoding='utf8')
    failures = [name for name, measure in result['contrast'].items() if not measure['pass']]
    print('Contrast below threshold:', ', '.join(failures) or 'none', flush=True)
    raise SystemExit(bool(failures))
