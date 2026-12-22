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
// The same, from the native pinch's numbers: its scale and the point between the fingers
// (in the view's own coordinates) when the pinch began and now.
export function zoomFromPinch(scale: number, focalStart: Point, focalNow: Point, middle: Point) {
  const s = Math.min(MAX_ZOOM, Math.max(1, scale || 1));
  return {scale: s, x: (focalStart.x - middle.x) * (1 - s) + (focalNow.x - focalStart.x), y: (focalStart.y - middle.y) * (1 - s) + (focalNow.y - focalStart.y)};
}

export function PinchZoom({children, style, onActive}: {children: React.ReactNode; style?: StyleProp<ViewStyle>; onActive?: (active: boolean) => void}) {
  const scale = useRef(new Animated.Value(1)).current, x = useRef(new Animated.Value(0)).current, y = useRef(new Animated.Value(0)).current;
  const size = useRef({width: 0, height: 0}), focal = useRef<Point | null>(null);
  const activeLatest = useRef(onActive); activeLatest.current = onActive;
  const pinch = useMemo(() => Gesture.Pinch()
    .runOnJS(true)
    .onStart(event => {focal.current = {x: event.focalX, y: event.focalY}; activeLatest.current?.(true);})
    .onUpdate(event => {
      const now = {x: event.focalX, y: event.focalY};
      if (!focal.current) focal.current = now;
      const next = zoomFromPinch(event.scale, focal.current, now, {x: size.current.width / 2, y: size.current.height / 2});
      scale.setValue(next.scale); x.setValue(next.x); y.setValue(next.y);
    })
    .onFinalize(() => {
      if (!focal.current) return;
      focal.current = null;
      Animated.parallel([
        Animated.spring(scale, {toValue: 1, friction: 7, useNativeDriver: true}),
        Animated.spring(x, {toValue: 0, friction: 7, useNativeDriver: true}),
        Animated.spring(y, {toValue: 0, friction: 7, useNativeDriver: true}),
      ]).start();
      activeLatest.current?.(false);
    }), [scale, x, y]);
  return <GestureHandlerRootView style={style}>
    <GestureDetector gesture={pinch}>
      <Animated.View collapsable={false} style={{flex: 1, zIndex: 5, transform: [{translateX: x}, {translateY: y}, {scale}]}} onLayout={event => {size.current = {width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height};}}>
        {children}
      </Animated.View>
    </GestureDetector>
  </GestureHandlerRootView>;
}
