import React, {useEffect, useState} from 'react';
import {Pressable,View} from 'react-native';
import {AtlSpinner} from './AtlLoader';
import {ThemedText as Text, ThemedTextInput as TextInput} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {providerRequest} from './nativeProviderApi';
import {DriverVehicle, VehicleType, plateLooksRight, tidyPlate, vehicleTypes} from './driverVehicle';

type Saved = DriverVehicle & {status: 'pending' | 'approved' | 'rejected'; review_notes: string};
// The driver tells customers what they drive. Our team checks it against the vehicle
// and plate photos before customers see it. Any change is checked again.
export function DriverVehicleForm({token, onSaved}: {token: string; onSaved?: (vehicle: Saved) => void}) {
  const c = useAccountDesign();
  const [saved, setSaved] = useState<Saved | null>(null), [required, setRequired] = useState(false);
  const [kind, setKind] = useState<VehicleType | ''>(''), [model, setModel] = useState(''), [colour, setColour] = useState(''), [plate, setPlate] = useState('');
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(''), [editing, setEditing] = useState(false);
  const fill = (vehicle: Saved | null) => {setSaved(vehicle); if (vehicle) {setKind(vehicle.vehicle_type); setModel(vehicle.make_model); setColour(vehicle.colour); setPlate(vehicle.plate_number);} setEditing(!vehicle || vehicle.status === 'rejected');};
  useEffect(() => {
    let alive = true; setLoading(true); setError('');
    void providerRequest(token, '/providers/me/vehicle').then(body => {if (alive) {fill(body.vehicle || null); setRequired(!!body.required_to_go_online);}})
      .catch(failure => {if (alive) setError(failure instanceof Error ? failure.message : 'Your vehicle details did not load.');})
      .finally(() => {if (alive) setLoading(false);});
    return () => {alive = false;};
  }, [token]);
  const save = () => {
    if (!kind) return setError('Choose your vehicle type.');
    if (model.trim().length < 2) return setError('Write the make and model, for example Toyota Corolla.');
    if (colour.trim().length < 2) return setError('Write the colour of your vehicle.');
    if (!plateLooksRight(plate)) return setError('Write the plate number exactly as it is on the plate, for example ABC 123 DE.');
    setBusy(true); setError('');
    void providerRequest(token, '/providers/me/vehicle', {method: 'PUT', body: JSON.stringify({vehicle_type: kind, make_model: model, colour, plate_number: tidyPlate(plate)})})
      .then(body => {fill(body.vehicle); setRequired(!!body.required_to_go_online); if (body.vehicle) onSaved?.(body.vehicle);})
      .catch(failure => setError(failure instanceof Error ? failure.message : 'That did not save. Please try again.'))
      .finally(() => setBusy(false));
  };
  const input = {borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 12, minHeight: 48, color: c.text, backgroundColor: c.surface};
  const status = saved?.status === 'approved' ? {text: 'Checked by our team. Customers can see these details.', color: c.accent}
    : saved?.status === 'pending' ? {text: 'Waiting for our team to check them against your vehicle and plate photos.', color: c.muted}
    : saved?.status === 'rejected' ? {text: `Please correct your details${saved.review_notes ? `: ${saved.review_notes}` : '.'}`, color: c.danger} : null;
  return <View style={{gap: 10, padding: 12, borderWidth: 1, borderColor: saved ? c.line : c.danger, borderRadius: 14, backgroundColor: c.surface}}>
    <Text accessibilityRole="header" style={{fontSize: 17, fontWeight: '800'}}>Your vehicle</Text>
    <Text style={{color: c.muted}}>Customers see this before they contact you, so they know if their load fits and can find your vehicle.</Text>
    {loading && <AtlSpinner accessibilityLabel="Loading your vehicle details"/>}
    {!loading && !saved && <Text accessibilityRole="alert" style={{color: c.danger, fontWeight: '700'}}>{required ? 'Add your vehicle details. You need them before you can go online.' : 'Please add your vehicle details. Customers trust drivers who show them.'}</Text>}
    {!!status && <Text accessibilityLiveRegion="polite" style={{color: status.color, fontWeight: '600'}}>{status.text}</Text>}
    {!loading && saved && !editing && <View style={{gap: 4}}>
      <Text style={{fontWeight: '700'}}>{saved.colour} {saved.make_model}</Text>
      <Text>{vehicleTypes.find(item => item.value === saved.vehicle_type)?.label} · Plate {saved.plate_number}</Text>
      <Pressable accessibilityRole="button" onPress={() => setEditing(true)} style={{minHeight: 46, justifyContent: 'center'}}><Text style={{color: c.accent, fontWeight: '700'}}>Change vehicle details</Text></Pressable>
    </View>}
    {!loading && editing && <>
      <Text style={{fontWeight: '700'}}>Vehicle type</Text>
      <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>{vehicleTypes.map(item => <Pressable key={item.value} accessibilityRole="radio" accessibilityState={{checked: kind === item.value}} accessibilityHint={item.hint} onPress={() => setKind(item.value)} style={{width: '48%', minHeight: 54, padding: 9, borderRadius: 12, borderWidth: 1, borderColor: kind === item.value ? c.accent : c.line, backgroundColor: kind === item.value ? c.soft : c.surface}}><Text style={{fontWeight: '700'}}>{item.label}</Text><Text style={{fontSize: 11, color: c.muted}}>{item.hint}</Text></Pressable>)}</View>
      <Text style={{fontWeight: '700'}}>Make and model</Text>
      <TextInput accessibilityLabel="Make and model" value={model} onChangeText={setModel} maxLength={60} placeholder="For example Toyota Corolla" placeholderTextColor={c.muted} style={input}/>
      <Text style={{fontWeight: '700'}}>Colour</Text>
      <TextInput accessibilityLabel="Colour" value={colour} onChangeText={setColour} maxLength={30} placeholder="For example Silver" placeholderTextColor={c.muted} style={input}/>
      <Text style={{fontWeight: '700'}}>Plate number</Text>
      <TextInput accessibilityLabel="Plate number" value={plate} onChangeText={value => setPlate(value.toUpperCase())} autoCapitalize="characters" autoCorrect={false} maxLength={15} placeholder="For example ABC 123 DE" placeholderTextColor={c.muted} style={input}/>
      <Text style={{fontSize: 12, color: c.muted}}>Write it exactly as on your plate. It must match your plate photo.</Text>
      <Pressable accessibilityRole="button" accessibilityState={{disabled: busy, busy}} disabled={busy} onPress={save} style={{minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#087B58', opacity: busy ? .6 : 1}}><Text style={{color: '#FFFFFF', fontWeight: '800'}}>{busy ? 'Saving…' : 'Save vehicle details'}</Text></Pressable>
      {saved && saved.status !== 'rejected' && <Pressable accessibilityRole="button" onPress={() => fill(saved)} style={{minHeight: 46, justifyContent: 'center'}}><Text style={{color: c.muted, fontWeight: '700'}}>Cancel</Text></Pressable>}
    </>}
    {!!error && <Text accessibilityRole="alert" style={{color: c.danger}}>{error}</Text>}
  </View>;
}
