const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const { transformSync } = require('esbuild');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const client = path.resolve(__dirname, '../../client/src/components/profile');

test('tag selection preserves legacy ratings, multiple company choices and unrelated fields', async () => {
  const { toggleGameTag, gameTagEntries } = await import(pathToFileURL(path.join(client, 'boardModel.js')));
  const before = { experience: 'experienced', rating: 'love', search: ['looking_group', 'can_teach'], note: 'keep' };
  const next = toggleGameTag(before, 'rating', 'cant_stop');
  assert.deepEqual(next.rating, ['love', 'cant_stop']);
  assert.deepEqual(next.search, before.search);
  assert.equal(next.note, 'keep');
  assert.equal(before.rating, 'love');
  assert.deepEqual(toggleGameTag(next, 'search', 'looking_group').search, ['can_teach']);
  assert.equal(toggleGameTag(next, 'experience', 'experienced').experience, null);
  assert.equal(toggleGameTag(next, 'experience', 'expert').experience, 'expert');
  assert.equal(toggleGameTag(next, 'unknown', 'love'), next);
  assert.equal(gameTagEntries(next).length, 5);
  assert.equal(gameTagEntries(next).every(tag => tag.symbol && tag.label && tag.group), true);
});

function load(file, dependencies = {}) {
  const module = { exports: {} };
  vm.runInNewContext(transformSync(fs.readFileSync(path.join(client, file), 'utf8'), { loader: file.endsWith('jsx') ? 'jsx' : 'js', format: 'cjs', jsx: 'automatic' }).code, {
    module, exports: module.exports, Date, Intl,
    require: name => dependencies[name] || (name === './AchievementBadge' ? load('AchievementBadge.jsx') : name === './profileNavigation' ? {transitionProfile:action=>action()} : name === './MiniProfileContent' ? {MiniActivity:()=>null} : name === './ProfileActivity' ? {__esModule:true,default:()=>React.createElement('section',null,'Активность')} : name === './ProfileWishlist' ? {__esModule:true,default:()=>React.createElement('div',null,'Вишлист предметов')} : name === './ProfileTooltip' ? { __esModule: true, default: ({ children }) => children } : name.endsWith('.css') ? {} : require(name)),
  });
  return module.exports;
}
const primitives = {
  ProfileIcon: () => React.createElement('span', { 'aria-hidden': true }),
  profileRequest: () => {}, observeProfile: () => {}, getProfileSnapshot: () => null, normalizeProfile: value => value,
  ProfileDialog: ({ children }) => React.createElement('section', { role: 'dialog' }, children),
  ProfileIdentity: ({ children, profile, variant, statusBubble }) => React.createElement('div', { 'data-identity': variant, 'data-status-bubble': statusBubble }, React.createElement('h2', null, profile.nickname), children),
};

const dragMocks = {
  ProfileBoardInteraction: ({ children }) => children,
  useProfileBoardInteraction: () => ({ lock: null, acquire: () => () => {} }),
  ProfileSortableList: ({ items, itemTag = 'div', className = '', itemClassName = '', children }) => React.createElement('div', { className }, items.map((item,index) => React.createElement(itemTag, { key: item.id || item.type, className: typeof itemClassName === 'function' ? itemClassName(item) : itemClassName }, children(item, index, null)))),
};
function achievementModule() { return load('ProfileAchievements.jsx', { './ProfilePrimitives': primitives, './ProfileDrag': dragMocks, '../../api/auth': { setFeaturedAchievements: async () => ({ success: true }) } }); }
function friendshipModule() { return load('ProfileFriendship.jsx', { './ProfilePrimitives': primitives, './friendshipModel': load('friendshipModel.js') }); }

