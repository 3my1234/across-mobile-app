/* global __dirname */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const source=fs.readFileSync(path.join(__dirname,'../components/MarketplaceScreen.tsx'),'utf8');
function run(code,globals){const ctx=vm.createContext(globals);vm.runInContext(ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,ctx);return ctx;}
async function main(){
 const labels=run(fs.readFileSync(path.join(__dirname,'../components/servicePricing.ts'),'utf8').replace('export function','function'),{});
 assert.match(labels.servicePriceLabel({price:1000,currency_code:'NGN',attributes:{price_mode:'from'}}),/^From /);
 assert.equal(labels.servicePriceLabel({price:null,currency_code:'NGN'}),'Ask for the price');
 const pending=[];let conversation=null,messages=[];
 const listing={id:'service',title:'Repairs',provider_name:'Provider'};
 const g={flightsOpen:true,isFlightService:(a='',b='')=>/flight/i.test(a+' '+b),recordDiscoveryContact:()=>{},threadETags:{current:new Map()},providerChatHistory:{get:()=>null,put:()=>{},clear:()=>{}},AppState:{currentState:'background'},mergeChatMessages:(current,incoming)=>Array.from(new Map([...current,...incoming].map(item=>[item.id,item])).values()),selected:listing,selectedRef:{current:listing},loading:false,token:'buyer',chatActor:{current:'buyer'},authHeaders:{Authorization:'Bearer buyer'},API_URL:'https://example.test',URLSearchParams,encodeURIComponent,Date,Map,Array,
  conversationRef:{current:null},chatBusy:{current:false},chatOpening:{current:false},setOpeningChat:()=>{},threadInFlight:{current:false},threadRequest:{current:0},
  fetchHistoryJSON:async(url,options)=>{const response=await g.fetchWithTimeout(url,options);return {response,body:await response.json()};},
  fetchJSONWithTimeout:async(url,options)=>{const response=await g.fetchWithTimeout(url,options);return {response,body:await response.json()};},
  fetchWithTimeout:(url,options)=>new Promise(resolve=>pending.push({url,options,resolve})),apiMessage:(_,fallback)=>fallback,
  setLoading:()=>{},setChatSending:()=>{},setChatLoading:()=>{},setChatError:()=>{},setConversationCursor:()=>{},setConversations:()=>{},
  setSelectedConversation:value=>{conversation=value;},setConversationMessages:value=>{messages=typeof value==='function'?value(messages):value;},loadConversations:async()=>{},Alert:{alert:()=>{throw Error('Unexpected alert');}}};
 g.contactAccess={checking:false,error:'',own:false,canManage:false};
 const ctx=run(source.slice(source.indexOf('  async function startConversation()'),source.indexOf('  useEffect(()=>{',source.indexOf('  async function startConversation()'))),g);
 let managed;g.onManageListing=(kind,id)=>{managed={kind,id};};
 g.contactAccess.own=true;g.contactAccess.canManage=true;await ctx.startConversation();assert.equal(managed.kind,'service');assert.equal(managed.id,'service');assert.equal(pending.length,0,'own-business action never opens chat');
 g.contactAccess.canManage=false;managed=null;await ctx.startConversation();assert.equal(managed,null,'staff cannot navigate into an owner edit action');assert.equal(pending.length,0);
 g.contactAccess.own=false;g.contactAccess.checking=true;await ctx.startConversation();assert.equal(pending.length,0,'wait for identity before opening chat');g.contactAccess.checking=false;
 g.loading=true; // Background page loading must not disable direct chat.
 const first=ctx.startConversation();assert.equal(pending[0].options.method,undefined,'opening chat must not send an empty enquiry');pending.shift().resolve({ok:true,json:async()=>({items:[]})});await first;assert.equal(conversation.id,'');assert.equal(conversation.listing_id,'service');
 const send=ctx.sendConversationMessage('Hello');assert.match(pending[0].url,/listings\/service\/conversations$/);assert.equal(JSON.parse(pending[0].options.body).message,'Hello');pending.shift().resolve({ok:true,json:async()=>({id:'thread',message_id:'new',body:'Hello',created_at:'2026-10-06T10:00:00Z'})});await new Promise(r=>setImmediate(r));assert.match(pending[0].url,/thread\/messages\?limit=50/);pending.shift().resolve({ok:true,json:async()=>({items:[{id:'new',created_at:'2026-10-06T10:00:00Z',body:'Hello'}]})});await send;assert.equal(messages[0].id,'new');
 const late=ctx.sendConversationMessage('Follow-up');g.conversationRef.current=null;pending.shift().resolve({ok:true,json:async()=>({id:'late',created_at:'2026-10-06T10:01:00Z'})});await late;assert.equal(g.conversationRef.current,null,'a late send must not reopen a chat the buyer left');
 g.conversationRef.current=conversation;const old=ctx.loadConversationMessages(conversation);g.chatActor.current='another-buyer';pending.shift().resolve({ok:true,json:async()=>({items:[{id:'private'}]})});await old;assert.equal(messages[0].id,'new','another buyer must not receive old-session messages');
 console.log('Provider chat passed: open without enquiry, send, retrieve latest replies, navigation and account isolation; pricing labels passed.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
