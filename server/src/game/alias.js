/**
 * Alias Game Logic Module
 * Handles all Alias-specific game logic and Socket.IO events
 */

const { customAlphabet } = require("nanoid");
const { createHash, createHmac, randomUUID, timingSafeEqual } = require("node:crypto");
const { attachPlayerProfiles } = require("../social/player-profiles");

const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_CODE_LENGTH = 6;
const makeRoomCode = customAlphabet(ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH);

// In-memory state for timers and pause
const aliasTimers = new Map();
const aliasPausedRooms = new Map();
const aliasPlayerSockets = new Map();
const aliasRoundHistory = new Map(); // roomId -> [{ word, correct, timestamp }]
const aliasReviewTimers = new Map(); // roomId -> { interval, endsAt }
const aliasCyberLeaderboard = new Map(); // roomId -> [{ playerName, score, date }]
const aliasRoomActions = new Map();
const recentAliasActions = new Map();
const fallbackSecret = process.env.SESSION_SECRET || randomUUID();
const aliasHostGraceMs = 60000;

async function transferOfflineAliasHost(prisma, io, roomId) {
  const room = await prisma.aliasRoom.findUnique({ where: { id: roomId } });
  if (!room) return false;
  const host = await prisma.aliasPlayer.findUnique({ where: { id: room.hostId } });
  if (host?.connectionStatus === "online" || (host && Date.now() - new Date(host.lastSeen).getTime() < aliasHostGraceMs)) return false;
  const online = await prisma.aliasPlayer.findMany({ where: { roomId, connectionStatus: "online" }, orderBy: { joinedAt: "asc" } });
  if (!online.length) return false;
  const next = online[0];
  await prisma.aliasRoom.update({ where: { id: roomId }, data: { hostId: next.id } });
  io.to(`alias:${roomId}`).emit("alias:host:changed", { newHostId: next.id, newHostName: next.name });
  return true;
}

function createAliasSettings(difficulty) {
  return normalizeAliasSettings({ difficulty, membershipSecret: randomUUID(), gameKey: randomUUID() });
}

function aliasRejoinToken(room, playerId) {
  const settings = normalizeAliasSettings(room.settings);
  return createHmac("sha256", settings.membershipSecret || fallbackSecret)
    .update(JSON.stringify([room.id, playerId])).digest("hex");
}

function canRestoreAliasPlayer(room, player, payload, socket) {
  if (socket.data.aliasPlayerId === player.id && socket.data.aliasRoomId === room.id) return true;
  const token = payload?.rejoinToken;
  if (typeof token === "string" && /^[a-f0-9]{64}$/.test(token) &&
      timingSafeEqual(Buffer.from(aliasRejoinToken(room, player.id), "hex"), Buffer.from(token, "hex"))) return true;
  // Pre-token rooms can migrate their original browser using its stored visitor identifier.
  return !normalizeAliasSettings(room.settings).membershipSecret &&
    Boolean(player.visitorId && player.visitorId === payload?.visitorId);
}

function aliasPhaseKey(room) {
  const settings = normalizeAliasSettings(room.settings);
  return createHash("sha256").update(JSON.stringify([
    room.id, settings.gameKey, room.gameStartedAt, settings.turnNumber, settings.controlRevision,
    room.status, room.currentTeamId, room.currentExplainerId, isAliasPaused(room.id)
  ])).digest("hex").slice(0, 32);
}

function aliasWordKey(room) {
  return createHash("sha256").update(JSON.stringify([
    room.id, normalizeAliasSettings(room.settings).gameKey, room.turnStartedAt,
    room.currentWordId, room.usedWordIds
  ])).digest("hex").slice(0, 32);
}

function getAliasReceipt(key) {
  return recentAliasActions.get(key);
}

function saveAliasReceipt(key, result) {
  // Bound memory for long-lived servers, including short-lived creation requests.
  if (recentAliasActions.size >= 4096) recentAliasActions.delete(recentAliasActions.keys().next().value);
  recentAliasActions.set(key, result);
}

