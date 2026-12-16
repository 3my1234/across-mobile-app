// The server chooses how a video is uploaded; the app must not depend on one video company.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function load({put=[]}={}){
 const calls=[],waits=[],scope={exports:{},Error,Promise,setTimeout,require:name=>name==='./providerStreamUpload'?{uploadVideoToStream:async(...a)=>{calls.push(['resumable',...a]);}}:name==='./providerVideoUpload'?{uploadProviderVideoFile:async(...a)=>{calls.push(['put',...a]);const step=put.shift();if(step)throw step;}}:assert.fail(name)};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/providerReservedUpload.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,scope);
 const file={uri:'file:///v.mp4',name:'v.mp4',type:'video/mp4'},link='https://uploads.test/x';
 return {calls,waits,methods:scope.exports.videoUploadMethods,run:(method,signal=new AbortController().signal,wait=async ms=>{waits.push(ms);})=>scope.exports.uploadReservedVideo({key:'k',upload_url:link,upload_method:method},file,10,signal,()=>{},wait)};
}
const lost=()=>new Error('The video upload stopped. Check your internet and try again.');
(async()=>{
 let t=load();await t.run(undefined);assert.equal(t.calls[0][0],'resumable','today\'s server sends no method');assert.equal(t.calls[0][1],'https://uploads.test/x');assert.equal(t.calls[0][3],10);
 t=load();await t.run('put');assert.deepEqual(t.calls[0].slice(0,4),['put','https://uploads.test/x','file:///v.mp4','video/mp4']);
 t=load({put:[lost(),lost()]});await t.run('put');assert.equal(t.calls.length,3);assert.deepEqual(t.waits,[2000,8000]);
 t=load({put:[lost(),lost(),lost()]});await assert.rejects(t.run('put'),/Check your internet/);assert.equal(t.calls.length,3,'gives up in the end');
 t=load({put:[new Error('We could not save this video. Try again or contact Support.')]});await assert.rejects(t.run('put'),/could not save/);assert.equal(t.calls.length,1,'a refusal is not repeated');
 const stop=new AbortController();t=load({put:[lost()]});await assert.rejects(t.run('put',stop.signal,async()=>stop.abort()),/stopped/);assert.equal(t.calls.length,1,'cancel during the wait');
 t=load();await assert.rejects(t.run('future'),/update the app/);assert.equal(t.calls.length,0);
 assert.deepEqual([...t.methods],['resumable','put']);
 for(const name of ['CommunityTownHall','NativeProviderCatalog']){const s=fs.readFileSync(`components/${name}.tsx`,'utf8');assert.match(s,/uploadReservedVideo\(reserved,/);assert.match(s,/upload_methods: ?videoUploadMethods/);assert.doesNotMatch(s,/uploadVideoToStream/);}
 console.log('Reserved video upload passed: server-chosen method, retry, refusal, cancel and older servers.');
})().catch(e=>{console.error(e);process.exitCode=1;});
