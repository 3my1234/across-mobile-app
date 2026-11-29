// Chat safety (AI check + report) and filling in details people already gave.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const load=(f,extra={})=>{const ctx={exports:{},URL,Date,Math,Number,String,Error,Object,Array,JSON,AbortController,setTimeout,clearTimeout,require:()=>({API_URL:'https://api.invalid'}),...extra};vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/'+f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,ctx);return ctx.exports;};

(async()=>{
 // Safety helpers
 const safety=load('chatSafety.ts');
 assert.equal(safety.safetySource('business'),'marketplace');
 assert.equal(safety.safetySource('shared'),'chat');
 assert.equal(safety.safetySource('support'),null,'Support chats have no safety menu');
 const r=safety.safetyResultFrom({level:'safe',summary:'x',warning_signs:['a','',1,'b','c','d','e','f'],ask_or_do:'nope'});
 assert.equal(r.level,'none_found','the app never shows "safe"');
 assert.equal(r.warning_signs.join(),'a,b,c,d,e');
 assert.equal(r.ask_or_do.length,0);
 assert.ok(r.note.length>10);
 assert.equal(safety.safetyLevelText('high'),'Strong warning signs');
 let sent;
 const net=load('chatSafety.ts',{fetch:async(url,options)=>{sent={url,options};return {ok:false,status:403,text:async()=>JSON.stringify({error:'The safety check comes with paid plans.'})};}});
 await assert.rejects(net.safetyRequest('tok','/safety/check',{source:'marketplace',conversation_id:'c',message_id:'m'}),/paid plans/,'the server explanation reaches the person');
 assert.equal(sent.url,'https://api.invalid/api/v1/safety/check');
 assert.equal(sent.options.headers.Authorization,'Bearer tok');
 assert.deepEqual(JSON.parse(sent.options.body),{source:'marketplace',conversation_id:'c',message_id:'m'});

 // Where it is connected
 const chat=fs.readFileSync('components/ProviderConversation.tsx','utf8'),sheet=fs.readFileSync('components/SafetySheet.tsx','utf8');
 assert.match(chat,/onLongPress=\{canSafety&&!\(item\.is_mine \?\? item\.sender_type==="buyer"\)&&!item\.flight_request\?/,'press and hold only on messages from the other person');
 assert.match(chat,/accessibilityLabel="Safety: check a message or report this person"/,'shield button in the chat header');
 assert.match(chat,/<SafetySheet token=\{props\.token\} source=\{safetyChannel\}/);
 assert.match(chat,/<ChatMessageText style=\{s\.message\} text=\{item\.body\} onMessageMenu=\{canSafety&&/,'holding the text opens the safety menu, not the old 3-button box');
 assert.match(chat,/onMenu=\{canHallSafety\?message=>setSafety\(/,'Town Hall messages open the same safety menu');
 assert.match(fs.readFileSync('components/TownHallMessage.tsx','utf8'),/onMessageMenu=\{onMenu&&!message\.is_mine\?/,'only messages from others');
 assert.match(sheet,/option\('Reply'/,'Reply stays available in Town Hall');
 assert.match(sheet,/option\('Copy message'/,'copy and share stay available in the new menu');
 assert.match(chat,/canSafety=!!safetyChannel&&!!safetyConversation&&!props\.roomStyle/);
 assert.match(sheet,/We send only this message, the few messages before it and its photos to our AI partner \(Anthropic\)/,'people are told what is sent before the first check');
 assert.match(sheet,/It cannot confirm that a person, payment or item is real\./);
 assert.match(sheet,/The other person is not told who reported them\./);

 // Prefill: sign-up details fill the business form; typed values are never overwritten.
 const onboarding=load('providerOnboardingPolicy.ts');
 const blank={business_name:'',provider_type:'',provider_type_other:'',description:'',contact_email:'',contact_phone:'',website_url:'',address_line:'',city:'',state:'',country_code:'NG',is_driver:false,is_flight_seller:false};
 const filled=onboarding.prefillProviderApplication(blank,{email:'ada@example.com',phone:' 0803 ',address:'12 Allen',city:'Ikeja',state:'Lagos',country_code:'gh'});
 assert.equal([filled.contact_email,filled.contact_phone,filled.address_line,filled.city,filled.state,filled.country_code].join('|'),'ada@example.com|0803|12 Allen|Ikeja|Lagos|GH');
 const typed=onboarding.prefillProviderApplication({...blank,contact_phone:'0700',city:'Abuja',country_code:'NG'},{phone:'0803',city:'Ikeja',country_code:'GH',email:''},false);
 assert.equal([typed.contact_phone,typed.city,typed.country_code,typed.contact_email].join('|'),'0700|Abuja|NG|','what they typed stays');
 assert.equal(onboarding.prefillProviderApplication(blank,null),blank);
 const screen=fs.readFileSync('components/NativeProviderOnboarding.tsx','utf8');
 assert.match(screen,/providerRequest\(token, '\/profile'\)\.then\(profile => \{if \(live && mounted\.current\) setForm\(old => prefillProviderApplication\(old, profile, !countryTouched\.current\)\);\}\)/);
 const jobs=load('jobsApi.ts');
 const job=jobs.withBusinessPlace(jobs.newJob('1'),{city:'Ikeja',state:'Lagos',country_code:'ng'});
 assert.equal([job.city,job.state,job.country_code].join('|'),'Ikeja|Lagos|NG');
 assert.match(fs.readFileSync('components/NativeProviderJobs.tsx','utf8'),/edit\(withBusinessPlace\(newJob\(Crypto\.randomUUID\(\)\), business\.current\)\)/);
 console.log('Chat safety and prefill passed: press-and-hold check and report, consent text, never "safe", server reasons shown; sign-up details fill the business form and new jobs without overwriting typing.');
})().catch(error=>{console.error(error);process.exitCode=1;});
