const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
let sourceWidth=3840,sourceHeight=2160,calls=[],deleted=[],held=null,outputSize=30*1024*1024,outputDuration=180,sourceDuration=180;
const original={uri:'file:///camera/original.mov',duration:180000,fileSize:500*1024*1024,mimeType:'video/quicktime'};
const encoded='file:///cache/prepared.mp4',limits={max_video_seconds:180,max_video_bytes:50*1024*1024};
const scope={exports:{},Number,Math,Promise,Error,RegExp,setTimeout,clearTimeout,require:name=>name==='expo-file-system'?{File:class{constructor(uri){this.uri=uri;this.exists=true;}delete(){deleted.push(this.uri);}}}:{Video:{compress:async(uri,options,progress)=>{calls.push({uri,options});options.getCancellationId('cancel-id');progress(.5);if(held)await held;return encoded;},cancelCompression:id=>calls.push({cancel:id})},getVideoMetaData:async uri=>uri===original.uri?{size:original.fileSize,duration:sourceDuration,width:sourceWidth,height:sourceHeight,extension:'mov'}:{size:String(outputSize),duration:outputDuration,width:1280,height:720,extension:'mp4'}}};
vm.runInNewContext(compile(fs.readFileSync('components/prepareProviderVideo.ts','utf8')),scope);const prepare=scope.exports.prepareProviderVideo;
const settle=async()=>{for(let i=0;i<16;i++)await Promise.resolve();};
(async()=>{
 let progress=[];const prepared=await prepare(original,limits,new AbortController().signal,p=>progress.push(p));
 assert.equal(calls[0].uri,original.uri);assert.equal(calls[0].options.compressionMethod,'manual');assert.equal(calls[0].options.maxSize,1280);assert.ok(calls[0].options.bitrate>1200000);assert.ok(calls[0].options.bitrate<2400000);assert.equal(calls[0].options.minimumFileSizeForCompress,0);
 assert.equal(prepared.fileSize,outputSize);assert.equal(prepared.mimeType,'video/mp4');assert.equal(prepared.uri,encoded);assert.ok(progress.includes(50));assert.equal(deleted.length,0);prepared.cleanup();assert.deepEqual(deleted,[encoded]);assert.ok(!deleted.includes(original.uri));
 await assert.rejects(prepare({...original,duration:180001},limits,new AbortController().signal),/180 seconds/);assert.equal(calls.length,1,'over-duration source rejected before encoding');
 sourceDuration=181;await assert.rejects(prepare({...original,duration:null},limits,new AbortController().signal),/180 seconds/);sourceDuration=180;
 outputSize=51*1024*1024;await assert.rejects(prepare(original,limits,new AbortController().signal),/more than 50 MB/);assert.equal(deleted.at(-1),encoded);outputSize=30*1024*1024;
 outputDuration=181;await assert.rejects(prepare(original,limits,new AbortController().signal),/180 seconds or less/);outputDuration=180;
 let release;held=new Promise(resolve=>release=resolve);const controller=new AbortController();const pending=prepare(original,limits,controller.signal);await settle();controller.abort();await assert.rejects(pending,/stopped/);assert.equal(calls.at(-1).cancel,'cancel-id');await assert.rejects(prepare(original,limits,new AbortController().signal),/still being worked on/);release();await settle();held=null;assert.equal(deleted.at(-1),encoded,'late cancelled output is removed');
 const recovered=await prepare(original,limits,new AbortController().signal);recovered.cleanup();
 sourceDuration=20;outputDuration=20;const short=await prepare({...original,duration:20000},limits,new AbortController().signal);short.cleanup();assert.equal(calls.at(-1).options.maxSize,1920);assert.equal(calls.at(-1).options.bitrate,4000000);sourceDuration=180;outputDuration=180;

 // Stream mode (Cloudflare Stream, 10 minutes): light recordings upload untouched; heavy ones drop to 1080p/4Mbps (the server's 1080p size needs a 1080p upload).
 const streamLimits={max_video_seconds:600,max_video_bytes:1024*1024*1024},savedSize=original.fileSize;
 sourceWidth=1280;sourceHeight=720;sourceDuration=600;original.fileSize=150*1024*1024;let before=calls.length;
 const light=await prepare({...original,duration:600000},streamLimits,new AbortController().signal,()=>{},'stream');
 assert.equal(light.uri,original.uri,'light recording uploads as-is');assert.equal(calls.length,before,'no phone encoding');assert.equal(light.fileSize,original.fileSize);assert.equal(light.mimeType,'video/quicktime');light.cleanup();assert.ok(!deleted.includes(original.uri));
 sourceWidth=1920;sourceHeight=1080;original.fileSize=1200*1024*1024;outputDuration=600;outputSize=190*1024*1024;
 const heavy=await prepare({...original,duration:600000},streamLimits,new AbortController().signal,()=>{},'stream');
 assert.equal(heavy.uri,encoded);assert.ok(calls.at(-1).options.bitrate<=4000000&&calls.at(-1).options.bitrate>=3000000);assert.equal(calls.at(-1).options.maxSize,1920,'a heavy 1080p phone recording uploads as 1080p');heavy.cleanup();
 await assert.rejects(prepare({...original,duration:601000},streamLimits,new AbortController().signal,()=>{},'stream'),/600 seconds/);
 await assert.rejects(prepare({...original,duration:200000},limits,new AbortController().signal),/180 seconds/,'storage mode keeps 180s');
 sourceWidth=3840;sourceHeight=2160;sourceDuration=180;outputDuration=180;outputSize=30*1024*1024;original.fileSize=savedSize;
 // Execute the actual catalogue handlers: no original bytes or size go to presign/PUT.
 const source=fs.readFileSync('components/NativeProviderCatalog.tsx','utf8');const code=source.slice(source.indexOf('  const appendMedia ='),source.indexOf('  const locate ='))+';exports.addVideo=addVideo;exports.addPhotos=addPhotos;exports.cancelVideo=cancelVideo;';
 let tusUploads=[],streamMode=false,prepareModes=[],waitArgs=[],requests=[],puts=[],streamed=[],cleanupCount=0,compressFail=false,draftState={id:'owned',image_urls:[],video_urls:[]},fieldErrors={},notice='',tasks=[],waitHold=null,maxImages=12,photoAssets=[],pickerOptions=[],failPhoto=-1,flightBusy=false;
 const ui={exports:{},AbortController,Error,JSON,Math,Array,Promise,run:async fn=>{flightBusy=true;try{await fn();}finally{flightBusy=false;}},flight:{get current(){return flightBusy;}},mounted:{current:true},AppState:{currentState:'active'},videoPreparation:{current:null},videoPhase:{current:''},currentDraft:{get current(){return {draft:draftState};}},kind:'products',token:'provider',get draft(){return draftState;},get images(){return draftState.image_urls;},get videos(){return draftState.video_urls;},
  setDraft:fn=>{draftState=typeof fn==='function'?fn(draftState):fn;},setFieldErrors:fn=>{fieldErrors=typeof fn==='function'?fn(fieldErrors):fn;},setNotice:v=>{notice=v;},setError(){},setPolicy(){},setVideoTask:v=>tasks.push(v),setPhotoProgress(){},setVideoSize(){},persistDraft:async()=>{},verificationImageError:()=>'',
  captureListingMedia:async()=>({canceled:true}),chooseLibraryMedia:async options=>{pickerOptions.push(options);return options.mediaTypes[0]==='videos'?{assets:[original]}:{assets:photoAssets};},
  prepareListingPhoto:async asset=>({...asset,mimeType:'image/jpeg',fileName:'p.jpg',fileSize:1000,cleanup(){}}),
  prepareProviderVideo:async(_asset,_limits,_signal,progress,mode)=>{prepareModes.push(mode);if(compressFail)throw Error('cancelled');progress(40);return{...prepared,cleanup:()=>cleanupCount++};},
  streamPolicyRequest:{headers:{'X-Video-Upload-Mode':'stream'}},videoUploadMethods:['resumable','put'],uploadReservedVideo:async(...args)=>{tusUploads.push(args);args[4](100);},
  providerRequest:async(_token,path,options)=>{requests.push({path,options});if(path.endsWith('post-policy'))return{...limits,max_videos:1,max_images:maxImages,video_upload_mode:streamMode?'stream':'storage'};if(path.endsWith('stream-upload'))return{key:'stream/p/abc',upload_url:'https://upload.videodelivery.net/tus/abc'};if(path.endsWith('presign'))return{upload_url:'https://synthetic.test/put',key:'pending',view_url:'https://synthetic.test/view'};return{status:'queued'};},
  putProviderPhoto:async(...args)=>{puts.push(args);if(args[1]===photoAssets[failPhoto]?.uri)throw Error('Storage failed');return{url:'https://cdn.test/'+args[1].split('/').pop()};},
  uploadProviderVideoFile:async(...args)=>{streamed.push(args);args[4](100);},
  waitForProviderVideo:async(_v,_k,_r,live,_sleep,attempts)=>{waitArgs.push({initial:_v,key:_k,attempts});if(waitHold)await waitHold;if(!live())throw Error('Video processing continues.');return{url:'https://synthetic.test/verified.mp4'};}};
 vm.runInNewContext(compile(code),ui);
 await ui.exports.addVideo();
 const presign=JSON.parse(requests.find(r=>r.path.endsWith('presign')).options.body);assert.equal(presign.file_size,outputSize);assert.equal(presign.mime_type,'video/mp4');assert.equal(streamed[0][1],encoded,'the prepared file is streamed from disk');assert.equal(puts.length,0,'video never goes through the in-memory blob upload');
 assert.deepEqual([...draftState.video_urls],['https://synthetic.test/verified.mp4']);assert.equal(cleanupCount,1);assert.deepEqual(tasks.filter(Boolean).map(t=>t.phase),['preparing','preparing','uploading','uploading','processing']);assert.equal(tasks.at(-1),null);assert.equal(ui.videoPreparation.current,null);
 assert.equal(flightBusy,false,'video upload never holds the editor lock');
 requests=[];draftState={...draftState,video_urls:[]};compressFail=true;await ui.exports.addVideo();assert.ok(!requests.some(r=>r.options?.method==='POST'),'cancelled preparation does not reserve/upload a file');assert.match(fieldErrors.videos,/cancelled/);compressFail=false;
 // Cancelling while the server checks the video releases the editor immediately.
 let releaseWait;waitHold=new Promise(r=>releaseWait=r);fieldErrors={};const pendingVideo=ui.exports.addVideo();await settle();await settle();assert.equal(tasks.filter(Boolean).at(-1).phase,'processing');ui.exports.cancelVideo();assert.equal(tasks.at(-1),null);assert.equal(ui.videoPreparation.current,null,'a new video can be chosen at once');releaseWait();await pendingVideo;waitHold=null;assert.match(notice,/Use a video I uploaded before/);assert.deepEqual([...draftState.video_urls],[]);
 // Stream mode: original goes to Cloudflare through tus, never to S3 presign; longer server wait.
 streamMode=true;requests=[];streamed=[];draftState={id:'owned',image_urls:[],video_urls:[]};fieldErrors={};
 await ui.exports.addVideo();
 assert.equal(prepareModes.at(-1),'stream');assert.ok(requests.some(r=>r.path==='/providers/me/videos/stream-upload'));assert.ok(!requests.some(r=>r.path.endsWith('presign')),'stream uploads skip S3 presign');
 assert.equal(JSON.parse(requests.find(r=>r.path.endsWith('stream-upload')).options.body).upload_length,outputSize);
 assert.equal(tusUploads[0][0].upload_url,'https://upload.videodelivery.net/tus/abc');assert.equal(tusUploads[0][1].uri,encoded);assert.equal(streamed.length,0);
 assert.equal(waitArgs.at(-1).key,'stream/p/abc');assert.equal(waitArgs.at(-1).attempts,180);assert.deepEqual([...draftState.video_urls],['https://synthetic.test/verified.mp4']);
 assert.deepEqual(requests.find(r=>r.path.endsWith('post-policy')).options,{headers:{'X-Video-Upload-Mode':'stream'}},'policy requests announce Stream support');
 streamMode=false;
 // Photos: several at once, limited to the plan's remaining places, in selection order.
 draftState={id:'owned',image_urls:['https://cdn.test/existing.jpg'],video_urls:[]};maxImages=4;photoAssets=[1,2,3,4,5].map(i=>({uri:`file:///gallery/p${i}.jpg`}));pickerOptions=[];puts=[];
 await ui.exports.addPhotos();
 assert.equal(pickerOptions[0].allowsMultipleSelection,true);assert.equal(pickerOptions[0].selectionLimit,3);assert.equal(puts.length,3);
 assert.deepEqual([...draftState.image_urls],['https://cdn.test/existing.jpg','https://cdn.test/p1.jpg','https://cdn.test/p2.jpg','https://cdn.test/p3.jpg']);assert.match(notice,/2 were not added/);
 // One failed photo keeps the others.
 draftState={id:'owned',image_urls:[],video_urls:[]};maxImages=12;failPhoto=1;await ui.exports.addPhotos();assert.equal(draftState.image_urls.length,4);assert.ok(!draftState.image_urls.includes('https://cdn.test/p2.jpg'));assert.match(notice,/4 of 5 photos were added/);failPhoto=-1;
 maxImages=1;draftState={id:'owned',image_urls:['x'],video_urls:[]};await assert.rejects(ui.exports.addPhotos(),/all the photos your plan allows/);
 console.log('Phone video preparation passed: 500MiB MOV→bounded MP4, 180s gates, output-size recheck, progress/cancel, single encoder, late cleanup, original preservation, streamed compressed-only upload, lock-free video with cancel at every phase, and multi-photo selection within plan limits with partial-failure retention.');
})().catch(error=>{console.error(error);process.exitCode=1;});
