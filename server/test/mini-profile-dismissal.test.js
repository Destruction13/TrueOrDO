const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const React = require('react');
const { transformSync } = require('esbuild');

function find(node, predicate) {
  if (!node || typeof node !== 'object') return null;
  if (predicate(node)) return node;
  return React.Children.toArray(node.props?.children).map(child => find(child, predicate)).find(Boolean) || null;
}
function fixture(withOpener = true) {
  const effects = [], listeners = new Map(), closed = [], timers = [], focused = [];
  const body = { contains: () => true };
  const document = { body, activeElement: body,
    addEventListener: (type, handler, capture) => listeners.set(type, { handler, capture }),
    removeEventListener: type => listeners.delete(type),
  };
  const profile = { id: 'target', nickname: 'Друг', friendStatus: 'friends' };
  const opener = { contains: target => target.isOpener, isConnected: true, focus() {} };
  let stateIndex = 0;
  const dependencies = {
    react: { ...React, useId: () => 'mini-test-layer', useEffect: effect => effects.push(effect), useLayoutEffect() {},
      useRef: initial => ({ current: initial }),
      useState: initial => [stateIndex++ === 0 ? profile : stateIndex === 2 ? false : initial, () => {}],
    },
    'react-dom': { createPortal: children => children },
    'react-router-dom': { useNavigate: () => () => {} },
    '../../context/AuthContext': { useAuth: () => ({ user: { id: 'viewer' } }) },
    '../social/SocialIntegration': { useSocial: () => ({}) },
    '../../hooks/useFocusTrap': { __esModule: true, default() {} },
    './ProfilePrimitives': { ProfileIcon: () => null, ProfileIdentity: () => null, observeProfile: () => () => {}, getProfileSnapshot: () => null },
    './profileModel': {},
    './MiniProfileContent': { MiniMutualFriends: () => null, MiniGameCollection: () => null, MiniActivity: () => null },
    './ProfileAchievements': { AchievementStrip: () => null },
  };
  const module = { exports: {} };
  const source = fs.readFileSync(path.resolve(__dirname, '../../client/src/components/profile/MiniProfile.jsx'), 'utf8');
  vm.runInNewContext(transformSync(source, { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code, {
    module, exports: module.exports, document, setTimeout: callback => { timers.push(callback); return timers.length; }, clearTimeout() {},
    require: name => dependencies[name] || (name.endsWith('.css') ? {} : name.startsWith('./') ? { __esModule: true, default: () => null } : require(name)),
  });
  const tree = module.exports.default({ targetUserId: 'target', opener: withOpener ? opener : undefined,
    companionAnchor: { current: { contains: target => target.inMessenger } }, onClose: () => closed.push(true),
  });
  const card = find(tree, node => node.props?.role === 'dialog');
  card.ref.current = { contains: target => target.inCard, focus: options => focused.push({ target: 'card', options }), querySelector: () => ({ focus: () => focused.push({ target: 'more' }) }) };
  effects.forEach(effect => effect());
  return { tree, listeners, closed, focused, focus: () => timers.forEach(callback => callback()), pointer: target => listeners.get('pointerdown').handler({ type: 'pointerdown', target }) };
}

test('mini profiles close for messenger and page clicks while retaining their own buttons and portalled layers', () => {
  const api = fixture();
  assert.equal(api.listeners.get('pointerdown').capture, true);
  api.pointer({ inCard: true });
  api.pointer({ isOpener: true });
  api.pointer({ closest: () => ({ getAttribute: () => 'mini-test-layer' }) });
  assert.equal(api.closed.length, 0);
  api.pointer({ inMessenger: true });
  assert.equal(api.closed.length, 1, 'the messenger is outside the profile');
  api.pointer({});
  assert.equal(api.closed.length, 2, 'the page is outside the profile');
  api.pointer({ closest: () => ({ getAttribute: () => 'another-profile-layer' }) });
  assert.equal(api.closed.length, 3, 'another profile is not part of this one');
  assert.equal(find(api.tree, node => node.props?.['aria-label'] === 'Закрыть карточку'), null);
});

test('a profile opened with the document body focused still closes on outside clicks', () => {
  const api = fixture(false);
  api.pointer({});
  assert.equal(api.closed.length, 1, 'body focus must not exempt every page element from dismissal');
});

test('opening a profile focuses the card without activating the More button or its tooltip', () => {
  const api = fixture(); api.focus();
  assert.equal(api.focused.length, 1);
  assert.equal(api.focused[0].target, 'card');
  assert.equal(api.focused[0].options.preventScroll, true);
});
