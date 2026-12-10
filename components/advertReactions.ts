import {API_URL} from './config';
import {fetchJSONWithTimeout} from './utils';
import {accountTag} from './discoveryClient';

export type AdvertReaction = 'love' | 'save';
export type SavedAdvert = {kind:'product'|'service';id:string;provider_id:string;provider_name:string;title:string;city:string;image_urls:string[];price:number|null;currency:string;available:boolean;saved_at:string};

const auth = (token:string) => ({Authorization:`Bearer ${token}`});
const message = (body:any, fallback:string) => typeof body?.error === 'string' ? body.error : typeof body?.message === 'string' ? body.message : fallback;

// Waits between tries when the network is bad: about 25 seconds in all before giving up.
export const REACTION_RETRY_WAITS = [1500, 4000, 8000];
const wait = (ms:number) => new Promise(resolve => setTimeout(resolve, ms));

// Hearts or saves one advert (or takes it back) and returns the new count.
// Turning a heart on or off twice gives the same result, so on a weak or busy network
// it quietly tries again instead of telling the person it failed after one try.
export async function setAdvertReaction(token:string, kind:'product'|'service', id:string, reaction:AdvertReaction, on:boolean, waits:number[] = REACTION_RETRY_WAITS) {
  for (let attempt = 0; ; attempt++) {
    let failure:Error;
    try {
      const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/adverts/${kind}/${encodeURIComponent(id)}/${reaction}`, {method:on?'POST':'DELETE', headers:auth(token)}, 15000);
      if (response.ok) return Number(body?.count) || 0;
      failure = Error(message(body, on ? 'That did not save. Please try again.' : 'That did not change. Please try again.'));
      // A clear "no" from the server (signed out, advert removed) will not change by trying again.
      if (response.status < 500 && response.status !== 408 && response.status !== 429) throw failure;
    } catch (error) {
      if (error === failure!) throw error;
      failure = Error('No connection. Check your internet and try again.');
    }
    if (attempt >= waits.length) throw failure;
    await wait(waits[attempt]);
  }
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

// Live numbers for the whole app session. A list loaded earlier can carry old numbers,
// so whatever was last heard from the server (or tapped here) wins over the list.
export type LiveCounts = {love?:number; save?:number; view?:number; comment?:number};
export type MyReactions = {love?:boolean; save?:boolean};
const live = new Map<string, LiveCounts>(), changedAt = new Map<string, number>();
let mineOwner = '', mineCache = new Map<string, MyReactions>();
const ownerOf = (token:string|null) => token ? accountTag(token) : '';
export const knownCounts = (key:string) => live.get(key);
export function noteCounts(key:string, patch:LiveCounts) { live.set(key, {...live.get(key), ...patch}); }
export function knownMine(token:string|null, key:string) { return ownerOf(token) === mineOwner ? mineCache.get(key) : undefined; }
export function noteMine(token:string|null, key:string, patch:MyReactions) {
  const owner = ownerOf(token);
  if (owner !== mineOwner) { mineOwner = owner; mineCache = new Map(); }
  mineCache.set(key, {...mineCache.get(key), ...patch});
}
// A tap after a request started means that request's heart and save numbers are older.
// A counter, not the clock: two things in the same millisecond still have an order.
let changes = 0;
export const reactionVersion = () => changes;
export function noteReactionChange(key:string) { changedAt.set(key, ++changes); }
export const changedSince = (key:string, started:number) => (changedAt.get(key) || 0) > started;

// Current hearts, saves and views for adverts already on screen (keys are kind:id).
export async function advertCounts(keys:string[]):Promise<Record<string, LiveCounts>> {
  const wanted = Array.from(new Set(keys)).slice(0, 50);
  if (!wanted.length) return {};
  const started = reactionVersion();
  const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/adverts/counts?items=${encodeURIComponent(wanted.join(','))}`, {cache:'no-store'}, 10000);
  if (!response.ok || !body || typeof body.counts !== 'object') throw Error('Could not load the latest numbers.');
  const result:Record<string, LiveCounts> = {};
  for (const key of wanted) {
    const value = body.counts[key];
    if (!value) continue;
    const next:LiveCounts = {view:Math.max(0, Number(value.views) || 0), comment:Math.max(0, Number(value.comments) || 0)};
    if (!changedSince(key, started)) { next.love = Math.max(0, Number(value.loves) || 0); next.save = Math.max(0, Number(value.saves) || 0); }
    noteCounts(key, next);
    result[key] = live.get(key)!;
  }
  return result;
}
