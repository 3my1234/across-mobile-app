// Offline bar, reviews after a reply, Town Hall wording, chat order and the grid.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const compile=f=>ts.transpileModule(fs.readFileSync('components/'+f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
const settle=async()=>{for(let i=0;i<12;i++)await new Promise(r=>setImmediate(r));};
function mount(file,name,props,mods,extra={}){
 let hooks=[],index=0,pending=[],dirty=false,tree;const same=(a,b)=>a&&b&&a.length===b.length&&a.every((x,i)=>Object.is(x,b[i]));
 const R={createElement:(type,p,...k)=>({type,props:p||{},children:k.flat(9)}),useState:v=>{const i=index++;if(!(i in hooks))hooks[i]=v;return[hooks[i],n=>{const x=typeof n==='function'?n(hooks[i]):n;if(!Object.is(x,hooks[i])){hooks[i]=x;dirty=true;}}];},useRef:v=>{const i=index++;return hooks[i]||(hooks[i]={current:v});},useEffect:(fn,d)=>{const i=index++;if(!hooks[i]||!same(hooks[i].d,d)){const old=hooks[i],h=hooks[i]={d};pending.push(()=>{old?.clean?.();h.clean=fn();});}}};
 const ctx={exports:{},JSON,Error,Promise,Number,String,setTimeout,clearTimeout,...extra,require:n=>n==='react'?{__esModule:true,default:R,...R}:n==='react-native'?{ActivityIndicator:'Spinner',Pressable:'Button',TextInput:'Input',View:'View'}:n==='./ThemeProvider'?{ThemedText:'Text'}:n==='./AccountDesign'?{useAccountDesign:()=>({})}:n==='./config'?{API_URL:'https://x.test'}:mods[n]||{}};
 vm.runInNewContext(compile(file),ctx);
 const nodes=n=>!n||typeof n!=='object'?[]:[n,...(n.children||[]).flatMap(nodes)],text=n=>typeof n==='string'||typeof n==='number'?String(n):(n?.children||[]).map(text).join('');
 const draw=()=>{let n=0;do{dirty=false;index=0;pending=[];tree=ctx.exports[name](props);pending.forEach(f=>f());}while(dirty&&++n<20);};draw();
 return {wait:async()=>{await settle();draw();},tree:()=>tree,text:()=>text(tree),find:t=>nodes(tree).find(n=>n.type===t),all:t=>nodes(tree).filter(n=>n.type===t),draw};
}
(async()=>{
 // Offline: only a definite "no connection" counts; a slow check never hides anything.
 let listener,reconnects=0;const net={__esModule:true,default:{addEventListener:fn=>{listener=listener||fn;return()=>{};},fetch:async()=>({isConnected:true,isInternetReachable:null})}};
 const n={exports:{},setTimeout,clearTimeout,require:m=>m==='react'?{useState:()=>[false,()=>{}],useEffect(){}}:net};vm.runInNewContext(compile('networkStatus.ts'),n);const status=n.exports;
 assert.equal(status.isOffline({isConnected:false,isInternetReachable:null}),true);assert.equal(status.isOffline({isConnected:true,isInternetReachable:false}),true);
 assert.equal(status.isOffline({isConnected:true,isInternetReachable:null}),false,'unknown is not offline');assert.equal(status.isOffline({isConnected:null,isInternetReachable:null}),false);
 const stop=status.onReconnect(()=>reconnects++);listener({isConnected:false,isInternetReachable:false});listener({isConnected:false,isInternetReachable:false});assert.equal(reconnects,0);listener({isConnected:true,isInternetReachable:true});assert.equal(reconnects,1,'refreshes once when the connection returns');listener({isConnected:true,isInternetReachable:true});assert.equal(reconnects,1);stop();listener({isConnected:false});listener({isConnected:true});assert.equal(reconnects,1);
 assert.match(fs.readFileSync('App.tsx','utf8'),/<OfflineBar top=\{insets\.top\}\/>/);assert.match(fs.readFileSync('components/OfflineBar.tsx','utf8'),/pointerEvents="none"/,'the bar never blocks taps');

 // Review form: hidden until the provider has replied; saves once; shows plain errors.
 let answers=[],sent=[];const fetchJSON=async(url,o)=>{sent.push({url,o});const a=answers.shift();if(a instanceof Error)throw a;return a;};
 const form=props=>mount('ServiceReviewForm.tsx','ServiceReviewForm',{token:'t',listingID:'L',onSaved(){saved++;},...props},{'./utils':{fetchJSONWithTimeout:fetchJSON},'./ReviewStars':{ReviewStars:'Stars'}});let saved=0;
 answers=[{response:{ok:true},body:{can_review:false,review:null}}];let f=form();await f.wait();assert.equal(f.tree(),null,'no reply, no form');assert.match(sent[0].url,/listings\/L\/review\/mine$/);assert.equal(sent[0].o.headers.Authorization,'Bearer t');
 sent=[];f=form({token:null});await f.wait();assert.equal(f.tree(),null);assert.equal(sent.length,0,'not signed in: nothing asked');
 answers=[{response:{ok:true},body:{can_review:true,review:null}}];f=form();await f.wait();assert.match(f.text(),/Rate this provider/);let send=f.all('Button').at(-1);assert.equal(send.props.disabled,true,'stars first');
 f.find('Stars').props.onChange(4);f.draw();f.find('Input').props.onChangeText('  Great  ');f.draw();
 answers=[Error('Network request failed'),{response:{ok:false},body:{message:'You can rate this provider after they reply to you in chat'}},{response:{ok:true},body:{xp_awarded:1}}];
 for(const want of [/No connection/,/after they reply/,/earned 1 XP/]){f.all('Button').at(-1).props.onPress();await f.wait();assert.match(f.text(),want);}
 const body=JSON.parse(sent.at(-1).o.body);assert.deepEqual(body,{rating:4,review_text:'Great',media_urls:[]});assert.equal(sent.at(-1).o.method,'PUT');assert.equal(saved,1);assert.match(f.text(),/Your review/);
 answers=[{response:{ok:true},body:{can_review:true,review:{rating:3,review_text:'Okay'}}}];f=form();await f.wait();assert.equal(f.find('Stars').props.rating,3);assert.equal(f.find('Input').props.value,'Okay');assert.match(f.text(),/Save changes/);
 const market=fs.readFileSync('components/MarketplaceScreen.tsx','utf8');assert.match(market,/<ServiceReviewForm token=\{token\} listingID=\{selected\.id\} onSaved=/);assert.match(market,/<ServiceReviews key=\{`\$\{selected\.id\}:\$\{reviewVersion\}`\}/,'the list refreshes after a review');
 assert.doesNotMatch(fs.readFileSync('components/ServiceReviews.tsx','utf8')+fs.readFileSync('components/Screens.tsx','utf8'),/after delivery|open My requests/,'old instructions are gone');

 // Town Hall: plain words, a real tick icon, choices that apply at once.
 const hall=fs.readFileSync('components/CommunityTownHall.tsx','utf8');
 assert.doesNotMatch(hall,/'\? '/,'no broken "?" symbol');for(const words of ['Looking for','Anything','Rides and delivery','In the last hour','In the last 6 hours','Today','Show first','Best match','Newest','Not sure','A ride or delivery'])assert.ok(hall.includes(words),words);
 for(const old of ["'All types'","'1 hour'","'6 hours'","'24 hours'","Order: "])assert.ok(!hall.includes(old),old);
 assert.match(hall,/setKind\(value\);applySearch\(false,\{kind:value\}\)/);assert.match(hall,/setForBusiness\(next\);applySearch\(false,\{forBusiness:next\}\)/);assert.match(hall,/<Ionicons name="checkmark"/);
 const search=hall.slice(hall.indexOf(' function applySearch('),hall.indexOf('setSearchParams(params.toString());}')+40);const sc={exports:{},URLSearchParams,query:'',category:'',area:'',kind:'',forBusiness:false,sinceHours:'',sort:'relevance',out:'',setSearchParams:v=>{sc.out=v;}};
 vm.runInNewContext(ts.transpileModule(search+';exports.applySearch=applySearch;',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText.replace(/setQuery\(''\);setCategory\(''\);setArea\(''\);setKind\(''\);setForBusiness\(false\);setSinceHours\(''\);setSort\('relevance'\);/,''),sc);
 sc.exports.applySearch(false,{forBusiness:true});assert.equal(sc.out,'for_business=true','the tick is used at once, not after the next search');sc.exports.applySearch(false,{kind:'transport',sinceHours:'24',sort:'latest'});assert.equal(sc.out,'request_kind=transport&since_hours=24&sort=latest');

 // Chats are drawn from the newest message, so long chats do not jump.
 const chat=fs.readFileSync('components/ProviderConversation.tsx','utf8');assert.match(chat,/data=\{newestFirst\} inverted/);assert.ok(!chat.includes('scrollToEnd'),'no jump to the end after drawing');assert.match(chat,/ListFooterComponent=\{props\.hasEarlier/,'"Earlier messages" stays at the top of the chat');
 // Guides for Chats and Town Hall exist and are short.
 const tour=fs.readFileSync('components/ProductTour.tsx','utf8');for(const k of ["chats:","'townhall-customer':","'townhall-provider':"])assert.ok(tour.includes(k),k);
 assert.match(fs.readFileSync('components/CommunityScreen.tsx','utf8'),/<ProductTour kind="chats"/);assert.match(hall,/<ProductTour kind=\{allowCreate&&canCreate\?'townhall-customer':'townhall-provider'\}/);
 const ds=fs.readFileSync('components/DiscoverySections.tsx','utf8');assert.match(ds,/<ProductCard product=\{asProduct\(card\)\} cartQuantity=\{0\} hideRating/,'products use the Home card');assert.match(ds,/productColumns=screen\.width<390\?2:3/,'same columns as Home');assert.match(ds,/serviceWidth,flexDirection:'row'\}\}/,'cards sit in a row so they keep their height');assert.match(ds,/<ServiceTile card=\{card\}/,'services use the Services card');
 const task=fs.readFileSync('components/driverLocationTask.ts','utf8');assert.match(task,/timeInterval:20000/);assert.ok(!task.includes('deferredUpdatesInterval'),'locations are sent at once, not saved up');assert.match(fs.readFileSync('components/NativeProviderDriver.tsx','utf8'),/choose Unrestricted/);
 console.log('Batch A passed: offline detection and reconnect, reviews after a reply, Town Hall wording and instant filters, chat order and guides.');
})().catch(e=>{console.error(e);process.exitCode=1;});
