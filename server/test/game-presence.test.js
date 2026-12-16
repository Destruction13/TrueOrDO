const test = require('node:test');
const assert = require('node:assert/strict');
const { createGamePresence } = require('../src/social/game-presence');

function fixture(status = 'online') {
  const user = { onlineStatus: status }, emitted = [], sockets = [], timers = new Map();
  let ended = 0, timerId = 0;
  const presence = createGamePresence({
    prisma: { user: { findUnique: async () => ({ ...user }), update: async ({ data }) => Object.assign(user, data) }, friendship: { findMany: async () => [{ userId: 'friend' }] } },
    sockets: () => sockets, emitToUser: (id, event, data) => emitted.push({ id, event, data }),
    startSession: async (id, type, code) => Object.assign(user, { onlineStatus: 'in_game', currentGameType: type, currentRoomCode: code }),
    endSession: async () => { ended++; Object.assign(user, { onlineStatus: 'online', currentGameType: null, currentRoomCode: null }); },
    setTimer: callback => { timers.set(++timerId, callback); return timerId; }, clearTimer: id => timers.delete(id),
  });
  const socket = () => { const value = { connected: true, data: { userId: 'player' } }; sockets.push(value); return value; };
  return { user, emitted, timers, presence, socket, ended: () => ended, fire: async () => { const [id, callback] = [...timers][0]; timers.delete(id); await callback(); } };
}

test('joining a game publishes its name/code while a chat socket disconnect cannot end the game', async () => {
  const api = fixture(), game = api.socket(), chat = api.socket();
  await api.presence.enter(game, 'alias', 'VNFDXS');
  assert.equal(api.user.onlineStatus, 'in_game');
  assert.equal(api.emitted.find(item => item.id === 'friend').data.currentGameType, 'alias');
  chat.connected = false; api.presence.release(chat);
  assert.equal(api.timers.size, 0); assert.equal(api.ended(), 0);
  game.connected = false; api.presence.release(game);
  await api.fire();
  assert.equal(api.ended(), 1); assert.equal(api.user.currentGameType, null);
});

test('another game tab and a quick reconnect keep the game presence alive', async () => {
  const api = fixture(), first = api.socket(), second = api.socket();
  await api.presence.enter(first, 'alias', 'VNFDXS');
  await api.presence.enter(second, 'alias', 'VNFDXS');
  first.connected = false; api.presence.release(first);
  await api.fire();
  assert.equal(api.ended(), 0);
  second.connected = false; api.presence.release(second);
  const reconnected = api.socket(); await api.presence.enter(reconnected, 'alias', 'VNFDXS');
  assert.equal(api.timers.size, 0); assert.equal(api.ended(), 0);
});

test('invisible presence remains private and manual away/do-not-disturb states survive entering a game', async () => {
  for (const status of ['invisible', 'idle', 'dnd']) {
    const api = fixture(status), game = api.socket(); await api.presence.enter(game, 'alias', 'VNFDXS');
    assert.equal(api.user.onlineStatus, status);
    const update = api.emitted.find(item => item.id === 'friend').data;
    assert.equal(update.currentGameType, status === 'invisible' ? null : 'alias');
    if (status === 'invisible') assert.equal(update.onlineStatus, 'offline');
    api.presence.release(game); await api.fire();
    assert.equal(api.user.onlineStatus, status, 'leaving a game must preserve the selected presence');
    assert.equal(api.user.currentGameType, null);
  }
});

test('explicit room leave clears game presence even while its socket remains connected', async () => {
  const api = fixture(), game = api.socket(); await api.presence.enter(game, 'codenames', 'ABCDEF');
  api.presence.release(game); await api.fire();
  assert.equal(game.connected, true); assert.equal(game.data.gamePresence, undefined);
  assert.equal(api.ended(), 1); assert.equal(api.user.currentGameType, null);
});
