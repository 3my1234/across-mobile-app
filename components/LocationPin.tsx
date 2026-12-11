import React from 'react';
import {Alert,Pressable,Linking,View} from 'react-native';
import {ThemedText as Text} from './ThemeProvider';
import {ChatLocation,validLocation,locationMapURL,locationDirectionsURL} from './chatLocation';
import {LocationGraphic} from './LocationGraphic';

const GREEN='#12805F';
// A shared place in a chat, kept small so it fits small phones (a 1 GB Samsung A2 Core
// showed the old tall card pushing the Send button off screen).
// draft: the one-line bar above the message box before sending, with its own remove (x).
// otherwise: the card inside the message bubble, with "Directions" and "Map".
export function LocationPin({pin,draft=false,capturedAt,source,onRemove,removeDisabled=false}:{pin?:ChatLocation|null;draft?:boolean;capturedAt?:number;source?:'gps'|'map';onRemove?:()=>void;removeDisabled?:boolean}){
 if(!validLocation(pin))return null;
 const open=(url:string)=>{void Linking.openURL(url).catch(()=>Alert.alert('The map did not open','Your phone needs a map app or browser. Please try again.'));};
 const accuracy=typeof pin.accuracy_m==='number'&&Number.isFinite(pin.accuracy_m)&&pin.accuracy_m>=0?`about ${Math.ceil(pin.accuracy_m)} m`:'';
 if(draft){
  const when=Number.isFinite(capturedAt)?`${source==='map'?'Chosen':'GPS'} ${new Date(capturedAt!).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}`:'';
  return <View style={{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:6,paddingHorizontal:8,borderRadius:12,borderWidth:1,borderColor:GREEN+'55',backgroundColor:GREEN+'12'}}>
   <LocationGraphic size={30}/>
   <View style={{flex:1,minWidth:0}}>
    <Text numberOfLines={1} style={{fontSize:13,fontWeight:'700'}}>Location ready</Text>
    <Text numberOfLines={1} style={{fontSize:11,opacity:.75}}>Not sent yet. Tap Send.{when?' · '+when:''}{accuracy?' · '+accuracy:''}</Text>
   </View>
   <Pressable accessibilityRole="link" accessibilityLabel="See it on the map" hitSlop={6} onPress={()=>open(locationMapURL(pin))} style={{minHeight:36,justifyContent:'center',paddingHorizontal:4}}><Text style={{fontSize:12,fontWeight:'700',color:GREEN}}>Map</Text></Pressable>
   {onRemove&&<Pressable accessibilityRole="button" accessibilityLabel="Remove location pin" disabled={removeDisabled} hitSlop={8} onPress={onRemove} style={{width:32,height:32,borderRadius:16,alignItems:'center',justifyContent:'center',opacity:removeDisabled?.4:1}}><Text style={{fontSize:18,fontWeight:'700',opacity:.7}}>✕</Text></Pressable>}
  </View>;
 }
 return <View style={{width:230,maxWidth:'100%',padding:8,borderRadius:12,borderWidth:1,borderColor:GREEN+'55',marginVertical:4,gap:8}}>
  <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
   <LocationGraphic size={36}/>
   <View style={{flex:1,minWidth:0}}>
    <Text numberOfLines={1} style={{fontSize:13,fontWeight:'700'}}>Shared location</Text>
    <Text numberOfLines={2} style={{fontSize:11,opacity:.75}}>This place does not move.{accuracy?' Correct to '+accuracy+'.':''}</Text>
   </View>
  </View>
  <View style={{flexDirection:'row',gap:8}}>
   <Pressable accessibilityRole="link" accessibilityLabel="Get directions to shared location" onPress={()=>open(locationDirectionsURL(pin))} style={{flex:1,minHeight:38,borderRadius:19,backgroundColor:GREEN,alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:13,fontWeight:'700',color:'#FFFFFF'}}>Directions</Text></Pressable>
   <Pressable accessibilityRole="link" accessibilityLabel="Open shared location in maps" onPress={()=>open(locationMapURL(pin))} style={{minHeight:38,paddingHorizontal:14,borderRadius:19,borderWidth:1,borderColor:GREEN,alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:13,fontWeight:'700',color:GREEN}}>Map</Text></Pressable>
  </View>
 </View>;
}
