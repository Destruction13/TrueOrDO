/**
 * Модуль статистики и достижений
 * Обновляет UserGameStats и проверяет разблокировку достижений
 */

const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
const { ensureAchievementCatalog } = require("./achievements/catalog");
const { tierDefinitions, conditionMet, serializeAchievement, grantAchievementTier, parseCustom } = require("./achievements/progression");

const userWork = new Map();
async function serializeUserWork(key, task) {
  const previous = userWork.get(key) || Promise.resolve();
  const work = previous.catch(() => {}).then(task);
  userWork.set(key, work);
  try { return await work; } finally { if (userWork.get(key) === work) userWork.delete(key); }
}
function emitUserEvent(io, userId, event, payload) {
  if (!io) return;
  // Authenticated sockets are already tagged by the session middleware.
  for (const socket of io.sockets?.sockets?.values?.() || []) {
    if (socket.data?.userId === userId) io.to(socket.id).emit(event, payload);
  }
}
function emitAchievement(io, userId, achievement) {
  emitUserEvent(io, userId, "achievement:unlocked", { userId, achievement });
}
async function emitProgressionSnapshot(userId, io) {
  if (!io) return;
  const user = await prisma.user.findUnique({where:{id:userId},select:{id:true,xp:true,level:true}});
  if (user) emitUserEvent(io,userId,"user:profile:updated",user);
}

// ============================================
// ОТСЛЕЖИВАНИЕ ВРЕМЕНИ В ИГРЕ
// ============================================

// Map для хранения времени входа игроков: { visitorId_gameType -> joinedAt timestamp }
const playerJoinTimes = new Map();

/**
 * Запомнить время входа игрока в комнату и обновить streak
 * @param {string} visitorId - ID посетителя
 * @param {string} gameType - Тип игры (tod, alias, emotional, codenames)
 */
function recordPlayerJoin(visitorId, gameType) {
  if (!visitorId) return;
  const key = `${visitorId}_${gameType}`;
  if (!playerJoinTimes.has(key)) {
    playerJoinTimes.set(key, Date.now());
    console.log(`[Stats] Player joined ${gameType}:`, visitorId);
    // Обновляем streak при входе в игру
    updateLoginStreak(visitorId);
  }
}

/**
 * Обновить streak (дни подряд) для пользователя при входе в игру
 * @param {string} visitorId - ID посетителя
 */
async function updateLoginStreak(visitorId) {
  if (!visitorId) return;
  
  try {
    // Находим пользователя по visitorId
    const user = await prisma.user.findFirst({
      where: { visitorId },
      select: { id: true, lastLoginDate: true, loginStreak: true }
    });
    
    if (!user) return;
    
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const lastLogin = user.lastLoginDate ? new Date(user.lastLoginDate) : null;
    
    if (lastLogin) {
      const lastLoginDay = new Date(lastLogin.getFullYear(), lastLogin.getMonth(), lastLogin.getDate());
      const diffDays = Math.floor((today - lastLoginDay) / (1000 * 60 * 60 * 24));
      
      if (diffDays === 0) {
        // Уже был вход сегодня — не меняем streak
        return;
      } else if (diffDays === 1) {
        // Вход на следующий день — увеличиваем streak
        const newStreak = (user.loginStreak || 0) + 1;
        await prisma.user.update({
          where: { id: user.id },
          data: { 
            loginStreak: newStreak,
            lastLoginDate: now
          }
        });
        console.log(`[Stats] Login streak updated for user ${user.id}: ${newStreak} days`);
      } else {
        // Пропущен день — сбрасываем streak на 1
        await prisma.user.update({
          where: { id: user.id },
          data: { 
            loginStreak: 1,
            lastLoginDate: now
          }
        });
        console.log(`[Stats] Login streak reset for user ${user.id}: 1 day`);
      }
    } else {
      // Первый вход
      await prisma.user.update({
        where: { id: user.id },
        data: { 
          loginStreak: 1,
          lastLoginDate: now
        }
      });
      console.log(`[Stats] First login streak for user ${user.id}: 1 day`);
    }
  } catch (error) {
    console.error("[Stats] Login streak update error:", error);
  }
}

