/* global __dirname */
// A tap must never be lost: taps that arrive before the app listens are held and handed over.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const compile=code=>ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
let tapListener=null,last=null,cleared=0;
const Notifications={DEFAULT_ACTION_IDENTIFIER:'default',addNotificationResponseReceivedListener:fn=>{tapListener=fn;return {remove(){}};},
  getLastNotificationResponse:()=>last,getLastNotificationResponseAsync:async()=>last,clearLastNotificationResponse:()=>{cleared++;}};
const data={exports:{}};vm.runInNewContext(compile(read('components/notificationResponseData.ts')),data);
const mod={exports:{}};
vm.runInNewContext(compile(read('components/notificationTaps.ts')),{exports:mod.exports,require:name=>name==='expo-notifications'?Notifications:name==='./notificationResponseData'?data.exports:assert.fail(name)});
const t=mod.exports,response=(id,content,action='default')=>({actionIdentifier:action,notification:{request:{identifier:id,content:{data:content}}}});
(async()=>{
  // Cold start: the app was opened by the tap, before React or login exist.
  last=response('cold',{provider_event_id:'e',provider_view:'messages'});
  t.startNotificationTaps();await new Promise(r=>setImmediate(r));
  const got=[];const stop=t.onNotificationTap(tap=>got.push(tap));
  assert.equal(got.length,1,'a tap from before anyone listened is handed over');
  assert.equal(got[0].data.provider_view,'messages');
  assert.ok(cleared>=1,'a handled tap is cleared so a reload does not reopen it');
  tapListener(response('cold',{}));assert.equal(got.length,1,'the same tap is not opened twice');
  tapListener(response('warm',{conversation_id:'c'}));assert.equal(got.length,2,'a tap while the app runs is delivered at once');
  tapListener(response('dismiss',{},'expo.modules.notifications.actions.DISMISS'));assert.equal(got.length,2,'only real taps navigate');
  stop();tapListener(response('later',{x:1}));
  const again=[];t.onNotificationTap(tap=>again.push(tap));assert.equal(again[0]?.id,'later','a tap with nobody listening waits');
  const app=read('App.tsx');
  assert.match(app,/startNotificationTaps\(\);/);assert.match(app,/onNotificationTap\(tap =>/);
  assert.match(app,/!pendingNotification\.current && !pendingAdvertRef\.current\) \{if\(provider\)/,'the start screen must not replace a waiting tap');
  assert.match(app,/setProviderWorkspaceRoute\(`\$\{destination\.route\}&tap=\$\{request\}`\)/,'tapping the same chat again must still open it');
  console.log('Notification taps passed: cold-start tap held and delivered, duplicates and dismissals ignored, start screen waits, repeat taps reopen.');
})().catch(e=>{console.error(e);process.exitCode=1;});
