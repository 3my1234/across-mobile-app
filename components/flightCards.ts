import {API_URL} from './config';
import {fetchJSONWithTimeout} from './utils';

export type FlightType = 'local' | 'international';
export type FlightRoute = {id: string; flight_type: FlightType; from_city: string; to_city: string; price: number; discount_price?: number | null; is_active?: boolean; currency_code: string};
export type FlightDetails = Omit<FlightRoute, 'id' | 'is_active'> & {route_id?: string; travel_date: string; passengers: number};
export type FlightRequest = {request_id: string; status: string; note?: string; flight: FlightDetails};
export type FlightDraft = {flight_type: FlightType; from_city: string; to_city: string; price: string; discount_price: string; is_active: boolean};

// The same rule as the server: only these services keep flight prices.
export function isFlightService(category = '', title = '') {
  return /(^|[^a-z])(flights?|airlines?|airways|air tickets?|travel agenc(y|ies))([^a-z]|$)/i.test(`${category} ${title}`);
}
export function flightMoney(value: number, currency = 'NGN') {
  const amount = Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return currency === 'NGN' ? `₦${amount}` : `${currency} ${amount}`;
}
export const flightPrice = (route: {price: number; discount_price?: number | null}) => route.discount_price ? route.discount_price : route.price;
export const flightTypeLabel = (type: FlightType) => type === 'local' ? 'Local flight' : 'International flight';
export const flightStatusLabel = (status: string) => ({pending: 'Waiting for an answer', accepted: 'Available', rejected: 'Not available', completed: 'Done', cancelled: 'Cancelled'}[status] || status);

// The person's own city first, then local flights, then by name.
let home = '';
let homeName = '';
export function setFlightHome(city = '') {homeName = city.trim(); home = homeName.toLowerCase();}
export const flightHome = () => homeName;
export type FlightOffer = FlightRoute & {listing_id: string; listing_title: string; provider_id?: string; provider_identity?: import('./ProviderIdentity').ProviderIdentityData};
export function sortFlights(routes: FlightRoute[], city = home) {
  const near = (route: FlightRoute) => city && (route.from_city.toLowerCase().includes(city) || city.includes(route.from_city.toLowerCase())) ? 0 : 1;
  return [...routes].sort((a, b) => near(a) - near(b) || (a.flight_type === b.flight_type ? 0 : a.flight_type === 'local' ? -1 : 1) || a.from_city.localeCompare(b.from_city) || a.to_city.localeCompare(b.to_city));
}

const amount = (text: string) => {const clean = text.replace(/[\s,₦]/g, ''); return /^\d+(\.\d{1,2})?$/.test(clean) ? Number(clean) : NaN;};
export function flightPayload(draft: FlightDraft) {
  const from = draft.from_city.trim().replace(/\s+/g, ' '), to = draft.to_city.trim().replace(/\s+/g, ' ');
  if (from.length < 2) throw Error('Write where the flight leaves from.');
  if (to.length < 2) throw Error('Write where the flight goes to.');
  if (/\d/.test(from + to)) throw Error('Write only the name of the place, without numbers.');
  if (from.toLowerCase() === to.toLowerCase()) throw Error('The two places must be different.');
  const price = amount(draft.price);
  if (!(price >= 1)) throw Error('Write the price, for example 140000.');
  const discount = draft.discount_price.trim() ? amount(draft.discount_price) : null;
  if (discount !== null && !(discount >= 1)) throw Error('Write the discount price, or leave it empty.');
  if (discount !== null && discount >= price) throw Error('The discount price must be lower than the normal price.');
  return {flight_type: draft.flight_type, from_city: from, to_city: to, price, discount_price: discount, is_active: draft.is_active};
}

const two = (n: number) => String(n).padStart(2, '0');
export const dayKey = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function dayLabel(key: string) {const [y, m, d] = key.split('-').map(Number); return months[m - 1] ? `${d} ${months[m - 1]} ${y}` : key;}
export const monthLabel = (year: number, month: number) => `${months[month]} ${year}`;
// Weeks of one month (Monday first); null cells pad the edges.
export function monthDays(year: number, month: number): (number | null)[] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7, count = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({length: count}, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  return cells;
}

// Never show a technical network message to a person.
const reach: typeof fetchJSONWithTimeout = (...args) => fetchJSONWithTimeout(...args).catch(() => {throw Error('No connection. Check your internet and try again.');});
export async function loadFlights(listing: string): Promise<FlightRoute[]> {
  const {response, body} = await reach(`${API_URL}/api/v1/marketplace/listings/${encodeURIComponent(listing)}/flights`, {cache: 'no-store'}, 12000);
  // A server without flight cards simply has none; chat still works.
  if (response.status === 404) return [];
  if (!response.ok) throw Error('The flights did not load. Please try again.');
  return (Array.isArray(body.items) ? body.items : []).filter((item: FlightRoute) => item && typeof item.id === 'string' && typeof item.from_city === 'string' && Number(item.price) > 0);
}
export async function searchFlights(from = '', to = '', type: FlightType | '' = ''): Promise<FlightOffer[]> {
  const query = new URLSearchParams();
  if (from.trim()) query.set('from', from.trim().slice(0, 60));
  if (to.trim()) query.set('to', to.trim().slice(0, 60));
  if (type) query.set('type', type);
  const {response, body} = await reach(`${API_URL}/api/v1/marketplace/flights?${query}`, {cache: 'no-store'}, 12000);
  if (response.status === 404) return [];
  if (!response.ok) throw Error('The flights did not load. Please try again.');
  return (Array.isArray(body.items) ? body.items : []).filter((item: FlightOffer) => item && typeof item.id === 'string' && typeof item.listing_id === 'string' && Number(item.price) > 0);
}
export async function requestFlight(token: string, listing: string, input: {route: string; date: string; passengers: number; note: string; key: string}): Promise<{id: string; conversation_id: string}> {
  const {response, body} = await reach(`${API_URL}/api/v1/marketplace/listings/${encodeURIComponent(listing)}/requests`, {method: 'POST', headers: {Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'},
    body: JSON.stringify({request_type: 'booking', flight_route_id: input.route, travel_date: input.date, party_size: input.passengers, message: input.note.trim(), idempotency_key: input.key})}, 15000);
  if (!response.ok) throw Error(typeof body?.message === 'string' && body.message ? body.message : 'Your request did not send. Please try again.');
  if (!body?.id) throw Error('Your request did not send. Please try again.');
  return {id: body.id, conversation_id: body.conversation_id || ''};
}
