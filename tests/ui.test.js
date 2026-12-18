const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
function element(){return {textContent:'',className:'',dataset:{},disabled:false,children:[],addEventListener(event, handler){this.click=handler},replaceChildren(){this.children=[]},appendChild(child){this.children.push(child)},append(...items){this.children.push(...items)}}}
function screen(options = {}) {
  const nodes = Object.fromEntries(['read','amount','caption','message','status','historyList','historyNote'].map(id => [id,element()]));
  const timers = new Map(); let timerId = 0;
  const window = options.reader ? {webkit:{messageHandlers:{reader:options.reader}}} : {};
  const context = {document:{getElementById:id => nodes[id],createElement:element},window,location:options.location || {protocol:'file:',hostname:''},AbortController,fetch:options.fetch,setTimeout:callback => {timers.set(++timerId,callback);return timerId},clearTimeout:id => timers.delete(id)};
  vm.runInNewContext(script,context);
  return {nodes,window,expire(){for (const callback of [...timers.values()]) callback()}, timers};
}
test('unavailable preview reports no companion and no balance', async () => {
  const {nodes,timers}=screen(); await nodes.read.click();
  assert.equal(nodes.amount.textContent,'—'); assert.match(nodes.message.textContent,/接続できません/); assert.equal(nodes.read.disabled,false); assert.equal(timers.size,0);
});
test('native timeout recovers and stale replies cannot overwrite a retry', async () => {
  const sent=[]; const {nodes,window,expire}=screen({reader:{postMessage:message=>sent.push(message)}});
  await nodes.read.click(); const first=sent[0].requestId; assert.equal(nodes.read.disabled,true);
  expire(); assert.equal(nodes.read.disabled,false); assert.match(nodes.message.textContent,/応答がありません/);
  assert.equal(sent[1].action,'cancel'); assert.equal(sent[1].requestId,first);
  await nodes.read.click(); const second=sent[2].requestId; assert.notEqual(first,second);
  window.readerResult({requestId:first,status:'success',balance:555});
  assert.equal(nodes.amount.textContent,'—'); assert.equal(nodes.read.disabled,true);
  window.readerResult({requestId:second,status:'success',balance:1234});
  assert.equal(nodes.amount.textContent,'1,234'); assert.equal(nodes.read.disabled,false);
  window.readerResult({requestId:first,status:'success',balance:999}); assert.equal(nodes.amount.textContent,'1,234');
});
test('invalid or unsolicited native results cannot show a balance', async () => {
  const sent=[];const {nodes,window}=screen({reader:{postMessage:message=>sent.push(message)}});
  window.readerResult({requestId:'unknown',status:'success',balance:1}); assert.notEqual(nodes.amount.textContent,'1');
  for(const balance of [-1,1.5,65536,'123']) {await nodes.read.click();window.readerResult({requestId:sent.at(-1).requestId,status:'success',balance});assert.equal(nodes.amount.textContent,'—');}
  await nodes.read.click();window.readerResult({requestId:sent.at(-1).requestId,status:'no_card'});assert.match(nodes.message.textContent,/カードが見つかりません/);
  await nodes.read.click();window.readerResult({requestId:sent.at(-1).requestId,status:'cancelled'});assert.match(nodes.message.textContent,/キャンセル/);
});
test('native bridge exceptions recover and allow another request', async () => {
  let calls=0;const sent=[];const {nodes,window}=screen({reader:{postMessage:message=>{calls++;if(calls===1)throw Error('bridge failure');sent.push(message)}}});
  await nodes.read.click();assert.equal(nodes.read.disabled,false);assert.match(nodes.message.textContent,/失敗/);
  await nodes.read.click();window.readerResult({requestId:sent[0].requestId,status:'unsupported'});assert.match(nodes.message.textContent,/対応していません/);
});
test('fetch timeout aborts and late first response cannot change the retry', async () => {
  const calls=[];const pending=[];const {nodes,expire}=screen({location:{protocol:'http:',hostname:'127.0.0.1'},fetch:(url,options)=>{calls.push({url,options});return new Promise(resolve=>pending.push(resolve))}});
  const first=nodes.read.click();const firstSignal=calls[0].options.signal;expire();
  assert.equal(firstSignal.aborted,true);assert.equal(nodes.read.disabled,false);assert.match(nodes.message.textContent,/応答がありません/);
  const second=nodes.read.click();assert.equal(nodes.read.disabled,true);
  pending[0]({ok:true,json:async()=>({token:'old'})});await first;assert.equal(calls.length,2);
  pending[1]({ok:true,json:async()=>({token:'current'})});await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls[2].url,'/api/read');pending[2]({ok:true,json:async()=>({status:'no_reader'})});await second;
  assert.match(nodes.message.textContent,/リーダーが見つかりません/);assert.equal(nodes.read.disabled,false);
});
test('fetch timeout also aborts an in-flight read and ignores its late response', async () => {
  const calls=[];let resolveRead;const {nodes,expire}=screen({location:{protocol:'http:',hostname:'127.0.0.1'},fetch:(url,options)=>{calls.push({url,options});if(url==='/api/session')return Promise.resolve({ok:true,json:async()=>({token:'local'})});return new Promise(resolve=>{resolveRead=resolve})}});
  const read=nodes.read.click();await new Promise(resolve=>setImmediate(resolve));expire();assert.equal(calls[1].options.signal.aborted,true);assert.equal(nodes.read.disabled,false);
  resolveRead({ok:true,json:async()=>({status:'success',balance:222})});await read;assert.equal(nodes.amount.textContent,'—');assert.match(nodes.message.textContent,/応答がありません/);
});
test('preview prominently describes unavailable implementations', () => {
  assert.match(html,/WindowsではRC-S300と補助ソフトが必要/);assert.match(html,/iPhoneは現在未対応です/);assert.match(html,/Swiftソースは未ビルド・未検証の参考実装です/);assert.match(html,/静的プレビュー単体では読み取れません/);
});
const entries=[{date:'2024-05-10',kind:'fare',balance:1000,delta:-210},{date:'2024-05-09',kind:'charge',balance:1210,delta:1000},{date:'2024-05-01',kind:'other',balance:210,delta:null}];
const rows=nodes=>nodes.historyList.children.map(li=>li.children.map(c=>c.textContent).join(' '));
test('history is shown newest first with kind, delta and balance, and cleared on re-read', async () => {
  const sent=[];const {nodes,window}=screen({reader:{postMessage:m=>sent.push(m)}});
  await nodes.read.click();assert.equal(nodes.historyList.children.length,0);
  window.readerResult({requestId:sent.at(-1).requestId,status:'success',balance:1000,history:entries});
  assert.deepEqual(rows(nodes),['2024/05/10 運賃支払 −¥210 ¥1,000','2024/05/09 チャージ +¥1,000 ¥1,210','2024/05/01 その他 増減不明 ¥210']);
  await nodes.read.click();assert.equal(nodes.historyList.children.length,0);assert.equal(nodes.amount.textContent,'—');
  window.readerResult({requestId:sent.at(-1).requestId,status:'no_card'});assert.equal(nodes.historyList.children.length,0);
});
test('missing, empty and malformed history never render rows', async () => {
  const sent=[];const {nodes,window}=screen({reader:{postMessage:m=>sent.push(m)}});
  const bad=[undefined,null,'x',[{date:'2024-05-10',kind:'write',balance:1,delta:1}],[{date:'<b>',kind:'fare',balance:1,delta:1}],[{date:'2024-05-10',kind:'fare',balance:-1,delta:1}],[{date:'2024-05-10',kind:'fare',balance:1,delta:1.5}],Array(21).fill(entries[0])];
  for(const history of bad){await nodes.read.click();window.readerResult({requestId:sent.at(-1).requestId,status:'success',balance:5,history});assert.equal(nodes.historyList.children.length,0);assert.match(nodes.historyNote.textContent,/取得できません/);assert.equal(nodes.amount.textContent,'5')}
  await nodes.read.click();window.readerResult({requestId:sent.at(-1).requestId,status:'success',balance:5,history:[]});assert.match(nodes.historyNote.textContent,/ありません/);
});
test('late response after timeout cannot show history; no browser storage or innerHTML', async () => {
  const sent=[];const {nodes,window,expire}=screen({reader:{postMessage:m=>sent.push(m)}});
  await nodes.read.click();const first=sent[0].requestId;expire();
  window.readerResult({requestId:first,status:'success',balance:1,history:entries});assert.equal(nodes.historyList.children.length,0);
  assert.doesNotMatch(script,/innerHTML|localStorage|sessionStorage|indexedDB|document\.cookie/);
});
test('history layout has a narrow-screen rule', () => { assert.match(html,/@media\(max-width:480px\)\{\.historylist li/); assert.match(html,/id="historyList"/); });
