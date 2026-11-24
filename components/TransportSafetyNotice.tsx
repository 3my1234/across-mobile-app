import React from 'react';
import {Alert, Pressable, View} from 'react-native';
import {ThemedText as Text, useTheme} from './ThemeProvider';

export const customerTransportSafety = 'Before you enter or give a parcel, check that the face, the car or motorcycle and the plate number match the photos here. If anything is different, ask questions. You can say no if you are not sure. We check documents, but this does not promise that you will be safe.';
export const driverTransportSafety = 'Use only the car or motorcycle and plate number you sent us. If you change it, send us the new photos before you go online again. Check the customer’s name and the pickup place. A profile picture may not be their real face. You can ask for a recent photo in chat, but do not force them or ask for their ID. Say no if you do not feel safe.';

export function TransportSafetyNotice({audience, compact = false}: {audience: 'customer' | 'driver'; compact?: boolean}) {
  const guidance = audience === 'customer' ? customerTransportSafety : driverTransportSafety;
  const {dark} = useTheme();
  const warning = dark ? '#FFB4AB' : '#A51D2D';
  if (compact) return <Pressable accessibilityRole="button" accessibilityLabel="Before pickup. Read safety tips" onPress={() => Alert.alert('Pickup safety', guidance)} style={{paddingHorizontal:9,paddingVertical:7,minHeight:44,borderRadius:9,borderWidth:1,borderColor:dark?'#784047':'#E3A7AF',backgroundColor:dark?'#391C22':'#FFF0F1',marginBottom:6,gap:2}}>
    <Text style={{fontSize:12,lineHeight:16,fontWeight:'700',color:warning}}>Before pickup</Text>
    <Text style={{fontSize:11,lineHeight:15,color:warning}}>Check that the face, car or motorcycle and plate match the photos. Tap to read more.</Text>
  </Pressable>;
  return <View style={{padding:12,gap:5}}><Text style={{fontWeight:'700'}}>Before pickup</Text><Text>{guidance}</Text></View>;
}
