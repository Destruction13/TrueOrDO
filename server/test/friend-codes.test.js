const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { PrismaClient } = require("@prisma/client");
const { normalizeFriendCode, formatFriendCode, issueFriendCode, lookupFriendCode, registerFriendCodes } = require("../src/social/friend-codes");
const { sendFriendRequest, acceptFriendRequest } = require("../src/social/friends");

let prisma, directory, alice, bob;
test.before(async () => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "partychaos-friend-codes-"));
  const filename = path.join(directory, "qa.db");
  fs.writeFileSync(filename, "");
  const url = `file:${filename.replaceAll("\\", "/")}`;
  const setup = spawnSync(process.execPath, [require.resolve("prisma/build/index.js"), "db", "push", "--schema", path.resolve(__dirname, "../prisma/schema.prisma"), "--skip-generate"], { env: { ...process.env, DATABASE_URL: url }, windowsHide: true, encoding: "utf8" });
  assert.equal(setup.status, 0, setup.stderr || setup.stdout);
  prisma = new PrismaClient({ datasources: { db: { url } } });
  alice = await prisma.user.create({ data: { email: "alice@codes.test", nickname: "Алиса" } });
  bob = await prisma.user.create({ data: { email: "bob@codes.test", nickname: "Борис" } });
});
test.after(async () => {
  await prisma?.$disconnect();
  if (directory) {
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(directory).startsWith("partychaos-friend-codes-"));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("codes accept grouping separators while rejecting malformed input", () => {
  assert.equal(normalizeFriendCode("123 456-789"), "123456789");
  for (const value of [null, {}, "123", "1234567890", "abc123456789", "1".repeat(100)]) assert.equal(normalizeFriendCode(value), null);
  assert.equal(formatFriendCode("123456789"), "123 456 789");
});

test("concurrent first use persists one stable unique account code", async () => {
  const results = await Promise.all([issueFriendCode(prisma, alice.id), issueFriendCode(prisma, alice.id)]);
  assert.match(results[0], /^[1-9]\d{8}$/);
  assert.equal(results[0], results[1]);
  assert.equal(await issueFriendCode(prisma, alice.id), results[0]);
  assert.notEqual(await issueFriendCode(prisma, bob.id), results[0]);
});

test("lookup exposes only the public account and supports the normal request lifecycle", async () => {
  const code = await issueFriendCode(prisma, bob.id);
  const found = await lookupFriendCode(prisma, alice.id, formatFriendCode(code));
  assert.equal(found.success, true);
  assert.equal(found.user.id, bob.id);
  assert.equal(found.user.friendshipStatus, "none");
  assert.equal(found.user.email, undefined);
  assert.equal(found.user.friendCode, undefined);
  const sent = await sendFriendRequest(prisma, alice.id, found.user.id);
  assert.equal(sent.success, true);
  assert.equal((await lookupFriendCode(prisma, alice.id, code)).user.friendshipStatus, "pending_sent");
  assert.equal((await lookupFriendCode(prisma, bob.id, await issueFriendCode(prisma, alice.id))).user.friendshipStatus, "pending_received");
  assert.equal((await acceptFriendRequest(prisma, bob.id, sent.request.id)).success, true);
  assert.equal((await lookupFriendCode(prisma, alice.id, code)).user.friendshipStatus, "friends");
});

test("renewal invalidates the old code while preserving friends and profile", async () => {
  const oldCode = await issueFriendCode(prisma, bob.id);
  const newCode = await issueFriendCode(prisma, bob.id, true);
  assert.notEqual(oldCode, newCode);
  assert.equal((await lookupFriendCode(prisma, alice.id, oldCode)).success, false);
  const found = await lookupFriendCode(prisma, alice.id, newCode);
  assert.equal(found.user.id, bob.id);
  assert.equal(found.user.nickname, "Борис");
  assert.equal(found.user.friendshipStatus, "friends");
});

test("self lookup and blocked accounts cannot be added by code", async () => {
  assert.match((await lookupFriendCode(prisma, alice.id, await issueFriendCode(prisma, alice.id))).error, /ваш код/);
  await prisma.blockedUser.create({ data: { userId: bob.id, blockedId: alice.id } });
  assert.equal((await lookupFriendCode(prisma, alice.id, await issueFriendCode(prisma, bob.id))).success, false);
  await prisma.blockedUser.deleteMany();
});

test("socket handlers require authentication and limit renewal attempts", async () => {
  const handlers = {};
  const socket = { data: {}, on: (event, handler) => { handlers[event] = handler; } };
  const emitted = [];
  registerFriendCodes(socket, prisma, (...args) => emitted.push(args));
  const call = (event, payload = {}) => new Promise(resolve => handlers[event](payload, resolve));
  assert.equal((await call("friends:code:get")).success, false);
  socket.data.userId = alice.id;
  for (let i = 0; i < 3; i++) assert.equal((await call("friends:code:regenerate")).success, true);
  assert.match((await call("friends:code:regenerate")).error, /много попыток/);
  assert.equal(emitted.length, 3);
});
