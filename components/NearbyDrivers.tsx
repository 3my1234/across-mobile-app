import React,{useEffect,useRef,useState} from 'react';
import {View,Pressable,FlatList,AppState,ActivityIndicator,Modal,ScrollView,StyleSheet,Alert} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';
import {currentForegroundLocation} from './foregroundLocation';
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
import {DriverVehicle,distanceText,vehicleSummary} from './driverVehicle';
type Pin={latitude:number;longitude:number};
type Driver={id:string;title:string;transport_kind?:TransportKind;provider_identity?:ProviderIdentityData;distance_km:number;distance_approximate?:boolean;vehicle?:DriverVehicle|null;vehicle_status?:'approved'|'pending'|'rejected'|'missing';face_photo_url?:string;vehicle_photo_url?:string;location_age_seconds:number;fresh_for_seconds:number;freshUntil:number;received:number};
const transports=[['all','All transport','car-outline'],['passenger','Car drivers (carry people)','car-sport-outline'],['courier','Motorcycle riders (deliver items)','bicycle-outline'],['delivery','Other delivery','cube-outline']] as const;
export function NearbyDrivers({token,onClose,onOpen,active=true}:{token:string;active?:boolean;onClose:()=>void;onOpen:(id:string)=>void}){
 const [items,setItems]=useState<Driver[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[checked,setChecked]=useState(false),[foreground,setForeground]=useState(AppState.currentState==='active');
 const [pickup,setPickup]=useState<Pin|null>(null),[map,setMap]=useState(false),[kind,setKind]=useState<TransportKind>('all'),[radius,setRadius]=useState(10),[reload,setReload]=useState(0),[now,setNow]=useState(Date.now());
 const [filters,setFilters]=useState(false),[draftKind,setDraftKind]=useState<TransportKind>('all'),[draftRadius,setDraftRadius]=useState(10);
 const [safetyDriver,setSafetyDriver]=useState<Driver|null>(null);
 useEffect(()=>{setSafetyDriver(null);},[token]);
 const screenActive=useRef(active);screenActive.current=active;
 const actor=useRef(token),gps=useRef(''),gpsSequence=useRef(0),pickupMode=useRef<'gps'|'manual'>('gps');actor.current=token;const theme=useTheme();
 async function locate(){if(!screenActive.current||gps.current===token)return;pickupMode.current='gps';gps.current=token;const owner=token,version=++gpsSequence.current;setPickup(null);setItems([]);setChecked(false);setBusy(false);setError('');try{const p=await currentForegroundLocation(undefined,{accuracy:Location.Accuracy.High,timeoutMs:15000});if(screenActive.current&&actor.current===owner&&version===gpsSequence.current&&AppState.currentState==='active'){setPickup({latitude:p.coords.latitude,longitude:p.coords.longitude});setReload(n=>n+1);}}catch(e){if(actor.current===owner&&version===gpsSequence.current)setError('We could not find where you are. Choose your pickup place on the map.');}finally{if(version===gpsSequence.current&&gps.current===owner)gps.current='';}}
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
 useEffect(()=>{if(!active)return;const listener=AppState.addEventListener('change',state=>{if(!screenActive.current)return;setSafetyDriver(null);setMap(false);setFilters(false);setForeground(state==='active');setItems([]);setChecked(false);setBusy(false);gpsSequence.current++;gps.current='';if(pickupMode.current==='gps'){setPickup(null);if(state==='active')void locate();}else if(state==='active')setReload(n=>n+1);});return()=>listener.remove();},[token,active]);
 useEffect(()=>{if(!active||!foreground)return;setNow(Date.now());const tick=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(tick);},[active,foreground]);
 const colors={text:theme.dark?'#F0F8F4':'#14231E',surface:theme.dark?'#101614':'#FFFFFF',panel:theme.dark?'#13251C':'#E8F6EF',border:theme.dark?'#2A3630':'#C5DED2',muted:theme.dark?'#AFC5BB':'#50695D',accent:theme.dark?'#50E3AF':'#007C55',background:theme.dark?'#060A08':'#F3F8F5'};
 const visible=active&&foreground?items.filter(item=>item.freshUntil>now):[];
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
  <View style={[styles.pickup,{backgroundColor:colors.panel}]}>
   <View style={styles.pickupLabel}><Ionicons name="location" size={18} color={colors.accent}/><View style={styles.flex}><Text style={styles.bold}>{pickup?'Your pickup place':'Choose your pickup place'}</Text><Text style={[styles.caption,{color:colors.muted}]}>{pickup?'The closest ones show first.':'Use where you are now, or choose a place.'}</Text></View></View>
   <View style={styles.controls}>
    <Pressable accessibilityRole="button" onPress={()=>void locate()} style={[styles.control,styles.primary]}><Ionicons name="navigate" size={17} color="#FFFFFF"/><Text style={styles.primaryText}>Use where I am now</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Choose pickup place on the map" onPress={()=>setMap(true)} style={[styles.control,styles.outline,outline]}><Ionicons name="map-outline" size={17} color={colors.accent}/><Text style={styles.controlText}>Choose on map</Text></Pressable>
   </View>
  </View>
  <View style={styles.toolbar}>
   <Pressable accessibilityRole="button" accessibilityLabel={`Transport filter: ${selected[1]}`} accessibilityState={{expanded:filters}} onPress={openFilters} style={[styles.filterControl,styles.outline,outline,{flex:1.4}]}><Ionicons name={selected[2]} size={18} color={colors.accent}/><Text numberOfLines={1} style={[styles.controlText,styles.flex]}>{selected[1]}</Text><Ionicons name="chevron-down" size={14} color={colors.muted}/></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel={`How far?: ${radius} kilometres`} accessibilityState={{expanded:filters}} onPress={openFilters} style={[styles.filterControl,styles.outline,outline,{flex:1}]}><Ionicons name="location-outline" size={18} color={colors.accent}/><Text style={[styles.controlText,styles.flex]}>{radius} km</Text><Ionicons name="chevron-down" size={14} color={colors.muted}/></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel="Refresh nearby drivers" accessibilityState={{disabled:busy||!pickup,busy}} onPress={()=>setReload(n=>n+1)} disabled={busy||!pickup} style={[styles.iconButton,styles.outline,outline,{opacity:!pickup?0.5:1}]}>{busy?<ActivityIndicator size="small" color={colors.accent}/>:<Ionicons name="refresh" size={21} color={colors.accent}/>}</Pressable>
  </View>
  <View style={styles.resultsHeading}><Text accessibilityRole="header" style={styles.resultsTitle}>Drivers near you</Text><Text style={[styles.caption,{color:colors.muted}]}>{busy?'Updating...':`${visible.length} available`}</Text></View>
  {!!error&&<Text accessibilityRole="alert" style={[styles.error,{color:theme.dark?'#FFB4A9':'#AC2920'}]}>{error}</Text>}
  <FlatList data={visible} keyExtractor={item=>item.id} contentContainerStyle={styles.list}
   ListEmptyComponent={<View style={[styles.empty,{backgroundColor:colors.surface}]}><Ionicons name="location-outline" size={30} color={colors.accent}/><Text style={styles.emptyTitle}>{checked?'No drivers near you now':busy?'Finding drivers near you...':'Choose your pickup place'}</Text><Text style={[styles.emptyDescription,{color:colors.muted}]}>{checked?'Try a longer distance or another type. You can also look in Services or ask in Town Hall.':'Choose your pickup place to see drivers near you.'}</Text><Pressable accessibilityRole="button" onPress={onClose} style={[styles.control,styles.outline,outline]}><Text style={styles.controlText}>See services</Text></Pressable></View>}
   renderItem={({item})=>{
    const identity=item.provider_identity,name=identity?.name||item.title;
    const label=transports.find(([value])=>value===item.transport_kind)?.[1];
    const serviceLabel=item.transport_kind==='passenger'?'Passenger driver':item.transport_kind==='courier'?'Motorcycle courier':label||item.title;
    const distance=distanceText(item.distance_km,item.distance_approximate!==false);
    const vehicle=item.vehicle?vehicleSummary(item.vehicle):item.vehicle_status==='pending'?'Vehicle details being checked':'Vehicle details not given yet';
    const face=item.face_photo_url||identity?.avatar_url||'';
    return <View style={[styles.driver,{backgroundColor:colors.surface}]}>
     <Pressable accessibilityRole="button" accessibilityLabel={`View nearby provider ${name}`} onPress={()=>{if(item.freshUntil>Date.now())setSafetyDriver(item);else setReload(n=>n+1);}} style={styles.driverDetails}>
      <View style={styles.photos}>
       <View style={styles.avatarWrap}>
        <View accessible accessibilityLabel={`Face of ${name}`} style={[styles.avatar,{backgroundColor:colors.panel}]}>{face?<ResilientImage uri={face} fallbackUri="" contentFit="cover" cachePolicy="memory" style={styles.photo}/>:<Text style={[styles.initial,{color:colors.accent}]}>{name.trim().slice(0,1).toUpperCase()}</Text>}</View>
        {identity?.verified&&<View style={[styles.verified,{borderColor:colors.surface}]}><Ionicons name="checkmark" size={10} color="#FFFFFF"/></View>}
       </View>
       <View accessible accessibilityLabel={item.vehicle_photo_url?`Vehicle of ${name}`:'No vehicle photo'} style={[styles.car,{backgroundColor:colors.panel}]}>{item.vehicle_photo_url?<ResilientImage uri={item.vehicle_photo_url} fallbackUri="" contentFit="cover" cachePolicy="memory" style={styles.carPhoto}/>:<Ionicons name={item.transport_kind==='courier'?'bicycle-outline':'car-outline'} size={24} color={colors.muted}/>}</View>
      </View>
      <View style={styles.flex}><View style={{flexDirection:'row',alignItems:'center',gap:6}}><Text numberOfLines={1} style={[styles.bold,{flexShrink:1}]}>{name}</Text>{identity&&<ProviderBadge identity={identity}/>}</View><Text numberOfLines={2} style={[styles.caption,{color:item.vehicle?colors.text:colors.muted,fontWeight:item.vehicle?'600':'400'}]}>{vehicle}</Text>{item.vehicle&&<Text numberOfLines={1} style={[styles.plate,{borderColor:colors.border}]}>{item.vehicle.plate_number}</Text>}<Text numberOfLines={1} style={[styles.caption,{color:colors.muted}]}>{serviceLabel}</Text><View style={styles.distance}><Ionicons name="location-outline" size={12} color={colors.muted}/><Text numberOfLines={1} style={[styles.caption,{color:colors.muted}]}>{distance}</Text></View></View>
     </Pressable>
     <View style={styles.driverAction}><Pressable accessibilityRole="button" accessibilityLabel={`View service and message ${name}`} onPress={()=>openDriver(item)} style={[styles.message,styles.outline,{borderColor:colors.accent}]}><Ionicons name="chatbubble-ellipses-outline" size={15} color={colors.accent}/><Text style={[styles.controlText,{color:colors.accent}]}>See and chat</Text></Pressable><View accessible accessibilityLabel={`Available nearby${identity?.verified?', approved':''}`} style={styles.available}><View style={styles.dot}/><Text style={[styles.caption,{color:colors.muted}]}>Available</Text></View></View>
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
 heading:{flexDirection:'row',alignItems:'center',gap:4,minHeight:44},back:{minHeight:48,flexDirection:'row',alignItems:'center',paddingRight:6},title:{flex:1,fontSize:17,fontWeight:'800'},iconButton:{width:44,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:12},
 pickup:{padding:8,borderRadius:12,gap:5},pickupLabel:{flexDirection:'row',alignItems:'center',gap:6},controls:{flexDirection:'row',gap:8},control:{flex:1,minHeight:44,paddingHorizontal:7,paddingVertical:6,borderRadius:11,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6},controlText:{fontSize:12,fontWeight:'600',flexShrink:1},primary:{backgroundColor:'#00875E'},primaryText:{color:'#FFFFFF',fontSize:12,fontWeight:'700',flexShrink:1},outline:{borderWidth:1},
 toolbar:{flexDirection:'row',gap:6,marginTop:6},filterControl:{minHeight:44,paddingHorizontal:7,borderRadius:11,flexDirection:'row',alignItems:'center',gap:6},resultsHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingVertical:8},resultsTitle:{fontSize:19,fontWeight:'800'},error:{fontSize:12,marginBottom:8},list:{paddingBottom:16},
 driver:{flexDirection:'row',alignItems:'center',borderRadius:14,padding:10,marginBottom:8,gap:10,minHeight:82},driverDetails:{flex:1,minWidth:0,minHeight:60,flexDirection:'row',alignItems:'center',gap:10},photos:{flexDirection:'row',gap:6},car:{width:64,height:48,borderRadius:10,overflow:'hidden',alignItems:'center',justifyContent:'center'},carPhoto:{width:64,height:48},plate:{alignSelf:'flex-start',fontSize:12,fontWeight:'800',letterSpacing:1,borderWidth:1,borderRadius:5,paddingHorizontal:5,marginVertical:2},avatarWrap:{width:48,height:48},avatar:{width:48,height:48,borderRadius:24,overflow:'hidden',alignItems:'center',justifyContent:'center'},photo:{width:48,height:48},initial:{fontSize:22,fontWeight:'800'},verified:{position:'absolute',right:-1,top:-2,width:18,height:18,borderRadius:9,borderWidth:2,backgroundColor:'#00875E',alignItems:'center',justifyContent:'center'},distance:{flexDirection:'row',alignItems:'center',gap:3},driverAction:{alignItems:'flex-end',gap:2},message:{minHeight:48,borderRadius:11,paddingHorizontal:9,flexDirection:'row',alignItems:'center',gap:5},available:{flexDirection:'row',alignItems:'center',gap:5},dot:{width:7,height:7,borderRadius:4,backgroundColor:'#00AA79'},
 empty:{alignItems:'center',padding:20,borderRadius:14,gap:10},emptyTitle:{fontSize:16,fontWeight:'700',textAlign:'center'},emptyDescription:{fontSize:13,lineHeight:20,textAlign:'center'},
 modalRoot:{flex:1,justifyContent:'flex-end'},scrim:{...StyleSheet.absoluteFillObject,backgroundColor:'rgba(0,0,0,0.6)'},sheet:{maxHeight:'85%',borderTopLeftRadius:24,borderTopRightRadius:24,paddingHorizontal:18,paddingTop:10,paddingBottom:16},handle:{width:42,height:4,borderRadius:2,alignSelf:'center',marginBottom:4},sheetHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},sectionTitle:{fontSize:16,fontWeight:'700',marginTop:12,marginBottom:10},options:{flexDirection:'row',flexWrap:'wrap',gap:8},option:{width:'48%',minHeight:54,padding:9,borderRadius:12,flexDirection:'row',alignItems:'center',gap:7},filterHint:{flexDirection:'row',alignItems:'center',gap:8,marginVertical:18},apply:{flex:0,marginBottom:8}
});
