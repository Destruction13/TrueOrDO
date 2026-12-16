const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const { transformSync } = require('esbuild');
const React = require('react');
const { EventEmitter } = require('node:events');
const root = path.resolve(__dirname, '../../client/src/components/profile');

function load(file, dependencies) {
  const module = { exports: {} };
  vm.runInNewContext(transformSync(fs.readFileSync(path.join(root, file), 'utf8'), { loader: file.endsWith('jsx') ? 'jsx' : 'js', format: 'cjs', jsx: 'automatic' }).code, {
    module, exports: module.exports, require: name => dependencies?.[name] || require(name),
  });
  return module.exports;
}
function walk(node, predicate) {
  if (!node || typeof node !== 'object') return null;
  if (predicate(node)) return node;
  return React.Children.toArray(node.props?.children).map(child => walk(child, predicate)).find(Boolean);
}
function text(node) {
  if (typeof node === 'string') return node;
  return React.Children.toArray(node?.props?.children).map(text).join('');
}
function fixture(profile, authenticated = true, response = { success: true, request: { id: 'saved-request' } }, options = {}) {
  const calls = [], updates = [], effects = [];
  const socket = new EventEmitter();
  const Component = load('ProfileFriendship.jsx', {
    react: { ...React, useState: initial => [initial, () => {}], useRef: initial => ({ current: initial }), useEffect: effect => effects.push(effect) },
    './ProfilePrimitives': { ProfileIcon: () => null, profileRequest: async (connection, event, payload) => { calls.push({ event, payload }); return response; } },
    './friendshipModel': load('friendshipModel.js'),
    './ProfileTooltip': { __esModule: true, default: ({ children }) => children },
  }).default;
  const tree = Component({ profile, socket, authenticated, onUpdate: update => updates.push(update), ...options });
  return { tree, calls, updates, effects, socket, button: name => walk(tree, node => node.type === 'button' && (text(node) === name || node.props['aria-label'] === name)) };
}

test('friendship transitions require the appropriate current state and request identity', async () => {
  const { friendshipAction } = await import(pathToFileURL(path.join(root, 'friendshipModel.js')));
  for (const status of ['friends', 'pending_sent', 'pending_received', 'blocked', 'blocked_by', 'self']) assert.equal(friendshipAction({ id: 'target', friendStatus: status }, 'send'), null);
  assert.equal(friendshipAction({ id: 'target', friendStatus: 'pending_received' }, 'accept'), null);
  assert.equal(friendshipAction({ id: 'target', friendStatus: 'pending_sent' }, 'cancel'), null);
  assert.deepEqual(friendshipAction({ id: 'target', friendStatus: 'none' }, 'send').payload, { targetUserId: 'target' });
});

test('sending a request cannot double-submit and keeps the ID needed to cancel it', async () => {
  const api = fixture({ id: 'target', friendStatus: 'none' });
  const button = api.button('Добавить в друзья');
  await Promise.all([button.props.onClick(), button.props.onClick()]);
  assert.equal(api.calls.length, 1); assert.equal(api.calls[0].event, 'friends:request:send');
  assert.equal(api.calls[0].payload.targetUserId, 'target');
  assert.equal(api.updates[0].friendStatus, 'pending_sent'); assert.equal(api.updates[0].friendRequestId, 'saved-request');
});

test('incoming and outgoing requests expose the correct accept, reject and cancel events', async () => {
  for (const [status, label, event, next] of [
    ['pending_received', 'Принять', 'friends:request:accept', 'friends'],
    ['pending_received', 'Отклонить', 'friends:request:reject', 'none'],
    ['pending_sent', 'Отменить заявку', 'friends:request:cancel', 'none'],
  ]) {
    const api = fixture({ id: 'target', friendStatus: status, friendRequestId: 'existing-request' });
    await api.button(label).props.onClick();
    assert.equal(api.calls[0].event, event); assert.equal(api.calls[0].payload.requestId, 'existing-request');
    assert.equal(api.updates[0].friendStatus, next); assert.equal(api.updates[0].friendRequestId, null);
  }
});

test('a guest cannot send a request and unrelated social updates do not change the card', async () => {
  const guest = fixture({ id: 'target', friendStatus: 'none' }, false);
  const button = guest.button('Добавить в друзья'); assert.equal(button.props.disabled, true);
  await button.props.onClick(); assert.equal(guest.calls.length, 0);
  const api = fixture({ id: 'target', friendStatus: 'none' });
  const cleanup = api.effects[0]();
  api.socket.emit('friends:request:accepted', { friend: { id: 'other' } }); assert.equal(api.updates.length, 0);
  api.socket.emit('friends:request:received', { request: { id: 'incoming', sender: { id: 'target' } } });
  assert.equal(api.updates[0].friendStatus, 'pending_received');
  api.socket.emit('friends:request:accepted', { friend: { id: 'target' } }); assert.equal(api.updates[1].friendStatus, 'friends');
  api.socket.emit('social:friends:updated', { friendId: 'target', status: 'none' }); assert.equal(api.updates[2].friendStatus, 'none');
  cleanup(); assert.equal(api.socket.listenerCount('friends:request:accepted'), 0);
  assert.equal(api.socket.listenerCount('social:friends:updated'), 0);
});

test('a crossed request accepted by the server becomes friendship rather than an outgoing request', async () => {
  const api = fixture({ id: 'target', friendStatus: 'none' }, true, { success: true, friendship: { id: 'mutual' }, friend: { id: 'target' } });
  await api.button('Добавить в друзья').props.onClick();
  assert.equal(api.updates[0].friendStatus, 'friends');
  assert.equal(api.updates[0].friendRequestId, null);
});

test('mini-profile friendship controls expose each real state in the header and add through the existing request action', async () => {
  for (const [friendStatus, label] of [['friends', 'Друг'], ['pending_sent', 'Заявка отправлена'], ['pending_received', 'Входящая заявка'], ['none', 'Добавить в друзья'], ['blocked', 'Игрок заблокирован'], ['blocked_by', 'Дружба недоступна']]) {
    const api = fixture({ id: 'target', friendStatus }, true, undefined, { compact: true });
    const button = api.button(label);
    assert.ok(button);
    assert.equal(Boolean(button.props.disabled), friendStatus.startsWith('blocked'));
    assert.doesNotMatch(text(api.tree), /У вас в друзьях/);
  }
  const api = fixture({ id: 'target', friendStatus: 'none' }, true, undefined, { compact: true });
  await api.button('Добавить в друзья').props.onClick();
  assert.equal(api.calls[0].event, 'friends:request:send');
  assert.equal(api.updates[0].friendStatus, 'pending_sent');
});

test('removing a friend is available only for an actual friend and uses the existing removal contract', async () => {
  const { friendshipAction } = await import(pathToFileURL(path.join(root, 'friendshipModel.js')));
  assert.deepEqual(friendshipAction({ id: 'target', friendStatus: 'friends' }, 'remove'), { event: 'friends:remove', payload: { odlerId: 'target' }, status: 'none' });
  for (const friendStatus of ['none', 'pending_sent', 'pending_received', 'blocked', 'self']) assert.equal(friendshipAction({ id: 'target', friendStatus }, 'remove'), null);
});
