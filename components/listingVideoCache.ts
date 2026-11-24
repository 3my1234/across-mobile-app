import {Platform} from 'react-native';
import {setVideoCacheSizeAsync} from 'expo-video';
let setup:Promise<boolean>|undefined;
// One shared native cache for sponsored ads, listing galleries and provider previews.
export function prepareVideoCache(){return setup??=(setVideoCacheSizeAsync(128*1024*1024).then(()=>true).catch(()=>false));}
export const videoBufferOptions={preferredForwardBufferDuration:3,minBufferForPlayback:.5,maxBufferBytes:8*1024*1024,waitsToMinimizeStalling:false};
// Stream charges for every piece a phone downloads, not for pieces replayed from the phone.
// Its links stay the same, so Android can keep them (replays and loops then cost nothing).
// iOS cannot cache HLS this way; there it stays off.
export function listingVideoSource(uri:string,cached:boolean){
 const hls=/\.m3u8(\?|$)/i.test(uri);
 return hls?{uri,contentType:'hls' as const,useCaching:cached&&Platform.OS==='android'}:{uri,useCaching:cached};
}
// Stream (HLS) videos arrive in pieces of about 4 seconds. Holding only 3 seconds means
// the next piece is asked for too late on a slow network, and the video stops to load.
export const hlsBufferOptions={preferredForwardBufferDuration:10,minBufferForPlayback:1,maxBufferBytes:16*1024*1024,waitsToMinimizeStalling:false};
