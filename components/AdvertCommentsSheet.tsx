import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ActivityIndicator, Alert, FlatList, Image, Pressable, StyleSheet, TextInput, View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {KeyboardFrame} from './KeyboardFrame';
import {ProfileTouch, type ProfileTarget} from './ProfileViewer';
import {compactCount} from './advertStats';
import type {DiscoveryCard} from './discoveryClient';
import {COMMENT_MAX, advertComments, blockCommenter, commentAge, commentReplies, postAdvertComment, removeAdvertComment, reportAdvertComment, voteComment, type AdvertComment, type CommentKind} from './advertComments';

type Thread = {items:AdvertComment[];next:string;open:boolean;loading:boolean;error:string};
// What the comments are on: an advert (a discovery card) or an event.
export type CommentSubject = {kind:CommentKind;id:string;provider_identity?:DiscoveryCard['provider_identity']};
type Props = {token:string|null;card:CommentSubject;total:number;onTotal:(total:number)=>void;onClose:()=>void};

// Comments slide up over the advert, like TikTok: newest comments first, replies under
// each comment, a box at the bottom to write. Holding a comment gives reply, report,
// block and (for the writer or the advert's business) delete.
export function AdvertCommentsSheet({token, card, total, onTotal, onClose}:Props) {
  const c = useAccountDesign(), inset = useSafeAreaInsets();
  const [items, setItems] = useState<AdvertComment[]>([]), [next, setNext] = useState(''), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [threads, setThreads] = useState<Record<string, Thread>>({});
  const [draft, setDraft] = useState(''), [replyTo, setReplyTo] = useState<{id:string;root:string;name:string}|null>(null), [sending, setSending] = useState(false);
  const alive = useRef(true), paging = useRef(false), input = useRef<TextInput>(null), shownTotal = useRef(total);
  shownTotal.current = total;
  // The advert screen hands in a new onTotal on every redraw. Reading it through a ref keeps
  // load() the same function, so posting the total back does not start another load (that
  // loop kept the spinner up and asked the server for the comments over and over).
  const totalHandler = useRef(onTotal); totalHandler.current = onTotal;
  useEffect(() => () => {alive.current = false;}, []);

  const load = useCallback(async (cursor = '') => {
    if (paging.current) return;
    paging.current = true; setLoading(true); setError('');
    try {
      const page = await advertComments(token, card.kind, card.id, cursor);
      if (!alive.current) return;
      setItems(previous => {const seen = new Set(cursor ? previous.map(item => item.id) : []); return [...(cursor ? previous : []), ...page.items.filter(item => !seen.has(item.id))];});
      setNext(page.next);
      if (page.total !== undefined && !cursor) totalHandler.current(page.total);
    } catch (problem) {
      if (alive.current) setError(problem instanceof Error ? problem.message : 'Comments did not load. Tap to try again.');
    } finally {paging.current = false; if (alive.current) setLoading(false);}
  }, [token, card.kind, card.id]);
  useEffect(() => {void load();}, [load]);

  async function openReplies(root:AdvertComment, more = false) {
    const thread = threads[root.id];
    if (!more && thread?.items.length) {setThreads(previous => ({...previous, [root.id]:{...thread, open:!thread.open}})); return;}
    setThreads(previous => ({...previous, [root.id]:{items:previous[root.id]?.items || [], next:previous[root.id]?.next || '', open:true, loading:true, error:''}}));
    try {
      const page = await commentReplies(token, root.id, more ? thread?.next || '' : '');
      if (!alive.current) return;
      setThreads(previous => {const old = previous[root.id]?.items || [], seen = new Set(old.map(item => item.id)); return {...previous, [root.id]:{items:[...old, ...page.items.filter(item => !seen.has(item.id))], next:page.next, open:true, loading:false, error:''}};});
    } catch (problem) {
      if (alive.current) setThreads(previous => ({...previous, [root.id]:{...(previous[root.id] as Thread), loading:false, error:problem instanceof Error ? problem.message : 'Replies did not load.'}}));
    }
  }

  async function send() {
    const text = draft.trim();
    if (!token || !text || sending) return;
    setSending(true);
    try {
      const {comment, total:fresh} = await postAdvertComment(token, card.kind, card.id, text, replyTo?.id || '');
      if (!alive.current) return;
      setDraft(''); onTotal(fresh);
      if (replyTo) {
        const root = replyTo.root;
        setItems(previous => previous.map(item => item.id === root ? {...item, replies:item.replies + 1} : item));
        setThreads(previous => {const thread = previous[root] || {items:[], next:'', open:true, loading:false, error:''}; return {...previous, [root]:{...thread, open:true, items:[...thread.items, comment]}};});
      } else setItems(previous => [comment, ...previous]);
      setReplyTo(null);
    } catch (problem) {
      if (alive.current) Alert.alert('Your comment did not post', problem instanceof Error ? problem.message : 'Please try again.');
    } finally {if (alive.current) setSending(false);}
  }

  // Update one comment wherever it is shown (top list or a reply thread).
  const patch = (id:string, change:(item:AdvertComment) => AdvertComment) => {
    setItems(previous => previous.map(item => item.id === id ? change(item) : item));
    setThreads(previous => Object.fromEntries(Object.entries(previous).map(([key, thread]) => [key, {...thread, items:thread.items.map(item => item.id === id ? change(item) : item)}])));
  };
  const [unfolded, setUnfolded] = useState<Record<string, boolean>>({});
  // Heart or thumbs-down; tapping the same one again takes it back. Shown at once, put
  // back if the server says no.
  async function vote(comment:AdvertComment, choice:-1|1) {
    if (!token) {Alert.alert('Please sign in', 'Sign in to like comments.'); return;}
    if (comment.mine) return;
    const next = (comment.my_vote === choice ? 0 : choice) as -1|0|1;
    const likes = comment.likes - (comment.my_vote === 1 ? 1 : 0) + (next === 1 ? 1 : 0);
    patch(comment.id, item => ({...item, my_vote:next, likes:Math.max(0, likes)}));
    try {
      const fresh = await voteComment(token, comment.id, next);
      if (alive.current) patch(comment.id, item => ({...item, likes:fresh}));
    } catch (problem) {
      if (!alive.current) return;
      patch(comment.id, item => ({...item, my_vote:comment.my_vote, likes:comment.likes}));
      Alert.alert('Not saved', problem instanceof Error ? problem.message : 'Please try again.');
    }
  }

  const reply = (comment:AdvertComment, root:string) => {
    if (!token) {Alert.alert('Please sign in', 'Sign in to reply to comments.'); return;}
    setReplyTo({id:comment.id, root, name:comment.name});
    setTimeout(() => input.current?.focus(), 50);
  };
  const drop = (comment:AdvertComment, root:string|null) => {
    // Take a comment (and, for a top comment, its replies) off the screen and the count.
    if (root) {
      setThreads(previous => previous[root] ? {...previous, [root]:{...previous[root], items:previous[root].items.filter(item => item.id !== comment.id)}} : previous);
      setItems(previous => previous.map(item => item.id === root ? {...item, replies:Math.max(0, item.replies - 1)} : item));
      onTotal(Math.max(0, shownTotal.current - 1));
    } else {
      setItems(previous => previous.filter(item => item.id !== comment.id));
      onTotal(Math.max(0, shownTotal.current - 1 - comment.replies));
    }
  };
  function menu(comment:AdvertComment, root:string|null) {
    const options:{text:string;style?:'cancel'|'destructive';onPress?:()=>void}[] = [{text:'Reply', onPress:() => reply(comment, root || comment.id)}];
    if (token && comment.can_delete) options.push({text:'Delete', style:'destructive', onPress:() => Alert.alert('Delete this comment?', root ? 'It will be removed for everyone.' : 'It will be removed for everyone, with its replies.', [{text:'Cancel', style:'cancel'}, {text:'Delete', style:'destructive', onPress:() => void removeAdvertComment(token, comment.id).then(() => {if (alive.current) drop(comment, root);}).catch(problem => Alert.alert('Not deleted', problem.message))}])});
    if (token && !comment.mine) {
      options.push({text:'Report', onPress:() => Alert.alert('Report this comment', 'Why are you reporting it?', [
        ...['Spam or scam', 'Rude or hateful', 'Something else'].map(reason => ({text:reason, onPress:() => void reportAdvertComment(token, comment.id, reason).then(() => Alert.alert('Thank you', 'We will look at it. Comments reported by several people are hidden at once.')).catch(problem => Alert.alert('Not reported', problem.message))})),
        {text:'Cancel', style:'cancel' as const}])});
      options.push({text:`Block ${comment.name}`, style:'destructive', onPress:() => Alert.alert(`Block ${comment.name}?`, 'You will not see each other\'s comments, and they cannot message you.', [{text:'Cancel', style:'cancel'}, {text:'Block', style:'destructive', onPress:() => void blockCommenter(token, comment.user_id).then(() => {
        if (!alive.current) return;
        setItems(previous => previous.filter(item => item.user_id !== comment.user_id));
        setThreads(previous => Object.fromEntries(Object.entries(previous).map(([id, thread]) => [id, {...thread, items:thread.items.filter(item => item.user_id !== comment.user_id)}])));
      }).catch(problem => Alert.alert('Not blocked', problem.message))}])});
    }
    options.push({text:'Cancel', style:'cancel'});
    Alert.alert(comment.name, comment.body.length > 80 ? comment.body.slice(0, 80) + '…' : comment.body, options);
  }

  const target = (comment:AdvertComment):ProfileTarget => comment.is_creator && card.provider_identity?.id ? {kind:'provider', id:card.provider_identity.id, identity:card.provider_identity} : {kind:'customer', id:comment.user_id, name:comment.name, avatar_url:comment.avatar_url || undefined};
  const row = (comment:AdvertComment, root:string|null) => comment.low_rated && !unfolded[comment.id] && !comment.mine ? <Pressable key={comment.id} accessibilityRole="button" accessibilityLabel="A comment many people disliked. Tap to show it" onPress={() => setUnfolded(previous => ({...previous, [comment.id]:true}))} style={[styles.row, root ? {paddingLeft:52} : null]}>
    <Ionicons name="eye-off-outline" size={16} color={c.muted}/><Text style={{fontSize:12, color:c.muted}}>Many people disliked this comment. Tap to show it.</Text>
  </Pressable> : <Pressable key={comment.id} accessibilityRole="button" accessibilityLabel={`${comment.name}${comment.is_creator ? ', creator' : ''}: ${comment.body}. ${commentAge(comment.created_at)}. Hold for more options`} onLongPress={() => menu(comment, root)} delayLongPress={350} style={[styles.row, root ? {paddingLeft:52} : null]}>
    <ProfileTouch target={target(comment)} image={comment.avatar_url || undefined}>
      <View style={[styles.avatar, root ? styles.smallAvatar : null, {backgroundColor:c.soft}]}>{comment.avatar_url ? <Image source={{uri:comment.avatar_url}} style={StyleSheet.absoluteFill}/> : <Text style={{color:c.accent, fontWeight:'800'}}>{comment.name.trim().charAt(0).toUpperCase() || 'A'}</Text>}</View>
    </ProfileTouch>
    <View style={{flex:1, gap:2}}>
      <View style={{flexDirection:'row', alignItems:'center', gap:6}}>
        <Text numberOfLines={1} style={{fontSize:12, color:c.muted, fontWeight:'700', flexShrink:1}}>{comment.name}</Text>
        {comment.is_creator && <Text style={[styles.creator, {backgroundColor:c.accent, color:c.dark ? '#08261D' : '#FFF'}]}>Creator</Text>}
      </View>
      <Text style={{fontSize:14, lineHeight:20, color:c.text}}>{comment.reply_to_name ? <Text style={{fontWeight:'700', color:c.muted}}>@{comment.reply_to_name} </Text> : null}{comment.body}</Text>
      <View style={{flexDirection:'row', gap:16, marginTop:2}}>
        <Text style={{fontSize:12, color:c.muted}}>{commentAge(comment.created_at)}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Reply to ${comment.name}`} hitSlop={10} onPress={() => reply(comment, root || comment.id)}><Text style={{fontSize:12, color:c.muted, fontWeight:'700'}}>Reply</Text></Pressable>
      </View>
    </View>
    {/* Heart with its count, and a thumbs-down whose count is never shown (like TikTok). */}
    <View style={styles.votes}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${comment.my_vote === 1 ? 'Remove heart' : 'Heart this comment'}. ${comment.likes} ${comment.likes === 1 ? 'heart' : 'hearts'}`} accessibilityState={{selected:comment.my_vote === 1, disabled:comment.mine}} hitSlop={8} disabled={comment.mine} onPress={() => void vote(comment, 1)} style={styles.vote}>
        <Ionicons name={comment.my_vote === 1 ? 'heart' : 'heart-outline'} size={18} color={comment.my_vote === 1 ? '#FE2C55' : c.muted}/>
        <Text style={{fontSize:11, color:c.muted}}>{comment.likes ? compactCount(comment.likes) : ''}</Text>
      </Pressable>
      {!comment.mine && <Pressable accessibilityRole="button" accessibilityLabel={comment.my_vote === -1 ? 'Remove thumbs-down' : 'Thumbs-down this comment'} accessibilityState={{selected:comment.my_vote === -1}} hitSlop={8} onPress={() => void vote(comment, -1)} style={styles.vote}>
        <Ionicons name={comment.my_vote === -1 ? 'thumbs-down' : 'thumbs-down-outline'} size={16} color={comment.my_vote === -1 ? c.text : c.muted}/>
      </Pressable>}
    </View>
  </Pressable>;

  const renderTop = ({item}:{item:AdvertComment}) => {
    const thread = threads[item.id];
    return <View>
      {row(item, null)}
      {thread?.open && thread.items.map(replyItem => row(replyItem, item.id))}
      {item.replies > 0 && <Pressable accessibilityRole="button" onPress={() => void openReplies(item, !!thread?.open && !!thread.next)} style={styles.more}>
        <View style={[styles.rule, {backgroundColor:c.line}]}/>
        {thread?.loading ? <ActivityIndicator size="small" color={c.accent}/> : <Text style={{fontSize:12, color:c.muted, fontWeight:'700'}}>{thread?.error ? 'Replies did not load. Tap to try again' : !thread?.open ? `View ${item.replies} ${item.replies === 1 ? 'reply' : 'replies'}` : thread.next ? 'View more replies' : 'Hide replies'}</Text>}
        {!thread?.loading && <Ionicons name={thread?.open && !thread.next ? 'chevron-up' : 'chevron-down'} size={14} color={c.muted}/>}
      </Pressable>}
    </View>;
  };

  const listVersion = useMemo(() => ({threads, unfolded}), [threads, unfolded]);
  const count = Math.max(total, items.length);
  return <View style={StyleSheet.absoluteFill}>
    <Pressable accessibilityRole="button" accessibilityLabel="Close comments" onPress={onClose} style={{flex:1}}/>
    <KeyboardFrame style={[styles.sheet, {backgroundColor:c.surface}]}>
      <View style={[styles.header, {borderBottomColor:c.line}]}>
        <Text accessibilityRole="header" style={{flex:1, textAlign:'center', fontWeight:'700', fontSize:15, color:c.text}}>{count ? `${compactCount(count)} ${count === 1 ? 'comment' : 'comments'}` : 'Comments'}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close comments" hitSlop={10} onPress={onClose} style={styles.close}><Ionicons name="close" size={22} color={c.text}/></Pressable>
      </View>
      <FlatList data={items} keyExtractor={item => item.id} renderItem={renderTop} extraData={listVersion} keyboardShouldPersistTaps="handled"
        onEndReached={() => {if (next && !loading && !error) void load(next);}} onEndReachedThreshold={0.4} initialNumToRender={10} windowSize={7}
        ListEmptyComponent={loading ? null : error ? null : <Text style={{textAlign:'center', color:c.muted, padding:32}}>No comments yet. Be the first to ask or say something.</Text>}
        ListFooterComponent={loading ? <ActivityIndicator style={{padding:16}} color={c.accent}/> : error ? <Pressable accessibilityRole="button" onPress={() => void load(items.length ? next : '')}><Text style={{textAlign:'center', color:c.danger, padding:16}}>{error}</Text></Pressable> : null}/>
      {token ? <View style={[styles.composer, {borderTopColor:c.line, paddingBottom:Math.max(inset.bottom, 8)}]}>
        {replyTo && <View style={styles.replying}><Text numberOfLines={1} style={{flex:1, fontSize:12, color:c.muted}}>Replying to {replyTo.name}</Text><Pressable accessibilityRole="button" accessibilityLabel="Stop replying" hitSlop={10} onPress={() => setReplyTo(null)}><Ionicons name="close-circle" size={18} color={c.muted}/></Pressable></View>}
        <View style={{flexDirection:'row', alignItems:'flex-end', gap:8}}>
          <TextInput ref={input} value={draft} onChangeText={setDraft} maxLength={COMMENT_MAX} multiline placeholder={replyTo ? `Reply to ${replyTo.name}…` : 'Add a comment…'} placeholderTextColor={c.muted} style={[styles.input, {color:c.text, backgroundColor:c.background}]} accessibilityLabel={replyTo ? `Reply to ${replyTo.name}` : 'Add a comment'}/>
          <Pressable accessibilityRole="button" accessibilityLabel="Post comment" disabled={!draft.trim() || sending} onPress={() => void send()} style={[styles.send, {backgroundColor:draft.trim() ? c.accent : c.line}]}>{sending ? <ActivityIndicator size="small" color="#FFF"/> : <Ionicons name="arrow-up" size={20} color="#FFF"/>}</Pressable>
        </View>
      </View> : <Text style={{textAlign:'center', color:c.muted, padding:16, paddingBottom:Math.max(inset.bottom, 16)}}>Sign in to comment.</Text>}
    </KeyboardFrame>
  </View>;
}

