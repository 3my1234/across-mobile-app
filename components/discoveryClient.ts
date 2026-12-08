import * as Crypto from 'expo-crypto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {API_URL} from './config';
import {fetchJSONWithTimeout, mapProduct} from './utils';
import type {Product} from './types';
import type {ProviderIdentityData} from './ProviderIdentity';
export type DiscoveryCard = {kind:'product'|'service';id:string;provider_id:string;provider_name?:string;provider_identity?:ProviderIdentityData;title:string;categories:string[];city:string;image_urls:string[];video_urls?:string[];price:number|null;price_mode?:string;compare_at_price?:number;currency:string;placement:'similar'|'recommended'|'promoted'|'following';label?:string;receipt:string;video_autoplay?:boolean;stats?:import('./advertStats').AdvertStats;followers?:number;following?:boolean};
type Context = {owner:string|null;country:string;state?:string;city?:string;search?:string;kind?:'product'|'service';sourceKind?:'product'|'service';sourceID?:string};
type Feed = {similar:DiscoveryCard[];recommended:DiscoveryCard[];promoted:DiscoveryCard[]};
const feeds=new Map<string,{at:number;value:Feed}>(), flights=new Map<string,Promise<Feed>>();
const feedFreshMS=60000,feedRetainMS=5*60000;
function feedKey(context:Context){return JSON.stringify([context.country,context.state||'',context.city||'',context.search?.trim().slice(0,100)||'',context.kind||'',context.sourceKind||'',context.sourceID||'',topics.join(' ')]);}
export function cachedDiscoveryFeed(context:Context):Feed|null {
 discoverySession(context.owner);const entry=feeds.get(feedKey(context));
 return entry&&Date.now()-entry.at<feedRetainMS?entry.value:null;
}
// Listings already on this phone for the same place and kind, whatever the interests were.
// They fill a page at once on a slow connection while the fresh list loads.
export function recentDiscoveryFeed(context:Context):Feed|null {
 discoverySession(context.owner);const wanted=JSON.parse(feedKey(context)).slice(0,-1).join('|');
 let best:{at:number;value:Feed}|null=null;
 for(const [key,entry] of feeds)if(Date.now()-entry.at<30*60000&&(!best||entry.at>best.at)&&JSON.parse(key).slice(0,-1).join('|')===wanted)best=entry;
 return best?best.value:null;
}
let actor:string|null|undefined, session='', topics:string[]=[], pending: {receipt:string;type:string;visible_ms?:number;watched_ms?:number}[]=[], timer:ReturnType<typeof setTimeout>|undefined, sending=false, epoch=0, navigation=0;
const seen = new Set<string>();
const recentlyVisible=new Map<string,number>();
const attribution=new Map<string,DiscoveryCard>();
// Interests (categories of listings a person opened or contacted) persist per
// account on this phone, so recommendations survive app restarts. Storage is
// best-effort: if it is unavailable, recommendations use this session only.
const topicLimit=8;
// Keyed by the account id inside the session token (stable across token refresh);
// only a short hash is stored, never the token.
function accountOf(owner:string){
 if(typeof atob!=='function')return owner;
 // ATL tokens are payload.signature (unpadded base64url); standard JWTs put claims second.
 for(const part of owner.split('.').slice(0,2)){try{const b64=part.replace(/-/g,'+').replace(/_/g,'/');const claims=JSON.parse(atob(b64+'='.repeat((4-b64.length%4)%4)));if(claims&&(claims.sub||claims.user_id))return String(claims.sub||claims.user_id);}catch{/* try the next part */}}
 return owner;
}
const topicKey=(owner:string|null)=>'atl:discovery-topics:'+(owner?Array.from(accountOf(owner)).reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261).toString(36):'guest');
// A short per-account label for things remembered on this phone; never the token itself.
export const accountTag=(owner:string|null)=>topicKey(owner).split(':').pop()||'guest';
function storage(){const s=AsyncStorage as unknown as {getItem?:(k:string)=>Promise<string|null>;setItem?:(k:string,v:string)=>Promise<void>};return typeof s?.getItem==='function'&&typeof s?.setItem==='function'?s as {getItem:(k:string)=>Promise<string|null>;setItem:(k:string,v:string)=>Promise<void>}:null;}
function mergeTopics(first:string[],second:string[]){return Array.from(new Set([...first,...second].map(v=>String(v).trim().slice(0,40)).filter(Boolean))).slice(0,topicLimit);}
function loadTopics(owner:string|null){
 const s=storage();if(!s)return;
 void s.getItem(topicKey(owner)).then(raw=>{
  if(actor!==owner||!raw)return;
  const saved=JSON.parse(raw);
  if(Array.isArray(saved)){const before=topics.join(' ');topics=mergeTopics(topics,saved.filter(v=>typeof v==='string'));if(topics.join(' ')!==before)feeds.clear();}
 }).catch(()=>{});
}
export function discoverySession(owner:string|null) {
  if(actor!==owner){actor=owner;session=Crypto.randomUUID();topics=[];pending=[];seen.clear();attribution.clear();recentlyVisible.clear();feeds.clear();flights.clear();epoch++;navigation++;if(timer)clearTimeout(timer);timer=undefined;loadTopics(owner);}
  return session;
}
export function rememberDiscoveryTopics(owner:string|null,values:string[]) {
 discoverySession(owner);topics=mergeTopics(values,topics);
 const s=storage();if(s)void s.setItem(topicKey(owner),JSON.stringify(topics)).catch(()=>{});
}
export function discoveryFeed(context:Context,force=false):Promise<Feed> {
 discoverySession(context.owner);const key=feedKey(context),version=epoch,entry=feeds.get(key);
 if(!force&&entry&&Date.now()-entry.at<feedFreshMS)return Promise.resolve(entry.value);
 const current=flights.get(key);if(current)return current;
 const request=loadDiscoveryFeed(context).then(value=>{if(epoch===version){feeds.delete(key);feeds.set(key,{at:Date.now(),value});while(feeds.size>24)feeds.delete(feeds.keys().next().value!);}return value;}).finally(()=>{if(flights.get(key)===request)flights.delete(key);});
 flights.set(key,request);return request;
}
async function loadDiscoveryFeed(context:Context):Promise<Feed> {
 const query=new URLSearchParams({country_code:context.country,state:context.state||'',city:context.city||'',session:discoverySession(context.owner),interests:topics.join(' ').slice(0,240)});
 for(const [key,at]of recentlyVisible){if(Date.now()-at>20*60*1000)recentlyVisible.delete(key);}
 if(recentlyVisible.size)query.set('recent',Array.from(recentlyVisible.keys()).slice(-24).join(','));
 if(context.search?.trim())query.set('search',context.search.trim().slice(0,100));
 if(context.kind)query.set('kind',context.kind);
 if(context.kind&&!context.sourceID)query.set('promoted_limit','12');
 if(context.sourceID){query.set('source_id',context.sourceID);query.set('source_kind',context.sourceKind||'product');}
 const {response,body}=await fetchJSONWithTimeout(`${API_URL}/api/v1/discovery?${query}`,{cache:'no-store',headers:viewerHeaders(context.owner)},10000);
 // The listing being viewed may be off (a driver who is offline): that is not a failure,
 // there is just nothing related to it.
 if(context.sourceID&&response.status===404)return {similar:[],recommended:[],promoted:[]};
 if(!response.ok)throw Error('This did not load. Please try again.');
 const valid=(list:unknown)=>Array.isArray(list)?list.filter((item:any)=>['product','service'].includes(item?.kind)&&typeof item.id==='string'&&typeof item.receipt==='string'&&Array.isArray(item.image_urls)):[];
 return {similar:valid(body.similar) as DiscoveryCard[],recommended:valid(body.recommended) as DiscoveryCard[],promoted:valid(body.promoted) as DiscoveryCard[]};
}
// Queue only genuine UI events. Serving a feed does not enqueue impressions.
// No private chat text, account identifiers or raw history is sent/stored.
export function recordDiscovery(card:DiscoveryCard,type:'impression'|'click'|'detail_open'|'contact_tap'|'view',visibleMS?:number) {
 // Saved adverts open without a feed receipt; there is nothing to measure for them.
 if(!card.receipt)return;
 if(type==='impression'&&(!visibleMS||visibleMS<1000))return;
 if(type==='impression'){recentlyVisible.delete(card.kind+':'+card.id);recentlyVisible.set(card.kind+':'+card.id,Date.now());if(recentlyVisible.size>24)recentlyVisible.delete(recentlyVisible.keys().next().value!);}
 const key=card.receipt+':'+type;if(seen.has(key))return;if(seen.size>=2000)seen.delete(seen.values().next().value!);seen.add(key);
 if(pending.length<100)pending.push({receipt:card.receipt,type,...(visibleMS?{visible_ms:visibleMS}:{})});
 if(!timer)timer=setTimeout(()=>{timer=undefined;void flushDiscovery();},1500);
}
// Cumulative watched video time for one ad card in this session. The server keeps
// the largest report, so resending a running total never double-counts.
export function recordDiscoveryWatch(card:DiscoveryCard,totalMS:number) {
 if(!card.receipt||!Number.isFinite(totalMS)||totalMS<1000)return;
 const ms=Math.min(Math.round(totalMS),30*60*1000);
 const existing=pending.find(item=>item.type==='video_watch'&&item.receipt===card.receipt);
 if(existing)existing.watched_ms=Math.max(existing.watched_ms||0,ms);else if(pending.length<100)pending.push({receipt:card.receipt,type:'video_watch',watched_ms:ms});
 if(!timer)timer=setTimeout(()=>{timer=undefined;void flushDiscovery();},1500);
}
export async function flushDiscovery() {
 if(sending||!pending.length)return;sending=true;const version=epoch,batch=pending.splice(0,25);
 try{await fetchJSONWithTimeout(`${API_URL}/api/v1/discovery/events`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({events:batch})},8000);}catch{/* Metrics must never block browsing or replay customer actions. */}
 finally{sending=false;if(version===epoch&&pending.length&&!timer)timer=setTimeout(()=>{timer=undefined;void flushDiscovery();},1500);}
}
// Details are refreshed from the existing public endpoints. A discovery card
// cannot fabricate prices, bypass visibility checks or create a second chat.
export async function openDiscovery(card:DiscoveryCard,destination:{country:string;state?:string;city?:string},onProduct:(product:Product)=>void,onService:(id:string)=>void) {
 const version=epoch,request=++navigation;recordDiscovery(card,'click');attribution.set(card.kind+':'+card.id,card);if(attribution.size>40)attribution.delete(attribution.keys().next().value!);
 if(card.kind==='service'){onService(card.id);return;}
 const query=new URLSearchParams({country_code:destination.country,state:destination.state||'',city:destination.city||''});
 const {response,body}=await fetchJSONWithTimeout(`${API_URL}/api/v1/products/${encodeURIComponent(card.id)}?${query}`,{cache:'no-store'},10000);
 if(!response.ok)throw Error('This product is no longer available.');
 if(version!==epoch||request!==navigation)return;
 const product=mapProduct(body.product||body);if(product.id!==card.id)throw Error('This product did not open.');
 rememberDiscoveryTopics(actor??null,card.categories);recordDiscovery(card,'detail_open');onProduct(product);
}

