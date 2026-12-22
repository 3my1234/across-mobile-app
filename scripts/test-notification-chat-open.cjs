const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const compile=file=>ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
let hooks=[],index=0,pending=[],changed=false,tree,error=null,calls=[],states=[];
const same=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
const react={createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)}),useState:v=>{const i=index++;if(!(i in hooks))hooks[i]=typeof v==='function'?v():v;return[hooks[i],v=>{hooks[i]=typeof v==='function'?v(hooks[i]):v;changed=true;}];},useRef:v=>{const i=index++;return hooks[i]||(hooks[i]={current:v});},useEffect:(fn,deps)=>{const i=index++;if(!same(hooks[i]?.deps,deps)){const old=hooks[i];hooks[i]={deps};pending.push(()=>{old?.cleanup?.();hooks[i].cleanup=fn();});}},useCallback:(fn,deps)=>{const i=index++;if(!same(hooks[i]?.deps,deps))hooks[i]={deps,fn};return hooks[i].fn;}};
const conversation={id:'room',kind:'town_hall',source:'shared',state:'open',title:'Need a tailor',context:{town_hall_request_id:'room'}};
const cache={get:()=>null,put(){}};
const deps={'./SponsoredStrip':{SponsoredStrip:()=>null},'./ProfileViewer':{ProfileTouch:({children})=>children},'./chatCatchup':{catchUpChat:async(items,cursor)=>({items,cursor,bridged:true})},'./realtimeClient':{subscribeRealtime:()=>()=>{}},react,'react-native':{View:'View',Pressable:'Button',Image:'Image',ActivityIndicator:'Spinner',RefreshControl:'Refresh',StyleSheet:{create:v=>v},AppState:{currentState:'active',addEventListener:()=>({remove(){}})},Alert:{alert(){}}},'@expo/vector-icons':{Ionicons:'Icon'},'expo-notifications':{addNotificationReceivedListener:()=>({remove(){}})},'./ThemeProvider':{ThemedText:'Text',ThemedTextInput:'Input',useTheme:()=>({dark:true,color:v=>v}),useThemedStyles:v=>v},'./KeyboardScroll':{KeyboardScrollView:'Scroll'},'./KeyboardFrame':{KeyboardFrame:'Frame'},'./TownHallIcon':{},'./ProviderIdentity':{},'./TownHallRoomTools':{TownHallRoomTools:'RoomTools'},'./ProviderConversation':{ProviderConversation:'Conversation'},'./CommunityTownHall':{CommunityTownHall:'Hall'},'./chatHistoryCache':{createChatHistoryCache:()=>cache},'./chatImages':{mergeChatMessages:(a,b)=>b},'./messageReceipts':{useInboxDeliveryReceipts(){}},'./privateChatStore':{privateChatStore:{get:async()=>null,put(){}}},'./communityApi':{communityRequest:async(token,path)=>{calls.push(path);if(path.includes('/messages')){if(error)throw error;return{data:{items:[],can_send:true}};}return{data:{items:[conversation]}};}}};
let nextTimer=0;const intervals=new Map();
function load(file,more={}){const ctx={exports:{},Error,URLSearchParams,setInterval:(fn,ms)=>{const id=++nextTimer;intervals.set(id,{fn,ms});return id;},clearInterval:id=>intervals.delete(id),require:name=>{if(name==='./AtlLoader')return require('./atlLoaderStub.cjs');if(name==='./serverPace')return {paced:f=>f};if(name==='./ProductTour')return {ProductTour:'Tour',tourTarget:()=>()=>{},replayTour(){}};if(name==='./flightContext')return {flightContext:()=>undefined};assert.ok(name in more||name in deps,'import '+name);return more[name]||deps[name];}};vm.runInNewContext(compile(file),ctx);return ctx.exports;}
// A tapped chat notification must open the chat at once from this phone's saved copy,
// then take the server's fresh details without reloading the chat.
const chat={id:'chat1',kind:'direct',source:'shared',state:'open',title:'Ada'};
let saved={inbox:[chat],chat1:{messages:[{id:'m1',body:'Hello from Ada',is_mine:false,created_at:'2026-12-07T10:00:00Z'}],cursor:''}};
let lookup,lookups=0,threadCalls=0;
deps['./chatImages']={mergeChatMessages:(a,b)=>[...a,...b.filter(x=>!a.some(y=>y.id===x.id))]};
deps['./privateChatStore']={privateChatStore:{get:async(token,key)=>saved[key]||null,put(){}}};
deps['./communityApi']={communityRequest:async(token,path)=>{calls.push(path);if(path.includes('/messages')){threadCalls++;return{data:{items:[],can_send:true}};}if(path.includes('conversation_id=')){lookups++;return new Promise(resolve=>{lookup=resolve;});}return{data:{items:[]}};}};
const nodes=n=>!n||typeof n!=='object'?[]:[n,...(n.children||[]).flatMap(nodes)];
const render=()=>{index=0;pending=[];changed=false;tree=component(props);pending.forEach(fn=>fn());};
const settle=async()=>{for(let i=0;i<10;i++){await new Promise(r=>setImmediate(r));if(changed)render();}};
const room=()=>nodes(tree).find(n=>n.type==='Conversation');
let component=load('components/CommunityScreen.tsx').CommunityScreen,props={token:'buyer',initialMode:'chats',initialConversationId:'chat1'};
(async()=>{
 render();await settle();
 assert.equal(lookups,1,'the server is still asked for fresh details');
 assert.ok(room(),'the chat opens before the server answers');
 assert.equal(room().props.title,'Ada');
 assert.deepEqual(room().props.messages.map(m=>m.id),['m1'],'saved messages show at once');
 assert.equal(threadCalls,1,'new messages are fetched once');
 lookup({data:{items:[{...chat,state:'closed'}]}});await settle();
 assert.ok(room(),'still open after the server answers');
 assert.equal(room().props.paused,true,'fresh details from the server are applied');
 assert.equal(threadCalls,1,'the chat is not loaded a second time');
 // A chat this phone has never seen waits for the server, then opens.
 hooks.forEach(h=>h?.cleanup?.());hooks=[];index=0;calls=[];threadCalls=0;lookups=0;saved={inbox:[]};
 props={token:'buyer',initialMode:'chats',initialConversationId:'chat1'};render();await settle();
 assert.ok(!room(),'nothing to show yet');lookup({data:{items:[chat]}});await settle();
 assert.ok(room(),'opens when the server answers');assert.equal(threadCalls,1);
 console.log('Notification chat opening passed: saved chat opens instantly with its messages, server details refresh without a reload, unseen chats open after the server answers.');
})().catch(e=>{console.error(e);process.exitCode=1;});
