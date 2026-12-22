import {FLIGHTS_COMING_SOON,useFlightsOpen} from './features';
import {ProviderBadge} from './ProviderIdentity';
import {ProfileTouch} from './ProfileViewer';
import {NotificationBell} from './NotificationPopover';
import {NativeProviderJobs} from './NativeProviderJobs';
import {chooseLibraryMedia,chooseUploadDocument} from './mediaLibraryPicker';
import {KeyboardScrollView as ScrollView} from './KeyboardScroll';
import {refreshAutomaticDriverAvailability} from './automaticDriverAvailability';
import {ProviderVerificationDocuments} from './ProviderVerificationDocuments';
import {TownHallBubble} from './TownHallBubble';
import {DriverPresenceNotice} from './DriverPresenceNotice';
import {NativeProviderPromotions} from './NativeProviderPromotions';
import {ProviderPanelBackContext} from './ProviderPanel';
import {Ionicons} from '@expo/vector-icons';
import {LOGO} from './config';
import {NativeProviderEvents} from './NativeProviderEvents';
import {NativeReferrals} from './NativeReferrals';
import {NativeProviderNotifications} from './NativeProviderNotifications';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ProductTour, replayTour, tourTarget} from './ProductTour';
import {prepareListingPhoto} from './prepareListingPhoto';
import {ActivityIndicator, Image, Keyboard, Modal, Pressable, StyleSheet, Switch, View} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as WebBrowser from 'expo-web-browser';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ThemedText as Text, ThemedTextInput as Input} from './ThemeProvider';
import {TransportSafetyNotice} from './TransportSafetyNotice';
import {useAccountDesign} from './AccountDesign';
import {ResilientImage} from './ResilientImage';
import {hasPaidProviderAccess, nativeProviderView, privateDocumentPreviewURL, providerRouteContext, providerSupportTicket, ProviderAccount, verificationFileError, verificationKinds, driverPhotoKinds, driverExpiryKinds, flightPaperKinds, flightExpiryKinds, verificationExpiryError} from './nativeProviderPolicy';
import {acknowledgeProviderRoute, providerRequest, ProviderRequestError, putProviderPhoto} from './nativeProviderApi';
import {NativeProviderCatalog} from './NativeProviderCatalog';
import {NativeProviderOnboarding} from './NativeProviderOnboarding';
import {NativeProviderProfile} from './NativeProviderProfile';
import {NativeProviderMessages} from './NativeProviderMessages';
import {NativeProviderDriver} from './NativeProviderDriver';
import {NativeProviderRequests} from './NativeProviderRequests';
import {NativeProviderOrders} from './NativeProviderOrders';
import {NativeProviderSubscription} from './NativeProviderSubscription';
import {NativeProviderOverviewSummary} from './NativeProviderOverviewSummary';
import {SponsoredStrip} from './SponsoredStrip';
import {AskButton} from './AskATL';
import {DriverQuickSwitch} from './DriverQuickSwitch';
import {ProviderProfileChecklist} from './ProviderProfileChecklist';
import {KeyboardFrame} from './KeyboardFrame';
import {ExpiryDateChooser} from './ExpiryDateChooser';
import {AtlPageLoader,AtlRefreshControl} from './AtlLoader';

type Document = {id: string; document_type: string; status: string; review_notes?: string; expires_on?: string};
type Props = {onAsk?:(role:'provider'|'driver')=>void;notificationUnreadCount?:number;onNotificationReadAll?:()=>void;token: string; route?: string; onClose: () => void; onSignedOut: () => void; onOpenSupport: (ticketId?: string) => void; onOpenReferrals?: () => void; onOpenSettings?: () => void; onOpenNotification?: (notification: Record<string, unknown>) => void};

// Provider tools are native in every build; the web workspace is retired.
// The last business account seen in this session, so the screen opens at once and then
// refreshes. Kept in memory only, for one signed-in person; the server still decides access.
let lastAccount: {token: string; provider: ProviderAccount | null} | null = null;
// Last documents answer for this sign-in, so reopening "My documents" shows the real status at once instead of a moment of "not uploaded".
let lastDocuments: {token: string; items: Document[]; driver: boolean; flight: boolean; legacy: boolean} | null = null;
// Fake or AI-made ID pictures are easy to save to a gallery. ID cards, licences and the driver's
// face must be photographed now, with the camera, so a reviewer sees a real card in a real hand.
export const cameraOnlyKinds = ['government_id', 'drivers_license', 'driver_face'];
export const CAMERA_ONLY_NOTE = 'For everyone\'s safety, take this photo now with your camera. Photos from the gallery or files are not accepted for IDs.';

