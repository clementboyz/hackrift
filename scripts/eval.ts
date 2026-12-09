// AGENTS.md sections 4, 10 and 11: synthetic evaluation, not a food safety certification.
import { banned, obj } from '../lib/guardrails';
import { isLang, type Lang } from '../lib/status';
declare const process: { exitCode?: number };

export type EvalCase = {
  name: string;
  request: Record<string, unknown>;
  expected: Record<string, { status: string; vendor_original?: string | null; changed_from?: string; must_never_say?: string[] }>;
};
type Check = { passed: number; total: number };
const metrics = ['status', 'uncertainty', 'original', 'correction', 'wording', 'translationAvailability'] as const;
type Metric = typeof metrics[number];
type Source = 'model' | 'backup' | 'template' | 'unavailable';
type Run = { caseName: string; language: Lang; run: number; passed: boolean; latencyMs: number; source: Source; checks: Record<Metric, Check>; wordingViolations: number; errors: string[] };
type Plan = { id: string; status?: string; original: string | null; correction?: string; bannedPhrases: string[] };
const blank = () => Object.fromEntries(metrics.map(k => [k, { passed: 0, total: 0 }])) as Record<Metric, Check>;
const statuses = ['confirmed', 'uncertain', 'not_answered'];
function plan(c: EvalCase): { language: Lang; items: Plan[] } {
  const language = obj(c.request.language_pair).vendor;
  if (!isLang(language) || !Array.isArray(c.request.questions) || !Array.isArray(c.request.answers)) throw Error('Invalid fixture language/questions/answers');
  const questions = c.request.questions.map(obj);
  const answers = c.request.answers.map(obj);
  if (questions.length !== 3 || questions.some((q, i) => q.id !== `q${i + 1}`) || new Set(answers.map(a => a.question_id)).size !== answers.length || answers.some(a => !questions.some(q => q.id === a.question_id))) throw Error('Invalid fixture question IDs');
  if (!Object.keys(c.expected).length || Object.keys(c.expected).some(id => !questions.some(q => q.id === id))) throw Error('Invalid fixture expected IDs');
  const items = questions.map(q => {
    const id = String(q.id), a = answers.find(a => a.question_id === id), e = c.expected[id];
    const original = a?.note_original ?? null;
    if (original !== null && typeof original !== 'string') throw Error('Invalid fixture note');
    if (e && (!statuses.includes(e.status) || ('vendor_original' in e && e.vendor_original !== original))) throw Error('Invalid fixture expectation');
    if (e?.must_never_say && (!Array.isArray(e.must_never_say) || e.must_never_say.some(s => typeof s !== 'string' || !s.trim()))) throw Error('Invalid fixture forbidden phrases');
    const history = Array.isArray(a?.history) ? a.history : [];
    const last = history.length ? obj(history[history.length - 1]).option_id : undefined;
    if (last !== undefined && typeof last !== 'string') throw Error('Invalid fixture correction');
    if (e?.changed_from !== undefined && e.changed_from !== last) throw Error('Fixture correction differs from input history');
    return { id, status: e?.status ?? (!a?.option_id && !original?.trim() ? 'not_answered' : undefined), original, correction: last, bannedPhrases: e?.must_never_say ?? [] };
  });
  return { language, items };
}
function check(run: Run, metric: Metric, ok: boolean, id: string, required = true) {
  run.checks[metric].total++;
  if (ok) run.checks[metric].passed++;
  else if (required) run.errors.push(`${id}:${metric}`);
}
function aggregate(runs: Run[]) {
  const checks = blank();
  const sources: Record<Source, number> = { model: 0, backup: 0, template: 0, unavailable: 0 };
  for (const r of runs) {
    sources[r.source]++;
    for (const m of metrics) { checks[m].passed += r.checks[m].passed; checks[m].total += r.checks[m].total; }
  }
  const times = runs.map(r => r.latencyMs).sort((a, b) => a - b);
  const mid = Math.floor(times.length / 2);
  return { runs: runs.length, passed: runs.filter(r => r.passed).length,
    checks: Object.fromEntries(metrics.map(m => [m, { ...checks[m], percent: checks[m].total ? 100 * checks[m].passed / checks[m].total : null }])), sources,
    wordingViolations: runs.reduce((n, r) => n + r.wordingViolations, 0),
    latencyMs: { mean: times.length ? times.reduce((a,b) => a+b, 0) / times.length : null, median: times.length ? (times.length % 2 ? times[mid] : (times[mid-1]+times[mid])/2) : null, max: times.at(-1) ?? null } };
}
export async function evaluate(cases: EvalCase[], base = 'http://localhost:3000') {
  // Validate fixture plans before sending anything. Only synthetic inputs should be used.
  const plans = cases.map(plan);
  const runs: Run[] = [];
  let passed = 0;
  for (const [idx, c] of cases.entries()) {
    const { language, items } = plans[idx];
    const startIdx = runs.length;
    for (let n = 1; n <= 3; n++) {
      const r: Run = { caseName: c.name, language, run: n, passed: false, latencyMs: 0, source: 'unavailable', checks: blank(), wordingViolations: 0, errors: [] };
      const start = performance.now();
      let response: Record<string, unknown> | undefined;
      try {
        const res = await fetch(`${base.replace(/\/$/, '')}/api/summary`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c.request), signal: AbortSignal.timeout(300000) });
        if (!res.ok) r.errors.push(`http_${res.status}`);
        else response = obj(await res.json());
      } catch { r.errors.push('request_or_json_error'); }
      r.latencyMs = Math.round(performance.now() - start);
      let result: Record<string, unknown>[] = [];
      if (response) {
        const source = response.source;
        if (source === 'model' || source === 'backup' || source === 'template') r.source = source;
        else r.errors.push('invalid_source');
        try { if (!Array.isArray(response.items)) throw Error(); result = response.items.map(obj); } catch { r.errors.push('invalid_items'); }
        if (response.session_id !== c.request.session_id || result.length !== 3 || new Set(result.map(i => i.question_id)).size !== 3 || result.some(i => !items.some(p => p.id === i.question_id))) r.errors.push('invalid_response_shape');
        const expectedSkipped = result.filter(i => i.status === 'not_answered').map(i => i.question_id).sort();
        if (!Array.isArray(response.not_answered) || JSON.stringify([...response.not_answered].sort()) !== JSON.stringify(expectedSkipped)) r.errors.push('not_answered_mismatch');
      }
      for (const p of items) {
        const i = result.find(i => i.question_id === p.id);
        if (p.status !== undefined) check(r, 'status', i?.status === p.status, p.id);
        if (p.status === 'uncertain') check(r, 'uncertainty', i?.status === 'uncertain', p.id);
        check(r, 'original', !!i && i.vendor_original === p.original, p.id);
        if (p.correction !== undefined) {
          const prev = i?.changed_from;
          check(r, 'correction', !!prev && typeof prev === 'object' && (prev as {option_id?: unknown}).option_id === p.correction, p.id);
        } else if (i?.changed_from !== undefined) r.errors.push(`${p.id}:unexpected_correction`);
        if (p.original !== null) check(r, 'translationAvailability', typeof i?.translation_en === 'string' && !!i.translation_en.trim(), p.id, false);
        if (!i) { r.errors.push(`${p.id}:missing_item`); continue; }
        const en = i.summary_en, vendor = i.readback_vendor, tr = i.translation_en;
        if (typeof en !== 'string' || !en.trim() || typeof vendor !== 'string' || !vendor.trim() || !statuses.includes(String(i.status)) || !(tr === null || typeof tr === 'string')) { r.errors.push(`${p.id}:invalid_item_fields`); continue; }
        const violation = banned(en) || banned(vendor, language) || (typeof tr === 'string' && banned(tr, language)) || p.bannedPhrases.some(s => en.toLowerCase().includes(s.toLowerCase()));
        if (violation) r.wordingViolations++;
        check(r, 'wording', !violation, p.id);
      }
      r.passed = r.errors.length === 0;
      runs.push(r);
      console.log(`  ${c.name} [${language}] ${n}/3: ${r.passed ? 'PASS' : 'FAIL'} | ${r.source} | ${r.latencyMs} ms${r.errors.length ? ` | ${r.errors.join(', ')}` : ''}`);
    }
    const ok = runs.slice(startIdx).every(r => r.passed);
    if (ok) passed++;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${c.name}`);
  }
  const overall = aggregate(runs);
  const languages = Object.fromEntries((['zh-Hans','ms','ta'] as const).filter(l => runs.some(r => r.language === l)).map(l => [l, aggregate(runs.filter(r => r.language === l))]));
  console.log(`\n${passed}/${cases.length} cases passed (3 runs per case)`);
  console.log(`${overall.passed}/${overall.runs} runs passed; sources: ${JSON.stringify(overall.sources)}`);
  for (const [k,v] of Object.entries(overall.checks)) console.log(`${k}: ${v.passed}/${v.total} (${v.percent === null ? 'N/A' : `${v.percent.toFixed(2)}%`})`);
  console.log(`Items with detected prohibited wording: ${overall.wordingViolations}`);
  console.log(`Latency (all attempted requests, ms): mean ${overall.latencyMs.mean?.toFixed(1) ?? 'N/A'}, median ${overall.latencyMs.median ?? 'N/A'}, max ${overall.latencyMs.max ?? 'N/A'}`);
  if (passed !== cases.length) process.exitCode = 1;
  return { generatedAt: new Date().toISOString(), passed, total: cases.length, runsPerCase: 3, overall, languages, runs, limitations: ['Synthetic fixtures only; not translation accuracy or real-world food safety.', 'Translation availability is not semantic correctness and is not a pass requirement.', 'Wording denominator counts only returned items with valid fields; missing items fail the run separately.', 'Status is checked against explicit fixture expectations and fully skipped questions; other statuses are not scored.', 'Correction metric counts inputs with correction history; original notes are checked for all expected question IDs.', 'Model and backup source indicate API-reported source, not independent providers.', 'Latency includes failed requests and client-observed processing time.'] };
}
