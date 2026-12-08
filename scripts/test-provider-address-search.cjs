const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
let granted=true,lookups=0,timeout=false,cleared=0,results=[];
const context={exports:{},Error,Number,Promise,setTimeout:(fn,ms)=>{assert.ok(ms===12000||ms===5000);if(ms===5000)return 2;if(timeout)queueMicrotask(fn);return 1;},clearTimeout:()=>cleared++,require:name=>{
 if(name!=='expo-location')throw Error('Unexpected dependency');
 return {requestForegroundPermissionsAsync:async()=>({granted}),reverseGeocodeAsync:async()=>[{street:'Aminu Kano Crescent',streetNumber:'12',district:'Wuse 2',city:'Abuja'}],geocodeAsync:async()=>{lookups++;if(timeout)return new Promise(()=>{});return results;}};
}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/providerAddressSearch.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,context);
const search=context.exports.providerAddressSearch;
(async()=>{
 await assert.rejects(search(' '),/Type the address/);assert.equal(lookups,0);
 granted=false;await assert.rejects(search('Synthetic city'),/allow location/);assert.equal(lookups,0);
 granted=true;results=[{latitude:95,longitude:3},{latitude:6,longitude:NaN},...Array.from({length:8},()=>({latitude:6,longitude:3}))];
 const found=await search('Synthetic city');assert.equal(found.length,5);assert.equal(found[0].latitude,6);assert.equal(found[0].longitude,3);assert.equal(found[0].label,'12 Aminu Kano Crescent, Wuse 2, Abuja','results show a place name, not only numbers');
 assert.equal(context.exports.placeName({name:'Jabi Lake Mall',street:'Bala Sokoto Way',city:'Abuja'}),'Jabi Lake Mall, Bala Sokoto Way, Abuja');assert.equal(context.exports.placeName(null),'');
 results=[];await assert.rejects(search('Synthetic city'),/could not find this place/);
 timeout=true;await assert.rejects(search('Synthetic city'),/took too long/);assert.equal(cleared,4,'each native lookup must clear its deadline');
 console.log('Provider address search passed: explicit permission, native geocoder, bounded validated results, no-match recovery and finite timeout.');
})().catch(error=>{console.error(error);process.exitCode=1;});
