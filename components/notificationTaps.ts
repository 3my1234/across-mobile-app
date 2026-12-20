// Catches a tapped notification as soon as the app's code loads, before login
// and the start screen have finished. Before this, the tap was only listened for
// once the app was fully signed in, and a tap that came in earlier could be lost:
// the app then opened its normal start screen (for a business, its Overview)
// instead of the chat the notification was about.
import * as Notifications from 'expo-notifications';
import {notificationResponseData} from './notificationResponseData';

export type NotificationTap = {id: string; data: Record<string, any>};

let waiting: NotificationTap | null = null;
const seen = new Set<string>();
const listeners = new Set<(tap: NotificationTap) => void>();

export function acceptNotificationResponse(response: any) {
  if (!response?.notification?.request) return;
  const action = response.actionIdentifier;
  if (action && action !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
  const id = String(response.notification.request.identifier || '');
  if (!id || seen.has(id)) return;
  seen.add(id);
  const tap = {id, data: notificationResponseData(response)};
  // The library remembers the last tap across reloads; once handled here it must not open again.
  try { Notifications.clearLastNotificationResponse(); } catch { /* older native module */ }
  if (listeners.size) listeners.forEach(listener => listener(tap));
  else waiting = tap;
}

let started = false;
export function startNotificationTaps() {
  if (started) return;
  started = true;
  Notifications.addNotificationResponseReceivedListener(acceptNotificationResponse);
  try { acceptNotificationResponse(Notifications.getLastNotificationResponse()); } catch { /* fall back to the async read */ }
  void Notifications.getLastNotificationResponseAsync().then(acceptNotificationResponse).catch(() => {});
}

/** Receives every tap; a tap that came before anyone listened is handed over at once. */
export function onNotificationTap(listener: (tap: NotificationTap) => void) {
  listeners.add(listener);
  if (waiting) { const tap = waiting; waiting = null; listener(tap); }
  return () => { listeners.delete(listener); };
}

/** Test helper: forget everything. */
export function resetNotificationTapsForTest() { waiting = null; seen.clear(); listeners.clear(); started = false; }
