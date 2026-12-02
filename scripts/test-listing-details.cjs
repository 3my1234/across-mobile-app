const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const load=(file,deps)=>{const ctx={exports:{},Number,Array,JSON,Math,require:name=>{assert.ok(name in deps,'Unexpected import '+name);return deps[name];}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText,ctx);return ctx.exports;};
const react={createElement:()=>null};
const tiers=load('components/providerTierBenefits.ts',{});
const compare=load('components/PlanComparison.tsx',{react,'react-native':{ScrollView:'Scroll',View:'View'},'./ThemeProvider':{ThemedText:'Text'},'./AccountDesign':{useAccountDesign:()=>({})},'./providerTierBenefits':tiers});
const bronze={name:'Bronze',listing_limit:3,post_policy:{max_images:3,max_videos:0,max_video_seconds:0,town_hall:true,town_hall_room_limit:3,active_job_limit:1,visibility:'basic'}};
const diamond={name:'Diamond',listing_limit:30,post_policy:{max_images:10,max_videos:3,max_video_seconds:180,town_hall:true,town_hall_room_limit:30,town_hall_search:true,recommended:true,active_job_limit:10,visibility:'premium'}};
const rows=compare.planComparisonRows([bronze,diamond]);const row=label=>rows.find(r=>r.label===label).values;
assert.deepEqual(row('Products and services'),['3','30']);
assert.deepEqual(row('Videos for each one'),['No videos','3 (up to 3 minutes)']);
assert.deepEqual(row('Town Hall requests'),['3 at a time','30 at a time']);
assert.deepEqual(row('"Recommended for you"'),['No','Yes']);
assert.deepEqual(row('Customers who see you'),['Some','Most (top)']);
assert.ok(!compare.planComparisonRows([{name:'A'},{name:'B'}]).length,'rows without data are dropped');
// Product details from the server: well-formed short text only.
const src=fs.readFileSync('components/utils.ts','utf8');const from=src.indexOf('export function productDetailsOf'),to=src.indexOf('export function mapProduct');
const ctx={exports:{}};vm.runInNewContext(ts.transpileModule(src.slice(from,to),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,ctx);const of=ctx.exports.productDetailsOf;
assert.deepEqual(JSON.parse(JSON.stringify(of({condition:'used',brand:' Tecno ',colors:['Black',' ',3,'Blue'],sizes:['x'.repeat(60)]}))),{condition:'used',brand:'Tecno',colors:['Black','Blue'],sizes:['x'.repeat(40)]});
assert.equal(of({condition:'broken',brand:'',colors:[],sizes:[]}),undefined,'empty or invalid details show nothing');
assert.equal(of(null),undefined);
// Reused place: the first earlier item with a real map spot.
const policySrc=fs.readFileSync('components/providerPublishingPolicy.ts','utf8');const pf=policySrc.indexOf('export function reusableLocation');
const pctx={exports:{},Number,Math};vm.runInNewContext(ts.transpileModule(policySrc.slice(pf),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,pctx);
assert.equal(pctx.exports.reusableLocation('listings',[{latitude:null},{latitude:0,longitude:0}]),null);
assert.deepEqual(JSON.parse(JSON.stringify(pctx.exports.reusableLocation('products',[{inventory_latitude:null},{inventory_latitude:9.1,inventory_longitude:7.4,inventory_location:'Wuse',inventory_city:'Abuja'}]))),{latitude:9.1,longitude:7.4,address:'Wuse',city:'Abuja',state:''});
// Product search: every word, any order, plurals, details and seller included.
const ss=src.indexOf('export function searchWords');const sctx={exports:{}};vm.runInNewContext(ts.transpileModule(src.slice(ss),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,sctx);
const match=sctx.exports.productMatchesSearch;const phone={title:'Tecno Spark 20',description:'Big battery, 128GB',category_path:['Phones'],sku:'MER-1',provider_name:'Chizzy Gadgets',inventory_city:'Abuja',details:{brand:'Tecno',colors:['Black','Blue'],sizes:[],condition:'new'}};
for(const q of ['phones','blue tecno','abuja phone','batteries','chizzy','new black',''])assert.ok(match(phone,q),'should match: '+q);
for(const q of ['red phone','iphone','lagos'])assert.ok(!match(phone,q),'should not match: '+q);
console.log('Listing details passed: plan comparison rows, product details clean-up, reused map spot and word search.');
