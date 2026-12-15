import {ProviderBadge} from './ProviderIdentity';
import {transportPlanAllowed} from './providerSubscriptionPolicy';
import {ProviderTierDetails, ProviderTierUsage} from './ProviderTierDetails';
import {tierExplanation, TierUsage} from './providerTierBenefits';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Alert, AppState, Platform, Pressable, View} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {providerRequest} from './nativeProviderApi';
import {hasBoughtPlan, isFreeMonth, plansPaused, ProviderAccount} from './nativeProviderPolicy';
import {ProviderPlanStatus} from './ProviderPlanStatus';
import {money} from './utils';
import {pendingProviderCheckout, PendingProviderCheckout, ProviderPlan, providerCheckoutLink, providerCheckoutPayload, providerPaymentReturn, providerPeriodPrice} from './providerSubscriptionPolicy';
import {PlayProviderSubscription} from './PlayProviderSubscription';

type Renewal = {can_manage: boolean; renewal_status: string; current_plan_id?: string; next_plan_id?: string; next_plan_name?: string; change_at?: string};
export function NativeProviderSubscription({token, provider, onChanged}: {token: string; provider: ProviderAccount; onChanged: () => Promise<void>}) {
  return Platform.OS === 'android' && process.env.EXPO_PUBLIC_DISTRIBUTION_CHANNEL === 'play'
    ? <View style={{gap: 16}}><PlayProviderSubscription token={token} provider={provider} onChanged={onChanged}/>{provider.subscription?.billing_provider !== 'google_play' && provider.subscription?.billing_mode === 'recurring' && provider.subscription.status !== 'none' && <DirectProviderSubscription token={token} provider={provider} onChanged={onChanged} managementOnly/>}</View>
    : <DirectProviderSubscription token={token} provider={provider} onChanged={onChanged}/>;
}
export function DirectProviderSubscription({token, provider, onChanged, managementOnly = false}: {token: string; provider: ProviderAccount; onChanged: () => Promise<void>; managementOnly?: boolean}) {
  const c = useAccountDesign(), storageKey = `across.providerCheckout.v1.${provider.id}`;
  const [page,setPage]=useState<'summary'|'compare'|'details'>('summary');
  const [selectedPlan,setSelectedPlan]=useState('');
  const [billingOpen,setBillingOpen]=useState(false),[annualOpen,setAnnualOpen]=useState(false);
  const [usage, setUsage] = useState<TierUsage|null>(null);
  const [plans, setPlans] = useState<ProviderPlan[]>([]), [renewal, setRenewal] = useState<Renewal | null>(null);
  const [pending, setPending] = useState<PendingProviderCheckout | null>(null), [loaded, setLoaded] = useState(false);
  const [months, setMonths] = useState(1), [method, setMethod] = useState('card');
  const [activeAction, setActiveAction] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const alive = useRef(true), flight = useRef(false), readVersion = useRef(0), checking = useRef(false);
  const recovered = useRef(false);
  // Direct Android APK distribution can use the existing gateway. Store builds
  // remain closed until their billing integration/policy gate is satisfied.
  const providerApproved = provider.verification_status === 'approved' && provider.is_active !== false;
  const checkoutEnabled = !managementOnly && Platform.OS === 'android' && process.env.EXPO_PUBLIC_DISTRIBUTION_CHANNEL === 'direct';
  const refresh = useCallback(async () => {
    const version = ++readVersion.current;
    const [status, catalog, raw, limits] = await Promise.all([providerRequest(token, '/providers/me/subscription-renewal'), providerRequest(token, '/marketplace/subscription-plans'), SecureStore.getItemAsync(storageKey), providerRequest(token, '/providers/me/post-policy').catch(() => null)]);
    let saved: PendingProviderCheckout | null;
    try {saved = status.can_manage ? pendingProviderCheckout(raw, provider.id) || (status.has_pending_checkout ? {provider_id:provider.id,created_at:new Date().toISOString()} : null) : null;}
    catch (failure) {
      if (alive.current && version === readVersion.current) {setUsage(limits?.usage || null); setRenewal(status); setPlans(catalog.items || []); setPending({provider_id: provider.id, created_at: new Date().toISOString()}); setLoaded(true);}
      throw failure;
    }
    if (alive.current && version === readVersion.current) {setUsage(limits?.usage || null); setRenewal(status); setPlans(catalog.items || []); setPending(saved); setLoaded(true);}
  }, [token, provider.id, storageKey]);
  const invalidateReads = useCallback(() => {readVersion.current++;}, []);
  useEffect(() => {alive.current = true; setUsage(null); void refresh().catch(failure => {if (alive.current) setError(failure instanceof Error ? failure.message : 'We could not load your plan. Check your internet and try again.');}); return () => {alive.current = false; invalidateReads();};}, [refresh, invalidateReads]);
  const run = async (action: () => Promise<void>) => {
    if (flight.current || !alive.current) return; flight.current = true; setBusy(true); setError('');
    try {await action();} catch (failure) {if (alive.current) setError(failure instanceof Error ? failure.message : "We could not confirm your payment yet. Tap 'Check my payment' before paying again.");}
    finally {flight.current = false; if (alive.current) setBusy(false);}
  };
  const confirm = useCallback(async (saved: PendingProviderCheckout | null, returnURL = '') => {
    if (checking.current) return; checking.current = true;
    try {
      const payload = returnURL && saved ? providerPaymentReturn(returnURL, saved) : {tx_ref: saved?.tx_ref || ''};
      const result = await providerRequest(token, '/providers/me/subscription-confirm', {method: 'POST', body: JSON.stringify(payload)});
      if (result.payment_state === 'settled' || result.payment_state === 'not_found') {
        await SecureStore.deleteItemAsync(storageKey);
        if (alive.current) {setPending(null); setNotice(result.payment_state === 'settled' ? 'Payment received. Your plan is now active.' : 'No payment is waiting. You can choose a plan.'); await onChanged();}
      } else if (alive.current) setNotice(saved?.payment_method === 'banktransfer' ? "We have not received your transfer yet. Transfers can take a few minutes. If you already sent it, wait a little, then tap 'Check my payment'. Do not send it again. If you have not paid yet, tap 'Open payment page again'." : "We have not received your payment yet. If you already paid, wait a little and tap 'Check my payment'. Do not pay again. If you did not pay, tap 'I did not pay - start again'.");
      if (alive.current) await refresh();
    } finally {checking.current = false;}
  }, [token, storageKey, onChanged, refresh]);
  useEffect(() => {
    if (!loaded || recovered.current) return;
    recovered.current = true;
    if (renewal?.can_manage && pending && !flight.current) void confirm(pending).catch(failure => {if (alive.current) setError(failure instanceof Error ? failure.message : "No internet. Tap 'Check my payment' when you are back online.");});
  }, [loaded, renewal?.can_manage, pending, confirm]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {if (state === 'active' && loaded && renewal?.can_manage && pending && !flight.current && !checking.current) void confirm(pending).catch(failure => {if (alive.current) setError(failure instanceof Error ? failure.message : 'No internet. Tap Check my payment when you are back online.');});});
    return () => listener.remove();
  }, [loaded, renewal?.can_manage, pending, confirm]);
  const openCheckout = async (saved: PendingProviderCheckout) => {
    if (!saved.checkout_link) throw Error("We could not open your last payment page. Tap 'Check my payment' or contact Support before paying again.");
    // Android defaults to NO_HISTORY when the tab is hidden from Recents.
    // Preserve the browser task while the provider switches to their bank app.
    const result = await WebBrowser.openAuthSessionAsync(providerCheckoutLink(saved.checkout_link), 'across://providers/subscription', {createTask: true, showInRecents: true});
    if (!alive.current) return;
    setNotice(result.type === 'cancel' || result.type === 'dismiss' ? 'Payment page closed. If you already paid, your money is safe. Checking now…' : 'Checking your payment…');
    await confirm(saved, result.type === 'success' ? result.url : '');
  };
  const start = (plan: ProviderPlan) => Alert.alert('Confirm your plan', `${plan.name} · ${months === 12 ? '1 year' : months === 1 ? '1 month' : `${months} months`} · ${money(providerPeriodPrice(plan, months) ?? 0)}. ${method === 'card' && months === 1 ? 'Your card will be charged every month until you stop it.' : 'You pay once. You will not be charged again automatically.'}`, [{text: 'Cancel', style: 'cancel'}, {text: 'Go to payment', onPress: () => void run(async () => {
    if (!checkoutEnabled || !renewal?.can_manage || !loaded || pending || checking.current) throw Error("Tap 'Refresh' and try again.");
    if (!providerApproved) throw Error('Your business must be approved before you can buy a plan. Upload your documents and wait for approval.');
    if (hasBoughtPlan(provider)) throw Error('Your current plan is still active. You can choose your next plan instead.');
    const payload = providerCheckoutPayload(plan, months, method, 'across://providers/subscription');
    const marker: PendingProviderCheckout = {provider_id: provider.id, created_at: new Date().toISOString()};
    await SecureStore.setItemAsync(storageKey, JSON.stringify(marker)); if (alive.current) setPending(marker);
    const result = await providerRequest(token, '/providers/me/subscription-checkout', {method: 'POST', body: JSON.stringify(payload)});
    if (!result.tx_ref || !result.checkout_link) throw Error("Something went wrong opening the payment page. Tap 'Check my payment' before paying again.");
    const saved = pendingProviderCheckout(JSON.stringify({...marker, tx_ref: result.tx_ref, checkout_link: result.checkout_link, payment_method: method}), provider.id)!;
    await SecureStore.setItemAsync(storageKey, JSON.stringify(saved)); if (alive.current) setPending(saved);
    if (alive.current) await openCheckout(saved);
  })}]);
  const changeRenewal = (next?: ProviderPlan) => Alert.alert(next ? 'Switch plan when this one ends?' : 'Stop monthly payments?', next ? `You keep your current plan until it ends. Monthly card payment will stop. When it ends, you can pay for ${next.name}. You are not charged now.` : 'We will not charge your card again. You keep your plan until the end of the time you already paid for.', [{text: 'No, keep it', style: 'cancel'}, {text: next ? 'Yes, switch' : 'Yes, stop', style: next ? 'default' : 'destructive', onPress: () => void run(async () => {
    await providerRequest(token, '/providers/me/subscription-renewal', {method: 'POST', body: JSON.stringify({next_plan_id: next?.id || ''})});
    if (alive.current) {setNotice('Done. You keep your plan until the end of the time you paid for.'); await refresh(); await onChanged();}
  })}]);
  const cancelUnpaid = () => Alert.alert('Did you not pay?', "Only continue if you have NOT paid and have NOT sent a bank transfer. We will close the old payment page so you can start again. If you already paid, go back and tap 'Check my payment'.", [{text:'Go back',style:'cancel'},{text:'I have not paid',onPress:()=>void run(async()=>{
    const result=await providerRequest(token,'/providers/me/subscription-checkout/cancel',{method:'POST',body:JSON.stringify({})});
    if(result.payment_state==='cancelled' || result.payment_state==='settled') {
      await SecureStore.deleteItemAsync(storageKey);
      if(alive.current){setPending(null);setNotice(result.payment_state==='settled'?'Payment received. Your plan is now active.':'Old payment page closed. Choose a plan and how you want to pay.');await onChanged();}
    } else if(alive.current) setNotice("Another payment is still being processed. Tap 'Check my payment' before paying again.");
    if(alive.current) await refresh();
  })}]);
  const button = (label: string, action: () => void, disabled = false, id = label) => <Pressable accessibilityRole="button" disabled={disabled || busy} accessibilityState={{disabled: disabled || busy, busy: busy && activeAction === id}} onPress={() => {setActiveAction(id); action();}} style={({pressed}) => ({padding: 12, minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.soft : c.surface, opacity: disabled ? .5 : 1})}><View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>{busy && activeAction === id && <ActivityIndicator accessibilityLabel={`${label} in progress`}/>}<Text style={{color: c.accent, fontWeight: '700'}}>{label}</Text></View></Pressable>;
  const paused = plansPaused(provider);
  const paid = hasBoughtPlan(provider), freeMonth = isFreeMonth(provider);
  const availablePlans=plans.filter(plan=>transportPlanAllowed(provider,plan));
  const current=plans.find(plan=>plan.id===renewal?.current_plan_id);
  const detail=availablePlans.find(plan=>plan.id===selectedPlan);
  const box={padding:16,gap:10,borderWidth:1,borderColor:c.line,borderRadius:16,backgroundColor:c.surface} as const;
  const badge=(plan?:ProviderPlan)=><ProviderBadge size={44} identity={{name:plan?.name||'Free',verified:true,paid_active:!!plan,tier:(plan?.badge_tier||plan?.name?.toLowerCase()||'') as 'gold'}}/>;
  const progress=(label:string,used:number,total:number)=><View style={{gap:7}}><View style={{flexDirection:'row',justifyContent:'space-between'}}><Text style={{fontWeight:'700'}}>{label}</Text><Text>{used} of {total} used</Text></View><View style={{height:9,borderRadius:5,backgroundColor:c.line,overflow:'hidden'}}><View style={{height:9,width:`${Math.min(100,total>0?used/total*100:0)}%`,backgroundColor:c.accent}}/></View><Text style={{textAlign:'right'}}>{Math.max(0,total-used)} left</Text></View>;

  return <View style={{gap: 12}}>
    {managementOnly && <Text style={{fontWeight: '700'}}>Manage your current plan</Text>}
    {!paused && !managementOnly && checkoutEnabled && !providerApproved && <Text accessibilityRole="alert" style={{color:c.danger}}>Your business must be approved before you can buy a plan. Go to My documents, upload what is asked, and wait for our team to approve you. Already approved? Tap Refresh.</Text>}
    {paid && <Text>{renewal?.renewal_status === 'uncertain' ? "We could not confirm that monthly payments stopped. Tap 'Try stopping again'." : renewal?.renewal_status === 'stopped' ? 'Monthly payment is stopped. You will not be charged again.' : provider.subscription?.billing_mode === 'one_time' ? 'You paid once. You will not be charged again automatically.' : 'Your card is charged every month until you stop it.'}</Text>}
    {!!renewal?.next_plan_name && <Text>Your next plan: {renewal.next_plan_name}{renewal.change_at ? `, from ${new Date(renewal.change_at).toLocaleString()}` : ''}. Pay for it when your current plan ends.</Text>}
    {busy && <ActivityIndicator/>}{!!error && <Text accessibilityRole="alert" style={{color: c.danger}}>{error}</Text>}{!!notice && <Text accessibilityLiveRegion="polite">{notice}</Text>}
    {pending?.payment_method === 'banktransfer' && <Text>To pay by transfer: open your bank app and send the money. Then come back here and tap Check my payment. Leaving the payment page does not cancel your transfer. Do not pay twice.</Text>}
    {page !== 'summary' && button(page==='details'?'Back to plans':'Back',()=>setPage(page==='details'?'compare':'summary'))}
    {!paused && provider.is_driver && !provider.transport_role && !managementOnly && <View style={box}><Text style={{fontSize:18,fontWeight:'700'}}>Do you drive a car or ride a motorcycle?</Text><Text>This decides which plan you can buy. Your current plan does not change. Contact Support if you chose wrongly.</Text>{(['driver','rider'] as const).map(role=><View key={role}>{button(role==='driver'?'Car driver · ₦5,000 a month':'Motorcycle rider · ₦2,500 a month',()=>Alert.alert('Is this correct?',role==='driver'?'Car driver: ₦5,000 a month, or pay for a year and save.':'Motorcycle rider: ₦2,500 a month, or pay for a year and save.',[{text:'Cancel',style:'cancel'},{text:'Confirm',onPress:()=>void run(async()=>{await providerRequest(token,'/providers/me/transport-role',{method:'POST',body:JSON.stringify({transport_role:role})});await onChanged();await refresh();})}]))}</View>)}</View>}
    {page==='summary' && !loaded && <View style={box}><ActivityIndicator/><Text>{error ? 'We could not load your plan. Tap Refresh below.' : 'Loading your plan...'}</Text></View>}
    {page==='summary' && loaded && <><ProviderPlanStatus provider={provider} planName={(paid||freeMonth)?(current?.name||usage?.tier_label||''):''} autoRenews={provider.subscription?.billing_mode==='one_time'||renewal?.renewal_status==='stopped'?false:undefined}/>
    {!paused && !managementOnly && <Pressable accessibilityRole="button" onPress={()=>setPage('compare')} style={({pressed})=>({minHeight:52,padding:14,borderRadius:12,backgroundColor:c.accent,opacity:pressed?.85:1,alignItems:'center',justifyContent:'center'})}><Text style={{color:'#FFF',fontWeight:'700',fontSize:16}}>{paid?'See all plans':'Choose a plan'}</Text></Pressable>}
    {usage && <View style={box}>{progress('Products & services',usage.active_listings_used,usage.benefits.post_limit||0)}{progress('Town Hall requests',usage.town_hall_rooms_used,usage.benefits.town_hall_room_limit||0)}<ProviderTierUsage usage={usage}/></View>}
    </>}
    <View style={box}>{button('Payments '+(billingOpen?'⌃':'⌄'),()=>setBillingOpen(!billingOpen))}{(billingOpen || !!pending || !!error || managementOnly) && <View style={{gap:10}}>
    {button('Refresh', () => void run(async () => {await onChanged(); await refresh();}))}
    {checkoutEnabled && renewal?.can_manage && pending && !paid && button('I did not pay - start again',cancelUnpaid)}
    {renewal?.can_manage && <>{button('Check my payment', () => void run(() => confirm(pending)))}{pending && button('Open payment page again', () => void run(() => openCheckout(pending)), !checkoutEnabled || !pending.checkout_link)}{(paid || renewal.renewal_status === 'uncertain' || managementOnly && provider.subscription?.billing_mode === 'recurring' && renewal.renewal_status !== 'stopped') && button(renewal.renewal_status === 'uncertain' ? 'Try stopping again' : 'Stop monthly payments', () => changeRenewal())}</>}
    </View>}</View>
    {!paused && page==='compare' && <View style={{gap:12}}><Text style={{fontSize:24,fontWeight:'700'}}>Choose a plan</Text><Text>Prices are per month. Tap a plan to see what you get and pay.{freeMonth?' Your free month keeps running until you pay.':''}</Text>{availablePlans.map(plan=><Pressable key={plan.id} accessibilityRole="button" onPress={()=>{setSelectedPlan(plan.id);setMonths(1);setAnnualOpen(false);setPage('details');}} style={box}><View style={{flexDirection:'row',alignItems:'center',gap:16}}>{badge(plan)}<View style={{flex:1}}><Text style={{fontSize:21,fontWeight:'700'}}>{plan.name}</Text><Text style={{fontSize:19,fontWeight:'700'}}>{money(plan.amount_ngn)} / month</Text><Text>Up to {plan.listing_limit} products and services</Text>{paid&&plan.id===renewal?.current_plan_id&&<Text>Your current plan</Text>}</View><Text>›</Text></View></Pressable>)}<Text>{tierExplanation}</Text></View>}
    {!paused && page==='details' && detail && <View style={{gap:12}}><View style={box}><View style={{flexDirection:'row',alignItems:'center',gap:16}}>{badge(detail)}<View><Text style={{fontSize:24,fontWeight:'700'}}>{detail.name}</Text><Text style={{fontSize:22,fontWeight:'700'}}>{money(detail.amount_ngn)} / month</Text></View></View></View><View style={box}><Text style={{fontSize:20,fontWeight:'700'}}>What you get</Text><ProviderTierDetails plan={detail}/></View><View style={box}>{button('Pay for 1 year and save 10% '+(annualOpen?'⌃':'⌄'),()=>setAnnualOpen(!annualOpen))}{annualOpen&&<>{detail.period_prices?.filter(price=>price.duration_months===12).map(price=><Text key={price.duration_months}>{money(price.amount_ngn)} / year · save 10% · you pay once</Text>)}</>}</View>
    {checkoutEnabled && !paid && <><Text>How do you want to pay?</Text>{button(`${method === 'card' ? 'Selected: ' : ''}Card`, () => {setMethod('card'); if (![1, 12].includes(months)) setMonths(1);})}{button(`${method === 'banktransfer' ? 'Selected: ' : ''}Bank transfer`, () => setMethod('banktransfer'))}<Text>For how long?</Text><View style={{gap: 6}}>{(provider.is_driver || method === 'card' ? [1, 12] : [1, 3, 6, 12]).map(value => <View key={value}>{button(`${months === value ? 'Selected: ' : ''}${value === 12 ? '1 year (save 10%)' : value === 1 ? '1 month' : `${value} months`}`, () => setMonths(value))}</View>)}</View></>}
    {renewal?.can_manage && (paid ? detail.id!==renewal.current_plan_id && button('Switch to this plan when my plan ends',()=>changeRenewal(detail),!!pending,detail.id) : checkoutEnabled && button(providerPeriodPrice(detail,months)===undefined?'Price not loaded - tap Refresh':`Pay ${money(providerPeriodPrice(detail,months)||0)}`,()=>start(detail),!providerApproved||!loaded||!!pending||renewal.renewal_status==='uncertain'||providerPeriodPrice(detail,months)===undefined||months===1&&method==='card'&&detail.card_available===false,detail.id))}
    {months===1&&method==='card'&&detail.card_available===false&&<Text>Monthly card payment is not available for this plan. Pay by bank transfer, or pay for 1 year by card.</Text>}</View>}
    {!paused && !managementOnly && !checkoutEnabled && <Text>You cannot buy a plan in this version of the app. Your current plan and payments still work.</Text>}
  </View>;
}
