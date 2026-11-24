// Videos go to Cloudflare Stream in small pieces read from storage, never whole from memory.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const MB=1024*1024,link='https://upload.videodelivery.net/tus/abc';
function phone(size,{plan=[],head=[],onPatch}={}) {
 const video=Buffer.alloc(size);for(let i=0;i<size;i+=4099)video[i]=(i*31+7)&255;
 const files=new Map([['file:///cache/prepared.mp4',video]]),state={received:Buffer.alloc(0),biggestRead:0,patches:[],heads:0,waits:[],cancelled:0,opened:0,closed:0,copies:0};
 class File{constructor(...parts){this.uri=parts.join('/').replace('cache://','file:///cache');}get exists(){return files.has(this.uri);}create(){files.set(this.uri,Buffer.alloc(0));}delete(){files.delete(this.uri);}
  open(){const self=this;state.opened++;return {offset:0,readBytes(n){state.biggestRead=Math.max(state.biggestRead,n);return new Uint8Array(files.get(self.uri).subarray(this.offset,this.offset+n));},writeBytes(b){files.set(self.uri,Buffer.concat([files.get(self.uri),Buffer.from(b)]));},close(){state.closed++;}};}}
 const legacy={FileSystemUploadType:{BINARY_CONTENT:0},copyAsync:async({from,to})=>{state.copies++;files.set(to,files.get(from));},
  createUploadTask:(url,uri,options,report)=>({cancelAsync:async()=>{state.cancelled++;},uploadAsync:async()=>{
   const body=files.get(uri),at=Number(options.headers['Upload-Offset']);state.patches.push({at,length:body.length,options,url});
   assert.equal(options.httpMethod,'PATCH');assert.equal(options.headers['Tus-Resumable'],'1.0.0');assert.equal(options.headers['Content-Type'],'application/offset+octet-stream');
   if(onPatch)await onPatch(state);
   const step=plan.shift()||{};
   const keep=step.keep===undefined?body.length:step.keep;
   if(at!==state.received.length)return {status:409,headers:{}};
   state.received=Buffer.concat([state.received,body.subarray(0,keep)]);report({totalBytesSent:keep,totalBytesExpectedToSend:body.length});
   if(step.drop)throw Error('connection reset');
   if(step.status)return {status:step.status,headers:{}};
   return {status:204,headers:{'upload-offset':String(state.received.length)}};
  }})};
 const scope={exports:{},URL,Error,Math,Number,Object,Promise,Date,AbortController,setTimeout:(fn,ms)=>{if(ms!==20000)state.waits.push(ms);return setTimeout(fn,ms===20000?20000:0);},clearTimeout,
  fetch:async(url,options)=>{assert.equal(options.method,'HEAD');state.heads++;const step=head.shift();if(step==='offline')throw TypeError('Network request failed');if(step)return {ok:false,status:step,headers:{get:()=>null}};return {ok:true,status:200,headers:{get:()=>String(state.received.length)}};},
  require:name=>name==='expo-file-system'?{File,Paths:{cache:'cache://'}}:name==='expo-file-system/legacy'?legacy:assert.fail(name)};
 vm.runInNewContext(compile(fs.readFileSync('components/providerStreamUpload.ts','utf8')),scope);
 const progress=[];
 return {state,files,video,progress,chunk:scope.exports.streamChunkSize,run:(signal=new AbortController().signal,uri='file:///cache/prepared.mp4',url=link)=>scope.exports.uploadVideoToStream(url,{uri,name:'post.mp4',type:'video/mp4'},size,signal,p=>progress.push(p))};
}
const clean=p=>{assert.ok([...p.files.keys()].every(k=>!k.includes('atl-video-')),'temporary pieces are removed');assert.equal(p.state.opened,p.state.closed,'every file is closed');};
(async()=>{
 let p=phone(23*MB+123);await p.run();assert.ok(p.state.received.equals(p.video),'the whole video arrives, byte for byte');
 assert.equal(p.chunk%(256*1024),0);assert.ok(p.chunk>=5*MB);assert.ok(p.state.biggestRead<=5*MB,'only one small piece is ever in memory');assert.equal(p.state.patches.length,5);
 assert.equal(p.progress.at(-1),100);assert.ok(p.progress.every((v,i)=>!i||v>p.progress[i-1]),'progress only goes up');assert.equal(p.state.copies,0);clean(p);
 // Connection lost half way through a piece: continue from what the server already has.
 p=phone(12*MB,{plan:[{},{keep:2*MB,drop:true}]});await p.run();assert.ok(p.state.received.equals(p.video));assert.deepEqual(p.state.patches.map(x=>x.at),[0,5*MB,7*MB]);assert.ok(p.state.heads===1);clean(p);
 // The server kept the piece but its answer was lost: the piece is not sent twice.
 p=phone(6*MB,{plan:[{drop:true}]});await p.run();assert.ok(p.state.received.equals(p.video));assert.equal(p.state.patches.length,2);
 // The last answer is lost: the video is already complete.
 p=phone(4*MB,{plan:[{drop:true}]});await p.run();assert.equal(p.state.patches.length,1);assert.equal(p.progress.at(-1),100);
 // Offline for a while, then back; and a busy server.
 p=phone(6*MB,{plan:[{keep:0,drop:true},{keep:0,status:503}],head:['offline','offline',503]});await p.run();assert.ok(p.state.received.equals(p.video));clean(p);
 // Long trouble with no progress stops with a clear message, after bounded waiting.
 p=phone(6*MB,{plan:[{keep:0,drop:true}],head:Array(30).fill('offline')});await assert.rejects(p.run(),/Check your internet/);assert.ok(p.state.heads>=8&&p.state.heads<=10);clean(p);
 p=phone(6*MB,{plan:Array(40).fill({keep:0,drop:true})});await assert.rejects(p.run(),/Check your internet/);assert.ok(p.state.patches.length<=10,'no endless retry when nothing arrives');
 // A refused or expired link is final.
 p=phone(6*MB,{plan:[{keep:0,status:403}]});await assert.rejects(p.run(),/upload stopped/);assert.equal(p.state.patches.length,1);clean(p);
 p=phone(6*MB,{plan:[{keep:0,drop:true}],head:[404]});await assert.rejects(p.run(),/upload stopped/);assert.equal(p.state.heads,1);
 // Cancel stops at once and leaves nothing behind.
 const c=new AbortController();p=phone(12*MB,{onPatch:()=>c.abort()});await assert.rejects(p.run(c.signal),/^Error: Video upload stopped\.$/);assert.equal(p.state.cancelled,1);assert.equal(p.state.patches.length,1);clean(p);
 const d=new AbortController();d.abort();p=phone(MB);await assert.rejects(p.run(d.signal),/stopped/);assert.equal(p.state.patches.length,0);
 // A content:// choice is copied first; unsafe links never start.
 p=phone(MB);p.files.set('content://media/1',p.video);await p.run(undefined,'content://media/1');assert.equal(p.state.copies,1);assert.ok(p.state.received.equals(p.video));clean(p);
 p=phone(MB);await assert.rejects(p.run(undefined,undefined,'http://upload.example/tus/x'),/did not start/);assert.equal(p.state.patches.length,0);
 assert.ok(!fs.readFileSync('components/providerStreamUpload.ts','utf8').includes('tus-js-client'),'the whole-file reader is not used');
 console.log('Stream upload passed: 5 MiB pieces from storage, exact bytes, resume after loss, bounded retries, final refusals, instant cancel and clean-up.');
 process.exit(0);
})().catch(error=>{console.error(error);process.exit(1);});