function board() {
  return load('ProfileBoard.jsx', { './ProfilePrimitives': primitives, './boardModel': load('boardModel.js'), './ProfileDrag': dragMocks, './ProfileAchievements': achievementModule(), '../../data/games': { games: [] } });
}
function full(profile, viewerId = profile.id, initialTab) {
  let index = 0;
  const component = load('FullProfileModal.jsx', {
    react: { ...React, useEffect: () => {}, useState: initial => [index++ === 0 ? profile : index === 2 ? false : initial, () => {}] },
    'react-router-dom': { useNavigate: () => () => {} },
    '../../context/AuthContext': { useAuth: () => ({ user: { id: viewerId, nickname: profile.nickname } }) },
    '../social/SocialIntegration': { useSocial: () => ({}) },
    './ProfilePrimitives': primitives, './MiniProfileMoreMenu': { default: () => null },
    './ProfileBoard': board(), './boardModel': load('boardModel.js'), './ProfileFriendship': friendshipModule(), './ProfileAchievements': achievementModule(),
    './ProfileScrollArea': load('ProfileScrollArea.jsx', { react: { ...React, useLayoutEffect() {} } }),
  }).default;
  return renderToStaticMarkup(React.createElement(component, { isOpen: true, userId: profile.id, initialTab }));
}

test('saved board order, hidden widgets and settings survive normalization', async () => {
  const { profileWidgets } = await import(pathToFileURL(path.join(client, 'boardModel.js')));
  const result = profileWidgets([{ type: 'favorite_games', isVisible: false, sortOrder: 1, settings: { compact: true } }, { type: 'current_games', isVisible: true, sortOrder: 0 }, { type: 'not-real', isVisible: true }]);
  assert.equal(result.length, 6);
  assert.equal(result[0].type, 'current_games');
  assert.equal(result[1].isVisible, false);
  assert.deepEqual(result[1].settings, { compact: true });
  assert.equal(result.slice(2).some(widget => widget.isVisible), false);
});

test('empty board renders actual empty states without fabricated games', () => {
  const markup = renderToStaticMarkup(React.createElement(board().default, { profile: { widgets: [], favoriteGames: [], currentGames: [] }, isSelf: true }));
  assert.match(markup, /Текущие игры/); assert.match(markup, /Мои любимые игры/); assert.match(markup, /Любимая игра/);
  assert.match(markup, /Выберите игры/);
  assert.doesNotMatch(markup, /<img|Phantom|Alias|DEMO/);
});

test('hidden widgets stay hidden from viewers and wishlist uses its saved list', () => {
  const profile = { widgets: [{ type: 'favorite_games', isVisible: false }, { type: 'wishlist', isVisible: true }], favoriteGames: [{ id: 'hidden', name: 'Скрытая игра' }], wishlistGames: [{ id: 'actual', name: 'Игра из вишлиста', coverUrl: '/actual.jpg' }] };
  const markup = renderToStaticMarkup(React.createElement(board().default, { profile, isSelf: false }));
  assert.doesNotMatch(markup, /Скрытая игра|Добавить виджет|Убрать/);
  assert.match(markup, /Вишлист предметов/);
  assert.doesNotMatch(markup, /Игра из вишлиста/);
});

test('full profile keeps its identity aside and the three reference tabs', () => {
  const markup = full({ id: 'owner', nickname: 'Игрок', biography: 'Биография игрока', widgets: [], achievements: { total: 2 }, memberSince: '2026-01-01' });
  assert.match(markup, /<aside[^>]*aria-label="Об игроке"/);
  assert.match(markup, /data-identity="sidebar" data-status-bubble="true"/);
  assert.match(markup, />Доска<.*>Активность<.*>Вишлист</);
  assert.match(markup, /Биография игрока/); assert.match(markup, /В числе участников с/);
  assert.doesNotMatch(markup, /Заметка \(видна только вам\)/);
});

test('private notes belong to another player view and wishlist selects the actual wishlist widget', () => {
  const profile = { id: 'owner', nickname: 'Игрок', widgets: [], achievements: {}, wishlistGames: [{ id: 'wanted', name: 'Нужная игра' }], favoriteGames: [{ id: 'other', name: 'Другая коллекция' }] };
  const markup = full(profile, 'viewer', 'wishlist');
  assert.match(markup, /видна только вам/);
  assert.match(markup, /Вишлист предметов/);
  assert.doesNotMatch(markup, /Нужная игра/);
  assert.doesNotMatch(markup, /Другая коллекция/);
  assert.match(markup, /aria-pressed="true">Вишлист/);
});

