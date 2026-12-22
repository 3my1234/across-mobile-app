import {FLIGHTS_COMING_SOON,flightsOpenNow,loadFeatures} from './features';
import {prepareListingPhoto} from './prepareListingPhoto';
import {NativeProviderFlights} from './NativeProviderFlights';
import {ListingVideoPreview} from './CachedListingVideo';
import {saveListingDraft,readListingDraft,clearListingDraft,type SavedListingDraft} from './providerDraftStorage';
import {prepareProviderVideo} from './prepareProviderVideo';
import {waitForProviderVideo} from './providerVideoProcessing';
import {uploadProviderVideoFile} from './providerVideoUpload';
import {uploadReservedVideo,videoUploadMethods} from './providerReservedUpload';
import {captureListingMedia,chooseLibraryMedia} from './mediaLibraryPicker';
import {KeyboardScrollView as ScrollView} from './KeyboardScroll';
import {NativeServiceCategory} from './NativeServiceCategory';
import {ProviderPanel} from './ProviderPanel';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {AppState, ActivityIndicator, Alert, Keyboard, Linking, Pressable,  StyleSheet, Switch, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ThemedText as Text, ThemedTextInput as Input} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {providerRequest, putProviderPhoto} from './nativeProviderApi';
import {editablePostSnapshot, makeProductDraft, makeServiceDraft, PostPolicy, postPayload, ProviderPost, postStatusLabels, providerVideoPreviewURL, serviceTypes, postDraftErrors, PostDraftValidationError, validatePostDraft, reusableLocation} from './providerPublishingPolicy';
import {NativeProviderLocationPicker} from './NativeProviderLocationPicker';
import {providerAddressSearch} from './providerAddressSearch';
import {ProviderAccount, verificationImageError} from './nativeProviderPolicy';
import * as foregroundLocation from './foregroundLocation';
const {currentForegroundLocation} = foregroundLocation;
import {ResilientImage} from './ResilientImage';
import {ProviderPostGrid} from './ProviderPostGrid';
import {listingStepErrors,listingStepForField} from './providerListingSteps';
import {KeyboardFrame} from './KeyboardFrame';
import {NativeProviderAvailability} from './NativeProviderAvailability';
import {NativeProviderProductOptions} from './NativeProviderProductOptions';
import {NativeProviderDeliveryOffer} from './NativeProviderDeliveryOffer';
import {ProductDetailsFields, ServiceDetailsFields} from './ListingDetailsFields';
import {videoLength} from './providerTierBenefits';
import {AtlRefreshControl, usePullRefresh} from './AtlLoader';

// Short videos sell better and keep the feed lively; the limit stays 90 s.
export const VIDEO_LENGTH_TIP = 'Best videos are 20–45 seconds: show the item, the price, and how to reach you.';

// Tells the server this build can upload through Cloudflare Stream (10-minute videos).
const streamPolicyRequest = {headers: {'X-Video-Upload-Mode': 'stream'}};

