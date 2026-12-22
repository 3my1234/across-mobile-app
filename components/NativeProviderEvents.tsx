import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Alert, AppState, Pressable, ScrollView as PlainScrollView, StyleSheet, View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Image} from 'expo-image';
import {ThemedText as Text, ThemedTextInput as Input} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {KeyboardScrollView as ScrollView} from './KeyboardScroll';
import {ProviderPanel} from './ProviderPanel';
import {providerRequest, putProviderPhoto} from './nativeProviderApi';
import {verificationImageError} from './nativeProviderPolicy';
import {prepareListingPhoto} from './prepareListingPhoto';
import {prepareProviderVideo} from './prepareProviderVideo';
import {waitForProviderVideo} from './providerVideoProcessing';
import {uploadProviderVideoFile} from './providerVideoUpload';
import {uploadReservedVideo, videoUploadMethods} from './providerReservedUpload';
import {chooseLibraryMedia} from './mediaLibraryPicker';
import {currentForegroundLocation} from './foregroundLocation';
import type {PostPolicy} from './providerPublishingPolicy';
import {EVENT_CATEGORIES, EVENT_VIDEO_SECONDS, draftFromEvent, emptyEventDraft, eventDraftError, eventPrice, eventWhen, myBusinessEvents, removeEvent, saveEvent, type AtlEvent, type EventDraft} from './eventsApi';
import {AtlRefreshControl, usePullRefresh} from './AtlLoader';

const streamPolicyRequest = {headers:{'X-Video-Upload-Mode':'stream'}};
const LENGTHS = [{hours:2, label:'2 hours'}, {hours:3, label:'3 hours'}, {hours:4, label:'4 hours'}, {hours:6, label:'6 hours'}, {hours:8, label:'8 hours'}, {hours:12, label:'12 hours'}, {hours:24, label:'All day'}, {hours:48, label:'2 days'}, {hours:72, label:'3 days'}];

// The next 60 days and half-hour start times, chosen by tapping (no extra date picker).
function days(now = new Date()) {
  return Array.from({length:60}, (_, i) => {const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d;});
}
const TIMES = Array.from({length:48}, (_, i) => ({hour:Math.floor(i / 2), minute:i % 2 ? 30 : 0}));
const timeLabel = (hour:number, minute:number) => new Date(2000, 0, 1, hour, minute).toLocaleTimeString('en-GB', {hour:'numeric', minute:'2-digit', hour12:true});
const dayLabel = (d:Date, i:number) => i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-GB', {weekday:'short', day:'numeric', month:'short'});

function statusLabel(event:AtlEvent) {
  if (event.status === 'cancelled') return 'Cancelled';
  if (event.status === 'hidden') return 'Hidden after reports. Contact Support';
  if (Date.parse(event.ends_at) <= Date.now()) return 'Ended';
  return `Live · ${event.going} going`;
}

