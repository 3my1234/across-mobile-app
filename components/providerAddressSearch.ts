import * as Location from 'expo-location';

export async function providerAddressSearch(raw: string) {
  const query = raw.trim();
  if (query.length < 3 || query.length > 500) throw Error('Type the address or a known place, and the city.');
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) throw Error('Please allow location on your phone, or tap your place on the map.');
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const results = await Promise.race([
      Location.geocodeAsync(query),
      new Promise<never>((_, reject) => {timer = setTimeout(() => reject(Error('The search took too long. Try again, or tap your place on the map.')), 12000);}),
    ]);
    const valid = results.filter(item => Number.isFinite(item.latitude) && Number.isFinite(item.longitude) && item.latitude >= -90 && item.latitude <= 90 && item.longitude >= -180 && item.longitude <= 180).slice(0, 5);
    if (!valid.length) throw Error('We could not find this place. Add the city or a known place nearby, or tap your place on the map.');
    return valid.map(({latitude, longitude}) => ({latitude, longitude}));
  } finally {if (timer) clearTimeout(timer);}
}
