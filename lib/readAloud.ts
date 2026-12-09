'use client';
import { useSyncExternalStore } from 'react';

export type ReadLang = 'zh-CN' | 'en';

// Apple devices ship novelty and old formant voices that sound comic or robotic.
// Never pick them: hiding the button is better than reading in a strange voice.
const NOVELTY = /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|ralph|fred|kathy|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;
// Words that usually mark a higher-quality voice.
const QUALITY = /(natural|neural|premium|enhanced|online|siri)/i;
// Known good voices per platform, best first.
const PREFERRED: Record<ReadLang, RegExp[]> = {
 'zh-CN': [/google\s*普通话/i, /xiaoxiao|yunxi|xiaoyi/i, /ting-?ting/i, /lili|lilian/i, /huihui|kangkang|yaoyao/i],
 en: [/google uk english female/i, /google us english/i, /aria|jenny|sonia|libby|natasha/i, /samantha|karen|daniel|serena|moira|tessa|kate/i],
};

function normLang(v: SpeechSynthesisVoice) { return v.lang.replace('_', '-').toLowerCase(); }

function matchesLang(v: SpeechSynthesisVoice, lang: ReadLang) {
 const l = normLang(v);
 // Mandarin only: skip zh-HK (Cantonese) and zh-TW voices.
 return lang === 'en' ? /^en(-|$)/.test(l) : /^(zh-cn|zh-sg|zh-hans|cmn)(-|$)/.test(l);
}

function score(v: SpeechSynthesisVoice, lang: ReadLang) {
 if (NOVELTY.test(v.name)) return -1000;
 let s = 0;
 PREFERRED[lang].forEach((re, i) => { if (re.test(v.name)) s += 50 - i * 5; });
 if (QUALITY.test(v.name)) s += 20;
 if (/google/i.test(v.name)) s += 10;
 const l = normLang(v);
 if (lang === 'zh-CN' && l === 'zh-cn') s += 5;
 if (lang === 'en') s += l === 'en-sg' ? 6 : l === 'en-gb' ? 5 : l === 'en-us' ? 4 : 0;
 if (v.default) s += 1;
 return s;
}

function voice(lang: ReadLang) {
 if (typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined;
 const best = window.speechSynthesis.getVoices()
  .filter(v => matchesLang(v, lang))
  .sort((a, b) => score(b, lang) - score(a, lang))[0];
 return best && score(best, lang) > -1000 ? best : undefined;
}

function subscribe(callback: () => void) {
 if (typeof window === 'undefined' || !('speechSynthesis' in window)) return () => {};
 window.speechSynthesis.addEventListener('voiceschanged', callback);
 return () => window.speechSynthesis.removeEventListener('voiceschanged', callback);
}

export function useReadAloud(lang: ReadLang) {
 return useSyncExternalStore(subscribe, () => !!voice(lang), () => false);
}

export function stopReading() { if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel(); }

// Some browsers cut off long utterances, so read sentence by sentence.
function sentences(text: string) {
 const parts = text.match(/[^。！？!?；;.]+[。！？!?；;.]*/g) ?? [text];
 return parts.map(p => p.trim()).filter(Boolean);
}

export function readAloud(text: string, lang: ReadLang) {
 const selected = voice(lang); if (!selected) return;
 stopReading();
 for (const part of sentences(text)) {
  const utterance = new SpeechSynthesisUtterance(part);
  utterance.voice = selected;
  utterance.lang = selected.lang;
  // A little slower than normal, so a busy stall owner can follow.
  utterance.rate = lang === 'zh-CN' ? 0.85 : 0.95;
  utterance.pitch = 1;
  window.speechSynthesis.speak(utterance);
 }
}
