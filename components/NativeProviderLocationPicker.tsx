import {KeyboardFrame} from './KeyboardFrame';
import {KeyboardScrollView as ScrollView} from './KeyboardScroll';
import React, {useEffect, useRef, useState} from 'react';
import {Keyboard,Modal,Pressable,StyleSheet,View} from 'react-native';
import {AtlSpinner} from './AtlLoader';
import {Camera, MapView, PointAnnotation, UserLocation} from '@maplibre/maplibre-react-native';
import * as Location from 'expo-location';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ThemedText as Text, ThemedTextInput as Input} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {exactForegroundLocation} from './foregroundLocation';
import {providerAddressSearch} from './providerAddressSearch';

type Pin = {latitude: number; longitude: number};
type Found = Pin & {label?: string};
export function validProviderPin(value: unknown): value is Pin {
  const point = value as Pin | null;
  return !!point && typeof point.latitude === 'number' && typeof point.longitude === 'number' && Number.isFinite(point.latitude) && Number.isFinite(point.longitude) && Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180;
}

// Native map renderer; no portal/WebView, Google key, or application API token.
export function NativeProviderLocationPicker({initial, onChoose, onClose,title='Choose your location',hint='Tap your place on the map, or hold and move the pin. Then tap "Use this location".'}: {title?:string;hint?:string;initial?: Pin; onChoose: (pin: Pin) => void; onClose: () => void}) {
  const c = useAccountDesign(), insets = useSafeAreaInsets();
  const [pin, setPin] = useState<Pin | null>(() => validProviderPin(initial) ? initial : null);
  const [camera, setCamera] = useState(() => ({centerCoordinate: validProviderPin(initial) ? [initial.longitude, initial.latitude] : [8.6753, 9.082], zoomLevel: validProviderPin(initial) ? 15 : 5}));
  const [query, setQuery] = useState(''), [results, setResults] = useState<Found[]>([]);
  // The blue "you are here" dot, once location is allowed, and how exact the last GPS spot was.
  const [showMe, setShowMe] = useState(false), [fix, setFix] = useState<number | null>(null);
  const [activeAction, setActiveAction] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [mapFailed, setMapFailed] = useState(false), [mapLoaded, setMapLoaded] = useState(false), [mapVersion, setMapVersion] = useState(0);
  const mounted = useRef(true), flight = useRef(false), closed = useRef(false);
  useEffect(() => {mounted.current = true; void Location.getForegroundPermissionsAsync().then(p => {if (mounted.current && p.granted) setShowMe(true);}).catch(() => {}); return () => {mounted.current = false;};}, []);
  useEffect(() => {const timer = setTimeout(() => {if (mounted.current && !mapLoaded) setMapFailed(true);}, 15000); return () => clearTimeout(timer);}, [mapVersion, mapLoaded]);
  const close = () => {closed.current = true; onClose();};
  const move = (point: Pin) => {if (!validProviderPin(point) || closed.current) return; setPin({latitude: point.latitude, longitude: point.longitude}); setResults([]); setCamera({centerCoordinate: [point.longitude, point.latitude], zoomLevel: 16});};
  const chooseFeature = (feature: GeoJSON.Feature) => {
    if (closed.current || feature.geometry?.type !== 'Point') return;
    Keyboard.dismiss();
    const [longitude, latitude] = feature.geometry.coordinates;
    if (validProviderPin({latitude, longitude})) {setPin({latitude, longitude}); setFix(null);}
  };
  const run = async (action: () => Promise<void>) => {
    if (flight.current || closed.current) return; Keyboard.dismiss(); flight.current = true; setBusy(true); setError('');
    try {await action();} catch (failure) {if (mounted.current && !closed.current) setError(failure instanceof Error ? failure.message : 'We could not find where you are. Try again, or tap your place on the map.');}
    finally {flight.current = false; if (mounted.current && !closed.current) setBusy(false);}
  };
  const button = (label: string, action: () => void, disabled = false) => <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{disabled, busy: busy && activeAction === label}} onPress={() => {setActiveAction(label); action();}} style={({pressed}) => [s.button, {backgroundColor: pressed ? c.soft : c.surface, borderColor: c.line, opacity: disabled && !busy ? .5 : 1}]}><View style={{flexDirection: 'row', gap: 8, alignItems: 'center'}}>{busy && activeAction === label && <AtlSpinner accessibilityLabel={`${label} in progress`}/>}<Text style={{color: c.accent, fontWeight: '700'}}>{label}</Text></View></Pressable>;
  return <Modal animationType="slide" onRequestClose={close}><KeyboardFrame style={{flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom, backgroundColor: c.background}}>
    <ScrollView style={{maxHeight: '40%', flexGrow: 0}} contentContainerStyle={s.controls} keyboardShouldPersistTaps="handled"><Text style={s.title}>{title}</Text><Text>{hint}</Text>
      <Input accessibilityLabel="Find a location on the map" value={query} editable={!busy} onChangeText={value => {setQuery(value); setResults([]);}} placeholder="Address, city or a known place nearby" style={[s.input, {borderColor: c.line}]}/>
      <View style={s.row}>{button('Search', () => void run(async () => {const found = await providerAddressSearch(query); if (mounted.current && !closed.current) setResults(found);}), busy)}{button('Use where I am now', () => void run(async () => {const value = await exactForegroundLocation(); if (mounted.current && !closed.current) {move(value.coords); setShowMe(true); setFix(typeof value.coords.accuracy === 'number' ? value.coords.accuracy : null);}}), busy)}</View>
      {!!error && <Text accessibilityRole="alert" style={{color: c.danger}}>{error}</Text>}
      {!!results.length && <ScrollView style={{maxHeight: 120}} keyboardShouldPersistTaps="handled">{results.map((point, index) => <View key={`${point.latitude}:${point.longitude}`}>{button(point.label || `Choose result ${index + 1}: ${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`, () => {setFix(null); move(point);})}</View>)}</ScrollView>}
    </ScrollView>
    <View style={{flex: 1, minHeight: 100}}>
      <MapView key={mapVersion} style={{flex: 1}} mapStyle="https://tiles.openfreemap.org/styles/liberty" attributionEnabled onPress={chooseFeature} onDidFinishLoadingMap={() => {setMapLoaded(true); setMapFailed(false);}} onDidFailLoadingMap={() => setMapFailed(true)}>
        <Camera centerCoordinate={camera.centerCoordinate} zoomLevel={camera.zoomLevel} animationMode="moveTo"/>
        {showMe && <UserLocation visible/>}
        {pin && <PointAnnotation id="provider-location" coordinate={[pin.longitude, pin.latitude]} draggable onDragEnd={chooseFeature}><View collapsable={false} style={s.pin}/></PointAnnotation>}
      </MapView>
      {!mapLoaded && !mapFailed && <View pointerEvents="none" style={s.loading}><AtlSpinner/><Text>Loading map…</Text></View>}
    </View>
    <View style={s.controls}>
      {mapFailed && <><Text accessibilityRole="alert" style={{color: c.danger}}>The map did not load. Check your internet and try again, or use where you are now.</Text>{button('Try again', () => {setMapFailed(false); setMapLoaded(false); setMapVersion(value => value + 1);})}</>}
      <Text>{pin ? `Selected: ${pin.latitude.toFixed(6)}, ${pin.longitude.toFixed(6)}` : 'Tap your place on the map first.'}</Text>
      {pin && fix !== null && <Text style={{color: fix > 50 ? c.danger : c.text}}>{fix > 50 ? `Your phone is only sure to about ${Math.ceil(fix)} m. Move the pin to your exact spot before you continue.` : `Your phone's location, correct to about ${Math.max(5, Math.ceil(fix))} m. Move the pin if it is not exactly right.`}</Text>}
      <View style={s.row}><View style={{flex: 1}}>{button('Use this location', () => {if (pin && !closed.current) {closed.current = true; onChoose({...pin});}}, busy || !pin)}</View><View>{button('Cancel', close)}</View></View>
    </View>
  </KeyboardFrame></Modal>;
}
const s = StyleSheet.create({controls: {padding: 14, gap: 8}, row: {flexDirection: 'row', gap: 8}, title: {fontSize: 19, fontWeight: '700'}, input: {padding: 12, borderWidth: 1, borderRadius: 12}, button: {padding: 12, minHeight: 44, borderWidth: 1, borderRadius: 12}, pin: {width: 26, height: 26, backgroundColor: '#087B58', borderRadius: 13, borderWidth: 4, borderColor: '#FFFFFF'}, loading: {position: 'absolute', top: 12, alignSelf: 'center', padding: 10, borderRadius: 12, backgroundColor: '#E3F8EF'}});
