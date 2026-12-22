const fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript'), assert = require('node:assert/strict');
let hooks = [], index = 0, effects = [], changed = false, tree, saved = 0, held, fail = false;
const calls = []; let profileReads = 0;
const react = {
  createElement: (type, props, ...children) => ({type, props: props || {}, children: children.flat(Infinity)}),
  useState: initial => {const i = index++; if (!(i in hooks)) hooks[i] = typeof initial === 'function' ? initial() : initial; return [hooks[i], next => {hooks[i] = typeof next === 'function' ? next(hooks[i]) : next; changed = true;}];},
  useRef: initial => {const i = index++; return hooks[i] || (hooks[i] = {current: initial});},
  useEffect: fn => {const i = index++; if (!(i in hooks)) {hooks[i] = {}; effects.push(() => {hooks[i].cleanup = fn();});}},
};
const compile = path => ts.transpileModule(fs.readFileSync(path, 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React, esModuleInterop: true}}).outputText;
const policy = {}; vm.runInNewContext(compile('components/providerOnboardingPolicy.ts'), {exports: policy, URL});
const verificationPolicy={};vm.runInNewContext(compile('components/nativeProviderPolicy.ts'),{exports:verificationPolicy,URL});
const context = {exports: {}, require: name => {if(name==='./AtlLoader')return require('./atlLoaderStub.cjs');if(name==='./PinchZoom')return require('./pinchZoomStub.cjs');
  if (name === './features') return {FLIGHTS_COMING_SOON:'Flights are coming soon',useFlightsOpen:()=>true,flightsOpenNow:()=>true,loadFeatures:async()=>({flights:true})};
  if (name === 'react') return react;
  if (name === 'react-native') return {ActivityIndicator: 'Spinner', Pressable: 'Button', Switch: 'Switch', View: 'View'};
  if (name === './ThemeProvider') return {ThemedText: 'Text', ThemedTextInput: 'Input'};
  if (name === './AccountDesign') return {useAccountDesign: () => ({})};
  if (name === './providerOnboardingPolicy') return policy;
  if (name === './nativeProviderPolicy') return verificationPolicy;
  if (name === './nativeProviderApi') return {providerRequest: async (token, path, options) => {if (path === '/profile') {profileReads++; return {email: 'owner@example.test', phone: '08030000000', city: 'Ikeja', state: 'Lagos', country_code: 'NG'};} calls.push({token, path, ...options}); if (held) await held; if (fail) throw Error('Synthetic submission not confirmed'); return {id: 'synthetic-business'};}};
  throw Error('Unexpected import ' + name);
}};
vm.runInNewContext(compile('components/NativeProviderOnboarding.tsx'), context);
function render() {index = 0; effects = []; changed = false; tree = context.exports.NativeProviderOnboarding({token: 'new-verified-owner', onSaved: async isDriver => {assert.equal(isDriver, true);saved++;}, onRefresh() {}}); effects.forEach(fn => fn());}
const nodes = node => !node || typeof node !== 'object' ? [] : [node, ...(node.children || []).flatMap(nodes)];
const text = node => typeof node === 'string' ? node : node?.children?.map(text).join('') || '';
const submit = () => nodes(tree).find(n => n.type === 'Button' && text(n) === 'Register my business');
async function settle() {for (let i = 0; i < 6; i++) {await new Promise(resolve => setImmediate(resolve)); if (changed) render();}}
(async () => {
  render(); submit().props.onPress(); await settle(); assert.equal(calls.length, 0, 'invalid business cannot be submitted');
  assert.equal(profileReads, 1, 'saved sign-up details are read once');
  {const box = label => nodes(tree).find(n => n.type === 'Input' && n.props.accessibilityLabel === label); assert.equal(box('Email address').props.value, 'owner@example.test', 'email from sign-up is filled in'); assert.equal(box('Phone number').props.value, '08030000000', 'phone from sign-up is filled in'); assert.equal(box('City').props.value, 'Ikeja');}
  for (const [label, value] of [['Business name (the name customers will see)', 'Synthetic business'], ['Email address', 'owner@example.test'], ['Phone number', '+2340000000000'], ['City', 'Lagos'], ['State', 'Lagos']]) nodes(tree).find(n => n.props.accessibilityLabel === label).props.onChangeText(value);
  nodes(tree).find(n => n.props.accessibilityRole === 'radio').props.onPress(); nodes(tree).find(n => n.type === 'Switch').props.onValueChange(true); render();
  nodes(tree).find(n=>n.type==='Button'&&text(n).includes('Car driver')).props.onPress();render();
  assert.match(text(tree), /Documents drivers and riders must upload/);assert.equal((text(tree).match(/• /g)||[]).length,5);assert.match(text(tree),/licence also counts as your ID/);assert.ok(!/insurance|roadworthiness|LASRRA|LASDRI/i.test(text(tree)),'retired documents are not demanded during registration');
  let release; held = new Promise(resolve => {release = resolve;});
  submit().props.onPress(); submit().props.onPress(); await settle(); assert.equal(calls.length, 1, 'double tap submits once'); assert.equal(submit().props.disabled, true);
  assert.equal(calls[0].token, 'new-verified-owner'); assert.equal(calls[0].path, '/providers/onboarding');
  const payload = JSON.parse(calls[0].body); assert.equal(payload.business_name, 'Synthetic business'); assert.equal(payload.is_driver, true); assert.equal(payload.user_id, undefined); assert.equal(payload.verification_status, undefined);
  release(); held = null; await settle(); assert.equal(saved, 1, 'server-confirmed submission refreshes existing provider state');
  fail = true; submit().props.onPress(); await settle(); assert.match(text(tree), /tap refresh before trying again/i); assert.equal(saved, 1);
  const attempts = calls.length; await settle(); assert.equal(calls.length, attempts, 'uncertain application is not automatically replayed');
  hooks.forEach(h => h?.cleanup?.());
  console.log('Actual onboarding screen passed: required fields, category and driver evidence, same identity, single-flight submission, server-confirmed continuation and failure without replay.');
})().catch(error => {console.error(error); process.exitCode = 1;});
