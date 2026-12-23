/* ATL loader and pull-to-refresh on every page (owner, 22 Dec 2026). */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');

// A tiny hook runner: one component instance, re-run by hand.
function harness(){
  const slots=[];let i=0;
  const createElement=(type,props,...children)=>({type,props:{...(props||{}),children:children.length<=1?children[0]:children}});
  const React={createElement,useState:v=>{const k=i++;if(!(k in slots))slots[k]=[v,n=>{slots[k][0]=typeof n==='function'?n(slots[k][0]):n;}];return slots[k];},useRef:v=>{const k=i++;if(!(k in slots))slots[k]={current:v};return slots[k];},useCallback:f=>{const k=i++;if(!(k in slots))slots[k]=f;return slots[k];},useEffect(){},useMemo:f=>{const k=i++;if(!(k in slots))slots[k]=f();return slots[k];},Children:{only:c=>c},cloneElement:(el,props)=>({...el,props:{...el.props,...props}})};
  return {React,render:fn=>{i=0;return fn();}};
}
function load(platform){
  const h=harness();
  const scope={exports:{},Promise,require:name=>{
    if(name==='react')return {...h.React,default:h.React,__esModule:true};
    if(name==='react-native')return {Platform:{OS:platform},AccessibilityInfo:{isReduceMotionEnabled:async()=>false,addEventListener:()=>({remove(){}})},Animated:{Value:function(){this.setValue=v=>{this.v=v;};this.interpolate=()=>({});},View:'AnimatedView',spring:()=>({start(){}}),Text:'AnimatedText',loop:()=>({start(){},stop(){}}),sequence:()=>({}),timing:()=>({}),delay:()=>({})},Easing:{out:f=>f,in:f=>f,quad:x=>x},RefreshControl:'RefreshControl',View:'View',StyleSheet:{create:s=>s}};
    if(name==='react-native-gesture-handler'){const pan=()=>{const g={handlers:{}};for(const k of ['runOnJS','enabled','maxPointers','activeOffsetY','failOffsetY','failOffsetX','onStart','onUpdate','onEnd','onFinalize'])g[k]=f=>{g.handlers[k]=f;return g;};return g;};return {Gesture:{Pan:pan,Native:()=>({native:true})},GestureDetector:'GestureDetector'};}
    if(name==='./PinchZoom')return {ZoomList:'ZoomList'};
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

  // Android: our own pull (the system circle could not be hidden). No system RefreshControl at all.
  const pm=load('android'),pm2=load('android');
  const el=m.AtlRefreshControl({refreshing:true,onRefresh(){},children:{type:'ScrollView',props:{}}});
  assert.notEqual(el.type,'RefreshControl','Android never draws the system pull circle');
  let refreshed=0;
  const tree=pm.render(()=>el.type({...el.props,onRefresh(){refreshed++;}}));
  assert.equal(tree.type,'GestureDetector');
  const box=tree.props.children,[listDetector,bubble]=box.props.children,list=listDetector.props.children;
  assert.equal(listDetector.type,'ZoomList','the list is registered with the gesture library (and lets photos on the page zoom)');
  assert.equal(list.type,'ScrollView');assert.equal(typeof list.props.onScroll,'function','list scroll position is followed');
  assert.ok(bubble,'ATL bubble shown while refreshing');
  const idle=m.AtlRefreshControl({refreshing:false,onRefresh(){},children:{type:'ScrollView',props:{}}});
  const idleTree=pm2.render(()=>idle.type(idle.props));
  assert.equal(idleTree.props.children.props.children[1],false,'no bubble when idle and not pulling');
  // Pull rules: only from the very top, only downward, a long enough pull refreshes.
  const pm3=load('android'),pm4=load('android');
  const rules=pm3.render(()=>el.type({...el.props,refreshing:false})).props.gesture.handlers;
  assert.equal(rules.activeOffsetY,20,'the pull starts after 20 dp downward');
  assert.equal(rules.failOffsetY,-8,'moving up scrolls the list instead');
  assert.deepEqual([...rules.failOffsetX],[-24,24],'a sideways swipe is left alone');
  assert.equal(rules.enabled,true,'on at the top of the list');
  assert.equal(rules.maxPointers,1,'two fingers (a pinch) never trigger a refresh');
  assert.equal(pm4.render(()=>el.type(el.props)).props.gesture.handlers.enabled,false,'off while already refreshing');
  assert.equal(m.pullProgress(2*m.PULL_TRIGGER_DP),1,'pulling 2x the line reaches the trigger');
  assert.ok(m.pullProgress(100)<1);assert.ok(m.pullProgress(600)<2,'resistance past the line');
  // Releasing past the line refreshes; a short pull does not.
  const pan=pm.render(()=>el.type({...el.props,onRefresh(){refreshed++;}})).props.gesture.handlers;
  pan.onEnd({translationY:40});assert.equal(refreshed,0,'a short pull does not refresh');
  pan.onEnd({translationY:400});assert.equal(refreshed,1,'a long pull refreshes');
  // iOS keeps the system spinner, tinted green.
  const ios=load('ios').AtlRefreshControl({refreshing:true,onRefresh(){}});
  assert.equal(ios.type,'RefreshControl');assert.equal(ios.props.refreshing,true);assert.equal(ios.props.tintColor,'#0F7B5C');

  // Full-page loader: brand green on light pages (pale mint on white was hard to see).
  const page=m.AtlPageLoader({});assert.equal(page.props.children.type,m.AtlBubble,'page loading uses the same ATL bubble');assert.equal(page.props.children.props.size,24);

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
  // Owner, 23 Dec: only ATL's loader may show anywhere. No system spinner left in the app.
  for(const file of fs.readdirSync(path.join(__dirname,'..','components')).filter(f=>/\.tsx?$/.test(f)&&f!=='AtlLoader.tsx').concat(['../App.tsx'])){
    assert.doesNotMatch(read(`components/${file}`),/\bActivityIndicator\b/,`${file} still uses the system spinner`);
  }
  // AtlSpinner replaces ActivityIndicator with the same sizes and colours.
  // Owner, 23 Dec: "something uniform all through" - every loader is the same green ATL bubble, only the size changes.
  const small=m.AtlSpinner({}),large=m.AtlSpinner({size:'large',color:'#FFF'}),tinted=m.AtlSpinner({color:'#FF4747'});
  for(const sp of [small,large,tinted])assert.equal(sp.props.children.type,m.AtlBubble,'every loader is the ATL bubble');
  assert.equal(small.props.children.props.size,12);assert.equal(large.props.children.props.size,20);
  assert.equal(tinted.props.children.props.color,undefined,'colour prop is ignored: one look everywhere');
  assert.equal(m.AtlSpinner({animating:false}),null);
  // Sign-in buttons show the ATL loader instead of "Please wait..." / "Signing you in...".
  const screens=read('components/Screens.tsx');
  assert.doesNotMatch(screens,/"Please wait\.\.\."|Signing you in\.\.\./);
  assert.match(screens,/busy \? <AtlSpinner color="#FFFFFF"/);
  // The Google button shows one ATL loader while it gets ready, not two side by side.
  assert.match(screens,/\(!googleReady && !googleTimedOut\) \|\| googleBusy \? null : <Ionicons/,'one loader on the Google button');
  // Saved adverts follow dark mode (was hard white).
  const saved=read('components/SavedAdverts.tsx');
  assert.doesNotMatch(saved,/backgroundColor:\s*'#F6F8F7'/,'Saved adverts background is not fixed white');
  assert.match(saved,/theme\.color\('#F5F7F6','backgroundColor'\)/);
  console.log('ATL loader tests passed');
})().catch(e=>{console.error(e);process.exit(1);});
