import React from 'react';
import {View} from 'react-native';
import {Image} from 'expo-image';
import {gifSource,type ChatGif} from './chatGifs';

// A GIF in a chat bubble. It plays on its own, at its own shape, no wider than maxWidth.
export function ChatGifView({gif,maxWidth=200}:{gif:ChatGif;maxWidth?:number}) {
 const width=Math.min(maxWidth,gif.width||maxWidth),height=Math.min(Math.round(width*(gif.height||1)/(gif.width||1)),maxWidth*1.6);
 return <View accessibilityRole="image" accessibilityLabel={gif.title?`GIF: ${gif.title}`:'GIF'} style={{width,height,borderRadius:10,marginTop:6,overflow:'hidden',backgroundColor:'#8A9A9233'}}>
  <Image source={{uri:gifSource(gif)}} style={{width,height}} contentFit="cover" autoplay accessible={false}/>
 </View>;
}
