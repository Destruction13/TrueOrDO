// Presentation metadata for real recorded activity. External activity names stay external.
const GAME_METADATA = {
  tod:{name:"Правда или действие",icon:"🎯",color:"#ff7868",path:"/truth-or-dare",coverUrl:"/covers/TruthOrDare.jpg"},
  alias:{name:"Alias",icon:"🎭",color:"#b69bd7",path:"/alias",coverUrl:"/covers/Alias.jpg"},
  codenames:{name:"Codenames",icon:"🕵️",color:"#83b9d5",path:"/codenames",coverUrl:"/covers/Codenames.jpg"},
  emotional:{name:"Эмоциональный интеллект",icon:"🧠",color:"#d6a1bd",path:"/emotional",coverUrl:"/covers/Emotional.jpg"},
};
function gameKey(value) { return value==="truth-or-dare"?"tod":value; }
function activityGroupKey(activity) { const key=gameKey(activity.gameType);return GAME_METADATA[key]?key:`custom:${key||""}:${activity.gameName||activity.id}`; }
function safeDetails(value) {
  try { const parsed=typeof value==="string"?JSON.parse(value):value; return parsed && typeof parsed==="object" && !Array.isArray(parsed)?parsed:{}; } catch { return {}; }
}
function iso(value) { if (!value) return null;const date=new Date(value);return Number.isFinite(date.getTime())?date.toISOString():null; }
function safeImage(value) { return typeof value==="string" && (/^\/(?!\/)/.test(value)||/^https?:\/\//i.test(value))?value:null; }
function durationText(seconds) {
  if (!Number.isFinite(seconds) || seconds<60) return null;
  const hours=Math.floor(seconds/3600),minutes=Math.floor(seconds%3600/60);
  return hours?(minutes?`${hours} ч ${minutes} мин`:`${hours} ч`):`${minutes} мин`;
}
function metadata(gameType,name,details={}) {
  const game=GAME_METADATA[gameKey(gameType)];
  return game?{...game}: {name:name||"Активность",icon:typeof details.icon==="string"?details.icon:"🎮",color:typeof details.color==="string"?details.color:"#7c3aed",coverUrl:safeImage(details.coverUrl||details.imageUrl),path:null};
}
function formatActivityRecord(activity) {
  const details=safeDetails(activity.details),gameType=gameKey(activity.gameType)||null,game=metadata(gameType,activity.gameName,details);
  const duration=Number.isFinite(activity.duration)?Math.max(0,activity.duration):null;
  const preciseStart=iso(details.startedAt),preciseEnd=iso(details.endedAt);
  const durationSeconds=Number.isFinite(details.durationSeconds)?Math.max(0,details.durationSeconds):preciseStart&&preciseEnd?Math.max(0,Math.floor((new Date(preciseEnd)-new Date(preciseStart))/1000)):duration===null?null:duration*60;
  const endedAt=iso(details.endedAt)||iso(activity.createdAt);
  const startedAt=preciseStart||(endedAt&&durationSeconds!==null?new Date(new Date(endedAt).getTime()-durationSeconds*1000).toISOString():null);
  return {id:activity.id,activityType:activity.activityType,gameType,name:game.name,title:game.name,gameName:game.name,
    icon:game.icon,color:game.color,coverUrl:game.coverUrl||null,path:game.path||null,roomCode:activity.roomCode||null,
    duration,durationSeconds,durationFormatted:durationText(durationSeconds),playedAt:endedAt,startedAt,endedAt,
    scheduledEvent:activity.scheduledEvent||null,playersCount:Number.isFinite(details.playersCount)?Math.max(0,details.playersCount):null,
    details,isLive:false};
}
function formatCurrentActivity(user,{startedAt=null,players=[],now=Date.now(),canJoin=false}={}) {
  if (!user?.currentGameType || user.onlineStatus==="offline") return null;
  const gameType=gameKey(user.currentGameType),game=metadata(gameType,user.currentGameType),start=iso(startedAt);
  const durationSeconds=start?Math.max(0,Math.floor((now-new Date(start).getTime())/1000)):null;
  return {type:"game",activityType:"playing",gameType,name:game.name,title:game.name,gameName:game.name,icon:game.icon,color:game.color,
    coverUrl:game.coverUrl||null,path:game.path||null,roomCode:user.currentRoomCode||null,
    subtitle:user.currentRoomCode?`Комната: ${user.currentRoomCode}`:null,isLive:true,startedAt:start,
    elapsedMinutes:durationSeconds===null?null:Math.floor(durationSeconds/60),durationSeconds,
    durationFormatted:durationText(durationSeconds),players:players.slice(0,5),canJoin:!!canJoin&&!!user.currentRoomCode&&!!GAME_METADATA[gameType]};
}
module.exports={GAME_METADATA,gameKey,activityGroupKey,formatActivityRecord,formatCurrentActivity,durationText,safeDetails,iso};
