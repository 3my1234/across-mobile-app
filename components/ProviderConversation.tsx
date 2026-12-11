import {chooseLibraryMedia} from './mediaLibraryPicker';
import {ChatMessageText,copyChatText,shareChatText} from './ChatMessageText';
import {TownHallIcon} from "./TownHallIcon";
import {useMessageReceipts,ReceiptContext} from './messageReceipts';
import {MessageReceipt} from './MessageReceipt';
import {captureChatLocation,chatDraftFromMap,chatDraftNeedsRefresh,ChatLocationDraft} from './chatLocationCapture';
import {NativeProviderLocationPicker} from './NativeProviderLocationPicker';
import {ChatLocation} from './chatLocation';
import {LocationPin} from './LocationPin';
import {TownHallMessage} from './TownHallMessage';
import {ProviderProfileHeader, ProviderIdentity, ProviderBadge, ProviderIdentityData} from "./ProviderIdentity";
import {FlightMenu} from './FlightMenu';
import {FlightRequestCard} from './FlightRequestCard';
import type {FlightRequest} from './flightCards';
import {ChatPhoto} from "./ChatPhoto";
import {ChatPhotoViewer} from "./ChatPhotoViewer";
import { KeyboardFrame } from "./KeyboardFrame";
import { useTheme, useThemedStyles, ThemedText as Text, ThemedTextInput as TextInput } from "./ThemeProvider";
import {ProviderPanelBackContext} from './ProviderPanel';
import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import {ActivityIndicator, Alert, AppState, BackHandler, Image, ScrollView, FlatList, Platform, Pressable, StyleSheet,   View} from "react-native";
import * as Crypto from "expo-crypto";
import { uploadChatImage } from "./chatImages";
import { Ionicons } from "@expo/vector-icons";
import {SafetySheet} from "./SafetySheet";
import {safetySource} from "./chatSafety";
import {ProfileTouch, type ProfileTarget} from "./ProfileViewer";

