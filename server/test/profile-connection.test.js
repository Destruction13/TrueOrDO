const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter, once } = require('node:events');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { Server } = require('socket.io');
const { io } = require('socket.io-client');
const moduleUrl = pathToFileURL(path.resolve(__dirname, '../../client/src/components/profile/profileRequest.js'));
const tick = () => new Promise(resolve => setImmediate(resolve));

class TestSocket extends EventEmitter {
  connected = false;
  active = true;
  calls = [];
  connectCalls = 0;
  connect() { this.connectCalls++; this.active = true; }
  connectedNow() { this.connected = true; super.emit('connect'); }
  timeout() {
    return { emit: (event, payload, ack) => this.calls.push({ event, payload, ack }) };
  }
}

test('profile request waits for the first handshake and sends a single request', async () => {
  const { profileRequest } = await import(moduleUrl);
  const socket = new TestSocket(); socket.active = false;
  const response = profileRequest(socket, 'profile:get', { targetUserId: 'account' });
  await tick();
  assert.equal(socket.calls.length, 0);
  assert.equal(socket.connectCalls, 1);
  socket.connectedNow(); await tick();
  assert.equal(socket.calls.length, 1);
  socket.calls[0].ack(null, { success: true, profile: { id: 'account' } });
  assert.equal((await response).profile.id, 'account');
  socket.connectedNow();
  assert.equal(socket.calls.length, 1);
  assert.equal(socket.listenerCount('connect'), 0);
});

test('cancelled and bounded connection waits do not leave listeners or emit later', async () => {
  const { profileRequest } = await import(moduleUrl);
  const socket = new TestSocket();
  const controller = new AbortController();
  const cancelled = profileRequest(socket, 'profile:get', {}, { signal: controller.signal });
  controller.abort();
  assert.equal((await cancelled).code, 'CANCELLED');
  assert.equal(socket.listenerCount('connect'), 0);
  const timedOut = await profileRequest(socket, 'profile:get', {}, { connectionTimeoutMs: 5 });
  assert.equal(timedOut.code, 'CONNECTION_TIMEOUT');
  assert.equal(socket.listenerCount('connect'), 0);
  socket.connectedNow();
  assert.equal(socket.calls.length, 0);
});

test('an acknowledged action timeout never replays a mutation on reconnect', async () => {
  const { profileRequest } = await import(moduleUrl);
  const socket = new TestSocket(); socket.connected = true;
  const response = profileRequest(socket, 'friends:request:send', { targetUserId: 'account' });
  await tick(); socket.calls[0].ack(new Error('timeout'));
  assert.equal((await response).code, 'RESPONSE_TIMEOUT');
  socket.connectedNow(); socket.connectedNow();
  assert.equal(socket.calls.length, 1);
});

test('profile loads recover on a late connection, then keep loaded data through reconnect', async () => {
  const { observeProfile } = await import(moduleUrl);
  const socket = new TestSocket();
  const results = [];
  let firstResult;
  const first = new Promise(resolve => { firstResult = resolve; });
  const stop = observeProfile(socket, 'profile:get', {}, {
    onLoading: () => {}, onResult: result => { results.push(result); firstResult(); },
  }, { connectionTimeoutMs: 5 });
  await first;
  assert.equal(results[0].code, 'CONNECTION_TIMEOUT');
  socket.connectedNow(); await tick();
  assert.equal(socket.calls.length, 1);
  socket.calls[0].ack(null, { success: true, profile: { id: 'account' } }); await tick();
  assert.equal(results[1].profile.id, 'account');
  socket.connectedNow(); await tick();
  assert.equal(socket.calls.length, 1, 'reconnect must not overwrite edited profile data');
  stop();
  assert.equal(socket.listenerCount('connect'), 0);
});

test('closed or changed profile loads discard stale responses and cancel deferred emissions', async () => {
  const { observeProfile } = await import(moduleUrl);
  const socket = new TestSocket();
  const results = [];
  const stopBeforeConnect = observeProfile(socket, 'profile:get', { targetUserId: 'closed' }, {
    onLoading: () => {}, onResult: result => results.push(result),
  });
  stopBeforeConnect(); socket.connectedNow(); await tick();
  assert.equal(socket.calls.length, 0);
  const stopOld = observeProfile(socket, 'profile:get', { targetUserId: 'old' }, {
    onLoading: () => {}, onResult: result => results.push(result),
  });
  await tick(); stopOld();
  const stopCurrent = observeProfile(socket, 'profile:get', { targetUserId: 'current' }, {
    onLoading: () => {}, onResult: result => results.push(result),
  });
  await tick();
  socket.calls[0].ack(null, { success: true, profile: { id: 'old' } });
  socket.calls[1].ack(null, { success: true, profile: { id: 'current' } }); await tick();
  assert.deepEqual(results.map(result => result.profile.id), ['current']);
  stopCurrent();
  assert.equal(socket.listenerCount('connect'), 0);
});

