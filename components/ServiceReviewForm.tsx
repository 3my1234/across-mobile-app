import React, {useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Pressable, TextInput, View} from 'react-native';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {ReviewStars} from './ReviewStars';
import {API_URL} from './config';
import {fetchJSONWithTimeout} from './utils';

// Customers can rate a service once the provider has replied to them in chat.
export function ServiceReviewForm({token, listingID, onSaved}: {token: string | null; listingID: string; onSaved: () => void}) {
  const c = useAccountDesign();
  const [allowed, setAllowed] = useState(false), [existing, setExisting] = useState(false), [rating, setRating] = useState(0), [text, setText] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const alive = useRef(true), saving = useRef(false);
  useEffect(() => {alive.current = true; return () => {alive.current = false;};}, []);
  useEffect(() => {
    setAllowed(false); setExisting(false); setRating(0); setText(''); setNotice(''); setError('');
    if (!token) return;
    let current = true;
    void fetchJSONWithTimeout(`${API_URL}/api/v1/marketplace/listings/${encodeURIComponent(listingID)}/review/mine`, {headers: {Authorization: `Bearer ${token}`}, cache: 'no-store'}, 12000).then(({response, body}) => {
      if (!current || !response.ok) return;
      setAllowed(body.can_review === true);
      if (body.review) {setExisting(true); setRating(Number(body.review.rating) || 0); setText(String(body.review.review_text || ''));}
    }).catch(() => {/* the form simply stays hidden */});
    return () => {current = false;};
  }, [token, listingID]);
  if (!token || !allowed) return null;
  const save = async () => {
    if (saving.current || !rating) return;
    saving.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/marketplace/listings/${encodeURIComponent(listingID)}/review`, {method: 'PUT', headers: {Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'}, body: JSON.stringify({rating, review_text: text.trim()})}, 15000);
      if (!response.ok) throw Error(typeof body?.message === 'string' && body.message ? body.message : 'Your review did not save. Please try again.');
      if (!alive.current) return;
      setExisting(true); setNotice(body.xp_awarded ? `Thank you. You earned ${body.xp_awarded} XP.` : 'Thank you. Your review is saved.'); onSaved();
    } catch (problem) {if (alive.current) setError(problem instanceof Error && !/fetch|network|undefined/i.test(problem.message) ? problem.message : 'No connection. Check your internet and try again.');}
    finally {saving.current = false; if (alive.current) setBusy(false);}
  };
  return <View style={{margin: 16, padding: 16, gap: 10, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface}}>
    <Text style={{fontSize: 17, fontWeight: '800'}}>{existing ? 'Your review' : 'Rate this provider'}</Text>
    <Text style={{fontSize: 13, color: c.muted}}>{existing ? 'You can change your stars or words any time.' : 'You talked with this provider. Tell other people how it went. Your first review gives you 1 XP.'}</Text>
    <ReviewStars rating={rating} size={32} disabled={busy} onChange={setRating}/>
    <TextInput accessibilityLabel="Your review" editable={!busy} value={text} onChangeText={setText} multiline maxLength={1000} placeholder="What was good? What could be better? (optional)" placeholderTextColor={c.muted} style={{minHeight: 80, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: c.line, color: c.text, textAlignVertical: 'top'}}/>
    {!!error && <Text accessibilityRole="alert" style={{color: c.danger}}>{error}</Text>}{!!notice && <Text accessibilityLiveRegion="polite" style={{color: c.accent}}>{notice}</Text>}
    <Pressable accessibilityRole="button" accessibilityState={{disabled: busy || !rating}} disabled={busy || !rating} onPress={() => void save()} style={{minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: c.accent, opacity: busy || !rating ? 0.5 : 1}}>{busy ? <ActivityIndicator color="#FFFFFF"/> : <Text style={{fontWeight: '800', color: c.dark ? '#08251B' : '#FFFFFF'}}>{!rating ? 'Choose the stars first' : existing ? 'Save changes' : 'Send my review'}</Text>}</Pressable>
  </View>;
}
