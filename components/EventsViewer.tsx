import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Alert,Animated,FlatList,Linking,Modal,Pressable,ScrollView,Share,StyleSheet,View,useWindowDimensions,type ViewToken} from 'react-native';
import {StatusBar} from 'expo-status-bar';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';
import {Image} from 'expo-image';
import {useVideoPlayer, VideoView} from 'expo-video';
import {ThemedText as Text} from './ThemeProvider';
import {knownSize, measureAhead, rememberSize, tiktokFit, useVideoSize} from './mediaFit';
import {listingVideoSource} from './listingVideoCache';
import {compactCount} from './advertStats';
import {HEART_PATH, LOVED_RED, RailShape, SHARE_PATH} from './SponsoredViewer';
import {PinchZoom, ZoomList} from './PinchZoom';
import {HOLD_MS, SpeedBadge, videoRate} from './VideoSpeed';
import {AdvertCommentsSheet} from './AdvertCommentsSheet';
import {currentForegroundLocation} from './foregroundLocation';
import {eventLink} from './shareLinks';
import {eventMapUrl, eventPrice, eventWhen, getEvent, linkSite, listEvents, loveEvent, myGoingEvents, removeEvent, reportEvent, setGoing, type AtlEvent, type EventFilter} from './eventsApi';
import {AtlLetters,AtlSpinner} from './AtlLoader';

type Tab = 'all' | 'weekend' | 'today' | 'near' | 'going';
const TABS:{key:Tab;label:string}[] = [{key:'all', label:'All'}, {key:'weekend', label:'This weekend'}, {key:'today', label:'Today'}, {key:'near', label:'Near me'}, {key:'going', label:"I'm going"}];

// A poster is "tall" when it is close to a phone screen's shape: it fills the screen.
// Square and wide posters sit whole at the top with the details below, never covered.
function tallPoster(size:{width:number;height:number}|null) {return !size || size.height / size.width >= 1.5;}

