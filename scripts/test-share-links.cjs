const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const box={exports:{}};vm.runInNewContext(compile(fs.readFileSync('components/shareLinks.ts','utf8')),{exports:box.exports,URL,Number,encodeURIComponent});
const s=box.exports,id='3f2a8c1e-7b4d-4e2a-9c1f-0a1b2c3d4e5f';
assert.equal(s.advertLink('product',id),'https://atlxpres.com/a/p/'+id);
assert.equal(s.advertLink('service',id),'https://atlxpres.com/a/s/'+id);
const target=x=>{const t=s.advertLinkTarget(x);return t&&t.kind+':'+t.id;};
assert.equal(target('https://atlxpres.com/a/p/'+id),'product:'+id);
assert.equal(target('https://www.atlxpres.com/a/s/'+id.toUpperCase()+'/'),'service:'+id,'www, trailing slash and capitals');
assert.equal(target('across://a/p/'+id),'product:'+id);
for(const bad of ['https://atlxpres.com/a/p/not-an-id','https://atlxpres.com/a/x/'+id,'https://evil.example/a/p/'+id,'http://atlxpres.com/a/p/'+id,'https://atlxpres.com.evil.example/a/p/'+id,'https://user:pw@atlxpres.com/a/p/'+id,'https://atlxpres.com/a/p/'+id+'/more','https://atlxpres.com/jobs/'+id,'',null,'not a url'])
 assert.equal(s.advertLinkTarget(bad),null,'rejected: '+bad);
assert.equal(s.priceLabel(25000,'NGN'),'NGN 25,000');assert.equal(s.priceLabel(null,'NGN'),'Ask for the price');assert.equal(s.priceLabel(5000,'NGN','from'),'From NGN 5,000');
assert.equal(s.advertShareMessage('product',id,'Prestige/Liquid Wall Paper','NGN 25,000'),'Prestige/Liquid Wall Paper (NGN 25,000) on ATL Xpres: https://atlxpres.com/a/p/'+id);
// The app opens these links: Android intent filter, the link receiver, and every advert share uses the link.
const app=JSON.parse(fs.readFileSync('app.json','utf8')).expo.android.intentFilters[0];
assert.equal(app.autoVerify,true);assert.deepEqual(app.data.map(d=>d.scheme+'://'+d.host+d.pathPrefix),['https://atlxpres.com/a/']);
assert.match(fs.readFileSync('App.tsx','utf8'),/const advert=advertLinkTarget\(url\);if\(advert\)\{closeSponsoredViewer\(\);setAdvertOpening\(true\);setPendingAdvert\(advert\);return;\}/);
{const app=fs.readFileSync('App.tsx','utf8');assert.match(app,/const advertLinkReady=stage==='app'&&!!token&&workspaceEntryToken===token;/,'a shared advert waits for sign-in and the start-up check');assert.match(app,/if\(!pendingAdvert\|\|!advertLinkReady\)return;/,'it opens only once the app is ready');assert.match(app,/&& !pendingAdvertRef\.current\) \{if\(provider\)setProviderWorkspaceVisible\(true\);else setShowCustomerEntryAds\(true\);\}/,'the business workspace and opening adverts do not cover a shared advert');}
{const app=fs.readFileSync('App.tsx','utf8');assert.match(app,/setAdvertOpening\(true\);if\(pendingAdvert\.kind==='product'\)setActiveTab\('home'\);void openProfilePostLatest\.current\(pendingAdvert\.kind,pendingAdvert\.id\)\.finally\(\(\)=>setAdvertOpening\(false\)\)/,'a cover stays up until the advert is on screen, and a product lands on Home');assert.match(app,/\{advertOpening&&<View[^>]*zIndex:1000[^]*?Opening the advert…/,'the cover hides the last tab (often Account) while the advert loads');assert.match(app,/const openProfilePost=\(kind:'product'\|'service',id:string\):Promise<void>=>/);}
assert.match(fs.readFileSync('components/SponsoredViewer.tsx','utf8'),/return advertShareMessage\(card\.kind,card\.id/);
assert.match(fs.readFileSync('components/Screens.tsx','utf8'),/advertShareMessage\('product',product\.id/);
console.log('Share links passed: advert links, safe parsing, intent filter, receiver and share text.');