function EventForm({token, existing, onSaved, onClose}:{token:string;existing:AtlEvent|null;onSaved:(event:AtlEvent) => void;onClose:() => void}) {
  const c = useAccountDesign();
  const [draft, setDraft] = useState<EventDraft>(() => existing ? draftFromEvent(existing) : emptyEventDraft());
  const [paid, setPaid] = useState(() => !!existing && !existing.free), [priceText, setPriceText] = useState(() => existing?.price_ngn ? String(existing.price_ngn) : '');
  const [photoBusy, setPhotoBusy] = useState(false), [video, setVideo] = useState<{phase:string;percent:number}|null>(null);
  const [saving, setSaving] = useState(false), [error, setError] = useState(''), [locating, setLocating] = useState(false);
  const mounted = useRef(true), videoAbort = useRef<AbortController|null>(null);
  useEffect(() => () => {mounted.current = false; videoAbort.current?.abort();}, []);
  const set = (change:Partial<EventDraft>) => setDraft(old => ({...old, ...change}));
  const start = new Date(draft.starts_at), lengthHours = Math.round((Date.parse(draft.ends_at) - Date.parse(draft.starts_at)) / 3600000);
  const dayList = days();
  const setStart = (day:Date, hour = start.getHours(), minute = start.getMinutes()) => {
    const next = new Date(day); next.setHours(hour, minute, 0, 0);
    set({starts_at:next.toISOString(), ends_at:new Date(next.getTime() + Math.max(1, lengthHours) * 3600000).toISOString()});
  };

  async function choosePoster() {
    if (photoBusy) return;
    setError('');
    const result = await chooseLibraryMedia({mediaTypes:['images'], quality:1, allowsEditing:false});
    if (result.canceled || !result.assets[0]) return;
    setPhotoBusy(true);
    const photo = await prepareListingPhoto(result.assets[0]);
    try {
      const problem = verificationImageError(photo.mimeType, photo.fileSize || 0); if (problem) throw Error(problem);
      const signed = await providerRequest(token, '/providers/me/uploads/presign', {method:'POST', body:JSON.stringify({filename:photo.fileName, mime_type:photo.mimeType, purpose:'listing', file_size:photo.fileSize})});
      const processed = await putProviderPhoto(signed.upload_url, photo.uri, photo.mimeType, 10 * 1024 * 1024, {token, key:signed.key, processing_required:signed.processing_required, active:() => mounted.current && AppState.currentState !== 'background'});
      const url = (processed?.url || signed.view_url) as string;
      if (mounted.current && url) set({poster_url:url});
    } catch (failure) {if (mounted.current) setError(failure instanceof Error ? failure.message : 'The poster did not upload. Please try again.');}
    finally {photo.cleanup(); if (mounted.current) setPhotoBusy(false);}
  }

  // Up to two minutes. Same upload as listing videos; the server checks the length.
  async function chooseVideo() {
    if (videoAbort.current) return;
    const controller = new AbortController(); videoAbort.current = controller;
    const live = () => mounted.current && !controller.signal.aborted;
    let cleanup = () => {};
    setError('');
    try {
      const plan:PostPolicy = await providerRequest(token, '/providers/me/post-policy', streamPolicyRequest);
      if (plan.video_uploads_paused) throw Error('You cannot add new videos right now. Please try later.');
      if (!plan.max_videos) throw Error('Videos open once our team approves your business.');
      if (plan.next_video_message) throw Error(plan.next_video_message);
      const limits = {...plan, max_video_seconds:EVENT_VIDEO_SECONDS};
      const result = await chooseLibraryMedia({mediaTypes:['videos'], quality:1, allowsEditing:false});
      if (result.canceled || !result.assets[0] || !live()) return;
      if ((result.assets[0].duration || 0) > (EVENT_VIDEO_SECONDS + 0.5) * 1000) throw Error('Event videos can be up to 2 minutes. Trim it and choose it again.');
      const stream = plan.video_upload_mode === 'stream';
      setVideo({phase:'Preparing', percent:0});
      const prepared = await prepareProviderVideo(result.assets[0], limits, controller.signal, percent => live() && setVideo({phase:'Preparing', percent}), stream ? 'stream' : 'storage');
      cleanup = prepared.cleanup;
      setVideo({phase:'Uploading', percent:0});
      let verified:{url?:string;thumbnail_url?:string};
      if (stream) {
        const reserved = await providerRequest(token, '/providers/me/videos/stream-upload', {method:'POST', body:JSON.stringify({upload_length:prepared.fileSize, filename:prepared.fileName, upload_methods:videoUploadMethods, purpose:'event'})});
        await uploadReservedVideo(reserved, {uri:prepared.uri, name:prepared.fileName, type:prepared.mimeType}, prepared.fileSize, controller.signal, percent => live() && setVideo({phase:'Uploading', percent}));
        cleanup(); cleanup = () => {};
        setVideo({phase:'Getting it ready', percent:100});
        verified = await waitForProviderVideo({status:'processing', key:reserved.key}, reserved.key, path => providerRequest(token, path), live, undefined, 180);
      } else {
        const signed = await providerRequest(token, '/providers/me/uploads/presign', {method:'POST', body:JSON.stringify({filename:prepared.fileName, mime_type:prepared.mimeType, purpose:'post_video', file_size:prepared.fileSize})});
        await uploadProviderVideoFile(signed.upload_url, prepared.uri, prepared.mimeType, controller.signal, percent => live() && setVideo({phase:'Uploading', percent}));
        cleanup(); cleanup = () => {};
        setVideo({phase:'Getting it ready', percent:100});
        const accepted = await providerRequest(token, '/providers/me/videos/complete', {method:'POST', body:JSON.stringify({key:signed.key})});
        verified = await waitForProviderVideo(accepted, signed.key, path => providerRequest(token, path), live);
      }
      if (live() && verified.url) set({video_url:verified.url, video_thumbnail_url:typeof verified.thumbnail_url === 'string' ? verified.thumbnail_url : ''});
    } catch (failure) {
      if (mounted.current && !controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'The video did not upload. Please try again.');
    } finally {
      cleanup();
      if (videoAbort.current === controller) videoAbort.current = null;
      if (mounted.current) setVideo(null);
    }
  }

  async function locateVenue() {
    setLocating(true); setError('');
    try {
      const here = await currentForegroundLocation();
      if (mounted.current) set({latitude:here.coords.latitude, longitude:here.coords.longitude});
    } catch (failure) {if (mounted.current) setError(failure instanceof Error ? failure.message : 'We could not find your location.');}
    finally {if (mounted.current) setLocating(false);}
  }

  async function save() {
    const price = paid ? Number(priceText.replace(/[^0-9.]/g, '')) : null;
    if (paid && !(price && price > 0)) {setError('Enter the ticket price, or choose Free.'); return;}
    const ready = {...draft, price_ngn:price};
    const problem = eventDraftError(ready);
    if (problem) {setError(problem); return;}
    if (videoAbort.current) {setError('Wait for the video to finish, or remove it.'); return;}
    setSaving(true); setError('');
    try {
      const saved = await saveEvent(token, ready, existing?.id);
      if (mounted.current) onSaved(saved);
    } catch (failure) {if (mounted.current) setError(failure instanceof Error ? failure.message : 'The event was not saved.');}
    finally {if (mounted.current) setSaving(false);}
  }

  const chip = (on:boolean, label:string, press:() => void, key?:string) => <Pressable key={key || label} accessibilityRole="button" accessibilityState={{selected:on}} onPress={press} style={[styles.chip, {borderColor:on ? c.accent : c.line, backgroundColor:on ? c.accent : c.surface}]}>
    <Text style={{color:on ? '#FFF' : c.text, fontWeight:'700', fontSize:13}}>{label}</Text></Pressable>;
  const field = (label:string, value:string, change:(text:string) => void, placeholder:string, extra:object = {}) => <View style={{gap:6}}>
    <Text style={styles.label}>{label}</Text>
    <Input value={value} onChangeText={change} placeholder={placeholder} style={[styles.input, {borderColor:c.line, backgroundColor:c.surface}]} {...extra}/>
  </View>;

  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:16, gap:16, paddingBottom:48}}>
    <View style={{flexDirection:'row', alignItems:'center', gap:12}}>
      <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10}><Text style={{color:c.accent, fontWeight:'700'}}>Back</Text></Pressable>
      <Text accessibilityRole="header" style={{fontSize:18, fontWeight:'800', flex:1}}>{existing ? 'Change event' : 'Post an event'}</Text>
    </View>
    <Text style={{color:c.muted}}>{'Your event shows in Events for everyone nearby. People tap "I\'m going" and get a reminder 3 hours before it starts.'}</Text>

    <Text style={styles.label}>Poster (needed)</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={draft.poster_url ? 'Change poster' : 'Add poster'} onPress={() => void choosePoster()} style={[styles.poster, {borderColor:c.line, backgroundColor:c.soft}]}>
      {draft.poster_url ? <Image source={{uri:draft.poster_url}} style={StyleSheet.absoluteFill} contentFit="contain"/> : null}
      {photoBusy ? <ActivityIndicator color={c.accent}/> : !draft.poster_url && <><Ionicons name="image-outline" size={32} color={c.accent}/><Text style={{color:c.accent, fontWeight:'700'}}>Add poster</Text><Text style={{color:c.muted, fontSize:12}}>A tall (portrait) poster fills the screen best.</Text></>}
    </Pressable>

    <Text style={styles.label}>Video (optional, up to 2 minutes)</Text>
    {video ? <View style={[styles.row, {borderColor:c.line}]}><ActivityIndicator color={c.accent}/><Text style={{flex:1}}>{video.phase}{video.percent ? ` ${Math.round(video.percent)}%` : ''}…</Text>
      <Pressable accessibilityRole="button" onPress={() => {videoAbort.current?.abort(); videoAbort.current = null; setVideo(null);}}><Text style={{color:c.danger, fontWeight:'700'}}>Stop</Text></Pressable></View>
      : draft.video_url ? <View style={[styles.row, {borderColor:c.line}]}><Ionicons name="videocam" size={20} color={c.accent}/><Text style={{flex:1}}>Video added</Text>
        <Pressable accessibilityRole="button" onPress={() => set({video_url:'', video_thumbnail_url:''})}><Text style={{color:c.danger, fontWeight:'700'}}>Remove</Text></Pressable></View>
      : <Pressable accessibilityRole="button" onPress={() => void chooseVideo()} style={[styles.row, {borderColor:c.line}]}><Ionicons name="videocam-outline" size={20} color={c.accent}/><Text style={{color:c.accent, fontWeight:'700'}}>Add a video</Text></Pressable>}

    {field('Event name', draft.title, title => set({title}), 'e.g. Freshers Night 2027', {maxLength:80})}
    <Text style={styles.label}>Type of event</Text>
    <View style={styles.wrap}>{EVENT_CATEGORIES.map(item => chip(draft.category === item.key, item.label, () => set({category:item.key}), item.key))}</View>

    <Text style={styles.label}>Day</Text>
    <PlainScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>
      {dayList.map((d, i) => chip(d.toDateString() === start.toDateString(), dayLabel(d, i), () => setStart(d), d.toDateString()))}
    </PlainScrollView>
    <Text style={styles.label}>Starts at</Text>
    <PlainScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>
      {TIMES.map(t => chip(start.getHours() === t.hour && start.getMinutes() === t.minute, timeLabel(t.hour, t.minute), () => {const d = new Date(start); d.setHours(0, 0, 0, 0); setStart(d, t.hour, t.minute);}, `${t.hour}:${t.minute}`))}
    </PlainScrollView>
    <Text style={styles.label}>How long</Text>
    <View style={styles.wrap}>{LENGTHS.map(l => chip(lengthHours === l.hours, l.label, () => set({ends_at:new Date(Date.parse(draft.starts_at) + l.hours * 3600000).toISOString()}), String(l.hours)))}</View>
    <Text style={{color:c.muted, fontSize:13}}>{eventWhen({starts_at:draft.starts_at, ends_at:draft.ends_at})}</Text>

    {field('Venue', draft.venue, venue => set({venue}), 'e.g. LASU Main Auditorium', {maxLength:120})}
    {field('City or town', draft.city, city => set({city}), 'e.g. Ojo', {maxLength:60})}
    {field('State (optional)', draft.region, region => set({region}), 'e.g. Lagos', {maxLength:60})}
    {field('Campus (optional)', draft.campus, campus => set({campus}), 'e.g. LASU, UNILAG, YABATECH', {maxLength:60})}
    <Pressable accessibilityRole="button" onPress={() => void locateVenue()} style={[styles.row, {borderColor:c.line}]}>
      {locating ? <ActivityIndicator color={c.accent}/> : <Ionicons name={draft.latitude !== null ? 'checkmark-circle' : 'navigate-outline'} size={20} color={c.accent}/>}
      <Text style={{flex:1, color:c.text}}>{draft.latitude !== null ? 'Location added: people nearby will find it under "Near me"' : "I'm at the venue: use my location (optional)"}</Text>
      {draft.latitude !== null && <Pressable accessibilityRole="button" onPress={() => set({latitude:null, longitude:null})}><Text style={{color:c.danger, fontWeight:'700'}}>Remove</Text></Pressable>}
    </Pressable>

    <Text style={styles.label}>Entry</Text>
    <View style={styles.wrap}>{chip(!paid, 'Free', () => setPaid(false))}{chip(paid, 'Paid', () => setPaid(true))}</View>
    {paid && field('Ticket price (₦)', priceText, text => setPriceText(text.replace(/[^0-9]/g, '')), 'e.g. 3000', {keyboardType:'number-pad', maxLength:8})}
    {field('Link (optional)', draft.link_url, link_url => set({link_url}), 'e.g. yoursite.com or your tickets page', {maxLength:300, autoCapitalize:'none', autoCorrect:false, keyboardType:'url'})}
    {field('How to get in (optional)', draft.ticket_note, ticket_note => set({ticket_note}), paid ? 'e.g. Buy at the gate, or message us' : 'e.g. Bring your student ID', {maxLength:200})}
    {field('About the event (optional)', draft.description, description => set({description}), 'Who is performing, dress code, what to expect…', {multiline:true, maxLength:1500, style:[styles.input, {minHeight:96, borderColor:c.line, backgroundColor:c.surface}]})}
    <Text style={{color:c.muted, fontSize:12}}>Only post real events you are organising. Events reported by several people are hidden until our team checks them.</Text>

    {!!error && <Text accessibilityLiveRegion="polite" style={{color:c.danger}}>{error}</Text>}
    <Pressable accessibilityRole="button" disabled={saving} onPress={() => void save()} style={[styles.primary, {backgroundColor:c.accent, opacity:saving ? 0.6 : 1}]}>
      {saving ? <ActivityIndicator color="#FFF"/> : <Text style={{color:'#FFF', fontWeight:'800', fontSize:16}}>{existing ? 'Save changes' : 'Post event'}</Text>}
    </Pressable>
  </ScrollView>;
}

