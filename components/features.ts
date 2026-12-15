import {useEffect, useState} from 'react';
import {API_URL} from './config';
import {fetchJSONWithTimeout} from './utils';
import {setServerPace} from './serverPace';

// 'tap' means videos wait for a tap, 'off' means cover photos only (the monthly video limit is reached).
export type VideoMode = 'auto' | 'tap' | 'off';
// Switches the server controls, so a feature can open without a new app build.
// Flights stay "coming soon" until the server says they are open; if the answer
// cannot be loaded, they stay closed.
type Features = {flights:boolean; videos:VideoMode};
let known:Features = {flights:false, videos:'auto'}, loadedAt = 0, loading:Promise<Features>|null = null;
const listeners = new Set<(value:Features) => void>();
const freshMS = 5 * 60 * 1000;
export const FLIGHTS_COMING_SOON = 'Flights are coming soon on ATL Xpres. We will open them as soon as our flight approval is complete.';
export const flightsOpenNow = () => known.flights;
export function loadFeatures(force = false):Promise<Features> {
  if (!force && Date.now() - loadedAt < freshMS) return Promise.resolve(known);
  if (loading) return loading;
  loading = fetchJSONWithTimeout(`${API_URL}/api/v1/features`, {}, 8000)
    .then(({response, body}) => { if (response.ok && body && typeof body === 'object') { known = {flights:body.flights === true, videos:body.videos === 'tap' || body.videos === 'off' ? body.videos : 'auto'}; setServerPace(body.slowdown); loadedAt = Date.now(); listeners.forEach(listener => listener(known)); } return known; })
    .catch(() => known)
    .finally(() => { loading = null; });
  return loading;
}
export function useVideoMode():VideoMode {
  const [mode, setMode] = useState(known.videos);
  useEffect(() => {
    const listener = (value:Features) => setMode(value.videos);
    listeners.add(listener);
    void loadFeatures().then(listener);
    return () => { listeners.delete(listener); };
  }, []);
  return mode;
}
export function useFlightsOpen() {
  const [open, setOpen] = useState(known.flights);
  useEffect(() => {
    const listener = (value:Features) => setOpen(value.flights);
    listeners.add(listener);
    void loadFeatures().then(value => setOpen(value.flights));
    return () => { listeners.delete(listener); };
  }, []);
  return open;
}
