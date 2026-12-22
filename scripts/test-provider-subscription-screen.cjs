const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
let hooks=[],index=0,effects=[],changed=false,tree,alert,held,stored=null,failCheckout=false,heldBrowser=null;
const browserCalls=[],appListeners=new Set();
const calls=[],same=(a,b)=>a&&b&&a.length===b.length&&a.every((value,i)=>Object.is(value,b[i]));
const react = {
  createElement: (type, props, ...children) => ({type, props: props || {}, children: children.flat(Infinity)}),
  useRef: value => {const i = index++; return hooks[i] || (hooks[i] = {current: value});},
  useState: value => {const i = index++; if (!(i in hooks)) hooks[i] = typeof value === 'function' ? value() : value; return [hooks[i], next => {hooks[i] = typeof next === 'function' ? next(hooks[i]) : next; changed = true;}];},
  useEffect: (fn, deps) => {const i = index++; if (!hooks[i] || !same(hooks[i].deps, deps)) {const previous = hooks[i]; hooks[i] = {deps}; effects.push(() => {previous?.cleanup?.(); hooks[i].cleanup = fn();});}},
  useCallback: (fn, deps) => {const i = index++; if (!hooks[i] || !same(hooks[i].deps, deps)) hooks[i] = {deps, fn}; return hooks[i].fn;},
};

