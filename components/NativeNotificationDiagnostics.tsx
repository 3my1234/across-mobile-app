import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Pressable,View} from 'react-native';
import {AtlSpinner} from './AtlLoader';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign, accountDesign} from './AccountDesign';
import {API_URL} from './config';
import {fetchJSONWithTimeout} from './utils';

const states: Record<string, string> = {
  pending: 'Waiting to be sent.',
  sending: 'Sending now.',
  retry: 'We will try again. Do not send another test yet.',
  sent: 'Sent. Waiting for your phone to get it.',
  delivered: 'Your phone service got it. Check if it showed and made a sound.',
  failed: 'It did not arrive. Try again. If it keeps failing, contact Support.',
  disabled: 'Notifications are off for this phone. Turn them on, then test again.',
};
export function NativeNotificationDiagnostics({token, notificationId, received}: {token: string; notificationId: string; received: boolean}) {
  const c = useAccountDesign();
  const [status, setStatus] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [updated, setUpdated] = useState('');
  const epoch = useRef(0), flight = useRef<number | null>(null);
  const refresh = useCallback(async () => {
    if (flight.current !== null) return;
    const version = epoch.current; flight.current = version; setBusy(true); setError('');
    try {
      const {response, body} = await fetchJSONWithTimeout(`${API_URL}/api/v1/notifications/test-push/${encodeURIComponent(notificationId)}`, {cache: 'no-store', headers: {Authorization: `Bearer ${token}`}}, 10000);
      if (version !== epoch.current) return;
      if (!response.ok) throw Error(response.status === 404 ? 'We cannot check this test. Look for the notification on your phone.' : 'We could not check. Check your internet and try again.');
      if (!states[body?.status]) throw Error('We could not check. Refresh or contact Support.');
      setStatus(states[body.status]);
      const date = new Date(body.updated_at);
      setUpdated(Number.isFinite(date.getTime()) ? date.toLocaleTimeString() : '');
    } catch (failure) {if (version === epoch.current) setError(failure instanceof Error ? failure.message : 'We could not check. Please try again.');}
    finally {if (flight.current === version) flight.current = null; if (version === epoch.current) setBusy(false);}
  }, [token, notificationId]);
  const invalidate = useCallback(() => {epoch.current++; flight.current = null;}, []);
  useEffect(() => {invalidate(); setStatus(''); setError(''); setUpdated(''); void refresh(); return invalidate;}, [refresh, invalidate]);
  return <View style={{gap: 8}}>
    {!!status && <Text accessibilityRole="alert">{status}</Text>}{!!updated && <Text>Last checked: {updated}</Text>}
    {received && <Text>This app received the test on this phone.</Text>}
    {!!error && <Text accessibilityRole="alert" style={{color: c.danger}}>{error}</Text>}
    {busy && <AtlSpinner/>}<Pressable accessibilityRole="button" disabled={busy} onPress={() => void refresh()} style={[accountDesign.action, {backgroundColor: c.soft, borderColor: c.line}]}><Text>{busy ? 'Checking…' : 'Check again'}</Text></Pressable>
    <Text style={{color: c.muted}}>This can take a few minutes. Leave the app and wait for the notification. If there is no sound, check your volume and that Do Not Disturb is off.</Text>
  </View>;
}
