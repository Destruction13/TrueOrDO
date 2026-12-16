const { TIER_RARITIES, TIER_XP } = require("./catalog");

function conditionOf(achievement) {
  try { const value = JSON.parse(achievement.unlockCondition || "{}"); return value && typeof value === "object" ? value : {}; } catch { return {}; }
}
function tierDefinitions(achievement) {
  const condition = conditionOf(achievement);
  const levels = Array.isArray(condition.levels) ? condition.levels.slice(0, 5).filter(value => Number.isFinite(value) && value > 0) : [];
  const targets = levels.length ? levels : [condition.value ?? 1];
  return targets.map((target, index) => ({ level:index+1, target,
    rarity:levels.length ? TIER_RARITIES[index] : achievement.rarity,
    xpReward:levels.length ? (condition.xpRewards?.[index] ?? TIER_XP[index]) : achievement.xpReward || 0,
    description:levels.length || condition.value !== undefined ? (achievement.description || "").replace(/\{(?:value|target|n)\}/g, String(target)) : (achievement.description || "") }));
}
function metricValue(achievement, statsRows = [], user = {}, currentTurn = null) {
  const condition = conditionOf(achievement);
  const gameType = achievement.gameType || condition.gameType;
  const rows = gameType ? statsRows.filter(row => row.gameType === gameType) : statsRows;
  if (condition.type === "streak") return user.loginStreak || 0;
  if (condition.type === "single_round") return Number(currentTurn?.[condition.field]) || 0;
  if (condition.type === "all_games") return ["tod","alias","codenames","emotional"].filter(type => statsRows.some(row => row.gameType === type && (row.gamesPlayed > 0 || row.timePlayed > 0 || Object.values(parseCustom(row.customStats)).some(value => typeof value === "number" && value > 0)))).length;
  if (condition.type !== "count") return 0;
  return rows.reduce((sum, row) => {
    const custom = parseCustom(row.customStats);
    return sum + (Number(row[condition.field] ?? custom[condition.field]) || 0);
  }, 0);
}
function parseCustom(value) { try { return typeof value === "string" ? JSON.parse(value) || {} : value || {}; } catch { return {}; } }
function conditionMet(achievement, targetLevel, context) {
  const condition = conditionOf(achievement);
  if (condition.type === "event") return context.eventType === condition.event;
  if (condition.type === "subscription") return context.eventType === "subscription" && context.eventData?.tier === condition.tier;
  if (condition.type === "time") return context.gameType && Number(new Intl.DateTimeFormat("en-GB", {timeZone:condition.timeZone || "Europe/Moscow",hour:"2-digit",hourCycle:"h23"}).format(context.now || new Date())) === condition.hour;
  if (condition.type === "all_games") return metricValue(achievement, context.statsRows, context.user) >= 4;
  if (!["count","single_round","streak"].includes(condition.type)) return false;
  const target = tierDefinitions(achievement)[targetLevel-1]?.target;
  return target !== undefined && metricValue(achievement, context.statsRows, context.user, context.currentTurn) >= target;
}
function serializeAchievement(achievement, earned = null, statsRows = [], user = {}, { hideSecret = false, includeProgress = true } = {}) {
  const tiers = tierDefinitions(achievement), condition = conditionOf(achievement);
  const level = earned ? Math.max(1, earned.level || 1) : 0;
  const isProgressive = Array.isArray(condition.levels) && tiers.length > 0;
  const active = tiers[Math.min(Math.max(level-1,0),tiers.length-1)];
  const next = tiers[level];
  const current = metricValue(achievement, statsRows, user);
  const previousTarget = level > 0 ? tiers[Math.min(level-1,tiers.length-1)].target : 0;
  const target = next?.target ?? tiers[tiers.length-1].target;
  const concealed = hideSecret && achievement.isSecret && !earned;
  const { unlockCondition, ...safe } = achievement;
  const result = { ...safe, level, locked:!earned, isProgressive,
    rarity:isProgressive ? TIER_RARITIES[Math.min(Math.max(level-1,0),4)] : active.rarity,
    description:active.description, descriptionTemplate:achievement.description, xpReward:active.xpReward,
    levels:isProgressive ? tiers.map(tier=>tier.target) : null,
    tiers:tiers.map(tier=>({...tier,earned:level>=tier.level,locked:level<tier.level})),
    earnedTierCount:Math.min(level,tiers.length),remainingTierCount:Math.max(0,tiers.length-level),hasUnearnedTiers:level<tiers.length,
    nextTierXp:next?.xpReward ?? null, nextDescription:next?.description ?? null,
    totalXpEarned:tiers.slice(0,level).reduce((sum,tier)=>sum+tier.xpReward,0),
    ...(earned ? {unlockedAt:earned.unlockedAt,leveledUpAt:earned.leveledUpAt,isFeatured:!!earned.isFeatured,featuredOrder:earned.featuredOrder ?? null} : {}),
  };
  if (includeProgress) result.progress = {current,target,previousTarget,percent:level>=tiers.length?100:Math.max(0,Math.min(100,Math.round((current-previousTarget)/Math.max(1,target-previousTarget)*100))),maxLevel:tiers.length,isMaxed:level>=tiers.length};
  if (concealed) return {...result,name:"???",description:"Секретное достижение",descriptionTemplate:"Секретное достижение",icon:"eye",tiers:[],levels:null,nextDescription:null,progress:null};
  return result;
}

// Comparison and XP are one transaction. A competing check cannot award the same tier twice.
async function grantAchievementTier(prisma, userId, achievement, level) {
  const tier = tierDefinitions(achievement)[level-1];
  if (!tier) return false;
  try {
    return await prisma.$transaction(async tx => {
      if (level === 1) await tx.userAchievement.create({data:{userId,achievementId:achievement.id,level:1}});
      else {
        const changed = await tx.userAchievement.updateMany({where:{userId,achievementId:achievement.id,level:level-1},data:{level,leveledUpAt:new Date()}});
        if (changed.count !== 1) return false;
      }
      const user = await tx.user.update({where:{id:userId},data:{xp:{increment:tier.xpReward}},select:{xp:true,level:true}});
      const nextLevel = Math.floor(user.xp / 100) + 1;
      if (nextLevel > user.level) await tx.user.update({where:{id:userId},data:{level:nextLevel},select:{id:true}});
      return true;
    });
  } catch (error) {
    if (error.code === "P2002") return false;
    throw error;
  }
}
module.exports = { conditionOf, tierDefinitions, metricValue, conditionMet, serializeAchievement, grantAchievementTier, parseCustom };
