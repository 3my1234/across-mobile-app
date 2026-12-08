// Flight cards: provider prices, the customer's short form, and answers in the chat.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const compile=f=>ts.transpileModule(fs.readFileSync('components/'+f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
const settle=async()=>{for(let i=0;i<12;i++)await new Promise(r=>setImmediate(r));};
let replies=[],calls=[];
const core={exports:{},Date,Math,Number,Array,JSON,Error,String,require:n=>n==='./config'?{API_URL:'https://x.test'}:{fetchJSONWithTimeout:async(url,options)=>{calls.push({url,options});const next=replies.shift();if(next instanceof Error)throw next;return next;}}};
vm.runInNewContext(compile('flightCards.ts'),core);const api=core.exports;
const route=(id,from,to,price,extra={})=>({id,flight_type:'local',from_city:from,to_city:to,price,discount_price:null,currency_code:'NGN',...extra});
// A small renderer that keeps state per component.
function mount(file,name,props,mods){
 let hooks=[],index=0,pending=[],dirty=false,tree,alerts=[];
 const same=(a,b)=>a&&b&&a.length===b.length&&a.every((x,i)=>Object.is(x,b[i]));
 const R={Fragment:'F',createElement:(type,p,...k)=>{const node={type,props:p||{},children:k.flat(9)};return typeof type==='function'?type({...p,children:k}):node;},useState:v=>{const i=index++;if(!(i in hooks))hooks[i]=typeof v==='function'?v():v;return[hooks[i],n=>{const x=typeof n==='function'?n(hooks[i]):n;if(!Object.is(x,hooks[i])){hooks[i]=x;dirty=true;}}];},useRef:v=>{const i=index++;return hooks[i]||(hooks[i]={current:v});},useCallback:(fn,d)=>{const i=index++;if(!hooks[i]||!same(hooks[i].d,d))hooks[i]={fn,d};return hooks[i].fn;},useEffect:(fn,d)=>{const i=index++;if(!hooks[i]||!same(hooks[i].d,d)){const old=hooks[i],h=hooks[i]={d};pending.push(()=>{old?.clean?.();h.clean=fn();});}}};
 const native={ActivityIndicator:'Spinner',Modal:'Modal',Pressable:'Button',ScrollView:'Scroll',Switch:'Switch',View:'View',Alert:{alert:(...a)=>alerts.push(a)}};
 const ctx={exports:{},Date,Math,Set,JSON,Error,Promise,String,require:n=>n==='react'?{__esModule:true,default:R,...R}:n==='react-native'?native:n==='./ThemeProvider'?{ThemedText:'Text',ThemedTextInput:'Input'}:n==='./AccountDesign'?{useAccountDesign:()=>({})}:n==='./flightCards'?api:n==='expo-crypto'?{randomUUID:()=>'u'+(++mount.id)}:n==='react-native-safe-area-context'?{useSafeAreaInsets:()=>({top:0,bottom:0})}:mods[n]||{KeyboardFrame:'Frame',Ionicons:'Icon',KeyboardScrollView:'Scroll',ProviderPanel:'Panel',FlightPlaces:'Places',FlightPrice:'Price'}};
 vm.runInNewContext(compile(file),ctx);
 const nodes=n=>!n||typeof n!=='object'?[]:[n,...(n.children||[]).flatMap(nodes)],text=n=>typeof n==='string'||typeof n==='number'?String(n):(n?.children||[]).map(text).join('');
 const draw=()=>{let n=0;do{dirty=false;index=0;pending=[];tree=ctx.exports[name](props);pending.forEach(f=>f());}while(dirty&&++n<20);assert.ok(n<20);};draw();
 return {props,alerts,draw,wait:async()=>{await settle();draw();},all:t=>nodes(tree).filter(n=>n.type===t),text:()=>text(tree),button:l=>nodes(tree).find(n=>n.type==='Button'&&(n.props.accessibilityLabel||text(n)).includes(l)),press:async function(l){const b=this.button(l);assert.ok(b,'button '+l);assert.ok(!b.props.disabled,l+' is enabled');b.props.onPress();await settle();draw();},type:(l,v)=>{nodes(tree).find(n=>n.type==='Input'&&n.props.accessibilityLabel===l).props.onChangeText(v);draw();},modal:()=>nodes(tree).find(n=>n.type==='Modal')};
}
mount.id=0;
const ok=body=>({response:{ok:true,status:200},body}),no=(status,message)=>({response:{ok:false,status},body:{message}});
(async()=>{
 for(const [c,t,want]of [['Flight booking','x',1],['Travel agency services','',1],['','Air Peace Airlines',1],['Airline','',1],['Plumbing','Lightning fast',0],['Cleaning','In-flightless',0],['Drivers','Airport pickup',0]])assert.equal(api.isFlightService(c,t),!!want,c+t);
 assert.equal(api.flightMoney(140000),'₦140,000');assert.equal(api.flightMoney(950,'USD'),'USD 950');
 api.setFlightHome('Abuja');const sorted=api.sortFlights([route('1','Lagos','Abuja',1),route('2','Abuja','Addis',1,{flight_type:'international'}),route('3','Abuja','Kano',1),route('4','Enugu','Lagos',1)]);assert.equal(sorted.map(x=>x.id).join(''),'3241','own city first, then local, then by name');
 api.setFlightHome('');assert.equal(api.sortFlights([route('1','Lagos','Abuja',1),route('3','Abuja','Kano',1)])[0].id,'3','no location still works');
 const draft={flight_type:'local',from_city:' Abuja ',to_city:'Port  Harcourt',price:'₦140,000',discount_price:'',is_active:true};
 assert.deepEqual({...api.flightPayload(draft)},{flight_type:'local',from_city:'Abuja',to_city:'Port Harcourt',price:140000,discount_price:null,is_active:true});
 for(const [change,why]of [[{from_city:''},/leaves from/],[{to_city:' '},/goes to/],[{to_city:'abuja'},/different/],[{price:'free'},/price/],[{price:'0'},/price/],[{discount_price:'140000'},/lower/],[{discount_price:'x'},/discount/],[{to_city:'Lagos 0803'},/numbers/]])assert.throws(()=>api.flightPayload({...draft,...change}),why);
 const may=api.monthDays(2026,4);assert.equal(may.length%7,0);assert.equal(may.indexOf(1),4,'1 May 2026 is a Friday');assert.equal(may.filter(Boolean).length,31);assert.equal(api.monthDays(2028,1).filter(Boolean).length,29);assert.equal(api.dayLabel('2026-12-05'),'5 December 2026');

 // Customer: prices first, then one short form.
 const list=[route('r1','Abuja','Lagos',140000,{discount_price:125000}),route('r2','Abuja','Addis Ababa',850000,{flight_type:'international'})];
 let sent='',closed=0;const open=()=>mount('FlightMenu.tsx','FlightMenu',{token:'t',listingID:'L',title:'Sky',onClose:()=>closed++,onSent:id=>{sent=id;}},{});
 replies=[ok({items:list})];let m=open();assert.ok(m.all('Spinner').length);await m.wait();assert.match(calls[0].url,/listings\/L\/flights$/);assert.equal(calls[0].options.headers,undefined,'reading prices needs no account details');
 assert.ok(m.button('Abuja to Lagos'));await m.press('International');assert.ok(!m.button('Abuja to Lagos'));await m.press('All');await m.press('Abuja to Lagos');
 await m.press('Send to the provider');assert.match(m.text(),/Choose the day/);assert.equal(calls.length,1);
 await m.press('Next month');const day=m.all('Button').filter(b=>/^\d+ \w+ \d{4}$/.test(b.props.accessibilityLabel||'')&&!b.props.disabled)[9];day.props.onPress();m.draw();
 await m.press('One passenger more');assert.match(m.text(),/₦250,000/,'total uses the discount');m.type('Note for the provider','Morning');
 replies=[Error('No connection.'),no(409,'This flight is no longer offered. Choose another one.'),ok({id:'q',conversation_id:'thread'})];
 await m.press('Send to the provider');assert.match(m.text(),/No connection/);await m.press('Send to the provider');assert.match(m.text(),/no longer offered/);await m.press('Send to the provider');assert.equal(sent,'thread');
 const bodies=calls.slice(1).map(x=>JSON.parse(x.options.body));assert.equal(new Set(bodies.map(b=>b.idempotency_key)).size,1,'a retry is the same request');assert.equal(bodies[0].flight_route_id,'r1');assert.equal(bodies[0].party_size,2);assert.equal(bodies[0].message,'Morning');assert.match(bodies[0].travel_date,/^\d{4}-\d{2}-\d{2}$/);assert.ok(!('price' in bodies[0]),'the customer never sends a price');assert.ok(!JSON.stringify(bodies).match(/passport/i));
 // Android back steps out of the form, then out of the menu.
 replies=[ok({items:list})];m=open();await m.wait();await m.press('Abuja to Lagos');m.modal().props.onRequestClose();m.draw();assert.equal(closed,0);assert.ok(m.button('Just write a message'));m.modal().props.onRequestClose();assert.equal(closed,1);
 replies=[TypeError("Cannot read property 'x' of undefined")];m=open();await m.wait();assert.match(m.text(),/No connection/);assert.doesNotMatch(m.text(),/undefined/,'no technical words');replies=[no(503,'')];m=open();await m.wait();replies=[ok({items:list})];await m.press('Tap to try again');assert.ok(m.button('Abuja to Lagos'));
 closed=0;replies=[ok({items:[]})];m=open();await m.wait();assert.equal(closed,1,'no prices yet: straight to the chat');
 closed=0;replies=[no(404,'')];m=open();await m.wait();assert.equal(closed,1,'an older server still lets people chat');

 // The card in the chat.
 const request={request_id:'q1',status:'pending',note:'Morning',flight:{...route('x','Abuja','Lagos',140000,{discount_price:125000}),travel_date:'2026-12-05',passengers:2}};
 let patched=[],answered=0,fail=null;const mods={'./nativeProviderApi':{providerRequest:async(t,p,o)=>{patched.push([p,JSON.parse(o.body).status]);if(fail)throw fail;}}};
 const card=(role,status='pending')=>mount('FlightRequestCard.tsx','FlightRequestCard',{token:'t',request:{...request,status},role,onAnswered:()=>answered++},mods);
 let k=card('customer');assert.ok(!k.button('Available'),'customers cannot answer');assert.match(k.text(),/Waiting for an answer/);assert.match(card('customer','accepted').text(),/not ATL Xpres/);
 k=card('provider');await k.press('Available');assert.equal(patched.length,0,'asks first');k.alerts[0][2][1].onPress();k.alerts[0][2][1].onPress();await k.wait();assert.deepEqual(patched,[['/providers/me/requests/q1','accepted']],'one answer only');assert.equal(answered,1);assert.ok(!k.button('Not available'));assert.ok(k.button('Customer has the ticket'));
 fail=Error('This request has changed.');k=card('provider');await k.press('Not available');k.alerts[0][2][1].onPress();await k.wait();assert.match(k.text(),/has changed/);assert.ok(k.button('Not available'),'a failed answer can be tried again');
 for(const status of ['rejected','completed','cancelled'])assert.equal(card('provider',status).all('Button').length,0);

 // Provider: add, change, hide, delete.
 let store=[],fault=null;const log=[];const provider=async(t,p,o={})=>{const method=o.method||'GET';log.push(method+' '+p.split('/flights')[1]);if(fault){const f=fault;fault=null;throw f;}if(method==='GET')return {items:[...store],limit:3};const b=o.body&&JSON.parse(o.body);if(method==='POST')store.push({id:'n'+store.length,currency_code:'NGN',...b});if(method==='PUT')store=store.map(x=>p.endsWith(x.id)?{...x,...b}:x);if(method==='DELETE')store=store.filter(x=>!p.endsWith(x.id));return {};};
 const e=mount('NativeProviderFlights.tsx','NativeProviderFlights',{token:'t',service:{id:'S',title:'Sky'},onClose(){}},{'./nativeProviderApi':{providerRequest:provider}});await e.wait();assert.match(e.text(),/not added a flight/);
 await e.press('+ Add a flight');await e.press('Add this flight');assert.match(e.text(),/leaves from/);assert.equal(log.length,1,'nothing is sent until it is complete');
 e.type('From','Abuja');e.type('To','Lagos');e.type('Price for one passenger (₦)','140,000');e.type('Discount price (₦), if you have one','125000');fault=Error('You already added this flight.');await e.press('Add this flight');assert.match(e.text(),/already added/);await e.press('Add this flight');assert.match(e.text(),/Saved/);assert.equal(store[0].price,140000);assert.equal(store[0].discount_price,125000);
 await e.press('Hide');assert.equal(store[0].is_active,false);assert.match(e.text(),/Hidden from customers/);await e.press('Show');assert.equal(store[0].is_active,true);
 await e.press('Change');e.type('Price for one passenger (₦)','150000');await e.press('Save changes');assert.equal(store[0].price,150000);
 await e.press('Delete');assert.equal(store.length,1,'asks first');e.alerts[0][2][1].onPress();await e.wait();assert.equal(store.length,0);
 store=[1,2,3].map(i=>route('z'+i,'A'+'b'.repeat(i),'Lagos',1));await e.press('+ Add a flight');e.draw();

 // Where it is connected.
 const read=f=>fs.readFileSync('components/'+f,'utf8'),chat=read('ProviderConversation.tsx');
 assert.match(chat,/flightStart=!!flightListing&&!props\.loading&&!props\.paused&&!props\.hasEarlier&&props\.messages\.length===0&&!props\.error/,'prices open once, only on a new chat');assert.match(chat,/item\.flight_request\?<FlightRequestCard/);
 assert.match(read('MarketplaceScreen.tsx'),/flight:flightsOpen&&isFlightService\(listing\.category,listing\.title\)/);assert.match(read('SponsoredViewer.tsx'),/flightService=\{flightsOpenNow\(\)&&isFlightService/);assert.match(read('ProviderPostGrid.tsx'),/isFlightService\(actions\.category, actions\.title\) && action\('My flights and prices'/);
 const fc={exports:{}};vm.runInNewContext(compile('flightContext.ts'),fc);assert.equal(fc.exports.flightContext([{id:'a'}],'customer',()=>{}),undefined,'ordinary chats are unchanged');assert.equal(fc.exports.flightContext([{flight_request:request,context:{listing_id:'L',title:'Sky'}},{id:'b'}],'customer',()=>{}).listingID,'L');
 console.log('Flight cards passed: prices, city order, form, retries, chat answers, provider editing and unchanged ordinary chats.');
})().catch(e=>{console.error(e);process.exitCode=1;});
