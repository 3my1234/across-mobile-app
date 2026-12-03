import {API_URL} from './config';
import {fetchJSONWithTimeout} from './utils';

export type AdvertReaction = 'love' | 'save';
export type SavedAdvert = {kind:'product'|'service';id:string;provider_id:string;provider_name:string;title:string;city:string;image_urls:string[];price:number|null;currency:string;available:boolean;saved_at:string};

const auth = (token:string) => ({Authorization:`Bearer ${token}`});
const message = (body:any, fallback:string) => typeof body?.error === 'string' ? body.error : typeof body?.message === 'string' ? body.message : fallback;

// Hearts or saves one advert (or takes it back) and returns the new count.
export async function setAdvertReaction(token:string, kind:'product'|'service', id:string, reaction:AdvertReaction, on:boolean) {
  const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/adverts/${kind}/${encodeURIComponent(id)}/${reaction}`, {method:on?'POST':'DELETE', headers:auth(token)}, 10000);
  if (!response.ok) throw Error(message(body, on ? 'That did not save. Please try again.' : 'That did not change. Please try again.'));
  return Number(body.count) || 0;
}

// Which of these adverts the person already hearted or saved (keys are kind:id).
export async function myAdvertReactions(token:string, keys:string[]) {
  const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/adverts/reactions/mine?items=${encodeURIComponent(keys.slice(0, 50).join(','))}`, {headers:auth(token), cache:'no-store'}, 10000);
  if (!response.ok) throw Error('Could not load your hearts and saves.');
  return {loved:new Set<string>(Array.isArray(body.loved) ? body.loved : []), saved:new Set<string>(Array.isArray(body.saved) ? body.saved : [])};
}

export async function savedAdverts(token:string):Promise<SavedAdvert[]> {
  const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/adverts/saved`, {headers:auth(token), cache:'no-store'}, 10000);
  if (!response.ok) throw Error(message(body, 'Your saved adverts did not load.'));
  return Array.isArray(body.items) ? body.items.filter((item:any) => (item?.kind === 'product' || item?.kind === 'service') && typeof item.id === 'string') : [];
}
