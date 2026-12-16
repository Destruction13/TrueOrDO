const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const alias = require('../src/game/alias');
const turn = require('../src/game/alias-turn-helpers');
const { getNextFullTeamAndExplainer, checkAndUpdateAliasTurn } = require('../src/game/alias-check-turn');

// Execute the production Alias event registration with in-memory persistence and
// a controlled scheduler, without starting the server or touching its database.
const source = fs.readFileSync(path.join(__dirname, '../src/index.js'), 'utf8');
const eventStart = source.indexOf('  function onAliasRoomAction(');
const eventEnd = source.indexOf('\n  // ===========================================================================', source.indexOf('  onAliasRoomAction("alias:player:update_profile"'));
const productionEvents = source.slice(eventStart, eventEnd);
const copy = value => structuredClone(value);

function fixture(options = {}) {
  const room = { id: 'room-test', code: 'ABC234', hostId: 'a1', status: 'lobby', settings: JSON.stringify(alias.getDefaultAliasSettings()), deck: '["w2","w3","w4"]', usedWordIds: '[]', currentTeamId: 'a', currentExplainerId: 'a1', turnStartedAt: null, turnEndsAt: null, currentWordId: null, ...options.room };
  const teams = options.teams || [{ id: 'a', roomId: room.id, name: 'A', score: 0, turnOrder: 0 }, { id: 'b', roomId: room.id, name: 'B', score: 0, turnOrder: 1 }];
  const players = options.players || teams.flatMap(t => [0, 1].map(i => ({ id: `${t.id}${i + 1}`, name: `${t.name}${i + 1}`, roomId: room.id, teamId: t.id, connectionStatus: 'online', isReady: true, isSpectator: false, explainOrder: i })));
  const words = [{ id: 'w1', text: 'Космонавт' }, { id: 'w2', text: 'Крокодил' }, { id: 'w3', text: 'Чемодан' }, { id: 'w4', text: 'Самолёт' }]
    .map(word => ({ ...word, difficulty: 'normal', isActive: true }));
  const handlers = new Map(), privateEvents = [], broadcasts = [], intervals = new Set();
  const matches = (value, where = {}) => Object.entries(where).every(([key, expected]) => expected && typeof expected === 'object' ? ('not' in expected ? value[key] !== expected.not : true) : value[key] === expected);
  function update(value, data) {
    for (const [key, next] of Object.entries(data)) value[key] = next && typeof next === 'object' && !(next instanceof Date) && ('increment' in next || 'decrement' in next) ? value[key] + (next.increment || 0) - (next.decrement || 0) : next;
    return copy(value);
  }
  const prisma = {
    user: { findMany: async () => [] },
    $transaction: async action => action(prisma),
    aliasRoom: { findUnique: async ({ where }) => matches(room, where) ? copy(room) : null, update: async ({ data }) => update(room, data) },
    aliasTeam: { findMany: async ({ where, include } = {}) => teams.filter(t => matches(t, where)).map(t => ({ ...copy(t), ...(include?.members ? { members: players.filter(p => p.teamId === t.id).map(copy) } : {}) })), findUnique: async ({ where }) => copy(teams.find(t => matches(t, where)) || null), update: async ({ where, data }) => update(teams.find(t => matches(t, where)), data), updateMany: async ({ where, data }) => teams.filter(t => matches(t, where)).forEach(t => update(t, data)) },
    aliasPlayer: { findMany: async ({ where } = {}) => players.filter(p => matches(p, where)).map(copy), findUnique: async ({ where }) => copy(players.find(p => matches(p, where)) || null), update: async ({ where, data }) => update(players.find(p => matches(p, where)), data), updateMany: async ({ where, data }) => players.filter(p => matches(p, where)).forEach(p => update(p, data)) },
    aliasWord: { findUnique: async ({ where }) => copy(words.find(w => matches(w, where)) || null), findMany: async () => words.map(copy) }
  };
  const socket = { id: 'socket-test', data: { aliasRoomId: room.id, aliasPlayerId: 'a1' }, on: (event, handler) => handlers.set(event, handler), emit: (event, payload) => privateEvents.push({ event, payload: copy(payload) }), join: () => {}, leave: () => {} };
  const io = { to: target => ({ emit: (event, payload) => broadcasts.push({ target, event, payload: copy(payload) }) }), sockets: { sockets: new Map([[socket.id, socket]]) } };
  alias.aliasPlayerSockets.set('a1', socket.id);
  const scheduler = {
    setInterval: fn => { const interval = { fn }; intervals.add(interval); return interval; },
    clearInterval: interval => intervals.delete(interval),
    stopAliasTimer: id => { intervals.delete(alias.aliasTimers.get(id)?.intervalId); return alias.stopAliasTimer(id); }
  };
  const context = { ...alias, ...turn, ...scheduler, prisma, socket, io, normalizeAliasName: alias.normalizeName, makeUniqueAliasName: alias.makeUniqueName, serializeAliasSettings: alias.serializeSettings, checkAndUpdateAliasTurn, getNextFullTeamAndExplainer, trackGameSession: () => {}, recordPlayerJoin: () => {}, recordPlayerLeave: () => {}, setAutoLeaveTimer: () => {}, leaveAllRooms: async () => {}, recordAliasTurnComplete: async () => {}, recordAliasGameComplete: async () => {}, updateUserStatsById: async () => {}, console: { log: () => {}, error: (...args) => console.error(...args) }, Date };
  vm.runInNewContext(`${productionEvents}\nglobalThis.internals = { endAliasTurnInternal, confirmReportInternal, restoreAliasPrivateState };`, context);
  const call = (event, payload = {}) => new Promise(resolve => handlers.get(event)(payload, resolve));
  const cleanup = () => { alias.stopAliasTimer(room.id); alias.aliasPausedRooms.delete(room.id); alias.aliasReviewTimers.delete(room.id); alias.clearRoundHistory(room.id); alias.resetExplainerIndexes(teams.map(t => t.id)); alias.aliasPlayerSockets.delete('a1'); };
  return { room, teams, players, words, prisma, socket, io, privateEvents, broadcasts, intervals, call, internals: context.internals, cleanup };
}

