import React,{useCallback,useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,AppState,FlatList,Modal,Pressable,StyleSheet,View} from 'react-native';
import {hlsBufferOptions,listingVideoSource,prepareVideoCache,videoBufferOptions} from './listingVideoCache';
import {StatusBar} from 'expo-status-bar';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';
import Svg, {Path} from 'react-native-svg';
const STAR_PATH = 'M12 2.5l2.94 5.96 6.58.96-4.76 4.64 1.12 6.55L12 17.51l-5.88 3.1 1.12-6.55-4.76-4.64 6.58-.96L12 2.5z';
import {useVideoPlayer,VideoView} from 'expo-video';
import {Image} from 'expo-image';
import {ThemedText as Text} from './ThemeProvider';
import {FitImage,tiktokFit,useVideoSize} from './mediaFit';
import {DiscoveryCard,recordDiscovery,recordDiscoveryWatch,discoverySponsoredPage} from './discoveryClient';
import {advertStatLabels,compactCount,watchedEnough} from './advertStats';
import {ProductSellerChat} from './ProductSellerChat';
import {isFlightService} from './flightCards';
import {useBusinessContact} from './useBusinessContact';
import {API_URL} from './config';
import {fetchJSONWithTimeout} from './utils';
import {ProfileTouch} from './ProfileViewer';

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
// A Stream video's own opening frame. It has the video's shape, so playback starts in place.
export function videoPoster(uri:string) {
 const match=/^(https:\/\/[^/]+\.cloudflarestream\.com\/[a-f0-9]{32})\/manifest\/video\.m3u8/i.exec(uri);
 return match?match[1]+'/thumbnails/thumbnail.jpg?time=0s&height=480':'';
}
// The product photo is never placed behind a video that is about to play: it is only for
// adverts without video, videos that failed, and videos waiting for a tap.
function AdBackdrop({card,waitingForTap,failed,box}:{card:DiscoveryCard;waitingForTap:boolean;failed:boolean;box:{width:number;height:number}}) {
 const video=sponsoredVideo(card),poster=videoPoster(video);
 const [posterSize,setPosterSize]=useState<{width:number;height:number}|null>(null);
 if(video&&!failed){
  if(poster)return <Image source={{uri:poster}} style={[StyleSheet.absoluteFill,{backgroundColor:'#050A08'}]} contentFit={tiktokFit(posterSize,box)} onLoad={event=>{if(event.source.width>0&&event.source.height>0)setPosterSize({width:event.source.width,height:event.source.height});}} cachePolicy="memory-disk" transition={0}/>;
  if(!waitingForTap)return null;
 }
 return <FitImage uri={card.image_urls[0]||''} style={[StyleSheet.absoluteFill,{backgroundColor:'#050A08'}]}/>;
}
// Review stars stay in a row under the title, as on every other card.
function AdvertStars({stats}:{stats?:DiscoveryCard['stats']}) {
 const labels=advertStatLabels(stats);
 return <View accessible accessibilityRole="text" accessibilityLabel={labels.rating?`Rated ${labels.rating}`:'No reviews yet'} style={{flexDirection:'row',alignItems:'center',gap:2}}>
  {/* Drawn as shapes, not font icons: Android's "high contrast text" setting turns
      every font glyph white, which made these stars lose their yellow. */}
  {[1,2,3,4,5].map(n=>{const full=labels.stars>=n-.25,half=!full&&labels.stars>=n-.75;return <View key={n} style={{width:16,height:16}}>
   <Svg width={16} height={16} viewBox="0 0 24 24" style={{position:'absolute'}}><Path d={STAR_PATH} fill="rgba(255,200,61,0.38)" stroke="#FFC83D" strokeWidth={1.2} strokeLinejoin="round"/></Svg>
   {(full||half)&&<View style={{position:'absolute',left:0,top:0,height:16,width:full?16:8,overflow:'hidden'}}><Svg width={16} height={16} viewBox="0 0 24 24"><Path d={STAR_PATH} fill="#FFC83D" stroke="#FFC83D" strokeWidth={1.2} strokeLinejoin="round"/></Svg></View>}
  </View>;})}
  <Text style={{color:'#FFF',fontSize:13,fontWeight:'600',marginLeft:4}}>{labels.rating||'No reviews yet'}</Text>
 </View>;
}
// TikTok-style counts down the right edge: an icon in a circle, the number under it.
function AdvertRail({stats,card}:{stats?:DiscoveryCard['stats'];card?:DiscoveryCard}) {
 const labels=advertStatLabels(stats);
 const views=Number(stats?.views)||0, asked=Number(stats?.asked)||0;
 const items:{icon:React.ComponentProps<typeof Ionicons>['name'];value:string;caption:string;label:string;color?:string}[]=[];
 items.push({icon:'eye',value:compactCount(views),caption:views===1?'view':'views',label:labels.views||'No views yet'});
 if(labels.asked)items.push({icon:'chatbubble-ellipses',value:compactCount(asked),caption:'asked',label:labels.asked});
 const identity=card?.provider_identity, providerID=identity?.id||card?.provider_id||'', name=identity?.name||card?.provider_name||'Provider', avatar=identity?.avatar_url||'';
 return <View pointerEvents="box-none" style={styles.rail}>
  {/* The provider's picture at the top of the side rail, as on TikTok: tap for their page, hold to see the picture big. */}
  {!!providerID&&<ProfileTouch target={{kind:'provider',id:providerID,name,avatar_url:avatar,identity}} image={avatar||undefined}><View style={styles.railAvatar}>{avatar?<Image source={{uri:avatar}} style={{width:'100%',height:'100%'}} contentFit="cover" accessible={false}/>:<Text style={{color:'#FFF',fontSize:20,fontWeight:'800'}}>{name.trim().charAt(0).toUpperCase()||'P'}</Text>}</View></ProfileTouch>}
  {items.map(item=><View key={item.icon} pointerEvents="none" accessible accessibilityRole="text" accessibilityLabel={item.label} style={{alignItems:'center',gap:3}}>
  <View style={styles.railIcon}><Ionicons name={item.icon} size={24} color={item.color||'#FFF'}/></View>
  <Text style={styles.railValue}>{item.value}</Text><Text style={styles.railCaption}>{item.caption}</Text>
 </View>)}
 </View>;
}
function AdVideo({uri,muted,onError,onWatched,onStarted,onDuration,cached=false,playing=true,preload=false,box}:{box:{width:number;height:number};uri:string;muted:boolean;onError:()=>void;onWatched?:(ms:number)=>void;onStarted?:()=>void;onDuration?:(ms:number)=>void;cached?:boolean;playing?:boolean;preload?:boolean}) {
 const hls=/\.m3u8(\?|$)/i.test(uri);
 const player=useVideoPlayer(listingVideoSource(uri,cached),player=>{player.loop=true;player.muted=muted;player.staysActiveInBackground=false;player.bufferOptions=videoBufferOptions;});
 const [loading,setLoading]=useState(true),errorHandler=useRef(onError);errorHandler.current=onError;
 const durationHandler=useRef(onDuration);durationHandler.current=onDuration;
 const [started,setStarted]=useState(false);
 const videoSize=useVideoSize(player);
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
 return <View style={[StyleSheet.absoluteFill,{backgroundColor:started?'#050A08':'transparent'}]}><VideoView player={player} style={StyleSheet.absoluteFill} contentFit={tiktokFit(videoSize,box)} nativeControls={false} surfaceType="textureView" onFirstFrameRender={()=>setStarted(true)} allowsPictureInPicture={false}/>{(loading||!started)&&playing&&<View pointerEvents="none" style={[StyleSheet.absoluteFill,{alignItems:'center',justifyContent:'center'}]}><View style={{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:14,paddingVertical:8,borderRadius:20,backgroundColor:'#000000A0'}}><ActivityIndicator size="small" color="#75FFCB"/><Text style={{color:'#FFF',fontSize:13}}>Loading video…</Text></View></View>}</View>;
}
export function SponsoredViewer({cards,selected,token,active,onClose,onDetails,market,entry=false}:{market:{country:string;state?:string;city?:string;search?:string};cards:DiscoveryCard[];selected:DiscoveryCard;token:string|null;active:boolean;onClose:()=>void;onDetails:(card:DiscoveryCard)=>void;entry?:boolean}) {
 // Snapshot the eligible row so catalogue refreshes cannot move the ad under a finger.
 const [feed,setFeed]=useState(()=>sponsoredCards(cards,selected));
 const [cacheReady,setCacheReady]=useState<boolean|null>(null);
 useEffect(()=>{let mounted=true;void prepareVideoCache().then(value=>{if(mounted)setCacheReady(value);});return()=>{mounted=false;};},[]);
 const [hasMore,setHasMore]=useState(true),[pageError,setPageError]=useState(''),[pageLoading,setPageLoading]=useState(false);
 const cursor=useRef(''),paging=useRef(false);
 const [index,setIndex]=useState(0),[size,setSize]=useState({width:0,height:0}),[settled,setSettled]=useState(true);
 const [foreground,setForeground]=useState(AppState.currentState==='active'),[sound,setSound]=useState({id:selected.id,muted:false}),[paused,setPaused]=useState(false);
 const [failed,setFailed]=useState(new Set<string>()),[chat,setChat]=useState<DiscoveryCard|null>(null),[opening,setOpening]=useState(false);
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
 const alive=useRef(true),busy=useRef(false),scrollTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const inset=useSafeAreaInsets(),card=feed[index]||selected;
 const muted=sound.id===card.id?sound.muted:false;
 const access=useBusinessContact(token,card.provider_id);
 const onScreen=active&&foreground&&!chat&&!opening,visible=onScreen&&settled;
 const playing=visible&&!paused;
 const adKey=(item:DiscoveryCard)=>item.kind+':'+item.id;
 const currentReady=startedID===adKey(card)||!sponsoredVideo(card)||failed.has(card.id);
 const canPreload=(item:DiscoveryCard,row:number)=>row===index+1&&onScreen&&currentReady&&!preloadFailed.has(adKey(item));
 useEffect(()=>{alive.current=true;const subscription=AppState.addEventListener('change',state=>{setForeground(state==='active');if(state!=='active')setSound({id:'',muted:false});});return()=>{alive.current=false;subscription.remove();if(scrollTimer.current)clearTimeout(scrollTimer.current);};},[]);
 useEffect(()=>{setPaused(false);},[card.id]);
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
 const close=()=>{if(chat)setChat(null);else onClose();};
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
 return <Modal visible animationType={entry?'none':'slide'} presentationStyle="fullScreen" onRequestClose={close}>
  <View style={{flex:1,backgroundColor:'#050A08'}} onLayout={event=>setSize(event.nativeEvent.layout)}>
   <StatusBar style="light"/>
   {size.height>0&&<FlatList key={`${size.width}:${size.height}`} data={feed} scrollEnabled={!opening&&!chat} keyExtractor={item=>item.kind+':'+item.id} pagingEnabled showsVerticalScrollIndicator={false} initialScrollIndex={index} getItemLayout={(_data,i)=>({length:size.height,offset:size.height*i,index:i})} onEndReached={()=>void more()} onEndReachedThreshold={0.5} windowSize={3} initialNumToRender={1} maxToRenderPerBatch={2} extraData={[playing,index,muted,failed,startedID,preloadFailed,retried]} onScroll={event=>{
    const y=event.nativeEvent.contentOffset.y;setSettled(false);setSound(previous=>previous.id?{id:'',muted:false}:previous);
    if(scrollTimer.current)clearTimeout(scrollTimer.current);
    scrollTimer.current=setTimeout(()=>{setIndex(Math.max(0,Math.min(feed.length-1,Math.round(y/size.height))));setSettled(true);},120);
   }} scrollEventThrottle={32} renderItem={({item,index:row})=><View style={{width:size.width,height:size.height}}>
    <AdBackdrop card={item} box={size} failed={failed.has(item.id)} waitingForTap={!autoplay(item)}/>
    {/* A swipe pauses the video instead of closing it: a half swipe resumes at once, and the
        prepared next video is the same one that plays when the swipe lands. */}
    {((row===index&&onScreen)||canPreload(item,row))&&cacheReady!==null&&!!sponsoredVideo(item)&&!failed.has(item.id)&&autoplay(item)&&<AdVideo key={item.id+(retried.has(adKey(item))?':retry':'')} box={size} uri={sponsoredVideo(item)} cached={cacheReady===true} preload={row!==index} playing={row===index&&playing} muted={row!==index||muted} onStarted={()=>setStartedID(adKey(item))} onWatched={ms=>addWatch(item,ms)} onDuration={ms=>{durations.current.set(item.kind+':'+item.id,ms);const total=watchTotals.current.get(item.kind+':'+item.id)||0;if(watchedEnough(total,ms))countView(item);}} onError={()=>row===index?(retried.has(adKey(item))?setFailed(previous=>new Set(previous).add(item.id)):setRetried(previous=>new Set(previous).add(adKey(item)))):setPreloadFailed(previous=>new Set(previous).add(adKey(item)))}/>}
    {row===index&&!!sponsoredVideo(item)&&!failed.has(item.id)&&!autoplay(item)&&<Pressable accessibilityRole="button" accessibilityLabel="Play video" onPress={()=>{setPaused(false);setTapped(previous=>new Set(previous).add(item.kind+':'+item.id));}} style={[StyleSheet.absoluteFill,{alignItems:'center',justifyContent:'center'}]}><View style={{backgroundColor:'rgba(5,10,8,.65)',borderRadius:40,padding:18}}><Ionicons name="play" size={40} color="#FFF"/></View><Text style={{color:'#FFF',marginTop:8}}>Tap to play video</Text></Pressable>}
    <View style={[styles.caption,{bottom:inset.bottom+24}]}>
     <View style={{flex:1,gap:7}}>
      <Text style={styles.badge}>Sponsored · {item.kind==='product'?'Product':'Service'}</Text>
      <Text style={styles.copy}>{item.provider_identity?.name||item.provider_name||'Provider'}</Text>
      <Text numberOfLines={3} style={styles.title}>{item.title}</Text>
      <AdvertStars stats={item.stats}/>
      <Text style={styles.copy}>{item.city}{item.city?' · ':''}{item.price===null||item.price_mode==='quote'?'Ask for the price':`${item.price_mode==='from'?'From ':''}${item.currency} ${Number(item.price).toLocaleString('en-NG')}`}</Text>
      {failed.has(item.id)&&<Text style={styles.copy}>The video did not load. Here is the photo.</Text>}
      <Text style={[styles.copy,{fontSize:12,marginTop:12}]}>{row<feed.length-1?'Swipe up for more':pageLoading?'Loading more...':hasMore?'More adverts':"You've seen all the adverts for now"}</Text>
      {!!pageError&&<Pressable accessibilityRole="button" onPress={()=>{setPageError('');}}><Text style={styles.copy}>{pageError}</Text></Pressable>}
     </View>
     <View style={{gap:10,width:112}}>
      <AdvertRail stats={item.stats} card={item}/>
      <Pressable accessibilityRole="button" disabled={opening||!settled||row!==index||access.checking||access.own} onPress={()=>void message()} style={styles.button}><Ionicons name="chatbubble-outline" size={24} color="#FFF"/><Text style={styles.action}>{access.own?'This is yours':opening?'Opening…':access.error?'Try again':'Message provider'}</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={()=>{onClose();onDetails(item);}} style={styles.button}><Ionicons name="information-circle-outline" size={24} color="#FFF"/><Text style={styles.action}>See details</Text></Pressable>
     </View>
    </View>
   </View>}/>}
   <View style={[styles.header,{top:inset.top+8}]}>
    <Pressable accessibilityRole="button" accessibilityLabel={entry?'Go to Home':'Back'} onPress={close} style={styles.icon}><Ionicons name={entry?'home-outline':'chevron-back'} size={entry?22:28} color="#FFF"/>{entry&&<Text style={{color:'#FFF',fontSize:10}}>Home</Text>}</Pressable>
    <Text style={[styles.title,{flex:1,fontSize:18}]}>Sponsored</Text>
    {!!sponsoredVideo(card)&&<><Pressable accessibilityRole="button" accessibilityLabel={paused?'Play video':'Pause video'} onPress={()=>setPaused(value=>!value)} style={styles.icon}><Ionicons name={paused?'play':'pause'} size={22} color="#FFF"/></Pressable><Pressable accessibilityRole="button" accessibilityLabel={muted?'Turn sound on':'Turn sound off'} onPress={()=>setSound({id:card.id,muted:!muted})} style={styles.icon}><Ionicons name={muted?'volume-mute':'volume-high'} size={22} color="#FFF"/></Pressable></>}
   </View>
   {chat&&token&&<View style={[StyleSheet.absoluteFill,{paddingTop:inset.top,backgroundColor:'#061C16'}]}><ProductSellerChat key={`${token}:${chat.kind}:${chat.id}`} product={{id:chat.id,title:chat.title,provider_name:chat.provider_name,provider_identity:chat.provider_identity}} service={chat.kind==='service'} flightService={isFlightService((chat.categories||[]).join(' '),chat.title)} token={token} onClose={()=>setChat(null)}/></View>}
  </View>
 </Modal>;
}
const styles=StyleSheet.create({
 header:{position:'absolute',left:12,right:12,flexDirection:'row',alignItems:'center',gap:8},
 icon:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:24,backgroundColor:'#000000A0'},
 caption:{position:'absolute',left:12,right:12,flexDirection:'row',alignItems:'flex-end',gap:12,padding:14,borderRadius:18,backgroundColor:'#00120DE6'},
 badge:{alignSelf:'flex-start',backgroundColor:'#75FFCB',color:'#06251A',paddingHorizontal:10,paddingVertical:4,borderRadius:7,fontSize:12,fontWeight:'700'},
 title:{color:'#FFF',fontSize:23,fontWeight:'700'},copy:{color:'#FFF',fontSize:14},
 rail:{position:'absolute',bottom:'100%',right:-22,width:56,alignItems:'center',gap:16,marginBottom:22},
 railIcon:{width:48,height:48,borderRadius:24,alignItems:'center',justifyContent:'center',backgroundColor:'#00000080'},
 railAvatar:{width:50,height:50,borderRadius:25,borderWidth:2,borderColor:'#FFF',overflow:'hidden',alignItems:'center',justifyContent:'center',backgroundColor:'#1E5A47'},
 railValue:{color:'#FFF',fontSize:15,fontWeight:'700',textShadowColor:'#000000AA',textShadowRadius:3},
 railCaption:{color:'#FFF',fontSize:11,marginTop:-3,textShadowColor:'#000000AA',textShadowRadius:3},
 button:{minHeight:68,padding:9,borderRadius:14,borderWidth:1,borderColor:'#FFFFFF60',backgroundColor:'#000000B0',alignItems:'center',gap:4},action:{color:'#FFF',fontSize:13,fontWeight:'600',textAlign:'center'},
});
