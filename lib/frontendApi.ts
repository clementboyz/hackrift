// Browser-side transport only; never imports the provider adapter or credentials.
import { cachedQuestions } from './demoCache';
import { TOPICS, OPTIONS } from './status';
import type { Lang, Option, Question, SummaryItem } from './status';

export type UiAnswer = { optionId?: Option; note: string; history: Option[] };
export type UiAnswers = Record<string, UiAnswer>;
export type QuestionSet = { dish_vendor: string; questions: Question[]; source: 'cache' | 'model' | 'fallback' | 'backup' };
export type Summary = { session_id: string; items: SummaryItem[]; not_answered: string[]; not_asked_en: string[]; source: 'model' | 'backup' | 'template' };
const empty = (): UiAnswer => ({note: '', history: []});

async function post(path: string, body: unknown): Promise<unknown> {
  const response = await fetch(`/api/${path}`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body), cache: 'no-store'});
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}
function record(v: unknown): v is Record<string, unknown> { return !!v && typeof v === 'object' && !Array.isArray(v); }
function strings(v: unknown): v is string[] { return Array.isArray(v) && v.every(x => typeof x === 'string'); }
function validQuestions(v: unknown): v is QuestionSet {
  if (!record(v) || typeof v.dish_vendor !== 'string' || !v.dish_vendor.trim() || !['cache','model','fallback','backup'].includes(String(v.source)) || !Array.isArray(v.questions) || v.questions.length !== 3) return false;
  return v.questions.every((q, i) => {
    const topic = TOPICS[i];
    return record(q) && q.id === `q${i+1}` && q.topic === topic && typeof q.text_vendor === 'string' && !!q.text_vendor.trim() && typeof q.text_en === 'string' && !!q.text_en.trim() && strings(q.options) && q.options.join('|') === OPTIONS[topic].join('|');
  });
}
export async function fetchQuestions(dish: string, language: Lang): Promise<QuestionSet> {
  try {
    const result = await post('questions', {allergen: 'peanut', dish_en: dish, vendor_lang: language});
    if (!validQuestions(result)) throw new Error('Invalid questions response');
    return result;
  } catch (error) {
    // Cached, fixed demo questions remain available even if the server is unreachable.
    // Never invent questions for an uncached dish or mask a bad request.
    const cached = cachedQuestions(dish, language);
    if (cached && !(error instanceof Error && /^HTTP 4/.test(error.message))) return {...cached, source: 'fallback'};
    throw new Error('Could not load questions. Retry or choose Nasi lemak or Popiah.');
  }
}
export function prepareAnswers(questions: Question[], current: UiAnswers, previous: UiAnswers | null): UiAnswers {
  return Object.fromEntries(questions.map(q => {
    const answer = current[q.id] ?? empty();
    const old = previous?.[q.id];
    // Only answers previously submitted for read-back count as corrections.
    const history = old?.optionId && answer.optionId && old.optionId !== answer.optionId ? [...old.history, old.optionId].slice(-20) : old?.history ?? answer.history;
    return [q.id, {...answer, history}];
  }));
}
export function summaryRequest(id: string, dish: string, language: Lang, set: QuestionSet, answers: UiAnswers) {
  return {session_id: id, language_pair: {diner: 'en', vendor: language}, allergy: {allergen: 'peanut', strictness: 'trace'}, dish: {name_en: dish, name_vendor: set.dish_vendor}, questions: set.questions, answers: set.questions.map(q => {
    const a = answers[q.id] ?? empty();
    return {question_id: q.id, option_id: a.optionId ?? null, note_original: a.note === '' ? null : a.note, history: a.history.map(option_id => ({option_id, replaced_at_step: 'screen3_correction' as const}))};
  })};
}
function validSummary(v: unknown, request: ReturnType<typeof summaryRequest>): v is Summary {
  if (!record(v) || v.session_id !== request.session_id || !['model','backup','template'].includes(String(v.source)) || !Array.isArray(v.items) || v.items.length !== 3 || !strings(v.not_answered) || !strings(v.not_asked_en)) return false;
  return v.items.every((item, i) => record(item) && item.question_id === request.questions[i].id && item.topic === request.questions[i].topic && ['confirmed','uncertain','not_answered'].includes(String(item.status)) && typeof item.summary_en === 'string' && typeof item.readback_vendor === 'string' && item.vendor_original === request.answers[i].note_original && (item.translation_en === null || typeof item.translation_en === 'string') && item.translation_review === 'pending' && (item.status_reason === undefined || typeof item.status_reason === 'string') && (item.changed_from === undefined || (record(item.changed_from) && typeof item.changed_from.meaning_en === 'string' && item.changed_from.option_id === request.answers[i].history.at(-1)?.option_id)));
}
export async function fetchSummary(id: string, dish: string, language: Lang, set: QuestionSet, answers: UiAnswers): Promise<Summary> {
  const request = summaryRequest(id, dish, language, set, answers);
  try {
    const result = await post('summary', request);
    if (!validSummary(result, request)) throw new Error('Invalid summary response');
    return result;
  } catch {
    // Do not show a stale summary or compute new certainty in the browser.
    throw new Error('Could not prepare the read-back. Your answers are kept. Please retry.');
  }
}
