'use client';
import { useSyncExternalStore } from 'react';
function voice(lang: 'zh-CN' | 'en') {
 if (typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined;
 return window.speechSynthesis.getVoices().find(v => lang === 'en' ? /^en(?:-|$)/i.test(v.lang) : /^zh-(CN|SG|Hans)(?:-|$)/i.test(v.lang));
}
function subscribe(callback: () => void) {
 if (typeof window === 'undefined' || !('speechSynthesis' in window)) return () => {};
 window.speechSynthesis.addEventListener('voiceschanged', callback);
 return () => window.speechSynthesis.removeEventListener('voiceschanged', callback);
}
export function useReadAloud(lang: 'zh-CN' | 'en') {
 return useSyncExternalStore(subscribe, () => !!voice(lang), () => false);
}
export function stopReading() { if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel(); }
export function readAloud(text: string, lang: 'zh-CN' | 'en') {
 const selected = voice(lang); if (!selected) return;
 stopReading(); const utterance = new SpeechSynthesisUtterance(text); utterance.voice = selected; utterance.lang = selected.lang; window.speechSynthesis.speak(utterance);
}
