/* eslint-disable @typescript-eslint/no-require-imports -- This CommonJS verification script loads compiled CommonJS modules at runtime. */
const {test,afterEach}=require('node:test');const assert=require('node:assert/strict');const path=require('node:path');const build=process.env.BACKEND_BUILD||'/tmp/allergy_backend_build';
const {POST:questions}=require(path.join(build,'app/api/questions/route.js'));const {POST:summary}=require(path.join(build,'app/api/summary/route.js'));const {statusFor,template}=require(path.join(build,'lib/status.js'));const {verifyItem,banned,hasPeanutTerm}=require(path.join(build,'lib/guardrails.js'));const {cachedQuestions}=require(path.join(build,'lib/demoCache.js'));
const realFetch=global.fetch;delete process.env.ADAPTION_API_KEY;delete process.env.BACKUP_API_KEY;
afterEach(()=>{global.fetch=realFetch;delete process.env.ADAPTION_API_KEY;delete process.env.BACKUP_API_KEY;delete process.env.BACKUP_BASE_URL;delete process.env.BACKUP_MODEL;});
const req=x=>new Request('http://localhost/api',{method:'POST',body:JSON.stringify(x)});
const q=cachedQuestions('nasi lemak','zh-Hans').questions;
const base=()=>({session_id:'demo-001',language_pair:{diner:'en',vendor:'zh-Hans'},allergy:{allergen:'peanut',strictness:'trace'},dish:{name_en:'Nasi lemak',name_vendor:'椰浆饭'},questions:q,answers:[{question_id:'q1',option_id:'yes_removable',note_original:null},{question_id:'q2',option_id:'unknown',note_original:'参巴是外面买的，我不清楚。'},{question_id:'q3',option_id:'shared',note_original:'啊，不对，是同一个勺子。',history:[{option_id:'separate',replaced_at_step:'screen3_correction'}]}]});
const mockResponse=x=>Response.json({status:'completed',output_text:JSON.stringify(x)});
const modelItems=b=>b.answers.map((a,i)=>({...template(q[i],a,'zh-Hans'),translation_en:a.note_original===null?null:'The vendor provided a note.'}));
const activate=()=>{process.env.ADAPTION_API_KEY='synthetic-test-key';};
test('cached questions in all six dish/language combinations',async()=>{for(const dish of ['nasi lemak','popiah'])for(const lang of ['zh-Hans','ms','ta']){const r=await questions(req({allergen:'peanut',dish_en:dish,vendor_lang:lang}));assert.equal(r.status,200);const x=await r.json();assert.equal(x.source,'cache');assert.equal(x.questions.length,3);assert.deepEqual(x.questions[2].options,['shared','separate','unknown']);}});
test('unsupported allergen rejected',async()=>assert.equal((await questions(req({allergen:'milk',dish_en:'popiah',vendor_lang:'ms'}))).status,400));
test('custom dish unavailable without provider',async()=>assert.equal((await questions(req({allergen:'peanut',dish_en:'Chicken rice',vendor_lang:'zh-Hans'}))).status,503));
test('custom dish calls mocked Adaption and code owns options',async()=>{activate();global.fetch=async(url,options)=>{assert.equal(String(url),'https://api.prod.adaptionlabs.ai/api/v1/responses');const body=JSON.parse(options.body);assert.equal(body.store,false);assert.equal(body.agentic_memory,false);assert.equal(body.self_improvement,false);assert.equal(body.temperature,0);assert.equal(body.tool_choice,'none');return mockResponse({dish_vendor:'鸡饭',questions:[{topic:'topping',text_en:'Peanuts in toppings? Can they be left out?',text_vendor:'配料有花生吗？可以不放吗？',options:['bad']},{topic:'premade_sauce',text_en:'Does the sauce contain peanut?',text_vendor:'酱料有花生吗？'},{topic:'shared_utensil',text_en:'Are utensils shared with peanuts?',text_vendor:'花生用同一个勺子吗？'}]});};const r=await questions(req({allergen:'peanut',dish_en:'Chicken rice',vendor_lang:'zh-Hans'}));assert.equal(r.status,200);const x=await r.json();assert.equal(x.source,'model');assert.deepEqual(x.questions[0].options,['yes_removable','yes_not_removable','no','unknown']);});
test('golden path preserves original and correction',async()=>{const b=base();const r=await summary(req(b));assert.equal(r.status,200);const x=await r.json();assert.equal(x.source,'template');assert.deepEqual(x.items.map(i=>i.status),['confirmed','uncertain','confirmed']);assert.equal(x.items[1].vendor_original,b.answers[1].note_original);assert.equal(x.items[2].changed_from.option_id,'separate');assert.match(x.items[2].summary_en,/same utensil/);assert.deepEqual(x.not_asked_en,['Cooking oil','Anything else on the plate']);});
test('all skipped remain not answered',async()=>{const b=base();b.answers=[];const x=await (await summary(req(b))).json();assert.deepEqual(x.not_answered,['q1','q2','q3']);assert.equal(x.items[0].status,'not_answered');});
test('note-only is uncertain',()=>assert.equal(statusFor({option_id:null,note_original:'note'}),'uncertain'));
test('hedging negative tap downgraded even without model',async()=>{const b=base();b.answers[1].option_id='no';b.answers[1].note_original='应该没有吧，参巴是批发买的。';const x=await (await summary(req(b))).json();assert.equal(x.items[1].status,'uncertain');assert.doesNotMatch(x.items[1].summary_en,/contains no peanut/);});
test('invalid option ID rejected',async()=>{const b=base();b.answers[2].option_id='yes';assert.equal((await summary(req(b))).status,400);});
test('duplicate answer ID rejected',async()=>{const b=base();b.answers[2].question_id='q1';assert.equal((await summary(req(b))).status,400);});
test('model cannot raise unknown to confirmed',()=>{const a=base().answers[1];assert.throws(()=>verifyItem({...template(q[1],a,'zh-Hans'),status:'confirmed'},q[1],a,'zh-Hans'));});
test('forbidden language blocked',()=>{for(const s of ['SAFE','peanut-free','low risk','OK to eat'])assert.equal(banned(s),true);assert.equal(banned('没问题','zh-Hans'),true);assert.equal(banned('selamat','ms'),true);assert.equal(banned('பிரச்சனை இல்லை','ta'),true);});
test('model original echo cannot alter original note',()=>{const a=base().answers[1];const item=verifyItem({...template(q[1],a,'zh-Hans'),vendor_original:'different',translation_en:'I am not sure.'},q[1],a,'zh-Hans');assert.equal(item.vendor_original,a.note_original);});
test('validated model preserves deterministic tap meaning',async()=>{activate();const b=base(),items=modelItems(b);items[2].summary_en='The stall owner says separate utensils are used.';global.fetch=async()=>mockResponse({items});const x=await (await summary(req(b))).json();assert.equal(x.source,'model');assert.match(x.items[2].summary_en,/same utensil/);});
test('banned response retried then template',async()=>{activate();let calls=0;const b=base(),items=modelItems(b);items[0].summary_en='The stall owner says it is safe.';global.fetch=async()=>{calls++;return mockResponse({items});};const x=await (await summary(req(b))).json();assert.equal(calls,2);assert.equal(x.source,'template');assert.equal(banned(x.items[0].summary_en),false);});
test('provider HTTP failure uses backup',async()=>{activate();process.env.BACKUP_BASE_URL='https://backup.example/v1';process.env.BACKUP_MODEL='mock';process.env.BACKUP_API_KEY='mock';const b=base();global.fetch=async(url)=>String(url).includes('backup.example')?Response.json({choices:[{message:{content:JSON.stringify({items:modelItems(b)})}}]}):new Response('',{status:503});const x=await (await summary(req(b))).json();assert.equal(x.source,'backup');});
test('no model credentials transmitted to response',async()=>{const x=await (await summary(req(base()))).text();assert.doesNotMatch(x,/synthetic-test-key/);});

