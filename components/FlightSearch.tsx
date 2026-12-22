import React, {useCallback, useEffect, useRef, useState} from 'react';
import {BackHandler,Pressable,View} from 'react-native';
import {AtlSpinner} from './AtlLoader';
import {KeyboardScrollView as ScrollView} from './KeyboardScroll';
import {KeyboardFrame} from './KeyboardFrame';
import {Ionicons} from '@expo/vector-icons';
import {ThemedText as Text, ThemedTextInput as Input} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {ProviderIdentity} from './ProviderIdentity';
import {FlightMenu, FlightPlaces, FlightPrice} from './FlightMenu';
import {FlightOffer, FlightType, flightHome, flightTypeLabel, searchFlights} from './flightCards';

// Compare every provider's price for a route, cheapest first, then ask for one.
export function FlightSearch({token, onClose, onSent}: {token: string | null; onClose: () => void; onSent: (conversationID: string) => void}) {
  const c = useAccountDesign();
  const [from, setFrom] = useState(() => flightHome()), [to, setTo] = useState(''), [type, setType] = useState<FlightType | ''>('');
  const [items, setItems] = useState<FlightOffer[] | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [chosen, setChosen] = useState<FlightOffer | null>(null);
  const alive = useRef(true), latest = useRef(0);
  useEffect(() => {alive.current = true; return () => {alive.current = false;};}, []);
  useEffect(() => {const back = BackHandler.addEventListener('hardwareBackPress', () => {if (!chosen) onClose(); return !chosen;}); return () => back.remove();}, [chosen, onClose]);
  const search = useCallback((next: {from?: string; to?: string; type?: FlightType | ''} = {}) => {
    const wanted = {from, to, type, ...next}, request = ++latest.current;
    setBusy(true); setError('');
    void searchFlights(wanted.from, wanted.to, wanted.type).then(found => {if (alive.current && request === latest.current) setItems(found);})
      .catch(problem => {if (alive.current && request === latest.current) setError(problem instanceof Error ? problem.message : 'The flights did not load. Please try again.');})
      .finally(() => {if (alive.current && request === latest.current) setBusy(false);});
  }, [from, to, type]);
  // Show what is on offer at once, starting from the person's own city.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {search();}, []);
  const swap = () => {const a = from, b = to; setFrom(b); setTo(a); search({from: b, to: a});};
  const field = (label: string, value: string, change: (v: string) => void, hint: string) => <View style={{flex: 1, gap: 4}}><Text style={{fontSize: 12, fontWeight: '700', color: c.muted}}>{label}</Text><Input accessibilityLabel={label} value={value} onChangeText={change} onSubmitEditing={() => search()} returnKeyType="search" maxLength={60} placeholder={hint} placeholderTextColor={c.muted} style={{minHeight: 46, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: c.line, color: c.text}}/></View>;
  return <KeyboardFrame style={{flex: 1, backgroundColor: c.background}}>
    <View style={{flexDirection: 'row', alignItems: 'center', gap: 6, padding: 8, backgroundColor: c.surface}}><Pressable accessibilityRole="button" accessibilityLabel="Back to services" onPress={onClose} style={{padding: 12}}><Ionicons name="arrow-back" size={24} color={c.text}/></Pressable><Ionicons name="airplane" size={20} color={c.accent}/><Text style={{flex: 1, fontSize: 18, fontWeight: '800'}}>Flights</Text></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding: 16, gap: 12, paddingBottom: 32}}>
      <View style={{padding: 12, gap: 10, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface}}>
        <View style={{flexDirection: 'row', alignItems: 'flex-end', gap: 8}}>{field('From', from, setFrom, 'For example: Abuja')}<Pressable accessibilityRole="button" accessibilityLabel="Swap from and to" onPress={swap} style={{width: 44, height: 46, alignItems: 'center', justifyContent: 'center'}}><Ionicons name="swap-horizontal" size={22} color={c.accent}/></Pressable>{field('To', to, setTo, 'Anywhere')}</View>
        <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>{([['', 'All flights'], ['local', 'Local'], ['international', 'International']] as const).map(([key, label]) => <Pressable key={label} accessibilityRole="radio" accessibilityState={{checked: type === key}} onPress={() => {setType(key); search({type: key});}} style={{flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: type === key ? c.accent : c.line, backgroundColor: type === key ? c.soft : c.surface}}>{type === key && <Ionicons name="checkmark" size={15} color={c.accent}/>}<Text style={{fontWeight: type === key ? '800' : '500'}}>{label}</Text></Pressable>)}</View>
        <Pressable accessibilityRole="button" onPress={() => search()} style={{minHeight: 48, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: c.accent}}><Ionicons name="search" size={18} color={c.dark ? '#08251B' : '#FFFFFF'}/><Text style={{fontWeight: '800', color: c.dark ? '#08251B' : '#FFFFFF'}}>Find flights</Text></Pressable>
      </View>
      {busy && <AtlSpinner accessibilityLabel="Looking for flights" color={c.accent}/>}
      {!!error && <Pressable accessibilityRole="button" onPress={() => search()}><Text style={{color: c.danger}}>{error} Tap to try again.</Text></Pressable>}
      {!busy && !error && items?.length === 0 && <View style={{padding: 16, gap: 6, alignItems: 'center'}}><Ionicons name="airplane-outline" size={30} color={c.muted}/><Text style={{textAlign: 'center', fontWeight: '700'}}>No flight offers match yet.</Text><Text style={{textAlign: 'center', color: c.muted}}>Try another place, or clear "To" to see everything from {from || 'your city'}.</Text></View>}
      {!!items?.length && <Text style={{fontSize: 12, color: c.muted}}>Cheapest first. Prices can change: the provider confirms the final price in the chat, and you pay them directly.</Text>}
      {(items || []).map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${item.from_city} to ${item.to_city} with ${item.listing_title}`} onPress={() => token ? setChosen(item) : setError('Sign in to ask for a flight.')} style={{padding: 14, gap: 8, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface}}>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}><View style={{flex: 1, minWidth: 0}}>{item.provider_identity ? <ProviderIdentity identity={item.provider_identity} compact/> : <Text numberOfLines={1} style={{fontWeight: '700'}}>{item.listing_title}</Text>}</View><Text style={{fontSize: 12, color: c.muted}}>{flightTypeLabel(item.flight_type)}</Text></View>
        <FlightPlaces from={item.from_city} to={item.to_city}/>
        <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}><FlightPrice price={item.price} discount={item.discount_price} currency={item.currency_code}/><Text style={{color: c.accent, fontWeight: '700'}}>Ask for this</Text></View>
      </Pressable>)}
    </ScrollView>
    {chosen && token && <FlightMenu token={token} listingID={chosen.listing_id} title={chosen.listing_title} initialRouteID={chosen.id} onClose={() => setChosen(null)} onSent={id => {setChosen(null); onSent(id);}}/>}
  </KeyboardFrame>;
}
