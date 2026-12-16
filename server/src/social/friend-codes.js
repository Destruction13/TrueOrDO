const { randomInt } = require("node:crypto");
const { getFriendshipStatus } = require("./friends");
const { toPublicUser } = require("./userPublic");

function normalizeFriendCode(value) {
  if (typeof value !== "string" || value.length > 32) return null;
  const code = value.replace(/[\s-]/g, "");
  return /^\d{9}$/.test(code) ? code : null;
}

function formatFriendCode(code) {
  return code.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3");
}

async function issueFriendCode(prisma, userId, regenerate = false) {
  const current = await prisma.user.findUnique({ where: { id: userId }, select: { friendCode: true } });
  if (!current) throw new Error("Аккаунт не найден.");
  if (current.friendCode && !regenerate) return current.friendCode;
  for (let attempt = 0; attempt < 12; attempt++) {
    const code = String(randomInt(100000000, 1000000000));
    if (code === current.friendCode) continue;
    try {
      // Concurrent first-use/renewal requests converge on one persisted code.
      const updated = await prisma.user.updateMany({ where: { id: userId, friendCode: current.friendCode }, data: { friendCode: code } });
      if (updated.count) return code;
      const latest = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { friendCode: true } });
      if (latest.friendCode) return latest.friendCode;
    } catch (error) {
      if (error.code !== "P2002") throw error;
    }
  }
  throw new Error("Не удалось создать код. Попробуйте ещё раз.");
}

async function lookupFriendCode(prisma, userId, value) {
  const code = normalizeFriendCode(value);
  if (!code) return { success: false, error: "В коде дружбы должно быть 9 цифр." };
  const user = await prisma.user.findUnique({
    where: { friendCode: code },
    select: { id: true, nickname: true, avatarUrl: true, onlineStatus: true, customization: { select: { frameAll: true } } },
  });
  if (!user) return { success: false, error: "Игрок с таким кодом не найден. Уточните код у друга." };
  if (user.id === userId) return { success: false, error: "Это ваш код. Введите код друга." };
  const friendship = await getFriendshipStatus(prisma, userId, user.id);
  if (friendship.status.startsWith("blocked")) return { success: false, error: "Игрок с таким кодом недоступен." };
  return { success: true, user: { ...toPublicUser(user), friendshipStatus: friendship.status, requestId: friendship.requestId } };
}

const calls = new Map();
function allowCodeRequest(userId, action, limit) {
  const now = Date.now(), key = `${userId}:${action}`;
  const recent = (calls.get(key) || []).filter(time => now - time < 60000);
  if (recent.length >= limit) return false;
  calls.set(key, [...recent, now]);
  if (calls.size > 5000) for (const [entry, times] of calls) if (now - times.at(-1) > 60000) calls.delete(entry);
  return true;
}

function registerFriendCodes(socket, prisma, emitToUser) {
  for (const [event, limit] of [["get", 30], ["regenerate", 3], ["lookup", 40]]) {
    socket.on(`friends:code:${event}`, async (payload, ack) => {
      const reply = result => { if (typeof ack === "function") ack(result); };
      const userId = socket.data?.userId;
      if (!userId) return reply({ success: false, error: "Войдите в аккаунт, чтобы добавить друга." });
      if (!allowCodeRequest(userId, event, limit)) return reply({ success: false, error: "Слишком много попыток. Повторите через минуту." });
      try {
        if (event === "lookup") return reply(await lookupFriendCode(prisma, userId, payload?.code));
        const code = await issueFriendCode(prisma, userId, event === "regenerate");
        const result = { success: true, code, formattedCode: formatFriendCode(code) };
        if (event === "regenerate") emitToUser(userId, "friends:code:updated", result);
        reply(result);
      } catch (error) {
        console.error(`[friends:code:${event}]`, error.message);
        reply({ success: false, error: "Не удалось получить код дружбы. Попробуйте ещё раз." });
      }
    });
  }
}

module.exports = { normalizeFriendCode, formatFriendCode, issueFriendCode, lookupFriendCode, registerFriendCodes };
