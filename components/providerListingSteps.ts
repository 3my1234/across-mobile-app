import {defaultNigeriaDelivery, postMediaError, type PostPolicy, type ProviderPost} from './providerPublishingPolicy';

export function listingStepForField(kind: 'products' | 'listings', field: string) {
  if (['images', 'videos'].includes(field)) return 2;
  const location = ['currency_code', 'location', 'city', 'state', 'address_line', 'country_code', 'capacity', 'contact_email', 'contact_phone', 'service_radius_km', 'inventory_city', 'inventory_country_code', 'inventory_location', 'fulfillment_mode', 'stock_state', 'delivery_methods', 'delivery_areas', 'delivery_times'];
  return location.includes(field) ? 1 : 0;
}

// Step guidance only. The unchanged complete policy runs again before every write.
export function listingStepErrors(kind: 'products' | 'listings', draft: ProviderPost, policy: PostPolicy, confirmed: boolean, step: number): Record<string, string> {
  const errors: Record<string, string> = {};
  const required = (key: string, label: string) => {if (!String(draft[key] || '').trim()) errors[key] = label;};
  if (step === 0) {
    required('title', 'Enter a name.'); required('description', 'Describe what the customer will get.');
    if (kind === 'products') {
      if (!draft.category_path?.length || draft.category_path.some((value: unknown) => typeof value !== 'string' || !value.trim())) errors.category_path = 'Choose what kind of product this is.';
      if (!Number.isFinite(draft.local_selling_price) || draft.local_selling_price <= 0) errors.local_selling_price = 'Enter your selling price. It must be more than 0.';
      if (!Number.isInteger(draft.inventory_count) || draft.inventory_count < 0) errors.inventory_count = 'Enter how many you have, for example 5.';
      if (draft.compare_at_price !== null && (!Number.isFinite(draft.compare_at_price) || draft.compare_at_price <= draft.local_selling_price)) errors.compare_at_price = 'The old price must be higher than the price you are selling now.';
    } else {
      required('category', 'Choose the type of service.');
      const mode = draft.attributes?.price_mode;
      if (mode !== 'quote' && (draft.price === null || !Number.isFinite(draft.price) || draft.price < 0 || mode === 'from' && draft.price <= 0)) errors.price = 'Enter the price for this service using numbers only.';
    }
  }
  if (step === 1) {
    if (kind === 'products') {
      required('inventory_location', 'Enter the address or area where your goods are.'); required('inventory_city', 'Enter the city where your goods are.');
      if (!draft.delivery_methods?.length) errors.delivery_methods = 'Choose how the buyer will get it: delivery, pickup or both.';
      if (!draft.delivery_areas?.length && !defaultNigeriaDelivery(draft)) errors.delivery_areas = 'Add at least one place you deliver to, and the delivery fee.';
    } else {required('city', 'Enter your city.'); required('state', 'Enter your state.');}
    const lat = kind === 'products' ? draft.inventory_latitude : draft.latitude, lon = kind === 'products' ? draft.inventory_longitude : draft.longitude;
    if ((kind === 'listings' || draft.fulfillment_mode === 'merchant_local') && (!confirmed || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)) errors.location = 'Choose your location, then switch on "Yes, this is the correct place".';
  }
  if (step === 2) {
    const media = postMediaError(policy, kind === 'products' ? draft.image_urls || [] : draft.media_urls || [], kind === 'products' ? draft.video_urls || [] : draft.attributes?.video_urls || [], draft._retained_images || [], draft._retained_videos || []);
    if (media) errors[media.toLowerCase().includes('video') ? 'videos' : 'images'] = media;
  }
  return errors;
}
