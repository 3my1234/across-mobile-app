import React from 'react';
import {Text, View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';

// Hold a video to watch it at double speed, as on TikTok (owner, 22 Dec 2026). Let go and it is
// back to normal. A quick tap still pauses or plays.
export const FAST_RATE = 2;
export const HOLD_MS = 300;
export const videoRate = (fast: boolean) => fast ? FAST_RATE : 1;
export function SpeedBadge({top}: {top: number}) {
  return <View pointerEvents="none" accessibilityLiveRegion="polite" style={{position: 'absolute', top, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.6)'}}>
    <Text style={{color: '#FFF', fontWeight: '700', fontSize: 14}}>{FAST_RATE}x</Text>
    <Ionicons name="play-forward" size={14} color="#FFF"/>
  </View>;
}
