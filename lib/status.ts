export const TOPICS = ['topping','premade_sauce','shared_utensil'] as const;
export type Topic = typeof TOPICS[number];
export type Lang = 'zh-Hans'|'ms'|'ta';
export type Status = 'confirmed'|'uncertain'|'not_answered';
export const OPTIONS = {topping:['yes_removable','yes_not_removable','no','unknown'],premade_sauce:['yes','no','unknown'],shared_utensil:['shared','separate','unknown']} as const;
export type Option = typeof OPTIONS[Topic][number];
export type Question = {id:string;topic:Topic;text_vendor:string;text_en:string;options?:readonly string[]};
export type Answer = {question_id:string;option_id:Option|null;note_original:string|null;history?:{option_id:Option;replaced_at_step:'screen3_correction'}[]};
export type SummaryItem = {question_id:string;topic:Topic;status:Status;summary_en:string;readback_vendor:string;vendor_original:string|null;translation_en:string|null;translation_review:'pending';status_reason?:string;changed_from?:{option_id:Option;meaning_en:string}};
export const isLang=(v:unknown):v is Lang=>v==='zh-Hans'||v==='ms'||v==='ta';
export const isOption=(t:Topic,v:unknown):v is Option=>typeof v==='string'&&(OPTIONS[t] as readonly string[]).includes(v);
export function statusFor(a:Answer):Status {
 if(!a.option_id)return a.note_original?.trim()?'uncertain':'not_answered';
 return a.option_id==='unknown'?'uncertain':'confirmed';
}
export const LABELS:Record<Lang,Record<Option,string>>={
 'zh-Hans':{yes_removable:'有，可以不放',yes_not_removable:'有，不能不放',yes:'有',no:'没有',unknown:'不知道',shared:'同一个',separate:'分开的'},
 ms:{yes_removable:'Ada, boleh tak letak',yes_not_removable:'Ada, tak boleh buang',yes:'Ada',no:'Tiada',unknown:'Tak tahu',shared:'Sama',separate:'Berasingan'},
 ta:{yes_removable:'இருக்கு, போடாமல் தரலாம்',yes_not_removable:'இருக்கு, எடுக்க முடியாது',yes:'இருக்கு',no:'இல்லை',unknown:'தெரியாது',shared:'ஒன்றே',separate:'தனித்தனி'}
};
export const MEANING:Record<Option,string>={yes_removable:'yes, can leave it out',yes_not_removable:"yes, cannot leave it out",yes:'yes',no:'no',unknown:"don't know",shared:'same one',separate:'separate'};
export function template(q:Question,a:Answer,lang:Lang,lower=false):SummaryItem {
 const initial=statusFor(a), status=lower&&initial==='confirmed'?'uncertain':initial;
 const o=a.option_id; const noun=q.topic==='topping'?'toppings':q.topic==='premade_sauce'?'sauce or seasoning':'cooking utensil';
 const statements:Record<Option,string>={yes_removable:'The stall owner says the toppings contain peanut and can be left out.',yes_not_removable:'The stall owner says the toppings contain peanut and cannot be left out.',yes:`The stall owner says the ${noun} contains peanut.`,no:`The stall owner says the ${noun} ${q.topic==='topping'?'contain':'contains'} no peanut.`,unknown:`The stall owner doesn't know ${q.topic==='shared_utensil'?'whether utensils are shared':`whether the ${noun} ${q.topic==='topping'?'contain':'contains'} peanut`}.`,shared:'The stall owner says the same utensil is used.',separate:'The stall owner says separate utensils are used.'};
 const unanswered={'zh-Hans':'未回答',ms:'Belum dijawab',ta:'பதிலளிக்கவில்லை'};
 const unclear={'zh-Hans':'回答需要确认',ms:'Jawapan perlu disahkan',ta:'பதிலை உறுதிப்படுத்த வேண்டும்'};
 const downgraded=lower&&initial==='confirmed';
 const uncertain=downgraded||(!o&&!!a.note_original?.trim());
 const prev=a.history?.at(-1);
 return {question_id:q.id,topic:q.topic,status,summary_en:uncertain?"The stall owner says information that needs clarification.":o?statements[o]:"The stall owner didn't answer this question.",readback_vendor:uncertain?unclear[lang]:o?(q.topic==='topping'&&o==='no'?({'zh-Hans':'没有花生',ms:'Tiada kacang tanah',ta:'வேர்க்கடலை இல்லை'}[lang]):LABELS[lang][o]):unanswered[lang],vendor_original:a.note_original,translation_en:null,translation_review:'pending',...(downgraded?{status_reason:'Vendor note requires clarification.'}:{}),...(prev?{changed_from:{option_id:prev.option_id,meaning_en:MEANING[prev.option_id]}}:{})};
}
