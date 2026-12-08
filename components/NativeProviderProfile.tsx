import {chooseLibraryMedia} from './mediaLibraryPicker';
import {prepareListingPhoto} from './prepareListingPhoto';
import {ProfileTouch, useProfileViewer} from './ProfileViewer';
import React, {useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Alert, AppState, Pressable, StyleSheet, View} from 'react-native';
import {ThemedText as Text, ThemedTextInput as Input} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {ProviderAccount, verificationImageError} from './nativeProviderPolicy';
import {providerRequest, putProviderPhoto} from './nativeProviderApi';
import {ResilientImage} from './ResilientImage';
import {profileFields as fields, providerProfilePayload} from './providerProfilePolicy';

export function NativeProviderProfile({token, provider, onSaved}: {token: string; provider: ProviderAccount; onSaved: () => Promise<void>}) {
  const viewer = useProfileViewer();
  const c = useAccountDesign(), [form, setForm] = useState<Record<string, string>>(() => Object.fromEntries(fields.map(([key]) => [key, String(provider[key] || '')])));
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  // The chosen photo shows in place, dimmed with a spinner, until it is saved.
  const [uploading, setUploading] = useState<{banner: boolean; uri: string} | null>(null);
  const mounted = useRef(true), flight = useRef(false);
  useEffect(() => {mounted.current = true; return () => {mounted.current = false;};}, []);
  const run = async (action: () => Promise<void>) => {
    if (flight.current) return; flight.current = true; setBusy(true); setError(''); setNotice('');
    try {await action();} catch (failure) {if (mounted.current) setError(failure instanceof Error ? failure.message : 'We could not save your details.');}
    finally {flight.current = false; if (mounted.current) setBusy(false);}
  };
  const button = (label: string, action: () => void) => <Pressable accessibilityRole="button" disabled={busy} onPress={action} style={{borderRadius: 12, padding: 12, minHeight: 44, backgroundColor: c.soft, opacity: 1}}><Text style={{color: c.accent, fontWeight: '700'}}>{label}</Text></Pressable>;
  const media = (banner: boolean) => void run(async () => {
    // No crop screen: on small phones Android often closes ATL while that screen is open, and the
    // chosen photo is lost. Pictures are shown filled to their frame, so a crop is not needed.
    const result = await chooseLibraryMedia({mediaTypes: ['images'], quality: .8}); if (result.canceled) return;
    let asset: {uri: string; mimeType?: string | null; fileSize?: number | null; fileName?: string | null} = result.assets[0];
    setUploading({banner, uri: asset.uri});
    try {
    // Made smaller first (like driver documents), so it uploads fast and is always a JPEG or PNG.
    try {const small = await prepareListingPhoto({uri: asset.uri, mimeType: asset.mimeType === 'image/png' ? 'image/png' : 'image/jpeg', fileSize: asset.fileSize}, banner ? 1600 : 1080); asset = {uri: small.uri, mimeType: small.mimeType, fileSize: small.fileSize, fileName: banner ? 'banner.jpg' : 'profile.jpg'};} catch {/* send the photo as it is */}
    const mime = asset.mimeType || '';
    const validation = verificationImageError(mime, asset.fileSize || 0); if (validation) throw new Error(validation);
    if ((asset.fileSize || 0) > 5 * 1024 * 1024) throw new Error('This photo is too big. Choose one of 5 MB or less.');
    const signed = await providerRequest(token, '/providers/me/uploads/presign', {method: 'POST', body: JSON.stringify({filename: asset.fileName || 'profile.jpg', mime_type: mime, purpose: banner ? 'banner' : 'logo',file_size:asset.fileSize})});
    const processed=await putProviderPhoto(signed.upload_url,asset.uri,mime,5*1024*1024,{token,key:signed.key,processing_required:signed.processing_required,active:()=>mounted.current&&AppState.currentState!=='background'&&AppState.currentState!=='inactive'});
    await providerRequest(token, '/providers/me/media', {method: 'PUT', body: JSON.stringify({[banner ? 'banner_url' : 'photo_url']: processed?.url || signed.view_url})});
    if (mounted.current) {setNotice('Photo changed.'); await onSaved();}
    } catch (failure) {
      // The message under the form is far below these buttons; say it where the person is looking.
      if (mounted.current) Alert.alert('Your photo did not save', failure instanceof Error ? failure.message : 'Please try again.');
      throw failure;
    } finally {if (mounted.current) setUploading(null);}
  });
  const remove = (banner: boolean) => Alert.alert('Remove this photo?', 'You can add another one any time.', [{text: 'Keep image', style: 'cancel'}, {text: 'Remove', style: 'destructive', onPress: () => void run(async () => {await providerRequest(token, '/providers/me/media', {method: 'PUT', body: JSON.stringify({[banner ? 'banner_url' : 'photo_url']: ''})}); if (mounted.current) {setNotice('Photo removed.'); await onSaved();}})}]);
  const save = () => void run(async () => {
    providerProfilePayload(form, {});
    // Fetch current branding immediately before full PATCH, so saving text after a
    // photo change cannot revert the avatar with an older form snapshot.
    const current = await providerRequest(token, '/providers/me');
    await providerRequest(token, '/providers/me', {method: 'PATCH', body: JSON.stringify(providerProfilePayload(form, current))});
    if (mounted.current) {setNotice('Saved.'); await onSaved();}
  });
  return <View style={{gap: 12}}>{!!viewer && <Pressable accessibilityRole="button" accessibilityHint="Opens your business page the way customers see it" onPress={() => viewer.openProfile({kind: 'provider', id: provider.id, name: provider.business_name, identity: provider.provider_identity})} style={{flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, padding: 12, minHeight: 44, borderWidth: 1, borderColor: c.line}}><Text style={{color: c.accent, fontWeight: '700', flex: 1}}>See my page as customers see it</Text><Text style={{color: c.accent}}>›</Text></Pressable>}<View style={{height: 125, backgroundColor: c.soft, borderRadius: 16}}>{uploading?.banner ? <ResilientImage fallbackUri="" uri={uploading.uri} style={{width: '100%', height: 125, borderRadius: 16}}/> : provider.provider_identity?.banner_url && <ProfileTouch image={provider.provider_identity.banner_url}><ResilientImage fallbackUri="" uri={provider.provider_identity.banner_url} style={{width: '100%', height: 125, borderRadius: 16}}/></ProfileTouch>}{uploading?.banner === true && <View style={[StyleSheet.absoluteFill, {alignItems: 'center', justifyContent: 'center', backgroundColor: '#00000066', borderRadius: 16}]}><ActivityIndicator color="#FFF" accessibilityLabel="Uploading your photo"/><Text style={{color: '#FFF', fontWeight: '700', marginTop: 6}}>Uploading your photo…</Text></View>}<View style={{position: 'absolute', bottom: -28, left: 14, width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: c.surface, overflow: 'hidden', backgroundColor: c.soft}}>{uploading && !uploading.banner ? <ResilientImage fallbackUri="" uri={uploading.uri} style={{width: '100%', height: '100%'}}/> : provider.provider_identity?.avatar_url && <ProfileTouch image={provider.provider_identity.avatar_url} style={{width: '100%', height: '100%'}}><ResilientImage fallbackUri="" uri={provider.provider_identity.avatar_url} style={{width: '100%', height: '100%'}}/></ProfileTouch>}{uploading?.banner === false && <View style={[StyleSheet.absoluteFill, {alignItems: 'center', justifyContent: 'center', backgroundColor: '#00000066', borderRadius: 38}]}><ActivityIndicator color="#FFF" accessibilityLabel="Uploading your photo"/></View>}</View></View><View style={{height: 20}}/>{button('Change profile photo', () => media(false))}{button('Change the wide photo at the top', () => media(true))}{!!provider.provider_identity?.avatar_url && button('Remove profile photo', () => remove(false))}{!!provider.provider_identity?.banner_url && button('Remove the wide photo at the top', () => remove(true))}
    {fields.map(([key, label]) => <View key={key} style={{gap: 6}}><Text>{label}</Text><Input accessibilityLabel={label} editable={!busy} value={form[key]} onChangeText={value => setForm(old => ({...old, [key]: value}))} multiline={key === 'description'} keyboardType={key === 'contact_email' ? 'email-address' : key === 'contact_phone' ? 'phone-pad' : 'default'} autoCapitalize={key === 'contact_email' || key === 'website_url' ? 'none' : 'sentences'} style={{borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 12, minHeight: key === 'description' ? 90 : 46}}/></View>)}
    {!!error && <Text accessibilityRole="alert" style={{color: c.danger}}>{error} Refresh before you try again.</Text>}{!!notice && <Text accessibilityRole="alert">{notice}</Text>}{busy && <ActivityIndicator/>}{button('Save', save)}<Text>To change your business type or approval, contact Support.</Text>
  </View>;
}
