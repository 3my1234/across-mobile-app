/* global __dirname */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const read=name=>fs.readFileSync(path.join(__dirname,'../components',name),'utf8');
function run(code,globals){const ctx=vm.createContext(globals);vm.runInContext(ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,ctx);return ctx;}
async function main(){
 const pending=[];let messages=[],uploads=[],prepared=[],putFailures=[],cleaned=0;
 const helpers=run(read('chatImages.ts').replace(/^import [^\r\n]*\r?\n/gm,'').replace(/export /g,''),{API_URL:'https://example.test',Date,Map,Array,AbortController,setTimeout:(fn)=>setTimeout(fn,0),clearTimeout,
  prepareListingPhoto:async asset=>{prepared.push(asset.uri);return {uri:asset.uri+'-resized',mimeType:asset.mimeType==='image/png'?'image/png':'image/jpeg',fileName:'listing.jpg',fileSize:100,cleanup:()=>cleaned++};},
  fetch:async(url,options)=>{uploads.push({url,options});if(options&&putFailures.length){const f=putFailures.shift();if(f==='network')throw TypeError('Network request failed');return {ok:false,status:f};}return options?{ok:true}:{blob:async()=>({size:100})};},
  fetchJSONWithTimeout:async(url,options)=>{uploads.push({url,options});return {response:{ok:true},body:{upload_url:'https://storage.test/signed',key:'private/image'}};}});
 const uploaded=await helpers.uploadChatImage('buyer',{uri:'file://photo',mimeType:'image/png',fileName:'screenshot.png'});
 assert.equal(uploaded.key,'private/image');assert.equal(uploads[1].options.headers.Authorization,'Bearer buyer');assert.equal(uploads[2].options.headers.Authorization,undefined);assert.equal(uploads[2].options.headers['Content-Type'],'image/png');
 assert.equal(prepared[0],'file://photo','chat photos are resized before upload');assert.equal(uploads[0].url,'file://photo-resized');assert.equal(cleaned,1);
 // A 6 MB camera photo is resized, not rejected; a 41 MB file is refused.
 uploads=[];await helpers.uploadChatImage('buyer',{uri:'file://large',fileSize:6*1024*1024});await assert.rejects(helpers.uploadChatImage('buyer',{uri:'file://huge',fileSize:41*1024*1024}),/too big/);
 // A dropped connection and an expired link are retried; the photo still attaches.
 uploads=[];putFailures=['network',403];const retried=await helpers.uploadChatImage('buyer',{uri:'file://flaky',mimeType:'image/jpeg'});
 assert.equal(retried.key,'private/image');assert.equal(uploads.filter(u=>u.options?.method==='PUT').length,3);assert.equal(uploads.filter(u=>String(u.url).includes('presign')).length,2,'expired link replaced once');
 putFailures=['network','network','network'];await assert.rejects(helpers.uploadChatImage('buyer',{uri:'file://offline'}),/connection/);
 await assert.rejects(helpers.uploadChatImage('buyer',{uri:'file://bad',mimeType:'application/pdf'}),/JPG/);
 const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
 const photo=`https://storage.test/photo?X-Amz-Date=${stamp}&X-Amz-Expires=900&X-Amz-Signature=old`;
 const old={id:'photo',created_at:'2026-10-08T10:00:00Z',media_urls:[photo]};
 const merged=helpers.mergeChatMessages([old],[{...old,media_urls:[photo.replace('old','new')]}]);assert.equal(merged[0].media_urls[0],photo,'polling must not reload valid photos');
 const expired={...old,media_urls:[photo.replace(stamp,'20260101T000000Z')]};assert.equal(helpers.mergeChatMessages([expired],[old])[0].media_urls[0],photo,'expired private URLs must refresh');
 const mapping=read('utils.ts');const mapContext=run(mapping.slice(mapping.indexOf('export function mapProduct'),mapping.indexOf('\nexport ',mapping.indexOf('export function mapProduct')+1)).replace('export function','function'),{normalizeMediaUrls:urls=>urls,Number,productDetailsOf:()=>undefined});
 assert.equal(mapContext.mapProduct({id:'p',factory_details:{payment_mode:'contact'}}).payment_mode,'contact');assert.equal(mapContext.mapProduct({id:'p'}).payment_mode,'contact');
 const cart=run(read('catalogState.ts').replace(/^import [^\r\n]*\r?\n/gm,'').replace(/export /g,''),{Map,Set,Date});const product={id:'p',inventory_count:2,payment_mode:'flutterwave'};
 assert.equal(cart.reconcileCart([{product,quantity:1}],new Map([['p',{...product,payment_mode:'contact'}]]),new Set()).length,0);
 const g={service:false,invalidate:()=>{},etag:{current:""},providerChatHistory:{get:()=>null,put:()=>{}},cached:{current:null},product:{id:'watch'},headers:{Authorization:'Bearer buyer'},API_URL:'https://example.test',alive:{current:true},conversation:{current:''},sending:{current:false},setBusy:()=>{},setError:()=>{},merge:incoming=>{messages=helpers.mergeChatMessages(messages,incoming);},fetchJSONWithTimeout:(url,options)=>new Promise(resolve=>pending.push({url,options,resolve}))};
 const source=read('ProductSellerChat.tsx');const send=run(source.slice(source.indexOf(' async function send'),source.indexOf(' return <ProviderConversation')),g);
 const first=send.send('', ['private/image'],'client-id');assert.match(pending[0].url,/products\/watch\/conversations$/);assert.equal(JSON.parse(pending[0].options.body).media_keys[0],'private/image');
 pending.shift().resolve({response:{ok:true},body:{id:'thread',message_id:'first',body:'Photo',created_at:'2026-10-08T10:00:00Z',media_urls:[photo]}});await first;assert.equal(messages[0].id,'first');assert.equal(pending.length,0,'send acknowledgement must not wait for a history refresh');
 const next=send.send('Thanks',[],'next-id');assert.match(pending[0].url,/conversations\/thread\/messages$/);pending.shift().resolve({response:{ok:true},body:{id:'reply',body:'Thanks',created_at:'2026-10-08T10:01:00Z'}});await next;assert.equal(messages.length,2);
 const late=send.send('Old account');g.alive.current=false;pending.shift().resolve({response:{ok:true},body:{id:'private-old',created_at:'2026-10-08T10:02:00Z'}});await late;assert.equal(messages.length,2,'unmounted account must ignore private response');
 g.alive.current=true;g.service=true;g.product={id:'service-watch'};g.conversation.current='';
 const serviceSend=send.send('Is this service available?',[],'service-client');assert.match(pending[0].url,/listings\/service-watch\/conversations$/);pending.shift().resolve({response:{ok:true},body:{id:'service-thread',message_id:'service-message',created_at:'2026-10-08T10:03:00Z'}});await serviceSend;assert.equal(g.conversation.current,'service-thread','service ads reuse listing conversation endpoint');
 // The shared service/product composer retains its message reference and
 // attachments after a lost response, so retrying cannot duplicate the send.
 let attempt=0,reference=0,cleared=false;const references=[];
 let sendError='';const composerGlobals={setSendingMessage:()=>{},setSendError:value=>{sendError=value;},reply:null,setReply:()=>{},pin:undefined,locationDraft:undefined,chatDraftNeedsRefresh:()=>false,locating:false,setLocationDraft:()=>{},draft:'',photos:[{key:'private/image'}],uploading:false,props:{busy:false,paused:false,onSend:async(text,keys,id)=>{references.push(id);if(++attempt===1)throw new Error('timeout');assert.equal(text,'');assert.equal(keys[0],'private/image');}},sending:{current:false},messageReference:{current:{fingerprint:'',id:''}},Crypto:{randomUUID:()=>`message-${++reference}`},mounted:{current:true},setDraft:()=>{cleared=true;},setPhotos:()=>{},nearBottom:{current:false},Error};
 const composer=read('ProviderConversation.tsx');const c=run(composer.slice(composer.indexOf('  const send = async'),composer.indexOf('  return <KeyboardFrame')),composerGlobals);vm.runInContext('globalThis.sendMessage=send',c);
 await c.sendMessage();assert.match(sendError,/timeout/);assert.equal(cleared,false);await c.sendMessage();assert.equal(references[0],references[1]);assert.equal(cleared,true);
 console.log('Product chat/options passed: image uploads, private URL reuse/expiry, mode mapping, cart exclusion, new/existing photo sends, acknowledgement, account isolation and idempotent retries.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