test('replacing the featured game discards the previous game comment draft', () => {
  const state = [], dependencies = []; let index = 0; const effects = [];
  const hooks = {
    ...React,
    useState: initial => {
      const slot = index++;
      if (!(slot in state)) state[slot] = initial;
      return [state[slot], value => { state[slot] = typeof value === 'function' ? value(state[slot]) : value; }];
    },
    useEffect: (effect, next) => {
      const slot = index++;
      if (!dependencies[slot] || next.some((value, i) => value !== dependencies[slot][i])) effects.push(effect);
      dependencies[slot] = next;
    },
  };
  const { ProfileGameWidget } = load('ProfileBoard.jsx', { react: hooks, './ProfilePrimitives': primitives, './boardModel': load('boardModel.js'), './ProfileDrag': dragMocks, './ProfileAchievements': achievementModule(), '../../data/games': { games: [] } });
  const definition = { title: 'Любимая игра', key: 'favoriteGame', list: 'featured', limit: 1 };
  function render(game) {
    const props = { definition, profile: { favoriteGame: game }, isSelf: true };
    index = 0; ProfileGameWidget(props); effects.splice(0).forEach(effect => effect());
    index = 0; return ProfileGameWidget(props);
  }
  function textarea(node) {
    if (!node || typeof node !== 'object') return null;
    if (node.type === 'textarea') return node;
    if (node.type === dragMocks.ProfileSortableList) return textarea(node.type(node.props));
    return React.Children.toArray(node.props?.children).map(textarea).find(Boolean);
  }
  const gameA = { id: 'a', name: 'A', comment: 'Комментарий к A' };
  const fieldA = textarea(render(gameA)); assert.equal(fieldA.props.value, 'Комментарий к A');
  fieldA.props.onChange({ target: { value: 'Несохранённое о A' } });
  render(null);
  const fieldB = textarea(render({ id: 'b', name: 'B', comment: '' }));
  assert.equal(fieldB.props.value, '');
});

test('removing a chip during tag editing updates the same draft that Save submits', async () => {
  const state = [true, 'experience', { experience: 'experienced', rating: ['love'], search: ['can_teach'] }];
  let index = 0;
  const writes = [];
  const hooks = { ...React, useState: initial => {
    const slot = index++;
    if (!(slot in state)) state[slot] = initial;
    return [state[slot], update => { state[slot] = typeof update === 'function' ? update(state[slot]) : update; }];
  } };
  const { GameTags } = load('ProfileBoard.jsx', { react: hooks, './ProfilePrimitives': primitives, './boardModel': load('boardModel.js'), './ProfileDrag': dragMocks, './ProfileAchievements': achievementModule(), '../../data/games': { games: [] } });
  const render = () => { index = 0; return GameTags({ game: { name: 'Alias', gameTags: { experience: 'experienced' } }, busy: false, onSave: async tags => { writes.push(tags); return true; } }); };
  function find(node, predicate) {
    if (!node || typeof node !== 'object') return null;
    if (predicate(node)) return node;
    return React.Children.toArray(node.props?.children).map(child => find(child, predicate)).find(Boolean);
  }
  const tree = render();
  assert.ok(find(tree, node => node.props?.['aria-label'] === 'Убрать тег «Люблю эту игру»'));
  find(tree, node => node.props?.['aria-label'] === 'Убрать тег «Есть опыт»').props.onClick();
  assert.equal(writes.length, 0);
  assert.equal(state[2].experience, null);
  const updated = render();
  assert.equal(find(updated, node => node.props?.['aria-label'] === 'Убрать тег «Есть опыт»'), undefined);
  await find(updated, node => node.type === 'form').props.onSubmit({ preventDefault() {} });
  assert.equal(writes.length, 1);
  assert.equal(writes[0].experience, null);
  assert.deepEqual([...writes[0].rating], ['love']);
  assert.deepEqual([...writes[0].search], ['can_teach']);
});
