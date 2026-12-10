import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import {gcm} from '@noble/ciphers/aes';
import {bytesToHex,hexToBytes,utf8ToBytes,bytesToUtf8} from '@noble/ciphers/utils';
// Encrypted copies of chats on this phone, so a chat opens at once (like WhatsApp)
// and the server's copy refreshes it a moment later. Each chat is its own encrypted
// record: opening one chat reads only that chat, and saving one rewrites only that
// chat. (It used to be one block for all chats, capped at 12 and 256 KB, so chats
// fell out quickly and every save rewrote everything.)
type Session={closed:boolean;id:string;key:Uint8Array;index:Record<string,number>;chain:Promise<void>};
export const CHAT_STORE_LIMITS={entries:60,entryChars:200000,ttl:30*86400000};
const sessions=new Map<string,Promise<Session>>(),closed=new Set<string>();
const seal=(key:Uint8Array,value:any)=>{const nonce=Crypto.getRandomBytes(12);return JSON.stringify({nonce:bytesToHex(nonce),data:bytesToHex(gcm(key,nonce).encrypt(utf8ToBytes(JSON.stringify(value))))});};
const open=(key:Uint8Array,raw:string)=>{const record=JSON.parse(raw);return JSON.parse(bytesToUtf8(gcm(key,hexToBytes(record.nonce)).decrypt(hexToBytes(record.data))));};
const slot=async(s:Session,name:string)=>s.id+'.'+(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,s.id+':'+name)).slice(0,32);
async function writeEntry(s:Session,name:string,saved:number,value:any){
 const text=JSON.stringify(value);if(text.length>CHAT_STORE_LIMITS.entryChars){await dropEntry(s,name);return;}
 await AsyncStorage.setItem(await slot(s,name),seal(s.key,{name,saved,value}));s.index[name]=saved;
}
async function dropEntry(s:Session,name:string){delete s.index[name];await AsyncStorage.removeItem(await slot(s,name));}
async function trimAndSaveIndex(s:Session){
 const now=Date.now(),names=Object.keys(s.index).sort((a,b)=>s.index[a]-s.index[b]);
 while(names.length&&(names.length>CHAT_STORE_LIMITS.entries||now-s.index[names[0]]>=CHAT_STORE_LIMITS.ttl))await dropEntry(s,names.shift()!);
 await AsyncStorage.setItem(s.id+'.index',seal(s.key,s.index));
}
async function session(actor:string){if(!sessions.has(actor))sessions.set(actor,(async()=>{
 const id='atl.chat.'+await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,actor);
 let keyHex=await SecureStore.getItemAsync(id);if(!keyHex){keyHex=bytesToHex(Crypto.getRandomBytes(32));await SecureStore.setItemAsync(id,keyHex,{keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY});}
 const state:Session={closed:closed.has(actor),id,key:hexToBytes(keyHex),index:{},chain:Promise.resolve()};
 const index=await AsyncStorage.getItem(id+'.index');if(index)try{state.index=open(state.key,index)||{};}catch{/* Unreadable list: chats load from the server. */}
 // Move the old single block into separate records once, then delete it.
 const legacy=await AsyncStorage.getItem(id);if(legacy){try{const entries=open(state.key,legacy) as Record<string,{saved:number;value:any}>;for(const [name,entry] of Object.entries(entries||{}))if(entry&&typeof entry.saved==='number')await writeEntry(state,name,entry.saved,entry.value);await trimAndSaveIndex(state);}catch{/* Corrupt old block: ignore it. */}await AsyncStorage.removeItem(id);}
 return state;
 })().catch(error=>{sessions.delete(actor);throw error;}));return sessions.get(actor)!;}
export const privateChatStore={
 async get(actor:string,name:string){try{const s=await session(actor);if(s.closed)return null;const saved=s.index[name];if(!saved||Date.now()-saved>=CHAT_STORE_LIMITS.ttl)return null;
  const raw=await AsyncStorage.getItem(await slot(s,name));if(!raw)return null;const entry=open(s.key,raw);
  // A record copied into another chat's place fails here.
  return !s.closed&&entry&&entry.name===name&&Date.now()-entry.saved<CHAT_STORE_LIMITS.ttl?entry.value:null;}catch{return null;}},
 put(actor:string,name:string,value:any){void session(actor).then(s=>{if(s.closed||closed.has(actor))return;s.chain=s.chain.then(async()=>{if(s.closed||closed.has(actor))return;await writeEntry(s,name,Date.now(),value);if(s.closed||closed.has(actor)){await dropEntry(s,name);return;}await trimAndSaveIndex(s);}).catch(()=>{});}).catch(()=>{});},
 async clear(actor:string,retire=true){closed.add(actor);try{const s=await session(actor);s.closed=true;await s.chain;
  const slots=await Promise.all(Object.keys(s.index).map(name=>slot(s,name)));
  await Promise.all([...slots.map(key=>AsyncStorage.removeItem(key)),AsyncStorage.removeItem(s.id+'.index'),AsyncStorage.removeItem(s.id),SecureStore.deleteItemAsync(s.id)]);
  s.index={};s.key.fill(0);}catch{/* Logout still succeeds. */}finally{if(!retire){sessions.delete(actor);closed.delete(actor);}}}
};
