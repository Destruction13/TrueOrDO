const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { PrismaClient } = require('@prisma/client');
const { sendMessage, getMessagesByPartner, getConversations, getUnreadCount } = require('../src/social/messages');
const { sendClanMessage, getClanMessages } = require('../src/social/clans');
const { editMessage, deleteMessage, forwardMessage, groupInfo, readGroupUpTo, registerChatActions } = require('../src/social/chat-actions');
const { roomLink } = require('../src/social/chat-message-model');
const { sendClanInvite } = require('../src/social/clan-invites');
let prisma, directory;
const previousOrigin = process.env.APP_BASE_URL;

test.before(async () => {
  process.env.APP_BASE_URL = 'https://partychaos.test';
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'partychaos-chat-actions-'));
  const databaseUrl = `file:${path.join(directory, 'qa.db').replaceAll('\\', '/')}`;
  fs.writeFileSync(path.join(directory, 'qa.db'), '');
  const setup = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), 'db', 'push', '--schema', path.resolve(__dirname, '../prisma/schema.prisma'), '--skip-generate'], { env: { ...process.env, DATABASE_URL: databaseUrl }, encoding: 'utf8', windowsHide: true });
  assert.equal(setup.status, 0, setup.stderr || setup.stdout);
  prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
});
test.after(async () => {
  await prisma?.$disconnect();
  if (previousOrigin === undefined) delete process.env.APP_BASE_URL; else process.env.APP_BASE_URL = previousOrigin;
  if (path.dirname(path.resolve(directory)) !== path.resolve(os.tmpdir()) || !path.basename(directory).startsWith('partychaos-chat-actions-')) throw new Error('Unexpected cleanup directory');
  fs.rmSync(directory, { recursive: true, force: true });
});
async function fixture() {
  const users = [];
  for (const nickname of ['Автор', 'Друг', 'Другой']) users.push(await prisma.user.create({ data: { email: `${randomUUID()}@chat.test`, nickname } }));
  const [a, b, c] = users;
  const clan = await prisma.clan.create({ data: { name: `Группа ${randomUUID().slice(0, 10)}`, ownerId: a.id } });
  for (const [user, role] of [[a, 'leader'], [b, 'member']]) await prisma.clanMember.create({ data: { clanId: clan.id, userId: user.id, role, joinedAt: new Date('2020-01-01') } });
  return { a, b, c, clan };
}

test('group invitations can be renewed after a decision or expiry without creating duplicate rows', async () => {
  const { a, c, clan } = await fixture();
  const sent = await sendClanInvite(prisma, a.id, clan.id, c.id);
  assert.equal(sent.success, true); assert.equal(sent.invite.clan.name, clan.name);
  assert.equal((await sendClanInvite(prisma, a.id, clan.id, c.id)).success, false);
  for (const status of ['declined', 'accepted', 'expired']) {
    await prisma.clanInvite.update({ where: { id: sent.invite.id }, data: { status } });
    const resent = await sendClanInvite(prisma, a.id, clan.id, c.id, 'Попробуем ещё раз');
    assert.equal(resent.success, true); assert.equal(resent.invite.status, 'pending');
    assert.equal(resent.invite.id, sent.invite.id);
  }
  await prisma.clanInvite.update({ where: { id: sent.invite.id }, data: { expiresAt: new Date('2020-01-01') } });
  assert.equal((await sendClanInvite(prisma, a.id, clan.id, c.id)).success, true);
  assert.equal(await prisma.clanInvite.count({ where: { clanId: clan.id, inviteeId: c.id } }), 1);
});

test('group invitations enforce roles, existing membership and blocks in either direction', async () => {
  const { a, b, c, clan } = await fixture();
  assert.equal((await sendClanInvite(prisma, b.id, clan.id, c.id)).success, false);
  assert.equal((await sendClanInvite(prisma, c.id, clan.id, b.id)).success, false);
  assert.equal((await sendClanInvite(prisma, a.id, clan.id, b.id)).success, false);
  for (const [userId, blockedId] of [[a.id, c.id], [c.id, a.id]]) {
    const blocked = await prisma.blockedUser.create({ data: { userId, blockedId } });
    assert.equal((await sendClanInvite(prisma, a.id, clan.id, c.id)).success, false);
    await prisma.blockedUser.delete({ where: { id: blocked.id } });
  }
  await prisma.clanMember.updateMany({ where: { clanId: clan.id, userId: b.id }, data: { role: 'moderator' } });
  assert.equal((await sendClanInvite(prisma, b.id, clan.id, c.id)).success, true);
});

test('room links accept only configured origins and supported game rooms', () => {
  for (const game of ['alias', 'truth-or-dare', 'codenames', 'emotional']) {
    const parsed = roomLink(`https://partychaos.test/${game}/VNFDXS`);
    assert.equal(parsed.roomCode, 'VNFDXS'); assert.equal(parsed.caption, '');
  }
  assert.equal(roomLink('https://evil.test/alias/VNFDXS'), null);
  assert.equal(roomLink('https://partychaos.test/profile/VNFDXS'), null);
  assert.equal(roomLink('https://partychaos.test/alias/x'), null);
  assert.equal(roomLink('https://partychaos.test/alias/VNFDXS https://partychaos.test/alias/ABCDEF'), null);
  assert.match(roomLink('Пойдём играть https://partychaos.test/alias/VNFDXS').caption, /Пойдём играть/);
});

