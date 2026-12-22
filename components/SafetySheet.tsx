import React,{useState} from 'react';
import {Modal,Pressable,ScrollView,View} from 'react-native';
import {AtlSpinner} from './AtlLoader';
import {Ionicons} from '@expo/vector-icons';
import {ThemedText as Text,useTheme} from './ThemeProvider';
import {safetyLevelText,safetyReasons,safetyRequest,safetyResultFrom,type SafetyResult,type SafetySource} from './chatSafety';

// Asked once per app session: what is sent, to whom, and only when they tap Check.
let consented=false;
type Props={token:string;source:SafetySource;conversationId:string;message?:{id:string;body:string}|null;onClose:()=>void;onCopy?:()=>void;onShare?:()=>void;onReply?:()=>void};
type Step='menu'|'consent'|'checking'|'result'|'reasons'|'sending'|'sent';
export function SafetySheet({token,source,conversationId,message,onClose,onCopy,onShare,onReply}:Props){
 const theme=useTheme(),dark=theme.dark;
 const c={surface:dark?'#101614':'#FFFFFF',text:dark?'#F0F8F4':'#14231E',muted:dark?'#C0CEC7':'#5B6B63',line:dark?'#2A3630':'#DCECE4',soft:dark?'#13251C':'#E3F8EF',accent:dark?'#69E4BB':'#087B58',danger:dark?'#FF999E':'#B42332',warn:dark?'#FFD18A':'#795000'};
 const [step,setStep]=useState<Step>('menu'),[error,setError]=useState(''),[result,setResult]=useState<SafetyResult|null>(null),[done,setDone]=useState('');
 const check=async()=>{
  if(!message)return;
  if(!consented){setStep('consent');return;}
  setStep('checking');setError('');
  try{setResult(safetyResultFrom(await safetyRequest(token,'/safety/check',{source,conversation_id:conversationId,message_id:message.id})));setStep('result');}
  catch(failure){setError(failure instanceof Error?failure.message:'That did not work. Please try again.');setStep('menu');}
 };
 const report=async(reason:string)=>{
  setStep('sending');setError('');
  try{const data=await safetyRequest(token,'/safety/reports',{source,conversation_id:conversationId,reason,...(message?{message_id:message.id}:{})},15000);setDone(typeof data?.message==='string'?data.message:'Thank you. Our team will look at this.');setStep('sent');}
  catch(failure){setError(failure instanceof Error?failure.message:'That did not work. Please try again.');setStep('reasons');}
 };
 const option=(label:string,icon:React.ComponentProps<typeof Ionicons>['name'],onPress:()=>void,color=c.accent)=><Pressable key={label} accessibilityRole="button" onPress={onPress} style={({pressed})=>({flexDirection:'row',alignItems:'center',gap:12,minHeight:52,paddingHorizontal:14,borderRadius:12,backgroundColor:pressed?c.soft:'transparent'})}><Ionicons name={icon} size={22} color={color}/><Text style={{flex:1,fontWeight:'700',color}}>{label}</Text></Pressable>;
 const list=(title:string,items:string[])=>items.length?<View style={{gap:6}}><Text style={{fontWeight:'700',color:c.text}}>{title}</Text>{items.map(item=><View key={item} style={{flexDirection:'row',gap:8}}><Text style={{color:c.muted}}>•</Text><Text style={{flex:1,color:c.text}}>{item}</Text></View>)}</View>:null;
 const levelColor=result?.level==='high'?c.danger:result?.level==='some'?c.warn:c.accent;
 return <Modal transparent animationType="slide" visible onRequestClose={onClose}>
  <Pressable accessibilityLabel="Close" onPress={step==='checking'||step==='sending'?undefined:onClose} style={{flex:1,backgroundColor:'rgba(0,0,0,.45)'}}/>
  <View style={{backgroundColor:c.surface,borderTopLeftRadius:20,borderTopRightRadius:20,padding:16,paddingBottom:28,maxHeight:'85%'}}>
   <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:10}}>
    {step==='menu'&&<>
     <Text style={{fontSize:17,fontWeight:'800',color:c.text}}>{message?'This message':'Stay safe in this chat'}</Text>
     {!!message&&<Text numberOfLines={3} style={{color:c.muted}}>{message.body}</Text>}
     {message?option('Check it for scam signs','shield-checkmark-outline',()=>void check()):<Text style={{color:c.muted}}>To check a message for scam signs, press and hold it.</Text>}
     {option('Report this person','flag-outline',()=>setStep('reasons'),c.danger)}
     {!!onReply&&option('Reply','arrow-undo-outline',()=>{onClose();onReply();},c.text)}
     {!!onCopy&&option('Copy message','copy-outline',()=>{onClose();onCopy();},c.text)}
     {!!onShare&&option('Share message','share-outline',()=>{onClose();onShare();},c.text)}
     {!!error&&<Text accessibilityRole="alert" style={{color:c.danger}}>{error}</Text>}
     {option('Cancel','close-outline',onClose,c.muted)}
    </>}
    {step==='consent'&&<>
     <Text style={{fontSize:17,fontWeight:'800',color:c.text}}>Check with ATL Assistant</Text>
     <Text style={{color:c.text}}>We send only this message, the few messages before it and its photos to our AI partner (Anthropic) to look for scam signs. Nothing else from your chats is sent.</Text>
     <Text style={{color:c.muted}}>It points out warning signs. It cannot confirm that a person, payment or item is real.</Text>
     {option('Check this message','shield-checkmark-outline',()=>{consented=true;void check();})}
     {option('Cancel','close-outline',onClose,c.muted)}
    </>}
    {(step==='checking'||step==='sending')&&<View style={{alignItems:'center',gap:12,padding:24}}><AtlSpinner color={c.accent}/><Text style={{color:c.muted}}>{step==='checking'?'Checking the message…':'Sending your report…'}</Text></View>}
    {step==='result'&&!!result&&<>
     <View style={{flexDirection:'row',alignItems:'center',gap:10}}><Ionicons name={result.level==='none_found'?'shield-checkmark-outline':'warning-outline'} size={26} color={levelColor}/><Text style={{fontSize:18,fontWeight:'800',color:levelColor}}>{safetyLevelText(result.level)}</Text></View>
     {!!result.summary&&<Text style={{color:c.text}}>{result.summary}</Text>}
     {list('Warning signs',result.warning_signs)}
     {list('What to ask for or do',result.ask_or_do)}
     <Text style={{fontSize:12,color:c.muted}}>{result.note}</Text>
     {option('Report this person','flag-outline',()=>setStep('reasons'),c.danger)}
     {option('Close','close-outline',onClose,c.muted)}
    </>}
    {step==='reasons'&&<>
     <Text style={{fontSize:17,fontWeight:'800',color:c.text}}>What happened?</Text>
     <Text style={{color:c.muted}}>Our team reads every report. The other person is not told who reported them.</Text>
     {safetyReasons.map(reason=><Pressable key={reason} accessibilityRole="button" onPress={()=>void report(reason)} style={({pressed})=>({minHeight:48,justifyContent:'center',paddingHorizontal:14,borderRadius:12,borderWidth:1,borderColor:c.line,backgroundColor:pressed?c.soft:c.surface})}><Text style={{color:c.text}}>{reason}</Text></Pressable>)}
     {!!error&&<Text accessibilityRole="alert" style={{color:c.danger}}>{error}</Text>}
     {option('Cancel','close-outline',onClose,c.muted)}
    </>}
    {step==='sent'&&<>
     <View style={{flexDirection:'row',alignItems:'center',gap:10}}><Ionicons name="checkmark-circle" size={26} color={c.accent}/><Text style={{fontSize:17,fontWeight:'800',color:c.text}}>Report sent</Text></View>
     <Text style={{color:c.text}}>{done}</Text>
     {option('Close','close-outline',onClose,c.muted)}
    </>}
   </ScrollView>
  </View>
 </Modal>;
}
