// The adverts shown when entering the customer side: a brief failure must not skip them.
const assert=require('assert'),fs=require('fs'),vm=require('vm'),ts=require('typescript');
const settle=async()=>{for(let i=0;i<8;i++)await new Promise(r=>setImmediate(r));};
function fixture(feed,enabled=async()=>true){
 let back=null,hooks=[],index=0,pending=[],dirty=false,tree=null,closed=0,timers=new Map(),next=1,calls=0;
 const same=(a,b)=>a&&b&&a.length===b.length&&a.every((x,i)=>Object.is(x,b[i]));
 const React={createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(9)}),Fragment:'Fragment'};
 const react={__esModule:true,default:React,useState:v=>{const i=index++;if(!(i in hooks))hooks[i]=v;return[hooks[i],n=>{const value=typeof n==='function'?n(hooks[i]):n;if(!Object.is(value,hooks[i])){hooks[i]=value;dirty=true;}}];},useEffect:(fn,deps)=>{const i=index++;if(!hooks[i]||!same(hooks[i].deps,deps)){const old=hooks[i];hooks[i]={deps};pending.push(()=>{old?.cleanup?.();hooks[i].cleanup=fn();});}}};
 const mods={react,'react-native':{ActivityIndicator:'Spinner',Pressable:'Button',View:'View',StyleSheet:{absoluteFill:{position:'absolute'}},BackHandler:{addEventListener:(_n,fn)=>{back=fn;return{remove(){if(back===fn)back=null;}};}}},'expo-status-bar':{StatusBar:'StatusBar'},'./ThemeProvider':{ThemedText:'Text'},'./discoveryClient':{discoveryFeed:()=>{calls++;return feed(calls);}},'./SponsoredViewer':{SponsoredViewer:'Viewer'},'./customerEntryConfig':{customerEntryEnabled:enabled}};
 const ctx={exports:{},require:n=>mods[n],Promise,setTimeout:(fn,ms)=>{const id=next++;timers.set(id,{fn,ms});return id;},clearTimeout:id=>timers.delete(id)};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/CustomerEntryAds.tsx','utf8'),{compilerOptions:{module:1,target:7,jsx:2,esModuleInterop:true}}).outputText,ctx);
 let props={token:'t',market:{country:'NG',state:'',city:''},onClose:()=>closed++,onDetails(){}};
 const render=()=>{for(let i=0;i<10;i++){dirty=false;index=0;pending=[];tree=ctx.exports.CustomerEntryAds(props);pending.forEach(f=>f());if(!dirty)break;}};
 const nodes=n=>!n||typeof n!=='object'?[]:[n,...(n.children||[]).flatMap(nodes)],text=n=>typeof n==='string'?n:n?.children?.map(text).join('')||'';
 const wait=async()=>{await settle();render();};render();
 return {wait,render,fire:async()=>{const all=[...timers.values()];timers.clear();all.forEach(t=>t.fn());await wait();},back:()=>back,cover:()=>{const n=nodes(tree).find(n=>n.type==='View');return!!n&&n.props.style.some(x=>x.position==='absolute')&&n.props.style.some(x=>x.backgroundColor==='#060A08');},viewer:()=>nodes(tree).find(n=>n.type==='Viewer'),text:()=>text(tree),press:async l=>{nodes(tree).find(n=>n.type==='Button'&&text(n)===l).props.onPress();render();await wait();},get closed(){return closed;},get calls(){return calls;},get timers(){return timers.size;},market:m=>{props={...props,market:m};render();},unmount:()=>hooks.forEach(h=>h?.cleanup?.())};
}
const ad={id:'a',kind:'product',placement:'promoted'},ok=async()=>({promoted:[ad]}),bad=async()=>{throw Error('503');};
(async()=>{
 let f=fixture(n=>n===1?bad():ok());await f.wait();assert.equal(f.closed,0,'one failure must not go Home');await f.fire();assert.ok(f.viewer(),'the retry shows adverts');assert.equal(f.closed,0);
 f=fixture(bad);await f.wait();await f.fire();await f.fire();assert.equal(f.calls,3,'bounded retries');assert.equal(f.timers,0);assert.equal(f.closed,0);assert.match(f.text(),/did not load/);assert.match(f.text(),/Go to Home/);await f.press('Go to Home');assert.equal(f.closed,1);
 let up=false;f=fixture(()=>up?ok():bad());await f.wait();await f.fire();await f.fire();up=true;await f.press('Try again');assert.ok(f.viewer(),'Try again recovers');
 f=fixture(async()=>({promoted:[]}));await f.wait();assert.equal(f.closed,1,'a confirmed empty feed goes Home');
 f=fixture(ok,async()=>false);await f.wait();assert.equal(f.closed,1,'the off switch still goes Home');
 let offline=false;f=fixture(()=>offline?bad():ok());await f.wait();assert.ok(f.viewer());offline=true;f.market({country:'NG',state:'Lagos',city:''});await f.wait();await f.fire();await f.fire();assert.ok(f.viewer(),'a later failure keeps adverts already on screen');assert.equal(f.closed,0);
 f=fixture(bad);await f.wait();assert.equal(f.timers,1);f.unmount();assert.equal(f.timers,0,'leaving cancels retries');
 f=fixture(ok);assert.ok(f.cover(),'Home is covered on the very first frame');assert.equal(f.back()(),true);assert.equal(f.closed,1,'the phone back button leaves the loading cover');
 f=fixture(ok);await f.wait();assert.ok(f.viewer());assert.ok(f.cover(),'Home stays covered while the adverts window opens');assert.equal(f.back(),null,'the viewer handles back itself');
 const app=fs.readFileSync('App.tsx','utf8');assert.ok(app.includes('{token&&(providerWorkspaceVisible||showCustomerEntryAds)&&<CustomerEntryCover/>}'),'the cover is already drawn under the business screen');
 console.log('Customer entry adverts passed: retry, choice after failure, empty feed, off switch and cleanup.');
})().catch(e=>{console.error(e);process.exitCode=1;});