export function NativeProviderCatalog({embedded = false, token, kind, provider, onClose, onNavigationGuard,initialItemID='',onUpgrade}: {onUpgrade?:()=>void;initialItemID?:string;onNavigationGuard?: (guard: ((action: () => void) => void) | null) => void; embedded?: boolean; token: string; kind: 'listings' | 'products'; provider: ProviderAccount; onClose: () => void}) {
  const c = useAccountDesign(), safeInsets = useSafeAreaInsets(), insets = embedded ? {top: 0, bottom: 0} : safeInsets, endpoint = `/providers/me/${kind}`;
  const [items, setItems] = useState<ProviderPost[]>([]), [cursor, setCursor] = useState(''), [policy, setPolicy] = useState<PostPolicy | null>(null);
  const [loading, setLoading] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [step,setStep]=useState(0),[limitsOpen,setLimitsOpen]=useState(false),[deliveryOpen,setDeliveryOpen]=useState(false);
  const goStep=(next:number)=>{Keyboard?.dismiss?.();if(next!==step){positions.current={};setFieldErrors({});}setStep(Math.max(0,Math.min(3,next)));scroll.current?.scrollTo({y:0,animated:false});};
  const [draft, setDraft] = useState<ProviderPost | null>(null), [confirmed, setConfirmed] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({}), [numericText, setNumericText] = useState<Record<string, string>>({});
  const [advanced, setAdvanced] = useState(false), [showTypes, setShowTypes] = useState(false), [manualLocation, setManualLocation] = useState(false), [activeAction, setActiveAction] = useState('');
  const scroll = useRef<ScrollView>(null), positions = useRef<Record<string, number>>({}), pendingField=useRef<string|null>(null);
  // The photos-and-video step already shows the video message by the video buttons; say it once.
  const barErrors = Object.entries(fieldErrors).filter(([key]) => !(step === 2 && key === 'videos')).map(([, message]) => message);
  const errorAt = (key: string) => fieldErrors[key] ? <Text accessibilityRole="alert" style={{color: c.danger}}>{fieldErrors[key]}</Text> : null;
  const focusError = (errors: Record<string, string>) => {const key=Object.keys(errors)[0];pendingField.current=key;goStep(listingStepForField(kind,key));setFieldErrors(errors);if(['capacity','country_code','currency_code','service_radius_km','delivery_times','inventory_country_code'].includes(key))setAdvanced(true);};
  useEffect(()=>{if(!pendingField.current)return;const timer=setTimeout(()=>{const key=pendingField.current;pendingField.current=null;if(key)scroll.current?.scrollTo({y:Math.max(0,(positions.current[key]??0)-16),animated:false});},100);return()=>clearTimeout(timer);},[step,fieldErrors]);
  const [mapOpen, setMapOpen] = useState(false), [addressOpen, setAddressOpen] = useState(false), [placeOpen, setPlaceOpen] = useState(false), [placeReused, setPlaceReused] = useState(false), [farFromSaved, setFarFromSaved] = useState(0);
  const [recovery,setRecovery]=useState<SavedListingDraft|null>(null),[videoPreview,setVideoPreview]=useState(''),[videoSize,setVideoSize]=useState<{original:number;prepared:number}|null>(null);
  const currentDraft=useRef<{draft:ProviderPost|null;numericText:Record<string,string>;step?:number}>({draft,numericText,step});currentDraft.current={draft,numericText,step};
  const persistDraft=useCallback(async()=>{const current=currentDraft.current;if(current.draft)await saveListingDraft(provider.id,kind,{...current,draft:current.draft,at:Date.now()});},[provider.id,kind]);
  useEffect(()=>{let alive=true;void readListingDraft(provider.id,kind).then(value=>{if(alive)setRecovery(value);}).catch(()=>{});return()=>{alive=false;};},[provider.id,kind]);
  useEffect(()=>{if(!draft)return;const timer=setTimeout(()=>{void persistDraft().catch(()=>{if(mounted.current)setNotice('We could not keep this on your phone. Finish and save it before you leave.');});},350);return()=>clearTimeout(timer);},[draft,numericText,step,persistDraft]);
  useEffect(()=>{const listener=AppState.addEventListener('change',state=>{if(state!=='active')void persistDraft().catch(()=>{});});return()=>{listener.remove();void persistDraft().catch(()=>{});};},[persistDraft]);

  const [videoTask,setVideoTask]=useState<{phase:'preparing'|'uploading'|'processing';percent:number}|null>(null),videoPreparation=useRef<AbortController|null>(null),videoPhase=useRef('');
  const [photoProgress,setPhotoProgress]=useState<{done:number;total:number}|null>(null);
  // The phone encoder cannot run in the background; uploads and server checks can continue.
  useEffect(()=>{const listener=AppState.addEventListener('change',state=>{if(state==='background'&&videoPhase.current==='preparing')videoPreparation.current?.abort();});return()=>{listener.remove();videoPreparation.current?.abort();};},[]);
  const [videoJobs,setVideoJobs]=useState<{key:string;status:string;url?:string;thumbnail_url?:string}[]>([]);
  const [flightService, setFlightService] = useState<{id: string; title: string} | null>(null);
  const [availability, setAvailability] = useState<{id: string; title: string; media_urls?: string[]} | null>(null);
  const [search, setSearch] = useState(''), [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [addressQuery, setAddressQuery] = useState(''), [addressResults, setAddressResults] = useState<{latitude: number; longitude: number}[]>([]);
  const mounted = useRef(true), epoch = useRef(0), flight = useRef(false), loadFlight = useRef(false);
  const invalidate = useCallback(() => {epoch.current++;}, []);
  useEffect(() => {mounted.current = true; return () => {mounted.current = false; invalidate();};}, [invalidate]);
  const pull = usePullRefresh(() => load());
  const load = useCallback(async (next = '', append = false) => {
    if (loadFlight.current && append) return;
    loadFlight.current = true; const version = ++epoch.current;
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams({limit: '25'}); if (next) params.set('cursor', next); if (query.trim()) params.set('search', query.trim());
      if (statusFilter) params.set('status', statusFilter);
      const [data, limits] = await Promise.all([providerRequest(token, `${endpoint}?${params}`), providerRequest(token, '/providers/me/post-policy', streamPolicyRequest)]);
      if (mounted.current && epoch.current === version) {setItems(old => append ? [...old, ...data.items.filter((row: ProviderPost) => !old.some(existing => existing.id === row.id))] : data.items || []); setCursor(data.page?.next_cursor || data.next_cursor || ''); setPolicy(limits);}
    } catch (failure) {if (mounted.current && epoch.current === version) setError(failure instanceof Error ? failure.message : 'We could not load your list. Please try again.');}
    finally {loadFlight.current = false; if (mounted.current && epoch.current === version) setLoading(false);}
  }, [token, endpoint, query, statusFilter]);
  useEffect(() => {void load(); return invalidate;}, [load, invalidate]);
  const run = async (action: () => Promise<void>, errorField = '') => {
    if (flight.current || !mounted.current) return; flight.current = true; setBusy(true); setError(''); setNotice('');
    try {await action();} catch (failure) {if (mounted.current) if (failure instanceof PostDraftValidationError) focusError({[failure.field]: failure.message}); else if (errorField) focusError({[errorField]: failure instanceof Error ? failure.message : 'Please try again.'}); else {setError(failure instanceof Error ? failure.message : 'That did not work. Please try again.'); scroll.current?.scrollTo({y: 0, animated: true});}}
    finally {flight.current = false; if (mounted.current) {setBusy(false); setActiveAction('');}}
  };
  const button = (label: string, action: () => void, disabled = false) => <Pressable accessibilityRole="button" accessibilityState={{disabled: disabled || busy, busy: busy && activeAction === label}} disabled={disabled || busy} onPress={() => {setActiveAction(label); action();}} style={({pressed}) => [s.button, {borderColor: c.line, backgroundColor: pressed ? c.soft : c.surface, opacity: disabled ? .5 : 1}]}><View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>{busy && activeAction === label && <ActivityIndicator accessibilityLabel={`${label}: please wait`}/>}<Text style={{color: c.accent, fontWeight: '700'}}>{label}</Text></View></Pressable>;
  const patch = (key: string, value: unknown) => {
    if(pendingField.current===key)pendingField.current=null;
    setFieldErrors(old => {const next = {...old}; delete next[key]; if (['media_urls', 'image_urls'].includes(key)) delete next.images; if (key === 'video_urls' || key === 'attributes') delete next.videos; if (['latitude', 'longitude', 'inventory_latitude', 'inventory_longitude'].includes(key)) delete next.location; return next;});
    const coordinate = ['latitude', 'longitude', 'inventory_latitude', 'inventory_longitude'].includes(key);
    if (coordinate) setConfirmed(false);
    setDraft(old => old ? {...old, [key]: value, ...(coordinate && kind === 'listings' ? {attributes: {...old.attributes, location_source: 'manual', location_accuracy_m: null, location_captured_at: new Date().toISOString()}} : {})} : old);
  };
  const field = (key: string, label: string, numeric = false, multiline = false) => <View key={key} onLayout={event => {positions.current[key] = event.nativeEvent.layout.y;}} style={{gap: 6}}><Text>{label}</Text><Input accessibilityLabel={label} editable={!busy} value={numericText[key] ?? (draft?.[key] == null ? '' : String(draft[key]))} multiline={multiline} keyboardType={numeric ? 'decimal-pad' : 'default'} onChangeText={text => {if (numeric) setNumericText(old => ({...old, [key]: text})); patch(key, numeric ? text === '' ? null : Number(text) : text);}} style={[s.input, {borderColor: fieldErrors[key] ? c.danger : c.line}, multiline && {minHeight: 85, textAlignVertical: 'top'}]}/>{errorAt(key)}</View>;
  const hasPlace = (value: ProviderPost | null | undefined) => {const lat = kind === 'listings' ? value?.latitude : value?.inventory_latitude, lon = kind === 'listings' ? value?.longitude : value?.inventory_longitude; return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;};
  // A new item starts at the business address and the map spot of earlier items, so nothing is asked twice.
  const create = () => {goStep(0);setDeliveryOpen(false);setAddressOpen(false);setPlaceOpen(false);const fresh=kind === 'listings' ? makeServiceDraft(provider) : makeProductDraft(provider);const place=reusableLocation(kind,items);if(place){if(kind==='listings'){fresh.latitude=place.latitude;fresh.longitude=place.longitude;fresh.attributes={...fresh.attributes,location_source:'previous_listing'};if(!fresh.address_line)fresh.address_line=place.address;if(!fresh.city)fresh.city=place.city;if(!fresh.state)fresh.state=place.state;}else{fresh.inventory_latitude=place.latitude;fresh.inventory_longitude=place.longitude;if(!fresh.inventory_location)fresh.inventory_location=place.address;if(!fresh.inventory_city)fresh.inventory_city=place.city;}}setDraft(fresh); setPlaceReused(!!place); setAddressQuery(''); setAddressResults([]); setConfirmed(!!place); setNotice(''); setError(''); setFieldErrors({}); setNumericText({}); setAdvanced(false);};
  const edit = (item: ProviderPost) => void run(async () => {
    // The private detail read supplies contacts missing from list snapshots.
    // An older server's 404 leaves the editor closed rather than clearing fields.
    const snapshot = kind === 'listings' ? await providerRequest(token, `${endpoint}/${item.id}`) : item;
    const editable = editablePostSnapshot(kind, snapshot, item.id);
    if (mounted.current) {goStep(0);setAddressOpen(false);setPlaceOpen(false);setDraft(editable); setAddressQuery(''); setAddressResults([]); setConfirmed(hasPlace(editable)); setError(''); setNotice(''); setFieldErrors({}); setNumericText({});}
  });
  const initialEdit=useRef(false);
  useEffect(()=>{if(!initialItemID||initialEdit.current||loading||!policy)return;initialEdit.current=true;void run(async()=>{const snapshot=kind==='listings'?await providerRequest(token,`${endpoint}/${initialItemID}`):(await providerRequest(token,`${endpoint}?product_id=${encodeURIComponent(initialItemID)}&limit=1`)).items?.find((item:ProviderPost)=>item.id===initialItemID);if(!snapshot)throw Error('We could not find this item. Refresh your list.');const editable=editablePostSnapshot(kind,snapshot,initialItemID);if(mounted.current){goStep(0);setDraft(editable);setConfirmed(hasPlace(editable));}});},[initialItemID,loading,policy]);
  const images = draft ? kind === 'listings' ? draft.media_urls || [] : draft.image_urls || [] : [];
  const videos = draft ? kind === 'listings' ? draft.attributes?.video_urls || [] : draft.video_urls || [] : [];
  const setImages = (urls: string[]) => patch(kind === 'listings' ? 'media_urls' : 'image_urls', urls);
  const setVideos = (urls: string[]) => kind === 'listings' ? patch('attributes', {...draft?.attributes, video_urls: urls}) : patch('video_urls', urls);
  // Media finishing in the background must join the CURRENT draft, never a stale render's copy.
  const appendMedia = (video: boolean, urls: string[]) => {
    if (!urls.length) return;
    setFieldErrors(old => {const next = {...old}; delete next[video ? 'videos' : 'images']; return next;});
    setDraft(old => {
      if (!old) return old;
      if (video && kind === 'listings') {const existing: string[] = old.attributes?.video_urls || []; return {...old, attributes: {...old.attributes, video_urls: [...existing, ...urls.filter(url => !existing.includes(url))]}};}
      const key = video ? 'video_urls' : kind === 'listings' ? 'media_urls' : 'image_urls', existing: string[] = old[key] || [];
      return {...old, [key]: [...existing, ...urls.filter(url => !existing.includes(url))]};
    });
  };
  const uploadPhoto = async (asset: {uri: string; mimeType?: string | null; fileName?: string | null; fileSize?: number | null}) => {
    const photo = await prepareListingPhoto(asset);
    try {
      const validation = verificationImageError(photo.mimeType, photo.fileSize || 0); if (validation) throw Error(validation);
      const signed = await providerRequest(token, '/providers/me/uploads/presign', {method: 'POST', body: JSON.stringify({filename: photo.fileName, mime_type: photo.mimeType, purpose: 'listing', post_id: draft?.id || undefined, post_kind: kind, file_size: photo.fileSize})});
      const processed = await putProviderPhoto(signed.upload_url, photo.uri, photo.mimeType, 10 * 1024 * 1024, {token, key: signed.key, processing_required: signed.processing_required, active: () => mounted.current && AppState.currentState !== 'background'});
      return (processed?.url || signed.view_url) as string;
    } finally {photo.cleanup();}
  };
  // Several photos can be chosen at once, up to the plan's remaining places; three upload at a time.
  const addPhotos = (camera = false) => run(async () => {
    const limits: PostPolicy = await providerRequest(token, '/providers/me/post-policy', streamPolicyRequest);
    const remaining = limits.max_images - images.length;
    if (remaining <= 0) throw new Error('You have added all the photos your plan allows. Remove one or choose a bigger plan.');
    await persistDraft();
    const result = camera ? await captureListingMedia(false, limits.max_video_seconds) : await chooseLibraryMedia({mediaTypes: ['images'], quality: 1, allowsEditing: false, allowsMultipleSelection: remaining > 1, selectionLimit: remaining, orderedSelection: true});
    if (result.canceled) return;
    const chosen = result.assets.slice(0, remaining), skipped = result.assets.length - chosen.length, total = chosen.length;
    const urls: (string | undefined)[] = new Array(total);
    let next = 0, done = 0, failed = 0, firstError: unknown;
    if (mounted.current) setPhotoProgress({done, total});
    try {
      await Promise.all(Array.from({length: Math.min(3, total)}, async () => {
        while (next < total) {
          const index = next++;
          try {urls[index] = await uploadPhoto(chosen[index]);} catch (failure) {failed++; firstError ??= failure;}
          done++; if (mounted.current) setPhotoProgress({done, total});
        }
      }));
    } finally {if (mounted.current) setPhotoProgress(null);}
    if (mounted.current) {appendMedia(false, urls.filter((url): url is string => !!url)); setPolicy(limits);}
    if (failed === total) throw firstError instanceof Error ? firstError : Error('The photos did not upload. Please try again.');
    if (!mounted.current) return;
    if (failed) setNotice(`${total - failed} of ${total} photos were added. ${failed} did not upload. Choose ${failed === 1 ? 'it' : 'them'} again.`);
    else if (skipped) setNotice(`${total} photo${total === 1 ? ' was' : 's were'} added. Your plan allows ${limits.max_images} for each item, so ${skipped} ${skipped === 1 ? 'was' : 'were'} not added.`);
  }, 'images');
  // A video upload runs OUTSIDE the editor lock: the provider can keep editing, go back,
  // save a draft or cancel at any phase. Only the video buttons wait for it.
  const addVideo = async (camera = false) => {
    if (videoPreparation.current || flight.current || !mounted.current) return;
    const controller = new AbortController(); videoPreparation.current = controller;
    const live = () => mounted.current && !controller.signal.aborted;
    const stage = (phase: 'preparing' | 'uploading' | 'processing', percent = 0) => {videoPhase.current = phase; if (live()) setVideoTask({phase, percent});};
    setError(''); setNotice(''); setFieldErrors(old => {const next = {...old}; delete next.videos; return next;});
    let cleanup = () => {};
    try {
      const limits: PostPolicy = await providerRequest(token, '/providers/me/post-policy', streamPolicyRequest);
      if (limits.video_uploads_paused) throw new Error('You cannot add new videos right now. Please try later. Videos you already added still work.');
      if (videos.length >= limits.max_videos) throw new Error('You have added all the videos your plan allows. Remove one or choose a bigger plan.');
      // Check today's allowance BEFORE the phone spends time shrinking the video.
      if (limits.next_video_message) throw new Error(limits.next_video_message);
      if (limits.daily_video_uploads && (limits.daily_videos_used ?? 0) >= limits.daily_video_uploads) throw new Error(`You can add ${limits.daily_video_uploads} video${limits.daily_video_uploads === 1 ? '' : 's'} a day. Please try again later.`);
      await persistDraft();
      const result = camera ? await captureListingMedia(true, limits.max_video_seconds) : await chooseLibraryMedia({mediaTypes: ['videos'], quality: 1, allowsEditing: false});
      if (result.canceled || !live()) return;
      // Servers with Cloudflare Stream accept 10-minute originals directly; others keep the S3 route.
      const stream = limits.video_upload_mode === 'stream';
      stage('preparing');
      const prepared = await prepareProviderVideo(result.assets[0], limits, controller.signal, percent => stage('preparing', percent), stream ? 'stream' : 'storage');
      cleanup = prepared.cleanup; if (mounted.current) setVideoSize({original: prepared.originalSize, prepared: prepared.fileSize});
      if (!live()) throw new Error('Video upload stopped.');
      stage('uploading');
      let verified: {url?: string};
      if (stream) {
        const reserved = await providerRequest(token, '/providers/me/videos/stream-upload', {method: 'POST', body: JSON.stringify({upload_length: prepared.fileSize, filename: prepared.fileName, upload_methods: videoUploadMethods})});
        await uploadReservedVideo(reserved, {uri: prepared.uri, name: prepared.fileName, type: prepared.mimeType}, prepared.fileSize, controller.signal, percent => stage('uploading', percent));
        cleanup(); cleanup = () => {};
        stage('processing');
        // Stream encodes on Cloudflare; a 10-minute video can take a few minutes.
        verified = await waitForProviderVideo({status: 'processing', key: reserved.key}, reserved.key, path => providerRequest(token, path), live, undefined, 180);
      } else {
        const signed = await providerRequest(token, '/providers/me/uploads/presign', {method: 'POST', body: JSON.stringify({filename: prepared.fileName, mime_type: prepared.mimeType, purpose: 'post_video', post_id: draft?.id || undefined, post_kind: kind, file_size: prepared.fileSize})});
        await uploadProviderVideoFile(signed.upload_url, prepared.uri, prepared.mimeType, controller.signal, percent => stage('uploading', percent));
        cleanup(); cleanup = () => {};
        stage('processing');
        const accepted = await providerRequest(token, '/providers/me/videos/complete', {method: 'POST', body: JSON.stringify({key: signed.key})});
        verified = await waitForProviderVideo(accepted, signed.key, path => providerRequest(token, path), live);
      }
      if (!mounted.current) return;
      setPolicy(limits);
      if (currentDraft.current.draft) {appendMedia(true, [verified.url as string]); setNotice('Your video is ready and has been added.');}
      else setNotice('Your video is ready. Open your saved item and tap "Use a video I uploaded before" to add it.');
    } catch (failure) {
      if (!mounted.current) return;
      if (controller.signal.aborted) setNotice(videoPhase.current === 'processing' ? 'We stopped waiting. Later, tap "Use a video I uploaded before" to add it.' : 'Video upload stopped. The video on your phone is safe.');
      else {const message = failure instanceof Error ? failure.message : 'This video did not upload. Please try again.'; if (currentDraft.current.draft) setFieldErrors(old => ({...old, videos: message})); else setError(message);}
    } finally {
      cleanup(); videoPhase.current = '';
      if (videoPreparation.current === controller) {videoPreparation.current = null; if (mounted.current) setVideoTask(null);}
    }
  };
  const cancelVideo = () => {const controller = videoPreparation.current; videoPreparation.current = null; setVideoTask(null); controller?.abort();};
  const locate = () => void run(async () => {setNumericText(old => {const next = {...old}; for (const key of ['latitude', 'longitude', 'inventory_latitude', 'inventory_longitude']) delete next[key]; return next;}); const location = await currentForegroundLocation(); if (!mounted.current) return; const {latitude, longitude, accuracy} = location.coords; setConfirmed(true); setPlaceOpen(false); setPlaceReused(false); setDraft(old => old ? kind === 'listings' ? {...old, latitude, longitude, attributes: {...old.attributes, location_source: 'device', location_accuracy_m: accuracy, location_captured_at: new Date().toISOString()}} : {...old, inventory_latitude: latitude, inventory_longitude: longitude} : old);}, 'location');
  const findAddress = () => void run(async () => {
    setAddressResults([]);
    const composed = kind === 'listings' ? [draft?.address_line, draft?.city, draft?.state, draft?.country_code] : [draft?.inventory_location, draft?.inventory_city, draft?.inventory_country_code];
    const results = await providerAddressSearch(addressQuery.trim() || composed.filter(Boolean).join(', '));
    if (mounted.current) setAddressResults(results);
  }, 'location');
  const chooseAddress = ({latitude, longitude}: {latitude: number; longitude: number}) => {
    setNumericText(old => {const next = {...old}; for (const key of ['latitude', 'longitude', 'inventory_latitude', 'inventory_longitude']) delete next[key]; return next;});
    setConfirmed(true); setPlaceOpen(false); setPlaceReused(false); setAddressResults([]);
    setDraft(old => old ? kind === 'listings' ? {...old, latitude, longitude, attributes: {...old.attributes, location_source: 'address_search', location_accuracy_m: null, location_captured_at: new Date().toISOString()}} : {...old, inventory_latitude: latitude, inventory_longitude: longitude} : old);
  };
  const latitude = kind === 'listings' ? draft?.latitude : draft?.inventory_latitude, longitude = kind === 'listings' ? draft?.longitude : draft?.inventory_longitude;
  // A provider who has moved since their earlier items: if the phone (already allowed
  // to share location) is far from the copied spot, suggest using where they are now.
  useEffect(()=>{setFarFromSaved(0);if(step!==1||!placeReused||!Number.isFinite(latitude)||!Number.isFinite(longitude)||typeof foregroundLocation.quietDistanceFrom!=='function')return;let live=true;void foregroundLocation.quietDistanceFrom(latitude,longitude).then(km=>{if(live&&mounted.current&&km!=null&&km>5)setFarFromSaved(Math.round(km));});return()=>{live=false;};},[step,placeReused,latitude,longitude]);
  const save = (submit=false) => {
    if (!draft || !policy || flight.current) return;
    const errors = postDraftErrors(kind, draft, policy, confirmed);
    if (Object.keys(errors).length) {focusError(errors); return;}
    void run(async () => {
      const latest = await providerRequest(token, '/providers/me/post-policy', streamPolicyRequest); validatePostDraft(kind, draft, latest, confirmed);
      const saved=await providerRequest(token, draft.id ? `${endpoint}/${draft.id}` : endpoint, {method: draft.id ? 'PATCH' : 'POST', body: JSON.stringify(postPayload(kind, draft))});
      if(submit){
        const id=draft.id||saved?.id;
        if(!id)throw Error('It was saved, but something went wrong after. Refresh your list before you try again.');
        const savedDraft={...draft,id};currentDraft.current={draft:savedDraft,numericText,step:3};if(mounted.current)setDraft(savedDraft);
        // Retain the confirmed ID before submission: a failed submit cannot create a duplicate post.
        await persistDraft().catch(()=>{});
        const previous=kind==='products'?draft.moderation_status:draft.status;
        if(!['approved','pending'].includes(previous))await providerRequest(token,`${endpoint}/${id}/submit`,{method:'POST'});
      }
      currentDraft.current={draft:null,numericText:{}};setRecovery(null);if(mounted.current)setDraft(null);
      let localWarning='';try{await clearListingDraft(provider.id,kind);}catch{localWarning=' An old copy is still on this phone. Do not send it again. Open the saved one instead.';}
      if (mounted.current) {setFieldErrors({}); setNotice((submit?'Sent! Our team will check it. Customers will see it after we approve it.':'Saved. When you are ready, tap "Send for approval". Customers will see it after we approve it.')+localWarning); await load();}
    });
  };
  const transition = (item: ProviderPost, archive: boolean) => Alert.alert(archive ? 'Remove this?' : 'Send for approval?', archive ? 'Customers will no longer see it. Your chats will stay.' : 'Our team will check it before customers can see it.', [{text: 'Cancel', style: 'cancel'}, {text: archive ? 'Remove' : 'Send', style: archive ? 'destructive' : 'default', onPress: () => void run(async () => {await providerRequest(token, `${endpoint}/${item.id}${archive ? '' : '/submit'}`, {method: archive ? 'DELETE' : 'POST'}); if (mounted.current) {setNotice(archive ? 'Removed.' : 'Sent. Our team will check it.'); await load();}})}]);
  const exitEditor = () => {if(flight.current)return;if(draft&&step>0){goStep(step-1);return;}if (!draft) onClose(); else Alert.alert('Leave without finishing?', 'What you have not saved will be lost.', [{text: 'Stay here', style: 'cancel'}, {text: 'Leave and lose it', style: 'destructive', onPress: () => {currentDraft.current={draft:null,numericText:{}};void clearListingDraft(provider.id,kind).catch(()=>{});setRecovery(null);setDraft(null);}}]);};
  useEffect(() => {
    if (!onNavigationGuard) return;
    onNavigationGuard(action => {
      if (flight.current) return;
      if (!draft) {action(); return;}
      Alert.alert('Leave without finishing?', 'What you have not saved will be lost.', [{text: 'Stay here', style: 'cancel'}, {text: 'Leave and lose it', style: 'destructive', onPress: () => {currentDraft.current={draft:null,numericText:{}};void clearListingDraft(provider.id,kind).catch(()=>{});setRecovery(null);setDraft(null); action();}}]);
    });
    return () => onNavigationGuard(null);
  }, [onNavigationGuard, draft]);
  if (flightService) return <NativeProviderFlights embedded={embedded} token={token} service={flightService} onClose={() => setFlightService(null)}/>;
  if (availability) return <NativeProviderAvailability embedded={embedded} token={token} service={availability} onClose={() => setAvailability(null)}/>;
  const noun=kind==='products'?'product':'service';
  const next=()=>{if(!draft||!policy)return;const errors=listingStepErrors(kind,draft,policy,confirmed,step);if(Object.keys(errors).length){focusError(errors);return;}goStep(step+1);};
  const saveProgress=()=>{if(step===3){save();return;}void run(async()=>{if(!draft)return;const saved={draft,numericText,step,at:Date.now()};await saveListingDraft(provider.id,kind,saved);currentDraft.current={draft:null,numericText:{}};setDraft(null);setRecovery(saved);setNotice('Saved on this phone. Come back here to finish it any time.');});};
  const primary=(label:string,action:()=>void)=><Pressable accessibilityRole="button" disabled={busy||!policy} onPress={action} style={{minHeight:52,borderRadius:14,padding:15,backgroundColor:c.accent,opacity:busy||!policy?0.5:1}}><Text style={{fontSize:17,fontWeight:'800',textAlign:'center',color:c.dark?'#08251B':'#FFF'}}>{label}</Text></Pressable>;
  return <ProviderPanel embedded={embedded} onClose={exitEditor}><KeyboardFrame bottomInset={insets.bottom} style={{flex:1,paddingTop:insets.top,backgroundColor:c.background}}>
    <View style={[s.header,{backgroundColor:c.surface}]}><Pressable accessibilityRole="button" accessibilityLabel={draft&&step>0?'Go back one step':draft?'Stop editing':'Back'} disabled={busy} onPress={exitEditor} style={{minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:32,color:c.accent}}>{'\u2039'}</Text></Pressable><Text accessibilityRole="header" style={[s.title,{flex:1}]}>{draft?`${draft.id?'Edit':'Add'} a ${noun}`:kind==='products'?'Products':'Services'}</Text>{draft?button('Save for later',saveProgress,!policy):button(`+ Add ${noun}`,create,!policy||loading||provider.is_active===false)}</View>
    <ScrollView ref={scroll} contentContainerStyle={{padding:16,gap:14,paddingBottom:24}} keyboardShouldPersistTaps="handled" refreshControl={<AtlRefreshControl {...pull} enabled={!draft}/>}>
      {errorAt('form')}{!!error&&<Text accessibilityRole="alert" style={{color:c.danger}}>{error} If it stopped halfway, refresh your list before you try again.</Text>}{!!notice&&<Text accessibilityLiveRegion="polite">{notice}</Text>}{(busy||loading)&&<ActivityIndicator/>}
      {!draft&&policy&&<View><View style={{flexDirection:'row',alignItems:'center',gap:8}}><Text style={{flex:1,fontSize:13}}>Your plan: up to {policy.post_limit} products and services in total</Text><Pressable accessibilityRole="button" onPress={()=>setLimitsOpen(!limitsOpen)} style={{minHeight:44,justifyContent:'center'}}><Text style={{color:c.accent,textDecorationLine:'underline'}}>See more</Text></Pressable></View>{limitsOpen&&<Text>For each item: {policy.max_images} photos and {policy.max_videos} video{policy.max_videos===1?'':'s'}. Each video up to {policy.max_video_seconds>=60?`${Math.floor(policy.max_video_seconds/60)} minute${policy.max_video_seconds>=120?'s':''}`:`${policy.max_video_seconds} seconds`}. Items you have not finished also count.</Text>}</View>}
      {!draft?<>
        {recovery&&<View style={[s.card,{borderColor:c.accent}]}><Text>You have an unfinished item saved on this phone, with its photos.</Text>{button('Continue it',()=>{setDraft(recovery.draft);setNumericText(recovery.numericText);setConfirmed(hasPlace(recovery.draft));setAddressOpen(false);setPlaceOpen(false);goStep(recovery.step||0);setRecovery(null);})}{button('Delete it',()=>void run(async()=>{await clearListingDraft(provider.id,kind);setRecovery(null);}))}</View>}
        <View style={{flexDirection:'row',gap:8,alignItems:'center'}}><Input accessibilityLabel="Search my items" value={search} onChangeText={setSearch} onSubmitEditing={()=>{if(query===search)void load();else setQuery(search);}} placeholder="Search your items" returnKeyType="search" style={[s.input,{borderColor:c.line,flex:1}]}/>{button('Search',()=>{if(query===search)void load();else setQuery(search);},loading)}</View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>{['','draft','pending','approved','rejected','suspended','archived'].map(status=><Pressable key={status} accessibilityRole="radio" accessibilityState={{checked:statusFilter===status,disabled:busy||loading}} disabled={busy||loading} onPress={()=>setStatusFilter(status)} style={[s.button,{paddingHorizontal:16,borderColor:c.line,backgroundColor:statusFilter===status?c.accent:c.surface}]}><Text style={{textTransform:'capitalize',color:statusFilter===status?(c.dark?'#08251B':'#FFF'):c.text}}>{status?postStatusLabels[status]||status:'All'}</Text></Pressable>)}</ScrollView>
        {!loading&&!items.length&&<Text>Nothing here yet. Tap "+ Add {noun}" to start.</Text>}
        <ProviderPostGrid items={items} kind={kind} busy={busy||loading} onEdit={edit} onArchive={item=>transition(item,true)} onSubmit={item=>transition(item,false)} onFlights={item=>{if(!flightsOpenNow()){void loadFeatures(true);Alert.alert('Flights are coming soon',FLIGHTS_COMING_SOON);return;}setFlightService({id:item.id,title:item.title});}} onAvailability={item=>setAvailability({id:item.id,title:item.title,media_urls:item.media_urls})}/>
        {!!cursor&&button('Show more',()=>void load(cursor,true),loading)}{button('Refresh',()=>void load(),loading)}
      </>:<>
        <View style={{flexDirection:'row',alignItems:'center',gap:12}}><Text accessibilityLiveRegion="polite" style={{fontWeight:'700'}}>Step {step+1} of 4</Text><View style={{flex:1,flexDirection:'row',alignItems:'center'}}>{[0,1,2,3].map(index=><View key={index} style={{flex:1,flexDirection:'row',alignItems:'center'}}><View style={{width:22,height:22,borderRadius:11,borderWidth:2,borderColor:index<=step?c.accent:c.muted,backgroundColor:index<=step?c.accent:c.surface,alignItems:'center',justifyContent:'center'}}>{index<step&&<Text style={{color:c.dark?'#08251B':'#FFF',fontSize:12}}>{'\u2713'}</Text>}</View>{index<3&&<View style={{flex:1,height:2,backgroundColor:index<step?c.accent:c.line}}/>}</View>)}</View></View>
        <Text accessibilityRole="header" style={{fontSize:25,fontWeight:'800'}}>{[kind==='products'?'What are you selling?':'What service do you offer?',kind==='products'?'Where is it, and how will it get to the buyer?':'Where do you work?','Add photos and video',`Check your ${noun}`][step]}</Text>
        {step===0&&<>
          {field('title',kind==='products'?'Product name':'Name of your service')}
          {kind==='products'?<NativeProviderProductOptions section="details" draft={draft} patch={patch} busy={busy} errors={fieldErrors}/>:null}
          {field('description',kind==='products'?'Describe it: what it is and what it is good for':'Describe your service: what you do for the customer',false,true)}
          {kind==='products'?<><View style={{flexDirection:'row',gap:12}}><View style={{flex:2}}>{field('local_selling_price',`Selling price (${draft.currency_code})`,true)}</View><View style={{flex:1}}>{field('inventory_count','How many do you have?',true)}</View></View><ProductDetailsFields details={draft.details} disabled={busy} onChange={details=>patch('details',details)}/></>:<>
        <NativeServiceCategory value={draft.category || ''} disabled={busy} error={fieldErrors.category} onChange={value => patch('category', value)} onChoose={(value, type) => {patch('category', value); patch('listing_type', type);}}/>
        <Text style={s.title}>How do you charge?</Text>
        {([['fixed', 'One set price', 'The customer pays exactly this amount.'], ['from', 'Price starts from', 'This is your lowest price. Say what may cost more.'], ['quote', 'Agree a price in chat', 'The customer sends you a message. You agree on the price together.']] as const).map(([mode, label, help]) => <Pressable key={mode} accessibilityRole="radio" accessibilityState={{checked: draft.attributes?.price_mode === mode, disabled: busy}} disabled={busy} onPress={() => patch('attributes', {...draft.attributes, price_mode: mode})} style={[s.card, {borderColor: draft.attributes?.price_mode === mode ? c.accent : c.line, backgroundColor: draft.attributes?.price_mode === mode ? c.soft : c.surface}]}><Text style={{fontWeight: '700'}}>{draft.attributes?.price_mode === mode ? 'Selected: ' : ''}{label}</Text><Text>{help}</Text></Pressable>)}
        {draft.attributes?.price_mode !== 'quote' && field('price', draft.attributes?.price_mode === 'from' ? `Starting price (${draft.currency_code})` : `Your price (${draft.currency_code})`, true)}{errorAt('price_mode')}
        {draft.attributes?.price_mode !== 'quote' && <><Input value={draft.attributes?.price_notes || ''} editable={!busy} onChangeText={value => patch('attributes', {...draft.attributes, price_notes: value})} placeholder="For example: spare parts cost extra" accessibilityLabel="What can make the price change? (optional)" style={[s.input, {borderColor: c.line}]}/>{field('pricing_unit', 'What is this price for?')}<View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{['per job','per hour','per day','per visit','per night'].map(unit=><Pressable key={unit} accessibilityRole="radio" accessibilityState={{checked:draft.pricing_unit===unit,disabled:busy}} disabled={busy} onPress={()=>patch('pricing_unit',unit)} style={{paddingHorizontal:14,minHeight:38,justifyContent:'center',borderRadius:19,borderWidth:1,borderColor:draft.pricing_unit===unit?c.accent:c.line,backgroundColor:draft.pricing_unit===unit?c.soft:c.surface}}><Text>{unit}</Text></Pressable>)}</View></>}
        <ServiceDetailsFields includes={draft.attributes?.includes} hours={draft.attributes?.working_hours} disabled={busy} onChange={value=>patch('attributes',{...draft.attributes,...value})}/>

          </>}
          <Text style={{fontSize:12,color:c.muted}}>Not finished? Tap "Save for later". You can continue any time.</Text>
        </>}
        {step===1&&<>
          {kind==='listings'?<>
            {!addressOpen&&String(draft.city||'').trim()&&String(draft.state||'').trim()?<View style={[s.card,{borderColor:c.line}]}><Text style={{fontWeight:'700'}}>Where you work</Text><Text>{[draft.address_line,draft.city,draft.state].filter(Boolean).join(', ')}</Text><Text style={{fontSize:13,color:c.muted}}>From your business details.</Text>{button('Change address',()=>setAddressOpen(true))}</View>:<>{field('address_line', 'Address or area')}{field('city', 'City')}{field('state', 'State')}</>}
            {[['is_mobile_service', 'I can go to the customer'], ['is_available_now', 'Customers can contact me now']].map(([key, label]) => <View key={key} style={s.header}><Text style={{flex: 1}}>{label}</Text><Switch accessibilityLabel={label} disabled={busy} value={Boolean(draft[key])} onValueChange={value => patch(key, value)}/></View>)}
            {draft.is_mobile_service&&field('service_radius_km', 'How far will you travel to customers? (km)', true)}
            {button(advanced ? 'Hide more details' : 'More details (optional)', () => setAdvanced(!advanced))}
            {advanced && <>{button(`Type of work: ${({'artisan': 'Other service', 'fuel_station': 'Fuel or gas station', 'property': 'House or property', 'land': 'Land'} as Record<string, string>)[draft.listing_type] || draft.listing_type.replace(/_/g, ' ')}`, () => setShowTypes(!showTypes))}{showTypes && <View style={{gap: 6}}>{serviceTypes.map(type => <Pressable accessibilityRole="radio" accessibilityState={{checked: draft.listing_type === type, disabled: busy}} disabled={busy} key={type} onPress={() => {patch('listing_type', type); setShowTypes(false);}} style={[s.button, {backgroundColor: draft.listing_type === type ? c.soft : c.surface, borderColor: c.line}]}><Text>{type === 'artisan' ? 'Other service (anything not in this list)' : type.replace(/_/g, ' ')}</Text></Pressable>)}</View>}{errorAt('listing_type')}{field('capacity', 'How many customers can you serve at the same time?', true)}<Text style={{fontSize:13,color:c.muted}}>Contact for this service (already filled from your business):</Text>{field('contact_phone', 'Phone number')}{field('contact_email', 'Email address')}</>}
          </>:<>
            <NativeProviderProductOptions section="location" draft={draft} patch={patch} busy={busy} errors={fieldErrors}/>
            {draft.fulfillment_mode==='merchant_cross_border'&&field('inventory_country_code','Country where the goods are now (2 letters, for example CN for China)')}
            {!addressOpen&&String(draft.inventory_city||'').trim()&&String(draft.inventory_location||'').trim()?<View style={[s.card,{borderColor:c.line}]}><Text style={{fontWeight:'700'}}>Where the goods are</Text><Text>{[draft.inventory_location,draft.inventory_city].filter(Boolean).join(', ')}</Text><Text style={{fontSize:13,color:c.muted}}>From your business details.</Text>{button('Change address',()=>setAddressOpen(true))}</View>:<>{field('inventory_location','Address or area where the goods are')}{field('inventory_city','City where the goods are')}</>}
            <Text style={s.title}>Where you deliver</Text><Text>{(draft.delivery_areas||[]).length?'Only to the places below.':'Anywhere in Nigeria. You agree the delivery fee with each buyer in chat.'}</Text>{errorAt('delivery_areas')}
            {(draft.delivery_areas||[]).map((area:ProviderPost,index:number)=><View key={index} style={[s.card,{borderColor:c.line}]}><Text>{[area.city,area.state,area.country_code].filter(Boolean).join(', ')} | {area.currency_code} {area.delivery_fee??0} delivery fee</Text>{button('Remove this place',()=>patch('delivery_areas',draft.delivery_areas.filter((_:unknown,i:number)=>i!==index)))}</View>)}
            {button(deliveryOpen?'Cancel':'Choose places and delivery fees (optional)',()=>setDeliveryOpen(!deliveryOpen))}{deliveryOpen&&<NativeProviderDeliveryOffer draft={draft} patch={(key,value)=>{patch(key,value);if(key==='delivery_areas')setDeliveryOpen(false);}} busy={busy}/>}
            {button(advanced ? 'Hide more details' : 'More details (optional)', () => setAdvanced(!advanced))}
            {advanced && <>{field('handling_time_hours', 'How many hours to get it ready?', true)}{field('delivery_min_days', 'Fastest delivery (days)', true)}{field('delivery_max_days', 'Slowest delivery (days)', true)}{errorAt('delivery_times')}{field('return_policy', 'Can buyers return it? Explain (optional)', false, true)}</>}
          </>}
      {(kind === 'listings' || draft.fulfillment_mode === 'merchant_local') && <View onLayout={event => {positions.current.location = event.nativeEvent.layout.y;}} style={[s.card, {borderColor: fieldErrors.location ? c.danger : c.line}]}><Text style={{fontWeight: '700'}}>{kind === 'listings' ? 'Where you work' : 'Where the goods are'} on the map</Text>
        {confirmed && Number.isFinite(latitude) && Number.isFinite(longitude) && !placeOpen ? <><Text>{'✓'} Place chosen{placeReused?' (same as your other items)':''}.</Text>{placeReused&&<Text>{[kind==='listings'?draft.address_line:draft.inventory_location,kind==='listings'?draft.city:draft.inventory_city].filter(Boolean).join(', ')}</Text>}{farFromSaved>0&&<Text accessibilityRole="alert" style={{color:c.accent,fontWeight:'700'}}>You seem to be about {farFromSaved} km from this saved place. If {kind==='listings'?'you now work':'the goods are now'} where you are, tap "Use where I am now".</Text>}{placeReused&&button('Use where I am now', locate)}{button('See it in Google Maps', () => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`).catch(() => setError('We could not open Google Maps. Please try again.')))}{button('Change place', () => setPlaceOpen(true))}</> : <>
        <Text>If you are there now, tap "Use where I am now". If not, choose the place on the map.</Text>{button('Use where I am now', locate)}{button('Choose on map', () => setMapOpen(true))}
        {button(manualLocation ? 'Hide other ways' : 'Other ways to find the place', () => setManualLocation(!manualLocation))}{manualLocation && <>
        <Input accessibilityLabel="Search for the address" editable={!busy} value={addressQuery} onChangeText={value => {setAddressQuery(value); setAddressResults([]);}} placeholder="Address, city or a known place nearby" style={[s.input, {borderColor: c.line}]}/>{button('Search', findAddress)}{addressResults.map((point, index) => <View key={`${point.latitude}:${point.longitude}`}>{button(`Use result ${index + 1} (${point.latitude.toFixed(4)}, ${point.longitude.toFixed(4)})`, () => chooseAddress(point))}</View>)}
        {field(kind === 'listings' ? 'latitude' : 'inventory_latitude', 'Latitude', true)}{field(kind === 'listings' ? 'longitude' : 'inventory_longitude', 'Longitude', true)}{Number.isFinite(latitude) && Number.isFinite(longitude) && !confirmed && button('Use these map numbers', () => {setConfirmed(true); setPlaceOpen(false); setFieldErrors(old => {const next = {...old}; delete next.location; return next;});})}</>}</>}
        {errorAt('location')}
      </View>}

        </>}
        {step===2&&<>
          <Text>Use real photos of what you sell or do. Customers see the first photo first.</Text>
      <View onLayout={event => {positions.current.images = event.nativeEvent.layout.y;}}><Text style={s.title}>Photos</Text>{errorAt('images')}</View><View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>{images.map((url: string, index: number) => <View key={`${url}-${index}`} style={index===0?{width:'100%'}:undefined}><ResilientImage uri={url} fallbackUri="" resizeMode="cover" style={index===0?{width:'100%',aspectRatio:1,maxHeight:320,borderRadius:14}:{width:110,height:90,borderRadius:10}}/>{index===0&&<Text style={{fontSize:12,color:c.accent}}>Main photo (customers see this first)</Text>}{index>0&&button('Make this the main photo',()=>setImages([url,...images.filter((_:string,i:number)=>i!==index)]))}{button('Remove', () => setImages(images.filter((_: string, i: number) => i !== index)))}</View>)}</View><View style={{flexDirection:'row',gap:8}}><View style={{flex:1}}>{button('Choose photos',()=>void addPhotos(),!!policy&&images.length>=policy.max_images)}</View><View style={{flex:1}}>{button('Take photo',()=>void addPhotos(true),!!policy&&images.length>=policy.max_images)}</View></View>{photoProgress&&<Text accessibilityLiveRegion="polite" style={{fontWeight:'700'}}>Uploading photos: {photoProgress.done} of {photoProgress.total}</Text>}<Text>{policy&&images.length<policy.max_images?`You can choose many photos at once (${policy.max_images-images.length} more allowed). `:''}The photos on your phone are safe.</Text>{policy&&policy.max_videos===0?<View style={[s.card,{borderColor:'#C9A227'}]}><Text style={s.title}>🔒 Videos are locked on your plan</Text><Text>Your plan does not include videos. Silver and higher plans let you add videos that show your {noun} in action.</Text>{onUpgrade&&button('See plans',onUpgrade)}</View>:<><Text style={s.title}>Videos (optional)</Text><Text>Record a video or choose one from your phone. Keep ATL Xpres open until it finishes.</Text>{videoTask&&<View style={[s.card,{borderColor:c.accent}]}><Text accessibilityLiveRegion="polite" style={{fontWeight:'700'}}>{videoTask.phase==='preparing'?`Getting your video ready: ${videoTask.percent}%`:videoTask.phase==='uploading'?`Uploading video: ${videoTask.percent}%`:'Almost done. We are finishing your video...'}</Text>{videoTask.phase==='processing'?<ActivityIndicator accessibilityLabel="Please wait"/>:<View style={{flexDirection:'row',height:6,borderRadius:3,overflow:'hidden',backgroundColor:c.line}}><View style={{flex:videoTask.percent,backgroundColor:c.accent}}/><View style={{flex:100-videoTask.percent}}/></View>}<Text style={{fontSize:13,color:c.muted}}>You can continue with the other steps while you wait. Keep ATL Xpres open.</Text><Pressable accessibilityRole="button" onPress={cancelVideo} style={{padding:12,minHeight:44}}><Text style={{color:c.danger,fontWeight:'700'}}>{videoTask.phase==='processing'?'Stop waiting':'Cancel video'}</Text></Pressable></View>}{videoSize&&<Text>Video size: {(videoSize.original/1024/1024).toFixed(1)} MB, now {(videoSize.prepared/1024/1024).toFixed(1)} MB{videoSize.prepared<videoSize.original?` (${Math.round((1-videoSize.prepared/videoSize.original)*100)}% smaller)`:''}</Text>}{errorAt('videos')}{videos.map((url: string, index: number) => <View key={index}><Text>Video {index + 1}</Text>{button('Watch video', () => setVideoPreview(providerVideoPreviewURL(url)))}{button('Remove video', () => setVideos(videos.filter((_: string, i: number) => i !== index)))}</View>)}<View style={{flexDirection:'row',gap:8}}><View style={{flex:1}}>{button('Choose video',()=>void addVideo(),!policy||policy.max_videos===0||policy.video_uploads_paused===true||!!videoTask)}</View><View style={{flex:1}}>{button('Record video',()=>void addVideo(true),!policy||policy.max_videos===0||policy.video_uploads_paused===true||!!videoTask)}</View></View>{button('Use a video I uploaded before',()=>void run(async()=>{const response=await providerRequest(token,'/providers/me/videos');if(mounted.current)setVideoJobs(response.items||[]);}))}{videoJobs.map(job=><View key={job.key}>{job.thumbnail_url&&<ResilientImage uri={job.thumbnail_url} fallbackUri="" style={{width:96,height:72,borderRadius:8}}/>}<Text>{job.status==='complete'?'Video ready':job.status==='failed'?'This video did not work':'Getting video ready'}</Text>{job.status==='complete'&&job.url&&button('Add this video',()=>{if(job.url)setVideos([...videos,job.url]);},!policy||videos.length>=policy.max_videos||videos.includes(job.url)||policy.video_uploads_paused===true)}</View>)}</>}
          {policy&&<Text style={{fontSize:12,color:c.muted}}>Your plan: up to {policy.max_images} photos{policy.max_videos?` and ${policy.max_videos} video${policy.max_videos>1?'s':''} for each item. Each video can be up to ${videoLength(policy.max_video_seconds)}`:'. To add videos, choose a plan that has videos'}.</Text>}
          {policy?.max_videos?<Text style={{fontSize:12,color:c.muted}}><Text style={{fontSize:12,fontWeight:'700',color:c.accent}}>Tip: </Text>{VIDEO_LENGTH_TIP}</Text>:null}
        </>}
        {step===3&&<>
          <View style={[s.card,{borderColor:c.line,flexDirection:'row',alignItems:'center'}]}><ResilientImage uri={images[0]||''} fallbackUri="" style={{width:100,height:100,borderRadius:12}}/><View style={{flex:1,gap:8}}><Text style={{fontSize:20,fontWeight:'800'}}>{draft.title}</Text><Text style={{fontWeight:'700'}}>{kind==='listings'&&draft.attributes?.price_mode==='quote'?'Price agreed in chat':`${draft.currency_code} ${Number(kind==='products'?draft.local_selling_price:draft.price).toLocaleString('en-NG')}`}</Text><Text>{kind==='products'?draft.inventory_city:draft.city}</Text></View></View>
          {[{title:kind==='products'?'Product details':'Service details',value:draft.description,step:0},{title:'Location',value:kind==='products'?draft.inventory_location:[draft.address_line,draft.city,draft.state].filter(Boolean).join(', '),step:1},{title:kind==='products'?'Delivery and how many':'How far you go',value:kind==='products'?`${draft.inventory_count} available | ${(draft.delivery_methods||[]).join(' / ')} | ${(draft.delivery_areas||[]).length?`${(draft.delivery_areas||[]).length} delivery place(s)`:'delivery fee agreed in chat'}`:`${draft.service_radius_km||25} km | ${draft.is_mobile_service?'I go to the customer':'Customers come to me'}`,step:1},{title:'Photos and video',value:`${images.length} photos | ${videos.length} videos`,step:2}].map(row=><Pressable key={row.title} accessibilityRole="button" accessibilityLabel={`Edit ${row.title.toLowerCase()}`} disabled={busy} onPress={()=>goStep(row.step)} style={[s.card,{borderColor:c.line,flexDirection:'row',alignItems:'center'}]}><View style={{flex:1,gap:4}}><Text style={{fontWeight:'700'}}>{row.title}</Text><Text numberOfLines={3} style={{fontSize:13,color:c.muted}}>{row.value}</Text></View><Text style={{color:c.accent}}>Edit {'\u203A'}</Text></Pressable>)}
          {videoTask&&<Text style={{color:c.accent}}>Your video is still {videoTask.phase==='processing'?'being checked':'uploading'}. Wait for it to finish, or send now without the video.</Text>}{kind==='listings'&&!draft.is_available_now&&<Text style={{color:c.muted}}>You have not switched on "Customers can contact me now". Customers will not find this service until you do.</Text>}{['approved','pending'].includes(kind==='products'?draft.moderation_status:draft.status)&&<Text style={{color:c.muted}}>If you change this, our team will check it again.</Text>}<Text>Our team will check your {noun} first. After we approve it, customers can see it and message you about payment, delivery or the work.</Text><Text style={{fontSize:12,color:c.muted}}>"Save for later" keeps it in your account without sending it to us.</Text>
        </>}
      </>}
    </ScrollView>
    {draft&&<View style={{padding:12,borderTopWidth:1,borderColor:c.line,backgroundColor:c.surface}}>{barErrors.length>0&&<Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{color:c.danger,marginBottom:8}}>{barErrors.join('\n')}</Text>}{primary(step===3?'Send for approval':step===2?`Next: check your ${noun}`:step===0?(kind==='products'?'Next: place and delivery':'Next: where you work'):'Next: photos and video',step===3?()=>save(true):next)}</View>}
    {!!videoPreview&&<ListingVideoPreview own uri={videoPreview} onClose={()=>setVideoPreview('')}/>}{mapOpen&&draft&&<NativeProviderLocationPicker initial={latitude==null||longitude==null?undefined:{latitude,longitude}} onClose={()=>setMapOpen(false)} onChoose={point=>{chooseAddress(point);if(kind==='listings')setDraft(old=>old?{...old,attributes:{...old.attributes,location_source:'map'}}:old);setMapOpen(false);}}/>}
  </KeyboardFrame></ProviderPanel>;

}
const s = StyleSheet.create({header: {flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10}, title: {fontSize: 18, fontWeight: '700'}, card: {borderWidth: 1, borderRadius: 16, padding: 14, gap: 10}, button: {borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 44, justifyContent: 'center'}, input: {borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 46}});
