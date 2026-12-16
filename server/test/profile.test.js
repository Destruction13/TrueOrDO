const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {registerProfileStatus}=require('../src/social/profile-status');

function profileModule(database){
 const module={exports:{}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/social/profile.js'),'utf8'),{require:name=>name==='@prisma/client'?{PrismaClient:function(){return database;}}:name==='./friends'?{getFriendshipStatus:async()=>({status:'friends',requestId:null})}:require("node:module").createRequire(path.join(__dirname,"../src/social/profile.js"))(name),module,exports:module.exports,console,Date},{filename:'profile.js'});
 return module.exports;
}
function fixture(overrides={}){
 const user={id:'player',nickname:'Ася',createdAt:new Date('2026-01-01'),onlineStatus:'online',currentGameType:'alias',currentRoomCode:'ABC123',level:4,xp:25,customization:{frameAll:'garden',nicknameColorType:'gradient',nicknameGradient:{id:'g',cssValue:'linear-gradient(red,blue)'},nicknameGlow:{cssValue:'0 1px 2px green'},nicknameEffect:{component:'Sparkle',config:'{}'}},subscription:null,profileGames:[],profileWidgets:[],gameStats:[],achievements:[],...overrides};
 const database={user:{findUnique:async args=>{if(args.include)assert.equal(args.include.customization.include.nicknameGradient,true);return user;}},blockedUser:{findFirst:async()=>null},ignoredUser:{findUnique:async()=>null},userNote:{findUnique:async()=>({note:'Личная заметка'})},userActivity:{findMany:async()=>[]}};
 return{user,database};
}

test('full profile carries the same frame and resolved nickname cosmetics as the mini card',async()=>{
 const {database}=fixture();const result=await profileModule(database).getFullProfile('player','viewer');
 assert.equal(result.success,true);assert.equal(result.profile.frameSlug,'garden');assert.equal(result.profile.nicknameStyle.nicknameGradient.cssValue,'linear-gradient(red,blue)');assert.equal(result.profile.customization.nicknameEffect.component,'Sparkle');assert.equal(result.profile.userNote,'Личная заметка');assert.equal(result.profile.email,undefined);
});
test('private notes never appear when another person views the note author',async()=>{const{database}=fixture();let noteReads=0;database.userNote.findUnique=async()=>{noteReads++;return{note:'private'};};const result=await profileModule(database).getFullProfile('player','player');assert.equal(result.profile.userNote,null);assert.equal(noteReads,0);});
test('a block prevents expanding the minimal player card into a full profile',async()=>{const{database}=fixture();database.blockedUser.findFirst=async()=>({id:'block'});const result=await profileModule(database).getFullProfile('player','viewer');assert.equal(result.success,false);assert.equal(result.profile,undefined);});
test('hidden presence and current room stay private in the full profile',async()=>{const{database}=fixture({onlineStatus:'invisible'});const api=profileModule(database);const publicProfile=(await api.getFullProfile('player','viewer')).profile;assert.equal(publicProfile.onlineStatus,'offline');assert.equal(publicProfile.currentRoomCode,null);assert.equal(publicProfile.currentActivity,null);const own=(await api.getFullProfile('player','player')).profile;assert.equal(own.onlineStatus,'invisible');});
function statusFixture(userId='player'){
 const handlers={},updates=[],emissions=[];const socket={data:{userId},on:(event,handler)=>{handlers[event]=handler;}};
 const database={user:{update:async update=>updates.push(update)},friendship:{findMany:async()=>[{userId:'friend'}]}};
 registerProfileStatus(socket,database,(id,event,payload)=>emissions.push({id,event,payload}));
 return {database,updates,emissions,send:payload=>new Promise(resolve=>handlers['social:status:set'](payload,resolve))};
}
test('profile status rejects guests and unknown values before touching persistence',async()=>{const guest=statusFixture(null);assert.equal((await guest.send({status:'online'})).success,false);assert.equal(guest.updates.length,0);const user=statusFixture();assert.equal((await user.send({status:'admin'})).success,false);assert.equal(user.updates.length,0);});
test('status updates use authenticated identity and synchronize only self and friends',async()=>{const api=statusFixture();assert.equal((await api.send({status:'dnd',userId:'other'})).success,true);assert.equal(api.updates[0].where.id,'player');assert.equal(api.updates[0].data.onlineStatus,'dnd');assert.deepEqual(api.emissions.map(e=>e.id),['player','friend']);});
test('failed status persistence does not announce a successful change',async()=>{const api=statusFixture();api.database.user.update=async()=>{throw new Error('offline');};assert.equal((await api.send({status:'idle'})).success,false);assert.equal(api.emissions.length,0);});
test('cosmetic access respects subscription expiry, tier and exact ownership',async()=>{const{canUseCosmetic,appearanceChanges}=await import(pathToFileURL(path.resolve(__dirname,'../../client/src/components/profile/profileModel.js')));const pro={slug:'stars',accessType:'pro'};assert.equal(canUseCosmetic(pro,{tier:'pro',endDate:'2020-01-01'}),false);assert.equal(canUseCosmetic(pro,{tier:'vip'}),false);assert.equal(canUseCosmetic(pro,{tier:'pro'}),true);const paid={slug:'garden',accessType:'purchasable'};assert.equal(canUseCosmetic(paid,null,[{itemType:'gradient',itemId:'garden'}]),false);assert.equal(canUseCosmetic(paid,null,[{itemType:'frame',itemId:'garden'}]),true);assert.deepEqual(appearanceChanges({frameAll:'garden',nicknameGradient:{cssValue:'blue'}},{frameAll:'garden'}),{});});

function profilePatchFixture(){
 const source=fs.readFileSync(path.join(__dirname,'../src/auth/routes.js'),'utf8');
 const start=source.indexOf('  router.patch("/me",');const end=source.indexOf('  router.get("/frames",',start);
 const writes=[],notices=[];let handler;
 const user={id:'player',nickname:'Ася',discordId:'123456789012345678',discordUsername:'asya',emailVerifiedAt:new Date(),biography:'Saved biography'};
 const database={user:{findFirst:async()=>null,update:async({where,data})=>{writes.push({where,data});return{...user,...data};}}};
 const utils=require('../src/auth/utils');
 vm.runInNewContext(source.slice(start,end),{router:{patch:(route,auth,callback)=>{handler=callback;}},requireAuth:()=>{},prisma:database,profileDetails:require('../src/auth/profile-fields').profileDetails,isValidNickname:utils.isValidNickname,sanitizeString:utils.sanitizeString,emitProfileUpdate:(...args)=>notices.push(args),console});
 return{writes,notices,send:async body=>{let status=200,payload;const res={status:value=>{status=value;return res;},json:value=>{payload=value;return res;}};await handler({body,session:{userId:'player'}},res);return{status,payload};}};
}
test('public profile editing cannot bind or clear an OAuth Discord identity',async()=>{for(const discordId of ['',null,'987654321098765432']){const api=profilePatchFixture();const result=await api.send({discordId,nickname:'New_Name'});assert.equal(result.status,400);assert.equal(api.writes.length,0);assert.equal(api.notices.length,0);}});
test('contact save changes only the public Discord username and keeps login identity',async()=>{const api=profilePatchFixture();const result=await api.send({discordUsername:' @new_name '});assert.equal(result.status,200);assert.deepEqual(Object.keys(api.writes[0].data),['discordUsername']);assert.equal(api.writes[0].data.discordUsername,'new_name');assert.equal(result.payload.user.discordId,'123456789012345678');});

test('comment saves preserve line breaks and reject more than eighty characters or four lines before persistence', async () => {
 const api=profilePatchFixture();
 assert.equal((await api.send({bio:'x'.repeat(81)})).status,400);
 assert.equal((await api.send({bio:'1\n2\n3\n4\n5'})).status,400);
 assert.equal(api.writes.length,0);
 const result=await api.send({bio:'  Привет\n\nмир\tснова  '});
 assert.equal(result.status,200); assert.equal(api.writes[0].data.bio,'Привет\n\nмир снова');
 assert.deepEqual(Object.keys(api.writes[0].data),['bio']);
});
test('invalid contact or biography rejects a combined profile save before any write',async()=>{for(const body of [{nickname:'New_Name',discordUsername:'not a valid Discord username'},{nickname:'New_Name',biography:'x'.repeat(501)}]){const api=profilePatchFixture();assert.equal((await api.send(body)).status,400);assert.equal(api.writes.length,0);}});
test('legacy profile socket also refuses editing an OAuth Discord identity',async()=>{const source=fs.readFileSync(path.join(__dirname,'../src/index.js'),'utf8');const start=source.indexOf('  socket.on("social:discord:set",');const end=source.indexOf('  // Set Discord Username manually',start);let handler;vm.runInNewContext(source.slice(start,end),{socket:{on:(event,callback)=>{handler=callback;}},require:()=>require('../src/auth/profile-fields')});const result=await new Promise(resolve=>handler({discordId:'987654321098765432'},resolve));assert.equal(result.success,false);assert.match(result.error,/Discord ID/);});
