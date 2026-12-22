import React,{useCallback,useEffect,useState} from 'react';
import {ActivityIndicator,Alert,FlatList,Modal,Pressable,StyleSheet,View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';
import {Image} from 'expo-image';
import {ThemedText as Text,useTheme} from './ThemeProvider';
import {noteCounts,noteMine,noteReactionChange,savedAdverts,setAdvertReaction,type SavedAdvert} from './advertReactions';
import {AtlPageLoader,AtlRefreshControl} from './AtlLoader';

// The adverts a customer saved with the bookmark on the full-screen adverts.
export function SavedAdverts({token,onClose,onOpen}:{token:string;onClose:()=>void;onOpen:(item:SavedAdvert)=>void}) {
 const theme=useTheme(),inset=useSafeAreaInsets();
 const [items,setItems]=useState<SavedAdvert[]|null>(null),[error,setError]=useState(''),[removing,setRemoving]=useState(''),[reloading,setReloading]=useState(false);
 const load=useCallback(async()=>{setError('');try{setItems(await savedAdverts(token));}catch(loadError){setError(loadError instanceof Error?loadError.message:'Your saved adverts did not load.');setItems(current=>current||[]);}},[token]);
 useEffect(()=>{void load();},[load]);
 async function remove(item:SavedAdvert) {
  const key=item.kind+':'+item.id;if(removing)return;setRemoving(key);
  try{const total=await setAdvertReaction(token,item.kind,item.id,'save',false);noteReactionChange(key);noteMine(token,key,{save:false});noteCounts(key,{save:total});setItems(current=>(current||[]).filter(entry=>entry.kind+':'+entry.id!==key));}
  catch(removeError){Alert.alert('Not removed',removeError instanceof Error?removeError.message:'Please try again.');}
  finally{setRemoving('');}
 }
 const price=(item:SavedAdvert)=>item.price===null||item.price===undefined?'Ask for the price':`${item.currency} ${Number(item.price).toLocaleString('en-NG')}`;
 return <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
  <View style={{flex:1,paddingTop:inset.top,backgroundColor:theme.color('#F5F7F6','backgroundColor')}}>
   <View style={styles.header}>
    <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onClose} style={styles.back}><Ionicons name="chevron-back" size={26} color={theme.color('#191919')}/></Pressable>
    <Text style={styles.heading}>Saved adverts</Text>
   </View>
   {items===null?<AtlPageLoader/>:
   <FlatList data={items} keyExtractor={item=>item.kind+':'+item.id} contentContainerStyle={{padding:14,gap:10,paddingBottom:inset.bottom+24}} refreshControl={<AtlRefreshControl refreshing={reloading} onRefresh={()=>{setReloading(true);void load().finally(()=>setReloading(false));}}/>}
    ListHeaderComponent={error?<Pressable accessibilityRole="button" onPress={()=>void load()}><Text style={styles.error}>{error} Tap to try again.</Text></Pressable>:null}
    ListEmptyComponent={error?null:<View style={styles.empty}><Ionicons name="bookmark-outline" size={36} color={theme.color('#66736F')}/><Text style={styles.emptyTitle}>Nothing saved yet</Text><Text style={styles.meta}>Tap the bookmark on an advert to keep it here.</Text></View>}
    renderItem={({item})=><Pressable accessibilityRole="button" accessibilityLabel={item.available?`Open ${item.title}`:`${item.title||'This advert'} is no longer available`} disabled={!item.available} onPress={()=>onOpen(item)} style={[styles.row,{backgroundColor:theme.color('#FFFFFF','backgroundColor')},!item.available&&{opacity:.6}]}>
     {item.image_urls?.[0]?<Image source={{uri:item.image_urls[0]}} style={[styles.photo,{backgroundColor:theme.color('#E5E7EB','backgroundColor')}]} contentFit="cover" accessible={false}/>:<View style={[styles.photo,{alignItems:'center',justifyContent:'center',backgroundColor:theme.color('#E5E7EB','backgroundColor')}]}><Ionicons name="image-outline" size={22} color="#9AA5A1"/></View>}
     <View style={{flex:1,gap:2}}>
      <Text numberOfLines={2} style={styles.title}>{item.title||'Removed advert'}</Text>
      {!!item.provider_name&&<Text numberOfLines={1} style={styles.meta}>{item.provider_name}</Text>}
      <Text numberOfLines={1} style={styles.meta}>{item.available?`${item.city?item.city+' · ':''}${price(item)}`:'No longer available'}</Text>
     </View>
     <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${item.title||'this advert'} from saved`} hitSlop={8} disabled={!!removing} onPress={()=>void remove(item)} style={styles.remove}>
      {removing===item.kind+':'+item.id?<ActivityIndicator size="small"/>:<Ionicons name="bookmark" size={22} color="#C99700"/>}
     </Pressable>
    </Pressable>}/>}
  </View>
 </Modal>;
}
const styles=StyleSheet.create({
 header:{flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:8,paddingVertical:6},
 back:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'},
 heading:{fontSize:20,fontWeight:'700'},
 row:{flexDirection:'row',alignItems:'center',gap:12,padding:10,borderRadius:14},
 photo:{width:64,height:64,borderRadius:10,backgroundColor:'#E5EBE7'},
 title:{fontSize:15,fontWeight:'700'},meta:{fontSize:13,color:'#66736F'},
 remove:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'},
 empty:{alignItems:'center',gap:6,marginTop:60,paddingHorizontal:24},emptyTitle:{fontSize:17,fontWeight:'700'},
 error:{color:'#B42318',marginBottom:8},
});
