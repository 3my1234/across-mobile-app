const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
let uploads=[];
class Upload{constructor(file,options){this.file=file;this.options=options;this.aborted=false;uploads.push(this);}start(){this.started=true;}abort(){this.aborted=true;return Promise.resolve();}}
const scope={exports:{},URL,Error,Math,Promise,require:name=>{assert.equal(name,'tus-js-client');return {Upload};}};
vm.runInNewContext(compile(fs.readFileSync('components/providerStreamUpload.ts','utf8')),scope);
const upload=scope.exports.uploadVideoToStream;
(async()=>{
 const file={uri:'file:///cache/prepared.mp4',name:'post.mp4',type:'video/mp4'},progress=[];
 // Success: resumes the reserved URL directly, 8 MiB chunks (256 KiB multiple), bounded retries.
 let pending=upload('https://upload.videodelivery.net/tus/abc',file,50*1024*1024,new AbortController().signal,p=>progress.push(p));
 const u=uploads[0];assert.equal(u.options.uploadUrl,'https://upload.videodelivery.net/tus/abc');assert.equal(u.options.chunkSize%(256*1024),0);assert.ok(u.options.chunkSize>=5*1024*1024);
 assert.equal(u.options.uploadSize,50*1024*1024);assert.ok(u.options.retryDelays.length>=5,'flaky mobile networks are retried');assert.equal(u.options.storeFingerprintForResuming,false);assert.ok(u.started);
 u.options.onProgress(25*1024*1024,50*1024*1024);u.options.onSuccess();await pending;assert.deepEqual(progress,[50,100]);
 // Network failure after retries: a clear message.
 pending=upload('https://upload.videodelivery.net/tus/def',file,1000,new AbortController().signal);uploads[1].options.onError(Error('network'));
 await assert.rejects(pending,/upload stopped/);
 // Cancel: aborts the transfer at once.
 const controller=new AbortController();pending=upload('https://upload.videodelivery.net/tus/ghi',file,1000,controller.signal);controller.abort();
 await assert.rejects(pending,/stopped/);assert.ok(uploads[2].aborted);
 // Unsafe URL never starts.
 await assert.rejects(upload('http://upload.example/tus/x',file,1000,new AbortController().signal),/did not start/);assert.equal(uploads.length,3);
 console.log('Stream upload passed: reserved tus URL, Stream-compatible chunks, bounded retries, progress, failure message, instant cancel and HTTPS-only links.');
})().catch(error=>{console.error(error);process.exitCode=1;});
