const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const compile=code=>ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText;
let sent=null,reply={status:200,body:{answer:'Tap Go online.',steps:['Open My business','Tap Go online'],actions:[{label:'Go online',target:'business_driver'},{label:'Bad',target:'admin'}]}};
const m={exports:{},require:name=>name==='./config'?{API_URL:'https://api.test'}:name==='./utils'?{fetchJSONWithTimeout:async(url,init)=>{sent={url,init};return {response:{ok:reply.status<300,status:reply.status},body:reply.body};}}:{__esModule:true,default:{getItem:async()=>'pidgin',setItem:async()=>{}}}};
vm.runInNewContext(compile(fs.readFileSync('components/askClient.ts','utf8')),m);
const {askDestination,askATL,askSuggestions,savedAskLanguage}=m.exports;
// Every page the server may offer opens somewhere real in the app.
const server=fs.readFileSync('../flights-launch/internal/controllers/assistant.go','utf8');
const targets=[...server.match(/var assistantTargets = \[\]string\{([\s\S]*?)\n\}/)[1].matchAll(/"([a-z_]+)"/g)].map(x=>x[1]);
assert.ok(targets.length>=20);for(const t of targets)assert.ok(askDestination(t),'app knows page '+t);
assert.equal(askDestination('admin'),null);
assert.equal(JSON.stringify(askDestination('drivers')),JSON.stringify({kind:'tab',tab:'services',panel:'drivers'}));
assert.equal(JSON.stringify(askDestination('business_documents')),JSON.stringify({kind:'business',view:'verification'}));
assert.equal(askDestination('town_hall').chats,'town-hall');
(async()=>{
 assert.equal(await savedAskLanguage(),'pidgin');
 const history=Array.from({length:9},(_,i)=>({question:'q'+i,reply:{answer:'a',steps:['s'],actions:[]}}));
 const r=await askATL('tok','How I go online?','pidgin','driver','overview',history);
 const body=JSON.parse(sent.init.body);assert.equal(sent.url,'https://api.test/api/v1/assistant/ask');assert.equal(sent.init.headers.Authorization,'Bearer tok');
 assert.equal(body.history.length,6,'only the last 6 turns are sent');assert.equal(body.history[0].question,'q3');assert.equal(body.language,'pidgin');assert.equal(body.role,'driver');
 assert.equal(r.actions.length,1,'unknown pages are dropped');
 reply={status:429,body:{}};await assert.rejects(askATL('tok','x','pidgin','customer','home',[]),/Wait small/);
 for(const role of ['customer','provider','driver'])for(const lang of ['english','pidgin'])assert.equal(askSuggestions(role,lang).length,4);
 const app=fs.readFileSync('App.tsx','utf8');assert.match(app,/askGoLatest\.current=\(target:string\)=>/);assert.match(app,/<AskButton [^>]*onPress=\{\(\)=>setAsk\(\{role:'customer'/);const askFile=fs.readFileSync('components/AskATL.tsx','utf8');assert.match(askFile,/>ATL<\/Text>/,'the Ask button shows the ATL badge');assert.match(askFile,/!narrow && <Text[^>]*>Ask ATL</,'wider phones read Ask ATL');
 console.log('Ask ATL passed: every server page opens a real screen, last 6 turns only, language remembered, rate-limit message, suggestions for each role.');
})();
