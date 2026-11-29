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
assert.match(ws,/flightPaperKinds\.includes\(kind\)\|\|driverPhotoKinds/,'the NCAA expiry box is shown');
assert.match(fs.readFileSync('components/ProviderVerificationDocuments.tsx','utf8'),/\['Identity','Business','Optional'\]/);
console.log('Flight sellers passed: switch at registration or later, ID + CAC + current NCAA licence required, IATA and NANTA optional.');
