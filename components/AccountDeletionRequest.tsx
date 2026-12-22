import React, {useEffect, useRef, useState} from 'react';
import {Pressable,View} from 'react-native';
import {AtlSpinner} from './AtlLoader';
import {ThemedText as Text, ThemedTextInput as TextInput} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {requestAccountDeletion} from './accountDeletionTransport';

export function AccountDeletionRequest({token, onOpenSupport}: {token: string; onOpenSupport: () => void}) {
  const c = useAccountDesign(), [expanded, setExpanded] = useState(false), [confirmation, setConfirmation] = useState('');
  const [state, setState] = useState<'idle'|'sending'|'accepted'|'uncertain'>('idle');
  const alive = useRef(true), flight = useRef(false);
  useEffect(() => {alive.current = true; return () => {alive.current = false;};}, []);
  const send = async () => {
    if (flight.current || state !== 'idle' || confirmation.trim() !== 'DELETE') return;
    flight.current = true; setState('sending');
    try {await requestAccountDeletion(token, confirmation); if (alive.current) setState('accepted');}
    catch {if (alive.current) setState('uncertain');}
    finally {flight.current = false;}
  };
  return <View style={{gap: 10, padding: 16, borderWidth: 1, borderColor: c.line, borderRadius: 16, marginBottom: 12}}>
    <Text style={{fontWeight: '700'}}>Delete my account</Text>
    <Text>This deletes your customer account and your business account, with your personal details. It is not the same as removing chats from this phone.</Text>
    {!expanded && <Pressable accessibilityRole="button" onPress={() => setExpanded(true)} style={{paddingVertical: 12}}><Text style={{color: c.danger}}>Ask us to delete my account</Text></Pressable>}
    {expanded && <>
      <Text>We will get your request in Support and reply there. Your account is not deleted at once, and payments or orders you have not finished are not cancelled. We will tell you if there is anything the law says we must keep.</Text>
      {state === 'idle' && <><Text>Type DELETE to confirm</Text><TextInput accessibilityLabel="Type DELETE to confirm that you want to delete your account" value={confirmation} onChangeText={setConfirmation} autoCapitalize="characters" autoCorrect={false} maxLength={12} style={{borderWidth: 1, borderColor: c.line, borderRadius: 10, padding: 12}}/>
        <Pressable accessibilityRole="button" disabled={confirmation.trim() !== 'DELETE'} onPress={() => void send()} style={{padding: 12, opacity: confirmation.trim() === 'DELETE' ? 1 : .5}}><Text style={{color: c.danger, fontWeight: '700'}}>Send request</Text></Pressable></>}
      {state === 'sending' && <AtlSpinner accessibilityLabel="Sending"/>}
      {state === 'accepted' && <Text accessibilityLiveRegion="polite">We got your request. Open Support to see our reply.</Text>}
      {state === 'uncertain' && <Text accessibilityRole="alert" style={{color: c.danger}}>We are not sure if your request reached us. Check Support before you send it again.</Text>}
      {state !== 'sending' && <Pressable accessibilityRole="button" onPress={onOpenSupport} style={{padding: 12}}><Text style={{color: c.accent}}>Open Support</Text></Pressable>}
    </>}
  </View>;
}
