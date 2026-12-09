// Town Hall chats: tapping someone's small round picture opens their page, like normal chats.
const fs=require('fs'),vm=require('vm'),ts=require('typescript'),assert=require('node:assert/strict');
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText;
const react={createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)}),useState:v=>[v,()=>{}],useRef:v=>({current:v})};
const stub=new Proxy({},{get:(_,k)=>k==='__esModule'?true:String(k)});
const hall={exports:{},require:name=>name==='react'?react:name==='react-native'?{View:'View',Pressable:'Pressable',Image:'Image',PanResponder:{create:()=>({panHandlers:{}})}}:name==='./ThemeProvider'?{ThemedText:'Text',useTheme:()=>({dark:false})}:name==='./ProfileViewer'?{ProfileTouch:'ProfileTouch'}:stub};
vm.runInNewContext(compile(fs.readFileSync('components/TownHallMessage.tsx','utf8')),hall);
const pick=m=>JSON.parse(JSON.stringify(hall.exports.townHallSenderProfile(m))),base={id:'m',body:'hi',created_at:new Date().toISOString(),sender_name:'Pete Drives',sender_avatar_url:'https://x/a.jpg',sender_user_id:'u1'};
assert.deepEqual(pick({...base,sender_provider_id:'p1'}),{kind:'provider',id:'p1',name:'Pete Drives',avatar_url:'https://x/a.jpg'},'provider opens the business page');
assert.deepEqual(pick({...base,sender_provider_id:''}),{kind:'customer',id:'u1',name:'Pete Drives',avatar_url:'https://x/a.jpg'},'customer opens the member page');
assert.equal(pick({...base,is_mine:true}),null,'your own picture does not open a page');
assert.equal(pick({id:'m',body:'',created_at:''}),null,'no id, no page');
const flatten=n=>n&&typeof n==='object'?[n,...(n.children||[]).flatMap(flatten)]:[];
const bubble=hall.exports.TownHallMessage({message:{...base,sender_provider_id:'p1'},onPhoto(){},onReply(){}});
const touch=flatten(bubble).find(n=>n.type==='ProfileTouch');assert.ok(touch,'picture is wrapped');assert.equal(touch.props.target.id,'p1');assert.equal(touch.props.image,'https://x/a.jpg');
assert.ok(flatten(touch).some(n=>n.type==='Image'),'the round picture itself is the tap target');
const server='../flights-launch/internal/controllers/community_controller.go';
if(fs.existsSync(server))assert.match(fs.readFileSync(server,'utf8'),/"sender_provider_id": senderProvider/,'server sends the provider id');
console.log('Town Hall profiles passed: provider page, member page, own picture, wrapped avatar.');
