import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {Modal,Pressable,ScrollView,View,useWindowDimensions} from 'react-native';
import {AtlSpinner} from './AtlLoader';
import {Ionicons} from '@expo/vector-icons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {ThemedText as Text} from './ThemeProvider';
import {useAccountDesign} from './AccountDesign';
import {ResilientImage} from './ResilientImage';
import {FitImage} from './mediaFit';
import {PinchZoom} from './PinchZoom';
import {ReviewStars} from './ReviewStars';
import {ProviderBadge, type ProviderIdentityData} from './ProviderIdentity';
import {API_URL} from './config';
import {fetchJSONWithTimeout} from './utils';
import {compactCount} from './advertStats';

// Social-app style profile pictures: tap a picture to open that person's or
// business's public page; press and hold to see the picture big.
export type ProfileTarget = {kind: 'provider' | 'customer'; id: string; name?: string; avatar_url?: string; banner_url?: string; identity?: ProviderIdentityData};
type ProfilePost = {kind: 'product' | 'service'; id: string; title: string; image_url: string; price: number | null; currency: string; average_rating: number; review_count: number; has_video?: boolean; views?: number};
type ProviderPage = {about: string; city: string; state: string; member_since: string; review_count: number; average_rating: number; posts: ProfilePost[]; provider_identity?: ProviderIdentityData};
type CustomerPage = {name: string; avatar_url: string; handle: string; member_since: string; review_count: number};
type Viewer = {openProfile: (target: ProfileTarget) => void; openImage: (uri: string) => void};

const ProfileContext = createContext<Viewer | null>(null);
export const useProfileViewer = () => useContext(ProfileContext);

export function joinedText(value?: string) {
  const date = value ? new Date(value) : null;
  return date && !isNaN(date.getTime()) ? `On ATL Xpres since ${date.toLocaleDateString('en-GB', {month: 'long', year: 'numeric'})}` : '';
}
export function postPrice(post: Pick<ProfilePost, 'price' | 'currency'>) {
  return post.price === null || post.price === undefined || !(post.price > 0) ? 'Ask for the price' : `${post.currency || 'NGN'} ${Number(post.price).toLocaleString('en-NG')}`;
}

