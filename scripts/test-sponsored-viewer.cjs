const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const compile=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
let cells=[],effects=[],pending=[],index=0,foreground,own=false,loading=false,accessError='',fetches=0,closed=0,details=null,alerts=[],pages=0;
const timers=new Map();let clock=0;const events=[];
const react={useCallback:fn=>{index++;return fn;},createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)}),useState:initial=>{const i=index++;if(!(i in cells))cells[i]=typeof initial==='function'?initial():initial;return[cells[i],value=>{cells[i]=typeof value==='function'?value(cells[i]):value;}];},useRef:initial=>{const i=index++;return cells[i]||(cells[i]={current:initial});},useEffect:(fn,deps)=>{const i=index++;if(!effects[i]||deps.some((value,k)=>!Object.is(value,effects[i].deps[k]))){const old=effects[i];effects[i]={deps};pending.push(()=>{old?.cleanup?.();effects[i].cleanup=fn();});}}};
const rn={Share:{share:async()=>({})},Animated:{View:'AnimatedView',Value:function(v){this.v=v;},sequence:()=>({start(){}}),timing:()=>({}),spring:()=>({})},View:'View',Pressable:'Button',FlatList:'List',Modal:'Modal',ActivityIndicator:'Loading',StyleSheet:{absoluteFill:{position:'absolute'},create:x=>x},Alert:{alert:(...args)=>alerts.push(args)},AppState:{currentState:'active',addEventListener:(_event,fn)=>{foreground=fn;return{remove(){foreground=null;}};}}};
const card=(id,kind='product',video=true)=>({id,kind,provider_id:'provider-'+id,provider_name:'Seller',placement:'promoted',title:'Ad '+id,image_urls:['https://media.test/'+id+'.jpg'],video_urls:video?['https://media.test/'+id+'.mp4']:[],price:100,currency:'NGN',city:'Abuja',receipt:'receipt-'+id});
const a=card('a'),b=card('b'),c=card('c','service');
let videoPlayer={muted:false,loop:false,staysActiveInBackground:true,release(){this.released=true;this.releases=(this.releases||0)+1;},play(){if(this.released)throw Error('released player');this.played=(this.played||0)+1;},pause(){if(this.released)throw Error('released player');this.paused=(this.paused||0)+1;},addListener:()=>({remove(){}})};
// The shared reactions store, with a small fake server behind it.
const store={live:new Map(),mine:new Map(),changed:new Map(),loved:new Set()};
const reactions={
 myAdvertReactions:async(token,keys)=>({loved:new Set(keys.filter(k=>store.loved.has(k))),saved:new Set()}),
 setAdvertReaction:async(token,kind,id,reaction,on)=>{const k=kind+':'+id;if(on)store.loved.add(k);else store.loved.delete(k);return store.loved.has(k)?1:0;},
 advertCounts:async keys=>{store.countCalls=(store.countCalls||0)+1;store.lastKeys=keys;return Object.fromEntries(keys.map(k=>{reactions.noteCounts(k,{love:store.loved.has(k)?1:0,save:0,view:9});return[k,store.live.get(k)];}));},
 knownCounts:k=>store.live.get(k),noteCounts:(k,p)=>store.live.set(k,{...store.live.get(k),...p}),
 knownMine:(t,k)=>store.mine.get(k),noteMine:(t,k,p)=>store.mine.set(k,{...store.mine.get(k),...p}),
 reactionVersion:()=>store.version||0,noteReactionChange:k=>store.changed.set(k,store.version=(store.version||0)+1),changedSince:(k,started)=>(store.changed.get(k)||0)>started,
};
// Who follows which business, with a small fake server behind it.
const followStore={on:new Map(),count:new Map(),listeners:new Set(),server:new Set(),topics:[],followingCards:null};
const follows={knownFollow:(t,id)=>followStore.on.get(id),knownFollowers:id=>followStore.count.get(id),noteFollow:(t,id,on,n)=>{if(typeof on==='boolean')followStore.on.set(id,on);if(typeof n==='number')followStore.count.set(id,n);followStore.listeners.forEach(f=>f());},subscribeFollows:f=>{followStore.listeners.add(f);return()=>followStore.listeners.delete(f);},myFollows:async(t,ids)=>{followStore.asked=(followStore.asked||0)+1;return new Set(ids.filter(id=>followStore.server.has(id)));},setFollow:async(t,id,on)=>{if(on)followStore.server.add(id);else followStore.server.delete(id);return{following:on,followers:on?1:0};}};
const advertStatsModule=(()=>{const box={exports:{}};vm.runInNewContext(compile(fs.readFileSync('components/advertStats.ts','utf8')),{exports:box.exports,Math,Number,String});return box.exports;})();
const scope={exports:{},Set,Map,URL,URLSearchParams,Error,Math,Number,Date,setTimeout:(fn,ms)=>{timers.set(++clock,{fn,ms});return clock;},clearTimeout:key=>timers.delete(key),setInterval:()=>0,clearInterval:()=>{},require:name=>name==='./flightCards'?{isFlightService:(a='',b='')=>/flight/i.test(a+' '+b)}:name==='./listingVideoCache'?{prepareVideoCache:async()=>true,listingVideoSource:uri=>({uri}),hlsBufferOptions:{preferredForwardBufferDuration:10},videoBufferOptions:{preferredForwardBufferDuration:3,minBufferForPlayback:.5,maxBufferBytes:8*1024*1024,waitsToMinimizeStalling:false}}:name==='react'?react:name==='react-native'?rn:name==='react-native-safe-area-context'?{useSafeAreaInsets:()=>({top:20,bottom:16})}:name==='expo-video'?{VideoView:'Video',setVideoCacheSizeAsync:async bytes=>assert.equal(bytes,128*1024*1024),useVideoPlayer:(_source,setup)=>{react.useRef(null);react.useEffect(()=>()=>videoPlayer.release(),[]);if(!videoPlayer.setup){setup(videoPlayer);videoPlayer.setup=true;}return videoPlayer;}}:name==='expo-image'?{Image:'Poster'}:name==='@expo/vector-icons'?{Ionicons:'Icon'}:name==='./ThemeProvider'?{ThemedText:'Text'}:name==='./mediaFit'?{FitImage:'Image',tiktokFit:()=>'contain',useVideoSize:()=>null,useBoxSize:()=>[null,()=>{}]}:name==='./ResilientImage'?{ResilientImage:'Image'}:name==='./ProductSellerChat'?{ProductSellerChat:'Chat'}:name==='./useBusinessContact'?{useBusinessContact:()=>({own,checking:loading,error:accessError,retry(){accessError='';}})}:name==='./discoveryClient'?{recordDiscovery:(...args)=>events.push(args),rememberDiscoveryTopics:(o,t)=>followStore.topics.push(...t),discoverySponsoredPage:async(_ctx,_after,following)=>{if(following){followStore.followingPages=(followStore.followingPages||0)+1;return{cards:followStore.followingCards||[],next:''};}pages++;return{cards:[b,card('d')],next:''};}}:name==='./businessFollows'?follows:name==='./features'?{FLIGHTS_COMING_SOON:'Flights are coming soon',useFlightsOpen:()=>true,flightsOpenNow:()=>true,loadFeatures:async()=>({flights:true})}:name==='./advertStats'?advertStatsModule:name==='./advertReactions'?reactions:name==='./config'?{API_URL:'https://api.test'}:{fetchJSONWithTimeout:async()=>{fetches++;return{response:{ok:true},body:{id:current.id,provider_id:current.provider_id}};}}};
vm.runInNewContext(compile(fs.readFileSync('components/SponsoredViewer.tsx','utf8')+';exports.AdVideo=AdVideo;exports.AdBackdrop=AdBackdrop;'),scope);
const api=scope.exports,nodes=n=>!n||typeof n!=='object'?[]:[n,...(n.children||[]).flatMap(nodes)];
const text=n=>typeof n==='string'?n:n?.children?.map(text).join('')||'';
let tree,current=a,selected=a,owner='buyer',active=true;
const args=()=>({cards:[a,b,c,a],selected,token:owner,active,market:{country:'NG'},onClose:()=>closed++,onDetails:card=>details=card});
function draw(){index=0;pending=[];tree=api.SponsoredViewer(args());pending.forEach(fn=>fn());return tree;}
function list(){return nodes(tree).find(n=>n.type==='List');}
function page(i){return list().props.renderItem({item:list().props.data[i],index:i});}
function button(label,root=tree){return nodes(root).find(n=>n.type==='Button'&&(n.props.accessibilityLabel===label||text(n)===label));}
const tick=ms=>{for(const[key,timer]of [...timers])if(timer.ms===ms){timers.delete(key);timer.fn();}};
const settle=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
function reset(){effects.forEach(e=>e?.cleanup?.());cells=[];effects=[];timers.clear();index=0;}
(async()=>{
 assert.deepEqual(Array.from(api.sponsoredCards([a,b,c,a],b),x=>x.id),['b','a','c'],'tapped ad opens first; products and services share one feed; duplicates removed');
 assert.equal(api.sponsoredVideo({...a,video_urls:['file://private','http://media.test/v','https://media.test/good']}),'https://media.test/good');
 draw();await settle();nodes(tree).find(n=>n.props.onLayout).props.onLayout({nativeEvent:{layout:{width:400,height:800}}});draw();
 assert.equal(list().props.data.length,3);assert.equal(list().props.data[0].id,'a');assert.equal(list().props.getItemLayout(null,1).offset,800);
 let video=nodes(page(0)).find(n=>n.type===api.AdVideo);assert.ok(video);assert.equal(video.props.muted,false);assert.ok(!nodes(page(1)).some(n=>n.type===api.AdVideo),'the next video waits until the current one plays');
 video.props.onStarted();draw();let next=nodes(page(1)).find(n=>n.type===api.AdVideo);assert.ok(next,'the next video gets ready');assert.equal(next.props.playing,false);assert.equal(next.props.muted,true);assert.equal(next.props.preload,true);assert.ok(!nodes(page(2)).some(n=>n.type===api.AdVideo),'only one video ahead');
 list().props.onScroll({nativeEvent:{contentOffset:{y:300}}});draw();assert.ok(nodes(page(1)).some(n=>n.type===api.AdVideo),'swiping keeps the prepared video');list().props.onScroll({nativeEvent:{contentOffset:{y:0}}});tick(120);draw();
 next.props.onError();draw();assert.ok(!nodes(page(1)).some(n=>n.type===api.AdVideo),'a failed early load is dropped');
 button('Turn sound off').props.onPress();draw();assert.equal(nodes(page(0)).find(n=>n.type===api.AdVideo).props.muted,true);button('Turn sound on').props.onPress();draw();assert.equal(nodes(page(0)).find(n=>n.type===api.AdVideo).props.muted,false);
 tick(1000);assert.equal(events.filter(e=>e[1]==='impression').length,1);
 list().props.onScroll({nativeEvent:{contentOffset:{y:800}}});draw();assert.equal(nodes(page(0)).find(n=>n.type===api.AdVideo).props.playing,false,'a swipe pauses the current video at once');tick(120);current=b;draw();assert.ok(!nodes(page(0)).some(n=>n.type===api.AdVideo),'the old video closes when the swipe lands');assert.equal(nodes(page(1)).find(n=>n.type===api.AdVideo).props.muted,false,'each new ad starts with audio');
 foreground('background');draw();assert.ok(!nodes(page(1)).some(n=>n.type===api.AdVideo),'background stops playback');foreground('active');draw();
 button('Pause video').props.onPress();draw();assert.equal(nodes(page(1)).find(n=>n.type===api.AdVideo).props.playing,false);button('Play video').props.onPress();draw();
 own=true;draw();assert.equal(button('This is yours',page(1)).props.disabled,true);await button('This is yours',page(1)).props.onPress();assert.equal(fetches,0,'cannot contact own business');own=false;
 owner=null;draw();await button('Message provider',page(1)).props.onPress();assert.equal(alerts.length,1);assert.equal(fetches,0);owner='buyer';draw();
 await button('Message provider',page(1)).props.onPress();await settle();draw();let chat=nodes(tree).find(n=>n.type==='Chat');assert.equal(chat.props.product.id,'b');assert.equal(chat.props.service,false);assert.ok(!nodes(page(1)).some(n=>n.type===api.AdVideo),'chat pauses viewer');tree.props.onRequestClose();draw();assert.ok(!nodes(tree).some(n=>n.type==='Chat'),'hardware back closes chat first');assert.equal(closed,0);
 button('See details',page(1)).props.onPress();assert.equal(details.id,'b');assert.equal(closed,1);
 await settle();draw();assert.equal(pages,1);assert.equal(list().props.data.filter(x=>x.id==='b').length,1);assert.ok(list().props.data.some(x=>x.id==='d'),'continuation appends unseen ads');
 reset();selected=c;current=c;draw();await settle();nodes(tree).find(n=>n.props.onLayout).props.onLayout({nativeEvent:{layout:{width:400,height:800}}});draw();await button('Message provider',page(0)).props.onPress();await settle();draw();chat=nodes(tree).find(n=>n.type==='Chat');assert.equal(chat.props.service,true);assert.equal(chat.props.product.id,'c');reset();
 // Real player setup and cleanup, rather than a markup-only playback assertion.
 index=0;pending=[];api.AdVideo({uri:'https://media.test/a.mp4',muted:true,onError(){}});pending.forEach(fn=>fn());assert.equal(videoPlayer.muted,true);assert.equal(videoPlayer.staysActiveInBackground,false);assert.equal(videoPlayer.played,1);reset();assert.equal(videoPlayer.releases,1);assert.equal(videoPlayer.paused,undefined,'never call native player after its hook has released it');
 // A failed video gets one fresh try before the photo is used.
 reset();selected=a;current=a;draw();await settle();nodes(tree).find(n=>n.props.onLayout).props.onLayout({nativeEvent:{layout:{width:400,height:800}}});draw();
 const open=()=>nodes(page(0)).find(n=>n.type===api.AdVideo),firstKey=open().props.key;open().props.onError();draw();assert.ok(open());assert.notEqual(open().props.key,firstKey,'reopened');open().props.onError();draw();assert.ok(!open(),'then the photo');assert.match(text(page(0)),/did not load/);
 // A waiting video downloads without a decoder.
 reset();videoPlayer={...videoPlayer,released:false,setup:false};index=0;pending=[];assert.equal(api.AdVideo({uri:'https://media.test/a.mp4',muted:true,playing:false,preload:true,onError(){}}),null);
 // After the first frame the photo must never come back while the video loads again.
 reset();videoPlayer={...videoPlayer,released:false,setup:false,releases:0,status:'loading',listeners:{},addListener(n,fn){this.listeners[n]=fn;return{remove(){}};}};
 const ad=()=>{index=0;pending=[];const n=api.AdVideo({uri:'https://media.test/a.m3u8',muted:false,onError(){}});pending.forEach(fn=>fn());return n;};
 ad();let shown=ad();assert.equal(shown.props.style[1].backgroundColor,'transparent');assert.match(text(shown),/Loading video/);assert.equal(videoPlayer.bufferOptions.preferredForwardBufferDuration,10);
 nodes(shown).find(n=>n.type==='Video').props.onFirstFrameRender();videoPlayer.listeners.statusChange({status:'readyToPlay'});shown=ad();assert.equal(shown.props.style[1].backgroundColor,'#050A08');assert.doesNotMatch(text(shown),/Loading video/);
 videoPlayer.listeners.statusChange({status:'loading'});shown=ad();assert.equal(shown.props.style[1].backgroundColor,'#050A08','photo stays hidden while loading again');assert.match(text(shown),/Loading video/);reset();
 // The product photo is never behind a video that will play.
 const stream='https://customer-x.cloudflarestream.com/'+'a'.repeat(32)+'/manifest/video.m3u8',back=(item,o={})=>api.AdBackdrop({card:item,failed:false,waitingForTap:false,...o});
 assert.equal(back(a),null,'S3 video: no photo behind');assert.equal(back({...a,video_urls:[stream]}).type,'Poster');assert.match(back({...a,video_urls:[stream]}).props.source.uri,/thumbnails\/thumbnail\.jpg\?time=0s/);assert.equal(back(a,{failed:true}).type,'Image');assert.equal(back({...a,video_urls:[stream]},{failed:true}).type,'Image');assert.equal(back(a,{waitingForTap:true}).type,'Image');assert.equal(back(card('p','product',false)).type,'Image');assert.equal(api.videoPoster('https://evil.test/manifest/video.m3u8'),'');

 // Hearts and views stay right when the viewer opens again from a list loaded earlier.
 const show=async()=>{draw();await settle();nodes(tree).find(n=>n.props.onLayout).props.onLayout({nativeEvent:{layout:{width:400,height:800}}});draw();await settle();draw();};
 reset();selected=a;current=a;owner='buyer';store.countCalls=0;await show();
 assert.equal(store.countCalls,1,'one request for the adverts ahead');assert.equal(store.lastKeys.length,3);
 list().props.onScroll({nativeEvent:{contentOffset:{y:800}}});tick(120);draw();await settle();draw();list().props.onScroll({nativeEvent:{contentOffset:{y:1600}}});tick(120);draw();await settle();draw();
 assert.equal(store.countCalls,2,'swiping sends no request per swipe');assert.deepEqual(Array.from(store.lastKeys),['product:d'],'only newly loaded adverts are asked about');list().props.onScroll({nativeEvent:{contentOffset:{y:0}}});tick(120);draw();await settle();draw();
 const rail=()=>nodes(page(0)).find(n=>typeof n.type==='function'&&n.type.name==='AdvertRail').props;
 const onRail=()=>{const r=rail();return{loved:r.loved,loves:r.loves??Number(r.stats?.loves||0),views:r.views};};
 assert.deepEqual(onRail(),{loved:false,loves:0,views:9},'live views replace the list number');
 rail().onLove();await settle();draw();assert.deepEqual(onRail(),{loved:true,loves:1,views:9});
 reset();draw();nodes(tree).find(n=>n.props.onLayout).props.onLayout({nativeEvent:{layout:{width:400,height:800}}});draw();assert.equal(onRail().loved,true,'reopened at once with the heart');assert.equal(onRail().loves,1,'and its count, not the old 0');
 reset();store.live.clear();store.mine.clear();await show();assert.deepEqual(onRail(),{loved:true,loves:1,views:9},'after a restart the server numbers replace the old list');
 rail().onLove();await settle();draw();assert.deepEqual(onRail(),{loved:false,loves:0,views:9},'taking a heart back');reset();
 // Follow a business from the rail, then see its posts on the Following tab.
 reset();followStore.on.clear();followStore.asked=0;selected=a;current=a;owner='buyer';await show();
 assert.equal(followStore.asked,1,'one request asks who this person follows');assert.equal(rail().following,false);
 rail().onFollow();draw();assert.equal(rail().following,true,'the tick shows at once');await settle();draw();
 assert.ok(followStore.server.has('provider-a'),'the follow is saved');assert.equal(rail().following,true);
 a.categories=['Shoes'];rail().onFollow();await settle();draw();assert.equal(rail().following,false,'tap the tick to stop following');assert.ok(!followStore.server.has('provider-a'));
 rail().onFollow();await settle();draw();assert.ok(followStore.topics.includes('Shoes'),'following teaches the feed');
 const tab=label=>nodes(tree).find(n=>n.props?.accessibilityRole==='tab'&&text(n)===label);
 followStore.followingCards=[];tab('Following').props.onPress();draw();await settle();draw();await settle();draw();
 assert.equal(list().props.data.length,0);assert.match(text(list().props.ListEmptyComponent),/No posts from businesses you follow yet/);assert.equal(tab('Following').props.accessibilityState.selected,true);
 assert.ok(!button('Pause video'),'no video controls over the empty list');
 tab('Sponsored').props.onPress();draw();assert.equal(list().props.data[0].id,'a','the adverts keep their place');
 followStore.followingCards=[{...card('f'),placement:'following',label:'Following',following:true,followers:3},{...card('g'),placement:'promoted'}];
 tab('Following').props.onPress();draw();await settle();draw();await settle();draw();
 assert.deepEqual(Array.from(list().props.data,x=>x.id),['f'],'only Following cards');assert.match(text(page(0)),/Following · Product/);assert.match(text(page(0)),/3 followers/);assert.equal(rail().following,true);
 tab('Sponsored').props.onPress();draw();owner=null;draw();const before=alerts.length;tab('Following').props.onPress();draw();assert.equal(alerts.length,before+1,'guests are asked to sign in');assert.equal(tab('Sponsored').props.accessibilityState.selected,true);owner='buyer';reset();
 console.log('Sponsored viewer passed: exact ad/kind, paging, single audible decoder, swipe/background/chat/back cleanup, self-contact guard and listing context.');
})().catch(error=>{console.error(error);process.exitCode=1;});
