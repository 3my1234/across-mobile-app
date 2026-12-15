import React from 'react';
import {View} from 'react-native';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {ProviderBadge} from './ProviderIdentity';
import {hasPaidProviderAccess, isFreeLaunch, isFreeMonth, planDaysLeft, type ProviderAccount} from './nativeProviderPolicy';

const tierOf = (name: string) => (['bronze', 'silver', 'gold', 'diamond'].find(t => name.toLowerCase().includes(t)) || '') as '' | 'bronze' | 'silver' | 'gold' | 'diamond';
const day = (iso?: string) => iso ? new Date(iso).toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'}) : '';

// One card at the top of the plan page that answers "what plan am I on, until when,
// and what happens next" in plain words.
export function planStatusText(provider: ProviderAccount, planName: string, autoRenews?: boolean, now = Date.now()) {
  const end = day(provider.subscription?.current_period_end), left = planDaysLeft(provider, now);
  const launchEnd = day(provider.subscription?.launch_ends_at || undefined), launch = !!provider.subscription?.launch_access_active;
  const after = launchEnd ? `Free until ${launchEnd}. After that you choose a plan or stay on the Free plan. You will not be charged automatically.` : 'We will tell you at least 30 days before plans cost money. You will not be charged automatically.';
  if (isFreeLaunch(provider, now)) return {title: 'Free during our launch', lines: ['Everything below is free for every approved business. There is nothing to pay.', after]};
  if (launch && !hasPaidProviderAccess(provider, now)) return {title: 'Free during our launch', lines: ['Get your business approved to show your listings to customers. There is nothing to pay.', after]};
  if (isFreeMonth(provider, now)) return {
    title: `${planName || 'Gold'} · free month`,
    lines: [`${left} ${left === 1 ? 'day' : 'days'} left. Ends ${end}.`, launch ? 'After that you keep listing free during our launch. You will not be charged automatically.' : 'After that you move to the Free plan unless you choose a plan below. You will not be charged automatically.'],
  };
  if (hasPaidProviderAccess(provider, now)) return {
    title: `${planName || 'Paid'} plan`,
    // A known renewal setting (Google Play reports it) wins; Google plans are stored as one-off periods.
    lines: [`Active until ${end}.`, (autoRenews ?? provider.subscription?.billing_mode !== 'one_time') ? (provider.subscription?.billing_provider === 'google_play' ? 'It renews by itself every month until you stop it in Google Play.' : 'It renews by itself until you stop it.') : 'You will not be charged again automatically.'],
  };
  return {title: 'Free plan', lines: ['1 product or service, and your chats. Choose a plan below to show more and reach more customers.']};
}

export function ProviderPlanStatus({provider, planName, autoRenews}: {provider: ProviderAccount; planName: string; autoRenews?: boolean}) {
  const c = useAccountDesign(), active = hasPaidProviderAccess(provider), status = planStatusText(provider, planName, autoRenews);
  const free = isFreeMonth(provider) || isFreeLaunch(provider);
  return <View accessible accessibilityLabel={[status.title, ...status.lines].join('. ')} style={{padding: 16, gap: 10, borderRadius: 16, borderWidth: free ? 2 : 1, borderColor: free ? c.accent : c.line, backgroundColor: c.surface}}>
    <Text style={{fontSize: 13, fontWeight: '700', color: c.accent}}>YOUR PLAN</Text>
    <View style={{flexDirection: 'row', alignItems: 'center', gap: 14}}>
      <ProviderBadge size={44} identity={{name: planName || 'Free', verified: true, paid_active: active, tier: active && !isFreeLaunch(provider) ? tierOf(planName || 'gold') : ''}}/>
      <Text style={{flex: 1, fontSize: 22, fontWeight: '700'}}>{status.title}</Text>
    </View>
    {status.lines.map(line => <Text key={line}>{line}</Text>)}
  </View>;
}
