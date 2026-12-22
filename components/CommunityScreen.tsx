import {paced} from './serverPace';
import {KeyboardScrollView as ScrollView} from './KeyboardScroll';
import {SponsoredStrip} from './SponsoredStrip';
import {TownHallRoomTools} from './TownHallRoomTools';
import {TownHallIcon} from "./TownHallIcon";
import type {ChatLocation} from './chatLocation';
import {useInboxDeliveryReceipts} from './messageReceipts';
import {privateChatStore} from './privateChatStore';
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Image, Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ThemedText as Text, ThemedTextInput as TextInput, useTheme, useThemedStyles } from "./ThemeProvider";
import { KeyboardFrame } from "./KeyboardFrame";
import {flightContext} from './flightContext';
import {ProductTour, tourTarget} from './ProductTour';
import { ProviderConversation, ProviderMessage } from "./ProviderConversation";
import { ProviderIdentity, ProviderBadge, ProviderIdentityData } from "./ProviderIdentity";
import { communityRequest } from "./communityApi";
import { createChatHistoryCache } from "./chatHistoryCache";
import { mergeChatMessages } from "./chatImages";
import {catchUpChat} from './chatCatchup';
import { CommunityTownHall } from "./CommunityTownHall";
import * as Notifications from "expo-notifications";
import {subscribeRealtime} from './realtimeClient';
import {ProfileTouch, type ProfileTarget} from './ProfileViewer';
import {AtlRefreshControl} from './AtlLoader';
const peerProfile=(item:{actor_role:string;peer_user_id:string;title:string;avatar_url?:string;provider_identity?:ProviderIdentityData}):ProfileTarget|null=>item.actor_role!=='provider'&&item.provider_identity?.id?{kind:'provider',id:item.provider_identity.id,identity:item.provider_identity}:item.peer_user_id?{kind:'customer',id:item.peer_user_id,name:item.title,avatar_url:item.avatar_url}:null;
export type CommunityMode = "chats" | "town-hall";
// Business chats run in one direction: a person can be your customer in one chat and you theirs
// in another, so the same name can appear twice. Say which is which, so the two never get mixed up.
export function chatRoleLabel(item:{source:string;actor_role:string;peer_user_id?:string},inbox:{source:string;actor_role:string;peer_user_id?:string}[]):string {
    if(item.source!=='legacy')return '';
    if(item.actor_role==='provider')return 'Your customer';
    const both=!!item.peer_user_id&&inbox.some(other=>other!==item&&other.source==='legacy'&&other.actor_role==='provider'&&other.peer_user_id===item.peer_user_id);
    return item.actor_role==='buyer'&&both?'You are the customer':'';
}
type Conversation = {
    id: string;
    kind: string;
    source: "shared" | "legacy";
    title: string;
    avatar_url?:string;last_message?:string;last_message_at?:string;last_message_id?:string;last_message_is_mine?:boolean;
    actor_role: string;
    peer_user_id: string;
    state: string;
    unread_count: number;
    context: any;
    provider_identity?: ProviderIdentityData;
};
// Kept in memory while the app is open, so a chat opened again shows at once.
// The server copy still refreshes it quietly each time.
const history = createChatHistoryCache<ProviderMessage>(20, 30 * 60 * 1000);
const snapshots = createChatHistoryCache<any>(4, 30 * 60 * 1000, 100);
const warmed = new Set<string>();
// Read one saved chat into memory once per app session (decrypting on a tap is slow on 1 GB phones).
async function warmChat(token: string, id: string, stop: () => boolean = () => false) {
    const key = token + ':' + id;
    if (warmed.has(key) || history.get(token, id)) return;
    warmed.add(key);
    const saved = await privateChatStore.get(token, id);
    if (!stop() && saved?.messages?.length && !history.get(token, id)) history.put(token, id, saved.messages, saved.cursor || '');
}
const warmIdsOf = (list: any[]) => list.filter(item => item && item.kind !== 'town_hall').slice(0, 6).map(item => item.id);
// Called when the app opens: the saved chat list and the top chats are ready in memory
// before Chat is tapped, so the first visit opens at once, like WhatsApp.
export async function warmSavedChats(token: string | null) {
    if (!token) return;
    try {
        let list: any[] | undefined = snapshots.get(token, 'inbox')?.messages;
        if (!list) {
            const saved = await privateChatStore.get(token, 'inbox');
            if (!Array.isArray(saved) || !saved.length) return;
            if (!snapshots.get(token, 'inbox')) snapshots.put(token, 'inbox', saved, '');
            list = saved;
        }
        for (const id of warmIdsOf(list)) await warmChat(token, id);
    } catch { /* The server copy still loads as normal. */ }
}
export function CommunityScreen({ token, bottomInset = 0, initialMode = "chats", initialConversationId = "", initialHallRoomId = "", providerWorkspace = false, onUpgrade }: {
    token: string;
    bottomInset?: number;
    initialMode?: CommunityMode;
    initialConversationId?: string;
    initialHallRoomId?: string;
    providerWorkspace?: boolean;
    onUpgrade?: () => void;
}) {
    const theme = useTheme(), s = useThemedStyles(base), [mode, setMode] = useState<CommunityMode>(initialMode === "town-hall" ? "town-hall" : "chats");
    const [inbox, setInbox] = useState<Conversation[]>(() => snapshots.get(token, "inbox")?.messages || []);
    useInboxDeliveryReceipts(token,inbox);
    const [loading, setLoading] = useState(true), [pulling, setPulling] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(""), [cursor, setCursor] = useState("");
    const [selected, setSelected] = useState<Conversation | null>(null), [messages, setMessages] = useState<ProviderMessage[]>([]), [chatCursor, setChatCursor] = useState(""), [chatLoading, setChatLoading] = useState(false),[olderLoading,setOlderLoading]=useState(false), [canSend, setCanSend] = useState(true),[realtimeReady,setRealtimeReady]=useState(false);
    const alive = useRef(true), sequence = useRef(0), threadSequence = useRef(0), current = useRef<Conversation | null>(null), etags = useRef(new Map<string, string>()), messageRef = useRef<ProviderMessage[]>([]), scroll = useRef<ScrollView>(null);
    const openedInitial = useRef("");
    const lastHallRoom=useRef(initialHallRoomId);
    const [roomNotice,setRoomNotice]=useState('');
    const [search,setSearch]=useState("");const inboxConfirmed=useRef(false);
    const openSequence=useRef(0),readFlights=useRef(new Set<string>()),readPending=useRef(new Set<string>()),refreshPending=useRef(new Set<string>());
    const readAcknowledged = useRef(new Map<string, string>());
    useEffect(() => { alive.current = true; return () => { alive.current = false; sequence.current++; threadSequence.current++; }; }, [token]);
    const call = useCallback(async (path: string, options: RequestInit = {}) => communityRequest(token, path, options), [token]);
    const load = useCallback(async (older = "") => {
        if (!token)
            return;
        const request = ++sequence.current;
        setLoading(true);
        setError("");
        try {
            if (mode !== "chats")
                return;
            const path = "/chat/inbox";
            const { data } = await call(`${path}?limit=25${older ? `&cursor=${encodeURIComponent(older)}` : ""}`);
            if (!alive.current || request !== sequence.current)
                return;
            const apply = (previous: any[]) => older ? [...previous, ...data.items.filter((item: any) => !previous.some(old => old.id === item.id))] : data.items || [];
            inboxConfirmed.current=true;setInbox(previous => { const next = apply(previous); snapshots.put(token, "inbox", next, data.next_cursor || "");privateChatStore.put(token,"inbox",next.slice(0,25)); return next; });
            setCursor(data.next_cursor || "");
        }
        catch (err) {
            if (alive.current && request === sequence.current)
                setError(err instanceof Error ? err.message : "Please try again");
        }
        finally {
            if (alive.current && request === sequence.current)
                setLoading(false);
        }
    }, [call, mode, token]);
    useEffect(() => { void load(); }, [load]);
    useEffect(()=>{let cancelled=false;void privateChatStore.get(token,'inbox').then(saved=>{if(!cancelled&&saved&&!inboxConfirmed.current)setInbox(current=>current.length?current:saved);});return()=>{cancelled=true;};},[token]);
    useEffect(()=>{if(selected?.kind==='town_hall')setMode('town-hall');},[selected?.kind]);
    // Read the saved copies of the top chats into memory in the background, so tapping
    // one opens it at once (decrypting on a tap is slow on 1 GB phones).
    const warmIds=warmIdsOf(inbox).join(',');
    useEffect(()=>{if(!token||!warmIds)return;let stop=false;const timer=setTimeout(async()=>{for(const id of warmIds.split(',')){if(stop)return;await warmChat(token,id,()=>stop);}},300);return()=>{stop=true;clearTimeout(timer);};},[token,warmIds]);
    const acknowledge=useCallback((room:string,message:string)=>{if(readPending.current.has(room)||readAcknowledged.current.get(room)===message)return;readPending.current.add(room);void call('/chat/conversations/'+room+'/read',{method:'POST',body:JSON.stringify({message_id:message})}).then(()=>{if(alive.current){readAcknowledged.current.set(room,message);void load();}}).catch(()=>{}).finally(()=>readPending.current.delete(room));},[call,load]);
    const loadThread = useCallback(async (conversation: Conversation, older = "") => {
        const flight=openSequence.current+":"+conversation.id;if(readFlights.current.has(flight)){if(!older)refreshPending.current.add(flight);return;}readFlights.current.add(flight);
        const request = ++threadSequence.current;
        setChatLoading(true);if(older)setOlderLoading(true);
        try {
            const { data, etag, unchanged } = await call(`/chat/conversations/${conversation.id}/messages?limit=40&mark_read=false${older ? `&cursor=${encodeURIComponent(older)}` : ""}`, { headers: !older && etags.current.has(conversation.id) ? { "If-None-Match": etags.current.get(conversation.id)! } : {} });
            if (!alive.current || request !== threadSequence.current || current.current?.id !== conversation.id)
                return;
            if (unchanged) {
                const latest = messageRef.current.at(-1);
                if (!older && latest && AppState.currentState === "active" && readAcknowledged.current.get(conversation.id) !== latest.id) {
                    acknowledge(conversation.id,latest.id);
                }
                return;
            }
            const caught=older?{items:data.items||[],cursor:data.next_cursor||'',bridged:true}:await catchUpChat(data.items||[],data.next_cursor||'',messageRef.current,async cursor=>{const page=await call(`/chat/conversations/${conversation.id}/messages?limit=40&mark_read=false&cursor=${encodeURIComponent(cursor)}`);return {items:page.data.items||[],next_cursor:page.data.next_cursor};});
            if (!alive.current || request !== threadSequence.current || current.current?.id !== conversation.id) return;
            if (etag && !older) etags.current.set(conversation.id, etag);
            const incoming = caught.items.map((message: ProviderMessage) => ({ ...message, sender_type: conversation.source === "legacy" ? message.sender_type : message.is_mine ? "buyer" : "provider", is_mine: conversation.source === "legacy" ? message.sender_type === conversation.actor_role : message.is_mine }));
            const oldFirst=messageRef.current[0],newFirst=incoming[0],keepCursor=!older&&oldFirst&&newFirst&&oldFirst.created_at<newFirst.created_at;
            const nextCursor=!caught.bridged?caught.cursor:keepCursor?(history.get(token,conversation.id)?.cursor||caught.cursor||""):(caught.cursor||"");
            const next = mergeChatMessages(caught.bridged?messageRef.current:[], incoming);
            messageRef.current = next;
            setMessages(next);
            setChatCursor(nextCursor);
            setCanSend(data.can_send !== false);
            history.put(token, conversation.id, next, nextCursor);if(!older&&conversation.kind!=="town_hall")privateChatStore.put(token,conversation.id,{messages:next,cursor:nextCursor});
            setError("");
            if (!older && next.length && AppState.currentState === "active") {
                acknowledge(conversation.id,next[next.length-1].id);
            }
        }
        catch (err) {
            if (alive.current && request === threadSequence.current && current.current?.id===conversation.id) {
                const failure=err as {status?:number;reason?:string};
                if(conversation.kind==='town_hall'&&[403,410].includes(failure.status||0)) {
                    const reason=failure.reason;
                    setRoomNotice(reason==='removed'?'You were removed from this request by the customer.':reason==='request_expired'?'The time for this request has passed.':failure.status===410?'The customer has closed this request.':'You can no longer see this request.');
                    lastHallRoom.current='';openSequence.current++;threadSequence.current++;current.current=null;setSelected(null);setMessages([]);messageRef.current=[];setCanSend(false);setMode('town-hall');setError('');
                } else setError(err instanceof Error ? err.message : "Please try again");
            }
        }
        finally {
            readFlights.current.delete(flight);const refreshAgain=refreshPending.current.delete(flight);if (alive.current && request === threadSequence.current)
                {setChatLoading(false);setOlderLoading(false);}
            if(refreshAgain&&alive.current&&current.current?.id===conversation.id&&flight===openSequence.current+":"+conversation.id)void loadThread(conversation);
        }
    }, [call, acknowledge, token]);
    const open = useCallback(async (conversation: Conversation) => {
        openSequence.current++;
        if(conversation.kind==='town_hall')lastHallRoom.current=conversation.id;
        current.current = conversation;
        setSelected(conversation);setRoomNotice('');
        setError("");
        setCanSend(conversation.state === "open");
        const cached = history.get(token, conversation.id);
        if(!cached)etags.current.delete(conversation.id);
        messageRef.current = cached?.messages || [];
        setMessages(messageRef.current);
        setChatCursor(cached?.cursor || "");
        if(!cached&&conversation.kind!=='town_hall'){const version=threadSequence.current;void privateChatStore.get(token,conversation.id).then(saved=>{if(saved&&alive.current&&current.current?.id===conversation.id&&!messageRef.current.length){messageRef.current=saved.messages;setMessages(saved.messages);setChatCursor(saved.cursor||'');}});}
        void loadThread(conversation);
    }, [loadThread, token]);
    // A tapped notification opens its chat at once from what this phone already has
    // (the chat and its last messages), like WhatsApp, and the server's copy refreshes
    // it a moment later. Only a chat the phone has never seen waits for the server.
    useEffect(() => {
        if (!initialConversationId || openedInitial.current === initialConversationId)
            return;
        const target = initialConversationId;
        openedInitial.current = target;
        let openedLocally = false;
        const stillWanted = () => alive.current && openedInitial.current === target;
        const openSaved = (list?: Conversation[] | null) => {
            const found = list?.find(item => item.id === target);
            if (!found || openedLocally || !stillWanted() || current.current) return;
            openedLocally = true;
            void open(found);
        };
        openSaved(snapshots.get(token, "inbox")?.messages);
        if (!openedLocally) void privateChatStore.get(token, "inbox").then(openSaved);
        void call(`/chat/inbox?conversation_id=${encodeURIComponent(target)}`).then(({ data }) => {
            const fresh: Conversation | undefined = data.items?.[0];
            if (!fresh || !stillWanted()) return;
            if (current.current?.id === fresh.id) {
                // Already open from the saved copy: refresh its details without reloading.
                current.current = fresh; setSelected(fresh); setCanSend(fresh.state === "open");
            } else if (!openedLocally && !current.current) {
                openedLocally = true;
                void open(fresh);
            }
        }).catch(err => { if (stillWanted() && !openedLocally) setError(err.message); });
    }, [initialConversationId, call, open, token]);
    useEffect(() => {
        const timer = setInterval(paced(() => { if (AppState.currentState !== "active")
            return; if (current.current)
            void loadThread(current.current);
        else
            void load(); }), selected?.id && !realtimeReady ? 5000 : 30000);
        const listener = AppState.addEventListener("change", state => { if (state === "active") {
            if (current.current)
                void loadThread(current.current);
            else
                void load();
        } });
        return () => { clearInterval(timer); listener.remove(); };
    }, [loadThread, load, selected?.id,realtimeReady]);
    useEffect(()=>{const subscription=Notifications.addNotificationReceivedListener(notification=>{const data=notification.request.content.data;if(current.current&&(data.chat_room_id===current.current.id||data.conversation_id===current.current.id))void loadThread(current.current);else if(!current.current&&mode==='chats')void load();});return()=>subscription.remove();},[loadThread,load,mode]);
    useEffect(()=>subscribeRealtime(token,notice=>{if(notice==='disconnected'){setRealtimeReady(false);return;}setRealtimeReady(true);if(AppState.currentState!=='active')return;if(current.current)void loadThread(current.current);else if(mode==='chats')void load();}),[token,loadThread,load,mode]);
    async function act(action: () => Promise<void>) { if (busy)
        return; setBusy(true); setError(""); try {
        await action();
    }
    catch (err) {
        if (alive.current)
            setError(err instanceof Error ? err.message : "Please try again");
    }
    finally {
        if (alive.current)
            setBusy(false);
    } }
    async function send(text: string, mediaKeys?: string[], clientID?: string,location?:ChatLocation,replyToID?:string) {
        if (!current.current)
            return;
        const conversation = current.current;
        setError('');
        const { data } = await call(`/chat/conversations/${conversation.id}/messages`, { method: "POST", body: JSON.stringify({ message: text, media_keys: mediaKeys || [], location,reply_to_id:conversation.kind==="town_hall"?replyToID:undefined,client_message_id: clientID }) });
        if (!alive.current || current.current?.id !== conversation.id)
            return;
        if(!data?.id||!data.created_at)throw new Error('Your message did not send. Please try again.');
        const next = mergeChatMessages(messageRef.current, [{ ...data, is_mine: true, sender_type: "buyer" }]);
        messageRef.current = next;
        setMessages(next);
        history.put(token, conversation.id, next, chatCursor);
        etags.current.delete(conversation.id);
        void loadThread(conversation); // Sending is complete; refresh does not lock the composer.
    }
    const button = (label: string, action: () => void, danger = false) => <Pressable accessibilityRole="button" disabled={busy} onPress={action} style={[s.button, danger && s.danger, busy && { opacity: .5 }]}><Text style={s.buttonText}>{label}</Text></Pressable>;
    async function openChatID(id: string) { const { data } = await call(`/chat/inbox?conversation_id=${id}`); if (!alive.current)
        return; if (!data.items?.[0])
        throw Error("This chat is no longer available."); await open(data.items[0]); }
    const tabs = <View style={s.tabs}>{([['chats', 'Chats'], ['town-hall', 'Town Hall']] as const).map(([key, label]) => <Pressable key={key} ref={tourTarget('chats', key==='chats'?'chats-tab-chats':'chats-tab-hall')} collapsable={false} onPress={() => { setMode(key); setCursor(""); }} style={[s.tab, mode === key && s.active]}><Text style={s.tabText}>{label}</Text></Pressable>)}</View>;
    if (mode === "town-hall" && !selected)
        return <View style={s.fill}>{tabs}{!!roomNotice&&<Text accessibilityRole="alert" style={{padding:14,color:theme.dark?'#FFB4AB':'#A62525'}}>{roomNotice}</Text>}<CommunityTownHall token={token} bottomInset={bottomInset} initialRoomId={lastHallRoom.current} openChat={openChatID} allowCreate={!providerWorkspace} onUpgrade={onUpgrade}/></View>;
    if (!token)
        return <View style={s.panel}><Text>Sign in to use Chats and Town Hall.</Text></View>;
    if (selected)
        return <ProviderConversation customerSafety={selected.actor_role==='buyer'||(!providerWorkspace&&Boolean(selected.provider_identity))} receiptContext={{channel:selected.source==='legacy'?'business':'shared',conversationId:selected.id}} townHallOrigin={Boolean(selected.context?.town_hall_request_id)} roomStyle={selected.kind==='town_hall'} key={`${token}:${selected.id}`} token={token} title={selected.title} provider={selected.title} identity={selected.actor_role==='provider'?undefined:selected.provider_identity} profile={selected.kind==='town_hall'?null:peerProfile(selected)} flights={flightContext(messages,selected.actor_role==='provider'?'provider':'customer',()=>{etags.current.delete(selected.id);void loadThread(selected);})} avatarURL={selected.avatar_url} messages={messages} loading={chatLoading&&(!messages.length||olderLoading)} busy={busy} paused={!canSend} pausedLabel={selected.kind === "town_hall" ? "This room is closed, or you need to pay for your plan again." : "You cannot send messages in this chat."} error={error} bottomInset={bottomInset} hasEarlier={!!chatCursor} onClose={() => { lastHallRoom.current='';openSequence.current++;threadSequence.current++; current.current = null; setSelected(null); setError(""); }} onRefresh={() => void loadThread(selected)} onEarlier={() => void loadThread(selected, chatCursor)} onSend={send} toolbar={selected.kind==='town_hall'?<TownHallRoomTools token={token} id={selected.id} onChanged={()=>void loadThread(selected)}/>:selected.source === "shared" && selected.kind === "direct" ? <View style={s.toolbar}>{button("Block", () => Alert.alert("Block this person?", "They will no longer be able to send you direct messages.", [{ text: "Cancel", style: "cancel" }, { text: "Block", style: "destructive", onPress: () => void act(async () => { await call(`/chat/blocks/${selected.peer_user_id}`, { method: "POST" }); setCanSend(false); }) }]), true)}{button("Report", () => Alert.alert("Report this chat?", "Our team will look at this chat.", [{ text: "Cancel", style: "cancel" }, { text: "Report", onPress: () => void act(async () => { await call(`/chat/conversations/${selected.id}/reports`, { method: "POST", body: JSON.stringify({ reason: "User reported this conversation for inappropriate messages or spam" }) }); Alert.alert("Thank you", "We got your report. Our team will look at it."); }) }]))}</View> : undefined}/>;
    return <KeyboardFrame style={s.fill} behavior="height">{tabs}
 {mode === 'chats' && <SponsoredStrip owner={token} standalone={providerWorkspace}/>}
 <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, paddingBottom: bottomInset + 20 }} refreshControl={<AtlRefreshControl refreshing={pulling} onRefresh={() => {setPulling(true);void load().finally(()=>{if(alive.current)setPulling(false);});}} tintColor={theme.color("#FF4747")}/>}>
 {!!error && <Pressable onPress={() => void load()}><Text style={s.error}>{error}</Text></Pressable>}
 {mode === 'chats'&&<><View ref={tourTarget('chats','chats-search')} collapsable={false} style={{flexDirection:'row',alignItems:'center',gap:8,borderRadius:26,paddingHorizontal:14,backgroundColor:theme.dark?'#202C33':'#E9F0ED',marginBottom:12}}><Ionicons name="search-outline" size={20} color={theme.color('#66736F')}/><TextInput style={{flex:1,minHeight:46,color:theme.dark?'#FFF':'#17251F'}} value={search} onChangeText={setSearch} placeholder="Search your chats" accessibilityLabel="Search your chats"/></View>{!inbox.length?<Text style={s.muted}>{loading?'Loading your chats…':error?'No connection. Your saved chats are still here.':'To start a chat, open a product or service and send a message.'}</Text>:inbox.filter(item=>(item.title+' '+(item.last_message||'')).toLowerCase().includes(search.toLowerCase())).map(item=>{const identity=item.actor_role==='provider'?undefined:item.provider_identity,avatar=identity?.avatar_url||item.avatar_url,role=chatRoleLabel(item,inbox);return <Pressable key={item.id} accessibilityLabel={'Open chat with '+item.title} onPress={()=>void open(item)} style={{flexDirection:'row',alignItems:'center',gap:12,paddingVertical:14,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:theme.dark?'#29363D':'#E4EBE7'}}>{item.kind==='town_hall'||item.context?.town_hall_request_id?<TownHallIcon size={52}/>:<ProfileTouch target={peerProfile(item)} image={avatar&&/^https:\/\//.test(avatar)?avatar:undefined}>{avatar&&/^https:\/\//.test(avatar)?<Image source={{uri:avatar}} style={{width:52,height:52,borderRadius:26}}/>:<View style={{width:52,height:52,borderRadius:26,backgroundColor:theme.dark?'#2A3942':'#DCE9E2',alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:22,fontWeight:'600'}}>{item.title.slice(0,1).toUpperCase()}</Text></View>}</ProfileTouch>}<View style={{flex:1,gap:6}}><View style={{flexDirection:'row',alignItems:'center',gap:5}}><Text style={{fontSize:16,fontWeight:item.unread_count?'800':'600',flexShrink:1}} numberOfLines={1}>{item.title}</Text>{identity&&<ProviderBadge identity={identity}/>}</View><Text numberOfLines={1} style={{fontSize:13,color:theme.dark?'#AAB6BC':'#66736F'}}>{!!role&&<Text style={{fontSize:13,fontWeight:'700',color:theme.dark?'#69E4BB':'#087B58'}}>{role} · </Text>}{item.last_message||'Start a chat'}</Text></View><View style={{alignItems:'flex-end',gap:8}}><Text style={{fontSize:11,color:item.unread_count?'#159B76':theme.dark?'#86969E':'#66736F'}}>{item.last_message_at?new Date(item.last_message_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):''}</Text>{item.unread_count>0&&<View style={s.count}><Text style={s.countText}>{item.unread_count}</Text></View>}</View></Pressable>;})}</>}
 {!!cursor && mode === "chats" && button(loading ? "Loading..." : "Show more", () => void load(cursor))}
 </ScrollView><ProductTour kind="chats" token={token} ready={mode==='chats'&&!selected&&!loading}/></KeyboardFrame>;
}
const base = StyleSheet.create({ fill: { flex: 1, backgroundColor: "#F3F4F4" }, tabs: { flexDirection: "row", padding: 8, gap: 6, backgroundColor: "#FFF" }, tab: { flex: 1, padding: 12, borderRadius: 10, alignItems: "center" }, active: { backgroundColor: "#DDEEE6" }, tabText: { fontSize: 13, fontWeight: "700" }, panel: { padding: 14, marginBottom: 10, borderRadius: 12, backgroundColor: "#FFF", borderWidth: 1, borderColor: "#E4EAE6" }, unread: { backgroundColor: "#E5F4EC", borderColor: "#12805F" }, row: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }, title: { fontSize: 14, fontWeight: "700", color: "#191919" }, muted: { fontSize: 12, lineHeight: 18, color: "#66736F" }, input: { padding: 12, minHeight: 44, borderRadius: 10, backgroundColor: "#F3F4F4", color: "#191919", marginVertical: 10 }, button: { paddingHorizontal: 12, paddingVertical: 10, minHeight: 44, borderRadius: 8, backgroundColor: "#12805F", justifyContent: "center" }, buttonText: { fontSize: 12, fontWeight: "700", color: "#FFF" }, danger: { backgroundColor: "#A83737" }, error: { color: "#B42318", padding: 10, fontSize: 12 }, count: { backgroundColor: "#12805F", borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3 }, countText: { color: "#FFF", fontSize: 12, fontWeight: "700" }, toolbar: { flexDirection: "row", gap: 8, padding: 8, backgroundColor: "#FFF" } });
