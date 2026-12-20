// Links that open one advert: https://atlxpres.com/a/p/<id> for a product and
// /a/s/<id> for a service. With the app installed, Android opens the app straight
// on the advert; without it, the link shows a web page with the photo, price and a
// button to get ATL Xpres from Google Play.
export const SHARE_ORIGIN = 'https://atlxpres.com';
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type AdvertTarget = {kind:'product'|'service'; id:string};
export function advertLink(kind:'product'|'service', id:string) {
  return `${SHARE_ORIGIN}/a/${kind === 'product' ? 'p' : 's'}/${encodeURIComponent(id)}`;
}
export function advertLinkTarget(raw:string|null|undefined):AdvertTarget|null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.username || u.password) return null;
    let path = '';
    if (u.protocol === 'https:' && ['atlxpres.com', 'www.atlxpres.com'].includes(u.hostname)) path = u.pathname;
    else if (u.protocol === 'across:' && u.hostname === 'a') path = '/a' + u.pathname;
    const parts = path.replace(/\/+$/, '').split('/');
    if (parts.length !== 4 || parts[1] !== 'a' || !['p', 's'].includes(parts[2]) || !ID.test(parts[3])) return null;
    return {kind:parts[2] === 'p' ? 'product' : 'service', id:parts[3].toLowerCase()};
  } catch { return null; }
}
export function priceLabel(price:number|null|undefined, currency:string, mode?:string) {
  if (price === null || price === undefined || mode === 'quote') return 'Ask for the price';
  return `${mode === 'from' ? 'From ' : ''}${currency} ${Number(price).toLocaleString('en-NG')}`;
}
export function advertShareMessage(kind:'product'|'service', id:string, title:string, price:string) {
  return `${title} (${price}) on ATL Xpres: ${advertLink(kind, id)}`;
}
// Events: https://atlxpres.com/a/e/<id>. Same /a/ prefix, so the app's existing link
// settings already open it; the website shows the poster, date and venue otherwise.
export function eventLink(id:string) { return `${SHARE_ORIGIN}/a/e/${encodeURIComponent(id)}`; }
export function eventLinkTarget(raw:string|null|undefined):string|null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.username || u.password) return null;
    let path = '';
    if (u.protocol === 'https:' && ['atlxpres.com', 'www.atlxpres.com'].includes(u.hostname)) path = u.pathname;
    else if (u.protocol === 'across:' && u.hostname === 'a') path = '/a' + u.pathname;
    const parts = path.replace(/\/+$/, '').split('/');
    return parts.length === 4 && parts[1] === 'a' && parts[2] === 'e' && ID.test(parts[3]) ? parts[3].toLowerCase() : null;
  } catch { return null; }
}
