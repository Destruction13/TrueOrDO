const { sendMessage, getUnreadCount } = require("./messages");
const { sendClanMessage, isContentClean, areLinksAllowed } = require("./clans");
const { toPublicUser } = require("./userPublic");
const { hydrateMessages, parseMetadata, roomLink } = require("./chat-message-model");

const senderInclude = { sender: { select: { id: true, nickname: true, avatarUrl: true } } };
const failure = error => ({ success: false, error });

async function accessibleMessage(prisma, userId, scope, messageId) {
  if (!["direct", "clan"].includes(scope) || typeof messageId !== "string" || messageId.length > 100) return null;
  const repository = scope === "clan" ? prisma.clanMessage : prisma.message;
  const message = await repository.findUnique({ where: { id: messageId }, include: { ...senderInclude, ...(scope === "direct" ? { conversation: true } : {}) } });
  if (!message) return null;
  if (scope === "direct") {
    if (![message.conversation.participant1Id, message.conversation.participant2Id].includes(userId)) return null;
    return { message, repository, conversation: message.conversation };
  }
  const membership = await prisma.clanMember.findFirst({ where: { clanId: message.clanId, userId } });
  return membership ? { message, repository, membership } : null;
}

async function editMessage(prisma, userId, { scope, messageId, content }) {
  return prisma.$transaction(async tx => {
    const access = await accessibleMessage(tx, userId, scope, messageId);
    if (!access) return failure("Сообщение недоступно.");
    const { message } = access;
    if (message.senderId !== userId || message.deletedAt || (message.type || "text") !== "text" || message.forwardedFrom) return failure("Можно редактировать только свои текстовые сообщения.");
    const limit = scope === "clan" ? 1000 : 2000;
    if (typeof content !== "string" || !content.trim() || content.length > limit) return failure(`Введите сообщение до ${limit} символов.`);
    const link = roomLink(content);
    if (scope === "clan" && (!isContentClean(content) || (!link && !areLinksAllowed(content)))) return failure("Сообщение не соответствует правилам группового чата.");
    if (scope === "direct") {
      const peer = access.conversation.participant1Id === userId ? access.conversation.participant2Id : access.conversation.participant1Id;
      if (await tx.blockedUser.findFirst({ where: { OR: [{ userId, blockedId: peer }, { userId: peer, blockedId: userId }] } })) return failure("Редактирование недоступно из-за блокировки.");
    }
    const updated = await access.repository.update({ where: { id: message.id }, data: { content: content.trim(), type: link ? "game_invite" : "text", metadata: link ? JSON.stringify(link) : null, editedAt: new Date() }, include: senderInclude });
    return { success: true, scope, message: (await hydrateMessages(tx, scope, [updated]))[0] };
  });
}

async function deleteMessage(prisma, userId, { scope, messageId }) {
  return prisma.$transaction(async tx => {
    const access = await accessibleMessage(tx, userId, scope, messageId);
    if (!access) return failure("Сообщение недоступно.");
    if (access.message.senderId !== userId && !["leader", "moderator"].includes(access.membership?.role)) return failure("Нельзя удалить чужое сообщение.");
    const updated = access.message.deletedAt ? access.message : await access.repository.update({ where: { id: messageId }, data: {
      deletedAt: new Date(), ...(scope === "direct" ? { readAt: access.message.readAt || new Date() } : {}),
    }, include: senderInclude });
    return { success: true, scope, message: (await hydrateMessages(tx, scope, [updated]))[0] };
  });
}

async function forwardMessage(prisma, userId, { scope, messageId, target }) {
  const access = await accessibleMessage(prisma, userId, scope, messageId);
  if (!access || access.message.deletedAt) return failure("Сообщение для пересылки недоступно.");
  if (!target || typeof target.id !== "string" || !["user", "clan"].includes(target.kind)) return failure("Выберите чат для пересылки.");
  const source = access.message;
  if (!["text", "game_invite"].includes(source.type || "text")) return failure("Это сообщение нельзя переслать.");
  const context = { forwardedFrom: source.forwardedFrom || source.sender.nickname || "Игрок", type: source.type || "text", metadata: parseMetadata(source.metadata) };
  const result = target.kind === "clan"
    ? await sendClanMessage(prisma, userId, target.id, source.content, context)
    : await sendMessage(prisma, userId, target.id, source.content, context.type, context.metadata, context);
  return { ...result, scope: target.kind === "clan" ? "clan" : "direct", target };
}