// Wraps any profile picture or banner. Without a viewer above it (tests, or a
// picture of yourself) it is just the picture.
export function ProfileTouch({target, image, children, style}: {target?: ProfileTarget | null; image?: string; children: React.ReactNode; style?: object}) {
  const viewer = useProfileViewer();
  if (!viewer || (!target?.id && !image)) return <>{children}</>;
  const name = target?.name || target?.identity?.name || 'this profile';
  return <Pressable accessibilityRole="button" accessibilityLabel={`Open ${name}`} accessibilityHint={image ? 'Press and hold to see the picture big' : undefined} hitSlop={4} delayLongPress={350} style={style}
    onPress={target?.id ? () => viewer.openProfile(target) : image ? () => viewer.openImage(image) : undefined}
    onLongPress={image && /^https:\/\//i.test(image) ? () => viewer.openImage(image) : undefined}>{children}</Pressable>;
}

function Stars({rating, count, color}: {rating: number; count: number; color: string}) {
  return <View accessible accessibilityLabel={count ? `Rated ${rating.toFixed(1)} from ${count} reviews` : 'No reviews yet'} style={{flexDirection: 'row', alignItems: 'center', gap: 2}}>
    <ReviewStars rating={count ? rating : 0} size={15}/>
    <Text style={{marginLeft: 5, fontSize: 13, color}}>{count ? `${rating.toFixed(1)} (${count})` : 'No reviews yet'}</Text>
  </View>;
}

// One tile: the cover picture fills it, a play mark if it has a video, and along the
// bottom the title, the view count and the price, in white over a soft shadow.
const tileShadow = {textShadowColor: '#000000CC', textShadowRadius: 4, textShadowOffset: {width: 0, height: 1}};
export function ProfileGridTile({post, width, height, soft, accent, onPress}: {post: ProfilePost; width: number; height: number; soft: string; accent: string; onPress: () => void}) {
  const views = Math.max(0, Number(post.views) || 0);
  return <Pressable accessibilityRole="button" accessibilityLabel={`Open ${post.title}. ${postPrice(post)}${post.has_video ? '. Has a video' : ''}. ${views} ${views === 1 ? 'view' : 'views'}`} onPress={onPress} style={{width, height, backgroundColor: soft, overflow: 'hidden'}}>
    {post.image_url ? <ResilientImage uri={post.image_url} fallbackUri="" resizeMode="cover" style={{width: '100%', height: '100%'}}/> : <View style={{flex: 1, alignItems: 'center', justifyContent: 'center'}}><Ionicons name={post.kind === 'product' ? 'bag-outline' : 'construct-outline'} size={30} color={accent}/></View>}
    {post.has_video && <Ionicons name="play" size={18} color="#FFF" style={[{position: 'absolute', top: 6, right: 6}, tileShadow]}/>}
    <View pointerEvents="none" style={{position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 6, paddingTop: 18, paddingBottom: 5, backgroundColor: 'rgba(0,0,0,0.28)'}}>
      <Text numberOfLines={1} style={[{color: '#FFF', fontSize: 12, fontWeight: '700'}, tileShadow]}>{post.title}</Text>
      <View style={{flexDirection: 'row', alignItems: 'center', gap: 3}}>
        <Ionicons name="play-outline" size={12} color="#FFF" style={tileShadow}/>
        <Text style={[{color: '#FFF', fontSize: 12, fontWeight: '700'}, tileShadow]}>{compactCount(views)}</Text>
        <Text numberOfLines={1} style={[{color: '#FFF', fontSize: 11, flexShrink: 1, marginLeft: 4}, tileShadow]}>{postPrice(post)}</Text>
      </View>
    </View>
  </Pressable>;
}

export function ProfileViewerProvider({token, onOpenPost, children}: {token: string | null; onOpenPost: (kind: 'product' | 'service', id: string) => void; children: React.ReactNode}) {
  const c = useAccountDesign(), inset = useSafeAreaInsets(), screen = useWindowDimensions();
  const [target, setTarget] = useState<ProfileTarget | null>(null), [image, setImage] = useState('');
  const [provider, setProvider] = useState<ProviderPage | null>(null), [customer, setCustomer] = useState<CustomerPage | null>(null);
  const [loading, setLoading] = useState(false), [error, setError] = useState(''), request = useRef(0);
  const load = useCallback(async (next: ProfileTarget) => {
    const mine = ++request.current;
    setLoading(true); setError(''); setProvider(null); setCustomer(null);
    try {
      const path = next.kind === 'provider' ? `/api/v1/marketplace/providers/${encodeURIComponent(next.id)}/profile` : `/api/v1/users/${encodeURIComponent(next.id)}/profile`;
      if (next.kind === 'customer' && !token) throw Error('Sign in to see this profile.');
      const {response, body} = await fetchJSONWithTimeout(`${API_URL}${path}`, {headers: token ? {Authorization: `Bearer ${token}`} : {}}, 12000);
      if (mine !== request.current) return;
      if (!response.ok) throw Error(typeof body?.message === 'string' && body.message ? body.message : 'This profile did not load. Please try again.');
      if (next.kind === 'provider') setProvider(body); else setCustomer(body);
    } catch (problem) {
      if (mine === request.current) setError(problem instanceof Error && !/fetch|network|abort/i.test(problem.message) ? problem.message : 'No connection. Check your internet and try again.');
    } finally {if (mine === request.current) setLoading(false);}
  }, [token]);
  useEffect(() => {if (target) void load(target);}, [target, load]);
  const viewer = useMemo<Viewer>(() => ({openProfile: next => {if (next.id) setTarget(next);}, openImage: uri => {if (uri) setImage(uri);}}), []);
  const close = () => {request.current++; setTarget(null);};
  const identity: ProviderIdentityData | undefined = provider?.provider_identity || target?.identity;
  const name = (target?.kind === 'provider' ? identity?.name : customer?.name) || target?.name || '';
  const avatar = (target?.kind === 'provider' ? identity?.avatar_url : customer?.avatar_url) || target?.avatar_url || '';
  const banner = target?.kind === 'provider' ? identity?.banner_url || target?.banner_url || '' : '';
  // A TikTok-style grid: three tall tiles a row, edge to edge, hairline gaps.
  const gap = 2, tile = Math.floor((screen.width - gap * 2) / 3), tileHeight = Math.round(tile * 4 / 3);
  const hold = (uri: string) => /^https:\/\//i.test(uri) ? () => setImage(uri) : undefined;
  return <ProfileContext.Provider value={viewer}>
    {children}
    {!!target && <Modal animationType="slide" onRequestClose={close}>
      <View style={{flex: 1, backgroundColor: c.background}}>
        <ScrollView contentContainerStyle={{paddingBottom: inset.bottom + 32}}>
          <Pressable accessibilityRole={banner ? 'button' : undefined} accessibilityLabel={banner ? 'See the cover picture' : undefined} disabled={!banner} onPress={hold(banner)} onLongPress={hold(banner)} style={{height: 150 + inset.top, backgroundColor: c.soft}}>
            {!!banner && <ResilientImage uri={banner} fallbackUri="" resizeMode="cover" style={{width: '100%', height: '100%'}}/>}
          </Pressable>
          <View style={{paddingHorizontal: 16, marginTop: -46, gap: 10}}>
            <Pressable accessibilityRole={avatar ? 'button' : undefined} accessibilityLabel={avatar ? 'See the profile picture' : undefined} disabled={!avatar} onPress={hold(avatar)} onLongPress={hold(avatar)} style={{width: 92, height: 92, borderRadius: 46, borderWidth: 4, borderColor: c.background, backgroundColor: c.soft, overflow: 'hidden', alignItems: 'center', justifyContent: 'center'}}>
              {avatar ? <ResilientImage uri={avatar} fallbackUri="" resizeMode="cover" style={{width: '100%', height: '100%'}}/> : <Text style={{fontSize: 34, fontWeight: '800'}}>{(name || '?').slice(0, 1).toUpperCase()}</Text>}
            </Pressable>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}><Text accessibilityRole="header" style={{fontSize: 24, fontWeight: '800', flexShrink: 1}}>{name || ' '}</Text>{identity && target.kind === 'provider' && <ProviderBadge identity={identity} size={22}/>}</View>
            {target.kind === 'provider' && <>
              {identity?.verified && <Text style={{color: c.muted}}>{identity.paid_active && identity.tier ? `Verified business · ${identity.tier[0].toUpperCase()}${identity.tier.slice(1)} plan` : 'Verified business'}</Text>}
              {provider && <Stars rating={provider.average_rating} count={provider.review_count} color={c.muted}/>}
              {!!provider && !![provider.city, provider.state].filter(Boolean).length && <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}><Ionicons name="location-outline" size={16} color={c.muted}/><Text style={{color: c.muted}}>{[provider.city, provider.state].filter(Boolean).join(', ')}</Text></View>}
              {!!provider?.member_since && <Text style={{color: c.muted}}>{joinedText(provider.member_since)}</Text>}
              {!!provider?.about && <Text style={{fontSize: 15, lineHeight: 22}}>{provider.about}</Text>}
            </>}
            {target.kind === 'customer' && customer && <>
              {!!customer.handle && <Text style={{color: c.muted}}>@{customer.handle}</Text>}
              <Text style={{color: c.muted}}>{joinedText(customer.member_since)}</Text>
              <Text style={{color: c.muted}}>{customer.review_count ? `${customer.review_count} review${customer.review_count === 1 ? '' : 's'} written` : 'No reviews written yet'}</Text>
              <Text style={{fontSize: 12, color: c.muted}}>Phone numbers, emails and addresses are private and never shown here.</Text>
            </>}
            {loading && <AtlSpinner style={{marginTop: 16}}/>}
            {!!error && <View style={{gap: 10, marginTop: 8}}><Text accessibilityRole="alert" style={{color: c.danger}}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load(target)} style={{alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: c.line}}><Text style={{fontWeight: '700', color: c.accent}}>Try again</Text></Pressable></View>}
            {provider && <Text style={{fontSize: 16, fontWeight: '800', marginTop: 12}}>{provider.posts.length ? `Posts (${provider.posts.length})` : 'No products or services on show right now.'}</Text>}
          </View>
          {!!provider?.posts.length && <View style={{flexDirection: 'row', flexWrap: 'wrap', gap, marginTop: 10}}>{provider.posts.map(post => <ProfileGridTile key={`${post.kind}:${post.id}`} post={post} width={tile} height={tileHeight} soft={c.soft} accent={c.accent} onPress={() => {close(); onOpenPost(post.kind, post.id);}}/>)}</View>}
        </ScrollView>
        <Pressable accessibilityRole="button" accessibilityLabel="Close profile" onPress={close} style={{position: 'absolute', top: inset.top + 8, left: 12, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000000A0'}}><Ionicons name="arrow-back" size={24} color="#FFF"/></Pressable>
      </View>
    </Modal>}
    {!!image && <Modal animationType="fade" transparent={false} onRequestClose={() => setImage('')}>
      <View style={{flex: 1, backgroundColor: '#000'}}>
        <PinchZoom style={{flex: 1, width: '100%'}}><FitImage backdrop="none" uri={image} fallbackUri="" style={{flex: 1, width: '100%'}}/></PinchZoom>
        <Pressable accessibilityRole="button" accessibilityLabel="Close picture" onPress={() => setImage('')} style={{position: 'absolute', top: inset.top + 8, left: 12, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000000A0'}}><Ionicons name="close" size={26} color="#FFF"/></Pressable>
      </View>
    </Modal>}
  </ProfileContext.Provider>;
}
