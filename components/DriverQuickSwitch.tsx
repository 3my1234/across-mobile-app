import React, {useEffect, useRef, useState} from 'react';
import {Pressable,View} from 'react-native';
import {AtlSpinner} from './AtlLoader';
import {Ionicons} from '@expo/vector-icons';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {providerRequest} from './nativeProviderApi';
import {providerAvailabilitySession} from './driverPresenceSession';
import {setAutomaticDriverAvailability} from './automaticDriverAvailability';
import {transportServiceKind} from './transportServices';

type Service = {id: string; title: string; category?: string; status?: string};

// The first thing a driver sees on My business: one big switch to be found by customers.
// It uses the same online session as "Go online as a driver" (More), so both always agree.
// With one approved driving service it goes online at once; otherwise it opens the
// driver page, which says exactly what is missing (service, plan, documents).
export function DriverQuickSwitch({token, providerID, onOpenDriver}: {token: string; providerID: string; onOpenDriver: () => void}) {
  const c = useAccountDesign();
  const [online, setOnline] = useState(false), [pending, setPending] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const session = useRef<ReturnType<typeof providerAvailabilitySession> | null>(null), flight = useRef(false);
  useEffect(() => {
    let alive = true;
    const current = providerAvailabilitySession(token, providerID);
    session.current = current;
    const unsubscribe = current.subscribe((available, _text, starting) => {if (alive) {setOnline(available); setPending(starting);}});
    return () => {alive = false; unsubscribe();};
  }, [token, providerID]);
  async function goOnline() {
    const presence = session.current;
    if (!presence) return;
    let listing = presence.listingID;
    if (!listing) {
      const data = await providerRequest(token, '/providers/me/listings?limit=25');
      const approved = (data.items || []).filter((item: Service) => item.status === 'approved' && transportServiceKind(item.category, item.title) !== null);
      if (approved.length !== 1) {onOpenDriver(); return;}
      listing = approved[0].id;
    }
    await setAutomaticDriverAvailability(providerID, true);
    if (!presence.start(listing)) onOpenDriver();
  }
  async function goOffline() {
    await Promise.all([setAutomaticDriverAvailability(providerID, false), session.current?.stop()]);
  }
  const toggle = () => {
    if (flight.current) return;
    flight.current = true; setBusy(true); setError('');
    (online || pending ? goOffline() : goOnline())
      .catch(failure => setError(failure instanceof Error ? failure.message : 'That did not work. Open the driver page to see why.'))
      .finally(() => {flight.current = false; setBusy(false);});
  };
  const on = online, label = busy || pending ? (on ? 'Going offline…' : 'Going online…') : on ? 'You are online' : 'You are offline';
  return <View style={{borderRadius: 16, borderWidth: 1.5, borderColor: on ? '#00AA79' : c.line, backgroundColor: on ? (c.dark ? '#0E2A20' : '#E6F8F0') : c.surface, padding: 14, gap: 8}}>
    <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
      <View style={{width: 12, height: 12, borderRadius: 6, backgroundColor: on ? '#00D48F' : '#9AA5A1'}}/>
      <View style={{flex: 1}}>
        <Text style={{fontSize: 16, fontWeight: '800'}}>{label}</Text>
        <Text style={{fontSize: 12, color: c.muted}}>{on ? 'Customers near you can see you and message you.' : 'Customers cannot see you. Go online to get rides.'}</Text>
      </View>
      <Pressable accessibilityRole="switch" accessibilityState={{checked: on, disabled: busy}} accessibilityLabel={on ? 'Go offline' : 'Go online for rides'} disabled={busy} onPress={toggle} style={{minWidth: 112, minHeight: 48, paddingHorizontal: 14, borderRadius: 24, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, backgroundColor: on ? c.surface : '#00875E', borderWidth: on ? 1 : 0, borderColor: c.line}}>
        {busy || pending ? <AtlSpinner size="small" color={on ? c.accent : '#FFFFFF'}/> : <Ionicons name={on ? 'pause' : 'car'} size={18} color={on ? c.text : '#FFFFFF'}/>}
        <Text style={{fontWeight: '800', color: on ? c.text : '#FFFFFF'}}>{on ? 'Go offline' : 'Go online'}</Text>
      </Pressable>
    </View>
    {!!error && <Pressable accessibilityRole="button" onPress={onOpenDriver}><Text style={{fontSize: 12, color: c.danger}}>{error} Tap to open the driver page.</Text></Pressable>}
  </View>;
}
