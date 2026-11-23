import {Upload} from 'tus-js-client';

// Resumable upload straight to Cloudflare Stream through the one-time tus URL the
// server reserved. 8 MiB chunks (Stream requires multiples of 256 KiB, >= 5 MiB):
// a dropped mobile connection resumes from the last chunk instead of restarting.
const chunkSize = 8 * 1024 * 1024;
const retryDelays = [0, 2000, 5000, 10000, 20000, 30000, 60000, 60000, 60000];

export function uploadVideoToStream(uploadURL: string, file: {uri: string; name: string; type: string}, size: number, signal: AbortSignal, progress: (percent: number) => void = () => {}) {
  return new Promise<void>((resolve, reject) => {
    const url = new URL(uploadURL);
    if (url.protocol !== 'https:' || url.username || url.password) {reject(new Error('The upload link is invalid. Please retry.')); return;}
    if (signal.aborted) {reject(new Error('Video upload cancelled.')); return;}
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return; settled = true;
      signal.removeEventListener('abort', abort);
      if (error) reject(error); else resolve();
    };
    const upload = new Upload(file as unknown as Blob, {
      uploadUrl: uploadURL,
      uploadSize: size,
      chunkSize,
      retryDelays,
      storeFingerprintForResuming: false,
      metadata: {filename: file.name, filetype: file.type},
      onProgress: (sent, total) => {if (total > 0) progress(Math.min(99, Math.round(sent / total * 100)));},
      onSuccess: () => {progress(100); finish();},
      onError: () => finish(new Error(signal.aborted ? 'Video upload cancelled.' : 'The video upload stopped. Check your connection and retry.')),
    });
    function abort() {void upload.abort().catch(() => {}); finish(new Error('Video upload cancelled.'));}
    signal.addEventListener('abort', abort);
    upload.start();
  });
}