async function groupInfo(prisma, userId, clanId) {
  if (typeof clanId !== "string") return failure("Группа не найдена.");
  const viewer = await prisma.clanMember.findFirst({ where: { clanId, userId } });
  if (!viewer) return failure("Вы не участник этой группы.");
  const members = await prisma.clanMember.findMany({ where: { clanId }, orderBy: [{ role: "asc" }, { joinedAt: "asc" }], include: { user: { select: {
    id: true, nickname: true, avatarUrl: true, onlineStatus: true, currentGameType: true, currentRoomCode: true, customization: { select: { frameAll: true } },
  } } } });
  const canInvite = ["leader", "moderator"].includes(viewer.role);
  const pending = canInvite ? await prisma.clanInvite.findMany({ where: { clanId, status: "pending", expiresAt: { gt: new Date() } }, select: { inviteeId: true } }) : [];
  return { success: true, members: members.map(member => ({ role: member.role, joinedAt: member.joinedAt, user: toPublicUser(member.user) })), total: members.length, viewerRole: viewer.role, canInvite, pendingInviteeIds: pending.map(invite => invite.inviteeId) };
}

async function readGroupUpTo(prisma, userId, { clanId, messageId }) {
  const access = await accessibleMessage(prisma, userId, "clan", messageId);
  if (!access || access.message.clanId !== clanId || access.message.deletedAt) return failure("Сообщение недоступно.");
  const date = access.message.createdAt;
  const updated = await prisma.clanMember.updateMany({ where: { id: access.membership.id, OR: [{ lastReadAt: null }, { lastReadAt: { lt: date } }] }, data: { lastReadAt: date } });
  if (!updated.count) return { success: true, changed: false };
  const latest = await prisma.clanMessage.findMany({ where: { clanId }, orderBy: { createdAt: "desc" }, take: 50 });
  const messages = await hydrateMessages(prisma, "clan", latest);
  return { success: true, changed: true, clanId, messages: messages.map(message => ({ id: message.id, readAt: message.readAt })) };
}

function registerChatActions(socket, prisma, emitToUser) {
  const emitGroup = async (clanId, event, payload) => {
    const members = await prisma.clanMember.findMany({ where: { clanId }, select: { userId: true } });
    for (const member of members) emitToUser(member.userId, event, payload);
  };
  const emitChanged = async result => {
    const { message, scope } = result;
    const payload = { scope, message, clanId: message.clanId, conversationId: message.conversationId };
    if (scope === "clan") return emitGroup(message.clanId, "chat:message:updated", payload);
    const conversation = await prisma.conversation.findUnique({ where: { id: message.conversationId } });
    for (const id of [conversation.participant1Id, conversation.participant2Id]) {
      emitToUser(id, "chat:message:updated", payload);
      if (message.deletedAt) emitToUser(id, "messages:unread:sync", { totalUnread: await getUnreadCount(prisma, id) });
    }
  };
  let count = 0, windowStart = Date.now();
  const handle = (event, action) => socket.on(event, async (payload, ack) => {
    const reply = value => { if (typeof ack === "function") ack(value); };
    if (!socket.data?.userId) return reply(failure("Войдите в аккаунт."));
    if (Date.now() - windowStart > 60000) { count = 0; windowStart = Date.now(); }
    if (++count > 120) return reply(failure("Слишком много действий. Повторите через минуту."));
    try { reply(await action(socket.data.userId, payload || {})); }
    catch (error) { console.error(`[${event}]`, error.message); reply(failure("Не удалось выполнить действие. Попробуйте ещё раз.")); }
  });
  for (const [event, action] of [["edit", editMessage], ["delete", deleteMessage]]) handle(`chat:message:${event}`, async (userId, payload) => {
    const result = await action(prisma, userId, payload);
    if (result.success) await emitChanged(result);
    return result;
  });
  handle("chat:message:forward", async (userId, payload) => {
    const result = await forwardMessage(prisma, userId, payload);
    if (result.success) {
      if (result.scope === "clan") await emitGroup(result.message.clanId, "clans:message:received", { clanId: result.message.clanId, message: result.message });
      else {
        const ignored = await prisma.ignoredUser.findUnique({ where: { userId_ignoredId: { userId: result.receiverId, ignoredId: userId } } });
        const update = { conversationId: result.conversationId, senderId: userId, message: { ...result.message, isIgnored: Boolean(ignored) } };
        emitToUser(result.receiverId, "messages:received", update);
        emitToUser(userId, "messages:received", update);
      }
    }
    return result;
  });
  handle("chat:group:info", (userId, payload) => groupInfo(prisma, userId, payload.clanId));
  handle("clans:readUpTo", async (userId, payload) => {
    const result = await readGroupUpTo(prisma, userId, payload);
    if (result.success && result.changed) await emitGroup(result.clanId, "clans:read:updated", result);
    return result;
  });
}

module.exports = { accessibleMessage, editMessage, deleteMessage, forwardMessage, groupInfo, readGroupUpTo, registerChatActions };
