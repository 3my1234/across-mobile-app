import React, {useState} from 'react';
import {Pressable, View} from 'react-native';
import {ThemedText as Text, ThemedTextInput as Input} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';

export type ProductDetails = {condition: '' | 'new' | 'used' | 'refurbished'; brand: string; colors: string[]; sizes: string[]};
export const emptyProductDetails = (): ProductDetails => ({condition: '', brand: '', colors: [], sizes: []});

export const conditionLabels: Record<string, string> = {new: 'New', used: 'Used', refurbished: 'Refurbished (fixed like new)'};
const colourIdeas = ['Black', 'White', 'Red', 'Blue', 'Green', 'Yellow', 'Brown', 'Pink', 'Grey', 'Gold', 'Silver'];
const sizeIdeas = ['S', 'M', 'L', 'XL', 'XXL', '38', '40', '42', '44', '1 litre', '5 litres'];
const includeIdeas = ['Inspection', 'Labour', 'Materials', 'Transport', 'Cleaning after work'];

// Tap a suggestion or type your own; tap a chosen one to remove it.
export function ChipList({label, help, values, ideas, onChange, disabled, max = 20, placeholder}: {label: string; help?: string; values: string[]; ideas: string[]; onChange: (values: string[]) => void; disabled?: boolean; max?: number; placeholder: string}) {
  const c = useAccountDesign();
  const [text, setText] = useState('');
  const has = (value: string) => values.some(item => item.toLowerCase() === value.toLowerCase());
  const add = (value: string) => {const clean = value.trim().slice(0, 40); if (!clean || has(clean) || values.length >= max) return; onChange([...values, clean]); setText('');};
  const chip = (value: string, chosen: boolean) => <Pressable key={value} accessibilityRole="button" accessibilityLabel={chosen ? `Remove ${value}` : `Add ${value}`} disabled={disabled} onPress={() => chosen ? onChange(values.filter(item => item !== value)) : add(value)} style={{flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 38, borderRadius: 19, borderWidth: 1, borderColor: chosen ? c.accent : c.line, backgroundColor: chosen ? c.soft : c.surface}}>
    <Text style={{fontWeight: chosen ? '700' : '400'}}>{chosen ? '✓ ' : '+ '}{value}</Text>
  </Pressable>;
  return <View style={{gap: 8}}>
    <Text style={{fontWeight: '700'}}>{label}</Text>{!!help && <Text style={{fontSize: 13, color: c.muted}}>{help}</Text>}
    {values.length > 0 && <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>{values.map(value => chip(value, true))}</View>}
    <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>{ideas.filter(idea => !has(idea)).map(idea => chip(idea, false))}</View>
    <View style={{flexDirection: 'row', gap: 8}}>
      <Input accessibilityLabel={`${label}: type your own`} editable={!disabled} value={text} onChangeText={setText} onSubmitEditing={() => add(text)} placeholder={placeholder} returnKeyType="done" style={{flex: 1, borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 12, minHeight: 46}}/>
      <Pressable accessibilityRole="button" disabled={disabled || !text.trim()} onPress={() => add(text)} style={{minHeight: 46, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: c.line, justifyContent: 'center', opacity: text.trim() ? 1 : .5}}><Text style={{color: c.accent, fontWeight: '700'}}>Add</Text></Pressable>
    </View>
  </View>;
}

// What buyers want to know before they message: condition, brand, colours and sizes.
export function ProductDetailsFields({details, onChange, disabled}: {details?: Partial<ProductDetails> | null; onChange: (details: ProductDetails) => void; disabled?: boolean}) {
  const c = useAccountDesign();
  const value: ProductDetails = {...emptyProductDetails(), ...(details || {})};
  const set = (patch: Partial<ProductDetails>) => onChange({...value, ...patch});
  return <View style={{gap: 14, borderWidth: 1, borderColor: c.line, borderRadius: 16, padding: 14}}>
    <Text style={{fontSize: 17, fontWeight: '700'}}>Details buyers want to know</Text>
    <Text style={{fontSize: 13, color: c.muted}}>All optional. Tap what fits your product.</Text>
    <Text style={{fontWeight: '700'}}>Is it new or used?</Text>
    <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>{(['new', 'used', 'refurbished'] as const).map(option => {const chosen = value.condition === option; return <Pressable key={option} accessibilityRole="radio" accessibilityState={{checked: chosen, disabled}} disabled={disabled} onPress={() => set({condition: chosen ? '' : option})} style={{paddingHorizontal: 14, minHeight: 40, justifyContent: 'center', borderRadius: 20, borderWidth: 1, borderColor: chosen ? c.accent : c.line, backgroundColor: chosen ? c.soft : c.surface}}><Text style={{fontWeight: chosen ? '700' : '400'}}>{conditionLabels[option]}</Text></Pressable>;})}</View>
    <View style={{gap: 6}}><Text style={{fontWeight: '700'}}>Brand (if it has one)</Text><Input accessibilityLabel="Brand" editable={!disabled} value={value.brand} maxLength={80} onChangeText={brand => set({brand})} placeholder="For example: Samsung, Nike, Dangote" style={{borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 12, minHeight: 46}}/></View>
    <ChipList label="Colours you have" help="Add every colour the buyer can choose." values={value.colors} ideas={colourIdeas} onChange={colors => set({colors})} disabled={disabled} placeholder="Another colour"/>
    <ChipList label="Sizes you have" help="Clothes, shoes, or amounts like 1 litre." values={value.sizes} ideas={sizeIdeas} onChange={sizes => set({sizes})} disabled={disabled} placeholder="Another size"/>
  </View>;
}

// What the customer gets and when the provider works.
export function ServiceDetailsFields({includes, hours, onChange, disabled}: {includes?: string[]; hours?: string; onChange: (patch: {includes?: string[]; working_hours?: string}) => void; disabled?: boolean}) {
  const c = useAccountDesign();
  return <View style={{gap: 14, borderWidth: 1, borderColor: c.line, borderRadius: 16, padding: 14}}>
    <Text style={{fontSize: 17, fontWeight: '700'}}>Help customers decide (optional)</Text>
    <ChipList label="What is included in your price?" values={includes || []} ideas={includeIdeas} onChange={value => onChange({includes: value})} disabled={disabled} placeholder="Something else included"/>
    <View style={{gap: 6}}><Text style={{fontWeight: '700'}}>Days and hours you work</Text><Input accessibilityLabel="Days and hours you work" editable={!disabled} value={hours || ''} maxLength={200} onChangeText={working_hours => onChange({working_hours})} placeholder="For example: Monday to Saturday, 8am to 6pm" style={{borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 12, minHeight: 46}}/></View>
  </View>;
}
