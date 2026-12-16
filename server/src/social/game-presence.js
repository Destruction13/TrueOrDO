const { toPublicUser } = require("./userPublic");

function createGamePresence({ prisma, sockets, emitToUser, startSession, endSession, setTimer = setTimeout, clearTimer = clearTimeout }) {
  const ending = new Map();
  const active = userId => [...sockets()].filter(socket => socket.connected && socket.data?.userId === userId && socket.data.gamePresence).sort((a, b) => b.data.gamePresence.at - a.data.gamePresence.at);
  const publish = async userId => {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { onlineStatus: true, currentGameType: true, currentRoomCode: true } });
    if (!user) return;
    emitToUser(userId, "profile:status:updated", { userId, ...user });
    const publicState = toPublicUser(user);
    const friends = await prisma.friendship.findMany({ where: { friendId: userId }, select: { userId: true } });
    for (const friend of friends) emitToUser(friend.userId, "friends:status:update", { userId, onlineStatus: publicState.onlineStatus, currentGameType: publicState.currentGameType, currentRoomCode: publicState.currentRoomCode });
  };
  const enter = async (socket, type, code) => {
    const userId = socket.data?.userId;
    if (!userId) return;
    clearTimer(ending.get(userId)); ending.delete(userId);
    socket.data.gamePresence = { type, code, at: Date.now() };
    const previous = await prisma.user.findUnique({ where: { id: userId }, select: { onlineStatus: true } });
    await startSession(userId, type, code);
    if (["idle", "dnd", "invisible"].includes(previous?.onlineStatus)) await prisma.user.update({ where: { id: userId }, data: { onlineStatus: previous.onlineStatus } });
    await publish(userId);
  };
  const release = socket => {
    const userId = socket.data?.userId;
    if (!userId || !socket.data.gamePresence) return;
    delete socket.data.gamePresence;
    clearTimer(ending.get(userId));
    ending.set(userId, setTimer(async () => {
      ending.delete(userId);
      try {
        const remaining = active(userId)[0];
        if (remaining) {
          const game = remaining.data.gamePresence;
          const user = await prisma.user.findUnique({ where: { id: userId }, select: { currentGameType: true, currentRoomCode: true } });
          if (user?.currentGameType !== game.type || user?.currentRoomCode !== game.code) await enter(remaining, game.type, game.code);
          return;
        }
        const previous = await prisma.user.findUnique({ where: { id: userId }, select: { onlineStatus: true } });
        await endSession(userId);
        if (["idle", "dnd", "invisible", "offline"].includes(previous?.onlineStatus)) await prisma.user.update({ where: { id: userId }, data: { onlineStatus: previous.onlineStatus } });
        await publish(userId);
      } catch (error) { console.error("[game-presence]", error.message); }
    }, 1500));
  };
  return { enter, release, publish };
}
module.exports = { createGamePresence };
