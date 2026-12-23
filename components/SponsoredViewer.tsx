import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Alert,Animated,AppState,FlatList,Modal,Pressable,Share,StyleSheet,View} from 'react-native';
import {AtlSpinner} from './AtlLoader';
import {hlsBufferOptions,listingVideoSource,prepareVideoCache,videoBufferOptions} from './listingVideoCache';
import {StatusBar} from 'expo-status-bar';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';
import Svg, {Path} from 'react-native-svg';
const STAR_PATH = 'M12 2.5l2.94 5.96 6.58.96-4.76 4.64 1.12 6.55L12 17.51l-5.88 3.1 1.12-6.55-4.76-4.64 6.58-.96L12 2.5z';
import {useVideoPlayer,VideoView} from 'expo-video';
import {Image} from 'expo-image';
import {ThemedText as Text} from './ThemeProvider';
import {FitImage,frameFit,knownSize,measureAhead,rememberSize,tiktokFit,topBox,useVideoSize} from './mediaFit';
import {DiscoveryCard,recordDiscovery,recordDiscoveryWatch,discoverySponsoredPage} from './discoveryClient';
import {advertStatLabels,compactCount,watchedEnough} from './advertStats';
import {ProductSellerChat} from './ProductSellerChat';
import {isFlightService} from './flightCards';
import {flightsOpenNow} from './features';
import {advertShareMessage,priceLabel} from './shareLinks';
import {useBusinessContact} from './useBusinessContact';
import {API_URL} from './config';
import {fetchJSONWithTimeout} from './utils';
import {ProfileTouch} from './ProfileViewer';
import {AtlVideoMark} from './AtlVideoMark';
import {AdSlides,SlideDots,photosBeside} from './AdSlides';
import {HOLD_MS,SpeedBadge,videoRate} from './VideoSpeed';
import {PinchZoom,ZoomList} from './PinchZoom';
import {AdvertCommentsSheet} from './AdvertCommentsSheet';
import {advertCounts,changedSince,reactionVersion,knownCounts,knownMine,myAdvertReactions,noteCounts,noteMine,noteReactionChange,setAdvertReaction,type AdvertReaction,type LiveCounts,type MyReactions} from './advertReactions';

