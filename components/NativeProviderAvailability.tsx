import {KeyboardScrollView as ScrollView} from './KeyboardScroll';
import {ProviderPanel} from './ProviderPanel';
import {ProviderPostImages} from './ProviderPostImages';
import React, {useRef, useState, useEffect} from 'react';
import {Alert,Pressable,View} from 'react-native';
import {AtlSpinner} from './AtlLoader';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ThemedText as Text, ThemedTextInput as Input} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {KeyboardFrame} from './KeyboardFrame';
import {providerRequest} from './nativeProviderApi';
import {availabilityPayload, AvailabilityDraft} from './providerBookingPolicy';

export function NativeProviderAvailability({embedded = false, token, service, onClose}: {embedded?: boolean; token: string; service: {id: string; title: string; media_urls?: string[]}; onClose: () => void}) {
  const c = useAccountDesign(), safeInsets = useSafeAreaInsets(), insets = embedded ? {top: 0, bottom: 0} : safeInsets;
  const [form, setForm] = useState<AvailabilityDraft>({startDate: '', startTime: '', endDate: '', endTime: '', capacity: '1'});
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const alive = useRef(true), flight = useRef(false);
  useEffect(() => {alive.current = true; return () => {alive.current = false;};}, []);
  const save = () => {
    if (flight.current) return;
    let payload: ReturnType<typeof availabilityPayload>;
    try {payload = availabilityPayload(form);} catch (failure) {setError(failure instanceof Error ? failure.message : 'Please check the dates and the number of customers.'); return;}
    Alert.alert('Is this correct?', `${new Date(payload.starts_at).toLocaleString()} to ${new Date(payload.ends_at).toLocaleString()} · Customers: ${payload.capacity}`, [{text: 'Cancel', style: 'cancel'}, {text: 'Save', onPress: () => {void (async () => {
      if (flight.current || !alive.current) return; flight.current = true; setBusy(true); setError(''); setNotice('');
      try {await providerRequest(token, `/providers/me/listings/${service.id}/availability`, {method: 'POST', body: JSON.stringify(payload)}); if (alive.current) setNotice('Saved. Bookings you already have are still kept.');}
      catch (failure) {if (alive.current) setError(`${failure instanceof Error ? failure.message : 'We could not save this.'} Check before you try again.`);}
      finally {flight.current = false; if (alive.current) setBusy(false);}
    })();}}]);
  };
  const field = (key: keyof AvailabilityDraft, label: string, placeholder: string) => <View style={{gap: 6}}><Text>{label}</Text><Input accessibilityLabel={label} editable={!busy} value={form[key]} onChangeText={value => setForm(old => ({...old, [key]: value}))} placeholder={placeholder} keyboardType={key === 'capacity' ? 'number-pad' : 'numbers-and-punctuation'} style={{padding: 12, minHeight: 46, borderWidth: 1, borderColor: c.line, borderRadius: 12}}/></View>;
  return <ProviderPanel embedded={embedded} onClose={onClose}><KeyboardFrame bottomInset={insets.bottom} style={{flex: 1, paddingTop: insets.top, backgroundColor: c.background}}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding: 16, gap: 12}}>
    <Pressable accessibilityRole="button" onPress={onClose} style={{padding: 12}}><Text style={{color: c.accent}}>Back</Text></Pressable>
    <Text style={{fontSize: 20, fontWeight: '700'}}>Set when you are free</Text><Text>{service.title}</Text><ProviderPostImages title={service.title} urls={service.media_urls}/><Text>Choose the days and times you are free. You can check everything before you save.</Text>
    {field('startDate', 'Start date', 'YYYY-MM-DD')}{field('startTime', 'Start time', 'HH:MM')}{field('endDate', 'End date', 'YYYY-MM-DD')}{field('endTime', 'End time', 'HH:MM')}{field('capacity', 'How many customers can you take at this time?', '1')}
    <Text>This is the number of people, guests or cars you can take. If you save the same time again, the number changes but bookings you already have stay.</Text>
    {!!error && <Text accessibilityRole="alert" style={{color: c.danger}}>{error}</Text>}{!!notice && <Text accessibilityLiveRegion="polite">{notice}</Text>}{busy && <AtlSpinner/>}
    <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{disabled: busy}} onPress={save} style={{padding: 14, minHeight: 46, borderRadius: 12, backgroundColor: c.soft}}><Text style={{color: c.accent, fontWeight: '700'}}>Check and save</Text></Pressable>
  </ScrollView></KeyboardFrame></ProviderPanel>;
}
