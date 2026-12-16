const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { transformSync } = require('esbuild');

function load(file, dependencies, globals = {}) {
  const module = { exports: {} };
  vm.runInNewContext(transformSync(fs.readFileSync(path.resolve(__dirname, '../../client/src/components', file), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic', define: { 'import.meta.env': '{}' } }).code, {
    module, exports: module.exports,
    require: name => dependencies[name] || (name === './useSocialOutsideDismiss' ? {__esModule:true,default:()=>{}} : /socketReadCache(?:\.js)?$/.test(name) ? load('social/socketReadCache.js', {}) : name.endsWith('.css') ? {} : require(name)), ...globals,
  });
  return module.exports;
}
function hooks() {
  const state = [], refs = [], effects = [], layouts = [], layoutDeps = []; let cursor, refCursor, layoutCursor;
  return {
    effects, layouts,
    react: { ...React, useEffect: effect => effects.push(effect), useLayoutEffect(effect, deps) { const slot = layoutCursor++; if (!layoutDeps[slot] || !deps || deps.some((value, index) => value !== layoutDeps[slot][index])) layouts.push(effect); layoutDeps[slot] = deps; }, useCallback: callback => callback, useMemo: factory => factory(), useId: () => 'qa-social-menu',
      useState: initial => { const slot = cursor++; if (!(slot in state)) state[slot] = typeof initial === 'function' ? initial() : initial; return [state[slot], value => { state[slot] = typeof value === 'function' ? value(state[slot]) : value; }]; },
      useRef: initial => { const slot = refCursor++; return refs[slot] ||= { current: initial }; },
    },
    render: component => { cursor = 0; refCursor = 0; layoutCursor = 0; return component(); },
  };
}
function find(node, predicate) {
  if (!node || typeof node !== 'object') return null;
  if (predicate(node)) return node;
  return React.Children.toArray(node.props?.children).map(child => find(child, predicate)).find(Boolean) || null;
}
function text(node) { return typeof node === 'string' ? node : React.Children.toArray(node?.props?.children).map(text).join(''); }
const byText = (tree, label) => find(tree, node => node.type === 'button' && text(node) === label);
const tick = () => new Promise(resolve => setImmediate(resolve));
const primitives = { SocialAvatar: () => null, SocialEmpty: () => null, SocialIcon: () => null, SocialIconButton: () => null, SocialSkeleton: () => null };

test('message receipts use accessible single/double checks while deleted messages hide quotes and attribution', () => {
  const { default: ChatMessage, MessageReceipt } = load('friends/ChatMessage.jsx', { './GameInviteCard': { __esModule: true, default: () => null } });
  for (const read of [false, true]) {
    const markup = renderToStaticMarkup(React.createElement(MessageReceipt, { read }));
    assert.equal((markup.match(/<path /g) || []).length, read ? 2 : 1);
    assert.match(markup, new RegExp(`aria-label="${read ? 'Прочитано' : 'Отправлено'}"`));
    assert.doesNotMatch(markup, />Прочитано<|>Отправлено</);
  }
  const markup = renderToStaticMarkup(React.createElement(ChatMessage, { isOwn: true, showStatus: true, message: {
    content: 'Не показывать', createdAt: '2026-11-08T09:00:00Z', deletedAt: '2026-11-08T10:00:00Z', forwardedFrom: 'Не раскрывать', replyTo: { nickname: 'Автор', content: 'Цитата' },
  } }));
  assert.match(markup, /Сообщение удалено/);
  assert.doesNotMatch(markup, /Не показывать|Не раскрывать|Цитата|chat-message__receipt/);
  const edited = renderToStaticMarkup(React.createElement(ChatMessage, { message: { content: 'Правка', createdAt: '2026-11-08T09:00:00Z', editedAt: '2026-11-08T10:00:00Z' } }));
  assert.match(edited, />изменено</); assert.doesNotMatch(edited, />изм\.</);
});

test('button and context-menu gestures share an overlay outside history and never write its scroll position', async () => {
  const harness = hooks(), Menu = () => null, handlers = new Map();
  const message = { id: 'own', senderId: 'me', content: 'Сообщение', createdAt: '2026-11-08T09:00:00Z' };
  const noop = () => null;
  const { default: Chat } = load('social/SocialChat.jsx', {
    react: harness.react, 'react-router-dom': { useLocation: () => ({ pathname: '/games', search: '' }) }, '../friends/ChatMessage': { __esModule: true, default: noop },
    './SocialForwardPicker': { __esModule: true, default: noop }, './SocialGroupMembers': { __esModule: true, default: noop }, './SocialMessageMenu': { __esModule: true, default: Menu }, './SocialPrimitives': primitives,
    './socialModel': { activeSocialGame: noop, readSocialStorage: () => '', writeSocialStorage() {}, presenceText: () => 'В сети', mergeMessages: (previous, next) => next, socialRequest: async () => ({ messages: [message], conversationId: 'chat' }) },
  }, { document: { addEventListener() {}, removeEventListener() {}, hidden: false }, ResizeObserver: class { observe() {} disconnect() {} }, CSS: { escape: value => value } });
  const socket = { connected: true, on: (event, handler) => handlers.set(event, handler), off() {} };
  const render = () => harness.render(() => Chat({ socket, currentUserId: 'me', partner: { id: 'friend', nickname: 'Друг' } }));
  let tree = render();
  const history = find(tree, node => node.props?.['aria-label'] === 'История сообщений');
  let scrollTop = 100, writes = 0;
  const scrollElement = { scrollHeight: 500, clientHeight: 300, clientWidth: 380, querySelector: () => null, querySelectorAll: () => [], get scrollTop() { return scrollTop; }, set scrollTop(value) { writes++; scrollTop = value; } };
  history.ref.current = scrollElement;
  harness.effects.splice(0).forEach(effect => effect()); await tick();
  tree = render(); harness.layouts.splice(0).forEach(effect => effect());
  const before = { scrollTop, writes };
  const opener = { isConnected: true, focus() {}, getBoundingClientRect: () => ({ top: 590, right: 1220, bottom: 620 }) };
  find(tree, node => node.props?.className === 'social-message-actions-toggle').props.onClick({ type: 'click', currentTarget: opener, preventDefault() {} });
  tree = render(); harness.layouts.splice(0).forEach(effect => effect());
  let menu = find(tree, node => node.type === Menu);
  const previousMenu = menu;
  assert.ok(menu); assert.equal(menu.props.anchor.align, 'end');
  assert.equal(find(find(tree, node => node.props?.['aria-label'] === 'История сообщений'), node => node.type === Menu), null);
  assert.deepEqual({ scrollTop, writes }, before);
  const row = find(tree, node => node.props?.['data-message-id'] === 'own');
  row.props.onContextMenu({ type: 'contextmenu', clientX: 1100, clientY: 590, currentTarget: { querySelector: () => opener, getBoundingClientRect: opener.getBoundingClientRect }, preventDefault() {} });
  tree = render(); harness.layouts.splice(0).forEach(effect => effect());
  menu = find(tree, node => node.type === Menu);
  assert.equal(menu.props.anchor.x, 1100); assert.equal(menu.props.anchor.y, 590);
  assert.deepEqual({ scrollTop, writes }, before);
  previousMenu.props.onClose(true);
  assert.ok(find(render(), node => node.type === Menu), 'a late action from the previous opening cannot dismiss or focus over the current menu');
});

test('the portalled menu retains focus without scrolling and dismisses only its own layer', () => {
  const harness = hooks(), listeners = new Map(), focused = [], closed = [], body = {};
  const first = { focus: options => focused.push({ target: 'first', options }) }, second = { focus: options => focused.push({ target: 'second', options }) };
  const document = { body, activeElement: first, addEventListener: (event, handler) => listeners.set(event, handler), removeEventListener() {} };
  const window = { innerWidth: 390, innerHeight: 844, addEventListener: (event, handler) => listeners.set(event, handler), removeEventListener() {} };
  let portalTarget;
  const { default: Menu } = load('social/SocialContextMenu.jsx', {
    react: harness.react, 'react-dom': { createPortal: (node, target) => { portalTarget = target; return node; } },
    './messageMenuPosition': { messageMenuPosition: () => ({ left: 100, top: 200, maxHeight: 828 }) },
  }, { document, window, ResizeObserver: class { observe() {} disconnect() {} } });
  const anchor = { x: 100, y: 200 }, opener = { contains: target => target.isOpener };
  const render = () => harness.render(() => Menu({ id: 'menu', label: 'Действия', anchor, opener, onClose: restore => closed.push(restore) }));
  let tree = render();
  tree.ref.current = { contains: target => target.inMenu, getBoundingClientRect: () => ({ width: 216, height: 220 }), querySelector: selector => selector.includes('cancel') ? null : first, querySelectorAll: () => [first, second] };
  harness.layouts.splice(0).forEach(effect => effect());
  harness.effects.splice(0).forEach(effect => effect());
  tree = render(); harness.layouts.splice(0).forEach(effect => effect());
  assert.equal(portalTarget, body); assert.equal(focused[0].options.preventScroll, true);
  tree.props.onKeyDown({ key: 'ArrowDown', preventDefault() {}, stopPropagation() {} });
  assert.equal(focused.at(-1).target, 'second'); assert.equal(focused.at(-1).options.preventScroll, true);
  listeners.get('pointerdown')({ target: { inMenu: true } }); listeners.get('scroll')({ target: { inMenu: true } });
  tree.props.onBlur({ relatedTarget: { isOpener: true }, currentTarget: { contains: () => false } });
  assert.equal(closed.length, 0);
  tree.props.onKeyDown({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
  assert.equal(closed.at(-1), true);
  listeners.get('pointerdown')({ target: {} });
  assert.equal(closed.at(-1), undefined, 'an outside click must keep the clicked target in control of focus');
});

test('message deletion keeps its confirmation and action permissions inside the shared overlay', () => {
  const harness = hooks(), Frame = () => null, removed = [];
  const { default: Menu } = load('social/SocialMessageMenu.jsx', { react: harness.react, './SocialContextMenu': { __esModule: true, default: Frame }, './SocialPrimitives': primitives });
  const render = () => harness.render(() => Menu({ message: { id: 'message' }, canEdit: false, canDelete: true, onDelete: message => removed.push(message.id) }));
  let tree = render(); assert.equal(tree.type, Frame); assert.equal(byText(tree, 'Редактировать'), null);
  byText(tree, 'Удалить').props.onClick(); tree = render();
  assert.equal(tree.props.label, 'Подтверждение удаления сообщения'); assert.equal(removed.length, 0);
  byText(tree, 'Удалить').props.onClick(); assert.equal(removed[0], 'message');
});

function friendMenuFixture(options = {}) {
  const harness = hooks(), calls = [], Frame = () => null;
  const model = load('social/socialModel.js', {}, { URLSearchParams });
  const { default: Menu } = load('social/SocialFriendMenu.jsx', { react: harness.react, './SocialContextMenu': { __esModule: true, default: Frame }, './SocialPrimitives': primitives, './socialModel': model });
  const contact = { id: 'friend', nickname: 'Друг', isFriend: true, onlineStatus: 'idle', currentGameType: 'alias', currentRoomCode: 'ABCDEF', ...options.contact };
  const render = () => harness.render(() => Menu({ contact, isConnected: true, ...options, contact,
    onMessage: user => calls.push(['message', user.id]), onInvite: user => calls.push(['invite', user.id]), onFavorite: user => calls.push(['favorite', user.id]),
    onProfile: user => calls.push(['profile', user.id]), onJoin: user => calls.push(['join', user.id]), onRemove: user => calls.push(['remove', user.id]),
  }));
  return { render, calls, Frame };
}
const actionStarting = (tree, label) => find(tree, node => node.type === 'button' && text(node).startsWith(label));

test('friend interactions expose message, game, favorites, profile and supported join actions', () => {
  const api = friendMenuFixture({ game: { type: 'alias', name: 'Alias', code: 'VNFDXS' } });
  const tree = api.render(); assert.equal(tree.type, api.Frame);
  for (const label of ['Написать сообщение', 'Пригласить в игру', 'В избранное', 'Профиль', 'Присоединиться']) {
    const action = actionStarting(tree, label); assert.ok(action, label); assert.ok(!action.props.disabled); action.props.onClick();
  }
  assert.equal(JSON.stringify(api.calls), JSON.stringify([['message', 'friend'], ['invite', 'friend'], ['favorite', 'friend'], ['profile', 'friend'], ['join', 'friend']]));
  assert.ok(byText(friendMenuFixture({ isFavorite: true }).render(), 'Убрать из избранного'));
});

test('invitations explain missing room or connection and private game presence cannot be joined', () => {
  const missing = actionStarting(friendMenuFixture().render(), 'Пригласить в игру');
  assert.equal(missing.props.disabled, true); assert.match(text(missing), /Сначала откройте комнату/);
  const offline = friendMenuFixture({ isConnected: false, game: { name: 'Alias', code: 'VNFDXS' } });
  assert.match(text(actionStarting(offline.render(), 'Пригласить в игру')), /Нет соединения/);
  for (const onlineStatus of ['offline', 'invisible']) assert.equal(byText(friendMenuFixture({ contact: { onlineStatus } }).render(), 'Присоединиться'), null);
  assert.equal(actionStarting(friendMenuFixture({ contact: { isBlocked: true }, game: { name: 'Alias', code: 'VNFDXS' } }).render(), 'Пригласить в игру').props.disabled, true);
});

test('removing a friend requires confirmation and supports cancellation without a mutation', () => {
  const api = friendMenuFixture(); byText(api.render(), 'Удалить из друзей').props.onClick();
  assert.equal(api.calls.length, 0); assert.match(api.render().props.label, /Удалить Друг/);
  byText(api.render(), 'Отмена').props.onClick(); assert.ok(byText(api.render(), 'Удалить из друзей'));
  byText(api.render(), 'Удалить из друзей').props.onClick(); byText(api.render(), 'Удалить').props.onClick();
  assert.equal(JSON.stringify(api.calls), JSON.stringify([['remove', 'friend']]));
});

function panelFixture(options = {}) {
  const harness = hooks(), calls = [], focused = [], FriendMenu = () => null, Profile = () => null, Chat = () => null;
  const model = load('social/socialModel.js', {}, { URLSearchParams });
  const contacts = [{ id: 'one', nickname: 'Аня', isFriend: true, onlineStatus: 'online' }, { id: 'two', nickname: 'Борис', isFriend: true, onlineStatus: 'online' }];
  const directory = { contacts, incoming: [], outgoing: [], clanInvites: [], loading: false, refresh: async () => {} };
  const { default: Panel } = load('social/SocialPanel.jsx', {
    react: harness.react, 'react-dom': { createPortal: node => node }, 'react-router-dom': { useLocation: () => ({ pathname: '/', search: '' }), useNavigate: () => () => {} },
    '../profile/MiniProfile': { __esModule: true, default: Profile }, './SocialChat': { __esModule: true, default: Chat }, './SocialAddFriend': { __esModule: true, default: () => null },
    './SocialFriendMenu': { __esModule: true, default: FriendMenu }, './useSocialDirectory': { __esModule: true, default: () => directory }, './SocialPrimitives': primitives,
    './socialModel': { ...model, readSocialStorage: (key, fallback) => key.includes('social-favorites') ? options.favorites || [] : fallback,
      socialRequest: async (socket, event, payload) => { calls.push({ event, payload }); return options.respond ? options.respond() : { success: true }; } },
  }, { document: { body: {} } });
  const render = () => harness.render(() => Panel({ user: { id: 'me', nickname: 'Я', onlineStatus: 'online', ...options.user }, socket: {}, isOpen: true, isConnected: true, unreadCount: 0, pendingCount: 0, onlineCount: 2 }));
  const opener = { isConnected: true, contains: () => false, focus: value => focused.push(value), getBoundingClientRect: () => ({ top: 500, right: 1200, bottom: 530 }) };
  const open = (nickname = 'Аня') => {
    find(render(), node => node.props?.label === `Действия: ${nickname}`).props.onClick({ type: 'click', currentTarget: opener, preventDefault() {} });
    return find(render(), node => node.type === FriendMenu);
  };
  return { render, open, contacts, calls, focused, opener, FriendMenu, Profile, Chat };
}

test('friend row and favorite gestures share one floating menu without changing the list; profile uses a stable row opener', () => {
  const api = panelFixture();
  const before = text(find(api.render(), node => node.props?.className === 'social-directory__scroll'));
  let menu = api.open(); assert.equal(menu.props.anchor.align, 'end');
  let tree = api.render();
  assert.equal(text(find(tree, node => node.props?.className === 'social-directory__scroll')), before);
  assert.equal(find(find(tree, node => node.props?.className === 'social-directory__scroll'), node => node.type === api.FriendMenu), null);
  const row = find(tree, node => node.props?.className?.startsWith('social-contact ') && find(node, child => child.props?.label === 'Действия: Аня'));
  row.props.onContextMenu({ type: 'contextmenu', clientX: 1100, clientY: 510, currentTarget: { querySelector: () => api.opener, getBoundingClientRect: api.opener.getBoundingClientRect }, preventDefault() {} });
  menu = find(api.render(), node => node.type === api.FriendMenu);
  assert.equal(menu.props.anchor.x, 1100); assert.equal(menu.props.anchor.y, 510);
  menu.props.onFavorite(api.contacts[0]);
  tree = api.render(); const favorites = find(tree, node => node.props?.className === 'social-favorites__people');
  assert.ok(favorites); assert.equal(api.focused.at(-1).preventScroll, true);
  find(favorites, node => node.type === 'button').props.onContextMenu({ type: 'contextmenu', clientX: 1050, clientY: 400, currentTarget: { querySelector: () => null, getBoundingClientRect: api.opener.getBoundingClientRect }, preventDefault() {} });
  menu = find(api.render(), node => node.type === api.FriendMenu); assert.equal(menu.props.isFavorite, true);
  menu.props.onClose(); menu = api.open(); menu.props.onProfile(api.contacts[0]);
  tree = api.render(); assert.equal(find(tree, node => node.type === api.Profile).props.opener, api.opener);
  assert.equal(find(tree, node => node.type === api.FriendMenu), null);
  api.open().props.onMessage(api.contacts[0]);
  assert.equal(find(api.render(), node => node.type === api.Chat).props.partner.id, 'one');
});

test('friend invitations use actual game presence from another tab and a late acknowledgement preserves the next menu', async () => {
  let acknowledge;
  const api = panelFixture({ user: { currentGameType: 'alias', currentRoomCode: 'VNFDXS' }, respond: () => new Promise(resolve => { acknowledge = resolve; }) });
  const first = api.open(); assert.equal(first.props.game.code, 'VNFDXS');
  const sending = first.props.onInvite(api.contacts[0]);
  assert.equal(api.calls[0].event, 'messages:game:invite');
  assert.equal(api.calls[0].payload.odlerId, 'one'); assert.equal(api.calls[0].payload.gameType, 'alias'); assert.equal(api.calls[0].payload.roomCode, 'VNFDXS');
  api.open('Борис'); acknowledge({ success: true }); await sending;
  assert.equal(find(api.render(), node => node.type === api.FriendMenu).props.contact.id, 'two');
  assert.equal(api.focused.length, 0);
});

test('closed-messenger counters combine group and friend requests and exclude our own forwarded messages', () => {
  const harness = hooks(), handlers = new Map(); let friends = 1, invites = 2;
  const socket = { connected: true, on: (event, handler) => handlers.set(event, handler), disconnect() {},
    emit(event, payload, ack) {
      const response = event === 'friends:requests:pending' ? { success: true, requests: Array(friends).fill({}) }
        : event === 'clan:invite:list' ? { ok: true, invites: Array(invites).fill({}) }
        : event === 'friends:list' ? { success: true, friends: [] }
        : event === 'messages:unread:count' ? { success: true, count: 0 } : { ok: true };
      ack?.(response);
    },
  };
  const { SocialProvider } = load('social/SocialIntegration.jsx', {
    react: harness.react, 'socket.io-client': { io: () => socket }, '../../context/AuthContext': { useAuth: () => ({ user: { id: 'me' }, isAuthenticated: true }) },
    '../../context/NotificationContext': { NotificationProvider: () => null }, './SocialPanel': { __esModule: true, default: () => null }, './SocialPrimitives': primitives,
  }, { window: { location: { origin: 'https://partychaos.test' } }, document: { hidden: false } });
  const render = () => harness.render(() => SocialProvider({}));
  render(); harness.effects.splice(0).forEach(effect => effect());
  handlers.get('connect')();
  assert.equal(render().props.value.pendingRequestsCount, 3);
  friends = 0; handlers.get('friends:request:accepted')();
  assert.equal(render().props.value.pendingRequestsCount, 2);
  invites = 3; handlers.get('clan:invite:received')();
  assert.equal(render().props.value.pendingRequestsCount, 3);
  handlers.get('messages:received')({ senderId: 'me', message: { senderId: 'me' } });
  assert.equal(render().props.value.unreadMessagesCount, 0);
  handlers.get('messages:received')({ senderId: 'friend', message: { senderId: 'friend' } });
  assert.equal(render().props.value.unreadMessagesCount, 1);
});

async function membersFixture(role = 'leader', inviteAction = async () => ({ ok: true })) {
  const harness = hooks(), handlers = new Map(), calls = [];
  const socket = { on: (event, handler) => handlers.set(event, handler), off() {} };
  const info = { total: 2, viewerRole: role, canInvite: role === 'leader', pendingInviteeIds: ['pending'], members: [
    { role: 'leader', user: { id: 'me', nickname: 'Я', onlineStatus: 'in_game', currentGameType: 'alias' } },
    { role: 'member', user: { id: 'member', nickname: 'Участник', onlineStatus: 'online' } },
  ] };
  const { default: Members } = load('social/SocialGroupMembers.jsx', {
    react: harness.react, './SocialPrimitives': primitives,
    './socialModel': { socialUser: user => user, presenceText: user => user.currentGameType ? 'В игре: Alias' : 'В сети', socialRequest: async (target, event, payload) => { calls.push({ event, payload }); return event === 'chat:group:info' ? info : inviteAction(); } },
  });
  const contacts = [{ id: 'member', nickname: 'Участник', isFriend: true }, { id: 'pending', nickname: 'Заявка', isFriend: true }, { id: 'new', nickname: 'Новый друг', isFriend: true }, { id: 'former', nickname: 'Бывший друг' }];
  const render = () => harness.render(() => Members({ clanId: 'group', socket, contacts, currentUserId: 'me', onBack() {}, onOpenProfile() {} }));
  render(); harness.effects.splice(0).forEach(effect => effect()); await tick();
  return { render, calls, handlers };
}

test('group members show real roles/presence and only eligible friends can receive invitations', async () => {
  const api = await membersFixture();
  assert.ok(find(api.render(), node => node.props?.['aria-label'] === 'Профиль участника Участник'));
  assert.match(text(api.render()), /Владелец|Участники/);
  assert.match(text(api.render()), /В игре: Alias/);
  byText(api.render(), 'Пригласить').props.onClick();
  assert.equal(byText(api.render(), 'Отправлено').props.disabled, true);
  assert.doesNotMatch(text(api.render()), /Бывший друг|Участник/);
  await byText(api.render(), 'Пригласить').props.onClick();
  assert.equal(api.calls.at(-1).event, 'clan:invite:send');
  assert.equal(api.calls.at(-1).payload.targetUserId, 'new');
  assert.equal(byText(api.render(), 'Пригласить'), null, 'successful invite cannot be sent a second time');
  const member = await membersFixture('member');
  assert.equal(byText(member.render(), 'Пригласить'), null);
});

test('failed group invitations keep the friend available and show a retryable error', async () => {
  const api = await membersFixture('leader', async () => { throw new Error('Нет соединения'); });
  byText(api.render(), 'Пригласить').props.onClick();
  await byText(api.render(), 'Пригласить').props.onClick();
  assert.match(text(api.render()), /Нет соединения/);
  assert.equal(byText(api.render(), 'Пригласить').props.disabled, false);
});
