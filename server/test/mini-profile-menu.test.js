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

test('a hovered friend card stays mounted through its more menu and only closes when the full profile is selected', () => {
  const instances = new Map(), timers = new Map();
  let current, stateIndex, refIndex, timerId = 0;
  const react = { ...React,
    useState(initial) {
      const owner = current, slot = stateIndex++;
      if (!(slot in owner.state)) owner.state[slot] = typeof initial === 'function' ? initial() : initial;
      return [owner.state[slot], value => { owner.state[slot] = typeof value === 'function' ? value(owner.state[slot]) : value; }];
    },
    useRef(initial) { const slot = refIndex++; return current.refs[slot] ||= { current: initial }; },
    useEffect() {}, useLayoutEffect() {}, useCallback: callback => callback, useId: () => 'mini-profile-layer',
  };
  const profile = { id: 'friend', nickname: 'Друг', friendStatus: 'friends', onlineStatus: 'online' };
  const Menu = () => null, Full = () => null;
  const clock = {
    setTimeout(callback) { const id = ++timerId; timers.set(id, callback); return id; },
    clearTimeout(id) { timers.delete(id); },
  };
  const load = (file, dependencies) => {
    const module = { exports: {} };
    vm.runInNewContext(transformSync(fs.readFileSync(path.resolve(__dirname, '../../client/src/components', file), 'utf8'), {
      loader: 'jsx', format: 'cjs', jsx: 'automatic',
    }).code, {
      module, exports: module.exports, ...clock, document: { activeElement: null, body: {} },
      require: name => name === 'react' ? react : dependencies[name] || (name.endsWith('.css') ? {} : require(name)),
    });
    return module.exports.default;
  };
  const Mini = load('profile/MiniProfile.jsx', {
    'react-dom': { createPortal: children => children },
    'react-router-dom': { useNavigate: () => () => {} },
    '../../context/AuthContext': { useAuth: () => ({ user: { id: 'viewer' } }) },
    '../social/SocialIntegration': { useSocial: () => ({}) },
    '../../hooks/useFocusTrap': { __esModule: true, default() {} },
    './FullProfileModal': { __esModule: true, default: Full },
    './MiniProfileMoreMenu': { __esModule: true, default: Menu },
    './ProfileFriendship': { __esModule: true, default: () => null },
    './ProfileTooltip': { __esModule: true, default: ({ children }) => children },
    './ProfileAchievements': { AchievementStrip: () => null },
    './MiniProfileContent': { MiniActivity: () => null, MiniGameCollection: () => null, MiniMutualFriends: () => null, MiniStatusPicker: () => null },
    './profileModel': { profileLoadFailure() {} },
    './profileNavigation': { transitionProfile: action => action() },
    './usePresence': {__esModule:true,default:value=>value},
    './ProfilePrimitives': { ProfileIcon: () => null, ProfileIdentity: () => null },
  });
  const Clickable = load('friends/ClickablePlayer.jsx', { '../profile': { MiniProfile: Mini, MiniProfileMoreMenu: Menu, FullProfileModal: Full } });
  const render = (key, Component, props) => {
    if (!instances.has(key)) instances.set(key, { state: key.startsWith('mini') ? [profile, false] : [], refs: [] });
    current = instances.get(key); stateIndex = 0; refIndex = 0;
    return Component(props);
  };
  const parentProps = { odlerId: 'friend', odlerNickname: 'Друг', currentUserId: 'viewer' };
  let parent = render('parent', Clickable, parentProps);
  const trigger = find(parent, node => node.props?.className?.includes('clickable-player'));
  trigger.ref.current = { getBoundingClientRect: () => ({ right: 200, top: 100 }) };
  trigger.props.onPointerEnter({ pointerType: 'mouse' });
  for (const [id, callback] of timers) { timers.delete(id); callback(); }
  parent = render('parent', Clickable, parentProps);
  let miniElement = find(parent, node => node.type === Mini);
  assert.ok(miniElement, 'hover opens the friend card');
  assert.equal(miniElement.props.interactive, false);
  let card = render('mini', Mini, miniElement.props);
  find(card, node => node.props?.role === 'dialog').props.onPointerDownCapture();
  find(card, node => node.props?.['aria-label'] === 'Другие действия с игроком').props.onClick({
    currentTarget: { getBoundingClientRect: () => ({ left: 240, bottom: 120 }) },
  });
  parent = render('parent', Clickable, parentProps);
  miniElement = find(parent, node => node.type === Mini);
  assert.ok(miniElement, 'opening actions must not dismiss the card');
  assert.equal(miniElement.props.interactive, true, 'interacting pins the hover card');
  miniElement.props.onPointerLeave();
  assert.equal(timers.size, 0, 'moving into the portalled menu cannot time out the pinned card');
  card = render('mini', Mini, miniElement.props);
  let menu = find(card, node => node.type === Menu);
  assert.equal(menu.props.targetUserId, 'friend');
  menu.props.onClose();
  card = render('mini', Mini, miniElement.props);
  assert.ok(find(card, node => node.props?.role === 'dialog'));
  assert.equal(find(card, node => node.type === Menu), null, 'menu dismissal leaves the card');
  find(card, node => node.props?.['aria-label'] === 'Другие действия с игроком').props.onClick({ currentTarget: { getBoundingClientRect: () => ({ left: 240, bottom: 120 }) } });
  menu = find(render('mini', Mini, miniElement.props), node => node.type === Menu);
  menu.props.onOpenFullProfile();
  parent = render('parent', Clickable, parentProps);
  assert.equal(find(parent, node => node.type === Mini), null);
  assert.equal(find(parent, node => node.type === Full).props.isOpen, true);

  const closed = [];
  const companionProps = { targetUserId: 'friend', companionAnchor: { current: {} }, onClose: () => closed.push(true) };
  let companion = render('mini-companion', Mini, companionProps);
  const actionsButton = () => find(companion, node => node.props?.['aria-label'] === 'Другие действия с игроком');
  actionsButton().props.onClick({ currentTarget: { getBoundingClientRect: () => ({ left: 240, bottom: 120 }) } });
  companion = render('mini-companion', Mini, companionProps);
  const cardSection = find(companion, node => node.props?.role === 'dialog');
  assert.match(cardSection.props.className, /pc-mini--companion/);
  assert.equal(find(cardSection, node => node.type === Menu).props.inline, true, 'companion actions belong inside the card');
  assert.ok(find(cardSection, node => node.props?.compact), 'identity stays visible while actions are open');
  const escape = { key: 'Escape', preventDefault() {}, stopPropagation() {} };
  cardSection.props.onKeyDown(escape);
  companion = render('mini-companion', Mini, companionProps);
  assert.equal(find(companion, node => node.type === Menu), null);
  assert.equal(closed.length, 0, 'first Escape closes actions, preserving the card');
  find(companion, node => node.props?.role === 'dialog').props.onKeyDown(escape);
  assert.equal(closed.length, 1, 'second Escape closes only the profile');
});

test('companion placement keeps a desktop profile outside the messenger and bounds small viewports', async () => {
  const { pathToFileURL } = require('node:url');
  const { placeCompanionProfile } = await import(pathToFileURL(path.resolve(__dirname, '../../client/src/components/profile/profileModel.js')));
  const card = { width: 320, height: 420 };
  const left = placeCompanionProfile({ left: 880, right: 1260, top: 140 }, card, { width: 1280, height: 720 });
  assert.deepEqual(left, { placement: 'left', left: 548, top: 140 });
  assert.ok(left.left + card.width < 880, 'the card never covers the chat');
  assert.equal(placeCompanionProfile({ left: 12, right: 380, top: 140 }, card, { width: 1000, height: 720 }).placement, 'right');
  const phone = placeCompanionProfile({ left: 8, right: 382, top: 276 }, card, { width: 390, height: 844 });
  assert.equal(phone.placement, 'overlay');
  assert.equal(phone.left, 35);
  const short = placeCompanionProfile({ left: 880, right: 1260, top: 400 }, card, { width: 1280, height: 500 });
  assert.equal(short.top + card.height, 488);
});
