// Advert numbers: what counts as a view, and which numbers are shown.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const ctx={exports:{},Math,Number,String};vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/advertStats.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,ctx);const s=ctx.exports;
// 30% of the video or 10 seconds, whichever comes first.
assert.equal(s.watchedEnough(2999,10000),false);assert.equal(s.watchedEnough(3000,10000),true,'a 10-second video: 3 seconds');
assert.equal(s.watchedEnough(9999,600000),false);assert.equal(s.watchedEnough(10000,600000),true,'a 10-minute video: 10 seconds, not 3 minutes');
assert.equal(s.watchedEnough(10000),true,'length not known yet: 10 seconds');assert.equal(s.watchedEnough(5000),false);
// Shown from 1; nothing at 0.
assert.deepEqual({...s.advertStatLabels({views:0,asked:0,reviews:0,rating:0})},{views:'',asked:'',rating:'',stars:0});
assert.deepEqual({...s.advertStatLabels({views:1,asked:1})},{views:'1 view',asked:'1 person asked',rating:'',stars:0});
assert.equal(s.advertStatLabels({views:2,asked:2}).asked,'2 people asked');
assert.deepEqual({...s.advertStatLabels({views:10,asked:3,reviews:1,rating:5})},{views:'10 views',asked:'3 people asked',rating:'5.0 (1)',stars:5});
assert.equal(s.advertStatLabels({views:1250}).views,'1.2k views');assert.equal(s.advertStatLabels({views:1000}).views,'1k views');assert.equal(s.advertStatLabels({views:2_340_000}).views,'2.3m views');
assert.equal(s.advertStatLabels({reviews:12,rating:4.66}).rating,'4.7 (12)');assert.equal(s.advertStatLabels(null).views,'');assert.equal(s.advertStatLabels(undefined).rating,'');
// Where it is connected.
const viewer=fs.readFileSync('components/SponsoredViewer.tsx','utf8');
assert.match(viewer,/if\(watchedEnough\(total,durations\.current\.get\(key\)\)\)countView\(item\)/,'video views use the 30% or 10 second rule');
assert.match(viewer,/still\?setTimeout\(\(\)=>countView\(card\),2000\)/,'photo adverts after 2 seconds');
assert.match(viewer,/if\(viewed\.current\.has\(key\)\)return;viewed\.current\.add\(key\)/,'one view per advert');
assert.match(viewer,/<AdvertRail stats=\{item\.stats\} card=\{item\} loved=/,'counts sit on the right edge like TikTok');assert.match(viewer,/color=\{loved\?LOVED_RED:'#FFF'\}/,'a loved advert turns the heart red');assert.match(viewer,/<RailShape path=\{HEART_PATH\}/,'heart is a shape so high-contrast text cannot whiten it');assert.match(viewer,/onSave=\{\(\)=>void react\(item,'save'\)\} onShare=\{\(\)=>share\(item\)\}/,'save and share on the rail');assert.match(viewer,/const RAIL_ICON=30;/,'TikTok-sized icons');assert.match(viewer,/backgroundColor:'rgba\(0,0,0,0\.18\)'/,'see-through caption');assert.match(viewer,/bottom:inset\.bottom\+8/,'caption sits just above the navigation bar');assert.match(viewer,/<ProfileTouch target=\{\{kind:'provider',id:providerID/,'provider picture tops the rail and opens their page');assert.match(viewer,/<View pointerEvents="box-none" style=\{styles\.railSlot\}>\s*<AdvertRail/,'rail sits above the buttons, inside the tappable caption area');assert.doesNotMatch(viewer,/bottom:'100%'/,'nothing hangs outside its box, so Android delivers the taps');assert.match(viewer,/<View pointerEvents="none" style=\{\[StyleSheet\.absoluteFill,\{backgroundColor:started/,'the video never takes taps meant for the heart');assert.match(viewer,/<AdvertStars stats=\{item\.stats\}\/>/,'stars stay in a row under the title');assert.doesNotMatch(viewer,/icon:'star'/,'rating is not on the side rail');
assert.match(fs.readFileSync('components/discoveryClient.ts','utf8'),/'contact_tap'\|'view'/);
console.log('Advert numbers passed: 30% or 10 seconds, 2 seconds for photos, once per advert, shown from 1.');
