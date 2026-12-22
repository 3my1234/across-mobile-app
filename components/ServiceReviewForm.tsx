import React, {useEffect, useRef, useState} from 'react';
import {Alert,Pressable,ScrollView,TextInput,View} from 'react-native';
import {AtlSpinner} from './AtlLoader';
import {ResilientImage} from './ResilientImage';
import {chooseLibraryMedia} from './mediaLibraryPicker';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {ReviewStars} from './ReviewStars';
import {API_URL} from './config';
import {fetchJSONWithTimeout, uploadReviewImage} from './utils';

// Customers can rate a service once the provider has replied to them in chat.
export function ServiceReviewForm({token, listingID, onSaved}: {token: string | null; listingID: string; onSaved: () => void}) {
  const c = useAccountDesign();
  const [allowed, setAllowed] = useState(false), [existing, setExisting] = useState(false), [rating, setRating] = useState(0), [text, setText] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState(''), [photos, setPhotos] = useState<string[]>([]);
  const alive = useRef(true), saving = useRef(false);
  useEffect(() => {alive.current = true; return () => {alive.current = false;};}, []);
  useEffect(() => {
    setAllowed(false); setExisting(false); setRating(0); setText(''); setPhotos([]); setNotice(''); setError('');
    if (!token) return;
    let current = true;
    void fetchJSONWithTimeout(`${API_URL}/api/v1/marketplace/listings/${encodeURIComponent(listingID)}/review/mine`, {headers: {Authorization: `Bearer ${token}`}, cache: 'no-store'}, 12000).then(({response, body}) => {
      if (!current || !response.ok) return;
      setAllowed(body.can_review === true);
      if (body.review) {setExisting(true); setRating(Number(body.review.rating) || 0); setText(String(body.review.review_text || '')); setPhotos(Array.isArray(body.review.media_urls) ? body.review.media_urls.slice(0, 4) : []);}
    }).catch(() => {/* the form simply stays hidden */});
    return () => {current = false;};
  }, [token, listingID]);
  if (!token || !allowed) return null;
  const addPhoto = async () => {
    if (busy || photos.length >= 4) return;
    const picked = await chooseLibraryMedia({mediaTypes: ['images'], quality: 0.8});
    if (picked.canceled || !picked.assets[0]) return;
    setBusy(true); setError('');
    try {const asset = picked.assets[0]; const url = await uploadReviewImage(token, asset.uri, asset.mimeType || 'image/jpeg', asset.fileName || 'review.jpg'); if (alive.current) setPhotos(items => [...items, url].slice(0, 4));}
    catch (problem) {Alert.alert('The photo did not upload', problem instanceof Error ? problem.message : '');}
    finally {if (alive.current) setBusy(false);}
  };
  const save = async () => {
    if (saving.current || !rating) return;
    saving.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/marketplace/listings/${encodeURIComponent(listingID)}/review`, {method: 'PUT', headers: {Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'}, body: JSON.stringify({rating, review_text: text.trim(), media_urls: photos})}, 15000);
      if (!response.ok) throw Error(typeof body?.message === 'string' && body.message ? body.message : 'Your review did not save. Please try again.');
      if (!alive.current) return;
      if (rating >= 4) void import('./reviewPrompt').then(m => m.askForReviewAfterHappyMoment()).catch(() => {});
      setExisting(true); setNotice(body.xp_awarded ? `Thank you. You earned ${body.xp_awarded} XP.` : 'Thank you. Your review is saved.'); onSaved();
    } catch (problem) {if (alive.current) setError(problem instanceof Error && !/fetch|network|undefined/i.test(problem.message) ? problem.message : 'No connection. Check your internet and try again.');}
    finally {saving.current = false; if (alive.current) setBusy(false);}
  };
  return <View style={{margin: 16, padding: 16, gap: 10, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface}}>
    <Text style={{fontSize: 17, fontWeight: '800'}}>{existing ? 'Your review' : 'Rate this provider'}</Text>
    <Text style={{fontSize: 13, color: c.muted}}>{existing ? 'You can change your stars, words or photos any time.' : 'You talked with this provider. Tell other people how it went. Your first review gives you 1 XP.'}</Text>
    <ReviewStars rating={rating} size={32} disabled={busy} onChange={setRating}/>
    <TextInput accessibilityLabel="Your review" editable={!busy} value={text} onChangeText={setText} multiline maxLength={1000} placeholder="What was good? What could be better? (optional)" placeholderTextColor={c.muted} style={{minHeight: 80, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: c.line, color: c.text, textAlignVertical: 'top'}}/>
    <View style={{gap: 8}}>
      {!!photos.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8}}>{photos.map((uri, index) => <View key={uri}><ResilientImage uri={uri} resizeMode="cover" style={{width: 76, height: 76, borderRadius: 10}}/><Pressable accessibilityRole="button" accessibilityLabel={`Remove photo ${index + 1}`} disabled={busy} onPress={() => setPhotos(items => items.filter(item => item !== uri))} style={{position: 'absolute', top: 2, right: 2, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000000B0'}}><Text style={{color: '#FFF', fontWeight: '800'}}>✕</Text></Pressable></View>)}</ScrollView>}
      {photos.length < 4 && <Pressable accessibilityRole="button" disabled={busy} onPress={() => void addPhoto()} style={{alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: c.line, opacity: busy ? 0.5 : 1}}><Text style={{fontWeight: '700', color: c.accent}}>{photos.length ? `Add another photo (${photos.length}/4)` : 'Add photos (up to 4)'}</Text></Pressable>}
      <Text style={{fontSize: 12, color: c.muted}}>Photos help other customers see the real work.</Text>
    </View>
    {!!error && <Text accessibilityRole="alert" style={{color: c.danger}}>{error}</Text>}{!!notice && <Text accessibilityLiveRegion="polite" style={{color: c.accent}}>{notice}</Text>}
    <Pressable accessibilityRole="button" accessibilityState={{disabled: busy || !rating}} disabled={busy || !rating} onPress={() => void save()} style={{minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: c.accent, opacity: busy || !rating ? 0.5 : 1}}>{busy ? <AtlSpinner color="#FFFFFF"/> : <Text style={{fontWeight: '800', color: c.dark ? '#08251B' : '#FFFFFF'}}>{!rating ? 'Choose the stars first' : existing ? 'Save changes' : 'Send my review'}</Text>}</Pressable>
  </View>;
}
