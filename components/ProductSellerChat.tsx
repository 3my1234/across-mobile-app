import type {ChatLocation} from './chatLocation';
import {providerChatHistory} from "./chatHistoryCache";
import React,{useEffect,useRef,useState} from "react";
import {AppState} from "react-native";
import * as Notifications from 'expo-notifications';
import {subscribeRealtime} from './realtimeClient';
import {useSafeAreaInsets} from "react-native-safe-area-context";
import {API_URL} from "./config";
import {fetchHistoryJSON,fetchJSONWithTimeout} from "./utils";
import {Product} from "./types";
import {mergeChatMessages} from "./chatImages";
import {catchUpChat} from './chatCatchup';
import {ProviderConversation,ProviderMessage} from "./ProviderConversation";

export function ProductSellerChat({product,token,onClose,service=false,flightService=false}:{flightService?:boolean;product:Pick<Product,'id'|'title'|'provider_name'|'provider_identity'>;token:string;onClose:()=>void;service?:boolean}) {
 const inset=useSafeAreaInsets();
 const [messages,setMessages]=useState<ProviderMessage[]>([]),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[cursor,setCursor]=useState(""),[paused,setPaused]=useState(false),[realtimeReady,setRealtimeReady]=useState(false);
 const etag=useRef("");
 const cached=useRef(providerChatHistory.get(token,`${service?'service':'product'}:${product.id}`));
 const alive=useRef(true),conversation=useRef(""),flight=useRef(false),refreshPending=useRef(false),sending=useRef(false),sequence=useRef(0);
 const invalidate=()=>{sequence.current++;};
 const headers={Authorization:`Bearer ${token}`};
 function merge(incoming:ProviderMessage[],replace=false) {setMessages(current=>{
  if(!alive.current)return current;
  const merged=mergeChatMessages(replace?[]:current,incoming);cached.current={messages:merged,cursor:cached.current?.cursor||'',saved:Date.now()};providerChatHistory.put(token,`${service?'service':'product'}:${product.id}`,merged,cached.current.cursor);return merged;
 });}
 async function load(earlier="",quiet=false) {
  if(flight.current){if(quiet&&!earlier)refreshPending.current=true;return;}
  flight.current=true;const version=sequence.current;
  if(!quiet)setLoading(true);
  try {
   if(!conversation.current) {
    const {response,body}=await fetchHistoryJSON(`${API_URL}/api/v1/marketplace/conversations?${service?'listing_id':'product_id'}=${encodeURIComponent(product.id)}`,{headers});
    if(!response.ok)throw new Error(body.message || "The chat did not load");
    if(!alive.current || version!==sequence.current)return;
    const thread=body.items?.[0];
    conversation.current=thread?.id || "";setPaused(!!thread && (!thread.subscription_active || thread.status!=="open"));
   }
   if(conversation.current) {
    const {response,body}=await fetchHistoryJSON(`${API_URL}/api/v1/marketplace/conversations/${conversation.current}/messages?limit=50&mark_read=false${earlier?`&cursor=${encodeURIComponent(earlier)}`:""}`,{headers:{...headers,...(quiet && etag.current?{"If-None-Match":etag.current}:{})}});
    if(response.status===304)return;
    if(!response.ok)throw new Error(body.message || "The messages did not load");
    if(!alive.current || version!==sequence.current)return;
    const caught=earlier?{items:body.items||[],cursor:body.next_cursor||'',bridged:true}:await catchUpChat(body.items||[],body.next_cursor||'',cached.current?.messages||[],async cursor=>{const result=await fetchHistoryJSON(`${API_URL}/api/v1/marketplace/conversations/${conversation.current}/messages?limit=50&mark_read=false&cursor=${encodeURIComponent(cursor)}`,{headers});if(!result.response.ok)throw new Error(result.body.message||'The messages did not load');return {items:result.body.items||[],next_cursor:result.body.next_cursor};});
    if(!alive.current || version!==sequence.current)return;
    const tag=response.headers?.get("ETag");if(tag)etag.current=tag;
    if(earlier || !cached.current?.messages.length || !caught.bridged){setCursor(caught.cursor);cached.current={messages:cached.current?.messages||[],cursor:caught.cursor,saved:Date.now()};}
    merge(caught.items,!caught.bridged);
    setLoading(false);
    const newest=body.items?.at(-1);
    if(newest?.id && AppState.currentState==="active")try{const ack=await fetchJSONWithTimeout(`${API_URL}/api/v1/marketplace/conversations/${conversation.current}/read`,{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({message_id:newest.id})});if(!ack.response.ok)etag.current="";}catch{etag.current="";}
   }
   if(alive.current)setError("");
  }catch(problem){if(alive.current)setError(problem instanceof Error?problem.message:"Please try again.");}
  finally{flight.current=false;if(alive.current)setLoading(false);if(refreshPending.current&&alive.current){refreshPending.current=false;void load('',true);}}
 }
 useEffect(()=>{
  alive.current=true;if(cached.current){setMessages(cached.current.messages);setCursor(cached.current.cursor);}void load();
  const foreground=AppState.addEventListener("change",state=>{if(state==="active")void load("",true);});
  const push=Notifications.addNotificationReceivedListener(notification=>{const data=notification.request.content.data;if(AppState.currentState==='active'&&conversation.current&&data?.conversation_id===conversation.current)void load('',true);});
  const realtime=subscribeRealtime(token,notice=>{if(notice==='disconnected'){setRealtimeReady(false);return;}setRealtimeReady(true);if(AppState.currentState==='active')void load('',true);});
  return()=>{alive.current=false;invalidate();foreground.remove();push.remove();realtime();};
 // Product/token changes remount this component and discard the private state.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);
 useEffect(()=>{const timer=setInterval(()=>{if(AppState.currentState==='active')void load('',true);},realtimeReady?30000:5000);return()=>clearInterval(timer);},[realtimeReady]);
 async function send(text:string,mediaKeys:string[]=[],clientID?:string,location?:ChatLocation,_replyToID?:string,gifID?:string) {
  if(sending.current)return;
  sending.current=true;setBusy(true);setError("");
  try {
   const existing=conversation.current;
   const endpoint=existing?`/marketplace/conversations/${existing}/messages`:`/marketplace/${service?'listings':'products'}/${product.id}/conversations`;
   const {response,body}=await fetchJSONWithTimeout(`${API_URL}/api/v1${endpoint}`,{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({message:text,media_keys:mediaKeys,location,gif_id:gifID,client_message_id:clientID})});
   if(!response.ok)throw new Error(body.message || "Message did not send");
   if(!alive.current)return;
   if(!(existing?body.id:body.message_id)||!body.created_at)throw new Error('Your message did not send. Please try again.');
   invalidate();etag.current='';conversation.current=existing || body.id;
   merge([{id:existing?body.id:body.message_id,sender_type:"buyer",body:body.body || text,created_at:body.created_at,media_urls:body.media_urls || [],location:body.location||location,gif:body.gif||null}]);
  }catch(problem){if(alive.current)setError(problem instanceof Error?problem.message:"Message did not send");throw problem;}
  finally{sending.current=false;if(alive.current)setBusy(false);}
 }
 return <ProviderConversation flights={service&&flightService?{role:'customer',listingID:product.id,title:product.title,onSent:id=>{invalidate();etag.current='';if(id&&!conversation.current)conversation.current=id;void load('',true);}}:undefined} customerSafety receiptContext={{channel:'business',conversationId:conversation.current}} token={token} title={product.title} provider={product.provider_name || "Seller"} identity={product.provider_identity} messages={messages} busy={busy} loading={loading} paused={paused} error={error} hasEarlier={!!cursor} bottomInset={inset.bottom} onClose={onClose} onSend={send} onEarlier={()=>void load(cursor)} onRefresh={()=>void load()}/>;
}