function EventVideo({uri, playing, box, rate = 1}:{uri:string;playing:boolean;box:{width:number;height:number};rate?:number}) {
  const player = useVideoPlayer(listingVideoSource(uri, false), created => {created.loop = true; created.muted = false; created.staysActiveInBackground = false;});
  const size = useVideoSize(player);
  // useVideoPlayer releases the native player on unmount; never pause it in a cleanup.
  useEffect(() => {if (playing) player.play(); else player.pause();}, [player, playing]);
  useEffect(() => {player.playbackRate = rate;}, [player, rate]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit={tiktokFit(size, box)} nativeControls={false} allowsFullscreen={false} allowsPictureInPicture={false}/>;
}

type PageProps = {event:AtlEvent;active:boolean;height:number;width:number;bottomInset:number;busy:boolean;
  onGoing:() => void;onLove:() => void;onComments:() => void;onShare:() => void;onMore:() => void;onPinch:(active:boolean) => void};
function EventPage({event, active, height, width, bottomInset, busy, onGoing, onLove, onComments, onShare, onMore, onPinch}:PageProps) {
  const [posterSize, setPosterSize] = useState<{width:number;height:number}|null>(() => knownSize(event.poster_url));
  const [paused, setPaused] = useState(false), [fast, setFast] = useState(false);
  const pop = useRef(new Animated.Value(1)).current;
  const video = event.video_url && event.status === 'live' ? event.video_url : '';
  const tall = video ? true : tallPoster(posterSize);
  const posterHeight = tall ? height : Math.min(height * 0.58, posterSize ? width * posterSize.height / posterSize.width : width);
  const when = eventWhen(event), place = [event.venue, event.campus || event.city].filter(Boolean).join(' · ');
  return <View style={{width, height, backgroundColor:'#050A08'}}>
    <PinchZoom style={{width, height:posterHeight}} onActive={onPinch}>
      <Image source={{uri:video ? event.video_thumbnail_url || event.poster_url : event.poster_url}} style={StyleSheet.absoluteFill} contentFit={tall ? 'cover' : 'contain'} onLoad={loaded => {if (loaded.source.width > 0 && loaded.source.height > 0) {if (!video) rememberSize(event.poster_url, {width:loaded.source.width, height:loaded.source.height}); setPosterSize({width:loaded.source.width, height:loaded.source.height});};}}/>
      {video && active && <View pointerEvents="none" style={StyleSheet.absoluteFill}><EventVideo uri={video} playing={active && !paused} box={{width, height}} rate={videoRate(active && fast)}/></View>}
      {/* The video never takes the touch: this layer on top does, so every tap pauses or plays at once. */}
      {!!video && <Pressable accessibilityRole="button" accessibilityLabel={paused ? 'Play video' : 'Pause video'} accessibilityHint="Hold to play at double speed" delayLongPress={HOLD_MS} onPress={() => setPaused(value => !value)} onLongPress={() => {setPaused(false); setFast(true);}} onPressOut={() => setFast(false)} style={StyleSheet.absoluteFill}/>}
      {video && fast && <SpeedBadge top={56}/>}
      {video && paused && <View style={styles.pausedIcon} pointerEvents="none"><Ionicons name="play" size={56} color="rgba(255,255,255,0.85)"/></View>}
    </PinchZoom>
    {/* Details: over the bottom of a tall poster or video, below a wide one. */}
    <View style={[styles.details, tall ? [styles.overlay, {paddingBottom:bottomInset + 18}] : {paddingTop:14, paddingBottom:bottomInset + 18}]} pointerEvents="box-none">
      {event.status === 'cancelled' && <Text style={styles.cancelled}>Cancelled by the organiser</Text>}
      <View style={{flexDirection:'row', alignItems:'center', gap:6}}>
        <Text numberOfLines={1} style={styles.host}>{event.business_name}</Text>
        {event.verified && <Ionicons name="checkmark-circle" size={15} color="#20D5A0" accessibilityLabel="Verified business"/>}
      </View>
      <Text numberOfLines={2} style={styles.title}>{event.title}</Text>
      <Text style={styles.line}><Ionicons name="calendar-outline" size={13} color="#FFF"/> {when}</Text>
      <Pressable accessibilityRole="link" accessibilityLabel={`${place}. Get directions`} onPress={() => void Linking.openURL(eventMapUrl(event)).catch(() => Alert.alert('Maps did not open', 'Please try again.'))}>
        <Text numberOfLines={1} style={styles.line}><Ionicons name="location-outline" size={13} color="#FFF"/> {place}{event.distance_km !== undefined ? ` · ${event.distance_km < 1 ? 'under 1' : Math.round(event.distance_km)} km away` : ''} · <Text style={styles.linkText}>Directions</Text></Text>
      </Pressable>
      <Text style={styles.line}><Ionicons name="ticket-outline" size={13} color="#FFF"/> {eventPrice(event)}{event.ticket_note ? ` · ${event.ticket_note}` : ''}</Text>
      {!!linkSite(event.link_url) && <Pressable accessibilityRole="link" accessibilityLabel={`Visit ${linkSite(event.link_url)}`} onPress={() => openOrganiserLink(event.link_url || '')}>
        <Text numberOfLines={1} style={styles.line}><Ionicons name="link-outline" size={13} color="#FFF"/> <Text style={styles.linkText}>Visit {linkSite(event.link_url)}</Text></Text>
      </Pressable>}
      {!!event.description && <Text numberOfLines={tall ? 2 : 4} style={[styles.line, {opacity:0.85}]}>{event.description}</Text>}
      {event.status === 'live' && <Pressable accessibilityRole="button" accessibilityState={{selected:event.i_am_going, busy}} accessibilityLabel={event.i_am_going ? "You're going. Tap to change" : "I'm going"} disabled={busy} onPress={onGoing} style={[styles.going, event.i_am_going && styles.goingOn]}>
        {busy ? <AtlSpinner size="small" color="#FFF"/> : <Ionicons name={event.i_am_going ? 'checkmark-circle' : 'add-circle-outline'} size={18} color="#FFF"/>}
        <Text style={styles.goingText}>{event.i_am_going ? "You're going" : "I'm going"}{event.going ? ` · ${compactCount(event.going)} going` : ''}</Text>
      </Pressable>}
    </View>
    <View style={[styles.rail, {bottom:(tall ? bottomInset + 190 : height - posterHeight + 12)}]}>
      {/* Same buttons as the advert rail: drawn shapes, because Android's high-contrast text setting
          turns font icons black, and a hearted event must stay red. */}
      <Pressable accessibilityRole="button" accessibilityState={{selected:event.loved}} accessibilityLabel={`${event.loved ? 'Remove heart' : 'Heart'}. ${event.loves} hearts`} hitSlop={8} onPress={() => {if (!event.loved) Animated.sequence([Animated.timing(pop, {toValue:1.35, duration:110, useNativeDriver:true}), Animated.spring(pop, {toValue:1, friction:4, useNativeDriver:true})]).start(); onLove();}} style={styles.railButton}>
        <Animated.View style={{transform:[{scale:pop}]}}><RailShape path={HEART_PATH} color={event.loved ? LOVED_RED : '#FFF'}/></Animated.View><Text style={styles.railText}>{compactCount(event.loves)}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Comments. ${event.comments}`} hitSlop={8} onPress={onComments} style={styles.railButton}>
        <Ionicons name="chatbubble-ellipses" size={28} color="#FFF" style={shadow}/><Text style={styles.railText}>{compactCount(event.comments)}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Share this event" hitSlop={8} onPress={onShare} style={styles.railButton}>
        <RailShape path={SHARE_PATH} color="#FFF"/><Text style={styles.railText}>Share</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="More options" hitSlop={8} onPress={onMore} style={styles.railButton}>
        <Ionicons name="ellipsis-horizontal" size={28} color="#FFF" style={shadow}/>
      </Pressable>
    </View>
  </View>;
}

// Events, full screen like TikTok: swipe up for the next event. Filters at the top.
// The organiser's own site: say where it goes before leaving the app.
function openOrganiserLink(url:string) {
  const site = linkSite(url);
  if (!site) return;
  Alert.alert(`Open ${site}?`, 'This site is run by the organiser, not ATL Xpres. Never pay or share passwords there unless you trust it.', [
    {text:'Cancel', style:'cancel'},
    {text:'Open', onPress:() => void Linking.openURL(url).catch(() => Alert.alert('The link did not open', 'Please try again.'))},
  ]);
}
export function EventsViewer({token, visible, initialEventId, onClose}:{token:string|null;visible:boolean;initialEventId?:string;onClose:() => void}) {
  const window = useWindowDimensions(), insets = useSafeAreaInsets();
  // Each page is exactly the viewer's own size, so a swipe always lands on one event.
  const [box, setBox] = useState<{width:number;height:number}|null>(null);
  const width = box?.width || window.width, height = box?.height || window.height;
  const [tab, setTab] = useState<Tab>('all');
  const [items, setItems] = useState<AtlEvent[]>([]), [next, setNext] = useState(''), [loading, setLoading] = useState(false), [error, setError] = useState('');
  const [pinching, setPinching] = useState(false);
  const [active, setActive] = useState(0), [busy, setBusy] = useState(''), [commentsFor, setCommentsFor] = useState<AtlEvent|null>(null);
  // Learn the next posters' shapes early so they appear in place, without a jump.
  useEffect(() => {measureAhead(items.slice(active, active + 4).filter(item => !item.video_url).map(item => item.poster_url));}, [items, active]);
  const request = useRef(0), alive = useRef(true), list = useRef<FlatList<AtlEvent>>(null), place = useRef<{lat:number;lng:number}|null>(null);
  useEffect(() => () => {alive.current = false;}, []);

  const load = useCallback(async (which:Tab, cursor = '') => {
    const mine = ++request.current;
    setLoading(true); setError('');
    try {
      let page:{items:AtlEvent[];next:string};
      if (which === 'going') {
        if (!token) throw Error('Sign in to see the events you are going to.');
        page = {items:await myGoingEvents(token), next:''};
      } else {
        const filter:EventFilter = which === 'weekend' ? {when:'weekend'} : which === 'today' ? {when:'today'} : {};
        if (which === 'near') {
          if (!place.current) {const here = await currentForegroundLocation(); place.current = {lat:here.coords.latitude, lng:here.coords.longitude};}
          filter.lat = place.current.lat; filter.lng = place.current.lng;
        }
        page = await listEvents(token, filter, cursor);
      }
      if (!alive.current || mine !== request.current) return;
      // A shared or notified event opens first, then the rest of what is on.
      let first:AtlEvent|null = null;
      if (!cursor && initialEventId && which === 'all') first = await getEvent(token, initialEventId).catch(() => null);
      if (!alive.current || mine !== request.current) return;
      setItems(previous => {
        const base = cursor ? previous : first ? [first] : [];
        const seen = new Set(base.map(item => item.id));
        return [...base, ...page.items.filter(item => !seen.has(item.id))];
      });
      setNext(page.next);
      if (!cursor) {setActive(0); list.current?.scrollToOffset({offset:0, animated:false});}
    } catch (problem) {
      if (alive.current && mine === request.current) setError(problem instanceof Error ? problem.message : 'Events did not load. Tap to try again.');
    } finally {if (alive.current && mine === request.current) setLoading(false);}
  }, [token, initialEventId]);
  useEffect(() => {if (visible) void load(tab);}, [visible, tab, load]);

  const patch = (id:string, change:(event:AtlEvent) => AtlEvent) => setItems(previous => previous.map(item => item.id === id ? change(item) : item));
  const needSignIn = () => {Alert.alert('Please sign in', 'Sign in to join events, like and comment.'); return false;};

  async function toggleGoing(event:AtlEvent) {
    if (!token) {needSignIn(); return;}
    setBusy(event.id);
    try {
      const fresh = await setGoing(token, event.id, !event.i_am_going);
      if (!alive.current) return;
      patch(event.id, item => ({...item, going:fresh.going, i_am_going:fresh.i_am_going}));
      if (fresh.i_am_going) Alert.alert("You're going", 'We will remind you about 3 hours before it starts. Find it again under "I\'m going".');
    } catch (problem) {Alert.alert('Not saved', problem instanceof Error ? problem.message : 'Please try again.');}
    finally {if (alive.current) setBusy('');}
  }
  async function toggleLove(event:AtlEvent) {
    if (!token) {needSignIn(); return;}
    const on = !event.loved;
    patch(event.id, item => ({...item, loved:on, loves:Math.max(0, item.loves + (on ? 1 : -1))}));
    try {const count = await loveEvent(token, event.id, on); if (alive.current) patch(event.id, item => ({...item, loves:count}));}
    catch (problem) {if (alive.current) patch(event.id, item => ({...item, loved:event.loved, loves:event.loves})); Alert.alert('Not saved', problem instanceof Error ? problem.message : 'Please try again.');}
  }
  const share = (event:AtlEvent) => {void Share.share({message:`${event.title} · ${eventWhen(event)} · ${event.venue}, ${event.city} (${eventPrice(event)}). See it on ATL Xpres: ${eventLink(event.id)}`}).catch(() => Alert.alert('Could not share', 'Please try again.'));};
  function more(event:AtlEvent) {
    if (!token) {needSignIn(); return;}
    if (event.can_edit) {
      Alert.alert(event.title, 'To change the details, open My business, then More, then Events.', [
        ...(event.status === 'live' ? [{text:'Cancel this event', style:'destructive' as const, onPress:() => Alert.alert('Cancel this event?', 'Everyone going will be told it is cancelled.', [{text:'Keep it', style:'cancel'}, {text:'Cancel event', style:'destructive', onPress:() => void removeEvent(token, event.id, true).then(() => {if (alive.current) patch(event.id, item => ({...item, status:'cancelled'}));}).catch(problem => Alert.alert('Not cancelled', problem.message))}])}] : []),
        {text:'Close', style:'cancel'}]);
      return;
    }
    Alert.alert('Report this event', 'Why are you reporting it?', [
      ...['Fake or a scam', 'Dangerous or illegal', 'Offensive poster or video', 'Something else'].map(reason => ({text:reason, onPress:() => void reportEvent(token, event.id, reason).then(() => Alert.alert('Thank you', 'We will look at it. Events reported by several people are hidden at once.')).catch(problem => Alert.alert('Not reported', problem.message))})),
      {text:'Cancel', style:'cancel' as const}]);
  }

  const onViewable = useRef(({viewableItems}:{viewableItems:ViewToken[]}) => {const first = viewableItems.find(item => item.isViewable); if (first?.index !== undefined && first.index !== null) setActive(first.index);}).current;
  const empty = !loading && !error && !items.length;
  return <Modal visible={visible} animationType="slide" onRequestClose={() => {if (commentsFor) setCommentsFor(null); else onClose();}} statusBarTranslucent>
    <StatusBar style="light"/>
    <View style={{flex:1, backgroundColor:'#050A08'}} onLayout={layout => {const {width:w, height:h} = layout.nativeEvent.layout; if (w > 0 && h > 0 && (w !== box?.width || h !== box?.height)) setBox({width:w, height:h});}}>
      <ZoomList><FlatList ref={list} data={items} keyExtractor={item => item.id} scrollEnabled={!pinching} pagingEnabled showsVerticalScrollIndicator={false} decelerationRate="fast"
        getItemLayout={(_, index) => ({length:height, offset:height * index, index})} windowSize={3} initialNumToRender={2} maxToRenderPerBatch={2}
        onViewableItemsChanged={onViewable} viewabilityConfig={{itemVisiblePercentThreshold:60}}
        onEndReached={() => {if (next && !loading) void load(tab, next);}} onEndReachedThreshold={1.5}
        renderItem={({item, index}) => <EventPage event={item} active={visible && !commentsFor && index === active} width={width} height={height} bottomInset={insets.bottom} busy={busy === item.id}
          onGoing={() => void toggleGoing(item)} onLove={() => void toggleLove(item)} onComments={() => setCommentsFor(item)} onShare={() => share(item)} onMore={() => more(item)} onPinch={setPinching}/>}/></ZoomList>
      {(loading && !items.length) && <View style={styles.center}><AtlLetters size={40}/></View>}
      {!!error && !items.length && <Pressable accessibilityRole="button" onPress={() => void load(tab)} style={styles.center}><Ionicons name="refresh" size={28} color="#FFF"/><Text style={styles.message}>{error}</Text></Pressable>}
      {empty && <View style={styles.center}><Ionicons name="calendar-outline" size={40} color="#FFF"/>
        <Text style={styles.message}>{tab === 'going' ? "You haven't joined any events yet. Tap \"I'm going\" on an event." : tab === 'near' ? 'No events near you yet.' : 'No events here yet.'}</Text>
        <Text style={[styles.message, {fontSize:13, opacity:0.75}]}>Run a business? Post your event from My business, then More, then Events.</Text></View>}
      <View style={[styles.top, {paddingTop:insets.top + 6}]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close events" hitSlop={10} onPress={onClose} style={{padding:6}}><Ionicons name="close" size={26} color="#FFF"/></Pressable>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:6, paddingRight:12}}>
          {TABS.filter(item => item.key !== 'going' || token).map(item => <Pressable key={item.key} accessibilityRole="tab" accessibilityState={{selected:tab === item.key}} onPress={() => {setItems([]); setNext(''); setTab(item.key);}} style={[styles.chip, tab === item.key && styles.chipOn]}>
            <Text style={[styles.chipText, tab === item.key && {color:'#050A08'}]}>{item.label}</Text>
          </Pressable>)}
        </ScrollView>
      </View>
      {commentsFor && <AdvertCommentsSheet key={commentsFor.id} token={token} card={{kind:'event', id:commentsFor.id}} total={items.find(item => item.id === commentsFor.id)?.comments ?? commentsFor.comments}
        onTotal={total => patch(commentsFor.id, item => ({...item, comments:total}))} onClose={() => setCommentsFor(null)}/>}
    </View>
  </Modal>;
}

const shadow = {textShadowColor:'rgba(0,0,0,0.75)', textShadowOffset:{width:0, height:1}, textShadowRadius:4};
const styles = StyleSheet.create({
  top:{position:'absolute', top:0, left:0, right:0, flexDirection:'row', alignItems:'center', gap:6, paddingHorizontal:8},
  chip:{paddingHorizontal:12, height:32, borderRadius:16, justifyContent:'center', backgroundColor:'rgba(0,0,0,0.45)', borderWidth:1, borderColor:'rgba(255,255,255,0.35)'},
  chipOn:{backgroundColor:'#FFF', borderColor:'#FFF'},
  chipText:{color:'#FFF', fontWeight:'800', fontSize:13},
  details:{paddingHorizontal:16, paddingRight:84, gap:4},
  overlay:{position:'absolute', left:0, right:0, bottom:0, paddingTop:60, backgroundColor:'rgba(0,0,0,0.28)'},
  host:{color:'#FFF', fontWeight:'800', fontSize:15, flexShrink:1, ...shadow},
  title:{color:'#FFF', fontWeight:'900', fontSize:21, lineHeight:26, ...shadow},
  line:{color:'#FFF', fontSize:14, lineHeight:20, ...shadow},
  linkText:{color:'#FFF', fontWeight:'800', textDecorationLine:'underline'},
  cancelled:{alignSelf:'flex-start', backgroundColor:'#D92D20', color:'#FFF', fontWeight:'800', paddingHorizontal:8, paddingVertical:3, borderRadius:6, overflow:'hidden', marginBottom:4},
  going:{marginTop:8, flexDirection:'row', alignItems:'center', justifyContent:'center', gap:8, height:44, borderRadius:12, backgroundColor:'#FE2C55'},
  goingOn:{backgroundColor:'rgba(255,255,255,0.18)', borderWidth:1, borderColor:'rgba(255,255,255,0.6)'},
  goingText:{color:'#FFF', fontWeight:'900', fontSize:15},
  rail:{position:'absolute', right:8, alignItems:'center', gap:16},
  railButton:{alignItems:'center', minWidth:56, gap:2},
  railText:{color:'#FFF', fontSize:12, fontWeight:'700', ...shadow},
  pausedIcon:{...StyleSheet.absoluteFillObject, alignItems:'center', justifyContent:'center'},
  center:{...StyleSheet.absoluteFillObject, alignItems:'center', justifyContent:'center', gap:12, padding:32},
  message:{color:'#FFF', fontSize:15, textAlign:'center', lineHeight:21},
});
