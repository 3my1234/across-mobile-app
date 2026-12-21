import {API_URL} from './config';
import {fetchJSONWithTimeout} from './utils';

// Events v1: approved businesses post events (poster, optional video of up to two
// minutes); everyone can browse; signed-in people tap "I'm going" and get a reminder.
export type AtlEvent = {
  id:string; provider_id:string; business_name:string; business_logo:string; verified:boolean;
  title:string; description:string; category:EventCategory; starts_at:string; ends_at:string;
  venue:string; city:string; region:string; campus:string; latitude:number|null; longitude:number|null;
  price_ngn:number|null; free:boolean; ticket_note:string; poster_url:string; video_url:string; video_thumbnail_url:string; link_url?:string;
  going:number; loves:number; comments:number; status:'live'|'cancelled'|'removed'|'hidden';
  i_am_going:boolean; loved:boolean; can_edit:boolean; distance_km?:number;
};
export type EventCategory = 'party'|'campus'|'concert'|'sports'|'faith'|'business'|'other';
export const EVENT_CATEGORIES:{key:EventCategory;label:string}[] = [
  {key:'party', label:'Party'}, {key:'campus', label:'Campus'}, {key:'concert', label:'Concert or show'},
  {key:'sports', label:'Sports'}, {key:'faith', label:'Church or mosque'}, {key:'business', label:'Business or class'}, {key:'other', label:'Other'},
];
export type EventFilter = {when?:'today'|'weekend'; city?:string; campus?:string; lat?:number; lng?:number};
export type EventDraft = {
  title:string; description:string; category:EventCategory; starts_at:string; ends_at:string;
  venue:string; city:string; region:string; campus:string; latitude:number|null; longitude:number|null;
  price_ngn:number|null; ticket_note:string; poster_url:string; video_url:string; video_thumbnail_url:string; link_url:string;
};
export const EVENT_VIDEO_SECONDS = 120;

