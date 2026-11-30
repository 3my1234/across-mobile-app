import {ProviderTierUsage} from './ProviderTierDetails';
import {tierBenefitLines, tierExplanation, type TierUsage} from './providerTierBenefits';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Alert, AppState, Linking, Pressable, View} from 'react-native';
import {useIAP, type Purchase} from 'expo-iap';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {providerRequest} from './nativeProviderApi';
import {hasBoughtPlan, isFreeMonth, type ProviderAccount} from './nativeProviderPolicy';
import {ProviderPlanStatus} from './ProviderPlanStatus';
import {ProviderBadge} from './ProviderIdentity';
import {createPlayPurchaseProcessor, playCatalog, playOffer, type PlayCatalog, type PlayPlan} from './playSubscriptionPolicy';

export function PlayProviderSubscription({token, provider, onChanged}: {token: string; provider: ProviderAccount; onChanged: () => Promise<void>}) {
  const c = useAccountDesign(), [catalog, setCatalog] = useState<PlayCatalog | null>(null), [busy, setBusy] = useState(''), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const alive = useRef(true), action = useRef(false), catalogRef = useRef<PlayCatalog | null>(null), processor = useRef<ReturnType<typeof createPlayPurchaseProcessor> | null>(null);
  const [usage, setUsage] = useState<TierUsage|null>(null), [openPlan, setOpenPlan] = useState('');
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
    if (!catalog || plan.purchasable === false || !offer || !iap.connected || action.current || hasBoughtPlan(provider)) return;
    Alert.alert('Pay for this plan?', (isFreeMonth(provider) ? 'Your paid plan starts today and replaces the rest of your free month. ' : '') + (plan.prepaid ? `${plan.name}: ${offer.displayPrice} for ${plan.duration_months} month(s). You pay once. It does not renew by itself.` : `${plan.name}: ${offer.displayPrice} every ${plan.duration_months === 12 ? 'year' : `${plan.duration_months} month(s)`}. Google Play takes the payment again each time until you stop it.`), [{text: 'Cancel', style: 'cancel'}, {text: 'Continue with Google Play', onPress: () => {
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
  const button = (label: string, id: string, onPress: () => void, disabled = false, primary = false) => <Pressable accessibilityRole="button" accessibilityState={{busy: busy === id, disabled: !!busy || disabled}} disabled={!!busy || disabled} onPress={onPress} style={({pressed}) => ({minHeight: 48, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: primary ? c.accent : c.line, backgroundColor: primary ? c.accent : pressed ? c.soft : c.surface, opacity: disabled ? .5 : pressed ? .85 : 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8})}>{busy === id && <ActivityIndicator/>}<Text style={{color: primary ? '#FFF' : c.accent, fontWeight: '700', textAlign: 'center'}}>{label}</Text></Pressable>;
  const link = (label: string, id: string, onPress: () => void, disabled = false) => <Pressable accessibilityRole="button" disabled={!!busy || disabled} onPress={onPress} style={{minHeight: 44, justifyContent: 'center', opacity: disabled ? .5 : 1}}><Text style={{color: c.accent, fontWeight: '600', textDecorationLine: 'underline'}}>{busy === id ? 'Please wait…' : label}</Text></Pressable>;
  const manage = () => {void Linking.openURL('https://play.google.com/store/account/subscriptions?package=com.atlanticexpress.mobile').catch(() => setError('Google Play did not open. Open Play Store, tap your picture, then Payments and subscriptions, then Subscriptions.'));};
  const bought = hasBoughtPlan(provider), currentName = usage?.tier_label && usage.tier_label !== 'Free' ? usage.tier_label : '';
  const plans = [...(catalog?.items || [])].sort((a, b) => (a.amount_ngn ?? a.amount_minor) - (b.amount_ngn ?? b.amount_minor));
  return <View style={{gap: 16}}>
    {provider.is_driver && !provider.transport_role && <View style={{padding: 16, gap: 10, borderRadius: 16, borderWidth: 2, borderColor: c.accent}}><Text style={{fontSize: 18, fontWeight: '700'}}>First: do you drive a car or ride a motorcycle?</Text><Text>This decides your price. Contact Support if you choose wrongly.</Text>{(['driver', 'rider'] as const).map(role => <View key={role}>{button(role === 'driver' ? 'Car · ₦5,000 a month' : 'Motorcycle · ₦2,500 a month', role, () => Alert.alert('Is this correct?', role === 'driver' ? 'Car driver: ₦5,000 a month.' : 'Motorcycle rider: ₦2,500 a month.', [{text: 'Cancel', style: 'cancel'}, {text: 'Confirm', onPress: () => void chooseTransport(role)}]))}</View>)}</View>}
    <ProviderPlanStatus provider={provider} planName={currentName} autoRenews={catalog?.state ? catalog.auto_renews : undefined}/>
    {!!error && <Text accessibilityRole="alert" style={{color: c.danger}}>{error}</Text>}{!!notice && <Text accessibilityLiveRegion="polite">{notice}</Text>}
    {busy === 'verify' && <View style={{gap: 6}}><ActivityIndicator accessibilityLabel="Checking your payment"/><Text>We are checking your payment. Please do not pay again.</Text></View>}
    <View style={{gap: 4}}><Text style={{fontSize: 22, fontWeight: '700'}}>{bought ? 'All plans' : 'Choose a plan'}</Text><Text>Monthly prices. Paid with Google Play. Stop any time.</Text></View>
    {!catalog && !error && <ActivityIndicator accessibilityLabel="Loading plans"/>}
    {catalog && !plans.length && <Text>Plans are not available in Google Play yet. Please check again later.</Text>}
    {plans.map(plan => {
      let offer; try {offer = playOffer(plan, iap.subscriptions);} catch {offer = null;}
      const key = `${plan.product_id}:${plan.base_plan_id}`, mine = bought && !!currentName && plan.name === currentName, lines = tierBenefitLines(plan), expanded = openPlan === key;
      const tier = (['bronze', 'silver', 'gold', 'diamond'].find(t => plan.name.toLowerCase().includes(t)) || '') as 'gold';
      return <View key={key} style={{padding: 16, gap: 10, borderRadius: 16, borderWidth: mine ? 2 : 1, borderColor: mine ? c.accent : c.line, backgroundColor: c.surface}}>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
          <ProviderBadge size={40} identity={{name: plan.name, verified: true, paid_active: true, tier}}/>
          <View style={{flex: 1}}><Text style={{fontSize: 20, fontWeight: '700'}}>{plan.name}{mine ? ' · your plan' : ''}</Text><Text style={{fontSize: 17, fontWeight: '700'}}>{offer ? `${offer.displayPrice} / month` : plan.amount_ngn !== undefined ? `₦${plan.amount_ngn.toLocaleString()} / month` : ''}</Text></View>
        </View>
        {(expanded ? lines : lines.slice(0, 3)).map(line => <Text key={line}>• {line}</Text>)}
        {lines.length > 3 && link(expanded ? 'Show less' : `See everything in ${plan.name}`, key + ':more', () => setOpenPlan(expanded ? '' : key))}
        {!mine && (bought ? button('Change in Google Play', key, manage) : button(`Choose ${plan.name}`, key, () => start(plan), plan.purchasable === false || !offer || !iap.connected, true))}
        {!bought && !offer && iap.connected && <Text style={{fontSize: 13}}>Price not loaded yet. Tap "Reload plans" below.</Text>}
      </View>;
    })}
    {!iap.connected && <Text>Connecting to Google Play… To pay, the app must be installed from the Play Store.</Text>}
    <View style={{padding: 14, gap: 2, borderRadius: 14, backgroundColor: c.soft}}>
      <Text style={{fontWeight: '700'}}>Help with payments</Text>
      {link('Already paid? Check my payment', 'restore', () => void restore(), !iap.connected)}
      {link('Stop or change payments in Google Play', 'manage', manage)}
      {link('Reload plans', 'catalog', () => {void refresh().catch(() => {if (alive.current) setError('The plans did not load. Check your internet and try again.');});})}
    </View>
    <ProviderTierUsage usage={usage}/>
    <Text style={{fontSize: 13}}>{tierExplanation} If you stop paying, your plan works until its end date, then you move to the Free plan.</Text>
  </View>;
}
