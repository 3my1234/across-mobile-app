import type {TierBenefits} from "./providerTierBenefits";
import type {ProductSubscription, Purchase} from 'expo-iap';

export type PlayPlan = {listing_limit?: number; amount_ngn?: number; post_policy?: TierBenefits; product_id: string; base_plan_id: string; plan_id: string; name: string; duration_months: number; amount_minor: number; purchasable?: boolean; prepaid?: boolean};
export type PlayCatalog = {account_id: string; items: PlayPlan[]; status: string; state: string; expires_at?: string; auto_renews: boolean; needs_acknowledgement: boolean};
const sku = /^[a-z0-9][a-z0-9._-]{0,199}$/;
export function playCatalog(value: unknown): PlayCatalog {
  const item = value as PlayCatalog;
  if (!item || !/^[a-f0-9]{64}$/.test(item.account_id) || !Array.isArray(item.items) || item.items.length > 100) throw Error('The plans did not load.');
  const seen = new Set<string>();
  for (const plan of item.items) {
    const key = `${plan.product_id}:${plan.base_plan_id}`;
    if (!sku.test(plan.product_id) || !sku.test(plan.base_plan_id) || typeof plan.name !== 'string' || ![1, 3, 6, 12].includes(plan.duration_months) || !Number.isSafeInteger(plan.amount_minor) || plan.amount_minor <= 0 || seen.has(key)) throw Error('The plans did not load.');
    seen.add(key);
  }
  return item;
}

// Display and select only the actual Play price/offer matching the server's
// approved base plan. No trial, introductory offer or guessed fallback price.
export function playOffer(plan: PlayPlan, products: ProductSubscription[]) {
  const product = products.find(value => value.platform === 'android' && value.id === plan.product_id);
  if (!product || product.platform !== 'android') return null;
  const offers = product.subscriptionOfferDetailsAndroid.filter(value => value.basePlanId === plan.base_plan_id && !value.offerId);
  if (offers.length !== 1) return null;
  const offer = offers[0], phases = offer.pricingPhases.pricingPhaseList;
  if (phases.length !== 1) return null;
  const price = phases[0];
  const periods = plan.duration_months === 12 ? ['P1Y', 'P12M'] : [`P${plan.duration_months}M`];
  if (!/^[0-9]{1,20}$/.test(price.priceAmountMicros) || price.priceCurrencyCode !== 'NGN' || !periods.includes(price.billingPeriod) || price.recurrenceMode !== (plan.prepaid ? 3 : 1) || BigInt(price.priceAmountMicros) !== BigInt(plan.amount_minor) * 10000n || !offer.offerToken || !price.formattedPrice) return null;
  return {offerToken: offer.offerToken, displayPrice: price.formattedPrice};
}

export function playPurchasePayload(purchase: Purchase, catalog: PlayCatalog) {
  if (purchase.store !== 'google' || purchase.platform !== 'android' || !purchase.purchaseToken || purchase.purchaseToken.length < 16 || purchase.purchaseToken.length > 4096 || /[\r\n\x00]/.test(purchase.purchaseToken)) throw Error('Tap "Check my payment" before you pay again.');
  if ('obfuscatedAccountIdAndroid' in purchase && purchase.obfuscatedAccountIdAndroid && purchase.obfuscatedAccountIdAndroid !== catalog.account_id) throw Error('This payment belongs to another account.');
  const plans = catalog.items.filter(plan => plan.product_id === purchase.productId && (!purchase.currentPlanId || plan.base_plan_id === purchase.currentPlanId));
  if (plans.length !== 1) throw Error('We need to check this payment. Tap "Check my payment" or contact Support.');
  return {purchase_token: purchase.purchaseToken, product_id: plans[0].product_id, base_plan_id: plans[0].base_plan_id};
}

type Confirmation = {active: boolean; pending: boolean; needs_acknowledgement: boolean; expires_at: string; refund_state?: 'requested' | 'confirmed'};
export function createPlayPurchaseProcessor(verify: (body: ReturnType<typeof playPurchasePayload>) => Promise<Confirmation>, finish: (purchase: Purchase) => Promise<void>, changed: () => Promise<void>) {
  const flights = new Map<string, Promise<string>>();
  return (purchase: Purchase, catalog: PlayCatalog): Promise<string> => {
    const payload = playPurchasePayload(purchase, catalog), previous = flights.get(payload.purchase_token);
    if (previous) return previous;
    const flight = (async () => {
      const result = await verify(payload);
      if (result.refund_state) return result.refund_state === 'confirmed' ? 'You paid twice, so Google Play has returned the extra money. Your plan has not changed.' : 'You paid twice. We have asked Google Play to return the extra money and are waiting for a reply. Your plan has not changed.';
      if (typeof result.active !== 'boolean' || typeof result.pending !== 'boolean' || typeof result.needs_acknowledgement !== 'boolean' || result.active && result.pending) throw Error('Tap "Check my payment" to finish this.');
      // Local purchase callbacks never grant access or acknowledge an unpaid
      // purchase. The backend must have committed and acknowledged it first.
      if (result.pending) return 'Google Play is still working on your payment. Do not pay again. Tap "Check my payment" later.';
      if (!result.active) {await changed(); return 'This payment is not active now. Open Google Play to see why.';}
      // The server decides activity. A phone clock must not reject a payment
      // that the verified server already committed and acknowledged.
      if (!Number.isFinite(Date.parse(result.expires_at))) throw Error('We need to check again. Tap "Check my payment" before you pay again.');
      await changed();
      if (result.needs_acknowledgement) return 'We got your payment and are finishing up. Tap "Check my payment" before you pay again.';
      await finish(purchase);
      return 'Payment received. Your plan is now active.';
    })().finally(() => flights.delete(payload.purchase_token));
    flights.set(payload.purchase_token, flight);
    return flight;
  };
}
