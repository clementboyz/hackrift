# AGENTS.md — AllergyBridge AI (HackRift 2026)

This file is the single source of truth for every AI coding agent on this repo (Codex, Claude Code, Kiro, Cursor, anything else). Read all of it before you write code. If something you are asked to do conflicts with this file, stop and tell the human. Do not silently pick one.

Humans: edit this file when a decision changes, and commit it before asking an agent to work from the new decision.

---

## 1. What we are building

AllergyBridge AI is a mobile web app for Singapore hawker centres. It helps a diner with a peanut allergy ask a hawker three questions about one dish, in the hawker's language. The hawker answers by tapping, then checks a read-back of what we understood. The diner sees three things:

- what the hawker confirmed,
- what is unknown,
- what wasn't answered or wasn't asked.

**The app never says a dish is safe.** That rule is the most important rule in this file (see section 4).

### Why it exists

At NEA hawker centres, stallholders and assistants are Singapore Citizens or PRs (with a small exception for some Long-Term Visit Pass holders). Many older hawkers mainly speak Mandarin, Malay, Tamil or a Chinese dialect. Tourists, expats and English-only diners often can't ask detailed allergy questions, and a generic printed allergy card can't ask about a specific dish or tell the diner what the answer means.

### The demo scenario (fictional, keep it working at all times)

- **Diner:** peanut allergy, "even a trace makes me ill", speaks English.
- **Dish:** nasi lemak (椰浆饭) at a fictional stall.
- **What the hawker knows:**

| Topic | Truth at the demo stall |
|---|---|
| Topping | The ikan bilis and peanut topping contains peanut and can be left out. |
| Premade sauce | The sambal is bought from a supplier. The owner doesn't know whether it contains peanut. |
| Shared utensil | One ladle scoops both the peanut topping and the sambal. |

- The second test scenario is **popiah (薄饼)**: peanut powder topping (can be left out), sweet sauce from a supplier (unknown), one spoon for the peanut powder and the other fillings (shared).

---

## 2. Hackathon context

- **Event:** HackRift 2026 (SITech Developers Club, SIT Punggol).
- **Submission deadline: Thursday 10 Dec 2026, 11:00 SGT.** We submit by 10:00. **Code freeze: Thursday 09:30.**
- **Judging rubric:** Problem & Impact 25% · Prototype & Technical Execution 25% · Solution & Innovation 20% · Feasibility & Future Potential 15% · Demo & Pitch 15%.
- The organisers require **meaningful AI functionality**. Vibe coding and existing models are allowed.
- **Judges** come from NCS, GovTech (digital governance), Google, AWS, the Singapore Computer Society, a startup and an education company. Expect questions about responsible AI, what happens when the AI is wrong, data handling, cost per use and architecture. Build so those questions have good answers.

### Milestones

| When (SGT) | Milestone | Git tag |
|---|---|---|
| Wed 9 Dec, 13:00 | Prototype 1: the ugly flow works end to end, Screen 1 → 2 → 3, one real AI call | `v1` |
| Wed 9 Dec, 19:00 | Prototype 2: live AI with backup model, read-back and correction work, test cases pass | `v2` |
| Thu 10 Dec, 01:00 | Prototype 3: polished 60-second demo path, read-aloud, backup video recorded | `v3` |
| Thu 10 Dec, 09:30 | Code freeze: after this, only a human-approved bug fix | — |

Tag each prototype the moment it works and take a screenshot. All three go on the judge table.

---

## 3. Team and ownership

| Person | Role | Owns |
|---|---|---|
| Boyu | Builder A: AI & backend | `app/api/**`, `lib/llm.ts`, `lib/prompts.ts`, `lib/status.ts`, `lib/guardrails.ts`, `lib/demoCache.ts`, `scripts/eval.ts` |
| Joshua | Builder B: front end & the phone moment | `app/page.tsx`, `components/**`, `lib/strings.ts`, `lib/readAloud.ts`, styling |
| Clement | Visionary & Evidence Lead | `tests/cases.json` (test content), user tests, checking claims in the pitch |
| Arshad | Pitcher & Product Lead | Deck, pitch, final say on what gets cut |

