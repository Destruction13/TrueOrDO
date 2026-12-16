// A visitor identifies a device, including guests. Only an existing User has a profile.
async function attachPlayerProfiles(prisma, players) {
  const visitorIds = [...new Set(players.map(player => player.visitorId)
    .filter(id => typeof id === "string" && id.length > 0))];
  const users = visitorIds.length
    ? await prisma.user.findMany({
      where: { visitorId: { in: visitorIds } },
      select: { id: true, visitorId: true }
    })
    : [];
  const profiles = new Map(users.map(user => [user.visitorId, user.id]));
  for (const player of players) {
    player.profileUserId = profiles.get(player.visitorId) || null;
  }
  return players;
}

module.exports = { attachPlayerProfiles };
