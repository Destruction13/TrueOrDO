/**
 * Profile API — серверная логика для полного профиля пользователя
 * 
 * Socket события:
 * - profile:get — получить полный профиль
 * - profile:games:update — обновить игры в профиле
 * - profile:widgets:update — обновить виджеты
 * - profile:note:set — установить заметку о пользователе
 * - profile:activity:get — получить историю активности
 * - social:biography:set — установить биографию профиля
 */

const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
const { getFriendshipStatus } = require("./friends");
const { serializeAchievement } = require("../game/achievements/progression");
const { formatActivityRecord, formatCurrentActivity } = require("./activity-model");

// ============================================
// Константы
// ============================================

const MAX_FAVORITE_GAMES = 8;
const MAX_CURRENT_GAMES = 5;
const MAX_WISHLIST_GAMES = 4;
const MAX_ACTIVITIES = 50;
const ACTIVITY_DAYS_LIMIT = 30;

// ============================================
// Хелперы
// ============================================

/**
 * Форматирует игры профиля для клиента
 */
function formatProfileGames(games) {
  return games.map(game => {
    // Парсим дополнительные данные из JSON если есть
    let extraData = {};
    try {
      extraData = JSON.parse(game.extraData || "{}");
    } catch (e) {}
    
    // Теги для current и featured
    const hasTags = game.listType === "current" || game.listType === "featured";
    
    return {
      id: game.gameId,
      name: game.name,
      coverUrl: game.coverUrl,
      icon: extraData.icon || null,
      color: extraData.color || null,
      sortOrder: game.sortOrder,
      comment: game.comment || null, // Комментарий для featured игры
      gameTags: hasTags ? {
        experience: game.experienceTag,
        rating: (() => {
          try {
            const parsed = JSON.parse(game.ratingTag);
            return Array.isArray(parsed) ? parsed : (game.ratingTag ? [game.ratingTag] : []);
          } catch {
            return game.ratingTag ? [game.ratingTag] : [];
          }
        })(),
        search: JSON.parse(game.searchTags || "[]"),
      } : undefined,
    };
  });
}

/**
 * Форматирует активность для клиента
 */
function formatActivity(activity) { return formatActivityRecord(activity); }

/** One earned achievement per slug, retaining the highest level and saved order. */
function formatProfileAchievements(achievements, statsRows = [], user = {}, catalog = []) {
  const unique = new Map();
  for (const earned of achievements) {
    const key = earned.achievement.slug || earned.achievement.id;
    const previous = unique.get(key);
    const featuredOrder = earned.isFeatured && Number.isInteger(earned.featuredOrder)
      ? earned.featuredOrder : null;
    if (!previous) {
      unique.set(key, { earned, isFeatured: !!earned.isFeatured, featuredOrder });
      continue;
    }
    if ((earned.level || 1) > (previous.earned.level || 1)) previous.earned = earned;
    previous.isFeatured ||= !!earned.isFeatured;
    if (featuredOrder !== null && (previous.featuredOrder === null || featuredOrder < previous.featuredOrder)) {
      previous.featuredOrder = featuredOrder;
    }
  }

  const all = Array.from(unique.values()).map(({ earned, isFeatured, featuredOrder }) => {
    return serializeAchievement(earned.achievement, {...earned,isFeatured,featuredOrder}, statsRows, user);

  });
  all.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) ||
    (a.isFeatured ? (a.featuredOrder ?? Infinity) - (b.featuredOrder ?? Infinity) : 0) ||
    (Date.parse(b.unlockedAt) || 0) - (Date.parse(a.unlockedAt) || 0));
  const featured = all.filter(achievement => achievement.isFeatured).slice(0, 9);
  const catalogRows = catalog.map(achievement => {
    const owner = unique.get(achievement.slug || achievement.id);
    const earned = owner ? {...owner.earned,isFeatured:owner.isFeatured,featuredOrder:owner.featuredOrder} : null;
    return serializeAchievement(achievement,earned,statsRows,user,{hideSecret:true});
  });
  return { total: all.length, featured, miniFeatured:featured.slice(0,3), all, catalog:catalogRows };

}

// ============================================
// API функции
// ============================================

/**
 * Получить полный профиль пользователя
 */
