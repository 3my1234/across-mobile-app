import {API_URL} from './config';
import {fetchJSONWithTimeout} from './utils';
import {accountTag} from './discoveryClient';

export type FollowedBusiness = {provider_id:string; business_name:string; logo_url:string; city:string; followers:number; followed_at:string};

const auth = (token:string) => ({Authorization:`Bearer ${token}`});
const message = (body:any, fallback:string) => typeof body?.error === 'string' ? body.error : typeof body?.message === 'string' ? body.message : fallback;

// Who this person follows, for the whole app session, so every screen shows the same
// answer at once. Kept per account: signing in as someone else starts empty.
let owner = '', following = new Map<string, boolean>();
const followers = new Map<string, number>(), listeners = new Set<() => void>();
const ownerOf = (token:string|null) => token ? accountTag(token) : '';
export function knownFollow(token:string|null, providerID:string) { return ownerOf(token) === owner ? following.get(providerID) : undefined; }
export const knownFollowers = (providerID:string) => followers.get(providerID);
export function noteFollow(token:string|null, providerID:string, on?:boolean, total?:number) {
  const next = ownerOf(token);
  if (next !== owner) { owner = next; following = new Map(); }
  if (typeof on === 'boolean') following.set(providerID, on);
  if (typeof total === 'number' && Number.isFinite(total)) followers.set(providerID, Math.max(0, total));
  listeners.forEach(listener => listener());
}
export function subscribeFollows(listener:() => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }

// Follows a business (or stops) and returns the new follower total.
export async function setFollow(token:string, providerID:string, on:boolean) {
  const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/follows/${encodeURIComponent(providerID)}`, {method:on ? 'PUT' : 'DELETE', headers:auth(token)}, 10000);
  if (!response.ok) throw Error(message(body, on ? 'You are not following yet. Please try again.' : 'That did not change. Please try again.'));
  return {following:body.following === true, followers:Math.max(0, Number(body.followers) || 0)};
}

// Which of these businesses the person follows (up to 50 at a time).
export async function myFollows(token:string, providerIDs:string[]) {
  const wanted = Array.from(new Set(providerIDs.filter(Boolean))).slice(0, 50);
  if (!wanted.length) return new Set<string>();
  const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/follows/mine?providers=${encodeURIComponent(wanted.join(','))}`, {headers:auth(token), cache:'no-store'}, 10000);
  if (!response.ok) throw Error('Could not load who you follow.');
  return new Set<string>(Array.isArray(body.following) ? body.following : []);
}

export async function followedBusinesses(token:string):Promise<FollowedBusiness[]> {
  const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/follows`, {headers:auth(token), cache:'no-store'}, 10000);
  if (!response.ok) throw Error(message(body, 'The businesses you follow did not load.'));
  return Array.isArray(body.items) ? body.items.filter((item:any) => typeof item?.provider_id === 'string') : [];
}