test('Alias settings whitelist and finite bounds survive malformed legacy data', () => {
  assert.deepEqual(alias.normalizeAliasSettings('{broken'), alias.getDefaultAliasSettings());
  assert.deepEqual(alias.normalizeAliasSettings([]), alias.getDefaultAliasSettings());
  assert.deepEqual(alias.normalizeAliasSettings({ difficulty: 'unknown', turnSeconds: Infinity, targetScore: NaN, skipPenalty: -3, pendingWinnerTeamId: {} }), alias.getDefaultAliasSettings());
  assert.equal(alias.normalizeAliasSettings({ turnSeconds: 9999, targetScore: -10 }).turnSeconds, 300);
  assert.equal(alias.normalizeAliasSettings({ turnSeconds: 9999, targetScore: -10 }).targetScore, 10);
});

test('public room snapshots never include the secret word and restore review/pause data', async t => {
  const f = fixture({ room: { status: 'reviewing', currentWordId: 'w1' } }); t.after(f.cleanup);
  f.players[0].nicknameStyle = '{broken';
  alias.aliasPausedRooms.set(f.room.id, { isPaused: true, remainingWhenPaused: 22 });
  alias.addWordToHistory(f.room.id, 'Космонавт', false, 'a', 0, true);
  const state = await alias.buildAliasRoomState(f.prisma, f.room.id);
  assert.equal('currentWord' in state, false);
  assert.equal('currentWordId' in state.room, false);
  assert.equal(state.room.isPaused, true);
  assert.equal(state.room.timerRemaining, 22);
  assert.equal(state.roundHistory[0].unanswered, true);
  assert.equal(state.players[0].nicknameStyle, null);
});

