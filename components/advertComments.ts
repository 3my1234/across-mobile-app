import {API_URL} from './config';
import {fetchJSONWithTimeout} from './utils';

// TikTok-style comments on adverts: comments (newest first) and replies under each
// comment (oldest first), 20 at a time. Reading works signed out; signing in adds
// "mine", delete rights and hides people you blocked.
// likes: hearts (shown). my_vote: 1 heart, -1 thumbs-down, 0 none. Thumbs-down totals are
// never sent; low_rated says many more people disliked it, so it shows folded.
export type AdvertComment = {id:string;user_id:string;name:string;avatar_url:string;is_creator:boolean;body:string;reply_to_name?:string;replies:number;created_at:string;mine:boolean;can_delete:boolean;likes:number;my_vote:-1|0|1;low_rated:boolean};
// Adverts (products, services) and events share comments.
export type CommentKind = 'product'|'service'|'event';
export type CommentPage = {items:AdvertComment[];next:string;total?:number};
export const COMMENT_MAX = 500;

const headers = (token:string|null):Record<string,string> => token ? {Authorization:`Bearer ${token}`} : {};
const problem = (body:any, fallback:string) => typeof body?.error === 'string' ? body.error : typeof body?.message === 'string' ? body.message : fallback;
const offline = (error:unknown, fallback:string) => error instanceof Error && !/fetch|network|abort|timed? ?out/i.test(error.message) ? error.message : fallback;
const clean = (items:any):AdvertComment[] => Array.isArray(items) ? items.filter(item => item && typeof item.id === 'string' && typeof item.body === 'string').map(item => ({...item, replies:Math.max(0, Number(item.replies) || 0), likes:Math.max(0, Number(item.likes) || 0), my_vote:item.my_vote === 1 || item.my_vote === -1 ? item.my_vote : 0, low_rated:item.low_rated === true})) : [];

async function read(path:string, token:string|null, cursor:string):Promise<CommentPage> {
  const url = `${API_URL}/api/v1${path}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`;
  try {
    const {response, body} = await fetchJSONWithTimeout(url, {headers:headers(token), cache:'no-store'}, 12000);
    if (!response.ok) throw Error(problem(body, 'Comments did not load. Tap to try again.'));
    return {items:clean(body.items), next:typeof body.next_cursor === 'string' ? body.next_cursor : '', total:typeof body.total === 'number' ? body.total : undefined};
  } catch (error) { throw Error(offline(error, 'No connection. Tap to try again.')); }
}

export const advertComments = (token:string|null, kind:CommentKind, id:string, cursor = '') => read(`/adverts/${kind}/${encodeURIComponent(id)}/comments`, token, cursor);
export const commentReplies = (token:string|null, commentID:string, cursor = '') => read(`/adverts/comments/${encodeURIComponent(commentID)}/replies`, token, cursor);

// Posting is not retried by itself: a retry on a weak network could post twice. The
// text stays in the box when it fails, so sending again is one tap.
export async function postAdvertComment(token:string, kind:CommentKind, id:string, body:string, replyTo = ''):Promise<{comment:AdvertComment;total:number}> {
  try {
    const result = await fetchJSONWithTimeout(`${API_URL}/api/v1/adverts/${kind}/${encodeURIComponent(id)}/comments`, {method:'POST', headers:{...headers(token), 'Content-Type':'application/json'}, body:JSON.stringify({body:body.trim(), reply_to:replyTo})}, 15000);
    if (!result.response.ok) throw Error(problem(result.body, 'Your comment did not post. Please try again.'));
    const [comment] = clean([result.body.comment]);
    if (!comment) throw Error('Your comment did not post. Please try again.');
    return {comment, total:Math.max(0, Number(result.body.total) || 0)};
  } catch (error) { throw Error(offline(error, 'No connection. Your comment is still in the box; send it again when you are back online.')); }
}

async function send(path:string, token:string, method:'POST'|'DELETE', payload?:object) {
  try {
    const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1${path}`, {method, headers:{...headers(token), 'Content-Type':'application/json'}, body:payload ? JSON.stringify(payload) : undefined}, 15000);
    if (!response.ok) throw Error(problem(body, 'That did not work. Please try again.'));
  } catch (error) { throw Error(offline(error, 'No connection. Check your internet and try again.')); }
}
export const removeAdvertComment = (token:string, commentID:string) => send(`/adverts/comments/${encodeURIComponent(commentID)}`, token, 'DELETE');
export const reportAdvertComment = (token:string, commentID:string, reason:string) => send(`/adverts/comments/${encodeURIComponent(commentID)}/report`, token, 'POST', {reason});
// Heart (1), thumbs-down (-1) or take the vote back (0). Returns the new heart count.
export async function voteComment(token:string, commentID:string, vote:-1|0|1):Promise<number> {
  try {
    const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/adverts/comments/${encodeURIComponent(commentID)}/vote`, {method:'POST', headers:{...headers(token), 'Content-Type':'application/json'}, body:JSON.stringify({vote})}, 15000);
    if (!response.ok) throw Error(problem(body, 'That did not work. Please try again.'));
    return Math.max(0, Number(body?.likes) || 0);
  } catch (error) { throw Error(offline(error, 'No connection. Check your internet and try again.')); }
}
export const blockCommenter = (token:string, userID:string) => send(`/chat/blocks/${encodeURIComponent(userID)}`, token, 'POST');

// "2m", "5h", "3d", then a date, like TikTok.
export function commentAge(iso:string, now = Date.now()) {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return '';
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 60) return 'now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)}d`;
  return new Date(at).toLocaleDateString([], {day:'numeric', month:'short'});
}
