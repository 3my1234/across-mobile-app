/* Feed rule (owner, Dec 2026): tall media fills the screen; square or wide media is shown
   whole at the TOP on a plain dark fill with the details below; no blur; "New" + grey stars. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const scope={exports:{},require:name=>name==='react'?{useState:()=>[null,()=>{}],useEffect:()=>{}}:name==='react-native'?{StyleSheet:{absoluteFill:{position:'absolute'}},View:'View'}:{},Math};
vm.runInNewContext(ts.transpileModule(read('components/mediaFit.tsx'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.React}}).outputText,scope);
const {topBox,tiktokFit}=scope.exports,phone={width:400,height:860};
assert.equal(topBox({width:1080,height:1920},phone,90),null,'a tall video fills the screen');
assert.equal(tiktokFit({width:1080,height:1920},phone),'cover');
const wide=topBox({width:1920,height:1080},phone,90);
assert.equal(wide.top,90);assert.equal(Math.round(wide.height),225,'a wide video is shown whole at the top, full width');
const square=topBox({width:1000,height:1000},phone,90);
assert.equal(square.height,400,'a square photo is shown whole at the top');
assert.ok(topBox({width:1000,height:3000},{width:400,height:300},90),'an odd shape never covers the details');
assert.equal(topBox(null,phone,90),null,'unknown size: shown whole in the middle until it loads');
// Once the details card is measured, the picture is centred between the top bar and the card.
const room=860-90-230,threeFour=topBox({width:900,height:1200},phone,90,230);
assert.deepEqual([threeFour.top,threeFour.height],[0,630],'a 3:4 phone photo fills the frame from the top of the screen to the details card');
assert.equal(scope.exports.frameFit({width:900,height:1200},phone,230),'cover','with a small trim, no bars');
assert.equal(scope.exports.frameFit({width:1000,height:1000},phone,230),'contain','a square photo is shown whole');
assert.equal(scope.exports.frameFit({width:900,height:1200},{width:411,height:914},198),'cover','3:4 also fills a tall 20:9 phone');
assert.equal(scope.exports.frameFit({width:1080,height:1350},{width:411,height:914},198),'contain','4:5 is shown whole');
assert.equal(scope.exports.frameFit({width:1000,height:1000},phone,0),'contain','before the card is measured, shown whole');
const wideC=topBox({width:1920,height:1080},phone,90,230);
assert.equal(Math.round(wideC.top),Math.round(90+(room-225)/2),'a wide photo gets two even bands, not one big gap');
assert.ok(wideC.top+wideC.height<=860-230,'never under the details card');
assert.equal(topBox({width:1080,height:1920},phone,90,230),null,'tall still fills the screen');
// Photo shapes are remembered, so a photo scrolled back to is placed at once (no jump).
assert.equal(scope.exports.knownSize('https://x/a.jpg'),null);
scope.exports.rememberSize('https://x/a.jpg',{width:900,height:1200});
assert.equal(JSON.stringify(scope.exports.knownSize('https://x/a.jpg')),'{"width":900,"height":1200}','a photo shape is remembered');
scope.exports.rememberSize('https://x/b.jpg',{width:0,height:0});assert.equal(scope.exports.knownSize('https://x/b.jpg'),null,'a broken size is ignored');
const viewer=read('components/SponsoredViewer.tsx'),slides=read('components/AdSlides.tsx');
assert.match(viewer,/<FitImage backdrop="top" top=\{top\}/,'advert photos sit at the top');
assert.match(viewer,/style=\{topBox\(videoSize,box,top,bottom\)\|\|StyleSheet\.absoluteFill\} contentFit=\{topBox\(videoSize,box,top,bottom\)\?frameFit\(videoSize,box,bottom\)/,'videos follow the frame rule');
assert.match(viewer,/const placed=topBox\(posterSize,box,top,bottom\)/,'video covers sit at the top');
assert.match(slides,/<FitImage backdrop="top" top=\{top\}/,'extra photos follow the same rule');
assert.match(viewer,/const mediaBottomFor=\(card:DiscoveryCard\)=>\{const h=captions\[adKey\(card\)\]\|\|rememberedCaption;return h\?inset\.bottom\+8\+h\+14:0;\}/,'the space below is that advert\'s own measured details card (a shared height made photos jump, build 115)');
assert.match(read('components/mediaFit.tsx'),/opacity: media \? 1 : 0/,'a photo stays hidden until it can be placed');
assert.match(viewer,/measureAhead\(feed\.slice\(index,index\+4\)/,'the next adverts are measured ahead');
assert.match(viewer,/rememberedCaption=h;/,'the details card height is remembered between viewers (used until an advert measures its own)');
assert.doesNotMatch(viewer+slides,/blurRadius/,'no blurred copy behind adverts');
assert.match(viewer,/\{labels\.rating\|\|'New'\}/,'no reviews yet shows New');
assert.match(viewer,/stroke=\{labels\.rating\?'#FFC83D':'#AAB0AD'\}/,'and grey stars');
// Pages must not jump as they fill in (owner's build 115 video, 23 Dec 2026).
const app=read('App.tsx'),market=read('components/MarketplaceScreen.tsx');
assert.match(app,/supportTickets\.length === 0 && !supportError && \(supportLoading \|\| \(!!token && !supportTicketsKnown\)\) \? <AtlSpinner/,'Support shows the loader until the list is known, and only in place of an empty list');
assert.doesNotMatch(app,/\{supportLoading \? <AtlSpinner/,'no loader above tickets that then jumps away');
assert.match(app,/setSupportTickets\(\[\]\); setSupportTicketsKnown\(false\)/,'signing out forgets the list');
assert.match(app,/setSupportLoading\(false\); setSupportTicketsKnown\(true\);/,'any finished load makes the list known (error included)');
assert.match(market,/<View style=\{styles\.locationStrip\}>/,'the Services location line is always drawn');
assert.doesNotMatch(market,/\(nearby \|\| cacheNotice\) && <View style=\{styles\.locationStrip\}/,'it must not appear late and push the list down');
assert.match(market,/locating \? "Finding services near you…" : "Everywhere"/);
assert.match(market,/finally \{\n\s*setLocating\(false\);/,'the look-up always ends the Finding state');
console.log('Feed layout passed: tall fills, square/wide whole and centred above the details, plain dark, New + grey stars.');
