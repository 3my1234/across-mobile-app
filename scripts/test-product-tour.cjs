// First-time guide: once per person, separate for customer and provider, always skippable.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const code=ts.transpileModule(fs.readFileSync('components/ProductTour.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
const settle=async()=>{for(let i=0;i<10;i++)await new Promise(r=>setImmediate(r));};
const saved=new Map();let broken=false,timers=[];
const server=new Map(),posts=[];let offline=false;
const fetchJSONWithTimeout=async(url,init={})=>{if(offline)throw Error('offline');const who=init.headers.Authorization.slice(7);if(init.method==='POST'){const kind=url.split('/tours/')[1].split('/')[0];posts.push(who+':'+kind);(server.get(who)||server.set(who,new Set()).get(who)).add(kind);return{response:{ok:true},body:{seen:true}};}return{response:{ok:true},body:{seen:[...(server.get(who)||[])]}};};
const storage={getItem:async k=>{if(broken)throw Error('x');return saved.get(k)||null;},setItem:async(k,v)=>{saved.set(k,v);}};
let current;
const R={createElement:(type,p,...k)=>({type,props:p||{},children:k.flat(9)}),Fragment:'F',useState:v=>current.useState(v),useRef:v=>current.useRef(v),useEffect:(f,d)=>current.useEffect(f,d),useCallback:(f,d)=>current.useCallback(f,d)};
const ctx={exports:{},Math,Map,Set,Promise,setTimeout:(fn,ms)=>{timers.push({fn,ms});return fn;},clearTimeout:fn=>{timers=timers.filter(t=>t.fn!==fn);},require:n=>n==='react'?{__esModule:true,default:R,...R}:n==='react-native'?{Pressable:'Button',View:'View',StyleSheet:{absoluteFill:{}},useWindowDimensions:()=>({width:400,height:800})}:n==='@react-native-async-storage/async-storage'?{__esModule:true,default:storage}:n==='./ThemeProvider'?{ThemedText:'Text'}:n==='./AccountDesign'?{useAccountDesign:()=>({})}:n==='./config'?{API_URL:'https://api'}:n==='./utils'?{fetchJSONWithTimeout}:{accountTag:o=>'tag-'+o}};
vm.runInNewContext(code,ctx);const api=ctx.exports;
function mount(props){
 let hooks=[],index=0,pending=[],dirty=false,tree,laid=false;const same=(a,b)=>a.length===b.length&&a.every((x,i)=>Object.is(x,b[i]));
 const self={useState:v=>{const i=index++;if(!(i in hooks))hooks[i]=v;return[hooks[i],n=>{const x=typeof n==='function'?n(hooks[i]):n;if(!Object.is(x,hooks[i])){hooks[i]=x;dirty=true;}}];},useRef:v=>{const i=index++;return hooks[i]||(hooks[i]={current:v});},useCallback:(fn,d)=>{const i=index++;if(!hooks[i]||!same(hooks[i].d,d))hooks[i]={fn,d};return hooks[i].fn;},useEffect:(fn,d)=>{const i=index++;if(!hooks[i]||!same(hooks[i].d,d)){const old=hooks[i],h=hooks[i]={d};pending.push(()=>{old?.clean?.();h.clean=fn();});}}};
 const nodes=n=>!n||typeof n!=='object'?[]:[n,...(n.children||[]).flatMap(nodes)],text=n=>typeof n==='string'||typeof n==='number'?String(n):(n?.children||[]).map(text).join('');
 const draw=()=>{let n=0;do{dirty=false;index=0;pending=[];current=self;tree=api.ProductTour(props);const top=tree&&tree.props.ref;if(top){top.current={measureInWindow:cb=>cb(0,10)};if(!laid){laid=true;tree.props.onLayout({nativeEvent:{layout:{width:400,height:700}}});}}pending.forEach(f=>f());}while(dirty&&++n<20);assert.ok(n<20);};draw();
 return {draw,set:p=>{props={...props,...p};draw();},fire:async()=>{const all=timers;timers=[];all.forEach(t=>t.fn());await settle();draw();draw();},text:()=>text(tree),shown:()=>!!tree,press:async l=>{const b=nodes(tree).find(n=>n.type==='Button'&&text(n)===l);assert.ok(b,l);b.props.onPress();await settle();draw();draw();},ring:()=>nodes(tree).find(n=>n.props.style?.borderColor==='#75FFCB')?.props.style,waiting:()=>timers.length,off:()=>hooks.forEach(h=>h?.clean?.())};
}
(async()=>{
 const place=api.cardPlace;assert.deepEqual({...place({left:0,top:620,width:400,height:60},{width:400,height:700},190)},{bottom:94},'a part near the bottom gets the card above it, not over it');assert.equal(place({left:0,top:20,width:400,height:40},{width:400,height:700},190).top,74,'a part near the top gets the card below it');assert.equal(place(null,{width:400,height:700},190).top,255);const mid=place({left:0,top:300,width:400,height:300},{width:400,height:700},190);assert.ok(mid.bottom>=16||mid.top<=700-190-16,'always on screen');
 for(const kind of ['customer','provider']){assert.equal(api.tourSteps[kind].length,4);api.tourSteps[kind].forEach(s=>assert.ok(s.text.length<110,'short and plain'));}
 assert.match(JSON.stringify(api.tourSteps.customer),/My business/);assert.match(JSON.stringify(api.tourSteps.provider),/Switch to customer/);
 let t=mount({kind:'customer',token:'a',ready:false});assert.equal(t.waiting(),0,'waits until the page is clear');t.set({ready:true});assert.ok(!t.shown());
 api.tourTarget('customer','home-search')({measureInWindow:cb=>cb(20,110,300,40)});await t.fire();assert.match(t.text(),/1 of 4/);const ring=t.ring();assert.equal(ring.left,14);assert.equal(ring.top,94,'measured from its own layer');assert.equal(ring.width,312);
 await t.press('Next');assert.match(t.text(),/Services/);assert.equal(t.ring(),undefined,'a part that is not on screen is explained without a ring');await t.press('Back');assert.match(t.text(),/1 of 4/);
 for(let i=0;i<3;i++)await t.press('Next');await t.press('Done');assert.ok(!t.shown());assert.equal(saved.get('atl:tour:v1:customer:tag-a'),'1');await t.fire();assert.ok(!t.shown(),'never twice');t.off();
 t=mount({kind:'customer',token:'a',ready:true});await t.fire();assert.ok(!t.shown(),'not after restarting the app');
 api.replayTour('provider');t.draw();await t.fire();assert.ok(!t.shown());api.replayTour('customer');t.draw();await t.fire();assert.ok(t.shown(),'Show me around repeats it');await t.press('Skip');assert.ok(!t.shown());t.off();
 t=mount({kind:'customer',token:'b',ready:true});await t.fire();assert.ok(t.shown(),'another person gets their own');t.set({ready:false});assert.ok(!t.shown(),'hides when the page changes');t.off();
 t=mount({kind:'customer',token:'b',ready:true});await t.fire();assert.ok(!t.shown(),'leaving it half way does not bring it back');t.off();
 assert.ok(posts.includes('a:customer')&&posts.includes('b:customer'),'the server is told when a guide opens');
 saved.clear();t=mount({kind:'customer',token:'a',ready:true});await t.fire();assert.ok(!t.shown(),'not after reinstalling or on a new phone');assert.equal(saved.get('atl:tour:v1:customer:tag-a'),'1','the phone remembers it again');t.off();
 offline=true;t=mount({kind:'chats',token:'d',ready:true});await t.fire();assert.ok(t.shown(),'no connection: the phone decides');await t.press('Skip');t.off();offline=false;
 t=mount({kind:'provider',token:'a',ready:true});await t.fire();assert.match(t.text(),/Overview/,'the provider guide is separate');await t.press('Skip');assert.ok(saved.has('atl:tour:v1:provider:tag-a'));t.off();
 broken=true;t=mount({kind:'provider',token:'c',ready:true});await t.fire();assert.ok(!t.shown(),'a storage problem never causes nagging');t.off();
 const app=fs.readFileSync('App.tsx','utf8'),w=fs.readFileSync('components/ProviderWorkspace.tsx','utf8');
 assert.match(app,/ready=\{stage==='app'&&activeTab==='home'&&!providerWorkspaceVisible&&!showCustomerEntryAds&&!selectedProduct&&!keyboardVisible\}/,'never over the adverts');assert.match(w,/ready=\{ready&&!!provider&&view==='overview'&&!notificationsOpen&&!error\}/);assert.equal((app+w).split('Show me around').length,3);
 console.log('Product tour passed: once per person, separate guides, skip, replay, highlighting and quiet failures.');
})().catch(e=>{console.error(e);process.exitCode=1;});
