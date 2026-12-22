import React, {useEffect, useState} from 'react';
import {Image as NativeImage, StyleSheet, View, type LayoutChangeEvent} from 'react-native';
import type {VideoPlayer} from 'expo-video';
import {ResilientImage} from './ResilientImage';

type Size = {width: number; height: number};

// Each photo's shape, remembered for the session, so a photo you scroll back to (or one measured
// ahead of time) is drawn in its place at once instead of loading first and then moving.
const sizes = new Map<string, Size>();
export function knownSize(uri?: string | null): Size | null {
  return uri ? sizes.get(uri) ?? null : null;
}
export function rememberSize(uri: string | null | undefined, size: Size | null | undefined) {
  if (!uri || !size || !(size.width > 0 && size.height > 0) || sizes.has(uri)) return;
  if (sizes.size >= 500) sizes.delete(sizes.keys().next().value as string);
  sizes.set(uri, {width: size.width, height: size.height});
}
// Measure the next adverts' photos before they are reached.
export function measureAhead(uris: (string | null | undefined)[]) {
  for (const uri of uris) {
    if (!uri || sizes.has(uri) || !/^https:\/\//i.test(uri)) continue;
    NativeImage.getSize(uri, (width, height) => rememberSize(uri, {width, height}), () => {});
  }
}

// TikTok rule: a photo or video fills the screen only when its shape is close to
// the screen's shape (a little trimmed off the sides at most). Anything else, such
// as a wide video or a square photo, is shown whole on black so nothing is lost.
// Until the size is known, show it whole.
export function tiktokFit(media?: Size | null, box?: Size | null): 'cover' | 'contain' {
  if (!media || !box || !(media.width > 0 && media.height > 0 && box.width > 0 && box.height > 0)) return 'contain';
  const ratio = (media.width / media.height) / (box.width / box.height);
  return ratio >= 0.82 && ratio <= 1.4 ? 'cover' : 'contain';
}

// The size of the video being played, once the player knows it.
export function useVideoSize(player: VideoPlayer): Size | null {
  const [size, setSize] = useState<Size | null>(() => player.videoTrack?.size || null);
  useEffect(() => {
    setSize(player.videoTrack?.size || null);
    const sub = player.addListener('videoTrackChange', ({videoTrack}) => setSize(videoTrack?.size || null));
    return () => sub.remove();
  }, [player]);
  return size;
}

export function useBoxSize(initial?: Size | null) {
  const [box, setBox] = useState<Size | null>(initial || null);
  const onLayout = (event: LayoutChangeEvent) => {const {width, height} = event.nativeEvent.layout; if (width > 0 && height > 0) setBox(old => old && old.width === width && old.height === height ? old : {width, height});};
  return [box, onLayout] as const;
}

// A photo that follows the TikTok rule above inside whatever box it is given.
// When it is shown whole (contain), the empty space is filled with a blurred,
// darkened copy of the same photo instead of plain bars. Full-screen viewers
// pass backdrop="none" to keep the classic black.
// Feed rule (owner, Dec 2026): a tall photo or video fills the screen; a square or wide
// one is shown whole on a plain dark fill. When the height of the details card is known
// (bottom > 0) the picture is centred between the top bar and the card, as TikTok does, so a
// 3:4 photo sits right above the details and a wide one gets two small bands, not one big gap.
export function topBox(media: Size | null | undefined, box: Size | null | undefined, top: number, bottom = 0) {
  if (!media || !box || tiktokFit(media, box) === 'cover') return null;
  const natural = box.width * media.height / media.width;
  if (bottom <= 0) return {position: 'absolute' as const, left: 0, right: 0, top, height: Math.min(natural, Math.max(160, box.height * 0.6 - top))};
  // Picture frame = top of the screen down to the details card. A shape within 25% of the
  // frame's (25% short, 35% wide, so a 3:4 phone photo fills even a tall 20:9 phone) fills it
  // with a small trim; anything else, like 4:5, square or wide, is centred whole.
  if (frameFit(media, box, bottom) === 'cover') return {position: 'absolute' as const, left: 0, right: 0, top: 0, height: box.height - bottom};
  const room = Math.max(160, box.height - top - bottom), height = Math.min(natural, room);
  return {position: 'absolute' as const, left: 0, right: 0, top: top + Math.max(0, (room - height) / 2), height};
}
export function frameFit(media: Size | null | undefined, box: Size | null | undefined, bottom: number): 'cover' | 'contain' {
  if (!media || !box || bottom <= 0 || !(media.width > 0 && media.height > 0 && box.width > 0 && box.height - bottom > 160)) return 'contain';
  const ratio = (media.width / media.height) / (box.width / (box.height - bottom));
  return ratio >= 0.75 && ratio <= 1.35 ? 'cover' : 'contain';
}

export function FitImage({backdrop = 'blur', top = 0, bottom = 0, frame, ...props}: React.ComponentProps<typeof ResilientImage> & {backdrop?: 'blur' | 'none' | 'top'; top?: number; bottom?: number; frame?: Size}) {
  return backdrop === 'top' ? <TopImage top={top} bottom={bottom} frame={frame} {...props}/> : <ClassicImage backdrop={backdrop} {...props}/>;
}
function ClassicImage({backdrop, ...props}: React.ComponentProps<typeof ResilientImage> & {backdrop: 'blur' | 'none'}) {
  const [media, setMedia] = useState<Size | null>(null);
  const [box, onLayout] = useBoxSize();
  const fit = tiktokFit(media, box);
  const main = <ResilientImage {...props} style={backdrop === 'blur' ? [StyleSheet.absoluteFill, {backgroundColor: 'transparent'}] : props.style} resizeMode={fit} onLayout={backdrop === 'blur' ? undefined : event => {onLayout(event); props.onLayout?.(event);}} onLoad={event => {const {width, height} = event.nativeEvent.source; if (width > 0 && height > 0) setMedia({width, height}); props.onLoad?.(event);}}/>;
  if (backdrop !== 'blur') return main;
  return <View style={[props.style, {overflow: 'hidden', backgroundColor: '#0B110E'}]} onLayout={event => {onLayout(event); props.onLayout?.(event);}}>
    {fit === 'contain' && !!media && <>
      <ResilientImage uri={props.uri} uris={props.uris} fallbackUri="" accessible={false} resizeMode="cover" blurRadius={28} style={[StyleSheet.absoluteFill, {backgroundColor: 'transparent'}]}/>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, {backgroundColor: 'rgba(0,0,0,0.28)'}]}/>
    </>}
    {main}
  </View>;
}

// Shown whole at the top of a plain dark page when its shape is not close to the screen's.
// The photo stays hidden until its shape is known, so it never shows in one place and then jumps.
function TopImage({top, bottom, frame, ...props}: React.ComponentProps<typeof ResilientImage> & {top: number; bottom: number; frame?: Size}) {
  const [media, setMedia] = useState<Size | null>(() => knownSize(props.uri));
  const [box, onLayout] = useBoxSize(frame);
  const placed = topBox(media, box, top, bottom);
  return <View style={[props.style, {overflow: 'hidden', backgroundColor: '#050A08'}]} onLayout={event => {onLayout(event); props.onLayout?.(event);}}>
    <ResilientImage {...props} style={[placed || StyleSheet.absoluteFill, {backgroundColor: 'transparent', opacity: media ? 1 : 0}]} resizeMode={placed ? frameFit(media, box, bottom) : tiktokFit(media, box)} onLoad={event => {const {width, height} = event.nativeEvent.source; if (width > 0 && height > 0) {rememberSize(props.uri, {width, height}); setMedia(previous => previous && previous.width === width && previous.height === height ? previous : {width, height});} props.onLoad?.(event);}}/>
  </View>;
}
