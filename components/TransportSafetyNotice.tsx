import React from 'react';
import {Alert, Pressable, View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {ThemedText as Text, useTheme} from './ThemeProvider';

export const customerTransportSafety = 'Before you enter or give a parcel, check that the face, the car or motorcycle and the plate number match the photos here. If anything is different, ask questions. You can say no if you are not sure. We check documents, but this does not promise that you will be safe.';
export const driverTransportSafety = 'Use only the car or motorcycle and plate number you sent us. If you change it, send us the new photos before you go online again. Check the customer’s name and the pickup place. A profile picture may not be their real face. You can ask for a recent photo in chat, but do not force them or ask for their ID. Say no if you do not feel safe.';

export function TransportSafetyNotice({audience, compact = false, link = false}: {audience: 'customer' | 'driver'; compact?: boolean; link?: boolean}) {
  const guidance = audience === 'customer' ? customerTransportSafety : driverTransportSafety;
  const {dark} = useTheme();
  const warning = dark ? '#FFB4AB' : '#A51D2D';
  // A small "Safety" word for slim lines (the drivers list); it opens the same guidance.
  if (link) return <Pressable accessibilityRole="button" accessibilityLabel="Pickup safety. Check the face, car and plate before you get in" hitSlop={8} onPress={() => Alert.alert('Pickup safety', guidance)} style={{flexDirection:'row',alignItems:'center',gap:4,minHeight:36,paddingHorizontal:4}}>
    <Ionicons name="shield-checkmark-outline" size={15} color={dark?'#F2C86B':'#8A5A00'}/>
    <Text style={{fontSize:12.5,fontWeight:'700',color:dark?'#F2C86B':'#8A5A00'}}>Safety</Text>
  </Pressable>;
  if (compact) return <Pressable accessibilityRole="button" accessibilityLabel="Before pickup. Check the face, car and plate before you get in. Learn more" onPress={() => Alert.alert('Pickup safety', guidance)} style={{flexDirection:'row',alignItems:'center',gap:9,paddingHorizontal:11,paddingVertical:9,minHeight:44,borderRadius:12,borderWidth:1,borderColor:dark?'#5C4A22':'#E8C77A',backgroundColor:dark?'#2A2212':'#FFF6E0',marginBottom:8}}>
    <Ionicons name="shield-checkmark-outline" size={18} color={dark?'#F2C86B':'#8A5A00'}/>
    <Text style={{flex:1,fontSize:12.5,lineHeight:17,color:dark?'#F6E7C4':'#4A3600'}}>Check the face, car and plate before you get in.</Text>
    <Text style={{fontSize:12.5,fontWeight:'700',color:dark?'#F2C86B':'#8A5A00'}}>Learn more</Text>
  </Pressable>;
  return <View style={{padding:12,gap:5}}><Text style={{fontWeight:'700'}}>Before pickup</Text><Text>{guidance}</Text></View>;
}