test('turn replacement skips every incomplete team and leaves active/reviewed turns intact', () => {
  const teams = ['a', 'b', 'c'].map(id => ({ id }));
  const players = [{ id: 'a1', teamId: 'a', connectionStatus: 'online' }, { id: 'b1', teamId: 'b', connectionStatus: 'online' }, { id: 'c1', teamId: 'c', connectionStatus: 'online' }, { id: 'c2', teamId: 'c', connectionStatus: 'online' }];
  alias.resetExplainerIndexes(['a', 'b', 'c']);
  const changed = turn.checkTurnChange({ status: 'lobby', currentTeamId: 'a', currentExplainerId: 'a1' }, teams, players, alias.getNextTeamAndExplainer);
  assert.equal(changed.newTeamId, 'c');
  assert.equal(changed.newExplainerId, 'c1');
  for (const status of ['playing', 'reviewing', 'finished']) assert.equal(turn.checkTurnChange({ status, currentTeamId: 'a' }, teams, players, alias.getNextTeamAndExplainer).shouldChange, false);
  alias.resetExplainerIndexes(['a', 'b', 'c']);
});

test('finding the next full team rotates each explainer exactly once', async t => {
  const f = fixture({ teams: [{ id: 'a', roomId: 'room-test', name: 'A', turnOrder: 0, score: 0 }, { id: 'b', roomId: 'room-test', name: 'B', turnOrder: 1, score: 0 }, { id: 'c', roomId: 'room-test', name: 'C', turnOrder: 2, score: 0 }] }); t.after(f.cleanup);
  f.players.find(p => p.id === 'b2').connectionStatus = 'disconnected';
  const first = await getNextFullTeamAndExplainer(f.prisma, f.room.id, 'a', 'a1');
  const second = await getNextFullTeamAndExplainer(f.prisma, f.room.id, 'a', 'a1');
  assert.equal(first.teamId, 'c'); assert.equal(first.explainerId, 'c1'); assert.equal(second.explainerId, 'c2');
});

test('only the explainer receives the restored private word', async t => {
  const f = fixture({ room: { status: 'playing', currentWordId: 'w1', turnEndsAt: new Date(Date.now() + 60000) } }); t.after(f.cleanup);
  alias.addWordToHistory(f.room.id, 'Самолёт', true, 'a');
  await f.internals.restoreAliasPrivateState(f.room.id, 'a2');
  const restored = f.privateEvents.find(e => e.event === 'alias:history:updated');
  assert.deepEqual(restored.payload.history, [{ correct: true, points: 1, unanswered: false }]);
  assert.equal(f.privateEvents.some(e => e.event === 'alias:word:current'), false);
  await f.internals.restoreAliasPrivateState(f.room.id, 'a1');
  assert.equal(f.privateEvents.filter(e => e.event === 'alias:word:current').at(-1).payload.word, 'Космонавт');
});

test('finished games cannot start, pause or skip a turn; reviewing cannot change settings', async t => {
  const f = fixture({ room: { status: 'finished' } }); t.after(f.cleanup);
  for (const event of ['alias:turn:start', 'alias:pause', 'alias:turn:skipTurn']) assert.equal((await f.call(event)).ok, false, event);
  f.room.status = 'reviewing';
  assert.equal((await f.call('alias:settings:update', { targetScore: 80 })).ok, false);
  assert.equal((await f.call('alias:teams:leave')).ok, false);
  assert.equal(f.players[0].teamId, 'a');
});

