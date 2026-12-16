const GAMES = { alias: "Alias", tod: "Правда или действие", "truth-or-dare": "Правда или действие", codenames: "Codenames", emotional: "Эмоциональный интеллект" };

function parseMetadata(value) {
  if (!value) return null;
  if (typeof value === "object") return value;
  try { return JSON.parse(value); } catch { return null; }
}

function roomLink(content, configuredOrigins = [process.env.APP_BASE_URL, process.env.CLIENT_ORIGIN]) {
  if (typeof content !== "string") return null;
  const links = content.match(/https?:\/\/[^\s<>]+/gi) || [];
  if (links.length !== 1) return null;
  const raw = links[0].replace(/[),.!?;]+$/, "");
  let url;
  try { url = new URL(raw); } catch { return null; }
  const origins = configuredOrigins.flatMap(value => String(value || "").split(",")).map(value => { try { return new URL(value.trim()).origin; } catch { return null; } });
  if (!origins.includes(url.origin)) return null;
  const match = url.pathname.match(/^\/(alias|tod|truth-or-dare|codenames|emotional)\/([a-z0-9]{4,12})\/?$/i);
  if (!match) return null;
  const gameType = match[1].toLowerCase() === "truth-or-dare" ? "tod" : match[1].toLowerCase();
  return { gameType, roomCode: match[2].toUpperCase(), gameName: GAMES[gameType], caption: content.replace(raw, "").trim() };
}

function messagePreview(message) {
  return message ? { id: message.id, senderId: message.senderId, nickname: message.sender?.nickname || "Игрок", content: message.deletedAt ? "Сообщение удалено" : message.content, type: message.deletedAt ? "deleted" : message.type || "text" } : null;
}

function publicMessage(message) {
  const { conversation, clan, ...publicFields } = message;
  return { ...publicFields, content: message.deletedAt ? "" : message.content, type: message.deletedAt ? "deleted" : message.type || "text", metadata: message.deletedAt ? null : parseMetadata(message.metadata), forwardedFrom: message.deletedAt ? null : message.forwardedFrom || null };
}

async function hydrateMessages(prisma, scope, messages) {
  if (!messages.length) return [];
  const repository = scope === "clan" ? prisma.clanMessage : prisma.message;
  const key = scope === "clan" ? "clanId" : "conversationId";
  const ids = [...new Set(messages.filter(message => !message.deletedAt && message.replyToId).map(message => message.replyToId))];
  const replies = ids.length ? await repository.findMany({ where: { id: { in: ids }, [key]: messages[0][key] }, include: { sender: { select: { id: true, nickname: true } } } }) : [];
  const replyMap = new Map(replies.map(message => [message.id, messagePreview(message)]));
  const members = scope === "clan" ? await prisma.clanMember.findMany({ where: { clanId: messages[0].clanId }, select: { userId: true, joinedAt: true, lastReadAt: true } }) : [];
  return messages.map(message => {
    const result = { ...publicMessage(message), replyTo: message.deletedAt ? null : replyMap.get(message.replyToId) || null };
    if (scope === "clan") {
      const readers = members.filter(member => member.userId !== message.senderId && member.joinedAt <= message.createdAt);
      result.readAt = readers.length && readers.every(member => member.lastReadAt && member.lastReadAt >= message.createdAt)
        ? new Date(Math.min(...readers.map(member => member.lastReadAt.getTime()))) : null;
    }
    return result;
  });
}

async function validReply(prisma, scope, groupId, replyToId) {
  if (!replyToId) return true;
  if (typeof replyToId !== "string" || replyToId.length > 100) return false;
  const repository = scope === "clan" ? prisma.clanMessage : prisma.message;
  return Boolean(await repository.findFirst({ where: { id: replyToId, [scope === "clan" ? "clanId" : "conversationId"]: groupId, deletedAt: null }, select: { id: true } }));
}

module.exports = { parseMetadata, roomLink, messagePreview, publicMessage, hydrateMessages, validReply };
