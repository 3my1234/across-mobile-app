import {API_URL} from './config';

// Chat safety: the AI scam check and reporting a person. Only the one message (plus a few
// earlier lines on the server) is checked, and only when the person taps "Check".
export type SafetySource='marketplace'|'chat';
export type SafetyResult={level:'high'|'some'|'none_found';summary:string;warning_signs:string[];ask_or_do:string[];note:string};
export const safetyReasons=['Asked me to pay before I see the item','Fake payment alert or screenshot','Asked for my OTP, PIN or password','Asked me to pay outside the app or move to WhatsApp','Did not deliver after I paid','Rude or threatening','Something else'];
export function safetySource(channel?:string):SafetySource|null{return channel==='business'?'marketplace':channel==='shared'?'chat':null;}
export function safetyLevelText(level:SafetyResult['level']){return level==='high'?'Strong warning signs':level==='some'?'Be careful':'No obvious warning signs';}
export function safetyResultFrom(data:unknown):SafetyResult{
 const raw=(data&&typeof data==='object'?data:{}) as Record<string,unknown>;
 const list=(value:unknown)=>Array.isArray(value)?value.filter((item):item is string=>typeof item==='string'&&item.trim().length>0).slice(0,5):[];
 const level=raw.level==='high'||raw.level==='some'?raw.level:'none_found';
 return {level,summary:typeof raw.summary==='string'?raw.summary:'',warning_signs:list(raw.warning_signs),ask_or_do:list(raw.ask_or_do),note:typeof raw.note==='string'&&raw.note?raw.note:'ATL cannot confirm payments, people or documents. If something feels wrong, report this person.'};
}
// The check can take a few seconds, longer than ordinary chat requests are allowed.
export async function safetyRequest(token:string,path:'/safety/check'|'/safety/reports',body:Record<string,string>,timeoutMs=45000){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{
  const response=await fetch(`${API_URL}/api/v1${path}`,{method:'POST',signal:controller.signal,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const text=await response.text();let data:any={};try{data=text?JSON.parse(text):{};}catch{data={};}
  if(!response.ok){const message=[data?.message,data?.error].find(v=>typeof v==='string'&&v.trim()&&v.length<=400);throw new Error(message||(response.status===429?'Please wait a little and try again.':'That did not work. Please try again.'));}
  return data;
 }catch(error){if(error instanceof Error&&error.name==='AbortError')throw new Error('This is taking too long. Please try again.');throw error;}
 finally{clearTimeout(timer);}
}
