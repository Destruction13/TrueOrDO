const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { transformSync } = require('esbuild');
const { getPublicProfile } = require('../src/social/friends');

function fixture(overrides = {}) {
  const user = { id: 'target', nickname: 'Игрок', createdAt: new Date('2026-01-01'), customization: null,
    level: 2, onlineStatus: 'online', currentGameType: null, profileGames: [
      { gameId: 'alias', name: 'Alias', coverUrl: '/covers/Alias.jpg' },
      { gameId: 'codenames', name: 'Codenames', coverUrl: '/covers/Codenames.jpg' },
    ], profileWidgets: [], ...overrides };
  const reads = [];
  const database = {
    user: { findUnique: async args => { reads.push(args); return user; } },
    userGameStats: { findMany: async () => [] }, userAchievement: { findMany: async () => [] },
    clanMember: { findFirst: async () => null },
  };
  return { user, database, reads };
}

test('mini DTO includes the saved bounded game collection without activity fabrication', async () => {
  const { database, reads } = fixture();
  const result = await getPublicProfile(database, null, 'target');
  assert.equal(result.success, true);
  assert.deepEqual(result.profile.gameCollection.map(game => game.id), ['alias', 'codenames']);
  assert.equal(reads[1].select.profileGames.take, 8);
  assert.equal(reads[1].select.profileGames.where.listType, 'favorite');
  assert.equal(reads[1].select.profileGames.orderBy.sortOrder, 'asc');
  assert.equal(result.profile.currentGameType, null);
  assert.equal(result.profile.gameCollection[0].userId, undefined);
});

test('mini profile keeps only the first three of nine showcase choices and exposes minimal subscription status', async () => {
  const endDate=new Date('2026-12-08');
  const { database,reads }=fixture({subscription:{tier:'PRO',status:'active',endDate,paymentReference:'private'}});
  database.userAchievement.findMany=async()=>Array.from({length:9},(_,index)=>({level:1,isFeatured:true,featuredOrder:8-index,unlockedAt:new Date('2026-11-08'),achievement:{id:`a${index}`,slug:`a${index}`,name:`Achievement ${index}`,description:'Earned',rarity:'common',unlockCondition:'{}'}}));
  const result=await getPublicProfile(database,null,'target');
  assert.deepEqual(result.profile.achievements.featured.map(row=>row.slug),['a8','a7','a6']);
  assert.deepEqual(result.profile.subscription,{tier:'PRO',status:'active',endDate});
  assert.equal(result.profile.subscription.paymentReference,undefined);
  assert.deepEqual(reads[1].select.subscription.select,{tier:true,status:true,endDate:true});
});

test('hidden or omitted collection widgets stay hidden in mini profiles, including invisible presence', async () => {
  for (const widgets of [[{ widgetType: 'favorite_games', isVisible: false }], [{ widgetType: 'current_games', isVisible: true }]]) {
    const { database } = fixture({ profileWidgets: widgets, onlineStatus: 'invisible', currentGameType: 'alias', currentRoomCode: 'SECRET' });
    const result = await getPublicProfile(database, null, 'target');
    assert.equal(result.success, true);
    assert.deepEqual(result.profile.gameCollection, []);
    assert.equal(result.profile.onlineStatus, 'offline');
    assert.equal(result.profile.currentGameType, null);
    assert.equal(result.profile.currentRoomCode, null);
  }
  const { database } = fixture({ profileWidgets: [{ widgetType: 'favorite_games', isVisible: true }] });
  assert.equal((await getPublicProfile(database, null, 'target')).profile.gameCollection.length, 2);
});

test('blocked profiles return no collection or activity payload', async () => {
  const { database, reads } = fixture({ currentGameType: 'alias', currentRoomCode: 'SECRET' });
  database.blockedUser = { findFirst: async () => ({ userId: 'viewer', blockedId: 'target' }) };
  const result = await getPublicProfile(database, 'viewer', 'target');
  assert.equal(result.success, true);
  assert.equal(result.profile.isBlocked, true);
  assert.equal(result.profile.gameCollection, undefined);
  assert.equal(result.profile.currentGameType, undefined);
  assert.equal(reads.some(read => read.select.profileGames), false);
});

