const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { PrismaClient } = require("@prisma/client");
const {
  sendFriendRequest,
  cancelFriendRequest,
  rejectFriendRequest,
  acceptFriendRequest,
  removeFriend,
  getFriendshipStatus,
} = require("../src/social/friends");
const { toPublicUser } = require("../src/social/userPublic");

let database;
let directory;

test.before(async () => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "partychaos-friends-"));
  database = new PrismaClient({
    datasources: { db: { url: `file:${path.join(directory, "friends.db").replaceAll("\\", "/")}` } },
  });
  const tables = [
    `CREATE TABLE "User" ("id" TEXT PRIMARY KEY, "nickname" TEXT, "avatarUrl" TEXT, "onlineStatus" TEXT,
      "lastSeenAt" DATETIME, "currentGameType" TEXT, "currentRoomCode" TEXT, "level" INTEGER)`,
    `CREATE TABLE "UserCustomization" ("id" TEXT PRIMARY KEY, "userId" TEXT UNIQUE, "frameAll" TEXT,
      "nicknameColorType" TEXT, "nicknameCustomColor" TEXT, "nicknameGradientId" TEXT, "nicknameGlowId" TEXT)`,
    'CREATE TABLE "NicknameGradient" ("id" TEXT PRIMARY KEY, "cssValue" TEXT)',
    'CREATE TABLE "NicknameGlow" ("id" TEXT PRIMARY KEY, "cssValue" TEXT)',
    `CREATE TABLE "BlockedUser" ("id" TEXT PRIMARY KEY, "userId" TEXT, "blockedId" TEXT, "reason" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE("userId", "blockedId"))`,
    `CREATE TABLE "Friendship" ("id" TEXT PRIMARY KEY, "userId" TEXT, "friendId" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE("userId", "friendId"))`,
    `CREATE TABLE "FriendRequest" ("id" TEXT PRIMARY KEY, "senderId" TEXT REFERENCES "User"("id"),
      "receiverId" TEXT REFERENCES "User"("id"), "status" TEXT NOT NULL DEFAULT 'pending',
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" DATETIME NOT NULL,
      UNIQUE("senderId", "receiverId"))`,
  ];
  for (const sql of tables) await database.$executeRawUnsafe(sql);
  for (const id of ["alice", "bob", "charlie"]) {
    await database.$executeRawUnsafe('INSERT INTO "User" ("id", "nickname", "onlineStatus", "level") VALUES (?, ?, ?, ?)', id, id, "online", 1);
  }
});

test.beforeEach(async () => {
  await database.friendRequest.deleteMany();
  await database.friendship.deleteMany();
  await database.blockedUser.deleteMany();
});

