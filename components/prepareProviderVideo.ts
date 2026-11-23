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
// upload untouched; heavy ones are reduced to ~720p/2.5Mbps to spare mobile data.
const streamSecondsCeiling=600,streamBytesCeiling=2*1024*1024*1024,streamPassThroughRate=3500000,streamTargetRate=2500000;
export async function prepareProviderVideo(input:Input,limits:Limits,signal:AbortSignal,progress:(percent:number)=>void=()=>{},mode:'storage'|'stream'='storage') {
 if(preparing)throw Error('Another video is still being prepared or stopping. Please wait.');
 if(signal.aborted)throw Error('Video preparation cancelled.');
 if(!/^(file|content|ph):\/\//i.test(input.uri))throw Error('Choose a video from your phone.');
 if(!Number.isFinite(limits.max_video_seconds)||limits.max_video_seconds<1)throw Error('Your video limits are unavailable. Refresh before uploading.');
 const stream=mode==='stream';
 const seconds=Math.min(stream?streamSecondsCeiling:180,limits.max_video_seconds),maxBytes=stream?Math.min(streamBytesCeiling,limits.max_video_bytes||streamBytesCeiling):Math.min(uploadCeiling,limits.max_video_bytes||uploadCeiling);
 if(input.duration&&input.duration>seconds*1000)throw Error(`Choose a video up to ${seconds} seconds. Trim a longer recording first.`);
 if(input.fileSize&&input.fileSize>sourceCeiling)throw Error('This recording exceeds 2 GiB. Trim it or export a smaller copy first.');
 preparing=true;
 let cancellationID='',stopped=false,output='',accepted=false,native:Promise<string>|undefined;
 let rejectStop:(error:Error)=>void=()=>{};
 const cancelled=new Promise<never>((_resolve,reject)=>{rejectStop=reject;});
 const stop=(message:string)=>{if(stopped)return;stopped=true;try{if(cancellationID)Video.cancelCompression(cancellationID);}catch{}rejectStop(Error(message));};
 const abort=()=>stop('Video preparation cancelled. Your original recording was kept.');
 // Long Stream recordings need longer on-phone preparation (hardware encoder, ~realtime).
 const timeout=setTimeout(()=>stop('Preparing this video took too long. Trim it or export a smaller copy and retry.'),Math.max(5*60*1000,stream?(Math.ceil((input.duration||seconds*1000)/1000)*1.2+120)*1000:0));
 signal.addEventListener('abort',abort);
 try {
  const source=await Promise.race([getVideoMetaData(input.uri),cancelled]);
  const duration=Number(source.duration),width=Number(source.width),height=Number(source.height),sourceBytes=Number(source.size);
  if(!Number.isFinite(duration)||duration<=0||duration>seconds)throw Error(`Choose a playable video up to ${seconds} seconds.`);
  if(!Number.isFinite(sourceBytes)||sourceBytes<=0||sourceBytes>sourceCeiling)throw Error('Choose a readable video smaller than 2 GiB.');
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0||Math.max(width,height)>8192||width*height>35000000)throw Error('This recording resolution is unsupported. Export a 720p copy first.');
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
  if(bitrate<256000)throw Error('This video is too long for a clear upload. Please trim it.');
  const shortEdge=bitrate>=3000000?1080:720,longEdge=bitrate>=3000000?1920:1280;
  const maxSize=Math.floor(Math.min(longEdge,Math.max(width,height),shortEdge*Math.max(width,height)/Math.min(width,height)));
  progress(0);
  native=Video.compress(input.uri,{compressionMethod:'manual',maxSize,bitrate,minimumFileSizeForCompress:0,getCancellationId:id=>{cancellationID=id;if(stopped)throw Error('Video preparation cancelled.');}},value=>{if(!stopped&&Number.isFinite(value))progress(Math.max(0,Math.min(100,Math.round(value*100))));});
  // A cancelled native operation can finish late; discard only that generated copy.
  void native.then(uri=>{if(stopped)removeCopy(uri,input.uri);}).catch(()=>{});
  output=await Promise.race([native,cancelled]);
  const prepared=await Promise.race([getVideoMetaData(output),cancelled]);
  const size=Number(prepared.size),length=Number(prepared.duration);
  if(String(prepared.extension).toLowerCase()!=='mp4'||!Number.isFinite(length)||length<=0||length>seconds)throw Error(`The prepared video must be an MP4 up to ${seconds} seconds. Please trim it and retry.`);
  if(!Number.isFinite(size)||size<=0||size>maxBytes)throw Error(`The prepared video is still larger than ${Math.floor(maxBytes/1024/1024)} MiB. Please trim it and retry.`);
  progress(100);accepted=true;
  return {uri:output,mimeType:'video/mp4',fileName:'post.mp4',fileSize:size,originalSize:sourceBytes,duration:length*1000,cleanup:()=>removeCopy(output,input.uri)};
 }catch(error){
  if(stopped||error instanceof Error&&/Choose|recording|prepared|readable|video limits/i.test(error.message))throw error;
  throw Error('Could not prepare this recording. Your original is unchanged. Try a shorter clip or export an MP4 from your gallery.');
 }finally {
  clearTimeout(timeout);signal.removeEventListener('abort',abort);
  if(!accepted&&output)removeCopy(output,input.uri);
  // Do not start a second encoder while cancellation of the first is unfinished.
  if(native)void native.then(()=>{preparing=false;},()=>{preparing=false;});else preparing=false;
 }
}
