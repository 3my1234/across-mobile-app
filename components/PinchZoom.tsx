import React, {useMemo, useRef} from 'react';
import {Animated, type StyleProp, type ViewStyle} from 'react-native';
import {Gesture, GestureDetector, GestureHandlerRootView} from 'react-native-gesture-handler';

// TikTok-style pinch: spread two fingers to zoom into a photo or video (up to 4x), move them to
// look around, let go and it springs back. One finger is never taken, so swiping to the next
// advert, tap to pause and the side buttons work as before.
// Built on react-native-gesture-handler (build 113+). The first version used React Native's own
// touch system and never worked on phones: Android's scrolling page took the touches before a
// two-finger pinch could be recognised. The native pinch recogniser stops the page scrolling
// as soon as it starts. Its own root view makes it work inside pop-up windows (Modal) too; inside
// the app's main root it is a plain view.
export const MAX_ZOOM = 4;
type Point = {x: number; y: number};
export function pinchState(touches: readonly {pageX: number; pageY: number}[]): {distance: number; centre: Point} | null {
  if (touches.length < 2) return null;
  const [a, b] = touches;
  return {distance: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY), centre: {x: (a.pageX + b.pageX) / 2, y: (a.pageY + b.pageY) / 2}};
}
// Keep the point between the fingers under the fingers while zooming about the view's middle.
export function pinchTransform(start: {distance: number; centre: Point}, now: {distance: number; centre: Point}, middle: Point) {
  const scale = Math.min(MAX_ZOOM, Math.max(1, start.distance > 0 ? now.distance / start.distance : 1));
  return {scale, x: (start.centre.x - middle.x) * (1 - scale) + (now.centre.x - start.centre.x), y: (start.centre.y - middle.y) * (1 - scale) + (now.centre.y - start.centre.y)};
}
// The touch is claimed the moment a second finger lands on the photo (a two-finger "pan" that
// starts at zero distance). Owner, build 113: zoom needed ~10 tries. The built-in pinch only starts
// after the fingers have spread by Android's touch slop, the same distance a scrolling list needs,
// so the advert feed and photo galleries usually won the race and cancelled the zoom.
export const ZOOM_RULES = {minPointers: 2, minDistance: 0};
type Touch = {x: number; y: number};
export function twoFingers(touches: readonly Touch[]) {
  return pinchState(touches.map(t => ({pageX: t.x, pageY: t.y})));
}
export function PinchZoom({children, style, onActive}: {children: React.ReactNode; style?: StyleProp<ViewStyle>; onActive?: (active: boolean) => void}) {
  const scale = useRef(new Animated.Value(1)).current, x = useRef(new Animated.Value(0)).current, y = useRef(new Animated.Value(0)).current;
  const size = useRef({width: 0, height: 0}), start = useRef<{distance: number; centre: Point} | null>(null), zooming = useRef(false);
  const activeLatest = useRef(onActive); activeLatest.current = onActive;
  const pinch = useMemo(() => {
    const follow = (touches: readonly Touch[]) => {
      const now = twoFingers(touches);
      if (!now) return;
      if (!start.current || start.current.distance <= 0) {start.current = now; return;}
      const next = pinchTransform(start.current, now, {x: size.current.width / 2, y: size.current.height / 2});
      scale.setValue(next.scale); x.setValue(next.x); y.setValue(next.y);
    };
    return Gesture.Pan()
      .runOnJS(true)
      .minPointers(ZOOM_RULES.minPointers)
      .minDistance(ZOOM_RULES.minDistance)
      .onTouchesDown(event => {if (!start.current) {const now = twoFingers(event.allTouches); if (now) start.current = now;}})
      .onTouchesMove(event => follow(event.allTouches))
      .onStart(() => {zooming.current = true; activeLatest.current?.(true);})
      .onFinalize(() => {
        start.current = null;
        if (!zooming.current) return;
        zooming.current = false;
        Animated.parallel([
          Animated.spring(scale, {toValue: 1, friction: 7, useNativeDriver: true}),
          Animated.spring(x, {toValue: 0, friction: 7, useNativeDriver: true}),
          Animated.spring(y, {toValue: 0, friction: 7, useNativeDriver: true}),
        ]).start();
        activeLatest.current?.(false);
      });
  }, [scale, x, y]);
  // The gesture sits on a still outer view, so finger positions are not distorted by the zoom itself.
  // Never give this outer box a zIndex: it would lift the photo above the info card, buttons and
  // captions drawn after it (build 114 hid the advert and listing info this way).
  return <GestureHandlerRootView style={style}>
    <GestureDetector gesture={pinch}>
      <Animated.View collapsable={false} style={{flex: 1}} onLayout={event => {size.current = {width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height};}}>
        <Animated.View style={{flex: 1, transform: [{translateX: x}, {translateY: y}, {scale}]}}>
          {children}
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  </GestureHandlerRootView>;
}
