export type ProviderAccount = {
  id: string; business_name: string; verification_status: string; verification_notes?: string;
  is_active: boolean; is_driver?: boolean; is_flight_seller?: boolean; transport_role?: '' | 'driver' | 'rider'; contact_email?: string; contact_phone?: string;
  can_sell_products?: boolean; can_offer_services?: boolean;
  description?: string; website_url?: string; address_line?: string; city?: string; state?: string; country_code?: string;
  provider_identity?: {id?:string; name:string; avatar_url?:string; banner_url?:string; verified:boolean; paid_active?:boolean; tier?:''|'bronze'|'silver'|'gold'|'diamond'; label?:string};
  subscription?: {status: string; current_period_end?: string; billing_mode?: string; billing_provider?: 'flutterwave' | 'google_play' | 'free_month' | 'free_launch'; launch_access_active?: boolean; launch_ends_at?: string | null};
};
export const verificationKinds = [
  ['government_id', 'Government ID'], ['business_registration', 'Business registration'],
  ['professional_license', 'Professional qualification'], ['property_authority', 'Property authority'],
  ['address_proof', 'Proof of address'], ['drivers_license', 'Driver licence'],
  ['driver_vehicle', 'Car / vehicle'], ['driver_plate', 'Plate number'],
  ['driver_face', 'Clear face photo (shown to customers)'],
  ['vehicle_registration', 'Vehicle registration / licence'], ['vehicle_insurance', 'Vehicle insurance'],
  ['roadworthiness', 'Roadworthiness certificate'], ['driver_lasrra', 'Lagos LASRRA card'], ['driver_lasdri', 'Lagos LASDRI card'],
  ['cac_certificate', 'CAC certificate'], ['ncaa_licence', 'NCAA licence'], ['iata_certificate', 'IATA accreditation'], ['nanta_certificate', 'NANTA membership'],
] as const;
export const driverPhotoKinds = ['drivers_license', 'driver_face', 'driver_vehicle', 'driver_plate', 'vehicle_registration', 'vehicle_insurance', 'roadworthiness', 'driver_lasrra', 'driver_lasdri'];
export const driverExpiryKinds = ['drivers_license', 'vehicle_insurance', 'roadworthiness'];
// Flight sellers: the NCAA licence (or an airline's NCAA AOC) is renewed, so its expiry date is needed.
export const flightExpiryKinds = ['ncaa_licence'];
export const flightPaperKinds = ['cac_certificate', 'ncaa_licence', 'iata_certificate', 'nanta_certificate'];
export const flightVerificationChecklist = () => [
  {kind:'government_id',label:'Government ID of the owner or manager',group:'Identity',icon:'card-outline',required:true,help:'Must upload. A clear photo of a NIN slip, international passport, voter card or driver licence. Only our team sees this.'},
  {kind:'cac_certificate',label:'CAC certificate',group:'Business',icon:'business-outline',required:true,help:'Must upload. Your business registration certificate from the Corporate Affairs Commission (BN or RC number). Only our team sees this.'},
  {kind:'ncaa_licence',label:'NCAA licence',group:'Business',icon:'airplane-outline',required:true,help:'Must upload, with its expiry date. Your NCAA travel agency licence. An airline uploads its NCAA Air Operator Certificate (AOC) here. Only our team sees this.'},
  {kind:'iata_certificate',label:'IATA accreditation',group:'Business',icon:'ribbon-outline',required:true,help:'Must upload. Your IATA accreditation certificate showing your IATA number. Airlines sell tickets only through accredited agents. Only our team sees this.'},
  {kind:'nanta_certificate',label:'NANTA membership',group:'Optional',icon:'people-outline',required:false,help:'Optional. Your National Association of Nigeria Travel Agencies membership certificate.'},
];
export function requiredDriverDocuments(provider: Pick<ProviderAccount, 'country_code' | 'state'>) {
  return ['drivers_license', 'driver_face', 'driver_vehicle', 'driver_plate', 'vehicle_registration'];
}
export type VerificationDocument = {id:string;document_type:string;status:string;review_notes?:string;expires_on?:string;created_at?:string};
export const verificationChecklist = (driver:boolean,legacy=false) => (driver ? [
  {kind:'drivers_license',label:'Driver licence',group:'Identity',icon:'card-outline',help:'Must upload. Your driver licence also counts as your ID, so upload it once. It must not be expired.'},
  {kind:'driver_face',label:'Photo of your face',group:'Identity',icon:'person-outline',help:'Must upload. A clear photo of your own face, like a passport photo (no sunglasses or face cover). Customers will see it after approval.'},
  {kind:'driver_vehicle',label:'Photo of your car or motorcycle',group:'Vehicle',icon:'car-outline',help:'Must upload. The exact car or motorcycle you will use. Customers will see it after approval.'},
  {kind:'driver_plate',label:'Photo of your plate number',group:'Vehicle',icon:'ellipsis-horizontal-circle-outline',help:'Must upload. A clear photo of the number plate. Customers will see it after approval.'},
  {kind:'vehicle_registration',label:'Vehicle papers (registration)',group:'Vehicle',icon:'document-text-outline',help:'Must upload. The registration papers for the same vehicle and plate. Only our team sees this.'},
] : [{kind:'government_id',label:'Government ID',group:'Identity',icon:'card-outline',help:'Must upload. A clear photo of your NIN slip, international passport, voter card or driver licence. Only our team sees this.'}]).filter(row=>!driver||!legacy||['drivers_license','driver_vehicle','driver_plate'].includes(row.kind));
export function latestVerificationDocument(documents:VerificationDocument[],kind:string) {
  return documents.filter(document=>document.document_type===kind).sort((a,b)=>(b.created_at||'').localeCompare(a.created_at||'') || (a.created_at&&b.created_at?b.id.localeCompare(a.id):0))[0];
}
export function verificationDocumentStatus(document:VerificationDocument|undefined,kind:string,now=Date.now(),legacy=false) {
  if(!document)return {label:'Not uploaded yet',tone:'danger' as const,submitted:false};
  const expired=!legacy&&!!document.expires_on && document.expires_on<new Date(now).toISOString().slice(0,10);
  if(expired || (!legacy&&(kind==='drivers_license'||kind==='ncaa_licence')&&document.status==='approved'&&!document.expires_on))return {label:expired?'Expired - upload a new one':'Please upload again',tone:'danger' as const,submitted:false};
  if(document.status==='approved')return {label:'Approved',tone:'success' as const,submitted:true};
  if(document.status==='pending')return {label:'Being checked',tone:'pending' as const,submitted:true};
  return {label:'Please upload again',tone:'danger' as const,submitted:false};
}
export function identityVerificationDocument(documents:VerificationDocument[]) {
  const choices=['government_id','drivers_license'].map(kind=>latestVerificationDocument(documents,kind)).filter((document):document is VerificationDocument=>!!document);
  return choices.find(document=>verificationDocumentStatus(document,document.document_type).label==='Approved') || choices.find(document=>document.status==='pending') || choices[0];
}
export function verificationExpiryError(kind: string, value: string, now = Date.now(),legacy=false) {
  if (!value.trim()) return (!legacy&&driverExpiryKinds.includes(kind))||flightExpiryKinds.includes(kind) ? 'Enter the expiry date printed on this document.' : '';
  const date = Date.parse(value.trim() + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.trim()) || !Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== value.trim() || date < Math.floor(now / 86400000) * 86400000) return 'Enter a current expiry date as YYYY-MM-DD.';
  return '';
}
export function hasPaidProviderAccess(provider: ProviderAccount, now = Date.now()) {
  const end = Date.parse(provider.subscription?.current_period_end || '');
  return provider.subscription?.status === 'active' && Number.isFinite(end) && end > now;
}
// The one-time free Gold month every approved provider gets. It is not a payment.
export function isFreeMonth(provider: ProviderAccount, now = Date.now()) {
  return provider.subscription?.billing_provider === 'free_month' && hasPaidProviderAccess(provider, now);
}
// The free launch: every approved business lists free until the owner opens paid plans.
export function isFreeLaunch(provider: ProviderAccount, now = Date.now()) {
  return provider.subscription?.billing_provider === 'free_launch' && hasPaidProviderAccess(provider, now);
}
// Nothing is sold during the free launch, except in its last week so a business can choose its next plan.
export function plansPaused(provider: ProviderAccount, now = Date.now()) {
  if (!provider.subscription?.launch_access_active) return false;
  const end = Date.parse(provider.subscription.launch_ends_at || '');
  return !Number.isFinite(end) || end - now > 7 * 86400000;
}
// A plan the provider actually paid for (the free month and the free launch do not count).
export function hasBoughtPlan(provider: ProviderAccount, now = Date.now()) {
  return hasPaidProviderAccess(provider, now) && !isFreeMonth(provider, now) && !isFreeLaunch(provider, now);
}
export function planDaysLeft(provider: ProviderAccount, now = Date.now()) {
  const end = Date.parse(provider.subscription?.current_period_end || '');
  return Number.isFinite(end) ? Math.max(0, Math.ceil((end - now) / 86400000)) : 0;
}
export function verificationImageError(mime: string, bytes: number) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) return 'Choose a JPG, PNG or WebP photo.';
  if (!Number.isFinite(bytes) || bytes <= 0 || bytes > 10 * 1024 * 1024) return 'Choose a clear photo no larger than 10 MB.';
  return '';
}
export function verificationFileError(kind: string, mime: string, bytes: number) {
  if (driverPhotoKinds.includes(kind)) return verificationImageError(mime, bytes);
  if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(mime)) return 'Choose a PDF, JPG, PNG or WebP document.';
  if (!Number.isFinite(bytes) || bytes <= 0 || bytes > 10 * 1024 * 1024) return 'Choose a document no larger than 10 MB.';
  return '';
}
export function privateDocumentPreviewURL(raw: string) {
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('A secure document preview is unavailable. Refresh and retry.');
  return url.href;
}
export function nativeProviderView(route: string) {
  const query = new URLSearchParams(route);
  const view = query.get('view') || 'overview';
  // Reject malformed or ambiguous destinations instead of showing unrelated data.
  if (query.has('ticket') && (view !== 'support' || !validProviderID(query.get('ticket')))) return 'legacy';
  if (view === 'support' && ['conversation', 'shared', 'hall'].some(key => query.has(key))) return 'legacy';
  if (['conversation', 'shared', 'hall'].some(key => query.has(key))) return ['conversation', 'shared', 'hall'].every(key => !query.has(key) || validProviderID(query.get(key))) ? 'messages' : 'legacy';
  if (['event', 'notification'].some(key => query.has(key) && !validProviderID(query.get(key)))) return 'legacy';
  if (query.has('listing') && (!['products','listings'].includes(view) || !validProviderID(query.get('listing')))) return 'legacy';
  if (query.has('request') && (view !== 'requests' || !validProviderID(query.get('request')))) return 'legacy';
  return ['overview', 'notifications', 'profile', 'verification', 'subscription', 'jobs', 'products', 'listings', 'messages', 'support', 'driver', 'requests', 'merchant-orders', 'events', 'more', 'catalog'].includes(view) ? view : 'legacy';
}
export function providerRouteContext(route: string) {
  const query = new URLSearchParams(route), id = (key: string) => validProviderID(query.get(key)) ? query.get(key)! : '';
  return {event: id('event'), notification: id('notification'), request: id('request'), listing: id('listing')};
}
export function providerSupportTicket(route: string) {
  if (nativeProviderView(route) !== 'support') return undefined;
  const value = new URLSearchParams(route).get('ticket');
  return validProviderID(value) ? value! : undefined;
}
const validProviderID = (value: string | null) => Boolean(value && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value));
export function providerMessageDestination(route: string) {
  const query = new URLSearchParams(route), id = (key: string) => validProviderID(query.get(key)) ? query.get(key)! : '';
  return {conversation: id('shared') || id('conversation'), hall: id('hall'), event: id('event'), mode: id('hall') || query.get('mode') === 'town-hall' ? 'town-hall' as const : 'chats' as const};
}
