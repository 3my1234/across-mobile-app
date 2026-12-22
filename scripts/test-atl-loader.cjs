/* ATL loader and pull-to-refresh on every page (owner, 22 Dec 2026). */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');

// A tiny hook runner: one component instance, re-run by hand.
function harness(){
  const slots=[];let i=0;
  const createElement=(type,props,...children)=>({type,props:{...(props||{}),children:children.length<=1?children[0]:children}});
  const React={createElement,useState:v=>{const k=i++;if(!(k in slots))slots[k]=[v,n=>{slots[k][0]=typeof n==='function'?n(slots[k][0]):n;}];return slots[k];},useRef:v=>{const k=i++;if(!(k in slots))slots[k]={current:v};return slots[k];},useCallback:f=>{const k=i++;if(!(k in slots))slots[k]=f;return slots[k];},useEffect(){}};
  return {React,render:fn=>{i=0;return fn();}};
}
function load(platform){
  const h=harness();
  const scope={exports:{},Promise,require:name=>{
    if(name==='react')return {...h.React,default:h.React,__esModule:true};
    if(name==='react-native')return {Platform:{OS:platform},AccessibilityInfo:{isReduceMotionEnabled:async()=>false,addEventListener:()=>({remove(){}})},Animated:{Value:function(){},Text:'AnimatedText',loop:()=>({start(){},stop(){}}),sequence:()=>({}),timing:()=>({}),delay:()=>({})},Easing:{out:f=>f,in:f=>f,quad:x=>x},RefreshControl:'RefreshControl',View:'View',StyleSheet:{create:s=>s}};
    if(name==='./ThemeProvider')return {useTheme:()=>({dark:false})};
    throw Error('Unexpected import '+name);
  }};
  vm.runInNewContext(ts.transpileModule(read('components/AtlLoader.tsx'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText,scope);
  return {...scope.exports,render:h.render};
}
const settle=()=>new Promise(r=>setTimeout(r,0));

(async()=>{
  const m=load('android');
  assert.equal(m.HOP_STAGGER_MS,150,'letters hop 0.15 s apart');
  assert.equal(m.HOP_LOOP_MS,1200,'about 1.2 s a loop');

  // usePullRefresh: shows the bubble until load() finishes, and never runs twice at once.
  let calls=0,finish;const loadFn=()=>{calls++;return new Promise(r=>{finish=r;});};
  let state=m.render(()=>m.usePullRefresh(loadFn));
  assert.equal(state.refreshing,false);
  state.onRefresh();await settle();
  state=m.render(()=>m.usePullRefresh(loadFn));
  assert.equal(state.refreshing,true,'refreshing while loading');
  state.onRefresh();await settle();
  assert.equal(calls,1,'a second pull while loading does not load twice');
  finish();await settle();await settle();
  state=m.render(()=>m.usePullRefresh(loadFn));
  assert.equal(state.refreshing,false,'bubble goes away when loading ends');
  // A failed load still ends the refresh.
  const failing=load('android');let s2=failing.render(()=>failing.usePullRefresh(()=>Promise.reject(Error('offline'))));
  s2.onRefresh();await settle();await settle();await settle();
  s2=failing.render(()=>failing.usePullRefresh(()=>{}));
  assert.equal(s2.refreshing,false,'a failed load does not leave the bubble spinning');

  // Android: the native circle never spins (refreshing=false); our bubble shows instead.
  const el=m.AtlRefreshControl({refreshing:true,onRefresh(){},children:'Scroll'});
  const flat=JSON.stringify(el,(k,v)=>typeof v==='function'?(v.name||'fn'):v);
  assert.match(flat,/"type":"RefreshControl"/);
  const native=el.props.children[0];
  assert.equal(native.props.refreshing,false,'Android native spinner stays hidden');
  assert.ok(el.props.children[1],'ATL bubble shown while refreshing');
  assert.equal(m.AtlRefreshControl({refreshing:false,onRefresh(){},children:'Scroll'}).props.children[1],false,'no bubble when idle');
  // iOS keeps the system spinner, tinted green.
  const ios=load('ios').AtlRefreshControl({refreshing:true,onRefresh(){}});
  assert.equal(ios.type,'RefreshControl');assert.equal(ios.props.refreshing,true);assert.equal(ios.props.tintColor,'#0F7B5C');

  // Full-page loader: brand green on light pages (pale mint on white was hard to see).
  const page=m.AtlPageLoader({});assert.equal(page.props.children.props.color,'#0F7B5C');

  // Every page the owner listed can be pulled down to refresh.
  const pages=['NativeProviderEvents','NativeReferrals','NativeProviderRequests','NativeProviderOrders','NativeProviderFlights','CommunityTownHall','NativeProviderCatalog','JobsScreen','NativeProviderJobs','SavedAdverts','PaymentHistoryScreen'];
  for(const page of pages){
    const src=read(`components/${page}.tsx`);
    assert.match(src,/from '\.\/AtlLoader'/,`${page} uses the ATL loader`);
    assert.match(src,/refreshControl=\{<AtlRefreshControl/,`${page} can be pulled to refresh`);
  }
  // No page still uses the plain grey spinner for pull-to-refresh.
  for(const file of fs.readdirSync(path.join(__dirname,'..','components')).filter(f=>f.endsWith('.tsx')&&f!=='AtlLoader.tsx').concat(['../App.tsx'])){
    assert.doesNotMatch(read(`components/${file}`),/<RefreshControl\b/,`${file} still uses the plain RefreshControl`);
  }
  // Saved adverts follow dark mode (was hard white).
  const saved=read('components/SavedAdverts.tsx');
  assert.doesNotMatch(saved,/backgroundColor:\s*'#F6F8F7'/,'Saved adverts background is not fixed white');
  assert.match(saved,/theme\.color\('#F5F7F6','backgroundColor'\)/);
  console.log('ATL loader tests passed');
})().catch(e=>{console.error(e);process.exit(1);});