test('late answers cannot score after the deadline and the unfinished word is neutral', async t => {
  const f = fixture({ room: { status: 'playing', currentWordId: 'w1', turnEndsAt: new Date(Date.now() - 1), settings: JSON.stringify({ ...alias.getDefaultAliasSettings(), skipPenalty: -1 }) } }); t.after(f.cleanup);
  assert.equal((await f.call('alias:turn:next')).ok, false);
  assert.equal(f.teams[0].score, 0);
  assert.equal(f.room.status, 'reviewing');
  assert.equal(alias.getRoundHistory(f.room.id).length, 1);
  assert.equal(alias.getRoundHistory(f.room.id)[0].points, 0);
  assert.equal(alias.getRoundHistory(f.room.id)[0].unanswered, true);
  assert.equal((await f.call('alias:history:update', { index: 0, correct: true })).ok, true);
  assert.equal(f.teams[0].score, 1, 'neutral unfinished word to correct is +1, not +2');
  assert.equal((await f.call('alias:history:update', { index: 0, correct: false })).ok, true);
  assert.equal(f.teams[0].score, -1);
});

test('room actions serialize concurrent answers and prevent duplicate report confirmation', async t => {
  const f = fixture({ room: { status: 'playing', currentWordId: 'w1', turnStartedAt: new Date(), turnEndsAt: new Date(Date.now() + 60000) } }); t.after(f.cleanup);
  const answers = await Promise.all([f.call('alias:turn:next'), f.call('alias:turn:next')]);
  assert.equal(answers.every(a => a.ok), true);
  assert.equal(f.teams[0].score, 2);
  assert.deepEqual(Array.from(alias.getRoundHistory(f.room.id), w => w.word), ['Космонавт', 'Крокодил']);
  await f.call('alias:turn:skipTurn');
  const reports = await Promise.all([f.call('alias:report:confirm'), f.call('alias:report:confirm')]);
  assert.equal(reports.filter(r => r.alreadyConfirmed === false).length, 1);
  assert.equal(reports.filter(r => r.alreadyConfirmed === true).length, 1);
  assert.equal(f.room.currentTeamId, 'b');
});

test('last team completes the cycle before a winner is announced; disconnected scores still count', async t => {
  const f = fixture({ room: { status: 'reviewing', currentTeamId: 'a' } }); t.after(f.cleanup);
  f.teams[0].score = 30;
  await f.call('alias:report:confirm');
  assert.equal(f.room.status, 'lobby'); assert.equal(f.room.currentTeamId, 'b');
  f.room.status = 'reviewing'; f.teams[1].score = 31;
  f.players.find(p => p.id === 'b2').connectionStatus = 'disconnected';
  await f.call('alias:report:confirm');
  assert.equal(f.room.status, 'finished');
  assert.equal(f.broadcasts.filter(e => e.event === 'alias:game:finished').at(-1).payload.winnerId, 'b');
});

test('a reset during review cancels auto-confirm and removes historical scores', async t => {
  const f = fixture({ room: { status: 'playing', currentWordId: 'w1' } }); t.after(f.cleanup);
  await f.internals.endAliasTurnInternal(f.room.id, 'timeout');
  assert.equal(alias.aliasReviewTimers.has(f.room.id), true);
  f.teams[0].score = 5;
  await f.call('alias:reset');
  assert.equal(alias.aliasReviewTimers.has(f.room.id), false);
  assert.equal(f.intervals.size, 0);
  assert.equal(f.teams[0].score, 0);
  assert.equal(f.room.status, 'lobby');
  assert.equal(alias.getRoundHistory(f.room.id).length, 0);
});

test('only one turn starts under concurrent requests and pause/resume keeps its deadline', async t => {
  const f = fixture(); t.after(f.cleanup);
  const starts = await Promise.all([f.call('alias:turn:start'), f.call('alias:turn:start')]);
  assert.equal(starts.filter(s => s.ok).length, 1);
  assert.equal(f.room.status, 'playing');
  assert.equal(f.intervals.size, 1);
  assert.equal(f.players.every(p => !p.isReady), true);
  const firstWord = f.privateEvents.filter(e => e.event === 'alias:word:current').at(-1);
  // First draw is sent to the explainer's socket through io.to, never to the room.
  assert.equal(firstWord, undefined);
  const wordEvents = f.broadcasts.filter(e => e.event === 'alias:word:current');
  assert.equal(wordEvents.length, 1); assert.equal(wordEvents[0].target, f.socket.id);
  assert.equal((await f.call('alias:pause')).isPaused, true);
  assert.equal(f.room.turnEndsAt, null);
  assert.equal((await f.call('alias:turn:next')).ok, false);
  assert.equal((await f.call('alias:pause')).isPaused, false);
  assert.equal(f.room.turnEndsAt.getTime() > Date.now(), true);
  assert.equal(f.intervals.size, 1);
});

