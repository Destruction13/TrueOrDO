const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { transformSync } = require('esbuild');

function load(file, dependencies = {}, globals = {}) {
  const module = { exports: {} };
  const source = fs.readFileSync(path.resolve(__dirname, '../../client/src/components/profile', file), 'utf8');
  vm.runInNewContext(transformSync(source, { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code, {
    module, exports: module.exports, requestAnimationFrame: callback => callback(), setTimeout, clearTimeout,
    require: name => dependencies[name] || (name === './AchievementBadge' ? load('AchievementBadge.jsx') : name === './ProfileSubscriptionBadge' ? load('ProfileSubscriptionBadge.jsx') : name.endsWith('.css') ? {} : require(name)), ...globals,
  });
  return module.exports;
}
function find(node, predicate) {
  if (!node || typeof node !== 'object') return undefined;
  if (predicate(node)) return node;
  return React.Children.toArray(node.props?.children).map(child => find(child, predicate)).find(Boolean);
}
function hooks() {
  const state = [], refs = []; let cursor = 0, refCursor = 0;
  return {
    react: { ...React,
      useEffect() {},
      useLayoutEffect() {},
      useId: () => 'comment-text',
      useState: initial => {
        const slot = cursor++;
        if (!(slot in state)) state[slot] = initial;
        return [state[slot], value => { state[slot] = typeof value === 'function' ? value(state[slot]) : value; }];
      },
      useRef: initial => { const slot = refCursor++; return refs[slot] ||= { current: initial }; },
    },
    render: component => { cursor = 0; refCursor = 0; return component(); },
  };
}
function bubbleFixture(onSave, bio = 'Исходный комментарий', globals = {}) {
  const harness = hooks();
  const { ProfileStatusBubble } = load('ProfilePrimitives.jsx', {
    react: harness.react,
    '../ui/AvatarFrame': {}, '../ui/StyledNickname': {}, './profileRequest': {},
    './ProfileTooltip': { __esModule: true, default: ({ children }) => children },
  }, globals);
  return () => harness.render(() => ProfileStatusBubble({ bio, status: 'online', onSave }));
}
const button = (tree, label) => find(tree, node => node.type === 'button' && (node.props['aria-label'] === label || node.props.children === label));

test('the Discord shortcut requires a linked OAuth identity and opens that account safely', () => {
  const { ProfileDiscordLink } = load('ProfilePrimitives.jsx', {
    '../ui/AvatarFrame': {}, '../ui/StyledNickname': {}, './profileRequest': {},
    './ProfileTooltip': { __esModule: true, default: ({ children }) => children },
  });
  for (const discordId of [undefined, null, '', 'invalid', '123/other']) {
    assert.equal(ProfileDiscordLink({ profile: { nickname: 'Игрок', discordId, discordUsername: 'manually_added' } }), null);
  }
  const markup = renderToStaticMarkup(React.createElement(ProfileDiscordLink, { profile: { nickname: 'Игрок', discordId: '123456789012345678', discordUsername: 'linked_user' } }));
  assert.match(markup, /href="https:\/\/discord\.com\/users\/123456789012345678"/);
  assert.match(markup, /target="_blank"/);
  assert.match(markup, /rel="noopener noreferrer"/);
  assert.match(markup, /Открыть профиль Игрока? в Discord/);
  const withoutUsername = ProfileDiscordLink({ profile: { discordId: '123456789012345678' } });
  assert.ok(withoutUsername);
  assert.equal(withoutUsername.props.content, 'Открыть Discord');
});

test('comment input retains line breaks within eighty characters and four lines with two icon actions', () => {
  const render = bubbleFixture(async () => true);
  button(render(), 'Изменить комментарий').props.onClick();
  find(render(), node => node.type === 'textarea').props.onChange({ target: { value: 'А'.repeat(90) } });
  assert.equal(find(render(), node => node.type === 'textarea').props.value.length, 80);
  find(render(), node => node.type === 'textarea').props.onChange({ target: { value: 'Привет\n\nмир\tещё' } });
  assert.equal(find(render(), node => node.type === 'textarea').props.value, 'Привет\n\nмир ещё');
  find(render(), node => node.type === 'textarea').props.onChange({ target: { value: '1\n2\n3\n4\n5' } });
  assert.equal(find(render(), node => node.type === 'textarea').props.value, '1\n2\n3\n4');
  assert.ok(button(render(), 'Сохранить комментарий'));
  assert.ok(button(render(), 'Удалить комментарий'));
  assert.equal(button(render(), 'Отмена'), undefined);
});

test('Shift+Enter inserts a line break; only plain Enter submits, outside IME composition', () => {
  const render = bubbleFixture(async () => true);
  button(render(), 'Изменить комментарий').props.onClick();
  const field = find(render(), node => node.type === 'textarea');
  let submissions = 0, prevented = 0;
  const event = { key: 'Enter', currentTarget: { form: { requestSubmit() { submissions++; } } }, preventDefault() { prevented++; } };
  field.props.onKeyDown({ ...event, shiftKey: true });
  assert.equal(submissions, 0); assert.equal(prevented, 0);
  field.props.onKeyDown({ ...event, nativeEvent: { isComposing: true } });
  assert.equal(submissions, 0);
  field.props.onKeyDown({ ...event, shiftKey: false });
  assert.equal(submissions, 1); assert.equal(prevented, 1);
});

test('the player level orbit evolves at level thresholds while keeping the exact accessible value', () => {
  const { ProfileLevel } = load('ProfilePrimitives.jsx', {
    '../ui/AvatarFrame': {}, '../ui/StyledNickname': {}, './profileRequest': {},
    './ProfileTooltip': { __esModule: true, default: ({ children }) => children },
  });
  for (const [level, tier] of [[1,1],[9,1],[10,10],[24,10],[25,25],[50,50],[100,100],[123,100]]) {
    const markup = renderToStaticMarkup(React.createElement(ProfileLevel, { level }));
    assert.match(markup, new RegExp(`data-tier="${tier}"`));
    assert.match(markup, new RegExp(`aria-label="Уровень ${level}"`));
    assert.match(markup, new RegExp(`>${level}</b>`));
  }
});

test('level tiers have distinct silhouettes and independent texture masks when rendered together', () => {
  const { ProfileLevel } = load('ProfilePrimitives.jsx', {
    '../ui/AvatarFrame': {}, '../ui/StyledNickname': {}, './profileRequest': {},
    './ProfileTooltip': { __esModule: true, default: ({ children }) => children },
  });
  const markup = renderToStaticMarkup(React.createElement(React.Fragment, null,
    ...[1,10,25,50,100].map(level => React.createElement(ProfileLevel, { level, key: level }))));
  const silhouettes = [...markup.matchAll(/class="pc-profile-level__core" d="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(silhouettes).size, 5);
  const ids = [...markup.matchAll(/ id="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const reference of markup.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(reference[1]), reference[1]);
});

test('the public achievement showcase renders three art tiles and hides legacy extra choices', () => {
  const { AchievementStrip } = load('ProfileAchievements.jsx', {
    './ProfilePrimitives': { ProfileIcon: ({ name }) => React.createElement('svg', { 'data-icon': name }) },
    './ProfileTooltip': { __esModule: true, default: ({ children }) => children },
    './ProfileDrag': {}, '../../api/auth': {},
  });
  const achievements = Array.from({ length: 5 }, (_, i) => ({ id: String(i), slug: `a-${i}`, name: `Награда ${i}`, rarity: 'epic', icon: i === 0 ? '/achievement-test.webp' : 'trophy' }));
  const markup = renderToStaticMarkup(React.createElement(AchievementStrip, { achievements, total: 5, onOpen() {} }));
  assert.equal((markup.match(/class="pc-achievement-tile /g) || []).length, 3);
  assert.match(markup, /achievement-test.webp/);
  assert.match(markup, /Награда 2/); assert.doesNotMatch(markup, /Награда 3/);
  const empty = renderToStaticMarkup(React.createElement(AchievementStrip, { achievements: [], showEmpty: true, onOpen() {} }));
  assert.equal((empty.match(/Пустое место/g) || []).length, 3);
  const visitor = renderToStaticMarkup(React.createElement(AchievementStrip, { achievements: [], showEmpty: false, onOpen() {} }));
  assert.equal(visitor, '');
});

test('comment expansion waits for hover, cancels when leaving and opens immediately for keyboard focus', () => {
  const timers = new Map(); let next = 0;
  const render = bubbleFixture(undefined, 'Строка\n'.repeat(10), {
    document: { activeElement: null },
    setTimeout: (callback, delay) => { timers.set(++next, { callback, delay }); return next; },
    clearTimeout: id => timers.delete(id),
  });
  const expanded = () => render().props.className.includes('pc-status-bubble--expanded');
  const leave = () => render().props.onPointerLeave({ currentTarget: { querySelector: () => null } });
  render().props.onPointerEnter({ pointerType: 'mouse' });
  assert.equal(expanded(), false);
  assert.equal([...timers.values()][0].delay, 450);
  leave(); assert.equal(timers.size, 0); assert.equal(expanded(), false);
  render().props.onPointerEnter({ pointerType: 'mouse' });
  [...timers.values()][0].callback(); assert.equal(expanded(), true);
  leave(); assert.equal(expanded(), false);
  render().props.onFocusCapture({ target: { matches: () => true } }); assert.equal(expanded(), true);
  render().props.onBlurCapture({ currentTarget: { contains: () => false }, relatedTarget: null });
  assert.equal(expanded(), false);
});

test('the disclosure has a real button and pointer focus cannot keep it expanded after hover ends', () => {
  const render = bubbleFixture(undefined);
  render().props.onFocusCapture({ target: { matches: () => false } });
  assert.equal(button(render(), 'Раскрыть комментарий').props['aria-expanded'], false);
  button(render(), 'Раскрыть комментарий').props.onClick();
  assert.equal(button(render(), 'Свернуть комментарий').props['aria-expanded'], true);
  render().props.onPointerLeave({ currentTarget: { querySelector: () => null } });
  assert.equal(button(render(), 'Раскрыть комментарий').props['aria-expanded'], false);
  render().props.onFocusCapture({ target: { matches: () => true } });
  render().props.onPointerLeave({ currentTarget: { querySelector: () => ({}) } });
  assert.equal(button(render(), 'Свернуть комментарий').props['aria-expanded'], true);
});

test('comment editing trims the draft, blocks duplicate writes and closes after acknowledgement', async () => {
  const writes = []; let acknowledge;
  const render = bubbleFixture(value => { writes.push(value); return new Promise(resolve => { acknowledge = resolve; }); });
  button(render(), 'Изменить комментарий').props.onClick();
  find(render(), node => node.type === 'textarea').props.onChange({ target: { value: '  Новый комментарий  ' } });
  const submit = () => find(render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} });
  submit(); submit();
  assert.deepEqual(writes, ['Новый комментарий']);
  assert.equal(find(render(), node => node.type === 'textarea').props.disabled, true);
  acknowledge(true); await new Promise(resolve => setImmediate(resolve));
  assert.equal(find(render(), node => node.type === 'textarea'), undefined);
});

test('failed comment save preserves the draft, shows the error and permits retry', async () => {
  let failed = true;
  const render = bubbleFixture(async () => { if (failed) throw new Error('Нет соединения'); });
  button(render(), 'Изменить комментарий').props.onClick();
  find(render(), node => node.type === 'textarea').props.onChange({ target: { value: 'Мой текст' } });
  find(render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(find(render(), node => node.props?.role === 'alert').props.children, 'Нет соединения');
  assert.equal(find(render(), node => node.type === 'textarea').props.value, 'Мой текст');
  failed = false;
  find(render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(find(render(), node => node.type === 'textarea'), undefined);
});

test('Escape cancels a draft locally; deletion writes only an empty comment; visitors cannot edit', async () => {
  const writes = [], render = bubbleFixture(async value => writes.push(value));
  button(render(), 'Изменить комментарий').props.onClick();
  let prevented = false, stopped = false;
  find(render(), node => node.type === 'form').props.onKeyDown({ key: 'Escape', preventDefault() { prevented = true; }, stopPropagation() { stopped = true; } });
  assert.equal(prevented && stopped, true);
  assert.equal(writes.length, 0);
  assert.equal(find(render(), node => node.type === 'textarea'), undefined);
  button(render(), 'Удалить комментарий').props.onClick();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(writes, ['']);
  assert.equal(button(bubbleFixture(undefined)(), 'Изменить комментарий'), undefined);
  assert.equal(button(bubbleFixture(undefined)(), 'Удалить комментарий'), undefined);
});

test('a single remaining widget retains its management handle; Enter opens its menu without dragging', () => {
  const calls = [], harness = hooks();
  const module = load('ProfileDrag.jsx', {
    react: { ...harness.react, useId: () => 'list', useContext: () => null, useEffect() {} },
    'react-dom': { createPortal: value => value },
    '@dnd-kit/core': { DndContext: () => null, DragOverlay: () => null, useSensor: () => ({}), useSensors: () => [] },
    '@dnd-kit/sortable': { SortableContext: () => null, useSortable: () => ({ attributes: {}, listeners: { onKeyDown: () => calls.push('drag') } }) },
    '@dnd-kit/utilities': { CSS: { Translate: { toString: () => undefined } } },
    './boardModel': {}, './dragGeometry': {}, './ProfileTooltip': { __esModule: true, default: ({ children }) => children },
  });
  const tree = harness.render(() => module.ProfileSortableList({
    items: [{ type: 'current_games' }], itemKey: 'type', kind: 'widgets', isSelf: true,
    getLabel: () => 'Текущие игры', onHandleClick: item => calls.push(item.type), children: (item, index, handle) => handle,
  }));
  const item = find(tree, node => typeof node.type === 'function' && node.props?.item?.type === 'current_games');
  const handle = find(item.type(item.props), node => node.type === 'button');
  assert.ok(handle);
  assert.equal(handle.props['aria-disabled'], undefined);
  handle.props.onKeyDown({ key: 'Enter', preventDefault() {} });
  assert.deepEqual(calls, ['current_games']);
});
