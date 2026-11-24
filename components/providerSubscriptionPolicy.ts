import type {TierBenefits} from "./providerTierBenefits";
export type ProviderPlan = {id: string; code?: string; badge_tier?: string; name: string; amount_ngn: number; card_available?: boolean; description?: string; listing_limit?: number; post_policy?: TierBenefits; period_prices?: {duration_months: number; amount_ngn: number}[]};
export type PendingProviderCheckout = {provider_id: string; tx_ref?: string; checkout_link?: string; payment_method?: 'card' | 'banktransfer'; created_at: string};
const uuid = (value: string) => /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
export function providerCheckoutPayload(plan: ProviderPlan, months: number, method: string, redirect: string) {
  if (!uuid(plan.id) || !Number.isFinite(plan.amount_ngn) || plan.amount_ngn <= 0 || ![1, 3, 6, 12].includes(months) || !['card', 'banktransfer'].includes(method) || method === 'card' && ![1, 12].includes(months) || providerPeriodPrice(plan, months) === undefined) throw Error('Choose a plan, how to pay, and for how long. Refresh to see the latest prices.');
  if (redirect !== 'across://providers/subscription') throw Error('Something went wrong with the payment page. Please try again.');
  if (months === 1 && method === 'card' && plan.card_available === false) throw Error('You cannot pay by card every month for this plan. Choose bank transfer, or refresh.');
  return {plan_id: plan.id, duration_months: months, payment_method: method, redirect_url: redirect};
}
export function providerCheckoutLink(raw: string) {
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !['checkout.flutterwave.com', 'flutterwave.com'].includes(url.hostname)) throw Error('We could not open the payment page safely. Tap "Check my payment" before you try again.');
  return url.href;
}
export function pendingProviderCheckout(raw: string | null, providerID: string): PendingProviderCheckout | null {
  if (!raw) return null;
  const item = JSON.parse(raw);
  if (item.provider_id !== providerID || !uuid(providerID) || !Number.isFinite(Date.parse(item.created_at))) throw Error('We could not check your last payment. Tap "Check my payment" before you start again.');
  if (item.tx_ref && (typeof item.tx_ref !== 'string' || !item.tx_ref.startsWith('PROVIDER-') || !uuid(item.tx_ref.slice(9)))) throw Error('There is a problem with your last payment. Contact Support before you pay again.');
  if (item.checkout_link) providerCheckoutLink(item.checkout_link);
  if (item.payment_method !== undefined && !['card', 'banktransfer'].includes(item.payment_method)) throw Error('There is a problem with your last payment. Tap "Check my payment" before you start again.');
  return item;
}
export function providerPaymentReturn(raw: string, pending: PendingProviderCheckout) {
  const url = new URL(raw);
  if (!isProviderSubscriptionReturn(raw) || !pending.tx_ref) throw Error('This does not match the payment you started. Tap "Check my payment".');
  const ref = url.searchParams.get('tx_ref');
  if (ref && ref !== pending.tx_ref) throw Error('This does not match the payment you started. Tap "Check my payment".');
  const transaction = url.searchParams.get('transaction_id') || '';
  if (transaction && !/^\d{1,30}$/.test(transaction)) throw Error('There is a problem with this payment. Tap "Check my payment".');
  // A callback status never grants access. The Go API verifies amount/currency,
  // ownership/reference and transaction identity before applying paid access.
  return {tx_ref: pending.tx_ref, transaction_id: transaction};
}
export function isProviderSubscriptionReturn(raw: string) {
  try {const url = new URL(raw); return url.protocol === 'across:' && url.hostname === 'providers' && url.pathname === '/subscription' && !url.username && !url.password && !url.port;}
  catch {return false;}
}
export function providerPeriodPrice(plan: ProviderPlan, months: number) {
  const amount = months === 1 ? plan.amount_ngn : plan.period_prices?.find(price => price.duration_months === months)?.amount_ngn;
  return Number.isFinite(amount) && amount! > 0 ? amount : undefined;
}

export function transportPlanAllowed(provider: {is_driver?:boolean;transport_role?:string}, plan:ProviderPlan) {
 if(!provider.is_driver) return true;
 return provider.transport_role === 'driver' ? plan.code === 'provider-business' && plan.amount_ngn === 5000 : provider.transport_role === 'rider' ? plan.code === 'provider-growth' && plan.amount_ngn === 2500 : false;
}