test('Vite socket proxy carries cookies and both profile loads over WebSocket and polling', { timeout: 15000 }, async t => {
  const { profileRequest } = await import(moduleUrl);
  const { createServer, loadConfigFromFile } = await import('vite');
  const backend = http.createServer();
  const serverIO = new Server(backend);
  let frontend;
  t.after(async () => {
    await frontend?.close();
    await new Promise(resolve => serverIO.close(resolve));
  });
  serverIO.on('connection', socket => {
    for (const event of ['profile:get', 'social:profile:get']) socket.on(event, (payload, ack) => {
      const authenticated = socket.handshake.headers.cookie === 'sid=local-test-session';
      ack({ success: authenticated, profile: authenticated ? { id: payload.targetUserId, isSelf: true } : null });
    });
  });
  backend.listen(0, '127.0.0.1'); await once(backend, 'listening');
  const clientRoot = path.resolve(__dirname, '../../client');
  const loaded = await loadConfigFromFile({ command: 'serve', mode: 'test' }, path.join(clientRoot, 'vite.config.js'));
  const proxy = loaded.config.server.proxy['/socket.io'];
  assert.equal(proxy.ws, true, 'the real local config must forward WebSocket upgrades');
  frontend = await createServer({
    ...loaded.config, configFile: false, root: clientRoot, logLevel: 'silent',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { ...loaded.config.server, host: '127.0.0.1', port: 0, open: false,
      proxy: { '/socket.io': { ...proxy, target: `http://127.0.0.1:${backend.address().port}` } } },
  });
  await frontend.listen();
  const origin = `http://127.0.0.1:${frontend.httpServer.address().port}`;
  for (const transports of [['websocket'], ['polling']]) {
    const socket = io(origin, { transports, forceNew: true, autoConnect: false, reconnection: false,
      extraHeaders: { Cookie: 'sid=local-test-session' }, timeout: 3000 });
    try {
      const full = await profileRequest(socket, 'profile:get', { targetUserId: 'account' }, { connectionTimeoutMs: 4000, responseTimeoutMs: 3000 });
      assert.equal(full.success, true, full.error);
      assert.equal(full.profile.isSelf, true);
      const mini = await profileRequest(socket, 'social:profile:get', { targetUserId: 'account' });
      assert.equal(mini.profile.id, 'account');
      assert.equal(socket.io.engine.transport.name, transports[0]);
    } finally { socket.disconnect(); }
  }
});

test('reopening a cached profile shows identity immediately and revalidates without a loading flash', async () => {
  const { observeProfile, getProfileSnapshot } = await import(moduleUrl);
  const socket = new TestSocket(); socket.connected = true;
  const payload = { targetUserId: 'cached-player' }, first = [];
  const stop = observeProfile(socket, 'social:profile:get', payload, { onLoading() {}, onResult: result => first.push(result) });
  await tick();
  socket.calls[0].ack(null, { success: true, profile: { id: 'cached-player', nickname: 'До' } }); await tick(); stop();
  assert.equal(getProfileSnapshot(socket, 'social:profile:get', payload).profile.nickname, 'До');
  const results = [], loading = [];
  const stopAgain = observeProfile(socket, 'social:profile:get', payload, { onLoading: cached => loading.push(cached), onResult: result => results.push(result) });
  assert.equal(results[0].profile.nickname, 'До', 'cached identity is delivered synchronously');
  assert.deepEqual(loading, [true]);
  await tick();
  assert.equal(socket.calls.length, 2, 'reopening still checks current server data');
  socket.calls[1].ack(null, { success: true, profile: { id: 'cached-player', nickname: 'После' } }); await tick();
  assert.equal(results[1].profile.nickname, 'После'); stopAgain();
  assert.equal(getProfileSnapshot(new TestSocket(), 'social:profile:get', payload), null);
});

test('two profile observers share a read and stopping one preserves the other', async () => {
  const { observeProfile } = await import(moduleUrl);
  const socket = new TestSocket(); socket.connected = true;
  const first = [], second = [], payload = { targetUserId: 'shared-player' };
  const stopFirst = observeProfile(socket, 'profile:get', payload, { onLoading() {}, onResult: result => first.push(result) });
  const stopSecond = observeProfile(socket, 'profile:get', payload, { onLoading() {}, onResult: result => second.push(result) });
  await tick(); assert.equal(socket.calls.length, 1); stopFirst();
  socket.calls[0].ack(null, { success: true, profile: { id: 'shared-player' } }); await tick();
  assert.equal(first.length, 0); assert.equal(second[0].profile.id, 'shared-player'); stopSecond();
});

test('a mutation during profile revalidation discards the old response and reloads current data', async () => {
  const { observeProfile, profileRequest } = await import(moduleUrl);
  const socket = new TestSocket(); socket.connected = true;
  const results = [];
  const stop = observeProfile(socket, 'profile:get', { targetUserId: 'edited-player' }, { onLoading() {}, onResult: result => results.push(result) });
  await tick();
  const mutation = profileRequest(socket, 'friends:block', { targetUserId: 'edited-player' });
  await tick(); socket.calls[1].ack(null, { success: true }); await mutation;
  socket.calls[0].ack(null, { success: true, profile: { id: 'edited-player', friendStatus: 'friends' } }); await tick();
  assert.equal(results.length, 0, 'a pre-mutation response must not restore an obsolete friendship');
  assert.equal(socket.calls.length, 3);
  socket.calls[2].ack(null, { success: true, profile: { id: 'edited-player', friendStatus: 'blocked' } }); await tick();
  assert.equal(results[0].profile.friendStatus, 'blocked'); stop();
});

test('profile forms can opt out of cached values before initializing their editable draft', async () => {
  const { observeProfile } = await import(moduleUrl);
  const socket = new TestSocket(); socket.connected = true;
  const payload = { targetUserId: 'form-player' };
  const stop = observeProfile(socket, 'profile:get', payload, { onLoading() {}, onResult() {} }); await tick();
  socket.calls[0].ack(null, { success: true, profile: { id: 'form-player' } }); await tick(); stop();
  const results = [], loading = [];
  const stopForm = observeProfile(socket, 'profile:get', payload, { onLoading: cached => loading.push(cached), onResult: result => results.push(result) }, { cache: false });
  assert.equal(results.length, 0); assert.deepEqual(loading, [false]); await tick();
  socket.calls[1].ack(null, { success: true, profile: { id: 'form-player' } }); await tick();
  assert.equal(results.length, 1); stopForm();
});
