const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { io } = require('socket.io-client');

function event(socket, name, predicate = () => true, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off(name, receive); reject(new Error(`Timed out waiting for ${name}`)); }, timeoutMs);
    function receive(payload) {
      if (!predicate(payload)) return;
      clearTimeout(timer); socket.off(name, receive); resolve(payload);
    }
    socket.on(name, receive);
  });
}
function send(socket, name, payload = {}) {
  return new Promise((resolve, reject) => socket.timeout(6000).emit(name, payload, (error, result) => error ? reject(error) : resolve(result)));
}
async function sendOK(socket, name, payload = {}) {
  const result = await send(socket, name, payload);
  assert.equal(result?.ok, true, `${name}: ${result?.error || 'missing acknowledgement'}`);
  return result;
}
async function freePort() {
  const probe = net.createServer();
  probe.listen(0, '127.0.0.1'); await once(probe, 'listening');
  const port = probe.address().port;
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
  return port;
}

test('Alias network journey with four real clients and disposable Prisma SQLite', { timeout: 60000 }, async t => {
  const serverRoot = path.resolve(__dirname, '..');
  const temporaryRoot = path.resolve(os.tmpdir());
  const directory = fs.mkdtempSync(path.join(temporaryRoot, 'partychaos-alias-e2e-'));
  const databaseUrl = `file:${path.relative(path.join(serverRoot, 'prisma'), path.join(directory, 'alias-e2e.db')).replaceAll('\\', '/')}`;
  fs.writeFileSync(path.join(directory, 'alias-e2e.db'), '');
  const port = await freePort();
  const environment = {
    ...process.env, DATABASE_URL: databaseUrl, PORT: String(port), NODE_ENV: 'test',
    CLIENT_ORIGIN: `http://127.0.0.1:${port}`, SESSION_SECRET: `isolated-alias-test-${randomUUID()}`,
    GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '', DISCORD_CLIENT_ID: '', DISCORD_CLIENT_SECRET: '', SMTP_USER: '', SMTP_PASS: ''
  };
  let server, database;
  const sockets = [];
  let serverOutput = '';
  t.after(async () => {
    sockets.forEach(socket => socket.disconnect());
    if (server && server.exitCode === null) {
      const stopped = once(server, 'exit'); server.kill(); await stopped;
    }
    if (database) await database.$disconnect();
    // Only remove the freshly-created fixture directory inside the OS temp root.
    const resolvedDirectory = path.resolve(directory);
    assert.equal(path.dirname(resolvedDirectory), temporaryRoot);
    assert.equal(path.basename(resolvedDirectory).startsWith('partychaos-alias-e2e-'), true);
    fs.rmSync(resolvedDirectory, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  const setup = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), 'db', 'push', '--schema', path.join(serverRoot, 'prisma/schema.prisma'), '--skip-generate'], { cwd: serverRoot, env: environment, encoding: 'utf8', timeout: 20000, windowsHide: true });
  assert.equal(setup.status, 0, `Disposable schema setup failed: ${setup.stdout}\n${setup.stderr}`);
  database = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  await database.aliasWord.createMany({ data: Array.from({ length: 32 }, (_, i) => ({ text: `Проверочное слово ${i + 1}`, difficulty: 'normal' })) });

  server = spawn(process.execPath, ['src/index.js'], { cwd: serverRoot, env: environment, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Test server did not start: ${serverOutput.slice(-3000)}`)), 15000);
    const collect = chunk => {
      serverOutput = (serverOutput + chunk).slice(-20000);
      if (serverOutput.includes(`Server listening on port ${port}`)) { clearTimeout(timer); resolve(); }
    };
    server.stdout.on('data', collect); server.stderr.on('data', collect);
    server.once('error', error => { clearTimeout(timer); reject(error); });
    server.once('exit', code => { clearTimeout(timer); reject(new Error(`Test server exited (${code}): ${serverOutput.slice(-3000)}`)); });
  });

  async function connect() {
    const socket = io(`http://127.0.0.1:${port}`, { transports: ['websocket'], forceNew: true, reconnection: false, autoConnect: false, timeout: 5000 });
    sockets.push(socket); socket.states = []; socket.words = [];
    socket.on('alias:state:sync', state => { socket.state = state; socket.states.push(state); });
    socket.on('alias:word:current', word => { socket.words.push(word.word); });
    const connected = event(socket, 'connect'); socket.connect(); await connected;
    return socket;
  }
  let [host, teammate, opponent, other] = await Promise.all([connect(), connect(), connect(), connect()]);
  const names = ['Ася', 'Борис', 'Вика', 'Глеб'];
  const visitors = names.map(() => `u_e2e_${randomUUID()}`);
  const registered = await database.user.create({ data: { email: `profile-${randomUUID()}@example.test`, nickname: names[1], visitorId: visitors[1] } });
  const created = await sendOK(host, 'alias:room:create', { name: names[0], visitorId: visitors[0] });
  const code = created.state.room.code, hostId = created.playerId, roomId = created.state.room.id;
  const participants = await Promise.all([teammate, opponent, other].map((socket, i) => sendOK(socket, 'alias:room:join', { code, name: names[i + 1], visitorId: visitors[i + 1] })));
  const [teammateId, opponentId, otherId] = participants.map(p => p.playerId);
  assert.equal(created.state.players[0].profileUserId, null, 'a guest device does not create a profile');
  const synced = await sendOK(host, 'alias:room:rejoin', { playerId: hostId, roomCode: code, rejoinToken: created.rejoinToken });
  const roster = synced.state.players;
  assert.equal(roster.find(player => player.id === teammateId).profileUserId, registered.id);
  assert.equal(roster.find(player => player.id === otherId).profileUserId, null);
  const absentProfile = await send(host, 'social:profile:get', { targetUserId: visitors[0] });
  assert.equal(absentProfile.code, 'PROFILE_NOT_FOUND');
  assert.equal(absentProfile.profile, undefined);
  const actualProfile = await send(host, 'social:profile:get', { targetUserId: registered.id });
  assert.equal(actualProfile.success, true, actualProfile.error);
  assert.equal(actualProfile.profile.id, registered.id);
  assert.equal((await send(teammate, 'alias:teams:shuffle')).ok, false);
  assert.equal(await database.aliasTeam.count({ where: { roomId } }), 0);
  const firstDrawSynced = event(other, 'alias:state:sync', state => state.teams.length === 2);
  await sendOK(host, 'alias:teams:shuffle');
  const firstDraw = await firstDrawSynced;
  function pairs(state) {
    return state.teams.map(team => state.players.filter(player => player.teamId === team.id)
      .map(player => player.id).sort().join(',')).sort();
  }
  assert.deepEqual(firstDraw.teams.map(team => firstDraw.players.filter(p => p.teamId === team.id).length), [2, 2]);
  await sendOK(host, 'alias:ready:set', { isReady: true });
  const redrawn = event(other, 'alias:state:sync', state =>
    state.players.every(player => !player.isReady) && pairs(state).join('|') !== pairs(firstDraw).join('|'));
  await sendOK(host, 'alias:teams:shuffle');
  const secondDraw = await redrawn;
  assert.deepEqual(secondDraw.teams.map(team => team.id), firstDraw.teams.map(team => team.id));
  for (const team of secondDraw.teams) {
    assert.deepEqual(secondDraw.players.filter(p => p.teamId === team.id).map(p => p.explainOrder).sort(), [0, 1]);
  }
  const teamA = (await sendOK(host, 'alias:teams:create', { name: 'Лисы' })).teamId;
  await sendOK(teammate, 'alias:teams:join', { teamId: teamA });
  const teamB = (await sendOK(opponent, 'alias:teams:create', { name: 'Панды' })).teamId;
  await sendOK(other, 'alias:teams:join', { teamId: teamB });
  await sendOK(host, 'alias:settings:update', { turnSeconds: 30, targetScore: 10, skipPenalty: -1 });
  await sendOK(host, 'alias:ready:set', { isReady: true });
  await sendOK(teammate, 'alias:ready:set', { isReady: true });
  await sendOK(host, 'alias:turn:start');
  assert.equal(host.words.length, 1);
  assert.equal(host.state.room.gameStartedAt != null, true);
  assert.equal((await send(host, 'alias:teams:shuffle')).ok, false);
  assert.equal((await send(host, 'alias:settings:update', { targetScore: 80 })).ok, false);
  assert.equal((await send(teammate, 'alias:turn:next')).ok, false);

  await sendOK(host, 'alias:pause');
  assert.equal(host.state.room.isPaused, true);
  assert.equal((await send(host, 'alias:turn:next')).ok, false);
  const pausedWord = host.words.at(-1);
  const disconnected = event(teammate, 'alias:player:disconnected', payload => payload.playerId === hostId);
  host.disconnect(); await disconnected;
  host = await connect();
  const rejoined = await sendOK(host, 'alias:room:rejoin', { playerId: hostId, roomCode: code, rejoinToken: created.rejoinToken });
  assert.equal(rejoined.state.room.isPaused, true);
  assert.equal(host.words.at(-1), pausedWord);
  assert.equal(rejoined.state.room.timerRemaining > 0, true);
  await sendOK(host, 'alias:pause');
  assert.equal(host.state.room.turnEndsAt != null, true);

  for (let i = 0; i < 10; i++) await sendOK(host, 'alias:turn:next');
  await sendOK(host, 'alias:turn:skipTurn');
  const report = await sendOK(teammate, 'alias:history:get');
  assert.equal(report.history.length, 11);
  assert.equal(report.history.at(-1).unanswered, true);
  assert.equal(report.history.at(-1).points, 0);
  await sendOK(teammate, 'alias:history:update', { index: 0, correct: false });
  assert.equal(teammate.state.teams.find(team => team.id === teamA).score, 8);
  await sendOK(teammate, 'alias:history:update', { index: 0, correct: true });
  assert.equal(teammate.state.teams.find(team => team.id === teamA).score, 10);
  await sendOK(teammate, 'alias:report:confirm');
  assert.equal(teammate.state.room.status, 'lobby');
  assert.equal(teammate.state.room.currentTeamId, teamB);

  await sendOK(opponent, 'alias:ready:set', { isReady: true });
  await sendOK(other, 'alias:ready:set', { isReady: true });
  await sendOK(opponent, 'alias:turn:start');
  for (let i = 0; i < 10; i++) await sendOK(opponent, 'alias:turn:next');
  await sendOK(host, 'alias:turn:skipTurn');
  const finishedEvent = event(other, 'alias:game:finished');
  await sendOK(other, 'alias:report:confirm');
  const finished = await finishedEvent;
  assert.equal(finished.isDraw, true);
  assert.deepEqual(new Set(finished.winnerIds), new Set([teamA, teamB]));
  assert.equal(finished.finalScores.every(team => team.score === 10), true);
  assert.equal((await send(opponent, 'alias:turn:start')).ok, false);

  const opponentDisconnected = event(host, 'alias:player:disconnected', payload => payload.playerId === opponentId);
  opponent.disconnect(); await opponentDisconnected;
  opponent = await connect();
  const restoredEvent = event(opponent, 'alias:game:finished');
  await sendOK(opponent, 'alias:room:rejoin', { playerId: opponentId, roomCode: code, rejoinToken: participants[1].rejoinToken });
  assert.deepEqual(await restoredEvent, finished);
  const persistedTeams = await database.aliasTeam.findMany({ where: { roomId } });
  assert.equal(persistedTeams.every(team => team.score === 10), true);
  for (const socket of sockets) for (const state of socket.states) {
    assert.equal('currentWord' in state, false);
    assert.equal('currentWordId' in state.room, false);
  }
  assert.equal(teammate.words.length, 0);
  assert.equal(other.words.length, 0);
  await sendOK(host, 'alias:reset');
  assert.equal(host.state.room.gameStartedAt, null);
  assert.equal(host.state.room.status, 'lobby');
  assert.equal(host.state.teams.every(team => team.score === 0), true);
  assert.equal(host.state.players.some(player => player.id === teammateId), true);
  assert.equal(host.state.players.some(player => player.id === otherId), true);
});
