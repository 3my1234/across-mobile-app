import * as Location from 'expo-location';
// Android's "turn on location" question is shown only while location is off. Repeated
// background reads (a driver staying online) must not keep bringing it back.
let askedAt=0;
export function noteLocationAsked(){askedAt=Date.now();}
// A device with GPS disabled must not leave the composer/search spinning forever.
export async function currentForegroundLocation(onPermission?:()=>Promise<Location.LocationObject|void>,options?:{accuracy?:Location.Accuracy;timeoutMs?:number;automatic?:boolean}){
 let permissionTimer:ReturnType<typeof setTimeout>|undefined;
 let permission;try{permission=await Promise.race([(async()=>{const existing=await Location.getForegroundPermissionsAsync();return existing.granted?existing:Location.requestForegroundPermissionsAsync();})(),new Promise<never>((_,reject)=>{permissionTimer=setTimeout(()=>reject(Error('Please try again and allow location.')),30000);})]);}finally{if(permissionTimer)clearTimeout(permissionTimer);}
 if(!permission.granted)throw Object.assign(Error('Please allow ATL Xpres to use your location.'),{status:403});
 if(onPermission){const cached=await onPermission();if(cached)return cached;}
 const on=await Location.hasServicesEnabledAsync();
 if(!on&&options?.automatic&&Date.now()-askedAt<30*60*1000)throw Error('We could not find where you are. Turn on location on your phone and try again.');
 if(!on)noteLocationAsked();
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{return await Promise.race([Location.getCurrentPositionAsync({accuracy:options?.accuracy??Location.Accuracy.Balanced,mayShowUserSettingsDialog:!on}),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('We could not find where you are. Turn on location on your phone and try again.')),options?.timeoutMs??12000);})]);}finally{if(timer)clearTimeout(timer);}
}

// Kilometres between where the phone is now and a saved spot, only when location
// is already allowed and switched on. Never asks for permission; null when unknown.
export async function quietDistanceFrom(latitude:number,longitude:number):Promise<number|null>{
 try{
  const permission=await Location.getForegroundPermissionsAsync();if(!permission.granted||!(await Location.hasServicesEnabledAsync()))return null;
  const here=await Location.getLastKnownPositionAsync({maxAge:10*60*1000})||await Promise.race([Location.getCurrentPositionAsync({accuracy:Location.Accuracy.Balanced}),new Promise<null>(resolve=>setTimeout(()=>resolve(null),8000))]);
  if(!here)return null;
  const rad=Math.PI/180,dLat=(here.coords.latitude-latitude)*rad,dLon=(here.coords.longitude-longitude)*rad;
  const a=Math.sin(dLat/2)**2+Math.cos(latitude*rad)*Math.cos(here.coords.latitude*rad)*Math.sin(dLon/2)**2;
  return 6371*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
 }catch{return null;}
}
