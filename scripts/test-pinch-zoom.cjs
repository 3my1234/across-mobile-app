/* Two-finger zoom on advert and event media, as on TikTok (owner, 22 Dec 2026). */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const scope={exports:{},require:name=>name==='react'?(()=>{const R={useRef:v=>({current:v}),useMemo:f=>f(),useContext:()=>null,useState:v=>[v,()=>{}],createContext:v=>({Provider:'Provider',value:v})};return {...R,default:R,__esModule:true};})():name==='react-native'?{Animated:{Value:function(){}}}:{},Math};
vm.runInNewContext(ts.transpileModule(read('components/PinchZoom.tsx'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.React}}).outputText,scope);
const {pinchState,pinchTransform,twoFingers,ZOOM_RULES,MAX_ZOOM,nearestPage}=scope.exports;
assert.equal(pinchState([{pageX:0,pageY:0}]),null,'one finger is never a pinch');
const start=pinchState([{pageX:100,pageY:400},{pageX:300,pageY:400}]);
assert.equal(start.distance,200);assert.equal(start.centre.x,200);
const middle={x:200,y:400};
const twice=pinchTransform(start,{distance:400,centre:{x:200,y:400}},middle);
assert.equal(twice.scale,2,'fingers twice as far apart = 2x');assert.equal(Math.abs(twice.x),0);assert.equal(Math.abs(twice.y),0);
assert.equal(pinchTransform(start,{distance:100,centre:start.centre},middle).scale,1,'never smaller than the screen');
assert.equal(pinchTransform(start,{distance:5000,centre:start.centre},middle).scale,MAX_ZOOM,'capped');
const offCentre=pinchTransform({distance:200,centre:{x:100,y:300}},{distance:400,centre:{x:100,y:300}},{x:200,y:400});
assert.equal(offCentre.x,100);assert.equal(offCentre.y,100,'the point between the fingers stays under them');
const zoom=read('components/PinchZoom.tsx'),viewer=read('components/SponsoredViewer.tsx'),events=read('components/EventsViewer.tsx');
// Native pinch (react-native-gesture-handler): the phone's own recogniser, which needs two fingers
// and stops the page scrolling. The old touch-system version never worked on phones.
assert.match(zoom,/from 'react-native-gesture-handler'/,'uses the native gesture library');
// Build 113: the built-in pinch lost the race to scrolling lists (~10 tries). The zoom now claims
// the touch the moment a second finger lands, before any list can scroll.
assert.deepEqual({...ZOOM_RULES},{minPointers:2,minDistance:0},'claims on the second finger, at zero distance');
assert.match(zoom,/\.minPointers\(ZOOM_RULES\.minPointers\)/);assert.match(zoom,/\.minDistance\(ZOOM_RULES\.minDistance\)/);
assert.doesNotMatch(zoom,/Gesture\.Pinch\(\)/,'not the slow built-in pinch');
assert.equal(twoFingers([{x:1,y:1}]),null,'one finger never zooms');
assert.equal(twoFingers([{x:0,y:0},{x:30,y:40}]).distance,50);
assert.match(zoom,/<GestureHandlerRootView style=\{style\}>/,'works inside pop-up windows too');
// Build 114 regression: a zIndex on the zoom box hid the info card and buttons behind the photo.
assert.doesNotMatch(zoom.replace(/\/\/.*$/gm,''),/zIndex/,'the zoomable photo never covers the info card, captions or buttons');
assert.doesNotMatch(zoom,/ResponderCapture/,'old touch-system version removed');
assert.match(read('index.js'),/React\.createElement\(GestureHandlerRootView/,'gesture root around the whole app');
assert.ok(require('../package.json').dependencies['react-native-gesture-handler'],'gesture library installed');
// Every place a photo is shown large can be zoomed.
for(const [file,why] of [['components/ListingMediaGallery.tsx','product and service photos'],['components/Screens.tsx','full-screen product gallery'],['components/ProfileViewer.tsx','business post picture'],['components/ProviderPostImages.tsx','order and booking photos']])assert.match(read(file),/<PinchZoom[^>]*style=/,why);
assert.match(zoom,/Animated\.spring\(scale, \{toValue: 1/,'springs back on release');
assert.match(viewer,/<PinchZoom style=\{\{width:size\.width,height:size\.height\}\} onActive=\{setPinching\}>\n\s*<AdSlides/,'adverts zoom');
assert.match(viewer,/scrollEnabled=\{!opening&&!chat&&!commentsFor&&!pinching\}/,'no page scroll while pinching');
assert.match(events,/<PinchZoom style=\{\{width, height:posterHeight\}\} onActive=\{onPinch\}>/,'events zoom');
assert.match(events,/scrollEnabled=\{!pinching\}/,'events stop scrolling while pinching');
// Build 114: "some tries still fail". When the first finger slid before the second landed, the
// feed had already started scrolling and cancelled the zoom. Feeds and galleries are now wrapped
// in ZoomList: the zoom runs alongside the list, the list freezes while zooming and settles back
// onto the same page afterwards.
assert.match(zoom,/scrollEnabled: children\.props\.scrollEnabled !== false && !locked/,'the list freezes while zooming');
assert.equal(nearestPage(30,800),0,'a small slide settles back to the same page');
assert.equal(nearestPage(1630,800),1600);assert.equal(nearestPage(55,0),55,'no page size yet: leave it');
for(const [file,why] of [['components/AdSlides.tsx',"an advert's photo strip"],['components/MarketplaceScreen.tsx','listing page']])assert.match(read(file),/<ZoomList( horizontal)?><ScrollView/,why+' is wrapped');
assert.match(read('components/AtlLoader.tsx'),/<ZoomList>\{list\}<\/ZoomList>/,'pages with pull-to-refresh let their photos zoom first time');
// ZoomList must wrap the scrolling view itself: a list with refreshControl is wrapped by AtlRefreshControl instead.
for(const file of fs.readdirSync(path.join(__dirname,'..','components')).filter(f=>f.endsWith('.tsx'))){const src=read('components/'+file);for(const m of src.matchAll(/<ZoomList( horizontal)?>\s*<(ScrollView|FlatList)\b/g)){let i=m.index+m[0].length,depth=0;for(;;i++){const c=src[i];if(c==='{')depth++;else if(c==='}')depth--;else if(depth===0&&(c==='>'||src.startsWith('/>',i)))break;}assert.doesNotMatch(src.slice(m.index,i),/refreshControl=/,file+': ZoomList around a list with pull-to-refresh');}}
assert.match(zoom,/simultaneousWithExternalGesture\(\.\.\.lists\.map/,'every list around or inside the photo');
for(const [file,why] of [['components/SponsoredViewer.tsx','adverts feed'],['components/EventsViewer.tsx','events feed'],['components/ListingMediaGallery.tsx','product photos'],['components/Screens.tsx','full-screen gallery']])assert.match(read(file),/<ZoomList( horizontal)?>\s*<(FlatList|ScrollView)/,why+' is wrapped so zoom starts first time');
console.log('Pinch zoom passed: two fingers only, 1x-4x, focal point kept, spring back, adverts and events, no scroll while pinching.');
