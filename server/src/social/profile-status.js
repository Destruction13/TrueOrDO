const PROFILE_STATUSES = new Set(["online", "idle", "dnd"]);

function registerProfileStatus(socket, prisma, emitToUser) {
  socket.on("social:status:set", async (payload, ack) => {
    const reply = (result) => { if (typeof ack === "function") ack(result); };
    const userId = socket.data?.userId;
    if (!userId) return reply({ success: false, error: "Войдите в аккаунт, чтобы изменить статус." });
    if (!PROFILE_STATUSES.has(payload?.status)) return reply({ success: false, error: "Недопустимый статус." });
    try {
      const user = await prisma.user.update({ where: { id: userId }, data: { onlineStatus: payload.status, lastSeenAt: new Date() }, select: { onlineStatus: true, currentGameType: true, currentRoomCode: true } });
      const update = { userId, onlineStatus: payload.status, currentGameType: user?.currentGameType || null, currentRoomCode: user?.currentRoomCode || null };
      emitToUser(userId, "profile:status:updated", update);
      const friendships = await prisma.friendship.findMany({ where: { friendId: userId }, select: { userId: true } });
      for (const friend of friendships) emitToUser(friend.userId, "friends:status:update", update);
      reply({ success: true, onlineStatus: payload.status });
    } catch {
      reply({ success: false, error: "Не удалось сохранить статус. Попробуйте ещё раз." });
    }
  });
}
module.exports = { registerProfileStatus, PROFILE_STATUSES };
