import {uploadVideoToStream} from './providerStreamUpload';
import {uploadProviderVideoFile} from './providerVideoUpload';

// The server decides where a video goes. Without upload_method (today's server) it is a
// resumable upload; 'put' is one signed request to our own storage. Nothing here names a
// video company, so the server can change it without a new app.
export type ReservedVideoUpload = {key: string; upload_url: string; upload_method?: string};
// Sent with every request for an upload, so the server never gives an older app a kind it cannot do.
export const videoUploadMethods = ['resumable', 'put'];
const putRetryDelays = [2000, 8000];

export async function uploadReservedVideo(reserved: ReservedVideoUpload, file: {uri: string; name: string; type: string}, size: number, signal: AbortSignal, progress: (percent: number) => void = () => {}, wait: (ms: number) => Promise<void> = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  const method = reserved.upload_method || 'resumable';
  if (method === 'resumable') return uploadVideoToStream(reserved.upload_url, file, size, signal, progress);
  if (method !== 'put') throw new Error('Please update the app to add a video.');
  // A signed request cannot continue halfway, so a lost connection starts it again.
  for (let attempt = 0; ; attempt++) {
    try {return await uploadProviderVideoFile(reserved.upload_url, file.uri, file.type, signal, progress);}
    catch (error) {
      const lostConnection = error instanceof Error && /Check your internet/.test(error.message);
      if (signal.aborted || !lostConnection || attempt >= putRetryDelays.length) throw error;
      await wait(putRetryDelays[attempt]);
      if (signal.aborted) throw new Error('Video upload stopped.');
    }
  }
}
