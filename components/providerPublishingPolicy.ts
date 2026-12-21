export type PostPolicy = {post_limit: number; max_images: number; max_videos: number; max_video_seconds: number; max_provider_videos?: number; max_video_bytes?: number; video_uploads_paused?: boolean; daily_video_uploads?: number; daily_videos_used?: number; next_video_at?: string; next_video_message?: string; video_upload_mode?: "stream" | "storage"; town_hall: boolean; visibility: string};
export type ProviderPost = Record<string, any>;
// Empty Nigerian delivery coverage preserves the original country-wide offer.
// Other markets must still supply explicit destination prices.
export function defaultNigeriaDelivery(draft: ProviderPost) {
  return !(draft.delivery_areas || []).length && draft.currency_code === 'NGN' &&
    (draft.fulfillment_mode === 'merchant_cross_border' || draft.inventory_country_code === 'NG');
}
export function providerVideoPreviewURL(raw: string) {
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password) throw Error('We could not open this video. Refresh and try again.');
  return url.href;
}
export function deliveryAreaPayload(form: {country: string; state: string; city: string; currency: string; fee: string; itemPrice: string; primary: boolean; confirmed: boolean}, product: ProviderPost) {
  const country = form.country.trim().toUpperCase(), currency = form.currency.trim().toUpperCase();
  const state = form.state.trim().toLowerCase().replace(/\s+/g, ' '), city = form.city.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!/^[A-Z]{2}$/.test(country) || !/^[A-Z]{3}$/.test(currency) || city && !state || state.length > 100 || city.length > 100) throw Error('Use 2 letters for the country (NG) and 3 letters for the money type (NGN). If you enter a city, enter its state too.');
  const fee = Number(form.fee), price = form.primary ? product.local_selling_price : Number(form.itemPrice);
  if (!form.fee.trim() || !Number.isFinite(fee) || fee < 0 || !Number.isFinite(price) || price <= 0 || !form.primary && !form.itemPrice.trim()) throw Error('Enter the item price and the delivery fee. If delivery is free, type 0.');
  if (form.primary && currency !== product.currency_code) throw Error('This delivery area must use the same money type as your main price.');
  if (!form.primary && !form.confirmed) throw Error('Switch on the confirmation for this special price first.');
  if ((product.delivery_areas || []).length >= 20) throw Error('You can add up to 20 delivery areas only.');
  if ((product.delivery_areas || []).some((area: ProviderPost) => area.country_code?.toUpperCase() === country && String(area.state || '').trim().toLowerCase().replace(/\s+/g, ' ') === state && String(area.city || '').trim().toLowerCase().replace(/\s+/g, ' ') === city)) throw Error('You already added this area. Remove the old one first.');
  return {country_code: country, state, city, currency_code: currency, item_price: price, delivery_fee: fee, delivered_price: Math.round((price + fee) * 100) / 100, uses_primary_price: form.primary, independent_price_confirmed: !form.primary && form.confirmed};
}
export function editablePostSnapshot(kind: 'listings' | 'products', snapshot: ProviderPost, expectedID: string): ProviderPost {
  if (!snapshot || snapshot.id !== expectedID) throw new Error('Something went wrong. Refresh your list, then edit again.');
  if (kind === 'listings' && ['contact_email', 'contact_phone', 'attributes', 'media_urls'].some(key => !Object.prototype.hasOwnProperty.call(snapshot, key))) throw new Error('We could not load all the details of this service. Refresh or contact Support. Nothing has been changed.');
  if (snapshot.status === 'archived' || snapshot.moderation_status === 'archived') throw new Error('You already removed this. Refresh your list.');
  const editable = JSON.parse(JSON.stringify(snapshot));
  if (kind === 'listings' && !['fixed', 'from', 'quote'].includes(editable.attributes?.price_mode)) editable.attributes = {...editable.attributes, price_mode: editable.price == null ? 'quote' : 'fixed'};
  editable._retained_images = [...(kind === 'listings' ? editable.media_urls || [] : editable.image_urls || [])];
  editable._retained_videos = [...(kind === 'listings' ? editable.attributes?.video_urls || [] : editable.video_urls || [])];
  return editable;
}
export const postStatusLabels: Record<string, string> = {draft: 'Not sent yet', pending: 'Being checked', approved: 'Approved', rejected: 'Please fix', suspended: 'Stopped by us', archived: 'Removed'};
export const serviceTypes = ['hotel', 'short_let', 'car_rental', 'car_wash', 'mechanic', 'plumber', 'carpenter', 'fuel_station', 'food_vendor', 'artisan', 'shop_rental', 'property', 'land'];
export function postMediaError(policy: PostPolicy, images: string[], videos: string[], retainedImages: string[] = [], retainedVideos: string[] = []) {
  if (!Number.isInteger(policy.max_images) || policy.max_images < 1 || !Number.isInteger(policy.max_videos) || policy.max_videos < 0) return 'We could not check your plan. Refresh, then save again.';
  if (images.length < 1) return 'Add at least one clear photo.';
  if (images.length > policy.max_images && !(images.length <= retainedImages.length && images.every(url => retainedImages.includes(url)))) return `Your plan allows ${policy.max_images} photo(s) for each item. Remove some photos or choose a bigger plan.`;
  if (videos.length > policy.max_videos && !(videos.length <= retainedVideos.length && videos.every(url => retainedVideos.includes(url)))) return 'This is too many videos for your plan. Remove some videos or choose a bigger plan.';
  return '';
}
export function makeServiceDraft(provider: ProviderPost): ProviderPost {
  return {listing_type: 'artisan', title: '', description: '', category: '', contact_email: provider.contact_email || '', contact_phone: provider.contact_phone || '', address_line: provider.address_line || '', city: provider.city || '', state: provider.state || '', country_code: provider.country_code || 'NG', currency_code: 'NGN', pricing_unit: '', price: null, capacity: 1, media_urls: [], attributes: {price_mode: 'quote', price_notes: '', video_urls: []}, latitude: null, longitude: null, service_radius_km: 25, is_mobile_service: false, is_available_now: true};
}
export class PostDraftValidationError extends Error {
  constructor(public field: string, message: string) {super(message); this.name = 'PostDraftValidationError';}
}
export function postDraftErrors(kind: 'listings' | 'products', draft: ProviderPost, policy: PostPolicy, confirmed: boolean): Record<string, string> {
  try {validatePostDraft(kind, draft, policy, confirmed); return {};}
  catch (error) {return {[error instanceof PostDraftValidationError ? error.field : 'form']: error instanceof Error ? error.message : 'Please check what you entered.'};}
}
export function validatePostDraft(kind: 'listings' | 'products', draft: ProviderPost, policy: PostPolicy, confirmedLocation: boolean) {
  const media = postMediaError(policy, kind === 'listings' ? draft.media_urls || [] : draft.image_urls || [], kind === 'listings' ? draft.attributes?.video_urls || [] : draft.video_urls || [], draft._retained_images || [], draft._retained_videos || []);
  if (media) throw new PostDraftValidationError(media.toLowerCase().includes('video') ? 'videos' : 'images', media);
  for (const field of ['title', 'description']) if (!String(draft[field] || '').trim()) throw new PostDraftValidationError(field, field === 'title' ? 'Enter a name.' : 'Describe what you are selling or doing.');
  const lat = kind === 'listings' ? draft.latitude : draft.inventory_latitude, lon = kind === 'listings' ? draft.longitude : draft.inventory_longitude;
  if ((kind === 'listings' || draft.fulfillment_mode === 'merchant_local') && (!confirmedLocation || !Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180)) throw new PostDraftValidationError('location', 'Show where you are: tap "Use where I am now" or "Choose on map".');
  if (kind === 'listings') {
    if (!serviceTypes.includes(draft.listing_type)) throw new PostDraftValidationError('listing_type', 'Choose the type of service.');
    if (!String(draft.city || '').trim() || !String(draft.category || '').trim() || !String(draft.state || '').trim()) throw new PostDraftValidationError(!String(draft.category || '').trim() ? 'category' : !String(draft.city || '').trim() ? 'city' : 'state', 'Enter the type of service, city and state.');
    if (!/^[A-Z]{2}$/.test(draft.country_code)) throw new PostDraftValidationError('country_code', 'Country must be 2 letters. Type NG for Nigeria.');
    // The deployed list endpoint omits contacts. Never silently clear hidden fields on PATCH.
    if (draft.id && (!Object.prototype.hasOwnProperty.call(draft, 'contact_email') || !Object.prototype.hasOwnProperty.call(draft, 'contact_phone'))) throw new PostDraftValidationError('form', 'We could not load all the details of this service. Refresh and try again.');
    if (!Number.isInteger(draft.capacity) || draft.capacity < 1) throw new PostDraftValidationError('capacity', 'Enter how many customers you can serve at once, for example 1.');
    if (draft.price !== null && (!Number.isFinite(draft.price) || draft.price < 0)) throw new PostDraftValidationError('price', 'Enter the price using numbers only.');
    if (draft.attributes.price_mode === 'from' && !(draft.price > 0)) throw new PostDraftValidationError('price', 'The starting price must be more than 0.');
    if (draft.attributes.price_mode === 'fixed' && draft.price === null) throw new PostDraftValidationError('price', 'Enter your price.');
    if (draft.service_radius_km !== null && (!Number.isFinite(draft.service_radius_km) || draft.service_radius_km <= 0 || draft.service_radius_km > 500)) throw new PostDraftValidationError('service_radius_km', 'Distance must be more than 0 and not more than 500 km.');
  } else {
    if (!['merchant_local', 'merchant_cross_border'].includes(draft.fulfillment_mode)) throw new PostDraftValidationError('fulfillment_mode', 'Choose where your goods are.');
    if (draft.fulfillment_mode === 'merchant_local' ? draft.stock_state !== 'locally_available' : !['foreign_stock', 'import_on_demand'].includes(draft.stock_state)) throw new PostDraftValidationError('stock_state', 'Choose whether the goods are already abroad or bought after the customer orders.');
    if (!String(draft.inventory_location || '').trim()) throw new PostDraftValidationError('inventory_location', 'Enter the address or area where your goods are.');
    if (!Array.isArray(draft.category_path) || !draft.category_path.length || draft.category_path.some((part: unknown) => typeof part !== 'string' || !part.trim())) throw new PostDraftValidationError('category_path', 'Choose what kind of product this is.');
    if (!Array.isArray(draft.delivery_methods) || !draft.delivery_methods.length || draft.delivery_methods.some((method: string) => !['delivery', 'pickup'].includes(method))) throw new PostDraftValidationError('delivery_methods', 'Choose how the buyer will get it: delivery, pickup or both.');
    if (draft.compare_at_price !== null && (!Number.isFinite(draft.compare_at_price) || draft.compare_at_price <= draft.local_selling_price)) throw new PostDraftValidationError('compare_at_price', 'The old price must be higher than the price you are selling now.');
    if (!Number.isFinite(draft.local_selling_price) || draft.local_selling_price <= 0 || !Number.isInteger(draft.inventory_count) || draft.inventory_count < 0) throw new PostDraftValidationError(!Number.isFinite(draft.local_selling_price) || draft.local_selling_price <= 0 ? 'local_selling_price' : 'inventory_count', 'Enter the price and how many you have. Use numbers only.');
    if (!(draft.delivery_areas || []).length && !defaultNigeriaDelivery(draft)) throw new PostDraftValidationError('delivery_areas', 'Add at least one place you deliver to, and the delivery fee.');
    if (!/^[A-Z]{2}$/.test(draft.inventory_country_code) || !String(draft.inventory_city || '').trim()) throw new PostDraftValidationError(!/^[A-Z]{2}$/.test(draft.inventory_country_code) ? 'inventory_country_code' : 'inventory_city', 'Enter the city where your goods are, and 2 letters for the country (NG for Nigeria).');
    if (![draft.handling_time_hours, draft.delivery_min_days, draft.delivery_max_days].every(Number.isInteger) || draft.handling_time_hours < 0 || draft.delivery_min_days < 0 || draft.delivery_max_days < draft.delivery_min_days) throw new PostDraftValidationError('delivery_times', 'Enter the preparation hours and delivery days using whole numbers.');
  }
  if (!/^[A-Z]{3}$/.test(draft.currency_code)) throw new PostDraftValidationError('currency_code', 'Money type must be 3 letters. Type NGN for naira.');
}
export function makeProductDraft(provider: ProviderPost): ProviderPost {
  return {payment_mode: 'contact', title: '', description: '', sku: '', category_path: [], image_urls: [], video_urls: [], local_selling_price: 0, currency_code: 'NGN', compare_at_price: null, flash_sale_price: null, is_flash_sale: false, inventory_count: 1, fulfillment_mode: 'merchant_local', inventory_country_code: provider.country_code || 'NG', inventory_city: provider.city || '', inventory_location: provider.address_line || '', inventory_latitude: null, inventory_longitude: null, stock_state: 'locally_available', handling_time_hours: 24, delivery_min_days: 1, delivery_max_days: 7, delivery_methods: ['delivery'], delivery_areas: [], return_policy: '', atlantic_last_mile: false, details: {condition: '', brand: '', colors: [], sizes: []}};
}
export function postPayload(kind: 'listings' | 'products', draft: ProviderPost): ProviderPost {
  // Keep all fetched write fields, including delivery offers, videos, attributes,
  // sale terms and geolocation; never rebuild PATCH from only visible inputs.
  const payload = JSON.parse(JSON.stringify(draft));
  delete payload._retained_images; delete payload._retained_videos;
  if (kind === 'listings' && payload.attributes.price_mode === 'quote') payload.price = null;
  if (kind === 'products') {payload.is_flash_sale=false;payload.flash_sale_price=null;payload.payment_mode = 'contact'; payload.atlantic_last_mile = false;
    // Send the existing server's country-wide default explicitly; [] is rejected.
    if (defaultNigeriaDelivery(draft)) payload.delivery_areas = [{country_code:'NG',state:'',city:'',currency_code:'NGN',delivered_price:draft.local_selling_price,delivery_fee:0,uses_primary_price:true}];
  }
  return payload;
}

// The map spot from the provider's earlier items, so a new item does not ask for it again.
export function reusableLocation(kind: 'listings' | 'products', items: ProviderPost[]): {latitude: number; longitude: number; address: string; city: string; state: string} | null {
  for (const item of items) {
    const latitude = kind === 'listings' ? item.latitude : item.inventory_latitude, longitude = kind === 'listings' ? item.longitude : item.inventory_longitude;
    if (Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 && (latitude !== 0 || longitude !== 0)) return {latitude, longitude, address: (kind === 'listings' ? item.address_line : item.inventory_location) || '', city: (kind === 'listings' ? item.city : item.inventory_city) || '', state: item.state || ''};
  }
  return null;
}
