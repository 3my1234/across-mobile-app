import {ProviderTierDetails, ProviderTierUsage} from './ProviderTierDetails';
import {tierExplanation, type TierUsage} from './providerTierBenefits';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Alert, AppState, Linking, Pressable, View} from 'react-native';
import {useIAP, type Purchase} from 'expo-iap';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {providerRequest} from './nativeProviderApi';
import {hasPaidProviderAccess, type ProviderAccount} from './nativeProviderPolicy';
import {createPlayPurchaseProcessor, playCatalog, playOffer, type PlayCatalog, type PlayPlan} from './playSubscriptionPolicy';

export function PlayProviderSubscription({token, provider, onChanged}: {token: string; provider: ProviderAccount; onChanged: () => Promise<void>}) {
  const c = useAccountDesign(), [catalog, setCatalog] = useState<PlayCatalog | null>(null), [busy, setBusy] = useState(''), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const alive = useRef(true), action = useRef(false), catalogRef = useRef<PlayCatalog | null>(null), processor = useRef<ReturnType<typeof createPlayPurchaseProcessor> | null>(null);
  const [usage, setUsage] = useState<TierUsage|null>(null);
  const readVersion=useRef(0);
  const onPurchase = useRef<(purchase: Purchase) => void>(() => {});
  const iap = useIAP({onPurchaseSuccess: purchase => onPurchase.current(purchase), onPurchaseError: failure => {
    if (alive.current) {setBusy(''); setNotice(failure.code === 'user-cancelled' ? 'You closed the payment page. If you already paid, tap "Check my payment". If not, you can try again after 15 minutes.' : 'Google Play could not finish the payment. Tap "Check my payment" before you pay again.');}
    action.current = false;
  }});
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => {
      action.current = false;
      if (alive.current) {setBusy(''); setNotice('Google Play is taking long to reply. Tap "Check my payment" before you pay again. If you did not pay, you can try again after 15 minutes.');}
    }, 45000);
    return () => clearTimeout(timer);
  }, [busy]);
  const refresh = useCallback(async () => {
    const version=++readVersion.current;
    const [raw,limits]=await Promise.all([providerRequest(token, '/providers/me/play-billing'),providerRequest(token, '/providers/me/post-policy').catch(()=>null)]);
    const result=playCatalog(raw);
    if (alive.current && version===readVersion.current) {catalogRef.current = result; setCatalog(result); setUsage(limits?.usage||null);}
  }, [token]);
  useEffect(() => {
    alive.current = true;
    processor.current = createPlayPurchaseProcessor(body => providerRequest(token, '/providers/me/play-billing/verify', {method: 'POST', body: JSON.stringify(body)}), purchase => iap.finishTransaction({purchase, isConsumable: false}), async () => {if (alive.current) {await onChanged(); await refresh();}});
    return () => {alive.current = false; readVersion.current++; processor.current = null; catalogRef.current = null;};
  }, [token, provider.id, onChanged, refresh, iap.finishTransaction]);
  onPurchase.current = purchase => {
    const current = catalogRef.current, process = processor.current;
    if (!alive.current || !current || !process) return;
    setBusy('verify'); setError('');
    void Promise.resolve().then(() => process(purchase, current)).then(message => {if (alive.current) setNotice(message);}).catch(() => {if (alive.current) setError('We could not confirm your payment. Tap "Check my payment" or contact Support before you pay again.');}).finally(() => {action.current = false; if (alive.current) setBusy('');});
  };
  useEffect(() => {void refresh().catch(() => {if (alive.current) setError('The plans did not load. Check your internet and try again.');});}, [refresh]);
  const products = iap.fetchProducts, available = iap.getAvailablePurchases;
  useEffect(() => {if (iap.connected && catalog?.items.length) void products({skus: [...new Set(catalog.items.map(plan => plan.product_id))], type: 'subs'}).catch(() => {if (alive.current) setError('The prices did not load.');});}, [iap.connected, catalog?.items.map(plan => plan.product_id).join('|'), products]);
  useEffect(() => {if (iap.connected && catalog) void available().catch(() => {if (alive.current) setError('We could not check your payment. Please try again.');});}, [iap.connected, !!catalog, available]);
  useEffect(() => {
    if (!catalog) return;
    for (const purchase of iap.availablePurchases.slice(0, 10)) {
      if (purchase.store === 'google' && catalog.items.some(plan => plan.product_id === purchase.productId) && (!('obfuscatedAccountIdAndroid' in purchase) || !purchase.obfuscatedAccountIdAndroid || purchase.obfuscatedAccountIdAndroid === catalog.account_id)) onPurchase.current(purchase);
    }
  }, [iap.availablePurchases, catalog?.account_id]);
  const restore = async () => {
    if (action.current) return; action.current = true; setBusy('restore'); setError('');
    try {await refresh(); await available(); if (alive.current) setNotice('We checked Google Play. If you paid, your plan will show here soon.');}
    catch {if (alive.current) setError('We could not finish checking. Your plan is still safe. Check your internet and try again.');}
    finally {action.current = false; if (alive.current) setBusy('');}
  };
  useEffect(() => {const subscription = AppState.addEventListener('change', state => {if (state === 'active' && iap.connected) void restore();}); return () => subscription.remove();}, [iap.connected, refresh, available]);
  const start = (plan: PlayPlan) => {
    const offer = playOffer(plan, iap.subscriptions);
    if (!catalog || plan.purchasable === false || !offer || !iap.connected || action.current || hasPaidProviderAccess(provider)) return;
    Alert.alert('Pay for this plan?', plan.prepaid ? `${plan.name}: ${offer.displayPrice} for ${plan.duration_months} month(s). You pay once. It does not renew by itself.` : `${plan.name}: ${offer.displayPrice} every ${plan.duration_months === 12 ? 'year' : `${plan.duration_months} month(s)`}. Google Play takes the payment again each time until you stop it.`, [{text: 'Cancel', style: 'cancel'}, {text: 'Continue with Google Play', onPress: () => {
      if (action.current) return; action.current = true; setBusy(`${plan.product_id}:${plan.base_plan_id}`); setError('');
      void (async () => {
        const approved = await providerRequest(token, '/providers/me/play-billing/prepare', {method: 'POST', body: JSON.stringify({product_id: plan.product_id, base_plan_id: plan.base_plan_id})});
        if (!alive.current) return;
        if (approved.account_id !== catalog.account_id) throw Error('You changed to another account');
        await iap.requestPurchase({type: 'subs', request: {google: {skus: [plan.product_id], obfuscatedAccountIdAndroid: approved.account_id, subscriptionOffers: [{sku: plan.product_id, offerToken: offer.offerToken}]}}});
        // Completion is event-driven. A resolved request is not payment proof.
      })().catch(() => {action.current = false; if (alive.current) {setBusy(''); setError('The payment did not finish. Tap "Check my payment" before you pay again.');}});
    }}]);
  };
  const chooseTransport = async(role:'driver'|'rider')=>{
    if(action.current)return;action.current=true;setBusy(role);setError('');
    try{await providerRequest(token,'/providers/me/transport-role',{method:'POST',body:JSON.stringify({transport_role:role})});await onChanged();await refresh();}
    catch(failure){if(alive.current)setError(failure instanceof Error?failure.message:'We could not save this. Refresh and try again.');}
    finally{action.current=false;if(alive.current)setBusy('');}
  };
  const button = (label: string, id: string, onPress: () => void, disabled = false) => <Pressable accessibilityRole="button" accessibilityState={{busy: busy === id, disabled: !!busy || disabled}} disabled={!!busy || disabled} onPress={onPress} style={({pressed}) => ({padding: 14, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.soft : c.surface, opacity: disabled ? .5 : 1})}><Text style={{color: c.accent, fontWeight: '700'}}>{label}</Text>{busy === id && <ActivityIndicator/>}</Pressable>;
  return <View style={{gap: 12}}>
    {provider.is_driver && !provider.transport_role && <View style={{padding:14,gap:10,borderRadius:14,borderWidth:1,borderColor:c.line}}><Text style={{fontWeight:'700'}}>What do you use?</Text><Text>This decides the price you will see. A plan you already paid for does not change. To change this later, contact Support.</Text>{(['driver','rider'] as const).map(role=><View key={role}>{button(role==='driver'?'Car - ₦5,000 a month':'Motorcycle - ₦2,500 a month',role,()=>Alert.alert('Is this correct?','You can pay every month, or pay for a year and save money. A plan you already paid for does not change.',[{text:'Cancel',style:'cancel'},{text:'Confirm',onPress:()=>void chooseTransport(role)}]))}</View>)}</View>}

    <Text>Your plan (paid with Google Play)</Text>
    <Text>{hasPaidProviderAccess(provider) ? `Your plan ends ${new Date(provider.subscription!.current_period_end!).toLocaleString()}.` : 'You do not have a paid plan now. You can still see your chats.'}</Text>
    {catalog?.state && <Text>{catalog.auto_renews ? 'Google Play will take the next payment by itself.' : 'Google Play will not take another payment by itself, or this plan has ended.'}</Text>}
    {!!error && <Text accessibilityRole="alert" style={{color: c.danger}}>{error}</Text>}{!!notice && <Text accessibilityLiveRegion="polite">{notice}</Text>}
    {busy === 'verify' && <View style={{gap: 6}}><ActivityIndicator accessibilityLabel="Checking your payment"/><Text>We are checking your payment. Please do not pay again.</Text></View>}
    {button('Check my payment', 'restore', () => void restore(), !iap.connected)}
    {button('Show plans again', 'catalog', () => {void refresh().catch(() => {if (alive.current) setError('The plans did not load. Check your internet and try again.');});})}
    {button('Stop or change payments in Google Play', 'manage', () => {void Linking.openURL('https://play.google.com/store/account/subscriptions?package=com.atlanticexpress.mobile').catch(() => setError('Google Play did not open. Open Play Store, tap your picture, then Payments and subscriptions, then Subscriptions.'));})}
    {!iap.connected && <Text>Connecting to Google Play. To pay here, the app must be installed from the Play Store.</Text>}
    <ProviderTierUsage usage={usage}/><Text style={{fontWeight:"700"}}>See all plans</Text>
    {catalog?.items.map(plan => {let offer; try {offer = playOffer(plan, iap.subscriptions);} catch {offer = null;} return <View key={`${plan.product_id}:${plan.base_plan_id}`} style={{padding: 14, gap: 8, borderRadius: 12, borderWidth: 1, borderColor: c.line}}><Text style={{fontWeight: '700'}}>{plan.name}</Text><Text>{offer ? `${offer.displayPrice} / ${plan.prepaid ? `${plan.duration_months} month(s), prepaid` : plan.duration_months === 12 ? 'year' : 'month'}` : 'The price did not load. Refresh before you pay.'}</Text><ProviderTierDetails plan={plan}/>{plan.amount_ngn !== undefined && <Text>Price each month: NGN {plan.amount_ngn.toLocaleString()}</Text>}{button('Pay with Google Play', `${plan.product_id}:${plan.base_plan_id}`, () => start(plan), plan.purchasable === false || !offer || !iap.connected || hasPaidProviderAccess(provider))}</View>;})}
    {catalog && !catalog.items.length && <Text>There are no plans in Google Play yet. The plan you have is still safe.</Text>}
    <Text>{tierExplanation}</Text><Text>Google Play takes these payments. If you stop, you will not be charged again, and your plan works until its end date. If you paid another way (not Google Play), stop it where you paid or contact Support.</Text>
  </View>;
}