// My business > More > Events: the business's events and the form to post one.
export function NativeProviderEvents({token, embedded = false, onClose}:{token:string;embedded?:boolean;onClose:() => void}) {
  const c = useAccountDesign();
  const [items, setItems] = useState<AtlEvent[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [editing, setEditing] = useState<AtlEvent|'new'|null>(null);
  const alive = useRef(true);
  useEffect(() => () => {alive.current = false;}, []);
  const pull = usePullRefresh(() => load());
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {const mine = await myBusinessEvents(token); if (alive.current) setItems(mine);}
    catch (failure) {if (alive.current) setError(failure instanceof Error ? failure.message : 'Your events did not load.');}
    finally {if (alive.current) setLoading(false);}
  }, [token]);
  useEffect(() => {void load();}, [load]);

  const manage = (event:AtlEvent) => {
    const live = event.status === 'live' && Date.parse(event.ends_at) > Date.now();
    Alert.alert(event.title, statusLabel(event), [
      ...(live ? [{text:'Change details', onPress:() => setEditing(event)},
        {text:'Cancel event', style:'destructive' as const, onPress:() => Alert.alert('Cancel this event?', 'Everyone going will be told it is cancelled.', [{text:'Keep it', style:'cancel'}, {text:'Cancel event', style:'destructive', onPress:() => void removeEvent(token, event.id, true).then(load).catch(problem => Alert.alert('Not cancelled', problem.message))}])}] : []),
      {text:'Delete', style:'destructive' as const, onPress:() => Alert.alert('Delete this event?', 'It will disappear from Events.', [{text:'Keep it', style:'cancel'}, {text:'Delete', style:'destructive', onPress:() => void removeEvent(token, event.id, false).then(load).catch(problem => Alert.alert('Not deleted', problem.message))}])},
      {text:'Close', style:'cancel'}]);
  };

  return <ProviderPanel embedded={embedded} onClose={editing ? () => setEditing(null) : onClose}>
    <View style={{flex:1, backgroundColor:c.background}}>
      {editing ? <EventForm token={token} existing={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => {setEditing(null); void load(); Alert.alert('Your event is live', 'People can now find it under Events.');}}/>
        : <ScrollView contentContainerStyle={{padding:16, gap:12, paddingBottom:40}} refreshControl={<AtlRefreshControl {...pull}/>}>
          <View style={{flexDirection:'row', alignItems:'center', gap:12}}>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10}><Text style={{color:c.accent, fontWeight:'700'}}>Back</Text></Pressable>
            <Text accessibilityRole="header" style={{fontSize:18, fontWeight:'800', flex:1}}>Events</Text>
          </View>
          <Text style={{color:c.muted}}>{'Post parties, campus events, shows and more. Customers see them full screen, tap "I\'m going" and share them.'}</Text>
          <Pressable accessibilityRole="button" onPress={() => setEditing('new')} style={[styles.primary, {backgroundColor:c.accent}]}>
            <Ionicons name="add" size={20} color="#FFF"/><Text style={{color:'#FFF', fontWeight:'800', fontSize:16}}>Post an event</Text>
          </Pressable>
          {loading ? <ActivityIndicator color={c.accent} style={{padding:24}}/> : error ? <Pressable accessibilityRole="button" onPress={() => void load()}><Text style={{color:c.danger, textAlign:'center', padding:16}}>{error} Tap to try again.</Text></Pressable>
            : !items.length ? <Text style={{color:c.muted, textAlign:'center', padding:24}}>You have not posted any events yet.</Text>
            : items.map(event => <Pressable key={event.id} accessibilityRole="button" accessibilityLabel={`${event.title}. ${statusLabel(event)}. Tap for options`} onPress={() => manage(event)} style={[styles.card, {borderColor:c.line, backgroundColor:c.surface}]}>
              <Image source={{uri:event.poster_url}} style={styles.thumb} contentFit="cover"/>
              <View style={{flex:1, gap:2}}>
                <Text numberOfLines={1} style={{fontWeight:'800'}}>{event.title}</Text>
                <Text style={{color:c.muted, fontSize:13}}>{eventWhen(event)} · {eventPrice(event)}</Text>
                <Text style={{color:event.status === 'live' ? c.accent : c.muted, fontSize:13, fontWeight:'700'}}>{statusLabel(event)}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={c.muted}/>
            </Pressable>)}
        </ScrollView>}
    </View>
  </ProviderPanel>;
}

const styles = StyleSheet.create({
  label:{fontWeight:'700', fontSize:14},
  input:{borderWidth:1, borderRadius:12, paddingHorizontal:12, minHeight:46, fontSize:15},
  chip:{paddingHorizontal:12, height:36, borderRadius:18, justifyContent:'center', borderWidth:1},
  wrap:{flexDirection:'row', flexWrap:'wrap', gap:8},
  poster:{height:220, borderRadius:14, borderWidth:1, borderStyle:'dashed', alignItems:'center', justifyContent:'center', gap:6, overflow:'hidden'},
  row:{flexDirection:'row', alignItems:'center', gap:10, borderWidth:1, borderRadius:12, padding:12, minHeight:48},
  primary:{flexDirection:'row', gap:8, alignItems:'center', justifyContent:'center', height:50, borderRadius:14},
  card:{flexDirection:'row', alignItems:'center', gap:12, borderWidth:1, borderRadius:14, padding:10},
  thumb:{width:56, height:72, borderRadius:8, backgroundColor:'#0002'},
});
