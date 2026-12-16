const MAX_FEATURED_ACHIEVEMENTS = 9;

class FeaturedAchievementsValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "FeaturedAchievementsValidationError";
  }
}

function normalizeFeaturedAchievementIds(achievementIds) {
  if (!Array.isArray(achievementIds) || achievementIds.length > MAX_FEATURED_ACHIEVEMENTS) {
    throw new FeaturedAchievementsValidationError("Выберите не больше 9 избранных достижений");
  }

  const slugs = [];
  const seen = new Set();
  for (const value of achievementIds) {
    if (typeof value !== "string" || !value.trim()) {
      throw new FeaturedAchievementsValidationError("Укажите корректные достижения");
    }
    const slug = value.trim();
    if (seen.has(slug)) {
      throw new FeaturedAchievementsValidationError("Достижения не должны повторяться");
    }
    seen.add(slug);
    slugs.push(slug);
  }
  return slugs;
}

/** Replace the authenticated user's showcase only after every slug is owned. */
async function setFeaturedAchievements(prisma, userId, achievementIds) {
  const slugs = normalizeFeaturedAchievementIds(achievementIds);

  await prisma.$transaction(async tx => {
    const earned = slugs.length > 0 ? await tx.userAchievement.findMany({
      where: { userId, achievement: { slug: { in: slugs } } },
      select: {
        id: true,
        achievementId: true,
        level: true,
        achievement: { select: { slug: true } },
      },
    }) : [];

    // Some older databases contain multiple earned levels for the same slug.
    const highestBySlug = new Map();
    for (const row of earned) {
      const slug = row.achievement.slug;
      const previous = highestBySlug.get(slug);
      if (!previous || (row.level || 1) > (previous.level || 1)) {
        highestBySlug.set(slug, row);
      }
    }
    if (slugs.some(slug => !highestBySlug.has(slug))) {
      throw new FeaturedAchievementsValidationError("Можно выбрать только полученные достижения");
    }

    await tx.userAchievement.updateMany({
      where: { userId },
      data: { isFeatured: false, featuredOrder: null },
    });

    for (let index = 0; index < slugs.length; index += 1) {
      const row = highestBySlug.get(slugs[index]);
      const result = await tx.userAchievement.updateMany({
        where: { id: row.id, userId, achievementId: row.achievementId },
        data: { isFeatured: true, featuredOrder: index },
      });
      if (result.count !== 1) {
        throw new Error("Earned achievement changed while saving the showcase");
      }
    }
  });

  return slugs;
}

module.exports = {
  MAX_FEATURED_ACHIEVEMENTS,
  FeaturedAchievementsValidationError,
  normalizeFeaturedAchievementIds,
  setFeaturedAchievements,
};
