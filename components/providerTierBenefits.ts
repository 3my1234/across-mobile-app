export type TierBenefits = {post_limit?: number; active_job_limit?: number; max_images: number; max_videos: number; max_video_seconds: number; max_provider_videos?:number; town_hall: boolean; town_hall_room_limit?: number; town_hall_search?: boolean; direct_messaging?: boolean; recommended?: boolean; visibility: string; promotional_weight?: number};
export type TierUsage = {tier_label: string; active_listings_used: number; remaining_active_listings: number; town_hall_rooms_used: number; remaining_town_hall_rooms: number; listing_over_limit: boolean; room_over_limit: boolean; benefits: TierBenefits};
export const tierExplanation = 'Your business must be approved first. Your badge shows which plan you pay for; it is not a promise of trust. Paid plans are shown to more customers, but no plan can promise you customers or sales.';
const visibilityWords: Record<string, string> = {limited: 'Shown to a few customers', basic: 'Shown to some customers', standard: 'Shown to more customers', enhanced: 'Shown to many customers', premium: 'Shown to the most customers (top priority)'};
// Plain-language length: "2 minutes", "90 seconds".
export function videoLength(seconds: number) {
 if (seconds >= 60 && seconds % 60 === 0) return `${seconds / 60} minute${seconds === 60 ? '' : 's'}`;
 return `${seconds} seconds`;
}
export function tierBenefitLines(plan: {listing_limit?: number; post_policy?: TierBenefits}) {
 const policy=plan.post_policy;
 const lines: string[]=[];
 if(Number.isInteger(plan.listing_limit)) lines.push(`Up to ${plan.listing_limit} products and services (counted together)`);
 if(!policy) return lines;
 if(policy.active_job_limit !== undefined) lines.push(`${policy.active_job_limit} job post${policy.active_job_limit === 1 ? "" : "s"} at a time (separate from products and services)`);
 lines.push(`${policy.max_images} photos for each product or service`);
 lines.push(policy.max_videos ? `${policy.max_videos} video${policy.max_videos===1?'':'s'} for each product or service, up to ${videoLength(policy.max_video_seconds)} each${policy.max_provider_videos?` (${policy.max_provider_videos} videos in total)`:''}` : 'No videos');
 if(policy.town_hall) lines.push(policy.town_hall_room_limit === undefined ? 'Town Hall included' : `Answer up to ${policy.town_hall_room_limit} Town Hall requests at the same time`);
 else lines.push('Town Hall not included');
 if(policy.town_hall_search) lines.push('Search Town Hall by category and location');
 if(policy.direct_messaging) lines.push('Chat with customers');
 if(policy.recommended) lines.push('Can appear in "Recommended for you"');
 lines.push(visibilityWords[policy.visibility] || 'Shown to customers');
 return lines;
}
export function tierUsageLines(usage: TierUsage) {
 return [`${usage.tier_label}: you have used ${usage.active_listings_used} of ${usage.benefits.post_limit} product and service places. ${usage.remaining_active_listings} left.`,`Town Hall: you are answering ${usage.town_hall_rooms_used} of ${usage.benefits.town_hall_room_limit} requests. ${usage.remaining_town_hall_rooms} left.`,...(usage.listing_over_limit || usage.room_over_limit ? ['You have more than your plan allows. Everything you already have is kept. To add more, archive some listings, leave some Town Hall requests, or upgrade your plan.'] : []),'Products and services count together, and unfinished drafts count too. Job posts are counted separately (Free, Bronze and Silver: 1 · Diamond: 5 · Gold: 10). A job stops counting when you close it, it is filled, or it ends.'];
}