export function ProviderWorkspace(props: Props) {
  return <NativeProviderAccount {...props}/>;
}
export function NativeProviderAccount({onAsk, token, route = '', onClose, onOpenSupport, onOpenSettings, onOpenNotification, notificationUnreadCount=0, onNotificationReadAll}: Props) {
  const c = useAccountDesign(), insets = useSafeAreaInsets();
  const [notificationsOpen,setNotificationsOpen]=useState(false);
  // While typing, the tabs give their space to the form, as on the customer side.
  const [typing,setTyping]=useState(false);
  useEffect(()=>{const show=Keyboard.addListener('keyboardDidShow',()=>setTyping(true)),hide=Keyboard.addListener('keyboardDidHide',()=>setTyping(false));return()=>{show.remove();hide.remove();};},[]);
  const panelBackHandlers = useRef(new Map<symbol, () => void>());
  const registerPanelBack = useCallback((handler: () => void) => {const key = Symbol(); panelBackHandlers.current.set(key, handler); return () => {panelBackHandlers.current.delete(key);};}, []);
  const [view, setView] = useState<string>(() => nativeProviderView(route)), [legacyRoute, setLegacyRoute] = useState(route);
  const [history, setHistory] = useState<{view: string; route: string}[]>([]);
  const navigationGuard = useRef<((action: () => void) => void) | null>(null);
  const registerGuard = useCallback((guard: ((action: () => void) => void) | null) => {navigationGuard.current = guard;}, []);
  const guarded = (action: () => void) => navigationGuard.current ? navigationGuard.current(action) : action();
  const go = (next: string, nextRoute = '') => guarded(() => {setHistory(old => [...old, {view, route: legacyRoute}]); setView(next); setLegacyRoute(nextRoute);});
  const back = () => guarded(() => {const previous = history[history.length - 1]; setHistory(old => old.slice(0, -1)); setView(previous?.view || 'overview'); setLegacyRoute(previous?.route || '');});
  const tab = (next: string) => guarded(() => {setHistory([]); setView(next); setLegacyRoute('');});
  const callbacks = useRef({onOpenSupport}); callbacks.current = {onOpenSupport};
  const remembered = lastAccount?.token === token && lastAccount.provider ? lastAccount : null;
  const [provider, setProvider] = useState<ProviderAccount | null>(remembered?.provider ?? null);
  useEffect(()=>{if(provider?.is_driver)void refreshAutomaticDriverAvailability(token);},[token,provider?.id,provider?.is_driver,provider?.verification_status,provider?.subscription?.status,provider?.subscription?.current_period_end]);
  const [ready, setReady] = useState(!!remembered), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false);
  const [error, setError] = useState(''), [notice, setNotice] = useState('');
  const savedDocuments = lastDocuments?.token === token ? lastDocuments : null;
  const [documents, setDocuments] = useState<Document[]>(savedDocuments?.items || []), [documentsReady, setDocumentsReady] = useState(!!savedDocuments);
  const [documentDriver,setDocumentDriver]=useState(!!savedDocuments?.driver);
  const [documentFlight,setDocumentFlight]=useState(!!savedDocuments?.flight);
  // Flight selling opens once the flight approval is complete (server switch).
  const flightsOpen=useFlightsOpen();
  const [documentLegacy,setDocumentLegacy]=useState(!!savedDocuments?.legacy);
  useEffect(()=>{if(lastDocuments?.token===token)lastDocuments={...lastDocuments,items:documents};},[documents,token]);
  const [documentRevision,refreshDocumentReview]=useState(0);
  const [kind, setKind] = useState<string>('');
  const verificationScroll=useRef<React.ElementRef<typeof ScrollView>|null>(null);
  // Scroll the upload card into view once when it opens; tapping a date must not move the screen.
  const revealedKind=useRef('');
  const [expiresOn, setExpiresOn] = useState('');
  // A chosen file waits here until its expiry date is tapped; nothing is sent twice.
  const [picked, setPicked] = useState<{uri: string; mime: string; bytes: number; name: string} | null>(null);
  useEffect(() => {setExpiresOn(''); setPicked(null); if (!kind) revealedKind.current = '';}, [kind]);
  const readFlight = useRef(false);
  const generation = useRef(0), mutation = useRef(false), mounted = useRef(true);
  const invalidate = useCallback(() => {generation.current++; readFlight.current = false;}, []);
  useEffect(() => {mounted.current = true; return () => {mounted.current = false; invalidate();};}, [invalidate]);
  useEffect(() => {setView(nativeProviderView(route)); setLegacyRoute(route); setHistory([]);}, [route]);
  const context = providerRouteContext(route);
  useEffect(() => {
    if (view === 'legacy' || view === 'messages' || !context.event && !context.notification) return;
    let current = true;
    void acknowledgeProviderRoute(token, context.event, context.notification).catch(() => {if (current) setNotice('We could not mark this notification as read yet.');});
    return () => {current = false;};
  }, [token, view, context.event, context.notification]);
  // Support belongs to the authenticated identity, including applicants and
  // restricted/expired providers. Reuse the app's existing native Support flow.
  useEffect(() => {if (view === 'support') callbacks.current.onOpenSupport(providerSupportTicket(route));}, [view, route]);
  const load = useCallback(async () => {
    if (readFlight.current) return; readFlight.current = true;
    const version = ++generation.current;
    setLoading(true); setError('');
    try {
      let account: ProviderAccount | null;
      try {account = await providerRequest(token, '/providers/me');}
      catch (failure) {if (failure instanceof ProviderRequestError && failure.status === 404) account = null; else throw failure;}
      if (!mounted.current || version !== generation.current) return;
      lastAccount = {token, provider: account}; setProvider(account); setReady(true);

    } catch (failure) {
      if (mounted.current && version === generation.current) setError(failure instanceof Error ? failure.message : 'We could not load your business account. Try again below.');
    } finally {if (version === generation.current) {readFlight.current = false; if (mounted.current) setLoading(false);}}
  }, [token]);
  useEffect(() => {void load(); return invalidate;}, [load, invalidate]);
  useEffect(() => {
    if (view !== 'verification' || !provider?.id) return;
    let current = true;
    void providerRequest(token, '/providers/me/verification-documents').then(data => {if (current) {const saved={token,items:data.items || [],driver:data.is_driver===true,flight:data.is_flight_seller===true,legacy:data.legacy_driver_screening===true};lastDocuments=saved;setDocuments(saved.items);setDocumentDriver(saved.driver);setDocumentFlight(saved.flight);setDocumentLegacy(saved.legacy);setDocumentsReady(true);}}).catch(failure => {if (current) setError(failure instanceof Error ? failure.message : 'Your documents did not load. Please try again.');});
    return () => {current = false;};
  }, [token, view, provider?.id,documentRevision]);

  const run = async (action: () => Promise<void>) => {
    if (mutation.current) return;
    mutation.current = true; setBusy(true); setError(''); setNotice('');
    try {await action();}
    catch (failure) {if (mounted.current) setError(failure instanceof Error ? failure.message : 'That did not work. Please try again.');}
    finally {mutation.current = false; if (mounted.current) setBusy(false);}
  };
  const button = (label: string, action: () => void, disabled = false) => <Pressable accessibilityRole="button" accessibilityState={{disabled: disabled || busy}} disabled={disabled || busy} onPress={action} style={[s.button, {backgroundColor: c.soft, borderColor: c.line, opacity: disabled ? .55 : 1}]}><Text style={{color: c.accent, fontWeight: '700'}}>{label}</Text></Pressable>;
  const card = (title: string, children: React.ReactNode) => <View style={[s.card, {backgroundColor: c.surface, borderColor: c.line}]}><Text style={s.title}>{title}</Text>{children}</View>;
  const expiryShown = (value: string) => flightPaperKinds.includes(value)||driverPhotoKinds.includes(value) && !['driver_face','driver_vehicle','driver_plate'].includes(value);
  // Choose the file first; if the document still needs its expiry date, keep the file
  // and ask for the date instead of refusing the tap.
  const uploadDocument = (source: 'camera' | 'library' | 'file') => void run(async () => {
    const documentKind = kind;
    if (source !== 'camera' && cameraOnlyKinds.includes(documentKind)) throw new Error(CAMERA_ONLY_NOTE);
    let file: {uri: string; mime: string; bytes: number; name: string};
    if (source === 'file') {
      const driverPhoto = driverPhotoKinds.includes(documentKind);
      const result = await chooseUploadDocument({type: driverPhoto ? ['image/jpeg', 'image/png', 'image/webp'] : ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'], copyToCacheDirectory: true, multiple: false});
      if (result.canceled) return;
      const asset = result.assets[0]; file = {uri: asset.uri, mime: asset.mimeType || '', bytes: asset.size || 0, name: asset.name};
    } else {
      const permission = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : {granted: true};
      if (!permission.granted) throw new Error(source === 'camera' ? 'Please allow the camera so you can take the photo. You can do this in your phone settings.' : 'Please allow ATL Xpres to see your photos. You can do this in your phone settings.');
      const options: ImagePicker.ImagePickerOptions = {mediaTypes: ['images'], quality: 1, allowsEditing: false};
      const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await chooseLibraryMedia(options);
      if (result.canceled) return;
      const asset = result.assets[0]; file = {uri: asset.uri, mime: asset.mimeType || '', bytes: asset.fileSize || 0, name: asset.fileName || 'verification.jpg'};
    }
    // Phone photos are often 3-12 MB. Shrink to at most 2048 px (still sharp enough to read a licence or plate)
    // so they upload, and open for our team and customers, quickly on slow networks. PDFs are sent as they are.
    if (/^image\/(jpeg|png|webp)$/i.test(file.mime)) {
      try {const small = await prepareListingPhoto({uri: file.uri, mimeType: file.mime === 'image/png' ? 'image/png' : 'image/jpeg', fileSize: file.bytes}); if (!file.bytes || small.fileSize < file.bytes) file = {uri: small.uri, mime: small.mimeType, bytes: small.fileSize, name: file.name.replace(/\.[a-z0-9]+$/i, '') + (small.mimeType === 'image/png' ? '.png' : '.jpg')};} catch {/* the original photo is still sent */}
    }
    if (!mounted.current) return;
    const validation = verificationFileError(documentKind, file.mime, file.bytes);
    if (validation) throw new Error(validation);
    if (verificationExpiryError(documentKind, expiresOn.trim(), Date.now(), documentLegacy)) {setPicked(file); return;}
    await sendDocument(documentKind, file, expiresOn.trim());
  });
  const sendPicked = () => void run(async () => {
    if (!picked) return;
    const expiryError = verificationExpiryError(kind, expiresOn.trim(), Date.now(), documentLegacy);
    if (expiryError) throw new Error(expiryError);
    await sendDocument(kind, picked, expiresOn.trim());
  });
  const sendDocument = async (documentKind: string, file: {uri: string; mime: string; bytes: number; name: string}, expiry: string) => {
    const signed = await providerRequest(token, '/providers/me/uploads/presign', {method: 'POST', body: JSON.stringify({filename: file.name, mime_type: file.mime, purpose: 'verification'})});
    await putProviderPhoto(signed.upload_url, file.uri, file.mime);
    // Never replay this mutation automatically after an ambiguous timeout.
    await providerRequest(token, '/providers/me/verification-documents', {method: 'POST', body: JSON.stringify({document_type: documentKind, document_url: signed.view_url, ...(expiry ? {expires_on: expiry} : {})})});
    if (mounted.current) {setNotice('Document sent. Our team will check it.'); setPicked(null); setKind(''); await load(); const data = await providerRequest(token, '/providers/me/verification-documents'); if (mounted.current) setDocuments(data.items || []);}
  };
  const previewDocument = (id: string) => void run(async () => {
    // Fetch a new short-lived signed link. Never persist links in the app cache.
    const data = await providerRequest(token, '/providers/me/verification-documents');
    const item = (data.items || []).find((document: Document) => document.id === id);
    if (!item?.document_url) throw new Error('We could not open this document. Refresh or contact Support.');
    const url = privateDocumentPreviewURL(item.document_url);
    if (mounted.current) await WebBrowser.openBrowserAsync(url);
  });
  const paid = provider ? hasPaidProviderAccess(provider) : false;
  const roots = ['overview', 'catalog', 'messages', 'more'];
  const selected = view === 'overview' ? 'overview' : ['catalog', 'products', 'listings', 'jobs'].includes(view) ? 'catalog' : view === 'requests' ? 'requests' : view === 'messages' ? 'messages' : 'more';
  const labels: Record<string, string> = {overview: 'My business', catalog: 'Listings', jobs:'Jobs', requests: 'Bookings', messages: 'Chats', more: 'More', products: 'Products', listings: 'Services', verification: 'My documents', subscription: 'Subscriptions', profile: 'Business profile', driver: 'Go online as a driver', 'merchant-orders': 'Old paid orders', notifications: 'Notifications', events: 'Events', referrals: 'Invite people and earn XP'};
  const row = (label: string, icon: React.ComponentProps<typeof Ionicons>['name'], action: () => void) => <Pressable key={label} accessibilityRole="button" onPress={action} disabled={busy} style={({pressed}) => [s.menuRow, {backgroundColor: pressed ? c.soft : c.surface, borderColor: c.line}]}><View style={[s.menuIcon, {backgroundColor: c.soft}]}><Ionicons name={icon} size={23} color={c.accent}/></View><Text style={{flex: 1, fontWeight: '600'}}>{label}</Text><Ionicons name="chevron-forward" size={18} color={c.muted}/></Pressable>;
  const tools = provider && <>
    {view === 'products' || view === 'listings' ? <NativeProviderCatalog key={`${provider.id}:${token}:${view}${context.listing ? ":"+context.listing : ""}`} initialItemID={context.listing} onUpgrade={() => go('subscription')} embedded token={token} kind={view} provider={provider} onClose={back} onNavigationGuard={registerGuard}/> :
    view === 'jobs' ? <NativeProviderJobs key={`${provider.id}:${token}`} token={token} onClose={back} onNavigationGuard={registerGuard}/> :
    view === 'messages' ? <NativeProviderMessages embedded token={token} route={legacyRoute} onClose={back} onUpgrade={() => go('subscription')}/> :
    view === 'requests' ? <NativeProviderRequests embedded key={context.request} token={token} requestID={context.request} onClose={back}/> :
    view === 'merchant-orders' ? <NativeProviderOrders embedded token={token} onClose={back}/> :
    view === 'notifications' && onOpenNotification ? <NativeProviderNotifications embedded token={token} hasProvider onReadAll={onNotificationReadAll} onClose={back} onOpen={onOpenNotification}/> :
    view === 'events' ? <NativeProviderEvents embedded token={token} onClose={back}/> :
    view === 'referrals' ? <NativeReferrals embedded token={token} onClose={back} onOpenXP={() => onOpenNotification?.({notification_type: 'xp_earned'})}/> :
    <View style={{flex: 1}}>{view === 'overview' && <SponsoredStrip owner={token} standalone/>}<ScrollView ref={verificationScroll} keyboardShouldPersistTaps="handled" removeClippedSubviews={false} contentContainerStyle={{padding: 16, gap: 12}} refreshControl={<AtlRefreshControl refreshing={loading && ready} onRefresh={() => {if (!busy) {void load();if(view==='verification')refreshDocumentReview(value=>value+1);}}}/>}>
      {view === 'overview' && <>
{provider.is_driver && <DriverQuickSwitch token={token} providerID={provider.id} onOpenDriver={() => go('driver')}/>}
<ProviderProfileChecklist token={token} provider={provider} onGo={next => go(next)}/>
<View style={[s.card, {padding: 0, overflow: 'hidden', backgroundColor: c.surface, borderColor: c.line}]}><View style={{height: 126, backgroundColor: c.soft}}>{!!provider.provider_identity?.banner_url && <ProfileTouch image={provider.provider_identity.banner_url}><ResilientImage fallbackUri="" uri={provider.provider_identity.banner_url} style={{width: '100%', height: 126}}/></ProfileTouch>}</View><View style={{padding: 16, paddingTop: 0, gap: 8}}><View style={{marginTop: -35, width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: c.surface, backgroundColor: c.soft, overflow: 'hidden'}}>{provider.provider_identity?.avatar_url ? <ProfileTouch image={provider.provider_identity.avatar_url} style={{width: '100%', height: '100%'}}><ResilientImage fallbackUri="" uri={provider.provider_identity.avatar_url} style={{width: '100%', height: '100%'}}/></ProfileTouch> : <Text style={{padding: 20, fontSize: 24}}>{provider.business_name[0]}</Text>}</View><View style={{flexDirection:'row',alignItems:'center',gap:8}}><Text style={[s.title,{flexShrink:1}]}>{provider.business_name}</Text>{provider.provider_identity&&<ProviderBadge identity={provider.provider_identity} size={24}/>}</View><Text>Documents: {provider.verification_status}</Text>{!!provider.verification_notes && <Text>{provider.verification_notes}</Text>}<Text>{paid ? `Your plan ends ${new Date(provider.subscription!.current_period_end!).toLocaleDateString()}` : 'Free: 1 item with 1 photo, after we approve you. Choose a plan to add more.'}</Text>{provider.is_active === false && <Text style={{color: c.danger}}>Your business account has been limited. Contact Support. You can still buy as a customer.</Text>}</View></View>
        <NativeProviderOverviewSummary key={`${provider.id}:${token}`} token={token} products={provider.can_sell_products !== false} services={provider.can_offer_services !== false}/>
        {card('Quick access', <>{row('Events: post a party or show', 'calendar-outline', () => go('events'))}{row('Town Hall', 'people-outline', () => go('messages', 'view=messages&mode=town-hall'))}{row('Invite people and earn XP', 'gift-outline', () => go('referrals'))}</>)}
      </>}
      {view === 'catalog' && card('Your listings', <><Text>Customers can message you about what you sell or do.</Text>{provider.can_sell_products !== false && row('Products', 'cube-outline', () => go('products'))}{provider.can_offer_services !== false && row('Services', 'briefcase-outline', () => go('listings'))}{row('Jobs', 'briefcase-outline', () => go('jobs'))}</>)}
      {view === 'more' && <>
        {card('Business', <>{row('My business details and photos', 'images-outline', () => go('profile'))}{row('My documents', 'document-text-outline', () => go('verification'))}{row('My plan (pay or stop)', 'card-outline', () => go('subscription'))}{row('Adverts and views','megaphone-outline',()=>go('promotions'))}{provider.is_driver && row('Go online as a driver', 'car-outline', () => go('driver'))}</>)}
        {card('Community', <>{row('Events', 'calendar-outline', () => go('events'))}{row('Town Hall', 'people-outline', () => go('messages', 'view=messages&mode=town-hall'))}{row('Invite people and earn XP', 'gift-outline', () => go('referrals'))}</>)}
        {card('Preferences and help', <>{row('Notifications', 'notifications-outline', () => setNotificationsOpen(true))}{onOpenSettings && row('App settings', 'settings-outline', onOpenSettings)}{row('Support', 'help-circle-outline', () => onOpenSupport())}</>)}
        {row('Show me around', 'help-circle-outline', () => {tab('overview'); replayTour('provider');})}{row('Switch to customer', 'swap-horizontal-outline', onClose)}<Text>Shop with this same account. To come back here, open Account.</Text>
      </>}
{provider && view === 'verification' && <View style={{gap:12}}>
 {!provider.is_driver&&!documentDriver&&<View style={[s.card,{backgroundColor:c.surface,borderColor:c.line,gap:6}]}><View style={{flexDirection:'row',alignItems:'center',gap:12}}><Text style={{flex:1,fontWeight:'700'}}>I sell flight tickets (travel agency or airline){!flightsOpen&&!(provider.is_flight_seller||documentFlight)?' · Coming soon':''}</Text><Switch accessibilityLabel="I sell flight tickets" accessibilityHint={!flightsOpen?FLIGHTS_COMING_SOON:undefined} disabled={busy||loading||provider.is_active===false||(!flightsOpen&&!(provider.is_flight_seller||documentFlight))} value={!!provider.is_flight_seller||documentFlight} onValueChange={on=>void run(async()=>{await providerRequest(token,'/providers/me/flight-seller',{method:'POST',body:JSON.stringify({on})});setDocumentFlight(on);setNotice(on?'Upload your CAC certificate, NCAA licence and IATA accreditation below. Customers see your flights once our team approves them.':'Flight selling is off. Customers no longer see your flights.');await load();refreshDocumentReview(n=>n+1);})}/></View><Text style={{fontSize:12,color:c.muted}}>Turn this on to add flight routes and prices. You will need your CAC certificate, NCAA licence and IATA accreditation.</Text></View>}
 {!documentsReady&&<ActivityIndicator accessibilityLabel="Loading your documents" style={{padding:24}}/>}
 {documentsReady&&<ProviderVerificationDocuments legacy={documentLegacy} flight={!!provider.is_flight_seller||documentFlight} driver={!!provider.is_driver||documentDriver} documents={documents} busy={busy||loading||provider.is_active===false} onSelect={setKind} onView={id=>previewDocument(id)}/>}
 {(provider.is_driver||documentDriver)&&<TransportSafetyNotice audience="driver"/>}
 {!!kind&&<View key={kind} onLayout={()=>{if(revealedKind.current===kind)return;revealedKind.current=kind;verificationScroll.current?.scrollToEnd({animated:true});}} style={[s.card,{backgroundColor:c.surface,borderColor:c.accent,gap:10}]}>
  <Text style={{fontSize:17,fontWeight:'700'}}>Upload {verificationKinds.find(([value])=>value===kind)?.[1]||'ID'}</Text>
  {expiryShown(kind) && <ExpiryDateChooser key={kind} value={expiresOn} onChange={setExpiresOn} disabled={busy} required={flightExpiryKinds.includes(kind)||!documentLegacy&&driverExpiryKinds.includes(kind)}/>}
  {picked ? <>
   <View style={{flexDirection:'row',alignItems:'center',gap:8,padding:10,borderRadius:10,backgroundColor:c.soft}}><Ionicons name="checkmark-circle" size={22} color={c.accent}/><Text numberOfLines={1} style={{flex:1}}>File ready: {picked.name}</Text><Pressable accessibilityRole="button" disabled={busy} onPress={()=>setPicked(null)} style={{padding:6,minHeight:44,justifyContent:'center'}}><Text style={{color:c.accent,fontWeight:'700'}}>Change</Text></Pressable></View>
   {verificationExpiryError(kind,expiresOn.trim(),Date.now(),documentLegacy) ? <Text style={{color:c.danger}}>Now tap the expiry date above, then send.</Text> : null}
   <Pressable accessibilityRole="button" accessibilityLabel="Send document" disabled={busy||provider.is_active===false} onPress={sendPicked} style={{backgroundColor:c.accent,borderRadius:12,padding:15,alignItems:'center',opacity:busy||verificationExpiryError(kind,expiresOn.trim(),Date.now(),documentLegacy)?.6:1}}><Text style={{color:c.dark?'#08261D':'#FFFFFF',fontWeight:'700'}}>{busy?'Sending…':'Send document'}</Text></Pressable>
  </> : <>
   {button('Take a photo',()=>uploadDocument('camera'),provider.is_active===false||loading)}
   {cameraOnlyKinds.includes(kind)?<Text style={{color:c.muted}}>{CAMERA_ONLY_NOTE}</Text>:<>
   {button('Choose from Gallery / Photos',()=>uploadDocument('library'),provider.is_active===false||loading)}
   {button('Choose a file (PDF or photo)',()=>uploadDocument('file'),provider.is_active===false||loading)}</>}
  </>}
  {!!error && <Text accessibilityRole="alert" style={{color:c.danger}}>{error}</Text>}
  <Text style={{fontSize:12,color:c.muted}}>Drivers and riders must send photos. Other people can send a photo or a PDF. The file must be 10 MB or less. If you do not see your file, go back and choose the other one (Gallery or Files).</Text>
  {button('Cancel',()=>setKind(''))}
 </View>}
</View>}
      {view === 'subscription' && card('My plan (pay or stop)', <NativeProviderSubscription key={`${provider.id}:${token}`} token={token} provider={provider} onChanged={load}/>)}
      {view === 'promotions' && <NativeProviderPromotions key={`${provider.id}:${token}`} token={token}/>}
      {view === 'profile' && card('Business profile', <NativeProviderProfile key={provider.id} token={token} provider={provider} onSaved={load}/>)}
      {view === 'driver' && card('Go online as a driver', <NativeProviderDriver key={`${provider.id}:${token}`} token={token} providerID={provider.id} onManage={go}/>)}
      {view === 'legacy' && card('This link does not work', <><Text>We could not find this page.</Text>{button('Go to home', () => tab('overview'))}</>)}
    </ScrollView></View>}
  </>;
  return <ProviderPanelBackContext.Provider value={registerPanelBack}><Modal animationType="slide" onRequestClose={() => {if(notificationsOpen){setNotificationsOpen(false);return;}const handlers = [...panelBackHandlers.current.values()]; if (handlers.length) {handlers[handlers.length - 1](); return;} if (history.length || !roots.includes(view)) back(); else tab('more');}}><KeyboardFrame bottomInset={insets.bottom} style={{flex: 1, backgroundColor: c.background, paddingTop: insets.top}}>
    <View style={[s.header, {backgroundColor: c.surface, borderColor: c.line}]}><Image source={LOGO} resizeMode="contain" style={{width: 32, height: 32}}/><Text style={{fontSize: 10, color: c.muted}}>PROVIDER</Text><Text numberOfLines={1} style={[s.title, {flex: 1, fontSize: 16}]}>{labels[view] || 'My business'}</Text>{onAsk&&<AskButton onPress={()=>onAsk(provider?.is_driver?'driver':'provider')}/>}<NotificationBell count={notificationUnreadCount} label="Provider notifications" expanded={notificationsOpen} onPress={()=>setNotificationsOpen(value=>!value)}/></View>
    {!roots.includes(view) && !['jobs', 'products', 'listings', 'merchant-orders', 'notifications', 'referrals', 'messages'].includes(view) && <View style={{paddingHorizontal: 16}}>{view==='verification'?<Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} style={{flexDirection:'row',alignItems:'center',gap:10,minHeight:48}}><Ionicons name="arrow-back" size={24} color={c.accent}/><Text style={{fontSize:18,fontWeight:'700'}}>My documents</Text></Pressable>:button('Back', back)}</View>}
    {!!error && <View style={{padding: 12, gap: 8}}><Text accessibilityRole="alert" style={{color: c.danger}}>{error}</Text>{button('Refresh', () => void load())}</View>}
    {!!notice && <Text style={{padding: 12, color: c.accent}}>{notice}</Text>}{busy && <ActivityIndicator/>}
    {provider?.is_driver&&view==='driver'&&<DriverPresenceNotice token={token} alwaysVisible onManage={()=>go('driver')}/>}
    <View style={{flex: 1}}>{!ready ? <AtlPageLoader/> : !provider ? <ScrollView contentContainerStyle={{padding: 16}}><NativeProviderOnboarding token={token} onSaved={async isDriver => {setKind(''); setView('verification'); await load();}} onRefresh={() => void load()}/>{row('Switch to customer', 'swap-horizontal-outline', onClose)}</ScrollView> : tools}</View>
    {provider&&roots.includes(view)&&!notificationsOpen&&<TownHallBubble token={token} bottomInset={insets.top+insets.bottom} onOpen={()=>go('messages','view=messages&mode=town-hall')}/>}
    {notificationsOpen&&<NativeProviderNotifications key={token} embedded popover top={56} token={token} hasProvider={!!provider} onReadAll={onNotificationReadAll} onClose={()=>setNotificationsOpen(false)} onOpen={notification=>{setNotificationsOpen(false);onOpenNotification?.(notification);}}/>}
    {!typing&&<View accessibilityLabel="Provider navigation" style={[s.tabs, {backgroundColor: c.surface, borderColor: c.line}]}>{([['overview', 'Overview', 'home-outline'], ['catalog', 'Listings', 'list-outline'], ['messages', 'Chats', 'chatbubbles-outline'], ['more', 'More', 'ellipsis-horizontal']] as const).map(([id, label, icon]) => <Pressable key={id} ref={tourTarget('provider','tab-'+id)} collapsable={false} accessibilityRole="tab" accessibilityState={{selected: selected === id, disabled: busy}} disabled={busy} onPress={() => tab(id)} style={({pressed}) => ({flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 60, gap: 4, backgroundColor: pressed ? c.soft : c.surface})}><Ionicons name={icon} size={22} color={selected === id ? c.accent : c.muted}/><Text style={{fontSize: 11, color: selected === id ? c.accent : c.muted}}>{label}</Text></Pressable>)}</View>}
    <ProductTour kind="provider" token={token} ready={ready&&!!provider&&view==='overview'&&!notificationsOpen&&!error}/>
  </KeyboardFrame></Modal></ProviderPanelBackContext.Provider>;
}
const s = StyleSheet.create({header: {flexDirection: 'row', alignItems: 'center', padding: 8, gap: 8, borderBottomWidth: 1}, tabs: {flexDirection: 'row', borderTopWidth: 1}, menuRow: {flexDirection: 'row', alignItems: 'center', padding: 12, gap: 12, borderWidth: 1, borderRadius: 14, minHeight: 56}, menuIcon: {width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center'}, card: {borderWidth: 1, padding: 16, borderRadius: 18, gap: 12}, title: {fontSize: 18, fontWeight: '700'}, button: {minHeight: 46, borderRadius: 12, borderWidth: 1, padding: 12, justifyContent: 'center'}});
