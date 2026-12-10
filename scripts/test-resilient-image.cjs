const fs=require('fs'),vm=require('vm'),ts=require('typescript'),assert=require('node:assert/strict');
let hooks=[],index=0,effects=[],timers=new Map(),nextTimer=0,changed=false,appState;
const same=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
const react={createElement:(type,props)=>({type,props}),useRef:initial=>{const i=index++;return hooks[i]||(hooks[i]={current:initial});},useState:initial=>{const i=index++;if(!(i in hooks))hooks[i]=initial;return [hooks[i],value=>{hooks[i]=typeof value==='function'?value(hooks[i]):value;changed=true;}];},useMemo:(fn,deps)=>{const i=index++;if(!hooks[i]||!same(hooks[i].deps,deps))hooks[i]={value:fn(),deps};return hooks[i].value;},useEffect:(fn,deps)=>{const i=index++;if(!hooks[i]||!same(hooks[i].deps,deps)){const previous=hooks[i];hooks[i]={deps};effects.push(()=>{previous?.cleanup?.();hooks[i].cleanup=fn();});}}};
const utils={exports:{},require:()=>({API_URL:'https://api.test'})};vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/utils.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{...utils,URL});
const policy={exports:{},URL,Set,require:()=>({API_URL:'https://api.test'})};vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/publicImageCache.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,policy);
const context={exports:{},require:name=>name==='react'?react:name==='expo-image'?{Image:'Image'}:name==='react-native'?{Image:'Image',AppState:{addEventListener:(_name,fn)=>{appState=fn;return {remove(){appState=null;}};}}}:name==='./config'?{API_URL:'https://api.test',FALLBACK_IMAGES:['https://fallback.test/photo.png']}:name==='./publicImageCache'?policy.exports:utils.exports,setTimeout:(fn,delay)=>{const id=++nextTimer;timers.set(id,{fn,delay});return id;},clearTimeout:id=>timers.delete(id)};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/ResilientImage.tsx','utf8'),{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,context);
const original='https://api.test/api/v1/public/images/view/photo.jpg';let props={uri:original};
function render(){let node;for(let count=0;count<6;count++){index=0;effects=[];changed=false;node=context.exports.ResilientImage(props);effects.forEach(fn=>fn());if(!changed)return node;}throw Error('render loop');}
function retryTimer(){const entry=[...timers].find(([,t])=>t.delay<20000);assert.ok(entry,'bounded retry scheduled');timers.delete(entry[0]);entry[1].fn();return render();}
let image=render();assert.equal(image.props.transition,0,'cached photos display without replaying a loading fade');const old=image;assert.equal(image.props.cachePolicy,'memory-disk');assert.equal(image.props.source.cacheKey,original);assert.equal(image.props.key,undefined,'do not remount native image on retries');image.props.onError({});image=retryTimer();assert.ok(image.props.source.uri.startsWith(original),'retry original before fallback');image.props.onError({});image=retryTimer();assert.ok(image.props.source.uri.startsWith(original));image.props.onError({});image=retryTimer();assert.ok(image.props.source.uri.includes('fallback'));image.props.onLoad({});const recovery=[...timers].find(([,timer])=>timer.delay===30000);assert.ok(recovery,'recover fallback without leaving the page');timers.delete(recovery[0]);recovery[1].fn();image=render();assert.equal(image.props.source.cacheKey,original,'retry uses stable disk cache identity');appState('active');image=render();assert.ok(image.props.source.uri.startsWith(original),'resume recovers original even if fallback loaded');old.props.onError({});assert.ok(![...timers.values()].some(t=>t.delay<20000),'late original callback ignored');image.props.onLoad({});const loadedKey=image.props.source.cacheKey;image=render();assert.equal(image.props.source.cacheKey,loadedKey,'loaded photo survives parent refresh');
props={...props,uris:[original]};image=render();const before=image.props.key;props={...props,uris:[original]};image=render();assert.equal(image.props.key,before,'equal URI arrays do not restart downloads');
props={uri:'https://bucket.s3.eu-west-1.amazonaws.com/catalog/photo.jpg?X-Amz-Signature=old'};image=render();image.props.onLoad({source:{url:image.props.source.uri,width:100,height:100}});const canonical=image.props.source;
props={uri:'https://bucket.s3.eu-west-1.amazonaws.com/catalog/photo.jpg?X-Amz-Signature=new'};image=render();assert.equal(image.props.source,canonical,'rotating a signed URL must not restart the loaded image');
assert.equal(utils.exports.normalizeMediaUrl(utils.exports.normalizeMediaUrl('user-uploads/a.avif')),utils.exports.normalizeMediaUrl('user-uploads/a.avif'),'portable cache URL is idempotent');
props={uri:'https://api.test/private-chat/photo?token=short-lived'};image=render();assert.equal(image.props.cachePolicy,'memory','private/signed image routes do not enter the public disk cache');
props={uri:original+'-updated'};image=render();assert.equal(image.props.source.cacheKey,original+'-updated','provider image replacement selects a new cache entry');
const cdn='https://media.atlxpres.com/user-uploads/providers/p/listing/image.webp';
props={uri:cdn+'?v=1'};image=render();assert.equal(image.props.cachePolicy,'memory-disk','live catalogue CDN images must survive process restart');
const cdnKey=image.props.source.cacheKey;
props={uri:cdn+'?v=2'};image=render();assert.notEqual(image.props.source.cacheKey,cdnKey,'a replacement version must not display the previous photo');
props={uri:cdn,cachePolicy:'none'};image=render();assert.equal(image.props.cachePolicy,'none','public callers can opt out');
for(const uri of [cdn+'?token=private',cdn+'?X-Amz-Signature=secret','https://media.atlxpres.com/private/photo.jpg','https://media.atlxpres.com/user-uploads/providers/p/verification/image.jpg','https://media.atlxpres.com.evil.test/image.jpg','https://other.test/public.jpg','https://api.test/private-chat/photo?token=secret','file:///private/image.jpg']){
 props={uri,cachePolicy:'memory-disk'};image=render();assert.equal(image.props.cachePolicy,'memory','unknown/signed/private media cannot opt into the shared disk cache');
}
const privateURL='https://bucket.s3.eu-west-1.amazonaws.com/private/photo.jpg?X-Amz-Signature=secret';
assert.equal(utils.exports.normalizeMediaUrl(privateURL),privateURL,'private S3 links retain their authorization and never become public URLs');