const styles = StyleSheet.create({
  sheet:{height:'70%' /* COMMENTS_SHEET_SHARE in SponsoredViewer */, borderTopLeftRadius:16, borderTopRightRadius:16, overflow:'hidden'},
  header:{flexDirection:'row', alignItems:'center', paddingVertical:12, paddingHorizontal:16, borderBottomWidth:StyleSheet.hairlineWidth},
  close:{position:'absolute', right:12, padding:4},
  row:{flexDirection:'row', gap:10, paddingHorizontal:14, paddingVertical:10},
  avatar:{width:36, height:36, borderRadius:18, overflow:'hidden', alignItems:'center', justifyContent:'center'},
  smallAvatar:{width:26, height:26, borderRadius:13},
  creator:{fontSize:10, fontWeight:'800', paddingHorizontal:5, paddingVertical:1, borderRadius:4, overflow:'hidden'},
  more:{flexDirection:'row', alignItems:'center', gap:6, paddingLeft:60, paddingVertical:6, minHeight:32},
  rule:{width:24, height:1},
  composer:{borderTopWidth:StyleSheet.hairlineWidth, paddingHorizontal:12, paddingTop:8, gap:6},
  replying:{flexDirection:'row', alignItems:'center', gap:8},
  input:{flex:1, minHeight:40, maxHeight:110, borderRadius:20, paddingHorizontal:14, paddingTop:10, paddingBottom:10, fontSize:14},
  send:{width:40, height:40, borderRadius:20, alignItems:'center', justifyContent:'center'},
  votes:{alignItems:'center', gap:8, paddingTop:2, minWidth:28},
  vote:{alignItems:'center', minHeight:28, justifyContent:'center'},
});
