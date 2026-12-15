import React, {useEffect, useState} from 'react';
import {Pressable, View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {providerRequest} from './nativeProviderApi';
import {hasPaidProviderAccess, type ProviderAccount} from './nativeProviderPolicy';

export type ChecklistStep = {key: string; title: string; hint: string; state: 'done' | 'waiting' | 'todo'; view: string};

// What a business still has to do before customers trust and find it, in order. Each step
// says why in plain words and opens the exact page to do it.
export function profileSteps(provider: ProviderAccount, listings: number | null): ChecklistStep[] {
  const identity = provider.provider_identity, driver = !!provider.is_driver, launch = !!provider.subscription?.launch_access_active;
  const docs = provider.verification_status === 'approved' ? 'done' : ['pending', 'submitted', 'in_review', 'reviewing'].includes(provider.verification_status) ? 'waiting' : 'todo';
  return [
    {key: 'details', view: 'profile', title: 'Add your business details', hint: 'A short description, phone number and city, so customers know who you are.',
      state: provider.description?.trim() && provider.contact_phone?.trim() && provider.city?.trim() ? 'done' : 'todo'},
    {key: 'photos', view: 'profile', title: 'Add your logo and cover photo', hint: 'Businesses with photos get far more messages.',
      state: identity?.avatar_url && identity?.banner_url ? 'done' : 'todo'},
    {key: 'documents', view: 'verification', title: docs === 'waiting' ? 'Documents sent: we are checking them' : 'Upload your documents', hint: docs === 'waiting' ? 'We will send you a notification when they are approved.' : driver ? 'Driver licence, a clear face photo, and photos of your car or motorcycle and its plate.' : 'A government ID, and your business papers if you have them. Only our team sees them.',
      state: docs},
    {key: 'listing', view: driver ? 'listings' : provider.can_sell_products === false ? 'listings' : provider.can_offer_services === false ? 'products' : 'catalog', title: driver ? 'Add your driving service' : 'Add what you sell or do', hint: driver ? 'Customers find drivers through this service. It needs our approval once.' : 'Add a product or service with clear photos and a price.',
      state: listings === null ? 'todo' : listings > 0 ? 'done' : 'todo'},
    // During the free launch there is no plan to choose, so the step is already done.
    {key: 'plan', view: 'subscription', title: launch ? 'Free during our launch' : driver ? 'Choose a plan to go online' : 'Choose a plan to show more', hint: launch ? 'Nothing to pay. Your approved business can list free.' : driver ? 'Drivers need an active plan to appear to customers nearby.' : 'The free plan shows 1 item with 1 photo. A plan lets you add more and advertise.',
      state: launch || hasPaidProviderAccess(provider) ? 'done' : 'todo'},
  ];
}

// The last listing count per business, kept while the app is open, so coming back
// to Overview shows the right answer at once instead of flashing the checklist.
const knownListings = new Map<string, number>();
export function ProviderProfileChecklist({token, provider, onGo}: {token: string; provider: ProviderAccount; onGo: (view: string) => void}) {
  const c = useAccountDesign();
  const [listings, setListings] = useState<number | null>(() => knownListings.get(provider.id) ?? null);
  useEffect(() => {
    let alive = true;
    const paths = [...(provider.can_sell_products !== false && !provider.is_driver ? ['products'] : []), ...(provider.can_offer_services !== false || provider.is_driver ? ['listings'] : [])];
    void Promise.all(paths.map(path => providerRequest(token, `/providers/me/${path}?limit=1`).then(data => Array.isArray(data.items) ? data.items.length : 0).catch(() => 0)))
      .then(counts => {const total = counts.reduce((sum, value) => sum + value, 0); knownListings.set(provider.id, total); if (alive) setListings(total);});
    return () => {alive = false;};
  }, [token, provider.id, provider.can_sell_products, provider.can_offer_services, provider.is_driver]);
  const steps = profileSteps(provider, listings), done = steps.filter(step => step.state !== 'todo').length;
  // Show nothing until the count is known, so a finished profile never flashes the list.
  if (listings === null || done === steps.length) return null;
  const next = steps.find(step => step.state === 'todo');
  return <View style={{borderRadius: 16, borderWidth: 1, borderColor: c.accent, backgroundColor: c.surface, padding: 14, gap: 10}}>
    <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
      <Ionicons name="checkmark-done-circle" size={26} color={c.accent}/>
      <View style={{flex: 1}}>
        <Text style={{fontSize: 16, fontWeight: '800'}}>Finish your business profile</Text>
        <Text style={{fontSize: 12, color: c.muted}}>{done} of {steps.length} done. Complete profiles get found and trusted.</Text>
      </View>
    </View>
    <View accessibilityRole="progressbar" accessibilityValue={{min: 0, max: steps.length, now: done}} style={{height: 6, borderRadius: 3, backgroundColor: c.line, overflow: 'hidden'}}><View style={{width: `${Math.round(done / steps.length * 100)}%`, height: '100%', backgroundColor: c.accent}}/></View>
    {steps.map(step => {
      const isNext = step === next;
      return <Pressable key={step.key} accessibilityRole="button" accessibilityLabel={`${step.title}. ${step.state === 'done' ? 'Done' : step.state === 'waiting' ? 'Waiting for our check' : 'To do'}`} disabled={step.state === 'done'} onPress={() => onGo(step.view)} style={{flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 12, backgroundColor: isNext ? c.soft : 'transparent'}}>
        <Ionicons name={step.state === 'done' ? 'checkmark-circle' : step.state === 'waiting' ? 'time-outline' : 'ellipse-outline'} size={22} color={step.state === 'done' ? '#00AA79' : step.state === 'waiting' ? '#C9A24A' : c.muted}/>
        <View style={{flex: 1}}>
          <Text style={{fontWeight: '700', opacity: step.state === 'done' ? .6 : 1, textDecorationLine: step.state === 'done' ? 'line-through' : 'none'}}>{step.title}</Text>
          {step.state !== 'done' && <Text style={{fontSize: 12, color: c.muted}}>{step.hint}</Text>}
        </View>
        {step.state === 'todo' && <Text style={{fontWeight: '800', color: c.accent}}>{isNext ? 'Start ›' : '›'}</Text>}
      </Pressable>;
    })}
  </View>;
}
