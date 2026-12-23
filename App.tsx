import { loadFeatures } from './components/features';
import { paced } from './components/serverPace';
import {advertLinkTarget,type AdvertTarget,eventLinkTarget} from './components/shareLinks';
import {ProviderBadge} from './components/ProviderIdentity';
import {providerRequest} from './components/nativeProviderApi';
import type {ProviderAccount} from './components/nativeProviderPolicy';
import {NotificationBell,NotificationPopover} from './components/NotificationPopover';
import {jobLinkID} from './components/jobsApi';
import {googleSessionRequest} from './components/googleSessionRequest';
import {chooseLibraryMedia} from './components/mediaLibraryPicker';
import {KeyboardScrollView as ScrollView} from './components/KeyboardScroll';
import {DriverPresenceNotice,useDriverPresenceLifecycle} from './components/DriverPresenceNotice';
import {DiscoverySections as DiscoverySectionsView} from './components/DiscoverySections';
import {CustomerEntryAds,CustomerEntryCover} from './components/CustomerEntryAds';
// Coming back to the app after this long shows customers the adverts feed again.
const ENTRY_FEED_AFTER_AWAY_MS = 30 * 60 * 1000;
import {subscribeRealtime} from './components/realtimeClient';
import {SponsoredViewerHost,closeSponsoredViewer} from './components/sponsoredViewerHost';
import {prepareListingPhoto} from './components/prepareListingPhoto';
import {noteAppDay} from './components/reviewPrompt';
import {AccountDeletionRequest} from './components/AccountDeletionRequest';
import {openDiscovery,DiscoveryCard} from './components/discoveryClient';
import {AskATL,AskButton} from './components/AskATL';
import {EventsViewer} from './components/EventsViewer';
import {phoneId} from './components/phoneId';
import {onNotificationTap, startNotificationTaps} from './components/notificationTaps';
import {askDestination,type AskRole} from './components/askClient';
import {SponsoredStrip,adProduct,mixAds,setAdDetails,setAdMarket,usePromotedCards,type GridItem} from './components/SponsoredStrip';
import {NativeReferrals} from './components/NativeReferrals';
import {SavedAdverts} from './components/SavedAdverts';
import {validateSignupReferral} from './components/referralApi';
import {ProviderEntryGate, WorkspaceIntent} from './components/ProviderEntryGate';
import {rememberSignupWorkspace, signupWorkspaceFor} from './components/workspaceIntent';
import {NativeNotificationDiagnostics} from './components/NativeNotificationDiagnostics';
import {AccountIcon,AccountSectionHeading,XPRewardSummary,accountDesign,useAccountDesign} from './components/AccountDesign';
import {acknowledgeNotificationDelivery} from './components/messageReceipts';
import {ReadReceiptSetting} from './components/ReadReceiptSetting';
import {createSessionStartup} from './components/sessionStartup';
import {createAuthAttempts, createSessionPersistence, type AuthAttempt} from './components/authAttempts';
import {LoginCancelled, LoginTemporarilyBusy, loginWithOverloadRetry} from './components/loginOverload';
import {privateChatStore} from './components/privateChatStore';
import {supportChatHistory,providerChatHistory} from "./components/chatHistoryCache";
import {notificationDestination} from "./components/notificationDestination";
import { KeyboardFrame } from "./components/KeyboardFrame";
import { XPWithdrawalPanel } from "./components/XPWithdrawalPanel";
import { useTheme, useThemedStyles, ThemedText as Text, ThemedTextInput as TextInput, ThemeProvider } from "./components/ThemeProvider";
import { SupportConversation } from "./components/SupportConversation";
import { PaymentHistoryScreen } from "./components/PaymentHistoryScreen";
import { ProviderWorkspace } from "./components/ProviderWorkspace";
import {isProviderSubscriptionReturn} from './components/providerSubscriptionPolicy';
import {providerAppRoute} from './components/providerWorkspacePolicy';
import React, { Component, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StatusBar } from "expo-status-bar";
import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import * as Notifications from "expo-notifications";
import {locationAtLogin} from './components/loginLocation';
import {ProductTour,replayTour,tourTarget} from './components/ProductTour';
import {setFlightHome} from './components/flightCards';
import {OfflineBar} from './components/OfflineBar';
import Constants from "expo-constants";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import {Alert,Animated,AppState,Dimensions,Image,findNodeHandle,Keyboard,Modal,Platform,Pressable,type TextInput as NativeTextInput,Switch,View} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { usePrivy, PrivyProvider, useLoginWithOAuth } from "@privy-io/expo";
import { Product, CartItem, Quote, OrderSummary, Tab, AuthMode, AppStage, SupportTicket, SupportMessage } from "./components/types";
import { API_URL, TOKEN_KEY, EXPIRY_KEY, CART_KEY, PENDING_PAYMENT_KEY, LOGO, FLUTTERWAVE_LOGO, INTERNATIONAL_TRACKING_STAGES, LOCAL_TRACKING_STAGES, BOTTOM_NAV_HEIGHT } from "./components/config";
import { ProfileViewerProvider } from "./components/ProfileViewer";
import { money, fetchWithTimeout, fetchJSONWithTimeout, fetchHistoryJSON, sleep, mapProduct, normalizeMediaUrl, productMatchesSearch } from "./components/utils";
import {readPublicCatalog, writePublicCatalog} from './components/publicCatalogCache';
import {publicImageCachePolicy} from './components/publicImageCache';
import {Image as CachedImage} from 'expo-image';
import { ALERT_CHANNEL_ID, ensureAndroidNotificationChannels } from "./components/notificationChannels";
import { ProductCard as ProductCardView } from "./components/ProductCard";
// Heavy screens kept in memory behind the tabs are redrawn only when their own inputs
// change, not every time anything else in the app changes (a tab switch, a badge, a timer).
const MarketplaceScreen = React.memo(MarketplaceScreenView);
const DiscoverySections = React.memo(DiscoverySectionsView);
// Product cards ignore new copies of the same tap handlers; the handlers read the latest state.
const ProductCard = React.memo(ProductCardView, (a, b) => a.product === b.product && a.cartQuantity === b.cartQuantity && a.hideRating === b.hideRating && a.sponsored === b.sponsored);
import { ResilientImage } from "./components/ResilientImage";
import { NAV_ITEMS } from "./components/NavItems";
import { MarketplaceScreen as MarketplaceScreenView } from "./components/MarketplaceScreen";
import {CommunityScreen,CommunityMode,warmSavedChats} from "./components/CommunityScreen";
import {TownHallBubble} from "./components/TownHallBubble";
import { LaunchScreen, MissingConfigScreen, StartupErrorScreen, AuthScreen, ProductDetailScreen } from "./components/Screens";
import { readNotificationSoundEnabled, writeNearbySnapshot, writeNotificationSoundEnabled } from "./components/nearbyCache";
import { freshCatalogURL, useCatalogFreshness } from "./components/catalogFreshness";
import { RetainedFeedTab } from "./components/RetainedFeedTab";
import { cartOfferFingerprint, latestProductSnapshot, reconcileCart } from "./components/catalogState";
import { cartGroupKey, groupCart, removePurchasedItems } from "./components/cartGroups";

import { s as sharedStyles } from "./components/Styles";
import {AtlLetters,AtlRefreshControl,AtlSpinner} from './components/AtlLoader';

WebBrowser.maybeCompleteAuthSession();
let notificationSoundEnabled = true;
Notifications.setNotificationHandler({
  handleNotification: async notification => ({
    shouldPlaySound: notificationSoundEnabled && notification.request.content.data?.sound_enabled !== false,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true
  })
});
// Listen for taps before anything else loads, so a tap that opens the app is never lost.
startNotificationTaps();
const PRIVY_APP_ID = process.env.EXPO_PUBLIC_PRIVY_APP_ID ?? "";
const PRIVY_CLIENT_ID = process.env.EXPO_PUBLIC_PRIVY_CLIENT_ID ?? "";
const SESSION_TIMEOUT = 8000;
const GOOGLE_INIT_TIMEOUT = 8000;
const PRODUCT_REQUEST_TIMEOUT = 9000;

function deliveryAddressKey(value: any): string {
  return [value?.country_code, value?.state, value?.city, value?.address, value?.postal_code]
    .map(part => String(part || "").trim().toLowerCase()).join("|");
}

function readableFulfillmentStatus(value: string) {
  return String(value || "Pending").replace(/_/g, " ").replace(/\b\w/g, letter => letter.toUpperCase());
}

function fulfillmentRouteLabel(route?: string) {
  if (route === "merchant_local") return "Delivered by the seller";
  if (route === "merchant_cross_border") return "Delivered by the seller from abroad";
  return "International delivery";
}

function trackingProgress(order: OrderSummary) {
  const route = order.fulfillment?.route;
  const status = String(order.fulfillment?.status || "").toLowerCase();
  if (route === "merchant_local") {
    const statusIndex: Record<string, number> = {
      pending: 0, accepted: 1, packed: 2,
      ready_for_pickup: 4, out_for_delivery: 4, delivered: 5
    };
    return { stages: LOCAL_TRACKING_STAGES, currentIndex: statusIndex[status] ?? 0 };
  }
  if (route === "merchant_cross_border") {
    const statusIndex: Record<string, number> = {
      pending: 0, accepted: 1, processing: 1, dispatched_from_origin: 2,
      international_transit: 3, customs_clearance: 3, local_hub: 4,
      ready_for_pickup: 5, out_for_delivery: 5, delivered: 6
    };
    return { stages: INTERNATIONAL_TRACKING_STAGES, currentIndex: statusIndex[status] ?? 0 };
  }
  const currentStage = order.current_tracking_stage === "Arrived at China Hub"
    ? "Arrived at International Hub"
    : order.current_tracking_stage;
  return {
    stages: INTERNATIONAL_TRACKING_STAGES,
    currentIndex: Math.max(0, (INTERNATIONAL_TRACKING_STAGES as readonly string[]).indexOf(currentStage))
  };
}

export default function App() {
  return <ThemeProvider><AppContent /></ThemeProvider>;
}

function AppContent() {
  if (!PRIVY_APP_ID || !PRIVY_CLIENT_ID) return <SafeAreaProvider><MissingConfigScreen /></SafeAreaProvider>;
  return (
    <SafeAreaProvider>
      <AppErrorBoundary>
        <PrivyProvider appId={PRIVY_APP_ID} clientId={PRIVY_CLIENT_ID}><AcrossApp /></PrivyProvider>
      </AppErrorBoundary>
    </SafeAreaProvider>
  );
}

class AppErrorBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null };
  static getDerivedStateFromError(err: unknown) { return { error: err instanceof Error ? err.message : "Startup error" }; }
  render() { return this.state.error ? <StartupErrorScreen message={this.state.error} /> : this.props.children; }
}

