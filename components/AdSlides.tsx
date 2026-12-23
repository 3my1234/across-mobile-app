import React,{useEffect,useRef,useState} from 'react';
import {ScrollView,View} from 'react-native';
import {FitImage} from './mediaFit';
import type {DiscoveryCard} from './discoveryClient';
import {ZoomList} from './PinchZoom';

// Like TikTok: an advert shows its video first and then its photos, side by side.
// Returns the photos that follow the first page (which is the video, or the first photo).
export function photosBeside(card:DiscoveryCard,showsVideo:boolean) {
 const photos=(card.image_urls||[]).filter(Boolean);
 return (showsVideo?photos:photos.slice(1)).slice(0,12);
}
// The next photo is fetched one step ahead, and only for the advert on screen, so people
// who never swipe sideways spend no data on photos they do not see.
export function AdSlides({photos,width,height,top=0,bottom=0,current,enabled,onSide,children}:{photos:string[];width:number;height:number;top?:number;bottom?:number;current:boolean;enabled:boolean;onSide:(side:number)=>void;children:React.ReactNode}) {
 const [reach,setReach]=useState(0),side=useRef(0),report=useRef(onSide);report.current=onSide;
 // A page that was closed and opened again starts from its first side.
 useEffect(()=>{report.current(0);},[]);
 const first=<View style={{width,height}}>{children}</View>;
 if(!photos.length)return first;
 return <ZoomList horizontal><ScrollView horizontal pagingEnabled nestedScrollEnabled scrollEnabled={enabled} showsHorizontalScrollIndicator={false} scrollEventThrottle={32} style={{position:'absolute',top:0,left:0,width,height}} onScroll={event=>{
  const next=Math.max(0,Math.min(photos.length,Math.round(event.nativeEvent.contentOffset.x/width)));
  if(next===side.current)return;
  side.current=next;setReach(previous=>Math.max(previous,next));report.current(next);
 }}>
  {first}
  {photos.map((uri,i)=><View key={i+':'+uri} accessible accessibilityRole="image" accessibilityLabel={`Photo ${i+1} of ${photos.length}`} style={{width,height,backgroundColor:'#050A08'}}>{current&&i<=reach||i<reach?<FitImage backdrop="top" top={top} bottom={bottom} frame={{width,height}} uri={uri} style={{width,height}}/>:null}</View>)}
 </ScrollView></ZoomList>;
}
export function SlideDots({count,at}:{count:number;at:number}) {
 if(count<2)return null;
 return <View pointerEvents="none" accessible accessibilityLabel={`${at+1} of ${count}. Swipe sideways for more.`} style={{flexDirection:'row',justifyContent:'center',gap:5,marginBottom:8}}>{Array.from({length:count},(_,i)=><View key={i} style={{width:i===at?16:6,height:6,borderRadius:3,backgroundColor:i===at?'#FFF':'rgba(255,255,255,0.5)',borderWidth:0.5,borderColor:'rgba(0,0,0,0.35)'}}/>)}</View>;
}
