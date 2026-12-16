const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {createRequire}=require("node:module");
const {formatActivityRecord,formatCurrentActivity,activityGroupKey}=require("../src/social/activity-model");
const at=new Date("2026-11-08T08:00:00Z");

test("recorded Party game titles and covers are canonical, with explicit minutes and seconds",()=>{
  const activity=formatActivityRecord({id:"a",activityType:"played",gameType:"emotional",gameName:"Velius",duration:12,createdAt:at,details:'{"playersCount":4}'});
  assert.equal(activity.name,"Эмоциональный интеллект");assert.equal(activity.title,activity.name);assert.equal(activity.coverUrl,"/covers/Emotional.jpg");
  assert.equal(activity.duration,12);assert.equal(activity.durationSeconds,720);assert.equal(activity.durationFormatted,"12 мин");assert.equal(activity.endedAt,at.toISOString());assert.equal(activity.startedAt,"2026-11-08T07:48:00.000Z");
  const precise=formatActivityRecord({id:"precise",gameType:"alias",duration:12,createdAt:at,details:JSON.stringify({startedAt:"2026-11-08T07:47:26Z",endedAt:at.toISOString(),durationSeconds:754})});
  assert.equal(precise.duration,12);assert.equal(precise.durationSeconds,754);
});

test("custom games keep their actual titles and images and malformed activity details cannot break the profile",()=>{
  const custom=formatActivityRecord({id:"custom",activityType:"played",gameType:"external",gameName:"Celeste",duration:3,createdAt:at,details:'{"coverUrl":"https://example.com/celeste.jpg"}'});
  assert.equal(custom.name,"Celeste");assert.equal(custom.coverUrl,"https://example.com/celeste.jpg");assert.equal(custom.path,null);
  assert.notEqual(activityGroupKey({gameType:"external",gameName:"Celeste"}),activityGroupKey({gameType:"external",gameName:"Hades"}));
  assert.equal(formatActivityRecord({id:"broken",gameType:"alias",createdAt:at,details:"{"}).name,"Alias");
  assert.equal(formatActivityRecord({id:"unsafe",gameName:"Custom",createdAt:at,details:'{"coverUrl":"javascript:alert(1)"}'}).coverUrl,null);
});

test("live metadata uses real elapsed time and requires a validated room for joining",()=>{
  const user={currentGameType:"alias",currentRoomCode:"ABC",onlineStatus:"idle"};
  const current=formatCurrentActivity(user,{startedAt:at,now:at.getTime()+125000,canJoin:true});
  assert.equal(current.coverUrl,"/covers/Alias.jpg");assert.equal(current.durationSeconds,125);assert.equal(current.elapsedMinutes,2);assert.equal(current.canJoin,true);
  assert.equal(formatCurrentActivity(user).startedAt,null);assert.equal(formatCurrentActivity(user).durationSeconds,null);assert.equal(formatCurrentActivity(user).canJoin,false);
  assert.equal(formatCurrentActivity({...user,onlineStatus:"offline"}),null);
});

function service({onlineStatus="online",blocked=false,roomStatus="lobby"}={}) {
  const user={id:"owner",currentGameType:"alias",currentRoomCode:"ABC",currentSessionId:"session",onlineStatus,totalPlayTime:600,activityStreakDays:2,maxActivityStreak:3,lastSeenAt:at};
  const records=[
    {id:"a",activityType:"played",gameType:"alias",gameName:"wrong",duration:5,createdAt:new Date()},
    {id:"b",activityType:"played",gameType:"alias",duration:7,createdAt:new Date(Date.now()-3600000)},
    {id:"c",activityType:"played",gameType:null,gameName:"Celeste",duration:10,createdAt:new Date(Date.now()-7200000)},
    {id:"d",activityType:"played",gameType:null,gameName:"Hades",duration:20,createdAt:new Date(Date.now()-10800000)},
  ];
  let reads=0;
  const db={user:{findUnique:async()=>user,findFirst:async()=>user},blockedUser:{findFirst:async()=>blocked?{id:"block"}:null},
    userSession:{findUnique:async()=>({startedAt:at}),count:async()=>2,aggregate:async()=>({_avg:{duration:600},_count:2})},
    aliasRoom:{findUnique:async()=>({id:"room",status:roomStatus,players:[]})},userActivity:{findMany:async()=>{reads++;return records;}}};
  const source=path.join(__dirname,"../src/social/activity.js"),nativeRequire=createRequire(source),module={exports:{}};
  vm.runInNewContext(fs.readFileSync(source,"utf8"),{require:name=>name==="@prisma/client"?{PrismaClient:function(){return db;}}:nativeRequire(name),module,exports:module.exports,console,Date});
  return {api:module.exports,get reads(){return reads;}};
}

test("activity reads hide invisible live rooms from others, retain owner access and reject offline or closed joining",async()=>{
  const invisible=service({onlineStatus:"invisible"});
  assert.equal(await invisible.api.getCurrentActivity("owner","viewer"),null);
  const own=await invisible.api.getCurrentActivity("owner","owner");assert.equal(own.roomCode,"ABC");assert.equal(own.coverUrl,"/covers/Alias.jpg");
  const full=await invisible.api.getFullActivityData("owner","viewer");assert.equal(full.currentActivity,null);assert.equal(full.stats.onlineStatus,"offline");assert.equal(full.stats.lastSeenAt,null);
  assert.equal(await service({onlineStatus:"offline"}).api.getCurrentActivity("owner","viewer"),null);
  assert.equal((await service({roomStatus:"finished"}).api.getCurrentActivity("owner","viewer")).canJoin,false);
});

test("blocks protect all direct activity read contracts before history is queried",async()=>{
  const blocked=service({blocked:true});
  assert.equal(await blocked.api.getCurrentActivity("owner","viewer"),null);
  const history=await blocked.api.getActivityHistory("owner",10,0,true,"viewer");assert.equal(history.activities.length,0);
  assert.equal(await blocked.api.getActivityStats("owner","viewer"),null);
  assert.equal((await blocked.api.getFullActivityData("owner","viewer")).success,false);assert.equal(blocked.reads,0);
});

test("history groups real thirty-day sessions and keeps separate custom games",async()=>{
  const {api}=service();const history=await api.getActivityHistory("owner",10,0,true,"viewer");
  assert.equal(history.activities.length,3);
  const alias=history.activities.find(row=>row.gameType==="alias");assert.equal(alias.sessionsCount,2);assert.equal(alias.totalDurationSeconds,720);assert.equal(alias.historyDays,30);
  assert.deepEqual(Array.from(history.activities.filter(row=>!row.gameType),row=>row.name),["Celeste","Hades"]);
});
