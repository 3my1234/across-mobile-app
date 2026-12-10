const fs=require('fs'),vm=require('vm'),ts=require('typescript'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {gcm}=require('@noble/ciphers/aes');
const memory=new Map(),keys=new Map(),code=ts.transpileModule(fs.readFileSync('components/privateChatStore.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
let reads=[];
const asyncStorage={getItem:async k=>{reads.push(k);return memory.get(k)||null;},setItem:async(k,v)=>memory.set(k,v),removeItem:async k=>memory.delete(k)};
const secure={getItemAsync:async k=>keys.get(k)||null,setItemAsync:async(k,v)=>keys.set(k,v),deleteItemAsync:async k=>keys.delete(k),WHEN_UNLOCKED_THIS_DEVICE_ONLY:'device'};
function load(){const context={exports:{},require:name=>name==='@react-native-async-storage/async-storage'?{default:asyncStorage}:name==='expo-secure-store'?secure:name==='expo-crypto'?{CryptoDigestAlgorithm:{SHA256:'sha256'},digestStringAsync:async(_,value)=>crypto.createHash('sha256').update(value).digest('hex'),getRandomBytes:n=>new Uint8Array(crypto.randomBytes(n))}:require(name),Uint8Array,Map,Set,Date,Promise,JSON,Object};vm.runInNewContext(code,context);return context.exports;}
const wait=(ms=30)=>new Promise(resolve=>setTimeout(resolve,ms));
const sha=v=>crypto.createHash('sha256').update(v).digest('hex');
(async()=>{
 let {privateChatStore:store,CHAT_STORE_LIMITS:limits}=load();
 store.put('account-A','inbox',[{id:'one',body:'PRIVATE MESSAGE'}]);await wait();
 assert.equal(memory.size,2,'one chat record and one encrypted list');assert.ok(![...memory.values()].some(v=>v.includes('PRIVATE MESSAGE')));assert.ok(![...memory.keys()].some(k=>k.includes('inbox')),'chat names are not visible in storage keys');assert.equal(keys.size,1);
 const record=[...memory.entries()].find(([k])=>!k.endsWith('.index'));const tampered=JSON.parse(record[1]);tampered.data=(tampered.data[0]==='0'?'1':'0')+tampered.data.slice(1);memory.set(record[0],JSON.stringify(tampered));
 assert.equal(await load().privateChatStore.get('account-A','inbox'),null,'tampering fails closed');memory.set(record[0],record[1]);
 store=load().privateChatStore;assert.equal((await store.get('account-A','inbox'))[0].body,'PRIVATE MESSAGE','survives process restart');
 assert.equal(await store.get('account-B','inbox'),null,'another account cannot read history');
 // Swapping one chat's record into another chat's place must not show the wrong chat.
 store.put('account-A','chat-2',{messages:[{body:'second'}]});await wait();
 const prefix='atl.chat.'+sha('account-A'),slotOf=name=>prefix+'.'+sha(prefix+':'+name).slice(0,32);
 const original=memory.get(slotOf('chat-2'));memory.set(slotOf('chat-2'),memory.get(slotOf('inbox')));assert.equal(await load().privateChatStore.get('account-A','chat-2'),null,'swapped record rejected');memory.set(slotOf('chat-2'),original);
 // Many chats stay saved now (it used to be 11), oldest drop first.
 store=load().privateChatStore;for(let i=0;i<limits.entries+5;i++){store.put('account-A','room-'+i,{messages:[{body:'m'+i}]});await wait(2);}await wait(80);
 assert.equal(await store.get('account-A','room-0'),null,'oldest dropped');assert.equal((await store.get('account-A','room-'+(limits.entries+4))).messages[0].body,'m'+(limits.entries+4));assert.equal((await store.get('account-A','room-10')).messages[0].body,'m10','keeps far more than 11');
 assert.ok([...memory.keys()].filter(k=>k.startsWith(prefix+'.')&&!k.endsWith('.index')).length<=limits.entries,'record count capped');
 // Opening one chat reads one record, not every chat.
 reads=[];await store.get('account-A','room-20');assert.deepEqual(reads,[slotOf('room-20')]);
 // Oversized chats are not saved (and an older copy is removed).
 store.put('account-A','room-20',{messages:[{body:'x'.repeat(limits.entryChars)}]});await wait();assert.equal(await store.get('account-A','room-20'),null);
 // Old single-block format moves over once and is deleted.
 const legacyActor='account-old',legacyID='atl.chat.'+sha(legacyActor),key=crypto.randomBytes(32),nonce=crypto.randomBytes(12);keys.set(legacyID,key.toString('hex'));
 memory.set(legacyID,JSON.stringify({nonce:nonce.toString('hex'),data:Buffer.from(gcm(new Uint8Array(key),new Uint8Array(nonce)).encrypt(Buffer.from(JSON.stringify({inbox:{saved:Date.now(),value:['old inbox']},'chat-9':{saved:Date.now(),value:{messages:[{body:'old chat'}]}}})))).toString('hex')}));
 store=load().privateChatStore;assert.deepEqual(JSON.parse(JSON.stringify(await store.get(legacyActor,'inbox'))),['old inbox']);assert.equal((await store.get(legacyActor,'chat-9')).messages[0].body,'old chat');assert.equal(memory.has(legacyID),false,'old block removed');
 // Logout wipes everything and blocks late writes.
 await store.clear('account-A');store.put('account-A','inbox',[{body:'late private response'}]);await wait();assert.equal(await store.get('account-A','inbox'),null);
 assert.ok(![...memory.keys()].some(k=>k.startsWith(prefix)),'all records of the account removed');assert.equal(keys.has(prefix),false);
 await store.clear('account-B',false);store.put('account-B','inbox',[{body:'new snapshot'}]);await wait();assert.equal((await store.get('account-B','inbox'))[0].body,'new snapshot');
 console.log('Encrypted chat records passed: per-chat records, 60 kept, one read per open, swap/tamper rejected, old block moved, restart, account isolation, logout and late writes.');
})().catch(error=>{console.error(error);process.exitCode=1;});
