import {File, Paths} from 'expo-file-system';
import * as FileSystem from 'expo-file-system/legacy';

// Resumable (tus) upload straight to the one-time Cloudflare Stream URL the server
// reserved. Only one 5 MiB piece is read at a time: a 10-minute video can be hundreds
// of MB, and loading it whole (as a JavaScript Blob) runs low-memory phones out of
// memory. Stream requires pieces of at least 5 MiB, in multiples of 256 KiB.
export const streamChunkSize = 5 * 1024 * 1024;
const retryDelays = [1000, 2000, 5000, 10000, 20000, 30000, 60000, 60000, 60000];
const tus = {'Tus-Resumable': '1.0.0'};
const stoppedMessage = 'Video upload stopped.';
const brokenMessage = 'The video upload stopped. Check your internet and try again.';
let sequence = 0;

const header = (headers: Record<string, string> | undefined, name: string) => {
  const key = Object.keys(headers || {}).find(item => item.toLowerCase() === name);
  return key ? Number(headers![key]) : NaN;
};
// Timing, conflict, rate limit and server faults are worth another try; others are final.
const canRetry = (status: number) => [408, 409, 423, 425, 429, 460].includes(status) || status >= 500;

export async function uploadVideoToStream(uploadURL: string, file: {uri: string; name: string; type: string}, size: number, signal: AbortSignal, progress: (percent: number) => void = () => {}) {
  const url = new URL(uploadURL);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('The upload did not start. Please try again.');
  const stopIfCancelled = () => {if (signal.aborted) throw new Error(stoppedMessage);};
  stopIfCancelled();
  const pause = (ms: number) => new Promise<void>(resolve => {
    const done = () => {clearTimeout(timer); signal.removeEventListener('abort', done); resolve();};
    const timer = setTimeout(done, ms); signal.addEventListener('abort', done);
  });
  const label = `atl-video-${Date.now()}-${++sequence}`;
  const piece = new File(Paths.cache, `${label}.part`);
  let copy: File | null = null;
  const remove = (item: File | null) => {try {if (item?.exists) item.delete();} catch {/* the OS clears its cache */}};
  // The server's own record of how much arrived decides where to continue.
  const serverOffset = async () => {
    const controller = new AbortController(), stop = () => controller.abort();
    const timer = setTimeout(stop, 20000); signal.addEventListener('abort', stop);
    let final = false;
    try {
      const response = await fetch(uploadURL, {method: 'HEAD', headers: tus, signal: controller.signal});
      const raw = response.headers.get('Upload-Offset'), at = raw === null || raw === '' ? NaN : Number(raw);
      if (response.ok && Number.isFinite(at) && at >= 0 && at <= size) return at;
      final = !response.ok && !canRetry(response.status);
    } catch {/* still offline */}
    finally {clearTimeout(timer); signal.removeEventListener('abort', stop);}
    if (final) throw new Error(brokenMessage);
    return null;
  };
  try {
    // A content:// choice (rare) is copied to the cache so that it can be read in pieces.
    let source = file.uri;
    if (!source.startsWith('file://')) {
      copy = new File(Paths.cache, `${label}.source`);
      await FileSystem.copyAsync({from: source, to: copy.uri}); source = copy.uri;
      stopIfCancelled();
    }
    let offset = 0, failures = 0, report = 0, furthest = 0;
    const show = (sent: number) => {const value = Math.min(99, Math.floor(sent / size * 100)); if (value > report) {report = value; progress(value);}};
    while (offset < size) {
      stopIfCancelled();
      const start = offset, length = Math.min(streamChunkSize, size - start);
      const input = new File(source).open();
      try {
        input.offset = start;
        const bytes = input.readBytes(length);
        if (bytes.length !== length) throw new Error('We could not read this video. Choose it again.');
        remove(piece); piece.create();
        const output = piece.open();
        try {output.writeBytes(bytes);} finally {output.close();}
      } finally {input.close();}
      const task = FileSystem.createUploadTask(uploadURL, piece.uri, {httpMethod: 'PATCH', uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT, headers: {...tus, 'Upload-Offset': String(start), 'Content-Type': 'application/offset+octet-stream'}}, data => show(start + Math.min(length, data.totalBytesSent)));
      const cancel = () => {void task.cancelAsync().catch(() => {});};
      signal.addEventListener('abort', cancel);
      let status = 0, next: number | null = null;
      try {
        const result = await task.uploadAsync();
        status = result?.status || 0;
        if (status >= 200 && status < 300) {const at = header(result?.headers, 'upload-offset'); next = Number.isFinite(at) ? at : start + length;}
      } catch {/* a lost connection: ask the server what arrived, below */}
      finally {signal.removeEventListener('abort', cancel);}
      stopIfCancelled();
      if (next !== null && next > start && next <= size) {offset = next; furthest = Math.max(furthest, offset); failures = 0; show(offset); continue;}
      if (status >= 300 && !canRetry(status)) throw new Error(brokenMessage);
      // Keep trying on a weak connection; only a long time with no progress gives up.
      for (;;) {
        if (failures >= retryDelays.length) throw new Error(brokenMessage);
        await pause(retryDelays[failures++]); stopIfCancelled();
        const at = await serverOffset(); stopIfCancelled();
        if (at === null) continue;
        if (at > furthest) {furthest = at; failures = 0;}
        offset = at; break;
      }
    }
    progress(100);
  } finally {remove(piece); remove(copy);}
}