export type MessageReply={id:string;sender_name:string;body:string;has_media?:boolean;has_location?:boolean};
export type ProviderMessage = { id: string; context?:{title?:string;listing_id?:string;product_id?:string;job_id?:string}; reply_to?:MessageReply|null; sender_type: "buyer" | "provider"; sender_name?:string; sender_user_id?:string; sender_provider_id?:string; sender_avatar_url?:string;sender_is_host?:boolean;is_mine?:boolean; body: string; location?:ChatLocation|null; media_urls?:string[]; flight_request?:FlightRequest|null; created_at: string };
// Flight services only: what customers may ask for, and who answers.
export type ConversationFlights={role:'customer'|'provider';listingID?:string;title?:string;onSent?:(conversationID:string)=>void};
// Opening a chat reads this phone's saved copy first, which usually takes a moment.
// The spinner appears only if nothing has shown after that, so a saved chat never flashes one.
function QuietSpinner({color}:{color:string}){const [show,setShow]=useState(false);useEffect(()=>{const timer=setTimeout(()=>setShow(true),900);return()=>clearTimeout(timer);},[]);return show?<ActivityIndicator color={color}/>:null;}
type Props = { profile?:ProfileTarget|null; flights?:ConversationFlights; customerSafety?:boolean; townHallOrigin?:boolean; receiptContext?:ReceiptContext; roomStyle?:boolean; avatarURL?:string; token:string; title: string; provider: string; identity?:ProviderIdentityData; messages: ProviderMessage[]; toolbar?:React.ReactNode; pausedLabel?:string; busy: boolean; loading: boolean; paused: boolean; error: string; hasEarlier: boolean; bottomInset: number; onClose: () => void; onSend: (text: string,mediaKeys?:string[],clientID?:string,location?:ChatLocation,replyToID?:string) => Promise<void>; onEarlier: () => void; onRefresh: () => void };
// Quick emojis above the message box, like TikTok. Every other emoji is on the phone's keyboard.
const QUICK_EMOJIS=['😂','❤️','😍','🔥','👍','🙏','😭','🥰','😮','👏','🎉','💯','🤝','🙌','😅','😊'];
export function ProviderConversation(props: Props) {
  const registerPanelBack=useContext(ProviderPanelBackContext);
  useEffect(()=>registerPanelBack?.(props.onClose),[registerPanelBack,props.onClose]);
  const [safetyView,setSafetyView]=useState<'open'|'small'|'hidden'>('open');
  // Press and hold someone else's message to check it for scam signs or report them.
  const [safety,setSafety]=useState<{message:{id:string;body:string}|null;reply?:()=>void}|null>(null);
  const safetyChannel=safetySource(props.receiptContext?.channel),safetyConversation=props.receiptContext?.conversationId||'';
  const canSafety=!!safetyChannel&&!!safetyConversation&&!props.roomStyle;
  // Town Hall: offers and messages can be checked and reported too (no header shield there).
  const canHallSafety=!!safetyChannel&&!!safetyConversation&&!!props.roomStyle;
  const [visibleMessages,setVisibleMessages]=useState<string[]>([]);
  const onVisibleMessages=useRef(({viewableItems}:any)=>setVisibleMessages(viewableItems.filter((entry:any)=>entry.isViewable).map((entry:any)=>entry.item.id))).current;
  const visibilityConfig=useRef({minimumViewTime:750,itemVisiblePercentThreshold:50}).current;
  const receipts=useMessageReceipts(props.token,props.receiptContext,props.messages.map(m=>({id:m.id,mine:m.is_mine??m.sender_type==='buyer'})),visibleMessages);
  const theme = useTheme();
  const s = useThemedStyles(baseStyles);
  const {onClose}=props;
  const [sendingMessage,setSendingMessage]=useState(false),[sendError,setSendError]=useState('');
  const [reply,setReply]=useState<ProviderMessage|null>(null);
  const [draft, setDraft] = useState("");
  const [locationDraft,setLocationDraft]=useState<ChatLocationDraft|undefined>();
  const pin=locationDraft?.pin;
  const [locationMap,setLocationMap]=useState(false);
  const captureOwner=useRef(''),mapOwner=useRef('');captureOwner.current=props.token+'|'+(props.receiptContext?.conversationId||props.title);
  const [locating,setLocating]=useState(false);
  const locationFlight=useRef(false);
  const [photos,setPhotos]=useState<{key:string;uri:string}[]>([]);
  const [uploading,setUploading]=useState(false);
  const [viewPhoto,setViewPhoto]=useState<string|null>(null);
  const selection=useRef({start:0,end:0});
  const mounted=useRef(true),uploadFlight=useRef(false);
  const messageReference=useRef({fingerprint:"",id:""});
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  function openLocationMap(owner=captureOwner.current){if(mounted.current&&owner===captureOwner.current){mapOwner.current=owner;setLocationMap(true);}}
  async function attachLocation(){
   if(locationFlight.current||props.paused||props.busy||sending.current||uploadFlight.current)return;
   locationFlight.current=true;
   let chosen=false;
   const release=()=>{if(!chosen)locationFlight.current=false;};
   Alert.alert('Send a location?',props.roomStyle?'Everyone in this room will see the place you send.':'The other person in this chat will see the place you send.',[
    {text:'Cancel',style:'cancel',onPress:release},
    {text:'Choose on map',onPress:()=>{if(chosen)return;chosen=true;locationFlight.current=false;openLocationMap();}},
    {text:'Use where I am now',onPress:()=>{
     if(chosen)return;chosen=true;const owner=captureOwner.current;
     void (async()=>{
      setLocating(true);
      try{const selected=await captureChatLocation();if(mounted.current&&owner===captureOwner.current&&AppState.currentState==='active'){setLocationDraft(selected);setSendError('');}}
      catch(error){if(mounted.current&&owner===captureOwner.current)Alert.alert('We could not find where you are',error instanceof Error?error.message:'Try again, or choose the place on the map.',[{text:'Cancel',style:'cancel'},{text:'Choose on map',onPress:()=>openLocationMap(owner)}]);}
      finally{locationFlight.current=false;if(mounted.current)setLocating(false);}
     })();
    }}
   ],{cancelable:true,onDismiss:release});
  }
  async function attach() {
    if(uploadFlight.current || locationFlight.current || locating || props.busy || props.paused || photos.length>=4)return;
    uploadFlight.current=true;setUploading(true);
    try {
      const result=await chooseLibraryMedia({mediaTypes:["images"],allowsMultipleSelection:true,selectionLimit:4-photos.length,quality:0.8});
      if(result.canceled)return;
      for(const asset of result.assets.slice(0,4-photos.length)) {
        const photo=await uploadChatImage(props.token,asset);
        if(!mounted.current)return;
        setPhotos(current=>[...current,photo]);
      }
    }catch(error){if(mounted.current)Alert.alert("Photo was not added",error instanceof Error?error.message:"Please try again.");}
    finally{uploadFlight.current=false;if(mounted.current)setUploading(false);}
  }
  useEffect(()=>{const back=BackHandler.addEventListener("hardwareBackPress",()=>{onClose();return true;});return()=>back.remove();},[onClose]);
  // First-message safety tips live inside the message list, so opening, folding or closing them
  // never moves the box where you type. Folded they are one small line; the X hides them.
  const showSafetyTips=!!props.customerSafety&&!props.roomStyle&&!props.loading&&!props.hasEarlier&&props.messages.length===0&&safetyView!=='hidden';
  const tipColor=theme.dark?'#FFD18A':'#795000';
  const safetyTips=!showSafetyTips?null:safetyView==='open'
    ?<View accessibilityRole="alert" style={{marginVertical:6,padding:12,borderRadius:12,borderWidth:1,borderColor:theme.dark?'#705839':'#D8BA7B',backgroundColor:theme.dark?'#191A12':'#FFF8E8'}}><View style={{flexDirection:'row',alignItems:'center',gap:8,minHeight:32}}><Ionicons name="shield-checkmark-outline" size={20} color={tipColor}/><Text style={{flex:1,fontWeight:'700'}}>Before you proceed</Text><Pressable accessibilityRole="button" accessibilityLabel="Fold the safety tips" hitSlop={8} onPress={()=>setSafetyView('small')} style={{minWidth:36,minHeight:36,alignItems:'center',justifyContent:'center'}}><Ionicons name="chevron-up" size={18} color={tipColor}/></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Close the safety tips" hitSlop={8} onPress={()=>setSafetyView('hidden')} style={{minWidth:36,minHeight:36,alignItems:'center',justifyContent:'center'}}><Ionicons name="close" size={18} color={tipColor}/></Pressable></View><View style={{gap:5,marginTop:6}}><Text style={{fontSize:12}}>For rides, check that the driver's face and car match the photos in their profile before you enter.</Text><Text style={{fontSize:12}}>Do not pay if you are not sure. Ask questions first.</Text><Text style={{fontSize:12}}>Press and hold any message from them to check it for scam signs, or tap the shield at the top to report them.</Text><Text style={{fontSize:12}}>If you think someone wants to cheat you, tell us quickly in the Support tab or at support@atlxpres.com.</Text></View></View>
    :<View style={{flexDirection:'row',alignItems:'center',alignSelf:'center',marginVertical:4,paddingLeft:10,borderRadius:16,backgroundColor:theme.dark?'#191A12':'#FFF8E8'}}><Pressable accessibilityRole="button" accessibilityLabel="Show the safety tips" onPress={()=>setSafetyView('open')} style={{flexDirection:'row',alignItems:'center',gap:5,minHeight:32}}><Ionicons name="shield-checkmark-outline" size={14} color={tipColor}/><Text style={{fontSize:12,fontWeight:'700',color:tipColor}}>Safety tips</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Close the safety tips" hitSlop={8} onPress={()=>setSafetyView('hidden')} style={{minWidth:32,minHeight:32,alignItems:'center',justifyContent:'center'}}><Ionicons name="close" size={14} color={tipColor}/></Pressable></View>;
  // A customer who contacts a flight service sees its prices first, once.
  const flightListing=props.flights?.role==='customer'?props.flights.listingID||'':'';
  const [flightMenu,setFlightMenu]=useState(false),flightShown=useRef(false);
  const flightStart=!!flightListing&&!props.loading&&!props.paused&&!props.hasEarlier&&props.messages.length===0&&!props.error;
  useEffect(()=>{if(flightStart&&!flightShown.current){flightShown.current=true;setFlightMenu(true);}},[flightStart]);
  const list = useRef<FlatList<ProviderMessage>>(null);
  const nearBottom = useRef(true);
  const sending = useRef(false);
  const last = props.messages[props.messages.length - 1];
  // The list is drawn from the bottom (newest first), so a long chat opens at its newest
  // message instead of drawing from the top and then jumping down.
  const newestFirst = useMemo(() => [...props.messages].reverse(), [props.messages]);
  useEffect(() => { if(nearBottom.current) list.current?.scrollToOffset({offset:0,animated:false}); }, [last?.id]);
  const send = async () => {
    const text=draft.trim();if((!text && !photos.length && !pin) || uploading || locating || props.busy || props.paused || sending.current)return;
    sending.current=true;setSendingMessage(true);setSendError('');
    try{
      const keys=photos.map(photo=>photo.key),fingerprint=JSON.stringify([text,keys,pin,reply?.id]);
      const retry=messageReference.current.fingerprint===fingerprint&&!!messageReference.current.id;
      if(locationDraft&&!retry&&chatDraftNeedsRefresh(locationDraft))throw Error('Your location is too old. Tap the location button to choose it again. Your message is still here.');
      if(!retry)messageReference.current={fingerprint,id:Crypto.randomUUID()};
      await props.onSend(text,keys,messageReference.current.id,pin,props.roomStyle?reply?.id:undefined);if(mounted.current){setDraft("");setReply(null);setPhotos([]);setLocationDraft(undefined);messageReference.current={fingerprint:"",id:""};nearBottom.current=true;}}
    catch(error){if(mounted.current)setSendError(error instanceof Error?error.message:'Message did not send. Please try again.');}
    finally{sending.current=false;if(mounted.current)setSendingMessage(false);}
  };
  // A quick emoji goes where the cursor is.
  function insertEmoji(emoji:string) {
    if(sendingMessage||props.busy||props.paused||uploading)return;
    setDraft(current=>{const {start,end}=selection.current,from=Math.min(start,current.length),to=Math.min(Math.max(end,from),current.length),next=(current.slice(0,from)+emoji+current.slice(to)).slice(0,2000);selection.current={start:from+emoji.length,end:from+emoji.length};return next;});
  }
  return <KeyboardFrame style={s.fill} bottomInset={Math.max(0,props.bottomInset)} behavior={Platform.OS === "ios" ? "padding" : "height"}>
    <View style={s.header}><Pressable onPress={props.onClose} accessibilityLabel="Back to chats" style={s.back}><Ionicons name="arrow-back" size={24} color={theme.dark?'#FFF':'#17251F'}/></Pressable>{props.roomStyle||props.townHallOrigin?<View style={{marginRight:10}}><TownHallIcon size={40}/></View>:<ProfileTouch target={props.profile!==undefined?props.profile:props.identity?.id?{kind:'provider',id:props.identity.id,identity:props.identity}:null} image={props.identity?.avatar_url||props.avatarURL}><View style={{width:40,height:40,borderRadius:20,backgroundColor:theme.dark?'#2A3942':'#DCE9E2',alignItems:'center',justifyContent:'center',marginRight:10}}>{(props.identity?.avatar_url||props.avatarURL)?<Image source={{uri:props.identity?.avatar_url||props.avatarURL}} style={{width:40,height:40,borderRadius:20}}/>:<Text style={{fontSize:19,fontWeight:'700'}}>{props.provider.slice(0,1).toUpperCase()}</Text>}</View></ProfileTouch>}<View style={s.heading}><View style={{flexDirection:'row',alignItems:'center',gap:6}}><Text style={s.title} numberOfLines={1}>{props.roomStyle?'Town Hall':props.provider}</Text>{props.identity&&<ProviderBadge identity={props.identity}/>}</View><Text style={s.meta} numberOfLines={1}>{props.roomStyle?'Price talk':'Private chat'}</Text></View>{canSafety&&<Pressable accessibilityRole="button" accessibilityLabel="Safety: check a message or report this person" onPress={()=>setSafety({message:null})} style={s.back}><Ionicons name="shield-checkmark-outline" size={23} color={theme.dark?'#69E4BB':'#087B58'}/></Pressable>}</View>
    {!props.roomStyle&&<ProviderProfileHeader identity={props.identity} compact showName={false}/>}
    {!!flightListing&&!props.paused&&<Pressable accessibilityRole="button" onPress={()=>setFlightMenu(true)} style={{flexDirection:'row',alignItems:'center',gap:8,marginHorizontal:12,marginTop:6,minHeight:44,paddingHorizontal:14,borderRadius:12,backgroundColor:theme.dark?'#13251C':'#E3F8EF'}}><Ionicons name="airplane-outline" size={18} color={theme.dark?'#69E4BB':'#087B58'}/><Text style={{flex:1,fontWeight:'700',color:theme.dark?'#69E4BB':'#087B58'}}>See flights and prices</Text><Ionicons name="chevron-forward" size={18} color={theme.dark?'#69E4BB':'#087B58'}/></Pressable>}
    {flightMenu&&!!flightListing&&<FlightMenu token={props.token} listingID={flightListing} title={props.flights?.title||props.title} onClose={()=>setFlightMenu(false)} onSent={id=>{setFlightMenu(false);nearBottom.current=true;props.flights?.onSent?.(id);}}/>}
    {props.toolbar}
    {!!props.error&&!sendError && <Pressable onPress={props.onRefresh}><Text style={s.error}>{props.error} · Tap to try again</Text></Pressable>}
    <FlatList ref={list} onViewableItemsChanged={onVisibleMessages} viewabilityConfig={visibilityConfig} data={newestFirst} inverted keyExtractor={message=>message.id} style={s.fill} contentContainerStyle={[s.thread,props.roomStyle&&{backgroundColor:theme.dark?"#080F0B":"#F0F8F3",gap:1}]} keyboardShouldPersistTaps="handled" maintainVisibleContentPosition={{minIndexForVisible:0,autoscrollToTopThreshold:100}}
      onScroll={event=>{nearBottom.current=event.nativeEvent.contentOffset.y<100;}} scrollEventThrottle={100}
      ListFooterComponent={props.hasEarlier ? <Pressable disabled={props.loading} onPress={()=>{nearBottom.current=false;props.onEarlier();}} style={s.earlier}><Text style={s.meta}>{props.loading ? "Loading…" : "Earlier messages"}</Text></Pressable> : props.roomStyle?<Text style={{fontSize:11,textAlign:"center",paddingBottom:12}}>Welcome to the room · {props.title}</Text>:null}
      ListEmptyComponent={props.loading ? <QuietSpinner color={theme.color("#FF4747")}/> : !props.error ? <View>{safetyTips}<Text style={s.meta}>{props.roomStyle ? "Messages will show here." : `Send ${props.provider} a message to start.`}</Text></View> : null}
      renderItem={({item})=>props.roomStyle?<TownHallMessage message={item} receipt={receipts[item.id]} onPhoto={setViewPhoto} onReply={message=>{if(!sending.current&&!props.paused&&!props.busy)setReply(message);}} onMenu={canHallSafety?message=>setSafety({message:{id:message.id,body:message.body},reply:()=>{if(!sending.current&&!props.paused&&!props.busy)setReply(message);}}):undefined}/>:<Pressable accessibilityHint={canSafety&&!(item.is_mine ?? item.sender_type==="buyer")?"Press and hold to check this message for scam signs or report the person":undefined} delayLongPress={350} onLongPress={canSafety&&!(item.is_mine ?? item.sender_type==="buyer")&&!item.flight_request?()=>setSafety({message:{id:item.id,body:item.body||(item.media_urls?.length?"Photo":"")}}):undefined} style={[s.bubble,(item.is_mine ?? item.sender_type==="buyer") ? s.mine : s.theirs,{backgroundColor:(item.is_mine ?? item.sender_type==="buyer")?(theme.dark?"#005C4B":"#D9FDD3"):(theme.dark?"#202C33":"#FFF")}]}>{item.sender_name && !item.is_mine && <Text style={s.meta}>{item.sender_name}</Text>}{item.flight_request?<FlightRequestCard token={props.token} request={item.flight_request} role={props.flights?.role||'customer'} onAnswered={props.onRefresh}/>:<ChatMessageText style={s.message} text={item.body} onMessageMenu={canSafety&&!(item.is_mine ?? item.sender_type==="buyer")?()=>setSafety({message:{id:item.id,body:item.body}}):undefined}/>}<LocationPin pin={item.location}/>{(item.media_urls || []).map(uri=><ChatPhoto key={uri.split('?')[0]} uri={uri} width={200} height={180} onOpen={setViewPhoto}/>)}<View style={{flexDirection:"row",alignItems:"center",justifyContent:"flex-end",gap:5}}><Text style={s.time}>{new Date(item.created_at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</Text>{(item.is_mine??item.sender_type==="buyer")&&<MessageReceipt receipt={receipts[item.id]}/>}</View></Pressable>}/>
    {props.paused && <Text style={s.error}>{props.pausedLabel || "You cannot message this person now. Please try again later."}</Text>}
    {!!photos.length && <ScrollView horizontal style={{flexGrow:0,maxHeight:90,backgroundColor: theme.color("#FFF", "backgroundColor")}}>{photos.map(photo=><Pressable key={photo.key} onPress={()=>{if(!props.busy && !uploading)setPhotos(current=>current.filter(item=>item.key!==photo.key));}} accessibilityLabel="Remove attached photo"><Image source={{uri:photo.uri}} style={{width:72,height:72,margin:6,borderRadius:8}}/><Text style={{position:"absolute",right:9,top:6,color: theme.color("#B42318", "color")}}>X</Text></Pressable>)}</ScrollView>}
    {locationMap&&<NativeProviderLocationPicker title="Choose the place to send" hint="Choose where to meet. It shows this one place only and does not follow you. It is sent only when you tap Send." initial={pin} onChoose={point=>{if(mounted.current){if(mapOwner.current===captureOwner.current){setLocationDraft(chatDraftFromMap(point));setSendError('');}setLocationMap(false);}}} onClose={()=>setLocationMap(false)}/>}
    <ChatPhotoViewer key={viewPhoto || "closed"} uri={viewPhoto} onClose={()=>setViewPhoto(null)}/>
    {safety&&safetyChannel&&<SafetySheet token={props.token} source={safetyChannel} conversationId={safetyConversation} message={safety.message} onReply={safety.reply} onClose={()=>setSafety(null)} onCopy={safety.message?.body?()=>void copyChatText(safety.message!.body):undefined} onShare={safety.message?.body?()=>void shareChatText(safety.message!.body):undefined}/>}
    {pin&&<View style={{paddingHorizontal:12,paddingTop:6,backgroundColor:theme.color("#FFF","backgroundColor")}}><LocationPin pin={pin} draft capturedAt={locationDraft?.capturedAt} source={locationDraft?.source} removeDisabled={sendingMessage||locating||!!props.busy} onRemove={()=>setLocationDraft(undefined)}/></View>}
    {props.roomStyle&&reply&&<View style={{padding:10,borderLeftWidth:3,borderLeftColor:'#12805F',flexDirection:'row',alignItems:'center'}}><View style={{flex:1}}><Text style={{fontWeight:'700'}}>Replying to {reply.sender_name||(reply.is_mine?'You':'Member')}</Text><Text numberOfLines={2}>{reply.body||(reply.media_urls?.length?'Photo':'Location pin')}</Text></View><Pressable accessibilityLabel="Cancel reply" disabled={sendingMessage} onPress={()=>setReply(null)} style={{padding:12}}><Ionicons name="close" size={22} color={theme.dark?'#FFF':'#17251F'}/></Pressable></View>}
    {!!sendError&&<Text accessibilityRole="alert" style={s.error}>Message not sent yet: {sendError} Tap Send to try again.</Text>}
    {!props.paused&&<ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} style={{flexGrow:0,backgroundColor:theme.color("#FFF","backgroundColor")}} contentContainerStyle={{alignItems:'center',paddingHorizontal:10,paddingTop:6,gap:2}}>{QUICK_EMOJIS.map(emoji=><Pressable key={emoji} accessibilityRole="button" accessibilityLabel={`Add ${emoji}`} onPress={()=>insertEmoji(emoji)} style={s.emoji}><Text style={{fontSize:24}}>{emoji}</Text></Pressable>)}</ScrollView>}
    <View style={[s.composer,{paddingBottom:8}]}><Pressable accessibilityLabel="Attach photos" disabled={sendingMessage||locating||uploading||props.busy||props.paused||photos.length>=4} onPress={()=>void attach()} style={s.send}>{uploading?<ActivityIndicator color={theme.color("#FFF")}/>:<Ionicons name="image-outline" size={22} color={theme.color("#FFF")}/>}</Pressable><Pressable accessibilityLabel="Share location pin" disabled={sendingMessage||props.busy||props.paused||locating||uploading} onPress={()=>void attachLocation()} style={s.send}>{locating?<ActivityIndicator color="#FFF"/>:<Ionicons name="location-outline" size={22} color="#FFF"/>}</Pressable><TextInput accessibilityLabel="Message provider" value={draft} onChangeText={setDraft} onSelectionChange={event=>{selection.current=event.nativeEvent.selection;}} editable={!sendingMessage&&!props.busy && !props.paused && !uploading} placeholder="Write a message…" multiline maxLength={2000} style={s.input}/><Pressable accessibilityLabel="Send provider message" disabled={sendingMessage||uploading||locating||props.busy||props.paused||(!draft.trim()&&!photos.length&&!pin)} onPress={()=>void send()} style={[s.send,(sendingMessage||uploading||props.busy||props.paused||(!draft.trim()&&!photos.length&&!pin))&&s.disabled]}>{(props.busy||sendingMessage) ? <ActivityIndicator color={theme.color("#FFF")}/> : <Ionicons name="arrow-up" size={23} color={theme.color("#FFF")}/>}</Pressable></View>
  </KeyboardFrame>;
}
const baseStyles = StyleSheet.create({fill:{flex:1,backgroundColor:"#F3F4F4"},header:{flexDirection:"row",alignItems:"center",backgroundColor:"#FFF",paddingVertical:10,paddingRight:12},back:{minWidth:44,minHeight:44,alignItems:"center",justifyContent:"center"},heading:{flex:1},title:{fontSize:16,fontWeight:"800",color:"#191919"},meta:{fontSize:12,color:"#66736F"},error:{padding:10,color:"#B42318"},thread:{padding:12,flexGrow:1,gap:10},bubble:{maxWidth:"84%",padding:12,borderRadius:16},mine:{alignSelf:"flex-end",backgroundColor:"#D9FDD3",borderBottomRightRadius:4},theirs:{alignSelf:"flex-start",backgroundColor:"#FFF",borderBottomLeftRadius:4},message:{color:"#191919",lineHeight:20},time:{fontSize:10,color:"#66736F",marginTop:5},earlier:{padding:12,alignItems:"center"},composer:{flexDirection:"row",alignItems:"flex-end",gap:8,backgroundColor:"#FFF",paddingHorizontal:12,paddingTop:8},input:{flex:1,minWidth:0,minHeight:44,maxHeight:120,backgroundColor:"#F3F4F4",padding:12,borderRadius:20,color:"#191919"},send:{width:44,height:44,flexShrink:0,borderRadius:22,alignItems:"center",justifyContent:"center",backgroundColor:"#12805F"},disabled:{opacity:.45},emoji:{minWidth:40,minHeight:40,alignItems:"center",justifyContent:"center"}});
