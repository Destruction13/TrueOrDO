const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const { transformSync } = require('esbuild');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { attachPlayerProfiles } = require('../src/social/player-profiles');

test('roster profiles come from real accounts in one batch, never from guest IDs or supplied flags', async () => {
  const players = [
    { visitorId: 'guest', profileUserId: 'forged', isRegistered: true },
    { visitorId: 'member-device' },
    { visitorId: 'member-device' },
    { visitorId: null },
  ];
  const queries = [];
  await attachPlayerProfiles({ user: { findMany: async query => {
    queries.push(query);
    return [{ id: 'actual-account', visitorId: 'member-device' }];
  } } }, players);
  assert.equal(queries.length, 1);
  assert.deepEqual(queries[0], { where: { visitorId: { in: ['guest', 'member-device'] } }, select: { id: true, visitorId: true } });
  assert.deepEqual(players.map(player => player.profileUserId), [null, 'actual-account', 'actual-account', null]);
  await attachPlayerProfiles({ user: { findMany: async () => [] } }, players);
  assert.equal(players[1].profileUserId, null, 'a removed account does not retain its old profile target');
});

test('rosters without visitor identities do not query accounts', async () => {
  const players = [{ id: 'guest' }];
  await attachPlayerProfiles({}, players);
  assert.equal(players[0].profileUserId, null);
});

function clickableComponent(overrides = {}) {
  const source = fs.readFileSync(path.resolve(__dirname, '../../client/src/components/friends/ClickablePlayer.jsx'), 'utf8');
  const module = { exports: {} };
  vm.runInNewContext(transformSync(source, { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code, {
    module, exports: module.exports, clearTimeout, setTimeout,
    require: name => name === 'react' ? { ...React, ...overrides }
      : name === '../profile' ? { MiniProfile: () => null, MiniProfileMoreMenu: () => null, FullProfileModal: () => null }
      : name.endsWith('.css') ? {} : require(name),
  });
  return module.exports.default;
}

test('guest profile triggers reject pointer, context menu and keyboard without a tab stop', () => {
  const writes = [];
  const ClickablePlayer = clickableComponent({
    useState: initial => [initial, value => writes.push(value)],
    useRef: () => ({ current: { getBoundingClientRect: () => ({ right: 200, top: 100 }) } }),
    useCallback: callback => callback,
    useEffect: () => {},
  });
  const event = key => ({ key, preventDefault: () => writes.push('prevent'), stopPropagation: () => writes.push('stop') });
  const guest = ClickablePlayer({ odlerId: null, children: 'Гость' }).props.children[0];
  assert.equal(guest.props.role, undefined);
  assert.equal(guest.props.tabIndex, undefined);
  guest.props.onClick(event()); guest.props.onContextMenu(event());
  guest.props.onKeyDown(event('Enter')); guest.props.onKeyDown(event(' '));
  assert.equal(writes.length, 0);
  const registered = ClickablePlayer({ odlerId: 'actual-account', odlerNickname: 'Ася' }).props.children[0];
  assert.equal(registered.props.role, 'button');
  assert.equal(registered.props.tabIndex, 0);
  registered.props.onClick(event());
  assert.equal(writes.includes(true), true);
});

test('Alias renders a guest as text and a registered player as the canonical account trigger', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../client/src/components/alias/d10/AliasD10Roster.jsx'), 'utf8');
  const module = { exports: {} };
  const mocks = {
    '../../friends': { ClickablePlayer: clickableComponent() },
    '../../profile/ProfilePrimitives': { normalizeProfile: player => player },
    '../../ui/AvatarFrame': ({ children }) => React.createElement('span', null, children),
    '../../ui/StyledNickname': ({ name }) => React.createElement('span', null, name),
    '../AliasIcon': () => null,
    '../../../context/AuthContext': { useAuth: () => ({ user: { id: 'viewer-account' } }) },
    './AliasD10Roster.css': {},
  };
  vm.runInNewContext(transformSync(source, { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code, {
    module, exports: module.exports, require: name => mocks[name] ?? require(name),
  });
  const render = player => {
    const roster = renderToStaticMarkup(React.createElement(module.exports.default, {
      meId: 'viewer-room-player', teams: [], membersByTeam: new Map(), unassigned: [player],
      room: { status: 'lobby', code: 'ABCDEF' },
    }));
    // The panel has a separate focus target. Test just the player's row.
    const row = roster.match(/<li\b[^>]*>.*?<\/li>/s);
    assert.ok(row, 'player must be listed');
    return row[0];
  };
  const guest = render({ id: 'guest', visitorId: 'device-id', name: 'Гость', connectionStatus: 'online' });
  assert.match(guest, /Гость/);
  assert.doesNotMatch(guest, /role="button"|tabindex=/);
  const account = render({ id: 'member', visitorId: 'device-id', profileUserId: 'actual-account', name: 'Ася', connectionStatus: 'online' });
  assert.match(account, /role="button"/);
  assert.match(account, /Открыть профиль Ася/);
  const self = render({ id: 'viewer-room-player', profileUserId: 'viewer-account', name: 'Вы', connectionStatus: 'online' });
  assert.doesNotMatch(self, /role="button"|tabindex=/);
});

test('not-found profiles are terminal while transport and server failures offer recovery', async () => {
  const { profileLoadFailure } = await import(pathToFileURL(path.resolve(__dirname, '../../client/src/components/profile/profileModel.js')));
  assert.equal(profileLoadFailure({ code: 'PROFILE_NOT_FOUND' }).canRetry, false);
  for (const result of [{}, { error: 'offline' }, { code: 'TIMEOUT' }, { code: 'SERVER_ERROR' }]) {
    assert.equal(profileLoadFailure(result).canRetry, true);
  }
});
