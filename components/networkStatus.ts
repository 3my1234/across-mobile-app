import NetInfo, {NetInfoState} from '@react-native-community/netinfo';
import {useEffect, useState} from 'react';

// Offline means the phone itself reports no usable connection. "Unknown" is never treated
// as offline, so a slow check can never hide content or block anyone.
export function isOffline(state: Pick<NetInfoState, 'isConnected' | 'isInternetReachable'>) {
  return state.isConnected === false || state.isInternetReachable === false;
}
const reconnect = new Set<() => void>();
// Screens can ask to refresh as soon as the connection is back.
export function onReconnect(listener: () => void) {reconnect.add(listener); return () => {reconnect.delete(listener);};}
let last = false;
NetInfo.addEventListener(state => {
  const now = isOffline(state);
  if (last && !now) reconnect.forEach(listener => {try {listener();} catch {/* one screen never stops the others */}});
  last = now;
});
export function useOffline() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    // Short wobbles on mobile data should not flash the bar.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const apply = (state: NetInfoState) => {if (timer) clearTimeout(timer); const now = isOffline(state); timer = setTimeout(() => setOffline(now), now ? 1500 : 0);};
    const stop = NetInfo.addEventListener(apply);
    void NetInfo.fetch().then(apply).catch(() => {});
    return () => {stop(); if (timer) clearTimeout(timer);};
  }, []);
  return offline;
}
