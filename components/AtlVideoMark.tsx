import React from 'react';
import {StyleSheet, Text, View, type ViewStyle} from 'react-native';

// The ATL Xpres mark shown on every video played in the app, like TikTok's corner
// logo. It is drawn over the player (not burned into the file), so it appears on all
// videos, old and new, and costs nothing to encode. Not read out by screen readers.
export function AtlVideoMark({style}: {style?: ViewStyle}) {
  return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.mark, style]}>
    <Text allowFontScaling={false} style={styles.big}>Atl</Text>
    <Text allowFontScaling={false} style={styles.small}>xpres</Text>
  </View>;
}
const shadow = {textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 3, textShadowOffset: {width: 0, height: 1}};
const styles = StyleSheet.create({
  mark: {position: 'absolute', alignItems: 'flex-start', opacity: 0.8},
  big: {color: '#FFF', fontSize: 17, lineHeight: 18, fontWeight: '900', letterSpacing: -0.3, ...shadow},
  small: {color: '#FFF', fontSize: 11, lineHeight: 12, fontWeight: '800', ...shadow},
});