test('round numbers survive reconnects and advance when team order wraps', async t => {
  const f = fixture();
  t.after(f.cleanup);
  for (const [team, number] of [['a', 1], ['b', 1], ['a', 2]]) {
    for (const player of f.players) player.isReady = true;
    f.socket.data.aliasPlayerId = f.room.currentExplainerId;
    assert.equal(f.room.currentTeamId, team);
    assert.equal((await f.call('alias:turn:start')).ok, true);
    const snapshot = await alias.buildAliasRoomState(f.prisma, f.room.id);
    assert.equal(snapshot.room.roundNumber, number);
    await f.internals.endAliasTurnInternal(f.room.id, 'timeout');
    await f.internals.confirmReportInternal(f.room.id);
  }
  f.socket.data.aliasPlayerId = f.room.hostId;
  assert.equal((await f.call('alias:reset')).ok, true);
  assert.equal((await alias.buildAliasRoomState(f.prisma, f.room.id)).room.roundNumber, null);
});

test('settings changes rebuild the difficulty deck and history cannot change a live score', async t => {
  const f = fixture(); t.after(f.cleanup);
  assert.equal((await f.call('alias:settings:update', { difficulty: 'hard', turnSeconds: 'invalid', targetScore: 50 })).ok, true);
  const settings = JSON.parse(f.room.settings);
  assert.equal(settings.difficulty, 'hard'); assert.equal(settings.turnSeconds, 60); assert.equal(settings.targetScore, 50);
  assert.equal(f.room.deck, '[]');
  f.room.status = 'playing';
  alias.addWordToHistory(f.room.id, 'Космонавт', true, 'a');
  assert.equal((await f.call('alias:history:update', { index: 0, correct: false })).ok, false);
  f.room.status = 'reviewing';
  assert.equal((await f.call('alias:history:update', { index: 0.5, correct: false })).ok, false);
  assert.equal(alias.getRoundHistory(f.room.id)[0].correct, true);
});

test('equal final scores share the victory and are preserved when restoring results', async t => {
  const f = fixture({ room: { status: 'reviewing', currentTeamId: 'b', gameStartedAt: new Date() } }); t.after(f.cleanup);
  f.teams.forEach(team => { team.score = 30; });
  await f.call('alias:report:confirm');
  assert.equal(f.room.status, 'finished');
  const finished = f.broadcasts.filter(e => e.event === 'alias:game:finished').at(-1).payload;
  assert.equal(finished.isDraw, true);
  assert.deepEqual([...finished.winnerIds], ['a', 'b']);
  assert.equal(finished.winnerId, 'a', 'legacy winner fields remain available');
  await f.internals.restoreAliasPrivateState(f.room.id, 'a1');
  const restored = f.privateEvents.filter(e => e.event === 'alias:game:finished').at(-1).payload;
  assert.deepEqual(restored, finished);
  const state = await alias.buildAliasRoomState(f.prisma, f.room.id);
  assert.equal(state.room.gameStartedAt.getTime(), f.room.gameStartedAt.getTime());
});

