"use client";

import Image from "next/image";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRef, useState } from "react";
import chiliPhoto from "../asset/chili.jpeg";

import { fetchQuestions, fetchSummary, prepareAnswers } from "../lib/frontendApi";
import type { QuestionSet, Summary, UiAnswers } from "../lib/frontendApi";
import type { Lang as Language, Option as OptionId } from "../lib/status";
import { OPTIONS } from "../lib/status";
import { COPY, LANGUAGES, TOPIC_TITLE, choiceLabel } from "../lib/strings";
import { readAloud, stopReading, useReadAloud } from "../lib/readAloud";

type Screen = "setup" | "vendor" | "check";
type DishId = "nasi" | "popiah" | "custom";
const englishHeader = "Hello! This customer has a severe peanut allergy. Even a little is a problem. Please answer three questions. Thank you!";
const statusLabel = {confirmed: "Confirmed by the stall owner", uncertain: "Not known", not_answered: "Not answered"};

function ArrowIcon({ diagonal = false }: { diagonal?: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
      {diagonal ? (
        <path d="M5 15 15 5M6 5h9v9" />
      ) : (
        <path d="M3.5 10h12m-5-5 5 5-5 5" />
      )}
    </svg>
  );
}

function BrandMark() {
  return (
    <a className="brand" href="#top" aria-label="AllergyBridge home">
      <span className="brand-symbol">A</span>
      <span className="brand-name">
        ALLERGY
        <br />
        BRIDGE
      </span>
    </a>
  );
}

