// Flight sellers: the switch at registration, the papers they must upload, and the NCAA expiry rule.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const load=f=>{const ctx={exports:{},URL,Date,Math,Number,String,Error,Object,Array,JSON};vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/'+f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,ctx);return ctx.exports;};
const policy=load('nativeProviderPolicy.ts'),onboarding=load('providerOnboardingPolicy.ts');

// The checklist: three required papers, two optional ones.
const rows=policy.flightVerificationChecklist();
assert.equal(rows.filter(r=>r.required).map(r=>r.kind).join(),'government_id,cac_certificate,ncaa_licence');
assert.equal(rows.filter(r=>!r.required).map(r=>r.kind).join(),'iata_certificate,nanta_certificate');
assert.match(rows.find(r=>r.kind==='ncaa_licence').help,/Air Operator Certificate/,'airlines know where their AOC goes');
for(const kind of policy.flightPaperKinds)assert.ok(policy.verificationKinds.some(([k])=>k===kind),kind+' has a name');

// The NCAA licence needs a current expiry date, as on the server.
assert.equal(policy.verificationExpiryError('ncaa_licence',''),'Enter the expiry date printed on this document.');
assert.equal(policy.verificationExpiryError('ncaa_licence','2000-01-01'),'Enter a current expiry date as YYYY-MM-DD.');
assert.equal(policy.verificationExpiryError('ncaa_licence','2999-01-01'),'');
assert.equal(policy.verificationExpiryError('cac_certificate',''),'','a CAC certificate does not expire');
assert.equal(policy.verificationDocumentStatus({id:'1',document_type:'ncaa_licence',status:'approved'},'ncaa_licence').label,'Please upload again','an approved licence without a date is not enough');
assert.equal(policy.verificationDocumentStatus({id:'1',document_type:'ncaa_licence',status:'approved',expires_on:'2000-01-01'},'ncaa_licence').submitted,false);
assert.equal(policy.verificationDocumentStatus({id:'1',document_type:'ncaa_licence',status:'approved',expires_on:'2999-01-01'},'ncaa_licence').label,'Approved');

// Registration sends the switch; driver and flight seller cannot both be on.
const form={business_name:'Sky',provider_type:'service_professional',provider_type_other:'',description:'',contact_email:'a@b.co',contact_phone:'0801',website_url:'',address_line:'',city:'Lagos',state:'Lagos',country_code:'ng',is_driver:false,is_flight_seller:true};
assert.equal(onboarding.providerApplicationPayload(form).is_flight_seller,true);
assert.equal(onboarding.providerApplicationPayload({...form,is_flight_seller:undefined}).is_flight_seller,false);
assert.throws(()=>onboarding.providerApplicationPayload({...form,is_driver:true,transport_role:'driver'}),/either driver or rider, or flight tickets/);

// Where it is connected.
const screen=fs.readFileSync('components/NativeProviderOnboarding.tsx','utf8');
assert.match(screen,/I sell flight tickets \(travel agency or airline\)/);
assert.match(screen,/is_flight_seller: value, is_driver: value \? false : old\.is_driver/,'turning flights on turns driver off');
assert.match(screen,/is_driver: value, is_flight_seller: value \? false : old\.is_flight_seller/,'turning driver on turns flights off');
const ws=fs.readFileSync('components/ProviderWorkspace.tsx','utf8');
assert.match(ws,/'\/providers\/me\/flight-seller',\{method:'POST'/,'registered businesses can turn flights on later');
assert.match(ws,/flight=\{!!provider\.is_flight_seller\|\|documentFlight\}/);
assert.match(ws,/flightPaperKinds\.includes\(value\)\|\|driverPhotoKinds/,'the NCAA expiry box is shown');
// Uploading is simple: the date is tapped (no keyboard, no format), the file can be chosen first,
// and any problem is shown inside the upload card, not off screen.
assert.match(ws,/<ExpiryDateChooser key=\{kind\}/);
assert.doesNotMatch(ws,/placeholder="YYYY-MM-DD"/,'no typed dates');
assert.match(ws,/if \(verificationExpiryError\(documentKind, expiresOn\.trim\(\), Date\.now\(\), documentLegacy\)\) \{setPicked\(file\); return;\}/,'a file chosen before the date is kept');
assert.match(ws,/accessibilityLabel="Send document"/);
assert.match(ws,/if\(revealedKind\.current===kind\)return;/,'the card scrolls once, so date taps land where the finger is');
assert.match(ws,/\{!!error && <Text accessibilityRole="alert" style=\{\{color:c\.danger\}\}>\{error\}<\/Text>\}/,'errors appear in the card');
const chooserScope={exports:{},Date,String,Number,Array,require:()=>({})};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/ExpiryDateChooser.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React}}).outputText,chooserScope);
const chooser=chooserScope.exports;
assert.equal(chooser.expiryDateValue(2027,5,9),'2027-05-09');
assert.equal(chooser.expiryDateValue(2027,2,30),'','no 30 February');
assert.equal(chooser.expiryDateValue(2028,2,29),'2028-02-29');
assert.equal(chooser.expiryDateValue(2027,null,9),'','all three parts are needed');
assert.equal(chooser.expiryDaysIn(2027,4),30);
assert.equal(policy.verificationExpiryError('ncaa_licence',chooser.expiryDateValue(new Date().getFullYear()+1,1,1)),'','a tapped future date is accepted');
assert.match(fs.readFileSync('components/ProviderVerificationDocuments.tsx','utf8'),/\['Identity','Business','Optional'\]/);
console.log('Flight sellers passed: switch at registration or later, ID + CAC + current NCAA licence required, IATA and NANTA optional.');
