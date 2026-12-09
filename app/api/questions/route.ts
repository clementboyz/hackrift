import {cachedQuestions} from '../../../lib/demoCache';
import {callModel} from '../../../lib/llm';
import {QUESTIONS_PROMPT} from '../../../lib/prompts';
import {obj,text,banned,hasPeanutTerm,ModelValidationError} from '../../../lib/guardrails';
import {TOPICS,OPTIONS,isLang} from '../../../lib/status';
export const runtime='nodejs';
export async function POST(req:Request){
 let dish:string,lang:import('../../../lib/status').Lang;
 try{const raw=await req.text();if(raw.length>4000)throw Error();const b=obj(JSON.parse(raw));dish=text(b.dish_en,100).trim();if(b.allergen!=='peanut'||!isLang(b.vendor_lang))throw Error();lang=b.vendor_lang;}catch{return Response.json({error:'Invalid question request'},{status:400});}
 const cache=cachedQuestions(dish,lang);if(cache)return Response.json(cache);
 try{const result=await callModel({system:QUESTIONS_PROMPT,user:JSON.stringify({allergen:'peanut',dish_en:dish,vendor_lang:lang}),json:true},raw=>{const r=obj(raw);const name=text(r.dish_vendor,100);if(banned(name,lang)||!Array.isArray(r.questions)||r.questions.length!==3)throw Error();const questions=TOPICS.map((topic,i)=>{const q=obj((r.questions as unknown[])[i]);const en=text(q.text_en,200),vendor=text(q.text_vendor,200);if(q.topic!==topic||banned(en)||banned(vendor,lang)||!/[?？]$/.test(en)||!/[?？]$/.test(vendor))throw Error();if(!hasPeanutTerm(en,vendor,lang))throw new ModelValidationError('question_allergen_term');return {id:`q${i+1}`,topic,text_vendor:vendor,text_en:en,options:[...OPTIONS[topic]]};});return {dish_vendor:name,questions};});return Response.json({...result.value,source:'model'});}
 catch{return Response.json({error:'Live question generation unavailable. Choose a cached demo dish or try again.'},{status:503});}
}
