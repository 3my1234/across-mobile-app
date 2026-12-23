import {paced} from './serverPace';
import {JobsScreen} from './JobsScreen';
import {KeyboardScrollView as ScrollView,KeyboardFlatList as FlatList} from './KeyboardScroll';
import {useBusinessContact} from './useBusinessContact';
import {DiscoverySections} from './DiscoverySections';
import {SponsoredStrip} from './SponsoredStrip';
import {openDiscovery,recordDiscoveryDetail,recordDiscoveryContact} from './discoveryClient';
import type {Product} from './types';
import {ListingMediaGallery} from "./ListingMediaGallery";
import {NearbyDrivers} from './NearbyDrivers';
import * as Notifications from 'expo-notifications';
import {subscribeRealtime} from './realtimeClient';
import type {ChatLocation} from './chatLocation';
import {ProviderProfileHeader, ProviderIdentity, ProviderIdentityData} from "./ProviderIdentity";
import {providerChatHistory} from "./chatHistoryCache";
import { KeyboardFrame } from "./KeyboardFrame";
import { useTheme, useThemedStyles, ThemedText as Text, ThemedTextInput as TextInput } from "./ThemeProvider";
import {mergeChatMessages} from "./chatImages";
import {isFlightService,FlightRequest} from './flightCards';
import {FLIGHTS_COMING_SOON,useFlightsOpen} from './features';
import {ServiceReviewForm} from './ServiceReviewForm';
import {FlightSearch} from './FlightSearch';
import { ProviderConversation } from "./ProviderConversation";
import { servicePriceLabel } from "./servicePricing";
import { ReviewStars } from "./ReviewStars";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {AppState,Alert,Linking,Platform,Pressable,StyleSheet,useWindowDimensions,View} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { API_URL, BOTTOM_NAV_HEIGHT } from "./config";
import { ResilientImage } from "./ResilientImage";
import { ServiceReviews } from "./ServiceReviews";
import { fetchWithTimeout, fetchJSONWithTimeout, fetchHistoryJSON } from "./utils";
import { freshCatalogURL, useCatalogFreshness } from "./catalogFreshness";
import { filterNearbySnapshot, readCachedContact, readNearbySnapshot, writeCachedContact, writeNearbySnapshot } from "./nearbyCache";
import {AtlRefreshControl,AtlSpinner} from './AtlLoader';
import {ZoomList} from './PinchZoom';

type Listing = {
  id: string;
  provider_id?: string;
  listing_type: string;
  title: string;
  description: string;
  category: string;
  address_line?: string;
  city: string;
  state: string;
  price: number | null;
  currency_code: string;
  country_code?: string;
  pricing_unit: string;
  provider_name: string;
  provider_identity?: ProviderIdentityData;
  media_urls: string[];
  contact_available?: boolean;
  attributes?: { video_urls?: string[]; price_mode?: string; price_notes?: string; includes?: string[]; working_hours?: string };
  service_radius_km?: number | null;
  direct_booking: boolean;
  safety_warning?: string;
  distance_km?: number;
  is_available_now?: boolean;
  is_mobile_service?: boolean;
  review_count?: number;
  average_rating?: number;
};

type Slot = { id: string; starts_at: string; ends_at: string; remaining: number };
type BuyerRequest = {
  id: string;
  request_type: string;
  listing_id: string;
  status: string;
  starts_at?: string | null;
  listing_title: string;
  listing_type: string;
  review_rating?: number | null;
  review_text?: string | null;
  provider_name: string;
  provider_identity?: ProviderIdentityData;
  message?: string;
  party_size?: number;
  created_at: string;
};
type Conversation = {
  id: string;
  listing_id: string;
  product_id?: string;
  listing_title: string;
  counterpart_name: string;
  provider_identity?: ProviderIdentityData;
  status: string;
  last_message: string;
  last_message_at: string;
  unread_count: number;
  subscription_active: boolean;
  flight?: boolean;
};
type ConversationMessage = {
  location?:ChatLocation|null;
  id: string;
  sender_type: "buyer" | "provider";
  body: string;
  media_urls?:string[];
  flight_request?:FlightRequest|null;
  created_at: string;
};

const LISTING_TYPES = [
  { key: "", label: "All" },
  { key: "hotel", label: "Hotels" },
  { key: "short_let", label: "Short lets" },
  { key: "car_rental", label: "Car rentals" },
  { key: "car_wash", label: "Car wash" },
  { key: "mechanic", label: "Mechanics" },
  { key: "plumber", label: "Plumbers" },
  { key: "carpenter", label: "Carpenters" },
  { key: "fuel_station", label: "Fuel stations" },
  { key: "food_vendor", label: "Food vendors" },
  { key: "artisan", label: "Other artisans" },
  { key: "shop_rental", label: "Shops" },
  { key: "property", label: "Property" },
  { key: "land", label: "Land" }
];


function apiMessage(body: any, fallback: string) {
  return String(body?.message || body?.error || fallback);
}

function bookingQuantityCopy(listingType: string) {
  if (listingType === "hotel" || listingType === "short_let") return { label: "Number of guests", help: "How many people will stay?", unit: "guest" };
  if (["car_rental", "car_wash", "mechanic"].includes(listingType)) return { label: "Number of vehicles", help: "How many vehicles is this booking for?", unit: "vehicle" };
  return { label: "Number of people receiving this service", help: "Enter 1 when booking only for yourself. This is not the number of days.", unit: "person" };
}

