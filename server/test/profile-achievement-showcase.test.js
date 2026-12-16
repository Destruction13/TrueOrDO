const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const profileRequire = require("node:module").createRequire(path.join(__dirname, "../src/social/profile.js"));
const { PrismaClient } = require("@prisma/client");
const {
  FeaturedAchievementsValidationError,
  setFeaturedAchievements,
} = require("../src/auth/featured-achievements");

let database;
let directory;
const achievementSlugs = ["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta", "theta", "iota", "unearned", "foreign"];

test.before(async () => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "partychaos-showcase-"));
  database = new PrismaClient({
    datasources: { db: { url: `file:${path.join(directory, "showcase.db").replaceAll("\\", "/")}` } },
  });
  // Keep legacy duplicate rows possible, so highest-level selection is exercised.
  await database.$executeRawUnsafe(`CREATE TABLE "Achievement" ("id" TEXT PRIMARY KEY, "slug" TEXT UNIQUE,
    "name" TEXT DEFAULT '', "description" TEXT DEFAULT '', "icon" TEXT DEFAULT '',
    "rarity" TEXT DEFAULT 'common', "unlockCondition" TEXT DEFAULT '{}')`);
  await database.$executeRawUnsafe(`CREATE TABLE "UserAchievement" (
    "id" TEXT PRIMARY KEY, "userId" TEXT, "achievementId" TEXT, "level" INTEGER,
    "isFeatured" BOOLEAN, "featuredOrder" INTEGER, "unlockedAt" DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  for (const slug of achievementSlugs) {
    await database.$executeRawUnsafe('INSERT INTO "Achievement" ("id", "slug") VALUES (?, ?)', `achievement-${slug}`, slug);
  }
});

test.beforeEach(async () => {
  await database.$executeRawUnsafe('DROP TRIGGER IF EXISTS "fail_showcase_update"');
  await database.$executeRawUnsafe('DELETE FROM "UserAchievement"');
  const insert = (id, userId, slug, level, isFeatured, featuredOrder) => database.$executeRawUnsafe(
    'INSERT INTO "UserAchievement" ("id", "userId", "achievementId", "level", "isFeatured", "featuredOrder") VALUES (?, ?, ?, ?, ?, ?)',
    id, userId, `achievement-${slug}`, level, isFeatured, featuredOrder,
  );
  await insert("player-alpha-low", "player", "alpha", 1, true, 1);
  await insert("player-alpha-high", "player", "alpha", 5, false, null);
  await insert("player-beta", "player", "beta", 2, true, 0);
  for (const slug of ["gamma", "delta", "epsilon", "zeta", "eta", "theta", "iota"]) {
    await insert(`player-${slug}`, "player", slug, 1, false, null);
  }
  await insert("other-alpha", "other", "alpha", 5, true, 0);
  await insert("other-foreign", "other", "foreign", 1, true, 1);
});

test.after(async () => {
  if (database) await database.$disconnect();
  if (directory) {
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(directory).startsWith("partychaos-showcase-"));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

const savedRows = () => database.userAchievement.findMany({
  select: { id: true, userId: true, achievementId: true, level: true, isFeatured: true, featuredOrder: true },
  orderBy: { id: "asc" },
});

test("malformed, duplicate and oversized selections keep the saved showcase unchanged", async () => {
  const before = await savedRows();
  for (const ids of [null, {}, "alpha", [null], [4], [" "], ["alpha", " alpha "], achievementSlugs.slice(0, 10)]) {
    await assert.rejects(setFeaturedAchievements(database, "player", ids), FeaturedAchievementsValidationError);
    assert.deepEqual(await savedRows(), before);
  }
});

test("unknown, unearned, foreign-only slugs and row IDs cannot replace a showcase", async () => {
  const before = await savedRows();
  for (const slug of ["missing", "unearned", "foreign", "player-alpha-high", "other-alpha"]) {
    await assert.rejects(setFeaturedAchievements(database, "player", ["beta", slug]), FeaturedAchievementsValidationError);
    assert.deepEqual(await savedRows(), before);
  }
});

test("showcase save trims slugs, preserves explicit order and selects only the highest earned level", async () => {
  const otherBefore = (await savedRows()).filter(row => row.userId === "other");
  assert.deepEqual(await setFeaturedAchievements(database, "player", [" alpha ", "gamma", "beta"]), ["alpha", "gamma", "beta"]);
  const rows = await savedRows();
  assert.deepEqual(rows.filter(row => row.userId === "other"), otherBefore);
  assert.deepEqual(rows.filter(row => row.userId === "player" && row.isFeatured)
    .sort((a, b) => a.featuredOrder - b.featuredOrder).map(row => [row.id, row.featuredOrder]), [
    ["player-alpha-high", 0], ["player-gamma", 1], ["player-beta", 2],
  ]);
  assert.equal(rows.find(row => row.id === "player-alpha-low").isFeatured, false);
  assert.equal(rows.find(row => row.id === "player-alpha-low").featuredOrder, null);
});

test("exactly nine earned achievements can be saved and an empty list clears only the owner", async () => {
  const otherBefore = (await savedRows()).filter(row => row.userId === "other");
  const ids = achievementSlugs.slice(0, 9).reverse();
  await setFeaturedAchievements(database, "player", ids);
  const featured = (await savedRows()).filter(row => row.userId === "player" && row.isFeatured)
    .sort((a, b) => a.featuredOrder - b.featuredOrder);
  assert.deepEqual(featured.map(row => row.achievementId), ids.map(id => `achievement-${id}`));
  await setFeaturedAchievements(database, "player", []);
  const rows = await savedRows();
  assert.equal(rows.filter(row => row.userId === "player" && row.isFeatured).length, 0);
  assert.ok(rows.filter(row => row.userId === "player").every(row => row.featuredOrder === null));
  assert.deepEqual(rows.filter(row => row.userId === "other"), otherBefore);
});

test("a database failure after reset and the first selection rolls the entire save back", async () => {
  const before = await savedRows();
  await database.$executeRawUnsafe(`CREATE TRIGGER "fail_showcase_update" BEFORE UPDATE ON "UserAchievement"
    WHEN NEW."isFeatured" = 1 AND NEW."featuredOrder" = 1
    BEGIN SELECT RAISE(ABORT, 'Showcase write failed'); END`);
  await assert.rejects(setFeaturedAchievements(database, "player", ["alpha", "gamma"]));
  assert.deepEqual(await savedRows(), before);
});

function routeHandler() {
  const source = fs.readFileSync(path.join(__dirname, "../src/auth/routes.js"), "utf8");
  const start = source.indexOf('  router.patch("/me/achievements/featured",');
  const end = source.indexOf('  router.get("/me/customization",', start);
  let handler;
  vm.runInNewContext(source.slice(start, end), {
    router: { patch: (_route, _auth, callback) => { handler = callback; } },
    requireAuth() {},
    prisma: database,
    setFeaturedAchievements,
    FeaturedAchievementsValidationError,
    console: { error() {} },
  });
  return async body => {
    let status = 200;
    let payload;
    const response = { status(code) { status = code; return response; }, json(value) { payload = value; } };
    await handler({ session: { userId: "player" }, body }, response);
    return { status, payload };
  };
}

test("the route uses the session owner and returns validation failures without a successful acknowledgement", async () => {
  const send = routeHandler();
  const before = await savedRows();
  const invalid = await send({ achievementIds: ["foreign"], userId: "other" });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.payload.success, undefined);
  assert.deepEqual(await savedRows(), before);
  const saved = await send({ achievementIds: [" gamma "], userId: "other" });
  assert.equal(saved.status, 200);
  assert.equal(saved.payload.success, true);
  assert.deepEqual(saved.payload.achievementIds, ["gamma"]);
  assert.deepEqual((await savedRows()).filter(row => row.userId === "other"), before.filter(row => row.userId === "other"));
});

function profileModule(achievements, catalog = []) {
  const user = {
    id: "player", nickname: "Player", createdAt: new Date("2026-01-01"), onlineStatus: "online", level: 1, xp: 0,
    profileGames: [], profileWidgets: [], gameStats: [], achievements,
  };
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src/social/profile.js"), "utf8"), {
    require: name => name === "@prisma/client"
      ? { PrismaClient: function () { return { user: { findUnique: async () => user }, userActivity: { findMany: async () => [] }, achievement: { findMany: async () => catalog } }; } }
      : name === "./friends" ? { getFriendshipStatus: async () => ({ status: "none" }) } : profileRequire(name),
    module, exports: module.exports, console, Date,
  });
  return module.exports;
}

test("the full profile deduplicates earned levels, counts unique slugs and orders featured DTOs", async () => {
  const earned = (slug, level, isFeatured, featuredOrder, day) => ({
    id: `earned-${slug}-${level}`, level, isFeatured, featuredOrder, unlockedAt: new Date(`2026-01-0${day}`),
    achievement: { id: `achievement-${slug}`, slug, name: "Shared display name", description: "Earned", icon: "★", rarity: "rare" },
  });
  const api = profileModule([
    earned("alpha", 1, true, 1, 4), earned("beta", 2, true, 0, 2),
    earned("alpha", 5, false, null, 3), earned("gamma", 1, false, null, 1),
  ]);
  const result = await api.getFullProfile("player", "player");
  const achievements = JSON.parse(JSON.stringify(result.profile.achievements));
  assert.equal(achievements.total, 3);
  assert.deepEqual(achievements.featured.map(row => [row.slug, row.level, row.featuredOrder]), [["beta", 2, 0], ["alpha", 5, 1]]);
  assert.deepEqual(achievements.all.map(row => row.slug), ["beta", "alpha", "gamma"]);
  assert.equal(achievements.all.find(row => row.slug === "gamma").isFeatured, false);
  assert.equal(achievements.all.find(row => row.slug === "gamma").featuredOrder, null);
});

test("full profile returns nine ordered showcase entries and the first three explicitly for mini profiles", async () => {
  const earned=achievementSlugs.slice(0,9).map((slug,index)=>({
    id:`owned-${slug}`,level:1,isFeatured:true,featuredOrder:8-index,unlockedAt:new Date("2026-11-08"),
    achievement:{id:`achievement-${slug}`,slug,name:slug,description:slug,icon:"trophy",rarity:"common"},
  }));
  const result=await profileModule(earned).getFullProfile("player","player");
  const achievements=JSON.parse(JSON.stringify(result.profile.achievements));
  assert.equal(achievements.featured.length,9);
  assert.deepEqual(achievements.featured.map(row=>row.slug),achievementSlugs.slice(0,9).reverse());
  assert.deepEqual(achievements.miniFeatured.map(row=>row.slug),achievementSlugs.slice(0,9).reverse().slice(0,3));
});

test("public full profile includes locked catalogue tiers without replacing owned semantics or exposing locked secrets", async () => {
  const progressive={id:"progressive",slug:"progressive",name:"Слова",description:"Объясните {value} слов",icon:"book",rarity:"common",gameType:"alias",isActive:true,xpReward:10,unlockCondition:JSON.stringify({type:"count",field:"wordsGuessed",gameType:"alias",levels:[5,20,60,150,400]})};
  const locked={id:"locked",slug:"locked",name:"Точная догадка",description:"Угадайте 5 слов",icon:"eye",rarity:"rare",xpReward:25,unlockCondition:JSON.stringify({type:"count",field:"wordsGuessed",gameType:"codenames",value:5})};
  const secret={id:"secret",slug:"secret",name:"Hidden name",description:"Hidden condition",icon:"/private-secret.webp",rarity:"secret",xpReward:75,isSecret:true,unlockCondition:JSON.stringify({type:"time",hour:3})};
  const earned=[{id:"owned",level:2,isFeatured:true,featuredOrder:0,unlockedAt:new Date("2026-11-08"),achievement:progressive}];
  const result=await profileModule(earned,[progressive,locked,secret]).getFullProfile("player","player");
  const achievements=result.profile.achievements;
  assert.equal(achievements.total,1);assert.equal(achievements.all.length,1);assert.equal(achievements.catalog.length,3);
  const partial=achievements.catalog.find(row=>row.slug==="progressive");
  assert.equal(partial.level,2);assert.equal(partial.hasUnearnedTiers,true);assert.equal(partial.remainingTierCount,3);
  assert.deepEqual(Array.from(partial.tiers,row=>row.earned),[true,true,false,false,false]);
  const unopened=achievements.catalog.find(row=>row.slug==="locked");assert.equal(unopened.locked,true);assert.equal(unopened.level,0);
  const concealed=achievements.catalog.find(row=>row.slug==="secret");assert.equal(concealed.name,"???");assert.equal(concealed.description,"Секретное достижение");assert.equal(concealed.tiers.length,0);assert.equal(concealed.unlockCondition,undefined);
});

test("full profile resolves progressive earned-level rarity and every description placeholder from SQLite", async () => {
  await database.$executeRawUnsafe(
    'UPDATE "Achievement" SET "description" = ?, "rarity" = ?, "unlockCondition" = ? WHERE "slug" = ?',
    "Earn {value}; target {target}; repeat {value} / {target}", "common", JSON.stringify({ levels: [10, 30] }), "beta",
  );
  const read = async () => {
    const earned = await database.userAchievement.findMany({
      where: { userId: "player", achievement: { slug: "beta" } },
      select: {
        id: true, level: true, isFeatured: true, featuredOrder: true, unlockedAt: true,
        achievement: { select: { id: true, slug: true, name: true, description: true, icon: true, rarity: true, unlockCondition: true } },
      },
    });
    return (await profileModule(earned).getFullProfile("player", "player")).profile.achievements;
  };
  const achievements = await read();
  assert.equal(achievements.all[0].level, 2);
  assert.equal(achievements.all[0].rarity, "rare");
  assert.equal(achievements.all[0].description, "Earn 30; target 30; repeat 30 / 30");
  assert.equal(achievements.all[0].isProgressive, true);
  assert.equal(achievements.featured[0].description, achievements.all[0].description);
  await database.userAchievement.updateMany({ where: { id: "player-beta" }, data: { level: 7 } });
  assert.equal((await read()).all[0].rarity, "legendary");
  for (const condition of ["{", "null", '{"levels":"invalid"}', '{"levels":null}']) {
    await database.$executeRawUnsafe('UPDATE "Achievement" SET "unlockCondition" = ? WHERE "slug" = ?', condition, "beta");
    const malformed = (await read()).all[0];
    assert.equal(malformed.rarity, "common");
    assert.equal(malformed.isProgressive, false);
    assert.equal(malformed.description, "Earn {value}; target {target}; repeat {value} / {target}");
  }
});
