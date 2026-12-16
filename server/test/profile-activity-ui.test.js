const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { transformSync } = require('esbuild');
const profileDir = path.resolve(__dirname, '../../client/src/components/profile');
let model, social;
test.before(async () => {
  model = await import(pathToFileURL(path.join(profileDir, 'activityModel.js')));
  social = await import(pathToFileURL(path.join(profileDir, '../social/socialModel.js')));
});

function component(dependencies = {}) {
  const module = { exports: {} };
  vm.runInNewContext(transformSync(fs.readFileSync(path.join(profileDir, 'ProfileActivity.jsx'), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code, {
    module, exports: module.exports, Date, Intl, AbortController, setInterval: () => 0, clearInterval() {},
    require: name => dependencies[name] || (name.endsWith('.css') ? {} : name === './activityModel' ? model
      : name === './ProfilePrimitives' ? { ProfileIcon: ({ name }) => React.createElement('svg', { 'data-icon': name }) }
      : name === './profileRequest' ? { profileRequest: () => Promise.resolve({ success: true }) }
      : name === '../social/socialModel' ? social
      : name === 'react-router-dom' ? { useNavigate: () => () => {} } : require(name)),
  });
  return module.exports.default;
}
function render(profile, isSelf = false) {
  return renderToStaticMarkup(React.createElement(component(), { profile, isSelf }));
}

const now = Date.UTC(2026, 10, 8, 12);
test('current activity uses canonical game metadata instead of the player nickname and never joins a custom path', () => {
  const profile = { onlineStatus: 'online', currentGameType: 'alias', currentRoomCode: 'ABC123' };
  const current = model.currentActivity(profile, { gameType: 'alias', title: 'Velius', startedAt: new Date(now - 120000).toISOString(), roomCode: 'ABC123', canJoin: true }, false, now);
  assert.equal(current.title, 'Alias');
  assert.equal(current.coverUrl, '/covers/Alias.jpg');
  assert.equal(current.elapsedSeconds, 120);
  assert.equal(social.socialGamePath(current.gameType, current.roomCode), '/alias/ABC123');
  assert.equal(current.canJoin, true);
  assert.equal(model.currentActivity(profile, { gameType: 'custom', title: 'Другой мир', path: 'https://example.com', roomCode: 'ABC123', canJoin: true }, false, now).canJoin, false);
  assert.equal(model.currentActivity(profile, { gameType: 'alias', roomCode: '../admin', canJoin: true }, false, now).canJoin, false);
});

test('offline, invisible and ended current sessions remain private while idle players retain their real game', () => {
  const activity = { gameType: 'emotional', title: 'Velius', canJoin: true, roomCode: 'ABC123' };
  assert.equal(model.currentActivity({ onlineStatus: 'offline' }, activity), null);
  assert.equal(model.currentActivity({ onlineStatus: 'invisible' }, activity), null);
  assert.equal(model.currentActivity({ onlineStatus: 'online' }, { ...activity, isLive: false }), null);
  assert.equal(model.currentActivity({ onlineStatus: 'idle' }, activity).title, 'Эмоциональный интеллект');
  assert.equal(model.currentActivity({ onlineStatus: 'online' }, activity, true).canJoin, false);
  assert.equal(model.currentActivity({ onlineStatus: 'online' }, { ...activity, startedAt: null }).elapsedSeconds, null);
});

test('recent activity groups actual sessions for the last 30 days and keeps duration in seconds', () => {
  const rows = model.recentActivity([
    { id: 'latest', gameType: 'alias', name: 'Velius', playedAt: new Date(now - 60000).toISOString(), duration: 7 },
    { id: 'earlier', gameType: 'alias', playedAt: new Date(now - 3600000).toISOString(), durationSeconds: 120 },
    { id: 'old', gameType: 'codenames', playedAt: new Date(now - 31 * 86400000).toISOString() },
    { id: 'badge', activityType: 'achievement', gameType: 'emotional', playedAt: new Date(now - 1000).toISOString() },
    { id: 'invalid', gameType: 'tod', playedAt: 'not-a-date' },
  ], now);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, 'Alias');
  assert.equal(rows[0].sessionsCount, 2);
  assert.equal(rows[0].totalDurationSeconds, 540);
  assert.equal(model.activityDuration(rows[0].totalDurationSeconds), '9 мин');
  assert.equal(model.activitySessionCount(rows[0].sessionsCount), '2 сеанса');
});

test('external game titles and covers remain real and distinct while invalid image schemes are rejected', () => {
  const rows = model.recentActivity([
    { gameType: null, gameName: 'Baldur’s Gate 3', coverUrl: 'https://example.com/bg3.webp', playedAt: new Date(now).toISOString() },
    { gameType: null, gameName: 'Dota 2', details: '{"coverUrl":"/covers/dota.webp"}', playedAt: new Date(now - 1000).toISOString() },
    { gameType: null, gameName: 'Другой мир', coverUrl: 'javascript:alert(1)', details: 'broken JSON', playedAt: new Date(now - 2000).toISOString() },
  ], now);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].coverUrl, 'https://example.com/bg3.webp');
  assert.equal(rows[1].coverUrl, '/covers/dota.webp');
  assert.equal(rows[2].coverUrl, null);
  assert.ok(rows.every(row => row.path === null && !row.known));
});

