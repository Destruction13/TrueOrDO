"""Run against a disposable, built local Alias server. Requires Python, Playwright and Chrome."""
import argparse
import json
import re
from contextlib import ExitStack
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def observe_room(page):
    """Listen to the real transport. No synthetic server responses or injected page state."""
    observed = {'state': None, 'leaveRequests': 0}

    def observe_socket(socket):
        def decode(frame):
            if isinstance(frame, str) and frame.startswith('42') and '[' in frame:
                values = json.loads(frame[frame.index('['):])
                return values[0], values[1] if len(values) > 1 else None
            return None, None

        def received(frame):
            event, payload = decode(frame)
            if event == 'alias:state:sync':
                observed['state'] = payload

        def sent(frame):
            if decode(frame)[0] == 'alias:room:leave':
                observed['leaveRequests'] += 1
        socket.on('framereceived', received)
        socket.on('framesent', sent)
    page.on('websocket', observe_socket)
    return observed


def leave(page):
    button(page, 'Выйти из комнаты').click()
    button(page.get_by_role('dialog'), 'Выйти').click()
    expect(button(page, 'Создать комнату')).to_be_visible()
    assert page.evaluate("localStorage.getItem('alias:playerId') === null")


def run(origin):
    if urlsplit(origin).hostname not in ('127.0.0.1', 'localhost'):
        raise ValueError('Use the local disposable QA server')
    with sync_playwright() as api, ExitStack() as stack:
        browsers = [stack.enter_context(api.chromium.launch(channel='chrome')) for _ in range(2)]
        host, guest = [b.new_page(viewport={'width': 1440, 'height': 900}, locale='ru-RU',
                                  permissions=['clipboard-read', 'clipboard-write']) for b in browsers]
        host_watch, guest_watch = observe_room(host), observe_room(guest)
        host.goto(origin + '/alias')
        button(host, 'Создать комнату').click()
        host.locator('[name="playerName"]').fill('Ведущий проверки')
        button(host, 'Открыть комнату').click()
        expect(host.locator('.d10-scene--lobby')).to_be_visible()
        room = host.evaluate("localStorage.getItem('alias:roomCode')")
        actor = host.evaluate("localStorage.getItem('alias:playerId')")
        button(host, 'Создать команду').click()
        host.get_by_role('textbox', name='Новая команда').fill('Первая команда')
        button(host, 'Добавить команду').click()
        button(host, 'Пригласить напарника').click()
        expect(host.locator('.d10-roster__invite-slot [role=status]')).to_contain_text('Ссылка скопирована')
        invite = host.evaluate('navigator.clipboard.readText()')
        team = host_watch['state']['teams'][0]['id']
        assert invite == origin + '/alias/' + room + '?team=' + team
        guest.goto(invite)
        guest.locator('[name="playerName"]').fill('Второй участник')
        button(guest, 'Принять приглашение').click()
        for page in (host, guest):
            expect(page.locator('.d10-roster__player')).to_have_count(2)
            expect(button(page, 'Пригласить игрока')).to_be_enabled()
        guest_actor = guest.evaluate("localStorage.getItem('alias:playerId')")
        assert len({actor, guest_actor}) == 2
        members = {actor, guest_actor}
        assert guest_watch['state']['room']['hostId'] == actor
        assert {p['id'] for p in guest_watch['state']['players']} == members
        assert all(p['teamId'] == team for p in guest_watch['state']['players'])

        # A returning teammate retains their chosen side until they accept the new invitation.
        button(guest, 'Создать команду').click()
        guest.get_by_role('textbox', name='Новая команда').fill('Вторая команда')
        button(guest, 'Добавить команду').click()
        button(guest, 'Пригласить напарника').click()
        expect(guest.locator('.d10-roster__invite-slot [role=status]')).to_contain_text('Ссылка скопирована')
        obsolete = guest.evaluate('navigator.clipboard.readText()')
        assert obsolete != invite
        guest.goto(invite)
        accept = button(guest, 'Принять приглашение')
        expect(accept).to_be_focused()
        assert next(p for p in guest_watch['state']['players'] if p['id'] == guest_actor)['teamId'] != team
        accept.click()
        expect(guest).to_have_url(origin + '/alias/' + room)
        expect(guest.locator('.d10-roster__team')).to_have_count(1)
        assert {p['teamId'] for p in guest_watch['state']['players']} == {team}

        # When the last player leaves a team, old links still open the room with an explicit explanation.
        late = browsers[1].new_page(locale='ru-RU')
        late.goto(obsolete)
        late.locator('[name="playerName"]').fill('Гость по старой ссылке')
        button(late, 'Принять приглашение').click()
        expect(late.locator('.d10-roster__invite-note')).to_contain_text('Команда из приглашения больше не существует')
        expect(late.locator('.d10-roster__team--unassigned')).to_contain_text('Гость по старой ссылке')
        leave(late)
        late.close()
        expect(host.locator('.d10-roster__player')).to_have_count(2)

        # An invite during a timed turn admits a spectator. Joining becomes possible in the following lobby.
        for page in (host, guest):
            button(page, 'Я готов').click()
        expect(host.get_by_text('Команда готова', exact=True)).to_be_visible()
        speaker = host if button(host, 'Начать ход').count() else guest
        button(speaker, 'Начать ход').click()
        expect(speaker.locator('.d10-game__word')).to_be_visible()
        spectator = browsers[1].new_page(locale='ru-RU')
        spectator_watch = observe_room(spectator)
        spectator.goto(invite)
        spectator.locator('[name="playerName"]').fill('Зритель по приглашению')
        button(spectator, 'Принять приглашение').click()
        expect(spectator.locator('.d10-roster__role').filter(has_text='Зритель')).to_have_count(1)
        spectator_id = spectator.evaluate("localStorage.getItem('alias:playerId')")
        spectator_record = next(p for p in spectator_watch['state']['players'] if p['id'] == spectator_id)
        assert spectator_record['isSpectator'] and not spectator_record['teamId']
        expect(spectator.locator('.d10-game__word')).to_have_count(0)
        button(host, 'Завершить ход').click()
        button(host.get_by_role('dialog'), 'Завершить ход').click()
        button(host, 'Подтвердить результат').click()
        button(spectator, 'Принять приглашение').click()
        expect(spectator).to_have_url(origin + '/alias/' + room)
        assert next(p for p in spectator_watch['state']['players'] if p['id'] == spectator_id)['teamId'] == team
        leave(spectator)
        spectator.close()
        expect(host.locator('.d10-roster__player')).to_have_count(2)

        # Zero is excluded from the code generator; the six-character input goes to the real server.
        host.goto(origin + '/alias/000000')
        expect(host.locator('[name="roomCode"]')).to_have_value('000000')
        host.locator('[name="playerName"]').fill('Ведущий проверки')
        button(host, 'Войти в комнату').click()
        expect(host.get_by_role('alert')).to_contain_text('Комната не найдена')
        assert host.evaluate("localStorage.getItem('alias:playerId')") == actor, 'Opening an invalid invitation cleared the original membership'
        assert host.evaluate("localStorage.getItem('alias:roomCode')") == room
        assert host_watch['leaveRequests'] == 0, 'A failed room switch emitted a voluntary leave'

        host.goto(origin + '/alias')
        expect(host.locator('.d10-scene--lobby')).to_be_visible()
        for page in (host, guest):
            expect(page.locator('.d10-roster__player')).to_have_count(2)
            expect(page.locator('.d10-roster__name').filter(has_text='Ведущий проверки')).to_have_count(1)
            expect(page.locator('.d10-roster__name').filter(has_text='Второй участник')).to_have_count(1)
            expect(page.locator('.d10-roster__role').filter(has_text='Переподключается')).to_have_count(0)
        assert urlsplit(host.url).path == '/alias/' + room
        for public in (host_watch, guest_watch):
            assert public['state']['room']['hostId'] == actor
            assert {p['id'] for p in public['state']['players']} == members
            assert all(p['connectionStatus'] == 'online' for p in public['state']['players'])
        assert host_watch['leaveRequests'] == 0

        duration = host.get_by_role("spinbutton", name="Время хода")
        expect(duration).to_be_enabled()
        duration.fill("99")
        expect(host.get_by_role("dialog")).to_have_count(0)
        expect(host.get_by_role("button", name="Сохранить", exact=True)).to_have_count(0)
        expect(guest.get_by_role("region", name="Параметры партии")).to_contain_text("99 сек")

        # A third isolated profile owns B while the same participant visits both real rooms.
        owner_b = browsers[1].new_page(viewport={'width': 1200, 'height': 800}, locale='ru-RU')
        owner_b_watch = observe_room(owner_b)
        owner_b.goto(origin + '/alias')
        button(owner_b, 'Создать комнату').click()
        owner_b.locator('[name="playerName"]').fill('Ведущая второй комнаты')
        button(owner_b, 'Открыть комнату').click()
        expect(owner_b.locator('.d10-scene--lobby')).to_be_visible()
        room_b = owner_b.evaluate("localStorage.getItem('alias:roomCode')")
        assert room_b != room
        # There is no link to another active room inside A. Stage two same-document
        # history entries, then let Chromium Back deliver a native popstate to React Router.
        old_document = host.evaluate('performance.timeOrigin')
        host.evaluate("""target => {
          const here=location.href, state=history.state || {}, idx=state.idx || 0;
          history.pushState({...state,idx:idx+1,key:'test-invite',usr:null},'',target);
          history.pushState({...state,idx:idx+2,key:'test-origin'},'',here);
        }""", '/alias/' + room_b)
        host.go_back()
        assert host.evaluate('performance.timeOrigin') == old_document
        expect(host.locator('[name="roomCode"]')).to_have_value(room_b)
        host.locator('[name="playerName"]').fill('Гость второй комнаты')
        button(host, 'Войти в комнату').click()
        for page in (host, owner_b):
            expect(page.locator('.d10-roster__player')).to_have_count(2)
        member_b = host.evaluate("localStorage.getItem('alias:playerId')")
        assert member_b not in members

        host.goto(origin + '/alias/' + room)
        expect(host.locator('.d10-scene--lobby')).to_be_visible()
        assert host.evaluate("localStorage.getItem('alias:playerId')") == actor
        for page in (host, guest):
            expect(page.locator('.d10-roster__player')).to_have_count(2)
            expect(page.locator('.d10-roster__role').filter(has_text='Переподключается')).to_have_count(0)
        assert guest_watch['state']['room']['hostId'] == actor
        assert host_watch['leaveRequests'] == 0
        leave(host)
        expect(guest.locator('.d10-roster__player')).to_have_count(1)
        assert guest_watch['state']['room']['hostId'] == guest_actor
        assert host_watch['leaveRequests'] == 1
        host.reload()
        expect(button(host, 'Создать комнату')).to_be_visible()
        assert urlsplit(host.url).path == '/alias' and not host.locator('.d10-scene--lobby').count()

        host.goto(origin + '/alias/' + room_b)
        expect(host.locator('.d10-scene--lobby')).to_be_visible()
        assert host.evaluate("localStorage.getItem('alias:playerId')") == member_b
        expect(owner_b.locator('.d10-roster__role').filter(has_text='Переподключается')).to_have_count(0)
        assert len(owner_b_watch['state']['players']) == 2
        assert any(p['id'] == member_b and p['connectionStatus'] == 'online' for p in owner_b_watch['state']['players'])
        leave(host)
        leave(owner_b)
        leave(guest)
        assert [host_watch['leaveRequests'], guest_watch['leaveRequests'], owner_b_watch['leaveRequests']] == [2, 1, 1]
        return {'origin': origin, 'utc': datetime.now(timezone.utc).isoformat(),
                'browser': browsers[0].version, 'independentBrowserProcesses': len(browsers),
                'invalidCode': '000000', 'actualJoinRejected': True, 'originalMembershipRetained': True,
                'bothParticipantsOnlineAfterReturn': True, 'sameHostFromBothServerSnapshots': True,
                'returnedToOriginalRoomRoute': True, 'hostSettingsEditable': True,
                'prematureLeaveRequests': 0, 'voluntaryHostExitTransferredRole': True,
                'multiRoomSequence': ['A', 'B', 'A', 'leave(A)', 'reload /alias', 'B by invitation', 'leave(B)'],
                'teamInvitationAcceptedOnEntry': True, 'restoredTeammateExplicitlyAcceptedSwitch': True,
                'removedTeamInvitationAdmittedUnassignedWithExplanation': True,
                'activeTurnInviteAdmittedSpectatorUntilLobbyAcceptance': True,
                'validInvitationOpenedWithNativeSameDocumentPopstate': True,
                'samePlayerRecordInEachRevisitedRoom': True, 'exitDidNotResumeOtherMembership': True,
                'intentionalLeavesPerProfile': [host_watch['leaveRequests'], guest_watch['leaveRequests'], owner_b_watch['leaveRequests']]}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--origin', default='http://127.0.0.1:3769')
    result = run(parser.parse_args().origin.rstrip('/'))
    Path(__file__).with_suffix('.json').write_text(json.dumps(result, indent=2, ensure_ascii=False) + '\n', encoding='utf8')
    print('Invitation recovery and explicit room exit passed.')
