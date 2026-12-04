import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {accountTag} from './discoveryClient';
import {API_URL} from './config';
import {fetchJSONWithTimeout} from './utils';

export type TourKind = 'customer' | 'provider' | 'chats' | 'townhall-customer' | 'townhall-provider';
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
  chats: [
    {target: 'chats-tab-chats', title: 'Your chats', text: 'Every private chat with a seller, provider or customer is here.'},
    {target: 'chats-tab-hall', title: 'Town Hall', text: 'Tap here to ask many sellers at once, or to see what people are asking for.'},
    {target: 'chats-search', title: 'Find a chat', text: 'Write a name or a word to find an old chat quickly.'},
  ],
  'townhall-customer': [
    {target: 'hall-post', title: 'Ask everyone at once', text: 'Say what you need and your budget. Sellers near you will reply with offers.'},
    {target: 'hall-mine', title: 'Your requests', text: 'See the requests you posted and the sellers who want to help.'},
    {target: 'hall-search', title: 'See what others want', text: 'You can also look at what other people are asking for.'},
  ],
  'townhall-provider': [
    {target: 'hall-search', title: 'Find customers', text: 'See what customers are asking for. Tick "Only what matches my business" to see work for you.'},
    {target: 'hall-list', title: 'Join a request', text: 'Tap a request and ask to join. If the customer lets you in, you can make an offer.'},
  ],
};

// Screens register the parts a tour points at. A part that is not on screen is explained
// in the middle instead.
const targets = new Map<string, View>();
export const tourTarget = (kind: TourKind, name: string) => (node: View | null) => {const key = kind + ':' + name; if (node) targets.set(key, node); else targets.delete(key);};
const storageKey = (kind: TourKind, owner: string) => `atl:tour:v1:${kind}:${accountTag(owner)}`;
// The server remembers too, so reinstalling the app or signing in on a new phone does not
// repeat a guide. Asked once per account while the app is open; if it cannot be reached,
// the phone's own memory decides.
const serverSeen = new Map<string, Promise<Set<string> | null>>();
function seenOnServer(token: string) {
  const tag = accountTag(token);
  let seen = serverSeen.get(tag);
  if (!seen) {
    seen = fetchJSONWithTimeout(`${API_URL}/api/v1/tours/seen`, {cache: 'no-store', headers: {Authorization: `Bearer ${token}`}}, 8000)
      .then(({response, body}) => response.ok && Array.isArray(body?.seen) ? new Set<string>(body.seen.map(String)) : null).catch(() => null);
    serverSeen.set(tag, seen);
    void seen.then(list => {if (!list) serverSeen.delete(tag);});
  }
  return seen;
}
function markSeen(kind: TourKind, token: string) {
  void AsyncStorage.setItem(storageKey(kind, token), '1').catch(() => {});
  void serverSeen.get(accountTag(token))?.then(list => {list?.add(kind);});
  void fetchJSONWithTimeout(`${API_URL}/api/v1/tours/${kind}/seen`, {method: 'POST', headers: {Authorization: `Bearer ${token}`}}, 8000).catch(() => {});
}
const listeners = new Set<(kind: TourKind) => void>();
// "Show me around" in Account and in More.
export function replayTour(kind: TourKind) {listeners.forEach(listener => listener(kind));}
type Box = {left: number; top: number; width: number; height: number};

// Where the message card goes: below the highlighted part when there is room, otherwise
// above it, and never over it or off the screen.
export function cardPlace(box: Box | null, area: {width: number; height: number}, card: number, gap = 14) {
  if (!box) return {top: Math.max(16, (area.height - card) / 2)};
  const below = area.height - (box.top + box.height) - gap, above = box.top - gap;
  if (below >= card || below >= above) return {top: Math.min(box.top + box.height + gap, Math.max(16, area.height - card - 16))};
  return {bottom: Math.min(area.height - box.top + gap, Math.max(16, area.height - card - 16))};
}

