const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const compile=path=>ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
const load=(path,deps={},globals={})=>{const exports={};vm.runInNewContext(compile(path),{exports,Date,Math,Number,URL,Promise,Set,encodeURIComponent,require:name=>deps[name]||{},...globals});return exports;};
const policy=load('components/nativeProviderPolicy.ts');
const status=load('components/ProviderPlanStatus.tsx',{'./nativeProviderPolicy':policy,react:{createElement:()=>null}});
const checklist=load('components/ProviderProfileChecklist.tsx',{'./nativeProviderPolicy':policy,react:{useEffect(){},useState:v=>[v,()=>{}]}});
const now=Date.parse('2026-12-20T09:00:00Z'),day=86400000,iso=days=>new Date(now+days*day).toISOString();
const launch=(extra={})=>({id:'p',subscription:{status:'active',billing_provider:'free_launch',billing_mode:'one_time',current_period_end:iso(30),launch_access_active:true,launch_ends_at:null,...extra}});

assert.equal(policy.hasPaidProviderAccess(launch(),now),true,'free launch lets an approved driver go online');
assert.equal(policy.hasBoughtPlan(launch(),now),false,'the free launch is not a bought plan');
assert.equal(policy.isFreeMonth(launch(),now),false);
assert.equal(policy.plansPaused(launch(),now),true,'nothing is sold');
assert.equal(policy.plansPaused(launch({launch_ends_at:iso(20)}),now),true);
assert.equal(policy.plansPaused(launch({launch_ends_at:iso(6)}),now),false,'plans open in the last week');
assert.equal(policy.plansPaused({id:'p',subscription:{status:'none'}},now),false,'no launch, plans as before');

const open=status.planStatusText(launch(),'',undefined,now);
assert.equal(open.title,'Free during our launch');assert.match(open.lines[1],/at least 30 days/);
assert.ok(!/forever|2027/i.test(JSON.stringify(open)),'never promise forever, or show the moving notice date as an end date');
assert.match(status.planStatusText(launch({launch_ends_at:iso(40)}),'',undefined,now).lines[1],/Free until 29 January 2027/);
const waiting={id:'p',subscription:{status:'none',launch_access_active:true}};
assert.match(status.planStatusText(waiting,'',undefined,now).lines[0],/approved/);
assert.equal(status.planStatusText({id:'p',subscription:{status:'none'}},'',undefined,now).title,'Free plan');

const plan=checklist.profileSteps({...waiting,verification_status:'pending',is_active:true},0).find(step=>step.key==='plan');
assert.equal(plan.state,'done');assert.match(plan.title,/Free/);

// Quiet background checks slow down only when the server asks.
const pace=load('components/serverPace.ts');let ran=0;const check=pace.paced(()=>ran++),drivers=pace.paced(()=>ran++,2);
const times=(fn,n)=>{ran=0;for(let i=0;i<n;i++)fn();return ran;};
assert.equal(times(check,8),8);pace.setServerPace(2);assert.equal(times(check,8),4);pace.setServerPace(4);assert.equal(times(check,8),2);
assert.equal(times(drivers,8),4,'driver positions are never more than twice as slow');
for(const bad of [0,-1,99,'4',null,undefined]){pace.setServerPace(bad);assert.equal(times(check,4),4,'a strange answer means normal speed');}

(async()=>{
 let body={flights:false,videos:'off',slowdown:4};
 const features=load('components/features.ts',{'./serverPace':pace,'./config':{API_URL:''},'./utils':{fetchJSONWithTimeout:async()=>({response:{ok:true},body})},react:{useState:v=>[typeof v==='function'?v():v,()=>{}],useEffect(){}}});
 await features.loadFeatures(true);assert.equal(features.useVideoMode(),'off');assert.equal(pace.serverPace(),4);
 body={flights:true};await features.loadFeatures(true);assert.equal(features.useVideoMode(),'auto','an older server means normal');assert.equal(pace.serverPace(),1);
 console.log('Free launch passed: driver access, no selling, honest wording, checklist, slower checks and video switch.');
})().catch(error=>{console.error(error);process.exitCode=1;});
