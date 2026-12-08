import * as Location from 'expo-location';

export async function providerAddressSearch(raw: string) {
  const query = raw.trim();
  if (query.length < 3 || query.length > 500) throw Error('Type the address or a known place, and the city.');
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) throw Error('Please allow location on your phone, or tap your place on the map.');
  let timer: ReturnType<typeof setTimeout> | undefined, valid: {latitude: number; longitude: number}[];
  try {
    const results = await Promise.race([
      Location.geocodeAsync(query),
      new Promise<never>((_, reject) => {timer = setTimeout(() => reject(Error('The search took too long. Try again, or tap your place on the map.')), 12000);}),
    ]);
    valid = results.filter(item => Number.isFinite(item.latitude) && Number.isFinite(item.longitude) && item.latitude >= -90 && item.latitude <= 90 && item.longitude >= -180 && item.longitude <= 180).slice(0, 5).map(({latitude, longitude}) => ({latitude, longitude}));
    if (!valid.length) throw Error('We could not find this place. Add the city or a known place nearby, or tap your place on the map.');
  } finally {if (timer) clearTimeout(timer);}
  // Show each result by name (street, area, city) so people can tell them apart. Names are a bonus:
  // if the phone cannot name a spot within 5 seconds, that result still shows with its coordinates.
  let nameTimer: ReturnType<typeof setTimeout> | undefined;
  const names = await Promise.race([
    Promise.all(valid.map(point => Promise.resolve().then(() => Location.reverseGeocodeAsync(point)).then(found => placeName(found[0])).catch(() => ''))),
    new Promise<string[]>(resolve => {nameTimer = setTimeout(() => resolve([]), 5000);}),
  ]).finally(() => {if (nameTimer) clearTimeout(nameTimer);});
  return valid.map((point, index) => names[index] ? {...point, label: names[index]} : point);
}

// "12 Aminu Kano Crescent, Wuse 2, Abuja" from the parts the phone's map service gives.
export function placeName(found?: Partial<Location.LocationGeocodedAddress> | null) {
  if (!found) return '';
  const street = [found.streetNumber, found.street].filter(Boolean).join(' ');
  const parts = [found.name && found.name !== found.streetNumber && found.name !== street ? found.name : '', street, found.district || found.subregion, found.city || found.region];
  return Array.from(new Set(parts.map(part => String(part || '').trim()).filter(Boolean))).join(', ').slice(0, 120);
}
