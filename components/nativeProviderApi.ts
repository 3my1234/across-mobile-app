import {API_URL} from './config';
import {fetchJSONWithTimeout} from './utils';
export class ProviderRequestError extends Error {
  constructor(public status: number, message: string, public requestID = '') { super(requestID ? `${message} (Request ${requestID})` : message); }
}
export async function providerRequest(token: string, path: string, options: RequestInit = {}, observe?: (response:{status:number;requestID:string})=>void) {
  const method = (options.method || 'GET').toUpperCase();
  const playConfirmation = method === 'POST' && path === '/providers/me/play-billing/verify';
  const shared = method === 'GET' && ['/profile', '/notifications'].includes(path) || method === 'PATCH' && path === '/notifications/read-all';
  const contactAccess = method === 'GET' && /^\/marketplace\/providers\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\/contact-access$/i.test(path);
  if (!contactAccess && !path.startsWith('/providers/') && path !== '/marketplace/subscription-plans' && !shared) throw new Error('This action is not available');
  try {
    const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1${path}`, {
      ...options, cache: 'no-store', headers: {...options.headers, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'},
    }, path.endsWith('/videos/complete') ? 90000 : playConfirmation || method === 'POST' && /\/subscription-(renewal|checkout|confirm)$/.test(path) ? 45000 : 15000);
    if(observe){const raw=response.headers?.get('X-Request-ID')||'';observe({status:response.status,requestID:/^[a-zA-Z0-9-]{1,80}$/.test(raw)?raw:''});}
    if (!response.ok) {
      const rawID = response.headers?.get('X-Request-ID') || '';
      const requestID = /^[a-zA-Z0-9-]{1,80}$/.test(rawID) ? rawID : '';
      throw new ProviderRequestError(response.status,
        typeof body?.message === 'string' ? body.message : typeof body?.error === 'string' ? body.error : 'That did not work. Please try again.', requestID);
    }
    return body;
  } catch (error) {
    if (error instanceof ProviderRequestError) throw error;
    throw new Error('No connection. Check your internet and try again. Your account is safe.');
  }
}
export async function acknowledgeProviderRoute(token: string, eventID: string, notificationID: string) {
  const valid = (value: string) => /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
  if (eventID) {if (!valid(eventID)) throw Error('Invalid notification'); await providerRequest(token, `/providers/me/notifications/${eventID}/read`, {method: 'PATCH'});}
  if (notificationID) {
    if (!valid(notificationID)) throw Error('Invalid notification');
    const {response} = await fetchJSONWithTimeout(`${API_URL}/api/v1/notifications/${notificationID}/read`, {method: 'PATCH', headers: {Authorization: `Bearer ${token}`}}, 15000);
    if (!response.ok) throw Error('We could not update this notification.');
  }
}
// Signed storage requests deliberately carry no application credentials.
export async function putProviderPhoto(uploadURL: string, uri: string, mime: string, maximumBytes = 10 * 1024 * 1024, processing?:{token:string;key:string;processing_required?:boolean;active?:()=>boolean}) {
  const url = new URL(uploadURL);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('The upload did not start. Please try again.');
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 120000);
  try {
    const source = await fetch(uri, {signal: controller.signal});
    const blob = await source.blob();
    if (typeof blob.size === 'number' && (blob.size <= 0 || blob.size > maximumBytes)) throw new Error('This file is too big.');
    const response = await fetch(uploadURL, {method: 'PUT', headers: {'Content-Type': mime}, body: blob, signal: controller.signal, credentials: 'omit'});
    if (!response.ok) throw new Error('We could not save this file. Try again or contact Support.');
    clearTimeout(timer);
    if(processing?.processing_required){
      let result=await providerRequest(processing.token,'/providers/me/images/complete',{method:'POST',body:JSON.stringify({key:processing.key})});
      for(let attempt=0;!result.url&&attempt<60;attempt++){
        if(processing.active&&!processing.active())throw Error('Your photo is still being worked on. Open this page again later to check it.');
        await new Promise(resolve=>setTimeout(resolve,Math.min(2000+attempt*500,6000)));
        result=await providerRequest(processing.token,'/providers/me/images/status?key='+encodeURIComponent(processing.key));
      }
      if(!result.url)throw Error('Your photo is still being worked on. Please check it before you upload it again.');
      return result as {url:string;thumbnail_url?:string;fallback_url?:string};
    }

  } catch (error) {
    if (controller.signal.aborted) throw new Error('The upload took too long. Check your internet and try again.');
    throw error;
  } finally { clearTimeout(timer); }
}