async function getFullProfile(targetUserId, currentUserId) {
  // Сначала резолвим targetUserId — может быть visitorId
  let resolvedUserId = targetUserId;
  
  // Проверяем, существует ли пользователь с таким id
  let userCheck = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true },
  });
  
  if (!userCheck) {
    // Пробуем найти по visitorId
    userCheck = await prisma.user.findFirst({
      where: { visitorId: targetUserId },
      select: { id: true },
    });
    if (userCheck) {
      resolvedUserId = userCheck.id;
    } else {
      return { success: false, error: "Пользователь не найден" };
    }
  }

  const user = await prisma.user.findUnique({
    where: { id: resolvedUserId },
    include: {
      customization: { include: { nicknameGradient: true, nicknameGlow: true, nicknameEffect: true } },
      subscription: true,
      profileGames: {
        orderBy: { sortOrder: "asc" },
      },
      profileWidgets: {
        orderBy: { sortOrder: "asc" },
      },
      gameStats: true,
      achievements: {
        include: { achievement: true },
        orderBy: [
          { isFeatured: "desc" },
          { featuredOrder: "asc" },
          { unlockedAt: "desc" },
        ],
      },
    },
  });

  if (!user) {
    return { success: false, error: "Пользователь не найден" };
  }

  if (currentUserId && currentUserId !== resolvedUserId) {
    const blocked = await prisma.blockedUser.findFirst({ where: { OR: [{ userId: currentUserId, blockedId: resolvedUserId }, { userId: resolvedUserId, blockedId: currentUserId }] } });
    if (blocked) return { success: false, error: "Профиль недоступен." };
  }
  const hidesPresence = user.onlineStatus === "invisible" && currentUserId !== resolvedUserId;

  // Получаем заметку текущего пользователя о целевом (если есть)
  let userNote = null;
  if (currentUserId && currentUserId !== resolvedUserId) {
    const note = await prisma.userNote.findUnique({
      where: {
        userId_targetUserId: {
          userId: currentUserId,
          targetUserId: resolvedUserId,
        },
      },
    });
    userNote = note?.note || null;
  }

  // Получаем статус дружбы (если есть currentUserId)
  let friendStatus = "none";
  let friendRequestId = null;
  if (currentUserId && currentUserId !== resolvedUserId) {
    const statusResult = await getFriendshipStatus(prisma, currentUserId, resolvedUserId);
    friendStatus = statusResult?.status || "none";
    friendRequestId = statusResult?.requestId || null;
  }

  // Проверяем игнорирование (если есть currentUserId)
  let isIgnored = false;
  if (currentUserId && currentUserId !== resolvedUserId) {
    const ignored = await prisma.ignoredUser.findUnique({
      where: {
        userId_ignoredId: {
          userId: currentUserId,
          ignoredId: resolvedUserId,
        },
      },
    });
    isIgnored = !!ignored;
  }

  // Группируем игры по типам
  const favoriteGames = user.profileGames.filter(g => g.listType === "favorite");
  const currentGames = user.profileGames.filter(g => g.listType === "current");
  const wishlistGames = user.profileGames.filter(g => g.listType === "wishlist");
  const featuredGames = user.profileGames.filter(g => g.listType === "featured");

  // Session start is read from the actual saved session; never invent a timer.
  let startedAt = null;
  if (!hidesPresence && user.currentSessionId && prisma.userSession?.findUnique) {
    const session = await prisma.userSession.findUnique({where:{id:user.currentSessionId},select:{startedAt:true}});
    startedAt = session?.startedAt || null;
  }
  const currentActivity = hidesPresence ? null : formatCurrentActivity(user,{startedAt});

  // Получаем недавнюю активность
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - ACTIVITY_DAYS_LIMIT);

  const recentActivities = await prisma.userActivity.findMany({
    where: {
      userId: resolvedUserId,
      createdAt: { gte: thirtyDaysAgo },
    },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  // Reading a public profile does not seed or mutate the catalogue.
  const achievementCatalog = prisma.achievement?.findMany ? await prisma.achievement.findMany({where:{isActive:true},orderBy:[{sortOrder:"asc"}]}) : [];

  // Форматируем ответ
  return {
    success: true,
    profile: {
      id: user.id,
      userId: user.id, // Явно для ActivityTab
      nickname: user.nickname,
      tag: user.tag,
      avatarUrl: user.avatarUrl,
      frameSlug: user.customization?.frameAll || null,
      nicknameStyle: user.customization ? {
        nicknameColorType: user.customization.nicknameColorType,
        nicknameCustomColor: user.customization.nicknameCustomColor,
        nicknameGradient: user.customization.nicknameGradient,
        nicknameGlow: user.customization.nicknameGlow,
        nicknameEffect: user.customization.nicknameEffect,
      } : null,
      isSelf: currentUserId === resolvedUserId,
      currentGameType: hidesPresence ? null : user.currentGameType,
      currentRoomCode: hidesPresence ? null : user.currentRoomCode,
      bio: user.bio,
      biography: user.biography,
      discordId: user.discordId,
      discordUsername: user.discordUsername,
      onlineStatus: hidesPresence ? "offline" : user.onlineStatus,
      lastSeenAt: user.lastSeenAt?.toISOString(),
      memberSince: user.createdAt.toISOString(),
      
      // Уровень и XP
      level: user.level,
      xp: user.xp,
      
      // Подписка
      subscription: user.subscription ? {
        tier: user.subscription.tier,
        status: user.subscription.status,
        startDate: user.subscription.startDate?.toISOString(),
        endDate: user.subscription.endDate?.toISOString(),
      } : null,
      
      // Кастомизация
      customization: user.customization ? {
        frameSlug: user.customization.frameAll,
        nicknameColorType: user.customization.nicknameColorType,
        nicknameCustomColor: user.customization.nicknameCustomColor,
        nicknameGradientId: user.customization.nicknameGradientId,
        nicknameGlowId: user.customization.nicknameGlowId,
        nicknameEffectId: user.customization.nicknameEffectId,
        nicknameGradient: user.customization.nicknameGradient,
        nicknameGlow: user.customization.nicknameGlow,
        nicknameEffect: user.customization.nicknameEffect,
      } : null,
      
      // Игры
      favoriteGames: formatProfileGames(favoriteGames),
      currentGames: formatProfileGames(currentGames),
      wishlistGames: formatProfileGames(wishlistGames),
      favoriteGame: featuredGames.length > 0 ? formatProfileGames(featuredGames)[0] : null,
      
      // Виджеты
      widgets: user.profileWidgets.map(w => ({
        type: w.widgetType,
        isVisible: w.isVisible,
        sortOrder: w.sortOrder,
        settings: JSON.parse(w.settings || "{}"),
      })),
      
      // Активность
      currentActivity: hidesPresence ? null : currentActivity,
      recentActivities: recentActivities.map(formatActivity),
      
      // Достижения (формат как в getPublicProfile)
      achievements: formatProfileAchievements(user.achievements, user.gameStats, user, achievementCatalog),
      
      // Статистика (формат как в getPublicProfile)
      stats: {
        totals: user.gameStats.reduce(
          (acc, gs) => ({
            gamesPlayed: acc.gamesPlayed + gs.gamesPlayed,
            gamesWon: acc.gamesWon + gs.gamesWon,
            timePlayed: acc.timePlayed + gs.timePlayed,
          }),
          { gamesPlayed: 0, gamesWon: 0, timePlayed: 0 }
        ),
        byGame: user.gameStats.map(gs => ({
          gameType: gs.gameType,
          gamesPlayed: gs.gamesPlayed,
          gamesWon: gs.gamesWon,
          playTimeMinutes: Math.floor((gs.timePlayed || 0) / 60),
          timePlayed: gs.timePlayed,
        })),
      },
      
      // Также оставляем gameStats для обратной совместимости
      gameStats: user.gameStats.map(gs => ({
        gameType: gs.gameType,
        gamesPlayed: gs.gamesPlayed,
        gamesWon: gs.gamesWon,
        timePlayed: gs.timePlayed,
      })),
      
      // Приватная заметка (только для текущего пользователя)
      userNote,
      
      // Статус дружбы (для FriendshipBadge)
      friendStatus,
      friendRequestId, // ID заявки для pending_sent/pending_received
      
      // Игнорирование (для MoreMenuButton)
      isIgnored,
    },
  };
}

/**
 * Обновить игры в профиле
 */
async function updateProfileGames(userId, listType, games) {
  const limits = {
    favorite: MAX_FAVORITE_GAMES,
    current: MAX_CURRENT_GAMES,
    wishlist: MAX_WISHLIST_GAMES,
    featured: 1, // Одна любимая игра
  };

  if (typeof listType !== "string" || !Object.hasOwn(limits, listType)) {
    return { success: false, error: "Неверный тип списка" };
  }

  if (!Array.isArray(games)) {
    return { success: false, error: "Игры должны быть переданы списком" };
  }

  const maxGames = limits[listType];
  if (games.length > maxGames) {
    return { success: false, error: `Максимум ${maxGames} игр в списке "${listType}"` };
  }

  // Подготавливаем весь список до удаления сохранённых игр.
  const ids = new Set();
  const data = [];
  for (const game of games) {
    if (!game || typeof game !== "object" || Array.isArray(game) ||
        !((typeof game.id === "string" && game.id.trim()) ||
          (typeof game.id === "number" && Number.isFinite(game.id))) ||
        typeof game.name !== "string" || !game.name.trim()) {
      return { success: false, error: "У каждой игры должны быть ID и название" };
    }
    const gameId = String(game.id).trim();
    if (ids.has(gameId)) {
      return { success: false, error: "Одна игра не может повторяться в списке" };
    }
    ids.add(gameId);

    const tags = game.gameTags ?? {};
    if (typeof tags !== "object" || Array.isArray(tags) ||
        [game.coverUrl, game.icon, game.color, game.comment, tags.experience]
          .some(value => value != null && typeof value !== "string") ||
        (tags.rating != null && typeof tags.rating !== "string" &&
          !(Array.isArray(tags.rating) && tags.rating.every(tag => typeof tag === "string"))) ||
        (tags.search != null &&
          !(Array.isArray(tags.search) && tags.search.every(tag => typeof tag === "string")))) {
      return { success: false, error: "Проверьте данные и теги игры" };
    }

    data.push({
      userId,
      gameId,
      name: game.name.trim(),
      coverUrl: game.coverUrl || null,
      listType,
      sortOrder: data.length,
      experienceTag: tags.experience || null,
      ratingTag: Array.isArray(tags.rating) ? JSON.stringify(tags.rating) : (tags.rating || null),
      searchTags: JSON.stringify(tags.search || []),
      extraData: JSON.stringify({ icon: game.icon, color: game.color }),
      comment: game.comment || null,
    });
  }

  try {
    await prisma.$transaction(async tx => {
      await tx.userProfileGame.deleteMany({ where: { userId, listType } });
      if (data.length > 0) {
        await tx.userProfileGame.createMany({ data });
      }
    });

    return { success: true };
  } catch (error) {
    console.error("[profile:games:update] Error:", error);
    return { success: false, error: "Ошибка сохранения" };
  }
}

/**
 * Обновить виджеты профиля
 */
async function updateProfileWidgets(userId, widgets) {
  const allowedTypes = new Set([
    "favorite_games", "current_games", "favorite_game", "wishlist", "achievements", "stats",
  ]);
  if (!Array.isArray(widgets)) {
    return { success: false, error: "Виджеты должны быть переданы списком" };
  }
  if (widgets.length > allowedTypes.size) {
    return { success: false, error: "На доске может быть не больше 6 виджетов" };
  }

  const types = new Set();
  const data = [];
  for (const widget of widgets) {
    if (!widget || typeof widget !== "object" || Array.isArray(widget) ||
        !allowedTypes.has(widget.type)) {
      return { success: false, error: "Неизвестный тип виджета" };
    }
    if (types.has(widget.type)) {
      return { success: false, error: "Каждый виджет можно добавить только один раз" };
    }
    types.add(widget.type);
    if (widget.isVisible !== undefined && typeof widget.isVisible !== "boolean") {
      return { success: false, error: "Проверьте видимость виджета" };
    }
    const settings = widget.settings ?? {};
    if (typeof settings !== "object" || Array.isArray(settings)) {
      return { success: false, error: "Проверьте настройки виджета" };
    }
    let serializedSettings;
    try {
      serializedSettings = JSON.stringify(settings);
    } catch {
      return { success: false, error: "Проверьте настройки виджета" };
    }
    if (typeof serializedSettings !== "string") {
      return { success: false, error: "Проверьте настройки виджета" };
    }
    data.push({
      userId,
      widgetType: widget.type,
      isVisible: widget.isVisible !== false,
      sortOrder: data.length,
      settings: serializedSettings,
    });
  }

  try {
    await prisma.$transaction(async tx => {
      await tx.userProfileWidget.deleteMany({ where: { userId } });
      if (data.length > 0) {
        await tx.userProfileWidget.createMany({ data });
      }
    });

    return { success: true };
  } catch (error) {
    console.error("[profile:widgets:update] Error:", error);
    return { success: false, error: "Ошибка сохранения" };
  }
}

/**
 * Установить заметку о пользователе
 */
async function setUserNote(userId, targetUserId, note) {
  if (userId === targetUserId) {
    return { success: false, error: "Нельзя создать заметку о себе" };
  }

  try {
    if (!note || note.trim() === "") {
      // Удаляем заметку
      await prisma.userNote.deleteMany({
        where: { userId, targetUserId },
      });
    } else {
      // Создаём или обновляем
      await prisma.userNote.upsert({
        where: {
          userId_targetUserId: { userId, targetUserId },
        },
        update: { note: note.trim() },
        create: {
          userId,
          targetUserId,
          note: note.trim(),
        },
      });
    }

    return { success: true };
  } catch (error) {
    console.error("[profile:note:set] Error:", error);
    return { success: false, error: "Ошибка сохранения" };
  }
}

/**
 * Получить историю активности
 */
async function getActivityHistory(targetUserId, limit = 20) {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - ACTIVITY_DAYS_LIMIT);

  try {
    const activities = await prisma.userActivity.findMany({
      where: {
        userId: targetUserId,
        createdAt: { gte: thirtyDaysAgo },
      },
      orderBy: { createdAt: "desc" },
      take: Math.min(limit, MAX_ACTIVITIES),
    });

    return {
      success: true,
      activities: activities.map(formatActivity),
    };
  } catch (error) {
    console.error("[profile:activity:get] Error:", error);
    return { success: false, error: "Ошибка загрузки" };
  }
}

