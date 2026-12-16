const types = {
  frame: "frame",
  gradient: "nicknameGradient",
  glow: "nicknameGlow",
  effect: "nicknameEffect",
};
async function readWishlist(prisma, userId) {
  const saved = await prisma.userCosmeticWishlist.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return (
    await Promise.all(
      saved.map(async (entry) => {
        const item = await prisma[types[entry.itemType]].findFirst({
          where: {
            ...(entry.itemType === "frame"
              ? { slug: entry.itemId }
              : { id: entry.itemId }),
            isActive: true,
          },
        });
        return (
          item && { ...item, itemType: entry.itemType, itemId: entry.itemId }
        );
      }),
    )
  ).filter(Boolean);
}
function registerWishlistRoutes(router, prisma, requireAuth) {
  router.get("/profiles/:userId/wishlist", requireAuth, async (req, res) => {
    try {
      const userId = req.params.userId;
      if (
        userId !== req.session.userId &&
        (await prisma.blockedUser.findFirst({
          where: {
            OR: [
              { userId, blockedId: req.session.userId },
              { userId: req.session.userId, blockedId: userId },
            ],
          },
        }))
      )
        return res.status(403).json({ error: "Вишлист недоступен." });
      res.json({ items: await readWishlist(prisma, userId) });
    } catch {
      res.status(500).json({ error: "Не удалось загрузить вишлист." });
    }
  });
  router.patch("/me/wishlist", requireAuth, async (req, res) => {
    try {
      const { itemType, itemId, saved } = req.body;
      if (
        !types[itemType] ||
        typeof itemId !== "string" ||
        itemId.length > 100 ||
        typeof saved !== "boolean"
      )
        return res.status(400).json({ error: "Некорректный предмет." });
      if (saved) {
        const item = await prisma[types[itemType]].findFirst({
          where: {
            ...(itemType === "frame" ? { slug: itemId } : { id: itemId }),
            isActive: true,
          },
        });
        if (!item)
          return res.status(404).json({ error: "Предмет недоступен." });
        if (
          (await prisma.userCosmeticWishlist.count({
            where: { userId: req.session.userId },
          })) >= 100
        )
          return res
            .status(400)
            .json({ error: "В вишлисте может быть до 100 предметов." });
        await prisma.userCosmeticWishlist.upsert({
          where: {
            userId_itemType_itemId: {
              userId: req.session.userId,
              itemType,
              itemId,
            },
          },
          create: { userId: req.session.userId, itemType, itemId },
          update: {},
        });
      } else
        await prisma.userCosmeticWishlist.deleteMany({
          where: { userId: req.session.userId, itemType, itemId },
        });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: "Не удалось изменить вишлист." });
    }
  });
}
module.exports = { registerWishlistRoutes, readWishlist };
