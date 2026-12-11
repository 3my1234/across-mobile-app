import React from 'react';
import {Alert,Linking,Share,TextProps} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import {ThemedText as Text,useTheme} from './ThemeProvider';
import {chatTextParts} from './chatLinks';

export async function copyChatText(text:string){try{await Clipboard.setStringAsync(text);}catch{Alert.alert('Could not copy','Hold the message and copy it.');}}
export async function shareChatText(text:string){try{await Share.share({message:text});}catch{Alert.alert('Could not share','Please try again.');}}
async function open(url:string){try{await Linking.openURL(url);}catch{Alert.alert('The link did not open','Copy the link and open it in your browser.');}}
// onMessageMenu replaces the small Copy/Share box (Android shows only three buttons) with a fuller menu.
export function ChatMessageText({text,prefix,onReply,onMessageMenu,...props}:TextProps&{text:string;prefix?:React.ReactNode;onReply?:()=>void;onMessageMenu?:()=>void}){
 const {dark}=useTheme();
 const actions=()=>onMessageMenu?onMessageMenu():Alert.alert('Message',undefined,[...(onReply?[{text:'Reply',onPress:onReply}]:[]),{text:'Copy message',onPress:()=>void copyChatText(text)},{text:'Share message',onPress:()=>void shareChatText(text)},{text:'Cancel',style:'cancel'}]);
 // Not "selectable": on some Android phones (seen on Tecno) a selectable message is measured
 // one line short and its last words vanish ("Can you see my chats" showed as "Can you see
 // my"). Holding the message still offers Copy. "simple" line breaking avoids the same
 // mis-measure with phone-maker fonts.
 return <Text {...props} textBreakStrategy="simple" onLongPress={actions}>{prefix}{chatTextParts(text).map((part,index)=>part.url?<Text key={index} accessibilityRole="link" accessibilityLabel={part.url} style={{color:dark?'#8BCCFF':'#075CAA',textDecorationLine:'underline'}} onPress={()=>void open(part.url!)} onLongPress={()=>Alert.alert('Link',part.url,[{text:'Open link',onPress:()=>void open(part.url!)},{text:'Copy link',onPress:()=>void copyChatText(part.url!)},{text:'Share link',onPress:()=>void shareChatText(part.url!)},{text:'Cancel',style:'cancel'}])}>{part.text}</Text>:part.text)}</Text>;
}