export function ProductTour({kind, token, ready}: {kind: TourKind; token: string; ready: boolean}) {
  const c = useAccountDesign();
  const [step, setStep] = useState(-1), [spot, setSpot] = useState<Box | null>(null), [asked, setAsked] = useState(false);
  const [area, setArea] = useState({width: 0, height: 0}), [card, setCard] = useState(190);
  const layer = useRef<View | null>(null), steps = tourSteps[kind];
  useEffect(() => {const listen = (wanted: TourKind) => {if (wanted === kind) setAsked(true);}; listeners.add(listen); return () => {listeners.delete(listen);};}, [kind]);
  // Once for each person on this phone. If storage fails, never risk showing it every time.
  useEffect(() => {
    if (!ready || step >= 0) return;
    let alive = true;
    const timer = setTimeout(() => {void (async () => {
      let seen = true;
      try {seen = !!(await AsyncStorage.getItem(storageKey(kind, token)));} catch {/* keep quiet */}
      if (!seen && !asked && (await seenOnServer(token))?.has(kind)) {seen = true; void AsyncStorage.setItem(storageKey(kind, token), '1').catch(() => {});}
      // Counted as seen the moment it opens, so leaving it half way (back button, closing
      // the app, a notification) never brings it back. "Show me around" still replays it.
      if (alive && (asked || !seen)) {setAsked(false); setStep(0); if (!seen) markSeen(kind, token);}
    })();}, asked ? 250 : 1200);
    return () => {alive = false; clearTimeout(timer);};
  }, [ready, asked, kind, token, step]);
  useEffect(() => {if (!ready && step >= 0) setStep(-1);}, [ready, step]);
  const measure = useCallback(() => {
    const node = step >= 0 ? targets.get(kind + ':' + steps[step].target) : null, base = layer.current;
    if (!node || !base) {setSpot(null); return;}
    // Both are measured on screen and subtracted, so status bars and headers cannot shift it.
    base.measureInWindow((bx, by) => node.measureInWindow((x, y, width, height) => setSpot(width > 0 && height > 0 ? {left: x - bx, top: y - by, width, height} : null)));
  }, [step, kind, steps]);
  useEffect(() => {if (step >= 0) measure();}, [step, measure]);
  const finish = () => {setStep(-1); setSpot(null); void AsyncStorage.setItem(storageKey(kind, token), '1').catch(() => {});};
  if (step < 0 || !ready) return null;
  const current = steps[step], last = step === steps.length - 1, pad = 6;
  const box = spot && area.height ? {left: Math.max(0, spot.left - pad), top: Math.max(0, spot.top - pad), width: Math.min(spot.width + pad * 2, area.width), height: spot.height + pad * 2} : null;
  const dim = {position: 'absolute' as const, backgroundColor: '#000000B8'};
  return <View ref={layer} collapsable={false} onLayout={event => {const {width, height} = event.nativeEvent.layout; setArea({width, height}); measure();}} accessibilityViewIsModal style={[StyleSheet.absoluteFill, {zIndex: 900, elevation: 900}]}>
    {box ? <>
      <View style={[dim, {left: 0, right: 0, top: 0, height: box.top}]}/><View style={[dim, {left: 0, right: 0, top: box.top + box.height, bottom: 0}]}/>
      <View style={[dim, {left: 0, top: box.top, width: box.left, height: box.height}]}/><View style={[dim, {left: box.left + box.width, right: 0, top: box.top, height: box.height}]}/>
      <View pointerEvents="none" style={{position: 'absolute', ...box, borderWidth: 2, borderColor: '#75FFCB', borderRadius: 12}}/>
    </> : <View style={[dim, StyleSheet.absoluteFill]}/>}
    {/* Blocks taps on the page while the guide is open. */}
    <Pressable accessible={false} style={StyleSheet.absoluteFill}/>
    <View onLayout={event => setCard(event.nativeEvent.layout.height)} style={{position: 'absolute', left: 16, right: 16, ...cardPlace(box, area, card), padding: 16, gap: 10, borderRadius: 18, backgroundColor: c.surface}}>
      <Text style={{fontSize: 12, color: c.muted}}>{step + 1} of {steps.length}</Text>
      <Text accessibilityRole="header" style={{fontSize: 18, fontWeight: '800'}}>{current.title}</Text><Text accessibilityLiveRegion="polite" style={{fontSize: 15, lineHeight: 21}}>{current.text}</Text>
      <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
        {!last && <Pressable accessibilityRole="button" onPress={finish} style={{minHeight: 46, paddingRight: 16, justifyContent: 'center'}}><Text style={{color: c.muted, fontWeight: '700'}}>Skip</Text></Pressable>}<View style={{flex: 1}}/>
        {step > 0 && <Pressable accessibilityRole="button" onPress={() => setStep(step - 1)} style={{minHeight: 46, paddingHorizontal: 16, justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: c.line}}><Text style={{fontWeight: '700'}}>Back</Text></Pressable>}
        <Pressable accessibilityRole="button" onPress={() => last ? finish() : setStep(step + 1)} style={{minHeight: 46, paddingHorizontal: 20, justifyContent: 'center', borderRadius: 12, backgroundColor: c.accent}}><Text style={{fontWeight: '800', color: c.dark ? '#08251B' : '#FFFFFF'}}>{last ? 'Done' : 'Next'}</Text></Pressable>
      </View>
    </View>
  </View>;
}