export function MarketplaceScreen({ token, active=true, bottomInset = 0, initialMode = "explore",initialConversationId="",initialListingId="",country="NG",destinationState="",destinationCity="",discoveryActive=true,onOpenProduct,onManageListing,onConversationVisibilityChange,initialJobId="",onJobLinkHandled,panelRequest }: {panelRequest?:{panel:'drivers'|'jobs';n:number}; token: string | null; active?:boolean; bottomInset?: number; initialMode?: "explore" | "requests" | "messages";initialConversationId?:string;initialListingId?:string;country?:string;destinationState?:string;destinationCity?:string;discoveryActive?:boolean;initialJobId?:string;onJobLinkHandled?:()=>void;onOpenProduct?:(product:Product)=>void;onManageListing?:(kind:'product'|'service',id:string)=>void;onConversationVisibilityChange?:(visible:boolean)=>void }) {
  const theme = useTheme();
  const styles = useThemedStyles(baseStyles);
  const { width: viewportWidth } = useWindowDimensions();
  const [showDrivers,setShowDrivers]=useState(false);
  // Ask ATL can open "Drivers nearby" or "Jobs" directly.
  useEffect(()=>{if(!panelRequest||!token)return;if(panelRequest.panel==='drivers')setShowDrivers(true);else setShowJobs(true);},[panelRequest?.n]);
  const [openingDriver,setOpeningDriver]=useState(false);
  const [showFlights,setShowFlights]=useState(false);
  // Flights wait for the flight approval; the server switch opens them without a new build.
  const flightsOpen=useFlightsOpen();
  const [reviewVersion,setReviewVersion]=useState(0);
  const [showJobs,setShowJobs]=useState(!!initialJobId),[jobLinkTarget,setJobLinkTarget]=useState(initialJobId),[jobConversation,setJobConversation]=useState('');
  useEffect(()=>{if(initialJobId){setJobLinkTarget(initialJobId);setShowJobs(true);onJobLinkHandled?.();}},[initialJobId]);
  const [mode, setMode] = useState<"explore" | "requests" | "messages">(initialMode);
  const [items, setItems] = useState<Listing[]>([]);
  const [requests, setRequests] = useState<BuyerRequest[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const conversationsRef = useRef(conversations); conversationsRef.current = conversations;
  const [conversationListCursor, setConversationListCursor] = useState("");
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [realtimeReady,setRealtimeReady]=useState(false);
  const [conversationMessages, setConversationMessages] = useState<ConversationMessage[]>([]);
  const [conversationCursor, setConversationCursor] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState("");
  const chatBusy = useRef(false);
  const chatOpening = useRef(false);
  const [openingChat, setOpeningChat] = useState(false);
  const threadETags=useRef(new Map<string,string>());
  const threadRequest = useRef(0);
  const threadInFlight = useRef(false);
  const chatActor = useRef(token); chatActor.current = token;
  useEffect(()=>{onConversationVisibilityChange?.(active && !!selectedConversation);return()=>onConversationVisibilityChange?.(false);},[active,!!selectedConversation,onConversationVisibilityChange]);
  const threadLoader = useRef(loadConversationMessages); threadLoader.current = loadConversationMessages;
  const requestsGeneration = useRef(0);
  const conversationsGeneration = useRef(0);
  const conversationsRead = useRef<{actor: string | null; generation: number} | null>(null);
  const conversationRef = useRef(selectedConversation); conversationRef.current = selectedConversation;
  const [selected, setSelected] = useState<Listing | null>(null);
  const contactAccess=useBusinessContact(token,active ? selected?.provider_id||selected?.provider_identity?.id : undefined);
 const initialListingHandled=useRef(''),initialConversationHandled=useRef('');
 const discoveryListingRead=useRef(0),discoveryVisible=useRef(discoveryActive);discoveryVisible.current=discoveryActive;
 async function openDiscoveryService(id:string){const request=++discoveryListingRead.current,actor=token;try{const {response,body}=await fetchJSONWithTimeout(`${API_URL}/api/v1/marketplace/listings/${encodeURIComponent(id)}`);if(request!==discoveryListingRead.current||chatActor.current!==actor||!discoveryVisible.current)return;if(!response.ok||body.id!==id)throw Error('This service is not available');await openListing(body);}catch{if(request===discoveryListingRead.current&&chatActor.current===actor)Alert.alert('This service is not available','Refresh and choose another one.');}}
 useEffect(()=>{if(!active)return;if(initialListingId && initialListingId!==initialListingHandled.current){initialListingHandled.current=initialListingId;void openDiscoveryService(initialListingId);}if(!initialListingId)initialListingHandled.current='';return()=>{discoveryListingRead.current++;};},[active,initialListingId,token]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [type, setType] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const listingsLoadedAt = useRef({key:"",at:0});
  const [listingFeed, setListingFeed] = useState<{key:string;status:"loading"|"ready"|"error"}>({key:"",status:"loading"});
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // Three small tiles across (two on very narrow phones), like Home. Once the sponsored
  // carousel has scrolled away, a slim sponsored line stays at the top of the list.
  const serviceColumns = viewportWidth < 330 ? 2 : 3;
  const [serviceStrip, setServiceStrip] = useState(false);
  const serviceStripRef = useRef(false);
  const [listingCursor, setListingCursor] = useState("");
  const [requestCursor, setRequestCursor] = useState("");
  const [error, setError] = useState("");
  const [requestMessage, setRequestMessage] = useState("");
  const [partySize, setPartySize] = useState("1");
  const [slotId, setSlotId] = useState("");
  const [safetyAcknowledged, setSafetyAcknowledged] = useState(false);
  const [contact, setContact] = useState<{ email?: string; phone?: string } | null>(null);
  const [nearby, setNearby] = useState<{ latitude: number; longitude: number; accuracy?: number; label?: string } | null>(null);
  const [locationRequested, setLocationRequested] = useState(false);

  const [cacheNotice, setCacheNotice] = useState("");
  // True until the first location look-up ends. The location line is always drawn, so
  // the list does not jump down when the place arrives (build 115 video).
  const [locating, setLocating] = useState(true);
  const listingRequest = useRef(0);
  const detailRequest = useRef(0);
  const onlineListingsLoaded = useRef(false);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const [reviewedRequests, setReviewedRequests] = useState<Record<string, number>>({});
  const [reviewDrafts, setReviewDrafts] = useState<Record<string, { rating?: number; text?: string }>>({});
  const [savingReview, setSavingReview] = useState<string | null>(null);
  const reviewSubmitBusy = useRef(false);
  const [highlyRated, setHighlyRated] = useState(false);
  const listingQueryKey = JSON.stringify([type, search.trim(), highlyRated, nearby?.latitude ?? null, nearby?.longitude ?? null]);
  const listingQueryRef = useRef(listingQueryKey); listingQueryRef.current = listingQueryKey;
  const listingPending = listingFeed.key !== listingQueryKey || listingFeed.status === "loading";
  const authHeaders = useMemo(() => ({ Authorization: `Bearer ${token || ""}` }), [token]);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const readNearbyPosition = useCallback(async () => {
    let permission = await Location.getForegroundPermissionsAsync();
    if (permission.status === "undetermined" && permission.canAskAgain) {
      permission = await Location.requestForegroundPermissionsAsync();
    }
    if (!permission.granted) {
      const permanentlyDenied = !permission.canAskAgain;
      Alert.alert(
        "Please allow location",
        permanentlyDenied
          ? "Open your phone settings and allow location, so we can find services near you."
          : "Allow location so we can find services near you.",
        permanentlyDenied
          ? [{ text: "Not now", style: "cancel" }, { text: "Open settings", onPress: () => void Linking.openSettings() }]
          : [{ text: "OK" }]
      );
      return null;
    }

    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled && Platform.OS === "android") {
      try {
        await Location.enableNetworkProviderAsync();
      } catch {
        Alert.alert(
          "Turn on location",
          "Location is off on your phone. Turn it on, then tap Find services near me again.",
          [{ text: "OK" }]
        );
        return null;
      }
    } else if (!servicesEnabled) {
      Alert.alert("Turn on location", "Location is off on your phone. Turn it on and try again.");
      return null;
    }

    let position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High, mayShowUserSettingsDialog: false });
    if (position.coords.accuracy == null || position.coords.accuracy > 5000) {
      position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest, mayShowUserSettingsDialog: false });
    }
    const accuracy = position.coords.accuracy ?? undefined;
    if (accuracy == null || accuracy > 10000) throw new Error("Your phone could not find where you are. Go outside or near a window, turn off any VPN, and try again.");
    let label = "";
    try {
      const places = await Location.reverseGeocodeAsync({ latitude: position.coords.latitude, longitude: position.coords.longitude });
      const place = places[0]; label = [place?.district || place?.city, place?.region].filter(Boolean).join(", ");
    } catch {
      // Nearby search still works when the optional readable place lookup fails.
    }
    return { latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy, label };
  }, []);

  const loadListings = useCallback(async (refresh = false, cursor = "") => {
    const request = ++listingRequest.current;
    if (!cursor) listingsLoadedAt.current = {key:"",at:0};
    const queryKey = listingQueryKey;
    if (!cursor) setListingFeed({key:queryKey,status:"loading"});
    if (refresh) setRefreshing(true); else if (cursor) setLoadingMore(true); else setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams({ limit: nearby && !type && !search.trim() ? "100" : "24" });
      if (type) query.set("type", type);
      if (highlyRated) query.set("min_rating", "4");
      if (search.trim()) query.set("search", search.trim());
      if (cursor && !nearby) query.set("cursor", cursor);
      if (nearby) { query.set("latitude", String(nearby.latitude)); query.set("longitude", String(nearby.longitude)); query.set("radius_km", "100"); }
      const endpoint = nearby ? "nearby" : "listings";
      const response = await fetchWithTimeout(freshCatalogURL(`${API_URL}/api/v1/marketplace/${endpoint}?${query.toString()}`), { headers: { "Cache-Control": "no-cache" } });
      const body = await response.json().catch(() => ({}));
      if (request !== listingRequest.current || listingQueryRef.current !== queryKey) return;
      if (response.status >= 400 && response.status < 500) { setError(apiMessage(body, "We could not load services for this search")); setListingFeed({key:queryKey,status:"error"}); return; }
      if (!response.ok) throw new Error(apiMessage(body, "The services did not load"));
      const incoming: Listing[] = Array.isArray(body.items) ? body.items : [];
      onlineListingsLoaded.current = true;
      setListingFeed({key:queryKey,status:"ready"});
      if (!cursor) listingsLoadedAt.current = {key:queryKey,at:Date.now()};
      setItems(current => cursor ? [...current, ...incoming.filter(item => !current.some(existing => existing.id === item.id))] : incoming);
      setSelected(current => {
        const updated = current && incoming.find(item => item.id === current.id);
        return updated ? { ...current, ...updated } : current;
      });
      setListingCursor(String(body.next_cursor || ""));
      if (nearby && !type && !search.trim() && !highlyRated) {
        const snapshot = await writeNearbySnapshot(nearby, incoming);
        setCacheNotice(snapshot.items.length ? `Saved ${snapshot.items.length} nearby services for offline use` : "");
      } else {
        setCacheNotice("");
      }
    } catch (loadError) {
      const snapshot = await readNearbySnapshot<Listing>();
      if (request !== listingRequest.current || listingQueryRef.current !== queryKey) return;
      if (snapshot) {
        setNearby(snapshot.coordinates);
        setItems(filterNearbySnapshot(snapshot.items, type, search).filter(item => !highlyRated || ((item.review_count || 0) > 0 && (item.average_rating || 0) >= 4)));
        setListingFeed({key:queryKey,status:"ready"});
        setCacheNotice(`Offline results saved ${new Date(snapshot.fetchedAt).toLocaleString()}`);
        setError("");
      } else {
        setError(loadError instanceof Error ? loadError.message : "The services did not load");
        setListingFeed({key:queryKey,status:"error"});
      }
    } finally {
      if (request === listingRequest.current) {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    }
  }, [nearby, search, type, highlyRated, listingQueryKey]);

  async function refreshNearby() {
    setLoading(true);
    try {
      const position = await readNearbyPosition();
      if (position) setNearby(position);
    } catch (locationError) {
      Alert.alert("Nearby services", locationError instanceof Error ? locationError.message : "We could not find where you are.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!active || locationRequested) return;
    setLocationRequested(true);
    void (async () => {
      try {
        const position = await readNearbyPosition();
        if (position) setNearby(position);
      } catch {
        // Keep the full verified marketplace usable if location is temporarily unavailable.
      } finally {
        setLocating(false);
      }
    })();
  }, [active, locationRequested, readNearbyPosition]);

  useEffect(() => {
    let active = true;
    void readNearbySnapshot<Listing>().then(snapshot => {
      if (!active || !snapshot || onlineListingsLoaded.current) return;
      setNearby(snapshot.coordinates);
      setItems(snapshot.items);
      setCacheNotice(`Saved results from ${new Date(snapshot.fetchedAt).toLocaleString()}`);
    });
    return () => { active = false; };
    // Initial hydration only; later filtering happens in loadListings.
  }, []);

  const loadRequests = useCallback(async (refresh = false, cursor = "") => {
    const generation = ++requestsGeneration.current, actor = token;
    if (refresh) setRefreshing(true); else if (cursor) setLoadingMore(true); else setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams({ limit: "24" });
      if (cursor) query.set("cursor", cursor);
      const response = await fetchWithTimeout(`${API_URL}/api/v1/marketplace/requests?${query.toString()}`, { headers: authHeaders });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiMessage(body, "Your requests did not load"));
      if (generation !== requestsGeneration.current || actor !== chatActor.current) return;
      const incoming: BuyerRequest[] = Array.isArray(body.items) ? body.items : [];
      setRequests(current => cursor ? [...current, ...incoming.filter(item => !current.some(existing => existing.id === item.id))] : incoming);
      setRequestCursor(String(body.next_cursor || ""));
    } catch (loadError) {
      if (generation !== requestsGeneration.current || actor !== chatActor.current) return;
      setError(loadError instanceof Error ? loadError.message : "Your requests did not load");
    } finally {
      if (generation === requestsGeneration.current && actor === chatActor.current) {
      setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
      }
    }
  }, [authHeaders, token]);

  const loadConversations = useCallback(async (refresh = false, cursor = "") => {
    if (conversationsRead.current?.actor === token && conversationsRead.current.generation === conversationsGeneration.current) return;
    const generation = ++conversationsGeneration.current, actor = token;
    conversationsRead.current = {actor, generation};
    if (refresh) setRefreshing(true); else setLoading(true);
    setError("");
    try {
      const {response,body} = await fetchHistoryJSON(`${API_URL}/api/v1/marketplace/conversations?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, { headers: authHeaders });
      if (!response.ok) throw new Error(apiMessage(body, "Your messages did not load"));
      if (generation !== conversationsGeneration.current || actor !== chatActor.current) return;
      const hadHistory = conversationsRef.current.length > 0;
      setConversations(current => {
        const merged = new Map<string, Conversation>(); [...current, ...(Array.isArray(body.items) ? body.items : [])].forEach(item => merged.set(item.id, item));
        return [...merged.values()].sort((a,b) => b.last_message_at.localeCompare(a.last_message_at) || b.id.localeCompare(a.id));
      });
      if (cursor || !hadHistory) setConversationListCursor(body.next_cursor || "");
    } catch (loadError) {
      if (generation !== conversationsGeneration.current || actor !== chatActor.current) return;
      setError(loadError instanceof Error ? loadError.message : "Your messages did not load");
    } finally {
      if (conversationsRead.current?.generation === generation) conversationsRead.current = null;
      if (generation === conversationsGeneration.current && actor === chatActor.current) {
      setLoading(false);
      setRefreshing(false);
      }
    }
  }, [authHeaders, token]);

  useEffect(() => {
    if (!active) return;
    // Coming back to this tab within a minute keeps the list on screen as it is.
    // Reloading every time replaced up to 100 cards right after the switch, which
    // is what made Home -> Services feel slow.
    const fresh = listingsLoadedAt.current;
    if (mode === "explore" && fresh.key === listingQueryRef.current && Date.now() - fresh.at < 60000) return;
    const timer = setTimeout(() => {
      if (mode === "explore") void loadListings();
      else if (mode === "requests") void loadRequests();
      else void loadConversations();
    }, mode === "explore" ? 250 : 0);
    return () => clearTimeout(timer);
  }, [active, loadConversations, loadListings, loadRequests, mode]);

  useCatalogFreshness(async () => {
    await Promise.allSettled([mode === "explore" ? loadListings(true) : Promise.resolve(), selectedRef.current ? refreshSelectedListing(selectedRef.current.id) : Promise.resolve()]);
  }, active);

  async function refreshSelectedListing(id: string) {
    const request = ++detailRequest.current;
    const response = await fetchWithTimeout(freshCatalogURL(`${API_URL}/api/v1/marketplace/listings/${id}`), { headers: { "Cache-Control": "no-cache" } });
    if (request !== detailRequest.current) return;
    if (response.status === 404) {
      setSelected(current => current?.id === id ? null : current);
      setItems(current => current.filter(item => item.id !== id));
      return;
    }
    if (!response.ok) throw new Error("This service did not load");
    const updated = await response.json();
    if (request !== detailRequest.current) return;
    setSelected(current => current?.id === id ? updated : current);
    setItems(current => current.map(item => item.id === id ? { ...item, ...updated } : item));
  }

  async function startConversation() {
    if(contactAccess.checking)return;
    if(contactAccess.error){contactAccess.retry();return;}
    if(contactAccess.own){if(selected&&contactAccess.canManage)onManageListing?.('service',selected.id);return;}
    if(selected)recordDiscoveryContact(token,'service',selected.id);
    if (!selected || chatOpening.current) return;
    chatOpening.current = true;
    const listing = selected, actor = token;
    setOpeningChat(true);
    try {
      const { response, body } = await fetchHistoryJSON(`${API_URL}/api/v1/marketplace/conversations?listing_id=${encodeURIComponent(listing.id)}`, {headers:authHeaders});
      if (!response.ok) throw new Error(apiMessage(body, "The chat did not open"));
      if (chatActor.current !== actor || selectedRef.current?.id !== listing.id) return;
      const existing = (body.items || []).find((item: Conversation)=>item.listing_id === listing.id);
      const conversation: Conversation = existing || {id:"",listing_id:listing.id,listing_title:listing.title,counterpart_name:listing.provider_name,provider_identity:listing.provider_identity,status:"open",last_message:"",last_message_at:"",unread_count:0,subscription_active:listing.contact_available !== false};
      await openConversation({...conversation,flight:flightsOpen&&isFlightService(listing.category,listing.title)});
    } catch (messageError) { if(chatActor.current===actor && selectedRef.current?.id===listing.id) Alert.alert("The chat did not open", messageError instanceof Error ? messageError.message : "Please try again."); }
    finally { if(chatActor.current===actor){chatOpening.current=false;setOpeningChat(false);} }
  }

  async function loadConversationMessages(conversation: Conversation, cursor = "", quiet = false) {
    if(!conversation.id)return;
    const request = ++threadRequest.current, actor=token;
    threadInFlight.current=true;
    if(!quiet)setChatLoading(true);
    try {
      const query=new URLSearchParams({limit:"50",mark_read:"false"});if(cursor)query.set("cursor",cursor);
      const {response,body}=await fetchHistoryJSON(`${API_URL}/api/v1/marketplace/conversations/${conversation.id}/messages?${query}`,{headers:{...authHeaders,...(quiet && threadETags.current.has(conversation.id)?{"If-None-Match":threadETags.current.get(conversation.id)!}:{})}});
      if(response.status===304)return;
      if(!response.ok)throw new Error(apiMessage(body,"The messages did not load"));
      if(request!==threadRequest.current || actor!==chatActor.current || conversationRef.current?.id!==conversation.id)return;
      const etag=response.headers?.get("ETag");if(etag)threadETags.current.set(conversation.id,etag);
      const incoming: ConversationMessage[]=Array.isArray(body.items)?body.items:[];
      setConversationMessages(current=>{
        if(actor!==chatActor.current || conversationRef.current?.id!==conversation.id)return current;
        const merged=mergeChatMessages(current,incoming);
        const previous=providerChatHistory.get(actor || "",conversation.id);
        providerChatHistory.put(actor || "",conversation.id,merged,cursor || !previous?.messages.length ? body.next_cursor || "" : previous.cursor);
        return merged;
      });
      if(!quiet || cursor)setConversationCursor(body.next_cursor || "");
      const newest=incoming.at(-1);
      setChatLoading(false);
      if(newest?.id && AppState.currentState === "active") {
        try {
        const {response:ack,body:read}=await fetchJSONWithTimeout(`${API_URL}/api/v1/marketplace/conversations/${conversation.id}/read`,{method:"POST",headers:{...authHeaders,"Content-Type":"application/json"},body:JSON.stringify({message_id:newest.id})});
        if(!ack.ok)threadETags.current.delete(conversation.id);
        if(ack.ok && request===threadRequest.current && actor===chatActor.current && conversationRef.current?.id===conversation.id) setConversations(current=>current.map(item=>item.id===conversation.id?{...item,unread_count:read.unread_count || 0}:item));
        }catch{threadETags.current.delete(conversation.id);}
      }
      setChatError("");
    } catch(messageError){if(request===threadRequest.current&&actor===chatActor.current)setChatError(messageError instanceof Error?messageError.message:"The messages did not load");}
    finally{if(request===threadRequest.current){threadInFlight.current=false;setChatLoading(false);}}
  }

  async function openConversation(conversation: Conversation) {
    threadRequest.current++;
    const cached=providerChatHistory.get(token || "",conversation.id);
    setConversationMessages(cached?.messages || []);setConversationCursor(cached?.cursor || "");setChatError("");
    conversationRef.current=conversation;
    setSelectedConversation(conversation);
    if(conversation.id)await loadConversationMessages(conversation);
  }

  async function sendConversationMessage(text: string,mediaKeys:string[]=[],clientID?:string,location?:ChatLocation) {
    const conversation=conversationRef.current, actor=token;
    if(!conversation || (!text.trim() && !mediaKeys.length && !location) || chatBusy.current)return;
    chatBusy.current=true;setChatSending(true);setChatError("");
    try {
      const endpoint=conversation.id?`/marketplace/conversations/${conversation.id}/messages`:`/marketplace/listings/${conversation.listing_id}/conversations`;
      const {response,body}=await fetchJSONWithTimeout(`${API_URL}/api/v1${endpoint}`,{method:"POST",headers:{...authHeaders,"Content-Type":"application/json"},body:JSON.stringify({message:text.trim(),media_keys:mediaKeys,location,client_message_id:clientID})});
      if(!response.ok)throw new Error(apiMessage(body,"Message did not send"));
      if(!(conversation.id?body.id:body.message_id)||!body.created_at)throw new Error('Your message did not send. Please try again.');
      if(actor!==chatActor.current)return;
      if((conversationRef.current?.id || conversationRef.current?.listing_id) !== (conversation.id || conversation.listing_id)){void loadConversations(true);return;}
      const active={...conversation,id:conversation.id || body.id};
      conversationRef.current=active;setSelectedConversation(active);
      if(body.created_at && (conversation.id ? body.id : body.message_id)) {
        const saved:ConversationMessage={id:conversation.id?body.id:body.message_id,sender_type:"buyer",body:body.body || text,created_at:body.created_at,media_urls:body.media_urls || [],location:body.location||location};
        setConversationMessages(current=>mergeChatMessages(current,[saved]));
        void loadConversationMessages(active,"",true);
      } else await loadConversationMessages(active);
      void loadConversations(true);
    } catch(messageError){if(actor===chatActor.current)setChatError(messageError instanceof Error?messageError.message:"Message did not send");throw messageError;}
    finally{if(actor===chatActor.current){chatBusy.current=false;setChatSending(false);}}
  }

  useEffect(()=>{
    chatOpening.current=false;setOpeningChat(false);
    providerChatHistory.clear();threadETags.current.clear();threadRequest.current++;threadInFlight.current=false;chatBusy.current=false;setConversationCursor("");setSelectedConversation(null);conversationRef.current=null;setConversationMessages([]);setConversations([]);conversationsRef.current=[];setConversationListCursor("");setChatError("");setChatSending(false);setChatLoading(false);
  },[token]);
  useEffect(()=>{
    if(!active || !token || !(jobConversation||initialConversationId) || initialConversationHandled.current===(jobConversation||initialConversationId))return;
    initialConversationHandled.current=jobConversation||initialConversationId;
    const actor=token;let cancelled=false;
    setMode("messages");setChatLoading(true);
    void (async()=>{
      try{
        const {response,body}=await fetchHistoryJSON(`${API_URL}/api/v1/marketplace/conversations?conversation_id=${encodeURIComponent(jobConversation||initialConversationId)}&limit=1`,{headers:authHeaders});
        if(cancelled || actor!==chatActor.current)return;
        const conversation=(body.items || []).find((item:Conversation)=>item.id===(jobConversation||initialConversationId));
        if(!response.ok || !conversation)throw Error("This chat did not load. Refresh your chats or contact Support.");
        await openConversation(conversation);
      }catch(error){if(!cancelled && actor===chatActor.current){setError(error instanceof Error?error.message:"The chat did not open. Please try again.");setChatLoading(false);}}
    })();
    return()=>{cancelled=true;threadRequest.current++;};
  },[active,token,initialConversationId,jobConversation]);
  useEffect(()=>{
    if (!active) return;
    let stopped=false, busy=false,retryTimer:ReturnType<typeof setTimeout>|null=null;
    const refresh=async()=>{
      if(stopped||!token||AppState.currentState!=="active")return;
      if(busy||chatBusy.current||threadInFlight.current){if(!retryTimer)retryTimer=setTimeout(()=>{retryTimer=null;void refresh();},1000);return;}
      busy=true;
      try{if(conversationRef.current?.id)await threadLoader.current(conversationRef.current,"",true);else if(mode==="messages")await loadConversations(true);else if(mode==="requests")await loadRequests(true);}
      finally{busy=false;}
    };
    const timer=setInterval(paced(()=>void refresh()),selectedConversation?.id&&!realtimeReady?5000:30000);
    const foreground=AppState.addEventListener("change",state=>{if(state==="active")void refresh();});
    const push=Notifications.addNotificationReceivedListener(notification=>{const data=notification.request.content.data;if(AppState.currentState==='active'&&conversationRef.current?.id&&data?.conversation_id===conversationRef.current.id)void refresh();});
    const realtime=subscribeRealtime(token||'',notice=>{if(notice==='disconnected'){setRealtimeReady(false);return;}setRealtimeReady(true);void refresh();});
    return()=>{stopped=true;if(retryTimer)clearTimeout(retryTimer);clearInterval(timer);foreground.remove();push.remove();realtime();};
  },[active,token,mode,selectedConversation?.id,realtimeReady,authHeaders,loadConversations,loadRequests]);

  async function openListing(item: Listing) {
    recordDiscoveryDetail(token,'service',item.id,[item.category]);
    setSelected(item);
    setContact(await readCachedContact(item.id));
    setSafetyAcknowledged(false);
    setSlotId("");
    setSlots([]);
    setError("");
    try {
      await refreshSelectedListing(item.id);
    } catch {
      // The public-list payload is complete enough to keep the detail usable offline/intermittently.
    }
  }

  async function revealContact() {
    if (!selected) return;
    try {
      const response = await fetchWithTimeout(`${API_URL}/api/v1/marketplace/listings/${selected.id}/contact`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ safety_acknowledged: safetyAcknowledged })
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiMessage(body, "Contact is not available"));
      setContact(body);
      await writeCachedContact(selected.id, body);
    } catch (contactError) {
      Alert.alert("Contact is not available", contactError instanceof Error ? contactError.message : "Please try again.");
    }
  }

  async function submitRequest() {
    if (!selected) return;
    if (!selected.direct_booking && !safetyAcknowledged) {
      Alert.alert("Please read the safety notice", "Read the safety notice and switch it on before you send a message.");
      return;
    }
    setLoading(true);
    try {
      const requestType = selected.direct_booking
        ? (selected.listing_type === "car_wash" ? "appointment" : "booking")
        : (selected.listing_type === "shop_rental" ? "inspection" : "enquiry");
      const response = await fetchWithTimeout(`${API_URL}/api/v1/marketplace/listings/${selected.id}/requests`, {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          request_type: requestType,
          slot_id: slotId || undefined,
          party_size: Math.max(1, Number(partySize) || 1),
          message: requestMessage.trim(),
          idempotency_key: `${selected.id}-${Date.now()}-${Math.random().toString(36).slice(2)}`
        })
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiMessage(body, "Your request did not send"));
      setRequestMessage("");
      Alert.alert("Request sent", selected.direct_booking
        ? "The provider will check it and reply to you."
        : "The provider will reply to you.");
      void loadRequests();
    } catch (requestError) {
      Alert.alert("It did not send", requestError instanceof Error ? requestError.message : "Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function submitReview(request: BuyerRequest, rating: number, text: string) {
    if (reviewSubmitBusy.current) return;
    reviewSubmitBusy.current = true;
    setSavingReview(request.id);
    try {
      const response = await fetchWithTimeout(`${API_URL}/api/v1/marketplace/listings/${request.listing_id}/review`, {
        method: "PUT",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ request_id: request.id, rating, review_text: text.trim() })
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiMessage(body, "Your review did not save"));
      setReviewedRequests(current => ({ ...current, [request.id]: rating }));
      setRequests(current => current.map(item => item.id === request.id ? { ...item, review_rating: rating, review_text: text.trim() } : item));
      setReviewDrafts(current => { const next = { ...current }; delete next[request.id]; return next; });
      void loadListings(true);
      Alert.alert(
        "Thank you",
        body.xp_awarded ? `Your review helps other customers. You earned ${body.xp_awarded} XP. You can withdraw cash from 1,000 XP.` : "Your review has been changed."
      );
    } catch (reviewError) {
      Alert.alert("Your review did not save", reviewError instanceof Error ? reviewError.message : "Please try again.");
    } finally {
      reviewSubmitBusy.current = false;
      setSavingReview(null);
    }
  }

  const heading = LISTING_TYPES.find(item => item.key === type)?.label || "All services";
  const detailBottomPadding = bottomInset + BOTTOM_NAV_HEIGHT + 32;

  if (active && selectedConversation) {
    return <ProviderConversation customerSafety receiptContext={{channel:'business',conversationId:selectedConversation.id}} token={token || ""} key={`${token}:${selectedConversation.id || selectedConversation.listing_id}`} title={selectedConversation.listing_title} provider={selectedConversation.counterpart_name} identity={selectedConversation.provider_identity} flights={selectedConversation.flight?{role:'customer',listingID:selectedConversation.listing_id,title:selectedConversation.listing_title,onSent:id=>{const current=conversationRef.current;if(!current)return;const next={...current,id:current.id||id};conversationRef.current=next;setSelectedConversation(next);threadETags.current.delete(next.id);void loadConversationMessages(next,'',true);void loadConversations(true);}}:undefined} messages={conversationMessages} busy={chatSending} loading={chatLoading} paused={!selectedConversation.subscription_active || selectedConversation.status!=="open"} error={chatError} hasEarlier={!!conversationCursor} bottomInset={0}
      onClose={()=>{threadRequest.current++;threadInFlight.current=false;conversationRef.current=null;setSelectedConversation(null);void loadConversations(true);}}
      onSend={sendConversationMessage} onEarlier={()=>{if(conversationCursor&&!threadInFlight.current)void loadConversationMessages(selectedConversation,conversationCursor);}} onRefresh={()=>void loadConversationMessages(selectedConversation)}/>;
  }

  if (active && selected) {
    const requiresSafetyAcknowledgement = !selected.direct_booking;
    const quantityCopy = bookingQuantityCopy(selected.listing_type);
    return (
      <KeyboardFrame behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.fill}>
        <ZoomList><ScrollView
          key={selected.id}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={{ paddingBottom: detailBottomPadding }}
        >
          <View style={styles.detailHeader}>
            <Pressable onPress={() => setSelected(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back to services">
              <Ionicons name="arrow-back" size={25} />
            </Pressable>
            <Text style={styles.detailHeaderTitle} numberOfLines={1}>{selected.title}</Text>
          </View>
          <ListingMediaGallery key={selected.id} images={selected.media_urls||[]} videos={selected.attributes?.video_urls} width={viewportWidth} height={320}/>
          <View style={styles.section}>
            <Text style={styles.kicker}>{selected.listing_type.replaceAll("_", " ")} · approved provider</Text>
            <Text style={styles.title}>{selected.title}</Text>
            <ProviderProfileHeader identity={selected.provider_identity} animate/>
            <Text style={styles.price}>{servicePriceLabel(selected)}{selected.price != null && selected.pricing_unit ? ` / ${selected.pricing_unit}` : ""}</Text>
            {!!selected.attributes?.price_notes && <Text style={styles.meta}>{selected.attributes.price_notes}</Text>}
            <Text style={styles.meta}>{selected.provider_name} · {selected.city}, {selected.state}</Text>
            <View style={styles.ratingRow}><ReviewStars rating={selected.average_rating || 0} size={14} /><Text style={styles.rating}>{selected.review_count ? `${selected.average_rating?.toFixed(1)} · ${selected.review_count} customer reviews` : "No customer reviews yet"}</Text></View>
          </View>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>About this service</Text>
            <Text style={styles.body}>{selected.description}</Text>
            {!!selected.attributes?.includes?.filter(item => typeof item === "string" && item.trim()).length && <View style={{ gap: 6, marginTop: 12 }}>
              <Text style={styles.sectionTitle}>Included in the price</Text>
              {selected.attributes.includes.filter(item => typeof item === "string" && item.trim()).slice(0, 20).map(item => <View key={item} style={{ flexDirection: "row", gap: 8, alignItems: "center" }}><Ionicons name="checkmark-circle" size={18} color={theme.color("#12805F")} /><Text style={styles.body}>{item}</Text></View>)}
            </View>}
            <View style={{ gap: 8, marginTop: 12 }}>
              {typeof selected.attributes?.working_hours === "string" && !!selected.attributes.working_hours.trim() && <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}><Ionicons name="time-outline" size={18} color={theme.color("#595959")} /><Text style={styles.body}>{selected.attributes.working_hours.trim()}</Text></View>}
              <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}><Ionicons name={selected.is_mobile_service ? "car-outline" : "storefront-outline"} size={18} color={theme.color("#595959")} /><Text style={styles.body}>{selected.is_mobile_service ? `Comes to you${selected.service_radius_km ? ` (up to ${selected.service_radius_km} km away)` : ""}` : `You go to the provider in ${[selected.city, selected.state].filter(Boolean).join(", ")}`}</Text></View>
              {selected.pricing_unit ? <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}><Ionicons name="pricetag-outline" size={18} color={theme.color("#595959")} /><Text style={styles.body}>{/^per /i.test(selected.pricing_unit.trim()) ? `Price is ${selected.pricing_unit.trim()}` : `Price is for ${selected.pricing_unit.trim()}`}</Text></View> : null}
            </View>
          </View>
          <ServiceReviews key={`${selected.id}:${reviewVersion}`} listingId={selected.id} token={token} />
          <ServiceReviewForm token={token} listingID={selected.id} onSaved={() => setReviewVersion(value => value + 1)}/>
          {requiresSafetyAcknowledgement && (
            <View style={styles.warning}>
              <Ionicons name="warning" size={22} color={theme.color("#9A5B00")} />
              <View style={styles.grow}>
                <Text style={styles.warningTitle}>Check before you pay</Text>
                <Text style={styles.warningText}>{selected.safety_warning || "Go and see the property yourself. Check that this person has the right to rent or sell it. Do not pay before you check."}</Text>
                <Pressable style={styles.checkRow} onPress={() => setSafetyAcknowledged(value => !value)} accessibilityRole="checkbox" accessibilityState={{ checked: safetyAcknowledged }}>
                  <Ionicons name={safetyAcknowledged ? "checkbox" : "square-outline"} size={23} color={theme.color("#FF4747")} />
                  <Text style={styles.grow}>I have read and understood this.</Text>
                </Pressable>
              </View>
            </View>
          )}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Chat with this provider</Text>
            <Text style={styles.meta}>Talk about what you need, the time and the payment in chat.</Text>
            {contactAccess.own&&<Text style={styles.fieldHelp}>This is your own service, so you cannot message yourself.</Text>}
            {!!contactAccess.error&&<Text accessibilityRole="alert" style={{color:'#C62828'}}>{contactAccess.error}</Text>}
            <Pressable disabled={openingChat||contactAccess.checking||contactAccess.own&&(!contactAccess.canManage||!onManageListing)} style={[styles.primary, (openingChat||contactAccess.checking||contactAccess.own&&!contactAccess.canManage) && styles.disabled]} onPress={() => void startConversation()}>
              <Text style={styles.primaryText}>{contactAccess.checking?"Please wait...":contactAccess.error?"Try again":contactAccess.own?(contactAccess.canManage&&onManageListing?"Manage my service":"This is your service"):openingChat ? "Opening chat..." : flightsOpen&&isFlightService(selected.category,selected.title) ? "See flights and message" : "Message provider"}</Text>
            </Pressable>
            <Pressable disabled={requiresSafetyAcknowledgement && !safetyAcknowledged} style={[styles.secondary, requiresSafetyAcknowledgement && !safetyAcknowledged && styles.disabled]} onPress={revealContact}>
              <Text style={styles.secondaryText}>See phone and email</Text>
            </Pressable>
            {contact && (
              <View style={styles.contact}>
                <Text style={styles.sectionTitle}>Provider contact</Text>
                {!!contact.phone && <Pressable onPress={() => Linking.openURL(`tel:${contact.phone}`)}><Text style={styles.link}>{contact.phone}</Text></Pressable>}
                {!!contact.email && <Pressable onPress={() => Linking.openURL(`mailto:${contact.email}`)}><Text style={styles.link}>{contact.email}</Text></Pressable>}
              </View>
            )}
          </View>
          <DiscoverySections owner={token} country={selected.country_code||country} city={selected.city} active={discoveryActive} sourceKind="service" sourceID={selected.id} topics={[selected.category]} onOpen={card=>{void openDiscovery(card,{country:selected.country_code||country,city:selected.city},product=>onOpenProduct?.(product),id=>{void openDiscoveryService(id);}).catch(error=>Alert.alert('Not available now',error.message));}}/>
        </ScrollView></ZoomList>
      </KeyboardFrame>
    );
  }

  if(showJobs)return <JobsScreen token={token||''} active={active&&discoveryActive} initialJobId={jobLinkTarget} onClose={()=>{setShowJobs(false);setJobLinkTarget('');}} onConversation={id=>{setShowJobs(false);setJobConversation(id);}}/>;
  if(showFlights&&flightsOpen)return <FlightSearch token={token} onClose={()=>setShowFlights(false)} onSent={id=>{setShowFlights(false);if(id){initialConversationHandled.current='';setJobConversation(id);}}}/>;
  if(showDrivers)return <View style={{flex:1}}><NearbyDrivers active={active&&discoveryActive} token={token||''} onClose={()=>setShowDrivers(false)} onOpen={id=>{if(openingDriver)return;setOpeningDriver(true);void (async()=>{try{const response=await fetchWithTimeout(API_URL+'/api/v1/marketplace/listings/'+id);if(!response.ok)throw Error('This driver is no longer available.');const listing=await response.json();setShowDrivers(false);await openListing(listing);}catch(error){Alert.alert('Driver not available',error instanceof Error?error.message:'Please refresh the page.');}finally{setOpeningDriver(false);}})();}}/>{openingDriver&&<View pointerEvents="auto" style={[StyleSheet.absoluteFill,{alignItems:'center',justifyContent:'center',backgroundColor:'#00000055'}]}><AtlSpinner size="large" color="#FFF" accessibilityLabel="Opening the driver"/></View>}</View>;
  return (
    <View style={styles.fill}>
      <View style={styles.modeBar}>
        <Pressable style={[styles.modeButton, mode === "explore" && styles.modeButtonActive]} onPress={() => setMode("explore")}><Text maxFontSizeMultiplier={1.2} style={[styles.modeText, mode === "explore" && styles.modeTextActive]}>Explore</Text></Pressable>
        <Pressable accessibilityRole="button" style={styles.modeButton} onPress={()=>setShowJobs(true)}><Text style={styles.modeText}>Jobs</Text></Pressable>

        <Pressable style={[styles.modeButton, mode === "messages" && styles.modeButtonActive]} onPress={() => setMode("messages")}><Text maxFontSizeMultiplier={1.2} style={[styles.modeText, mode === "messages" && styles.modeTextActive]}>Provider chat</Text></Pressable>
      </View>
      {mode === "explore" ? (
        <>
          <View style={{flexDirection:"row",gap:8,marginHorizontal:12,marginTop:8}}>
            <Pressable accessibilityRole="button" accessibilityLabel="Find drivers and delivery riders near you" onPress={()=>{if(!token){Alert.alert("Sign in","Sign in to find nearby drivers.");return;}setShowDrivers(true);}} style={{flex:1,flexDirection:"row",alignItems:"center",gap:8,padding:12,minHeight:52,backgroundColor:theme.dark?"#13251C":"#D9F2E8",borderRadius:16}}><Ionicons name="car-outline" size={20} color={theme.dark?"#69E4BB":"#087B58"}/><Text style={{flex:1,fontWeight:"700"}}>Drivers nearby</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={flightsOpen?"Find and compare flights":"Flights, coming soon"} onPress={()=>{if(!flightsOpen){Alert.alert("Flights are coming soon",FLIGHTS_COMING_SOON);return;}setShowFlights(true);}} style={{flex:1,flexDirection:"row",alignItems:"center",gap:8,padding:12,minHeight:52,backgroundColor:theme.dark?"#13251C":"#D9F2E8",borderRadius:16}}><Ionicons name="airplane-outline" size={20} color={theme.dark?"#69E4BB":"#087B58"}/><Text style={{flex:1,fontWeight:"700"}}>Flights</Text>{!flightsOpen&&<Text maxFontSizeMultiplier={1.2} style={{fontSize:11,fontWeight:"700",color:"#FFF",backgroundColor:"#F59E0B",paddingHorizontal:7,paddingVertical:2,borderRadius:8,overflow:"hidden"}}>Coming soon</Text>}</Pressable>
          </View>
          <View style={styles.searchTools}>
            <View style={styles.search}><Ionicons name="search" size={18} color={theme.color("#777")} /><TextInput value={search} onChangeText={setSearch} placeholder="Search services" style={styles.searchInput} returnKeyType="search" /></View>
            <Pressable hitSlop={4} accessibilityLabel={nearby ? "Refresh my location" : "Find services near me"} style={[styles.nearbyButton, nearby && styles.nearbyButtonActive]} onPress={() => void refreshNearby()}><Ionicons name={nearby ? "refresh" : "location-outline"} size={16} color={theme.color(nearby ? "#FFFFFF" : "#FF4747")} /><Text maxFontSizeMultiplier={1.2} style={[styles.nearbyText, nearby && styles.nearbyTextActive]}>Near me</Text></Pressable>
          </View>
          <View style={styles.locationStrip}><Text numberOfLines={1} style={styles.locationSummary}>{nearby ? `${nearby.label || "Current location"} · 100 km` : locating ? "Finding services near you…" : "Everywhere"}{cacheNotice ? ` · ${cacheNotice}` : ""}</Text>{nearby && <Pressable hitSlop={8} onPress={() => setNearby(null)}><Text style={styles.showAllText}>Show all</Text></Pressable>}</View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroller} contentContainerStyle={styles.chips}>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: highlyRated }} accessibilityLabel="Show only 4 stars and above" onPress={() => setHighlyRated(value => !value)} style={[styles.chip, highlyRated && styles.chipActive]}><Text maxFontSizeMultiplier={1.2} style={[styles.chipText, highlyRated && styles.chipTextActive]}>4+ stars</Text></Pressable>
            {LISTING_TYPES.map(item => <Pressable key={item.key} onPress={() => setType(item.key)} style={[styles.chip, type === item.key && styles.chipActive]}><Text maxFontSizeMultiplier={1.2} style={[styles.chipText, type === item.key && styles.chipTextActive]}>{item.label}</Text></Pressable>)}
          </ScrollView>
          {listingPending && !items.length ? <AtlSpinner color={theme.color("#FF4747")} style={styles.loader} /> : (
            <View style={styles.results}><FlatList
              key={`services:${serviceColumns}`}
              style={styles.results}
              data={items}
              onScroll={event => {const past = event.nativeEvent.contentOffset.y > 220; if (past !== serviceStripRef.current) {serviceStripRef.current = past; setServiceStrip(past);}}}
              scrollEventThrottle={64}
              keyExtractor={item => item.id}
              ListHeaderComponent={<><DiscoverySections kind="service" owner={token} country={country} state={destinationState} city={destinationCity} search={search || type} active={active&&discoveryActive&&!selected&&!selectedConversation} onOpen={card=>{void openDiscovery(card,{country,state:destinationState,city:destinationCity},product=>onOpenProduct?.(product),id=>{void openDiscoveryService(id);}).catch(error=>Alert.alert('Not available now',error.message));}}/><View style={styles.listHeading}><Text style={styles.sectionTitle}>{heading}</Text><Text style={styles.meta}>{listingPending ? "Loading services..." : `${items.length} services`}</Text></View></>}
              numColumns={serviceColumns}
              initialNumToRender={9}
              maxToRenderPerBatch={6}
              windowSize={5}
              refreshControl={<AtlRefreshControl refreshing={refreshing} onRefresh={() => void loadListings(true)} tintColor="#FF4747" />}
              onEndReached={() => { if (active && listingCursor && !loadingMore) void loadListings(false, listingCursor); }}
              onEndReachedThreshold={0.35}
              contentContainerStyle={{ padding: 8, paddingBottom: bottomInset + BOTTOM_NAV_HEIGHT + 24 }}
              columnWrapperStyle={styles.columns}
              renderItem={({ item, index: listingIndex }) => (
                <Pressable accessibilityRole="button" accessibilityLabel={`${item.title}, ${servicePriceLabel(item)}`} style={[styles.card, {maxWidth: serviceColumns === 3 ? "32.5%" : "49%"}]} onPress={() => void openListing(item)}>
                  <View>
                    <ResilientImage uri={item.media_urls?.[0] || ""} priority={listingIndex < 6 ? "high" : "normal"} style={styles.cardPhoto} resizeMode="cover"/>
                    {item.media_urls?.length > 1 && <Text style={styles.morePhotos}>{item.media_urls.length} photos</Text>}
                  </View>
                  <View style={styles.cardBody}>
                    <Text numberOfLines={2} style={styles.cardTitle}>{item.title}</Text>
                    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.cardPrice}>{servicePriceLabel(item)}</Text>
                    <ProviderIdentity identity={item.provider_identity} dense/>
                    <View style={styles.ratingRow}><ReviewStars rating={item.average_rating || 0} size={10} /><Text numberOfLines={1} style={styles.rating}>{item.review_count ? `${item.average_rating?.toFixed(1)} (${item.review_count})` : "New"}</Text></View>
                    {typeof item.distance_km === "number" ? <Text numberOfLines={1} style={styles.distance}>{item.distance_km.toFixed(1)} km{item.is_available_now ? " · Available" : ""}</Text> : !!item.city && <Text numberOfLines={1} style={styles.meta}>{item.city}</Text>}
                  </View>
                </Pressable>
              )}
              ListEmptyComponent={<EmptyState icon="business-outline" title={error ? "The services did not load" : "Nothing found"} message={error || (nearby ? "We found no services within 100 km of you. Refresh your location or tap Show all." : "Try another word or another type.")} />}
              ListFooterComponent={loadingMore ? <AtlSpinner color={theme.color("#FF4747")} style={styles.pageLoader} /> : null}
            />
            {serviceStrip && <View style={{position: "absolute", top: 0, left: 0, right: 0, backgroundColor: theme.color("#FFFFFF", "backgroundColor")}}><SponsoredStrip owner={token} kind="service" search={search || type} active={active && discoveryActive && !selected && !selectedConversation}/></View>}
            </View>
          )}
        </>
      ) : mode === "requests" ? (loading && !requests.length ? <AtlSpinner color={theme.color("#FF4747")} style={styles.loader} /> : (
        <FlatList
          data={requests}
          keyExtractor={item => item.id}
          refreshControl={<AtlRefreshControl refreshing={refreshing} onRefresh={() => void loadRequests(true)} tintColor="#FF4747" />}
          onEndReached={() => { if (requestCursor && !loadingMore) void loadRequests(false, requestCursor); }}
          onEndReachedThreshold={0.35}
          contentContainerStyle={{ padding: 12, paddingBottom: bottomInset + BOTTOM_NAV_HEIGHT + 24 }}
          renderItem={({ item }) => (
            <View style={styles.requestCard}>
              <View style={styles.requestHeader}><Text style={styles.requestTitle} numberOfLines={2}>{item.listing_title}</Text><Text style={styles.status}>{item.status.replaceAll("_", " ")}</Text></View>
              <Text style={styles.meta}>{item.provider_name} · {item.request_type.replaceAll("_", " ")}</Text>
              {!!item.party_size && <Text style={styles.requestDate}>For {item.party_size} {bookingQuantityCopy(item.listing_type).unit}{item.party_size === 1 ? "" : "s"}</Text>}
              {!!item.starts_at && <Text style={styles.requestDate}>{new Date(item.starts_at).toLocaleString()}</Text>}
              {!!item.message && <Text style={styles.body}>{item.message}</Text>}
              {item.status === "completed" && (
                <View style={styles.reviewRow}>
                  <Text style={styles.reviewLabel}>{(reviewedRequests[item.id] || item.review_rating) ? "Your rating" : "Rate this provider"}</Text>
                  <ReviewStars rating={reviewDrafts[item.id]?.rating || reviewedRequests[item.id] || item.review_rating || 0} size={28} disabled={!!savingReview} onChange={rating => setReviewDrafts(current => ({ ...current, [item.id]: { ...current[item.id], rating } }))} />
                  <Text style={styles.meta}>Your first review gives you 1 XP. You can withdraw cash from 1,000 XP.</Text>
                  <TextInput accessibilityLabel="Your service review" editable={!savingReview} multiline maxLength={1000} placeholder="Tell other people how it was (optional)" value={reviewDrafts[item.id]?.text ?? item.review_text ?? ""} onChangeText={text => setReviewDrafts(current => ({ ...current, [item.id]: { ...current[item.id], text } }))} style={[styles.input, styles.textarea]} />
                  <Pressable disabled={!!savingReview || !(reviewDrafts[item.id]?.rating || reviewedRequests[item.id] || item.review_rating)} style={[styles.primary, (!!savingReview || !(reviewDrafts[item.id]?.rating || reviewedRequests[item.id] || item.review_rating)) && styles.disabled]} onPress={() => void submitReview(item, reviewDrafts[item.id]?.rating || reviewedRequests[item.id] || item.review_rating || 0, reviewDrafts[item.id]?.text ?? item.review_text ?? "")}><Text style={styles.primaryText}>{savingReview === item.id ? "Saving review…" : item.review_rating ? "Save changes" : "Post review"}</Text></Pressable>
                </View>
              )}
            </View>
          )}
          ListEmptyComponent={<EmptyState icon="calendar-outline" title="No requests yet" message={error || "What you ask for will show here."} />}
          ListFooterComponent={loadingMore ? <AtlSpinner color={theme.color("#FF4747")} style={styles.pageLoader} /> : null}
        />
      )) : loading && !conversations.length ? <AtlSpinner color={theme.color("#FF4747")} style={styles.loader} /> : (
        <FlatList
          data={conversations}
          keyExtractor={item => item.id}
          ListHeaderComponent={error && conversations.length ? <Text accessibilityRole="alert" style={styles.fieldHelp}>{error}</Text> : null}
          refreshControl={<AtlRefreshControl refreshing={refreshing} onRefresh={() => void loadConversations(true)} tintColor="#FF4747" />}
          contentContainerStyle={{ padding: 12, paddingBottom: bottomInset + BOTTOM_NAV_HEIGHT + 24 }}
          renderItem={({ item }) => (
            <Pressable style={[styles.requestCard,!!item.unread_count && styles.unreadCard]} onPress={() => void openConversation(item)}>
              <View style={styles.requestHeader}>
                <Text style={styles.requestTitle} numberOfLines={2}>{item.listing_title}</Text>
                {!!item.unread_count && <Text style={styles.status}>{item.unread_count} new</Text>}
              </View>
              <ProviderIdentity identity={item.provider_identity || {name:item.counterpart_name,verified:false}}/><Text style={styles.meta}>{new Date(item.last_message_at).toLocaleString()}</Text>
              <Text style={styles.body} numberOfLines={2}>{item.last_message}</Text>
              {!item.subscription_active && <Text style={styles.subscriptionPaused}>You cannot message this provider right now</Text>}
            </Pressable>
          )}
          ListFooterComponent={<View>{!!error && <Pressable disabled={loading || refreshing} onPress={() => void loadConversations(true)} style={styles.secondary}><Text style={styles.secondaryText}>Try again</Text></Pressable>}{!!conversationListCursor && <Pressable disabled={loading || refreshing} onPress={() => void loadConversations(true, conversationListCursor)} style={styles.secondary}><Text style={styles.secondaryText}>Show older chats</Text></Pressable>}</View>}
          ListEmptyComponent={<EmptyState icon="chatbubbles-outline" title={error ? "Your chats did not load" : "No provider chats yet"} message={error || "Your chats with sellers show here. Open a service and tap Message provider to start. If you need help from us, open Support."} />}
        />
      )}
    </View>
  );
}

function EmptyState({ icon, title, message }: { icon: keyof typeof Ionicons.glyphMap; title: string; message: string }) {
  const theme = useTheme();
  const styles = useThemedStyles(baseStyles);
  return <View style={styles.empty}><Ionicons name={icon} size={42} color={theme.color("#AAA")} /><Text style={styles.sectionTitle}>{title}</Text><Text style={styles.emptyText}>{message}</Text></View>;
}

const baseStyles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: "#F7F7F7" },
  grow: { flex: 1 },
  results: { flex: 1 },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 8, color: "#191919" },
  loader: { marginTop: 50 },
  pageLoader: { marginVertical: 18 },
  modeBar: { flexShrink: 0, marginHorizontal: 10, marginTop: 4, padding: 2, borderRadius: 12, backgroundColor: "#EDEDED", flexDirection: "row" },
  modeButton: { flex: 1, minHeight: 36, paddingHorizontal: 3, alignItems: "center", justifyContent: "center", borderRadius: 10 },
  modeButtonActive: { backgroundColor: "#FFF" },
  modeText: { color: "#777", fontSize: 12, fontWeight: "800", textAlign: "center" },
  modeTextActive: { color: "#191919" },
  searchTools: { flexShrink: 0, flexDirection: "row", gap: 6, marginHorizontal: 10, marginVertical: 4 },
  search: { flex: 1, minHeight: 36, paddingHorizontal: 10, borderRadius: 12, backgroundColor: "#FFF", flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: "#DEDEDE" },
  reviewRow: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: "#EEE" },
  reviewLabel: { color: "#444", fontWeight: "800", fontSize: 12, marginBottom: 6 },
  ratingRow: { marginTop: 4, flexDirection: "row", alignItems: "center", gap: 4 },
  rating: { color: "#A66A00", fontSize: 11, fontWeight: "900" },
  nearbyButton: { paddingHorizontal: 10, minHeight: 36, borderRadius: 12, borderWidth: 1, borderColor: "#FF4747", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, backgroundColor: "#FFF" },
  nearbyButtonActive: { backgroundColor: "#FF4747" },
  nearbyText: { color: "#FF4747", fontSize: 12, fontWeight: "900" },
  nearbyTextActive: { color: "#FFF" },
  showAllText: { color: "#333", fontSize: 12, fontWeight: "900" },
  locationStrip: { flexShrink: 0, marginHorizontal: 12, marginBottom: 2, minHeight: 20, flexDirection: "row", alignItems: "center", gap: 5 },
  locationSummary: { flex: 1, color: "#C9353B", fontSize: 10, fontWeight: "800" },
  distance: { color: "#12805F", fontSize: 10, fontWeight: "800" },
  chipScroller: { height: 42, minHeight: 42, flexGrow: 0, flexShrink: 0 },
  chips: { minHeight: 42, paddingHorizontal: 10, gap: 6, paddingVertical: 4, alignItems: "center" },
  chip: { flexDirection: "row", gap: 4, minHeight: 34, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, backgroundColor: "#FFF", borderWidth: 1, borderColor: "#E5E5E5", alignItems: "center", justifyContent: "center" },
  chipActive: { backgroundColor: "#FF4747", borderColor: "#FF4747" },
  chipText: { fontSize: 12, lineHeight: 18, fontWeight: "800", color: "#555", includeFontPadding: false },
  chipTextActive: { color: "#FFF" },
  listHeading: { flexShrink: 0, paddingHorizontal: 12, paddingVertical: 4, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  columns: { gap: 6 },
  card: { flex: 1, backgroundColor: "#FFF", borderRadius: 10, overflow: "hidden", marginBottom: 6, borderWidth: 1, borderColor: "#ECECEC" },
  cardPhoto: { width: "100%", aspectRatio: 1, backgroundColor: "#EEE" },
  cardGallery: {height:160,flexDirection:"row",flexWrap:"wrap",overflow:"hidden",backgroundColor:"#EEE"},
  cardGalleryTile: {width:"50%",height:80},
  cardGallerySingle: {width:"100%",height:160},
  morePhotos: {position:"absolute",right:4,bottom:4,backgroundColor:"#102C25",color:"#FFF",padding:4,borderRadius:4,fontSize:10},
  cardImage: { width: "100%", aspectRatio: 1.35, backgroundColor: "#EEE" },
  cardBody: { paddingHorizontal: 6, paddingTop: 5, paddingBottom: 6, gap: 1 },
  relatedCard:{flexDirection:"row",gap:12,alignItems:"center",paddingVertical:12,borderBottomWidth:1,borderColor:"#E8E8E8"},
  cardDescription:{fontSize:11,lineHeight:16,color:"#66736F",marginTop:3},
  cardTitle: { fontSize: 12, lineHeight: 16, fontWeight: "700", color: "#191919" },
  cardPrice: { fontSize: 13, fontWeight: "900", color: "#FF4747" },
  meta: { color: "#777", fontSize: 12, marginTop: 3 },
  empty: { alignItems: "center", padding: 50, gap: 8 },
  emptyText: { color: "#777", fontSize: 13, textAlign: "center", lineHeight: 20 },
  detailHeader: { padding: 14, backgroundColor: "#FFF", flexDirection: "row", alignItems: "center", gap: 12 },
  detailHeaderTitle: { fontSize: 18, fontWeight: "900", flex: 1 },
  galleryRow: { backgroundColor: "#EEE" },
  hero: { aspectRatio: 1, backgroundColor: "#EEE" },
  section: { backgroundColor: "#FFF", marginTop: 8, padding: 16 },
  kicker: { color: "#FF4747", fontWeight: "800", textTransform: "capitalize" },
  title: { fontSize: 23, fontWeight: "900", color: "#191919", marginTop: 5 },
  price: { fontSize: 22, fontWeight: "900", color: "#FF4747", marginTop: 8 },
  sectionTitle: { fontSize: 17, fontWeight: "900", color: "#191919" },
  body: { color: "#4F4F4F", lineHeight: 22, marginTop: 8 },
  warning: { margin: 10, padding: 14, borderRadius: 12, backgroundColor: "#FFF5E6", flexDirection: "row", gap: 10 },
  warningTitle: { fontSize: 16, fontWeight: "900", color: "#7A4600" },
  warningText: { color: "#6C4A20", lineHeight: 20, marginTop: 4 },
  checkRow: { flexDirection: "row", gap: 8, alignItems: "center", marginTop: 12 },
  slot: { padding: 12, borderRadius: 10, borderWidth: 1, borderColor: "#DDD", flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 },
  slotActive: { borderColor: "#FF4747", backgroundColor: "#FFF4F4" },
  fieldLabel: { color: "#191919", fontWeight: "900", marginTop: 14 },
  fieldHelp: { color: "#66736F", fontSize: 12, lineHeight: 18, marginTop: 3 },
  input: { borderWidth: 1, borderColor: "#DDD", borderRadius: 10, padding: 12, marginTop: 10, backgroundColor: "#FFF" },
  textarea: { minHeight: 110, textAlignVertical: "top" },
  primary: { backgroundColor: "#FF4747", borderRadius: 16, padding: 14, alignItems: "center", marginTop: 12, borderBottomWidth: 3, borderBottomColor: "#D92F3A" },
  primaryText: { color: "#FFF", fontWeight: "900" },
  secondary: { backgroundColor: "#F0F4F2", borderRadius: 11, padding: 14, alignItems: "center", marginTop: 10 },
  secondaryText: { color: "#19332B", fontWeight: "900" },
  disabled: { opacity: 0.5 },
  contact: { marginTop: 12, padding: 14, borderRadius: 10, backgroundColor: "#F7F7F7" },
  link: { color: "#C9353B", fontWeight: "800", marginTop: 8 },
  unreadCard: {borderLeftWidth:4,borderLeftColor:"#FF4747",backgroundColor:"#FFF4F4"},
  requestCard: { padding: 14, marginBottom: 10, borderRadius: 12, backgroundColor: "#FFF", borderWidth: 1, borderColor: "#E8E8E8" },
  requestHeader: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  requestTitle: { flex: 1, color: "#191919", fontSize: 16, fontWeight: "900" },
  status: { color: "#A5282E", backgroundColor: "#FFF1F1", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5, overflow: "hidden", fontSize: 11, fontWeight: "900", textTransform: "capitalize" },
  requestDate: { marginTop: 8, color: "#333", fontWeight: "700" },
  messageThread: { padding: 14, gap: 9 },
  messageBubble: { maxWidth: "84%", borderRadius: 16, paddingHorizontal: 13, paddingVertical: 10 },
  messageMine: { alignSelf: "flex-end", backgroundColor: "#FF4747", borderBottomRightRadius: 4 },
  messageTheirs: { alignSelf: "flex-start", backgroundColor: "#FFFFFF", borderBottomLeftRadius: 4, borderWidth: 1, borderColor: "#E7E7E7" },
  messageMineText: { color: "#FFFFFF", lineHeight: 20 },
  messageTime: { color: "#888", fontSize: 10, marginTop: 5 },
  messageMineTime: { color: "#FFE3E3" },
  messageComposer: { backgroundColor: "#FFFFFF", paddingHorizontal: 12, paddingTop: 8, borderTopWidth: 1, borderTopColor: "#E5E5E5" },
  messageInput: { minHeight: 54, maxHeight: 110, textAlignVertical: "top" },
  subscriptionPaused: { color: "#A5282E", fontSize: 12, fontWeight: "800", marginTop: 8 }
});