test('same Adaption endpoint uses Responses protocol for backup model',async()=>{
 activate();
 const baseUrl=process.env.ADAPTION_BASE_URL||'https://api.prod.adaptionlabs.ai/api/v1';
 process.env.BACKUP_BASE_URL=baseUrl;process.env.BACKUP_MODEL='gemma-4-26b-a4b-it';process.env.BACKUP_API_KEY='mock';
 const b=base(),calls=[];
 global.fetch=async(url,options)=>{
  calls.push(String(url));const payload=JSON.parse(options.body);
  assert.equal(String(url),baseUrl.replace(/\/$/,'')+'/responses');
  assert.equal(payload.store,false);assert.equal(payload.agentic_memory,false);assert.equal(payload.self_improvement,false);
  if(payload.model!==process.env.BACKUP_MODEL)return new Response('',{status:503});
  return mockResponse({items:modelItems(b)});
 };
 const r=await summary(req(b));const x=await r.json();
 assert.equal(r.status,200);assert.equal(x.source,'backup');assert.equal(calls.length,2);
 assert.equal(x.items[1].status,'uncertain');assert.equal(x.items[1].vendor_original,b.answers[1].note_original);
});

// The live Tamil output in the reported incident substituted bamboo for peanut.
const tamilQuestions=(wrong=false)=>({dish_vendor:'Chicken rice',questions:[
 {topic:'topping',text_en:'Is there peanut in the topping? Can it be left out?',text_vendor:'தோப்பிங்-இல் '+(wrong?'மூங்கில்':'வேர்க்கடலை')+' உள்ளதா? நீக்க முடியுமா?'},
 {topic:'premade_sauce',text_en:'Is there peanut in the premade sauce?',text_vendor:'சாஸில் '+(wrong?'மூங்கிலி':'வேர்க்கடலை')+' உள்ளதா?'},
 {topic:'shared_utensil',text_en:'Is a utensil shared with peanuts?',text_vendor:(wrong?'மூங்கில்':'வேர்க்கடலை')+' பயன்படுத்தும் கரண்டி ஒன்றா?'}
]});
const tamilRequest=()=>req({allergen:'peanut',dish_en:'Chicken rice',vendor_lang:'ta'});
test('allergen terminology check accepts the existing demo vocabulary',()=>{
 for(const lang of ['zh-Hans','ms','ta'])for(const dish of ['nasi lemak','popiah'])for(const q of cachedQuestions(dish,lang).questions)assert.equal(hasPeanutTerm(q.text_en,q.text_vendor,lang),true);
 assert.equal(hasPeanutTerm('Is there peanut?','மூங்கில் உள்ளதா?','ta'),false);
 assert.equal(hasPeanutTerm('Is there peanut?','மூங்கிலி உள்ளதா?','ta'),false);
 assert.equal(hasPeanutTerm('Is there an ingredient?','வேர்க்கடலை உள்ளதா?','ta'),false);
});
test('incorrect Tamil allergen in any question is rejected after retry',async()=>{
 activate();let calls=0;global.fetch=async()=>{calls++;const data=tamilQuestions();data.questions[2].text_vendor='மூங்கில் பயன்படுத்தும் உபகரணம் பகிரப்பட்டதா?';return mockResponse(data);};
 const r=await questions(tamilRequest());assert.equal(r.status,503);assert.equal(calls,2);assert.equal((await r.json()).questions,undefined);
});
test('Tamil generation retries and accepts a corrected allergen term',async()=>{
 activate();let calls=0;global.fetch=async()=>mockResponse(tamilQuestions(++calls===1));const r=await questions(tamilRequest());assert.equal(r.status,200);assert.equal(calls,2);const x=await r.json();assert.equal(x.source,'model');for(const q of x.questions)assert.match(q.text_vendor,/வேர்க்கடலை/u);
});
test('incorrect Tamil allergen triggers same-provider backup and corrected questions',async()=>{
 activate();process.env.BACKUP_BASE_URL=process.env.ADAPTION_BASE_URL||'https://api.prod.adaptionlabs.ai/api/v1';process.env.BACKUP_MODEL='gemma-test';process.env.BACKUP_API_KEY='mock';let calls=0;
 global.fetch=async(url,options)=>{calls++;assert.match(String(url),/\/responses$/);const body=JSON.parse(options.body);return mockResponse(tamilQuestions(body.model!=='gemma-test'));};
 const r=await questions(tamilRequest());assert.equal(r.status,200);assert.equal(calls,3);const x=await r.json();for(const q of x.questions)assert.match(q.text_vendor,/வேர்க்கடலை/u);
});
