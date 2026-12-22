import React, {useRef} from 'react';
import {Animated, type GestureResponderEvent, type StyleProp, type ViewStyle} from 'react-native';

// TikTok-style pinch: spread two fingers to zoom into a photo or video (up to 4x), move them to
// look around, let go and it springs back. One finger is never taken, so swiping to the next
// advert, tap to pause and the side buttons work as before. onActive lets the screen stop its
// own scrolling while two fingers are down.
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

export function PinchZoom({children, style, onActive}: {children: React.ReactNode; style?: StyleProp<ViewStyle>; onActive?: (active: boolean) => void}) {
  const scale = useRef(new Animated.Value(1)).current, x = useRef(new Animated.Value(0)).current, y = useRef(new Animated.Value(0)).current;
  const start = useRef<{distance: number; centre: Point} | null>(null), middle = useRef<Point>({x: 0, y: 0}), active = useRef(false);
  const twoFingers = (event: GestureResponderEvent) => event.nativeEvent.touches.length >= 2;
  const begin = (event: GestureResponderEvent) => {
    start.current = pinchState(event.nativeEvent.touches);
    if (!active.current) {active.current = true; onActive?.(true);}
  };
  const end = () => {
    start.current = null;
    Animated.parallel([
      Animated.spring(scale, {toValue: 1, friction: 7, useNativeDriver: true}),
      Animated.spring(x, {toValue: 0, friction: 7, useNativeDriver: true}),
      Animated.spring(y, {toValue: 0, friction: 7, useNativeDriver: true}),
    ]).start();
    if (active.current) {active.current = false; onActive?.(false);}
  };
  return <Animated.View
    style={[style, {transform: [{translateX: x}, {translateY: y}, {scale}]}]}
    onLayout={event => {const {x: left, y: top, width, height} = event.nativeEvent.layout; middle.current = {x: left + width / 2, y: top + height / 2};}}
    onStartShouldSetResponderCapture={twoFingers}
    onMoveShouldSetResponderCapture={twoFingers}
    onResponderGrant={begin}
    onResponderMove={event => {
      const now = pinchState(event.nativeEvent.touches);
      if (!now) return;
      if (!start.current) {start.current = now; return;}
      const next = pinchTransform(start.current, now, middle.current);
      scale.setValue(next.scale); x.setValue(next.x); y.setValue(next.y);
    }}
    onResponderTerminationRequest={() => !active.current}
    onResponderRelease={end}
    onResponderTerminate={end}>
    {children}
  </Animated.View>;
}
