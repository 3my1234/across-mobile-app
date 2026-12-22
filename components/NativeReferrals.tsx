import {KeyboardScrollView as ScrollView} from './KeyboardScroll';
import {ProviderPanel} from './ProviderPanel';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Alert, Pressable, Share, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useAccountDesign} from './AccountDesign';
import {ThemedText as Text, ThemedTextInput as Input} from './ThemeProvider';
import {chooseCustomReferralCode, loadReferralSummary, ReferralSummary} from './referralApi';
import {AtlRefreshControl, usePullRefresh} from './AtlLoader';

export function NativeReferrals({embedded = false, token, onClose, onOpenXP}: {embedded?: boolean; token: string; onClose: () => void; onOpenXP: () => void}) {
  const c = useAccountDesign(), safeInsets = useSafeAreaInsets(), insets = embedded ? {top: 0, bottom: 0} : safeInsets;
  const [summary, setSummary] = useState<ReferralSummary | null>(null), [loading, setLoading] = useState(false), [error, setError] = useState('');
  const [custom,setCustom]=useState(''),[saving,setSaving]=useState(false),[recoveryRequired,setRecoveryRequired]=useState(false);
  const epoch = useRef(0), flight = useRef(false);
  const invalidate = useCallback(() => {epoch.current++; flight.current = false;}, []);
  const pull = usePullRefresh(() => load());
  const load = useCallback(async () => {
    if (flight.current) return; flight.current = true; const version = ++epoch.current; setLoading(true); setError('');
    try {const next = await loadReferralSummary(token); if (version === epoch.current) {setSummary(next);setRecoveryRequired(false);}}
    catch (failure) {if (version === epoch.current) setError(failure instanceof Error ? failure.message : 'This page did not load. Please try again.');}
    finally {if (version === epoch.current) {flight.current = false; setLoading(false);}}
  }, [token]);
  useEffect(() => {void load(); return invalidate;}, [load, invalidate]);
  async function choose() {
    if (flight.current || !summary?.can_customize || recoveryRequired) return;
    const code=custom.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,20}$/.test(code)) {setError('Use 4 to 20 letters or numbers. No spaces.');return;}
    const expectedVersion=epoch.current;
    Alert.alert('Use this code?', `${code} will be your own code. You can choose only once and cannot change it. Your old code will still work.`, [{text:'Cancel',style:'cancel'},{text:'Save code',onPress:()=>void saveCode(code,expectedVersion)}]);
  }
  async function saveCode(code:string,expectedVersion:number) {
    if (flight.current || expectedVersion!==epoch.current) return;
    flight.current=true;const version=++epoch.current;setSaving(true);setError('');
    try {const chosen=await chooseCustomReferralCode(token,code);if(version===epoch.current){setSummary(old=>old?{...old,custom_code:chosen,can_customize:false}:old);setCustom('');}}
    catch(failure) {
      if(version!==epoch.current)return;
      setRecoveryRequired(true);
      // A timeout may follow a successful save. Reconcile by GET, never replay POST.
      try {const next=await loadReferralSummary(token);if(version===epoch.current){setSummary(next);setRecoveryRequired(false);if(!next.custom_code)setError(failure instanceof Error?failure.message:'We could not save this code.');}}
      catch {if(version===epoch.current)setError('We could not check your code. Refresh before you try again.');}
    } finally {if(version===epoch.current){flight.current=false;setSaving(false);}}
  }
  const button = (label: string, action: () => void, disabled = false) => <Pressable accessibilityRole="button" disabled={disabled||saving} onPress={action} style={{padding: 14, minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.soft}}><Text>{label}</Text></Pressable>;
  const share = () => {if (summary) void Share.share({message: `Join ATL Xpres as a customer or provider. Enter my referral code ${summary.custom_code||summary.code} when creating your new account, then verify your email. Visit https://atlxpres.com to learn about ATL Xpres.`}).catch(() => setError('Sharing did not open. You can copy your code instead.'));};
  return <ProviderPanel embedded={embedded} onClose={onClose}><View style={{flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom, backgroundColor: c.background}}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding: 16, gap: 16}} refreshControl={<AtlRefreshControl {...pull}/>}>
    {button('Back', onClose)}<Text style={{fontSize: 24, fontWeight: '700'}}>Invite people and earn XP</Text>
    {loading && <ActivityIndicator/>}{!!error && <Text accessibilityRole="alert" style={{color: c.danger}}>{error}</Text>}
    {summary && <><Text>Your invite code</Text><Text selectable style={{fontSize: 23, fontWeight: '700', letterSpacing: 2}}>{summary.custom_code||summary.code}</Text>{button('Share with people', share)}
      {!!summary.custom_code&&<><Text>You cannot change your own code. Your old code still works too:</Text><Text selectable>{summary.code}</Text></>}
      {summary.custom_code_supported===true&&summary.can_customize&&<View style={{gap:10,padding:14,borderWidth:1,borderColor:c.line,borderRadius:12}}><Text style={{fontWeight:'700'}}>Make your own code (only once)</Text><Text>Use 4 to 20 letters or numbers, such as SABINUS001. Big or small letters are the same. People you already invited can still use your old code.</Text><Input accessibilityLabel="Your own code" value={custom} onChangeText={setCustom} editable={!saving&&!loading&&!recoveryRequired} autoCapitalize="characters" autoCorrect={false} maxLength={20} placeholder="For example: SABIBOI" style={{padding:12,borderWidth:1,borderColor:c.line,borderRadius:10}}/>{button(saving?'Saving code...':'Save my code',()=>void choose(),loading||recoveryRequired)}{recoveryRequired&&<Text>Refresh to check your saved code first.</Text>}</View>}
      <Text>Earn {summary.signup_xp} XP when a new person joins with your code and confirms their account.</Text>
      <Text>If they start selling and pay for a plan that counts for the first time, you get another {summary.paid_provider_additional_xp} XP: {summary.paid_provider_total_xp} XP in total for that person. You do not get more when they pay again or change plan. If they stay on the free plan, you only get the joining reward.</Text>
      <Text style={{fontWeight: '700'}}>People you invited</Text><Text>{summary.pending_signups} waiting to confirm</Text><Text>{summary.verified_signups} joined · {summary.paid_providers} paid sellers</Text><Text>{summary.earned_xp} XP earned from inviting people</Text>
      <Text>1 XP = ₦1. You can withdraw from {summary.minimum_withdrawal_xp.toLocaleString()} XP. Our team checks each request first. Your balance is in your XP account.</Text>{button('See my XP and withdrawals', onOpenXP)}<Text>Only new people can use your code, and they must type it when they register. You cannot invite yourself. You get the XP after we confirm they joined or paid.</Text>
    </>}{button('Refresh', () => void load(), loading)}
  </ScrollView></View></ProviderPanel>;
}
