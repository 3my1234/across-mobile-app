import React,{useEffect,useState} from 'react';
import {SponsoredViewer} from './SponsoredViewer';
import type {DiscoveryCard} from './discoveryClient';

// The full-screen advert viewer (and the chat opened from it) is drawn once, at the top of
// the app, instead of inside the list that showed the advert. On the Services tab that list
// is redrawn when services refresh or load, which used to close the viewer and its chat
// in the middle of a message. Now only the person (or a tapped notification) closes it.
export type SponsoredViewerRequest={owner:string|null;cards:DiscoveryCard[];selected:DiscoveryCard;market:{country:string;state?:string;city?:string;search?:string};onDetails:(card:DiscoveryCard)=>void;onClosed?:()=>void};

let current:SponsoredViewerRequest|null=null,opened=0;
const listeners=new Set<()=>void>();
const emit=()=>listeners.forEach(listener=>listener());

export function openSponsoredViewer(request:SponsoredViewerRequest){const previous=current;current=request;opened++;if(previous&&previous!==request)previous.onClosed?.();emit();}
export function closeSponsoredViewer(){const previous=current;if(!previous)return;current=null;previous.onClosed?.();emit();}
export const sponsoredViewerOpen=()=>!!current;

export function SponsoredViewerHost({token,active,onOpenSaved}:{token:string|null;active:boolean;onOpenSaved?:()=>void}){
 const [state,setState]=useState({request:current,opened});
 useEffect(()=>{const listener=()=>setState({request:current,opened});listeners.add(listener);listener();return()=>{listeners.delete(listener);};},[]);
 const request=state.request;
 // Signing out or switching account closes an advert opened by the earlier account.
 useEffect(()=>{if(request&&request.owner!==token)closeSponsoredViewer();},[request,token]);
 if(!request||request.owner!==token)return null;
 return <SponsoredViewer key={state.opened} market={request.market} cards={request.cards} selected={request.selected} token={request.owner} active={active} onClose={closeSponsoredViewer} onOpenSaved={onOpenSaved} onDetails={request.onDetails}/>;
}