function AcrossApp() {
  const theme = useTheme();
  const s = useThemedStyles(sharedStyles);
  const accountColors=useAccountDesign();
  const accountCard=[accountDesign.card,{backgroundColor:accountColors.surface,borderColor:accountColors.line}];
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === "android" ? 16 : 8);
  const winWidth = Dimensions.get("window").width;
  const homeColumns = winWidth < 330 ? 2 : 3;
  const { user: privyUser, isReady: privyReady, getAccessToken, logout: privyLogout } = usePrivy();
  const { login: loginWithOAuth } = useLoginWithOAuth();
  const [stage, setStage] = useState<AppStage>("booting");
  const [authMode, setAuthMode] = useState<AuthMode>("welcome");
  const [referralCode,setReferralCode] = useState("");
  const [showReferrals,setShowReferrals] = useState(false);
  const [showSaved,setShowSaved] = useState(false);
  const [workspaceIntent, setWorkspaceIntent] = useState<WorkspaceIntent>("auto");
  const [showCustomerEntryAds, setShowCustomerEntryAds] = useState(false);
  const googleWorkspaceIntent = useRef<WorkspaceIntent>('auto');
  const googleVerificationInFlight = useRef<AuthAttempt | null>(null);
  const [workspaceEntryToken, setWorkspaceEntryToken] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  useDriverPresenceLifecycle(token);
  // Unlock saved chats shortly after the app opens, so Chat opens at once.
  useEffect(()=>{if(!token)return;const timer=setTimeout(()=>{void warmSavedChats(token);},1500);return()=>clearTimeout(timer);},[token]);
  const [products, setProducts] = useState<Product[]>([]);
  const [productFeed, setProductFeed] = useState<{key: string; status: "loading" | "ready" | "error"}>({key: "", status: "loading"});
  const [savedCatalogKey, setSavedCatalogKey] = useState('');
  const freshCatalogKeys = useRef(new Set<string>());
  const [stockView, setStockView] = useState<"all" | "local" | "international">("all");
  const [internationalProducts, setInternationalProducts] = useState<Product[]>([]);
  const [internationalLoading, setInternationalLoading] = useState(false);
  const [internationalFeed, setInternationalFeed] = useState<{key:string;status:"loading"|"ready"|"error"}>({key:"",status:"loading"});
  const [internationalRefreshVersion, setInternationalRefreshVersion] = useState(0);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCartGroup, setSelectedCartGroup] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("home");
  const [serviceInitialMode, setServiceInitialMode] = useState<"explore" | "requests" | "messages">("explore");
  const [serviceConversationId,setServiceConversationId]=useState("");
  const [communityMode,setCommunityMode]=useState<CommunityMode>("chats");
  const [communityConversationId,setCommunityConversationId]=useState("");
  const [communityHallRoomId,setCommunityHallRoomId]=useState("");
  useEffect(()=>{setCommunityMode('chats');setCommunityConversationId('');setCommunityHallRoomId('');},[token]);
  const [notificationNavigationKey,setNotificationNavigationKey]=useState(0);
  const notificationNavigationRequest=useRef(0);
  // True once a notification was opened in this sign-in. The sign-in is refreshed soon after
  // a cold start (new token), which used to restart the "open My business?" check and cover
  // the chat a notification had just opened with the business Overview.
  const openedFromNotification=useRef(false);
  const workspaceEntryNavigation = useRef({token, request: notificationNavigationRequest.current});
  if (workspaceEntryNavigation.current.token !== token) workspaceEntryNavigation.current = {token, request: notificationNavigationRequest.current};
  const rewardsOffset=useRef(0);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);
  const authAttempts = useRef(createAuthAttempts());
  const sessionPersistence = useRef<ReturnType<typeof createSessionPersistence> | null>(null);
  const googleAttempt = useRef<ReturnType<typeof authAttempts.current.begin>>(null);
  const passwordAttempt = useRef(false);
  const [loginNotice, setLoginNotice] = useState('');
  function cancelPasswordLogin() {
    if (!passwordAttempt.current) return;
    authAttempts.current.cancel(); passwordAttempt.current = false;
    setBusy(false); setLoginNotice('');
  }
  useEffect(() => {
    const attempts = authAttempts.current;
    const listener = AppState.addEventListener('change', state => { if (state === 'background') cancelPasswordLogin(); });
    return () => { listener.remove(); attempts.cancel(); };
  }, []);
  const [oauthBusy, setOauthBusy] = useState(false);
	const [googleSessionClearing, setGoogleSessionClearing] = useState(false);
  const [googleInitTimedOut, setGoogleInitTimedOut] = useState(false);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [paymentState, setPaymentState] = useState<"idle" | "waiting" | "settled" | "failed">("idle");
  const [paymentMessage, setPaymentMessage] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
 const [discoveryServiceID,setDiscoveryServiceID]=useState('');
 const openDiscoveryService=(id:string)=>{setSelectedProduct(null);setDiscoveryServiceID(id);setServiceInitialMode('explore');setActiveTab('services');setNotificationNavigationKey(n=>n+1);};
 const openProfilePost=(kind:'product'|'service',id:string):Promise<void>=>{if(kind==='service'){setProviderWorkspaceVisible(false);openDiscoveryService(id);return Promise.resolve();}const query=new URLSearchParams({country_code:catalogCountry,state:catalogState||'',city:catalogCity||''});return fetchJSONWithTimeout(`${API_URL}/api/v1/products/${encodeURIComponent(id)}?${query}`,{cache:'no-store'},10000).then(({response,body})=>{if(!response.ok)throw Error('This product is no longer available.');setProviderWorkspaceVisible(false);setSelectedProduct(mapProduct(body.product||body));}).catch(error=>Alert.alert('Not available now',error instanceof Error&&!/fetch|network|abort/i.test(error.message)?error.message:'No connection. Check your internet and try again.'));};
 const addToCartLatest=useRef<(p:Product)=>void>(()=>{});
 addToCartLatest.current=addToCart;
 // One stable row renderer for the home list: it changes only when the cart does.
 const renderHomeProduct=useCallback(({item}:{item:GridItem})=>item.ad?<ProductCard product={item} cartQuantity={0} hideRating sponsored onPress={()=>openDiscoveryCard(item.ad!)}/>:<ProductCard product={item} cartQuantity={getCartQuantity(item.sku)} onPress={()=>setSelectedProduct(item)} onAdd={()=>addToCartLatest.current(item)}/>,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [cart]);
 // Opens the page an Ask ATL answer points to.
 const askGoLatest=useRef<(target:string)=>void>(()=>{});
 askGoLatest.current=(target:string)=>{
  const place=askDestination(target);if(!place||!token)return;
  closeSponsoredViewer();setSelectedProduct(null);setShowNotifications(false);setShowSettings(false);
  if(place.kind==='business'){setProviderWorkspaceRoute(`view=${place.view}&ask=${Date.now()}`);setProviderWorkspaceVisible(true);return;}
  setProviderWorkspaceVisible(false);setShowPaymentHistory(false);setActiveTab(place.tab);
  if(place.panel)setServicePanel({panel:place.panel,n:Date.now()});
  if(place.chats){setCommunityMode(place.chats);setCommunityConversationId('');setCommunityHallRoomId('');setNotificationNavigationKey(value=>value+1);}
  if(place.extra==='saved')setShowSaved(true);
  if(place.extra==='invite')setShowReferrals(true);
  if(place.extra==='settings')setShowSettings(true);
  if(place.extra==='tour')replayTour('customer');
 };
 const openDiscoveryCardLatest=useRef<(card:DiscoveryCard)=>void>(()=>{});
 const openDiscoveryCard=useCallback((card:DiscoveryCard)=>openDiscoveryCardLatest.current(card),[]);
 openDiscoveryCardLatest.current=(card:DiscoveryCard)=>{void openDiscovery(card,{country:catalogCountry,state:catalogState,city:catalogCity},setSelectedProduct,openDiscoveryService).catch(error=>Alert.alert('Not available now',error.message));};
  const scrollY = useRef(new Animated.Value(0)).current;
  const trackScrollRef = useRef<ScrollView | null>(null);
  const [expandedOrderSummaries, setExpandedOrderSummaries] = useState<Record<string, boolean>>({});
  const accountScrollRef = useRef<ScrollView | null>(null);
  const supportScrollRef = useRef<ScrollView | null>(null);
  const supportSubjectRef = useRef<NativeTextInput | null>(null);
  const supportMessageRef = useRef<NativeTextInput | null>(null);
  const orderOffsetsRef = useRef<Record<string, number>>({});
  const bootTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const paymentPollGeneration = useRef(0);
  const paymentConfirmationIssue = useRef("");
  const [showPaymentHistory,setShowPaymentHistory]=useState(false);
  const [showSettings,setShowSettings]=useState(false);
  // Ask ATL: who is asking (customer, business or driver) and which page they were on.
  const [ask,setAsk]=useState<{role:AskRole;screen:string}|null>(null);
  const [servicePanel,setServicePanel]=useState<{panel:'drivers'|'jobs';n:number}|undefined>(undefined);
  const [providerToolReturn, setProviderToolReturn] = useState<{token: string; route: string} | null>(null);
  function returnToProvider() {
    setShowSettings(false);
    if (providerToolReturn && providerToolReturn.token === token && sessionTokenRef.current === token) {setProviderWorkspaceRoute(providerToolReturn.route); setProviderWorkspaceVisible(true);}
    setProviderToolReturn(null);
  }
  useEffect(() => {setProviderToolReturn(null);}, [token]);
  const chatCacheOwner=useRef(token);useEffect(()=>{const previous=chatCacheOwner.current;if(previous&&previous!==token){void privateChatStore.clear(previous);setShowSettings(false);}chatCacheOwner.current=token;},[token]);
  const manageOwnListingLatest=useRef<(kind:'product'|'service',id:string)=>void>(()=>{});
  const manageOwnListing=useCallback((kind:'product'|'service',id:string)=>manageOwnListingLatest.current(kind,id),[]);
  const clearJobsLink=useCallback(()=>setJobsLink(''),[]);
  manageOwnListingLatest.current=(kind:'product'|'service',id:string)=>{setSelectedProduct(null);setProviderWorkspaceRoute(`view=${kind==='product'?'products':'listings'}&listing=${encodeURIComponent(id)}`);setProviderWorkspaceVisible(true);};
  const [providerWorkspaceVisible,setProviderWorkspaceVisible]=useState(false),[providerWorkspaceRoute,setProviderWorkspaceRoute]=useState('');
  // Owner, 23 Dec: after the phone slept, "My business / Start selling" did nothing however often it
  // was tapped. Android can fail to show a pop-up window after a long sleep while the app still
  // thinks it is open, so tapping "open" again changed nothing. Each tap now builds a fresh one.
  const [providerWorkspaceOpens,setProviderWorkspaceOpens]=useState(0);
  const [jobsLink,setJobsLink]=useState('');
  const [pendingProviderRoute,setPendingProviderRoute]=useState<string|null>(null);
  // A shared advert link (atlxpres.com/a/...) opens that product or service.
  const [pendingAdvert,setPendingAdvert]=useState<AdvertTarget|null>(null);
  // Events open full screen over everything: from Home, a shared link (/a/e/<id>) or a reminder.
  const [eventsView,setEventsView]=useState<{open:boolean;id?:string}>({open:false});
  const [pendingEvent,setPendingEvent]=useState('');
  // Covers the app from the moment a shared advert link arrives until the advert is on screen,
  // so the tab the person was last on (often Account) never flashes first.
  const [advertOpening,setAdvertOpening]=useState(false);
  const openProfilePostLatest=useRef(openProfilePost);openProfilePostLatest.current=openProfilePost;
  const pendingAdvertRef=useRef(pendingAdvert);pendingAdvertRef.current=pendingAdvert;
  // Wait until the person is signed in and the start-up check has finished; otherwise the business
  // workspace or the opening adverts screen covers the advert the link asked for.
  const advertLinkReady=stage==='app'&&!!token&&workspaceEntryToken===token;
  useEffect(()=>{if(!pendingEvent||!advertLinkReady)return;setPendingEvent('');setEventsView({open:true,id:pendingEvent});},[pendingEvent,advertLinkReady]);
  useEffect(()=>{if(!pendingAdvert||!advertLinkReady)return;setPendingAdvert(null);setAdvertOpening(true);if(pendingAdvert.kind==='product')setActiveTab('home');void openProfilePostLatest.current(pendingAdvert.kind,pendingAdvert.id).finally(()=>setAdvertOpening(false));},[pendingAdvert,advertLinkReady]);
  useEffect(()=>{
    let mounted=true;
    const receive=(url:string|null)=>{if(!mounted||!url)return;const eventId=eventLinkTarget(url);if(eventId){closeSponsoredViewer();setPendingEvent(eventId);return;}const advert=advertLinkTarget(url);if(advert){closeSponsoredViewer();setAdvertOpening(true);setPendingAdvert(advert);return;}const job=jobLinkID(url);if(job){setJobsLink(job);setSelectedProduct(null);setProviderWorkspaceVisible(false);setActiveTab('services');setNotificationNavigationKey(n=>n+1);return;}const route=isProviderSubscriptionReturn(url)?'view=subscription':providerAppRoute(url);if(route!==null)setPendingProviderRoute(route);};
    void Linking.getInitialURL().then(receive).catch(()=>{});
    const listener=Linking.addEventListener('url',event=>receive(event.url));
    return ()=>{mounted=false;listener.remove();};
  },[]);
  useEffect(()=>{
    if(token&&pendingProviderRoute!==null){closeSponsoredViewer();setProviderWorkspaceRoute(pendingProviderRoute);setProviderWorkspaceVisible(true);setPendingProviderRoute(null);}
  },[token,pendingProviderRoute]);
  const cartHydrated = useRef(false);
  const cartStorageWrites = useRef(Promise.resolve());
  const restoredPendingPayment = useRef(false);
  const activityTokenRef = useRef("");
  const pushTokenRef = useRef("");
  const pushSetupFlight = useRef<Promise<boolean> | null>(null);
  const pushSetupLastSuccess = useRef<{key:string;at:number} | null>(null);
  const soundPreferenceVersion = useRef(0);
  const logoutInProgress = useRef(false);
  const buyerCoordinatesRef = useRef<{ latitude: number; longitude: number } | null>(null);
  // A tapped notification waits here until the session is ready. Opening the app from
  // fully closed refreshes the sign-in a moment after start; a tap handled with the old
  // sign-in used to be dropped, so the app opened on its home page instead of the chat.
  const pendingNotification = useRef<any>(null);
  const openNotificationLatest = useRef<(notification: any) => Promise<void>>(async () => {});
  const locationBootstrapTokenRef = useRef("");
  const freshLoginTokenRef = useRef("");
  const [cartStorageReady, setCartStorageReady] = useState(false);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [xpBalance, setXpBalance] = useState(0);
  const [xpReserved, setXpReserved] = useState(0);
  const [xpEnabled, setXpEnabled] = useState(false);
  const [useXP, setUseXP] = useState(false);
  const [withdrawalEnabled,setWithdrawalEnabled]=useState(false);
  const [supportError, setSupportError] = useState("");
  const [supportLoading, setSupportLoading] = useState(false);
  // False until the ticket list has been read once (saved copy or server). Until then the
  // Support page shows the loader, never "No messages yet" that flips to a list (build 115 video).
  const [supportTicketsKnown, setSupportTicketsKnown] = useState(false);
  const supportTicketRequest = useRef(0);
  const supportMessageRequest = useRef(0);
  const supportReads = useRef(new Map<string, number>());
  const xpRequest = useRef(0);
  const ordersRequest = useRef(0);
  const profileRequest = useRef(0);
  const notificationRequest = useRef(0);
  const sessionTokenRef = useRef(token);
  // Customers see the adverts feed first whenever they come back after a while, like
  // TikTok, not only when the app starts. A notification or shared link they tapped to
  // come back wins. Businesses are not interrupted (they get it when leaving My business).
  const customerOnlyRef = useRef(false), leftAppAt = useRef(0);
  const entryFeedState = useRef({stage, providerWorkspaceVisible, gated:false});
  entryFeedState.current = {stage, providerWorkspaceVisible, gated:!!token && workspaceEntryToken === token};
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'background') {leftAppAt.current = Date.now(); return;}
      if (state !== 'active' || !leftAppAt.current) return;
      const away = Date.now() - leftAppAt.current; leftAppAt.current = 0;
      if (away < ENTRY_FEED_AFTER_AWAY_MS) return;
      const request = notificationNavigationRequest.current, actor = sessionTokenRef.current;
      setTimeout(() => {
        const now = entryFeedState.current;
        if (!actor || actor !== sessionTokenRef.current || request !== notificationNavigationRequest.current || pendingAdvertRef.current) return;
        if (!customerOnlyRef.current || now.stage !== 'app' || now.providerWorkspaceVisible || !now.gated) return;
        setShowCustomerEntryAds(true);
      }, 600);
    });
    return () => subscription.remove();
  }, []);
  sessionTokenRef.current = token;
  const sessionStartup=useRef<ReturnType<typeof createSessionStartup>|null>(null);
  if(!sessionStartup.current)sessionStartup.current=createSessionStartup({
    read:()=>sessionPersistence.current!.read(()=>Promise.all([SecureStore.getItemAsync(TOKEN_KEY),SecureStore.getItemAsync(EXPIRY_KEY)])),
    currentToken:()=>sessionTokenRef.current,
    open:storedToken=>{if(bootTimer.current)clearTimeout(bootTimer.current);sessionTokenRef.current=storedToken;setToken(storedToken);setStage('app');},
    missing:async()=>{if(bootTimer.current)clearTimeout(bootTimer.current);setStage('auth');await clearSession();},
    rejected:async expected=>{if(sessionTokenRef.current!==expected)return;setStage('auth');await clearSession();},
    validate:(storedToken,signal)=>fetch(API_URL+'/api/v1/auth/session',{headers:{Authorization:'Bearer '+storedToken},signal,cache:'no-store'})
  });
  const [xpClaimed, setXpClaimed] = useState(false);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const supportTicketsRef = useRef(supportTickets); supportTicketsRef.current = supportTickets;
  const [ticketListCursor, setTicketListCursor] = useState("");
  const [showSupportForm, setShowSupportForm] = useState(false);
  const [supportSubject, setSupportSubject] = useState("");
  const [supportMessage, setSupportMessage] = useState("");
  const [supportCursor, setSupportCursor] = useState("");
  const [messageLoading, setMessageLoading] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const visibleSupport = useRef({tab: activeTab, ticket: selectedTicket?.id}); visibleSupport.current = {tab:activeTab,ticket:selectedTicket?.id};
  const [ticketMessages, setTicketMessages] = useState<SupportMessage[]>([]);
  const ticketMessagesRef = useRef(ticketMessages); ticketMessagesRef.current = ticketMessages;
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [notificationStatus, setNotificationStatus] = useState("");
  const notificationTestFlight = useRef(false);
  const [notificationTestBusy, setNotificationTestBusy] = useState(false);
  const [notificationTestId, setNotificationTestId] = useState('');
  const [notificationTestReceivedId, setNotificationTestReceivedId] = useState('');
  useEffect(() => {setNotificationTestId(''); setNotificationTestReceivedId('');}, [token]);
  useEffect(() => {setNotificationTestBusy(false);}, [token]);
  const [deliveryConfirmOrder, setDeliveryConfirmOrder] = useState<OrderSummary | null>(null);
  const [focusedOrderId, setFocusedOrderId] = useState("");
  const [profile, setProfile] = useState<any>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const editingProfileRef = useRef(editingProfile); editingProfileRef.current = editingProfile;
  const [profileName, setProfileName] = useState("");
  const [accountProvider,setAccountProvider]=useState<{token:string;provider:ProviderAccount}|null>(null);
  useEffect(()=>{let current=true; setAccountProvider(null); if(token && activeTab==='account' && !providerWorkspaceVisible) void providerRequest(token,'/providers/me').then(provider=>{if(current)setAccountProvider({token,provider});}).catch(()=>{}); return()=>{current=false;};},[token,activeTab,providerWorkspaceVisible]);
  const [profilePhone, setProfilePhone] = useState("");
  const [profileRegion, setProfileRegion] = useState("");
  const [profileAddress, setProfileAddress] = useState("");
  const [profileCity, setProfileCity] = useState("");
  const [profileState, setProfileState] = useState("");
  const [profilePostalCode, setProfilePostalCode] = useState("");
  const [profileDob, setProfileDob] = useState("");
  const [profileAvatar, setProfileAvatar] = useState("");
  const [detectedCountryCode, setDetectedCountryCode] = useState("");
  const [detectedCountryName, setDetectedCountryName] = useState("");
  const [detectedRegionName, setDetectedRegionName] = useState("");
  const [detectedCityName, setDetectedCityName] = useState("");
  const [detectedPostalCode, setDetectedPostalCode] = useState("");
  const [buyerMarkets, setBuyerMarkets] = useState<{ country_code: string; currency_code: string }[]>([{ country_code: "NG", currency_code: "NGN" }]);
  const [selectedMarketCountry, setSelectedMarketCountry] = useState("");
  const [profileCountryCode, setProfileCountryCode] = useState("");
  const catalogCountry = String(profile?.country_code || selectedMarketCountry || (buyerMarkets.some(m => m.country_code === detectedCountryCode) ? detectedCountryCode : "NG")).toUpperCase();
  const catalogState = String(profile?.state || detectedRegionName || "").trim();
  const catalogCity = String(profile?.city || detectedCityName || "").trim();
	const previousCatalogCountry = useRef(catalogCountry);
  const productLoadInFlight = useRef<Promise<void> | null>(null);
  const productsLoadedAt = useRef({key: '', at: 0});
  const productLoadContext = useRef({ key: "", fresh: false });
  const productSnapshots = useRef(new Map<string, Product>());
  const productReloadQueued = useRef<{ key: string; promise: Promise<void> } | null>(null);
  const cartRef = useRef(cart);
  cartRef.current = cart;
  const quoteRef = useRef(quote); quoteRef.current = quote;
  const completedPayments = useRef(new Set<string>());
  const checkoutInFlight = useRef(false);
  const paymentProtectedRef = useRef(false);
  paymentProtectedRef.current = paymentBusy || paymentState === "waiting";
  const selectedProductRef = useRef(selectedProduct);
  selectedProductRef.current = selectedProduct;
  const catalogRequestKeyRef = useRef("");
  const [serviceChatVisible,setServiceChatVisible]=useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  const categories = useMemo(() => {
    // One chip per category, ignoring capital letters ("Phones" and "phones" are the same).
    const names = new Map<string, string>([["all", "All"]]);
    (stockView === "international" ? internationalProducts : products).forEach(p => { const name = p.category_path?.[0]?.trim(); if (name && !names.has(name.toLowerCase())) names.set(name.toLowerCase(), name); });
    return Array.from(names.values());
  }, [products, internationalProducts, stockView]);

  function revealInput(scrollRef: { current: ScrollView | null }, inputRef: { current: NativeTextInput | null }, extraOffset = 96) {
    setTimeout(() => {
      const node = findNodeHandle(inputRef.current);
      if (node) scrollRef.current?.scrollResponderScrollNativeHandleToKeyboard(node, extraOffset, true);
    }, Platform.OS === "android" ? 320 : 180);
  }

  function revealFocusedInput(scrollRef: { current: ScrollView | null }, target: number, extraOffset = 96) {
    setTimeout(() => scrollRef.current?.scrollResponderScrollNativeHandleToKeyboard(target, extraOffset, true), Platform.OS === "android" ? 320 : 180);
  }

  const visibleProducts = useMemo(() => {
    let filtered = (stockView === "international" ? internationalProducts : products);
    if (stockView === "local") filtered = filtered.filter(product => product.inventory_country_code === catalogCountry);
    if (selectedCategory !== "All") {
      filtered = filtered.filter(p => p.category_path?.some(c => c.toLowerCase() === selectedCategory.toLowerCase()));
    }
    if (searchQuery.trim()) {
      filtered = filtered.filter(p => productMatchesSearch(p, searchQuery));
    }
    return filtered;
  }, [products, internationalProducts, stockView, catalogCountry, selectedCategory, searchQuery]);
  // Sponsored products sit among the others (one after every three rows), and a slim
  // sponsored line stays at the top once the big carousel has scrolled away.
  const homeAds = usePromotedCards(token, 'product', searchQuery || (selectedCategory === 'All' ? '' : selectedCategory), activeTab === 'home');
  const homeItems = useMemo<GridItem[]>(() => mixAds<GridItem>(visibleProducts, homeAds.filter(card => card.kind === 'product'), homeColumns * 3, adProduct), [visibleProducts, homeAds, homeColumns]);
  const [homeStrip, setHomeStrip] = useState(false);
  const homeStripRef = useRef(false);
  const [homeCompact, setHomeCompact] = useState(false);
  const homeCompactRef = useRef(false);
  useEffect(() => {setAdMarket({country: catalogCountry, state: catalogState, city: catalogCity});}, [catalogCountry, catalogState, catalogCity]);
  useEffect(() => {setAdDetails(card => {setProviderWorkspaceVisible(false); openDiscoveryCard(card);});}, [openDiscoveryCard]);

  const cartGroups = useMemo(() => groupCart(cart), [cart]);
  const activeCartGroup = quote?.cart_group_key || (cartGroups.some(group => group.key === selectedCartGroup) ? selectedCartGroup : cartGroups[0]?.key || "");
  const checkoutItems = useMemo(() => cartGroups.find(group => group.key === activeCartGroup)?.items || [], [cartGroups, activeCartGroup]);
  const totals = useMemo(() => {
    const items = cart.reduce((sum, i) => sum + i.quantity, 0);
    const amount = checkoutItems.reduce((sum, i) => sum + (i.product.price - (i.product.delivery_fee || 0)) * i.quantity, 0);
    const delivery = checkoutItems.reduce((sum, i) => sum + (i.product.delivery_fee || 0) * i.quantity, 0);
    const platformFee = Math.round((amount + delivery) * 0.01 * 100) / 100;
    return { items, amount, delivery, platformFee, payablePreview: amount + delivery + platformFee };
  }, [cart, checkoutItems]);
  const xpPreview = xpEnabled && useXP && checkoutItems[0]?.product.currency === "NGN" ? Math.min(xpBalance, Math.floor(totals.platformFee)) : 0;
  const displayedXPDiscount = quote ? quote.xp_discount || 0 : xpPreview;

  useEffect(() => {
    void fetch(`${API_URL}/api/v1/buyer-markets`).then(r => r.ok ? r.json() : null).then(data => {
      if (Array.isArray(data?.markets) && data.markets.length) setBuyerMarkets(data.markets);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    // Start public catalogue and browser preparation at process launch rather
    // than waiting for authentication to finish.
    void loadProducts(true);
    if (Platform.OS === "android") void WebBrowser.warmUpAsync().catch(() => {});
    void restoreSession().catch(()=>{if(!sessionTokenRef.current)setStage('auth');});
    bootTimer.current = setTimeout(() => {sessionStartup.current?.cancel();setStage(prev=>prev==='booting'?'auth':prev);},SESSION_TIMEOUT);
    return () => {
      if (bootTimer.current) clearTimeout(bootTimer.current);
      sessionStartup.current?.cancel();
      if (Platform.OS === "android") void WebBrowser.coolDownAsync().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (previousCatalogCountry.current === catalogCountry) return;
    previousCatalogCountry.current = catalogCountry;
    // A saved quote and cart belong to their original delivery market.
    setCart([]);
    setQuote(null);
    setSelectedProduct(null);
    setProducts([]);
    productSnapshots.current.clear();
    setInternationalProducts([]);
    void SecureStore.deleteItemAsync(PENDING_PAYMENT_KEY);
  }, [catalogCountry]);

  useEffect(() => {
    const key = `${catalogCountry}|${catalogState}|${catalogCity}`;
    if (catalogRequestKeyRef.current === key) return;
    const previousKey = catalogRequestKeyRef.current;
    catalogRequestKeyRef.current = key;
    if (!previousKey) return;
    setQuote(null);
    setSelectedProduct(null);
    setProducts([]);
    productSnapshots.current.clear();
    setInternationalProducts([]);
    void SecureStore.deleteItemAsync(PENDING_PAYMENT_KEY);
    void (async () => {
      if (productLoadInFlight.current) await productLoadInFlight.current;
      if (catalogRequestKeyRef.current !== key) return;
      await loadProducts(true);
    })();
  }, [catalogCountry, catalogState, catalogCity]);

  useEffect(() => {
    const key = `${catalogCountry}|${catalogState}|${catalogCity}`;
    let active = true;
    setSavedCatalogKey('');
    void readPublicCatalog(key).then(saved => {
      // Storage may resolve after the network or a destination switch. Never
      // replace fresh data, or reconcile a cart/payment quote, from this cache.
      if (!active || !saved?.length || freshCatalogKeys.current.has(key)) return;
      setProducts(saved);
      setSavedCatalogKey(key);
    });
    return () => { active = false; };
  }, [catalogCountry, catalogState, catalogCity]);

  useEffect(() => {
    if (stockView !== "international" || stage !== "app") return;
    let active = true;
    const key = `${catalogCountry}|${catalogState}|${catalogCity}`;
    setInternationalFeed({key,status:"loading"});
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PRODUCT_REQUEST_TIMEOUT);
    setInternationalLoading(true);
    const params = new URLSearchParams({ country_code: catalogCountry, stock_scope: "international" });
    if (catalogState) params.set("state", catalogState);
    if (catalogCity) params.set("city", catalogCity);
    void (async () => {
      try {
        const response = await fetch(freshCatalogURL(`${API_URL}/api/v1/products?${params.toString()}`), { signal: controller.signal, headers: { "Cache-Control": "no-cache" } });
        if (!response.ok) throw new Error(`catalog request failed: ${response.status}`);
        const catalog: Product[] = ((await response.json()).products ?? []).map(mapProduct);
        if (active) { setInternationalProducts(catalog); setInternationalFeed({key,status:"ready"}); applyProductSnapshots(catalog); }
      } catch {
        if (active) setInternationalFeed({key,status:"error"});
      } finally {
        clearTimeout(timeout);
        if (active) setInternationalLoading(false);
      }
    })();
    return () => { active = false; controller.abort(); clearTimeout(timeout); };
    // Reconciliation reads current snapshots/payment state through refs; only
    // destination, view, and refresh changes should restart this fetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stockView, stage, catalogCountry, catalogState, catalogCity, internationalRefreshVersion]);

  useCatalogFreshness(async () => {
    if (stockView === "international") setInternationalRefreshVersion(version => version + 1);
    await loadProducts(true);
  }, stage === "app" && !providerWorkspaceVisible && (activeTab === "home" || activeTab === "cart"));

  useEffect(() => {
    if (stage !== "app" || providerWorkspaceVisible || (activeTab !== "home" && activeTab !== "cart")) return;
    // Coming back to Home within a minute keeps the list as it is; reloading every
    // product on each switch made the tabs feel slow. Pull down still refreshes.
    const loaded = productsLoadedAt.current;
    if (loaded.key === `${catalogCountry}|${catalogState}|${catalogCity}` && Date.now() - loaded.at < 60000) return;
    void loadProducts(true);
    // The loader coalesces requests and rejects an older destination response.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, activeTab, providerWorkspaceVisible]);

  useEffect(() => {
    if (stage !== "auth" || (privyReady && !googleSessionClearing)) {
      setGoogleInitTimedOut(false);
      return;
    }
    const timer = setTimeout(() => setGoogleInitTimedOut(true), GOOGLE_INIT_TIMEOUT);
    return () => clearTimeout(timer);
  }, [stage, privyReady, googleSessionClearing]);

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardVisible(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const response = await fetch("https://ipapi.co/json/");
        const data = await response.json();
        if (!mounted) return;
        setDetectedCountryCode(String(data.country_code || "").toUpperCase());
        setDetectedCountryName(String(data.country_name || ""));
        setDetectedRegionName(String(data.region || data.country_name || ""));
        setDetectedCityName(String(data.city || ""));
        setDetectedPostalCode(String(data.postal || ""));
      } catch {}
    })();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
	if (privyReady && privyUser && oauthBusy && stage === "auth" && !googleSessionClearing) finishPrivyLogin();
	if (privyReady && !privyUser && googleSessionClearing) setGoogleSessionClearing(false);
	}, [privyReady, privyUser, oauthBusy, googleSessionClearing, stage]);

  useEffect(() => {setFlightHome(catalogCity);}, [catalogCity]);
  useEffect(() => {
    if (stage !== "app" || !token || locationBootstrapTokenRef.current === token) return;
    locationBootstrapTokenRef.current = token;
    let cancelled = false;

    (async () => {
      try {
        const position = await locationAtLogin(freshLoginTokenRef.current === token, () => !cancelled);
        if (cancelled || !position) return;
        const coordinates = { latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy ?? undefined };
        buyerCoordinatesRef.current = coordinates;
        const query = new URLSearchParams({ latitude: String(coordinates.latitude), longitude: String(coordinates.longitude), radius_km: "100", limit: "100" });
        const response = await fetchWithTimeout(`${API_URL}/api/v1/marketplace/nearby?${query.toString()}`);
        if (response.ok) {
          const body = await response.json();
          if (!cancelled && Array.isArray(body.items)) await writeNearbySnapshot(coordinates, body.items);
        }
        if (!cancelled) void loadProducts(true);
      } catch {
        // Services provides a visible retry/settings path if permission or the
        // Android location-services prompt is dismissed during app startup.
      }
    })();

    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, token]);

  // Taps are handled from the first moment. Before login finishes, openNotification
  // keeps the tap waiting and opens it as soon as the account is ready.
  useEffect(() => onNotificationTap(tap => { void openNotificationLatest.current(tap.data); }), []);

  useEffect(() => {
    const version = soundPreferenceVersion.current;
    void readNotificationSoundEnabled().then(enabled => {
      if (version !== soundPreferenceVersion.current) return;
      notificationSoundEnabled = enabled;
      setSoundEnabled(enabled);
    });
  }, []);

  useEffect(() => {
    if (stage !== "app" || !token) return;
    if (pendingNotification.current) void openNotification(pendingNotification.current);
    void claimDailyXP(token, false);
    void noteAppDay();
    void loadXPBalance(token);
    void loadOrders(token);
    void loadNotifications(token);
    void loadProfile(token);
    void registerPushNotifications(token);
    void pollBuyerActivity(token);
    void loadFeatures();
    const quietCheck = paced(() => { void pollBuyerActivity(token); void registerPushNotifications(token); });
    const interval = setInterval(() => { if (AppState.currentState === "active") { void loadFeatures(); quietCheck(); } }, 60000);
    let realtimeTimer:ReturnType<typeof setTimeout>|null=null;
    const realtime=subscribeRealtime(token,notice=>{if(notice==='disconnected'||realtimeTimer)return;realtimeTimer=setTimeout(()=>{realtimeTimer=null;void pollBuyerActivity(token);},1000);});
    const pushForeground = AppState.addEventListener("change", next => { if (next === "active") void registerPushNotifications(token, undefined, true); });
    const received = Notifications.addNotificationReceivedListener(notification => {
      const data = notification.request.content.data;
      if (data?.notification_type === 'sound_test' && typeof data.notification_id === 'string') setNotificationTestReceivedId(data.notification_id);
      void acknowledgeNotificationDelivery(token,notification.request.content.data || {});
      void Promise.all([loadNotifications(token), loadOrders(token)]);
    });
    return () => {
      clearInterval(interval);
      if(realtimeTimer)clearTimeout(realtimeTimer);
      realtime();
      pushForeground.remove();
      received.remove();
    };
  }, [stage, token]);

  useEffect(() => {
    if (!cartStorageReady) return;
    const compactCart = cart.map(item => ({ product: item.product, sku: item.product.sku, quantity: item.quantity }));
    cartStorageWrites.current = cartStorageWrites.current.catch(() => {}).then(() => AsyncStorage.setItem(CART_KEY, JSON.stringify(compactCart)));
  }, [cart, cartStorageReady]);

  useEffect(() => {
    if (stage !== "app" || !token || !quote || !restoredPendingPayment.current) return;
    restoredPendingPayment.current = false;
    setPaymentState("waiting");
    setPaymentMessage("Checking your last payment...");
    stopPaymentPolling();
    void finishPaymentWhenSettled(quote, true);
    // The ref makes this a one-shot recovery for a restored quote, not a general payment effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, token, quote]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", nextState => {
      if (nextState !== "active" || stage !== "app" || !token) return;
      void pollBuyerActivity(token, true);
      if (!quote) return;
      stopPaymentPolling();
      setPaymentState("waiting");
      setPaymentMessage("Checking if your payment has arrived…");
      void finishPaymentWhenSettled(quote, false);
    });
    return () => subscription.remove();
    // Payment verification must use the latest persisted order when the app resumes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, token, quote]);

  async function restoreSession() {
    await sessionStartup.current?.restore();
  }

  async function loadNotifications(authToken: string | null = token) {
    if (!authToken) return;
    const generation = ++notificationRequest.current;
    try {
      const [listR, countR] = await Promise.all([
        fetchWithTimeout(`${API_URL}/api/v1/notifications`, { cache: "no-store", headers: { Authorization: `Bearer ${authToken}` } }),
        fetchWithTimeout(`${API_URL}/api/v1/notifications/unread-count`, { cache: "no-store", headers: { Authorization: `Bearer ${authToken}` } })
      ]);
      const [list, count] = await Promise.all([listR.ok ? listR.json() : null, countR.ok ? countR.json() : null]);
      if (generation !== notificationRequest.current || authToken !== sessionTokenRef.current) return;
      if (list) setNotifications(list.notifications || []);
      if (count) setUnreadCount(count.unread_count || 0);
    } catch {}
  }

  async function pollBuyerActivity(authToken: string, force = false) {
    try {
      const response = await fetchWithTimeout(`${API_URL}/api/v1/notifications/activity`, { cache: "no-store", headers: { Authorization: `Bearer ${authToken}` } });
      if (!response.ok) return;
      const data = await response.json();
      if(authToken!==sessionTokenRef.current)return;
      const nextToken = String(data.change_token || "");
      const changed = force || (activityTokenRef.current !== "" && nextToken !== activityTokenRef.current);
      activityTokenRef.current = nextToken;
      if (changed) await Promise.all([loadNotifications(authToken), loadOrders(authToken)]);
    } catch {}
  }

  async function registerPushNotifications(authToken: string, soundPreference?: boolean, force = false): Promise<boolean> {
    if (Platform.OS !== "android" && Platform.OS !== "ios") return false;
    const version = soundPreferenceVersion.current;
    const effectiveSound = soundPreference ?? await readNotificationSoundEnabled();
    // Serialize preference changes so an older POST cannot undo a newer choice.
    while (pushSetupFlight.current) await pushSetupFlight.current;
    if (authToken !== sessionTokenRef.current || version !== soundPreferenceVersion.current) return false;
    const key = `${authToken}:${effectiveSound}`;
    if (!force && pushSetupLastSuccess.current?.key === key && Date.now()-pushSetupLastSuccess.current.at < 300000) return true;
    const setup = (async () => {
      try {
        if (Platform.OS === "android") {
          await ensureAndroidNotificationChannels();
        }
        const current = await Notifications.getPermissionsAsync();
        const permission = current.status === "granted" ? current : current.canAskAgain ? await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true } }) : current;
        if (authToken !== sessionTokenRef.current || version !== soundPreferenceVersion.current) return false;
        if (permission.status !== "granted") { setNotificationStatus("Notifications are off. Open your phone settings to turn them on."); return false; }
        const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
        if (!projectId) { setNotificationStatus("Notifications do not work in this version of the app."); return false; }
        const pushToken = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
        if (authToken !== sessionTokenRef.current || version !== soundPreferenceVersion.current) return false;
        const {response,body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/notifications/push-token`, {
          method:"POST",headers:{Authorization:`Bearer ${authToken}`,"Content-Type":"application/json"},
          body:JSON.stringify({token:pushToken,platform:Platform.OS,sound_enabled:effectiveSound,expo_project_id:projectId,device_id:await phoneId(),notification_channel:Platform.OS === "android" ? ALERT_CHANNEL_ID : undefined})
        });
        if (!response.ok) throw new Error(body?.message || "Push registration failed");
        if (authToken !== sessionTokenRef.current || version !== soundPreferenceVersion.current) return false;
        pushTokenRef.current = pushToken;
        const channel = Platform.OS === "android" ? await Notifications.getNotificationChannelAsync(ALERT_CHANNEL_ID) : null;
        if (authToken !== sessionTokenRef.current || version !== soundPreferenceVersion.current) return false;
        pushSetupLastSuccess.current = {key,at:Date.now()};
        const phoneMuted = channel ? channel.sound === null || channel.importance < Notifications.AndroidImportance.DEFAULT : permission.ios?.allowsSound === false;
        setNotificationStatus(!effectiveSound ? "Notification sounds are off." : phoneMuted ? "Your phone has turned off the notification sound. Open phone settings to turn it on." : "Notifications are working on this phone.");
        return true;
      } catch {
        if (authToken === sessionTokenRef.current && version === soundPreferenceVersion.current) setNotificationStatus("Notifications are not working now. We'll try again when you open the app.");
        return false;
      }
    })();
    pushSetupFlight.current = setup;
    try { return await setup; } finally { if (pushSetupFlight.current === setup) pushSetupFlight.current = null; }
  }

  async function sendNotificationTest() {
    if (!token || notificationTestFlight.current) return;
    const actor = token, version = soundPreferenceVersion.current;
    if (!notificationSoundEnabled) {setNotificationStatus('Turn the notification sound on first.'); return;}
    notificationTestFlight.current = true; setNotificationTestBusy(true); setNotificationTestId('');
    try {
      if (!await registerPushNotifications(actor, true, true) || actor !== sessionTokenRef.current || version !== soundPreferenceVersion.current) return;
      const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/notifications/test-push`, {method: 'POST', headers: {Authorization: `Bearer ${actor}`, 'Content-Type': 'application/json'}, body: JSON.stringify({token: pushTokenRef.current})}, 15000);
      if (actor !== sessionTokenRef.current || version !== soundPreferenceVersion.current) return;
      if (!response.ok || body?.queued !== true) throw Error(typeof body?.message === 'string' ? body.message : 'The test did not send.');
      if (typeof body.notification_id === 'string' && /^[a-f0-9-]{36}$/i.test(body.notification_id)) setNotificationTestId(body.notification_id);
      setNotificationStatus('Test sent. Wait for the notification on this phone. If there is no sound, check your phone settings. Wait 30 seconds before you test again.');
    } catch (failure) {if (actor === sessionTokenRef.current && version === soundPreferenceVersion.current) setNotificationStatus(failure instanceof Error ? failure.message : 'The test did not work. Check your internet and try again.');}
    finally {notificationTestFlight.current = false; if (actor === sessionTokenRef.current) setNotificationTestBusy(false);}
  }

  async function markNotificationRead(id: string, reload = true) {
    if (!token) return;
    const actor=token;
    try {
      const response=await fetchWithTimeout(`${API_URL}/api/v1/notifications/${encodeURIComponent(id)}/read`, { method: "PATCH", headers: { Authorization: `Bearer ${actor}` } });
      if(!response.ok || actor!==sessionTokenRef.current)return;
      setNotifications(items=>items.map(item=>item.id===id?{...item,is_read:true}:item));
      if (reload) await loadNotifications(actor);
    } catch {}
  }

  async function toggleNotificationSound() {
    const previous = notificationSoundEnabled;
    const next = !previous;
    const version = ++soundPreferenceVersion.current;
    notificationSoundEnabled = next;
    setSoundEnabled(next);
    try { await writeNotificationSoundEnabled(next); } catch { if (version === soundPreferenceVersion.current) { notificationSoundEnabled = previous; setSoundEnabled(previous); setNotificationStatus("We could not save this. Please try again."); } return; }
    if (version !== soundPreferenceVersion.current) return;
    if (token) await registerPushNotifications(token, next);
  }

  openNotificationLatest.current = openNotification;
  async function openNotification(notification: any) {
    pendingNotification.current = notification;
    if (!token || token!==sessionTokenRef.current) return;
    pendingNotification.current = null;
    setShowSettings(false);
    closeSponsoredViewer();
    const actor=token,request=++notificationNavigationRequest.current;
    openedFromNotification.current=true;
    // Product details are an absolute overlay. Changing the tab underneath it
    // leaves a notification's conversation invisible until the overlay closes.
    setSelectedProduct(null);
    setProviderWorkspaceVisible(false);
    setShowPaymentHistory(false);
    const notificationId = String(notification?.id || notification?.notification_id || "");
    const destination=notificationDestination(notification);
    setShowNotifications(false);
    if(destination.tab==='event'){if(notificationId)void markNotificationRead(notificationId);setEventsView({open:true,id:destination.eventId});return;}
    if(destination.tab==='provider'){if(notificationId)void markNotificationRead(notificationId);setProviderWorkspaceRoute(`${destination.route}&tap=${request}`);setProviderWorkspaceVisible(true);return;}
    setActiveTab(destination.tab);
    // Navigate immediately. A slow read acknowledgement must never block a tap.
    if (notificationId) void markNotificationRead(notificationId);
    if(destination.tab==="messages"){
      setCommunityMode(destination.mode);
      setCommunityConversationId(destination.chatRoomId || "");
      setCommunityHallRoomId(destination.townHallRoomId || "");
      setNotificationNavigationKey(value=>value+1);
    }else if(destination.tab==="services"){
      setServiceInitialMode(destination.mode);
      setServiceConversationId(destination.conversationId || "");
      setNotificationNavigationKey(value=>value+1);
    }else if(destination.tab==="support"){
      supportMessageRequest.current++;
      const ticketId=destination.ticketId;
      const ticket=ticketId ? supportTickets.find(item=>item.id===ticketId) || {id:ticketId,subject:"ATL Xpres Support",message:"",status:"open",created_at:new Date().toISOString(),updated_at:new Date().toISOString()} : null;
      const cached=ticketId?supportChatHistory.get(actor,ticketId):null;
      setTicketMessages(cached?.messages || []);setSupportCursor(cached?.cursor || "");setSupportError("");setSelectedTicket(ticket);
    }else if(destination.tab==="account" && destination.rewards){
      void loadXPBalance(actor);
      setTimeout(()=>{if(actor===sessionTokenRef.current && request===notificationNavigationRequest.current)accountScrollRef.current?.scrollTo({y:Math.max(0,rewardsOffset.current-12),animated:true});},250);
    }else if(destination.tab==="track" && destination.orderId){
      const orderId=destination.orderId;
      setFocusedOrderId(orderId);
      const latestOrders = await loadOrders(actor);
      if(actor!==sessionTokenRef.current || request!==notificationNavigationRequest.current)return;
      const target = latestOrders.find(order => order.id === orderId);
      if (target?.current_tracking_stage === "Delivered" && target.order_status !== "Completed") {
        setDeliveryConfirmOrder(target);
      }
      setTimeout(() => {
        if(actor!==sessionTokenRef.current || request!==notificationNavigationRequest.current)return;
        trackScrollRef.current?.scrollTo({ y: Math.max(0, (orderOffsetsRef.current[orderId] || 0) - 12), animated: true });
      }, 250);
    }
  }

  async function markAllRead() {
    if (!token) return;
    const previous = notifications;
    setNotifications(items => items.map(item => ({ ...item, is_read: true })));
    try {
      const response = await fetch(`${API_URL}/api/v1/notifications/read-all`, { method: "PATCH", headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("We could not mark these as read");
      await loadNotifications();
    } catch {
      setNotifications(previous);
      Alert.alert("Notifications were not updated", "Check your internet and try again.");
    }
  }

  if (!sessionPersistence.current) sessionPersistence.current = createSessionPersistence({
    token: value => SecureStore.setItemAsync(TOKEN_KEY, value),
    expiry: value => SecureStore.setItemAsync(EXPIRY_KEY, value),
    clear: async () => { await Promise.all([SecureStore.deleteItemAsync(TOKEN_KEY), SecureStore.deleteItemAsync(EXPIRY_KEY)]); },
    open: session => {
      sessionStartup.current?.cancel();
      if (bootTimer.current) clearTimeout(bootTimer.current);
      sessionTokenRef.current = session.access_token;
      freshLoginTokenRef.current = session.access_token;
      setToken(session.access_token); setStage('app'); setReferralCode('');
    },
  });
  async function saveSession(s: any, current: () => boolean = () => true) {
    return sessionPersistence.current!.commit(s, current);
  }

  async function clearSession() {
    sessionStartup.current?.cancel();
    sessionTokenRef.current=null;
    activityTokenRef.current="";
    notificationNavigationRequest.current++;openedFromNotification.current=false;pendingNotification.current=null;setServiceConversationId("");setNotificationNavigationKey(0);
    const storageCleanup=Promise.all([
      sessionPersistence.current!.clear(),
      cartStorageWrites.current.catch(() => {}).then(() => AsyncStorage.removeItem(CART_KEY)),
      SecureStore.deleteItemAsync(CART_KEY),
      SecureStore.deleteItemAsync(PENDING_PAYMENT_KEY)
    ]);
    setReferralCode(""); setShowReferrals(false); setShowSaved(false);
    setWorkspaceEntryToken(null); setWorkspaceIntent("auto"); setProviderWorkspaceVisible(false);
    setToken(null); setDiscoveryServiceID('');
    setProducts([]);
    setProductFeed({key: "", status: "loading"});
    setCart([]);
    setQuote(null);
    setPaymentState("idle");
    setShowPaymentHistory(false);
    setPaymentMessage("");
    setOrders([]);
    setXpBalance(0); setXpReserved(0); setWithdrawalEnabled(false); setXpEnabled(false); setUseXP(false); supportTicketRequest.current++; supportMessageRequest.current++; setSupportError("");
    setXpClaimed(false);
    supportChatHistory.clear();providerChatHistory.clear();setSupportTickets([]); setSupportTicketsKnown(false); setTicketListCursor(""); setShowSupportForm(false);
    setSupportSubject("");
    setSupportMessage("");
    setSelectedTicket(null);
    setTicketMessages([]);
    setNotifications([]);
    setUnreadCount(0);
    setShowNotifications(false);
    setProfile(null);
    setProfileName("");
    setProfilePhone("");
    setProfileRegion("");
    setProfileAddress("");
    setProfileCity("");
    setProfileState("");
    setProfilePostalCode("");
    setProfileDob("");
    setProfileAvatar("");
    setEditingProfile(false);
    setSelectedProduct(null);
    setSearchQuery("");
    setSelectedCategory("All");
    cartHydrated.current = false;
    restoredPendingPayment.current = false;
    setCartStorageReady(false);
    stopPaymentPolling();
    await storageCleanup;
  }

  async function logout() {
    authAttempts.current.cancel(); passwordAttempt.current = false; setLoginNotice('');
    setProviderWorkspaceVisible(false);setShowSettings(false);
    if (logoutInProgress.current) return;
    logoutInProgress.current = true;
    const previousToken = token;
    if(previousToken)void privateChatStore.clear(previousToken);
    const previousPushToken = pushTokenRef.current;
    setAuthMode("welcome");
	setOauthBusy(false);
	setGoogleSessionClearing(true);
    setBusy(false);
    setStage("auth");
    try {
      await clearSession();
    } finally {
      logoutInProgress.current = false;
    }
    void (async () => {
      if (previousToken && previousPushToken) {
        try {
          await fetch(`${API_URL}/api/v1/notifications/push-token`, {
          method: "DELETE",
            headers: { Authorization: `Bearer ${previousToken}`, "Content-Type": "application/json" },
            body: JSON.stringify({ token: previousPushToken })
          });
        } catch {}
      }
      try { await privyLogout(); } catch {}
      try { await WebBrowser.dismissAuthSession(); } catch {}
    })();
  }

  async function hydrateCart(catalog: Product[]) {
    if (cartHydrated.current) return;
    cartHydrated.current = true;
    const actor = sessionTokenRef.current;
    const destination = `${catalogCountry}|${catalogState}|${catalogCity}`;
    const stillCurrent = () => actor === sessionTokenRef.current && destination === catalogRequestKeyRef.current;
    try {
      const [stored, pendingRaw] = await Promise.all([
        AsyncStorage.getItem(CART_KEY).then(value => value || SecureStore.getItemAsync(CART_KEY)),
        SecureStore.getItemAsync(PENDING_PAYMENT_KEY)
      ]);
      if (!stillCurrent()) return;
      const entries = stored ? JSON.parse(stored) : [];
      if (Array.isArray(entries)) {
        const restored = entries.flatMap((entry: any) => {
          const product = catalog.find(item => item.sku === String(entry?.sku || "")) || (entry?.product?.id && entry.product.sku === entry.sku ? entry.product as Product : undefined);
          const quantity = Math.min(Math.max(Number(entry?.quantity) || 0, 0), product?.inventory_count || 0);
          return product && quantity > 0 ? [{ product, quantity }] : [];
        });
        cartRef.current = restored;
        setCart(restored);
        if (pendingRaw) {
          let pending: any = null;
          try { pending = JSON.parse(pendingRaw); } catch {}
          if (pending?.quote?.order_id && pending?.quote?.country_code === catalogCountry && (pending.quote.cart_items || pending?.cart_fingerprint === cartFingerprint(restored))) {
            const restoredQuote = pending.quote as Quote;
            if (!restoredQuote.cart_items) restoredQuote.cart_items = restored.map(item => ({ product_id: item.product.id, quantity: item.quantity }));
            if (!restoredQuote.cart_group_key && restored[0]) restoredQuote.cart_group_key = cartGroupKey(restored[0].product);
            setQuote(restoredQuote);
            restoredPendingPayment.current = true;
          } else {
            await SecureStore.deleteItemAsync(PENDING_PAYMENT_KEY);
          }
        }
      }
    } catch {
      if (!stillCurrent()) return;
      await AsyncStorage.removeItem(CART_KEY).catch(() => {});
      await SecureStore.deleteItemAsync(CART_KEY).catch(() => {});
    } finally {
      if (stillCurrent()) setCartStorageReady(true);
    }
  }

  async function loadProducts(force = false) {
    const key = `${catalogCountry}|${catalogState}|${catalogCity}`;
    if (productLoadInFlight.current) {
      const existing = productLoadInFlight.current;
      const context = productLoadContext.current;
      if (!force && context.key === key) return existing;
      if (productReloadQueued.current?.key === key) return productReloadQueued.current.promise;
      const queued = (async () => {
        await existing;
        if (catalogRequestKeyRef.current && catalogRequestKeyRef.current !== key) return;
        await loadProducts(force);
      })();
      productReloadQueued.current = { key, promise: queued };
      try { await queued; }
      finally { if (productReloadQueued.current?.promise === queued) productReloadQueued.current = null; }
      return;
    }
    productLoadContext.current = { key, fresh: force };
    setProductFeed(current => current.key === key && current.status === "ready" ? current : {key, status: "loading"});
    const task = (async () => {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), PRODUCT_REQUEST_TIMEOUT);
        try {
          const params = new URLSearchParams();
          params.set("country_code", catalogCountry);
          if (catalogState) params.set("state", catalogState);
          if (catalogCity) params.set("city", catalogCity);
          if (force) params.set("fresh", String(Date.now()));
          if (buyerCoordinatesRef.current) {
            params.set("latitude", String(buyerCoordinatesRef.current.latitude));
            params.set("longitude", String(buyerCoordinatesRef.current.longitude));
          }
          const r = await fetch(`${API_URL}/api/v1/products?${params.toString()}`, { signal: controller.signal, headers: force ? { "Cache-Control": "no-cache" } : undefined });
          if (!r.ok) throw new Error(`catalog request failed: ${r.status}`);
          const catalog: Product[] = ((await r.json()).products ?? []).map(mapProduct);
          if (catalogRequestKeyRef.current && catalogRequestKeyRef.current !== key) return;
          freshCatalogKeys.current.add(key);
          setSavedCatalogKey('');
          const nextProducts = catalog.map(item => latestProductSnapshot(productSnapshots.current.get(item.id), item));
          // Keep the same object for unchanged products so their cards are not redrawn.
          setProducts(current => { const previous = new Map(current.map(item => [item.id, item])); return nextProducts.map(item => { const old = previous.get(item.id); return old && JSON.stringify(old) === JSON.stringify(item) ? old : item; }); });
          setProductFeed({key, status: "ready"});
          productsLoadedAt.current = {key, at: Date.now()};
          void writePublicCatalog(key, catalog);
          await hydrateCart(catalog);
          applyProductSnapshots(catalog);
          // A bounded feed may omit a cart/detail item. Revalidate those by ID
          // rather than dropping them simply because they are outside the feed.
          const extra = [...cartRef.current.map(entry => entry.product), ...(selectedProductRef.current ? [selectedProductRef.current] : [])]
            .filter((item, index, all) => !catalog.some(candidate => candidate.id === item.id) && all.findIndex(candidate => candidate.id === item.id) === index);
          await Promise.allSettled(extra.map(async item => {
            const response = await fetchWithTimeout(freshCatalogURL(`${API_URL}/api/v1/products/${item.id}?${params}`), { headers: { "Cache-Control": "no-cache" } });
            if (catalogRequestKeyRef.current !== key) return;
            if (response.ok) { const data = await response.json(); if (data.product) applyProductSnapshots([mapProduct(data.product)]); }
            else if (response.status === 404) applyProductSnapshots([], [item.id]);
          }));
          catalog.slice(0, 12).forEach(product => {
            const uri = product.image_urls?.[0];
            const normalized = normalizeMediaUrl(uri || '');
            if (normalized && publicImageCachePolicy(normalized) === 'memory-disk') void CachedImage.prefetch(normalized, {cachePolicy: 'memory-disk'}).catch(() => false);
          });
          return;
        } catch {
          if (attempt < 2) await sleep(350 * (attempt + 1));
        } finally {
          clearTimeout(timeout);
        }
      }
      if (catalogRequestKeyRef.current === key) setProductFeed(current => current.key === key && current.status === "ready" ? current : {key, status: "error"});
    })();
    productLoadInFlight.current = task;
    try {
      await task;
    } finally {
      if (productLoadInFlight.current === task) productLoadInFlight.current = null;
    }
  }

  useEffect(() => {
    if (stage !== "app" || !token || providerWorkspaceVisible) return;
    let inFlight = false;
    const refreshPage = async () => {
      if(activeTab === "account" && showPaymentHistory) return;
      if (inFlight || AppState.currentState !== "active") return;
      inFlight = true;
      try {
        if (activeTab === "support") await Promise.all([loadSupportTickets(), ...(selectedTicket ? [loadTicketMessages(selectedTicket.id)] : [])]);
        else if (activeTab === "account" || activeTab === "cart") await Promise.all([loadXPBalance(token), ...(editingProfile ? [] : [loadProfile(token)])]);
        else if (activeTab === "track") await loadOrders(token);
      } finally { inFlight = false; }
    };
    void refreshPage();
    // Support stays responsive; static account/order pages need no 12s heartbeat.
    const timer = setInterval(paced(() => { void refreshPage(); }), activeTab === "support" ? 12000 : 60000);
    const foreground = AppState.addEventListener("change", state => { if (state === "active") void refreshPage(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
    return () => { clearInterval(timer); foreground.remove(); supportTicketRequest.current++; supportMessageRequest.current++; };
    // Load on entry and foreground; refresh only the visible page without resetting drafts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, token, providerWorkspaceVisible, activeTab, selectedTicket?.id, editingProfile,showPaymentHistory]);

  async function refreshAppData(includeSupport = false) {
    if (refreshing) return;
    setRefreshing(true);
    try {
      if (stockView === "international") setInternationalRefreshVersion(version => version + 1);
      const tasks: Promise<unknown>[] = [loadProducts(true)];
      if (token) tasks.push(loadOrders(token), loadNotifications(token), loadProfile(token), loadXPBalance(token));
      if (includeSupport) tasks.push(loadSupportTickets());
      await Promise.allSettled(tasks);
    }
    finally { setRefreshing(false); }
  }

  async function authenticate(path: string, payload: Record<string, string>) {
    if (logoutInProgress.current || oauthBusy || googleSessionClearing || busy) return;
    if (path !== '/api/v1/auth/login' && path !== '/api/v1/auth/signup') return;
    const attempt = authAttempts.current.begin();
    if (!attempt) return;
    const login = path === '/api/v1/auth/login';
    passwordAttempt.current = login;
    const snapshot = { ...payload }, country = catalogCountry;
    setBusy(true); setLoginNotice(login ? 'Signing in...' : '');
    try {
      let intent = workspaceIntent;
      if (!login) {
        if (intent === 'auto') throw Error('Choose Customer or Provider before registering.');
        await validateSignupReferral(snapshot.referral_code || '');
        if (!attempt.current()) return;
        await rememberSignupWorkspace(snapshot.email || '', intent);
      } else intent = await signupWorkspaceFor(snapshot.email || '');
      if (!attempt.current()) return;
      const send = async (signal: AbortSignal) => {
        const response = await fetch(`${API_URL}${path}`, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', 'X-Client-Country-Code': country }, body: JSON.stringify(snapshot) });
        return { status: response.status, retryAfter: response.headers.get('Retry-After'), serverDate: response.headers.get('Date'), response, body: await readResponseBody(response) };
      };
      // Signup is deliberately one request; this helper only wraps exact login.
      const reply = login ? await loginWithOverloadRetry(send, attempt.signal, wait => {
        if (attempt.current()) setLoginNotice(`Many people are signing in. Trying again in about ${Math.ceil(wait.delayMs / 1000)} seconds (${wait.nextAttempt} of ${wait.maxAttempts}). You can cancel.`);
      }) : await send(attempt.signal);
      if (!attempt.current()) return;
      const r = reply.response, d = reply.body;
      if (d.requires_email_verification) {
        setAuthMode('signin');
        Alert.alert('Confirm your email', 'We are sending you an email. It can take a few minutes. Look in your inbox and in Spam or Junk. Open it and tap the link before you sign in. Please do not ask for another one yet.');
        return;
      }
      if (r.status === 409) {
        Alert.alert('You already have an account', d?.message || 'Someone already registered with these details. Try signing in.', [
          { text: 'Cancel', style: 'cancel' }, { text: 'Sign in', onPress: () => setAuthMode('signin') },
          { text: 'Send the email again', onPress: () => { void resendVerification(snapshot.email || ''); } },
        ]); return;
      }
      if (login && r.status === 503) throw new LoginTemporarilyBusy();
      if (!r.ok) throw new Error(formatHttpError(r, d, 'Sign in did not work'));
      const saved = await saveSession(d, attempt.current);
      if (saved && attempt.current()) setWorkspaceIntent(intent);
    } catch (e) {
      if (attempt.current() && !(e instanceof LoginCancelled)) Alert.alert(login ? 'Sign in did not work' : 'We could not create your account', e instanceof Error ? e.message : 'Check your internet and try again.');
    } finally {
      if (attempt.current()) { passwordAttempt.current = false; setBusy(false); setLoginNotice(''); }
      attempt.finish();
    }
  }

  async function resendVerification(email: string) {
    if (authAttempts.current.pending || busy || oauthBusy) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      Alert.alert("Enter your email", "Type your email address first.");
      return;
    }
    const attempt = authAttempts.current.begin(); if (!attempt) return;
    setBusy(true);
    try {
      const r = await fetch(`${API_URL}/api/v1/auth/resend-verification`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(detectedCountryCode ? { "X-Client-Country-Code": detectedCountryCode } : {}) },
        body: JSON.stringify({ email: normalizedEmail })
      });
      const d = await readResponseBody(r);
      if (!attempt.current()) return;
      if (r.status === 429) {
        const seconds = Math.max(1, Number(d?.retry_after_seconds || r.headers.get("Retry-After") || 60));
        const minutes = Math.max(1, Math.ceil(seconds / 60));
        Alert.alert("The email is on its way", `Please wait about ${minutes} minute${minutes === 1 ? "" : "s"} before you ask for another one. Look in your inbox and in Spam or Junk first.`);
        return;
      }
      if (!r.ok) throw new Error(formatHttpError(r, d, "We could not send the email again"));
      Alert.alert("Confirm your email", d?.message || "If you have an account, we sent you an email. Look in your inbox and in Spam or Junk.");
    } catch (e) {
      if (!attempt.current()) return;
      Alert.alert("Failed", e instanceof Error ? e.message : "We could not send the email again");
    } finally {
      if (attempt.current()) setBusy(false);
      attempt.finish();
    }
  }

  async function authenticateWithGoogle() {
    if (!PRIVY_APP_ID || PRIVY_APP_ID.startsWith("REPLACE_ME")) { Alert.alert("Google sign-in is not ready"); return; }
    if (!privyReady || googleSessionClearing) {
      Alert.alert("Please wait a moment", "Check your internet and try again soon.");
      return;
    }
    if (oauthBusy || busy || logoutInProgress.current) return;
    const attempt = authAttempts.current.begin(); if (!attempt) return;
    googleAttempt.current = attempt;
    // Carry only a navigation preference through OAuth, never a provider role.
    googleWorkspaceIntent.current = authMode === 'signup' ? workspaceIntent : 'auto';
    setOauthBusy(true);
    try {
      if (privyReady && privyUser) { await finishPrivyLogin(); return; }
      await loginWithOAuth({ provider: "google" });
    } catch (e: any) {
      if (!attempt.current()) return;
      const msg = e?.message || "";
      // The SDK can know its session before this render receives privyUser.
      // Verify its signed token instead of failing on that stale render value.
      if (e?.code === 'attempted_login_with_oauth_while_already_logged_in' || msg.toLowerCase().includes("already logged in")) { await finishPrivyLogin(); return; }
      setOauthBusy(false); attempt.finish(); googleAttempt.current = null;
      if (e?.code === 'login_with_oauth_was_cancelled_by_user') return;
      Alert.alert("Google sign-in did not work", msg || "Check your internet and try again.");
    }
  }

  async function finishPrivyLogin() {
    const attempt = googleAttempt.current;
    if (!attempt?.current() || googleVerificationInFlight.current === attempt) return;
    googleVerificationInFlight.current = attempt;
    const intent = googleWorkspaceIntent.current;
    let invalidGoogleSession = false;
    setBusy(true);
    try {
      const privyToken = await getPrivyAccessTokenWithRetry();
      if (!attempt.current()) return;
      if (!privyToken) throw new Error("Google sign-in did not work");
      await validateSignupReferral(referralCode);
      if (!attempt.current()) return;
      const {response:r,body:d} = await googleSessionRequest(`${API_URL}/api/v1/auth/privy/verify`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${privyToken}`, "X-Client-Country-Code": catalogCountry }, body: JSON.stringify({ privy_token: privyToken, ...(referralCode.trim() ? {referral_code: referralCode.trim().toUpperCase()} : {}) }) }, attempt.signal);
      invalidGoogleSession = r.status === 401 || r.status === 403;
      if (!r.ok) throw new Error(formatHttpError(r, d, "Google sign-in did not work"));
      if (!attempt.current()) return;
      const saved = await saveSession(d, attempt.current); if (saved && attempt.current()) { setWorkspaceIntent(intent); setOauthBusy(false); }
    } catch (e) {
      if (!attempt.current()) return;
      setOauthBusy(false);
      // Preserve a completed Google login after temporary exchange/network
      // failures. A manual retry can finish the handoff without another browser
      // flow. Only rejected credentials require clearing the Google session.
      if (invalidGoogleSession) {
        setGoogleSessionClearing(true);
        try {await privyLogout();} catch {if (attempt.current()) setGoogleSessionClearing(false);}
      }
      if (!attempt.current()) return;
      Alert.alert("Google sign-in did not finish", e instanceof Error ? e.message : "Check your internet and try again.");
    } finally { if (googleVerificationInFlight.current === attempt) googleVerificationInFlight.current = null; if (attempt.current()) { googleWorkspaceIntent.current = 'auto'; setBusy(false); googleAttempt.current = null; } attempt.finish(); }
  }

  async function getPrivyAccessTokenWithRetry() {
    for (let i = 0; i < 10; i++) { const t = await getAccessToken().catch(() => null); if (t) return t; await sleep(500); }
    return null;
  }

  async function readResponseBody(response: Response) {
    const text = await response.text().catch(() => "");
    if (!text.trim()) return {};
    try {
      return JSON.parse(text);
    } catch {
      return { message: text };
    }
  }

  function formatHttpError(response: Response, body: any, fallback: string) {
    const message = body?.message || body?.error || body?.detail || body?.msg || fallback;
    const code = body?.code ? ` [${body.code}]` : "";
    const requestId = body?.request_id ? ` Request: ${body.request_id}` : "";
    return `${message}${code} (HTTP ${response.status}).${requestId}`;
  }

  function getCartQuantity(sku: string) { return cart.find(i => i.product.sku === sku)?.quantity ?? 0; }
  function cartFingerprint(items: CartItem[]) {
    return items.map(item => `${item.product.sku}:${item.quantity}`).sort().join("|");
  }

  async function requestPasswordReset(email: string) {
    if (authAttempts.current.pending || busy || oauthBusy) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      Alert.alert("Enter your email", "Type your email address first.");
      return;
    }
    const attempt = authAttempts.current.begin(); if (!attempt) return;
    setBusy(true);
    try {
      const r = await fetch(`${API_URL}/api/v1/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(detectedCountryCode ? { "X-Client-Country-Code": detectedCountryCode } : {}) },
        body: JSON.stringify({ email: normalizedEmail })
      });
      const d = await readResponseBody(r);
      if (!attempt.current()) return;
      if (!r.ok) throw new Error(formatHttpError(r, d, "We could not send the email"));
      Alert.alert("Check your email", d?.message || "If you have an account with that email, we sent a link to change your password. Look in your inbox and in Spam or Junk.");
    } catch (e) {
      if (!attempt.current()) return;
      Alert.alert("Failed", e instanceof Error ? e.message : "We could not send the email");
    } finally {
      if (attempt.current()) setBusy(false);
      attempt.finish();
    }
  }
  function clearPendingPayment() {
    setQuote(null);
    restoredPendingPayment.current = false;
    void SecureStore.deleteItemAsync(PENDING_PAYMENT_KEY);
  }
  function addToCart(p: Product) {
    setSelectedProduct(p);
  }
  function removeFromCart(p: Product) {
    if (quote?.cart_group_key === cartGroupKey(p) || (busy && activeTab === "cart")) {
      Alert.alert("You are already paying", "Finish this payment, or check it, before you change the items.");
      return;
    }
    const q = getCartQuantity(p.sku);
    if (q <= 1) { setCart(items => items.filter(i => i.product.sku !== p.sku)); return; }
    setCart(items => items.map(i => i.product.sku === p.sku ? { ...i, quantity: i.quantity - 1 } : i));
  }

  async function checkout() {
    if (checkoutInFlight.current) return;
    checkoutInFlight.current = true;
    try { await checkoutSelectedGroup(); }
    finally { checkoutInFlight.current = false; }
  }

  async function checkoutSelectedGroup() {
    if (!token || (!quote && checkoutItems.length === 0)) return;
    if (!profile) {
      Alert.alert("We could not load your address", "Refresh your account before you pay.");
      return;
    }
    const market = buyerMarkets.find(item => item.country_code === catalogCountry);
    if (!market || checkoutItems.some(item => item.product.currency !== market.currency_code)) {
      clearPendingPayment();
      Alert.alert("Your delivery country changed", "Refresh your cart to see the new prices before you pay.");
      void loadProducts(true);
      return;
    }
    if (quote && (quote.country_code !== catalogCountry || quote.currency !== market.currency_code)) {
      clearPendingPayment();
      Alert.alert("Your delivery country changed", "The old price was for another country. Check the new price and try again.");
      void loadProducts(true);
      return;
    }
    if (quote && (!quote.delivery_address || deliveryAddressKey(quote.delivery_address) !== deliveryAddressKey(profile))) {
      clearPendingPayment();
      Alert.alert("Your address changed", "Check the new total before you pay.");
      return;
    }
    const missingProfileFields = [
      !String(profile?.full_name || "").trim() ? "full name" : "",
      !String(profile?.email || "").trim() ? "email" : "",
      !String(profile?.phone || "").trim() ? "phone number" : "",
      !String(profile?.address || "").trim() ? "street address" : "",
      !String(profile?.city || "").trim() ? "city" : "",
      !String(profile?.state || "").trim() ? "state" : ""
    ].filter(Boolean);
    if (profile && missingProfileFields.length > 0) {
      setActiveTab("account");
      setEditingProfile(true);
      Alert.alert("Finish your details", `Add your ${missingProfileFields.join(", ")} before you buy. We use your address to check if the seller can deliver to you.`);
      return;
    }
    if (quote) {
      await payWithFlutterwave(quote);
      return;
    }
    setBusy(true); try {
      const actor = token;
      const selectedItems = checkoutItems;
      const items = selectedItems.map(i => ({ product_id: i.product.id, sku: i.product.sku, quantity: i.quantity, origin_hub_id: i.product.origin_hub?.id || "", variant: {} }));
      const {response:r,body:quotePayload} = await fetchJSONWithTimeout(`${API_URL}/api/v1/checkout/quote`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(detectedCountryCode ? { "X-Client-Country-Code": detectedCountryCode } : {}) }, body: JSON.stringify({ country_code: catalogCountry, items, use_xp: false }) });
      if (actor !== sessionTokenRef.current) return;
      if (r.status === 401) { await logout(); return; }
      if (!r.ok) {
        const errData = quotePayload;
        if (errData.code === "PROFILE_INCOMPLETE") {
          setActiveTab("account");
          setEditingProfile(true);
        }
        throw new Error(errData.message || "Payment did not start");
      }
      const q = quotePayload as Quote;
      if (actor !== sessionTokenRef.current) return;
      q.cart_items = selectedItems.map(item => ({ product_id: item.product.id, quantity: item.quantity }));
      q.cart_group_key = cartGroupKey(selectedItems[0].product);
      setQuote(q);
      void loadXPBalance(token);
      await SecureStore.setItemAsync(PENDING_PAYMENT_KEY, JSON.stringify({ quote: q, cart_fingerprint: cartFingerprint(selectedItems) }));
      Alert.alert("Check your total and address", `Deliver to ${[q.delivery_address?.address, q.delivery_address?.city, q.delivery_address?.state, q.delivery_address?.country_code].filter(Boolean).join(", ")}.\n\nProduct ${money(q.items_total, q.currency)} + delivery ${money(q.shipping_fee, q.currency)} + service fee ${money(q.platform_fee_before_xp ?? q.platform_fee, q.currency)}${q.xp_discount ? ` - XP discount ${money(q.xp_discount,q.currency)}` : ""} = ${money(q.grand_total, q.currency)}. Check it, then tap Continue payment.`);
    } catch (e) { Alert.alert("Failed", e instanceof Error ? e.message : ""); } finally { setBusy(false); }
  }

  async function changeCheckoutGroup() {
    if (!quote || !token || busy || paymentBusy) return;
    const pendingOrder = quote.order_id;
    setBusy(true);
    try {
      const {response,body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/checkout/quotes/${pendingOrder}/release-xp`, {method:"POST",headers:{Authorization:`Bearer ${token}`}});
      if (!response.ok) throw new Error(body.message || "We could not change this");
      if (quoteRef.current?.order_id !== pendingOrder || token !== sessionTokenRef.current) return;
      clearPendingPayment();
      setPaymentState("idle");setPaymentMessage("");
      void loadXPBalance(token);
    } catch(error) { Alert.alert("Nothing changed", error instanceof Error ? error.message : "Please try again"); }
    finally {setBusy(false);}
  }

  async function payWithFlutterwave(quoteData?: Quote) {
    const q = quoteData || quote;
    if (!token || !q || paymentBusy) return;
    setPaymentBusy(true);
    try {
      const redirectUrl = "across://payments/flutterwave";
      setPaymentState("waiting");
      setPaymentMessage("Opening the payment page...");
      let r: Response | null = null;
      let d: any = {};
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          r = await fetchWithTimeout(`${API_URL}/api/v1/payments/flutterwave/checkout`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(detectedCountryCode ? { "X-Client-Country-Code": detectedCountryCode } : {}) }, body: JSON.stringify({ order_id: q.order_id, amount: String(q.grand_total), currency: q.currency, redirect_url: redirectUrl }) });
          d = await r.json().catch(() => ({}));
          if (r.ok || r.status < 500) break;
        } catch (error) {
          if (attempt === 1) throw error;
        }
        if (attempt === 0) {
          setPaymentMessage("The payment page is slow. Trying again...");
          await sleep(500);
        }
      }
      if (r?.status === 409 && String(d.message || "").includes("XP quote")) clearPendingPayment();
      if (!r?.ok) throw new Error(d.message || "The payment page is not working now. Please try again.");
      const checkoutLink = d.checkout_link || d.response?.data?.link;
      if (!checkoutLink) throw new Error("The payment page did not open");
      if (!/^https:\/\//i.test(checkoutLink)) throw new Error("The payment page did not open");
      setPaymentState("waiting"); setPaymentMessage("Opening the payment page...");
      if (Platform.OS === "android") {
        try {
          const result = await WebBrowser.openBrowserAsync(checkoutLink, {
            createTask: true,
            showInRecents: true,
            toolbarColor: "#101817",
            controlsColor: "#FFFFFF",
            showTitle: true
          });
          if (result.type !== "opened") throw new Error("The payment page did not open");
        } catch {
          const canOpen = await Linking.canOpenURL(checkoutLink);
          if (!canOpen) throw new Error("Your phone has no browser to open the payment page");
          await Linking.openURL(checkoutLink);
        }
        setPaymentMessage("The payment page is still open on your phone. After you pay, come back here and we will check it.");
        stopPaymentPolling();
        void finishPaymentWhenSettled(q, true);
        return;
      }
      const result = await WebBrowser.openAuthSessionAsync(checkoutLink, redirectUrl);
      const redirectStatus = result.type === "success" && "url" in result
        ? String(new URL(result.url).searchParams.get("status") || "").toLowerCase()
        : "";
      if (result.type === "cancel" || result.type === "dismiss") {
        setPaymentState("failed"); setPaymentMessage("You closed the payment page. Your cart and order are saved. If you paid, tap Check payment status.");
        stopPaymentPolling();
        void finishPaymentWhenSettled(q, true);
        return;
      }
      if (redirectStatus === "cancelled" || redirectStatus === "canceled" || redirectStatus === "failed") {
        setPaymentState("failed"); setPaymentMessage("You did not finish paying. Your cart is still here.");
        stopPaymentPolling();
        void finishPaymentWhenSettled(q, true, result.type === "success" && "url" in result ? result.url : "");
        return;
      }
      setPaymentState("waiting"); setPaymentMessage("We are checking your payment. You can keep using the app.");
      stopPaymentPolling();
      void finishPaymentWhenSettled(q, false, result.type === "success" && "url" in result ? result.url : "");
    } catch (e) {
      setPaymentState("failed");
      setPaymentMessage(e instanceof Error ? e.message : "Payment did not work");
      Alert.alert("Payment did not work", e instanceof Error ? e.message : "");
    } finally { setPaymentBusy(false); }
  }
  function updateProductSnapshot(updated: Product) {
    applyProductSnapshots([updated]);
  }

  function applyProductSnapshots(updated: Product[], unavailable: string[] = []) {
    const snapshots = new Map(updated.map(item => [item.id, latestProductSnapshot(productSnapshots.current.get(item.id), item)]));
    snapshots.forEach((item, id) => productSnapshots.current.set(id, item));
    unavailable.forEach(id => productSnapshots.current.delete(id));
    const reconcile = (items: Product[]) => items.filter(item => !unavailable.includes(item.id)).map(item => snapshots.get(item.id) || item);
    setProducts(reconcile);
    setInternationalProducts(reconcile);
    setSelectedProduct(item => item ? unavailable.includes(item.id) ? null : snapshots.get(item.id) || item : null);
    const previous = cartRef.current;
    const next = reconcileCart(previous, snapshots, new Set(unavailable));
    // A quote is an immutable payment snapshot. Catalogue updates must not
    // discard its recovery handle or invalidate unrelated checkout groups.
    if (!quoteRef.current && cartOfferFingerprint(previous) !== cartOfferFingerprint(next) && !paymentProtectedRef.current && !restoredPendingPayment.current) clearPendingPayment();
    cartRef.current = next;
    setCart(next);
  }

  async function checkPendingPayment() {
    if (!quote || !token || busy) return;
    setBusy(true);
    setPaymentState("waiting");
    setPaymentMessage("Checking your payment…");
    stopPaymentPolling();
    try {
      const settled = await verifyPaymentWithBackend(quote.order_id);
      if (settled) {
        await completeSuccessfulPayment();
        return;
      }
      const confirmed = await pollPaymentStatus(quote.order_id, 0, false, paymentPollGeneration.current);
      if (confirmed) await completeSuccessfulPayment();
    } finally {
      setBusy(false);
    }
  }

  async function finishPaymentWhenSettled(q: Quote, silent: boolean, redirectURL = "") {
    const verified = await verifyPaymentWithBackend(q.order_id, redirectURL);
    if (verified) {
      await completeSuccessfulPayment(q);
      return;
    }
    const success = await pollPaymentStatus(q.order_id, 0, silent, paymentPollGeneration.current);
    if (!success) return;
    await completeSuccessfulPayment(q);
  }

  async function verifyPaymentWithBackend(orderId: string, redirectURL = ""): Promise<boolean> {
    if (!token) return false;
    const authToken = token;
    const generation = paymentPollGeneration.current;
    paymentConfirmationIssue.current = "";
    try {
      const parsed = redirectURL ? new URL(redirectURL) : null;
      const transactionId = parsed?.searchParams.get("transaction_id") || "";
      const txRef = parsed?.searchParams.get("tx_ref") || "";
      const response = await fetchWithTimeout(`${API_URL}/api/v1/payments/flutterwave/verify`, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ order_id: orderId, transaction_id: transactionId, tx_ref: txRef })
      });
      const data = await readResponseBody(response);
      if (generation !== paymentPollGeneration.current || sessionTokenRef.current !== authToken) return false;
      if (response.status === 401) {
        await logout();
        return false;
      }
      if (response.status === 409 || response.status === 500 || response.status === 503) {
        paymentConfirmationIssue.current = "We could not finish checking this payment. Your order is saved. Do not pay again. Tap Check payment status, or contact Support.";
        setPaymentState("waiting");
        setPaymentMessage(paymentConfirmationIssue.current);
        return false;
      }
      return response.ok && data?.payment_state === "settled";
    } catch {
      return false;
    }
  }

  async function completeSuccessfulPayment(paidQuote: Quote | null = quote) {
    if (!paidQuote || !token || token !== sessionTokenRef.current) return;
    const confirmationKey = `${token}:${paidQuote.order_id}`;
    if (completedPayments.current.has(confirmationKey)) return;
    completedPayments.current.add(confirmationKey);
    stopPaymentPolling();
    paymentConfirmationIssue.current = "";
    setPaymentState("settled");
    setPaymentMessage("Payment confirmed!");
    const purchased = paidQuote.cart_items || [];
    cartRef.current = removePurchasedItems(cartRef.current, purchased);
    setCart(items => removePurchasedItems(items, purchased));
    if (quoteRef.current?.order_id === paidQuote.order_id) {
      await SecureStore.deleteItemAsync(PENDING_PAYMENT_KEY).catch(() => {});
      if (token !== sessionTokenRef.current) return;
      setQuote(null);
      quoteRef.current = null;
    }
    if (token) await Promise.all([loadNotifications(token), loadXPBalance(token), loadOrders(token)]);
    setActiveTab("track");
    // A paid order is a good moment; the store rating box comes after the "Payment successful" message.
    void import('./components/reviewPrompt').then(m => m.askForReviewAfterHappyMoment(6000)).catch(() => {});
    const remainingGroups = groupCart(cartRef.current).length;
    Alert.alert("Payment successful", remainingGroups
      ? `This order is paid. You still have ${remainingGroups} unpaid ${remainingGroups === 1 ? "group" : "groups"} in your cart. Would you like to pay for the next group?`
      : "Your order is paid. You can see where it is in Track.", remainingGroups
      ? [{text: "View this order", onPress: () => setActiveTab("track")}, {text: "Pay for remaining items", onPress: () => setActiveTab("cart")}]
      : [{text: "View order", onPress: () => setActiveTab("track")}]);
  }

  function stopPaymentPolling() {
    paymentPollGeneration.current += 1;
  }

  async function pollPaymentStatus(orderId: string, attempts = 0, silent = false, generation = paymentPollGeneration.current): Promise<boolean> {
    if (!token) return false;
    if (generation !== paymentPollGeneration.current) return false;
    if (paymentConfirmationIssue.current) {
      setPaymentMessage(paymentConfirmationIssue.current);
      return false;
    }
    const authToken = token;
    try {
      // Webhooks remain authoritative, but periodically re-run the idempotent
      // provider verification so a delayed/missed webhook does not strand checkout.
      if (attempts > 0 && attempts % 3 === 0) {
        const verified = await verifyPaymentWithBackend(orderId);
        if (verified) return true;
        if (generation !== paymentPollGeneration.current || paymentConfirmationIssue.current) return false;
      }
      const r = await fetchWithTimeout(`${API_URL}/api/v1/orders/${orderId}/payment-status`, { cache: "no-store", headers: { Authorization: `Bearer ${authToken}` } });
      if (!r.ok) throw new Error("We could not check");
      const d = await r.json();
      if (generation !== paymentPollGeneration.current || sessionTokenRef.current !== authToken) return false;
      const state = String(d.payment_state || "pending");
      if (state === "settled" || state === "released") {
        setPaymentState("settled"); setPaymentMessage("Payment confirmed!");
        await Promise.all([loadNotifications(token), loadXPBalance(token), loadOrders(token)]);
        return true;
      }
      if (!silent) { setPaymentState("waiting"); setPaymentMessage("We are waiting for your payment to arrive."); }
      if (attempts < 12) {
        await sleep(2500);
        return pollPaymentStatus(orderId, attempts + 1, silent, generation);
      } else {
        if (!silent) { setPaymentState("waiting"); setPaymentMessage("We are still checking your payment. You can leave this page."); }
        return false;
      }
    } catch {
      if (attempts < 12 && generation === paymentPollGeneration.current) {
        await sleep(2500);
        return pollPaymentStatus(orderId, attempts + 1, silent, generation);
      }
      if (!silent) { setPaymentState("waiting"); setPaymentMessage("We are still checking your payment. You can leave this page."); }
      return false;
    }
  }

  async function claimDailyXP(authToken: string | null = token, showFeedback = true) {
    if (!authToken) return;
    if (showFeedback) setBusy(true);
    try {
      const r = await fetch(`${API_URL}/api/v1/xp/daily-login`, { method: "POST", headers: { Authorization: `Bearer ${authToken}` } });
      const d = await readResponseBody(r);
      if (!r.ok) throw new Error(formatHttpError(r, d, "We could not add your daily XP"));
      setXpClaimed(true);
      await Promise.all([loadXPBalance(authToken), loadNotifications(authToken)]);
      if (showFeedback) Alert.alert(d.claimed ? "XP Earned!" : "You already got it today", d.message || "Daily XP");
    } catch (e) {
      if (showFeedback) Alert.alert("Failed", e instanceof Error ? e.message : "We could not add your daily XP");
    } finally {
      if (showFeedback) setBusy(false);
    }
  }

  async function loadXPBalance(authToken: string | null = token) {
    if (!authToken) return;
    const generation = ++xpRequest.current;
    try { const r = await fetchWithTimeout(`${API_URL}/api/v1/xp/balance`, { cache: "no-store", headers: { Authorization: `Bearer ${authToken}` } }); if (r.ok) { const d = await r.json(); if (generation !== xpRequest.current || sessionTokenRef.current !== authToken) return; setXpBalance(d.xp || 0); setXpReserved(d.reserved_xp || 0); setXpEnabled(false); setWithdrawalEnabled(d.withdrawal_enabled === true); } } catch {}
  }

  async function loadOrders(authToken: string | null = token) {
    if (!authToken) return [] as OrderSummary[];
    const generation = ++ordersRequest.current;
    try {
      const r = await fetchWithTimeout(`${API_URL}/api/v1/orders`, { cache: "no-store", headers: { Authorization: `Bearer ${authToken}` } });
      if (r.ok) {
        const data = await r.json(); if (generation !== ordersRequest.current || authToken !== sessionTokenRef.current) return [];
        const ordersList = data.orders || [];
        setOrders(ordersList);
        // Check for orders at "Delivered" stage that need confirmation
        const deliveredOrder = ordersList.find((o: OrderSummary) =>
          o.current_tracking_stage === "Delivered" && o.order_status !== "Completed"
        );
        if (deliveredOrder) setDeliveryConfirmOrder(deliveredOrder);
        else setDeliveryConfirmOrder(null);
        return ordersList as OrderSummary[];
      }
    } catch {}
    return [] as OrderSummary[];
  }

  // ---- Delivery Confirm ----
  async function confirmDelivery(orderId: string) {
    if (!token) return;
    setBusy(true);
    try {
      const r = await fetch(`${API_URL}/api/v1/orders/${orderId}/confirm-receipt`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await readResponseBody(r);
      if (!r.ok) throw new Error(formatHttpError(r, data, "That did not work"));
      setDeliveryConfirmOrder(null);
      Alert.alert("Thank you for confirming", "Thank you. Your first review gives you 1 XP. You can withdraw cash from 1,000 XP.");
      await loadOrders(token);
      await loadNotifications(token);
      void loadXPBalance(token);
    } catch (e) {
      Alert.alert("Failed", e instanceof Error ? e.message : "We could not save this");
    } finally {
      setBusy(false);
    }
  }

  async function loadSupportTickets(cursor = "") {
    if (!token) return;
    const key = `${token}:tickets:${cursor}`;
    if (supportReads.current.get(key) === supportTicketRequest.current) return;
    const seq = ++supportTicketRequest.current;
    supportReads.current.set(key, seq);
    if (!supportTicketsRef.current.length || cursor) setSupportLoading(true);
    let networkApplied=false,hydrated=false;
    if(!cursor&&!supportTicketsRef.current.length)void privateChatStore.get(token,"support:inbox").then(saved=>{if(!networkApplied&&seq===supportTicketRequest.current&&token===sessionTokenRef.current&&!supportTicketsRef.current.length&&Array.isArray(saved?.tickets)){hydrated=true;setSupportTickets(saved.tickets);if(saved.tickets.length)setSupportTicketsKnown(true);setTicketListCursor(saved.cursor||"");}});
    try {
      const {response:r,body:d} = await fetchHistoryJSON(`${API_URL}/api/v1/support/tickets?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, { cache: "no-store", headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) throw new Error(d.message || "Your messages did not load");
      if (seq !== supportTicketRequest.current || token !== sessionTokenRef.current) return;
      networkApplied=true;
      if(!cursor)privateChatStore.put(token,"support:inbox",{tickets:d.tickets||[],cursor:d.next_cursor||""});
      const hadHistory = supportTicketsRef.current.length > 0;
      setSupportTickets(current => {
        const merged = new Map<string, SupportTicket>(); [...current, ...(d.tickets || [])].forEach((ticket: SupportTicket) => merged.set(ticket.id,ticket));
        return [...merged.values()].sort((a,b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
      });
      if (cursor || !hadHistory || hydrated) setTicketListCursor(d.next_cursor || "");
      setSupportError("");
      setSelectedTicket(current => current ? (d.tickets || []).find((ticket: SupportTicket) => ticket.id === current.id) || current : null);
    } catch (error) { if (seq === supportTicketRequest.current && token === sessionTokenRef.current) setSupportError(error instanceof Error ? error.message : "Your messages did not load. Pull down to try again."); }
    finally { if (supportReads.current.get(key) === seq) supportReads.current.delete(key); if (seq === supportTicketRequest.current) { setSupportLoading(false); setSupportTicketsKnown(true); } }
  }

  async function createSupportTicket() {
    if (!token) return;
    if (!supportSubject.trim() || !supportMessage.trim()) {
      Alert.alert("Something is missing", "Write what it is about, and how we can help.");
      return;
    }
    setBusy(true);
    try {
      const r = await fetch(`${API_URL}/api/v1/support/tickets`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ subject: supportSubject.trim(), message: supportMessage.trim() }) });
      if (!r.ok) {
        const payload = await r.json().catch(() => ({}));
        throw new Error(payload?.error || "Your message did not send");
      }
      setSupportSubject(""); setSupportMessage(""); setShowSupportForm(false); Alert.alert("Message sent", "We'll get back to you soon."); await loadSupportTickets();
    } catch (e) { Alert.alert("Failed", e instanceof Error ? e.message : ""); } finally { setBusy(false); }
  }

  async function loadTicketMessages(ticketId: string, cursor = "") {
    if (!token) return;
    const key = `${token}:messages:${ticketId}:${cursor}`;
    if (supportReads.current.get(key) === supportMessageRequest.current) return;
    const seq = ++supportMessageRequest.current;
    supportReads.current.set(key, seq);
    setMessageLoading(true);
    let networkApplied=false,hydrated=false;
    if(!cursor&&!ticketMessagesRef.current.length)void privateChatStore.get(token,"support:"+ticketId).then(saved=>{if(!networkApplied&&seq===supportMessageRequest.current&&token===sessionTokenRef.current&&visibleSupport.current.ticket===ticketId&&!ticketMessagesRef.current.length&&Array.isArray(saved?.messages)){hydrated=true;supportChatHistory.get(token,ticketId);supportChatHistory.put(token,ticketId,saved.messages,saved.cursor||"");setTicketMessages(saved.messages);setSupportCursor(saved.cursor||"");if(saved.status)setSelectedTicket(current=>current?.id===ticketId?{...current,status:saved.status}:current);}});
    try {
      const {response:r,body:d} = await fetchHistoryJSON(`${API_URL}/api/v1/support/tickets/${ticketId}/messages?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, {cache: "no-store", headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) throw new Error(d.message || "This chat did not load");
      if (seq !== supportMessageRequest.current || token !== sessionTokenRef.current) return;
      networkApplied=true;
      if(!cursor)privateChatStore.put(token,"support:"+ticketId,{messages:d.messages||[],cursor:d.next_cursor||"",status:d.ticket_status});
      if (d.ticket_status) setSelectedTicket(current => current?.id === ticketId ? {...current,status:d.ticket_status} : current);
      setTicketMessages(current => {
        if(token!==sessionTokenRef.current || seq!==supportMessageRequest.current)return current;
        const combined = new Map<string, SupportMessage>();
        [...current, ...(d.messages || [])].forEach((message: SupportMessage) => combined.set(message.id || `${message.created_at}:${message.sender_id}:${message.message}`, message));
        const merged=[...combined.values()].sort((a,b) => a.created_at.localeCompare(b.created_at) || String(a.id).localeCompare(String(b.id)));
        const cached=supportChatHistory.get(token,ticketId);
        supportChatHistory.put(token,ticketId,merged,cursor || !cached?.messages.length ? d.next_cursor || "" : cached.cursor);
        return merged;
      });
      if (cursor) setSupportCursor(d.next_cursor || "");
      else if (!ticketMessagesRef.current.length || hydrated) setSupportCursor(d.next_cursor || "");
      const newest = (d.messages || []).at(-1);
      setMessageLoading(false);
      if (newest?.id && visibleSupport.current.tab === "support" && visibleSupport.current.ticket === ticketId && AppState.currentState === "active") {
        const {response:ack,body:read} = await fetchJSONWithTimeout(`${API_URL}/api/v1/support/tickets/${ticketId}/read`, {method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify({message_id:newest.id})});
        if (ack.ok && seq === supportMessageRequest.current && token === sessionTokenRef.current) setSupportTickets(current=>current.map(item=>item.id===ticketId?{...item,unread_count:read.unread_count || 0}:item));
      }
      setSupportError("");
    } catch (error) { if (seq === supportMessageRequest.current && token === sessionTokenRef.current) setSupportError(error instanceof Error ? error.message : "This chat did not load. Pull down to try again."); }
    finally { if (supportReads.current.get(key) === seq) supportReads.current.delete(key); if (seq === supportMessageRequest.current) setMessageLoading(false); }
  }

  async function replyToSupportTicket(text: string) {
    if (!token || !selectedTicket || !text.trim()) return;
    setBusy(true);
    try {
      const response = await fetch(`${API_URL}/api/v1/support/tickets/${selectedTicket.id}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message: text.trim() })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || payload?.message || "Your reply did not send");
      setSelectedTicket(current => current ? { ...current, status: "open" } : current);
      await Promise.all([loadTicketMessages(selectedTicket.id), loadSupportTickets()]);
    } catch (error) {
      Alert.alert("Your reply did not send", error instanceof Error ? error.message : "Please try again.");
      throw error;
    } finally {
      setBusy(false);
    }
  }

  // ---- Profile ----
  async function loadProfile(authToken: string | null = token) {
    if (!authToken) return;
    const generation = ++profileRequest.current;
    try {
      const response = await fetchWithTimeout(`${API_URL}/api/v1/profile`, { cache: "no-store", headers: { Authorization: `Bearer ${authToken}` } });
      const data = await readResponseBody(response);
      if (!response.ok) throw new Error(formatHttpError(response, data, "Your profile did not load"));
      if (generation !== profileRequest.current || authToken !== sessionTokenRef.current) return;
      setProfile(data);
      if (editingProfileRef.current) return;
      setProfileCountryCode(data.country_code || "NG");
      setProfileName(data.full_name || "");
      setProfilePhone(data.phone || "");
      setProfileRegion(data.region || "");
      setProfileAddress(data.address || "");
      setProfileCity(data.city || "");
      setProfileState(data.state || "");
      setProfilePostalCode(data.postal_code || "");
      setProfileDob(data.date_of_birth ? data.date_of_birth.slice(0, 10) : "");
      setProfileAvatar(data.avatar_url || "");
    } catch (error) {
      console.warn("Your profile did not load", error);
    }
  }

  async function saveProfile() {
    if (!token) { Alert.alert("Please sign in again", "You were signed out to keep your account safe."); return; }
    setBusy(true);
    try {
      const body: any = {
        country_code: profileCountryCode,
        full_name: profileName.trim(),
        phone: profilePhone.trim(),
        region: profileRegion.trim(),
        address: profileAddress.trim(),
        city: profileCity.trim(),
        state: profileState.trim(),
        postal_code: profilePostalCode.trim(),
        date_of_birth: profileDob.trim()
      };
      if (profileAvatar.startsWith("https://") || profileAvatar.startsWith("http://")) body.avatar_url = profileAvatar;
      const response = await fetch(`${API_URL}/api/v1/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(catalogCountry ? { "X-Client-Country-Code": catalogCountry } : {}) },
        body: JSON.stringify(body)
      });
      const data = await readResponseBody(response);
      if (!response.ok) throw new Error(formatHttpError(response, data, "We could not save your details"));
      if (deliveryAddressKey(body) !== deliveryAddressKey(profile)) clearPendingPayment();
      Alert.alert("Saved", "Your details have been saved.");
      setEditingProfile(false);
      await loadProfile(token);
    } catch (error) {
      Alert.alert("We could not save your details", error instanceof Error ? error.message : "Please try again");
    } finally {
      setBusy(false);
    }
  }

  // The new picture shows at once with a spinner until it is saved.
  const [avatarUploading, setAvatarUploading] = useState(false);
  async function pickAvatar() {
    if (!token) { Alert.alert("Please sign in again", "You were signed out to keep your account safe."); return; }
    // No crop screen: on small phones Android often closes ATL while it is open and the photo is lost.
    const result = await chooseLibraryMedia({ mediaTypes: ["images"], quality: 0.8 });
    if (result.canceled || !result.assets[0]) return;

    let asset: { uri: string; mimeType?: string | null; fileName?: string | null } = result.assets[0];
    // A small JPEG uploads fast and needs little memory; if shrinking fails the photo goes as it is.
    try { const small = await prepareListingPhoto({ uri: asset.uri, mimeType: asset.mimeType === "image/png" ? "image/png" : "image/jpeg", fileSize: (asset as { fileSize?: number }).fileSize }, 1080); asset = { uri: small.uri, mimeType: small.mimeType, fileName: `avatar-${Date.now()}.${small.mimeType === "image/png" ? "png" : "jpg"}` }; } catch { /* send the photo as it is */ }
    const previousAvatar = profileAvatar;
    const mimeType = asset.mimeType || "image/jpeg";
    const filename = asset.fileName || `avatar-${Date.now()}.jpg`;
    setProfileAvatar(asset.uri);
    setBusy(true); setAvatarUploading(true);
    try {
      const presignResponse = await fetch(`${API_URL}/api/v1/uploads/presign`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ filename, mimeType, scope: "profile" })
      });
      const presign = await readResponseBody(presignResponse);
      if (!presignResponse.ok) throw new Error(formatHttpError(presignResponse, presign, "The photo did not upload"));
      if (!presign.uploadUrl || !(presign.viewUrl || presign.publicUrl)) throw new Error("The photo did not upload");

      const blob = await fetch(asset.uri).then(response => response.blob());
      const uploadResponse = await fetch(presign.uploadUrl, { method: "PUT", headers: { "Content-Type": mimeType }, body: blob });
      if (!uploadResponse.ok) throw new Error(`The photo did not upload (${uploadResponse.status})`);

      const avatarUrl = presign.viewUrl || presign.publicUrl;
      const saveResponse = await fetch(`${API_URL}/api/v1/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(detectedCountryCode ? { "X-Client-Country-Code": detectedCountryCode } : {}) },
        body: JSON.stringify({ avatar_url: avatarUrl })
      });
      const saveData = await readResponseBody(saveResponse);
      if (!saveResponse.ok) throw new Error(formatHttpError(saveResponse, saveData, "We could not save your picture"));
      setProfileAvatar(avatarUrl);
      await loadProfile(token);
    } catch (error) {
      setProfileAvatar(previousAvatar);
      Alert.alert("The photo did not upload", error instanceof Error ? error.message : "Please try again");
    } finally {
      setBusy(false); setAvatarUploading(false);
    }
  }
  const countryNotice = detectedCountryCode && !buyerMarkets.some(market => market.country_code === detectedCountryCode)
    ? `We do not deliver to ${detectedCountryName || detectedCountryCode} yet. Choose another country only if you can receive things there.`
    : "";

  if (stage === "booting") return <LaunchScreen />;
	if (stage === "auth") return <AuthScreen referralCode={referralCode} onReferralCode={setReferralCode} workspaceIntent={workspaceIntent} onWorkspaceIntent={setWorkspaceIntent} mode={authMode} countryCode={catalogCountry} buyerMarkets={buyerMarkets} onCountryChange={setSelectedMarketCountry} busy={busy} googleReady={privyReady && !googleSessionClearing} googleTimedOut={googleInitTimedOut} googleBusy={oauthBusy} noticeText={countryNotice} loginNotice={loginNotice} onCancelLogin={cancelPasswordLogin} onModeChange={mode => { if (oauthBusy) return; cancelPasswordLogin(); if (!authAttempts.current.pending) setAuthMode(mode); }} onSubmit={authenticate} onResend={resendVerification} onForgotPassword={requestPasswordReset} onGoogle={authenticateWithGoogle} />;

  if (stage === 'app' && token && workspaceEntryToken !== token) return <ProviderEntryGate key={token} token={token} intent={workspaceIntent} onResolved={provider => {if (sessionTokenRef.current !== token) return; customerOnlyRef.current = !provider; setWorkspaceEntryToken(token); if (notificationNavigationRequest.current === workspaceEntryNavigation.current.request && !openedFromNotification.current && !pendingNotification.current && !pendingAdvertRef.current) {if(provider)setProviderWorkspaceVisible(true);else setShowCustomerEntryAds(true);}}}/>;

  const LOGO_FULL_HEIGHT = 52;
  const HOME_ACTIONS_WIDTH = 110; // the small Ask badge, the bell and their margins
  const logoHeight = scrollY.interpolate({ inputRange: [0, LOGO_FULL_HEIGHT], outputRange: [LOGO_FULL_HEIGHT, 0], extrapolate: "clamp" });
  const logoOpacity = scrollY.interpolate({ inputRange: [0, LOGO_FULL_HEIGHT], outputRange: [1, 0], extrapolate: "clamp" });

  return (
    <ProfileViewerProvider token={token} onOpenPost={openProfilePost}>
    <View style={[s.safe, { paddingTop: insets.top }]}>
      <StatusBar style={theme.dark ? "light" : "dark"} />

      {!providerWorkspaceVisible && <>
      {providerToolReturn?.token === token && activeTab === 'support' && <Pressable accessibilityRole="button" accessibilityLabel="Back to My business" onPress={returnToProvider} style={{padding: 14, minHeight: 44}}><Text>Back</Text></Pressable>}
      <OfflineBar top={insets.top}/>
      {/* Notification Bell (hidden on the full-screen product page, whose header has its own share button there) */}
      {!selectedProduct && <View style={{ position: "absolute", top: insets.top + 4, right: 12, zIndex: 100,flexDirection:'row',alignItems:'center' }}>
        {token&&<View style={{marginRight:6}}><AskButton compact={activeTab==='home'&&homeCompact} onPress={()=>setAsk({role:'customer',screen:activeTab})}/></View>}
        <NotificationBell count={unreadCount} expanded={showNotifications} onPress={()=>setShowNotifications(value=>!value)}/>
      </View>}
      {showNotifications&&!selectedProduct&&<NotificationPopover top={insets.top+48} items={notifications.slice(0,30).map(n=>({key:String(n.id),title:n.title||'Notification',body:n.body||'',created_at:n.created_at,is_read:!!n.is_read,notification:n}))} unreadCount={unreadCount} onClose={()=>setShowNotifications(false)} onRefresh={()=>void loadNotifications(token)} onMarkAll={()=>void markAllRead()} onOpen={notification=>{void openNotification(notification);}}/>}


      {/* Home header */}
      {activeTab !== "home" && (
        <View style={{ height: 40, paddingHorizontal: 14, justifyContent: "center", backgroundColor: theme.color("#FFFFFF", "backgroundColor") }}>
          <Image source={LOGO} style={{ width: 28, height: 28 }} resizeMode="contain" />
        </View>
      )}
      {activeTab === "home" && (
        <View style={{ backgroundColor: theme.color("#FFFFFF", "backgroundColor"), zIndex: 10 }}>
          <Animated.View style={{ height: logoHeight, opacity: logoOpacity, overflow: "hidden", paddingHorizontal: 14, justifyContent: "center" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Image source={LOGO} style={{ width: 32, height: 32 }} resizeMode="contain" />
              <View>
                <Text style={{ color: theme.color("#191919", "color"), fontSize: 17, fontWeight: "900" }}>ATL Xpres</Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 1 }}>
                  <Ionicons name="location-outline" size={12} color={theme.color("#8C8C8C")} />
                  <Text style={{ color: theme.color("#8C8C8C", "color"), fontSize: 11, fontWeight: "700" }}>Deliver to {catalogCountry}</Text>
                </View>
              </View>
            </View>
          </Animated.View>
          <View style={{ backgroundColor: theme.color("#FFFFFF", "backgroundColor") }}>
            {/* The shrinking logo row already lifts the search bar to the top, beside Ask and the bell: leave them room. */}
            <View style={{ paddingLeft: 14, paddingRight: homeCompact ? HOME_ACTIONS_WIDTH : 14, paddingVertical: 6 }}>
              <View ref={tourTarget('customer','home-search')} collapsable={false} style={{ flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: theme.color("#E8E8E8", "borderColor"), borderRadius: 999, paddingHorizontal: 14, height: 38, backgroundColor: theme.color("#F5F5F5", "backgroundColor") }}>
                <Ionicons name="search" size={18} color={theme.color("#8C8C8C")} />
                <TextInput style={{ flex: 1, color: theme.color("#191919", "color"), fontWeight: "600" }} placeholder="Search products, categories..." placeholderTextColor={theme.color("#8C8C8C")} value={searchQuery} onChangeText={setSearchQuery} />
                {searchQuery.length > 0 && <Pressable onPress={() => setSearchQuery("")}><Ionicons name="close-circle" size={18} color={theme.color("#8C8C8C")} /></Pressable>}
              </View>
            </View>
            <View style={{ paddingBottom: 6, borderBottomWidth: 1, borderColor: theme.color("#EDEDED", "borderColor") }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 8 }}>
                <Pressable accessibilityRole="button" accessibilityLabel="Events: parties, campus events and shows" onPress={() => setEventsView({ open: true })} style={{ height: 32, paddingHorizontal: 14, borderRadius: 999, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#FE2C55" }}>
                  <Ionicons name="calendar" size={14} color="#FFFFFF" />
                  <Text style={{ color: "#FFFFFF", fontWeight: "900", fontSize: 12 }}>Events</Text>
                </Pressable>
                {!!token && <Pressable accessibilityRole="button" accessibilityLabel="Saved adverts" onPress={() => setShowSaved(true)} style={{ height: 32, paddingHorizontal: 14, borderRadius: 999, flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderColor: theme.color("#E8E8E8", "borderColor"), backgroundColor: theme.color("#FFFFFF", "backgroundColor") }}>
                  <Ionicons name="bookmark" size={13} color={theme.color("#C99A00", "color")} />
                  <Text style={{ color: theme.color("#595959", "color"), fontWeight: "800", fontSize: 12 }}>Saved</Text>
                </Pressable>}
                {categories.map(cat => (
                  <Pressable key={cat} style={[{ height: 32, paddingHorizontal: 14, borderRadius: 999, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: theme.color("#E8E8E8", "borderColor"), backgroundColor: theme.color("#FFFFFF", "backgroundColor") }, selectedCategory === cat && { borderColor: theme.color("#FF4747", "borderColor"), backgroundColor: theme.color("#FFF1F1", "backgroundColor") }]} onPress={() => setSelectedCategory(cat)}>
                    <Text style={[{ color: theme.color("#595959", "color"), fontWeight: "800", fontSize: 12 }, selectedCategory === cat && { color: theme.color("#FF4747", "color") }]}>{cat}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
            <View style={{ paddingBottom: 7, borderBottomWidth: 1, borderColor: theme.color("#EDEDED", "borderColor") }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 8 }}>
                {([ ["all", "All products"], ["local", "In your country"], ["international", "Ships from abroad"] ] as const).map(([view, label]) => (
                  <Pressable key={view} style={[{ height: 32, paddingHorizontal: 14, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: theme.color("#F5F5F5", "backgroundColor") }, stockView === view && { backgroundColor: theme.color("#191919", "backgroundColor") }]} onPress={() => { setSelectedCategory("All"); setStockView(view); }}>
                    <Text style={{ color: theme.color(stockView === view ? "#FFFFFF" : "#595959", "color"), fontWeight: "800", fontSize: 12 }}>{label}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </View>
        </View>
      )}

      <DriverPresenceNotice token={token}/>
      <View style={s.content}>
        <RetainedFeedTab key={`products:${token || 'guest'}`} active={activeTab === "home"}>
          <Animated.FlatList data={homeItems} keyExtractor={item => item.slot || item.id} numColumns={homeColumns} initialNumToRender={6} maxToRenderPerBatch={6} windowSize={5}
            contentContainerStyle={[s.productList, { paddingBottom: bottomInset + BOTTOM_NAV_HEIGHT + 16 }]} columnWrapperStyle={s.productRow}
            onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true, listener: (event: any) => {const y = event.nativeEvent.contentOffset.y, compact = y > 8, past = y > 220; if (compact !== homeCompactRef.current) {homeCompactRef.current = compact; setHomeCompact(compact);} if (past !== homeStripRef.current) {homeStripRef.current = past; setHomeStrip(past);}} })} scrollEventThrottle={16}
            refreshControl={<AtlRefreshControl refreshing={refreshing} onRefresh={() => { void refreshAppData(); }} tintColor="#FF4747" />}
            ListHeaderComponent={<>{stockView !== 'international' && savedCatalogKey === `${catalogCountry}|${catalogState}|${catalogCity}` && <Text accessibilityLiveRegion="polite" style={{paddingHorizontal:14,paddingVertical:8,color:theme.color('#66736F')}}>You are seeing saved items. Connect to the internet to see the latest prices.</Text>}<DiscoverySections kind="product" owner={token} country={catalogCountry} state={catalogState} city={catalogCity} search={searchQuery || (selectedCategory === 'All' ? '' : selectedCategory)} active={activeTab === "home"&&!selectedProduct&&!providerWorkspaceVisible&&!showSettings&&!showNotifications&&!showReferrals} onOpen={openDiscoveryCard}/><View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 6, backgroundColor: theme.color("#FFFFFF", "backgroundColor") }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={{ color: theme.color("#191919", "color"), fontSize: 13, fontWeight: "800" }}>{stockView === "international" ? "Ships from abroad" : stockView === "local" ? "In your country" : "All products"}</Text>
                <Text style={{ color: theme.color("#8C8C8C", "color"), fontSize: 12, fontWeight: "700" }}>{internationalLoading && stockView === "international" ? "Loading..." : `${visibleProducts.length} items`}</Text>
              </View>
			</View></>}
            ListEmptyComponent={<View style={s.emptyPanel}><Ionicons name="cube-outline" size={42} color={theme.color("#BFBFBF")} /><Text style={s.emptyPanelTitle}>{stockView === "international" ? (internationalFeed.key !== `${catalogCountry}|${catalogState}|${catalogCity}` || internationalFeed.status === "loading" ? "Loading products..." : internationalFeed.status === "error" ? "The products did not load. Please try again." : "No products for your area yet") : productFeed.key !== `${catalogCountry}|${catalogState}|${catalogCity}` || productFeed.status === "loading" ? "Loading products..." : productFeed.status === "error" ? "The products did not load. Please try again." : "No products for your area yet"}</Text>{(stockView === "international" ? internationalFeed.status === "error" : productFeed.status === "error") && <Pressable onPress={() => stockView === "international" ? setInternationalRefreshVersion(value=>value+1) : void loadProducts(true)}><Text style={{color: theme.color("#FF4747", "color"), padding: 12}}>Try again</Text></Pressable>}</View>}
            renderItem={renderHomeProduct} />
          {homeStrip && activeTab === "home" && <View style={{position: "absolute", top: 0, left: 0, right: 0, backgroundColor: theme.color("#FFFFFF", "backgroundColor")}}><SponsoredStrip owner={token} kind="product" cards={homeAds} search={searchQuery || (selectedCategory === 'All' ? '' : selectedCategory)} active={!selectedProduct && !providerWorkspaceVisible && !showSettings}/></View>}
        </RetainedFeedTab>

        <RetainedFeedTab key={`services:${token || 'guest'}`} active={activeTab === "services"}>
          <MarketplaceScreen panelRequest={servicePanel} onJobLinkHandled={clearJobsLink} initialJobId={jobsLink} key={notificationNavigationKey} token={token} active={activeTab === "services" && !providerWorkspaceVisible} bottomInset={bottomInset} initialMode={serviceInitialMode} initialListingId={discoveryServiceID} onManageListing={manageOwnListing} discoveryActive={activeTab === "services"&&!providerWorkspaceVisible&&!selectedProduct&&!showSettings&&!showNotifications&&!showReferrals} country={catalogCountry} destinationState={catalogState} destinationCity={catalogCity} onOpenProduct={setSelectedProduct} initialConversationId={serviceConversationId} onConversationVisibilityChange={setServiceChatVisible} />
        </RetainedFeedTab>
        {activeTab === "messages" && !providerWorkspaceVisible && token && <CommunityScreen key={`${token}:${notificationNavigationKey}`} token={token} bottomInset={0} initialMode={communityMode} initialConversationId={communityConversationId} initialHallRoomId={communityHallRoomId}/>}

        {activeTab === "cart" && <ScrollView contentContainerStyle={[s.screenPad,{paddingBottom:bottomInset+BOTTOM_NAV_HEIGHT+16}]}>
          <Text style={s.panelTitle}>Contact sellers</Text><Text style={s.muted}>You agree payment with the seller. Open a product and tap "Message seller".</Text>
          {cart.map(item=><Pressable key={item.product.id} style={s.panel} onPress={()=>setSelectedProduct(item.product)}><Text style={s.panelTitle}>{item.product.title}</Text><Text style={s.secondaryButtonText}>Message seller</Text></Pressable>)}
          <Pressable style={s.primaryButton} onPress={()=>setActiveTab("home")}><Text style={s.primaryButtonText}>See products</Text></Pressable>
        </ScrollView>}

        {activeTab === "account" && showPaymentHistory && token && <PaymentHistoryScreen key={token} token={token} bottomInset={bottomInset + BOTTOM_NAV_HEIGHT} onBack={()=>setShowPaymentHistory(false)} onViewOrders={()=>{setShowPaymentHistory(false);setActiveTab("track");void loadOrders(token);}} onConfirmed={async orderId=>{if(quote?.order_id===orderId) await completeSuccessfulPayment();else await Promise.all([loadOrders(token),loadXPBalance(token),loadNotifications(token)]);}}/>}
        {activeTab === "account" && !showPaymentHistory && (
          <KeyboardFrame behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
          {!editingProfile && <View style={{backgroundColor: accountColors.background}}><SponsoredStrip owner={token} active={!showSettings && !providerWorkspaceVisible}/></View>}
          <ScrollView ref={accountScrollRef} alwaysBounceVertical keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"} automaticallyAdjustKeyboardInsets style={{backgroundColor:accountColors.background}} contentContainerStyle={[s.screenPad, { flexGrow: 1, paddingBottom: keyboardVisible ? 180 : bottomInset + BOTTOM_NAV_HEIGHT + 16 }]} refreshControl={<AtlRefreshControl refreshing={refreshing} onRefresh={() => { void refreshAppData(); }} tintColor="#FF4747" />}>
            <View style={[s.accountHero,{backgroundColor:accountColors.surface,borderWidth:1,borderColor:accountColors.line,borderRadius:18}]}>
              <Pressable onPress={pickAvatar} disabled={avatarUploading} accessibilityLabel={avatarUploading ? "Uploading your picture" : "Change profile picture"}>
                {avatarUploading && <View style={{ position: "absolute", zIndex: 2, width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: "#00000066" }}><AtlSpinner color="#FFF" /></View>}
                {profileAvatar ? <Image source={{ uri: profileAvatar }} style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: theme.color("#F0F0F0", "backgroundColor") }} />
                : <View style={[s.accountAvatar,{backgroundColor:accountColors.dark?"#174B39":"#14533D",borderWidth:2,borderColor:accountColors.accent}]}><Text style={{fontSize:25,fontWeight:"700",color:"#FFF"}}>{(profileName||"A").slice(0,1).toUpperCase()}</Text></View>}
              </Pressable>
              <View style={{ flex: 1 }}>
                <View style={{flexDirection:"row",alignItems:"center",gap:7}}><Text preserveTypography style={[s.accountName,{flexShrink:1}]}>{profileName || "ATL Xpres buyer"}</Text>{accountProvider?.token===token && accountProvider.provider.provider_identity && <ProviderBadge identity={accountProvider.provider.provider_identity} size={22}/>}</View>
                <Text style={s.accountMeta}>{profileRegion || "Nigeria"} · {profilePhone || "Add phone"}</Text>
              </View>
              <Pressable accessibilityLabel="Open settings" onPress={()=>setShowSettings(true)} style={{padding:10}}><Ionicons name="settings-outline" size={24} color={theme.color("#12805F")}/></Pressable>
            </View>
            {editingProfile && (
              <View style={s.panel}>
                <Text style={s.panelTitle}>Edit Profile</Text>
                <Pressable onPress={pickAvatar} style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 }}>
                  <Ionicons name="camera-outline" size={24} color={theme.color("#FF4747")} />
                  <Text style={{ color: theme.color("#FF4747", "color"), fontWeight: "700" }}>{avatarUploading ? "Uploading your picture…" : "Change profile picture"}</Text>
                </Pressable>
                <TextInput style={s.input} value={profileName} onChangeText={setProfileName} onFocus={event => revealFocusedInput(accountScrollRef, event.nativeEvent.target)} placeholder="Full name" />
                <TextInput style={s.input} value={profilePhone} onChangeText={setProfilePhone} onFocus={event => revealFocusedInput(accountScrollRef, event.nativeEvent.target)} placeholder="Phone number" keyboardType="phone-pad" />
                <Text style={{ marginBottom: 8, fontWeight: "700", color: theme.color("#30423D", "color") }}>Country where you want delivery</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>{buyerMarkets.map(market => <Pressable key={market.country_code} onPress={() => { if (profileCountryCode !== market.country_code) { setProfileCountryCode(market.country_code); setProfileAddress(""); setProfileCity(""); setProfileState(""); setProfilePostalCode(""); } }} style={[s.secondaryButton, { marginRight: 8, borderColor: theme.color(profileCountryCode === market.country_code ? "#12805F" : "#D0D5DD", "borderColor") }]}><Text style={s.secondaryButtonText}>{market.country_code} · {market.currency_code}</Text></Pressable>)}</ScrollView>
                <TextInput style={s.input} value={profileRegion} onChangeText={setProfileRegion} onFocus={event => revealFocusedInput(accountScrollRef, event.nativeEvent.target)} placeholder="Region" />
                <TextInput style={s.input} value={profileAddress} onChangeText={setProfileAddress} onFocus={event => revealFocusedInput(accountScrollRef, event.nativeEvent.target)} placeholder="Street address" />
                <TextInput style={s.input} value={profileCity} onChangeText={setProfileCity} onFocus={event => revealFocusedInput(accountScrollRef, event.nativeEvent.target)} placeholder="City" />
                <TextInput style={s.input} value={profileState} onChangeText={setProfileState} onFocus={event => revealFocusedInput(accountScrollRef, event.nativeEvent.target)} placeholder="State" />
                <TextInput style={s.input} value={profilePostalCode} onChangeText={setProfilePostalCode} onFocus={event => revealFocusedInput(accountScrollRef, event.nativeEvent.target)} placeholder="Postal code" />
                <TextInput style={s.input} value={profileDob} onChangeText={setProfileDob} onFocus={event => revealFocusedInput(accountScrollRef, event.nativeEvent.target)} placeholder="Date of birth (YYYY-MM-DD)" />
                <View style={{ flexDirection: "row", gap: 10, marginTop: 8 }}>
                  <Pressable style={[s.secondaryButton, { flex: 1 }]} onPress={() => setEditingProfile(false)}><Text style={s.secondaryButtonText}>Cancel</Text></Pressable>
                  <Pressable style={[s.primaryButtonSmall, { flex: 1 }, busy && s.disabled]} onPress={saveProfile} disabled={busy}><Text style={s.primaryButtonText}>{busy ? "..." : "Save"}</Text></Pressable>
                </View>
              </View>
            )}
            <Pressable accessibilityLabel="Open My business" style={s.quickLinkCard} onPress={()=>{setProviderWorkspaceRoute('');setProviderWorkspaceOpens(count=>count+1);setProviderWorkspaceVisible(true);}}><AccountIcon name="storefront-outline"/><View style={s.quickLinkCopy}><Text style={s.quickLinkTitle}>My business / Start selling</Text><Text style={s.quickLinkMeta}>Sell products or offer services with this same account.</Text></View><Ionicons name="chevron-forward" size={18}/></Pressable>
            <Pressable style={s.quickLinkCard} onPress={()=>{setActiveTab('home');replayTour('customer');}}><AccountIcon name="help-circle-outline"/><View style={s.quickLinkCopy}><Text style={s.quickLinkTitle}>Show me around</Text><Text style={s.quickLinkMeta}>A short guide to the app.</Text></View><Ionicons name="chevron-forward" size={18}/></Pressable>
            <Pressable style={s.quickLinkCard} onPress={()=>setShowSaved(true)}><AccountIcon name="bookmark-outline"/><View style={s.quickLinkCopy}><Text style={s.quickLinkTitle}>Saved adverts</Text><Text style={s.quickLinkMeta}>Adverts you saved with the bookmark.</Text></View><Ionicons name="chevron-forward" size={18}/></Pressable>
            <Pressable style={s.quickLinkCard} onPress={()=>setShowReferrals(true)}><AccountIcon name="gift-outline"/><View style={s.quickLinkCopy}><Text style={s.quickLinkTitle}>Invite people and earn XP</Text><Text style={s.quickLinkMeta}>Share your code and see what you have earned.</Text></View><Ionicons name="chevron-forward" size={18}/></Pressable>
            <View onLayout={event=>{rewardsOffset.current=event.nativeEvent.layout.y;}}>{xpReserved>0&&<Text style={s.muted}>{xpReserved} XP kept aside for a payment you have not finished.</Text>}<XPRewardSummary balance={xpBalance} claimed={xpClaimed} busy={busy} onClaim={()=>void claimDailyXP()}/></View>
            {withdrawalEnabled && token && <View style={accountCard}><XPWithdrawalPanel key={token} token={token} balance={xpBalance} onRefresh={()=>loadXPBalance(token)}/></View>}
            <View style={s.quickLinks}>
              {[{ tab: "support" as Tab, label: "Support", icon: "chatbubble-ellipses-outline" as const, meta: "Contact us" }
              ].map(link => (
                <Pressable key={link.tab} style={s.quickLinkCard} onPress={() => setActiveTab(link.tab)}>
                  <AccountIcon name={link.icon}/><View style={s.quickLinkCopy}><Text style={s.quickLinkTitle}>{link.label}</Text><Text style={s.quickLinkMeta}>{link.meta}</Text></View>
                  <Ionicons name="chevron-forward" size={18} color={theme.color("#BFBFBF")} />
                </Pressable>
              ))}
            </View>
          </ScrollView>
          </KeyboardFrame>
        )}

        {activeTab === "track" && (
          <ScrollView ref={trackScrollRef} alwaysBounceVertical contentContainerStyle={[s.screenPad, { flexGrow: 1, paddingBottom: bottomInset + BOTTOM_NAV_HEIGHT + 16 }]} refreshControl={<AtlRefreshControl refreshing={refreshing} onRefresh={() => { void refreshAppData(); }} tintColor="#FF4747" />}>
            <View style={s.panel}><Text style={s.kicker}>Orders</Text><Text style={s.panelTitle}>What you bought and where it is</Text></View>
            {orders.length === 0 ? (
              <View style={s.panel}><Text style={{ color: theme.color("#8C8C8C", "color") }}>No orders found yet. If you just paid, pull down to refresh.</Text></View>
            ) : orders.map(order => {
              const { stages, currentIndex } = trackingProgress(order);
              return (
                <View key={order.id} onLayout={event => { orderOffsetsRef.current[order.id] = event.nativeEvent.layout.y; }} style={[s.panel, focusedOrderId === order.id && { borderWidth: 2, borderColor: theme.color("#FF4747", "borderColor") }]}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={[s.panelTitle, {fontSize: 13, lineHeight: 18}]} numberOfLines={expandedOrderSummaries[order.id] ? undefined : 2}>{order.items_summary || `${order.item_count} item(s)`}</Text>
                      {order.item_count > 1 && <Pressable accessibilityRole="button" accessibilityState={{expanded: !!expandedOrderSummaries[order.id]}} onPress={() => setExpandedOrderSummaries(items => ({...items, [order.id]: !items[order.id]}))} style={{minHeight: 36, justifyContent: "center"}}><Text style={{fontSize: 12, color: theme.color("#FF4747", "color"), fontWeight: "700"}}>{expandedOrderSummaries[order.id] ? "Show less" : `View all ${order.item_count} items`}</Text></Pressable>}
                      <Text style={{ marginTop: 4, color: theme.color("#8C8C8C", "color"), fontSize: 12 }}>{new Date(order.created_at).toLocaleString()}</Text>
                    </View>
                    <Text style={{ color: theme.color(order.order_status === "Paid" ? "#12805F" : "#B54708", "color"), fontWeight: "900" }}>{order.order_status}</Text>
                  </View>
                  <Text style={{ marginTop: 10, color: theme.color("#191919", "color"), fontWeight: "900" }}>{money(order.total_amount, order.currency)}</Text>
                  {!!order.package_label && <Text style={{ marginTop: 4, color: theme.color("#66736F", "color"), fontSize: 12 }}>Package: {order.package_label}</Text>}
                  {!!order.fulfillment && (
                    <View style={{ marginTop: 14, padding: 12, borderRadius: 12, backgroundColor: theme.color("#F3F8F6", "backgroundColor"), borderWidth: 1, borderColor: theme.color("#D9E9E2", "borderColor") }}>
                      <Text style={{ color: theme.color("#66736F", "color"), fontSize: 12, fontWeight: "800" }}>{fulfillmentRouteLabel(order.fulfillment.route)}</Text>
                      <Text style={{ marginTop: 4, color: theme.color("#101817", "color"), fontSize: 16, fontWeight: "900" }}>{readableFulfillmentStatus(order.fulfillment.status)}</Text>
                      {order.fulfillment.route === "merchant_cross_border" && order.seller_funds && order.seller_funds.status !== "settled" && (
                        <View style={{ marginTop: 8 }}>
                          <Text style={{ color: theme.color("#B54708", "color"), fontWeight: "800" }}>
                            {order.seller_funds.status === "failed" || order.seller_funds.status === "reversed" ? "We are checking the seller's payment" : "You have paid - the seller is waiting for their money"}
                          </Text>
                          <Text style={{ marginTop: 4, color: theme.color("#4E625C", "color") }}>You have already paid. The seller will buy and send this order after they get their money. Do not pay again.</Text>
                        </View>
                      )}
                      {!!order.fulfillment.current_location && <Text style={{ marginTop: 4, color: theme.color("#4E625C", "color") }}>Where it is now: {order.fulfillment.current_location}</Text>}
                      {!!order.fulfillment.carrier && <Text style={{ marginTop: 3, color: theme.color("#4E625C", "color") }}>Delivery company: {order.fulfillment.carrier}{order.fulfillment.tracking_number ? ` · ${order.fulfillment.tracking_number}` : ""}</Text>}
                      {!!order.fulfillment.estimated_delivery_at && <Text style={{ marginTop: 3, color: theme.color("#4E625C", "color") }}>Should arrive: {new Date(order.fulfillment.estimated_delivery_at).toLocaleDateString()}</Text>}
                    </View>
                  )}
                  <View style={[s.timeline, { marginTop: 16 }]}>{stages.map((stageName, index) => {
                    const done = index <= currentIndex;
                    return (<View key={stageName} style={s.timelineItem}>
                      <View style={[s.dot, done && s.doneDot]} />
                      {index !== stages.length - 1 && <View style={[s.line, done && s.doneLine]} />}
                      <View style={s.timelineText}><Text style={s.timelineTitle}>{stageName}</Text>{index === currentIndex && <Text style={{ color: theme.color("#12805F", "color"), fontSize: 12, fontWeight: "800" }}>Where it is now</Text>}</View>
                    </View>);
                  })}</View>
                  {deliveryConfirmOrder?.id === order.id && (
                    <View style={{ marginTop: 16, padding: 14, borderRadius: 12, backgroundColor: theme.color("#FFF5F5", "backgroundColor"), borderWidth: 1, borderColor: theme.color("#FFD6D6", "borderColor") }}>
                      <Text style={{ fontSize: 16, fontWeight: "900", color: theme.color("#191919", "color") }}>Did you get this package?</Text>
                      <Text style={{ marginTop: 6, color: theme.color("#595959", "color"), lineHeight: 19 }}>Tap yes only after you have the package and have checked it. After that, you can write a review and get your reward.</Text>
                      <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
                        <Pressable style={{ flex: 1, padding: 12, borderRadius: 10, backgroundColor: theme.color("#FFFFFF", "backgroundColor"), alignItems: "center" }} onPress={() => {
                          setSupportSubject("Delivery problem");
                          setSupportMessage(`I did not receive my order ${order.id}. Please help.`);
                          setActiveTab("support");
                        }}>
                          <Text style={{ fontWeight: "800", color: theme.color("#595959", "color") }}>Not received</Text>
                        </Pressable>
                        <Pressable style={[s.primaryButtonSmall, { flex: 1 }, busy && s.disabled]} onPress={() => confirmDelivery(order.id)} disabled={busy}>
                          <Text style={s.primaryButtonText}>{busy ? "Confirming…" : "Yes, received!"}</Text>
                        </Pressable>
                      </View>
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>
        )}

        {activeTab === "support" && (
          selectedTicket ? <SupportConversation token={token || ""} ticket={selectedTicket} messages={ticketMessages} error={supportError} busy={busy} loading={messageLoading} hasEarlier={!!supportCursor} onEarlier={() => { if (!messageLoading) void loadTicketMessages(selectedTicket.id, supportCursor); }} onClose={() => { supportMessageRequest.current++; setSelectedTicket(null); setTicketMessages([]); setSupportCursor(""); }} onSend={replyToSupportTicket} onRefresh={() => { void loadTicketMessages(selectedTicket.id); }} /> : <KeyboardFrame behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
          <ScrollView
            ref={supportScrollRef}
            alwaysBounceVertical
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={[s.screenPad, { flexGrow: 1, paddingBottom: keyboardVisible ? 180 : bottomInset + BOTTOM_NAV_HEIGHT + 16 }]}
            refreshControl={<AtlRefreshControl refreshing={refreshing} onRefresh={() => { void refreshAppData(true); }} tintColor="#FF4747" />}
          >
              <View>
                <View style={s.panel}>
                  <Text style={s.panelTitle}>Your chats</Text>
                  <Pressable style={[s.primaryButtonSmall, {marginVertical: 10}]} onPress={() => setShowSupportForm(true)}><Text style={s.primaryButtonText}>New chat</Text></Pressable>
                  {supportError ? <Text style={{color: theme.color("#B42318", "color")}}>{supportError}</Text> : null}
                  {/* The loader only stands in for an empty list; it never sits above tickets and then jumps away. */}
                  {supportTickets.length === 0 && !supportError && (supportLoading || (!!token && !supportTicketsKnown)) ? <AtlSpinner color={theme.color("#FF4747")} /> : null}
                  {supportTickets.length === 0 && (supportLoading || (!!token && !supportTicketsKnown)) ? null : supportTickets.length === 0 && !supportError ? <Text style={{ color: theme.color("#8C8C8C", "color"), marginTop: 8 }}>No messages yet.</Text>
                  : supportTickets.map(ticket => (
                    <Pressable key={ticket.id} style={[s.quickLinkCard, !!ticket.unread_count && {borderLeftWidth:4,borderLeftColor:theme.color("#FF4747")}]} onPress={async () => { const cached=supportChatHistory.get(token || "",ticket.id);setTicketMessages(cached?.messages || []); setSupportCursor(cached?.cursor || ""); setSupportError(""); setSelectedTicket(ticket); }}>
                      <View style={s.quickLinkCopy}><Text style={s.quickLinkTitle}>{ticket.subject}</Text>{!!ticket.unread_count && <Text style={{color:theme.color("#FF4747"),fontWeight:"800",fontSize:12}}>{ticket.unread_count} unread</Text>}<Text style={s.quickLinkMeta}>{ticket.status} · {new Date(ticket.created_at).toLocaleDateString()}</Text></View>
                      <Ionicons name="chevron-forward" size={18} color={theme.color("#BFBFBF")} />
                    </Pressable>
                  ))}
                  {!!ticketListCursor && <Pressable disabled={supportLoading} onPress={() => { void loadSupportTickets(ticketListCursor); }} style={s.secondaryButton}><Text style={s.secondaryButtonText}>Show older chats</Text></Pressable>}
                </View>
                {(showSupportForm || !!supportSubject || !!supportMessage) && (
                <View style={s.panel}>
                  <Text style={s.kicker}>Support</Text><Text style={s.panelTitle}>Send us a message</Text>
                  <TextInput ref={supportSubjectRef} style={s.input} value={supportSubject} onChangeText={setSupportSubject} onFocus={() => revealInput(supportScrollRef, supportSubjectRef, 88)} placeholder="What is it about?" />
                  <TextInput
                    ref={supportMessageRef}
                    style={s.supportMessageInput}
                    value={supportMessage}
                    onChangeText={setSupportMessage}
                    onFocus={() => revealInput(supportScrollRef, supportMessageRef, 112)}
                    placeholder="Tell us what happened..."
                    multiline
                    textAlignVertical="top"
                    scrollEnabled
                    returnKeyType="default"
                  />
                  <Pressable style={[s.supportSubmitButton, busy && s.disabled]} onPress={createSupportTicket} disabled={busy}>
                    <Text style={s.supportSubmitButtonText}>{busy ? "Sending..." : "Send"}</Text>
                  </Pressable>
                </View>
                )}
              </View>
          </ScrollView>
          </KeyboardFrame>
        )}
      </View>

      {!keyboardVisible&&!serviceChatVisible&&token&&['home','services','account'].includes(activeTab)&&!selectedProduct&&<TownHallBubble token={token} bottomInset={bottomInset} onOpen={()=>{setCommunityMode('town-hall');setCommunityConversationId('');setCommunityHallRoomId('');setNotificationNavigationKey(value=>value+1);setActiveTab('messages')}}/>}
      {!keyboardVisible && <View style={[s.bottomNavWrap, { paddingBottom: bottomInset }]}>
        <View style={s.bottomNav}>
          {NAV_ITEMS.map(item => { const active = activeTab === item.key; const badge = item.key === "cart" && totals.items > 0 ? totals.items : 0; return (
			<Pressable key={item.key} ref={tourTarget('customer','tab-'+item.key)} collapsable={false} style={s.bottomNavItem} onPress={() => { setActiveTab(item.key); }}>
              <View style={s.bottomNavIconWrap}>{item.key === "account" && profileAvatar ? <Image source={{ uri: profileAvatar }} style={{ width: 24, height: 24, borderRadius: 12, borderWidth: active ? 2 : 0, borderColor: theme.color("#FF4747", "borderColor"), backgroundColor: theme.color("#F0F0F0", "backgroundColor") }} /> : <Ionicons name={active ? item.activeIcon : item.icon} size={22} color={(active?accountColors.accent:accountColors.muted)} />}{badge > 0 && <View style={s.bottomNavBadge}><Text style={s.bottomNavBadgeText}>{badge > 99 ? "99+" : badge}</Text></View>}</View>
              <Text style={[s.bottomNavLabel, active && [s.bottomNavLabelActive,{color:accountColors.accent}]]}>{item.label}</Text>
            </Pressable>
          ); })}
        </View>
      </View>}

      {/* Delivery Confirm Modal */}
      {false && deliveryConfirmOrder && (
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: theme.color("rgba(0,0,0,0.5)", "backgroundColor"), justifyContent: "center", alignItems: "center", zIndex: 200, padding: 24 }}>
          <View style={{ backgroundColor: theme.color("#FFFFFF", "backgroundColor"), borderRadius: 16, padding: 24, width: "100%", maxWidth: 340 }}>
            <View style={{ alignItems: "center", marginBottom: 16 }}>
              <Ionicons name="checkmark-circle" size={48} color={theme.color("#12805F")} />
            </View>
            <Text style={{ fontSize: 18, fontWeight: "900", textAlign: "center", color: theme.color("#191919", "color") }}>Did your package arrive?</Text>
            <Text style={{ marginTop: 8, fontSize: 14, color: theme.color("#595959", "color"), textAlign: "center", lineHeight: 20 }}>
              Did you get your package? After you confirm, you can write a review. Your first review gives you 1 XP. You can withdraw cash from 1,000 XP.
            </Text>
            <View style={{ flexDirection: "row", gap: 10, marginTop: 20 }}>
              <Pressable
                style={{ flex: 1, padding: 14, borderRadius: 10, backgroundColor: theme.color("#F5F5F5", "backgroundColor"), alignItems: "center" }}
                onPress={() => {
                  setDeliveryConfirmOrder(null);
                  setSupportSubject("Delivery problem");
                  setSupportMessage(`I did not receive my order ${deliveryConfirmOrder!.id}. Please help.`);
                  setActiveTab("support");
                }}
              >
                <Text style={{ fontWeight: "800", color: theme.color("#595959", "color") }}>Not received</Text>
              </Pressable>
              <Pressable
                style={[s.primaryButtonSmall, { flex: 1 }, busy && s.disabled]}
                onPress={() => confirmDelivery(deliveryConfirmOrder!.id)}
                disabled={busy}
              >
                <Text style={s.primaryButtonText}>{busy ? "..." : "Yes, received!"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}



      </>}
      {!providerWorkspaceVisible && selectedProduct && <ProductDetailScreen key={selectedProduct.id + (token || '')} getCartQuantity={getCartQuantity} product={selectedProduct} destination={{ country_code: catalogCountry, state: catalogState, city: catalogCity }} token={token} cartQuantity={getCartQuantity(selectedProduct.sku)} onClose={() => setSelectedProduct(null)} onAdd={addToCart} onRemove={removeFromCart} onProductChange={updateProductSnapshot} onSelectProduct={setSelectedProduct} onOpenService={openDiscoveryService} onManageListing={manageOwnListing} />}
      {ask&&token&&<AskATL token={token} role={ask.role} screen={ask.screen} onClose={()=>setAsk(null)} onGo={target=>askGoLatest.current(target)}/>}
      <SponsoredViewerHost token={token} active={stage==='app'&&!providerWorkspaceVisible&&!showSettings} onOpenSaved={()=>setShowSaved(true)}/>
      {advertOpening&&<View accessibilityLiveRegion="polite" style={{position:'absolute',top:0,left:0,right:0,bottom:0,zIndex:1000,elevation:1000,alignItems:'center',justifyContent:'center',gap:12,backgroundColor:theme.color('#FFFFFF','backgroundColor')}}><AtlLetters size={36} color="#0F7B5C"/><Text style={{fontWeight:'700',color:theme.color('#1F2A27')}}>Opening the advert…</Text></View>}
      <Modal visible={showSettings} animationType="slide" onRequestClose={returnToProvider}><View style={{flex:1,paddingTop:insets.top,backgroundColor:accountColors.background}}>
        <View style={{flexDirection:'row',alignItems:'center',padding:12,gap:12}}><Pressable onPress={returnToProvider} accessibilityLabel="Close settings" style={{padding:10}}><Ionicons name="arrow-back" size={24} color={accountColors.text}/></Pressable><Ionicons name="settings-outline" size={24} color={accountColors.accent}/><Text preserveTypography style={{fontSize:22,fontWeight:'700'}}>Settings</Text></View>
        <ScrollView contentContainerStyle={{padding:16,paddingBottom:insets.bottom+24}}>
          <Pressable style={[s.quickLinkCard,{marginBottom:12}]} onPress={()=>{setProviderToolReturn(null);setShowSettings(false);setShowPaymentHistory(false);setActiveTab('account');setEditingProfile(true);}}><AccountIcon name="person-outline"/><Text style={{flex:1,fontWeight:'700'}}>Change my details</Text><Ionicons name="chevron-forward" size={18} color={accountColors.text}/></Pressable>
          <View style={accountCard}><AccountSectionHeading icon="color-palette-outline" title="Light or dark" subtitle="Choose how the app looks, or let it follow your phone."/><View accessibilityRole="radiogroup" style={{flexDirection:'row',gap:8}}>{(['system','light','dark'] as const).map(choice=><Pressable key={choice} accessibilityRole="radio" accessibilityState={{checked:theme.preference===choice}} accessibilityLabel={choice+' appearance'} onPress={()=>theme.setPreference(choice)} style={[accountDesign.themeTile,{backgroundColor:theme.preference===choice?accountColors.soft:accountColors.background,borderColor:theme.preference===choice?accountColors.accent:accountColors.line}]}><Ionicons name={choice==='system'?'desktop-outline':choice==='light'?'sunny-outline':'moon-outline'} size={25} color={accountColors.text}/><Text style={{fontSize:12,fontWeight:'600'}}>{choice[0].toUpperCase()+choice.slice(1)}</Text>{theme.preference===choice&&<Ionicons name="checkmark-circle" size={16} color={accountColors.accent} style={{position:'absolute',top:6,right:6}}/>}</Pressable>)}</View></View>
          <View style={accountCard}><View style={{flexDirection:'row',alignItems:'center',gap:10}}><View style={{flex:1}}><AccountSectionHeading icon="notifications-outline" title="Notification sound" subtitle="Make a sound for messages, orders and other updates."/></View><Switch accessibilityLabel="Notification sound" value={soundEnabled} trackColor={{false:accountColors.line,true:'#087B58'}} thumbColor="#FFFFFF" onValueChange={()=>void toggleNotificationSound()}/></View>
            <Pressable accessibilityRole="button" disabled={notificationTestBusy || !token} onPress={()=>void sendNotificationTest()} style={[accountDesign.action,{backgroundColor:accountColors.soft,borderColor:accountColors.line,opacity:notificationTestBusy?.5:1}]}><Text>{notificationTestBusy ? 'Sending test...' : 'Test notifications on this phone'}</Text></Pressable>{!!notificationStatus&&<View style={[accountDesign.action,{backgroundColor:accountColors.soft,borderColor:accountColors.line}]}><Text accessibilityRole="alert" style={[accountDesign.caption,{color:accountColors.text,flex:1}]}>{notificationStatus}</Text></View>}
            {token && notificationTestId && <NativeNotificationDiagnostics key={`${token}:${notificationTestId}`} token={token} notificationId={notificationTestId} received={notificationTestReceivedId === notificationTestId}/>}
            <Pressable style={[accountDesign.action,{backgroundColor:accountColors.background,borderColor:accountColors.line}]} onPress={()=>void Linking.openSettings().catch(()=>Alert.alert('Phone settings','Open your phone Settings. Tap Apps, then Atl, then Notifications. Turn on sound for Messages and updates.'))}><Ionicons name="phone-portrait-outline" size={21} color={accountColors.text}/><Text style={{flex:1,fontWeight:'600'}}>Phone settings</Text><Ionicons name="open-outline" size={18} color={accountColors.text}/></Pressable><Text style={[accountDesign.body,{color:accountColors.muted}]}>Allow notifications for ATL Xpres and turn on sound for Messages and updates. Check that your volume is up and Do Not Disturb is off.</Text></View>
          <View style={accountCard}><AccountSectionHeading icon="shield-checkmark-outline" title="Privacy" subtitle="Your recent chats are kept safely on this phone so they open fast. They are removed from this phone when you sign out."/>{token&&<ReadReceiptSetting token={token} active={showSettings}/>}<Pressable style={[accountDesign.action,{borderColor:accountColors.danger,backgroundColor:accountColors.dark?'#382329':'#FFF0F1'}]} onPress={()=>{if(token)void privateChatStore.clear(token,false).then(()=>Alert.alert('Chats removed from this phone','Your messages are not lost. They will load again.'));}}><Ionicons name="trash-outline" size={20} color={accountColors.danger}/><Text style={{fontWeight:'700',color:accountColors.danger}}>Remove chats from this phone</Text></Pressable></View>
          <Pressable accessibilityRole="link" style={[accountDesign.action,{borderColor:accountColors.line}]} onPress={()=>void Linking.openURL('https://atlxpres.com/privacy.html').catch(()=>Alert.alert('The privacy policy did not open','Please try again or contact Support.'))}><Text>Privacy policy</Text></Pressable>
          {token && <AccountDeletionRequest key={token} token={token} onOpenSupport={()=>{setProviderToolReturn(null);setShowSettings(false);setSelectedTicket(null);setTicketMessages([]);setSupportCursor('');setActiveTab('support');}}/>}
          <Pressable style={[accountDesign.action,{borderColor:accountColors.danger,backgroundColor:accountColors.dark?'#382329':'#FFF0F1'}]} onPress={()=>{setShowSettings(false);void logout();}}><Ionicons name="log-out-outline" size={21} color={accountColors.danger}/><Text style={{fontWeight:'700',color:accountColors.danger}}>Sign out</Text></Pressable>
        </ScrollView></View></Modal>
      {token&&<ProductTour key={`tour:${token}`} kind="customer" token={token} ready={stage==='app'&&activeTab==='home'&&!providerWorkspaceVisible&&!showCustomerEntryAds&&!selectedProduct&&!keyboardVisible}/>}
      {token&&(providerWorkspaceVisible||showCustomerEntryAds)&&<CustomerEntryCover/>}
      {/* Events open in their own pop-up. If My business opens after it (a shared event link tapped
          while the app was starting), Android puts the business pop-up on top and the event's video
          plays unseen behind it. Reopening the event when My business appears keeps it in front. */}
      {eventsView.open&&<EventsViewer key={`${eventsView.id||'all'}:${providerWorkspaceVisible?'business':'customer'}`} token={token} visible initialEventId={eventsView.id} onClose={()=>setEventsView({open:false})}/>}
      {providerWorkspaceVisible&&token&&<ProviderWorkspace key={`${token}:${providerWorkspaceOpens}`} onAsk={role=>setAsk({role,screen:'my business'})} token={token} notificationUnreadCount={unreadCount} onNotificationReadAll={()=>{void loadNotifications(token);}} route={providerWorkspaceRoute} onOpenNotification={notification=>{void openNotification(notification);}} onClose={()=>{setProviderWorkspaceVisible(false);setActiveTab('home');setShowCustomerEntryAds(true);void loadProfile(token);}} onSignedOut={()=>void logout()} onOpenSettings={()=>{setProviderToolReturn({token,route:'view=more'});setProviderWorkspaceVisible(false);setActiveTab('account');setShowSettings(true);}} onOpenSupport={ticketId=>{setProviderToolReturn({token,route:'view=more'});void openNotification({notification_type:'ticket_reply',ticket_id:ticketId});}}/>}
      {!providerWorkspaceVisible&&token&&showCustomerEntryAds&&<CustomerEntryAds key={token} token={token} market={{country:catalogCountry,state:catalogState,city:catalogCity}} onClose={()=>setShowCustomerEntryAds(false)} onDetails={openDiscoveryCard}/>}
      {showSaved&&token&&<SavedAdverts key={token} token={token} onClose={()=>setShowSaved(false)} onOpen={item=>{setShowSaved(false);openDiscoveryCard({kind:item.kind,id:item.id,provider_id:item.provider_id,provider_name:item.provider_name,title:item.title,categories:[],city:item.city,image_urls:item.image_urls||[],price:item.price,currency:item.currency,placement:'similar',receipt:''});}}/>}
      {showReferrals&&token&&<NativeReferrals key={token} token={token} onClose={()=>setShowReferrals(false)} onOpenXP={()=>{setShowReferrals(false);void openNotification({notification_type:"xp_earned"});}}/>}
    </View>
    </ProfileViewerProvider>
  );
}
