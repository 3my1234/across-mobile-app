import React, {useState} from 'react';
import {Alert, Pressable} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {ThemedText as Text} from './ThemeProvider';
import {API_URL} from './config';
import {fetchJSONWithTimeout} from './utils';

export type ReviewKind = 'product' | 'service';

// Which of these reviews the signed-in person already marked helpful.
export async function loadMyHelpful(token: string | null, kind: ReviewKind, ids: string[]): Promise<Set<string>> {
  if (!token || !ids.length) return new Set();
  try {
    const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/reviews/helpful/mine?kind=${kind}&ids=${ids.slice(0, 50).map(encodeURIComponent).join(',')}`, {headers: {Authorization: `Bearer ${token}`}, cache: 'no-store'}, 12000);
    return new Set(response.ok && Array.isArray(body?.items) ? body.items : []);
  } catch {return new Set();}
}

export async function setHelpful(token: string, kind: ReviewKind, id: string, helpful: boolean) {
  const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/reviews/${kind}/${encodeURIComponent(id)}/helpful`, {method: helpful ? 'POST' : 'DELETE', headers: {Authorization: `Bearer ${token}`}}, 12000);
  if (!response.ok) throw Error(typeof body?.message === 'string' && body.message ? body.message : 'That did not work. Please try again.');
  return {helpful: body.helpful === true, count: Number(body.helpful_count) || 0};
}

export function helpfulLabel(count: number) {
  return count > 0 ? `Helpful (${count})` : 'Helpful';
}

// "Helpful" pill under a review, like on big shopping apps. One tap marks it,
// a second tap takes it back. Your own review has no button.
export function ReviewHelpfulButton({token, kind, reviewId, count, marked, own, onChange}: {token: string | null; kind: ReviewKind; reviewId: string; count: number; marked: boolean; own?: boolean; onChange: (marked: boolean, count: number) => void}) {
  const [busy, setBusy] = useState(false);
  if (own) return count > 0 ? <Text style={{fontSize: 12, color: '#777', marginTop: 8}}>{count} {count === 1 ? 'person' : 'people'} found this helpful</Text> : null;
  const press = async () => {
    if (busy) return;
    if (!token) {Alert.alert('Sign in first', 'Sign in to mark a review as helpful.'); return;}
    const next = !marked;
    setBusy(true);
    onChange(next, Math.max(0, count + (next ? 1 : -1)));
    try {const saved = await setHelpful(token, kind, reviewId, next); onChange(saved.helpful, saved.count);}
    catch (problem) {onChange(marked, count); Alert.alert('Not saved', problem instanceof Error && !/fetch|network/i.test(problem.message) ? problem.message : 'No connection. Check your internet and try again.');}
    finally {setBusy(false);}
  };
  return <Pressable accessibilityRole="button" accessibilityState={{selected: marked, busy}} accessibilityLabel={marked ? `You found this helpful. ${count} in total. Tap to undo.` : `Mark as helpful. ${count} people found this helpful.`} hitSlop={6} onPress={() => void press()}
    style={{flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 8, minHeight: 34, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1, borderColor: marked ? '#12805F' : '#D0D0D0', backgroundColor: marked ? '#E3F8EF' : 'transparent'}}>
    <Ionicons name={marked ? 'thumbs-up' : 'thumbs-up-outline'} size={15} color={marked ? '#12805F' : '#595959'}/>
    <Text style={{fontSize: 13, fontWeight: '700', color: marked ? '#12805F' : '#595959'}}>{helpfulLabel(count)}</Text>
  </Pressable>;
}
