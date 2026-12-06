// Location is asked for right at login, only when something is missing, and never nags.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
function phone({permission={granted:true,status:'granted',canAskAgain:true},answer=true,on=true,turnOn=true,os='android',accuracy=20,hang=false}={}) {
 const log=[],timers=[];let services=on,state={...permission},now=1e9;
 const native={Accuracy:{Balanced:3,High:4,Highest:5},getForegroundPermissionsAsync:async()=>state,requestForegroundPermissionsAsync:async()=>{log.push('permission');state={granted:answer,status:answer?'granted':'denied',canAskAgain:true};return state;},hasServicesEnabledAsync:async()=>services,enableNetworkProviderAsync:async()=>{log.push('turn-on');if(!turnOn)throw Error('declined');services=true;},getCurrentPositionAsync:async o=>{log.push(o.mayShowUserSettingsDialog===false?'read':'read+dialog');return hang?new Promise(()=>{}):{coords:{latitude:6,longitude:3,accuracy}};}};
 const base={setTimeout:(fn,ms)=>{timers.push(fn);return fn;},clearTimeout(){},Date:{now:()=>now},Promise,Error,Object};
 const fg={exports:{},...base,require:()=>native};vm.runInNewContext(compile(fs.readFileSync('components/foregroundLocation.ts','utf8')),fg);
 const ctx={exports:{},...base,require:n=>n==='expo-location'?native:n==='react-native'?{Alert:{alert:t=>log.push('alert')},Platform:{OS:os}}:fg.exports};
 vm.runInNewContext(compile(fs.readFileSync('components/loginLocation.ts','utf8')),ctx);
 return {log,timers,login:(fresh=true,current=()=>true)=>ctx.exports.locationAtLogin(fresh,current),read:o=>fg.exports.currentForegroundLocation(undefined,o),later:ms=>{now+=ms;},off:()=>{services=false;}};
}
const undecided={granted:false,status:'undetermined',canAskAgain:true},refused={granted:false,status:'denied',canAskAgain:true},blocked={granted:false,status:'denied',canAskAgain:false};
(async()=>{
 let p=phone();assert.equal((await p.login()).coords.latitude,6);assert.deepEqual(p.log,['read'],'already allowed and on: nothing is shown');
 p=phone({permission:undecided});assert.ok(await p.login());assert.deepEqual(p.log,['permission','read']);
 p=phone({permission:undecided,on:false});assert.ok(await p.login());assert.deepEqual(p.log,['permission','turn-on','read'],'asks at login, then offers to turn location on');
 p=phone({on:false});assert.ok(await p.login());assert.deepEqual(p.log,['turn-on','read'],'allowed but switched off: only the turn-on question');
 p=phone({on:false,turnOn:false});assert.equal(await p.login(),null);assert.deepEqual(p.log,['turn-on'],'a refusal is respected');
 p=phone({permission:undecided,answer:false});assert.equal(await p.login(),null);assert.deepEqual(p.log,['permission']);
 p=phone({permission:blocked});assert.equal(await p.login(),null);assert.deepEqual(p.log,[],'a permanent refusal is never asked again');
 p=phone({permission:refused});await p.login();assert.deepEqual(p.log,['permission','read'],'a new login may ask once more');
 // Opening the app again (still logged in).
 p=phone({on:false});assert.equal(await p.login(false),null);assert.deepEqual(p.log,[],'opening the app does not repeat the turn-on question');
 p=phone({permission:refused});await p.login(false);assert.deepEqual(p.log,[]);
 p=phone();assert.ok(await p.login(false));assert.deepEqual(p.log,['read']);
 p=phone({os:'ios',on:false});assert.equal(await p.login(),null);assert.deepEqual(p.log,['alert']);
 p=phone({accuracy:20000});assert.equal(await p.login(),null);assert.deepEqual(p.log,['read','read']);
 p=phone({hang:true});const slow=p.login();for(let i=0;i<6;i++)await new Promise(r=>setImmediate(r));p.timers.at(-1)();assert.equal(await slow,null,'no endless wait');
 p=phone({permission:undecided});assert.equal(await p.login(true,()=>false),null);assert.deepEqual(p.log,[],'logging out stops it');
 // A driver staying online must not bring the question back every few seconds.
 p=phone();await p.read({automatic:true});assert.deepEqual(p.log,['read'],'location on: no accuracy question');
 p=phone({on:false});await p.login(false);await p.read({automatic:true}).catch(()=>{});assert.deepEqual(p.log,['read+dialog']);await assert.rejects(p.read({automatic:true}),/Turn on location/);assert.equal(p.log.length,1,'asked once, not on every update');p.later(31*60000);await p.read({automatic:true});assert.equal(p.log.length,2);
 p=phone({on:false,turnOn:false});await p.login();await assert.rejects(p.read({automatic:true}),/Turn on location/);assert.deepEqual(p.log,['turn-on'],'refusing at login is not followed by a second question');await p.read();assert.equal(p.log.at(-1),'read+dialog','tapping a feature still offers to turn it on');
 const app=fs.readFileSync('App.tsx','utf8');assert.match(app,/locationAtLogin\(freshLoginTokenRef\.current === token/);assert.match(app,/freshLoginTokenRef\.current = session\.access_token/);assert.match(fs.readFileSync('components/driverPresenceSession.ts','utf8'),/\{automatic:true,accuracy:Location\.Accuracy\.High\}/);
 console.log('Login location passed: asked at login only when missing, silent when on, no repeats on reopening or while driving.');
})().catch(e=>{console.error(e);process.exitCode=1;});
