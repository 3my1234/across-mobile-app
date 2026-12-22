import React,{useEffect,useState} from 'react';
import {AppState,Modal,Pressable,StyleSheet,View} from 'react-native';
import {AtlSpinner} from './AtlLoader';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {useVideoPlayer,VideoView} from 'expo-video';
import {ThemedText as Text} from './ThemeProvider';
import {AtlVideoMark} from './AtlVideoMark';
import {useVideoMode} from './features';
import {tiktokFit,useBoxSize,useVideoSize} from './mediaFit';
import {hlsBufferOptions,listingVideoSource,prepareVideoCache,videoBufferOptions} from './listingVideoCache';
function Player({uri,cached,muted}:{uri:string;cached:boolean;muted:boolean}) {
 const [state,setState]=useState('loading'),[fullscreen,setFullscreen]=useState(false),[silent,setSilent]=useState(muted);
 const hls=/\.m3u8(\?|$)/i.test(uri);
 const player=useVideoPlayer(listingVideoSource(uri,cached),p=>{p.loop=true;p.muted=muted;p.staysActiveInBackground=false;p.bufferOptions=hls?hlsBufferOptions:videoBufferOptions;});
 useEffect(()=>{player.play();const sub=player.addListener('statusChange',event=>setState(event.status));setState(player.status);return()=>sub.remove();},[player]);
 useEffect(()=>{player.muted=silent;},[player,silent]);
 const videoSize=useVideoSize(player),[box,onBox]=useBoxSize();
 // Native Android fullscreen starts another Activity. Keeping fullscreen inside
 // this Activity avoids AppState background tearing down that Activity's player.
 // Exactly one VideoView is attached at a time; the player/position stay alive.
 const video=<View onLayout={onBox} style={{flex:1,backgroundColor:'#07110D'}}><VideoView player={player} style={StyleSheet.absoluteFill} contentFit={tiktokFit(videoSize,box)} nativeControls fullscreenOptions={{enable:false}} surfaceType="textureView" allowsPictureInPicture={false}/><AtlVideoMark style={{top:10,left:12}}/>{(state==='loading'||state==='idle')&&<AtlSpinner pointerEvents="none" color="#75FFCB" style={StyleSheet.absoluteFill}/>}
  {state==='error'&&<Text style={{color:'#FFF',padding:20}}>The video did not load. Check your internet and open it again.</Text>}</View>;
 const controls=<View style={{flexDirection:'row',justifyContent:'space-between',backgroundColor:'#07110D',paddingHorizontal:12}}>
  <Pressable accessibilityRole="button" accessibilityLabel={silent?'Turn sound on':'Turn sound off'} onPress={()=>setSilent(!silent)} style={styles.button}><Text style={styles.label}>{silent?'Sound on':'Sound off'}</Text></Pressable>
  <Pressable accessibilityRole="button" accessibilityLabel={fullscreen?'Exit fullscreen':'Make video bigger'} onPress={()=>setFullscreen(!fullscreen)} style={styles.button}><Text style={styles.label}>{fullscreen?'Exit fullscreen':'Full screen'}</Text></Pressable>
 </View>;
 return fullscreen?<Modal visible presentationStyle="fullScreen" supportedOrientations={['portrait','landscape-left','landscape-right']} onRequestClose={()=>setFullscreen(false)}><SafeAreaProvider><SafeAreaView edges={['top','bottom','left','right']} style={{flex:1,backgroundColor:'#07110D'}}>{video}{controls}</SafeAreaView></SafeAreaProvider></Modal>:<View style={{flex:1}}>{video}{controls}</View>;
}
// `own` is a business checking its own upload: that always plays. `asked` means the person already tapped to open it.
export function CachedListingVideo({uri,active=true,muted=false,own=false,asked=false}:{uri:string;active?:boolean;muted?:boolean;own?:boolean;asked?:boolean}) {
 const mode=useVideoMode(),[tapped,setTapped]=useState(''),waiting=!own&&mode!=='auto'&&(mode==='off'||!asked&&tapped!==uri);
 const [foreground,setForeground]=useState(AppState.currentState==='active'),[cached,setCached]=useState<boolean|null>(null);
 useEffect(()=>{let alive=true;void prepareVideoCache().then(value=>{if(alive)setCached(value);});const sub=AppState.addEventListener('change',state=>setForeground(state==='active'));return()=>{alive=false;sub.remove();};},[]);
 if(waiting)return <View style={{flex:1,backgroundColor:'#07110D',alignItems:'center',justifyContent:'center',padding:20}}>{mode==='off'?<Text style={{color:'#FFF',textAlign:'center'}}>Videos are taking a short break. Please look at the photos for now.</Text>:<Pressable accessibilityRole="button" accessibilityLabel="Play video" onPress={()=>setTapped(uri)} style={[styles.button,{alignItems:'center',padding:16}]}><Text style={styles.label}>▶ Tap to play the video</Text></Pressable>}</View>;
 return <View style={{flex:1,backgroundColor:'#07110D'}}>{active&&foreground&&cached!==null?<Player key={uri} uri={uri} cached={cached} muted={muted}/>:null}</View>;
}
export function ListingVideoPreview({uri,onClose,own=false}:{uri:string;onClose:()=>void;own?:boolean}) {
 return <Modal visible animationType="slide" onRequestClose={onClose}><SafeAreaProvider><SafeAreaView style={{flex:1,backgroundColor:'#07110D'}}><Pressable accessibilityRole="button" onPress={onClose} style={{padding:16,minHeight:48}}><Text style={{color:'#FFF'}}>Close video</Text></Pressable><CachedListingVideo uri={uri} own={own} asked/></SafeAreaView></SafeAreaProvider></Modal>;
}
const styles=StyleSheet.create({button:{minHeight:44,minWidth:88,justifyContent:'center'},label:{color:'#FFF',fontWeight:'600'}});
