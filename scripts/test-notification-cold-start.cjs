// A notification tapped while the app is fully closed must open its exact chat.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const ctx={exports:{},JSON,Object,Array};vm.runInNewContext(compile(fs.readFileSync('components/notificationResponseData.ts','utf8')),ctx);
const read=ctx.exports.notificationResponseData,same=(a,b)=>assert.equal(JSON.stringify(a),JSON.stringify(b));
same(read({notification:{request:{content:{data:{view:'messages',chat_room_id:'r1'}}}}}),{view:'messages',chat_room_id:'r1'});
same(read({notification:{request:{content:{data:{}},trigger:{remoteMessage:{data:{body:JSON.stringify({view:'messages',chat_room_id:'r2'}),title:'Ada'}}}}}}),{view:'messages',chat_room_id:'r2'});
same(read({notification:{request:{content:{data:null},trigger:{remoteMessage:{data:{chat_room_id:'r3',title:'Ada',body:'hi there',experienceId:'@x/y'}}}}}}),{chat_room_id:'r3'});
same(read(null),{});
const app=fs.readFileSync('App.tsx','utf8');
assert.match(app,/pendingNotification\.current = notification;\s*if \(!token \|\| token!==sessionTokenRef\.current\) return;\s*pendingNotification\.current = null;/,'a tap made before the sign-in is ready is kept, not dropped');
assert.match(app,/if \(stage !== "app" \|\| !token\) return;\s*if \(pendingNotification\.current\) void openNotification\(pendingNotification\.current\);/,'a kept tap opens as soon as the session is ready');
assert.equal((app.match(/openNotificationLatest\.current\(notificationResponseData\(response\)\)/g)||[]).length,2,'both tap paths use the latest sign-in and the full push details');
assert.match(app,/openedFromNotification\.current=false;pendingNotification\.current=null;/,'signing out forgets a waiting tap');
console.log('Notification cold start passed: kept until signed in, opened with the latest session, details read from the raw push.');
