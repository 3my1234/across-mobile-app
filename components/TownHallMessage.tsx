import {ChatMessageText} from './ChatMessageText';
import {MessageReceipt} from './MessageReceipt';
import type {MessageReceipt as Receipt} from './messageReceipts';
import React,{useRef,useState} from 'react';
import {ChatPhoto} from './ChatPhoto';
import {LocationPin} from './LocationPin';
import {Image,PanResponder,Pressable,View} from 'react-native';
import {ThemedText as Text,useTheme} from './ThemeProvider';
import type {ProviderMessage} from './ProviderConversation';
import {ProfileTouch,type ProfileTarget} from './ProfileViewer';
// Tapping someone's small round picture opens their page: a provider's business
// page when the server says they joined as a provider, otherwise their member page.
export function townHallSenderProfile(message:ProviderMessage):ProfileTarget|null{if(message.is_mine)return null;const name=message.sender_name||undefined,avatar_url=message.sender_avatar_url||undefined;if(message.sender_provider_id)return {kind:'provider',id:message.sender_provider_id,name,avatar_url};if(message.sender_user_id)return {kind:'customer',id:message.sender_user_id,name,avatar_url};return null;}
// onMenu: holding someone else's message opens the safety menu (check, report, reply, copy).
export function TownHallMessage({message,onPhoto,receipt,onReply,onMenu}:{onReply:(message:ProviderMessage)=>void;onMenu?:(message:ProviderMessage)=>void;receipt?:Receipt;message:ProviderMessage;onPhoto:(uri:string)=>void}){
 const [avatarFailed,setAvatarFailed]=useState(false);
 const latest=useRef({message,onReply});latest.current={message,onReply};
 const gesture=useRef(PanResponder.create({onMoveShouldSetPanResponder:(_,g)=>Math.abs(g.dx)>18&&Math.abs(g.dx)>Math.abs(g.dy)*2,onPanResponderRelease:(_,g)=>{if(Math.abs(g.dx)>=55&&Math.abs(g.dy)<35)latest.current.onReply(latest.current.message);}})).current;
 const {dark}=useTheme(),name=message.sender_name||(message.is_mine?'You':'Provider');
 const colours=dark?['#D5ABEB','#A9D7FA','#A6E0BC','#F3D29C','#EFB2CA']:['#64357C','#164F75','#256147','#805014','#8D3550'];
 const colour=colours[Array.from(name).reduce((sum,c)=>sum+c.charCodeAt(0),0)%colours.length];
 return <Pressable {...gesture.panHandlers} accessibilityLabel={`Message from ${name}: ${message.body}. Hold for message actions or swipe to reply.`} accessibilityActions={[{name:'reply',label:'Reply to message'}]} onAccessibilityAction={event=>{if(event.nativeEvent.actionName==='reply')onReply(message);}} style={{paddingVertical:8,width:'100%',flexDirection:'row',gap:8,borderBottomWidth:0.5,borderBottomColor:dark?'#315046':'#D4E4DA'}}>
<ProfileTouch target={townHallSenderProfile(message)} image={message.sender_avatar_url||undefined}><View style={{width:32,height:32,borderRadius:16,overflow:'hidden',backgroundColor:dark?'#294C3D':'#DCEDE2',alignItems:'center',justifyContent:'center'}}>{message.sender_avatar_url&&!avatarFailed?<Image source={{uri:message.sender_avatar_url}} onError={()=>setAvatarFailed(true)} style={{width:32,height:32}}/>:<Text style={{color:colour,fontWeight:'800'}}>{name.slice(0,1).toUpperCase()}</Text>}</View></ProfileTouch><View style={{flex:1}}>{message.reply_to&&<View style={{borderLeftWidth:3,borderLeftColor:'#12805F',padding:8,marginBottom:4,backgroundColor:dark?'#203A41':'#DDECE6'}}><Text style={{fontSize:12,fontWeight:'700'}}>{message.reply_to.sender_name}</Text><Text numberOfLines={3} style={{fontSize:12}}>{message.reply_to.body||(message.reply_to.has_media?'Photo':message.reply_to.has_location?'Location pin':'Message')}</Text></View>}<ChatMessageText style={{fontSize:14,lineHeight:22}} text={message.body} onReply={()=>onReply(message)} onMessageMenu={onMenu&&!message.is_mine?()=>onMenu(message):undefined} prefix={<Text style={{fontSize:12,fontWeight:'700',color:colour,backgroundColor:dark?'#284450':'#D3E4EC'}}> {name}{message.sender_is_host?' (HOST)':''} </Text>}/><LocationPin pin={message.location}/>{(message.media_urls||[]).map(uri=><ChatPhoto key={uri.split('?')[0]} uri={uri} width={180} height={150} onOpen={onPhoto}/>)}<Text style={{fontSize:9,opacity:.65}}>{new Date(message.created_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</Text>{message.is_mine&&<MessageReceipt receipt={receipt} group/>}</View></Pressable>;
}
