const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const React = require('react');
const { transformSync } = require('esbuild');

function text(node) {
  if (typeof node === 'string') return node;
  return React.Children.toArray(node?.props?.children).map(text).join('');
}
function find(node, label) {
  if (!node || typeof node !== 'object') return null;
  if (node.type === 'button' && text(node) === label) return node;
  return React.Children.toArray(node.props?.children).map(child => find(child, label)).find(Boolean);
}
function fixture(profile = {}, result = { ok: true }) {
  const calls = [], updates = [], feedback = [], closed = [];
  const module = { exports: {} };
  const source = fs.readFileSync(path.resolve(__dirname, '../../client/src/components/profile/MiniProfileMoreMenu.jsx'), 'utf8');
  vm.runInNewContext(transformSync(source, { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code, {
    module, exports: module.exports, document: { body: {}, activeElement: null },
    require: name => name === 'react' ? { ...React, useState: initial => [initial, value => feedback.push(value)], useRef: initial => ({ current: initial }), useEffect() {}, useLayoutEffect() {}, useCallback: callback => callback }
      : name === 'react-dom' ? { createPortal: children => children }
      : name === 'framer-motion' ? { motion: { div: 'div' }, AnimatePresence: React.Fragment }
      : name === './ProfilePrimitives' ? { ProfileIcon: () => null, profileRequest: async (socket, event, payload) => { calls.push({ event, payload }); return result; } }
      : name.endsWith('.css') ? {} : require(name),
  });
  const tree = module.exports.default({ targetUserId: 'target', profile, socket: {}, inline: true,
    onClose: () => closed.push(true), onProfileChange: update => updates.push(update),
  });
  return { calls, updates, feedback, closed, button: label => find(tree, label) };
}

test('ignore and block actions update the shown profile only after a successful server acknowledgement', async () => {
  for (const [profile, label, event, expected] of [
    [{}, 'Игнорировать', 'social:ignore:add', { isIgnored: true }],
    [{ isIgnored: true }, 'Убрать из игнора', 'social:ignore:remove', { isIgnored: false }],
    [{}, 'Заблокировать', 'friends:block', { friendStatus: 'blocked', isBlocked: true }],
    [{ friendshipStatus: 'blocked' }, 'Разблокировать', 'friends:unblock', { friendStatus: 'none', isBlocked: false }],
  ]) {
    const api = fixture(profile);
    await api.button(label).props.onClick();
    assert.equal(api.calls[0].event, event);
    assert.equal(api.calls[0].payload.targetUserId, 'target');
    for (const [key, value] of Object.entries(expected)) assert.equal(api.updates[0][key], value);
    assert.equal(api.closed.length, 0, 'success feedback remains visible');
  }
});

test('clan invitation carries the actual viewer clan and shows its successful acknowledgement', async () => {
  const api = fixture({ canInviteToClan: true, viewerClanId: 'actual-clan' });
  await api.button('Пригласить в клан').props.onClick();
  assert.equal(api.calls[0].event, 'clan:invite:send');
  assert.equal(api.calls[0].payload.clanId, 'actual-clan');
  assert.ok(api.feedback.includes('Приглашение в клан отправлено.'));
});

test('failed actions expose the server error, preserve profile state and can be retried', async () => {
  const api = fixture({}, { ok: false, error: 'Нет доступа' });
  await api.button('Игнорировать').props.onClick();
  assert.ok(api.feedback.includes('Нет доступа'));
  assert.equal(api.updates.length, 0);
  assert.equal(api.closed.length, 0);
  await api.button('Игнорировать').props.onClick();
  assert.equal(api.calls.length, 2);
});

test('an in-flight action prevents duplicate submissions', async () => {
  let acknowledge;
  const response = new Promise(resolve => { acknowledge = resolve; });
  const api = fixture({}, response);
  const first = api.button('Игнорировать').props.onClick();
  const second = api.button('Игнорировать').props.onClick();
  assert.equal(api.calls.length, 1);
  acknowledge({ ok: true });
  await Promise.all([first, second]);
  assert.equal(api.updates.length, 1);
});
