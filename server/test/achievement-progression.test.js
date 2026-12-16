const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { createRequire } = require("node:module");
const { PrismaClient } = require("@prisma/client");
const { ACHIEVEMENT_CATALOG, ensureAchievementCatalog, TIER_XP } = require("../src/game/achievements/catalog");
const { serializeAchievement, metricValue, grantAchievementTier, conditionMet } = require("../src/game/achievements/progression");
const {setFeaturedAchievements}=require("../src/auth/featured-achievements");

let db, directory, engine;
test.before(async () => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "partychaos-achievement-progression-"));
  db = new PrismaClient({datasources:{db:{url:`file:${path.join(directory,"test.db").replaceAll("\\","/")}`}}});
  await db.$executeRawUnsafe('CREATE TABLE "User" ("id" TEXT PRIMARY KEY, "xp" INTEGER DEFAULT 0, "level" INTEGER DEFAULT 1, "loginStreak" INTEGER DEFAULT 0, "updatedAt" DATETIME DEFAULT CURRENT_TIMESTAMP)');
  await db.$executeRawUnsafe(`CREATE TABLE "Achievement" ("id" TEXT PRIMARY KEY,"slug" TEXT UNIQUE,"name" TEXT,"description" TEXT,"icon" TEXT,"category" TEXT,"gameType" TEXT,"rarity" TEXT,"xpReward" INTEGER,"unlockCondition" TEXT,"isSecret" BOOLEAN DEFAULT 0,"isActive" BOOLEAN DEFAULT 1,"sortOrder" INTEGER DEFAULT 0,"createdAt" DATETIME DEFAULT CURRENT_TIMESTAMP)`);
  await db.$executeRawUnsafe(`CREATE TABLE "UserAchievement" ("id" TEXT PRIMARY KEY,"userId" TEXT,"achievementId" TEXT,"level" INTEGER DEFAULT 1,"unlockedAt" DATETIME DEFAULT CURRENT_TIMESTAMP,"leveledUpAt" DATETIME DEFAULT CURRENT_TIMESTAMP,"isFeatured" BOOLEAN DEFAULT 0,"featuredOrder" INTEGER, UNIQUE("userId","achievementId"))`);
  await db.$executeRawUnsafe(`CREATE TABLE "UserGameStats" ("id" TEXT PRIMARY KEY,"userId" TEXT,"gameType" TEXT,"gamesPlayed" INTEGER DEFAULT 0,"gamesWon" INTEGER DEFAULT 0,"timePlayed" INTEGER DEFAULT 0,"customStats" TEXT DEFAULT '{}',"lastPlayedAt" DATETIME,"createdAt" DATETIME DEFAULT CURRENT_TIMESTAMP,"updatedAt" DATETIME DEFAULT CURRENT_TIMESTAMP, UNIQUE("userId","gameType"))`);
  await ensureAchievementCatalog(db);
  const enginePath = path.join(__dirname,"../src/game/stats.js"), nativeRequire = createRequire(enginePath), module={exports:{}};
  vm.runInNewContext(fs.readFileSync(enginePath,"utf8"),{require:name=>name==="@prisma/client"?{PrismaClient:function(){return db;}}:nativeRequire(name),module,exports:module.exports,console:{log(){},error:console.error},Date,Intl,Map,Set,Promise});
  engine=module.exports;
});
test.beforeEach(async () => {
  await db.$executeRawUnsafe('DROP TRIGGER IF EXISTS "reject_xp"');
  await db.userAchievement.deleteMany();
  await db.userGameStats.deleteMany();
  await db.$executeRawUnsafe('DELETE FROM "User"');
  await db.$executeRawUnsafe('INSERT INTO "User" ("id") VALUES (?)',"player");
});
test.after(async () => {
  if (db) await db.$disconnect();
  if (directory) {assert.equal(path.dirname(path.resolve(directory)),path.resolve(os.tmpdir()));assert.ok(path.basename(directory).startsWith("partychaos-achievement-progression-"));fs.rmSync(directory,{recursive:true,force:true});}
});
const row = slug => ACHIEVEMENT_CATALOG.find(item=>item.slug===slug);
const addStats = (gameType,customStats={},more={}) => db.userGameStats.create({data:{userId:"player",gameType,customStats:JSON.stringify(customStats),...more}});

test("the catalogue covers each live game with six illustrated lines and preserves existing account slugs", async () => {
  assert.equal(ACHIEVEMENT_CATALOG.length,32);
  for (const gameType of ["tod","alias","emotional","codenames"]) {
    const items=ACHIEVEMENT_CATALOG.filter(item=>item.gameType===gameType);
    assert.equal(items.length,6);
    assert.ok(items.some(item=>JSON.parse(item.unlockCondition).levels?.length===5));
    assert.ok(items.every(item=>item.icon===`/illustrations/achievements/${item.slug}.webp`));
  }
  assert.equal((await db.achievement.findMany()).length,32);
  assert.ok(row("loyalty-vip") && row("secret-all-games"));
});