export function sponsoredCards(cards:DiscoveryCard[],selected:DiscoveryCard) {
 const seen=new Set<string>();
 return [selected,...cards.filter(card=>card.kind!==selected.kind||card.id!==selected.id)].filter(card=>{
  // One feed for all paid ads: products and services, video and photo listings.
  const key=card.kind+':'+card.id;
  if(card.placement!=='promoted'||seen.has(key))return false;
  seen.add(key);return true;
 });
}
export function sponsoredVideo(card:DiscoveryCard) {
 // The API's public-media policy is authoritative, including preserved paid media.
 return card.video_urls?.find(url=>typeof url==='string'&&/^https:\/\//i.test(url))||'';
}
// The video's own opening frame. It has the video's shape, so playback starts in place.
// The server's cover picture is used first, wherever the video is kept. Older replies have
// none, so a Stream link still gives its own.
export function cardPoster(card:DiscoveryCard) {
 const video=sponsoredVideo(card);if(!video)return '';
 const given=card.video_posters?.[card.video_urls!.indexOf(video)];
 return typeof given==='string'&&/^https:\/\//i.test(given)?given:videoPoster(video);
}
export function videoPoster(uri:string) {
 const match=/^(https:\/\/[^/]+\.cloudflarestream\.com\/[a-f0-9]{32})\/manifest\/video\.m3u8/i.exec(uri);
 return match?match[1]+'/thumbnails/thumbnail.jpg?time=0s&height=480':'';
}
// The product photo is never placed behind a video that is about to play: it is only for
// adverts without video, videos that failed, and videos waiting for a tap.
function AdBackdrop({card,waitingForTap,failed,box,top,bottom}:{card:DiscoveryCard;waitingForTap:boolean;failed:boolean;box:{width:number;height:number};top:number;bottom:number}) {
 const video=sponsoredVideo(card),poster=cardPoster(card);
 const [posterSize,setPosterSize]=useState<{width:number;height:number}|null>(()=>knownSize(poster));
 if(video&&!failed){
  if(poster){const placed=topBox(posterSize,box,top,bottom);return <View style={[StyleSheet.absoluteFill,{backgroundColor:'#050A08'}]}><Image source={{uri:poster}} style={[placed||StyleSheet.absoluteFill,{opacity:posterSize?1:0}]} contentFit={placed?frameFit(posterSize,box,bottom):tiktokFit(posterSize,box)} onLoad={event=>{if(event.source.width>0&&event.source.height>0){rememberSize(poster,{width:event.source.width,height:event.source.height});setPosterSize({width:event.source.width,height:event.source.height})};}} cachePolicy="memory-disk" transition={0}/></View>;}
  if(!waitingForTap)return null;
 }
 return <FitImage backdrop="top" top={top} bottom={bottom} frame={box} uri={card.image_urls[0]||''} style={[StyleSheet.absoluteFill,{backgroundColor:'#050A08'}]}/>;
}
// Review stars stay in a row under the title, as on every other card.
function AdvertStars({stats}:{stats?:DiscoveryCard['stats']}) {
 const labels=advertStatLabels(stats);
 return <View accessible accessibilityRole="text" accessibilityLabel={labels.rating?`Rated ${labels.rating}`:'New. No reviews yet'} style={{flexDirection:'row',alignItems:'center',gap:2}}>
  {/* Drawn as shapes, not font icons: Android's "high contrast text" setting turns
      every font glyph white, which made these stars lose their yellow. */}
  {[1,2,3,4,5].map(n=>{const full=labels.stars>=n-.25,half=!full&&labels.stars>=n-.75;return <View key={n} style={{width:16,height:16}}>
   <Svg width={16} height={16} viewBox="0 0 24 24" style={{position:'absolute'}}><Path d={STAR_PATH} fill={labels.rating?'rgba(255,200,61,0.38)':'rgba(170,176,173,0.28)'} stroke={labels.rating?'#FFC83D':'#AAB0AD'} strokeWidth={1.2} strokeLinejoin="round"/></Svg>
   {(full||half)&&<View style={{position:'absolute',left:0,top:0,height:16,width:full?16:8,overflow:'hidden'}}><Svg width={16} height={16} viewBox="0 0 24 24"><Path d={STAR_PATH} fill="#FFC83D" stroke="#FFC83D" strokeWidth={1.2} strokeLinejoin="round"/></Svg></View>}
  </View>;})}
  <Text style={{color:labels.rating?'#FFF':'#D6DBD8',fontSize:13,fontWeight:labels.rating?'600':'800',marginLeft:4}}>{labels.rating||'New'}</Text>
 </View>;
}
// TikTok-style rail down the right edge: the provider's picture, then heart, views,
// people who asked, save and share. Plain icons with a thin dark outline, no circles.
// Heart and save are drawn as shapes: Android's "high contrast text" turns font icons
// white, and a hearted advert must stay red.
export const HEART_PATH='M256 448a32 32 0 01-18-5.57c-78.59-53.35-112.62-89.93-131.39-112.8-40-48.75-59.15-98.8-58.61-153C48.63 114.52 98.46 64 159.08 64c44.08 0 74.61 24.83 92.39 45.51a6 6 0 009.06 0C278.31 88.81 308.84 64 352.92 64c60.62 0 110.45 50.52 111.08 112.64.54 54.21-18.63 104.26-58.61 153-18.77 22.87-52.8 59.45-131.39 112.8a32 32 0 01-18 5.56z';
const BOOKMARK_PATH='M400 480a16 16 0 01-10.63-4L256 357.41 122.63 476A16 16 0 0196 464V96a64.07 64.07 0 0164-64h192a64.07 64.07 0 0164 64v368a16 16 0 01-16 16z';
export const SHARE_PATH='M58.79 439.13A16 16 0 0148 424c0-73.1 14.68-131.56 43.65-173.77 35-51 90.21-78.46 164.35-81.87V88a16 16 0 0127.05-11.57l176 168a16 16 0 010 23.14l-176 168A16 16 0 01256 424v-79.77c-45 1.36-79 8.65-106.07 22.64-29.25 15.12-50.46 37.71-73.32 67a16 16 0 01-17.82 5.28z';
export const LOVED_RED='#FE2C55', SAVED_YELLOW='#FACE15';
export function RailShape({path,color}:{path:string;color:string}) {
 return <Svg width={RAIL_ICON} height={RAIL_ICON} viewBox="0 0 512 512"><Path d={path} fill={color} stroke="rgba(0,0,0,0.35)" strokeWidth={14} strokeLinejoin="round"/></Svg>;
}
const RAIL_ICON=30;
type RailProps={stats?:DiscoveryCard['stats'];card?:DiscoveryCard;loved?:boolean;saved?:boolean;loves?:number;saves?:number;views?:number;comments?:number;onLove?:()=>void;onSave?:()=>void;onShare?:()=>void;onComments?:()=>void};
function AdvertRail({stats,card,loved=false,saved=false,loves,saves,views:liveViews,comments:liveComments,onLove,onSave,onShare,onComments}:RailProps) {
 const views=Math.max(0,liveViews??(Number(stats?.views)||0)), comments=Math.max(0,liveComments??(Number(stats?.comments)||0));
 const labels=advertStatLabels({...stats,views});
 // Your own heart or save is always part of the number, even before fresh counts arrive.
 const loveCount=Math.max(loved?1:0,loves??(Number(stats?.loves)||0)), saveCount=Math.max(saved?1:0,saves??(Number(stats?.saves)||0));
 // A heart pops like TikTok's when it turns red.
 const pop=useRef(new Animated.Value(1)).current;
 const love=()=>{if(!loved)Animated.sequence([Animated.timing(pop,{toValue:1.35,duration:110,useNativeDriver:true}),Animated.spring(pop,{toValue:1,friction:4,useNativeDriver:true})]).start();onLove?.();};
 const identity=card?.provider_identity, providerID=identity?.id||card?.provider_id||'', name=identity?.name||card?.provider_name||'Provider', avatar=identity?.avatar_url||'';
 return <View pointerEvents="box-none" style={styles.rail}>
  {/* The provider's picture at the top of the side rail, as on TikTok: tap for their page, hold to see the picture big. */}
  {!!providerID&&<ProfileTouch target={{kind:'provider',id:providerID,name,avatar_url:avatar,identity}} image={avatar||undefined}><View style={styles.railAvatar}>{avatar?<Image source={{uri:avatar}} style={{width:'100%',height:'100%'}} contentFit="cover" accessible={false}/>:<Text style={{color:'#FFF',fontSize:18,fontWeight:'800'}}>{name.trim().charAt(0).toUpperCase()||'P'}</Text>}</View></ProfileTouch>}
  <Pressable accessibilityRole="button" accessibilityState={{selected:loved}} accessibilityLabel={loved?`You love this. ${loveCount} ${loveCount===1?'heart':'hearts'}. Tap to take it back`:`Love this. ${loveCount} ${loveCount===1?'heart':'hearts'}`} hitSlop={8} onPress={love} style={styles.railItem}>
   <Animated.View style={{transform:[{scale:pop}]}}><RailShape path={HEART_PATH} color={loved?LOVED_RED:'#FFF'}/></Animated.View>
   <Text style={styles.railValue}>{compactCount(loveCount)}</Text>
  </Pressable>
  <View pointerEvents="none" accessible accessibilityRole="text" accessibilityLabel={labels.views||'No views yet'} style={styles.railItem}>
   <Ionicons name="eye" size={RAIL_ICON-2} color="#FFF" style={styles.railGlyph}/><Text style={styles.railValue}>{compactCount(views)}</Text>
  </View>
  {/* Comments, like TikTok: the bubble opens them (it used to show how many people messaged). */}
  <Pressable accessibilityRole="button" accessibilityLabel={comments?`${comments} ${comments===1?'comment':'comments'}. Open comments`:'Comments. Be the first to comment'} hitSlop={8} onPress={onComments} style={styles.railItem}>
   <Ionicons name="chatbubble-ellipses" size={RAIL_ICON-2} color="#FFF" style={styles.railGlyph}/><Text style={styles.railValue}>{comments?compactCount(comments):'Comment'}</Text>
  </Pressable>
  <Pressable accessibilityRole="button" accessibilityState={{selected:saved}} accessibilityLabel={saved?'Saved. Tap to remove from your saved adverts':'Save this advert'} hitSlop={8} onPress={onSave} style={styles.railItem}>
   <RailShape path={BOOKMARK_PATH} color={saved?SAVED_YELLOW:'#FFF'}/><Text style={styles.railValue}>{compactCount(saveCount)}</Text>
  </Pressable>
  <Pressable accessibilityRole="button" accessibilityLabel="Share this advert" hitSlop={8} onPress={onShare} style={styles.railItem}>
   <RailShape path={SHARE_PATH} color="#FFF"/><Text style={styles.railValue}>Share</Text>
  </Pressable>
 </View>;
}
// The shared link opens this advert in the app (or its web page without the app).
// The comments panel covers the lower 70%. The advert page is scaled to fit the strip
// above it (below the status bar) and moved up so its top meets the status bar.
export const COMMENTS_SHEET_SHARE=0.7;
export function commentShrink(height:number,top:number) {
 const room=Math.max(1,height*(1-COMMENTS_SHEET_SHARE)-top),scale=Math.min(1,room/Math.max(1,height));
 return {scale,translateY:top-(1-scale)*height/2};
}
export function advertShareText(card:DiscoveryCard) {
 return advertShareMessage(card.kind,card.id,card.title,priceLabel(card.price,card.currency,card.price_mode));
}
function AdVideo({uri,muted,onError,onWatched,onStarted,onDuration,cached=false,playing=true,preload=false,box,top=0,bottom=0,rate=1}:{rate?:number;top?:number;bottom?:number;box:{width:number;height:number};uri:string;muted:boolean;onError:()=>void;onWatched?:(ms:number)=>void;onStarted?:()=>void;onDuration?:(ms:number)=>void;cached?:boolean;playing?:boolean;preload?:boolean}) {
 const hls=/\.m3u8(\?|$)/i.test(uri);
 const player=useVideoPlayer(listingVideoSource(uri,cached),player=>{player.loop=true;player.muted=muted;player.staysActiveInBackground=false;player.bufferOptions=videoBufferOptions;});
 const [loading,setLoading]=useState(true),errorHandler=useRef(onError);errorHandler.current=onError;
 const durationHandler=useRef(onDuration);durationHandler.current=onDuration;
 const [started,setStarted]=useState(false);
 const measuredVideo=useVideoSize(player),videoSize=measuredVideo||knownSize(uri);
 useEffect(()=>{rememberSize(uri,measuredVideo);},[uri,measuredVideo]);
 // Waiting ads hold only the opening seconds; the one being watched buffers further ahead.
 useEffect(()=>{player.bufferOptions=hls&&!preload?hlsBufferOptions:videoBufferOptions;},[player,hls,preload]);
 const startedHandler=useRef(onStarted);startedHandler.current=onStarted;
 useEffect(()=>{if(started&&!preload)startedHandler.current?.();},[started,preload]);
 useEffect(()=>{player.muted=muted;},[player,muted]);
 useEffect(()=>{
  setLoading(player.status==='loading'||player.status==='idle');
  if(player.status==='error')errorHandler.current();
  const subscription=player.addListener('statusChange',event=>{
   setLoading(event.status==='loading'||event.status==='idle');
   if(event.status==='error')errorHandler.current();
   if(event.status==='readyToPlay'&&player.duration>0)durationHandler.current?.(player.duration*1000);
  });
  return()=>subscription.remove();
 },[player]);
 // useVideoPlayer releases/stops the native object on unmount, before later effect cleanups.
 // Do not call pause from cleanup on an already released native shared object.
 useEffect(()=>{if(playing)player.play();else player.pause();},[player,playing]);
 useEffect(()=>{player.playbackRate=rate;},[player,rate]);
 // Measure real playback time (paid per minute watched) and report it in slices.
 const watched=useRef(onWatched);watched.current=onWatched;
 useEffect(()=>{
  let since:number|null=player.playing?Date.now():null;
  const flush=()=>{if(since!==null){watched.current?.(Date.now()-since);since=null;}};
  const subscription=player.addListener('playingChange',event=>{if(event.isPlaying){setStarted(true);if(since===null)since=Date.now();}else flush();});
  const tick=setInterval(()=>{if(since!==null){const now=Date.now();watched.current?.(now-since);since=now;}},15000);
  return()=>{subscription.remove();clearInterval(tick);flush();};
 },[player]);
 // The opening frame behind shows only until the first video frame. After that the
 // backdrop stays solid, so a later pause to load never brings it back.
 // textureView keeps the video inside its own page while pages slide past each other.
 // A waiting ad only downloads; without a VideoView it uses no video decoder or surface.
 if(preload)return null;
 return <View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:started?'#050A08':'transparent'}]}><VideoView player={player} style={topBox(videoSize,box,top,bottom)||StyleSheet.absoluteFill} contentFit={topBox(videoSize,box,top,bottom)?frameFit(videoSize,box,bottom):tiktokFit(videoSize,box)} nativeControls={false} surfaceType="textureView" onFirstFrameRender={()=>setStarted(true)} allowsPictureInPicture={false}/>{(loading||!started)&&playing&&<View pointerEvents="none" style={[StyleSheet.absoluteFill,{alignItems:'center',justifyContent:'center'}]}><View style={{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:14,paddingVertical:8,borderRadius:20,backgroundColor:'#000000A0'}}><AtlSpinner size="small" color="#75FFCB"/><Text style={{color:'#FFF',fontSize:13}}>Loading video…</Text></View></View>}</View>;
}
// The details card's height, kept between viewers so pictures are placed right from the first frame.
let rememberedCaption=0;
export function SponsoredViewer({cards,selected,token,active,onClose,onOpenSaved,onDetails,market,entry=false}:{market:{country:string;state?:string;city?:string;search?:string};cards:DiscoveryCard[];selected:DiscoveryCard;token:string|null;active:boolean;onClose:()=>void;onOpenSaved?:()=>void;onDetails:(card:DiscoveryCard)=>void;entry?:boolean}) {
 // Snapshot the eligible row so catalogue refreshes cannot move the ad under a finger.
 const [feed,setFeed]=useState(()=>sponsoredCards(cards,selected));
 const [cacheReady,setCacheReady]=useState<boolean|null>(null);
 useEffect(()=>{let mounted=true;void prepareVideoCache().then(value=>{if(mounted)setCacheReady(value);});return()=>{mounted=false;};},[]);
 const [hasMore,setHasMore]=useState(true),[pageError,setPageError]=useState(''),[pageLoading,setPageLoading]=useState(false);
 const cursor=useRef(''),paging=useRef(false);
 const [index,setIndex]=useState(0),[size,setSize]=useState({width:0,height:0}),[settled,setSettled]=useState(true);
 // Learn the shape of the next adverts' photos before they are reached, so they appear in place.
 useEffect(()=>{measureAhead(feed.slice(index,index+4).flatMap(card=>[card.image_urls[0],cardPoster(card),...photosBeside(card,!!sponsoredVideo(card)).slice(0,2)]));},[feed,index]);
 const [foreground,setForeground]=useState(AppState.currentState==='active'),[sound,setSound]=useState({id:selected.id,muted:false}),[paused,setPaused]=useState(false),[fast,setFast]=useState(false);
 const [failed,setFailed]=useState(new Set<string>()),[chat,setChat]=useState<DiscoveryCard|null>(null),[opening,setOpening]=useState(false),[commentsFor,setCommentsFor]=useState<DiscoveryCard|null>(null);
 // Providers past their monthly watch allowance are tap-to-play; tapping is the viewer's choice.
 const [tapped,setTapped]=useState(new Set<string>());
 const watchTotals=useRef(new Map<string,number>());
 // A real view: 30% of the video or 10 seconds (2 seconds for a photo), once per advert.
 const durations=useRef(new Map<string,number>()),viewed=useRef(new Set<string>());
 const countView=(item:DiscoveryCard)=>{const key=item.kind+':'+item.id;if(viewed.current.has(key))return;viewed.current.add(key);recordDiscovery(item,'view');};
 const addWatch=(item:DiscoveryCard,ms:number)=>{if(!(ms>0))return;const key=item.kind+':'+item.id;const total=(watchTotals.current.get(key)||0)+ms;watchTotals.current.set(key,total);recordDiscoveryWatch(item,total);if(watchedEnough(total,durations.current.get(key)))countView(item);};
 const autoplay=(item:DiscoveryCard)=>item.video_autoplay!==false||tapped.has(item.kind+':'+item.id);
 // Get the next ad's opening seconds ready once the current video is playing.
 const [startedID,setStartedID]=useState(''),[preloadFailed,setPreloadFailed]=useState(new Set<string>());
 // Open a video that failed once more before showing its photo instead.
 const [retried,setRetried]=useState(new Set<string>());
 // Which side of each advert is open: 0 is the video (or first photo), then its other photos.
 const [sides,setSides]=useState<Record<string,number>>({});
 const alive=useRef(true),busy=useRef(false),scrollTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const inset=useSafeAreaInsets(),card=feed[index]||selected;
 // Hearts and saves: what this person did (asked once per advert) and live counts.
 // Start from the numbers this app already knows; the list passed in may be older.
 const [mine,setMine]=useState<Record<string,MyReactions>>(()=>Object.fromEntries(feed.map(item=>[item.kind+':'+item.id,knownMine(token,item.kind+':'+item.id)]).filter(entry=>entry[1])));
 const [counts,setCounts]=useState<Record<string,LiveCounts>>(()=>Object.fromEntries(feed.map(item=>[item.kind+':'+item.id,knownCounts(item.kind+':'+item.id)]).filter(entry=>entry[1])));
 const countsAt=useRef(new Map<string,number>());
 const askedMine=useRef(new Set<string>()),reacting=useRef(new Set<string>());
 const [expanded,setExpanded]=useState('');
 // With comments open the advert shrinks into the space above them, like TikTok: the whole
 // page is scaled down (so a tall video shows whole, centred) and moved to the top.
 const shrink=useRef(new Animated.Value(0)).current;
 useEffect(()=>{Animated.timing(shrink,{toValue:commentsFor?1:0,duration:220,useNativeDriver:true}).start();},[commentsFor,shrink]);
 const muted=sound.id===card.id?sound.muted:false;
 const access=useBusinessContact(token,card.provider_id);
 const onScreen=active&&foreground&&!chat&&!opening,visible=onScreen&&settled;
 const playing=visible&&!paused;
 const adKey=(item:DiscoveryCard)=>item.kind+':'+item.id;
 const currentReady=startedID===adKey(card)||!sponsoredVideo(card)||failed.has(card.id);
 const canPreload=(item:DiscoveryCard,row:number)=>row===index+1&&onScreen&&currentReady&&!preloadFailed.has(adKey(item));
 useEffect(()=>{alive.current=true;const subscription=AppState.addEventListener('change',state=>{setForeground(state==='active');if(state!=='active')setSound({id:'',muted:false});});return()=>{alive.current=false;subscription.remove();if(scrollTimer.current)clearTimeout(scrollTimer.current);};},[]);
 useEffect(()=>{setPaused(false);setFast(false);},[card.id]);
 useEffect(()=>{
  if(!playing)return;
  const timer=setTimeout(()=>recordDiscovery(card,'impression',1000),1000);
  // A photo advert (or a video showing its photo) is viewed after 2 seconds on screen.
  const still=!sponsoredVideo(card)||failed.has(card.id)||!autoplay(card);
  const photo=still?setTimeout(()=>countView(card),2000):undefined;
  return()=>{clearTimeout(timer);if(photo)clearTimeout(photo);};
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[playing,card,failed,tapped]);
 const more=useCallback(async()=>{
  if(paging.current||!hasMore||!active||!foreground||chat||pageError)return;
  paging.current=true;setPageLoading(true);
  try {
   const result=await discoverySponsoredPage({owner:token,country:market.country,state:market.state,city:market.city,search:market.search},cursor.current);
   if(!alive.current)return;
   setFeed(previous=>{const seen=new Set(previous.map(item=>item.kind+':'+item.id));return [...previous,...result.cards.filter(item=>{const key=item.kind+':'+item.id;if(item.placement!=='promoted'||seen.has(key))return false;seen.add(key);return true;})];});
   setHasMore(!!result.next&&result.next!==cursor.current);cursor.current=result.next;
  }catch{if(alive.current)setPageError('Could not load more. Tap to try again.');}
  finally{paging.current=false;if(alive.current)setPageLoading(false);}
 },[active,foreground,hasMore,chat,pageError,token,market.country,market.state,market.city,market.search]);
 useEffect(()=>{if(!pageError&&hasMore&&index>=feed.length-2)void more();},[more,pageError,hasMore,index,feed.length,foreground]);
 useEffect(()=>{
  if(!token)return;
  const keys=feed.map(adKey).filter(key=>!askedMine.current.has(key)).slice(0,50);
  if(!keys.length)return;
  keys.forEach(key=>askedMine.current.add(key));
  const started=reactionVersion();
  void myAdvertReactions(token,keys).then(result=>{
   const fresh=keys.filter(key=>!changedSince(key,started));
   fresh.forEach(key=>noteMine(token,key,{love:result.loved.has(key),save:result.saved.has(key)}));
   if(alive.current)setMine(previous=>{const next={...previous};for(const key of fresh)next[key]={love:result.loved.has(key),save:result.saved.has(key)};return next;});
  }).catch(()=>{keys.forEach(key=>askedMine.current.delete(key));});
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[token,feed,foreground]);
 // Fresh hearts, saves and views for the adverts around the one on screen, when the
 // viewer opens, as more load, and whenever the person comes back to the app.
 useEffect(()=>{
  if(!foreground)return;
  // One request covers the next 30 adverts. Swiping asks again only when the next few
  // are not covered or their numbers are over 30 seconds old, so a person swiping sends
  // about one small request per 25 adverts, not one per swipe.
  const now=Date.now(),stale=(key:string)=>now-(countsAt.current.get(key)||0)>30000;
  if(!feed.slice(index,index+3).map(adKey).some(stale))return;
  const keys=feed.slice(Math.max(0,index-5),index+25).map(adKey).filter(stale);
  if(!keys.length)return;
  keys.forEach(key=>countsAt.current.set(key,now));
  void advertCounts(keys).then(result=>{if(alive.current)setCounts(previous=>({...previous,...result}));}).catch(()=>{keys.forEach(key=>countsAt.current.delete(key));});
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[feed,index,foreground]);
 useEffect(()=>{if(!foreground){askedMine.current.clear();countsAt.current.clear();}},[foreground]);
 const [pinching,setPinching]=useState(false),[captions,setCaptions]=useState<Record<string,number>>({}),[savedBar,setSavedBar]=useState(false),savedTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const flashSaved=()=>{if(savedTimer.current)clearTimeout(savedTimer.current);setSavedBar(true);savedTimer.current=setTimeout(()=>{if(alive.current)setSavedBar(false);},4000);};
 useEffect(()=>()=>{if(savedTimer.current)clearTimeout(savedTimer.current);},[]);
 async function react(item:DiscoveryCard,reaction:AdvertReaction) {
  if(!token){Alert.alert('Please sign in',reaction==='love'?'Sign in to love adverts.':'Sign in to save adverts.');return;}
  const key=adKey(item),busyKey=key+':'+reaction;
  if(reacting.current.has(busyKey))return;
  reacting.current.add(busyKey);
  const was=!!mine[key]?.[reaction],base=Math.max(was?1:0,counts[key]?.[reaction]??(Number(reaction==='love'?item.stats?.loves:item.stats?.saves)||0));
  const show=(on:boolean,total:number)=>{noteMine(token,key,{[reaction]:on});noteCounts(key,{[reaction]:total});if(alive.current){setMine(previous=>({...previous,[key]:{...previous[key],[reaction]:on}}));setCounts(previous=>({...previous,[key]:{...previous[key],[reaction]:total}}));}};
  // Change at once, like TikTok; put it back if the server says no.
  noteReactionChange(key);
  show(!was,Math.max(0,base+(was?-1:1)));
  // "Saved · View all": a saved advert is easy to find again.
  if(reaction==='save'&&!was&&onOpenSaved)flashSaved();
  try{const total=await setAdvertReaction(token,item.kind,item.id,reaction,!was);noteReactionChange(key);show(!was,total);}
  catch(error){noteReactionChange(key);show(was,base);if(!alive.current)return;if(reaction==='save'){if(savedTimer.current)clearTimeout(savedTimer.current);setSavedBar(false);}Alert.alert(reaction==='love'?'Your heart did not save':'The advert was not saved',error instanceof Error?error.message:'Please try again.');}
  finally{reacting.current.delete(busyKey);}
 }
 const share=(item:DiscoveryCard)=>{void Share.share({message:advertShareText(item)}).catch(()=>Alert.alert('Could not share','Please try again.'));};
 const close=()=>{if(commentsFor)setCommentsFor(null);else if(chat)setChat(null);else onClose();};
 const setCommentTotal=useCallback((key:string,total:number)=>{noteCounts(key,{comment:total});if(alive.current)setCounts(previous=>({...previous,[key]:{...previous[key],comment:total}}));},[]);
 async function message() {
  if(busy.current||!settled||access.checking||access.own)return;
  if(access.error){access.retry();return;}
  if(!token){Alert.alert('Please sign in','Sign in to send a message.');return;}
  busy.current=true;setOpening(true);
  try {
   const path=card.kind==='product'?`/products/${encodeURIComponent(card.id)}`:`/marketplace/listings/${encodeURIComponent(card.id)}`;
   const destination=card.kind==='product'?'?'+new URLSearchParams({country_code:market.country,state:market.state||'',city:market.city||''}):'';
   const {response,body}=await fetchJSONWithTimeout(API_URL+'/api/v1'+path+destination,{cache:'no-store'},10000);
   const listing=body.product||body;
   if(!response.ok||listing.id!==card.id||listing.provider_id!==card.provider_id||listing.contact_available===false)throw Error('You can no longer message about this item.');
   if(!alive.current)return;
   recordDiscovery(card,'contact_tap');setChat({...card,title:listing.title||card.title});
  }catch(error){if(alive.current)Alert.alert('The chat did not open',error instanceof Error?error.message:'Please try again.');}
  finally{busy.current=false;if(alive.current)setOpening(false);}
 }
 // Each advert keeps its own info-card height (owner's video, 23 Dec: photos jumped into place).
 // One shared height was overwritten by whichever neighbouring advert measured last, so every
 // photo in the feed resized as you swiped. A new advert starts from the last height seen.
 const mediaBottomFor=(card:DiscoveryCard)=>{const h=captions[adKey(card)]||rememberedCaption;return h?inset.bottom+8+h+14:0;};
 return <Modal visible animationType={entry?'none':'slide'} presentationStyle="fullScreen" onRequestClose={close}>
  <View style={{flex:1,backgroundColor:'#050A08'}} onLayout={event=>setSize(event.nativeEvent.layout)}>
   <StatusBar style="light"/>
   {size.height>0&&<Animated.View style={{flex:1,transform:(()=>{const s=commentShrink(size.height,inset.top);return [{translateY:shrink.interpolate({inputRange:[0,1],outputRange:[0,s.translateY]})},{scale:shrink.interpolate({inputRange:[0,1],outputRange:[1,s.scale]})}];})()}}><ZoomList><FlatList key={`${size.width}:${size.height}`} data={feed} scrollEnabled={!opening&&!chat&&!commentsFor&&!pinching} keyExtractor={item=>item.kind+':'+item.id} pagingEnabled showsVerticalScrollIndicator={false} initialScrollIndex={index} getItemLayout={(_data,i)=>({length:size.height,offset:size.height*i,index:i})} onEndReached={()=>void more()} onEndReachedThreshold={0.5} windowSize={3} initialNumToRender={1} maxToRenderPerBatch={2} extraData={[sides,playing,index,muted,failed,startedID,preloadFailed,retried,!!commentsFor,captions]} onScroll={event=>{
    const y=event.nativeEvent.contentOffset.y;setSettled(false);setSound(previous=>previous.id?{id:'',muted:false}:previous);
    if(scrollTimer.current)clearTimeout(scrollTimer.current);
    scrollTimer.current=setTimeout(()=>{setIndex(Math.max(0,Math.min(feed.length-1,Math.round(y/size.height))));setSettled(true);},120);
   }} scrollEventThrottle={32} renderItem={({item,index:row})=><View style={{width:size.width,height:size.height}}>
    {/* Two fingers zoom into the photo or video, as on TikTok; it springs back on release. */}
    <PinchZoom style={{width:size.width,height:size.height}} onActive={setPinching}>
    <AdSlides photos={photosBeside(item,!!sponsoredVideo(item)&&!failed.has(item.id))} width={size.width} height={size.height} top={inset.top+56} bottom={mediaBottomFor(item)} current={row===index} enabled={!opening&&!chat&&!commentsFor&&!pinching} onSide={side=>setSides(previous=>(previous[adKey(item)]||0)===side?previous:{...previous,[adKey(item)]:side})}>
    <AdBackdrop card={item} box={size} top={inset.top+56} bottom={mediaBottomFor(item)} failed={failed.has(item.id)} waitingForTap={!autoplay(item)}/>
    {/* A swipe pauses the video instead of closing it: a half swipe resumes at once, and the
        prepared next video is the same one that plays when the swipe lands. */}
    {((row===index&&onScreen)||canPreload(item,row))&&cacheReady!==null&&!!sponsoredVideo(item)&&!failed.has(item.id)&&autoplay(item)&&<AdVideo key={item.id+(retried.has(adKey(item))?':retry':'')} box={size} top={inset.top+56} bottom={mediaBottomFor(item)} uri={sponsoredVideo(item)} cached={cacheReady===true} preload={row!==index} playing={row===index&&playing&&!sides[adKey(item)]} muted={row!==index||muted} rate={videoRate(row===index&&fast)} onStarted={()=>setStartedID(adKey(item))} onWatched={ms=>addWatch(item,ms)} onDuration={ms=>{durations.current.set(item.kind+':'+item.id,ms);const total=watchTotals.current.get(item.kind+':'+item.id)||0;if(watchedEnough(total,ms))countView(item);}} onError={()=>row===index?(retried.has(adKey(item))?setFailed(previous=>new Set(previous).add(item.id)):setRetried(previous=>new Set(previous).add(adKey(item)))):setPreloadFailed(previous=>new Set(previous).add(adKey(item)))}/>}
    {/* Tap the video to pause or play; hold it to watch at 2x until you let go. */}
    {row===index&&!!sponsoredVideo(item)&&!failed.has(item.id)&&autoplay(item)&&!sides[adKey(item)]&&<Pressable accessibilityRole="button" accessibilityLabel={paused?'Play video':'Pause video'} accessibilityHint="Hold to play at double speed" delayLongPress={HOLD_MS} onPress={()=>setPaused(value=>!value)} onLongPress={()=>{setPaused(false);setFast(true);}} onPressOut={()=>setFast(false)} style={StyleSheet.absoluteFill}/>}
    {row===index&&fast&&<SpeedBadge top={inset.top+64}/>}
    {!commentsFor&&!!sponsoredVideo(item)&&!failed.has(item.id)&&<AtlVideoMark style={{top:inset.top+62,left:16}}/>}
    {row===index&&!!sponsoredVideo(item)&&!failed.has(item.id)&&!autoplay(item)&&<Pressable accessibilityRole="button" accessibilityLabel="Play video" onPress={()=>{setPaused(false);setTapped(previous=>new Set(previous).add(item.kind+':'+item.id));}} style={[StyleSheet.absoluteFill,{alignItems:'center',justifyContent:'center'}]}><View style={{backgroundColor:'rgba(5,10,8,.65)',borderRadius:40,padding:18}}><Ionicons name="play" size={40} color="#FFF"/></View><Text style={{color:'#FFF',marginTop:8}}>Tap to play video</Text></Pressable>}
    </AdSlides>
    </PinchZoom>
    {/* The rail sits inside the same box as the caption (not hanging outside it), so
        Android delivers taps on the heart even when a video is playing underneath. */}
    {!commentsFor&&<View pointerEvents="box-none" style={[styles.captionArea,{bottom:inset.bottom+8}]}>
    <View pointerEvents="box-none" style={styles.railSlot}>
     <AdvertRail stats={item.stats} card={item} loved={!!mine[adKey(item)]?.love} saved={!!mine[adKey(item)]?.save} loves={counts[adKey(item)]?.love} saves={counts[adKey(item)]?.save} views={counts[adKey(item)]?.view} comments={counts[adKey(item)]?.comment} onLove={()=>void react(item,'love')} onSave={()=>void react(item,'save')} onShare={()=>share(item)} onComments={()=>{if(row===index&&settled)setCommentsFor(item);}}/>
    </View>
    <SlideDots count={1+photosBeside(item,!!sponsoredVideo(item)&&!failed.has(item.id)).length} at={sides[adKey(item)]||0}/>
    <View style={styles.caption} onLayout={event=>{const h=Math.round(event.nativeEvent.layout.height),key=adKey(item);rememberedCaption=h;setCaptions(previous=>Math.abs((previous[key]||0)-h)>4?{...previous,[key]:h}:previous);}}>
     {(()=>{const name=item.provider_identity?.name||item.provider_name||'Provider',open=expanded===adKey(item),long=name.length>26||item.title.length>34;
     return <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} accessibilityHint={long?(open?'Shows less':'Shows the full name and title'):undefined} disabled={!long} onPress={()=>setExpanded(open?'':adKey(item))} style={{flex:1,gap:4}}>
      <Text style={styles.badge}>Sponsored · {item.kind==='product'?'Product':'Service'}</Text>
      <Text numberOfLines={open?undefined:1} style={[styles.copy,{fontWeight:'700'}]}>{name}</Text>
      <Text numberOfLines={open?4:1} style={styles.title}>{item.title}</Text>
      {long&&<Text style={styles.more}>{open?'Show less':'More'}</Text>}
      <AdvertStars stats={item.stats}/>
      <Text numberOfLines={1} style={styles.copy}>{item.city}{item.city?' · ':''}{item.price===null||item.price_mode==='quote'?'Ask for the price':`${item.price_mode==='from'?'From ':''}${item.currency} ${Number(item.price).toLocaleString('en-NG')}`}</Text>
      {failed.has(item.id)&&<Text style={styles.copy}>The video did not load. Here is the photo.</Text>}
      <Text style={[styles.copy,{fontSize:11,opacity:.85}]}>{row<feed.length-1?'Swipe up for more':pageLoading?'Loading more...':hasMore?'More adverts':"You've seen all the adverts for now"}</Text>
      {!!pageError&&<Pressable accessibilityRole="button" onPress={()=>{setPageError('');}}><Text style={styles.copy}>{pageError}</Text></Pressable>}
     </Pressable>;})()}
     <View style={{gap:6,width:84}}>
      <Pressable accessibilityRole="button" disabled={opening||!settled||row!==index||access.checking||access.own} onPress={()=>void message()} style={styles.button}><Ionicons name="chatbubble-outline" size={17} color="#FFF"/><Text style={styles.action}>{access.own?'This is yours':opening?'Opening…':access.error?'Try again':'Message provider'}</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={()=>{onClose();onDetails(item);}} style={styles.button}><Ionicons name="information-circle-outline" size={17} color="#FFF"/><Text style={styles.action}>See details</Text></Pressable>
     </View>
    </View></View>}
   </View>}/></ZoomList></Animated.View>}
   {!commentsFor&&<View style={[styles.header,{top:inset.top+8}]}>
    <Pressable accessibilityRole="button" accessibilityLabel={entry?'Go to Home':'Back'} onPress={close} style={styles.icon}><Ionicons name={entry?'home-outline':'chevron-back'} size={entry?22:28} color="#FFF"/>{entry&&<Text style={{color:'#FFF',fontSize:10}}>Home</Text>}</Pressable>
    <Text style={[styles.title,{flex:1,fontSize:18}]}>Sponsored</Text>
    {!!sponsoredVideo(card)&&!sides[adKey(card)]&&<><Pressable accessibilityRole="button" accessibilityLabel={paused?'Play video':'Pause video'} onPress={()=>setPaused(value=>!value)} style={styles.icon}><Ionicons name={paused?'play':'pause'} size={22} color="#FFF"/></Pressable><Pressable accessibilityRole="button" accessibilityLabel={muted?'Turn sound on':'Turn sound off'} onPress={()=>setSound({id:card.id,muted:!muted})} style={styles.icon}><Ionicons name={muted?'volume-mute':'volume-high'} size={22} color="#FFF"/></Pressable></>}
   </View>}
   {savedBar&&!commentsFor&&!chat&&<Pressable accessibilityRole="button" accessibilityLabel="Saved. View all saved adverts" onPress={()=>{setSavedBar(false);onClose();onOpenSaved?.();}} style={[styles.savedBar,{bottom:inset.bottom+24}]}>
    <Ionicons name="bookmark" size={18} color="#FFD84D"/><Text style={styles.savedText}>Saved</Text><Text style={styles.savedDot}>·</Text><Text style={styles.savedLink}>View all</Text>
   </Pressable>}
   {commentsFor&&!chat&&<AdvertCommentsSheet key={adKey(commentsFor)} token={token} card={commentsFor} total={counts[adKey(commentsFor)]?.comment??(Number(commentsFor.stats?.comments)||0)} onTotal={total=>setCommentTotal(adKey(commentsFor),total)} onClose={()=>setCommentsFor(null)}/>}
   {chat&&token&&<View style={[StyleSheet.absoluteFill,{paddingTop:inset.top,backgroundColor:'#061C16'}]}><ProductSellerChat key={`${token}:${chat.kind}:${chat.id}`} product={{id:chat.id,title:chat.title,provider_name:chat.provider_name,provider_identity:chat.provider_identity}} service={chat.kind==='service'} flightService={flightsOpenNow()&&isFlightService((chat.categories||[]).join(' '),chat.title)} token={token} onClose={()=>setChat(null)}/></View>}
  </View>
 </Modal>;
}
const shadow={textShadowColor:'#000000B0',textShadowRadius:4,textShadowOffset:{width:0,height:1}};
const styles=StyleSheet.create({
 savedBar:{position:'absolute',alignSelf:'center',flexDirection:'row',alignItems:'center',gap:8,minHeight:44,paddingHorizontal:18,borderRadius:22,backgroundColor:'rgba(0,0,0,.82)'},
 savedText:{color:'#FFF',fontSize:15,fontWeight:'700'},savedDot:{color:'#FFF',fontSize:15},savedLink:{color:'#FFD84D',fontSize:15,fontWeight:'800'},
 header:{position:'absolute',left:12,right:12,flexDirection:'row',alignItems:'center',gap:8},
 icon:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:24,backgroundColor:'#000000A0'},
 // See-through glass: a light dark tint and a thin edge, so the video stays visible behind it.
 captionArea:{position:'absolute',left:8,right:8},
 railSlot:{alignItems:'flex-end'},
 caption:{flexDirection:'row',alignItems:'flex-end',gap:10,paddingVertical:10,paddingHorizontal:12,borderRadius:16,backgroundColor:'rgba(0,0,0,0.18)',borderWidth:StyleSheet.hairlineWidth,borderColor:'rgba(255,255,255,0.22)'},
 badge:{alignSelf:'flex-start',backgroundColor:'rgba(255,255,255,0.22)',color:'#FFF',paddingHorizontal:8,paddingVertical:2,borderRadius:6,fontSize:10,fontWeight:'700',overflow:'hidden'},
 title:{color:'#FFF',fontSize:16,fontWeight:'700',...shadow},copy:{color:'#FFF',fontSize:12.5,...shadow},
 more:{color:'#FFF',fontSize:11,fontWeight:'700',opacity:.9,textDecorationLine:'underline',...shadow},
 rail:{width:56,alignItems:'center',gap:14,marginBottom:18},
 railItem:{alignItems:'center',gap:2,minWidth:44},
 railGlyph:{...shadow},
 railAvatar:{width:44,height:44,borderRadius:22,borderWidth:1.5,borderColor:'#FFF',overflow:'hidden',alignItems:'center',justifyContent:'center',backgroundColor:'#1E5A47',marginBottom:2},
 railValue:{color:'#FFF',fontSize:12,fontWeight:'700',...shadow},
 button:{minHeight:46,paddingVertical:6,paddingHorizontal:4,borderRadius:12,borderWidth:StyleSheet.hairlineWidth,borderColor:'rgba(255,255,255,0.45)',backgroundColor:'rgba(0,0,0,0.28)',alignItems:'center',gap:2},action:{color:'#FFF',fontSize:11,fontWeight:'600',textAlign:'center',...shadow},
});