function newAliasGameKey() { return randomUUID(); }

// Socket handlers and timer callbacks must not score or advance the same turn concurrently.
async function withAliasRoomLock(roomId, action) {
  if (!roomId) return action();
  const previous = aliasRoomActions.get(roomId) || Promise.resolve();
  const current = previous.catch(() => {}).then(action);
  aliasRoomActions.set(roomId, current);
  try {
    return await current;
  } finally {
    if (aliasRoomActions.get(roomId) === current) aliasRoomActions.delete(roomId);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// DEFAULT SETTINGS
// ═══════════════════════════════════════════════════════════════════════════
function getDefaultAliasSettings() {
  return {
    difficulty: "normal",
    turnSeconds: 60,
    targetScore: 30,
    skipPenalty: 0, // 0 or -1

    // Победитель определяется только после того, как все команды отыграют текущий круг.
    // Здесь храним "предварительного" победителя (команда, которая первой достигла цели).
    // Финальный победитель выбирается в конце круга по максимальному счёту.
    pendingWinnerTeamId: null
  };
}

function parseSettings(raw) {
  if (!raw) return null;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return typeof raw === "object" ? raw : null;
}

function normalizeAliasSettings(raw) {
  const defaults = getDefaultAliasSettings();
  const parsed = parseSettings(raw);
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    const boundedInteger = (value, min, max, fallback) =>
      Number.isFinite(Number(value)) && value !== null && value !== ""
        ? Math.max(min, Math.min(max, Math.round(Number(value)))) : fallback;
    return {
      difficulty: ["easy", "normal", "hard"].includes(parsed.difficulty) ? parsed.difficulty : defaults.difficulty,
      turnSeconds: boundedInteger(parsed.turnSeconds, 30, 300, defaults.turnSeconds),
      targetScore: boundedInteger(parsed.targetScore, 10, 100, defaults.targetScore),
      skipPenalty: parsed.skipPenalty === -1 ? -1 : 0,
      ...(typeof parsed.membershipSecret === "string" ? { membershipSecret: parsed.membershipSecret } : {}),
      ...(typeof parsed.gameKey === "string" ? { gameKey: parsed.gameKey } : {}),
      ...(Number.isSafeInteger(parsed.turnNumber) && parsed.turnNumber > 0 ? { turnNumber: parsed.turnNumber } : {}),
      ...(Number.isSafeInteger(parsed.controlRevision) && parsed.controlRevision > 0 ? { controlRevision: parsed.controlRevision } : {}),
      ...(Array.isArray(parsed.history) ? { history: parsed.history.filter(entry =>
        typeof entry?.word === "string" && typeof entry.correct === "boolean" && Number.isFinite(entry.points)) } : {}),
      ...(Number.isFinite(parsed.reviewEndsAt) ? { reviewEndsAt: parsed.reviewEndsAt } : {}),
      ...(Number.isSafeInteger(parsed.pausedSeconds) && parsed.pausedSeconds > 0 ? { pausedSeconds: parsed.pausedSeconds } : {}),
      // Older games have no persisted cycle number.
      ...(Number.isSafeInteger(parsed.roundNumber) && parsed.roundNumber > 0 &&
          Number.isSafeInteger(parsed.lastTurnOrder) && parsed.lastTurnOrder >= 0
        ? { roundNumber: parsed.roundNumber, lastTurnOrder: parsed.lastTurnOrder } : {}),
      pendingWinnerTeamId: typeof parsed.pendingWinnerTeamId === "string" ? parsed.pendingWinnerTeamId : null
    };
  }
  return defaults;
}

function serializeSettings(raw) {
  return JSON.stringify(normalizeAliasSettings(raw));
}

// ═══════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════
async function generateAliasRoomCode(prisma) {
  let code = makeRoomCode();
  let existing = await prisma.aliasRoom.findUnique({ where: { code } });
  while (existing) {
    code = makeRoomCode();
    existing = await prisma.aliasRoom.findUnique({ where: { code } });
  }
  return code;
}

function normalizeName(name) {
  return String(name || "").trim();
}

function makeUniqueName(baseName, takenNames) {
  if (!takenNames.includes(baseName.toLowerCase())) {
    return baseName;
  }
  let index = 2;
  let candidate = `${baseName} #${index}`;
  while (takenNames.includes(candidate.toLowerCase())) {
    index += 1;
    candidate = `${baseName} #${index}`;
  }
  return candidate;
}

// ═══════════════════════════════════════════════════════════════════════════
// BUILD ROOM STATE
// ═══════════════════════════════════════════════════════════════════════════
async function buildAliasRoomState(prisma, roomId) {
  const room = await prisma.aliasRoom.findUnique({ where: { id: roomId } });
  if (!room) return null;

  const { roundNumber, lastTurnOrder, membershipSecret, gameKey, turnNumber, controlRevision, history, reviewEndsAt, pausedSeconds, ...settings } = normalizeAliasSettings(room.settings);
  if ((room.status === "playing" || room.status === "reviewing") && history && !aliasRoundHistory.has(roomId)) {
    setAliasHistory(roomId, history, room.currentTeamId);
  }
  if (room.status === "playing" && !room.turnEndsAt && pausedSeconds && !aliasPausedRooms.has(roomId)) {
    aliasPausedRooms.set(roomId, { isPaused: true, remainingWhenPaused: pausedSeconds });
  }
  const teams = await prisma.aliasTeam.findMany({
    where: { roomId },
    orderBy: { turnOrder: "asc" },
    include: { members: true }
  });
  // Не показываем игроков со статусом "left" (на случай если остались старые записи)
  const players = await prisma.aliasPlayer.findMany({
    where: { roomId, connectionStatus: { not: "left" } },
    orderBy: { joinedAt: "asc" }
  });
  await attachPlayerProfiles(prisma, players);

  const pauseState = aliasPausedRooms.get(roomId);
  const timer = aliasTimers.get(roomId);
  const review = aliasReviewTimers.get(roomId);

  return {
    room: {
      id: room.id,
      code: room.code,
      hostId: room.hostId,
      status: room.status,
      phaseKey: aliasPhaseKey(room),
      settings,
      roundNumber: roundNumber ?? null,
      currentTeamId: room.currentTeamId,
      currentExplainerId: room.currentExplainerId,
      gameStartedAt: room.gameStartedAt,
      turnStartedAt: room.turnStartedAt,
      turnEndsAt: room.turnEndsAt,
      isPaused: Boolean(pauseState?.isPaused),
      timerRemaining: pauseState?.remainingWhenPaused ?? (room.turnEndsAt
        ? Math.max(0, Math.ceil((new Date(room.turnEndsAt).getTime() - Date.now()) / 1000)) : timer?.remaining ?? null),
      reviewTimeRemaining: room.status === "reviewing" && (review?.endsAt || reviewEndsAt)
        ? Math.max(0, Math.ceil(((review?.endsAt || reviewEndsAt) - Date.now()) / 1000)) : null
    },
    teams: teams.map(t => ({
      id: t.id,
      name: t.name,
      score: t.score,
      turnOrder: t.turnOrder,
      creatorId: t.creatorId,
      members: t.members.map(m => m.id)
    })),
    players: players.map(p => ({
      id: p.id,
      name: p.name,
      avatarUrl: p.avatarUrl,
      frameSlug: p.frameSlug,
      nicknameStyle: parseSettings(p.nicknameStyle),
      teamId: p.teamId,
      isReady: p.isReady,
      isSpectator: p.isSpectator,
      connectionStatus: p.connectionStatus,
      explainOrder: p.explainOrder,
      profileUserId: p.profileUserId
    })),
    // The current word is private and is sent through alias:word:current only.
    roundHistory: room.status === "reviewing" ? getRoundHistory(roomId) : []
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// TIMER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════
function stopAliasTimer(roomId) {
  const entry = aliasTimers.get(roomId);
  if (entry) {
    clearInterval(entry.intervalId);
    aliasTimers.delete(roomId);
  }
  const wasPaused = aliasPausedRooms.has(roomId);
  aliasPausedRooms.delete(roomId);
  return wasPaused;
}

function isAliasPaused(roomId) {
  return aliasPausedRooms.get(roomId)?.isPaused || false;
}

// ═══════════════════════════════════════════════════════════════════════════
// DECK MANAGEMENT
// ═══════════════════════════════════════════════════════════════════════════
async function buildDeck(prisma, difficulty) {
  const words = await prisma.aliasWord.findMany({
    where: { difficulty, isActive: true },
    select: { id: true }
  });
  
  // Fisher-Yates shuffle
  const ids = words.map(w => w.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  
  return ids;
}

async function getNextWord(prisma, roomId) {
  const room = await prisma.aliasRoom.findUnique({ where: { id: roomId } });
  if (!room) return null;

  const savedDeck = parseSettings(room.deck);
  let deck = Array.isArray(savedDeck) ? savedDeck : [];
  const settings = normalizeAliasSettings(room.settings);

  const used = parseSettings(room.usedWordIds);
  const usedWordIds = Array.isArray(used) ? used : [];
  const lastWordId = usedWordIds.at(-1);
  // A saved deck can reference words removed, disabled or moved to another difficulty.
  for (let pass = 0; pass < 2; pass++) {
    while (deck.length) {
      const wordId = deck.shift();
      if (typeof wordId !== "string") continue;
      const word = await prisma.aliasWord.findUnique({ where: { id: wordId } });
      if (!word?.text?.trim() || word.isActive === false || word.difficulty !== settings.difficulty) continue;
      await prisma.aliasRoom.update({
        where: { id: roomId },
        data: { deck: JSON.stringify(deck), usedWordIds: JSON.stringify([...usedWordIds, wordId]), currentWordId: wordId }
      });
      return word.text;
    }
    if (pass === 0) {
      deck = await buildDeck(prisma, settings.difficulty);
      if (deck.length > 1 && deck[0] === lastWordId) deck.push(deck.shift());
    }
  }
  await prisma.aliasRoom.update({ where: { id: roomId }, data: { currentWordId: null, deck: "[]" } });
  return null;
}

// ═══════════════════════════════════════════════════════════════════════════
// TURN MANAGEMENT
// ═══════════════════════════════════════════════════════════════════════════

// Хранилище индексов объясняющих для каждой команды (teamId -> index)
const teamExplainerIndexes = new Map();

function getNextTeamAndExplainer(teams, players, currentTeamId, currentExplainerId) {
  if (teams.length === 0) return { teamId: null, explainerId: null, nextExplainerIndex: 0 };

  // Find current team index
  let teamIndex = teams.findIndex(t => t.id === currentTeamId);
  if (teamIndex === -1) teamIndex = -1;
  
  // Move to next team
  teamIndex = (teamIndex + 1) % teams.length;
  const nextTeam = teams[teamIndex];

  // Get team members sorted by explainOrder
  // НЕ фильтруем по connectionStatus - disconnected игрок тоже может быть объясняющим
  // Он просто не сможет начать ход пока не переподключится, но очередь сохраняется
  const teamMembers = players
    .filter(p => p.teamId === nextTeam.id && !p.isSpectator && p.connectionStatus !== "left")
    .sort((a, b) => a.explainOrder - b.explainOrder);

  if (teamMembers.length === 0) {
    return { teamId: nextTeam.id, explainerId: null, nextExplainerIndex: 0 };
  }

  // Получаем текущий индекс объясняющего для этой команды
  let explainerIndex = teamExplainerIndexes.get(nextTeam.id) || 0;
  
  // Убеждаемся, что индекс в пределах массива
  explainerIndex = explainerIndex % teamMembers.length;
  
  const explainerId = teamMembers[explainerIndex]?.id || null;
  
  // Увеличиваем индекс для следующего раза (циклически)
  const nextIndex = (explainerIndex + 1) % teamMembers.length;
  teamExplainerIndexes.set(nextTeam.id, nextIndex);

  return {
    teamId: nextTeam.id,
    explainerId,
    nextExplainerIndex: nextIndex
  };
}

// Сброс индексов объясняющих (при сбросе игры)
function resetExplainerIndexes(roomTeamIds) {
  if (roomTeamIds) {
    roomTeamIds.forEach(id => teamExplainerIndexes.delete(id));
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// ROUND HISTORY
// ═══════════════════════════════════════════════════════════════════════════

// Хранилище ID команды для текущего раунда (для корректировки очков после хода)
const aliasRoundTeamId = new Map();

function addWordToHistory(roomId, word, correct, teamId, points = correct ? 1 : 0, unanswered = false) {
  if (!aliasRoundHistory.has(roomId)) {
    aliasRoundHistory.set(roomId, []);
  }
  // Сохраняем teamId при первом добавлении слова
  if (teamId && !aliasRoundTeamId.has(roomId)) {
    aliasRoundTeamId.set(roomId, teamId);
  }
  aliasRoundHistory.get(roomId).push({
    word,
    correct,
    points,
    unanswered,
    timestamp: Date.now()
  });
}

function getRoundHistory(roomId) {
  return aliasRoundHistory.get(roomId) || [];
}

function getAliasProgress(roomId) {
  return getRoundHistory(roomId).map(({ correct, points, unanswered }) => ({ correct, points, unanswered }));
}

function getRoundTeamId(roomId) {
  return aliasRoundTeamId.get(roomId) || null;
}

function setAliasHistory(roomId, history, teamId) {
  aliasRoundHistory.set(roomId, history);
  if (teamId) aliasRoundTeamId.set(roomId, teamId);
}

function clearRoundHistory(roomId) {
  aliasRoundHistory.delete(roomId);
  aliasRoundTeamId.delete(roomId);
}

function updateWordInHistory(roomId, index, correct, points) {
  const history = aliasRoundHistory.get(roomId);
  if (history && history[index]) {
    history[index].correct = correct;
    history[index].points = points ?? (correct ? 1 : 0);
    history[index].unanswered = false;
    return true;
  }
  return false;
}

// ═══════════════════════════════════════════════════════════════════════════
// CYBERRUNNER LEADERBOARD
// ═══════════════════════════════════════════════════════════════════════════

function updateCyberLeaderboard(roomId, playerName, score) {
  if (!roomId || !playerName || score <= 0) return null;
  
  if (!aliasCyberLeaderboard.has(roomId)) {
    aliasCyberLeaderboard.set(roomId, []);
  }
  
  const leaderboard = aliasCyberLeaderboard.get(roomId);
  
  // Проверяем, есть ли уже лучший результат этого игрока
  const existingBetterOrEqual = leaderboard.find(
    e => e.playerName === playerName && e.score >= score
  );
  
  if (existingBetterOrEqual) {
    return leaderboard; // Не добавляем если уже есть лучший результат
  }
  
  // Удаляем предыдущие худшие результаты этого игрока
  const filtered = leaderboard.filter(
    e => e.playerName !== playerName || e.score > score
  );
  
  // Добавляем новый результат
  filtered.push({
    playerName,
    score,
    date: Date.now()
  });
  
  // Сортируем по очкам и храним топ-20
  const updated = filtered
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);
  
  aliasCyberLeaderboard.set(roomId, updated);
  
  return updated;
}

function getCyberLeaderboard(roomId) {
  return aliasCyberLeaderboard.get(roomId) || [];
}

function clearCyberLeaderboard(roomId) {
  aliasCyberLeaderboard.delete(roomId);
}

// ═══════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════
function drawAliasTeams(players, teams) {
  const shuffled = [...players];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const groups = teams.map(() => []);
  shuffled.forEach((player, i) => groups[i % teams.length].push(player));

  // A repeat draw should change partners when a different grouping is possible.
  // Merely exchanging whole teams would give everyone the same partners.
  const oldSizes = new Map();
  for (const player of players) oldSizes.set(player.teamId, (oldSizes.get(player.teamId) || 0) + 1);
  const samePartners = groups.every(group => !group.length || (
    group[0].teamId && oldSizes.get(group[0].teamId) === group.length &&
    group.every(player => player.teamId === group[0].teamId)
  ));
  if (samePartners && (groups[0].length > 1 || groups.every((group, i) => group.every(player => player.teamId === teams[i].id)))) {
    [groups[0][0], groups[1][0]] = [groups[1][0], groups[0][0]];
  }
  return groups;
}

async function shuffleAliasTeams(prisma, roomId, playerId) {
  const result = await prisma.$transaction(async tx => {
    const room = await tx.aliasRoom.findUnique({ where: { id: roomId } });
    if (!room) return { error: "Комната не найдена" };
    if (room.hostId !== playerId) return { error: "Только ведущий может перемешивать команды" };
    if (room.status !== "lobby" || room.gameStartedAt) return { error: "Перемешивание доступно только до начала игры" };

    const players = await tx.aliasPlayer.findMany({
      where: { roomId, connectionStatus: { not: "left" }, isSpectator: false },
      orderBy: [{ joinedAt: "asc" }, { id: "asc" }]
    });
    if (players.length < 2) return { error: "Для жеребьёвки нужны хотя бы два игрока." };
    const teams = await tx.aliasTeam.findMany({ where: { roomId }, orderBy: { turnOrder: "asc" } });
    let number = 1;
    while (teams.length < 2) {
      while (teams.some(team => team.name === `Команда ${number}`)) number++;
      teams.push(await tx.aliasTeam.create({ data: {
        roomId, creatorId: playerId, name: `Команда ${number++}`, turnOrder: (teams.at(-1)?.turnOrder ?? -1) + 1
      } }));
    }

    const groups = drawAliasTeams(players, teams);
    const destinations = new Map();
    groups.forEach((group, i) => group.forEach(player => destinations.set(player.id, i)));
    const nextOrder = teams.map(() => 0);
    for (const player of players) {
      const i = destinations.get(player.id);
      await tx.aliasPlayer.update({
        where: { id: player.id },
        data: { teamId: teams[i].id, isReady: false, explainOrder: nextOrder[i]++ }
      });
    }
    await tx.aliasRoom.update({
      where: { id: roomId },
      data: { currentTeamId: null, currentExplainerId: null, turnStartedAt: null, turnEndsAt: null }
    });
    return { teamIds: teams.map(team => team.id) };
  });
  if (result.error) return result;
  resetExplainerIndexes(result.teamIds);
  return { ok: true };
}

module.exports = {
  transferOfflineAliasHost, aliasHostGraceMs,
  createAliasSettings, aliasRejoinToken, canRestoreAliasPlayer, aliasPhaseKey, aliasWordKey,
  getAliasReceipt, saveAliasReceipt, newAliasGameKey,
  withAliasRoomLock,
  shuffleAliasTeams,
  getDefaultAliasSettings,
  normalizeAliasSettings,
  serializeSettings,
  generateAliasRoomCode,
  normalizeName,
  makeUniqueName,
  buildAliasRoomState,
  stopAliasTimer,
  isAliasPaused,
  buildDeck,
  getNextWord,
  getNextTeamAndExplainer,
  resetExplainerIndexes,
  addWordToHistory,
  getRoundHistory,
  getAliasProgress,
  setAliasHistory,
  getRoundTeamId,
  clearRoundHistory,
  updateWordInHistory,
  updateCyberLeaderboard,
  getCyberLeaderboard,
  clearCyberLeaderboard,
  aliasTimers,
  aliasPausedRooms,
  aliasPlayerSockets,
  aliasReviewTimers
};
