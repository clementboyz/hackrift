import type { Lang, Option, Topic } from './status';
// Fixed vocabulary from AGENTS.md §7. Malay/Tamil are drafts; Mandarin also needs review.
export const LANGUAGES: readonly {id: Lang; label: string}[] = [{id:'zh-Hans',label:'中文'},{id:'ms',label:'Bahasa Melayu'},{id:'ta',label:'தமிழ்'}];
export const COPY = {
 'zh-Hans': {header:'您好！这位顾客对花生严重过敏，一点点也不可以。请帮忙回答三个问题，谢谢！',addNote:'补充一句',done:'好了',heading:'我们这样理解，对吗？',correct:'对',change:'改',changed:'已更改',listen:'听'},
 ms: {header:'Hai! Pelanggan ini ada alahan kacang tanah yang teruk. Sedikit pun tak boleh. Tolong jawab tiga soalan. Terima kasih!',addNote:'Tambah nota',done:'Siap',heading:'Betul tak kami faham?',correct:'Betul',change:'Ubah',changed:'Sudah diubah',listen:'Dengar'},
 ta: {header:'வணக்கம்! இந்த வாடிக்கையாளருக்கு கடுமையான வேர்க்கடலை ஒவ்வாமை உள்ளது. சிறிதளவும் கூடாது. தயவுசெய்து மூன்று கேள்விகளுக்குப் பதில் சொல்லுங்கள். நன்றி!',addNote:'குறிப்பு சேர்',done:'முடிந்தது',heading:'நாங்கள் புரிந்தது சரியா?',correct:'சரி',change:'மாற்று',changed:'மாற்றப்பட்டது',listen:'கேள்'},
} as const;
const labels: Record<Lang, Record<Option, string>> = {
 'zh-Hans': {yes_removable:'有，可以不放',yes_not_removable:'有，不能不放',yes:'有',no:'没有',unknown:'不知道',shared:'同一个',separate:'分开的'},
 ms: {yes_removable:'Ada, boleh tak letak',yes_not_removable:'Ada, tak boleh buang',yes:'Ada',no:'Tiada',unknown:'Tak tahu',shared:'Sama',separate:'Berasingan'},
 ta: {yes_removable:'இருக்கு, போடாமல் தரலாம்',yes_not_removable:'இருக்கு, எடுக்க முடியாது',yes:'இருக்கு',no:'இல்லை',unknown:'தெரியாது',shared:'ஒன்றே',separate:'தனித்தனி'},
};
const english: Record<Option,string> = {yes_removable:'Yes, can leave it out',yes_not_removable:"Yes, can't leave it out",yes:'Yes',no:'No',unknown:"Don't know",shared:'Same one',separate:'Separate'};
export const TOPIC_TITLE: Record<Topic,string> = {topping:'Topping',premade_sauce:'Premade sauce',shared_utensil:'Shared utensil'};
export function choiceLabel(lang: Lang, topic: Topic, option: Option) {
 if (topic === 'topping' && option === 'no') return {vendor: {'zh-Hans':'没有花生',ms:'Tiada kacang tanah',ta:'வேர்க்கடலை இல்லை'}[lang], english:'No peanut'};
 return {vendor: labels[lang][option], english: english[option]};
}
