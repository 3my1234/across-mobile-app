import {automaticDriverAvailability,setAutomaticDriverAvailability} from './automaticDriverAvailability';
import React,{useEffect,useState} from 'react';
import {Alert,AppState,Linking,Platform,Pressable,View,useWindowDimensions} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useAccountDesign} from './AccountDesign';
import {ThemedText as Text} from './ThemeProvider';
import {driverPresenceSummary,driverPresenceStates,stopDriverPresence,subscribeDriverPresence,pauseDriverPresence,resumeDriverPresence} from './driverPresenceSession';
const BATTERY_TIP='atl.driver.battery.tip.v1';let batteryTipAsked=false;
// Many Android phones (Tecno, Infinix, Samsung and others) stop apps in the background to save battery,
// which hides a driver from customers. Shown once, the first time a driver is online.
export async function maybeShowBatteryTip(token:string|null){
 if(batteryTipAsked||Platform.OS!=='android'||!token||!driverPresenceStates(token).some(entry=>entry.online))return;batteryTipAsked=true;
 try{if(await AsyncStorage.getItem(BATTERY_TIP))return;await AsyncStorage.setItem(BATTERY_TIP,'1');}catch{return;}
 Alert.alert('Stay visible when you leave the app','Some phones stop apps in the background to save battery, and then customers cannot see you. Open Settings, tap Battery, and choose "Unrestricted" (or turn off battery saving for ATL Xpres).',[{text:'Later',style:'cancel'},{text:'Open settings',onPress:()=>{void Linking.openSettings().catch(()=>{});}}]);
}
export function useDriverPresenceLifecycle(token:string|null){useEffect(()=>{const tip=subscribeDriverPresence(()=>{void maybeShowBatteryTip(token);});const automatic=token?automaticDriverAvailability(token):null;const listener=AppState.addEventListener('change',state=>{if(state==='background')void pauseDriverPresence(token);else if(state==='active'){void resumeDriverPresence(token);void automatic?.refresh(true);}});return()=>{tip();automatic?.dispose();listener.remove();void stopDriverPresence(token,true);};},[token]);}
export function DriverPresenceNotice({token,alwaysVisible=false,onManage}:{token:string|null;alwaysVisible?:boolean;onManage?:()=>void}){
 const c=useAccountDesign(),narrow=useWindowDimensions().width<340;
 const [,render]=useState(0);useEffect(()=>subscribeDriverPresence(()=>render(n=>n+1)),[]);
 const sessions=alwaysVisible?driverPresenceStates(token):driverPresenceSummary(token);
 if(!sessions.length&&!alwaysVisible)return null;
 const online=sessions.some(entry=>entry.online),pending=sessions.some(entry=>entry.pending);
 const label=online?(narrow?'Online':'Online - customers can find you'):pending?'Going online...':"You're offline";
 return <View accessibilityLiveRegion="polite" style={{marginHorizontal:12,marginVertical:6,paddingHorizontal:12,minHeight:44,borderRadius:14,borderWidth:1,borderColor:c.line,backgroundColor:c.soft,flexDirection:'row',alignItems:'center',gap:8}}><View style={{width:8,height:8,borderRadius:4,backgroundColor:online?c.accent:c.muted}}/><Pressable accessibilityRole={onManage?'button':undefined} accessibilityLabel={label+'. '+(sessions[0]?.message||'Open driver availability to manage visibility.')} onPress={onManage} style={{flex:1,minHeight:44,justifyContent:'center'}}><Text numberOfLines={1} style={{fontSize:12,fontWeight:'700',color:c.text}}>{label}</Text></Pressable>{(online||pending)&&<Pressable accessibilityRole="button" accessibilityLabel="Stop sharing driver availability" onPress={()=>{void Promise.all([stopDriverPresence(token),...sessions.map(entry=>setAutomaticDriverAvailability(entry.provider,false))]).catch(()=>Alert.alert('Availability','Nearby sharing stopped on this device, but the offline choice was not saved. Please try again.'));}} accessibilityState={{checked:online}} style={{minHeight:44,paddingLeft:8,justifyContent:'center'}}><View style={{width:44,height:26,borderRadius:13,padding:3,backgroundColor:online?c.accent:c.muted,alignItems:online?'flex-end':'flex-start'}}><View style={{width:20,height:20,borderRadius:10,backgroundColor:'#FFFFFF'}}/></View></Pressable>}{!online&&!pending&&onManage&&<Pressable accessibilityRole="button" onPress={onManage} style={{minHeight:44,justifyContent:'center'}}><Text style={{fontSize:12,color:c.accent,fontWeight:'700'}}>Manage</Text></Pressable>}</View>;
}
