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
const viewer=read('components/SponsoredViewer.tsx'),slides=read('components/AdSlides.tsx');
assert.match(viewer,/<FitImage backdrop="top" top=\{top\}/,'advert photos sit at the top');
assert.match(viewer,/style=\{topBox\(videoSize,box,top\)\|\|StyleSheet\.absoluteFill\}/,'wide videos sit at the top');
assert.match(viewer,/const placed=topBox\(posterSize,box,top\)/,'video covers sit at the top');
assert.match(slides,/<FitImage backdrop="top" top=\{top\}/,'extra photos follow the same rule');
assert.doesNotMatch(viewer+slides,/blurRadius/,'no blurred copy behind adverts');
assert.match(viewer,/\{labels\.rating\|\|'New'\}/,'no reviews yet shows New');
assert.match(viewer,/stroke=\{labels\.rating\?'#FFC83D':'#AAB0AD'\}/,'and grey stars');
console.log('Feed layout passed: tall fills, square/wide whole at the top with details below, plain dark, New + grey stars.');
