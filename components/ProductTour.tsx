import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Pressable, StyleSheet, useWindowDimensions, View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {accountTag} from './discoveryClient';

export type TourKind = 'customer' | 'provider';
export const tourSteps: Record<TourKind, {target: string; title: string; text: string}[]> = {
  customer: [
    {target: 'home-search', title: 'Find what you need', text: 'Write the name of a product here. The adverts below it are from our providers.'},
    {target: 'tab-services', title: 'Services', text: 'Find drivers, artisans, flights, hotels and more near you.'},
    {target: 'tab-messages', title: 'Chat', text: 'Talk to sellers and providers here. Their answers come here too.'},
    {target: 'tab-account', title: 'Account', text: 'Do you sell something or offer a service? Open Account, then My business, to switch.'},
  ],
  provider: [
    {target: 'tab-overview', title: 'Overview', text: 'See your new bookings and questions, and what is happening today.'},
    {target: 'tab-catalog', title: 'Listings', text: 'Add your products and services here, with photos and videos.'},
    {target: 'tab-messages', title: 'Chats', text: 'Customers write to you here. Answer them quickly to get more work.'},
    {target: 'tab-more', title: 'More', text: 'Pay for your plan, send your documents, and tap Switch to customer to shop.'},
  ],
};

// Screens register the parts a tour points at. A part that is not on screen is skipped over
// gracefully: its message is shown in the middle instead.
const targets = new Map<string, View>();
export const tourTarget = (kind: TourKind, name: string) => (node: View | null) => {const key = kind + ':' + name; if (node) targets.set(key, node); else targets.delete(key);};
const storageKey = (kind: TourKind, owner: string) => `atl:tour:v1:${kind}:${accountTag(owner)}`;
const listeners = new Set<(kind: TourKind) => void>();
// "Show me around" in Account and in More.
export function replayTour(kind: TourKind) {listeners.forEach(listener => listener(kind));}

export function ProductTour({kind, token, ready}: {kind: TourKind; token: string; ready: boolean}) {
  const c = useAccountDesign(), screen = useWindowDimensions();
  const [step, setStep] = useState(-1), [spot, setSpot] = useState<{x: number; y: number; width: number; height: number} | null>(null), [asked, setAsked] = useState(false);
  const layer = useRef<View | null>(null), steps = tourSteps[kind];
  useEffect(() => {const listen = (wanted: TourKind) => {if (wanted === kind) setAsked(true);}; listeners.add(listen); return () => {listeners.delete(listen);};}, [kind]);
  // Once for each person on this phone. If storage fails, never risk showing it every time.
  useEffect(() => {
    if (!ready || step >= 0) return;
    let alive = true;
    const timer = setTimeout(() => {void (async () => {
      let seen = true;
      try {seen = !!(await AsyncStorage.getItem(storageKey(kind, token)));} catch {/* keep quiet */}
      if (alive && (asked || !seen)) {setAsked(false); setStep(0);}
    })();}, asked ? 250 : 1200);
    return () => {alive = false; clearTimeout(timer);};
  }, [ready, asked, kind, token, step]);
  useEffect(() => {if (!ready && step >= 0) setStep(-1);}, [ready, step]);
  const measure = useCallback(() => {
    const node = step >= 0 ? targets.get(kind + ':' + steps[step].target) : null, base = layer.current;
    if (!node || !base) {setSpot(null); return;}
    base.measureInWindow((bx, by) => node.measureInWindow((x, y, width, height) => setSpot(width > 0 && height > 0 ? {x: x - bx, y: y - by, width, height} : null)));
  }, [step, kind, steps]);
  useEffect(() => {if (step >= 0) measure();}, [step, measure, screen.width, screen.height]);
  const finish = () => {setStep(-1); setSpot(null); void AsyncStorage.setItem(storageKey(kind, token), '1').catch(() => {});};
  if (step < 0 || !ready) return null;
  const current = steps[step], last = step === steps.length - 1, pad = 6;
  const box = spot && {left: Math.max(0, spot.x - pad), top: Math.max(0, spot.y - pad), width: spot.width + pad * 2, height: spot.height + pad * 2};
  const dim = {position: 'absolute' as const, backgroundColor: '#000000B8'};
  const below = !box || box.top < screen.height / 2;
  return <View ref={layer} collapsable={false} onLayout={measure} accessibilityViewIsModal style={[StyleSheet.absoluteFill, {zIndex: 900, elevation: 900}]}>
    {box ? <>
      <View style={[dim, {left: 0, right: 0, top: 0, height: box.top}]}/><View style={[dim, {left: 0, right: 0, top: box.top + box.height, bottom: 0}]}/>
      <View style={[dim, {left: 0, top: box.top, width: box.left, height: box.height}]}/><View style={[dim, {left: box.left + box.width, right: 0, top: box.top, height: box.height}]}/>
      <View pointerEvents="none" style={{position: 'absolute', ...box, borderWidth: 2, borderColor: '#75FFCB', borderRadius: 12}}/>
    </> : <View style={[dim, StyleSheet.absoluteFill]}/>}
    {/* Blocks taps on the page while the tour is open. */}
    <Pressable accessible={false} style={StyleSheet.absoluteFill}/>
    <View style={{position: 'absolute', left: 16, right: 16, ...(!box ? {top: screen.height * 0.35} : below ? {top: box.top + box.height + 14} : {bottom: Math.max(16, screen.height - box.top + 14)}), padding: 16, gap: 10, borderRadius: 18, backgroundColor: c.surface}}>
      <Text style={{fontSize: 12, color: c.muted}}>{step + 1} of {steps.length}</Text>
      <Text accessibilityRole="header" style={{fontSize: 18, fontWeight: '800'}}>{current.title}</Text><Text accessibilityLiveRegion="polite" style={{fontSize: 15, lineHeight: 21}}>{current.text}</Text>
      <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
        <Pressable accessibilityRole="button" onPress={finish} style={{minHeight: 46, paddingRight: 16, justifyContent: 'center'}}><Text style={{color: c.muted, fontWeight: '700'}}>{last ? '' : 'Skip'}</Text></Pressable><View style={{flex: 1}}/>
        {step > 0 && <Pressable accessibilityRole="button" onPress={() => setStep(step - 1)} style={{minHeight: 46, paddingHorizontal: 16, justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: c.line}}><Text style={{fontWeight: '700'}}>Back</Text></Pressable>}
        <Pressable accessibilityRole="button" onPress={() => last ? finish() : setStep(step + 1)} style={{minHeight: 46, paddingHorizontal: 20, justifyContent: 'center', borderRadius: 12, backgroundColor: c.accent}}><Text style={{fontWeight: '800', color: c.dark ? '#08251B' : '#FFFFFF'}}>{last ? 'Done' : 'Next'}</Text></Pressable>
      </View>
    </View>
  </View>;
}