const compile=path=>ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
const policy={};vm.runInNewContext(compile('components/providerSubscriptionPolicy.ts'),{exports:policy,URL,Error});
const id='11111111-1111-4111-8111-111111111111',plan={id,name:'Basic',amount_ngn:500,period_prices:[{duration_months:12,amount_ngn:5400}]};
let renewal={can_manage:true,renewal_status:'stopped'},paymentState='pending',cancelState='cancelled',failCancel=false;
const provider={id,verification_status:'approved',is_active:true,subscription:{status:'inactive'}},onChanged=async()=>{};
const request=async(token,path,options={})=>{
 calls.push({token,path,...options});
 if(path.endsWith('subscription-checkout')){if(held)await held;if(failCheckout)throw Error('Connection interrupted');return {tx_ref:'PROVIDER-'+id,checkout_link:'https://checkout.flutterwave.com/v3/hosted/pay/test'};}
 if(path.endsWith('subscription-checkout/cancel')){if(failCancel)throw Error('Cancellation We could not check');return {payment_state:cancelState};}
 if(path.endsWith('subscription-confirm'))return {payment_state:paymentState};
 if(options.method==='POST'&&path.endsWith('subscription-renewal')){renewal={...renewal,renewal_status:'uncertain'};throw Error('Cancellation not confirmed');}
 return path.endsWith('subscription-plans')?{items:[plan]}:renewal;
};
const context={exports:{},Error,process:{env:{EXPO_PUBLIC_DISTRIBUTION_CHANNEL:'direct'}},require:name=>{if(name==='./AtlLoader')return require('./atlLoaderStub.cjs');if(name==='./PinchZoom')return require('./pinchZoomStub.cjs');
 if(name==='./ProviderIdentity')return {ProviderBadge:'Badge'};
 if(name==='./ProviderTierDetails')return{ProviderTierDetails:'TierDetails',ProviderTierUsage:'TierUsage'};
 if(name==='./providerTierBenefits')return{tierExplanation:'Verified provider plan benefits'};
 if(name==='react')return react;
 if(name==='react-native')return {ActivityIndicator:'Spinner',Alert:{alert:(...args)=>alert=args},AppState:{addEventListener:(_event,fn)=>{appListeners.add(fn);return{remove(){appListeners.delete(fn);}}}},Platform:{OS:'android'},Pressable:'Button',View:'View'};
 if(name==='expo-secure-store')return {getItemAsync:async()=>stored,setItemAsync:async(key,value)=>{stored=value},deleteItemAsync:async()=>{stored=null}};
 if(name==='expo-web-browser')return {openAuthSessionAsync:async(...args)=>{browserCalls.push(args);return heldBrowser?await heldBrowser:{type:'cancel'};}};
 if(name==='./ThemeProvider')return {ThemedText:'Text'};
 if(name==='./AccountDesign')return {useAccountDesign:()=>({})};
 if(name==='./nativeProviderApi')return {providerRequest:request};
 if(name==='./nativeProviderPolicy')return {hasBoughtPlan:p=>p.subscription?.status==='active'&&p.subscription?.billing_provider!=='free_month',isFreeMonth:p=>p.subscription?.billing_provider==='free_month',plansPaused:p=>!!p.subscription?.launch_access_active};
 if(name==='./ProviderPlanStatus')return {ProviderPlanStatus:'PlanStatus'};
 if(name==='./utils')return {money:value=>'NGN '+value};
 if(name==='./providerSubscriptionPolicy')return policy;
 if(name==='./PlayProviderSubscription')return {PlayProviderSubscription:'PlaySubscription'};
 throw Error('Unexpected import '+name);
}};
vm.runInNewContext(compile('components/NativeProviderSubscription.tsx'),context);
function render(){index=0;effects=[];changed=false;tree=context.exports.DirectProviderSubscription({token:'synthetic-owner',provider,onChanged});effects.forEach(fn=>fn());}
async function settle(){for(let i=0;i<12;i++){await new Promise(resolve=>setImmediate(resolve));if(changed)render();}}
function nodes(node){return !node||typeof node!=='object'?[]:[node,...(node.children||[]).flatMap(nodes)];}
const text=node=>typeof node==='string'?node:node?.children?.map(text).join('')||'';
function button(label){const result=nodes(tree).find(node=>node.type==='Button'&&text(node)===label);assert.ok(result,'missing '+label);return result;}
const checkouts=()=>calls.filter(call=>call.path.endsWith('subscription-checkout'));
(async()=>{
 context.process.env.EXPO_PUBLIC_DISTRIBUTION_CHANNEL='play';
 let selected=context.exports.NativeProviderSubscription({token:'synthetic-owner',provider,onChanged});assert.ok(nodes(selected).some(node=>node.type==='PlaySubscription'),'Play builds must select native store billing');
 provider.subscription={status:'active',billing_provider:'flutterwave',billing_mode:'recurring'};
 selected=context.exports.NativeProviderSubscription({token:'synthetic-owner',provider,onChanged});assert.ok(nodes(selected).some(node=>node.props.managementOnly===true),'existing direct subscribers retain cancellation without external purchase routing');
 provider.subscription={status:'inactive'};context.process.env.EXPO_PUBLIC_DISTRIBUTION_CHANNEL='direct';
 provider.verification_status='pending';render();await settle();
 button('Payments ⌄').props.onPress();await settle();nodes(tree).find(n=>n.type==='Button'&&['See all plans','Choose a plan'].includes(text(n))).props.onPress();await settle();nodes(tree).find(n=>n.type==='Button'&&text(n).includes('Basic')&&text(n).includes('/ month')).props.onPress();await settle();
 assert.equal(button('Pay NGN 500').props.disabled,true,'unapproved provider cannot start payment');assert.ok(text(tree).includes('Your business must be approved before you can buy a plan'));
 // Even invoking a disabled handler programmatically must not reach checkout.
 button('Pay NGN 500').props.onPress();alert[2].find(item=>item.text==='Go to payment').onPress();await settle();assert.equal(checkouts().length,0);assert.equal(stored,null,'approval refusal creates no pending payment marker');
 provider.verification_status='approved';render();await settle();assert.equal(button('Pay NGN 500').props.disabled,false,'approved provider retains checkout');
 button('Pay NGN 500').props.onPress();assert.equal(checkouts().length,0);
 let release;held=new Promise(resolve=>release=resolve);failCheckout=true;
 const confirm=alert[2].find(item=>item.text==='Go to payment').onPress;confirm();confirm();await settle();
 assert.equal(checkouts().length,1,'duplicate confirmation must make only one checkout');
 assert.equal(nodes(tree).filter(node=>node.type==='Button'&&node.props.accessibilityState?.busy).length,1,'only the chosen plan shows busy feedback');
 assert.equal(button('Refresh').props.accessibilityState.busy,false);
 assert.equal(button('Refresh').props.style({pressed:false}).opacity,1,'other controls stay visually unpressed while financial writes remain locked');
 assert.equal(JSON.parse(stored).provider_id,id,'persist uncertainty before sending checkout');
 assert.equal(checkouts()[0].token,'synthetic-owner');release();held=null;await settle();
 assert.ok(text(tree).includes('Connection interrupted'));assert.equal(button('Pay NGN 500').props.disabled,true,'ambiguous checkout blocks a second payment');
 button('Check my payment').props.onPress();await settle();assert.ok(stored,'pending server result must retain recovery marker');
 paymentState='settled';button('Check my payment').props.onPress();await settle();assert.equal(stored,null);assert.ok(text(tree).includes('Payment received'));

 failCheckout=false;paymentState='pending';
 button('Pay NGN 500').props.onPress();alert[2].find(item=>item.text==='Go to payment').onPress();await settle();
 assert.ok(stored,'closing the browser must not discard a possible payment');
 assert.equal(button('Pay NGN 500').props.disabled,true);
 const cancels=()=>calls.filter(call=>call.path.endsWith('subscription-checkout/cancel'));
 button('I did not pay - start again').props.onPress();assert.equal(cancels().length,0,'cancellation needs explicit unpaid confirmation');
 failCancel=true;alert[2].find(item=>item.text==='I have not paid').onPress();await settle();
 assert.ok(stored);assert.equal(button('Pay NGN 500').props.disabled,true,'failed cancellation keeps payment protected');
 failCancel=false;cancelState='pending';button('I did not pay - start again').props.onPress();alert[2].find(item=>item.text==='I have not paid').onPress();await settle();assert.ok(stored,'other pending payments keep the marker');
 cancelState='cancelled';button('I did not pay - start again').props.onPress();const acceptCancel=alert[2].find(item=>item.text==='I have not paid').onPress;const beforeCancel=cancels().length;acceptCancel();acceptCancel();await settle();
 assert.equal(cancels().length,beforeCancel+1,'duplicate cancellation taps are serialized');assert.deepEqual(JSON.parse(cancels().at(-1).body),{},'recover all owned legacy attempts rather than repeatedly closing one stale reference');
 assert.equal(stored,null);assert.equal(button('Pay NGN 500').props.disabled,false,'verified cancellation unlocks plans');
 let returnFromBrowser;heldBrowser=new Promise(resolve=>{returnFromBrowser=resolve;});
 button('Bank transfer').props.onPress();await settle();button('Pay NGN 500').props.onPress();alert[2].find(item=>item.text==='Go to payment').onPress();await settle();
 assert.equal(JSON.parse(checkouts().at(-1).body).payment_method,'banktransfer','provider can retry with transfer');
 const savedTransfer=JSON.parse(stored),transferCheckouts=checkouts().length;
 assert.equal(savedTransfer.payment_method,'banktransfer');assert.ok(savedTransfer.tx_ref&&savedTransfer.checkout_link,'persist reference and URL before opening the bank-switchable checkout');
 assert.equal(browserCalls.at(-1)[2].showInRecents,true,'checkout must remain in Android Recents');assert.equal(browserCalls.at(-1)[2].createTask,true,'independent browser task must not use NO_HISTORY');
 assert.ok(text(tree).includes('To pay by transfer'));
 const confirms=()=>calls.filter(c=>c.path.endsWith('subscription-confirm'));
 const beforeBank=confirms().length;for(const fn of appListeners)fn('background');await settle();assert.equal(confirms().length,beforeBank,'no payment verification while bank app is in foreground');
 for(const fn of appListeners)fn('active');returnFromBrowser({type:'dismiss'});heldBrowser=null;await settle();
 assert.equal(checkouts().length,transferCheckouts,'return from bank app cannot create another checkout');assert.ok(stored,'pending transfer remains recoverable after browser dismissal');assert.ok(text(tree).includes('Do not send it again'));
 // Android may reclaim the application while the bank is open. Recover on remount.
 hooks.forEach(h=>h?.cleanup?.());hooks=[];render();await settle();assert.equal(checkouts().length,transferCheckouts);assert.equal(JSON.parse(stored).tx_ref,savedTransfer.tx_ref);
 button('Open payment page again').props.onPress();await settle();assert.equal(browserCalls.at(-1)[0],savedTransfer.checkout_link,'reopen uses the exact existing checkout');assert.equal(checkouts().length,transferCheckouts);
 paymentState='settled';const beforeReturn=confirms().length;for(const fn of appListeners){fn('active');fn('active');}await settle();assert.equal(confirms().length,beforeReturn+1,'foreground payment verification is single-flight');assert.equal(stored,null,'only server-confirmed settlement clears the saved transfer');

 button('Payments ⌄').props.onPress();await settle();renewal={...renewal,has_pending_checkout:true};button('Refresh').props.onPress();await settle();assert.ok(nodes(tree).some(node=>node.type==='Button'&&text(node)==='I did not pay - start again'),'server pending checkout recovers without local marker');
 renewal={...renewal,has_pending_checkout:false};button('Check my payment').props.onPress();await settle();
 provider.subscription={status:'active',current_period_end:'2027-01-01T00:00:00Z'};renewal={...renewal,renewal_status:'active',current_plan_id:id};render();
 button('Stop monthly payments').props.onPress();alert[2].find(item=>item.text==='Yes, stop').onPress();await settle();
 assert.ok(text(tree).includes('Cancellation not confirmed'));assert.equal(provider.subscription.status,'active','unconfirmed cancellation cannot revoke paid access');
 // Uncertainty must remain recoverable even if paid access expires while the
 // process was down. The replacement checkout stays disabled.
 provider.subscription={status:'expired',current_period_end:'2020-01-01T00:00:00Z',billing_mode:'recurring'};
 button('Refresh').props.onPress();await settle();render();
 assert.ok(button('Try stopping again'),'expired uncertain subscription exposes manual reconciliation');
 nodes(tree).find(n=>n.type==='Button'&&['See all plans','Choose a plan'].includes(text(n))).props.onPress();await settle();nodes(tree).find(n=>n.type==='Button'&&text(n).includes('Basic')&&text(n).includes('/ month')).props.onPress();await settle();
 assert.equal(button('Pay NGN 500').props.disabled,true,'unresolved renewal cannot start replacement checkout');
 button('Try stopping again').props.onPress();alert[2].find(item=>item.text==='Yes, stop').onPress();await settle();
 assert.ok(text(tree).includes('Cancellation not confirmed'),'failed reconciliation remains uncertain');
 const count=checkouts().length;await settle();assert.equal(checkouts().length,count,'checkout is never automatically replayed');
 hooks.forEach(hook=>hook?.cleanup?.());console.log('Native subscription screen passed: confirmation, duplicate taps, durable interrupted checkout, authoritative recovery and uncertain cancellation.');
})().catch(error=>{console.error(error);process.exitCode=1;});
