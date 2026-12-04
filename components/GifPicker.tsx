import React,{useCallback,useEffect,useRef,useState} from 'react';
import {ActivityIndicator,FlatList,Modal,Pressable,StyleSheet,useWindowDimensions,View} from 'react-native';
import {Image} from 'expo-image';
import {Ionicons} from '@expo/vector-icons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ThemedText as Text,ThemedTextInput as TextInput,useTheme} from './ThemeProvider';
import {gifSource,searchGifs,type ChatGif} from './chatGifs';

// The GIF button's sheet, like TikTok: trending GIFs first, a search box, tap one to send it.
export function GifPicker({token,onPick,onClose}:{token:string;onPick:(gif:ChatGif)=>void;onClose:()=>void}) {
 const theme=useTheme(),inset=useSafeAreaInsets(),{width,height}=useWindowDimensions();
 const [query,setQuery]=useState(''),[items,setItems]=useState<ChatGif[]>([]),[next,setNext]=useState(0);
 const [loading,setLoading]=useState(true),[error,setError]=useState(''),[unavailable,setUnavailable]=useState(false);
 const request=useRef(0),loadingMore=useRef(false);
 const load=useCallback(async(text:string,offset=0)=>{
  const id=++request.current;
  if(offset===0){setLoading(true);setError('');}
  try{
   const page=await searchGifs(token,text,offset);
   if(id!==request.current)return;
   setUnavailable(!page.available);
   setItems(current=>offset===0?page.items:[...current,...page.items.filter(item=>!current.some(old=>old.id===item.id))]);
   setNext(page.nextOffset);
  }catch(problem){if(id===request.current)setError(problem instanceof Error?problem.message:'GIFs did not load. Please try again.');}
  finally{if(id===request.current){setLoading(false);loadingMore.current=false;}}
 },[token]);
 // Wait a moment after typing stops before searching.
 useEffect(()=>{const timer=setTimeout(()=>void load(query),query?350:0);return()=>clearTimeout(timer);},[query,load]);
 const column=Math.floor((width-36)/2);
 return <Modal visible transparent animationType="slide" onRequestClose={onClose}>
  <Pressable accessibilityLabel="Close GIFs" style={{flex:1,backgroundColor:'rgba(0,0,0,0.35)'}} onPress={onClose}/>
  <View style={[styles.sheet,{height:Math.round(height*0.7),paddingBottom:inset.bottom+8,backgroundColor:theme.dark?'#111B21':'#FFFFFF'}]}>
   <View style={styles.header}>
    <View style={[styles.search,{backgroundColor:theme.dark?'#202C33':'#F0F2F1'}]}>
     <Ionicons name="search" size={18} color={theme.dark?'#AEBAC1':'#66736F'}/>
     <TextInput accessibilityLabel="Search GIFs" value={query} onChangeText={setQuery} placeholder="Search GIFs" returnKeyType="search" autoCorrect={false} style={styles.input}/>
     {!!query&&<Pressable accessibilityLabel="Clear search" hitSlop={8} onPress={()=>setQuery('')}><Ionicons name="close-circle" size={18} color="#8A9A92"/></Pressable>}
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="Close GIFs" onPress={onClose} style={styles.close}><Text style={{fontWeight:'700'}}>Close</Text></Pressable>
   </View>
   {unavailable?<Text style={styles.note}>GIFs are not available yet. Please check again later.</Text>:
    error&&!items.length?<Pressable onPress={()=>void load(query)}><Text style={styles.note}>{error} Tap to try again.</Text></Pressable>:
    loading&&!items.length?<ActivityIndicator style={{marginTop:30}}/>:
    <FlatList data={items} keyExtractor={item=>item.id} numColumns={2} columnWrapperStyle={{gap:6}} contentContainerStyle={{gap:6,paddingHorizontal:12,paddingBottom:12}} keyboardShouldPersistTaps="handled"
     onEndReachedThreshold={0.6} onEndReached={()=>{if(next&&!loadingMore.current&&!loading){loadingMore.current=true;void load(query,next);}}}
     ListEmptyComponent={<Text style={styles.note}>No GIFs found. Try another word.</Text>}
     renderItem={({item})=>{const tile=Math.max(60,Math.round(column*item.height/item.width));return <Pressable accessibilityRole="button" accessibilityLabel={`Send GIF${item.title?': '+item.title:''}`} onPress={()=>onPick(item)} style={{width:column,height:Math.min(tile,column*1.6),borderRadius:8,overflow:'hidden',backgroundColor:theme.dark?'#202C33':'#E5EBE7'}}>
      <Image source={{uri:gifSource(item)}} style={{flex:1}} contentFit="cover" autoplay accessible={false}/>
     </Pressable>;}}/>}
   <Text style={styles.credit}>Powered by GIPHY</Text>
  </View>
 </Modal>;
}
const styles=StyleSheet.create({
 sheet:{borderTopLeftRadius:16,borderTopRightRadius:16,paddingTop:10},
 header:{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:12,paddingBottom:10},
 search:{flex:1,flexDirection:'row',alignItems:'center',gap:8,borderRadius:20,paddingHorizontal:12,minHeight:40},
 input:{flex:1,paddingVertical:8,fontSize:15,backgroundColor:'transparent'},
 close:{minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center'},
 note:{textAlign:'center',marginTop:30,paddingHorizontal:24,color:'#66736F'},
 credit:{textAlign:'center',fontSize:11,fontWeight:'700',opacity:.6,paddingTop:6},
});
