import React, {useState} from 'react';
import {Pressable, Switch, View} from 'react-native';
import {ThemedText as Text, ThemedTextInput as Input} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {ProviderPost} from './providerPublishingPolicy';

export const productTypeIdeas = ['Phones and tablets', 'Electronics', 'Clothing', 'Shoes', 'Bags', 'Beauty', 'Food and drinks', 'Home and kitchen', 'Furniture', 'Building materials', 'Cars and parts', 'Baby and kids', 'Health', 'Books', 'Sports'];
export function NativeProviderProductOptions({draft, patch, busy, errors = {}, section = 'all'}: {draft: ProviderPost; patch: (key: string, value: unknown) => void; busy: boolean; errors?: Record<string, string>; section?: 'all' | 'details' | 'location'}) {
  const c = useAccountDesign();
  const [originalPrice,setOriginalPrice]=useState(draft.compare_at_price!=null);
  const field = (key: string, label: string) => <View style={{gap: 6}}><Text>{label}</Text><Input accessibilityLabel={label} editable={!busy} value={draft[key] == null ? '' : String(draft[key])} keyboardType="decimal-pad" onChangeText={text => patch(key, text.trim() ? Number(text) : null)} style={{padding: 12, borderRadius: 12, borderWidth: 1, borderColor: errors[key] ? c.danger : c.line}}/>{!!errors[key] && <Text accessibilityRole="alert" style={{color: c.danger}}>{errors[key]}</Text>}</View>;
  const choice = (label: string, checked: boolean, action: () => void) => <Pressable accessibilityRole="radio" accessibilityState={{checked, disabled: busy}} disabled={busy} onPress={action} style={{padding: 12, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: checked ? c.soft : c.surface}}><Text>{label}</Text></Pressable>;
  return <View style={{gap: 12}}>
    {section !== 'details' && <><Text style={{fontSize: 18, fontWeight: '700'}}>Where are the goods now?</Text>
    {choice('I already have the goods', draft.fulfillment_mode === 'merchant_local', () => {patch('fulfillment_mode', 'merchant_local'); patch('stock_state', 'locally_available');})}
    {choice('I bring the goods from another country', draft.fulfillment_mode === 'merchant_cross_border', () => {patch('fulfillment_mode', 'merchant_cross_border'); patch('stock_state', 'foreign_stock'); patch('inventory_latitude', null); patch('inventory_longitude', null);})}
    {draft.fulfillment_mode === 'merchant_cross_border' && <>{choice('The goods are ready abroad', draft.stock_state === 'foreign_stock', () => patch('stock_state', 'foreign_stock'))}{choice('I buy them after the customer orders', draft.stock_state === 'import_on_demand', () => patch('stock_state', 'import_on_demand'))}</>}
    <Text>You are responsible for getting the goods to the buyer.</Text>
    </>}
    {section !== 'location' && <><Text>What kind of product is it? Tap one or type your own.</Text><Input accessibilityLabel="What kind of product is it?" editable={!busy} value={(draft.category_path || []).join(' > ')} onChangeText={value => patch('category_path', value.split('>').map(part => part.trim()))} placeholder="For example: Food or Clothing" style={{padding: 12, borderWidth: 1, borderColor: c.line, borderRadius: 12}}/>
    {/* Common names keep categories the same across sellers, so buyers' category filter finds everything. */}
    <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>{productTypeIdeas.map(idea => {const chosen = (draft.category_path || [])[0]?.toLowerCase() === idea.toLowerCase(); return <Pressable key={idea} accessibilityRole="radio" accessibilityState={{checked: chosen, disabled: busy}} disabled={busy} onPress={() => patch('category_path', [idea])} style={{paddingHorizontal: 12, minHeight: 36, justifyContent: 'center', borderRadius: 18, borderWidth: 1, borderColor: chosen ? c.accent : c.line, backgroundColor: chosen ? c.soft : c.surface}}><Text style={{fontWeight: chosen ? '700' : '400'}}>{idea}</Text></Pressable>;})}</View>
    {!!errors.category_path && <Text accessibilityRole="alert" style={{color: c.danger}}>{errors.category_path}</Text>}{choice(originalPrice?'Hide old price':'Show a discount: add the old price (optional)',originalPrice,()=>setOriginalPrice(!originalPrice))}{originalPrice&&field('compare_at_price','Old price, shown crossed out (optional)')}</>}
    {section !== 'details' && <><Text>How will the buyer get it?</Text>{!!errors.delivery_methods && <Text accessibilityRole="alert" style={{color: c.danger}}>{errors.delivery_methods}</Text>}{['delivery', 'pickup'].map(method => <View key={method} style={{flexDirection: 'row', alignItems: 'center', gap: 12}}><Text style={{flex: 1}}>{method === 'delivery' ? 'Delivery' : 'Buyer picks it up'}</Text><Switch disabled={busy} value={(draft.delivery_methods || []).includes(method)} onValueChange={value => patch('delivery_methods', value ? [...(draft.delivery_methods || []).filter((item: string) => item !== method), method] : (draft.delivery_methods || []).filter((item: string) => item !== method))}/></View>)}
    </>}
  </View>;
}
