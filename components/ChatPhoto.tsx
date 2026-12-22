import React,{useEffect,useState} from 'react';
import {Pressable,StyleProp,View,ViewStyle} from 'react-native';
import {AtlSpinner} from './AtlLoader';
import {Image} from 'expo-image';
import {ThemedText as Text} from './ThemeProvider';
import {sentChatPhoto} from './chatImages';

// A photo in a chat. The sender sees their own copy at once; a received photo shows that
// it is loading, tries again by itself on a weak connection, then offers a tap.
// Chat photo links are signed and change every time the chat loads, so the saved copy
// on the phone is found by the photo's address without the signature.
export const chatPhotoCacheKey=(uri:string)=>/^https?:/.test(uri)?uri.split('?')[0]:undefined;
export function ChatPhoto({uri,width,height,onOpen}:{uri:string;width:number;height:number;onOpen:(uri:string)=>void}) {
 const [localFailed,setLocalFailed]=useState(false),[loaded,setLoaded]=useState(false),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 const local=localFailed?'':sentChatPhoto(uri),source=local||uri;
 useEffect(()=>{setLoaded(false);setFailed(false);setAttempt(0);},[source]);
 useEffect(()=>{if(!failed||attempt>=3)return;const timer=setTimeout(()=>{setFailed(false);setAttempt(value=>value+1);},1500*(attempt+1));return()=>clearTimeout(timer);},[failed,attempt]);
 const gaveUp=failed&&attempt>=3;
 const box:StyleProp<ViewStyle>={width,height,borderRadius:10,marginTop:6,overflow:'hidden',backgroundColor:'#8A9A9233',alignItems:'center',justifyContent:'center'};
 return <Pressable accessibilityLabel={gaveUp?'Load chat photo again':'View chat photo'} onPress={()=>{if(gaveUp){setFailed(false);setAttempt(0);}else onOpen(source);}}><View style={box}>
  {!failed&&<Image key={source+attempt} source={{uri:source,cacheKey:chatPhotoCacheKey(source)}} cachePolicy="memory-disk" style={{width,height}} contentFit="cover" onLoad={()=>setLoaded(true)} onError={()=>{if(local)setLocalFailed(true);else setFailed(true);}}/>}
  {gaveUp?<Text style={{fontSize:12,padding:8,textAlign:'center'}}>Photo did not load. Tap to try again.</Text>:!loaded&&<AtlSpinner style={{position:'absolute'}}/>}
 </View></Pressable>;
}
