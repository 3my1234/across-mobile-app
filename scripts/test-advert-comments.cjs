// Advert comments: the client, and the viewer's comment button and panel.
const fs=require('fs'),vm=require('vm'),ts=require('typescript'),assert=require('node:assert/strict');
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText;
let calls=[],answers=[];
const fetchJSONWithTimeout=async(url,init)=>{calls.push({url,init});const next=answers.shift();if(next instanceof Error)throw next;return next;};
const ctx={exports:{},require:n=>n==='./config'?{API_URL:'https://api.test'}:n==='./utils'?{fetchJSONWithTimeout}:require(n),Date,JSON,Math,Number,Array,Error,encodeURIComponent};
vm.runInNewContext(compile(fs.readFileSync('components/advertComments.ts','utf8')),ctx);
const m=ctx.exports,ok=body=>({response:{ok:true,status:200},body}),bad=(status,body)=>({response:{ok:false,status},body});
(async()=>{
 const comment={id:'c1',user_id:'u1',name:'Amy',avatar_url:'',is_creator:false,body:'How much?',replies:'2',created_at:new Date().toISOString(),mine:false,can_delete:false};
 answers.push(ok({items:[comment,{junk:true}],next_cursor:'n1',total:7}));
 let page=await m.advertComments(null,'product','p 1');
 assert.equal(calls[0].url,'https://api.test/api/v1/adverts/product/p%201/comments');assert.deepEqual(JSON.parse(JSON.stringify(calls[0].init.headers)),{},'guests read without a token');
 assert.equal(page.items.length,1,'malformed rows dropped');assert.equal(page.items[0].replies,2);assert.equal(page.next,'n1');assert.equal(page.total,7);
 answers.push(ok({items:[],next_cursor:''}));await m.commentReplies('tok','c1','cur/1');
 assert.equal(calls[1].url,'https://api.test/api/v1/adverts/comments/c1/replies?cursor=cur%2F1');assert.equal(calls[1].init.headers.Authorization,'Bearer tok');
 // Posting: trimmed, reply target sent, and NOT retried on a network failure (no double posts).
 answers.push(ok({comment:{...comment,id:'c2',body:'hi'},total:8}));
 const posted=await m.postAdvertComment('tok','service','s1','  hi  ','c1');
 assert.deepEqual(JSON.parse(calls[2].init.body),{body:'hi',reply_to:'c1'});assert.equal(calls[2].init.method,'POST');assert.equal(posted.total,8);
 const before=calls.length;answers.push(new Error('Network request failed'));
 await assert.rejects(m.postAdvertComment('tok','product','p1','x'),/No connection\. Your comment is still in the box/);assert.equal(calls.length,before+1,'one try only');
 answers.push(bad(400,{error:'Comments can be up to 500 characters.'}));await assert.rejects(m.postAdvertComment('tok','product','p1','x'),/up to 500/,'server reason shown');
 answers.push(new Error('Aborted'));await assert.rejects(m.advertComments(null,'product','p1'),/No connection\. Tap to try again/);
 answers.push(ok({}));await m.removeAdvertComment('tok','c9');assert.equal(calls.at(-1).init.method,'DELETE');assert.match(calls.at(-1).url,/\/adverts\/comments\/c9$/);
 answers.push(ok({}));await m.reportAdvertComment('tok','c9','Spam or scam');assert.deepEqual(JSON.parse(calls.at(-1).init.body),{reason:'Spam or scam'});
 answers.push(ok({}));await m.blockCommenter('tok','u9');assert.match(calls.at(-1).url,/\/chat\/blocks\/u9$/);
 const now=Date.parse('2026-12-10T12:00:00Z'),ago=s=>new Date(now-s*1000).toISOString();
 assert.equal(m.commentAge(ago(20),now),'now');assert.equal(m.commentAge(ago(300),now),'5m');assert.equal(m.commentAge(ago(3*3600),now),'3h');assert.equal(m.commentAge(ago(2*86400),now),'2d');assert.equal(m.commentAge('bad',now),'');
 assert.equal(m.COMMENT_MAX,500);
 // The viewer: the bubble is now Comments (not "how many messaged"), opens the panel, and
 // the panel has report/block/delete, sign-in, paging and replies.
 const viewer=fs.readFileSync('components/SponsoredViewer.tsx','utf8'),sheet=fs.readFileSync('components/AdvertCommentsSheet.tsx','utf8');
 assert.doesNotMatch(viewer,/labels\.asked/,'the messaged count is gone from the rail');
 assert.match(viewer,/onComments=\{\(\)=>\{if\(row===index&&settled\)setCommentsFor\(item\);\}\}/);
 assert.match(viewer,/<AdvertCommentsSheet key=\{adKey\(commentsFor\)\}/);assert.match(viewer,/scrollEnabled=\{!opening&&!chat&&!commentsFor\}/);
 assert.match(viewer,/if\(commentsFor\)setCommentsFor\(null\);else if\(chat\)/,'back closes comments first');
 for(const text of ['Report','Delete','Block ','Sign in to comment.','View more replies','Hide replies','Replying to','Creator','No comments yet'])assert.ok(sheet.includes(text),text);
 assert.match(fs.readFileSync('components/advertReactions.ts','utf8'),/comment:Math\.max\(0, Number\(value\.comments\) \|\| 0\)/,'live counts carry comments');
 console.log('Advert comments passed: guest reading, replies paging, single-try posting, friendly errors, delete/report/block calls, ages, viewer wiring and panel actions.');
})().catch(e=>{console.error(e);process.exitCode=1;});
