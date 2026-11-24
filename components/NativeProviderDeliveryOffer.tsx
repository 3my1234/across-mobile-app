import React, {useState} from 'react';
import {Pressable, Switch, View} from 'react-native';
import {ThemedText as Text, ThemedTextInput as Input} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {deliveryAreaPayload, ProviderPost} from './providerPublishingPolicy';

export function NativeProviderDeliveryOffer({draft, patch, busy}: {draft: ProviderPost; patch: (key: string, value: unknown) => void; busy: boolean}) {
  const c = useAccountDesign();
  const [form, setForm] = useState({country: draft.inventory_country_code || 'NG', state: '', city: '', currency: draft.currency_code || 'NGN', fee: '0', itemPrice: '', primary: true, confirmed: false});
  const [error, setError] = useState(''),[advanced,setAdvanced]=useState(false);
  const field = (key: 'country' | 'state' | 'city' | 'currency' | 'fee' | 'itemPrice', label: string) => <View style={{gap: 6}}><Text>{label}</Text><Input accessibilityLabel={label} editable={!busy} value={form[key]} onChangeText={value => setForm(old => ({...old, [key]: value, confirmed: false}))} keyboardType={['fee', 'itemPrice'].includes(key) ? 'decimal-pad' : 'default'} style={{padding: 12, minHeight: 46, borderWidth: 1, borderColor: c.line, borderRadius: 12}}/></View>;
  const add = () => {try {const area = deliveryAreaPayload(form, draft); patch('delivery_areas', [...(draft.delivery_areas || []), area]); setError(''); setForm(old => ({...old, state: '', city: '', confirmed: false}));} catch (failure) {setError(failure instanceof Error ? failure.message : 'Please check the delivery area.');}};
  return <View style={{gap:12}}><Text style={{fontWeight:'700'}}>Add a delivery area</Text><Text>Country: {form.country} / Money: {form.currency}</Text>{field('state','State (optional)')}{field('city','City or area (optional)')}{field('fee',`Delivery fee (${form.currency})`)}<Text style={{fontSize:12,color:c.muted}}>Leave state and city empty only if you deliver to the whole country. The buyer pays your item price plus this delivery fee.</Text><Pressable accessibilityRole="button" disabled={busy} onPress={()=>setAdvanced(!advanced)} style={{minHeight:44,justifyContent:'center'}}><Text style={{color:c.accent}}>{advanced?'Hide':'Change the country, money type or price'}</Text></Pressable>{advanced&&<>{field('country','Country (2 letters: NG for Nigeria)')}{field('currency','Money type (3 letters: NGN for naira)')}
    <View style={{flexDirection: 'row', gap: 12, alignItems: 'center'}}><Text style={{flex: 1}}>Use my normal item price</Text><Switch disabled={busy} value={form.primary} onValueChange={primary => setForm(old => ({...old, primary, confirmed: false}))}/></View>
    {!form.primary && <>{field('itemPrice', 'Item price for this area')}<View style={{flexDirection: 'row', gap: 12, alignItems: 'center'}}><Text style={{flex: 1}}>Yes, this price is correct for this area</Text><Switch disabled={busy} value={form.confirmed} onValueChange={confirmed => setForm(old => ({...old, confirmed}))}/></View></>}
    </>}<Text>The buyer pays the item price plus the delivery fee. If you use your normal price and change it later, it changes here too. A special price for this area stays the same.</Text>
    {!!error && <Text accessibilityRole="alert" style={{color: c.danger}}>{error}</Text>}<Pressable accessibilityRole="button" disabled={busy} accessibilityState={{disabled: busy}} onPress={add} style={{padding: 12, minHeight: 46, borderRadius: 12, backgroundColor: c.soft}}><Text style={{fontWeight: '700', color: c.accent}}>Save this delivery area</Text></Pressable>
  </View>;
}
