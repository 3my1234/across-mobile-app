// The store rating box: only after real use, at most 3 times, 90 days apart, never during the first days.
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
let store={},shown=0,available=true;
const box={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/reviewPrompt.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,{exports:box.exports,JSON,Number,Array,Date,Promise,setTimeout:fn=>{fn();return 0;},require:name=>name==='@react-native-async-storage/async-storage'?{__esModule:true,default:{getItem:async k=>store[k]??null,setItem:async(k,v)=>{store[k]=v;}}}:{isAvailableAsync:async()=>available,hasAction:async()=>available,requestReview:async()=>{shown++;}}});
const r=box.exports,DAY=86400000,start=Date.UTC(2026,11,1,12);
(async()=>{
 assert.equal(await r.askForReviewAfterHappyMoment(),false,'never on a brand-new install');
 for(let d=0;d<3;d++)await r.noteAppDay(start+d*DAY);
 assert.equal(shown,0,'opening the app alone waits for 7 days of use');
 assert.equal(await r.askForReviewAfterHappyMoment(0),true,'after 3 days of use a paid order or good review may ask');assert.equal(shown,1);
 assert.equal(await r.askForReviewAfterHappyMoment(0),false,'not again soon');
 for(let d=3;d<10;d++)await r.noteAppDay(start+d*DAY);
 assert.equal(shown,1,'90 days between asks, even on app opens');
 await r.noteAppDay(start+110*DAY);assert.equal(shown,2,'a well-used app asks again after 90 days on its own');
 await r.noteAppDay(start+210*DAY);assert.equal(shown,3);
 await r.noteAppDay(start+400*DAY);assert.equal(shown,3,'never more than 3 times');
 store={};shown=0;available=false;for(let d=0;d<8;d++)await r.noteAppDay(start+d*DAY);assert.equal(shown,0,'no store rating box available, nothing shown');
 const app=fs.readFileSync('App.tsx','utf8');assert.match(app,/void noteAppDay\(\);/);assert.match(app,/m\.askForReviewAfterHappyMoment\(6000\)\)\.catch/);
 assert.match(fs.readFileSync('components/Screens.tsx','utf8'),/if \(reviewRating >= 4\) void import\('\.\/reviewPrompt'\)/);
 assert.match(fs.readFileSync('components/ServiceReviewForm.tsx','utf8'),/if \(rating >= 4\) void import\('\.\/reviewPrompt'\)/);
 assert.doesNotMatch(fs.readFileSync('components/reviewPrompt.ts','utf8').replace(/\/\/.*/g,''),/5 star|five star|Alert\./i,'no question or "5 stars" wording before the store box (store rules)');
 console.log('Review prompt passed: store rating box after real use, at happy moments, rarely, with no pre-question.');
})().catch(e=>{console.error(e);process.exitCode=1;});
