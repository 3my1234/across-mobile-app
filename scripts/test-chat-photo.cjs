// Chat photos: the sender sees their own copy at once; received photos retry by themselves.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
const key='user-uploads/private-chat/me/abc-photo.jpg';
const images={exports:{},Map,Date,Error,Promise,AbortController,setTimeout,clearTimeout,fetch:async(_u,o)=>o?{ok:true}:{blob:async()=>({size:9})},require:n=>n==='./config'?{API_URL:'https://x.test'}:n==='./utils'?{fetchJSONWithTimeout:async()=>({response:{ok:true},body:{upload_url:'https://s.test/up',key}})}:{prepareListingPhoto:async a=>({uri:a.uri,mimeType:'image/jpeg',cleanup(){}})}};
vm.runInNewContext(compile(fs.readFileSync('components/chatImages.ts','utf8')),images);
(async()=>{
 const signed=`https://bucket.s3.test/${key}?X-Amz-Signature=1`;
 assert.equal(images.exports.sentChatPhoto(signed),'','a received photo has no local copy');
 await images.exports.uploadChatImage('t',{uri:'file:///mine.jpg',mimeType:'image/jpeg'});
 assert.equal(images.exports.sentChatPhoto(signed),'file:///mine.jpg');
 assert.equal(images.exports.sentChatPhoto(`https://bucket.s3.test/other-${key}`),'','only the exact photo matches');
 let hooks=[],index=0,pending=[],timers=[],tree,opened='';
 const same=(a,b)=>a&&b&&a.every((x,i)=>Object.is(x,b[i]));
 const react={__esModule:true,default:{createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(9)})},useState:v=>{const i=index++;if(!(i in hooks))hooks[i]=v;return[hooks[i],n=>{hooks[i]=typeof n==='function'?n(hooks[i]):n;}];},useEffect:(fn,deps)=>{const i=index++;if(!hooks[i]||!same(hooks[i].deps,deps)){hooks[i]?.clean?.();const h=hooks[i]={deps};pending.push(()=>{h.clean=fn();});}}};
 const ctx={exports:{},setTimeout:fn=>{timers.push(fn);return fn;},clearTimeout:fn=>{timers=timers.filter(t=>t!==fn);},require:n=>n==='react'?react:n==='react-native'?{ActivityIndicator:'Spinner',Pressable:'Button',View:'View'}:n==='expo-image'?{Image:'Image'}:n==='./ThemeProvider'?{ThemedText:'Text'}:images.exports};
 vm.runInNewContext(compile(fs.readFileSync('components/ChatPhoto.tsx','utf8')),ctx);
 const nodes=n=>!n||typeof n!=='object'?[]:[n,...(n.children||[]).flatMap(nodes)],find=t=>nodes(tree).find(n=>n.type===t);
 const draw=uri=>{for(let i=0;i<4;i++){index=0;pending=[];tree=ctx.exports.ChatPhoto({uri,width:1,height:1,onOpen:u=>opened=u});pending.forEach(f=>f());}};
 const fresh=uri=>{hooks=[];timers=[];draw(uri);};
 fresh(signed);assert.equal(find('Image').props.source.uri,'file:///mine.jpg','the sender sees the photo without a download');tree.props.onPress();assert.equal(opened,'file:///mine.jpg');
 find('Image').props.onError();draw(signed);assert.equal(find('Image').props.source.uri,signed,'a lost local copy falls back to the stored photo');
 const other='https://bucket.s3.test/user-uploads/private-chat/you/z.jpg?s=1';
 fresh(other);assert.ok(find('Spinner'),'shows that it is loading');find('Image').props.onLoad();draw(other);assert.ok(!find('Spinner'));
 fresh(other);for(let i=0;i<3;i++){find('Image').props.onError();draw(other);assert.equal(timers.length,1,'retries by itself');timers.shift()();draw(other);}
 find('Image').props.onError();draw(other);assert.equal(timers.length,0,'retries are bounded');assert.ok(!find('Image'));assert.match(String(find('Text').children[0]),/Tap to try again/);
 opened='';tree.props.onPress();draw(other);assert.equal(opened,'');assert.ok(find('Image'),'a tap loads it again');
 assert.equal(ctx.exports.chatPhotoCacheKey(signed),`https://bucket.s3.test/${key}`,'a new signature reuses the photo saved on the phone');assert.equal(find('Image').props.cachePolicy,'memory-disk');
 const screen=fs.readFileSync('components/CommunityScreen.tsx','utf8'),talk=fs.readFileSync('components/ProviderConversation.tsx','utf8');
 assert.match(screen,/RefreshControl refreshing=\{pulling\}/,'the chat list spins only when pulled, not on every quiet refresh');
 assert.match(screen,/privateChatStore\.get\(token, id\)[\s\S]{0,120}history\.put/,'top chats are read into memory ahead of a tap');
 assert.match(talk,/props\.loading \? <QuietSpinner/,'an opening chat waits before showing a spinner');
 assert.match(screen,/export async function warmSavedChats/,'saved chats can be unlocked when the app opens');
 assert.match(fs.readFileSync('App.tsx','utf8'),/warmSavedChats\(token\)/,'the app unlocks saved chats shortly after it opens');
 for(const file of ['ProviderConversation','TownHallMessage'])assert.match(fs.readFileSync(`components/${file}.tsx`,'utf8'),/<ChatPhoto key=/);
 console.log('Chat photo passed: sender copy, fallback, loading sign, bounded retries and tap to load again.');
})().catch(e=>{console.error(e);process.exitCode=1;});