test("progress reads counters from the matching game and counts account totals across games", () => {
  const stats=[{gameType:"alias",gamesPlayed:3,customStats:'{"wordsGuessed":20}'},{gameType:"codenames",gamesPlayed:7,customStats:'{"wordsGuessed":499}'}];
  assert.equal(metricValue(row("alias-word-master"),stats),20);
  assert.equal(metricValue(row("social-party-soul"),stats),10);
  const dto=serializeAchievement(row("alias-word-master"),{level:1},stats);
  assert.equal(dto.progress.current,20);assert.equal(dto.progress.target,50);assert.equal(dto.progress.previousTarget,10);
  assert.equal(dto.progress.percent,25);assert.equal(dto.nextTierXp,25);assert.equal(dto.tiers[3].rarity,"heroic");
  assert.equal(serializeAchievement(row("alias-word-master"),null,stats).level,0);
});

test("one result crosses all five tiers, credits every reward exactly once and rechecking concurrently is idempotent", async () => {
  const stats=await addStats("tod",{truthsCompleted:500});
  const notifications=[];
  const io={sockets:{sockets:new Map([["mine",{id:"mine",data:{userId:"player"}}],["other",{id:"other",data:{userId:"someone-else"}}]])},to:id=>({emit:(event,payload)=>notifications.push({id,event,payload})})};
  const [a,b]=await Promise.all([engine.checkAndUnlockAchievements("player","tod",stats,{truthsCompleted:500},io),engine.checkAndUnlockAchievements("player","tod",stats,{truthsCompleted:500},io)]);
  const lines=[...a,...b].filter(item=>item.achievement.slug==="tod-truth-master");
  assert.equal(lines.length,5);
  assert.deepEqual(Array.from(lines,item=>item.xpReward),TIER_XP);
  assert.equal((await db.userAchievement.findFirst({where:{achievement:{slug:"tod-truth-master"}}})).level,5);
  const user=await db.user.findUnique({where:{id:"player"},select:{xp:true,level:true}});
  assert.equal(user.xp,395); // five tiers (385) and first truth (10)
  assert.equal(user.level,4);
  const achievementEvents=notifications.filter(item=>item.event==="achievement:unlocked");
  assert.equal(achievementEvents.length,6);assert.ok(achievementEvents.every(item=>item.id==="mine" && item.payload.userId==="player"));
  const profileEvents=notifications.filter(item=>item.event==="user:profile:updated");
  assert.equal(profileEvents.length,1);assert.equal(profileEvents[0].id,"mine");
  assert.deepEqual(profileEvents[0].payload,{id:"player",xp:395,level:4});
  assert.ok(notifications.every(item=>item.id==="mine"));
});

test("event award batches publish one authoritative minimal progression snapshot only to their owner", async () => {
  const notifications=[];
  const io={sockets:{sockets:new Map([["mine",{id:"mine",data:{userId:"player"}}],["other",{id:"other",data:{userId:"other-user"}}],["guest",{id:"guest",data:{}}]])},to:id=>({emit:(event,payload)=>notifications.push({id,event,payload})})};
  await Promise.all([engine.unlockAchievementByEvent("player","registration",{},io),engine.unlockAchievementByEvent("player","registration",{},io)]);
  assert.equal(notifications.filter(item=>item.event==="achievement:unlocked").length,1);
  const profiles=notifications.filter(item=>item.event==="user:profile:updated");
  assert.equal(profiles.length,1);assert.equal(profiles[0].id,"mine");
  assert.deepEqual(profiles[0].payload,{id:"player",xp:10,level:1});
  assert.ok(notifications.every(item=>item.id==="mine"));
});

test("XP failure rolls back the unlocked tier and a stale level cannot receive XP again", async () => {
  const achievement=await db.achievement.findUnique({where:{slug:"alias-word-master"}});
  await db.$executeRawUnsafe('CREATE TRIGGER "reject_xp" BEFORE UPDATE OF "xp" ON "User" BEGIN SELECT RAISE(ABORT, \'rejected XP\'); END');
  await assert.rejects(grantAchievementTier(db,"player",achievement,1));
  assert.equal(await db.userAchievement.count(),0);
  await db.$executeRawUnsafe('DROP TRIGGER "reject_xp"');
  assert.equal(await grantAchievementTier(db,"player",achievement,1),true);
  assert.equal(await grantAchievementTier(db,"player",achievement,1),false);
  assert.equal(await grantAchievementTier(db,"player",achievement,2),true);
  assert.equal(await grantAchievementTier(db,"player",achievement,2),false);
  assert.equal((await db.user.findUnique({where:{id:"player"},select:{xp:true}})).xp,35);
});

