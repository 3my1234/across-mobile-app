import React, {useEffect, useRef, useState} from 'react';
import {Alert,Pressable,View} from 'react-native';
import {AtlSpinner} from './AtlLoader';
import {Ionicons} from '@expo/vector-icons';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {providerRequest} from './nativeProviderApi';
import {FlightPlaces, FlightPrice} from './FlightMenu';
import {dayLabel, FlightDetails, FlightRequest, flightMoney, flightPrice, flightStatusLabel, flightTypeLabel} from './flightCards';

export function FlightSummary({flight, note}: {flight: FlightDetails; note?: string}) {
  const c = useAccountDesign();
  return <View style={{gap: 6}}><Text style={{fontSize: 12, color: c.muted}}>{flightTypeLabel(flight.flight_type)}</Text><FlightPlaces from={flight.from_city} to={flight.to_city}/>
    <Text>{dayLabel(flight.travel_date)} {'·'} {flight.passengers} {flight.passengers === 1 ? 'passenger' : 'passengers'}</Text>
    <FlightPrice price={flight.price} discount={flight.discount_price} currency={flight.currency_code}/>
    {flight.passengers > 1 && <Text style={{fontSize: 13, color: c.muted}}>Total, about {flightMoney(flightPrice(flight) * flight.passengers, flight.currency_code)}</Text>}
    {!!note && <Text>{note}</Text>}</View>;
}

// A flight request inside a chat. The provider answers with one tap.
export function FlightRequestCard({token, request, role, onAnswered}: {token: string; request: FlightRequest; role: 'customer' | 'provider'; onAnswered: () => void}) {
  const c = useAccountDesign(), [busy, setBusy] = useState(''), [answered, setAnswered] = useState(''), [error, setError] = useState('');
  const alive = useRef(true), working = useRef(false);
  useEffect(() => {alive.current = true; return () => {alive.current = false;};}, []);
  // The chat refresh brings the saved answer; until then keep what was just tapped.
  useEffect(() => {setAnswered('');}, [request.status]);
  const status = answered || request.status;
  const answer = (next: 'accepted' | 'rejected' | 'completed') => {
    if (working.current) return;
    const words = {accepted: ['Is this flight available?', 'The customer will be told it is available.', 'Yes, available'], rejected: ['Not available?', 'The customer will be told it is not available.', 'Not available'], completed: ['Is this flight done?', 'Use this when the customer has their ticket.', 'Yes, done']}[next];
    Alert.alert(words[0], words[1], [{text: 'Cancel', style: 'cancel'}, {text: words[2], onPress: () => {void (async () => {
      if (working.current || !alive.current) return;
      working.current = true; setBusy(next); setError('');
      try {await providerRequest(token, `/providers/me/requests/${request.request_id}`, {method: 'PATCH', body: JSON.stringify({status: next})}); if (alive.current) {setAnswered(next); onAnswered();}}
      catch (problem) {if (alive.current) {setError(problem instanceof Error ? problem.message : 'Your answer did not send. Please try again.'); onAnswered();}}
      finally {working.current = false; if (alive.current) setBusy('');}
    })();}}]);
  };
  const button = (label: string, next: 'accepted' | 'rejected' | 'completed', strong = false) => <Pressable accessibilityRole="button" accessibilityState={{disabled: !!busy}} disabled={!!busy} onPress={() => answer(next)} style={{flex: 1, minHeight: 46, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: strong ? c.accent : c.line, backgroundColor: strong ? c.accent : c.surface, opacity: busy ? 0.6 : 1}}>{busy === next ? <AtlSpinner color={strong ? '#FFFFFF' : c.accent}/> : <Text style={{fontWeight: '700', textAlign: 'center', color: strong ? c.dark ? '#08251B' : '#FFFFFF' : c.text}}>{label}</Text>}</Pressable>;
  const tone = status === 'accepted' || status === 'completed' ? c.accent : status === 'rejected' || status === 'cancelled' ? c.danger : c.muted;
  return <View style={{minWidth: 230, padding: 12, gap: 10, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface}}>
    <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}><Ionicons name="airplane" size={18} color={c.accent}/><Text style={{flex: 1, fontWeight: '800'}}>Flight request</Text></View>
    <FlightSummary flight={request.flight} note={request.note}/>
    <View style={{alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, borderWidth: 1, borderColor: tone}}><Text accessibilityLiveRegion="polite" style={{fontSize: 12, fontWeight: '700', color: tone}}>{flightStatusLabel(status)}</Text></View>
    {role === 'provider' && status === 'pending' && <View style={{flexDirection: 'row', gap: 8}}>{button('Available', 'accepted', true)}{button('Not available', 'rejected')}</View>}
    {role === 'provider' && status === 'accepted' && <View style={{flexDirection: 'row'}}>{button('Customer has the ticket', 'completed')}</View>}
    {role === 'customer' && status === 'accepted' && <Text style={{fontSize: 12, color: c.muted}}>Confirm the final price here before you pay. You pay the provider directly, not ATL Xpres.</Text>}
    {!!error && <Text accessibilityRole="alert" style={{color: c.danger, fontSize: 12}}>{error}</Text>}
  </View>;
}
