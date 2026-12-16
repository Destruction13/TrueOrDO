import { profileSnapshots } from "./socketReadCache.js";

export const SOCIAL_GAMES = {
  alias: { name: "Alias", cover: "/covers/Alias.jpg" },
  tod: { name: "Правда или действие", cover: "/covers/TruthOrDare.jpg" },
  "truth-or-dare": { name: "Правда или действие", cover: "/covers/TruthOrDare.jpg" },
  codenames: { name: "Codenames", cover: "/covers/Codenames.jpg" },
  emotional: { name: "Эмоциональный интеллект", cover: "/covers/Emotional.jpg" },
};

export const PRESENCE_LABELS = {
  online: "В сети", in_game: "В игре", idle: "Отошёл",
  dnd: "Не беспокоить", invisible: "Невидимый", offline: "Не в сети",
};

export function socialRequest(socket, event, payload = {}, timeout = 8000) {
  return new Promise((resolve, reject) => {
    if (!socket || socket.connected === false) {
      reject(new Error("Нет соединения. Дождитесь подключения и повторите."));
      return;
    }
    const timer = setTimeout(() => reject(new Error("Сервер не ответил. Попробуйте ещё раз.")), timeout);
    socket.emit(event, payload, result => {
      clearTimeout(timer);
      if (result?.success || result?.ok) {
        if (/^friends:(request:(send|accept|reject|cancel)|remove|block|unblock)$/.test(event) || event === "social:status:set") profileSnapshots.clear(socket);
        resolve(result);
      }
      else reject(new Error(result?.error || "Не удалось выполнить действие. Попробуйте ещё раз."));
    });
  });
}

export function socialUser(user = {}) {
  return {
    ...user,
    id: String(user.id || user.userId || user.odlerId || ""),
    nickname: user.nickname || "Игрок",
    avatarUrl: user.avatarUrl || user.avatar || null,
    onlineStatus: user.onlineStatus || "offline",
    kind: "user",
  };
}

export function mergeSocialContacts(friends, conversations) {
  const map = new Map(friends.map(friend => {
    const user = socialUser(friend);
    return [user.id, { ...user, isFriend: true, unreadCount: 0 }];
  }));
  for (const conversation of conversations) {
    if (!conversation.partner) continue;
    const partner = socialUser(conversation.partner);
    if (!partner.id) continue;
    map.set(partner.id, {
      ...partner, ...map.get(partner.id),
      conversationId: conversation.id,
      lastMessage: conversation.lastMessage,
      lastMessageAt: conversation.lastMessageAt,
      unreadCount: conversation.unreadCount || 0,
      isBlocked: Boolean(conversation.isBlocked),
    });
  }
  return [...map.values()];
}

export function presenceText(user) {
  if (user.onlineStatus === "invisible") return PRESENCE_LABELS.offline;
  if (user.onlineStatus !== "offline" && SOCIAL_GAMES[user.currentGameType]) return `В игре: ${SOCIAL_GAMES[user.currentGameType].name}`;
  if (user.onlineStatus === "in_game") return "В игре";
  return PRESENCE_LABELS[user.onlineStatus] || PRESENCE_LABELS.offline;
}

export function friendGroups(contacts) {
  return [
    { id: "in_game", label: "В игре", users: contacts.filter(u => u.onlineStatus === "in_game") },
    { id: "online", label: "В сети", users: contacts.filter(u => ["online", "idle", "dnd"].includes(u.onlineStatus)) },
    { id: "offline", label: "Не в сети", users: contacts.filter(u => !["online", "idle", "dnd", "in_game"].includes(u.onlineStatus)) },
  ].map(group => ({ ...group, users: group.users.sort((a, b) => a.nickname.localeCompare(b.nickname, "ru")) }));
}

export function activeSocialGame(pathname, search = "") {
  const [type, room] = pathname.split("/").filter(Boolean);
  const query = new URLSearchParams(search);
  const code = room || query.get("code") || query.get("room");
  return SOCIAL_GAMES[type] && /^[a-z0-9]{4,12}$/i.test(code || "")
    ? { type: type === "truth-or-dare" ? "tod" : type, code, ...SOCIAL_GAMES[type] }
    : null;
}

export function socialGamePath(type, code) {
  if (!SOCIAL_GAMES[type] || !/^[a-z0-9]{4,12}$/i.test(code || "")) return null;
  return `/${type === "tod" ? "truth-or-dare" : type}/${code}`;
}

export function mergeMessages(current, incoming) {
  const map = new Map([...current, ...incoming].map(message => [message.id, message]));
  return [...map.values()].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt) || (a.seq || 0) - (b.seq || 0));
}

export function readSocialStorage(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}

export function writeSocialStorage(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage can be disabled. */ }
}

