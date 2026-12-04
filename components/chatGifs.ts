import {API_URL} from './config';
import {fetchJSONWithTimeout} from './utils';

// A GIF from GIPHY, as ATL's server returns it. It is shown from GIPHY's own links.
export type ChatGif = {id:string;title:string;url:string;webp?:string;width:number;height:number};
export type GifPage = {available:boolean;items:ChatGif[];nextOffset:number};

const valid = (item:any):item is ChatGif => typeof item?.id === 'string' && typeof item.url === 'string' && /^https:\/\//.test(item.url) && Number(item.width) > 0 && Number(item.height) > 0;

// Searches GIFs through ATL (an empty search shows trending GIFs).
export async function searchGifs(token:string, query:string, offset = 0):Promise<GifPage> {
  const params = new URLSearchParams({q:query.trim().slice(0, 50), offset:String(offset)});
  const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/chat/gifs?${params}`, {headers:{Authorization:`Bearer ${token}`}, cache:'no-store'}, 10000);
  if (!response.ok) throw Error(typeof body?.message === 'string' ? body.message : 'GIFs did not load. Please try again.');
  return {available:body?.available !== false, items:Array.isArray(body?.items) ? body.items.filter(valid) : [], nextOffset:Number(body?.next_offset) || 0};
}

export function gifSource(gif:ChatGif) {return gif.webp || gif.url;}