/**
 * Записать время игры при выходе игрока из комнаты
 * @param {string} visitorId - ID посетителя
 * @param {string} gameType - Тип игры (tod, alias, emotional, codenames)
 * @param {Object} io - Socket.IO инстанс (опционально)
 * @param {number} gameStartedAt - Время начала игры из комнаты (fallback для переподключений)
 */
async function recordPlayerLeave(visitorId, gameType, io = null, gameStartedAt = null) {
  if (!visitorId) return;
  
  const key = `${visitorId}_${gameType}`;
  let joinedAt = playerJoinTimes.get(key);
  
  // Fallback: если нет записи в Map (после перезапуска сервера или переподключения),
  // используем gameStartedAt из комнаты как время начала отсчёта
  if (!joinedAt && gameStartedAt) {
    joinedAt = gameStartedAt;
    console.log(`[Stats] Player leave - using gameStartedAt as fallback for ${gameType}:`, visitorId);
  }
  
  if (!joinedAt) {
    console.log(`[Stats] Player leave - no join time found for ${gameType}:`, visitorId);
    return;
  }
  
  const timePlayed = Math.floor((Date.now() - joinedAt) / 1000); // в секундах
  playerJoinTimes.delete(key);
  
  console.log(`[Stats] Player left ${gameType}:`, visitorId, `- timePlayed: ${timePlayed}s`);
  
  if (timePlayed < 5) {
    // Игнорируем очень короткие сессии (менее 5 секунд)
    return;
  }
  
  try {
    await updateUserStats(visitorId, gameType, { timePlayed }, io);
  } catch (e) {
    console.error(`[Stats] Error recording time for ${gameType}:`, e);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// ОБНОВЛЕНИЕ СТАТИСТИКИ
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Обновить статистику пользователя после события в игре
 * @param {string} visitorId - ID посетителя (visitorId игрока)
 * @param {string} gameType - Тип игры: "tod" | "alias" | "codenames" | "emotional"
 * @param {Object} updates - Обновления статистики
 * @param {number} [updates.gamesPlayed] - Количество сыгранных игр (инкремент)
 * @param {number} [updates.gamesWon] - Количество побед (инкремент)
 * @param {number} [updates.timePlayed] - Время игры в секундах (инкремент)
 * @param {Object} [updates.customStats] - Кастомные метрики для игры
 * @param {Object} io - Socket.IO инстанс для уведомлений
 * @returns {Promise<{stats: Object, newAchievements: Array}>}
 */
async function updateUserStats(visitorId, gameType, updates, io) {
  if (!visitorId) return {stats:null,newAchievements:[]};
  const user = await prisma.user.findFirst({where:{visitorId},select:{id:true}});
  if (!user) return {stats:null,newAchievements:[]};
  return updateUserStatsById(user.id,gameType,updates,io);
}

/**
 * Обновить статистику по playerId из Player или AliasPlayer модели
 * Ищет связанного User напрямую по visitorId в User
 */
async function updateStatsForPlayer(playerId, gameType, updates, io) {
  try {
    // Сначала пробуем найти Player (ToD)
    let player = await prisma.player.findUnique({
      where: { id: playerId },
      select: { visitorId: true }
    });

    let visitorId = player?.visitorId;

    // Если не нашли Player, пробуем AliasPlayer
    if (!player) {
      const aliasPlayer = await prisma.aliasPlayer.findUnique({
        where: { id: playerId },
        select: { visitorId: true }
      });
      visitorId = aliasPlayer?.visitorId;
    }

    if (!visitorId) {
      console.log("[Stats] No visitorId for player:", playerId);
      return { stats: null, newAchievements: [] };
    }

    // Пробуем найти пользователя по точному совпадению visitorId
    let user = await prisma.user.findFirst({
      where: { visitorId },
      select: { id: true }
    });

    // Если не нашли, пробуем найти по глобальному visitorId
    // (игроки Alias используют av_ prefix, а User хранит u_ prefix)
    // Ищем сессию с этим visitorId в data
    if (!user) {
      // Попробуем найти пользователя через сессию, содержащую этот visitorId
      const session = await prisma.session.findFirst({
        where: {
          data: { contains: visitorId }
        },
        select: { userId: true },
        orderBy: { createdAt: "desc" }
      });
      
      if (session?.userId) {
        user = { id: session.userId };
        console.log("[Stats] Found user via session for visitorId:", visitorId);
      }
    }

    if (!user) {
      console.log("[Stats] User not found for visitorId:", visitorId);
      return { stats: null, newAchievements: [] };
    }

    // Используем updateUserStatsById напрямую (включая currentTurn)
    return await updateUserStatsById(user.id, gameType, updates, io);
  } catch (error) {
    console.error("[Stats] Error updating stats for player:", error);
    return { stats: null, newAchievements: [] };
  }
}

/**
 * Обновить статистику пользователя по userId напрямую
 */
async function updateUserStatsById(userId, gameType, updates, io) {
  if (!userId) return {stats:null,newAchievements:[]};
  return serializeUserWork(`stats:${userId}`, async () => {
    try {
      const stats = await prisma.$transaction(async tx => {
        const existing = await tx.userGameStats.findUnique({where:{userId_gameType:{userId,gameType}}});
        const customStats = {...parseCustom(existing?.customStats)};
        for (const [key,value] of Object.entries(updates.customStats || {})) {
          if (typeof value === "number" && Number.isFinite(value)) customStats[key] = (Number(customStats[key]) || 0) + value;
          else if (typeof value !== "number") customStats[key] = value;
        }
        if (updates.currentTurn?.wordsGuessed !== undefined) customStats.bestRound = Math.max(Number(customStats.bestRound)||0,Number(updates.currentTurn.wordsGuessed)||0);
        const data = {gamesPlayed:(existing?.gamesPlayed||0)+(updates.gamesPlayed||0),gamesWon:(existing?.gamesWon||0)+(updates.gamesWon||0),timePlayed:(existing?.timePlayed||0)+(updates.timePlayed||0),customStats:JSON.stringify(customStats),lastPlayedAt:new Date()};
        return tx.userGameStats.upsert({where:{userId_gameType:{userId,gameType}},create:{userId,gameType,...data},update:data});
      });
      const newAchievements = await checkAndUnlockAchievements(userId,gameType,stats,parseCustom(stats.customStats),io,updates.currentTurn);
      return {stats,newAchievements};
    } catch(error) { console.error("[Stats] Error updating user stats:",error); return {stats:null,newAchievements:[]}; }
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// ПРОВЕРКА И РАЗБЛОКИРОВКА ДОСТИЖЕНИЙ (с поддержкой уровней)
// ═══════════════════════════════════════════════════════════════════════════

/** Check all earned tiers, including multiple thresholds crossed by one result. */
async function checkAndUnlockAchievements(userId, gameType, stats, customStats, io, currentTurn = null) {
  return serializeUserWork(`award:${userId}`, async () => {
    try {
      await ensureAchievementCatalog(prisma);
      const [earned, achievements, statsRows, user] = await Promise.all([
        prisma.userAchievement.findMany({where:{userId},select:{achievementId:true,level:true}}),
        prisma.achievement.findMany({where:{isActive:true,OR:[{gameType:null},{gameType}]}}),
        prisma.userGameStats.findMany({where:{userId}}),
        prisma.user.findUnique({where:{id:userId},select:{loginStreak:true,xp:true,level:true}}),
      ]);
      if (!user) return [];
      const levels = new Map(earned.map(row=>[row.achievementId,row.level||1]));
      const context = {statsRows,user,gameType,currentTurn};
      const results = [];
      for (const achievement of achievements) {
        const tiers = tierDefinitions(achievement), previous = levels.get(achievement.id)||0;
        for (let level=previous+1;level<=tiers.length;level+=1) {
          if (!conditionMet(achievement,level,context)) break;
          if (!await grantAchievementTier(prisma,userId,achievement,level)) break;
          const tier = tiers[level-1];
          const result = {achievement,level,isLevelUp:level>1,effectiveRarity:tier.rarity,xpReward:tier.xpReward};
          results.push(result);
          emitAchievement(io,userId,{...serializeAchievement(achievement,{level},statsRows,user),isLevelUp:level>1});
        }
      }
      if (results.length > 0) await emitProgressionSnapshot(userId,io);
      return results;
    } catch(error) { console.error("[Achievements] Error checking achievements:",error); return []; }
  });
}

async function unlockAchievementByEvent(userId, eventType, eventData, io) {
  return serializeUserWork(`award:${userId}`, async () => {
    await ensureAchievementCatalog(prisma);
    const [achievements,earned] = await Promise.all([
      prisma.achievement.findMany({where:{isActive:true}}),
      prisma.userAchievement.findMany({where:{userId},select:{achievementId:true}}),
    ]);
    const existing = new Set(earned.map(row=>row.achievementId)),results=[];
    for (const achievement of achievements) {
      if (existing.has(achievement.id) || !conditionMet(achievement,1,{eventType,eventData})) continue;
      if (!await grantAchievementTier(prisma,userId,achievement,1)) continue;
      results.push(achievement);
      emitAchievement(io,userId,serializeAchievement(achievement,{level:1}));
    }
    if (results.length > 0) await emitProgressionSnapshot(userId,io);
    return results;
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// ХЕЛПЕРЫ ДЛЯ ИГР
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Записать завершение раунда Truth or Dare
 * @param {string} playerId - ID игрока
 * @param {string} mode - "truth" или "dare"
 * @param {boolean} wasApproved - было ли задание одобрено
 * @param {Object} io - Socket.IO инстанс
 * @param {number} [roundDuration] - длительность раунда в секундах (опционально)
 */
async function recordTodRoundComplete(playerId, mode, wasApproved, io, roundDuration = 0) {
  console.log("[Stats] recordTodRoundComplete called:", { playerId, mode, wasApproved, roundDuration });
  
  const updates = {
    customStats: {
      roundsCompleted: 1 // Общее количество раундов для "Легенда вечеринки"
    },
    timePlayed: roundDuration // Добавляем время раунда к общему времени
  };

  if (mode === "truth") {
    updates.customStats.truthsCompleted = wasApproved ? 1 : 0;
    updates.customStats.truthsTotal = 1;
  } else if (mode === "dare") {
    updates.customStats.daresCompleted = wasApproved ? 1 : 0;
    updates.customStats.daresTotal = 1;
  }

  // Считаем "идеальные раунды" (без отказа) для "Абсолютный чемпион"
  if (wasApproved) {
    updates.customStats.perfectRounds = 1;
  }

  return await updateStatsForPlayer(playerId, "tod", updates, io);
}

/**
 * Записать завершение игры Truth or Dare
 * @param {string} playerId - ID игрока
 * @param {Object} io - Socket.IO инстанс
 * @param {number} [timePlayed] - время игры в секундах (опционально)
 */
async function recordTodGameComplete(playerId, io, timePlayed = 0) {
  return await updateStatsForPlayer(playerId, "tod", {
    gamesPlayed: 1,
    timePlayed: timePlayed
  }, io);
}

/**
 * Записать выход из режима "Хаос" в Truth or Dare
 */
async function recordTodChaosEscape(playerId, io) {
  return await updateStatsForPlayer(playerId, "tod", {
    customStats: {
      chaosEscapes: 1
    }
  }, io);
}

/**
 * Записать снятие статуса "Позор" в Truth or Dare
 */
async function recordTodRedemption(playerId, io) {
  return await updateStatsForPlayer(playerId, "tod", {
    customStats: {
      redemptions: 1
    }
  }, io);
}

/**
 * Записать ход в Alias
 */
async function recordAliasTurnComplete(playerId, wordsGuessed, wordsSkipped, io) {
  return updateStatsForPlayer(playerId, "alias", {
    customStats: {wordsGuessed,wordsSkipped,turnsPlayed:1},
    currentTurn: {wordsGuessed,wordsSkipped}
  }, io);
}

/**
 * Записать победу в Alias
 * @param {string} playerId - ID игрока
 * @param {boolean} won - выиграл ли игрок
 * @param {Object} io - Socket.IO инстанс
 * @param {number} [timePlayed] - время игры в секундах (опционально)
 */
async function recordAliasGameComplete(playerId, won, io, timePlayed = 0) {
  console.log("[Stats] recordAliasGameComplete called:", { playerId, won, timePlayed });
  return await updateStatsForPlayer(playerId, "alias", {
    gamesPlayed: 1,
    gamesWon: won ? 1 : 0,
    timePlayed: timePlayed
  }, io);
}

/**
 * Записать раунд в Emotional (угадывание эмоции)
 */
async function recordEmotionalRoundComplete(visitorId, guessedCorrectly, io) {
  return await updateUserStats(visitorId, "emotional", {
    customStats: {
      roundsPlayed: 1,
      correctGuesses: guessedCorrectly ? 1 : 0
    }
  }, io);
}

/**
 * Записать завершение игры Emotional
 * @param {string} visitorId - ID посетителя
 * @param {boolean} won - выиграл ли игрок
 * @param {Object} io - Socket.IO инстанс
 * @param {number} [timePlayed] - время игры в секундах (опционально)
 */
async function recordEmotionalGameComplete(visitorId, won, io, timePlayed = 0) {
  console.log("[Stats] recordEmotionalGameComplete called:", { visitorId, won, timePlayed });
  return await updateUserStats(visitorId, "emotional", {
    gamesPlayed: 1,
    gamesWon: won ? 1 : 0,
    timePlayed: timePlayed
  }, io);
}

/**
 * Записать ход в Codenames (подсказка капитана или угадывание)
 */
async function recordCodenamesRoundComplete(visitorId, role, wordsGuessed, io) {
  const customStats = {};
  
  if (role === "captain") {
    customStats.hintsGiven = 1;
  } else {
    customStats.wordsGuessed = wordsGuessed || 0;
  }
  
  return await updateUserStats(visitorId, "codenames", {
    customStats
  }, io);
}

/**
 * Записать завершение игры Codenames
 * @param {string} visitorId - ID посетителя
 * @param {boolean} won - выиграл ли игрок
 * @param {Object} io - Socket.IO инстанс
 * @param {number} [timePlayed] - время игры в секундах (опционально)
 */
async function recordCodenamesGameComplete(visitorId, won, io, timePlayed = 0) {
  return await updateUserStats(visitorId, "codenames", {
    gamesPlayed: 1,
    gamesWon: won ? 1 : 0,
    timePlayed: timePlayed
  }, io);
}

module.exports = {
  updateUserStats,
  updateUserStatsById,
  updateStatsForPlayer,
  checkAndUnlockAchievements,
  unlockAchievementByEvent,
  // Отслеживание времени в игре (вход/выход)
  recordPlayerJoin,
  recordPlayerLeave,
  updateLoginStreak,
  // Truth or Dare
  recordTodRoundComplete,
  recordTodGameComplete,
  recordTodChaosEscape,
  recordTodRedemption,
  // Alias
  recordAliasTurnComplete,
  recordAliasGameComplete,
  // Emotional
  recordEmotionalRoundComplete,
  recordEmotionalGameComplete,
  // Codenames
  recordCodenamesRoundComplete,
  recordCodenamesGameComplete
};