test.after(async () => {
  if (database) await database.$disconnect();
  if (directory) {
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(directory).startsWith("partychaos-friends-"));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

const snapshot = async () => ({
  requests: await database.friendRequest.findMany({ orderBy: { id: "asc" } }),
  friendships: await database.friendship.findMany({ orderBy: { id: "asc" } }),
});

test("a cancelled request can be sent again with a fresh request identity", async () => {
  const first = await sendFriendRequest(database, "alice", "bob");
  assert.equal(first.success, true);
  assert.equal(first.request.sender.id, "alice");
  assert.equal(first.request.receiver.id, "bob");
  assert.equal(first.request.sender.customization, undefined);
  assert.equal((await cancelFriendRequest(database, "alice", first.request.id)).success, true);
  assert.equal(await database.friendRequest.count(), 0);
  const second = await sendFriendRequest(database, "alice", "bob");
  assert.equal(second.success, true);
  assert.notEqual(second.request.id, first.request.id);
  assert.equal((await getFriendshipStatus(database, "alice", "bob")).status, "pending_sent");
  assert.equal((await getFriendshipStatus(database, "bob", "alice")).status, "pending_received");
});

test("reject, resend, accept, remove and resend complete without the directional uniqueness conflict", async () => {
  const first = await sendFriendRequest(database, "alice", "bob");
  assert.equal((await rejectFriendRequest(database, "bob", first.request.id)).success, true);
  await database.friendRequest.update({ where: { id: first.request.id }, data: { createdAt: new Date("2020-01-01") } });
  const second = await sendFriendRequest(database, "alice", "bob");
  assert.equal(second.success, true);
  assert.notEqual(second.request.id, first.request.id);
  assert.ok(second.request.createdAt.getTime() > Date.parse("2020-01-02"));
  assert.equal(await database.friendRequest.count(), 1);
  assert.equal((await cancelFriendRequest(database, "alice", first.request.id)).success, false);
  assert.equal((await rejectFriendRequest(database, "bob", first.request.id)).success, false);
  assert.equal((await acceptFriendRequest(database, "bob", second.request.id)).success, true);
  assert.equal(await database.friendship.count(), 2);
  assert.equal((await getFriendshipStatus(database, "alice", "bob")).status, "friends");
  assert.equal((await removeFriend(database, "bob", "alice")).success, true);
  assert.equal(await database.friendship.count(), 0);
  assert.equal((await getFriendshipStatus(database, "alice", "bob")).status, "none");
  const third = await sendFriendRequest(database, "alice", "bob");
  assert.equal(third.success, true);
  assert.equal(third.request.status, "pending");
  assert.notEqual(third.request.id, second.request.id);
});

test("an accepted historical row can be reused when the friendship was already removed", async () => {
  const first = await sendFriendRequest(database, "alice", "bob");
  await acceptFriendRequest(database, "bob", first.request.id);
  // Covers historical cleanup that deleted the relationship but retained its request.
  await database.friendship.deleteMany();
  const second = await sendFriendRequest(database, "alice", "bob");
  assert.equal(second.success, true);
  assert.notEqual(second.request.id, first.request.id);
  assert.equal(second.request.status, "pending");
  assert.equal(await database.friendRequest.count(), 1);
});

test("self, duplicate pending and existing friendship guards preserve relationship state", async () => {
  assert.equal((await sendFriendRequest(database, "alice", "alice")).success, false);
  assert.equal(await database.friendRequest.count(), 0);
  const first = await sendFriendRequest(database, "alice", "bob");
  const before = await snapshot();
  const duplicate = await sendFriendRequest(database, "alice", "bob");
  assert.equal(duplicate.success, false);
  assert.match(duplicate.error, /уже отправлена/);
  assert.deepEqual(await snapshot(), before);
  await acceptFriendRequest(database, "bob", first.request.id);
  const friends = await snapshot();
  assert.equal((await sendFriendRequest(database, "alice", "bob")).success, false);
  assert.equal((await sendFriendRequest(database, "bob", "alice")).success, false);
  assert.deepEqual(await snapshot(), friends);
});

test("blocking in either direction prevents a rejected request from being revived", async () => {
  for (const [userId, blockedId] of [["alice", "bob"], ["bob", "alice"]]) {
    const sent = await sendFriendRequest(database, "alice", "bob");
    await rejectFriendRequest(database, "bob", sent.request.id);
    await database.blockedUser.create({ data: { userId, blockedId } });
    const before = await snapshot();
    const result = await sendFriendRequest(database, "alice", "bob");
    assert.equal(result.success, false);
    assert.match(result.error, /Невозможно/);
    assert.deepEqual(await snapshot(), before);
    await database.blockedUser.deleteMany();
  }
});

test("request actions reject a third party and a sender cannot accept their own outgoing request", async () => {
  const sent = await sendFriendRequest(database, "alice", "bob");
  const before = await snapshot();
  for (const action of [cancelFriendRequest, rejectFriendRequest, acceptFriendRequest]) {
    assert.equal((await action(database, "charlie", sent.request.id)).success, false);
  }
  assert.equal((await acceptFriendRequest(database, "alice", sent.request.id)).success, false);
  assert.equal((await rejectFriendRequest(database, "alice", sent.request.id)).success, false);
  assert.deepEqual(await snapshot(), before);
});

test("sending across an incoming request returns a friendship acknowledgement and creates no second request", async () => {
  const incoming = await sendFriendRequest(database, "bob", "alice");
  const accepted = await sendFriendRequest(database, "alice", "bob");
  assert.equal(accepted.success, true);
  assert.ok(accepted.friendship?.id);
  assert.equal(accepted.friend.id, "bob");
  assert.equal(accepted.request, undefined);
  assert.equal(await database.friendRequest.count(), 1);
  assert.equal((await database.friendRequest.findUnique({ where: { id: incoming.request.id } })).status, "accepted");
  assert.equal(await database.friendship.count(), 2);
});

test("the send socket notifies the other participant when a crossed request is accepted", async () => {
  await sendFriendRequest(database, "bob", "alice");
  const source = fs.readFileSync(path.join(__dirname, "../src/index.js"), "utf8");
  const start = source.indexOf('  socket.on("friends:request:send",');
  const end = source.indexOf('  // Accept friend request', start);
  let handler;
  const emissions = [];
  vm.runInNewContext(source.slice(start, end), {
    socket: { data: { userId: "alice" }, on: (_event, callback) => { handler = callback; } },
    prisma: database,
    resolveUserId: async (_prisma, userId) => userId,
    sendFriendRequest,
    emitToSocialUser: (...args) => emissions.push(args),
    require: name => name === "./social/userPublic" ? { toPublicUser } : require(name),
  });
  const acknowledgement = await new Promise(resolve => handler({ targetUserId: "bob" }, resolve));
  assert.equal(acknowledgement.success, true);
  assert.ok(acknowledgement.friendship);
  assert.equal(emissions.length, 1);
  assert.equal(emissions[0][0], "bob");
  assert.equal(emissions[0][1], "friends:request:accepted");
  assert.equal(emissions[0][2].friend.id, "alice");
  assert.equal(emissions[0][2].friend.customization, undefined);
});
