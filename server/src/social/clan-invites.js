async function sendClanInvite(prisma, userId, clanId, targetUserId, message) {
  const fail = error => ({ success: false, error });
  if (typeof clanId !== "string" || typeof targetUserId !== "string") return fail("Выберите группу и игрока.");
  if (message != null && (typeof message !== "string" || message.length > 500)) return fail("Комментарий к приглашению — до 500 символов.");
  const membership = await prisma.clanMember.findFirst({ where: { clanId, userId, role: { in: ["leader", "moderator"] } } });
  if (!membership) return fail("Приглашать могут владелец и модераторы группы.");
  if (await prisma.clanMember.findFirst({ where: { userId: targetUserId } })) return fail("Игрок уже состоит в группе.");
  if (!await prisma.user.findUnique({ where: { id: targetUserId }, select: { id: true } })) return fail("Игрок не найден.");
  if (await prisma.blockedUser.findFirst({ where: { OR: [{ userId, blockedId: targetUserId }, { userId: targetUserId, blockedId: userId }] } })) return fail("Приглашение недоступно из-за блокировки.");
  const existing = await prisma.clanInvite.findUnique({ where: { clanId_inviteeId: { clanId, inviteeId: targetUserId } } });
  if (existing?.status === "pending" && existing.expiresAt > new Date()) return fail("Приглашение уже отправлено.");
  // The schema has one invitation row per group/player, including past decisions.
  const fields = { inviterId: userId, message: message?.trim() || null, status: "pending", expiresAt: new Date(Date.now() + 7 * 86400000), createdAt: new Date() };
  const invite = await prisma.clanInvite.upsert({
    where: { clanId_inviteeId: { clanId, inviteeId: targetUserId } },
    create: { clanId, inviteeId: targetUserId, ...fields }, update: fields,
    include: { clan: { select: { id: true, name: true, avatarUrl: true } }, inviter: { select: { id: true, nickname: true, avatarUrl: true } } },
  });
  return { success: true, invite };
}
module.exports = { sendClanInvite };