export default function AllergyBridgeExperience() {
  const rootRef = useRef<HTMLDivElement>(null);
  const heroPhotoRef = useRef<HTMLDivElement>(null);
  const [screen, setScreen] = useState<Screen>("setup");
  const [dishId, setDishId] = useState<DishId>("nasi");
  const [language, setLanguage] = useState<Language>("zh-Hans");
  const [answers, setAnswers] = useState<UiAnswers>({});
  const [submitted, setSubmitted] = useState<UiAnswers | null>(null);
  const [editingQuestion, setEditingQuestion] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<"questions" | "summary" | null>(null);
  const requestLock = useRef(false);
  const [customDish, setCustomDish] = useState("");
  const [questionSet, setQuestionSet] = useState<QuestionSet | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [sessionId, setSessionId] = useState("");
  const [reviewed, setReviewed] = useState<string[]>([]);
  const mandarinVoice = useReadAloud("zh-CN");
  const englishVoice = useReadAloud("en");
  const questions = questionSet?.questions ?? [];
  const dishName = dishId === "nasi" ? "Nasi lemak" : dishId === "popiah" ? "Popiah" : customDish.trim();
  const copy = COPY[language];

  useGSAP(
    () => {
      gsap.registerPlugin(ScrollTrigger);
      const media = gsap.matchMedia();

      media.add("(prefers-reduced-motion: no-preference)", () => {
        const highlightText = rootRef.current?.querySelector<HTMLElement>(".highlight-fill");
        highlightText?.classList.add("is-scroll-animated");

        if (heroPhotoRef.current) {
          gsap.to(heroPhotoRef.current, {
            yPercent: 13,
            scale: 1.09,
            ease: "none",
            scrollTrigger: {
              trigger: ".hero",
              start: "top top",
              end: "bottom top",
              scrub: 0.7,
            },
          });
        }

        gsap.to(".scroll-progress", {
          scaleX: 1,
          ease: "none",
          scrollTrigger: { trigger: rootRef.current, start: "top top", end: "bottom bottom", scrub: true },
        });

        gsap.to(".highlight-fill", {
          backgroundSize: "100% 100%",
          ease: "none",
          scrollTrigger: {
            trigger: ".clarity-section",
            start: "top 75%",
            end: "center 43%",
            scrub: 0.8,
          },
        });

        const panels = gsap.utils.toArray<HTMLElement>(".story-panel");
        const storyTrack = rootRef.current?.querySelector<HTMLElement>(".story-track");
        const storyCopy = rootRef.current?.querySelector<HTMLElement>(".story-copy");

        if (window.matchMedia("(min-width: 761px)").matches && panels.length) {
          storyTrack?.classList.add("is-sequenced");
          storyCopy?.classList.add("is-sequenced");
          gsap.set(panels.slice(1), { autoAlpha: 0, y: 24 });
          const sequence = gsap.timeline({
            scrollTrigger: {
              trigger: ".story-track",
              start: "top top",
              end: "bottom bottom",
              scrub: 0.8,
              pin: ".story-stage",
              anticipatePin: 1,
            },
          });

          // Each panel fades out before the next fades in, so two headlines never show at once.
          panels.forEach((panel, index) => {
            if (index > 0) sequence.to(panel, { autoAlpha: 1, y: 0, duration: 0.3 }, index);
            if (index < panels.length - 1) {
              sequence.to(panel, { autoAlpha: 0, y: -20, duration: 0.25 }, index + 0.7);
            }
          });
          sequence.to({}, { duration: 0.4 }); // hold the last panel before the section scrolls on
        } else {
          panels.forEach((panel) => {
            gsap.fromTo(
              panel,
              { autoAlpha: 0.25, y: 18 },
              {
                autoAlpha: 1,
                y: 0,
                duration: 0.65,
                scrollTrigger: { trigger: panel, start: "top 82%", toggleActions: "play none none reverse" },
              },
            );
          });
        }

        return () => {
          storyTrack?.classList.remove("is-sequenced");
          storyCopy?.classList.remove("is-sequenced");
          highlightText?.classList.remove("is-scroll-animated");
        };
      });

      return () => media.revert();
    },
    { scope: rootRef },
  );

  function chooseOption(questionId: string, optionId: OptionId) {
    setAnswers(current => ({...current, [questionId]: {...(current[questionId] ?? {note: "", history: []}), optionId}}));
  }
  function updateNote(questionId: string, note: string) {
    setAnswers(current => ({...current, [questionId]: {...(current[questionId] ?? {history: []}), note}}));
  }
  function clearOption(questionId: string) {
    setAnswers(current => ({...current, [questionId]: {...(current[questionId] ?? {note: "", history: []}), optionId: undefined}}));
  }
  function resetConversation() {
    stopReading(); setAnswers({}); setSubmitted(null); setEditingQuestion(null); setSummary(null); setReviewed([]); setQuestionSet(null); setNotice("");
  }
  async function loadQuestions(nextLanguage: Language, switching = false) {
    if (requestLock.current) return;
    if (!dishName || dishName.length > 100) { setNotice("Enter a dish name (1–100 characters)."); return; }
    if (switching && Object.values(answers).some(a => a.optionId || a.note) && !window.confirm("Switching language starts a new answer set and clears existing answers and notes. Continue?")) return;
    requestLock.current = true; setBusy("questions"); setNotice(""); stopReading();
    try {
      const result = await fetchQuestions(dishName, nextLanguage);
      resetConversation(); setQuestionSet(result); setLanguage(nextLanguage); setSessionId(Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("")); setScreen("vendor");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not load questions."); }
    finally { requestLock.current = false; setBusy(null); }
  }
  async function finishAnswers() {
    if (!questionSet || requestLock.current) return;
    requestLock.current = true; setBusy("summary"); setNotice(""); stopReading();
    const prepared = prepareAnswers(questions, answers, submitted);
    try {
      const result = await fetchSummary(sessionId, dishName, language, questionSet, prepared);
      setAnswers(prepared); setSubmitted(prepared); setSummary(result); setReviewed([]); setEditingQuestion(null); setScreen("check");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not prepare read-back."); }
    finally { requestLock.current = false; setBusy(null); }
  }
  function beginCorrection(questionId: string) { stopReading(); setNotice(""); setEditingQuestion(questionId); setScreen("vendor"); }
  function cancelCorrection() { if (submitted) setAnswers(submitted); setEditingQuestion(null); setNotice(""); setScreen("check"); }
  function restartDemo() { resetConversation(); setScreen("setup"); }

  return (
    <div className="site-shell" ref={rootRef}>
      <div className="scroll-progress" aria-hidden="true" />
      <header className="site-header">
        <BrandMark />
        <nav className="main-nav" aria-label="Main navigation">
          <a href="#approach">Our approach</a>
          <a href="#clarity">What you learn</a>
          <a href="#demo">Try the demo</a>
        </nav>
        <a className="header-cta" href="#demo">
          Ask about a dish <ArrowIcon diagonal />
        </a>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow"><span className="eyebrow-dot" /> A clearer conversation over food</p>
            <h1>
              Ask with
              <br />
              <span className="hero-title-accent">confidence.</span>
            </h1>
            <p className="hero-description">
              One dish. Three thoughtful questions. A shared understanding of what the stall owner said.
            </p>
            <div className="hero-actions">
              <a className="button button-primary" href="#demo">
                Explore the demo <ArrowIcon />
              </a>
              <a className="text-link" href="#approach">
                How it works <span aria-hidden="true">↓</span>
              </a>
            </div>
            <p className="hero-footnote">MADE FOR THE MOMENT BEFORE YOU ORDER</p>
          </div>

          <div className="hero-art" aria-label="Chili crab, one of the dishes diners may ask about">
            <div className="hero-art-frame">
              <div className="hero-photo-motion" ref={heroPhotoRef}>
                <Image
                  src={chiliPhoto}
                  alt="A plate of chili crab with bright red sauce and scallions"
                  fill
                  priority
                  sizes="(max-width: 760px) 100vw, 52vw"
                  className="hero-photo"
                />
              </div>
              <div className="hero-image-shade" />
              <div className="image-index">01 / ONE DISH</div>
              <div className="image-caption">
                <span>Food is personal.</span>
                <span>Questions should be clear.</span>
              </div>
              <div className="image-stamp" aria-hidden="true">AB</div>
            </div>
            <span className="hero-side-note">A LITTLE MORE CLARITY, ONE CONVERSATION AT A TIME</span>
          </div>
          <div className="hero-bottomline">
            <span>SINGAPORE · HAWKER TABLES</span>
            <span className="hero-scroll"><span className="scroll-line" /> SCROLL TO EXPLORE</span>
            <span>01 — 03</span>
          </div>
        </section>

        <section className="story-section" id="approach" aria-labelledby="story-title">
          <div className="story-intro">
            <p className="eyebrow">A small moment, made clearer</p>
            <h2 id="story-title">The conversation starts with one dish.</h2>
          </div>
          <div className="story-track">
            <div className="story-stage">
              <div className="story-index">
                <span>THE ALLERGYBRIDGE APPROACH</span>
                <span>01 <i /> 03</span>
              </div>
              <div className="story-visual">
                <Image
                  src={chiliPhoto}
                  alt=""
                  fill
                  sizes="(max-width: 760px) 100vw, 44vw"
                  className="story-photo"
                />
                <div className="story-visual-vignette" />
                <span className="story-visual-label">A DISH-SPECIFIC CONVERSATION</span>
                <span className="story-orbit orbit-one" />
                <span className="story-orbit orbit-two" />
              </div>
              <div className="story-copy">
                <p className="eyebrow">01 — Start with the dish</p>
                <article className="story-panel">
                  <h3>One dish.</h3>
                  <p>Start with what is on the menu and the allergy the diner needs to ask about.</p>
                </article>
                <article className="story-panel">
                  <h3>Three clear questions.</h3>
                  <p>Ask about the topping, the sauce, and the utensil used to serve them.</p>
                </article>
                <article className="story-panel">
                  <h3>Read it back together.</h3>
                  <p>The stall owner checks what was understood before the diner decides what to do.</p>
                </article>
                <span className="story-copy-rule" />
                <span className="story-copy-caption">A SHARED UNDERSTANDING, NOT A VERDICT</span>
              </div>
            </div>
          </div>
          <div className="story-outro">
            <span>THREE QUESTIONS. ONE SHARED READ-BACK.</span>
            <a href="#clarity">See what the diner learns <ArrowIcon /></a>
          </div>
        </section>

        <section className="clarity-section" id="clarity" aria-labelledby="clarity-title">
          <div className="clarity-heading">
            <p className="eyebrow">The useful part is what stays clear</p>
            <h2 id="clarity-title">
              <span className="highlight-fill">What was said.</span>
              <br />
              What is still unknown.
            </h2>
            <p className="clarity-description">
              AllergyBridge keeps the owner&apos;s answer in view, including the parts that need another question.
            </p>
          </div>
          <div className="clarity-cards">
            <article className="clarity-card">
              <span className="clarity-number">01</span>
              <span className="status-mark status-confirmed" aria-hidden="true">✓</span>
              <h3>Confirmed</h3>
              <p>What the stall owner explicitly answered.</p>
              <span className="card-bottom-label">SAID BY THE OWNER</span>
            </article>
            <article className="clarity-card">
              <span className="clarity-number">02</span>
              <span className="status-mark status-unknown" aria-hidden="true">?</span>
              <h3>Not known</h3>
              <p>What the stall owner does not know.</p>
              <span className="card-bottom-label">LEFT UNCERTAIN</span>
            </article>
            <article className="clarity-card">
              <span className="clarity-number">03</span>
              <span className="status-mark status-missed" aria-hidden="true">—</span>
              <h3>Not answered</h3>
              <p>What the stall owner skipped. Items not asked are listed separately.</p>
              <span className="card-bottom-label">STILL TO ASK</span>
            </article>
          </div>
          <p className="clarity-note">
            The app shows what was said. The diner decides using their own allergy plan.
          </p>
        </section>

        <section className="demo-section" id="demo" aria-labelledby="demo-title">
          <div className="demo-heading">
            <p className="eyebrow">AI-assisted prototype · No account needed</p>
            <h2 id="demo-title">See the conversation<br />from both sides.</h2>
            <p>Set up the dish, answer as the stall owner, then check what was understood together.</p>
            <div className="demo-steps" aria-label={`Current step: ${screen}`}>
              <span className={screen === "setup" ? "is-current" : "is-complete"}>01 <i /> SET UP</span>
              <span className={screen === "vendor" ? "is-current" : screen === "check" ? "is-complete" : ""}>02 <i /> OWNER ANSWERS</span>
              <span className={screen === "check" ? "is-current" : ""}>03 <i /> CHECK TOGETHER</span>
            </div>
          </div>

          <div className="demo-card" aria-busy={!!busy}>
            <div className="demo-card-topline">
              <span>ALLERGYBRIDGE · AI PROTOTYPE</span>
              <span>{screen === "setup" ? "DINER" : screen === "vendor" ? "STALL OWNER" : "TOGETHER"}</span>
            </div>

            {screen === "setup" && (
              <section className="demo-screen" aria-labelledby="setup-title">
                <p className="screen-kicker">01 / DINER SETS UP</p>
                <h3 id="setup-title">Your allergy</h3>
                <div className="setup-allergy">
                  <span className="selected-check" aria-hidden="true">✓</span>
                  <span>Peanut</span>
                  <span className="locked-allergen">Supported</span>
                </div>
                <div className="coming-soon-allergens" aria-label="Other allergens are coming soon">
                  {["Shellfish", "Egg", "Milk", "Tree nuts"].map(name => (
                    <span key={name} className="coming-soon-chip" aria-disabled="true">{name}</span>
                  ))}
                  <span className="coming-soon-label">Coming soon</span>
                </div>
                <p className="field-label">STRICTNESS</p>
                <div className="strictness-option">
                  <span className="radio-dot" aria-hidden="true" />
                  <span>Even a trace makes me ill</span>
                </div>
                <label className="field-label" htmlFor="dish-select">DISH</label>
                <select
                  id="dish-select"
                  className="dish-select"
                  value={dishId}
                  disabled={!!busy}
                  onChange={(event) => {
                    setDishId(event.target.value as DishId);
                    resetConversation();
                  }}
                >
                  <option value="nasi">Nasi lemak — 椰浆饭</option>
                  <option value="popiah">Popiah — 薄饼</option>
                  <option value="custom">Type another dish</option>
                </select>
                {dishId === "custom" && <input className="dish-select custom-dish" aria-label="Custom dish name" placeholder="e.g. Chicken rice" value={customDish} maxLength={100} disabled={!!busy} onChange={e => setCustomDish(e.target.value)} />}

                <fieldset disabled={!!busy} className="language-picker">
                  <legend className="field-label">STALL OWNER&apos;S LANGUAGE</legend>
                  <div className="language-options">
                    {LANGUAGES.map(lang => <button key={lang.id} type="button" className={`language-chip ${language === lang.id ? "selected" : ""}`} aria-pressed={language === lang.id} onClick={() => {setLanguage(lang.id); setNotice("");}}>{lang.label} <span>{language === lang.id ? "✓" : ""}</span></button>)}
                  </div>
                  <p className="language-note">Prototype translations require fluent-speaker review before real-world use.</p>
                </fieldset>

                {notice && <p className="form-notice" role="status">{notice}</p>}
                <button className="button button-primary demo-submit" type="button" disabled={!!busy} onClick={() => void loadQuestions(language)}>
                  {busy === "questions" ? "Generating questions…" : "Show the stall owner"} <ArrowIcon />
                </button>
                <p className="screen-disclaimer">AllergyBridge helps you ask. It does not tell you whether food is safe.</p>
              </section>
            )}

            {screen === "vendor" && (
              <section className="demo-screen vendor-screen" aria-labelledby="vendor-title">
                <div className="vendor-language-row">
                  <div className="language-options">{LANGUAGES.map(lang => <button key={lang.id} type="button" className={`language-chip ${language === lang.id ? "selected" : ""}`} aria-pressed={language === lang.id} disabled={!!busy || !!editingQuestion || language === lang.id} onClick={() => void loadQuestions(lang.id, true)}>{lang.label}</button>)}</div>
                </div>
                <p className="screen-kicker">02 / STALL OWNER ANSWERS · {dishName.toUpperCase()} · <span lang={language}>{questionSet?.dish_vendor}</span></p>
                <p className="language-note">{questionSet?.source === "fallback" ? "Cached demo questions — API unavailable." : questionSet?.source === "cache" ? "Cached demo questions" : "AI-generated questions — wording needs review"}</p>
                <h3 id="vendor-title" lang={language}>{copy.header}</h3>
                <div className="listen-row">
                  {language === "zh-Hans" && mandarinVoice && <button className="edit-answer listen-button" type="button" disabled={!!busy} onClick={() => readAloud(copy.header,"zh-CN")}>🔊 {copy.listen}</button>}
                  {englishVoice && <button className="edit-answer listen-button" type="button" disabled={!!busy} onClick={() => readAloud(englishHeader,"en")}>🔊 English</button>}
                </div>
                <p className="vendor-header-translation">{englishHeader}</p>
                {editingQuestion && (
                  <div className="edit-banner">
                    <span>✎</span> Changing one answer · select a replacement, then return to the read-back.
                  </div>
                )}
                <div className="vendor-questions">
                  {questions.map((question, index) => {
                    if (editingQuestion && editingQuestion !== question.id) return null;
                    const answer = answers[question.id] ?? { note: "", history: [] };
                    return (
                      <fieldset className="vendor-question" key={question.id} disabled={!!busy}>
                        <legend>
                          <span className="question-count">0{index + 1}</span>
                          <span className="question-prompt">
                            <span className="question-chinese" lang={language}>{question.text_vendor}</span>
                            <span className="question-english">{question.text_en}</span>
                          </span>
                          <span className="question-topic">{TOPIC_TITLE[question.topic]}</span>
                        </legend>
                        <div className="listen-row">
                          {language === "zh-Hans" && mandarinVoice && <button className="edit-answer listen-button" type="button" onClick={() => readAloud(question.text_vendor,"zh-CN")}>🔊 {copy.listen}</button>}
                          {englishVoice && <button className="edit-answer listen-button" type="button" onClick={() => readAloud(question.text_en,"en")}>🔊 English</button>}
                        </div>
                        <div className="answer-options">
                          {OPTIONS[question.topic].map((option) => { const choice = {id: option, ...choiceLabel(language, question.topic, option)}; return (
                            <button
                              className={`answer-option ${answer.optionId === choice.id ? "is-selected" : ""}`}
                              type="button"
                              key={choice.id}
                              aria-pressed={answer.optionId === choice.id}
                              onClick={() => chooseOption(question.id, choice.id)}
                            >
                              <span className="answer-chinese" lang={language}>{choice.vendor}</span>
                              <span className="answer-english">{choice.english}</span>
                            </button>
                          ); })}
                        </div>
                        {!submitted?.[question.id]?.optionId && answer.optionId && <button className="quiet-button" type="button" onClick={() => clearOption(question.id)}>Clear selection / skip</button>}
                        <label className="note-toggle" htmlFor={`${question.id}-note`}>＋ {copy.addNote} <span>/ Add a note (optional)</span></label>
                        <input
                          id={`${question.id}-note`}
                          className="note-input"
                          type="text"
                          value={answer.note}
                          onChange={(event) => updateNote(question.id, event.target.value)}
                          placeholder="Owner's words, shown as written"
                          maxLength={160}
                        />
                      </fieldset>
                    );
                  })}
                </div>
                {notice && <p className="form-notice" role="alert">{notice}</p>}
                {busy && <p className="form-notice" role="status">{busy === "questions" ? "Loading questions…" : "Preparing the read-back and translations…"}</p>}
                <div className="vendor-actions">
                  <button className="button button-primary demo-submit" type="button" disabled={!!busy} onClick={() => void finishAnswers()}>
                    {busy === "summary" ? "Preparing read-back…" : editingQuestion ? "Return to read-back" : copy.done} {!editingQuestion && !busy && <span>/ Done</span>} <ArrowIcon />
                  </button>
                  <button className="quiet-button" type="button" disabled={!!busy} onClick={editingQuestion || submitted ? cancelCorrection : restartDemo}>{editingQuestion || submitted ? "Cancel changes" : "Back to setup"}</button>
                </div>
              </section>
            )}

            {screen === "check" && summary && (
              <section className="demo-screen check-screen" aria-labelledby="check-title">
                <p className="screen-kicker">03 / CHECK TOGETHER</p>
                <h3 id="check-title"><span lang={language}>{copy.heading}</span><br /><span className="check-title-english">Did we get this right?</span></h3>
                <p className="check-intro">The stall owner checks the read-back first. The diner can review each answer below.</p>

                <p className="language-note" role="status">{summary.source === "template" ? "AI unavailable — rule-based read-back. Original notes are retained without machine translation." : summary.source === "backup" ? "AI-assisted read-back · Backup model" : "AI-assisted read-back · Primary model"}</p>
                <div className="readback-list">
                  {summary.items.map((item, index) => (
                    <article className="readback-row" key={item.question_id}>
                      <span className="question-count">0{index + 1}</span>
                      <div className="readback-copy">
                        <span className="readback-question" lang={language}>{questions[index]?.text_vendor}</span>
                        <span className="question-english">{questions[index]?.text_en}</span>
                        <p className="readback-vendor" lang={language}>{item.readback_vendor}</p>
                        <span className={`status-label status-${item.status}`}>{statusLabel[item.status]}</span>
                        {item.changed_from && <p className="changed-note">{copy.changed} / Changed by the stall owner · previous answer: <s>{item.changed_from.meaning_en}</s></p>}
                        {item.status_reason && <p className="language-note">{item.status_reason}</p>}
                        <div className="listen-row">
                          {language === "zh-Hans" && mandarinVoice && <button className="edit-answer listen-button" type="button" onClick={() => readAloud(`${questions[index]?.text_vendor ?? ""} ${item.readback_vendor}`,"zh-CN")}>🔊 {copy.listen}</button>}
                          {englishVoice && <button className="edit-answer listen-button" type="button" onClick={() => readAloud(`${questions[index]?.text_en ?? ""} ${item.summary_en}`,"en")}>🔊 English</button>}
                        </div>
                      </div>
                      <div className="readback-actions">
                        <button className={`edit-answer ${reviewed.includes(item.question_id) ? "reviewed" : ""}`} type="button" aria-pressed={reviewed.includes(item.question_id)} aria-label={`Confirm read-back for question ${index+1}`} onClick={() => setReviewed(old => old.includes(item.question_id) ? old.filter(id => id !== item.question_id) : [...old,item.question_id])}>✓ {copy.correct}</button>
                        <button className="edit-answer" type="button" aria-label={`Edit question ${index+1}`} onClick={() => beginCorrection(item.question_id)}>✎ {copy.change} <span>Edit</span></button>
                      </div>
                      {item.vendor_original !== null && <div className="owner-note"><small>Owner&apos;s original words</small><span lang={language}>{item.vendor_original}</span>{item.translation_en ? <><small>Machine translation · pending review</small><p lang="en">{item.translation_en}</p></> : <small>Machine translation unavailable — original retained</small>}</div>}
                    </article>
                  ))}
                </div>

                <div className="diner-summary">
                  <h4>FOR THE DINER</h4>
                  {englishVoice && <button className="edit-answer listen-button" type="button" onClick={() => readAloud(summary.items.map(item => item.summary_en).join(" ") + " Not asked: " + summary.not_asked_en.join(", ") + ". This shows what the stall owner said. It does not say the food is safe. Decide using your own allergy plan.","en")}>🔊 Listen in English</button>}
                  {(["confirmed", "uncertain", "not_answered"] as const).map(status => {
                    const listed = summary.items.filter(item => item.status === status);
                    if (!listed.length) return null;
                    return <div className="summary-group" key={status}><h5>{statusLabel[status]}</h5>{listed.map(item => <div key={item.question_id}><p>{item.summary_en}</p>{item.vendor_original !== null && <div className="diner-note"><small>Owner&apos;s original words</small><p lang={language}>{item.vendor_original}</p>{item.translation_en ? <><small>Machine translation · pending review</small><p lang="en">{item.translation_en}</p></> : <small>Machine translation unavailable — original retained</small>}</div>}</div>)}</div>;
                  })}
                  <div className="summary-group not-asked-group"><h5>Not asked</h5><p>{summary.not_asked_en.join(" · ")}</p></div>
                </div>

                <p className="screen-disclaimer">This shows what the stall owner said. It does not say the food is safe. Decide using your own allergy plan.</p>
                <div className="check-actions">
                  <button className="button button-primary demo-submit" type="button" onClick={restartDemo}>
                    Start another conversation <ArrowIcon />
                  </button>
                  <button className="quiet-button" type="button" onClick={() => {stopReading(); setEditingQuestion(null); setScreen("vendor");}}>Back to answers</button>
                </div>
              </section>
            )}
          </div>
          <div className="demo-side-note">
            <span className="demo-side-number">{screen === "setup" ? "01" : screen === "vendor" ? "02" : "03"}</span>
            <p>{screen === "setup" ? "Diner holds the phone" : screen === "vendor" ? "Turn the phone to the stall owner" : "Check the read-back together"}</p>
            <span className="demo-side-rule" />
            <span className="demo-side-caption">AI-ASSISTED COMMUNICATION PROTOTYPE</span>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <BrandMark />
        <p>Ask clearly. Listen carefully. Decide with your own allergy plan.</p>
        <a href="#top">BACK TO TOP ↑</a>
      </footer>
    </div>
  );
}
