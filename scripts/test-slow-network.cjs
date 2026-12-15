// Slow networks: Recommended shows at once, never reports an offline listing as a failure,
// and the Android client notices dead connections.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
const card=id=>({id,kind:'service',title:id,categories:[],image_urls:[],receipt:'r'+id,placement:'recommended',currency:'NGN',price:null});
const settle=async()=>{for(let i=0;i<10;i++)await new Promise(r=>setImmediate(r));};
function client(answer){
 const calls=[];let now=1e12;
 const ctx={exports:{},URLSearchParams,Set,Map,Promise,Error,JSON,Date:{now:()=>now},setTimeout:()=>0,clearTimeout(){},require:n=>n==='expo-crypto'?{randomUUID:()=>'s'}:n==='./config'?{API_URL:'https://x.test'}:n==='./utils'?{mapProduct:x=>x,fetchJSONWithTimeout:async url=>{calls.push(new URL(url).searchParams);return answer(new URL(url).searchParams);}}:{}};
 vm.runInNewContext(compile(fs.readFileSync('components/discoveryClient.ts','utf8')),ctx);
 return {api:ctx.exports,calls,later:ms=>{now+=ms;}};
}
const ok=body=>({response:{ok:true,status:200},body}),general=['one','two','three'].map(card);
(async()=>{
 // A driver who is offline: the server says "not found" for related listings.
 let c=client(q=>q.get('source_id')?{response:{ok:false,status:404},body:{}}:ok({promoted:[],recommended:general,similar:[]}));
 const offline=await c.api.discoveryFeed({owner:'a',country:'NG',sourceKind:'service',sourceID:'off'});assert.equal(offline.similar.length,0,'not a failure');
 await assert.rejects(client(()=>({response:{ok:false,status:404},body:{}})).api.discoveryFeed({owner:'a',country:'NG',kind:'service'}),/did not load/);
 await assert.rejects(client(()=>({response:{ok:false,status:503},body:{}})).api.discoveryFeed({owner:'a',country:'NG',sourceKind:'service',sourceID:'x'}),/did not load/);
 // Listings already on the phone are found even after interests change.
 await c.api.discoveryFeed({owner:'a',country:'NG',kind:'service'});c.api.rememberDiscoveryTopics('a',['Cars']);
 assert.equal(c.api.recentDiscoveryFeed({owner:'a',country:'NG',kind:'service'}).recommended.length,3);
 assert.equal(c.api.recentDiscoveryFeed({owner:'a',country:'NG',kind:'product'}),null);assert.equal(c.api.recentDiscoveryFeed({owner:'a',country:'GH',kind:'service'}),null);
 c.later(31*60000);assert.equal(c.api.recentDiscoveryFeed({owner:'a',country:'NG',kind:'service'}),null);
 assert.equal(c.api.recentDiscoveryFeed({owner:'b',country:'NG',kind:'service'}),null,'never shared between accounts');
 // The section itself.
 function section({ready=null,related,fallback}){
  const requests=[],nodes=n=>!n||typeof n!=='object'?[]:[n,...(n.children||[]).flatMap(nodes)];let hooks=[],index=0,pending=[],dirty=false,tree,timers=[];
  const same=(a,b)=>a&&b&&a.length===b.length&&a.every((x,i)=>Object.is(x,b[i]));
  const R={createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(9)}),useState:v=>{const i=index++;if(!(i in hooks))hooks[i]=v;return[hooks[i],n=>{const x=typeof n==='function'?n(hooks[i]):n;if(!Object.is(x,hooks[i])){hooks[i]=x;dirty=true;}}];},useRef:v=>{const i=index++;return hooks[i]||(hooks[i]={current:v});},useEffect:(fn,d)=>{const i=index++;if(!hooks[i]||!same(hooks[i].d,d)){const old=hooks[i];const h=hooks[i]={d};pending.push(()=>{old?.clean?.();h.clean=fn();});}}};
  const feed=context=>{requests.push(context.sourceID?'related':'general');return context.sourceID?related():fallback();};
  const ctx={exports:{},Set,Map,JSON,Math,Number,Promise,setTimeout:(fn,ms)=>{timers.push({fn,ms});return fn;},clearTimeout:fn=>{timers=timers.filter(t=>t.fn!==fn);},setInterval:()=>0,clearInterval(){},require:n=>n==='./serverPace'?{paced:f=>f}:n==='react'?{__esModule:true,default:R,...R}:n==='react-native'?{StyleSheet:{create:x=>x,absoluteFill:{}},View:'View',Pressable:'Button',ActivityIndicator:'Spinner',ScrollView:'Scroll',AppState:{currentState:'active',addEventListener:()=>({remove(){}})},useWindowDimensions:()=>({width:400,height:800})}:n==='./discoveryClient'?{cachedDiscoveryFeed:()=>null,recentDiscoveryFeed:()=>ready,discoveryFeed:feed,recordDiscovery(){},rememberDiscoveryTopics(){}}:n==='./AccountDesign'?{useAccountDesign:()=>({})}:n==='./catalogFreshness'?{useCatalogFreshness(){}}:n==='./ThemeProvider'?{ThemedText:'Text'}:n==='./SponsoredViewer'?{SponsoredViewer:'V',sponsoredVideo:()=>''}:{}};
  vm.runInNewContext(compile(fs.readFileSync('components/DiscoverySections.tsx','utf8')),ctx);
  const draw=()=>{let n=0;do{dirty=false;index=0;pending=[];tree=ctx.exports.DiscoverySections({owner:'a',sourceKind:'service',sourceID:'me',onOpen(){}});pending.forEach(f=>f());}while(dirty&&++n<20);assert.ok(n<20,'no endless redraw');};
  draw();
  return {requests,tick:async()=>{const all=timers;timers=[];all.forEach(t=>t.fn());await settle();draw();},cards:()=>(nodes(tree).find(n=>n.props.cards)?.props.cards||[]).map(x=>x.id).join(),spinner:()=>nodes(tree).some(n=>n.type==='Spinner'),text:()=>nodes(tree).filter(n=>n.type==='Text').map(n=>n.children.join('')).join(),timers:()=>timers};
 }
 const none=async()=>({promoted:[],similar:[],recommended:[]}),list=async()=>({promoted:[],similar:[],recommended:[card('me'),...general]}),fail=async()=>{throw Error('slow');};
 let s=section({ready:{promoted:[],recommended:general},related:()=>new Promise(()=>{}),fallback:()=>new Promise(()=>{})});
 assert.equal(s.cards(),'one,two,three','shown at once, before any answer');assert.ok(!s.spinner());
 s=section({related:none,fallback:list});assert.ok(s.spinner());assert.equal(s.timers()[0].ms,0,'starts immediately');await s.tick();assert.deepEqual([...s.requests].sort(),['general','related'],'asked together, once each');assert.equal(s.cards(),'one,two,three','never lists the page being viewed');assert.ok(!s.spinner());
 s=section({related:fail,fallback:list});for(let i=0;i<4;i++)await s.tick();assert.equal(s.cards(),'one,two,three');assert.doesNotMatch(s.text(),/did not load/,'no error while there is something to show');
 s=section({related:fail,fallback:fail});for(let i=0;i<4;i++)await s.tick();assert.match(s.text(),/Tap to try again/,'a real failure still offers a retry');
 const four=async()=>({promoted:[card('p')],similar:['a','b','c'].map(card),recommended:[]});
 s=section({related:four,fallback:list});await s.tick();assert.equal(s.cards(),'p,a,b,c','enough related listings are not diluted');
 // The Android connection change is applied exactly once and fails loudly if Expo changes.
 const Module=require('node:module'),load=Module._load;Module._load=function(n,...a){return n==='expo/config-plugins'?{withMainApplication:(c,f)=>f}:load.call(this,n,...a);};
 const {addConnectionHealth}=require('../plugins/withConnectionHealth.js');Module._load=load;
 const source='package com.x\n\nimport a.B\n\nclass MainApplication {\n  override fun onCreate() {\n    super.onCreate()\n    loadReactNative(this)\n  }\n}\n',out=addConnectionHealth(source);
 assert.match(out,/super\.onCreate\(\)\n\s+\/\/ atl-connection-health/);assert.match(out,/pingInterval\(15/);assert.match(out,/connectTimeout\(15/);assert.ok(out.indexOf('setOkHttpClientFactory')<out.indexOf('loadReactNative'));assert.equal(addConnectionHealth(out),out);assert.throws(()=>addConnectionHealth('package x'),/not found/);
 assert.ok(require('../app.json').expo.plugins.includes('./plugins/withConnectionHealth.js'));
 const w=fs.readFileSync('components/ProviderWorkspace.tsx','utf8');assert.match(w,/lastAccount\?\.token === token && lastAccount\.provider/,'a remembered account belongs to the same signed-in person');
 console.log('Slow network passed: instant recommendations, offline listings, parallel loading, bounded errors and connection health.');
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
