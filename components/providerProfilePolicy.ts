export const profileFields = [['business_name', 'Business name'], ['description', 'Describe your business'], ['contact_email', 'Email address'], ['contact_phone', 'Phone number'], ['website_url', 'Website (optional)'], ['address_line', 'Address'], ['city', 'City'], ['state', 'State'], ['country_code', 'Country (type NG for Nigeria)']] as const;
export function providerProfilePayload(form: Record<string, string>, current: {logo_url?: string}) {
  const payload = Object.fromEntries(profileFields.map(([key]) => [key, String(form[key] || '').trim()]));
  if (!payload.business_name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.contact_email) || !payload.contact_phone) throw new Error('Enter your business name, a correct email address and your phone number.');
  payload.country_code = payload.country_code.toUpperCase();
  if (!/^[A-Z]{2}$/.test(payload.country_code)) throw new Error('Country must be 2 letters. Type NG for Nigeria.');
  if (payload.website_url) {let url; try {url = new URL(payload.website_url);} catch {throw new Error('Enter a full website address starting with https://, or leave it empty.');} if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Enter a full website address starting with https://, or leave it empty.');}
  // This full-body endpoint also writes logo_url: use the newest server value.
  return {...payload, logo_url: current.logo_url || ''};
}
