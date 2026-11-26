import React from 'react';
import {View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {ThemedText as Text} from './ThemeProvider';
import {useOffline} from './networkStatus';

// A calm notice at the top of the app while the phone has no internet.
export function OfflineBar({top = 0}: {top?: number}) {
  const offline = useOffline();
  if (!offline) return null;
  return <View accessibilityRole="alert" accessibilityLiveRegion="polite" pointerEvents="none" style={{position: 'absolute', left: 0, right: 0, top, zIndex: 950, elevation: 950, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 7, paddingHorizontal: 12, backgroundColor: '#3A3020'}}>
    <Ionicons name="cloud-offline-outline" size={16} color="#FFE3A3"/>
    <Text style={{color: '#FFE3A3', fontSize: 13, fontWeight: '700', flexShrink: 1}}>You are offline. Showing what is saved on your phone.</Text>
  </View>;
}
