import {paced} from './serverPace';
import React,{useEffect,useRef,useState} from 'react';
import {AccessibilityInfo,AppState,Pressable,StyleSheet,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {ResilientImage} from './ResilientImage';
import {ProviderBadge} from './ProviderIdentity';
import {cachedDiscoveryFeed,discoveryFeed,recentDiscoveryFeed,recordDiscovery,type DiscoveryCard} from './discoveryClient';
import {openSponsoredViewer} from './sponsoredViewerHost';
import {SponsoredViewer} from './SponsoredViewer';

// Where the person shops and what "See details" does. The app sets these once, so a strip
// can sit on any page (Chats, the business Overview) without passing them down.
export type AdMarket={country:string;state?:string;city?:string};
let market:AdMarket={country:'NG'},details:(card:DiscoveryCard)=>void=()=>{};
const listeners=new Set<()=>void>();
export function setAdMarket(next:AdMarket){if(next.country===market.country&&(next.state||'')===(market.state||'')&&(next.city||'')===(market.city||''))return;market=next;listeners.forEach(listener=>listener());}
export function setAdDetails(handler:(card:DiscoveryCard)=>void){details=handler;}
export const adMarket=()=>market;
function useAdMarket(){const [value,setValue]=useState(market);useEffect(()=>{const listener=()=>setValue(market);listeners.add(listener);listener();return()=>{listeners.delete(listener);};},[]);return value;}

export function stripPrice(card:DiscoveryCard){
 return card.price===null||card.price_mode==='quote'?'Ask for price':`${card.price_mode==='from'?'From ':''}${card.currency==='NGN'?'₦':card.currency+' '}${Number(card.price).toLocaleString('en-NG')}`;
}
// Paid adverts for this place, from the same request (and phone copy) the carousel uses.
export function usePromotedCards(owner:string|null,kind:'product'|'service'|undefined,search='',active=true){
 const place=useAdMarket(),context={owner,country:place.country,state:place.state,city:place.city,search,kind};
 const key=JSON.stringify(context);
 const [cards,setCards]=useState<DiscoveryCard[]>(()=>(cachedDiscoveryFeed(context)||recentDiscoveryFeed(context))?.promoted||[]);
 useEffect(()=>{
  if(!active)return;
  let alive=true;const ready=cachedDiscoveryFeed(context)||recentDiscoveryFeed(context);if(ready)setCards(ready.promoted);
  const load=()=>{void discoveryFeed(context).then(feed=>{if(alive)setCards(feed.promoted.filter(card=>card.placement==='promoted'));}).catch(()=>{/* keep what is shown */});};
  load();const timer=setInterval(paced(load),120000);
  return()=>{alive=false;clearInterval(timer);};
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[key,active]);
 return cards;
}

// One slim line, like "Sponsored · 2 of 6 · Bulk t-shirts · baze ltd · ₦3,000 ›", that turns
// to the next advert every few seconds. It stays on screen where the big carousel has
// scrolled away (Home, Services) and on pages without one (Chats, business Overview).
// Tapping opens the full-screen adverts, starting at the one shown.
export function SponsoredStrip({owner,kind,search='',active=true,standalone=false,cards:given}:{owner:string|null;kind?:'product'|'service';search?:string;active?:boolean;standalone?:boolean;cards?:DiscoveryCard[]}) {
 const c=useAccountDesign(),loaded=usePromotedCards(owner,kind,search,active&&!given),cards=given||loaded;
 const [index,setIndex]=useState(0),[open,setOpen]=useState<DiscoveryCard|null>(null),[reduce,setReduce]=useState(true);
 const shownAt=useRef(0);
 useEffect(()=>{let alive=true;void AccessibilityInfo.isReduceMotionEnabled().then(value=>{if(alive)setReduce(value);}).catch(()=>{});const motion=AccessibilityInfo.addEventListener('reduceMotionChanged',setReduce);return()=>{alive=false;motion.remove();};},[]);
 const count=cards.length,card=count?cards[index%count]:null;
 // Turn to the next advert every 5 seconds while on screen (not when motion is reduced).
 useEffect(()=>{
  if(!active||open||count<2||reduce)return;
  const timer=setInterval(()=>{if(AppState.currentState==='active')setIndex(value=>(value+1)%count);},5000);
  return()=>clearInterval(timer);
 },[active,open,count,reduce]);
 // An advert counts as seen once it has been on screen for a second.
 useEffect(()=>{
  if(!card||!active||open)return;
  shownAt.current=Date.now();
  return()=>{const ms=Date.now()-shownAt.current;if(ms>=1000&&AppState.currentState==='active')recordDiscovery(card,'impression',ms);};
 },[card,active,open]);
 if(!card)return null;
 const name=card.provider_identity?.name||card.provider_name||'';
 const tap=()=>{
  recordDiscovery(card,'click');
  const ordered=[card,...cards.filter(item=>item!==card)];
  if(standalone){setOpen(card);return;}
  openSponsoredViewer({owner,cards:ordered,selected:card,market:{...market,search},onDetails:details});
 };
 return <>
  <Pressable accessibilityRole="button" accessibilityLabel={`Sponsored, ${index%count+1} of ${count}: ${card.title}${name?', by '+name:''}, ${stripPrice(card)}. Opens the advert`} onPress={tap} style={[styles.strip,{backgroundColor:c.soft,borderColor:c.accent}]}>
   <ResilientImage uri={card.image_urls[0]||''} style={styles.thumb} resizeMode="cover"/>
   <Text style={[styles.pill,{backgroundColor:c.accent,color:c.dark?'#08261D':'#FFFFFF'}]}>Sponsored</Text>
   {count>1&&<Text style={{fontSize:11,color:c.muted}}>{index%count+1} of {count}</Text>}
   <Text numberOfLines={1} style={{flex:1,fontSize:12.5,fontWeight:'700',color:c.text}}>{card.title}{name?<Text style={{fontWeight:'400',color:c.muted}}> · {name}</Text>:null}<Text style={{color:c.accent}}> · {stripPrice(card)}</Text></Text>
   {card.provider_identity&&<ProviderBadge identity={card.provider_identity} size={13}/>}
   <Ionicons name="chevron-forward" size={16} color={c.muted}/>
  </Pressable>
  {standalone&&open&&<SponsoredViewer cards={[open,...cards.filter(item=>item!==open)]} selected={open} token={owner} active market={{...market,search}} onClose={()=>setOpen(null)} onDetails={item=>{setOpen(null);details(item);}}/>}
 </>;
}
const styles=StyleSheet.create({
 strip:{flexDirection:'row',alignItems:'center',gap:7,marginHorizontal:10,marginVertical:5,paddingVertical:5,paddingHorizontal:6,borderRadius:12,borderWidth:1,minHeight:44},
 thumb:{width:32,height:32,borderRadius:7},
 pill:{fontSize:10,lineHeight:14,fontWeight:'800',paddingHorizontal:5,paddingVertical:1,borderRadius:5,overflow:'hidden'},
});

// Paid product adverts placed among the products, one after every few rows, as tiles that
// look like the rest but carry a green edge and a "Sponsored" tag.
export type GridItem=import('./types').Product&{ad?:DiscoveryCard;slot?:string};
export function adProduct(card:DiscoveryCard,slot:string):GridItem{
 return {id:card.id,title:card.title,description:'',image_urls:card.image_urls,category_path:card.categories||[],price:Number(card.price||0),compare_at_price:Number(card.compare_at_price||0)||undefined,currency:card.currency,provider_identity:card.provider_identity,provider_name:card.provider_name,average_rating:0,review_count:0,ad:card,slot} as unknown as GridItem;
}
export function mixAds<T>(items:T[],ads:DiscoveryCard[],every:number,toItem:(card:DiscoveryCard,slot:string)=>T):T[]{
 const usable=ads.filter(card=>card.placement==='promoted');
 if(!usable.length||items.length<every)return items;
 const out:T[]=[];let shown=0;
 items.forEach((item,i)=>{out.push(item);if((i+1)%every===0&&i<items.length-1){const card=usable[shown%usable.length];out.push(toItem(card,`ad:${card.kind}:${card.id}:${shown}`));shown++;}});
 return out;
}
