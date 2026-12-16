const test = require("node:test");
const assert = require("node:assert/strict");
const { PrismaClient } = require("@prisma/client");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { getUserClan, searchClans, getPopularClans, joinClan, requestJoinClan, sendClanMessage, getClanMessages } = require("../src/social/clans");

test("social panel clan queries and chat match the current database schema", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "partychaos-social-clans-"));
  const databaseUrl = `file:${path.join(directory, "qa.db").replaceAll("\\", "/")}`;
  fs.writeFileSync(path.join(directory, "qa.db"), "");
  const schema = path.resolve(__dirname, "../prisma/schema.prisma");
  const setup = spawnSync(process.execPath, [require.resolve("prisma/build/index.js"), "db", "push", "--schema", schema, "--skip-generate"], { env: { ...process.env, DATABASE_URL: databaseUrl }, encoding: "utf8", windowsHide: true });
  assert.equal(setup.status, 0, setup.stderr || setup.stdout);
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  try {
    const owner = await prisma.user.create({ data: { email: "owner@social.test", nickname: "Владелец" } });
    const guest = await prisma.user.create({ data: { email: "guest@social.test", nickname: "Гость" } });
    const other = await prisma.user.create({ data: { email: "other@social.test", nickname: "Другой" } });
    const open = await prisma.clan.create({ data: { name: "Открытая компания", ownerId: owner.id, isOpen: true } });
    const closed = await prisma.clan.create({ data: { name: "Закрытая компания", ownerId: owner.id, isOpen: false } });
    await prisma.clanMember.create({ data: { clanId: open.id, userId: owner.id, role: "leader" } });
    const mine = await getUserClan(prisma, owner.id);
    assert.equal(mine.success, true);
    assert.equal(mine.clan.owner.id, owner.id);
    assert.equal(mine.clan._count.members, 1);
    const found = await searchClans(prisma, "компания");
    assert.equal(found.success, true);
    assert.equal(found.clans.length, 2);
    assert.equal((await getPopularClans(prisma)).success, true);
    assert.equal((await joinClan(prisma, guest.id, closed.id)).success, false);
    assert.equal((await joinClan(prisma, guest.id, open.id)).success, true);
    assert.equal((await requestJoinClan(prisma, other.id, closed.id, "Хочу играть")).success, true);
    const sent = await sendClanMessage(prisma, owner.id, open.id, "Собираемся играть в Alias!");
    assert.equal(sent.success, true);
    const history = await getClanMessages(prisma, guest.id, open.id, { limit: 50 });
    assert.equal(history.success, true);
    assert.equal(history.messages[0].content, "Собираемся играть в Alias!");
    assert.equal((await getClanMessages(prisma, other.id, open.id)).success, false);
  } finally {
    await prisma.$disconnect();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
