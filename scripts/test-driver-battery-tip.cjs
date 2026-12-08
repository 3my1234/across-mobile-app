const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const compile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.React}}).outputText;
function load({os='android',online=true,saved=null}={}){
 const alerts=[],stored=new Map(saved?[['atl.driver.battery.tip.v1',saved]]:[]),opened=[];
 const ctx={exports:{},require:name=>name==='react'?{useEffect(){},useState:()=>[0,()=>{}]}:name==='react-native'?{Platform:{OS:os},Alert:{alert:(...args)=>alerts.push(args)},Linking:{openSettings:async()=>opened.push('settings')},AppState:{}}:name==='@react-native-async-storage/async-storage'?{default:{getItem:async k=>stored.get(k)||null,setItem:async(k,v)=>stored.set(k,v)}}:name==='./driverPresenceSession'?{driverPresenceStates:()=>[{online}]}:{}};
 vm.runInNewContext(compile(fs.readFileSync('components/DriverPresenceNotice.tsx','utf8')),ctx);return {tip:ctx.exports.maybeShowBatteryTip,alerts,stored,opened};
}
(async()=>{
 let t=load();await t.tip('driver');await t.tip('driver');assert.equal(t.alerts.length,1,'shown once');assert.match(t.alerts[0][1],/Unrestricted/);assert.equal(t.stored.get('atl.driver.battery.tip.v1'),'1');
 t.alerts[0][2][1].onPress();await Promise.resolve();assert.deepEqual(t.opened,['settings']);
 t=load({saved:'1'});await t.tip('driver');assert.equal(t.alerts.length,0,'never again after the first time');
 t=load({os:'ios'});await t.tip('driver');assert.equal(t.alerts.length,0,'Android only');
 t=load({online:false});await t.tip('driver');assert.equal(t.alerts.length,0,'only once the driver is online');
 t=load();await t.tip(null);assert.equal(t.alerts.length,0);
 console.log('Driver battery tip passed: Android only, once, only when online, opens app settings.');
})().catch(error=>{console.error(error);process.exitCode=1;});