test('rendered activity separates current and recent games with covers, elapsed time and genuine join action', () => {
  const profile = { id: 'friend', nickname: 'Velius', onlineStatus: 'online', currentGameType: 'alias', currentRoomCode: 'ABC123',
    currentActivity: { gameType: 'alias', title: 'Velius', roomCode: 'ABC123', startedAt: new Date(Date.now() - 120000).toISOString(), canJoin: true },
    recentActivities: [{ id: 'old', activityType: 'played', gameType: 'codenames', name: 'Velius', playedAt: new Date(Date.now() - 86400000).toISOString(), duration: 12 }],
  };
  const html = render(profile);
  assert.match(html, /Текущая активность/);
  assert.match(html, /Недавняя активность/);
  assert.match(html, /За последние 30 дней/);
  assert.match(html, /<h3>Alias<\/h3>/);
  assert.match(html, /<h3>Codenames<\/h3>/);
  assert.match(html, /\/covers\/Alias.jpg/);
  assert.match(html, /\/covers\/Codenames.jpg/);
  assert.match(html, /Присоединиться/);
  assert.match(html, /12 мин/);
  assert.doesNotMatch(html, /Velius|LIVE|Популярное|Новичок/);
  assert.doesNotMatch(render(profile, true), /Присоединиться/);
});

test('empty activity shows truthful state without invented sessions or decorative action menus', () => {
  const html = render({ id: 'me', onlineStatus: 'online', recentActivities: [] }, true);
  assert.match(html, /Сейчас вы не в игре/);
  assert.match(html, /Пока нет недавних игр/);
  assert.doesNotMatch(html, /Присоединиться|pc-activity-history__item|aria-haspopup|Популярное/);
});

test('server grouped counts are retained and relative time handles invalid or future timestamps', () => {
  const rows = model.recentActivity([{ gameType: 'truth-or-dare', playedAt: new Date(now).toISOString(), sessionsCount: 12, totalDurationSeconds: 7200 }], now);
  assert.equal(rows[0].gameType, 'tod');
  assert.equal(rows[0].title, 'Правда или действие');
  assert.equal(rows[0].sessionsCount, 12);
  assert.equal(model.activitySessionCount(12), '12 сеансов');
  assert.equal(model.activitySessionCount(21), '21 сеанс');
  assert.equal(model.relativeActivityTime('broken', now), '');
  assert.equal(model.relativeActivityTime(new Date(now + 5000).toISOString(), now), 'Только что');
});

test('changing the same player’s current room immediately rejects the old fetched activity, including after a failed refresh', async () => {
  const slots = [], effects = [], requests = [];
  let cursor = 0;
  const hooks = { ...React,
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = { value: typeof initial === 'function' ? initial() : initial };
      return [slots[index].value, value => { slots[index].value = typeof value === 'function' ? value(slots[index].value) : value; }];
    },
    useEffect(callback, dependencies) {
      const index = cursor++, previous = slots[index];
      if (previous && dependencies?.length === previous.dependencies?.length && dependencies.every((value, i) => Object.is(value, previous.dependencies[i]))) return;
      effects.push(() => { previous?.cleanup?.(); slots[index] = { dependencies, cleanup: callback() }; });
    },
  };
  const Activity = component({ react: hooks, './profileRequest': { profileRequest: () => new Promise(resolve => requests.push(resolve)) } });
  const socket = {};
  const initial = { id: 'same-player', onlineStatus: 'online', currentGameType: 'alias', currentRoomCode: 'ABC123', currentActivity: { gameType: 'alias', roomCode: 'ABC123', isLive: true, canJoin: false } };
  const commit = profile => {
    cursor = 0;
    const html = renderToStaticMarkup(Activity({ profile, socket }));
    while (effects.length) effects.shift()();
    return html;
  };
  commit(initial);
  requests[0]({ success: true, currentActivity: { gameType: 'alias', roomCode: 'ABC123', isLive: true, canJoin: true }, recentActivities: [] });
  await new Promise(setImmediate);
  assert.match(commit(initial), /Присоединиться/);

  const changed = { ...initial, currentGameType: 'codenames', currentRoomCode: 'DEF456', currentActivity: { gameType: 'codenames', roomCode: 'DEF456', isLive: true, canJoin: false } };
  const pending = commit(changed);
  assert.match(pending, /<h3>Codenames<\/h3>/);
  assert.doesNotMatch(pending, /<h3>Alias<\/h3>|ABC123|Присоединиться/);
  requests[1]({ success: false, error: 'Не удалось обновить активность' });
  await new Promise(setImmediate);
  const failed = commit(changed);
  assert.match(failed, /<h3>Codenames<\/h3>/);
  assert.match(failed, /Не удалось обновить активность/);
  assert.doesNotMatch(failed, /<h3>Alias<\/h3>|ABC123|Присоединиться/);
  for (const slot of slots) slot?.cleanup?.();
});
