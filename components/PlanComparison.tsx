import React from 'react';
import {ScrollView, View} from 'react-native';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {videoLength, type TierBenefits} from './providerTierBenefits';

export type ComparablePlan = {name: string; listing_limit?: number; post_policy?: TierBenefits};

const reach: Record<string, string> = {limited: 'A few', basic: 'Some', standard: 'More', enhanced: 'Many', premium: 'Most (top)'};

// One row per benefit, one column per plan, so a provider sees at a glance what a
// higher plan adds and what a lower plan leaves out.
export function planComparisonRows(plans: ComparablePlan[]): {label: string; values: string[]}[] {
  const p = (plan: ComparablePlan) => plan.post_policy;
  const rows: {label: string; values: string[]}[] = [
    {label: 'Products and services', values: plans.map(plan => Number.isInteger(plan.listing_limit) ? String(plan.listing_limit) : p(plan)?.post_limit != null ? String(p(plan)?.post_limit) : '—')},
    {label: 'Photos for each one', values: plans.map(plan => p(plan) ? String(p(plan)!.max_images) : '—')},
    {label: 'Videos for each one', values: plans.map(plan => !p(plan) ? '—' : p(plan)!.max_videos ? `${p(plan)!.max_videos} (up to ${videoLength(p(plan)!.max_video_seconds)})` : 'No videos')},
    {label: 'Job posts at a time', values: plans.map(plan => p(plan)?.active_job_limit != null ? String(p(plan)!.active_job_limit) : '—')},
    {label: 'Town Hall requests', values: plans.map(plan => !p(plan) ? '—' : !p(plan)!.town_hall ? 'Not included' : p(plan)!.town_hall_room_limit != null ? `${p(plan)!.town_hall_room_limit} at a time` : 'Included')},
    {label: 'Search Town Hall', values: plans.map(plan => !p(plan) ? '—' : p(plan)!.town_hall_search ? 'Yes' : 'No')},
    {label: '"Recommended for you"', values: plans.map(plan => !p(plan) ? '—' : p(plan)!.recommended ? 'Yes' : 'No')},
    {label: 'Customers who see you', values: plans.map(plan => p(plan) ? reach[p(plan)!.visibility] || '—' : '—')},
  ];
  // Drop rows nobody has data for.
  return rows.filter(row => row.values.some(value => value !== '—'));
}

export function PlanComparison({plans, current}: {plans: ComparablePlan[]; current?: string}) {
  const c = useAccountDesign();
  if (plans.length < 2) return null;
  const rows = planComparisonRows(plans), labelWidth = 128, cellWidth = 92;
  return <View style={{gap: 8}}>
    <Text accessibilityRole="header" style={{fontSize: 20, fontWeight: '700'}}>Compare plans</Text>
    <Text style={{fontSize: 13, color: c.muted}}>Higher plans let you post more, add videos and reach more customers. Slide sideways to see every plan.</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={{borderWidth: 1, borderColor: c.line, borderRadius: 14, overflow: 'hidden'}}>
        <View style={{flexDirection: 'row', backgroundColor: c.soft}}>
          <View style={{width: labelWidth, padding: 10}}/>
          {plans.map(plan => <View key={plan.name} style={{width: cellWidth, padding: 10, alignItems: 'center', borderLeftWidth: 1, borderColor: c.line}}><Text style={{fontWeight: '800', color: plan.name === current ? c.accent : c.text}}>{plan.name}</Text>{plan.name === current && <Text style={{fontSize: 11, color: c.accent}}>your plan</Text>}</View>)}
        </View>
        {rows.map((row, index) => <View key={row.label} accessible accessibilityLabel={`${row.label}: ${plans.map((plan, i) => `${plan.name} ${row.values[i]}`).join(', ')}`} style={{flexDirection: 'row', borderTopWidth: 1, borderColor: c.line, backgroundColor: index % 2 ? c.surface : c.background}}>
          <View style={{width: labelWidth, padding: 10, justifyContent: 'center'}}><Text style={{fontSize: 13, fontWeight: '600'}}>{row.label}</Text></View>
          {row.values.map((value, i) => {const missing = /^(No|No videos|Not included)$/.test(value); return <View key={i} style={{width: cellWidth, padding: 10, alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1, borderColor: c.line}}><Text style={{fontSize: 13, textAlign: 'center', color: missing ? c.muted : c.text, fontWeight: missing ? '400' : '700'}}>{missing ? '✕ ' : ''}{value}</Text></View>;})}
        </View>)}
      </View>
    </ScrollView>
  </View>;
}
