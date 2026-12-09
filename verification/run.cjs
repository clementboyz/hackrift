/* eslint-disable @typescript-eslint/no-require-imports -- This CommonJS verification script loads compiled CommonJS modules at runtime. */
// Run from the root of your Next.js repo. Uses its installed TypeScript compiler.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const root=process.cwd(),out=fs.mkdtempSync(path.join(os.tmpdir(),'allergybridge-'));
const files=['lib/status.ts','lib/guardrails.ts','lib/llm.ts','lib/prompts.ts','lib/demoCache.ts','app/api/questions/route.ts','app/api/summary/route.ts','scripts/eval.ts'];
try {
 const compiler=path.join(root,'node_modules','typescript','bin','tsc');
 const args=['--strict','--skipLibCheck','--target','ES2022','--module','commonjs','--lib','ES2022,DOM','--outDir',out,...files];
 if(fs.existsSync(compiler))cp.execFileSync(process.execPath,[compiler,...args],{stdio:'inherit'});
 else cp.execFileSync(process.platform==='win32'?'tsc.cmd':'tsc',args,{stdio:'inherit',shell:process.platform==='win32'});
 if(process.argv[2]==='eval') {
  const f=process.argv[3]||'tests/cases.json';
  const cases=JSON.parse(fs.readFileSync(f,'utf8'));
  if(!Array.isArray(cases)||!cases.length||cases.some(c=>!c.name||!c.request||!c.expected||!Object.keys(c.expected).length))throw Error('Evaluation fixture must follow documented schema');
  // eval makes real API calls if local server uses live credentials.
  require(path.join(out,'scripts/eval.js')).evaluate(cases,process.env.EVAL_BASE_URL||'http://localhost:3000').then(report=>{
   const dir=path.join(root,'reports');fs.mkdirSync(dir,{recursive:true});
   fs.writeFileSync(path.join(dir,'evaluation-results.json'),JSON.stringify(report,null,2)+'\n');
   const fields=['caseName','language','run','passed','source','latencyMs','wordingViolations','errors'];
   const metrics=['status','uncertainty','original','correction','wording','translationAvailability'];
   const csv=v=>{let s=String(v??'');if(/^[=+@-]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
   const rows=[fields.concat(metrics.flatMap(m=>[m+'_passed',m+'_total'])).map(csv).join(',')];
   for(const r of report.runs)rows.push(fields.map(k=>k==='errors'?r.errors.join('; '):r[k]).concat(metrics.flatMap(m=>[r.checks[m].passed,r.checks[m].total])).map(csv).join(','));
   fs.writeFileSync(path.join(dir,'evaluation-results.csv'),'\uFEFF'+rows.join('\r\n')+'\r\n');
   console.log('Reports: reports/evaluation-results.json and reports/evaluation-results.csv');
  }).catch(()=>{console.error('Evaluation or report generation failed. Check fixture schema and file permissions.');process.exitCode=1;}).finally(()=>fs.rmSync(out,{recursive:true,force:true}));
 }else{
  cp.execFileSync(process.execPath,['--test',process.argv[2]==='eval-test'?'verification/eval.test.cjs':'verification/backend.test.cjs'],{stdio:'inherit',env:{...process.env,BACKEND_BUILD:out,ADAPTION_API_KEY:'',BACKUP_API_KEY:''}});
  fs.rmSync(out,{recursive:true,force:true});
 }
}catch(e){fs.rmSync(out,{recursive:true,force:true});console.error('Verification failed:',e.message);process.exitCode=1;}
