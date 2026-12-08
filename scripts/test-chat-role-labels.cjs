// The same person as two business chats (each the other's customer) is labelled, not mixed up.
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const src=fs.readFileSync('components/CommunityScreen.tsx','utf8'),start=src.indexOf('export function chatRoleLabel'),end=src.indexOf('\ntype Conversation',start);
const box={exports:{}};vm.runInNewContext(ts.transpileModule(src.slice(start,end),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:box.exports});
const label=box.exports.chatRoleLabel;
const theirs={source:'legacy',actor_role:'buyer',peer_user_id:'peter'},mine={source:'legacy',actor_role:'provider',peer_user_id:'peter'},other={source:'legacy',actor_role:'buyer',peer_user_id:'timo'},direct={source:'shared',actor_role:'member',peer_user_id:'peter'};
const inbox=[theirs,mine,other,direct];
assert.equal(label(mine,inbox),'Your customer');
assert.equal(label(theirs,inbox),'You are the customer','labelled when the same person is also your customer');
assert.equal(label(other,inbox),'','an ordinary chat with a business stays plain');
assert.equal(label(direct,inbox),'','private chats are not business chats');
assert.match(src,/\{!!role&&<Text[^>]*>\{role\} · <\/Text>\}\{item\.last_message\|\|'Start a chat'\}/,'the label sits before the last message');
console.log('Chat role labels passed: same person in two business chats is labelled Your customer / You are the customer.');
