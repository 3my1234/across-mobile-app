import * as Clipboard from 'expo-clipboard';
import * as Application from 'expo-application';
import {driverLocationTimeline} from './driverLocationTask';
import {TransportSafetyNotice} from './TransportSafetyNotice';
import {setAutomaticDriverAvailability} from './automaticDriverAvailability';
import {transportServiceKind} from './transportServices';
import React, {useEffect, useRef, useState} from 'react';
import {Alert,Linking,Platform,Pressable,View} from 'react-native';
import {AtlSpinner} from './AtlLoader';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {providerRequest} from './nativeProviderApi';
import {providerAvailabilitySession} from './driverPresenceSession';
import {DriverVehicleForm} from './DriverVehicleForm';

type Service = {id: string; title: string; category?: string; status?: string};
export function NativeProviderDriver({token, providerID, onManage}: {token: string; providerID: string; onManage?: (view: 'catalog' | 'verification' | 'subscription') => void}) {
  const c = useAccountDesign();
  const actionFlight=useRef(false);
  const [items, setItems] = useState<Service[]>([]), [selected, setSelected] = useState('');
  const [cursor, setCursor] = useState(''), [page, setPage] = useState(''), [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true), [online, setOnline] = useState(false), [busy, setBusy] = useState(false), [starting, setStarting] = useState(false);
  const [message, setMessage] = useState('You are offline. Choose your driving service below to go online.'), [error, setError] = useState('');
  const [presence, setPresence] = useState<ReturnType<typeof providerAvailabilitySession> | null>(null);
  useEffect(() => {
    let alive = true;
    const session = providerAvailabilitySession(token,providerID);
    const unsubscribe=session.subscribe((available,text,pending)=>{if(alive){setOnline(available);setMessage(text);setStarting(pending);}});
    setPresence(session);setSelected(session.listingID);
    // App lifecycle owns the lease. Leaving this panel to answer chats does
    // not silently switch availability off; background/sign-out still stop it.
    return()=>{alive=false;unsubscribe();};
  }, [token, providerID]);
  useEffect(() => {
    let alive = true; setLoading(true); setError('');
    const query = new URLSearchParams({limit: '25'}); if (page) query.set('cursor', page);
    void providerRequest(token, `/providers/me/listings?${query}`).then(data => {
      if (!alive) return;
      const drivers = (data.items || []).filter((item: Service) => transportServiceKind(item.category,item.title)!==null);
      setItems(old => page ? [...old, ...drivers.filter((item: Service) => !old.some(existing => existing.id === item.id))] : drivers);
      setCursor(data.page?.next_cursor || data.next_cursor || '');
      if(!page){const approved=drivers.filter((item:Service)=>item.status==='approved');setSelected(previous=>approved.some((item:Service)=>item.id===previous)?previous:approved.length===1?approved[0].id:'');}
    }).catch(failure => {if (alive) setError(failure instanceof Error ? failure.message : 'We could not load your driving service. Check your internet and try again.');})
      .finally(() => {if (alive) setLoading(false);});
    return () => {alive = false;};
  }, [token, page, reload]);
  const button = (label: string, action: () => void, disabled = false) => <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} hitSlop={0} pressRetentionOffset={0} onPress={action} style={{padding: 12, minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.soft, opacity: disabled ? .5 : 1}}><View pointerEvents="none"><Text style={{color: c.accent, fontWeight: '700'}}>{label}</Text></View></Pressable>;
  return <View style={{gap: 12}}>
    <TransportSafetyNotice audience="driver"/>
    <DriverVehicleForm token={token}/>
    <Text>When you allow location, customers nearby can find you while ATL Xpres is open. Tap Go offline when you want to stop. A notification stays on your phone while you are online, so customers can still find you if you leave the app. Signing out also takes you offline.</Text>
    <Text>Customers see about how far you are (to the nearest 100 m), never your exact spot. Your exact location is shared only if you send it in a chat.</Text>
    {loading && <AtlSpinner accessibilityLabel="Loading your driving service"/>}
    {!!error && <Text accessibilityRole="alert" style={{color: c.danger}}>{error}</Text>}
    {items.filter(item => item.status === 'approved').map(item => <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{checked: selected === item.id, disabled: online || starting || busy}} disabled={online || starting || busy} onPress={() => setSelected(item.id)} style={{padding: 12, borderWidth: 1, borderColor: c.line, borderRadius: 12, backgroundColor: selected === item.id ? c.soft : c.surface}}><Text>{item.title}</Text></Pressable>)}
    {items.filter(item => item.status !== 'approved').map(item => <View key={item.id} style={{padding:10,borderWidth:1,borderColor:c.line,borderRadius:10,gap:4}}><Text style={{fontWeight:'700'}}>{item.title}</Text><Text>{item.status === 'pending' ? 'Waiting for our team to approve your service' : item.status === 'rejected' ? 'Please fix your service and send it again' : item.status === 'suspended' ? 'Service stopped - contact Support' : 'Service not approved yet'}</Text></View>)}
    {!items.some(item => item.status === 'approved') && !loading && !error && <View accessibilityLiveRegion="polite" style={{gap:6}}><Text style={{fontWeight:'700',color:c.danger}}>You do not have an approved driving or delivery service yet{cursor ? ' in this list' : ''}.</Text><Text>{items.length ? 'Your transport service needs approval before you can go online. Open Listings to check its review status.' : 'Signing up as a driver is not enough. Go to Listings and add your driving or delivery service (or check it there).'}</Text></View>}
    <Text>To go online you need 4 things: 1) an approved driving or delivery service, 2) an active plan (free during our launch), 3) approved documents (driver licence, face photo, vehicle photo, plate photo and vehicle papers), 4) your vehicle details above.</Text>
    {onManage && <View style={{gap:6}}>{button('Go to my listings', () => onManage('catalog'))}{button('Go to my documents', () => onManage('verification'))}{button('Go to my plan', () => onManage('subscription'))}</View>}
    {!!cursor && button('Show more', () => setPage(cursor), loading || busy || online)}
    {button('Refresh', () => {setPage(''); setReload(value => value + 1);}, loading || busy || online)}
    <View style={{minHeight:36}}><Text numberOfLines={5} accessibilityLiveRegion="polite">{message}</Text></View>
    {button('Available for customers', () => {if(actionFlight.current)return;actionFlight.current=true;setBusy(true);void setAutomaticDriverAvailability(providerID,true).then(()=>presence?.start(selected)).catch(failure=>setError(failure.message)).finally(()=>{actionFlight.current=false;setBusy(false);});}, loading || !items.some(item => item.id === selected && item.status === 'approved') || !presence || online || starting || busy)}
    {online&&Platform.OS==='android'&&<View style={{padding:12,gap:8,borderRadius:12,borderWidth:1,borderColor:'#C9A24A'}}><Text style={{fontWeight:'700'}}>Stay visible when you leave the app</Text><Text>While you are online, you should see the message "ATL Xpres: you are online" at the top of your phone. Some phones stop apps to save battery. Open your phone settings for ATL Xpres, tap Battery, and choose Unrestricted (or turn off battery saving for ATL Xpres).</Text>{button('Open phone settings', () => {void Linking.openSettings().catch(()=>{});})}</View>}
    {button('Go offline', () => {if(actionFlight.current)return;actionFlight.current=true;setBusy(true); void Promise.all([setAutomaticDriverAvailability(providerID,false),presence?.stop()]).catch(failure=>setError(failure.message)).finally(() => {actionFlight.current=false;setBusy(false);});}, !presence || busy)}
    {button('Copy details for Support', () => {void Clipboard.setStringAsync(JSON.stringify({feature:'driver-continuity-v2',application_version:Application.nativeApplicationVersion,build:Application.nativeBuildVersion,platform:Platform.OS,generated_at:new Date().toISOString(),timeline:driverLocationTimeline(token)},null,2)).then(()=>Alert.alert('Copied. Paste it in your message to Support.','If going online is not working, copy these details and send them to Support. They do not include your location or password.')).catch(()=>setError('Could not copy. Please try again.'));})}
  </View>;
}