test('room difficulty is normalized and private membership survives reconnect without public credentials', async t => {
  const f = fixture({ room: { settings: JSON.stringify(alias.createAliasSettings('hard')) } }); t.after(f.cleanup);
  const player = f.players[0];
  player.visitorId = 'original-browser';
  const token = alias.aliasRejoinToken(f.room, player.id);
  const incoming = { data: {} };
  assert.equal(alias.canRestoreAliasPlayer(f.room, player, { rejoinToken: token }, incoming), true);
  assert.equal(alias.canRestoreAliasPlayer(f.room, player, { visitorId: player.visitorId }, incoming), false);
  const publicState = await alias.buildAliasRoomState(f.prisma, f.room.id);
  assert.equal(publicState.room.settings.difficulty, 'hard');
  for (const value of [token, player.visitorId, JSON.parse(f.room.settings).membershipSecret]) {
    assert.equal(JSON.stringify(publicState).includes(value), false);
  }
  assert.equal(alias.canRestoreAliasPlayer({ ...f.room, settings: '{}' }, player, { visitorId: player.visitorId }, incoming), true);
});

test('retries and conflicting answers to one card only score once; old reset cannot change a new game', async t => {
  const f = fixture(); t.after(f.cleanup);
  const phase = () => alias.aliasPhaseKey(f.room);
  const start = { actionId: 'unit-start', expectedPhase: phase() };
  await Promise.all([f.call('alias:turn:start', start), f.call('alias:turn:start', start)]);
  assert.equal(f.broadcasts.filter(e => e.event === 'alias:turn:started').length, 1);
  const word = { actionId: 'unit-word', expectedPhase: phase(), expectedWord: alias.aliasWordKey(f.room) };
  const answers = await Promise.all([f.call('alias:turn:next', word), f.call('alias:turn:next', word), f.call('alias:turn:skip', { ...word, actionId: 'unit-other-button' })]);
  assert.equal(answers[0].ok && answers[1].ok, true);
  assert.equal(answers[2].errorCode, 'STALE_ACTION');
  assert.equal(f.teams[0].score, 1);
  const previousTimer = alias.aliasTimers.get(f.room.id);
  await f.call('alias:turn:skipTurn', { expectedPhase: phase() });
  const firstReview = phase();
  await f.call('alias:history:update', { index: 0, correct: false, expectedPhase: firstReview });
  assert.equal((await f.call('alias:history:update', { index: 0, correct: true, expectedPhase: firstReview })).errorCode, 'STALE_ACTION');
  const previousReview = phase();
  const reset = { expectedPhase: previousReview, actionId: 'unit-reset' };
  await f.call('alias:reset', reset);
  await f.call('alias:reset', reset);
  assert.equal(f.broadcasts.filter(e => e.event === 'alias:reset').length, 1);
  assert.equal((await f.call('alias:report:confirm', { expectedPhase: previousReview })).errorCode, 'STALE_ACTION');
  assert.equal((await f.call('alias:turn:next', { ...word, actionId: 'unit-delayed' })).errorCode, 'STALE_ACTION');
  await previousTimer.intervalId.fn();
  assert.equal(f.room.status, 'lobby');
  assert.equal(f.teams[0].score, 0);
});

test('empty, corrupt, retired and exhausted decks keep time and score consistent', async t => {
  const f = fixture({ room: { deck: '{broken' } }); t.after(f.cleanup);
  const saved = [...f.words];
  f.words.length = 0;
  assert.equal((await f.call('alias:turn:start')).ok, false);
  assert.equal(f.room.status, 'lobby');
  assert.equal(f.intervals.size, 0);
  f.words.push({ ...saved[0], isActive: false }, { ...saved[1], difficulty: 'hard' }, saved[2]);
  f.room.deck = JSON.stringify([null, 'unknown', 'w1', 'w2']);
  assert.equal((await f.call('alias:turn:start')).ok, true);
  assert.equal(f.room.currentWordId, 'w3');
  const originalKey = alias.aliasWordKey(f.room);
  assert.equal((await f.call('alias:turn:next')).ok, true);
  assert.equal(f.room.currentWordId, 'w3');
  assert.notEqual(alias.aliasWordKey(f.room), originalKey, 'a new draw of the same word has its own identity');
  f.words.forEach(w => { w.isActive = false; });
  assert.equal((await f.call('alias:turn:next')).ok, true);
  assert.equal(f.room.status, 'reviewing');
  assert.equal(f.teams[0].score, 2);
  assert.equal(alias.getRoundHistory(f.room.id).length, 2);
});

