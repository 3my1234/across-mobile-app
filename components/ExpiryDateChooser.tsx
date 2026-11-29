import React,{useEffect,useState} from 'react';
import {Pressable,ScrollView,View} from 'react-native';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';

// Expiry dates are tapped, not typed: no keyboard, no wrong format. Years start
// this year, so a past year cannot be picked; months and days stay simple chips.
export const expiryMonths=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
export function expiryDaysIn(year:number|null,month:number|null){return month?new Date(Date.UTC(year||2000,month,0)).getUTCDate():31;}
export function expiryDateValue(year:number|null,month:number|null,day:number|null){
 if(!year||!month||!day||day>expiryDaysIn(year,month))return '';
 return `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
}
export function ExpiryDateChooser({value,onChange,disabled,required}:{value:string;onChange:(value:string)=>void;disabled?:boolean;required?:boolean}){
 const c=useAccountDesign(),thisYear=new Date().getFullYear();
 const parts=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
 const [year,setYear]=useState<number|null>(parts?Number(parts[1]):null),[month,setMonth]=useState<number|null>(parts?Number(parts[2]):null),[day,setDay]=useState<number|null>(parts?Number(parts[3]):null);
 useEffect(()=>{const next=expiryDateValue(year,month,day);if(next!==value)onChange(next);},[year,month,day]);// eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{if(day&&day>expiryDaysIn(year,month))setDay(null);},[year,month,day]);
 const chip=(label:string,selected:boolean,onPress:()=>void,key:string)=><Pressable key={key} accessibilityRole="radio" accessibilityState={{checked:selected,disabled}} accessibilityLabel={label} disabled={disabled} onPress={onPress} style={{minWidth:48,minHeight:44,paddingHorizontal:12,borderRadius:10,borderWidth:1,borderColor:selected?c.accent:c.line,backgroundColor:selected?c.accent:c.surface,alignItems:'center',justifyContent:'center'}}><Text style={{fontWeight:'700',color:selected?(c.dark?'#08261D':'#FFFFFF'):c.text}}>{label}</Text></Pressable>;
 const row=(title:string,children:React.ReactNode)=><View style={{gap:6}}><Text style={{fontSize:13,color:c.muted}}>{title}</Text><ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8,paddingRight:8}}>{children}</ScrollView></View>;
 const years=Array.from({length:16},(_,i)=>thisYear+i),days=Array.from({length:expiryDaysIn(year,month)},(_,i)=>i+1);
 const done=expiryDateValue(year,month,day);
 return <View accessibilityLabel="Document expiry date" style={{gap:10}}>
  <Text style={{fontWeight:'700'}}>{required?'When does it expire? (needed)':'When does it expire? (skip if it has no date)'}</Text>
  {row('Year',years.map(y=>chip(String(y),year===y,()=>setYear(y),'y'+y)))}
  {row('Month',expiryMonths.map((name,i)=>chip(name,month===i+1,()=>setMonth(i+1),'m'+i)))}
  {row('Day',days.map(d=>chip(String(d),day===d,()=>setDay(d),'d'+d)))}
  <View style={{flexDirection:'row',alignItems:'center',gap:12}}>
   <Text style={{flex:1,color:done?c.accent:c.muted,fontWeight:done?'700':'400'}}>{done?`Expires ${day} ${expiryMonths[month!-1]} ${year}`:'Tap the year, month and day printed on the document.'}</Text>
   {(year||month||day)?<Pressable accessibilityRole="button" disabled={disabled} onPress={()=>{setYear(null);setMonth(null);setDay(null);}} style={{padding:8,minHeight:44,justifyContent:'center'}}><Text style={{color:c.accent,fontWeight:'700'}}>Clear</Text></Pressable>:null}
  </View>
 </View>;
}
