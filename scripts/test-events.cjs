/* global __dirname */
// Events v1 in the app: links, notification routing, dates, prices, the form's checks and the wiring.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const load=(file,mods={})=>{const m={exports:{}};vm.runInNewContext(ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{exports:m.exports,require:name=>mods[name]??{},URL,URLSearchParams,Date,Number,Math});return m.exports;};
const id='8a03f46e-52fb-4224-a7c4-f974c6448b15';
const links=load('components/shareLinks.ts');
assert.equal(links.eventLink(id),`https://atlxpres.com/a/e/${id}`);
assert.equal(links.eventLinkTarget(`https://atlxpres.com/a/e/${id.toUpperCase()}/`),id);
assert.equal(links.eventLinkTarget(`https://atlxpres.com/a/p/${id}`),null,'a product link is not an event');
assert.equal(links.advertLinkTarget(`https://atlxpres.com/a/e/${id}`),null,'an event link never opens as an advert');
assert.equal(links.eventLinkTarget(`https://evil.test/a/e/${id}`),null);
const dest=load('components/notificationDestination.ts').notificationDestination;
assert.deepEqual({...dest({notification_type:'event_reminder',event_id:id})},{tab:'event',eventId:id});
assert.deepEqual({...dest({data:JSON.stringify({event_id:id}),type:'event_cancelled'})},{tab:'event',eventId:id});
assert.equal(dest({provider_event_id:id,provider_view:'messages',conversation_id:id}).tab,'provider','business chat notifications still open the business chat');
const api=load('components/eventsApi.ts',{'./config':{API_URL:'https://api.test'},'./utils':{fetchJSONWithTimeout:async()=>({response:{ok:true},body:{}})}});
assert.equal(api.eventQuery({when:'weekend',lat:6.51234,lng:3.3,campus:' LASU '},'c1'),'?when=weekend&campus=LASU&lat=6.5123&lng=3.3000&cursor=c1');
assert.equal(api.eventQuery({}),'');
assert.equal(api.eventPrice({free:true,price_ngn:null}),'Free');
assert.match(api.eventPrice({free:false,price_ngn:5000}),/₦5,000/);
assert.equal(api.linkSite('https://www.Shop.ng/tickets?x=1'),'shop.ng','link shows the site name');
assert.equal(api.linkSite('http://shop.ng'),'','only secure links show');
assert.equal(api.linkSite('https://user@evil.com'),'','no hidden logins');
assert.equal(api.eventMapUrl({latitude:6.43,longitude:3.47,venue:'Nautica',campus:'',city:'Lekki',region:'Lagos'}),'https://www.google.com/maps/search/?api=1&query=6.43%2C3.47','directions use the pin');
assert.equal(api.eventMapUrl({latitude:null,longitude:null,venue:'Nautica Beach Resort',campus:'',city:'Lekki',region:'Lagos'}),'https://www.google.com/maps/search/?api=1&query=Nautica%20Beach%20Resort%2C%20Lekki%2C%20Lagos','or the venue name');
assert.equal(api.draftFromEvent({link_url:'https://shop.ng'}).link_url,'https://shop.ng','editing keeps the link');
const now=Date.parse('2026-12-23T10:00:00Z');
assert.equal(api.eventWhen({starts_at:'2026-12-23T09:00:00Z',ends_at:'2026-12-23T12:00:00Z'},now),'Happening now');
assert.match(api.eventWhen({starts_at:'2026-12-24T19:00:00Z',ends_at:'2026-12-25T01:00:00Z'},now),/^Tomorrow · /);
const draft={...api.emptyEventDraft(),poster_url:'https://cdn.test/p.jpg',title:'Freshers Night',venue:'Main Hall',city:'Ojo'};
assert.equal(api.eventDraftError(draft),'');
assert.match(api.eventDraftError({...draft,poster_url:''}),/poster/);
assert.match(api.eventDraftError({...draft,ends_at:draft.starts_at}),/end after/);
assert.match(api.eventDraftError({...draft,starts_at:'2020-01-01T10:00:00Z',ends_at:'2020-01-01T12:00:00Z'}),/already ended/);
assert.match(api.eventDraftError({...draft,ends_at:new Date(Date.parse(draft.starts_at)+15*86400000).toISOString()}),/14 days/);
assert.equal(api.EVENT_VIDEO_SECONDS,120,'event videos are up to 2 minutes');
const app=read('App.tsx');
assert.match(app,/accessibilityLabel="Events: parties, campus events and shows"/,'Home shows an Events button');
assert.match(app,/if\(destination\.tab==='event'\)\{[^}]*setEventsView\(\{open:true,id:destination\.eventId\}\)/,'a reminder opens its event');
assert.match(app,/const eventId=eventLinkTarget\(url\);if\(eventId\)\{closeSponsoredViewer\(\);setPendingEvent\(eventId\);return;\}/,'a shared event link opens the event');
const work=read('components/ProviderWorkspace.tsx');
assert.match(work,/view === 'events' \? <NativeProviderEvents embedded/,'businesses manage events from My business');
assert.match(read('components/NativeProviderEvents.tsx'),/stream-upload'[^\n]*purpose:'event'/,'event videos ask the server for the 2 minute event limit');
const sheet=read('components/AdvertCommentsSheet.tsx');
assert.match(sheet,/thumbs-down/);assert.doesNotMatch(sheet,/dislikes/,'the thumbs-down count is never shown');
const viewer=read('components/SponsoredViewer.tsx');
assert.match(viewer,/if\(reaction==='save'&&!was&&onOpenSaved\)flashSaved\(\)/,'saving an advert shows the Saved bar');
assert.match(viewer,/accessibilityLabel="Saved\. View all saved adverts" onPress=\{\(\)=>\{setSavedBar\(false\);onClose\(\);onOpenSaved\?\.\(\);\}\}/,'View all closes the viewer and opens saved adverts');
assert.match(viewer,/if\(reaction==='save'\)\{if\(savedTimer\.current\)clearTimeout\(savedTimer\.current\);setSavedBar\(false\);\}Alert/,'a failed save hides the Saved bar');
assert.match(app,/onOpenSaved=\{\(\)=>setShowSaved\(true\)\}/,'the viewer host opens the saved list');
assert.match(app,/accessibilityLabel="Saved adverts" onPress=\{\(\) => setShowSaved\(true\)\}/,'Home has a Saved button for signed-in people');
{const viewer=read('components/EventsViewer.tsx'),form=read('components/NativeProviderEvents.tsx');
assert.match(viewer,/accessibilityLabel=\{`\$\{place\}\. Get directions`\} onPress=\{\(\) => void Linking\.openURL\(eventMapUrl\(event\)\)/,'tapping the venue opens directions');
assert.match(viewer,/This site is run by the organiser, not ATL Xpres/,'the organiser link warns before leaving the app');
assert.match(form,/field\('Link \(optional\)', draft\.link_url/,'the form has a link field');}
{const viewer=read('components/EventsViewer.tsx');
assert.match(viewer,/<RailShape path=\{HEART_PATH\} color=\{event\.loved \? LOVED_RED : '#FFF'\}\/>/,'the event heart is a drawn red shape (high-contrast phones turned the font icon black)');
assert.doesNotMatch(viewer,/name=\{event\.loved \? 'heart'/,'no font heart left');
assert.match(viewer,/<View pointerEvents="none" style=\{StyleSheet\.absoluteFill\}><EventVideo/,'the video never takes the tap');
assert.match(viewer,/accessibilityLabel=\{paused \? 'Play video' : 'Pause video'\} accessibilityHint="Hold to play at double speed" delayLongPress=\{HOLD_MS\} onPress=\{\(\) => setPaused\(value => !value\)\} onLongPress=\{\(\) => \{setPaused\(false\); setFast\(true\);\}\} onPressOut=\{\(\) => setFast\(false\)\} style=\{StyleSheet\.absoluteFill\}\/>/,'a tap pauses and plays; holding plays at 2x');
assert.match(viewer,/rate=\{videoRate\(active && fast\)\}/,'events speed up while held');
const speed=read('components/VideoSpeed.tsx');assert.match(speed,/FAST_RATE = 2/);assert.match(speed,/HOLD_MS = 300/);
assert.match(viewer,/measureAhead\(items\.slice\(active, active \+ 4\)/,'next posters are measured ahead');}
console.log('Events passed: share links, reminder routing, filters, dates, prices, form checks, Home button, business screen, comment votes, Saved bar and Saved button.');
// Shared event link while the app starts (owner, 23 Dec): My business opened on top and the event's
// video played unseen behind it. The event reopens in front whenever My business appears.
{const app=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','App.tsx'),'utf8');
require('node:assert/strict').match(app,/<EventsViewer key=\{`\$\{eventsView\.id\|\|'all'\}:\$\{providerWorkspaceVisible\?'business':'customer'\}`\}/,'event stays in front of My business');}

