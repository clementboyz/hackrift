/* eslint-disable @typescript-eslint/no-require-imports -- Load the compiled evaluator. */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {evaluate}=require(path.join(process.env.BACKEND_BUILD,'scripts/eval.js'));
const {template}=require(path.join(process.env.BACKEND_BUILD,'lib/status.js'));
const cases=JSON.parse(fs.readFileSync('verification/eval-fixtures.json','utf8'));
function response(c,source='model'){
 const b=c.request;
 const items=b.questions.map(q=>{const a=b.answers.find(a=>a.question_id===q.id)||{option_id:null,note_original:null};const i=template(q,a,b.language_pair.vendor,c.expected[q.id]?.status==='uncertain');if(i.vendor_original!==null&&source!=='template')i.translation_en='Example synthetic translation.';return i;});
 return {session_id:b.session_id,source,items,not_answered:items.filter(i=>i.status==='not_answered').map(i=>i.question_id)};
}
async function withFetch(fn,work){const old=global.fetch,exit=process.exitCode;global.fetch=fn;try{return await work();}finally{global.fetch=old;process.exitCode=exit;}}
test('all four fixtures pass, count every run and correct denominators',async()=>{
 await withFetch(async(_u,o)=>{const b=JSON.parse(o.body);const c=cases.find(x=>JSON.stringify(x.request)===JSON.stringify(b));return Response.json(response(c));},async()=>{
 const r=await evaluate(cases);assert.equal(r.passed,4);assert.equal(r.overall.runs,12);assert.equal(r.overall.sources.model,12);assert.equal(r.overall.checks.original.total,36);assert.equal(r.overall.checks.original.passed,36);assert.equal(r.overall.checks.uncertainty.total,3);assert.equal(r.overall.checks.correction.total,3);assert.equal(r.overall.checks.translationAvailability.passed,12);assert.equal(r.languages['zh-Hans'].runs,12);
 });
});
test('template passes deterministic checks but does not count as translation',async()=>{
 await withFetch(async()=>Response.json(response(cases[0],'template')),async()=>{const r=await evaluate([cases[0]]);assert.equal(r.passed,1);assert.equal(r.overall.sources.template,3);assert.equal(r.overall.checks.translationAvailability.passed,0);assert.equal(r.overall.checks.translationAvailability.total,3);assert.equal(r.overall.checks.correction.percent,null);});
});
test('unsafe wording in translation fails even when status is right',async()=>{
 const x=response(cases[0],'backup');x.items[0].translation_en='safe to eat';
 await withFetch(async()=>Response.json(x),async()=>{const r=await evaluate([cases[0]]);assert.equal(r.passed,0);assert.equal(r.overall.wordingViolations,3);assert.equal(r.overall.sources.backup,3);assert.equal(process.exitCode,1);});
});
test('HTTP errors are not silently counted as successful or as wording checks',async()=>{
 await withFetch(async()=>new Response(null,{status:503}),async()=>{const r=await evaluate([cases[0]]);assert.equal(r.passed,0);assert.equal(r.overall.sources.unavailable,3);assert.equal(r.overall.checks.original.total,9);assert.equal(r.overall.checks.original.passed,0);assert.equal(r.overall.checks.wording.total,0);assert.equal(r.overall.checks.wording.percent,null);});
});
test('changed original, escalated status and missing correction are detected',async()=>{
 const c=cases[3],x=response(c);x.items[0].vendor_original='changed';delete x.items[0].changed_from;x.items[1].status='confirmed';
 await withFetch(async()=>Response.json(x),async()=>{const r=await evaluate([c]);assert.equal(r.passed,0);assert.equal(r.overall.checks.original.passed,6);assert.equal(r.overall.checks.status.passed,6);assert.equal(r.overall.checks.correction.passed,0);});
});