// Execute the real JSX maps and compare rendered child identity across a URL
// refresh and a different listing. No literal key-expression assertion.
function checkPhotoSlots(file,startMarker,multiline){
 const source=fs.readFileSync(file,'utf8'),start=source.indexOf(startMarker);assert.ok(start>=0);
 const end=multiline?source.indexOf('))}',start)+3:source.indexOf('\n',start);
 const expression=source.slice(start,end).trim().slice(1,-1);
 const scope={exports:{},React:{createElement:(type,props,...children)=>({type,props,children})},ResilientImage:'Image',Pressable:'Button',ProductPhoto:'Photo',styles:{},windowWidth:400,viewportWidth:400,showAllPhotos:true,listingIndex:0};
 const code=ts.transpileModule('exports.render=()=>('+expression+');',{compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 vm.runInNewContext(code,scope);
 const draw=(id,url)=>{scope.item=scope.selected=scope.product={id,media_urls:[url]};scope.images=[url];return scope.exports.render()[0].props.key;};
 const old=draw('same-listing','https://images.test/old.jpg');assert.equal(draw('same-listing','https://images.test/new.jpg'),old,'URL update retains native image slot');assert.notEqual(draw('other-listing','https://images.test/new.jpg'),old,'different listing cannot inherit image slot');
}
// Service tiles show one cover photo, keyed by the list row (the listing id), never by its URL.
{const tile=fs.readFileSync('components/MarketplaceScreen.tsx','utf8').match(/<ResilientImage uri=\{item\.media_urls\?\.\[0\][^>]*>/);assert.ok(tile,'service tile cover photo');assert.ok(!/key=/.test(tile[0]),'cover photo slot is not keyed by URL');}
checkPhotoSlots('components/Screens.tsx','{(showAllPhotos ? images : images.slice',false);
hooks.forEach(h=>h?.cleanup?.());assert.equal(timers.size,0,'unmount clears all timers');
console.log('Image recovery passed: original retries, fallback, foreground recovery, stale callbacks, stable candidate arrays and cleanup.');
