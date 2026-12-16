const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { transformSync } = require('esbuild');
const profileDir = path.resolve(__dirname, '../../client/src/components/profile');

function load(file, dependencies = {}) {
  const module = { exports: {} };
  const source = fs.readFileSync(path.resolve(profileDir, file), 'utf8');
  vm.runInNewContext(transformSync(source, { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code, {
    module, exports: module.exports, Intl, Date,
    require: name => dependencies[name] || (name.endsWith('.css') ? {} :
      name === './AchievementBadge' || name === '../profile/AchievementBadge' ? load('AchievementBadge.jsx') :
      name === './ProfilePrimitives' ? { ProfileIcon: ({ name }) => React.createElement('svg', { 'data-icon': name }) } :
      name === './ProfileTooltip' ? { __esModule: true, default: ({ children }) => children } :
      name === './ProfileDrag' ? { useProfileBoardInteraction: () => ({ lock: null, acquire: () => () => {} }) } :
      name === '../../api/auth' ? {} : require(name)),
  });
  return module.exports;
}

const tiers = ['common', 'rare', 'epic', 'heroic', 'legendary'].map((rarity, i) => ({
  level: i + 1, rarity, target: [1, 10, 25, 50, 100][i], xpReward: [10, 25, 50, 100, 200][i], description: `Сыграть ${[1, 10, 25, 50, 100][i]} игр`,
}));
const line = { id: 'a', slug: 'alias-player', name: 'Свои люди', category: 'game_alias', gameType: 'alias', icon: '/illustrations/achievements/alias-player.webp', isProgressive: true, tiers, rarity: 'common', level: 0, locked: true, description: tiers[0].description };

test('personal catalogue merge preserves tier metadata and progress for locked and owned rows', () => {
  const { mergeAchievementLibrary } = load('ProfileAchievements.jsx');
  const mine = [{ ...line, level: 2, locked: false, progress: { current: 15, target: 25 }, nextTierXp: 50 }];
  const result = mergeAchievementLibrary([line, { ...line, id: 'b', slug: 'alias-win' }], [], mine);
  assert.equal(result[0].level, 2);
  assert.equal(result[0].nextTierXp, 50);
  assert.equal(result[0].progress.current, 15);
  assert.equal(result[0].tiers.length, 5);
  assert.equal(result[1].locked, true);
  assert.equal(result[1].level, 0);
  const locked = mergeAchievementLibrary([line], mine, []);
  assert.equal(locked[0].locked, true, 'empty personal result must not inherit another account’s earned rows');
});

test('five achievement rarities keep distinct frames, images and reduced-motion-safe static ornaments', () => {
  const { AchievementBadge } = load('AchievementBadge.jsx');
  const markup = tiers.map(tier => renderToStaticMarkup(React.createElement(AchievementBadge, { achievement: { ...line, level: tier.level, locked: false } })));
  const outlines = markup.map(html => html.match(/class="pc-achievement-frame__base" d="([^"]+)"/)[1]);
  assert.equal(new Set(outlines).size, 5);
  assert.ok(markup.every(html => html.includes('<img') && html.includes('alias-player.webp')));
  assert.match(markup[3], /pc-achievement-frame__ribbon/);
  assert.match(markup[4], /pc-achievement-frame__crown/);
  assert.doesNotMatch(markup[0], /pc-achievement-frame__crown/);
  const css = fs.readFileSync(path.join(profileDir, 'AchievementBadge.css'), 'utf8');
  assert.match(css, /prefers-reduced-motion/);
});

test('collection shows actual next tier progress and all five XP rewards', () => {
  const Collection = load('ProfileAchievements.jsx').default;
  const earned = { ...line, level: 2, locked: false, nextTierXp: 50, nextDescription: tiers[2].description, progress: { current: 15, target: 25, previousTarget: 10, isMaxed: false } };
  const html = renderToStaticMarkup(React.createElement(Collection, { profile: { id: 'other', achievements: { all: [earned] } } }));
  assert.match(html, /aria-valuemin="10"/);
  assert.match(html, /aria-valuemax="25"/);
  assert.match(html, /aria-valuenow="15"/);
  assert.match(html, /width:33\.333/);
  assert.match(html, /До ступени 3/);
  assert.match(html, /Осталось 10/);
  for (const xp of [10, 25, 50, 100, 200]) assert.ok(html.includes(`+${xp} XP`));
});

test('public collection does not invent zero progress when current stats are absent', () => {
  const Collection = load('ProfileAchievements.jsx').default;
  const html = renderToStaticMarkup(React.createElement(Collection, { profile: { id: 'other', achievements: { all: [{ ...line, level: 1, locked: false }] } } }));
  assert.match(html, /Прогресс виден владельцу/);
  assert.doesNotMatch(html, /role="progressbar"/);
});

test('same mounted collection never carries owner achievement state into another profile or compact mode', () => {
  const state = []; let cursor = 0;
  const hooks = { ...React, useEffect() {}, useState(initial) {
    const slot = cursor++;
    if (!(slot in state)) state[slot] = initial;
    return [state[slot], value => { state[slot] = typeof value === 'function' ? value(state[slot]) : value; }];
  } };
  const Collection = load('ProfileAchievements.jsx', { react: hooks }).default;
  const ownerRow = { ...line, name: 'Личный трофей владельца', level: 2, locked: false };
  const otherRow = { ...line, slug: 'other-award', name: 'Трофей другого игрока', level: 1, locked: false };
  state[4] = [line];
  state[6] = { profileId: 'me', rows: [ownerRow] };
  cursor = 0;
  const own = renderToStaticMarkup(Collection({ profile: { id: 'me', achievements: { all: [] } }, isSelf: true }));
  assert.match(own, /Личный трофей владельца/);
  cursor = 0;
  const other = renderToStaticMarkup(Collection({ profile: { id: 'other', achievements: { all: [otherRow] } }, isSelf: false }));
  assert.match(other, /Трофей другого игрока/);
  assert.doesNotMatch(other, /Личный трофей владельца/);
  cursor = 0;
  const compact = renderToStaticMarkup(Collection({ profile: { id: 'me', achievements: { all: [otherRow], featured: [otherRow] } }, isSelf: true, compact: true }));
  assert.match(compact, /Трофей другого игрока/);
  assert.doesNotMatch(compact, /Личный трофей владельца/);
});

test('unlock toast renders the server reward and image instead of estimating XP from rarity', () => {
  const Toast = load('../auth/Achievements.jsx', {
    'framer-motion': { motion: { div: ({ className, children, role }) => React.createElement('div', { className, role }, children) }, useReducedMotion: () => true },
    '../ui/GlowingEffect': {},
  }).AchievementToast;
  const html = renderToStaticMarkup(React.createElement(Toast, { achievement: { ...line, rarity: 'legendary', level: 5, xpReward: 200 }, onClose() {} }));
  assert.match(html, /\+200 XP/);
  assert.match(html, /<img[^>]+alias-player.webp/);
  assert.match(html, /Закрыть уведомление о достижении/);
  assert.match(html, /role="status"/);
});

function collectionFixture(profile, initial = {}, dependencies = {}) {
  const state = []; let cursor = 0;
  for (const [key, value] of Object.entries(initial)) state[Number(key)] = value;
  const hooks = { ...React, useEffect() {}, useState(value) {
    const slot = cursor++;
    if (!(slot in state)) state[slot] = value;
    return [state[slot], next => { state[slot] = typeof next === 'function' ? next(state[slot]) : next; }];
  } };
  const Collection = load('ProfileAchievements.jsx', { ...dependencies, react: hooks }).default;
  return { state, render(props = {}) { cursor = 0; return Collection({ profile, ...props }); } };
}
function find(tree, predicate) {
  if (!tree || typeof tree !== 'object') return undefined;
  if (predicate(tree)) return tree;
  return React.Children.toArray(tree.props?.children).map(child => find(child, predicate)).find(Boolean);
}
function editorTree(tree) {
  const editor = find(tree, element => element.type?.name === 'ShowcaseSelection');
  assert.ok(editor, 'earned achievement editor is rendered');
  return editor.type(editor.props);
}

test('full showcase renders nine ordered slots while the same exported mini strip remains at three', () => {
  const { AchievementStrip } = load('ProfileAchievements.jsx');
  const awards = Array.from({ length: 10 }, (_, i) => ({ ...line, slug: `slot-${i}`, name: `Награда ${i}`, level: 1, locked: false }));
  const full = renderToStaticMarkup(React.createElement(AchievementStrip, { achievements: awards, limit: 9, showEmpty: true }));
  assert.equal((full.match(/class="pc-achievement-tile /g) || []).length, 9);
  assert.equal((full.match(/is-mini/g) || []).length, 3);
  assert.match(full, /Награда 8/);
  assert.doesNotMatch(full, /Награда 9/);
  const mini = renderToStaticMarkup(React.createElement(AchievementStrip, { achievements: awards }));
  assert.equal((mini.match(/class="pc-achievement-tile /g) || []).length, 3);
  assert.doesNotMatch(mini, /pc-achievement-showcase__position/);
  const empty = renderToStaticMarkup(React.createElement(AchievementStrip, { achievements: [], limit: 9, showEmpty: true }));
  assert.equal((empty.match(/Пустое место/g) || []).length, 9);
});

test('another player’s full catalogue includes locked lines and partially earned lines in the unearned filter', () => {
  const partial = { ...line, level: 2, locked: false, remainingTierCount: 3, hasUnearnedTiers: true };
  const locked = { ...line, slug: 'locked-alias', name: 'Закрытое достижение', level: 0, locked: true, hasUnearnedTiers: true };
  const maxed = { ...line, slug: 'maxed-alias', name: 'Пройдено полностью', level: 5, locked: false, hasUnearnedTiers: false };
  const fixture = collectionFixture({ id: 'other', achievements: { all: [partial, maxed], catalog: [partial, locked, maxed], featured: [] } }, { 7: 'locked' });
  const html = renderToStaticMarkup(fixture.render());
  assert.match(html, /Закрытое достижение/);
  assert.match(html, /Свои люди/);
  assert.doesNotMatch(html, /Пройдено полностью/);
  assert.match(html, /Осталось 3/);
  assert.match(html, /Получена/);
  assert.match(html, /Не получена/);
  assert.match(html, /ещё не полученные ступени/);
  assert.match(html, /Цель: 100/);
  assert.match(html, /<details class="pc-achievement-tiers" open=""/);
});

test('earned dates distinguish the first unlock from the current progressive tier', () => {
  const Collection = load('ProfileAchievements.jsx').default;
  const earned = { ...line, level: 3, locked: false, unlockedAt: '2026-11-01T09:00:00Z', leveledUpAt: '2026-11-08T10:00:00Z' };
  const html = renderToStaticMarkup(React.createElement(Collection, { profile: { id: 'other', achievements: { all: [earned] } } }));
  assert.match(html, /Впервые получено 01\.11\.2026/);
  assert.match(html, /Ступень 3: 08\.11\.2026/);
});

test('showcase editor pins a chosen earned achievement into the mini profile and saves the full ordered nine', async () => {
  const awards = Array.from({ length: 10 }, (_, i) => ({ ...line, slug: `earned-${i}`, name: `Награда ${i}`, level: i % 5 + 1, locked: false }));
  const slugs = awards.slice(0, 9).map(item => item.slug), writes = [], updates = [];
  const fixture = collectionFixture({ id: 'owner', achievements: { all: awards, featured: awards.slice(0, 9), catalog: [...awards, { ...line, slug: 'locked', name: 'Закрытая ступень', level: 0, locked: true }] } }, { 0: true, 1: slugs }, {
    '../../api/auth': { setFeaturedAchievements: async selection => writes.push([...selection]) },
  });
  let tree = fixture.render({ isSelf: true, onUpdate: update => updates.push(update) });
  let editor = editorTree(tree);
  const html = renderToStaticMarkup(editor);
  assert.match(html, /Выбрано 9\/9/);
  assert.doesNotMatch(html, /Закрытая ступень/);
  assert.match(html, /Получена ступень 2/);
  const pin = find(editor, element => element.props?.['aria-label'] === 'Показывать «Награда 7» в мини-профиле');
  assert.ok(pin);
  pin.props.onClick();
  assert.equal(fixture.state[1][0], 'earned-7');
  tree = fixture.render({ isSelf: true, onUpdate: update => updates.push(update) });
  editor = editorTree(tree);
  const down = find(editor, element => element.props?.['aria-label'] === 'Опустить «Награда 7» ниже');
  down.props.onClick();
  assert.equal(fixture.state[1][1], 'earned-7');
  tree = fixture.render({ isSelf: true, onUpdate: update => updates.push(update) });
  const form = find(tree, element => element.type === 'form');
  await form.props.onSubmit({ preventDefault() {} });
  assert.equal(writes.length, 1);
  assert.equal(writes[0].length, 9);
  assert.equal(writes[0][1], 'earned-7');
  assert.equal(updates[0].achievements.featured.length, 9);
  assert.equal(updates[0].achievements.miniFeatured.length, 3);
  assert.equal(updates[0].achievements.miniFeatured[1].slug, 'earned-7');
});

test('compact full-profile showcase renders nine rather than truncating a saved order to the mini three', () => {
  const Collection = load('ProfileAchievements.jsx').default;
  const awards = Array.from({ length: 9 }, (_, i) => ({ ...line, slug: `earned-${i}`, name: `Награда ${i}`, level: 1, locked: false }));
  const html = renderToStaticMarkup(React.createElement(Collection, { compact: true, profile: { id: 'other', achievements: { all: awards, featured: awards } } }));
  assert.equal((html.match(/class="pc-achievement-tile /g) || []).length, 9);
  assert.match(html, /Награда 8/);
});