test('stored pause and editable history recover without leaking words to waiting players', async t => {
  const f = fixture(); t.after(f.cleanup);
  await f.call('alias:turn:start');
  await f.call('alias:turn:next');
  await f.call('alias:pause');
  alias.clearRoundHistory(f.room.id);
  alias.aliasPausedRooms.delete(f.room.id);
  const paused = await alias.buildAliasRoomState(f.prisma, f.room.id);
  assert.equal(paused.room.isPaused, true);
  assert.ok(paused.room.timerRemaining > 0);
  assert.equal(paused.roundHistory.length, 0);
  await f.call('alias:turn:skipTurn');
  alias.clearRoundHistory(f.room.id);
  const review = await alias.buildAliasRoomState(f.prisma, f.room.id);
  assert.equal(review.roundHistory.length, 2);
  assert.equal(review.roundHistory[0].word, 'Крокодил');
  assert.ok(review.room.reviewTimeRemaining > 0);
  f.socket.data.aliasPlayerId = 'b2';
  f.players.find(p => p.id === 'b2').isSpectator = true;
  assert.equal((await f.call('alias:history:update', { index: 0, correct: false })).ok, false);
  assert.equal((await f.call('alias:report:confirm')).ok, false);
});

test('temporary host disconnect has a grace period, then transfers controls to an online player', async t => {
  const f = fixture(); t.after(f.cleanup);
  f.players[0].connectionStatus = 'disconnected';
  f.players[0].lastSeen = new Date();
  f.players[1].connectionStatus = 'disconnected';
  assert.equal(await alias.transferOfflineAliasHost(f.prisma, f.io, f.room.id), false);
  f.players[0].lastSeen = new Date(Date.now() - alias.aliasHostGraceMs - 1);
  assert.equal(await alias.transferOfflineAliasHost(f.prisma, f.io, f.room.id), true);
  assert.equal(f.room.hostId, 'b1');
});

test('two create requests share a room and apply the requested dictionary at creation', async t => {
  const f = fixture(); t.after(f.cleanup);
  const calls = [];
  f.prisma.aliasRoom.create = async ({ data }) => {
    calls.push(data.code);
    Object.assign(f.room, data);
    return copy(f.room);
  };
  f.prisma.aliasPlayer.create = async ({ data }) => Object.assign(f.players[0], data);
  const request = { name: 'Ася', visitorId: 'unit-create-browser', difficulty: 'hard', actionId: 'unit-create' };
  const [first, duplicate] = await Promise.all([f.call('alias:room:create', request), f.call('alias:room:create', request)]);
  assert.equal(first.ok && duplicate.ok, true);
  assert.equal(calls.length, 1);
  assert.equal(first.state.room.settings.difficulty, 'hard');
  assert.equal(first.rejoinToken, duplicate.rejoinToken);
  assert.equal(first.playerId, duplicate.playerId);
});

test('when the explainer leaves, the current word is neutral, progress and team scores survive', async t => {
  const f = fixture(); t.after(f.cleanup);
  f.prisma.aliasPlayer.delete = async ({ where }) => f.players.splice(f.players.findIndex(p => p.id === where.id), 1);
  f.prisma.aliasPlayer.count = async ({ where }) => f.players.filter(player => player.roomId === where.roomId && player.connectionStatus !== 'left').length;
  await f.call('alias:turn:start');
  await f.call('alias:turn:next');
  f.players[1].connectionStatus = 'disconnected';
  assert.equal((await f.call('alias:room:leave')).ok, true);
  assert.equal(f.room.hostId, 'b1');
  assert.equal(f.room.status, 'reviewing');
  assert.equal(f.teams[0].score, 1);
  assert.equal(alias.getRoundHistory(f.room.id).at(-1).unanswered, true);
});
