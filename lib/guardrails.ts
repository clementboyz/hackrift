import {Answer, Lang, Question, Status, SummaryItem, statusFor, template} from './status';
export const BANNED_EN=/\b(?:safe|safer|safest|peanut[\s‐‑–-]*free|allergen[\s‐‑–-]*free|no risk|low[\s-]*risk|fine to eat|ok(?:ay)? to eat)\b/iu;
const BANNED_VENDOR:Record<Lang,RegExp>={'zh-Hans':/安全|没问题|沒有問題|没有问题|沒問題/u,ms:/\b(?:selamat|tak ada masalah|tiada masalah)\b/iu,ta:/பாதுகாப்பானது|பிரச்சனை இல்லை/u};
export const banned=(s:string,lang?:Lang)=>BANNED_EN.test(s)||(lang?BANNED_VENDOR[lang].test(s):false);
export function obj(x:unknown):Record<string,unknown>{if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Expected object');return x as Record<string,unknown>;}
export function text(x:unknown,max=500):string{if(typeof x!=='string'||!x.trim()||x.length>max)throw Error('Invalid text');return x;}
// Match the allergen terms already used in AGENTS.md and the demo cache.
// This is a necessary vocabulary check, not proof of translation accuracy.
const PEANUT_TERM:Record<Lang,RegExp>={'zh-Hans':/花生/u,ms:/\bkacang\s+tanah\b/iu,ta:/வேர்க்கடலை/u};
export function hasPeanutTerm(en:string,vendor:string,lang:Lang):boolean{return /\bpeanuts?\b/iu.test(en)&&PEANUT_TERM[lang].test(vendor.normalize('NFC'));}
export const rank:Record<Status,number>={not_answered:0,uncertain:1,confirmed:2};
// Conservative fallback for common hedges, including when no provider is available.
export const hedges=(note:string|null)=>!!note&&/应该|應該|可能|不清楚|不知道|不确定|不確定|好像|吧|\b(?:maybe|probably|not sure|don.t know|mungkin|rasanya|tak pasti|tidak pasti)\b|இருக்கலாம்|தெரியாது/iu.test(note);
// Only fixed codes can be written to diagnostics, never model text or notes.
export const VALIDATION_CODES = ['question_allergen_term','summary_object','summary_item_count','item_object','question_id','invalid_status','status_escalation','invalid_downgrade','summary_text','readback_text','banned_wording','unattributed_summary','translation_missing','banned_translation'] as const;
export class ModelValidationError extends Error {
 constructor(public readonly code:typeof VALIDATION_CODES[number]){super('Model validation rejected');this.name='ModelValidationError';}
}
export function verifyItem(raw:unknown,q:Question,a:Answer,lang:Lang):SummaryItem{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new ModelValidationError('item_object');
 const r=obj(raw); const initial=statusFor(a); const s=r.status as Status;
 if(r.question_id!==q.id)throw new ModelValidationError('question_id');
 if(typeof s!=='string'||!Object.hasOwn(rank,s))throw new ModelValidationError('invalid_status');
 if(rank[s]>rank[initial])throw new ModelValidationError('status_escalation');
 if(s!==initial&&!(initial==='confirmed'&&s==='uncertain'&&a.note_original?.trim()))throw new ModelValidationError('invalid_downgrade');
 let summary:string,readback:string;
 try{summary=text(r.summary_en,1000);}catch{throw new ModelValidationError('summary_text');}
 try{readback=text(r.readback_vendor,500);}catch{throw new ModelValidationError('readback_text');}
 if(banned(summary)||banned(readback,lang))throw new ModelValidationError('banned_wording');
 if(!/^The stall owner (?:says|doesn't know|didn't answer)\b/u.test(summary))throw new ModelValidationError('unattributed_summary');
 const lowered=initial==='confirmed'&&(s==='uncertain'||hedges(a.note_original));
 // Canonical wording for tapped facts is code-owned. Machine translation stays separate.
 const item=template(q,a,lang,lowered);
 if(a.note_original!==null){let translation:string;try{translation=text(r.translation_en,1200);}catch{throw new ModelValidationError('translation_missing');}if(banned(translation,lang))throw new ModelValidationError('banned_translation');item.translation_en=translation;}
 // Copy original from the request; never trust the model's echo.
 return item;
}
