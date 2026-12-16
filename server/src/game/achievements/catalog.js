// Server-owned catalogue. Updating the catalogue never deletes earned achievements.
const TIER_RARITIES = ["common", "rare", "epic", "heroic", "legendary"];
const TIER_XP = [10, 25, 50, 100, 200];
const GAME_TITLES = { tod: "Правда или действие", alias: "Alias", emotional: "Эмоциональный интеллект", codenames: "Codenames" };
const catalogue = [];
function add(gameType, slug, name, description, field, target, rarity = "common", type = "count") {
  const levels = Array.isArray(target) ? target : null;
  catalogue.push({ slug, name, description, icon: `/illustrations/achievements/${slug}.webp`,
    category: gameType ? `game_${gameType}` : "social", gameType: gameType || null,
    rarity: levels ? "common" : rarity, xpReward: levels ? TIER_XP[0] : ({common:10,rare:25,epic:50,heroic:100,legendary:200,secret:75}[rarity]),
    unlockCondition: JSON.stringify({ type, field, ...(gameType ? { gameType } : {}), ...(levels ? {levels, xpRewards:TIER_XP} : {value:target}) }),
    sortOrder: catalogue.length, isActive: true, isSecret: rarity === "secret" });
}
add("tod", "tod-first-truth", "Первая правда", "Завершите первое одобренное задание «Правда»", "truthsCompleted", 1);
add("tod", "tod-first-dare", "Смельчак", "Завершите первое одобренное «Действие»", "daresCompleted", 1);
add("tod", "tod-truth-master", "Правдоруб", "Выполните {value} заданий «Правда»", "truthsCompleted", [5, 25, 75, 200, 500]);
add("tod", "tod-dare-master", "Бесстрашный", "Выполните {value} «Действий»", "daresCompleted", [5, 25, 75, 200, 500]);
add("tod", "tod-legend", "Легенда вечеринки", "Завершите {value} раундов в «Правде или действии»", "roundsCompleted", [10, 50, 150, 400, 1000]);
add("tod", "tod-chaos-5", "Мастер хаоса", "Выйдите из режима «Хаос» {value} раз", "chaosEscapes", [1, 5, 15, 40, 100]);
add("alias", "alias-first-word", "Первое слово", "Объясните первое угаданное командой слово в Alias", "wordsGuessed", 1);
add("alias", "alias-word-master", "Словесный мастер", "Объясните {value} угаданных командой слов", "wordsGuessed", [10, 50, 200, 600, 1500]);
add("alias", "alias-speedster", "Скорострел", "Объясните 10 угаданных слов за один ход", "bestRound", 10, "epic");
add("alias", "alias-legend", "Легенда Alias", "Количество побед в Alias: {value}", "gamesWon", [1, 5, 20, 50, 150]);
add("alias", "alias-games", "Ещё по одной!", "Завершённые партии в Alias: {value}", "gamesPlayed", [3, 15, 50, 150, 400]);
add("alias", "alias-turns", "Передаю слово", "Проведите {value} ходов объясняющим в Alias", "turnsPlayed", [5, 25, 75, 200, 500]);
add("emotional", "emotional-first-guess", "Первая эмоция", "Правильно угадайте первую эмоцию ведущего", "correctGuesses", 1);
add("emotional", "emotional-empath", "Эмпат", "Примите участие в {value} раундах угадывания эмоций", "roundsPlayed", [5, 25, 75, 200, 500]);
add("emotional", "emotional-master", "Мастер эмоций", "Правильно угадайте {value} эмоций ведущего", "correctGuesses", [5, 20, 60, 150, 400]);
add("emotional", "emotional-psychologist", "Психолог", "Правильно угадайте 500 эмоций ведущего", "correctGuesses", 500, "legendary");
add("emotional", "emotional-winner", "Эмоциональный интеллект", "Количество побед в «Эмоциональном интеллекте»: {value}", "gamesWon", [1, 5, 15, 40, 100]);
add("emotional", "emotional-legend", "Легенда Emotional", "Выиграйте 50 партий в «Эмоциональном интеллекте»", "gamesWon", 50, "heroic");
add("codenames", "codenames-first-game", "Первое задание", "Завершите первую партию в Codenames", "gamesPlayed", 1);
add("codenames", "codenames-first-win", "Агенты на связи", "Выиграйте первую партию в Codenames", "gamesWon", 1);
add("codenames", "codenames-veteran", "Опытный агент", "Количество побед в Codenames: {value}", "gamesWon", [3, 10, 25, 60, 150]);
add("codenames", "codenames-operations", "Операция продолжается", "Завершённые партии в Codenames: {value}", "gamesPlayed", [3, 15, 50, 150, 400]);
add("codenames", "codenames-hints", "Капитан ассоциаций", "Дайте {value} подсказок в роли капитана", "hintsGiven", [5, 25, 75, 200, 500]);
add("codenames", "codenames-words", "Точный контакт", "Откройте {value} слов своей команды в роли угадывающего", "wordsGuessed", [5, 25, 75, 200, 500]);
add(null, "social-newcomer", "Новичок", "Зарегистрируйтесь на платформе", null, 1);
add(null, "social-party-soul", "Душа компании", "Завершите 10 партий в любых играх", "gamesPlayed", 10, "rare");
add(null, "loyalty-streak-7", "Постоянный игрок", "Играйте 7 дней подряд", "loginDays", 7, "rare", "streak");
add(null, "loyalty-streak-30", "Ветеран", "Играйте 30 дней подряд", "loginDays", 30, "epic", "streak");
add(null, "loyalty-vip", "VIP-статус", "Приобретите VIP-подписку", null, 1, "rare");
add(null, "loyalty-pro", "PRO-статус", "Приобретите PRO-подписку", null, 1, "epic");
add(null, "secret-night-owl", "Ночная сова", "Играйте между 03:00 и 03:59 по московскому времени", null, 1, "secret");
add(null, "secret-all-games", "Мастер на все руки", "Получите игровую статистику во всех четырёх играх", null, 1, "secret");
for (const row of catalogue) {
  if (row.slug.startsWith("loyalty")) row.category = "loyalty";
  if (row.isSecret) row.category = "secret";
  if (row.slug === "social-newcomer") row.unlockCondition = JSON.stringify({type:"event",event:"registration"});
  if (row.slug === "loyalty-vip" || row.slug === "loyalty-pro") row.unlockCondition = JSON.stringify({type:"subscription",tier:row.slug.endsWith("vip")?"VIP":"PRO"});
  if (row.slug === "secret-night-owl") row.unlockCondition = JSON.stringify({type:"time",hour:3,timeZone:"Europe/Moscow"});
  if (row.slug === "secret-all-games") row.unlockCondition = JSON.stringify({type:"all_games"});
}
const syncing = new WeakMap();
function ensureAchievementCatalog(prisma) {
  if (!syncing.has(prisma)) {
    const task = (async () => {
      for (const data of catalogue) await prisma.achievement.upsert({where:{slug:data.slug},create:data,update:data});
    })().catch(error => { syncing.delete(prisma); throw error; });
    syncing.set(prisma, task);
  }
  return syncing.get(prisma);
}
module.exports = { ACHIEVEMENT_CATALOG: catalogue, TIER_RARITIES, TIER_XP, GAME_TITLES, ensureAchievementCatalog };
