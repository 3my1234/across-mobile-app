import type {ConversationFlights,ProviderMessage} from './ProviderConversation';

// In the shared inbox the listing is known from the chat itself: the newest flight request.
export function flightContext(messages:ProviderMessage[],role:'customer'|'provider',refresh:()=>void):ConversationFlights|undefined {
 const last=[...messages].reverse().find(message=>message.flight_request);
 if(!last)return undefined;
 return {role,listingID:last.context?.listing_id,title:last.context?.title,onSent:()=>refresh()};
}
