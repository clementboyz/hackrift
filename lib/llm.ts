// Server only. No API keys or payloads are logged.
import {ModelValidationError,VALIDATION_CODES} from './guardrails';
declare const process:{env:Record<string,string|undefined>};
type ProviderResponse = {
 status?: string;
 incomplete_details?: { reason?: string } | null;
 output_text?: string | null;
 output?: Array<{ type?: string; role?: string; content?: Array<{ type?: string; text?: string }> }>;
 choices?: Array<{ message?: { content?: string | null } }>;
};
export type ModelInput={system:string;user:string;json:true};
export async function callModel<T>(input:ModelInput,validate:(x:unknown)=>T):Promise<{value:T;source:'model'|'backup'}>{
 const e=process.env;
 const primaryBase=e.ADAPTION_BASE_URL||'https://api.prod.adaptionlabs.ai/api/v1';
 // An alternative model on the same Responses API must use the same protocol.
 const backupUsesResponses=Boolean(e.BACKUP_BASE_URL && e.BACKUP_BASE_URL.replace(/\/+$/,'')===primaryBase.replace(/\/+$/,''));
 const providers=[{source:'model' as const,base:primaryBase,key:e.ADAPTION_API_KEY,model:e.ADAPTION_MODEL||'qwen3.5-397b',responses:true},{source:'backup' as const,base:e.BACKUP_BASE_URL,key:e.BACKUP_API_KEY,model:e.BACKUP_MODEL,responses:backupUsesResponses}];
 const timeout=Math.min(60000,Math.max(500,Number(e.LLM_TIMEOUT_MS)||5000));
 const maxTokens=Math.floor(Math.min(8192,Math.max(512,Number(e.LLM_MAX_OUTPUT_TOKENS)||2048)));
 const debug=e.LLM_DEBUG==='1';
 // Log only fixed diagnostic labels, elapsed time and numeric HTTP status.
 // Never log credentials, request bodies, model text or vendor notes.
 const log=(provider:string,event:string,start:number,http?:number)=>{
  if(debug)console.info(`[AllergyBridge AI] ${provider}: ${event}; ${Date.now()-start}ms${http===undefined?'':`; HTTP ${http}`}`);
 };
 for(const p of providers){if(!p.key||!p.model||!p.base){log(p.source,'not_configured',Date.now());continue;}
  for(let attempt=0;attempt<2;attempt++){
   let payload:unknown;const start=Date.now();let stage='request';
   try{const url=new URL(p.base.replace(/\/$/,'')+(p.responses?'/responses':'/chat/completions'));if(url.protocol!=='https:')throw Error('HTTPS required');
    const system=input.system+'\nReturn exactly one valid JSON object; no Markdown.';
    const body=p.responses?{model:p.model,instructions:system,input:input.user,temperature:0,max_output_tokens:maxTokens,store:false,agentic_memory:false,self_improvement:false,tools:[],tool_choice:'none'}:{model:p.model,messages:[{role:'system',content:system},{role:'user',content:input.user}],temperature:0,max_tokens:2048,response_format:{type:'json_object'}};
    const r=await fetch(url,{method:'POST',headers:{Authorization:`Bearer ${p.key}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(timeout),cache:'no-store'});if(!r.ok){log(p.source,'provider_http_error',start,r.status);break;}stage='response_json';const data:ProviderResponse=await r.json();
    if(p.responses&&data.status!=='completed'){log(p.source,data.incomplete_details?.reason==='max_output_tokens'?'output_token_limit':'response_not_completed',start,r.status);break;}
    const out=p.responses?(data.output_text||data.output?.flatMap(i=>i.type==='message'&&i.role==='assistant'?i.content?.filter(c=>c.type==='output_text').map(c=>c.text)||[]:[]).join('')):data.choices?.[0]?.message?.content;
    stage='output_json';if(typeof out!=='string'||out.length>24000)throw Error('Invalid response');payload=JSON.parse(out.trim());
   }catch(err){log(p.source,err instanceof Error&&(err.name==='TimeoutError'||err.name==='AbortError')?'timeout':stage+'_error',start);break;}
   try{const value=validate(payload);log(p.source,'validated',start);return {value,source:p.source};}catch(err){const code=err instanceof ModelValidationError&&VALIDATION_CODES.includes(err.code)?err.code:'unspecified';log(p.source,'validation_rejected:'+code,start);/* Retry validation once, then try backup. */}
  }
 }
 throw Error('No validated model response');
}
