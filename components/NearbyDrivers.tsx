import React,{useEffect,useRef,useState} from 'react';
import {View,Pressable,FlatList,AppState,ActivityIndicator,Modal,ScrollView,StyleSheet,Alert} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';
import {exactForegroundLocation,isApproximateLocationError} from './foregroundLocation';
import {ThemedText as Text,useTheme} from './ThemeProvider';
import {ProviderBadge,ProviderIdentityData} from './ProviderIdentity';
import {ResilientImage} from './ResilientImage';
import {NativeProviderLocationPicker} from './NativeProviderLocationPicker';
import {nearbyFreshUntil,TransportKind} from './transportServices';
import {API_URL} from './config';
import {fetchJSONWithTimeout} from './utils';
import {DriverSafetyProfile} from './DriverSafetyProfile';
import {TransportSafetyNotice} from './TransportSafetyNotice';
import * as Location from 'expo-location';
import {DriverVehicle,distanceText,hasBigBoot,vehicleLine,vehicleSpaceTag} from './driverVehicle';
type Pin={latitude:number;longitude:number;accuracy?:number};
// Says how exact the GPS pickup is; past 50 m the customer is asked to check it on the map.
export function metresApart(a:{latitude:number;longitude:number},b:{latitude:number;longitude:number}){const r=Math.PI/180,x=(b.longitude-a.longitude)*r*Math.cos((a.latitude+b.latitude)*r/2),y=(b.latitude-a.latitude)*r;return Math.sqrt(x*x+y*y)*6371000;}
export function pickupNote(accuracy?:number){
 if(typeof accuracy!=='number'||!Number.isFinite(accuracy))return 'Pickup: where you are now. Closest drivers first.';
 const metres=Math.max(5,Math.ceil(accuracy/5)*5);
 return accuracy<=50?`Pickup: where you are now, correct to about ${metres} m. Closest drivers first.`:`Pickup: where you are now, but only correct to about ${metres} m. Tap "Choose on map" and move the pin to your exact spot.`;
}
type Driver={id:string;title:string;transport_kind?:TransportKind;provider_identity?:ProviderIdentityData;distance_km:number;distance_approximate?:boolean;vehicle?:DriverVehicle|null;vehicle_status?:'approved'|'pending'|'rejected'|'missing';face_photo_url?:string;vehicle_photo_url?:string;location_age_seconds:number;fresh_for_seconds:number;freshUntil:number;received:number};
const shortTransport:Record<string,string>={all:'All transport',passenger:'Car drivers',courier:'Motorcycle riders',delivery:'Other delivery'};
const transports=[['all','All transport','car-outline'],['passenger','Car drivers (carry people)','car-sport-outline'],['courier','Motorcycle riders (deliver items)','bicycle-outline'],['delivery','Other delivery','cube-outline']] as const;
export function NearbyDrivers({token,onClose,onOpen,active=true}:{token:string;active?:boolean;onClose:()=>void;onOpen:(id:string)=>void}){
 const [items,setItems]=useState<Driver[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[checked,setChecked]=useState(false),[foreground,setForeground]=useState(AppState.currentState==='active');
 const [pickup,setPickup]=useState<Pin|null>(null),[map,setMap]=useState(false),[kind,setKind]=useState<TransportKind>('all'),[radius,setRadius]=useState(10),[reload,setReload]=useState(0),[now,setNow]=useState(Date.now());
 const [filters,setFilters]=useState(false),[draftKind,setDraftKind]=useState<TransportKind>('all'),[draftRadius,setDraftRadius]=useState(10);
 const [safetyDriver,setSafetyDriver]=useState<Driver|null>(null),[bigBoot,setBigBoot]=useState(false);
 useEffect(()=>{setSafetyDriver(null);},[token]);
 const screenActive=useRef(active);screenActive.current=active;
 const actor=useRef(token),gps=useRef(''),gpsSequence=useRef(0),pickupMode=useRef<'gps'|'manual'>('gps'),pickupRef=useRef<Pin|null>(null);actor.current=token;pickupRef.current=pickup;const theme=useTheme();
 // Updates the pickup spot without clearing the list; it only moves when the customer moved more than 25 m.
 async function refreshPickup(){const before=pickupRef.current,owner=token,version=gpsSequence.current;if(!before)return;try{const p=await exactForegroundLocation({timeoutMs:15000});if(!screenActive.current||actor.current!==owner||version!==gpsSequence.current||pickupMode.current!=='gps'||AppState.currentState!=='active')return;const next={latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:typeof p.coords.accuracy==='number'?p.coords.accuracy:undefined};setPickup(metresApart(before,next)>25?next:{...before,accuracy:next.accuracy});}catch{}}
 async function locate(){if(!screenActive.current||gps.current===token)return;pickupMode.current='gps';gps.current=token;const owner=token,version=++gpsSequence.current;setPickup(null);setItems([]);setChecked(false);setBusy(false);setError('');try{const p=await exactForegroundLocation({timeoutMs:15000});if(screenActive.current&&actor.current===owner&&version===gpsSequence.current&&AppState.currentState==='active'){setPickup({latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:typeof p.coords.accuracy==='number'?p.coords.accuracy:undefined});setReload(n=>n+1);}}catch(e){if(actor.current===owner&&version===gpsSequence.current)setError(isApproximateLocationError(e)&&e instanceof Error?e.message:'We could not find where you are. Choose your pickup place on the map.');}finally{if(version===gpsSequence.current&&gps.current===owner)gps.current='';}}
 useEffect(()=>{actor.current=token;pickupMode.current='gps';gps.current='';setPickup(null);return()=>{gpsSequence.current++;if(actor.current===token)actor.current='';};},[token]);
 // Bottom-tab visibility is separate from the application's foreground state.
 useEffect(()=>{setSafetyDriver(null);setMap(false);setFilters(false);setItems([]);setChecked(false);setBusy(false);gpsSequence.current++;gps.current='';setForeground(active&&AppState.currentState==='active');
  if(active&&AppState.currentState==='active'){if(pickupMode.current==='gps')void locate();else setReload(n=>n+1);}
 },[token,active]);
 const resultContext=useRef('');
 useEffect(()=>{let alive=true,flight=false;const context=JSON.stringify([token,pickup?.latitude,pickup?.longitude,kind,radius]);if(resultContext.current!==context){resultContext.current=context;setItems([]);setChecked(false);}
  if(!active||!foreground||!pickup)return;const pin=pickup;
  async function load(){if(flight||!screenActive.current||gps.current===token||AppState.currentState!=='active')return;flight=true;setBusy(true);setError('');const started=Date.now();
   try{const query=new URLSearchParams({latitude:String(pin.latitude),longitude:String(pin.longitude),radius_km:String(radius),kind});const{response,body}=await fetchJSONWithTimeout(`${API_URL}/api/v1/marketplace/drivers/nearby?${query}`,{cache:'no-store',headers:{Authorization:`Bearer ${token}`}},8000);if(!response.ok)throw Object.assign(Error(body.message||'The drivers did not load.'),{status:response.status});if(alive&&screenActive.current&&AppState.currentState==='active'){const received=Date.now(),searchTTL=Number.isFinite(body.expires_in)?Math.max(0,Math.min(30,body.expires_in)):30;setItems((body.items||[]).map((item:Driver)=>({...item,received,freshUntil:nearbyFreshUntil(Math.min(item.fresh_for_seconds,searchTTL),started,received)})));setChecked(true);}}
   catch(e){if(alive){if(e&&typeof e==='object'&&'status' in e&&[401,403].includes(Number(e.status)))setItems([]);setError(e instanceof Error?e.message:'Please try again.');}}
   finally{flight=false;if(alive)setBusy(false);}}
  void load();const timer=setInterval(()=>void load(),5000);return()=>{alive=false;clearInterval(timer);};
 },[token,active,foreground,pickup?.latitude,pickup?.longitude,kind,radius,reload]);
 // Coming back to the app keeps the pickup spot and the drivers, and checks again at once, so drivers do not vanish while GPS is found again.
 useEffect(()=>{if(!active)return;const listener=AppState.addEventListener('change',state=>{if(!screenActive.current)return;setSafetyDriver(null);setMap(false);setFilters(false);setForeground(state==='active');setBusy(false);if(state!=='active'){gpsSequence.current++;gps.current='';return;}if(pickupMode.current==='gps'&&!pickupRef.current){void locate();return;}setReload(n=>n+1);if(pickupMode.current==='gps')void refreshPickup();});return()=>listener.remove();},[token,active]);
 useEffect(()=>{if(!active||!foreground)return;setNow(Date.now());const tick=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(tick);},[active,foreground]);
 const colors={text:theme.dark?'#F0F8F4':'#14231E',surface:theme.dark?'#101614':'#FFFFFF',panel:theme.dark?'#13251C':'#E8F6EF',border:theme.dark?'#2A3630':'#C5DED2',muted:theme.dark?'#AFC5BB':'#50695D',accent:theme.dark?'#50E3AF':'#007C55',background:theme.dark?'#060A08':'#F3F8F5'};
 const visible=active&&foreground?items.filter(item=>item.freshUntil>now&&(!bigBoot||hasBigBoot(item.vehicle?.vehicle_type))):[];
 const selected=transports.find(([value])=>value===kind)!;
 function openFilters(){setDraftKind(kind);setDraftRadius(radius);setFilters(true);}
 const outline={borderColor:colors.border,backgroundColor:colors.surface};
 function openDriver(item:Driver){if(item.freshUntil>Date.now())onOpen(item.id);else setReload(n=>n+1);}
 return <View style={[styles.screen,{backgroundColor:colors.background}]}>
  <View style={styles.heading}>
   <Pressable accessibilityRole="button" accessibilityLabel="Back to services" onPress={onClose} style={styles.back}><Ionicons name="chevron-back" size={20} color={colors.accent}/><Text style={{fontSize:13}}>Services</Text></Pressable>
   <Text accessibilityRole="header" style={styles.title}>Drivers & couriers</Text>
   <Pressable accessibilityRole="button" accessibilityLabel="About drivers near you" style={styles.iconButton} onPress={()=>Alert.alert('Drivers & couriers','Tap the driver’s name or photo to see their face, car or motorcycle and plate number. Check that they match before you go. If anything is different, ask questions or say no. We check documents, but this does not promise that you will be safe.')}><Ionicons name="information-circle-outline" size={22} color={colors.muted}/></Pressable>
  </View>
  <TransportSafetyNotice audience="customer" compact/>
  <View style={styles.controls}>
   <Pressable accessibilityRole="button" accessibilityLabel="Use where I am now" onPress={()=>void locate()} style={[styles.control,styles.primary]}><Ionicons name="navigate-outline" size={17} color="#FFFFFF"/><Text style={styles.primaryText}>Use where I am</Text></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel="Choose pickup place on the map" onPress={()=>setMap(true)} style={[styles.control,styles.outline,outline]}><Ionicons name="map-outline" size={17} color={colors.text}/><Text style={styles.controlText}>Choose on map</Text></Pressable>
  </View>
  {pickup&&<Text style={[styles.caption,styles.pickupNote,{color:colors.muted}]}>{pickupMode.current==='manual'?'Pickup: the place you chose on the map. Closest drivers first.':pickupNote(pickup.accuracy)}</Text>}
  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll} contentContainerStyle={styles.chips}>
   <Pressable accessibilityRole="button" accessibilityLabel={`Transport filter: ${selected[1]}`} accessibilityState={{expanded:filters}} onPress={openFilters} style={kind==='all'?[styles.chip,{borderColor:colors.border,backgroundColor:colors.surface}]:[styles.chip,{borderColor:colors.accent,backgroundColor:colors.panel}]}><Text style={styles.chipText}>{shortTransport[kind]||selected[1]}</Text><Ionicons name="chevron-down" size={13} color={colors.muted}/></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel={`How far?: ${radius} kilometres`} accessibilityState={{expanded:filters}} onPress={openFilters} style={[styles.chip,{borderColor:colors.border,backgroundColor:colors.surface}]}><Text style={styles.chipText}>Within {radius} km</Text><Ionicons name="chevron-down" size={13} color={colors.muted}/></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel="Only vehicles with a big boot" accessibilityState={{selected:bigBoot}} onPress={()=>setBigBoot(value=>!value)} style={bigBoot?[styles.chip,{borderColor:colors.accent,backgroundColor:colors.panel}]:[styles.chip,{borderColor:colors.border,backgroundColor:colors.surface}]}>{bigBoot&&<Ionicons name="checkmark" size={13} color={colors.accent}/>}<Text style={[styles.chipText,bigBoot&&{color:colors.accent}]}>Big boot</Text></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel="Only motorcycle couriers" accessibilityState={{selected:kind==='courier'}} onPress={()=>setKind(value=>value==='courier'?'all':'courier')} style={kind==='courier'?[styles.chip,{borderColor:colors.accent,backgroundColor:colors.panel}]:[styles.chip,{borderColor:colors.border,backgroundColor:colors.surface}]}>{kind==='courier'&&<Ionicons name="checkmark" size={13} color={colors.accent}/>}<Text style={[styles.chipText,kind==='courier'&&{color:colors.accent}]}>Courier</Text></Pressable>
  </ScrollView>
  <View style={styles.resultsHeading}><Text accessibilityRole="header" style={styles.resultsTitle}>Drivers near you</Text><View style={styles.countRow}><Text style={[styles.caption,{color:colors.muted}]}>{busy?'Updating...':`${visible.length} available`}</Text><Pressable accessibilityRole="button" accessibilityLabel="Refresh nearby drivers" accessibilityState={{disabled:busy||!pickup,busy}} onPress={()=>setReload(n=>n+1)} disabled={busy||!pickup} style={[styles.refresh,{opacity:!pickup?0.5:1}]}>{busy?<ActivityIndicator size="small" color={colors.accent}/>:<Ionicons name="refresh" size={19} color={colors.accent}/>}</Pressable></View></View>
  {!!error&&<Text accessibilityRole="alert" style={[styles.error,{color:theme.dark?'#FFB4A9':'#AC2920'}]}>{error}</Text>}
  <FlatList data={visible} keyExtractor={item=>item.id} contentContainerStyle={styles.list}
   ListEmptyComponent={<View style={[styles.empty,{backgroundColor:colors.surface}]}><Ionicons name="location-outline" size={30} color={colors.accent}/><Text style={styles.emptyTitle}>{checked?(bigBoot?'No big-boot vehicles near you now':'No drivers near you now'):busy?'Finding drivers near you...':'Choose your pickup place'}</Text><Text style={[styles.emptyDescription,{color:colors.muted}]}>{checked?'Try a longer distance or another type. You can also look in Services or ask in Town Hall.':'Choose your pickup place to see drivers near you.'}</Text><Pressable accessibilityRole="button" onPress={onClose} style={[styles.control,styles.outline,outline]}><Text style={styles.controlText}>See services</Text></Pressable></View>}
   renderItem={({item})=>{
    const identity=item.provider_identity,name=identity?.name||item.title;
    const courier=item.vehicle?item.vehicle.vehicle_type==='motorcycle':item.transport_kind==='courier';
    const serviceLabel=item.transport_kind==='passenger'?'Passenger':item.transport_kind==='courier'?'Courier':item.transport_kind==='delivery'?'Delivery':'';
    const distance=distanceText(item.distance_km,item.distance_approximate!==false).replace(/^About /,'');
    const face=item.face_photo_url||identity?.avatar_url||'';
    const tags=[item.vehicle?vehicleSpaceTag(item.vehicle.vehicle_type):'',serviceLabel].filter(Boolean);
    return <View style={[styles.driver,{backgroundColor:colors.surface,borderColor:colors.border}]}>
     <Pressable accessibilityRole="button" accessibilityLabel={`View nearby provider ${name}`} onPress={()=>{if(item.freshUntil>Date.now())setSafetyDriver(item);else setReload(n=>n+1);}}>
      <View accessible accessibilityLabel={item.vehicle_photo_url?`Vehicle of ${name}`:'No vehicle photo'} style={[styles.carArea,{backgroundColor:colors.panel}]}>
       {item.vehicle_photo_url?<ResilientImage uri={item.vehicle_photo_url} fallbackUri="" contentFit="cover" cachePolicy="memory" style={styles.carPhoto}/>:<><Text style={[styles.carLabel,{color:colors.muted}]}>No {courier?'motorcycle':'car'} photo yet</Text><Ionicons name={courier?'bicycle-outline':'car-outline'} size={54} color={colors.muted}/></>}
       <View accessible accessibilityLabel={`Available nearby${identity?.verified?', approved':''}`} style={styles.availablePill}><View style={styles.dot}/><Text style={styles.availableText}>Available</Text></View>
       {item.vehicle&&<Text accessibilityLabel={`Plate number ${item.vehicle.plate_number}`} style={styles.plateBadge}>{item.vehicle.plate_number}</Text>}
      </View>
      <View style={styles.avatarWrap}>
       <View accessible accessibilityLabel={`Face of ${name}`} style={[styles.avatar,{backgroundColor:colors.panel,borderColor:colors.surface}]}>{face?<ResilientImage uri={face} fallbackUri="" contentFit="cover" cachePolicy="memory" style={styles.photo}/>:<Text style={[styles.initial,{color:colors.accent}]}>{name.trim().slice(0,1).toUpperCase()}</Text>}</View>
      </View>
     </Pressable>
     <View style={styles.body}>
      <View style={styles.nameRow}>
       <Text numberOfLines={1} style={[styles.name,{flexShrink:1}]}>{name}</Text>
       {identity?.verified?<View style={styles.verified}><Ionicons name="checkmark" size={11} color="#FFFFFF"/></View>:identity?<ProviderBadge identity={identity}/>:null}
       <View style={styles.flex}/>
       <Ionicons name="location-outline" size={14} color={colors.muted}/><Text numberOfLines={1} style={[styles.caption,{color:colors.muted}]}>{distance}</Text>
      </View>
      <Text numberOfLines={1} style={[styles.vehicle,{color:item.vehicle?colors.text:colors.muted}]}>{item.vehicle?vehicleLine(item.vehicle):item.vehicle_status==='pending'?'Vehicle details being checked':'Vehicle details not given yet'}</Text>
      {!!tags.length&&<View style={styles.tags}>{tags.map((tag,i)=><Text key={tag} style={[styles.tag,i===0&&item.vehicle&&hasBigBoot(item.vehicle.vehicle_type)?{color:colors.accent,backgroundColor:colors.panel}:{color:colors.muted,backgroundColor:theme.dark?'#1C2622':'#EEF3F0'}]}>{tag}</Text>)}</View>}
      <Pressable accessibilityRole="button" accessibilityLabel={`View service and message ${name}`} onPress={()=>openDriver(item)} style={[styles.control,styles.primary,styles.cta]}><Ionicons name="chatbubble-outline" size={17} color="#FFFFFF"/><Text style={[styles.primaryText,{fontSize:14}]}>See {courier?'motorcycle':'car'} & chat</Text></Pressable>
     </View>
    </View>;
   }}/>
  <Modal visible={active&&foreground&&filters} transparent animationType="slide" onRequestClose={()=>setFilters(false)}>
   <View style={styles.modalRoot}><Pressable accessibilityRole="button" accessibilityLabel="Dismiss nearby filters" onPress={()=>setFilters(false)} style={styles.scrim}/>
    <SafeAreaView edges={['bottom','left','right']} accessibilityViewIsModal style={[styles.sheet,{backgroundColor:colors.background}]}>
     <View style={[styles.handle,{backgroundColor:colors.muted}]}/>
     <View style={styles.sheetHeading}><Text accessibilityRole="header" style={styles.resultsTitle}>Nearby filters</Text><Pressable accessibilityRole="button" accessibilityLabel="Close nearby filters" onPress={()=>setFilters(false)} style={styles.iconButton}><Ionicons name="close" size={24} color={colors.muted}/></Pressable></View>
     <ScrollView><Text style={styles.sectionTitle}>Transport</Text><View style={styles.options}>{transports.map(([value,label,icon])=><Pressable key={value} accessibilityRole="radio" accessibilityState={{checked:draftKind===value}} onPress={()=>setDraftKind(value)} style={[styles.option,styles.outline,{backgroundColor:draftKind===value?colors.panel:colors.surface,borderColor:draftKind===value?colors.accent:colors.border}]}><Ionicons name={icon} size={20} color={colors.accent}/><Text style={[styles.controlText,styles.flex]}>{label}</Text>{draftKind===value&&<Ionicons name="checkmark-circle" size={18} color={colors.accent}/>}</Pressable>)}</View>
     <Text style={styles.sectionTitle}>How far?</Text><View style={styles.controls}>{[5,10,20].map(value=><Pressable key={value} accessibilityRole="radio" accessibilityState={{checked:draftRadius===value}} onPress={()=>setDraftRadius(value)} style={[styles.control,styles.outline,{backgroundColor:draftRadius===value?colors.panel:colors.surface,borderColor:draftRadius===value?colors.accent:colors.border}]}><Text style={styles.controlText}>{value} km</Text>{draftRadius===value&&<Ionicons name="checkmark" size={18} color={colors.accent}/>}</Pressable>)}</View>
     <View style={styles.filterHint}><Ionicons name="location" size={18} color={colors.muted}/><Text style={[styles.caption,styles.flex,{color:colors.muted}]}>This is the straight distance on the map, to the nearest 100 m. The road may be longer.</Text></View>
     <Pressable accessibilityRole="button" onPress={()=>{setKind(draftKind);setRadius(draftRadius);setFilters(false);}} style={[styles.control,styles.primary,styles.apply]}><Text style={styles.primaryText}>Show drivers near me</Text></Pressable></ScrollView>
    </SafeAreaView>
   </View>
  </Modal>
  {active&&foreground&&safetyDriver&&<DriverSafetyProfile key={`${token}:${safetyDriver.id}`} token={token} listingID={safetyDriver.id} onClose={()=>setSafetyDriver(null)} onOpenService={()=>{openDriver(safetyDriver);setSafetyDriver(null);}}/>}
  {active&&foreground&&map&&<NativeProviderLocationPicker title="Choose your pickup place" hint="Search an address or tap the map. This is where the driver should meet you. It does not have to be where you are now." initial={pickup||undefined} onChoose={point=>{gpsSequence.current++;gps.current='';pickupMode.current='manual';setPickup(point);setMap(false);}} onClose={()=>setMap(false)}/>}
 </View>;
}
const styles=StyleSheet.create({
 screen:{flex:1,paddingHorizontal:12},flex:{flex:1,minWidth:0},bold:{fontSize:14,fontWeight:'700'},caption:{fontSize:12,lineHeight:17},
 heading:{flexDirection:'row',alignItems:'center',gap:4,minHeight:44,marginBottom:4},back:{minHeight:48,flexDirection:'row',alignItems:'center',paddingRight:6},title:{flex:1,fontSize:17,fontWeight:'800'},iconButton:{width:44,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:12},
 pickup:{padding:8,borderRadius:12,gap:5},pickupLabel:{flexDirection:'row',alignItems:'center',gap:6},controls:{flexDirection:'row',gap:8},control:{flex:1,minHeight:44,paddingHorizontal:7,paddingVertical:6,borderRadius:11,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6},controlText:{fontSize:12,fontWeight:'600',flexShrink:1},primary:{backgroundColor:'#00875E'},primaryText:{color:'#FFFFFF',fontSize:12,fontWeight:'700',flexShrink:1},outline:{borderWidth:1},
 toolbar:{flexDirection:'row',gap:6,marginTop:6},filterControl:{minHeight:44,paddingHorizontal:7,borderRadius:11,flexDirection:'row',alignItems:'center',gap:6},resultsHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingVertical:8},resultsTitle:{fontSize:19,fontWeight:'800'},error:{fontSize:12,marginBottom:8},list:{paddingBottom:16},
 pickupNote:{marginTop:6},chipsScroll:{flexGrow:0,marginTop:10},chips:{gap:8,paddingRight:12},chip:{minHeight:36,paddingHorizontal:12,borderRadius:18,borderWidth:1,flexDirection:'row',alignItems:'center',gap:5},chipText:{fontSize:12.5,fontWeight:'600'},countRow:{flexDirection:'row',alignItems:'center',gap:2},refresh:{width:40,height:40,alignItems:'center',justifyContent:'center'},
 driver:{borderRadius:16,borderWidth:1,marginBottom:12,overflow:'hidden'},carArea:{height:140,alignItems:'center',justifyContent:'center'},carPhoto:{...StyleSheet.absoluteFillObject},carLabel:{position:'absolute',top:10,left:12,fontSize:12},availablePill:{position:'absolute',top:10,right:10,flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:9,paddingVertical:4,borderRadius:12,backgroundColor:'rgba(0,0,0,0.6)'},availableText:{color:'#FFFFFF',fontSize:11.5,fontWeight:'700'},plateBadge:{position:'absolute',right:10,bottom:10,color:'#FFFFFF',backgroundColor:'rgba(0,0,0,0.75)',fontSize:12.5,fontWeight:'800',letterSpacing:1,paddingHorizontal:8,paddingVertical:4,borderRadius:6,overflow:'hidden'},avatarWrap:{position:'absolute',left:12,top:112,width:56,height:56},avatar:{width:56,height:56,borderRadius:28,borderWidth:3,overflow:'hidden',alignItems:'center',justifyContent:'center'},photo:{width:56,height:56},initial:{fontSize:22,fontWeight:'800'},body:{paddingHorizontal:12,paddingTop:34,paddingBottom:12,gap:5},nameRow:{flexDirection:'row',alignItems:'center',gap:5},name:{fontSize:16,fontWeight:'800'},verified:{width:16,height:16,borderRadius:8,backgroundColor:'#00AA79',alignItems:'center',justifyContent:'center'},vehicle:{fontSize:13.5},tags:{flexDirection:'row',flexWrap:'wrap',gap:6},tag:{fontSize:11.5,fontWeight:'600',paddingHorizontal:8,paddingVertical:3,borderRadius:10,overflow:'hidden'},cta:{flex:0,minHeight:46,marginTop:6,borderRadius:12},dot:{width:7,height:7,borderRadius:4,backgroundColor:'#00D48F'},
 empty:{alignItems:'center',padding:20,borderRadius:14,gap:10},emptyTitle:{fontSize:16,fontWeight:'700',textAlign:'center'},emptyDescription:{fontSize:13,lineHeight:20,textAlign:'center'},
 modalRoot:{flex:1,justifyContent:'flex-end'},scrim:{...StyleSheet.absoluteFillObject,backgroundColor:'rgba(0,0,0,0.6)'},sheet:{maxHeight:'85%',borderTopLeftRadius:24,borderTopRightRadius:24,paddingHorizontal:18,paddingTop:10,paddingBottom:16},handle:{width:42,height:4,borderRadius:2,alignSelf:'center',marginBottom:4},sheetHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},sectionTitle:{fontSize:16,fontWeight:'700',marginTop:12,marginBottom:10},options:{flexDirection:'row',flexWrap:'wrap',gap:8},option:{width:'48%',minHeight:54,padding:9,borderRadius:12,flexDirection:'row',alignItems:'center',gap:7},filterHint:{flexDirection:'row',alignItems:'center',gap:8,marginVertical:18},apply:{flex:0,marginBottom:8}
});
