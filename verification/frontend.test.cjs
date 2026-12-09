/* eslint-disable @typescript-eslint/no-require-imports -- Node verification compiles and loads CommonJS modules. */
const {test, after, afterEach} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const cp = require('node:child_process');
const build = fs.mkdtempSync(path.join(os.tmpdir(), 'allergy-frontend-'));
const compiler = path.resolve('node_modules/typescript/bin/tsc');
const args = ['--strict','--skipLibCheck','--target','ES2022','--module','commonjs','--lib','ES2022,DOM','--outDir',build,'lib/frontendApi.ts','lib/strings.ts','app/api/questions/route.ts','app/api/summary/route.ts'];
try {
 if (fs.existsSync(compiler)) cp.execFileSync(process.execPath,[compiler,...args],{stdio:'inherit'});
 else cp.execFileSync(process.platform === 'win32' ? 'tsc.cmd' : 'tsc',args,{stdio:'inherit',shell:process.platform === 'win32'});
} catch (error) { fs.rmSync(build,{recursive:true,force:true}); throw error; }
const {fetchQuestions,fetchSummary,prepareAnswers,summaryRequest} = require(path.join(build,'lib/frontendApi.js'));
const {POST: questions} = require(path.join(build,'app/api/questions/route.js'));
const {POST: summary} = require(path.join(build,'app/api/summary/route.js'));
const {cachedQuestions} = require(path.join(build,'lib/demoCache.js'));
const {choiceLabel} = require(path.join(build,'lib/strings.js'));
const realFetch = global.fetch;
const savedEnv = {...process.env};
function clearKeys(){delete process.env.ADAPTION_API_KEY;delete process.env.BACKUP_API_KEY;}
clearKeys();
afterEach(()=>{global.fetch=realFetch;clearKeys();});
after(()=>{for (const key of ['ADAPTION_API_KEY','BACKUP_API_KEY']) {if(savedEnv[key]===undefined)delete process.env[key];else process.env[key]=savedEnv[key];}fs.rmSync(build,{recursive:true,force:true});});
function routeFetch(onProvider) {
 const calls=[];
 global.fetch=async(url,opts)=>{
  if(String(url).startsWith('/api/')){const request=new Request('http://localhost'+url,opts);calls.push({url,body:JSON.parse(opts.body)});return url==='/api/questions'?questions(request):summary(request);}
  assert.ok(onProvider,'Unexpected provider call');return onProvider(url,opts);
 };return calls;
}
const golden = {q1:{optionId:'yes_removable',note:'',history:[]},q2:{optionId:'unknown',note:'参巴是外面买的，我不清楚。',history:[]},q3:{optionId:'separate',note:'',history:[]}};
const set = cachedQuestions('nasi lemak','zh-Hans');
test('all cached dish/language pairs use real questions route',async()=>{const calls=routeFetch();for(const dish of ['Nasi lemak','Popiah'])for(const lang of ['zh-Hans','ms','ta']){const x=await fetchQuestions(dish,lang);assert.equal(x.source,'cache');assert.equal(x.questions.length,3);assert.equal(x.questions[2].options[0],'shared');}assert.equal(calls.length,6);});
test('golden path and correction call real summary route, preserve exact notes',async()=>{const calls=routeFetch();const q=await fetchQuestions('Nasi lemak','zh-Hans');const initial=prepareAnswers(q.questions,golden,null);const s=await fetchSummary('demo','Nasi lemak','zh-Hans',q,initial);assert.equal(s.source,'template');assert.deepEqual(s.items.map(i=>i.status),['confirmed','uncertain','confirmed']);assert.equal(s.items[2].changed_from,undefined);const current={...initial,q3:{...initial.q3,optionId:'shared',note:'啊，不对，是同一个勺子。  '}};const corrected=prepareAnswers(q.questions,current,initial);const updated=await fetchSummary('demo','Nasi lemak','zh-Hans',q,corrected);assert.equal(updated.items[2].changed_from.option_id,'separate');assert.equal(updated.items[2].vendor_original,current.q3.note);assert.match(updated.items[2].summary_en,/same utensil/);assert.deepEqual(calls[2].body.answers[2].history,[{option_id:'separate',replaced_at_step:'screen3_correction'}]);assert.equal(initial.q3.optionId,'separate');});
test('initial taps are not correction history; note-only and skipped remain distinct',async()=>{routeFetch();const draft={q1:{note:'Not sure.',history:[]}};const prepared=prepareAnswers(set.questions,draft,null);const result=await fetchSummary('demo','Nasi lemak','zh-Hans',set,prepared);assert.deepEqual(result.items.map(x=>x.status),['uncertain','not_answered','not_answered']);assert.deepEqual(result.not_answered,['q2','q3']);assert.equal(result.items[0].vendor_original,'Not sure.');});
test('real backend model path carries translated notes into frontend response',async()=>{process.env.ADAPTION_API_KEY='synthetic-test-only';routeFetch((_url,opts)=>{const body=JSON.parse(opts.body);const input=JSON.parse(body.input);return Response.json({status:'completed',output_text:JSON.stringify({items:input.items.map(i=>({...i.reference_output,translation_en:i.answer.note_original===null?null:'I am not sure.'}))})});});const result=await fetchSummary('demo','Nasi lemak','zh-Hans',set,prepareAnswers(set.questions,golden,null));assert.equal(result.source,'model');assert.equal(result.items[1].translation_en,'I am not sure.');assert.equal(result.items[1].translation_review,'pending');});
test('offline cache is labelled fallback; uncached dish is rejected',async()=>{global.fetch=async()=>{throw new Error('offline');};assert.equal((await fetchQuestions('Popiah','ta')).source,'fallback');await assert.rejects(fetchQuestions('Chicken rice','ta'),/Could not load questions/);});
test('bad request is not silently replaced by a cached question set',async()=>{global.fetch=async()=>Response.json({error:'invalid'},{status:400});await assert.rejects(fetchQuestions('Nasi lemak','zh-Hans'),/Could not load questions/);});
test('summary HTTP failure rejects rather than inventing an answer',async()=>{global.fetch=async()=>Response.json({error:'unavailable'},{status:503});await assert.rejects(fetchSummary('demo','Nasi lemak','zh-Hans',set,prepareAnswers(set.questions,golden,null)),/Your answers are kept/);});
test('unexpected session or changed original note is rejected',async()=>{routeFetch();const prepared=prepareAnswers(set.questions,golden,null);const result=await fetchSummary('demo','Nasi lemak','zh-Hans',set,prepared);global.fetch=async()=>Response.json({...result,session_id:'other'});await assert.rejects(fetchSummary('demo','Nasi lemak','zh-Hans',set,prepared));global.fetch=async()=>Response.json({...result,items:result.items.map(i=>({...i,vendor_original:'changed'}))});await assert.rejects(fetchSummary('demo','Nasi lemak','zh-Hans',set,prepared));});
test('fixed option labels and request schema match the backend',()=>{assert.equal(choiceLabel('ta','topping','no').vendor,'வேர்க்கடலை இல்லை');assert.equal(choiceLabel('ms','shared_utensil','shared').vendor,'Sama');const payload=summaryRequest('demo','Nasi lemak','zh-Hans',set,{});assert.equal(payload.allergy.strictness,'trace');assert.equal(payload.answers[0].option_id,null);assert.equal(payload.answers[0].note_original,null);});
test('custom dish uses the real question route and a mocked model',async()=>{process.env.ADAPTION_API_KEY='synthetic-test-only';const calls=routeFetch((_url,opts)=>{const body=JSON.parse(opts.body);const input=JSON.parse(body.input);assert.equal(input.dish_en,'Chicken rice');assert.equal(input.vendor_lang,'ms');return Response.json({status:'completed',output_text:JSON.stringify({dish_vendor:'Nasi ayam',questions:[{topic:'topping',text_vendor:'Ada kacang tanah dalam taburan?',text_en:'Are there peanuts in the topping?'},{topic:'premade_sauce',text_vendor:'Ada kacang tanah dalam sos?',text_en:'Are there peanuts in the sauce?'},{topic:'shared_utensil',text_vendor:'Senduk kacang tanah sama?',text_en:'Is the utensil shared with peanuts?'}]})});});const result=await fetchQuestions('Chicken rice','ms');assert.equal(result.source,'model');assert.equal(result.dish_vendor,'Nasi ayam');assert.equal(calls.length,1);});

test('Malay no-peanut topping label matches deterministic read-back',async()=>{routeFetch();const q=await fetchQuestions('Nasi lemak','ms');const answers=prepareAnswers(q.questions,{q1:{optionId:'no',note:'',history:[]}},null);const result=await fetchSummary('demo','Nasi lemak','ms',q,answers);assert.equal(choiceLabel('ms','topping','no').vendor,'Tiada kacang tanah');assert.equal(result.items[0].readback_vendor,'Tiada kacang tanah');assert.equal(result.items[0].status,'confirmed');assert.equal(choiceLabel('ms','premade_sauce','no').vendor,'Tiada');});