test("Alias round best score is persisted before skill checks and increments survive simultaneous results", async () => {
  await Promise.all([engine.updateUserStatsById("player","alias",{customStats:{wordsGuessed:12,turnsPlayed:1},currentTurn:{wordsGuessed:12}},null),engine.updateUserStatsById("player","alias",{customStats:{wordsGuessed:4,turnsPlayed:1},currentTurn:{wordsGuessed:4}},null)]);
  const stats=await db.userGameStats.findUnique({where:{userId_gameType:{userId:"player",gameType:"alias"}}});
  assert.deepEqual(JSON.parse(stats.customStats),{wordsGuessed:16,turnsPlayed:2,bestRound:12});
  assert.equal(await db.userAchievement.count({where:{achievement:{slug:"alias-speedster"}}}),1);
});

test("events and secrets use server conditions and conceal locked secret details", () => {
  assert.equal(conditionMet(row("social-newcomer"),1,{eventType:"registration"}),true);
  assert.equal(conditionMet(row("loyalty-vip"),1,{eventType:"subscription",eventData:{tier:"PRO"}}),false);
  assert.equal(conditionMet(row("secret-night-owl"),1,{gameType:"alias",now:new Date("2026-11-08T00:30:00Z")}),true);
  assert.equal(conditionMet(row("secret-night-owl"),1,{gameType:"alias",now:new Date("2026-11-08T03:30:00Z")}),false);
  const hidden=serializeAchievement(row("secret-night-owl"),null,[],{},{hideSecret:true});
  assert.equal(hidden.name,"???");assert.equal(hidden.nextDescription,null);assert.deepEqual(hidden.tiers,[]);assert.equal(hidden.unlockCondition,undefined);
});

test("authenticated catalogue returns locked progress, owned tiers and a masked secret without leaking another player's counters", async () => {
  await addStats("alias",{wordsGuessed:20});
  const achievement=await db.achievement.findUnique({where:{slug:"alias-word-master"}});
  await grantAchievementTier(db,"player",achievement,1);
  const source=fs.readFileSync(path.join(__dirname,"../src/auth/routes.js"),"utf8");
  const start=source.indexOf('  // The catalogue and user endpoint'),end=source.indexOf('  // Установить избранные достижения',start),handlers={};
  vm.runInNewContext(source.slice(start,end),{router:{get:(route,...args)=>{handlers[route]=args[args.length-1];}},prisma:db,ensureAchievementCatalog,serializeAchievement,requireAuth(){},console});
  let payload;
  const res={json:value=>{payload=value;},status:code=>{assert.fail(`Unexpected HTTP ${code}`);}};
  await handlers["/me/achievements"]({session:{userId:"player"}},res);
  assert.equal(payload.all.length,32);
  const owned=payload.all.find(item=>item.slug==="alias-word-master"),locked=payload.all.find(item=>item.slug==="alias-games");
  assert.equal(owned.level,1);assert.equal(owned.progress.current,20);assert.equal(owned.nextTierXp,25);
  assert.equal(locked.level,0);assert.equal(locked.locked,true);assert.equal(locked.progress.current,0);
  assert.equal(payload.all.find(item=>item.slug==="secret-night-owl").name,"???");
  assert.equal(payload.unlocked,1);assert.equal(payload.byCategory.game_alias.length,1);
  await handlers["/achievements"]({},res);
  assert.equal(payload.achievements.find(item=>item.slug==="alias-word-master").progress,undefined);
  assert.equal(payload.achievements.find(item=>item.slug==="secret-night-owl").unlockCondition,undefined);
});

test("personal API keeps all nine ordered showcase entries and explicitly returns the mini three", async () => {
  const selections=ACHIEVEMENT_CATALOG.filter(item=>!item.isSecret).slice(0,9).map(item=>item.slug).reverse();
  for (const slug of selections) {
    const achievement=await db.achievement.findUnique({where:{slug}});
    await grantAchievementTier(db,"player",achievement,1);
  }
  await setFeaturedAchievements(db,"player",selections);
  const source=fs.readFileSync(path.join(__dirname,"../src/auth/routes.js"),"utf8"),handlers={};
  const start=source.indexOf('  // The catalogue and user endpoint'),end=source.indexOf('  // Установить избранные достижения',start);
  vm.runInNewContext(source.slice(start,end),{router:{get:(route,...args)=>{handlers[route]=args[args.length-1];}},prisma:db,ensureAchievementCatalog,serializeAchievement,requireAuth(){},console});
  let payload;await handlers["/me/achievements"]({session:{userId:"player"}},{json:value=>{payload=value;},status:code=>assert.fail(`Unexpected HTTP ${code}`)});
  assert.deepEqual(Array.from(payload.featured,row=>row.slug),selections);
  assert.deepEqual(Array.from(payload.miniFeatured,row=>row.slug),selections.slice(0,3));
  assert.equal(payload.featured.length,9);assert.equal(payload.miniFeatured.length,3);
});