/**
 * Записать активность пользователя
 * (вызывается из игровых модулей)
 */
async function recordActivity(userId, data) {
  try {
    await prisma.userActivity.create({
      data: {
        userId,
        activityType: data.activityType,
        gameType: data.gameType,
        gameName: data.gameName,
        roomCode: data.roomCode,
        duration: data.duration,
        scheduledEvent: data.scheduledEvent,
        details: JSON.stringify(data.details || {}),
      },
    });
    return { success: true };
  } catch (error) {
    console.error("[profile:activity:record] Error:", error);
    return { success: false };
  }
}

// ============================================
// Socket.IO обработчики
// ============================================

/**
 * Регистрация обработчиков Socket.IO
 */
function registerProfileHandlers(socket, io) {
  // Используем socket.data.userId как в остальном коде сервера
  const getUserId = () => socket.data?.userId || socket.userId;

  // Получить полный профиль
  socket.on("profile:get", async ({ targetUserId }, ack) => {
    const userId = getUserId();
    const result = await getFullProfile(targetUserId, userId);
    if (typeof ack === "function") ack(result);
  });

  // Обновить игры в профиле
  socket.on("profile:games:update", async ({ type, games }, ack) => {
    const userId = getUserId();
    if (!userId) {
      if (typeof ack === "function") ack({ success: false, error: "Не авторизован" });
      return;
    }

    const result = await updateProfileGames(userId, type, games);
    if (typeof ack === "function") ack(result);
  });

  // Обновить виджеты
  socket.on("profile:widgets:update", async ({ widgets }, ack) => {
    const userId = getUserId();
    if (!userId) {
      if (typeof ack === "function") ack({ success: false, error: "Не авторизован" });
      return;
    }

    const result = await updateProfileWidgets(userId, widgets);
    if (typeof ack === "function") ack(result);
  });

  // Установить заметку о пользователе
  socket.on("profile:note:set", async ({ targetUserId, note }, ack) => {
    const userId = getUserId();
    if (!userId) {
      if (typeof ack === "function") ack({ success: false, error: "Не авторизован" });
      return;
    }

    const result = await setUserNote(userId, targetUserId, note);
    if (typeof ack === "function") ack(result);
  });

  // DEPRECATED: История активности теперь обрабатывается в activity.js (registerActivityHandlers)
  // socket.on("profile:activity:get", ...) удалён, используется новая реализация с currentActivity, stats, etc.

  // Установить биографию профиля
  socket.on("social:biography:set", async ({ biography }, ack) => {
    const userId = getUserId();
    if (!userId) {
      if (typeof ack === "function") ack({ success: false, error: "Not authenticated" });
      return;
    }

    try {
      // Ограничение длины биографии
      const trimmedBio = (biography || "").trim().slice(0, 500);
      
      await prisma.user.update({
        where: { id: userId },
        data: { biography: trimmedBio },
      });

      if (typeof ack === "function") ack({ success: true, biography: trimmedBio });
    } catch (error) {
      console.error("[social:biography:set] Error:", error);
      if (typeof ack === "function") ack({ success: false, error: "Ошибка сохранения биографии" });
    }
  });
}

module.exports = {
  registerProfileHandlers,
  getFullProfile,
  updateProfileGames,
  updateProfileWidgets,
  setUserNote,
  getActivityHistory,
  recordActivity,
};