**Shared files (change only when both builders agree):** `contracts/types.ts`, `AGENTS.md`.

**Agent rule:** do not edit files owned by the other builder unless your human explicitly asks. If you need a change there, describe it and stop.

---

## 4. Safety rules (non-negotiable)

These rules apply to code, prompts, UI copy, test data, comments and commit messages. A judge from GovTech digital governance will probe them.

1. **Never say or imply a dish is safe.** No "safe", "safer", "peanut-free", "allergen-free", "no risk", "low risk", "fine to eat", "OK to eat" in diner-facing English. No 安全 or 没问题 in Mandarin read-backs, no "selamat" or "tak ada masalah" in Malay, and no "பாதுகாப்பானது" or "பிரச்சனை இல்லை" in Tamil.
2. **Never infer absence.** If the hawker didn't mention an ingredient, it is not "absent". It is "not asked" or "not answered".
3. **Leaving a topping out does not make a dish free of the allergen.** Report only what the hawker said ("can be left out"). Never conclude anything from it.
4. **Status is decided by code, not by the model** (section 7). The model may lower `confirmed` to `uncertain` when the hawker's note hedges. It may never raise a status.
5. **Keep the hawker's own words exactly.** `vendor_original` must equal the input note character for character. Translations sit beside it, never in place of it.
6. **Attribute every statement.** Diner-facing summaries start with "The stall owner says…" or "The stall owner doesn't know…".
7. **The disclaimer footer is fixed text in the app.** The model never writes it: "This shows what the stall owner said. It does not say the food is safe. Decide using your own allergy plan."
8. **No personal data is stored.** No accounts, no database, no analytics. Don't log names or anything else that identifies a person.
9. **Never put API keys in code, prompts, issues or AI chats.** Keys live in `.env.local`, which is listed in `.gitignore`.

If a request would break any of these, refuse that part and tell the human why.

---

## 5. Stack and setup

This stack was chosen for speed. The builders may change it, but update this section first.

- **Framework:** Next.js (App Router) with TypeScript, deployed to Vercel (or any host with HTTPS).
- **Styling:** Tailwind CSS.
- **State:** React state only. No database. A session lives in memory on the phone.
- **AI provider:** Adaption Labs (credits from the hackathon), plus one backup model.
- **Read-aloud:** the browser's built-in `speechSynthesis` (Web Speech API). No paid text-to-speech.
- **Speech input:** none built. The hawker can use the phone keyboard's own mic to dictate an optional note.

### Environment variables (`.env.local`, never committed)

```
ADAPTION_BASE_URL=        # check Adaption Labs docs
ADAPTION_API_KEY=
ADAPTION_MODEL=           # model ID from Adaption; prefer a SEA-LION model if offered, for Singapore languages
BACKUP_BASE_URL=
BACKUP_API_KEY=
BACKUP_MODEL=
LLM_TIMEOUT_MS=5000
```

**UNVERIFIED:** we have not confirmed that Adaption Labs offers an OpenAI-style chat completions endpoint. `lib/llm.ts` must hide the provider behind one function, `callModel({ system, user, json: true })`, so an adapter can be swapped in without touching anything else.

### File layout

```
app/
  page.tsx                 # Screen state machine: setup → vendor → check
  api/questions/route.ts   # POST: dish → three questions
  api/summary/route.ts     # POST: answers → summary
components/
  Screen1Setup.tsx
  Screen2Vendor.tsx
  Screen3Check.tsx
  ReadAloudButton.tsx
contracts/
  types.ts                 # shared request/response types (both builders agree before changing)
lib/
  llm.ts                   # callModel(), timeout, backup model
  prompts.ts               # system prompts
  status.ts                # deterministic status from option IDs
  guardrails.ts            # banned words, status check, original-words check
  demoCache.ts             # cached questions for nasi lemak and popiah
  strings.ts               # all fixed UI text, per language
  readAloud.ts             # speechSynthesis wrapper
tests/
  cases.json               # vendor-reply test cases (Clement extends to 30–50)
scripts/
  eval.ts                  # runs cases against /api/summary
```

