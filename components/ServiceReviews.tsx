import { useTheme, useThemedStyles, ThemedText as Text } from "./ThemeProvider";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {Modal,Pressable,ScrollView,StyleSheet,View,useWindowDimensions} from "react-native";
import {AtlSpinner} from './AtlLoader';
import { ResilientImage } from "./ResilientImage";
import { ListingMediaGallery } from "./ListingMediaGallery";
import { ReviewHelpfulButton, loadMyHelpful } from "./ReviewHelpful";
import { ReviewStars } from "./ReviewStars";
import { API_URL } from "./config";
import { fetchWithTimeout } from "./utils";
import { freshCatalogURL, useCatalogFreshness } from "./catalogFreshness";

type Review = { id: string; rating: number; review_text: string; reviewer_name: string; created_at: string; media_urls?: string[]; helpful_count?: number };

export function ServiceReviews({ listingId, token = null }: { listingId: string; token?: string | null }) {
  const screen = useWindowDimensions();
  const [marked, setMarked] = useState<Set<string>>(new Set()), [photos, setPhotos] = useState<string[] | null>(null);
  const theme = useTheme();
  const styles = useThemedStyles(baseStyles);
  const [items, setItems] = useState<Review[]>([]);
  const [cursor, setCursor] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const invalidateRequests = useCallback(() => { generation.current++; }, []);
  const load = useCallback(async (next = "") => {
    const request = ++generation.current;
    setBusy(true); setError("");
    try {
      const query = new URLSearchParams({ limit: "10" });
      if (next) query.set("cursor", next);
      const response = await fetchWithTimeout(freshCatalogURL(`${API_URL}/api/v1/marketplace/listings/${listingId}/reviews?${query}`), { headers: { "Cache-Control": "no-cache" } });
      if (!response.ok) throw new Error("The reviews did not load.");
      const body = await response.json();
      if (request !== generation.current) return;
      const incoming: Review[] = Array.isArray(body.items) ? body.items : [];
      setItems(current => next ? [...current, ...incoming.filter(item => !current.some(old => old.id === item.id))] : incoming);
      setCursor(body.next_cursor || "");
      void loadMyHelpful(token, "service", incoming.map(item => item.id)).then(found => { if (found.size) setMarked(old => new Set([...old, ...found])); });
    } catch (failure) {
      if (request === generation.current) setError(failure instanceof Error ? failure.message : "The reviews did not load");
    } finally { if (request === generation.current) setBusy(false); }
  }, [listingId, token]);
  useEffect(() => {
    setItems([]); setCursor(""); void load();
    return invalidateRequests;
  }, [load, invalidateRequests]);
  useCatalogFreshness(() => load());
  return <View style={styles.section}>
    <Text style={styles.title}>Customer reviews</Text>
    <Text style={styles.help}>Reviews from customers who talked with this provider. Tap Helpful on the ones that helped you.</Text>
    {items.map(item => <View key={item.id} style={styles.review}>
      <View style={styles.row}><Text style={styles.name}>{item.reviewer_name}</Text><ReviewStars rating={item.rating} size={13} /><Text style={styles.score}>{item.rating}/5</Text></View>
      {!!item.review_text && <Text style={styles.body}>{item.review_text}</Text>}
      {!!item.media_urls?.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: 10 }}>{item.media_urls.map((uri, index) => <Pressable key={`${item.id}-${index}`} accessibilityLabel={`View review photo ${index + 1}`} onPress={() => setPhotos(item.media_urls || [])}><ResilientImage uri={uri} resizeMode="cover" style={{ width: 84, height: 84, borderRadius: 10 }} /></Pressable>)}</ScrollView>}
      <Text style={styles.date}>{new Date(item.created_at).toLocaleDateString()}</Text>
      <ReviewHelpfulButton token={token} kind="service" reviewId={item.id} count={item.helpful_count || 0} marked={marked.has(item.id)} onChange={(on, count) => { setMarked(old => { const next = new Set(old); if (on) next.add(item.id); else next.delete(item.id); return next; }); setItems(old => old.map(row => row.id === item.id ? { ...row, helpful_count: count } : row)); }} />
    </View>)}
    {!busy && !error && !items.length && <Text style={styles.body}>No reviews yet. After the provider replies to you in chat, you can rate them here.</Text>}
    {!!error && <><Text style={styles.error}>{error}</Text><Pressable disabled={busy} onPress={() => void load()} style={styles.button}><Text style={styles.score}>Try again</Text></Pressable></>}
    {busy && <AtlSpinner color={theme.color("#FF4747")} />}
    {!!cursor && !error && <Pressable disabled={busy} onPress={() => void load(cursor)} style={styles.button}><Text style={styles.score}>Show more reviews</Text></Pressable>}
    {!!photos && <Modal animationType="fade" onRequestClose={() => setPhotos(null)}><View style={{ flex: 1, backgroundColor: "#000" }}><ListingMediaGallery images={photos} width={screen.width} height={screen.height} /><Pressable accessibilityRole="button" accessibilityLabel="Close photos" onPress={() => setPhotos(null)} style={{ position: "absolute", top: 40, left: 16, width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "#000000A0" }}><Text style={{ color: "#FFF", fontSize: 22, fontWeight: "700" }}>✕</Text></Pressable></View></Modal>}
  </View>;
}
const baseStyles = StyleSheet.create({
  section: { marginTop: 8, padding: 16, backgroundColor: "#FFF" },
  title: { fontSize: 17, fontWeight: "900", color: "#191919" },
  help: { fontSize: 12, color: "#777", marginTop: 4 },
  review: { borderTopWidth: 1, borderColor: "#EEE", paddingVertical: 12, marginTop: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 4 },
  name: { flex: 1, fontWeight: "800", color: "#191919" },
  score: { fontWeight: "800", color: "#A66A00" },
  body: { marginTop: 8, color: "#4F4F4F", lineHeight: 21 },
  date: { color: "#777", fontSize: 11, marginTop: 6 },
  error: { color: "#C9353B", marginTop: 8 },
  button: { minHeight: 44, alignItems: "center", justifyContent: "center" }
});