test('a pasted room URL persists as the same invite card in direct and clan history', async () => {
  const { a, b, clan } = await fixture();
  const direct = await sendMessage(prisma, a.id, b.id, 'https://partychaos.test/alias/VNFDXS');
  assert.equal(direct.success, true); assert.equal(direct.message.type, 'game_invite');
  assert.equal(direct.message.metadata.gameType, 'alias');
  const history = await getMessagesByPartner(prisma, b.id, a.id);
  assert.equal(history.messages[0].metadata.roomCode, 'VNFDXS');
  const group = await sendClanMessage(prisma, a.id, clan.id, 'https://partychaos.test/alias/VNFDXS');
  assert.equal(group.success, true); assert.equal(group.message.type, 'game_invite');
  assert.equal((await getClanMessages(prisma, b.id, clan.id)).messages[0].metadata.roomCode, 'VNFDXS');
});

test('replies resolve only inside the same authorized conversation or group', async () => {
  const { a, b, c, clan } = await fixture();
  const original = await sendMessage(prisma, a.id, b.id, 'Исходное сообщение');
  const reply = await sendMessage(prisma, b.id, a.id, 'Ответ', 'text', null, { replyToId: original.message.id });
  assert.equal(reply.message.replyTo.content, 'Исходное сообщение');
  assert.equal(reply.message.replyTo.nickname, 'Автор');
  const foreign = await sendMessage(prisma, a.id, c.id, 'Чужой чат', 'text', null, { replyToId: original.message.id });
  assert.equal(foreign.success, false);
  const group = await sendClanMessage(prisma, a.id, clan.id, 'Групповое сообщение');
  assert.equal((await sendClanMessage(prisma, b.id, clan.id, 'Ответ группе', { replyToId: group.message.id })).success, true);
  assert.equal((await sendClanMessage(prisma, b.id, clan.id, 'Нельзя подменить область', { replyToId: original.message.id })).success, false);
});

test('editing is author-only, keeps message position and read status, and persists across history loads', async () => {
  const { a, b, c } = await fixture();
  const sent = await sendMessage(prisma, a.id, b.id, 'До изменения');
  const readAt = new Date(); await prisma.message.update({ where: { id: sent.message.id }, data: { readAt } });
  const payload = { scope: 'direct', messageId: sent.message.id, content: 'После изменения' };
  assert.equal((await editMessage(prisma, b.id, payload)).success, false);
  assert.equal((await editMessage(prisma, c.id, payload)).success, false);
  const edited = await editMessage(prisma, a.id, payload);
  assert.equal(edited.success, true); assert.equal(edited.message.content, 'После изменения');
  assert.ok(edited.message.editedAt); assert.equal(edited.message.seq, sent.message.seq);
  assert.equal(edited.message.readAt.getTime(), readAt.getTime());
  assert.equal((await getMessagesByPartner(prisma, b.id, a.id)).messages[0].content, 'После изменения');
  assert.equal((await editMessage(prisma, a.id, { ...payload, content: ' ' })).success, false);
  assert.equal((await editMessage(prisma, a.id, { ...payload, content: 'x'.repeat(2001) })).success, false);
});

test('deletion redacts content, reply previews, conversation previews and unread counts', async () => {
  const { a, b, c } = await fixture();
  const sent = await sendMessage(prisma, a.id, b.id, 'Скрываемый текст');
  const payload = { scope: 'direct', messageId: sent.message.id };
  assert.equal((await deleteMessage(prisma, b.id, payload)).success, false);
  assert.equal((await deleteMessage(prisma, c.id, payload)).success, false);
  assert.equal(await getUnreadCount(prisma, b.id), 1);
  const removed = await deleteMessage(prisma, a.id, payload);
  assert.equal(removed.message.content, ''); assert.equal(removed.message.type, 'deleted');
  assert.equal(await getUnreadCount(prisma, b.id), 0);
  assert.equal((await getConversations(prisma, b.id)).conversations[0].lastMessage.content, 'Сообщение удалено');
  assert.equal((await editMessage(prisma, a.id, { ...payload, content: 'Восстановить через edit' })).success, false);
  assert.equal((await deleteMessage(prisma, a.id, payload)).success, true);
  assert.equal((await forwardMessage(prisma, a.id, { ...payload, target: { kind: 'user', id: c.id } })).success, false);
  const original = await sendMessage(prisma, a.id, b.id, 'Удаляем цитату');
  await sendMessage(prisma, b.id, a.id, 'Ответ', 'text', null, { replyToId: original.message.id });
  await deleteMessage(prisma, a.id, { scope: 'direct', messageId: original.message.id });
  const reply = (await getMessagesByPartner(prisma, b.id, a.id)).messages.at(-1);
  assert.equal(reply.replyTo.content, 'Сообщение удалено');
});

