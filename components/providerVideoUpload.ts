import * as FileSystem from 'expo-file-system/legacy';

// Streams a prepared video from disk to a presigned storage URL. Unlike the
// fetch/blob path, the file is never copied into JavaScript memory, progress is
// reported and the caller can cancel at any time through the AbortSignal.
export async function uploadProviderVideoFile(uploadURL: string, fileUri: string, mime: string, signal: AbortSignal, progress: (percent: number) => void = () => {}) {
  const url = new URL(uploadURL);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('The upload link is invalid. Please retry.');
  if (signal.aborted) throw new Error('Video upload cancelled.');
  const task = FileSystem.createUploadTask(uploadURL, fileUri, {httpMethod: 'PUT', uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT, headers: {'Content-Type': mime}}, data => {
    if (data.totalBytesExpectedToSend > 0) progress(Math.max(0, Math.min(100, Math.round(data.totalBytesSent / data.totalBytesExpectedToSend * 100))));
  });
  const cancel = () => {void task.cancelAsync().catch(() => {});};
  signal.addEventListener('abort', cancel);
  // Slow mobile networks are expected; only a stalled transfer is treated as failed.
  const timeout = setTimeout(cancel, 15 * 60 * 1000);
  try {
    const result = await task.uploadAsync();
    if (signal.aborted) throw new Error('Video upload cancelled.');
    if (!result) throw new Error('The video upload stopped. Check your connection and retry.');
    if (result.status < 200 || result.status >= 300) throw new Error('Storage could not accept this video. Please retry or contact Support.');
    progress(100);
  } catch (error) {
    if (signal.aborted) throw new Error('Video upload cancelled.');
    throw error instanceof Error && /Storage|stopped/.test(error.message) ? error : new Error('The video upload stopped. Check your connection and retry.');
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', cancel);
  }
}
