export const providerTypes = [
  ['product_merchant', 'I sell products (shop, store or market)'], ['service_professional', 'I offer a service or skill (for example tailor, plumber, salon, mechanic)'],
  ['property_host', 'I rent out or sell property (houses, shops, land, shortlet)'], ['mobility_provider', 'Vehicles and roadside help (car hire, towing, repairs)'],
  ['mixed', 'I sell products AND offer services'], ['other', 'Something else'],
] as const;
export type ProviderApplication = {business_name: string; provider_type: string; provider_type_other: string; description: string; contact_email: string; contact_phone: string; website_url: string; address_line: string; city: string; state: string; country_code: string; is_driver: boolean; is_flight_seller?: boolean; transport_role?: string};
export function providerApplicationPayload(form: ProviderApplication) {
  const payload = {...form};
  for (const key of Object.keys(payload) as (keyof ProviderApplication)[]) if (key !== 'is_driver' && key !== 'is_flight_seller') (payload[key] as string) = String(payload[key]).trim();
  if(payload.is_driver && !["driver","rider"].includes(payload.transport_role || "")) throw Error("Choose: car driver or motorcycle rider.");
  if(!payload.is_driver) payload.transport_role = "";
  payload.is_flight_seller = payload.is_flight_seller === true;
  if(payload.is_driver && payload.is_flight_seller) throw Error("Choose either driver or rider, or flight tickets. Register a separate business for the other.");
  payload.country_code = payload.country_code.toUpperCase();
  if (!payload.business_name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.contact_email) || !payload.contact_phone) throw new Error('Enter your business name, a correct email address and your phone number.');
  if (!payload.city || !payload.state) throw new Error('Enter your city and state.');
  if (!providerTypes.some(([key]) => key === payload.provider_type)) throw new Error('Choose what your business does.');
  if (payload.provider_type === 'other' && !payload.provider_type_other) throw new Error('Tell us what you do.');
  if (!/^[A-Z]{2}$/.test(payload.country_code)) throw new Error('Country must be 2 letters, for example NG for Nigeria.');
  if (payload.website_url) {let url; try {url = new URL(payload.website_url);} catch {throw new Error('Enter a full website address starting with https://, or leave it empty.');} if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Enter a full website address starting with https://, or leave it empty.');}
  return payload;
}
