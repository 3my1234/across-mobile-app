import React, {useEffect, useState} from 'react';
import {StyleSheet, View, type LayoutChangeEvent} from 'react-native';
import type {VideoPlayer} from 'expo-video';
import {ResilientImage} from './ResilientImage';

type Size = {width: number; height: number};

// TikTok rule: a photo or video fills the screen only when its shape is close to
// the screen's shape (a little trimmed off the sides at most). Anything else, such
// as a wide video or a square photo, is shown whole on black so nothing is lost.
// Until the size is known, show it whole.
export function tiktokFit(media?: Size | null, box?: Size | null): 'cover' | 'contain' {
  if (!media || !box || !(media.width > 0 && media.height > 0 && box.width > 0 && box.height > 0)) return 'contain';
  const ratio = (media.width / media.height) / (box.width / box.height);
  return ratio >= 0.82 && ratio <= 1.22 ? 'cover' : 'contain';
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
export function FitImage({backdrop = 'blur', ...props}: React.ComponentProps<typeof ResilientImage> & {backdrop?: 'blur' | 'none'}) {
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
