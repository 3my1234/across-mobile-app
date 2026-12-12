// Hearts and saves survive a weak network; the advert viewer and its chat are not inside any list.
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React}}).outputText;
(async()=>{
 let replies=[],calls=0;
 const box={exports:{}};
 vm.runInNewContext(compile(fs.readFileSync('components/advertReactions.ts','utf8')),{exports:box.exports,Number,Error,Array,Set,Map,Math,JSON,Promise,encodeURIComponent,setTimeout:fn=>{fn();return 0;},require:name=>name==='./config'?{API_URL:'https://api'}:name==='./utils'?{fetchJSONWithTimeout:async()=>{calls++;const next=replies.shift();if(next instanceof Error)throw next;return next;}}:{accountTag:t=>t}});
 const r=box.exports,ok=count=>({response:{ok:true,status:200},body:{count}}),fail=(status,error)=>({response:{ok:false,status},body:{error}});
 replies=[Error('Network request failed'),Error('aborted'),ok(7)];
 assert.equal(await r.setAdvertReaction('t','product','p1','love',true),7,'two dropped requests, then saved: no error shown');assert.equal(calls,3);
 calls=0;replies=[fail(503,'busy'),ok(2)];
 assert.equal(await r.setAdvertReaction('t','service','s1','save',true),2,'a busy server is tried again');assert.equal(calls,2);
 calls=0;replies=[fail(401,'Please sign in again.')];
 await assert.rejects(r.setAdvertReaction('t','product','p1','love',true),/Please sign in again/,'a clear no is not retried');assert.equal(calls,1);
 calls=0;replies=[Error('x'),Error('x'),Error('x'),Error('x')];
 await assert.rejects(r.setAdvertReaction('t','product','p1','save',false),/No connection/,'gives up after four tries with a plain message');assert.equal(calls,4);
 assert.ok(r.REACTION_RETRY_WAITS.reduce((a,b)=>a+b,0)<=30000,'never more than about half a minute of waiting');

 // The viewer is drawn once at the top of the app, so a Services list refresh cannot close a chat.
 const sections=fs.readFileSync('components/DiscoverySections.tsx','utf8'),app=fs.readFileSync('App.tsx','utf8');
 assert.doesNotMatch(sections,/<SponsoredViewer/,'no advert viewer inside the lists');
 assert.doesNotMatch(sections,/useEffect\(\(\)=>setAd\(null\)/,'a change in the list does not close the open advert');
 assert.match(sections,/openSponsoredViewer\(\{owner,cards,selected:card,market:\{country,state,city,search\},onDetails:onOpen,onClosed:\(\)=>setAd\(false\)\}\)/);
 assert.match(app,/<SponsoredViewerHost token=\{token\} active=\{stage==='app'&&!providerWorkspaceVisible&&!showSettings\}\/>/);
 assert.match(app,/async function openNotification\(notification: any\) \{[\s\S]{0,200}?pendingNotification\.current = null;\n    setShowSettings\(false\);\n    closeSponsoredViewer\(\);/,'a tapped notification closes the advert');
 // Host behaviour: open, replace, close, and close on account switch.
 const host={exports:{}};let effects=[];const slots=[];let i=0;
 const react={useState:v=>{const k=i++;if(!(k in slots))slots[k]=v;return[slots[k],n=>{slots[k]=n;}];},useEffect:fn=>effects.push(fn),createElement:(type,props)=>({type,props})};
 vm.runInNewContext(compile(fs.readFileSync('components/sponsoredViewerHost.tsx','utf8')),{exports:host.exports,Set,require:n=>n==='react'?Object.assign(react,{default:react}):{SponsoredViewer:'Viewer'}});
 const h=host.exports,render=token=>{i=0;effects=[];const tree=h.SponsoredViewerHost({token,active:true});effects.forEach(fn=>fn());i=0;effects=[];return h.SponsoredViewerHost({token,active:true});};
 const card={kind:'service',id:'s1'};let closed=0;
 assert.equal(render('a'),null);
 h.openSponsoredViewer({owner:'a',cards:[card],selected:card,market:{country:'NG'},onDetails(){},onClosed:()=>closed++});
 const shown=render('a');assert.equal(shown.type,'Viewer');assert.equal(shown.props.selected,card);
 shown.props.onClose();assert.equal(closed,1);assert.equal(h.sponsoredViewerOpen(),false);
 h.openSponsoredViewer({owner:'a',cards:[card],selected:card,market:{country:'NG'},onDetails(){},onClosed:()=>closed++});
 render('b');assert.equal(h.sponsoredViewerOpen(),false,'another account never sees the earlier advert');assert.equal(closed,2);
 console.log('Advert reliability passed: hearts and saves retry on a weak network, and the advert viewer and its chat live outside every list.');
})().catch(error=>{console.error(error);process.exitCode=1;});
