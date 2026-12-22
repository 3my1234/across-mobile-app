import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Alert, Pressable, Switch, View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {KeyboardScrollView as ScrollView} from './KeyboardScroll';
import {ProviderPanel} from './ProviderPanel';
import {ThemedText as Text, ThemedTextInput as Input} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {KeyboardFrame} from './KeyboardFrame';
import {providerRequest} from './nativeProviderApi';
import {FlightPlaces, FlightPrice} from './FlightMenu';
import {FlightDraft, flightPayload, FlightRoute, flightTypeLabel} from './flightCards';
import {AtlRefreshControl, usePullRefresh} from './AtlLoader';

const blank: FlightDraft = {flight_type: 'local', from_city: '', to_city: '', price: '', discount_price: '', is_active: true};

// Flight prices are kept beside the service, so changing one never needs a new approval.
export function NativeProviderFlights({embedded = false, token, service, onClose}: {embedded?: boolean; token: string; service: {id: string; title: string}; onClose: () => void}) {
  const c = useAccountDesign(), safe = useSafeAreaInsets(), inset = embedded ? {top: 0, bottom: 0} : safe;
  const [items, setItems] = useState<FlightRoute[] | null>(null), [limit, setLimit] = useState(60), [draft, setDraft] = useState<FlightDraft | null>(null), [editing, setEditing] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const alive = useRef(true), working = useRef(false), path = `/providers/me/listings/${service.id}/flights`;
  useEffect(() => {alive.current = true; return () => {alive.current = false;};}, []);
  const pull = usePullRefresh(() => load());
  const load = useCallback(async () => {
    try {const data = await providerRequest(token, path); if (alive.current) {setItems(data.items || []); setLimit(data.limit || 60); setError('');}}
    catch (problem) {if (alive.current) setError(problem instanceof Error ? problem.message : 'Your flights did not load. Please try again.');}
  }, [token, path]);
  useEffect(() => {void load();}, [load]);
  const run = async (action: () => Promise<void>, done: string) => {
    if (working.current) return;
    working.current = true; setBusy(true); setError(''); setNotice('');
    try {await action(); if (!alive.current) return; setDraft(null); setEditing(''); setNotice(done); await load();}
    catch (problem) {if (alive.current) setError(problem instanceof Error ? problem.message : 'We could not save this. Please try again.');}
    finally {working.current = false; if (alive.current) setBusy(false);}
  };
  const save = () => {
    if (!draft) return;
    let payload: ReturnType<typeof flightPayload>;
    try {payload = flightPayload(draft);} catch (problem) {setError(problem instanceof Error ? problem.message : 'Please check what you wrote.'); return;}
    void run(() => providerRequest(token, editing ? `${path}/${editing}` : path, {method: editing ? 'PUT' : 'POST', body: JSON.stringify(payload)}), 'Saved. Customers see it now.');
  };
  const edit = (item: FlightRoute) => {setError(''); setNotice(''); setEditing(item.id); setDraft({flight_type: item.flight_type, from_city: item.from_city, to_city: item.to_city, price: String(item.price), discount_price: item.discount_price ? String(item.discount_price) : '', is_active: item.is_active !== false});};
  const toggle = (item: FlightRoute) => void run(() => providerRequest(token, `${path}/${item.id}`, {method: 'PUT', body: JSON.stringify({...item, is_active: item.is_active === false})}), item.is_active === false ? 'Customers can see this flight again.' : 'Customers cannot see this flight now.');
  const remove = (item: FlightRoute) => Alert.alert('Delete this flight?', `${item.from_city} to ${item.to_city}. Requests you already have stay in your chats.`, [{text: 'Cancel', style: 'cancel'}, {text: 'Delete', style: 'destructive', onPress: () => void run(() => providerRequest(token, `${path}/${item.id}`, {method: 'DELETE'}), 'Deleted.')}]);
  const input = (key: 'from_city' | 'to_city' | 'price' | 'discount_price', label: string, hint: string, number = false) => <View style={{gap: 6}}><Text style={{fontWeight: '700'}}>{label}</Text><Input accessibilityLabel={label} editable={!busy} value={draft?.[key] || ''} onChangeText={value => setDraft(old => old ? {...old, [key]: value} : old)} placeholder={hint} keyboardType={number ? 'numeric' : 'default'} autoCapitalize={number ? 'none' : 'words'} maxLength={number ? 15 : 60} style={{padding: 12, minHeight: 48, borderWidth: 1, borderColor: c.line, borderRadius: 12}}/></View>;
  const action = (label: string, icon: React.ComponentProps<typeof Ionicons>['name'], press: () => void, danger = false) => <Pressable accessibilityRole="button" disabled={busy} onPress={press} style={{flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingRight: 14}}><Ionicons name={icon} size={18} color={danger ? c.danger : c.accent}/><Text style={{fontWeight: '700', color: danger ? c.danger : c.accent}}>{label}</Text></Pressable>;
  const main = (label: string, press: () => void, off = false) => <Pressable accessibilityRole="button" accessibilityState={{disabled: busy || off}} disabled={busy || off} onPress={press} style={{minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: c.accent, opacity: busy || off ? 0.5 : 1}}><Text style={{fontWeight: '800', color: c.dark ? '#08251B' : '#FFFFFF'}}>{label}</Text></Pressable>;
  const back = () => {if (busy) return; if (draft) {setDraft(null); setEditing(''); setError('');} else onClose();};
  return <ProviderPanel embedded={embedded} onClose={back}><KeyboardFrame bottomInset={inset.bottom} style={{flex: 1, paddingTop: inset.top, backgroundColor: c.background}}>
    <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, backgroundColor: c.surface}}><Pressable accessibilityRole="button" accessibilityLabel="Back" disabled={busy} onPress={back} style={{padding: 12}}><Ionicons name="arrow-back" size={24} color={c.accent}/></Pressable><View style={{flex: 1}}><Text style={{fontSize: 18, fontWeight: '800'}}>{draft ? editing ? 'Change this flight' : 'Add a flight' : 'My flights and prices'}</Text><Text numberOfLines={1} style={{fontSize: 12, color: c.muted}}>{service.title}</Text></View></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding: 16, gap: 14}} refreshControl={<AtlRefreshControl {...pull}/>}>
      {!!error && <Text accessibilityRole="alert" style={{color: c.danger}}>{error}</Text>}{!!notice && <Text accessibilityLiveRegion="polite" style={{color: c.accent}}>{notice}</Text>}{busy && <ActivityIndicator color={c.accent}/>}
      {draft ? <>
        <Text style={{fontWeight: '700'}}>What kind of flight?</Text>
        <View style={{flexDirection: 'row', gap: 8}}>{([['local', 'Local (inside Nigeria)'], ['international', 'International']] as const).map(([key, label]) => <Pressable key={key} accessibilityRole="radio" accessibilityState={{checked: draft.flight_type === key}} disabled={busy} onPress={() => setDraft(old => old ? {...old, flight_type: key} : old)} style={{flex: 1, minHeight: 50, padding: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: draft.flight_type === key ? c.accent : c.line, backgroundColor: draft.flight_type === key ? c.soft : c.surface}}><Text style={{textAlign: 'center', fontWeight: '700', color: draft.flight_type === key ? c.accent : c.text}}>{label}</Text></Pressable>)}</View>
        {input('from_city', 'From', 'For example: Abuja')}{input('to_city', 'To', 'For example: Lagos')}{input('price', 'Price for one passenger (₦)', 'For example: 140000', true)}{input('discount_price', 'Discount price (₦), if you have one', 'Leave empty if there is no discount', true)}
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}><Text style={{flex: 1}}>Customers can see this flight</Text><Switch accessibilityLabel="Customers can see this flight" disabled={busy} value={draft.is_active} onValueChange={value => setDraft(old => old ? {...old, is_active: value} : old)}/></View>
        {main(editing ? 'Save changes' : 'Add this flight', save)}
      </> : <>
        <Text style={{color: c.muted}}>Add each flight you sell. When a customer contacts you, they see these prices at once and can send you a request, even when you are busy. You can change a price any time.</Text>
        {main('+ Add a flight', () => {setError(''); setNotice(''); setEditing(''); setDraft(blank);}, items !== null && items.length >= limit)}
        {items === null && !error && <ActivityIndicator accessibilityLabel="Loading your flights" color={c.accent}/>}
        {items === null && !!error && action('Try again', 'refresh', () => void load())}
        {items !== null && !items.length && <Text>You have not added a flight yet.</Text>}
        {(items || []).map(item => <View key={item.id} style={{padding: 14, gap: 8, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, opacity: item.is_active === false ? 0.65 : 1}}>
          <Text style={{fontSize: 12, color: c.muted}}>{flightTypeLabel(item.flight_type)}{item.is_active === false ? ' · Hidden from customers' : ''}</Text><FlightPlaces from={item.from_city} to={item.to_city}/><FlightPrice price={item.price} discount={item.discount_price} currency={item.currency_code}/>
          <View style={{flexDirection: 'row', flexWrap: 'wrap'}}>{action('Change', 'create-outline', () => edit(item))}{action(item.is_active === false ? 'Show' : 'Hide', item.is_active === false ? 'eye-outline' : 'eye-off-outline', () => toggle(item))}{action('Delete', 'trash-outline', () => remove(item), true)}</View>
        </View>)}
      </>}
    </ScrollView>
  </KeyboardFrame></ProviderPanel>;
}
