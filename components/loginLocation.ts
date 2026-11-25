import * as Location from 'expo-location';
import {Alert, Platform} from 'react-native';
import {noteLocationAsked} from './foregroundLocation';

// Asks for location the moment a person logs in, and only for what is missing:
// nothing is shown when location is already allowed and on. Opening the app again
// later never repeats the "turn on location" question; features that need location
// still ask when they are tapped.
export async function locationAtLogin(freshLogin: boolean, current: () => boolean): Promise<Location.LocationObject | null> {
  let permission = await Location.getForegroundPermissionsAsync();
  if (!current()) return null;
  if (!permission.granted && permission.canAskAgain && (freshLogin || permission.status === 'undetermined')) permission = await Location.requestForegroundPermissionsAsync();
  if (!current() || !permission.granted) return null;
  if (!(await Location.hasServicesEnabledAsync())) {
    if (!freshLogin || !current()) return null;
    noteLocationAsked();
    if (Platform.OS !== 'android') {Alert.alert('Turn on location', 'Location is off on your phone. Turn it on in Settings so we can show what is near you.'); return null;}
    try {await Location.enableNetworkProviderAsync();} catch {return null;}
    if (!current()) return null;
  }
  // Location is on. Never show Android's extra "improve accuracy" question here.
  const read = async (accuracy: Location.Accuracy) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {return await Promise.race([Location.getCurrentPositionAsync({accuracy, mayShowUserSettingsDialog: false}), new Promise<null>(resolve => {timer = setTimeout(() => resolve(null), 25000);})]);}
    finally {if (timer) clearTimeout(timer);}
  };
  const usable = (value: Location.LocationObject | null, limit: number) => !!value && value.coords.accuracy != null && value.coords.accuracy <= limit;
  let position = await read(Location.Accuracy.High);
  if (position && !usable(position, 5000) && current()) position = await read(Location.Accuracy.Highest);
  return current() && usable(position, 10000) ? position : null;
}
