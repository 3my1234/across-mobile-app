import React, {useEffect, useState} from 'react';
import {BackHandler,Pressable,StyleSheet,View} from 'react-native';
import {AtlSpinner} from './AtlLoader';
import {StatusBar} from 'expo-status-bar';
import {ThemedText as Text} from './ThemeProvider';
import {DiscoveryCard, discoveryFeed} from './discoveryClient';
import {SponsoredViewer} from './SponsoredViewer';
import {customerEntryEnabled} from './customerEntryConfig';

const coverStyle=[StyleSheet.absoluteFill,{zIndex:1000,elevation:1000,backgroundColor:'#060A08'}];
// Stays drawn underneath the business screen. Android slides that screen away before the
// page below is redrawn, so a cover added only at that moment appears too late.
export function CustomerEntryCover() {return <View pointerEvents="none" style={coverStyle}/>;}
export function CustomerEntryAds({token, market, onClose, onDetails}: {token:string; market:{country:string;state:string;city:string}; onClose:()=>void; onDetails:(card:DiscoveryCard)=>void}) {
 const [cards,setCards]=useState<DiscoveryCard[]|null>(null),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 // One slow or failed request must not silently skip the adverts. Retry twice, then
 // let the person choose. Only a confirmed empty feed goes straight to Home.
 useEffect(()=>{
  let live=true,tries=0,timer:ReturnType<typeof setTimeout>|undefined;setFailed(false);
  const load=()=>{void Promise.all([customerEntryEnabled(),discoveryFeed({owner:token,...market})]).then(([enabled,feed])=>{
   if(live)setCards(enabled?feed.promoted.filter(card=>card.placement==='promoted'):[]);
  }).catch(()=>{if(!live)return;if(tries<2){tries++;timer=setTimeout(load,1500*tries);}else setFailed(true);});};
  load();return()=>{live=false;if(timer)clearTimeout(timer);};
 },[token,market.country,market.state,market.city,attempt]);
 useEffect(()=>{if(cards?.length===0)onClose();},[cards]);
 const first=cards?.[0];
 useEffect(()=>{if(first)return;const back=BackHandler.addEventListener('hardwareBackPress',()=>{onClose();return true;});return()=>back.remove();},[!first]);
 const cover=(content:React.ReactNode)=><View accessibilityViewIsModal style={[...coverStyle,{alignItems:'center',justifyContent:'center',gap:20,padding:24}]}><StatusBar style="light"/>{content}</View>;
 if(first)return <>{cover(null)}<SponsoredViewer cards={cards} selected={first} token={token} active entry market={market} onClose={onClose} onDetails={onDetails}/></>;
 return cover(<>
  {failed?<><Text style={{color:'#fff',textAlign:'center'}}>The adverts did not load. Check your internet and try again.</Text><Pressable accessibilityRole="button" onPress={()=>setAttempt(value=>value+1)} style={{padding:16}}><Text style={{color:'#75FFCB',fontWeight:'700'}}>Try again</Text></Pressable></>:cards===null?<><AtlSpinner color="#75FFCB"/><Text style={{color:'#fff'}}>Loading adverts…</Text></>:<Text style={{color:'#fff',textAlign:'center'}}>No adverts right now.</Text>}
  <Pressable accessibilityRole="button" onPress={onClose} style={{padding:16}}><Text style={{color:'#75FFCB',fontWeight:'700'}}>Go to Home</Text></Pressable>
 </>);
}
