const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
// Recommendations remember what each account opened/contacted, across app restarts.
const store=new Map(),requests=[];let uuid=0;
const asyncStorage={getItem:async key=>store.get(key)??null,setItem:async(key,value)=>{store.set(key,value);}};
function load(){
 const scope={exports:{},URLSearchParams,Map,Set,Date,JSON,setTimeout,clearTimeout,atob:s=>Buffer.from(s,'base64').toString('latin1'),require:name=>name==='expo-crypto'?{randomUUID:()=>String(++uuid)}:name==='./config'?{API_URL:'https://api.test'}:name==='@react-native-async-storage/async-storage'?{__esModule:true,default:asyncStorage}:{mapProduct:p=>p,fetchJSONWithTimeout:async url=>{requests.push(url);return{response:{ok:true},body:{similar:[],recommended:[],promoted:[]}};}}};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/discoveryClient.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,scope);
 return scope.exports;
}
const token=(sub,n)=>Buffer.from(JSON.stringify({sub,exp:n})).toString('base64url')+'.signature'+n;
const settle=()=>new Promise(resolve=>setTimeout(resolve,0));
(async()=>{
 let api=load();
 const first=token('account-1',1);
 api.rememberDiscoveryTopics(first,['Phones & tablets']);api.rememberDiscoveryTopics(first,['Fashion']);await settle();
 const [key,value]=[...store.entries()][0];
 assert.ok(!key.includes(first)&&!key.includes('account-1'),'storage key never contains the token or raw id');
 assert.deepEqual(JSON.parse(value),['Fashion','Phones & tablets'],'newest interest first');
 // App restart with a refreshed token for the same account: interests return.
 api=load();const refreshed=token('account-1',2);api.discoverySession(refreshed);await settle();
 await api.discoveryFeed({owner:refreshed,country:'NG'},true);
 assert.match(decodeURIComponent(requests.at(-1)).replace(/\+/g,' '),/interests=Fashion Phones & tablets/,'saved interests sent after restart');
 // A different account does not inherit them.
 const other=token('account-2',3);api.discoverySession(other);await settle();
 await api.discoveryFeed({owner:other,country:'NG'},true);
 assert.match(requests.at(-1),/interests=(&|$)/,'accounts are isolated');
 // Never more than 8.
 for(let i=0;i<12;i++)api.rememberDiscoveryTopics(other,['topic-'+i]);await settle();
 assert.equal(JSON.parse([...store.values()].at(-1)).length,8);
 console.log('Discovery interests passed: per-account persistence across restarts and token refresh, token-free keys, isolation and an 8-topic cap.');
})().catch(error=>{console.error(error);process.exitCode=1;});
