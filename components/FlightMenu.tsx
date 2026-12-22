import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Modal,Pressable,View} from 'react-native';
import {AtlSpinner} from './AtlLoader';
import {KeyboardScrollView as ScrollView} from './KeyboardScroll';
import {Ionicons} from '@expo/vector-icons';
import * as Crypto from 'expo-crypto';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ThemedText as Text, ThemedTextInput as Input} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {KeyboardFrame} from './KeyboardFrame';
import {dayKey, dayLabel, FlightRoute, FlightType, flightMoney, flightPrice, flightTypeLabel, loadFlights, monthDays, monthLabel, requestFlight, sortFlights} from './flightCards';

export function FlightPrice({price, discount, currency, big = false}: {price: number; discount?: number | null; currency?: string; big?: boolean}) {
  const c = useAccountDesign();
  return <View style={{flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 8}}><Text style={{fontSize: big ? 20 : 16, fontWeight: '800', color: c.accent}}>{flightMoney(discount || price, currency)}</Text>{!!discount && <Text style={{fontSize: 13, color: c.muted, textDecorationLine: 'line-through'}}>{flightMoney(price, currency)}</Text>}</View>;
}
export function FlightPlaces({from, to}: {from: string; to: string}) {
  const c = useAccountDesign();
  return <View style={{flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8}}><Text style={{fontSize: 17, fontWeight: '800'}}>{from}</Text><Ionicons name="airplane" size={16} color={c.accent}/><Text style={{fontSize: 17, fontWeight: '800'}}>{to}</Text></View>;
}
function Calendar({value, onChange}: {value: string; onChange: (day: string) => void}) {
  const c = useAccountDesign(), now = new Date(), today = dayKey(now), last = dayKey(new Date(now.getFullYear() + 1, now.getMonth(), now.getDate()));
  const [shown, setShown] = useState({year: now.getFullYear(), month: now.getMonth()});
  const move = (by: number) => setShown(old => {const next = new Date(old.year, old.month + by, 1); return {year: next.getFullYear(), month: next.getMonth()};});
  const first = dayKey(new Date(shown.year, shown.month, 1)), end = dayKey(new Date(shown.year, shown.month + 1, 0));
  const arrow = (label: string, icon: 'chevron-back' | 'chevron-forward', by: number, off: boolean) => <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={off} onPress={() => move(by)} style={{padding: 10, opacity: off ? 0.25 : 1}}><Ionicons name={icon} size={22} color={c.text}/></Pressable>;
  return <View style={{borderWidth: 1, borderColor: c.line, borderRadius: 14, padding: 8}}>
    <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>{arrow('Month before', 'chevron-back', -1, first <= today)}<Text style={{fontWeight: '700'}}>{monthLabel(shown.year, shown.month)}</Text>{arrow('Next month', 'chevron-forward', 1, end >= last)}</View>
    <View style={{flexDirection: 'row'}}>{['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(day => <Text key={day} style={{width: '14.28%', textAlign: 'center', fontSize: 11, color: c.muted}}>{day}</Text>)}</View>
    <View style={{flexDirection: 'row', flexWrap: 'wrap'}}>{monthDays(shown.year, shown.month).map((day, index) => {
      if (!day) return <View key={index} style={{width: '14.28%', height: 42}}/>;
      const key = dayKey(new Date(shown.year, shown.month, day)), off = key < today || key > last, chosen = key === value;
      return <Pressable key={index} accessibilityRole="button" accessibilityLabel={dayLabel(key)} accessibilityState={{selected: chosen, disabled: off}} disabled={off} onPress={() => onChange(key)} style={{width: '14.28%', height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21, backgroundColor: chosen ? c.accent : 'transparent', opacity: off ? 0.3 : 1}}><Text style={{fontWeight: chosen ? '800' : '500', color: chosen ? c.dark ? '#08251B' : '#FFFFFF' : c.text}}>{day}</Text></Pressable>;
    })}</View>
  </View>;
}

// What a customer sees first when they contact a flight service: prices, then one short form.
export function FlightMenu({token, listingID, title, onClose, onSent, initialRouteID = ''}: {token: string; listingID: string; title: string; onClose: () => void; onSent: (conversationID: string) => void; initialRouteID?: string}) {
  const c = useAccountDesign(), inset = useSafeAreaInsets();
  const [routes, setRoutes] = useState<FlightRoute[] | null>(null), [error, setError] = useState(''), [type, setType] = useState<FlightType | ''>(''), [search, setSearch] = useState('');
  const [route, setRoute] = useState<FlightRoute | null>(null), [date, setDate] = useState(''), [people, setPeople] = useState(1), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [failure, setFailure] = useState('');
  const alive = useRef(true), sending = useRef(false), reference = useRef({print: '', key: ''});
  useEffect(() => {alive.current = true; return () => {alive.current = false;};}, []);
  const load = useCallback(() => {setError(''); void loadFlights(listingID).then(items => {if (alive.current) setRoutes(items);}).catch(problem => {if (alive.current) setError(problem instanceof Error ? problem.message : 'The flights did not load. Please try again.');});}, [listingID]);
  useEffect(load, [load]);
  // Chosen from the flight search: go straight to the short form.
  const opened = useRef(false);
  useEffect(() => {if (!initialRouteID || opened.current || !routes) return; opened.current = true; const found = routes.find(item => item.id === initialRouteID); if (found) setRoute(found);}, [routes, initialRouteID]);
  // Nothing listed yet: go straight to the chat.
  const empty = routes !== null && routes.length === 0, close = useRef(onClose); close.current = onClose;
  useEffect(() => {if (empty) close.current();}, [empty]);
  const choose = (next: FlightRoute | null) => {setRoute(next); setFailure('');};
  const send = async () => {
    if (!route || sending.current) return;
    if (!date) {setFailure('Choose the day you want to travel.'); return;}
    sending.current = true; setBusy(true); setFailure('');
    // The same choice keeps the same reference, so a retry never sends it twice.
    const print = JSON.stringify([route.id, date, people, note.trim()]);
    if (reference.current.print !== print) reference.current = {print, key: `flight-${Crypto.randomUUID()}`};
    try {const result = await requestFlight(token, listingID, {route: route.id, date, passengers: people, note, key: reference.current.key}); if (alive.current) onSent(result.conversation_id);}
    catch (problem) {if (alive.current) setFailure(problem instanceof Error ? problem.message : 'Your request did not send. Please try again.');}
    finally {sending.current = false; if (alive.current) setBusy(false);}
  };
  const wanted = search.trim().toLowerCase();
  const list = sortFlights(routes || []).filter(item => (!type || item.flight_type === type) && (!wanted || `${item.from_city} ${item.to_city}`.toLowerCase().includes(wanted)));
  const kinds = new Set((routes || []).map(item => item.flight_type));
  const step = (label: string, by: number, off: boolean) => <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={off || busy} onPress={() => setPeople(value => value + by)} style={{width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.3 : 1}}><Ionicons name={by > 0 ? 'add' : 'remove'} size={22} color={c.text}/></Pressable>;
  return <Modal animationType="slide" onRequestClose={() => {if (route && !busy) choose(null); else if (!busy) onClose();}}><KeyboardFrame bottomInset={inset.bottom} style={{flex: 1, backgroundColor: c.background, paddingTop: inset.top}}>
    <View style={{flexDirection: 'row', alignItems: 'center', padding: 8, gap: 6, backgroundColor: c.surface}}><Pressable accessibilityRole="button" accessibilityLabel={route ? 'Back to flights' : 'Close'} disabled={busy} onPress={() => route ? choose(null) : onClose()} style={{padding: 12}}><Ionicons name="arrow-back" size={24} color={c.text}/></Pressable><View style={{flex: 1}}><Text numberOfLines={1} style={{fontSize: 17, fontWeight: '800'}}>{route ? 'Ask for this flight' : 'Flights and prices'}</Text><Text numberOfLines={1} style={{fontSize: 12, color: c.muted}}>{title}</Text></View></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding: 16, gap: 12, paddingBottom: 24}}>
      {!route ? <>
        <Text style={{fontSize: 13, color: c.muted}}>Tap a flight to ask for it. The provider answers you in the chat, even if they are busy now.</Text>
        {!!error && <Pressable accessibilityRole="button" onPress={load} style={{padding: 12}}><Text style={{color: c.danger}}>{error} Tap to try again.</Text></Pressable>}
        {routes === null && !error && <AtlSpinner accessibilityLabel="Loading flights" color={c.accent}/>}
        {(routes || []).length > 6 && <Input accessibilityLabel="Search a place" value={search} onChangeText={setSearch} placeholder="Search a place, for example Lagos" style={{padding: 12, minHeight: 46, borderWidth: 1, borderColor: c.line, borderRadius: 12}}/>}
        {kinds.size > 1 && <View style={{flexDirection: 'row', gap: 8}}>{([['', 'All'], ['local', 'Local'], ['international', 'International']] as const).map(([key, label]) => <Pressable key={label} accessibilityRole="radio" accessibilityState={{checked: type === key}} onPress={() => setType(key)} style={{paddingHorizontal: 14, minHeight: 40, justifyContent: 'center', borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: type === key ? c.accent : c.surface}}><Text style={{fontWeight: '700', color: type === key ? c.dark ? '#08251B' : '#FFFFFF' : c.text}}>{label}</Text></Pressable>)}</View>}
        {list.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${item.from_city} to ${item.to_city}, ${flightMoney(flightPrice(item), item.currency_code)}`} onPress={() => choose(item)} style={{padding: 14, gap: 8, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface}}>
          <Text style={{fontSize: 12, color: c.muted}}>{flightTypeLabel(item.flight_type)}</Text><FlightPlaces from={item.from_city} to={item.to_city}/>
          <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8}}><FlightPrice price={item.price} discount={item.discount_price} currency={item.currency_code}/><Text style={{color: c.accent, fontWeight: '700'}}>Ask for this</Text></View>
        </Pressable>)}
        {!!routes?.length && !list.length && <Text>No flight matches. Try another place, or write to the provider.</Text>}
        {!!routes?.length && <Text style={{fontSize: 12, color: c.muted}}>Prices can change. Confirm the final price with the provider before you pay.</Text>}
        <Pressable accessibilityRole="button" onPress={onClose} style={{minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: c.line}}><Text style={{fontWeight: '700', color: c.accent}}>Just write a message</Text></Pressable>
      </> : <>
        <View style={{padding: 14, gap: 8, borderRadius: 16, borderWidth: 1, borderColor: c.accent, backgroundColor: c.surface}}><Text style={{fontSize: 12, color: c.muted}}>{flightTypeLabel(route.flight_type)}</Text><FlightPlaces from={route.from_city} to={route.to_city}/><FlightPrice big price={route.price} discount={route.discount_price} currency={route.currency_code}/><Text style={{fontSize: 12, color: c.muted}}>Price for one passenger</Text></View>
        <Text style={{fontWeight: '700'}}>When do you want to travel?{date ? `  ${dayLabel(date)}` : ''}</Text><Calendar value={date} onChange={day => {setDate(day); setFailure('');}}/>
        <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}><Text style={{fontWeight: '700', flex: 1}}>How many passengers?</Text>{step('One passenger less', -1, people <= 1)}<Text accessibilityLiveRegion="polite" style={{width: 44, textAlign: 'center', fontSize: 18, fontWeight: '800'}}>{people}</Text>{step('One passenger more', 1, people >= 9)}</View>
        <Text style={{fontWeight: '700'}}>Anything else? (you can leave this empty)</Text><Input accessibilityLabel="Note for the provider" value={note} onChangeText={setNote} editable={!busy} multiline maxLength={500} placeholder="For example: morning flight, one way" style={{padding: 12, minHeight: 80, textAlignVertical: 'top', borderWidth: 1, borderColor: c.line, borderRadius: 12}}/>
        <View style={{flexDirection: 'row', justifyContent: 'space-between'}}><Text style={{fontWeight: '700'}}>Total, about</Text><Text style={{fontWeight: '800'}}>{flightMoney(flightPrice(route) * people, route.currency_code)}</Text></View>
        <Text style={{fontSize: 12, color: c.muted}}>You do not pay here. The provider confirms the final price in the chat, and you pay them directly.</Text>
        {!!failure && <Text accessibilityRole="alert" style={{color: c.danger}}>{failure}</Text>}
        <Pressable accessibilityRole="button" accessibilityState={{disabled: busy}} disabled={busy} onPress={() => void send()} style={{minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: c.accent, opacity: busy ? 0.6 : 1}}>{busy ? <AtlSpinner color={c.dark ? '#08251B' : '#FFFFFF'}/> : <Text style={{fontWeight: '800', color: c.dark ? '#08251B' : '#FFFFFF'}}>Send to the provider</Text>}</Pressable>
      </>}
    </ScrollView>
  </KeyboardFrame></Modal>;
}
