import React, {useEffect, useRef, useState} from 'react';
import {AccessibilityInfo, Animated, Easing, Platform, RefreshControl, StyleSheet, View, type RefreshControlProps, type StyleProp, type ViewStyle} from 'react-native';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';
import {ZoomList} from './PinchZoom';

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
  return <View style={[{alignItems: 'center', justifyContent: 'center', paddingVertical: 48}, style]}><AtlBubble size={24}/></View>;
}

// Drop-in for RefreshControl. Android: our own pull-to-refresh on react-native-gesture-handler
// (owner, 23 Dec: only ATL's loader may ever show). Android's own pull circle could not be hidden:
// a "transparent" circle still drew a white disc with a shadow, and moving it off-screen stopped
// refreshes firing. Here the ATL bubble slides down and grows with the finger; let go past the
// line and it stays, letters hopping, until the data arrives. iOS keeps the system spinner,
// tinted green.
export const PULL_TRIGGER_DP = 90;
// The pull starts after 20 dp downward, and gives up if the finger moves up or sideways first, so
// normal scrolling and sideways swipes are left alone. It is only switched on while the list sits
// at the very top. (Starting it by hand needs react-native-reanimated, which the app does not use.)
export const PULL_RULES = {activeOffsetY: 20, failOffsetY: -8, failOffsetX: [-24, 24] as [number, number]};
// How far the bubble has come: 0 (hidden) to 1 (far enough to refresh), with resistance after that.
export function pullProgress(translationY: number) {
  const p = Math.max(0, translationY) * 0.5 / PULL_TRIGGER_DP;
  return p <= 1 ? p : 1 + (p - 1) * 0.25;
}
export function AtlRefreshControl({refreshing, onRefresh, children, style, enabled = true, ...rest}: RefreshControlProps & {children?: React.ReactNode}) {
  if (Platform.OS !== 'android') return <RefreshControl {...rest} enabled={enabled} style={style} refreshing={refreshing} onRefresh={onRefresh} tintColor={ATL_GREEN} colors={[ATL_GREEN]}>{children}</RefreshControl>;
  return <AndroidPull refreshing={refreshing} onRefresh={onRefresh} enabled={enabled} style={style}>{children}</AndroidPull>;
}
function AndroidPull({refreshing, onRefresh, enabled, style, children}: {refreshing: boolean; onRefresh?: () => void; enabled: boolean; style?: StyleProp<ViewStyle>; children?: React.ReactNode}) {
  const progress = useRef(new Animated.Value(0)).current;
  const [pulling, setPulling] = useState(false), [atTop, setAtTop] = useState(true);
  const latest = useRef(onRefresh); latest.current = onRefresh;
  useEffect(() => {Animated.spring(progress, {toValue: refreshing ? 1 : 0, friction: 8, useNativeDriver: true}).start();}, [refreshing, progress]);
  const active = enabled && atTop && !refreshing;
  // The list is registered with the gesture library too (ZoomList): otherwise Android hands the
  // drag to the list the moment it moves and the library cancels the pull (tested 23 Dec). Past
  // 20 dp downward at the top, the pull takes over from the list. ZoomList also lets a photo on the
  // page zoom first time. One finger only, so a pinch never triggers a refresh.
  const gesture = React.useMemo(() => Gesture.Pan().runOnJS(true).enabled(active).maxPointers(1)
    .activeOffsetY(PULL_RULES.activeOffsetY).failOffsetY(PULL_RULES.failOffsetY).failOffsetX(PULL_RULES.failOffsetX)
    .onStart(() => setPulling(true))
    .onUpdate(event => progress.setValue(pullProgress(event.translationY)))
    .onEnd(event => {
      if (pullProgress(event.translationY) >= 1) latest.current?.();
      else Animated.spring(progress, {toValue: 0, friction: 8, useNativeDriver: true}).start();
    })
    .onFinalize(() => setPulling(false)), [active, progress]);
  // Follow the list's scroll position so the pull is only on at the very top.
  const child = React.Children.only(children) as React.ReactElement<any>;
  const list = React.cloneElement(child, {overScrollMode: atTop ? 'never' : child.props.overScrollMode, onScroll: (event: any) => {
    const top = (event?.nativeEvent?.contentOffset?.y || 0) <= 1;
    setAtTop(was => was === top ? was : top);
    if (typeof child.props.onScroll === 'function') child.props.onScroll(event);
  }});
  const show = pulling || refreshing;
  return <GestureDetector gesture={gesture}>
    <View collapsable={false} style={[{flex: 1}, style]}>
      <ZoomList>{list}</ZoomList>
      {show && <Animated.View pointerEvents="none" style={[styles.overlay, {opacity: progress.interpolate({inputRange: [0, 0.35, 1], outputRange: [0, 1, 1]}), transform: [{translateY: progress.interpolate({inputRange: [0, 1, 2], outputRange: [-50, 0, 12], extrapolate: 'clamp'})}, {scale: progress.interpolate({inputRange: [0, 1, 2], outputRange: [0.5, 1, 1.05], extrapolate: 'clamp'})}]}]}>
        <AtlBubble/>
      </Animated.View>}
    </View>
  </GestureDetector>;
}

const styles = StyleSheet.create({
  bubble: {backgroundColor: ATL_GREEN, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.7)', alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: {width: 0, height: 2}},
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

// Drop-in replacement for React Native's ActivityIndicator (owner, 23 Dec 2026: "everywhere a
// loader shows, let it be ours"). Same props; "small" fits inside buttons, "large" for pages.
type SpinnerProps = {size?: 'small' | 'large' | number; color?: string; style?: StyleProp<ViewStyle>; accessibilityLabel?: string; pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only'; testID?: string; animating?: boolean};
export function AtlSpinner({size = 'small', style, accessibilityLabel, pointerEvents, testID, animating = true}: SpinnerProps) {
  if (!animating) return null;
  // Owner, 23 Dec: one uniform loader everywhere, so the colour prop is ignored on purpose:
  // every loader is the green ATL bubble, only its size changes to fit (buttons, pages).
  const letters = typeof size === 'number' ? Math.max(10, Math.round(size * 0.5)) : size === 'large' ? 20 : 12;
  return <View pointerEvents={pointerEvents} testID={testID} accessibilityLabel={accessibilityLabel} style={[{alignItems: 'center', justifyContent: 'center'}, style]}>
    <AtlBubble size={letters}/>
  </View>;
}