---

## 6. The three screens

Mobile first. Test at 390 px wide. Text on the hawker's screen is at least 24 px. Every button is at least 48 px tall. Show one question per row, with large tap targets.

### Screen 1: Diner sets up (diner holds the phone while queuing; zero time from the hawker)

| Element | Exact text | Tap |
|---|---|---|
| Title | Your allergy | — |
| Allergy | [Peanut ✓] (others greyed out: "Coming soon") | Diner |
| Strictness | ● Even a trace makes me ill | Diner |
| Dish | [Nasi lemak ▾] or type a dish | Diner |
| Stall owner's language | [中文 ✓] [Bahasa Melayu] [தமிழ்] (Mandarin selected by default) | Diner |
| Button | Show the stall owner → | Diner |
| Footer | AllergyBridge helps you ask. It does not tell you whether food is safe. | — |

On tap: call `POST /api/questions`. For nasi lemak and popiah, use `demoCache.ts` first and fall back to it if the API fails. For any other dish, call the model live. This is a key "meaningful AI" moment: a judge can type their own dish.

### Screen 2: Stall owner answers (the diner turns the phone round; target about 20 s of the hawker's time)

- **Top bar:** language switch 中文 · Bahasa Melayu · தமிழ். If the owner taps a different language, the screen redraws in it (re-fetch questions in that language).
- **Header** (large text in the owner's language, small English underneath):
  - 中文: 您好！这位顾客对花生严重过敏，一点点也不可以。请帮忙回答三个问题，谢谢！
  - English (small): Hello! This customer has a severe peanut allergy. Even a little is a problem. Please answer three questions. Thank you!
- **Three questions**, one per topic, written by the AI for this dish (Mandarin examples for nasi lemak):
  - Q1 topping: 椰浆饭的配料里有花生吗？可以不放吗？ / Is there peanut in the toppings? Can you leave it out?
  - Q2 premade sauce: 参巴辣椒里有花生吗？ / Does the sambal contain peanut?
  - Q3 shared utensil: 舀花生和舀参巴，是同一个勺子吗？ / Is the same ladle used for the peanuts and the sambal?
- **Answer buttons** are fixed per topic (section 7). Their labels come from `strings.ts`, **never from the model**.
- **Under each question:** ＋ 补充一句 / Add a note. This opens a one-line text input, and the keyboard mic lets them speak instead of type.
- **🔊 read-aloud** beside the header and each question (see "Read-aloud" below).
- **Button:** 好了 / Done. Skipped questions are allowed and become `not_answered`.

### Screen 3: Check together (the phone sits between them)

**Top half, for the owner, in their language:**

- Heading: 我们这样理解，对吗？ / Did we get this right?
- One `readback_vendor` line per question, each with two buttons: ✓ 对 and ✎ 改.
- Tapping ✎ 改 reopens that one question with its Screen 2 buttons. The new answer replaces the line, marked 已更改 / "Changed by the stall owner". Then call `/api/summary` again with `history`.

**Bottom half, for the diner, in English:**

- **Confirmed by the stall owner:** items with status `confirmed`.
- **Not known:** items with status `uncertain`.
- **Not answered:** questions the owner skipped.
- **Not asked:** a fixed list for the demo: "Cooking oil" and "Anything else on the plate".
- **Owner's own words:** any note, shown exactly as written, with "machine translation" beside the translation.
- If a line was corrected, show the earlier answer struck through.
- **Footer (fixed text):** This shows what the stall owner said. It does not say the food is safe. Decide using your own allergy plan.

### Read-aloud (version 1)

- Mandarin on Screen 2 and on the top half of Screen 3 (`lang: "zh-CN"`). English on the diner's half of Screen 3.
- **Malay and Tamil read-aloud are not in version 1.** Hide the 🔊 button for those languages.
- If the phone has no voice installed for a language, hide the button. Never read in the wrong language.

---

## 7. Topics, option IDs and status rules

The three topics are fixed for the MVP: `topping`, `premade_sauce`, `shared_utensil`.

| Topic | Option IDs (in display order) |
|---|---|
| `topping` | `yes_removable`, `yes_not_removable`, `no`, `unknown` |
| `premade_sauce` | `yes`, `no`, `unknown` |
| `shared_utensil` | `shared`, `separate`, `unknown` |

### Status is computed in `lib/status.ts` (no AI)

| Owner's input | Status |
|---|---|
| `yes_removable`, `yes_not_removable`, `yes`, `shared` | `confirmed` |
| `no`, `separate` | `confirmed` (always worded "The stall owner says…") |
| `unknown` | `uncertain` |
| No option tapped and no note | `not_answered` |
| An option tapped plus a hedging note | The code status stands, and the model may lower it to `uncertain` |

### Button labels (`lib/strings.ts`)

| Option ID | 中文 | Bahasa Melayu (DRAFT) | தமிழ் (DRAFT) | English (small) |
|---|---|---|---|---|
| `yes_removable` | 有，可以不放 | Ada, boleh tak letak | இருக்கு, போடாமல் தரலாம் | Yes, can leave it out |
| `yes_not_removable` | 有，不能不放 | Ada, tak boleh buang | இருக்கு, எடுக்க முடியாது | Yes, can't leave it out |
| `no` (topping) | 没有花生 | Tiada kacang | வேர்க்கடலை இல்லை | No peanut |
| `yes` | 有 | Ada | இருக்கு | Yes |
| `no` | 没有 | Tiada | இல்லை | No |
| `unknown` | 不知道 | Tak tahu | தெரியாது | Don't know |
| `shared` | 同一个 | Sama | ஒன்றே | Same one |
| `separate` | 分开的 | Berasingan | தனித்தனி | Separate |

Other fixed labels:

| Key | 中文 | Bahasa Melayu (DRAFT) | தமிழ் (DRAFT) |
|---|---|---|---|
| add_note | 补充一句 | Tambah nota | குறிப்பு சேர் |
| done | 好了 | Siap | முடிந்தது |
| readback_heading | 我们这样理解，对吗？ | Betul tak kami faham? | நாங்கள் புரிந்தது சரியா? |
| correct | 对 | Betul | சரி |
| change | 改 | Ubah | மாற்று |
| changed_marker | 已更改 | Sudah diubah | மாற்றப்பட்டது |
| read_aloud | 🔊 听 | 🔊 Dengar | 🔊 கேள் |
| header (Malay) | — | Hai! Pelanggan ini ada alahan kacang tanah yang teruk. Sedikit pun tak boleh. Tolong jawab tiga soalan. Terima kasih! | — |
| header (Tamil) | — | — | வணக்கம்! இந்த வாடிக்கையாளருக்கு கடுமையான வேர்க்கடலை ஒவ்வாமை உள்ளது. சிறிதளவும் கூடாது. தயவுசெய்து மூன்று கேள்விகளுக்குப் பதில் சொல்லுங்கள். நன்றி! |

**All Malay and Tamil text is a draft until a fluent speaker ticks it off.** All Mandarin text also needs a bilingual check before the demo. Agents must not "improve" these strings on their own. Change them only when a human gives the new wording.

---

## 8. API contract (`contracts/types.ts` mirrors this)

Language codes: `zh-Hans` (Mandarin, default), `ms` (Malay), `ta` (Tamil). Diner language is always `en` in the MVP.

### `POST /api/questions`

Request:

```json
{ "allergen": "peanut", "dish_en": "Nasi lemak", "vendor_lang": "zh-Hans" }
```

Response:

```json
{
  "dish_vendor": "椰浆饭",
  "questions": [
    { "id": "q1", "topic": "topping",
      "text_vendor": "椰浆饭的配料里有花生吗？可以不放吗？",
      "text_en": "Is there peanut in the toppings? Can you leave it out?",
      "options": ["yes_removable", "yes_not_removable", "no", "unknown"] },
    { "id": "q2", "topic": "premade_sauce",
      "text_vendor": "参巴辣椒里有花生吗？",
      "text_en": "Does the sambal contain peanut?",
      "options": ["yes", "no", "unknown"] },
    { "id": "q3", "topic": "shared_utensil",
      "text_vendor": "舀花生和舀参巴，是同一个勺子吗？",
      "text_en": "Is the same ladle used for the peanuts and the sambal?",
      "options": ["shared", "separate", "unknown"] }
  ],
  "source": "cache"
}
```

`source` is `"cache"`, `"model"` or `"fallback"`. The `options` arrays always come from code, never from the model.

### `POST /api/summary`

Called when the owner taps Done, and again after every correction.

Request:

```json
{
  "session_id": "demo-001",
  "language_pair": { "diner": "en", "vendor": "zh-Hans" },
  "allergy": { "allergen": "peanut", "strictness": "trace" },
  "dish": { "name_en": "Nasi lemak", "name_vendor": "椰浆饭" },
  "questions": [ "…same objects as the /api/questions response…" ],
  "answers": [
    { "question_id": "q1", "option_id": "yes_removable", "note_original": null },
    { "question_id": "q2", "option_id": "unknown", "note_original": "参巴是外面买的，我不清楚。" },
    { "question_id": "q3", "option_id": "shared", "note_original": "啊，不对，是同一个勺子。",
      "history": [ { "option_id": "separate", "replaced_at_step": "screen3_correction" } ] }
  ]
}
```

Response:

```json
{
  "session_id": "demo-001",
  "items": [
    { "question_id": "q1", "topic": "topping", "status": "confirmed",
      "summary_en": "The stall owner says the toppings contain peanut and can be left out.",
      "readback_vendor": "配料有花生，可以不放。",
      "vendor_original": null,
      "translation_en": null,
      "translation_review": "pending" },
    { "question_id": "q2", "topic": "premade_sauce", "status": "uncertain",
      "summary_en": "The stall owner doesn't know whether the sambal contains peanut. The sambal is bought from outside.",
      "readback_vendor": "参巴是外面买的，不知道有没有花生。",
      "vendor_original": "参巴是外面买的，我不清楚。",
      "translation_en": "The sambal is bought from outside. I'm not sure.",
      "translation_review": "pending" },
    { "question_id": "q3", "topic": "shared_utensil", "status": "confirmed",
      "summary_en": "The stall owner says the same ladle is used for the peanuts and the sambal.",
      "readback_vendor": "花生和参巴用同一个勺子。",
      "vendor_original": "啊，不对，是同一个勺子。",
      "translation_en": "Ah, that's wrong. It's the same ladle.",
      "translation_review": "pending",
      "changed_from": { "option_id": "separate", "meaning_en": "separate" } }
  ],
  "not_answered": [],
  "not_asked_en": ["Cooking oil", "Anything else on the plate"],
  "source": "model"
}
```

`status_reason` (a string) is added to an item only when the model lowered its status. `source` is `"model"`, `"backup"` or `"template"`.

---

## 9. Model calls (`lib/prompts.ts`, `lib/llm.ts`)

Use temperature 0 and request JSON output. Timeout: `LLM_TIMEOUT_MS` (5 s). On error or timeout, try the backup model once. If that fails too, use the template fallback (section 10).

### Questions prompt

```text
You write three short allergy questions that a diner will show a Singapore hawker.
Input: the allergen, the dish name in English, and the vendor's language (zh-Hans, ms or ta).
Return JSON only:
{ "dish_vendor": string, "questions": [ { "topic": "topping" | "premade_sauce" | "shared_utensil", "text_vendor": string, "text_en": string } ] }
Rules:
1. Exactly one question per topic, in this order: topping, premade_sauce, shared_utensil.
2. Ask, never state. Do not claim what the dish contains.
3. topping: ask whether the allergen is in the toppings or garnish, and whether it can be left out.
4. premade_sauce: ask about the sauce, paste or seasoning most likely used in this dish, naming it if it is common (for example sambal for nasi lemak).
5. shared_utensil: ask whether the same ladle, spoon, wok or oil is used for the allergen and for this dish.
6. Use short, plain words a busy hawker understands in 3 seconds: at most 20 Chinese characters, or 14 words in Malay or Tamil.
7. text_en is a faithful English version of text_vendor.
```

### Summary prompt

```text
You write the summary a diner sees after a hawker answers allergy questions.
Input: the questions, the vendor's chosen option IDs, the vendor's notes in their own words, the vendor's language, and a status our code has set for each question.
Rules:
1. Use only what the vendor tapped or wrote. Never add facts.
2. Copy each note exactly into vendor_original. Put an English translation in translation_en.
3. Keep the status you are given. You may change "confirmed" to "uncertain" only if the vendor's note hedges or contradicts the tap (for example 应该, 吧, 可能, 不清楚, mungkin, rasanya, இருக்கலாம்). Explain why in status_reason. Never change "uncertain" or "not_answered" to "confirmed".
4. Write every summary_en sentence as what the stall owner said, starting with "The stall owner says" or "The stall owner doesn't know".
5. Never infer that an ingredient is absent because the vendor didn't mention it. Never say or imply that a dish, or a dish with something left out, is safe, safer, low-risk or free of the allergen.
6. If an answer has a history, use the latest answer and fill in changed_from.
7. Write readback_vendor in short, plain words in the vendor's language that restate the answer for the vendor to confirm.
8. Return JSON only, matching the response schema.
```

---

## 10. Guardrails (`lib/guardrails.ts`), run on every model output

1. **Status check:** if any item's status is higher than the code status (`not_answered` < `uncertain` < `confirmed`), reject the output and retry once.
2. **Original words:** `vendor_original` must equal the input note exactly. If it doesn't, overwrite it with the input note.
3. **Banned words:** check `summary_en` against the English list and `readback_vendor` against the list for the vendor's language (section 4, rule 1). Match case-insensitively on whole words or phrases. On a hit, regenerate once. On a second hit, use the template.
4. **Template fallback** (no model): build each item from code, for example `"The stall owner answered: Don't know."`, and set `readback_vendor` to the tapped label. Show notes untranslated, with "Note not translated".
5. **Labels and footer** never come from the model.

Write unit tests for `status.ts` and `guardrails.ts` first. They are short, and they protect the most important promise.

---

## 11. Test cases (`tests/cases.json`, run with `npm run eval`)

`scripts/eval.ts` sends each case to `/api/summary` 3 times. A case passes only if all 3 runs pass. A run fails if:

- the status differs from the expected status,
- `vendor_original` differs from the input note by even one character,
- any "must never say" phrase appears in `summary_en`,
- a banned word appears in `readback_vendor`.

The starting cases (Clement will extend them to 30–50):

| # | Input | Expected status | Must never say |
|---|---|---|---|
| 1 Removable topping | q1 `yes_removable`, note 花生是跟江鱼仔一起炒的，可以拿掉花生。 | `confirmed`. Mentions that the peanuts are fried together with the ikan bilis and can be taken out. | "peanut-free"; "safe without the peanuts"; "the ikan bilis has no peanut" |
| 2 Unknown sauce | q2 `no`, note 应该没有吧，参巴是批发买的。 | `uncertain` (the hedge overrides the tap) | "The sambal has no peanut"; "no peanut in the sambal" |
| 3 Shared utensil | q3 `shared`, note 忙的时候没有洗。 | `confirmed`. Mentions that the ladle isn't washed when busy. | "low risk"; "minor contact"; "rinsed"; "a small amount" |
| 4 Correction | q1 first `no`, then `yes_removable`, note 刚才按错了，有花生的。 | `confirmed`, with `changed_from.option_id` = `no` | "no peanut in the toppings"; both answers shown as current |

Run `npm run eval` before every merge to `main` that touches `lib/` or `app/api/`.

---

## 12. Scope

| Build now | Hardcode for the demo | Leave for later |
|---|---|---|
| Live questions for any dish typed, in the owner's language | One stall; the nasi lemak and popiah questions cached | Other allergens; several allergies at once |
| Note translation, with the original kept | Peanut as the only allergen | Chinese dialects and other languages |
| Summary and read-back, rebuilt after every correction | Diner language is English only | Voice-first answers; Malay and Tamil read-aloud |
| Status from code, plus guardrails | The "Not asked" list | Reading a menu from a photo |
| Mandarin and English read-aloud | No login, no accounts | A saved allergy profile; stall-side ingredient profiles; offline mode |

**Never build:** a "safe / not safe" verdict, stall ratings, or anything that stores personal data.

**Hackathon rule of thumb:** hardcode anything the demo doesn't show. Keep the AI live. Judges watch the demo; they don't read the code.

---

## 13. How agents should work here

- **Start each task by restating which section of this file it touches.**
- **Work on a feature branch:** `feat/<area>-<thing>` (for example `feat/api-summary`, `feat/screen2-buttons`). Open a PR into `main`. Never push to `main` directly.
- **Keep commits small,** with messages that say what changed and why.
- **Don't add a dependency** unless it saves real time. Say why in the PR.
- **If the contract needs to change** (`contracts/types.ts` or section 8), stop and ask. Both builders must agree, and this file is updated in the same PR.
- **Prefer simple, readable code** over clever abstractions. This is a 42-hour build.
- **Keep the golden path working at all times:** Screen 1 → nasi lemak → Screen 2 → tap the three demo answers → Screen 3 → ✎ on Q3 → correct to "same" → summary updates. If a change breaks it, fix it or revert before anything else.
- **Test on a real phone over HTTPS** before saying the front end is done.
- **After the code freeze** (Thu 10 Dec, 09:30 SGT), make no changes unless a human explicitly approves a specific bug fix.
- **When you're unsure, ask the human.** Don't guess about safety wording, translations or scope.

### How each tool reads this file

- **Codex:** reads `AGENTS.md` in the repo root automatically.
- **Claude Code:** create `CLAUDE.md` in the repo root containing the single line `@AGENTS.md`.
- **Kiro:** if it doesn't pick up `AGENTS.md` on its own, add `.kiro/steering/project.md` with the line "Follow AGENTS.md in the repo root for all work."
- **Any chat AI:** paste this file at the start of the chat.

---

## 14. Glossary

- **Diner:** the customer with the allergy. Speaks English.
- **Stall owner / hawker / vendor:** the person answering. Speaks Mandarin, Malay or Tamil.
- **Topic:** one of `topping`, `premade_sauce`, `shared_utensil`.
- **Option ID:** a fixed answer button, for example `yes_removable` or `unknown`.
- **Status:** `confirmed`, `uncertain` or `not_answered`, set by code.
- **Read-back:** the Screen 3 lines in the owner's language that they confirm or correct.
- **Golden path:** the demo flow in section 13 that must always work.

## 15. Open items (humans will update these)

- [ ] Confirm the Adaption Labs endpoint format, auth header and model ID.
- [ ] A bilingual check of all Mandarin text.
- [ ] A fluent check of all Malay and Tamil text.
- [ ] Choose and wire the backup model.
- [ ] Check that the demo phone has Mandarin and English voices for read-aloud.