function components(react = React, globals = {}) {
  const module = { exports: {} };
  const source = fs.readFileSync(path.resolve(__dirname, '../../client/src/components/profile/MiniProfileContent.jsx'), 'utf8');
  const known = [{ id: 'alias', title: 'Alias', image: '/covers/Alias.jpg' }, { id: 'truth-or-dare', title: 'Правда или действие', image: '/covers/TruthOrDare.jpg' }];
  vm.runInNewContext(transformSync(source, { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code, {
    module, exports: module.exports, ...globals,
    require: name => name === 'react' ? react : name === '../../data/games' ? { games: known } : name === './ProfilePrimitives' ? {
      ProfileIcon: () => null, presenceLabels: { online: 'В сети', idle: 'Отошёл', dnd: 'Не беспокоить', invisible: 'Невидимый' },
    } : name === './usePresence' ? { __esModule: true, default: value => value } : name === './ProfileTooltip' ? { __esModule: true, default: ({ children }) => children } : require(name),
  });
  return module.exports;
}

test('live activity uses only visible current activity and supported catalogue assets', () => {
  const { MiniActivity } = components();
  const render = profile => renderToStaticMarkup(React.createElement(MiniActivity, { profile }));
  for (const onlineStatus of ['offline', 'invisible']) assert.equal(render({ onlineStatus, currentGameType: 'alias' }), '');
  for (const onlineStatus of ['online', 'idle', 'dnd']) assert.match(render({ onlineStatus, currentGameType: 'alias' }), /Сейчас играет/);
  assert.equal(render({ onlineStatus: 'in_game', currentGameType: 'unknown' }), '');
  const markup = render({ onlineStatus: 'in_game', currentGameType: 'tod' });
  assert.match(markup, /Сейчас играет/); assert.match(markup, /Правда или действие/);
  assert.match(markup, /TruthOrDare.jpg/); assert.doesNotMatch(markup, /SECRET|23:43|минут/);
});

test('game shelf handles empty profiles and long collections with an accessible game list', () => {
  const { MiniGameCollection, MiniMutualFriends } = components();
  assert.equal(renderToStaticMarkup(React.createElement(MiniGameCollection, { collection: [] })), '');
  assert.match(renderToStaticMarkup(React.createElement(MiniGameCollection, { collection: [], isSelf: true })), /Добавить игры/);
  const collection = Array.from({ length: 6 }, (_, id) => ({ id: String(id), name: `Игра ${id}`, coverUrl: `/cover-${id}.jpg` }));
  const markup = renderToStaticMarkup(React.createElement(MiniGameCollection, { collection }));
  assert.equal((markup.match(/<img/g) || []).length, 3);
  assert.match(markup, /\+3/); assert.match(markup, /Игра 5/);
  assert.equal(renderToStaticMarkup(React.createElement(MiniMutualFriends, { friends: [], count: 0 })), '');
});

test('avatar status picker restores focus locally and ignores acknowledgements after dismissal', async () => {
  const state = [false], focus = [], changes = [], listeners = new Map(), dependencies = [], effects = [], cleanups = [];
  const refs = [
    { current: { contains: target => target === 'inside' } },
    { current: { focus: options => focus.push(options) } },
    { current: { querySelector: () => ({ focus: () => {} }) } },
    { current: false },
    { current: 0 },
  ];
  let index = 0, refIndex = 0, effectIndex = 0, success = false, busy = false, pending;
  const { MiniStatusPicker } = components({ ...React,
    useState: initial => { const slot = index++; return [state[slot] ?? initial, value => { state[slot] = value; }]; },
    useRef: () => refs[refIndex++], useId: () => 'status-options',
    useEffect: (effect, next) => {
      const slot = effectIndex++;
      if (!dependencies[slot] || next.some((value, i) => value !== dependencies[slot][i])) effects.push(() => { cleanups[slot]?.(); cleanups[slot] = effect(); });
      dependencies[slot] = next;
    },
  }, { document: { addEventListener: (name, handler) => listeners.set(name, handler), removeEventListener: name => listeners.delete(name) } });
  const render = () => {
    index = 0; refIndex = 0; effectIndex = 0;
    const tree = MiniStatusPicker({ status: 'online', busy, onChange: async value => { changes.push(value); return pending || success; } });
    effects.splice(0).forEach(effect => effect());
    return tree;
  };
  function find(node, predicate) {
    if (!node || typeof node !== 'object') return null;
    if (predicate(node)) return node;
    return React.Children.toArray(node.props?.children).map(child => find(child, predicate)).find(Boolean);
  }
  let tree = render();
  const trigger = find(tree, node => node.props?.className === 'pc-mini-status__trigger');
  assert.match(trigger.props['aria-label'], /Сменить статус.*В сети/);
  assert.equal(trigger.props['aria-controls'], 'status-options');
  trigger.props.onClick();
  tree = render();
  assert.equal(find(tree, node => node.props?.role === 'group').props.id, 'status-options');
  listeners.get('pointerdown')({ target: 'inside' });
  assert.equal(state[0], true);
  const option = find(tree, node => node.type === 'button' && node.props['aria-pressed'] === false);
  await option.props.onClick();
  assert.equal(state[0], true);
  success = true;
  busy = true; render();
  await option.props.onClick();
  assert.equal(state[0], false);
  assert.equal(changes.length, 2);
  render(); assert.equal(focus.length, 1);
  busy = false; render();
  assert.equal(focus[0].preventScroll, true);
  state[0] = true; tree = render();
  let prevented = false, stopped = false;
  tree.props.onKeyDown({ key: 'Escape', preventDefault() { prevented = true; }, stopPropagation() { stopped = true; } });
  assert.equal(state[0], false); assert.equal(prevented && stopped, true);
  render(); assert.equal(focus.length, 2);
  state[0] = true; render();
  listeners.get('pointerdown')({ target: 'outside' });
  render(); assert.equal(state[0], false); assert.equal(focus.length, 2);
  assert.equal(listeners.size, 0);

  for (const dismissal of ['outside', 'Escape']) {
    let acknowledge;
    pending = new Promise(resolve => { acknowledge = resolve; });
    state[0] = true; tree = render();
    const saving = find(tree, node => node.type === 'button' && node.props['aria-pressed'] === false).props.onClick();
    busy = true; tree = render();
    if (dismissal === 'outside') listeners.get('pointerdown')({ target: 'outside' });
    else tree.props.onKeyDown({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
    const beforeDismissal = focus.length;
    render();
    const focusAfterDismissal = focus.length;
    assert.equal(focusAfterDismissal, beforeDismissal + (dismissal === 'Escape' ? 1 : 0));
    acknowledge(true); await saving;
    busy = false; render();
    assert.equal(focus.length, focusAfterDismissal);
    // The late acknowledgement must not enqueue another focus after that dismissal was consumed.
    render(); assert.equal(focus.length, focusAfterDismissal);
    assert.equal(state[0], false);
    pending = null;
  }
});

test('own player card exposes one footer editor action and moves account actions behind the more button', () => {
  const profile = { id: 'owner', nickname: 'Daniel', onlineStatus: 'online', isSelf: true };
  const navigation = [], closed = [], module = { exports: {} };
  const Identity = ({ children, avatarStatus }) => React.createElement('div', null, avatarStatus, children);
  const Status = () => React.createElement('span', { 'data-avatar-status': true });
  let stateIndex = 0;
  const source = fs.readFileSync(path.resolve(__dirname, '../../client/src/components/profile/MiniProfile.jsx'), 'utf8');
  vm.runInNewContext(transformSync(source, { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code, {
    module, exports: module.exports, document: { activeElement: null, body: {} },
    require: name => {
      if (name === 'react') return { ...React, useEffect() {}, useLayoutEffect() {}, useId: () => 'mini-profile-layer', useRef: initial => ({ current: initial }), useState: initial => [stateIndex++ === 0 ? profile : stateIndex === 2 ? false : initial, () => {}] };
      if (name === 'react-dom') return { createPortal: children => children };
      if (name === 'react-router-dom') return { useNavigate: () => route => navigation.push(route) };
      if (name === '../../context/AuthContext') return { useAuth: () => ({ user: profile }) };
      if (name === '../social/SocialIntegration') return { useSocial: () => ({}) };
      if (name === '../../hooks/useFocusTrap') return { __esModule: true, default() {} };
      if (name === './profileNavigation') return { transitionProfile: action => action() };
      if (name === './usePresence') return {__esModule:true,default:value=>value};
      if (name === './profileModel') return { profileLoadFailure() {} };
      if (name === './ProfilePrimitives') return { ProfileIcon: () => null, ProfileIdentity: Identity, normalizeProfile: value => value };
      if (name === './MiniProfileContent') return { MiniStatusPicker: Status, MiniGameCollection: () => null, MiniActivity: () => null };
      if (name === './ProfileAchievements') return { AchievementStrip: () => null };
      if (name === './ProfileTooltip') return { __esModule: true, default: ({ children }) => children };
      if (['./FullProfileModal', './MiniProfileMoreMenu', './ProfileFriendship'].includes(name)) return { __esModule: true, default: () => null };
      if (name.endsWith('.css')) return {};
      return require(name);
    },
  });
  const tree = module.exports.default({ targetUserId: 'owner', onClose: () => closed.push(true) });
  function find(node, predicate) {
    if (!node || typeof node !== 'object') return null;
    if (predicate(node)) return node;
    return React.Children.toArray(node.props?.children).map(child => find(child, predicate)).find(Boolean);
  }
  const identity = find(tree, node => node.type === Identity);
  assert.equal(identity.props.avatarStatus.type, Status);
  assert.equal(identity.props.showPresence, false);
  assert.equal(identity.props.nameActions, undefined);
  const markup = renderToStaticMarkup(tree);
  assert.match(markup, /Редактировать профиль/); assert.match(markup, /Действия с профилем/);
  assert.doesNotMatch(markup, /Выйти из аккаунта|Закрыть карточку/);
  assert.doesNotMatch(markup, /Друзья и заявки|Открыть профиль|Сменить статус|Стили|Изменить/);
  find(tree, node => node.props?.className === 'pc-mini-edit').props.onClick();
  assert.deepEqual(navigation, ['/profile?tab=identity']);
  assert.equal(closed.length, 1);
});

test('the owner more menu keeps sign out available without moderation actions against the owner', () => {
  const module = { exports: {} };
  const source = fs.readFileSync(path.resolve(__dirname, '../../client/src/components/profile/MiniProfileMoreMenu.jsx'), 'utf8');
  vm.runInNewContext(transformSync(source, { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code, {
    module, exports: module.exports, document: { body: {} },
    require: name => {
      if (name === 'react') return { ...React, useState: initial => [initial, () => {}], useEffect() {}, useLayoutEffect() {}, useRef: initial => ({ current: initial }), useCallback: callback => callback };
      if (name === 'react-dom') return { createPortal: children => children };
      if (name === 'framer-motion') return { motion: { div: ({ children, role }) => React.createElement('div', { role }, children) }, AnimatePresence: React.Fragment };
      if (name === './ProfilePrimitives') return { ProfileIcon: () => null };
      if (name.endsWith('.css')) return {};
      return require(name);
    },
  });
  const props = { targetUserId: 'owner', profile: {}, position: { x: 0, y: 0 }, onOpenFullProfile() {} };
  const owner = renderToStaticMarkup(module.exports.default({ ...props, onSignOut: async () => true }));
  assert.match(owner, /role="menu"/);
  assert.match(owner, /Полный профиль/); assert.match(owner, /Выйти из аккаунта/);
  assert.doesNotMatch(owner, /Заблокировать|Игнорировать|Пожаловаться/);
  const visitor = renderToStaticMarkup(module.exports.default(props));
  assert.match(visitor, /Заблокировать|Игнорировать|Пожаловаться/);
  assert.doesNotMatch(visitor, /Выйти из аккаунта/);
});
