import React, {useState} from 'react';
import {Modal, Pressable, View, useWindowDimensions} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {ResilientImage} from './ResilientImage';
import {ListingMediaGallery} from './ListingMediaGallery';
import {isFlightService} from './flightCards';
import {postStatusLabels, type ProviderPost} from './providerPublishingPolicy';

export function ProviderPostGrid({items, kind, busy, onEdit, onArchive, onSubmit, onAvailability, onFlights}: {onFlights?: (item: ProviderPost) => void; items: ProviderPost[]; kind: 'products' | 'listings'; busy: boolean; onEdit: (item: ProviderPost) => void; onArchive: (item: ProviderPost) => void; onSubmit: (item: ProviderPost) => void; onAvailability: (item: ProviderPost) => void}) {
  const c = useAccountDesign(), inset = useSafeAreaInsets(), screen = useWindowDimensions();
  const [actions, setActions] = useState<ProviderPost | null>(null), [media, setMedia] = useState<ProviderPost | null>(null), [mediaSize, setMediaSize] = useState({width: 0, height: 0});
  const photos = (item: ProviderPost): string[] => kind === 'products' ? item.image_urls || [] : item.media_urls || [];
  const videos = (item: ProviderPost): string[] => kind === 'products' ? item.video_urls || [] : item.attributes?.video_urls || [];
  const status = (item: ProviderPost) => (kind === 'products' ? item.moderation_status : item.status) || 'draft';
  const noun = kind === 'products' ? 'product' : 'service';
  const color = (value: string) => value === 'approved' ? c.accent : value === 'pending' ? '#F5CF65' : ['rejected', 'suspended'].includes(value) ? c.danger : c.muted;
  const action = (label: string, icon: keyof typeof Ionicons.glyphMap, fn: () => void, danger = false) => <Pressable accessibilityRole="button" disabled={busy} onPress={() => {setActions(null); fn();}} style={{minHeight: 54, paddingVertical: 13, flexDirection: 'row', gap: 12, alignItems: 'center', borderBottomWidth: 1, borderColor: c.line}}><Ionicons name={icon} size={22} color={danger ? c.danger : c.text}/><Text style={{flex: 1, fontWeight: '700', color: danger ? c.danger : c.text}}>{label}</Text><Ionicons name="chevron-forward" size={18} color={c.muted}/></Pressable>;
  return <>
    <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 12}}>{items.map(item => <View key={item.id} style={{width: '47%', flexGrow: 1, maxWidth: '49%', borderWidth: 1, borderColor: c.line, borderRadius: 16, overflow: 'hidden', backgroundColor: c.surface}}>
      <Pressable accessibilityRole="button" accessibilityLabel={`See photos and videos for ${item.title}`} disabled={busy} onPress={() => setMedia(item)}>
        <ResilientImage uri={photos(item)[0] || ''} fallbackUri="" resizeMode="cover" style={{width: '100%', aspectRatio: 1}}/>
        <View style={{position: 'absolute', right: 8, top: 8, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 8, padding: 5, backgroundColor: '#0009'}}><Ionicons name="images-outline" size={15} color="#FFF"/><Text style={{color: '#FFF', fontSize: 12}}>{photos(item).length}</Text>{videos(item).length > 0 && <Ionicons name="videocam-outline" size={15} color="#FFF"/>}</View>
      </Pressable>
      <View style={{padding: 10, gap: 6}}><Text numberOfLines={2} style={{fontWeight: '700', minHeight: 36}}>{item.title || 'No name yet'}</Text><View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4}}><View style={{flexShrink: 1, borderWidth: 1, borderColor: color(status(item)), borderRadius: 16, paddingHorizontal: 8, paddingVertical: 4}}><Text numberOfLines={1} style={{fontSize: 12, color: color(status(item)), textTransform: 'capitalize'}}>{postStatusLabels[status(item)] || status(item)}</Text></View><Pressable accessibilityRole="button" accessibilityLabel={`Actions for ${item.title}`} disabled={busy} hitSlop={4} onPress={() => setActions(item)} style={{minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center'}}><Ionicons name="ellipsis-horizontal" size={24} color={c.text}/></Pressable></View></View>
    </View>)}</View>
    {actions && <Modal transparent animationType="slide" onRequestClose={() => setActions(null)}><View style={{flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008'}}><Pressable accessibilityRole="button" accessibilityLabel="Close" style={{flex: 1}} onPress={() => setActions(null)}/><View accessibilityViewIsModal style={{backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: inset.bottom + 20}}><View style={{alignSelf: 'center', width: 48, height: 5, borderRadius: 3, backgroundColor: c.muted, marginBottom: 16}}/><Text style={{fontSize: 22, fontWeight: '700'}}>{actions.title}</Text>{!!actions.moderation_notes && <Text style={{color: c.danger, marginTop: 8}}>{actions.moderation_notes}</Text>}{action('See photos and videos', 'images-outline', () => setMedia(actions))}{status(actions) !== 'archived' && action(`Edit ${noun}`, 'create-outline', () => onEdit(actions))}{['draft', 'rejected'].includes(status(actions)) && action('Send for approval', 'checkmark-circle-outline', () => onSubmit(actions))}{kind === 'listings' && onFlights && isFlightService(actions.category, actions.title) && action('My flights and prices', 'airplane-outline', () => onFlights(actions))}{kind === 'listings' && status(actions) !== 'archived' && action('Set when you are free', 'calendar-outline', () => onAvailability(actions))}{status(actions) !== 'archived' && action(`Remove ${noun}`, 'archive-outline', () => onArchive(actions), true)}</View></View></Modal>}
    {media && <Modal animationType="slide" onRequestClose={() => setMedia(null)}><View style={{flex: 1, backgroundColor: '#000', paddingTop: inset.top, paddingBottom: inset.bottom}}>
      {/* The title has its own row, and nothing sits under the clock or the phone's own buttons. */}
      <View style={{paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10}}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close photos" onPress={() => setMedia(null)} style={{width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000000A0'}}><Ionicons name="close" size={26} color="#FFF"/></Pressable>
        <Text numberOfLines={2} style={{flex: 1, color: '#FFF', fontSize: 18, fontWeight: '700', textShadowColor: '#000000CC', textShadowRadius: 4}}>{media.title}</Text>
      </View>
      <View onLayout={event => {const {width, height} = event.nativeEvent.layout; if (width > 0 && height > 0) setMediaSize({width, height});}} style={{flex: 1}}>
      {photos(media).length + videos(media).length > 0 ? <ListingMediaGallery key={media.id} images={photos(media)} videos={videos(media)} width={mediaSize.width || screen.width} height={mediaSize.height || screen.height}/> : <Text style={{color: '#FFF', padding: 16}}>No photos or videos yet.</Text>}
      </View>
    </View></Modal>}
  </>;
}
