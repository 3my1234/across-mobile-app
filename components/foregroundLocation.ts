import * as Location from 'expo-location';
// Android's "turn on location" question is shown only while location is off. Repeated
// background reads (a driver staying online) must not keep bringing it back.
let askedAt=0;
export function noteLocationAsked(){askedAt=Date.now();}
// A device with GPS disabled must not leave the composer/search spinning forever.
export async function currentForegroundLocation(onPermission?:()=>Promise<Location.LocationObject|void>,options?:{accuracy?:Location.Accuracy;timeoutMs?:number;automatic?:boolean}){
 let permissionTimer:ReturnType<typeof setTimeout>|undefined;
 let permission;try{permission=await Promise.race([(async()=>{const existing=await Location.getForegroundPermissionsAsync();return existing.granted?existing:Location.requestForegroundPermissionsAsync();})(),new Promise<never>((_,reject)=>{permissionTimer=setTimeout(()=>reject(Error('Please try again and allow location.')),30000);})]);}finally{if(permissionTimer)clearTimeout(permissionTimer);}
 if(!permission.granted)throw Object.assign(Error('Please allow ATL Xpress to use your location.'),{status:403});
 if(onPermission){const cached=await onPermission();if(cached)return cached;}
 const on=await Location.hasServicesEnabledAsync();
 if(!on&&options?.automatic&&Date.now()-askedAt<30*60*1000)throw Error('We could not find where you are. Turn on location on your phone and try again.');
 if(!on)noteLocationAsked();
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{return await Promise.race([Location.getCurrentPositionAsync({accuracy:options?.accuracy??Location.Accuracy.Balanced,mayShowUserSettingsDialog:!on}),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('We could not find where you are. Turn on location on your phone and try again.')),options?.timeoutMs??12000);})]);}finally{if(timer)clearTimeout(timer);}
}
