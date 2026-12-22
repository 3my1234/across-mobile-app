import {captureListingMedia,chooseLibraryMedia} from './mediaLibraryPicker';
import {prepareListingPhoto} from './prepareListingPhoto';
import {providerRequest,putProviderPhoto} from './nativeProviderApi';
import {ResilientImage} from './ResilientImage';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { View, Pressable, Alert, ActivityIndicator, AppState, Modal, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ListingMediaGallery } from './ListingMediaGallery';
import * as Crypto from 'expo-crypto';
import { KeyboardScrollView as ScrollView } from './KeyboardScroll';
import { ThemedText as Text, ThemedTextInput as Input } from './ThemeProvider';
import { useAccountDesign } from './AccountDesign';
import { Job, jobWorkTypes, jobsRequest, newJob, withBusinessPlace, jobDeadlineInput, jobDeadlineISO } from './jobsApi';
import { JobDetails } from './JobDetails';
import {AtlRefreshControl, usePullRefresh} from './AtlLoader';
type Allowance = {
    photos_supported?: boolean;
    limit: number;
    used: number;
    remaining: number;
    verified: boolean;
    note: string;
};
export function NativeProviderJobs({ token, onClose, onNavigationGuard }: {
    token: string;
    onClose: () => void;
    onNavigationGuard?: (guard: ((action: () => void) => void) | null) => void;
}) {
    const c = useAccountDesign();
    const screen = useWindowDimensions(), inset = useSafeAreaInsets();
    const [photos, setPhotos] = useState<string[] | null>(null), [photoBox, setPhotoBox] = useState({ width: 0, height: 0 });
    const [items, setItems] = useState<Job[]>([]), [cursor, setCursor] = useState(''), [tab, setTab] = useState('published'), [limits, setLimits] = useState<Allowance | null>(null);
    const [draft, setDraft] = useState<Job | null>(null), [step, setStep] = useState(0), [deadline, setDeadline] = useState(''), [min, setMin] = useState(''), [max, setMax] = useState(''), [dirty, setDirty] = useState(false);
    // New job posts start in the business's own city and state; they can still change them.
    const business = useRef<{ city?: string; state?: string; country_code?: string }>({});
    useEffect(() => { let live = true; void providerRequest(token, '/providers/me').then(data => { if (live && data) business.current = { city: data.city, state: data.state, country_code: data.country_code }; }).catch(() => {}); return () => { live = false; }; }, [token]);
    const [busy, setBusy] = useState(false), [loading, setLoading] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
    const live = useRef(true), epoch = useRef(0), mutation = useRef(false);
    useEffect(() => { live.current = true; return () => { live.current = false; epoch.current++; }; }, []);
    const pull = usePullRefresh(() => load());
    const load = useCallback(async (next = '') => {
        const version = ++epoch.current;
        setLoading(true);
        // List and allowance are independent reads: a slow allowance must not hide jobs.
        const allowance = jobsRequest(token, '/providers/me/jobs/allowance').then(value => {
            if (live.current && version === epoch.current) setLimits(value);
        }).catch(() => {
            if (live.current && version === epoch.current) {
                setLimits(null);
                setError('We could not check how many jobs you can post. Refresh first.');
            }
        });
        try {
            const data = await jobsRequest(token, `/providers/me/jobs?status=${tab}&limit=25${next ? `&cursor=${encodeURIComponent(next)}` : ''}`);
            if (live.current && version === epoch.current) {
                setItems(old => next ? [...old, ...data.items.filter((j: Job) => !old.some(x => x.id === j.id))] : data.items);
                setCursor(data.next_cursor || '');
            }
        } catch (e) {
            if (live.current && version === epoch.current) setError(e instanceof Error ? e.message : 'We could not load your jobs');
        } finally {
            if (live.current && version === epoch.current) setLoading(false);
        }
        void allowance;
    }, [token, tab]);
    useEffect(() => { void load(); return () => { epoch.current++; }; }, [load]);
    useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state === 'active')
        void load(); }); return () => sub.remove(); }, [load]);
    useEffect(() => { onNavigationGuard?.(action => { if (mutation.current)
        return; if (dirty)
        Alert.alert('You have not saved', 'Save before you leave, or lose what you changed.', [{ text: 'Stay here', style: 'cancel' }, { text: 'Leave and lose it', style: 'destructive', onPress: action }]);
    else
        action(); }); return () => onNavigationGuard?.(null); }, [dirty, onNavigationGuard]);
    const edit = (job: Job) => { setDraft(job); setStep(0); setDeadline(jobDeadlineInput(job.deadline)); setMin(job.pay_min == null ? '' : String(job.pay_min)); setMax(job.pay_max == null ? '' : String(job.pay_max)); setDirty(false); setError(''); setNotice(''); };
    const patch = (key: keyof Job, value: unknown) => { setDraft(old => old ? { ...old, [key]: value } : old); setDirty(true); };
    const run = async (action: () => Promise<void>) => { if (mutation.current)
        return; mutation.current = true; setBusy(true); setError(''); setNotice(''); try {
        await action();
    }
    catch (e) {
        if (live.current)
            setError(e instanceof Error ? e.message : 'That did not work. Refresh and try again.');
    }
    finally {
        mutation.current = false;
        if (live.current)
            setBusy(false);
    } };
    const recover = async (id: string) => { const saved = await jobsRequest(token, `/providers/me/jobs/${id}`); if (live.current) {
        edit(saved);
        setNotice('This is the last saved copy. Check it before you save or post.');
    } return saved as Job; };
    const save = async () => {
        if (!draft)
            throw Error('Choose a job first.');
        const amount = (value: string) => { if (!value.trim())
            return null; if (!/^\d+(\.\d{1,2})?$/.test(value.trim()))
            throw Error('Enter the pay using numbers only.'); return Number(value); };
        const payload = { ...draft, deadline: deadline.trim() ? jobDeadlineISO(deadline.trim()) : null, pay_min: amount(min), pay_max: amount(max) };
        try {
            const saved = await jobsRequest(token, `/providers/me/jobs${draft.revision ? `/${draft.id}` : ''}`, { method: draft.revision ? 'PUT' : 'POST', body: JSON.stringify(payload) });
            if (live.current) {
                setDraft(saved);
                setDirty(false);
                setNotice('Saved. Check how it looks before you post it.');
            }
            await load();
            return saved as Job;
        }
        catch (e) {
            setNotice('If your internet stopped, tap "Load the last saved copy" before you try again.');
            throw e;
        }
    };
    const transition = async (status: string) => { if (!draft)
        return; if (dirty)
        throw Error('Save first.'); const result = await jobsRequest(token, `/providers/me/jobs/${draft.id}/status`, { method: 'POST', body: JSON.stringify({ status, revision: draft.revision }) }); if (live.current) {
        setDraft(result);
        setNotice(status === 'published' ? 'Your job is now posted. It uses one of your job places, not your product or service places.' : 'Done. You can still see this job under History.');
    } await load(); };
    const addPhoto=(camera=false)=>void run(async()=>{
        if(!draft||!limits?.photos_supported)throw Error('You cannot add job photos yet.');
        if((draft.image_urls||[]).length>=4)throw Error('You can add up to 4 photos.');
        const current=await save();
        const result=camera?await captureListingMedia(false):await chooseLibraryMedia({mediaTypes:['images'],quality:1,allowsEditing:false});
        if(result.canceled||!live.current)return;
        const prepared=await prepareListingPhoto(result.assets[0]);
        try {
            const signed=await providerRequest(token,'/providers/me/uploads/presign',{method:'POST',body:JSON.stringify({filename:prepared.fileName,mime_type:prepared.mimeType,purpose:'listing',file_size:prepared.fileSize})});
            const processed=await putProviderPhoto(signed.upload_url,prepared.uri,prepared.mimeType,10*1024*1024,{token,key:signed.key,processing_required:signed.processing_required,active:()=>live.current&&AppState.currentState!=='background'});
            if(live.current){setDraft({...current,image_urls:[...(current.image_urls||[]),processed?.url||signed.view_url]});setDirty(true);setNotice('Photo added. Save to keep it.');}
        }finally{prepared.cleanup();}
    });
    const button = (label: string, action: () => void, disabled = false, primary = false) => <Pressable accessibilityRole="button" disabled={busy || disabled} onPress={action} style={{ padding: 13, minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: primary ? c.accent : c.soft, opacity: (busy || disabled) ? .5 : 1 }}><Text style={{ fontWeight: '700', color: primary ? (c.dark ? '#08251B' : '#FFF') : c.accent, textAlign: 'center' }}>{label}</Text></Pressable>;
    const field = (label: string, value: string, onChange: (text: string) => void, multiline = false, maxLength = 1000) => <View style={{ gap: 6 }}><Text style={{ fontWeight: '700' }}>{label}</Text><Input accessibilityLabel={label} value={value} onChangeText={onChange} editable={!busy} multiline={multiline} maxLength={maxLength} style={{ padding: 12, borderColor: c.line, borderWidth: 1, borderRadius: 10, minHeight: multiline ? 100 : 46, textAlignVertical: multiline ? 'top' : 'center' }}/></View>;
    const back = () => { if (busy)
        return; if (draft) {
        if (dirty)
            Alert.alert('Leave without saving?', 'The last copy you saved will stay.', [{ text: 'Stay here', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: () => { setDraft(null); setDirty(false); } }]);
        else
            setDraft(null);
    }
    else
        onClose(); };
    return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 14 }} refreshControl={<AtlRefreshControl {...pull} enabled={!draft}/>}>{button(draft ? 'Back to jobs' : 'Back to listings', back)}<Text accessibilityRole="header" style={{ fontSize: 24, fontWeight: '800' }}>{draft ? 'Post a job' : 'Jobs'}</Text>
 {!!error && <Text accessibilityRole="alert" style={{ color: c.danger }}>{error}</Text>}{!!notice && <Text accessibilityLiveRegion="polite">{notice}</Text>}{busy && <ActivityIndicator />}
 {limits && <View style={{ padding: 14, borderRadius: 12, borderWidth: 1, borderColor: c.line, gap: 6 }}><Text style={{ fontWeight: '700' }}>{limits.remaining} of {limits.limit} job places left</Text><Text style={{ fontSize: 12, color: c.muted }}>{limits.note}</Text>{!limits.verified && <Text style={{ color: c.danger }}>Our team must approve your account before you can post a job.</Text>}{limits.remaining === 0 && <Text style={{ color: c.danger }}>You have used all your job places. Close one job, or wait for its last date, before you post another. You can still write a job and save it.</Text>}</View>}
 {!draft ? <>{button('Post a job', () => edit(withBusinessPlace(newJob(Crypto.randomUUID()), business.current)), false, true)}<View style={{ flexDirection: 'row', gap: 8 }}>{[['published', 'Active'], ['draft', 'Drafts'], ['history', 'History']].map(([value, label]) => <Pressable key={value} onPress={() => setTab(value)} accessibilityRole="tab" accessibilityState={{ selected: tab === value }} style={{ flex: 1, padding: 12, backgroundColor: tab === value ? c.soft : c.surface, borderRadius: 10 }}><Text>{label}</Text></Pressable>)}</View>{loading && <ActivityIndicator />}{!items.length && !loading && <Text>No jobs here.</Text>}{items.map(job => <View key={job.id} style={{ borderWidth: 1, borderColor: c.line, borderRadius: 16, padding: 16, gap: 8 }}>{job.image_urls?.length ? <Pressable accessibilityRole="button" accessibilityLabel={`See the photos for ${job.title || 'this job'}`} onPress={() => setPhotos(job.image_urls || [])}><ResilientImage uri={job.image_urls[0]} resizeMode="cover" style={{ width: '100%', height: 170, borderRadius: 12 }}/>{job.image_urls.length > 1 && <View style={{ position: 'absolute', right: 8, bottom: 8, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 4, backgroundColor: '#000000A0' }}><Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>{job.image_urls.length} photos</Text></View>}</Pressable> : <Text style={{ fontSize: 12, color: c.muted }}>No photos on this job.</Text>}<Text style={{ fontSize: 19, fontWeight: '700' }}>{job.title || 'No name yet'}</Text><Text>{job.city} {job.state}</Text><Text>{job.effective_status || job.status} · {job.deadline ? `Apply by ${new Date(job.deadline).toLocaleDateString()}` : 'No deadline yet'}</Text>{button(job.status === 'removed' ? 'See removed job' : 'See or edit', () => edit(job))}</View>)}{!!cursor && button('Show more', () => void load(cursor), loading)}{button('Refresh', () => void load(), loading)}</> : <>
 {draft.status!=='removed'&&button(draft.status==='published'?'Save changes':'Save draft',()=>void run(async()=>{await save();}))}<Text>Step {step+1} of 4</Text>{draft.status === 'removed' ? <JobDetails job={draft}/> : <><View style={{ flexDirection: 'row', gap: 8 }}>{['Basics', 'How to apply', 'Job photos', 'Preview'].map((label, i) => <Pressable key={label} disabled={busy} onPress={() => setStep(i)} style={{ flex: 1, padding: 10, backgroundColor: step === i ? c.soft : c.surface, borderRadius: 8 }}><Text>{label}</Text></Pressable>)}</View>
 {step === 0 && <>{field('Job title', draft.title, v => patch('title', v), false, 160)}{field('City or area', draft.city, v => patch('city', v), false, 100)}{field('State', draft.state, v => patch('state', v), false, 100)}<Text style={{ fontWeight: '700' }}>Work type</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{jobWorkTypes.map(([value, label]) => <Pressable key={value} disabled={busy} onPress={() => patch('work_type', value)} style={{ padding: 10, borderWidth: 1, borderColor: draft.work_type === value ? c.accent : c.line, borderRadius: 10 }}><Text>{label}</Text></Pressable>)}</View>{field('How long is the work? (optional, for example: one day or permanent)', draft.work_duration, v => patch('work_duration', v), false, 200)}{field('Last day to apply (year-month-day, for example 2026-12-31)', deadline, v => { setDeadline(v); setDirty(true); }, false, 10)}<Text style={{ fontSize: 12 }}>This is the last day people can apply. It is not when the work ends.</Text>{field('What is the work?', draft.description, v => patch('description', v), true, 10000)}{field('What must the person have or know?', draft.requirements, v => patch('requirements', v), true, 6000)}{field('Pay, or lowest pay (optional)', min, v => { setMin(v); setDirty(true); }, false, 15)}{field('Highest pay (optional)', max, v => { setMax(v); setDirty(true); }, false, 15)}{field('Money type (type NGN for naira)', draft.currency_code, v => patch('currency_code', v.toUpperCase()), false, 3)}<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{['hour', 'day', 'week', 'month', 'year', 'project'].map(value => <Pressable key={value} disabled={busy} onPress={() => patch('pay_period', value)} style={{ padding: 10, borderWidth: 1, borderColor: draft.pay_period === value ? c.accent : c.line, borderRadius: 8 }}><Text>/{value}</Text></Pressable>)}</View>{button('Next: how people will apply', () => setStep(1))}</>}
 {step === 1 && <>{(['external', 'email', 'chat'] as const).map(method => <Pressable key={method} disabled={busy} onPress={() => patch('application_method', method)} style={{ padding: 16, borderWidth: 1, borderRadius: 12, borderColor: method === draft.application_method ? c.accent : c.line }}><Text>{method === draft.application_method ? '● ' : '○ '}{method === 'external' ? 'On our website or form' : method === 'email' ? 'Send a CV by email' : 'Apply in ATL Xpres'}</Text></Pressable>)}{draft.application_method === 'external' && field('HTTPS application URL', draft.application_url, v => patch('application_url', v), false, 2048)}{draft.application_method === 'email' && field('Email for applications', draft.application_email, v => patch('application_email', v), false, 254)}{field('Anything people should know before they apply? (optional)', draft.application_instructions, v => patch('application_instructions', v), true, 2000)}{button('Next: job photos',()=>setStep(2),false,true)}</>}
 {step===2&&<><Text style={{fontSize:23,fontWeight:'800'}}>Job photos (optional)</Text><Text>Show where the work is. Up to 4 photos. People see the first photo first.</Text>{!limits?.photos_supported&&<Text>You cannot add photos yet. You can still post the job without photos.</Text>}{(draft.image_urls||[]).map((uri,i)=><View key={uri} style={{gap:8}}><Pressable accessibilityRole="button" accessibilityLabel={`See photo ${i+1} full screen`} onPress={()=>setPhotos(draft.image_urls||[])}><ResilientImage uri={uri} resizeMode="cover" style={{width:'100%',height:i===0?230:130,borderRadius:16}}/></Pressable><View style={{flexDirection:'row',gap:8}}>{i===0?<Text>Main photo</Text>:button('Make this the main photo',()=>patch('image_urls',[uri,...draft.image_urls!.filter(x=>x!==uri)]))}{button('Remove photo',()=>patch('image_urls',draft.image_urls!.filter(x=>x!==uri)))}</View></View>)}<View style={{flexDirection:'row',gap:10}}>{button('Choose photos',()=>addPhoto(false),!limits?.photos_supported||(draft.image_urls||[]).length>=4)}{button('Take photo',()=>addPhoto(true),!limits?.photos_supported||(draft.image_urls||[]).length>=4)}</View>{button('Save and check the job',()=>void run(async()=>{await save();if(live.current)setStep(3);}),false,true)}</>}
 {step === 3 && <><JobDetails job={draft} preview/>{dirty && <Text>Save first to see your changes here before you post.</Text>}{button(draft.status === 'published' ? 'Published' : 'Post this job', () => void run(() => transition('published')), dirty || !draft.revision || !limits?.verified || limits.remaining < 1 || draft.status === 'published', true)}</>}
 {button('Save changes', () => void run(async () => { await save(); }))}{button('Load the last saved copy', () => void run(async () => { await recover(draft.id); await load(); }))}{draft.status === 'published' && <>{button('Stop new applications', () => void run(() => transition('closed')), dirty)}{button('I have found someone', () => void run(() => transition('filled')), dirty)}</>}
 </>}
 </>}
 {!!photos && <Modal animationType="fade" onRequestClose={() => setPhotos(null)}><View onLayout={event => {const {width, height} = event.nativeEvent.layout; if (width > 0 && height > 0) setPhotoBox({width, height});}} style={{ flex: 1, backgroundColor: '#000' }}><ListingMediaGallery images={photos} width={photoBox.width || screen.width} height={photoBox.height || screen.height}/><Pressable accessibilityRole="button" accessibilityLabel="Close photos" onPress={() => setPhotos(null)} style={{ position: 'absolute', top: inset.top + 8, left: 12, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000000A0' }}><Text style={{ color: '#FFF', fontSize: 22, fontWeight: '700' }}>✕</Text></Pressable></View></Modal>}
 </ScrollView>;
}