export function recordDiscoveryDetail(owner:string|null,kind:'product'|'service',id:string,categories:string[]=[]) {rememberDiscoveryTopics(owner,categories);const card=attribution.get(kind+':'+id);if(card)recordDiscovery(card,'detail_open');}
export function recordDiscoveryContact(owner:string|null,kind:'product'|'service',id:string) {discoverySession(owner);const card=attribution.get(kind+':'+id);if(card?.categories?.length)rememberDiscoveryTopics(owner,card.categories);if(card)recordDiscovery(card,'contact_tap');}

// A signed-in person's feed learns from who they follow and what they loved or saved.
// The token only goes to our own API, as on every other signed-in request.
function viewerHeaders(owner:string|null):Record<string,string>{return owner?{Authorization:`Bearer ${owner}`}:{};}
// Bounded continuation for the sponsored viewer, with the same market/search scope.
// following: every post from businesses the person follows, newest first.
export async function discoverySponsoredPage(context:Context,after='',following=false) {
 discoverySession(context.owner);const version=epoch;
 if(following&&!context.owner)throw Error('Sign in to see businesses you follow.');
 const query=new URLSearchParams({country_code:context.country,state:context.state||'',city:context.city||'',kind:context.kind||'',session:discoverySession(context.owner),sponsored_viewer:'1',interests:topics.join(' ').slice(0,240)});
 if(following)query.set('following','1');
 if(after)query.set('sponsored_after',after);
 if(context.search?.trim())query.set('search',context.search.trim().slice(0,100));
 const {response,body}=await fetchJSONWithTimeout(`${API_URL}/api/v1/discovery?${query}`,{cache:'no-store',headers:viewerHeaders(context.owner)},10000);
 if(following&&response.status===401)throw Error('Please sign in again to see businesses you follow.');
 if(!response.ok)throw Error(following?'Posts from businesses you follow did not load.':'We could not load more adverts.');
 if(version!==epoch)throw Error('Please close the adverts and open them again.');
 // A backend predating viewer pagination has no cursor; retain the existing row.
 if(typeof body.sponsored_next!=='string')return {cards:[] as DiscoveryCard[],next:''};
 const cards=(Array.isArray(body.promoted)?body.promoted:[]).filter((item:any)=>(item?.kind==='product'||item?.kind==='service')&&(!context.kind||item.kind===context.kind)&&item.placement===(following?'following':'promoted')&&typeof item.id==='string'&&typeof item.receipt==='string'&&Array.isArray(item.image_urls)) as DiscoveryCard[];
 // A signed-in page says whether each business is followed; no mark means not followed.
 if(context.owner)for(const item of cards)item.following=item.following===true;
 return {cards,next:body.sponsored_next};
}
