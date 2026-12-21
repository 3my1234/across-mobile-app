import {Video,getVideoMetaData} from 'react-native-compressor';
import {File} from 'expo-file-system';

type Input={uri:string;duration?:number|null;fileSize?:number|null;mimeType?:string|null};
type Limits={max_video_seconds:number;max_video_bytes?:number};
let preparing=false;
const uploadCeiling=50*1024*1024,sourceCeiling=2*1024*1024*1024;
function removeCopy(uri:string,original:string) {
 // Delete only the native encoder's returned file, never the selected original.
 if(uri===original||!uri.startsWith('file://'))return;
 try{const file=new File(uri);if(file.exists)file.delete();}catch{/* OS cache eviction remains a fallback. */}
}
// Stream mode (Cloudflare Stream): up to 10 minutes / 1 GiB. Reasonable recordings
// upload untouched; heavy ones are reduced to 1080p/4Mbps (the server makes a 1080p
// size only from 1080p uploads; 90 s is about 45 MB of data).
const streamSecondsCeiling=600,streamBytesCeiling=2*1024*1024*1024,streamPassThroughRate=5000000,streamTargetRate=4000000;
export async function prepareProviderVideo(input:Input,limits:Limits,signal:AbortSignal,progress:(percent:number)=>void=()=>{},mode:'storage'|'stream'='storage') {
 if(preparing)throw Error('Another video is still being worked on. Please wait.');
 if(signal.aborted)throw Error('Video stopped.');
 if(!/^(file|content|ph):\/\//i.test(input.uri))throw Error('Choose a video from your phone.');
 if(!Number.isFinite(limits.max_video_seconds)||limits.max_video_seconds<1)throw Error('We could not check your plan for videos. Refresh and try again.');
 const stream=mode==='stream';
 const seconds=Math.min(stream?streamSecondsCeiling:180,limits.max_video_seconds),maxBytes=stream?Math.min(streamBytesCeiling,limits.max_video_bytes||streamBytesCeiling):Math.min(uploadCeiling,limits.max_video_bytes||uploadCeiling);
 if(input.duration&&input.duration>seconds*1000)throw Error(`This video is too long. Choose a video of ${seconds} seconds or less, or cut it shorter.`);
 if(input.fileSize&&input.fileSize>sourceCeiling)throw Error('This video is too big. Cut it shorter and try again.');
 preparing=true;
 let cancellationID='',stopped=false,output='',accepted=false,native:Promise<string>|undefined;
 let rejectStop:(error:Error)=>void=()=>{};
 const cancelled=new Promise<never>((_resolve,reject)=>{rejectStop=reject;});
 const stop=(message:string)=>{if(stopped)return;stopped=true;try{if(cancellationID)Video.cancelCompression(cancellationID);}catch{}rejectStop(Error(message));};
 const abort=()=>stop('Video stopped. The video on your phone is safe.');
 // Long Stream recordings need longer on-phone preparation (hardware encoder, ~realtime).
 const timeout=setTimeout(()=>stop('This video took too long to get ready. Cut it shorter and try again.'),Math.max(5*60*1000,stream?(Math.ceil((input.duration||seconds*1000)/1000)*1.2+120)*1000:0));
 signal.addEventListener('abort',abort);
 try {
  const source=await Promise.race([getVideoMetaData(input.uri),cancelled]);
  const duration=Number(source.duration),width=Number(source.width),height=Number(source.height),sourceBytes=Number(source.size);
  if(!Number.isFinite(duration)||duration<=0||duration>seconds)throw Error(`Choose a video that plays well and is ${seconds} seconds or less.`);
  if(!Number.isFinite(sourceBytes)||sourceBytes<=0||sourceBytes>sourceCeiling)throw Error('Choose another video. We could not open this one, or it is too big.');
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0||Math.max(width,height)>8192||width*height>35000000)throw Error('Choose another video. This type does not work here. Record it with your phone camera and try again.');
  const totalRate=sourceBytes*8/duration;
  if(stream&&totalRate<=streamPassThroughRate&&Math.max(width,height)<=1920&&sourceBytes<=maxBytes){
   // Already light enough: upload the original, no re-encoding on the phone.
   const extension=String(source.extension||'').toLowerCase();
   progress(100);accepted=true;
   return {uri:input.uri,mimeType:extension==='mov'?'video/quicktime':input.mimeType||'video/mp4',fileName:extension==='mov'?'post.mov':'post.mp4',fileSize:sourceBytes,originalSize:sourceBytes,duration:duration*1000,cleanup:()=>{}};
  }
  // Quality is constrained by duration and the upload ceiling, not a fixed percentage.
  // Short clips retain up to 1080p/4Mbps; long clips fit the 50MiB bound at 720p.
  const budget=Math.floor(maxBytes*8/duration*.90)-192000;
  const sourceRate=Math.max(256000,totalRate-128000);
  const bitrate=Math.floor(Math.min(stream?streamTargetRate:4000000,budget,sourceRate));
  if(bitrate<256000)throw Error('This video is too long. Please cut it shorter.');
  const shortEdge=bitrate>=3000000?1080:720,longEdge=bitrate>=3000000?1920:1280;
  const maxSize=Math.floor(Math.min(longEdge,Math.max(width,height),shortEdge*Math.max(width,height)/Math.min(width,height)));
  progress(0);
  native=Video.compress(input.uri,{compressionMethod:'manual',maxSize,bitrate,minimumFileSizeForCompress:0,getCancellationId:id=>{cancellationID=id;if(stopped)throw Error('Video stopped.');}},value=>{if(!stopped&&Number.isFinite(value))progress(Math.max(0,Math.min(100,Math.round(value*100))));});
  // A cancelled native operation can finish late; discard only that generated copy.
  void native.then(uri=>{if(stopped)removeCopy(uri,input.uri);}).catch(()=>{});
  output=await Promise.race([native,cancelled]);
  const prepared=await Promise.race([getVideoMetaData(output),cancelled]);
  const size=Number(prepared.size),length=Number(prepared.duration);
  if(String(prepared.extension).toLowerCase()!=='mp4'||!Number.isFinite(length)||length<=0||length>seconds)throw Error(`This video must be ${seconds} seconds or less. Cut it shorter and try again.`);
  if(!Number.isFinite(size)||size<=0||size>maxBytes)throw Error(`This video is still too big (more than ${Math.floor(maxBytes/1024/1024)} MB). Cut it shorter and try again.`);
  progress(100);accepted=true;
  return {uri:output,mimeType:'video/mp4',fileName:'post.mp4',fileSize:size,originalSize:sourceBytes,duration:length*1000,cleanup:()=>removeCopy(output,input.uri)};
 }catch(error){
  if(stopped||error instanceof Error&&/Choose|shorter|check your plan/i.test(error.message))throw error;
  throw Error('We could not use this video. Try a shorter one. The video on your phone is safe.');
 }finally {
  clearTimeout(timeout);signal.removeEventListener('abort',abort);
  if(!accepted&&output)removeCopy(output,input.uri);
  // Do not start a second encoder while cancellation of the first is unfinished.
  if(native)void native.then(()=>{preparing=false;},()=>{preparing=false;});else preparing=false;
 }
}
