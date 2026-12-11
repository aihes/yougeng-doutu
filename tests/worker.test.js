import test from 'node:test';
import assert from 'node:assert/strict';
import worker, {searchCatalog, fallbackCaptions} from '../worker/index.js';
const request=(path,data,headers={})=>new Request(`https://example.test${path}`,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(data)});
const limiter={limit:async()=>({success:true})};
test('catalog search matches intent, paginates, and never invents results',()=>{
  const first=searchCatalog('开心');const next=searchCatalog('开心',24);
  assert(first.total>24);assert.equal(first.items.length,24);assert.notEqual(first.items[0].id,next.items[0].id);
  assert.equal(searchCatalog('无此词xyz987q').total,0);assert.equal(searchCatalog('').items.length,0);
  assert(searchCatalog('熊猫头').items[0].source.startsWith('https://github.com/zhaoolee/ChineseBQB/'));
});
test('invalid input and cross origin requests never reach AI',async()=>{
  const env={AI:{run:()=>{throw new Error('must not call AI');}}};
  for(const text of ['',null,'x'.repeat(161)])assert.equal((await worker.fetch(request('/api/generate',{text}),env)).status,400);
  assert.equal((await worker.fetch(request('/api/generate',{text:'测试'},{Origin:'https://bad.test'}),env)).status,403);
  assert.equal((await worker.fetch(new Request('https://example.test/api/generate'),env)).status,405);
  assert.equal((await worker.fetch(request('/api/generate',{text:'x'.repeat(10000)}),env)).status,400);
});
test('AI captions remain structured and failures disclose local fallback',async()=>{
  const result=fallbackCaptions('下班了');const env={TEXT_LIMIT:limiter,AI:{run:async()=>({response:JSON.stringify({items:result})})}};
  const success=await (await worker.fetch(request('/api/generate',{text:'下班了'}),env)).json();assert.equal(success.source,'AI 灵感');assert.equal(success.items.length,6);
  env.AI.run=async()=>({choices:[{message:{content:JSON.stringify({items:result})}}]});
  assert.equal((await (await worker.fetch(request('/api/generate',{text:'下班了'}),env)).json()).source,'AI 灵感');
  env.AI.run=async()=>{throw new Error('service unavailable');};
  const failed=await (await worker.fetch(request('/api/generate',{text:'下班了'}),env)).json();assert.equal(failed.source,'本地灵感');assert(failed.notice);
});
test('literal mode preserves custom text and rate limits return 429',async()=>{
  const data=await (await worker.fetch(request('/api/generate',{text:'今天不加班',mode:'literal'}),{TEXT_LIMIT:limiter})).json();assert(data.items.every(x=>x.text==='今天不加班'));
  const rejected=await worker.fetch(request('/api/generate',{text:'下班'}),{TEXT_LIMIT:{limit:async()=>({success:false})}});assert.equal(rejected.status,429);assert.equal(rejected.headers.get('Retry-After'),'60');
});
test('image proxy only accepts known resource IDs and template names',async()=>{
  for(const url of ['/api/resource?id=https://localhost','/api/resource?id=-1','/api/resource?id=999999','/api/template?id=../../secrets'])assert.equal((await worker.fetch(new Request(`https://example.test${url}`),{})).status,404);
});
test('draw errors are explicit and successful response is an image',async()=>{
  const env={IMAGE_LIMIT:limiter,IMAGE_GLOBAL_LIMIT:limiter,AI:{run:async()=>({image:'YWJj'})}};
  const data=await (await worker.fetch(request('/api/draw',{text:'猫猫'}),env)).json();assert.equal(data.image,'data:image/jpeg;base64,YWJj');
  env.AI.run=async()=>{throw new Error('unavailable');};assert.equal((await worker.fetch(request('/api/draw',{text:'猫猫'}),env)).status,503);
});
