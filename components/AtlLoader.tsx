import React, {useEffect, useRef, useState} from 'react';
import {AccessibilityInfo, Animated, Easing, Platform, RefreshControl, StyleSheet, View, type RefreshControlProps, type StyleProp, type ViewStyle} from 'react-native';
import {useTheme} from './ThemeProvider';

// ATL's own loader (owner + Claude web, 22 Dec 2026): the letters A, T and L hop in turn like a
// wave (A, then T 0.15 s later, then L 0.3 s later; about 1.2 s a loop, small bounce on landing).
// Inside the green ATL bubble for pull-to-refresh; letters alone, bigger, for full-page loading.
// With "reduce motion" on, the letters gently fade instead of hopping.
export const ATL_GREEN = '#0F7B5C', ATL_MINT = '#6FE3B5';
export const HOP_STAGGER_MS = 150, HOP_LOOP_MS = 1200;

function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {if (alive) setReduce(value);}).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {alive = false; sub.remove();};
  }, []);
  return reduce;
}

function HopLetter({letter, delay, size, color, reduce}: {letter: string; delay: number; size: number; color: string; reduce: boolean}) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const hop = size * 0.32;
    const loop = Animated.loop(Animated.sequence([
      Animated.delay(delay),
      reduce
        ? Animated.sequence([Animated.timing(value, {toValue: 1, duration: 300, useNativeDriver: true}), Animated.timing(value, {toValue: 0, duration: 300, useNativeDriver: true})])
        : Animated.sequence([
          Animated.timing(value, {toValue: -hop, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true}),
          Animated.timing(value, {toValue: 0, duration: 200, easing: Easing.in(Easing.quad), useNativeDriver: true}),
          Animated.timing(value, {toValue: hop * 0.12, duration: 70, useNativeDriver: true}),
          Animated.timing(value, {toValue: 0, duration: 70, useNativeDriver: true}),
        ]),
      Animated.delay(Math.max(0, HOP_LOOP_MS - delay - (reduce ? 600 : 560))),
    ]));
    loop.start();
    return () => loop.stop();
  }, [value, delay, size, reduce]);
  const motion = reduce ? {opacity: value.interpolate({inputRange: [0, 1], outputRange: [1, 0.35]})} : {transform: [{translateY: value}]};
  // Plain Text (not the themed one) so dark mode and high-contrast text never change the brand colours.
  return <Animated.Text allowFontScaling={false} style={[{fontSize: size, fontWeight: '900', color, letterSpacing: size * 0.06}, motion]}>{letter}</Animated.Text>;
}

export function AtlLetters({size = 34, color = ATL_MINT, style}: {size?: number; color?: string; style?: StyleProp<ViewStyle>}) {
  const reduce = useReduceMotion();
  return <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading" style={[{flexDirection: 'row', alignItems: 'flex-end', gap: size * 0.12}, style]}>
    {['A', 'T', 'L'].map((letter, i) => <HopLetter key={letter} letter={letter} delay={i * HOP_STAGGER_MS} size={size} color={color} reduce={reduce}/>)}
  </View>;
}

// The green bubble (same shape as the Ask ATL chip: one squarer corner) with the hopping letters.
export function AtlBubble({size = 18}: {size?: number}) {
  return <View style={[styles.bubble, {paddingHorizontal: size * 0.75, paddingTop: size * 0.55, paddingBottom: size * 0.35, borderRadius: size * 0.9, borderBottomLeftRadius: size * 0.2}]}>
    <AtlLetters size={size} color="#FFFFFF"/>
  </View>;
}

// Full-page loading: the hopping letters, centred. Brand green on light pages, mint on dark ones
// (pale mint on white was hard to see).
export function AtlPageLoader({style}: {style?: StyleProp<ViewStyle>}) {
  const {dark} = useTheme();
  return <View style={[{alignItems: 'center', justifyContent: 'center', paddingVertical: 48}, style]}><AtlLetters size={40} color={dark ? ATL_MINT : ATL_GREEN}/></View>;
}

// Drop-in for RefreshControl. Android: the pull circle turns brand green; once released, it
// is replaced by the ATL bubble with hopping letters until the data arrives. (Android cannot
// draw anything custom during the pull itself without an extra native library.) iOS keeps
// the system spinner, tinted green.
export function AtlRefreshControl({refreshing, onRefresh, children, style, ...rest}: RefreshControlProps & {children?: React.ReactNode}) {
  if (Platform.OS !== 'android') return <RefreshControl {...rest} style={style} refreshing={refreshing} onRefresh={onRefresh} tintColor={ATL_GREEN} colors={[ATL_GREEN]}>{children}</RefreshControl>;
  return <View style={[{flex: 1}, style]}>
    <RefreshControl {...rest} style={{flex: 1}} refreshing={false} onRefresh={onRefresh} colors={[ATL_GREEN]} progressBackgroundColor="#FFFFFF">{children}</RefreshControl>
    {refreshing && <View pointerEvents="none" style={styles.overlay}><AtlBubble/></View>}
  </View>;
}

const styles = StyleSheet.create({
  bubble: {backgroundColor: ATL_GREEN, alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: {width: 0, height: 2}},
  overlay: {position: 'absolute', top: 10, left: 0, right: 0, alignItems: 'center', zIndex: 10},
});

// Pull-to-refresh for a page: shows the ATL bubble until load() finishes; never runs twice at once.
export function usePullRefresh(load: () => unknown) {
  const [refreshing, setRefreshing] = useState(false), busy = useRef(false), latest = useRef(load);
  latest.current = load;
  const onRefresh = React.useCallback(() => {
    if (busy.current) return;
    busy.current = true; setRefreshing(true);
    void Promise.resolve().then(() => latest.current()).catch(() => {}).finally(() => {busy.current = false; setRefreshing(false);});
  }, []);
  return {refreshing, onRefresh};
}
