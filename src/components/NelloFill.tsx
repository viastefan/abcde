"use client";

import { useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import Iris from "./Iris";
import { useSpeechInput } from "@/lib/useSpeechInput";

/**
 * Nello füllt jede Eingabe aus (Stefan, 26.12.2026, 10:13), wie auf dem iPhone (Views/NelloFill.swift): eine Zeile oben im
 * Formular. Erzählen, die Felder füllen sich, und Nello fragt gezielt nur nach dem, was noch fehlt. Abgeschickt wird
 * immer erst mit der Taste des Formulars. Gelesen wird mit festen Regeln auf unserem Server (lib/nello-form).
 */
export type NelloFields = Record<string, unknown>;
type Ask = { field: string; question: string; options?: { label: string; value: string }[] };
type FormSpec = { id: string; label: string; type: string; options?: string[] };

export const str = (f: NelloFields, k: string): string => (typeof f[k] === "string" ? (f[k] as string) : "");

const Mic = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" stroke="none" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></svg>
);

export default function NelloFill({ topic, title, sub, example, known, form, onFields }: {
  topic: "unfall" | "nachtrag" | "abwesenheit" | "beanstandung" | "material" | "formular";
  /** Die große Frage der Seite: steht frei neben Nello und ersetzt den Seitenkopf. */
  title?: string;
  sub?: string;
  /** Beispielsatz im leeren Feld. */
  example: string;
  /** Was im Formular schon gewählt ist und nicht noch einmal gefragt werden soll. */
  known?: NelloFields;
  form?: FormSpec[];
  onFields: (f: NelloFields) => void;
}) {
  const { t } = useT();
  const [step, setStep] = useState<"zu" | "sagen" | "frage" | "fertig">("zu");
  const [text, setText] = useState("");
  const [ask, setAsk] = useState<Ask | null>(null);
  const [have, setHave] = useState<NelloFields>({});
  const [skipped, setSkipped] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const base = useRef("");
  const box = useRef<HTMLTextAreaElement | null>(null);
  const speech = useSpeechInput({
    onInterim: (x) => setText(`${base.current} ${x}`.trim()),
    onFinal: (x) => { base.current = `${base.current} ${x}`.trim(); setText(base.current); },
  });

  function talk() {
    base.current = text.trim();
    if (speech.supported) speech.start(); else box.current?.focus();
  }

  async function send(words: string, skip?: string) {
    if (busy) return;
    const said = words.trim(), left = skip ? [...skipped, skip] : skipped;
    if (speech.listening) speech.stop();
    setBusy(true); setProblem(""); speech.clearError();
    const res = await fetch("/api/ai/fill", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic, text: said, have: { ...(known || {}), ...have }, asked: said && ask ? ask.field : undefined, skipped: left, form }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    if (!res?.ok || !data?.fields) { setProblem(data?.error || t("nf.failed")); return; }
    setSkipped(left); setHave(data.fields);
    // Was inzwischen schon weitergetippt wurde, bleibt stehen.
    setText((x) => (x.trim() === said ? "" : x)); base.current = "";
    onFields(data.fields);
    const next = data.ask as Ask | null;
    if (next && ask && next.field === ask.field && said) setProblem(t("nf.again"));
    setAsk(next); setStep(next ? "frage" : "fertig");
    if (next) window.setTimeout(() => box.current?.focus({ preventScroll: true }), 60);
  }

  if (step === "zu" || step === "fertig") {
    const done = step === "fertig";
    return (
      <button type="button" className={`nf-start ${title ? "is-frei" : ""}`} disabled={busy} onClick={() => { setProblem(""); if (form && !done) void send(""); else { setAsk(null); setStep("sagen"); window.setTimeout(() => box.current?.focus({ preventScroll: true }), 60); } }}>
        <span className={`nf-mark ${done ? "is-done" : ""}`} aria-hidden>{done ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg> : <Iris size={title ? 52 : 34} tone="farben" />}</span>
        <span className="nf-txt"><b>{done ? t("nf.done") : title || t("nf.title")}</b><span>{done ? t("nf.doneSub") : sub || t(title ? "nf.tell" : "nf.sub")}</span></span>
        <span className="nf-mic"><Mic /></span>
      </button>
    );
  }
  return (
    <div className="nf-box" role="group" aria-label={t("nf.title")}>
      {ask && (
        <div className="nf-ask" key={ask.field}>
          <p>{ask.question}</p>
          <button type="button" onClick={() => void send("", ask.field)} disabled={busy}>{t("nf.skip")}</button>
        </div>
      )}
      {!!ask?.options?.length && <div className="nb-chips nf-chips">{ask.options.map((o) => <button key={o.value} type="button" disabled={busy} onClick={() => void send(o.value)}>{o.label}</button>)}</div>}
      <textarea ref={box} rows={2} value={text} onChange={(e) => { base.current = e.target.value; setText(e.target.value); }} placeholder={ask ? t("nf.answerPh") : example} aria-label={ask ? ask.question : t("nf.title")}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && text.trim()) { e.preventDefault(); void send(text); } }} />
      <div className="nf-row">
        {speech.supported && <button type="button" className={`nf-mic ${speech.listening ? "is-on" : ""}`} onClick={talk} aria-pressed={speech.listening} aria-label={t("nf.speak")}><Mic /></button>}
        <span>{speech.listening ? t("nf.listening") : ""}</span>
        <button type="button" className="nf-go" disabled={busy || !text.trim()} onClick={() => void send(text)}>{busy ? t("nf.reading") : t(ask ? "nf.answer" : "nf.fill")}</button>
      </div>
      {(problem || speech.error) && <p className="nf-err" role="alert">{problem || speech.error}</p>}
    </div>
  );
}
