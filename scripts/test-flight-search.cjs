// Flights: compare every provider's offer for a route, then ask for one.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const compile=f=>ts.transpileModule(fs.readFileSync('components/'+f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
const settle=async()=>{for(let i=0;i<12;i++)await new Promise(r=>setImmediate(r));};
let calls=[],replies=[];
const core={exports:{},Date,Math,Number,Array,JSON,Error,String,URLSearchParams,require:n=>n==='./config'?{API_URL:'https://x.test'}:{fetchJSONWithTimeout:async url=>{calls.push(url);const r=replies.shift();if(r instanceof Error)throw r;return r;}}};
vm.runInNewContext(compile('flightCards.ts'),core);const api=core.exports;
const offer=(id,price,extra={})=>({id,flight_type:'local',from_city:'Abuja',to_city:'Lagos',price,currency_code:'NGN',listing_id:'L'+id,listing_title:'Sky '+id,provider_identity:{name:'Sky '+id},...extra});
(async()=>{
 api.setFlightHome('  Abuja ');assert.equal(api.flightHome(),'Abuja');
 replies=[{response:{ok:true},body:{items:[offer('1',120000),{id:'bad'},offer('2',140000)]}}];let found=await api.searchFlights(' Abuja ','Lagos','local');assert.equal(found.length,2,'broken rows are dropped');
 const q=new URL(calls[0]).searchParams;assert.equal(q.get('from'),'Abuja');assert.equal(q.get('to'),'Lagos');assert.equal(q.get('type'),'local');
 replies=[{response:{ok:true},body:{items:[]}}];await api.searchFlights('','','');assert.equal(new URL(calls[1]).search,'','empty fields are not sent');
 replies=[{response:{ok:false,status:404},body:{}}];assert.deepEqual([...await api.searchFlights('a')],[],'an older server: no flights, no error');
 replies=[TypeError("Cannot read property 'x' of undefined")];await assert.rejects(api.searchFlights('a'),/No connection/);
 // The screen.
 let hooks=[],index=0,pending=[],dirty=false,tree,sent='',closed=0;const same=(a,b)=>a&&b&&a.length===b.length&&a.every((x,i)=>Object.is(x,b[i]));
 const R={createElement:(type,p,...k)=>({type,props:p||{},children:k.flat(9)}),useState:v=>{const i=index++;if(!(i in hooks))hooks[i]=typeof v==='function'?v():v;return[hooks[i],n=>{const x=typeof n==='function'?n(hooks[i]):n;if(!Object.is(x,hooks[i])){hooks[i]=x;dirty=true;}}];},useRef:v=>{const i=index++;return hooks[i]||(hooks[i]={current:v});},useCallback:(f,d)=>{const i=index++;if(!hooks[i]||!same(hooks[i].d,d))hooks[i]={f,d};return hooks[i].f;},useEffect:(fn,d)=>{const i=index++;if(!hooks[i]||!same(hooks[i].d,d)){const old=hooks[i],h=hooks[i]={d};pending.push(()=>{old?.clean?.();h.clean=fn();});}}};
 let searches=[];const flights={...api,searchFlights:async(f,t,ty)=>{searches.push([f,t,ty]);return [offer('1',120000),offer('2',140000,{discount_price:110000})];}};
 const ctx={exports:{},require:n=>n==='react'?{__esModule:true,default:R,...R}:n==='react-native'?{ActivityIndicator:'Spinner',BackHandler:{addEventListener:()=>({remove(){}})},Pressable:'Button',ScrollView:'Scroll',View:'View'}:n==='./ThemeProvider'?{ThemedText:'Text',ThemedTextInput:'Input'}:n==='./AccountDesign'?{useAccountDesign:()=>({})}:n==='./flightCards'?flights:n==='./FlightMenu'?{FlightMenu:'Menu',FlightPlaces:'Places',FlightPrice:'Price'}:{ProviderIdentity:'Identity',Ionicons:'Icon'}};
 vm.runInNewContext(compile('FlightSearch.tsx'),ctx);
 const nodes=n=>!n||typeof n!=='object'?[]:[n,...(n.children||[]).flatMap(nodes)],text=n=>typeof n==='string'?n:(n?.children||[]).map(text).join('');
 const props={token:'t',onClose:()=>closed++,onSent:id=>{sent=id;}};
 const draw=()=>{let n=0;do{dirty=false;index=0;pending=[];tree=ctx.exports.FlightSearch(props);pending.forEach(f=>f());}while(dirty&&++n<20);};draw();await settle();draw();
 assert.deepEqual(searches[0],['Abuja','',''],'opens with everything from the person\'s city');assert.equal(nodes(tree).filter(n=>n.type==='Places').length,2);
 const button=l=>nodes(tree).find(n=>n.type==='Button'&&(n.props.accessibilityLabel===l||text(n).includes(l)));
 nodes(tree).find(n=>n.type==='Input'&&n.props.accessibilityLabel==='To').props.onChangeText('Lagos');draw();button('Swap from and to').props.onPress();await settle();draw();assert.deepEqual(searches.at(-1),['Lagos','Abuja',''],'swap searches the return trip');
 button('International').props.onPress();await settle();draw();assert.equal(searches.at(-1)[2],'international','a choice applies at once');
 button('Abuja to Lagos with Sky 2').props.onPress();draw();const menu=nodes(tree).find(n=>n.type==='Menu');assert.equal(menu.props.listingID,'L2');assert.equal(menu.props.initialRouteID,'2','straight to the form for that flight');
 menu.props.onSent('thread');draw();assert.equal(sent,'thread');assert.ok(!nodes(tree).some(n=>n.type==='Menu'));
 props.token=null;draw();button('Abuja to Lagos with Sky 1').props.onPress();draw();assert.ok(!nodes(tree).some(n=>n.type==='Menu'));assert.match(text(tree),/Sign in/);
 button('Back to services').props.onPress();assert.equal(closed,1);
 const market=fs.readFileSync('components/MarketplaceScreen.tsx','utf8');assert.match(market,/accessibilityLabel=\{flightsOpen\?"Find and compare flights":"Flights, coming soon"\}/);assert.match(market,/if\(!flightsOpen\)\{Alert\.alert\("Flights are coming soon",FLIGHTS_COMING_SOON\);return;\}/,'closed flights say coming soon');assert.match(market,/\{!flightsOpen&&<Text[^>]*>Coming soon<\/Text>\}/,'a Coming soon label on the button');assert.match(market,/if\(showFlights&&flightsOpen\)return <FlightSearch/);assert.match(market,/<FlightSearch token=\{token\}/);assert.match(market,/setJobConversation\(id\)/,'after asking, the chat opens');
 assert.match(fs.readFileSync('components/FlightMenu.tsx','utf8'),/routes\.find\(item => item\.id === initialRouteID\)/);
 console.log('Flight search passed: city first, swap, instant filters, straight to the form, sign-in and chat opening.');
})().catch(e=>{console.error(e);process.exitCode=1;});
