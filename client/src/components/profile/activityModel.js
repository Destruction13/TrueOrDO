import { games } from "../../data/games.js";

const DAY = 86400000;
const names = new Map(games.map(game => [game.id === "truth-or-dare" ? "tod" : game.id, game]));
export const activityGameType = value => value === "truth-or-dare" ? "tod" : value;
const number = value => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;
function detailsOf(value) {
  if (value && typeof value === "object") return value;
  try { return JSON.parse(value || "{}") || {}; } catch { return {}; }
}
function timestamp(value) {
  const time = new Date(value).getTime();
  return value && Number.isFinite(time) ? time : null;
}
export function activityImage(value) {
  return typeof value === "string" && (/^\/(?!\/)/.test(value) || /^https?:\/\//i.test(value)) ? value : null;
}

/** Canonical PartyChaos titles always win over room/player labels. */
export function activityGame(item = {}) {
  const details = detailsOf(item.details);
  const gameType = activityGameType(item.gameType || details.gameType);
  const known = names.get(gameType);
  return {
    gameType,
    title: known?.title || item.gameName || item.title || item.name || details.gameName || "Игра",
    coverUrl: activityImage(known?.image || item.coverUrl || details.coverUrl || details.imageUrl),
    path: known?.path || null,
    known: Boolean(known),
  };
}

export function currentActivity(profile = {}, source = profile.currentActivity, isSelf = false, now = Date.now()) {
  if (profile.onlineStatus === "offline" || profile.onlineStatus === "invisible" && !isSelf) return null;
  if (!source || source.isLive === false) return null;
  const game = activityGame({ ...source, gameType: source.gameType || profile.currentGameType });
  const startedAt = timestamp(source.startedAt);
  const roomCode = source.roomCode || profile.currentRoomCode || null;
  return {
    ...source, ...game, roomCode,
    startedAt: startedAt ? new Date(startedAt).toISOString() : null,
    elapsedSeconds: startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : null,
    canJoin: !isSelf && source.canJoin === true && game.known && /^[a-z0-9]{4,12}$/i.test(roomCode || ""),
  };
}

/** Group only real sessions in the last 30 days; never fabricate popular/new badges. */
export function recentActivity(items = [], now = Date.now()) {
  const groups = new Map();
  for (const item of items) {
    const playedAt = timestamp(item.playedAt || item.endedAt || item.createdAt);
    if (!playedAt || playedAt < now - 30 * DAY || playedAt > now + 60000) continue;
    if (item.activityType && !["played", "playing", "game", "session"].includes(item.activityType)) continue;
    const game = activityGame(item);
    const key = game.known ? game.gameType : `${game.gameType || "external"}:${game.title.toLocaleLowerCase("ru-RU")}`;
    const details = detailsOf(item.details);
    const suppliedCount = item.sessionsCount ?? item.sessionCount ?? details.sessionsCount;
    const sessionsCount = suppliedCount !== undefined ? number(suppliedCount) : 1;
    const hasDuration = item.totalDurationSeconds !== undefined || item.durationSeconds !== undefined || item.duration !== undefined && item.duration !== null;
    const durationSeconds = item.totalDurationSeconds !== undefined ? number(item.totalDurationSeconds)
      : item.durationSeconds !== undefined ? number(item.durationSeconds) : number(item.duration) * 60;
    const previous = groups.get(key);
    if (previous) {
      previous.sessionsCount += sessionsCount;
      previous.totalDurationSeconds += durationSeconds;
      previous.hasDuration ||= hasDuration;
      if (playedAt > previous.timestamp) Object.assign(previous, { ...game, playedAt: new Date(playedAt).toISOString(), timestamp: playedAt });
    } else {
      groups.set(key, { ...game, key, id: item.id || key, playedAt: new Date(playedAt).toISOString(), timestamp: playedAt,
        sessionsCount, totalDurationSeconds: durationSeconds, hasDuration });
    }
  }
  return [...groups.values()].sort((a, b) => b.timestamp - a.timestamp);
}

export function relativeActivityTime(value, now = Date.now()) {
  const time = timestamp(value);
  if (!time) return "";
  const minutes = Math.max(0, Math.floor((now - time) / 60000));
  if (minutes < 1) return "Только что";
  if (minutes < 60) return `${minutes} мин. назад`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ч. назад`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "Вчера" : `${days} д. назад`;
}

export function activityDuration(seconds) {
  if (!Number.isFinite(Number(seconds)) || seconds === null) return null;
  if (seconds < 60) return "меньше минуты";
  const minutes = Math.floor(seconds / 60), hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} ч${minutes % 60 ? ` ${minutes % 60} мин` : ""}` : `${minutes} мин`;
}
export function activitySessionCount(value) {
  const count = number(value);
  const mod = count % 100, last = count % 10;
  const label = mod >= 11 && mod <= 14 ? "сеансов" : last === 1 ? "сеанс" : last >= 2 && last <= 4 ? "сеанса" : "сеансов";
  return `${count.toLocaleString("ru-RU")} ${label}`;
}