test('forwarding preserves attribution and invite data without copying private reply links', async () => {
  const { a, b, c, clan } = await fixture();
  const sent = await sendMessage(prisma, a.id, b.id, 'Пересылаемый текст');
  const payload = { scope: 'direct', messageId: sent.message.id, target: { kind: 'user', id: c.id } };
  assert.equal((await forwardMessage(prisma, c.id, payload)).success, false);
  const forwarded = await forwardMessage(prisma, b.id, payload);
  assert.equal(forwarded.success, true); assert.equal(forwarded.message.senderId, b.id);
  assert.equal(forwarded.message.forwardedFrom, 'Автор'); assert.equal(forwarded.message.replyToId, null);
  assert.equal((await editMessage(prisma, b.id, { scope: 'direct', messageId: forwarded.message.id, content: 'Подмена цитаты' })).success, false);
  const invite = await sendMessage(prisma, a.id, b.id, 'https://partychaos.test/alias/VNFDXS');
  const groupForward = await forwardMessage(prisma, b.id, { scope: 'direct', messageId: invite.message.id, target: { kind: 'clan', id: clan.id } });
  assert.equal(groupForward.message.type, 'game_invite'); assert.equal(groupForward.message.metadata.roomCode, 'VNFDXS');
  await prisma.blockedUser.create({ data: { userId: c.id, blockedId: b.id } });
  assert.equal((await forwardMessage(prisma, b.id, payload)).success, false);
});

test('group membership and moderation rules protect edit, delete, forward and participant data', async () => {
  const { a, b, c, clan } = await fixture();
  const sent = await sendClanMessage(prisma, a.id, clan.id, 'Сообщение группы');
  const payload = { scope: 'clan', messageId: sent.message.id };
  assert.equal((await groupInfo(prisma, c.id, clan.id)).success, false);
  assert.equal((await deleteMessage(prisma, b.id, payload)).success, false);
  assert.equal((await forwardMessage(prisma, c.id, { ...payload, target: { kind: 'user', id: a.id } })).success, false);
  await prisma.clanMember.updateMany({ where: { clanId: clan.id, userId: b.id }, data: { role: 'moderator' } });
  assert.equal((await editMessage(prisma, b.id, { ...payload, content: 'Чужой текст' })).success, false);
  assert.equal((await deleteMessage(prisma, b.id, payload)).success, true);
  await prisma.user.update({ where: { id: b.id }, data: { onlineStatus: 'invisible', currentGameType: 'alias', currentRoomCode: 'HIDDEN' } });
  const info = await groupInfo(prisma, a.id, clan.id);
  const member = info.members.find(item => item.user.id === b.id);
  assert.equal(info.canInvite, true); assert.equal(member.user.email, undefined);
  assert.equal(member.user.onlineStatus, 'offline'); assert.equal(member.user.currentRoomCode, null);
});

test('group read checks require every other current participant and never move a read cursor backwards', async () => {
  const { a, b, c, clan } = await fixture();
  const sent = await sendClanMessage(prisma, a.id, clan.id, 'Проверяем прочтение');
  assert.equal(sent.message.readAt, null);
  assert.equal((await readGroupUpTo(prisma, c.id, { clanId: clan.id, messageId: sent.message.id })).success, false);
  const seen = await readGroupUpTo(prisma, b.id, { clanId: clan.id, messageId: sent.message.id });
  assert.ok(seen.messages[0].readAt);
  assert.equal((await readGroupUpTo(prisma, b.id, { clanId: clan.id, messageId: sent.message.id })).changed, false);
  const after = await sendClanMessage(prisma, a.id, clan.id, 'Следующее сообщение');
  assert.equal(after.message.readAt, null);
});

test('socket actions require authentication and broadcast only to the authorized participants', async () => {
  const { a, b, c } = await fixture();
  const sent = await sendMessage(prisma, a.id, b.id, 'Доступный текст');
  const handlers = new Map(), emitted = [];
  const socket = { data: {}, on: (event, handler) => handlers.set(event, handler) };
  registerChatActions(socket, prisma, (userId, event, data) => emitted.push({ userId, event, data }));
  const invoke = (event, payload) => new Promise(resolve => handlers.get(event)(payload, resolve));
  const payload = { scope: 'direct', messageId: sent.message.id, content: 'Изменение' };
  assert.equal((await invoke('chat:message:edit', payload)).success, false);
  socket.data.userId = c.id;
  assert.equal((await invoke('chat:message:edit', payload)).success, false);
  socket.data.userId = a.id;
  assert.equal((await invoke('chat:message:edit', payload)).success, true);
  assert.deepEqual(new Set(emitted.map(item => item.userId)), new Set([a.id, b.id]));
  assert.ok(emitted.every(item => !item.data.message.conversation));
});