const headers = (token:string|null):Record<string,string> => token ? {Authorization:`Bearer ${token}`} : {};
const problem = (body:any, fallback:string) => typeof body?.message === 'string' ? body.message : typeof body?.error === 'string' ? body.error : fallback;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function clean(raw:any):AtlEvent|null {
  if (!raw || typeof raw.id !== 'string' || !ID.test(raw.id) || typeof raw.title !== 'string' || typeof raw.poster_url !== 'string') return null;
  return {...raw, going:Math.max(0, Number(raw.going) || 0), loves:Math.max(0, Number(raw.loves) || 0), comments:Math.max(0, Number(raw.comments) || 0), video_url:typeof raw.video_url === 'string' && /^https:\/\//i.test(raw.video_url) ? raw.video_url : ''};
}
const cleanAll = (items:any):AtlEvent[] => Array.isArray(items) ? items.map(clean).filter((item):item is AtlEvent => !!item) : [];

async function call(path:string, token:string|null, init:{method?:string;body?:unknown} = {}, fallback = 'That did not work. Please try again.') {
  let result;
  try {
    result = await fetchJSONWithTimeout(`${API_URL}/api/v1${path}`, {method:init.method || 'GET', cache:'no-store', headers:{...headers(token), ...(init.body ? {'Content-Type':'application/json'} : {})}, body:init.body ? JSON.stringify(init.body) : undefined}, 15000);
  } catch { throw Error('No connection. Check your internet and try again.'); }
  if (!result.response.ok) throw Error(problem(result.body, fallback));
  return result.body;
}

export function eventQuery(filter:EventFilter, cursor = '') {
  const query = new URLSearchParams();
  if (filter.when) query.set('when', filter.when);
  if (filter.city?.trim()) query.set('city', filter.city.trim());
  if (filter.campus?.trim()) query.set('campus', filter.campus.trim());
  if (typeof filter.lat === 'number' && typeof filter.lng === 'number') {query.set('lat', filter.lat.toFixed(4)); query.set('lng', filter.lng.toFixed(4));}
  if (cursor) query.set('cursor', cursor);
  const text = query.toString();
  return text ? `?${text}` : '';
}
export async function listEvents(token:string|null, filter:EventFilter, cursor = '') {
  const body = await call(`/events${eventQuery(filter, cursor)}`, token, {}, 'Events did not load. Pull to try again.');
  return {items:cleanAll(body?.items), next:typeof body?.next_cursor === 'string' ? body.next_cursor : ''};
}
export async function getEvent(token:string|null, id:string) {
  const item = clean(await call(`/events/${encodeURIComponent(id)}`, token, {}, 'This event did not load.'));
  if (!item) throw Error('This event is no longer available.');
  return item;
}
export async function myGoingEvents(token:string) {return cleanAll((await call('/me/events/going', token))?.items);}
export async function myBusinessEvents(token:string) {return cleanAll((await call('/providers/me/events', token))?.items);}
export async function setGoing(token:string, id:string, going:boolean):Promise<{going:number;i_am_going:boolean}> {
  const body = await call(`/events/${encodeURIComponent(id)}/going`, token, {method:going ? 'POST' : 'DELETE'});
  return {going:Math.max(0, Number(body?.going) || 0), i_am_going:body?.i_am_going === true};
}
export async function saveEvent(token:string, draft:EventDraft, id = '') {
  const payload = {...draft, video_url:draft.video_url || '', video_thumbnail_url:draft.video_thumbnail_url || ''};
  const item = clean(await call(id ? `/events/${encodeURIComponent(id)}` : '/events', token, {method:id ? 'PUT' : 'POST', body:payload}, 'The event was not saved. Please try again.'));
  if (!item) throw Error('The event was not saved. Please try again.');
  return item;
}
export const removeEvent = (token:string, id:string, cancel:boolean) => call(`/events/${encodeURIComponent(id)}${cancel ? '?cancel=1' : ''}`, token, {method:'DELETE'});
export const reportEvent = (token:string, id:string, reason:string) => call(`/events/${encodeURIComponent(id)}/report`, token, {method:'POST', body:{reason}});

// "Sat 27 Dec · 8:00 pm" in the phone's time. Events running now say "Happening now".
export function eventWhen(event:Pick<AtlEvent, 'starts_at'|'ends_at'>, now = Date.now()) {
  const start = Date.parse(event.starts_at), end = Date.parse(event.ends_at);
  if (!Number.isFinite(start)) return '';
  if (start <= now && now < end) return 'Happening now';
  const date = new Date(start);
  const today = new Date(now), tomorrow = new Date(now + 86400000);
  const sameDay = (a:Date, b:Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const day = sameDay(date, today) ? 'Today' : sameDay(date, tomorrow) ? 'Tomorrow' : date.toLocaleDateString('en-GB', {weekday:'short', day:'numeric', month:'short'});
  return `${day} · ${date.toLocaleTimeString('en-GB', {hour:'numeric', minute:'2-digit', hour12:true}).replace(' ', '\u00a0')}`;
}
export function eventPrice(event:Pick<AtlEvent, 'price_ngn'|'free'>) {
  return event.free || !event.price_ngn ? 'Free' : `₦${Number(event.price_ngn).toLocaleString('en-NG')}`;
}
export function emptyEventDraft():EventDraft {
  const start = new Date(Date.now() + 2 * 86400000); start.setHours(20, 0, 0, 0);
  return {title:'', description:'', category:'party', starts_at:start.toISOString(), ends_at:new Date(start.getTime() + 5 * 3600000).toISOString(), venue:'', city:'', region:'', campus:'', latitude:null, longitude:null, price_ngn:null, ticket_note:'', poster_url:'', video_url:'', video_thumbnail_url:'', link_url:''};
}
export function draftFromEvent(event:AtlEvent):EventDraft {
  const {title, description, category, starts_at, ends_at, venue, city, region, campus, latitude, longitude, price_ngn, ticket_note, poster_url, video_url, video_thumbnail_url} = event;
  return {title, description, category, starts_at, ends_at, venue, city, region, campus, latitude, longitude, price_ngn, ticket_note, poster_url, video_url, video_thumbnail_url, link_url:event.link_url || ''};
}
// Directions: the pin when the organiser added one, otherwise the venue's name and town.
export function eventMapUrl(event:Pick<AtlEvent,'latitude'|'longitude'|'venue'|'campus'|'city'|'region'>) {
  const query = event.latitude !== null && event.longitude !== null ? `${event.latitude},${event.longitude}` : [event.venue, event.campus, event.city, event.region].filter(Boolean).join(', ');
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query);
}
// The organiser link's site name, e.g. "https://www.shop.ng/x" -> "shop.ng". Empty if not https.
export function linkSite(url?:string) {
  const host = /^https:\/\/([^/?#:@\s]+)(?::\d+)?(?:[/?#]|$)/i.exec(url || '')?.[1] || '';
  return host.toLowerCase().replace(/^www\./, '');
}
// Mistakes the form can show before sending, in the order of the form.
export function eventDraftError(draft:EventDraft, now = Date.now()):string {
  if (!draft.poster_url) return 'Add a poster for the event.';
  if (draft.title.trim().length < 3) return 'Give the event a name.';
  if (draft.venue.trim().length < 2) return 'Say where the event is (the venue).';
  if (draft.city.trim().length < 2) return 'Say which city or town it is in.';
  const start = Date.parse(draft.starts_at), end = Date.parse(draft.ends_at);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 'The event must end after it starts.';
  if (end <= now) return 'This event has already ended. Choose a later date.';
  if (end - start > 14 * 86400000) return 'An event can last up to 14 days.';
  if (draft.price_ngn !== null && (!Number.isFinite(draft.price_ngn) || draft.price_ngn < 0 || draft.price_ngn > 10_000_000)) return 'Enter a ticket price, or choose Free.';
  return '';
}
// Hearts on events use the advert hearts (kind "event"). Returns the new total.
export async function loveEvent(token:string, id:string, on:boolean):Promise<number> {
  const body = await call(`/adverts/event/${encodeURIComponent(id)}/love`, token, {method:on ? 'POST' : 'DELETE'});
  return Math.max(0, Number(body?.count) || 0);
}
