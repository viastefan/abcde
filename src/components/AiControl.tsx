"use client";

/**
 * KI-Steuerung (Stefan, 13.12.2026): Im Plus-Menü „Mit KI steuern" —
 * in einfachen Sätzen fragen oder steuern. Was die KI darf, hängt am
 * Tarif der Firma (lib/ai/plan.ts, Server entscheidet):
 *   Free  — fragen und nachsehen
 *   Team  — dazu anlegen: Einsätze, Aufgaben, Nachrichten, Plan-Vorschläge
 *   Ultra — dazu den Plan automatisch einteilen
 * Verändernde Schritte laufen nie direkt: Sie stehen als Vorschlag da
 * und werden erst mit „Ausführen" wirksam.
 */
import AiConsent from "./AiConsent";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSpeechInput } from "@/lib/useSpeechInput";
import { useT } from "@/lib/i18n/client";
import Iris from "./Iris";
import type { Show } from "@/lib/ai/show";
import { AnswerBar, Looked, NelloShow, Reveal, Thinking } from "./NelloAnswer";
import { VoiceButton } from "./AvenVoice";

type Msg = {
  role: "user" | "assistant";
  text: string;
  files?: string[];
  /** Karte mit echten Daten; `intro` ist der kurze Satz darüber (fehlt er, steht dort die ganze Antwort). */
  show?: Show;
  intro?: string;
  /** Gerade ausgeführt: jede Zeile bekommt einen Haken. */
  did?: string[];
  /** Wo Nello nachgesehen hat (nur gelesen). */
  saw?: string[];
  /** Eben gekommen: schreibt sich Wort für Wort. */
  live?: boolean;
};
/** Der Satz über der Karte. */
const head = (m: Msg) => (m.did ? "" : m.show ? (m.intro ?? m.text) : m.text);
type Att = { id: number; file: File; name: string; preview?: string };
const MAX_FILE = 2.9 * 1024 * 1024;

const base64 = (f: Blob) =>
  new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] || "");
    r.onerror = () => fail(r.error);
    r.readAsDataURL(f);
  });

/** Bild auf 1600 px und JPEG bringen, damit jedes Handyfoto durchgeht. */
async function imageData(f: File): Promise<string> {
  const bmp = await createImageBitmap(f);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")?.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.82).split(",")[1] || "";
}

type Pending = { id: string; items: { label: string; warnings: string[] }[] };
type PlanInfo = {
  tarif: "free" | "team" | "ultra";
  name: string;
  abilities: string[];
  dailyLimit: number;
  next: { tarif: string; name: string; abilities: string[] } | null;
};

type Action = { label: string; prompt: string; icon: string; tone: string; min: PlanInfo["tarif"]; fill?: boolean; admin?: boolean; worker?: boolean };
const ACTIONS: Action[] = [
  { label: "Wer arbeitet heute?", prompt: "Wer arbeitet heute?", icon: "team", tone: "blue", min: "free" },
  { label: "Offene Aufgaben", prompt: "Welche Aufgaben sind noch offen?", icon: "aufgaben", tone: "yellow", min: "free", admin: true },
  { label: "Stunden im Monat", prompt: "Wie viele Stunden hat das Team diesen Monat?", icon: "uhr", tone: "sky", min: "free", admin: true },
  { label: "Meine Aufgaben heute", prompt: "Welche Aufgaben habe ich heute?", icon: "aufgaben", tone: "yellow", min: "free", worker: true },
  { label: "Meine Stunden", prompt: "Wie viele Stunden habe ich diese Woche gearbeitet?", icon: "uhr", tone: "sky", min: "free", worker: true },
  { label: "Einsatz planen", prompt: "Plane ", icon: "kalender", tone: "coral", min: "team", fill: true, admin: true },
  { label: "Team schreiben", prompt: "Schreib dem Team: ", icon: "chat", tone: "violet", min: "team", fill: true, admin: true },
  { label: "Plan-Vorschläge", prompt: "Mach Plan-Vorschläge für nächste Woche", icon: "kalender", tone: "sand", min: "team", admin: true },
  { label: "Automatisch einteilen", prompt: "Teile nächste Woche automatisch ein", icon: "freigabe", tone: "blue", min: "ultra", admin: true },
  { label: "Meine nächste Schicht", prompt: "Wann ist meine nächste Schicht?", icon: "sanduhr", tone: "coral", min: "free", worker: true },
];

export default function AiControl({ isAdmin, initial, draft, dock = false }: { /** Satz, der im Feld bereitsteht. */ draft?: string; isAdmin: boolean; /** Feste Spalte am Desktop (AvenDock). */ dock?: boolean; /** Satz aus dem Eingabefeld unten — wird gleich gefragt. */ initial?: string }) {
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [model, setModel] = useState<boolean | null>(null);
  const [text, setText] = useState(draft || "");
  const [busy, setBusy] = useState(false);
  const { t, lang } = useT();
  const [log, setLog] = useState<Msg[]>([]);
  const [atts, setAtts] = useState<Att[]>([]);
  const [drag, setDrag] = useState(false);
  const pickRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const reply = log.length > 0;
  const [pending, setPending] = useState<Pending | null>(null);
  const [note, setNote] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  /** Laufende Frage: lässt sich anhalten. Eine bestätigte Änderung nicht. */
  const haltRef = useRef<AbortController | null>(null);
  const [askOk, setAskOk] = useState(false);

  useEffect(() => {
    fetch("/api/ai/ask", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.plan) setPlan(d.plan);
        setModel(Boolean(d?.model));
        let later = false;
        try { later = localStorage.getItem("schifta-ai-later") === "1"; } catch { /* Privatmodus */ }
        setAskOk(Boolean(d?.askConsent) && !later);
      })
      .catch(() => setModel(false));
  }, []);

  // Satz aus dem Eingabefeld unten (AppComposer): sofort fragen.
  const askedInitial = useRef(false);
  useEffect(() => {
    if (!initial || askedInitial.current || model === null) return;
    askedInitial.current = true;
    setText(initial);
    void ask(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial, model]);

  const speechBase = useRef("");
  const join = (base: string, add: string) => (base.trim() ? `${base.replace(/\s+$/, "")} ${add}` : add);
  const speech = useSpeechInput({
    onInterim: (t) => setText(join(speechBase.current, t)),
    onFinal: (t) => {
      const next = join(speechBase.current, t);
      speechBase.current = next;
      setText(next);
    },
  });

  useEffect(() => {
    if (log.length) requestAnimationFrame(() => endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" }));
  }, [log, pending, busy]);

  function attach(list: FileList | File[] | null) {
    const files = Array.from(list || []);
    setNote("");
    for (const f of files) {
      const image = f.type.startsWith("image/");
      if (!image && f.size > MAX_FILE) {
        setNote(t("av.tooBig", { name: f.name }));
        continue;
      }
      setAtts((a) => (a.length >= 10 ? a : [...a, { id: Date.now() + Math.random(), file: f, name: f.name, preview: image ? URL.createObjectURL(f) : undefined }]));
    }
  }
  const drop = (id: number) => setAtts((a) => a.filter((x) => x.id !== id));

  /** Anhänge ohne Umweg in die geprüfte Übernahme geben (nur Leitung). */
  function takeOver(files?: File[]) {
    window.dispatchEvent(new CustomEvent("schifta:open-import", { detail: { files } }));
    setAtts([]);
  }

  async function ask(value = text.trim()) {
    const files = atts;
    const say = value || (files.length ? t("av.what") : "");
    if (!say || busy) return;
    const halt = new AbortController();
    haltRef.current = halt;
    setBusy(true);
    setNote("");
    const old = pending;
    setPending(null);
    if (old) void fetch("/api/ai/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cancel: true, pendingId: old.id }) }).catch(() => null);
    const history = log.slice(-12).map(({ role, text: x }) => ({ role, text: x }));
    setLog((l) => [...l, { role: "user", text: say, files: files.map((f) => f.name) }]);
    setText("");
    setAtts([]);
    const images: { mediaType: string; data: string }[] = [];
    const docs: { name: string; data: string }[] = [];
    for (const a of files.slice(0, 3)) {
      try {
        if (a.file.type.startsWith("image/")) images.push({ mediaType: "image/jpeg", data: await imageData(a.file) });
        else if (a.file.type === "application/pdf" || /\.pdf$/i.test(a.name)) images.push({ mediaType: "application/pdf", data: await base64(a.file) });
        else docs.push({ name: a.name, data: await base64(a.file) });
      } catch {
        /* unlesbare Datei: die Frage geht trotzdem raus */
      }
    }
    const res = await fetch("/api/ai/ask", {
      method: "POST",
      signal: halt.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: say, history, ...(images.length ? { images } : {}), ...(docs.length ? { files: docs } : {}) }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    haltRef.current = null;
    setBusy(false);
    if (data?.plan) setPlan(data.plan);
    if (!res?.ok || !data) {
      setLog((l) => l.slice(0, -1));
      setText(say);
      setAtts(files);
      setNote(halt.signal.aborted ? "" : data?.error || t("sd.failed"));
      return;
    }
    if (data.mode === "regeln") setModel(false);
    if (typeof data.reply === "string" && data.reply) setLog((l) => [...l, { role: "assistant", text: data.reply, intro: data.intro, show: data.show, live: true, ...(lang === "de" && data.mode === "ki" && Array.isArray(data.actions) && data.actions.length ? { saw: data.actions as string[] } : {}) }]);
    if (typeof data.pendingId === "string" && Array.isArray(data.pending) && data.pending.length) setPending({ id: data.pendingId, items: data.pending });
  }

  async function confirm() {
    if (!pending || busy) return;
    setBusy(true);
    const res = await fetch("/api/ai/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: true, pendingId: pending.id }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    setPending(null);
    setText("");
    if (!res?.ok) setNote(data?.error || t("sd.failed"));
    else {
      setLog((l) => [...l, { role: "assistant", text: data?.reply || t("sd.saved"), live: true, ...(data?.actions?.length && !data?.failed?.length ? { did: data.actions as string[] } : {}) }]);
      window.dispatchEvent(new Event("schifta:shifts-changed"));
    }
  }

  const tarif = plan?.tarif || "free";
  const rank = { free: 0, team: 1, ultra: 2 } as const;
  const actions = ACTIONS.filter((a) => (isAdmin ? !a.worker : !a.admin));

  // Ab zehn Nachrichten wird aus dem Blatt eine eigene Seite (Stefan, 15.12.2026).
  const page = !dock && log.length >= 10;
  const start = !reply && !pending;
  const reset = () => { setLog([]); setPending(null); setNote(""); };
  const pick = (a: Action) => {
    if (!a.fill) { void ask(a.prompt); return; }
    setText(a.prompt);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) { el.focus(); el.setSelectionRange(a.prompt.length, a.prompt.length); }
    });
  };
  // Womit es weitergehen kann: echte Vorschläge, die in diesem Gespräch noch nicht dran waren und im Tarif enthalten sind.
  const asked = new Set(log.filter((m) => m.role === "user").map((m) => m.text));
  const next = reply && !busy && !pending && !text.trim() && !atts.length ? actions.filter((a) => rank[a.min] <= rank[tarif] && !asked.has(a.prompt)).slice(0, 4) : [];

  // Das Feld wächst mit dem Text, bis sechs Zeilen.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(152, el.scrollHeight)}px`;
  }, [text, page]);

  const view = (
    <div
      className={`nlo ${drag ? "is-drag" : ""} ${page ? "is-page" : ""} ${reply ? "is-talk" : ""} ${dock ? "is-dock" : ""} ${busy ? "is-busy" : ""}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDrag(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false); }}
      onDrop={(e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); setDrag(false); attach(e.dataTransfer.files); }}
      onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); attach(e.clipboardData.files); } }}
    >
      <i className="nl-licht" aria-hidden />
      {drag && <div className="nl-drop">{t("av.drop")}</div>}
      {(dock || page || !start) && (
        <header className="nl-kopf">
          <b>Nello</b>
          {plan && <span className={`nl-plan is-${tarif}`}>{plan.name}</span>}
          {reply && !busy && (
            <button type="button" onClick={reset} aria-label={t("av.new")} title={t("av.new")}>
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 13v5a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18V7a2.5 2.5 0 0 1 2.5-2.5H11M18.3 3.7a1.8 1.8 0 0 1 2.5 2.5L13 14l-3.5 1 1-3.5z" /></svg>
            </button>
          )}
        </header>
      )}

      <div className="nl-mitte">
        {start && (
          <div className="nl-hallo">
            <Iris size={dock ? 116 : 108} state="idle" />
            <h2>{t("av.ask")}</h2>
            <p>{t(model === false ? "av.subShort" : "av.sub")}</p>
          </div>
        )}
        {askOk && (
          <AiConsent
            onDone={(yes) => {
              setAskOk(false);
              if (yes) setModel(true);
              else try { localStorage.setItem("schifta-ai-later", "1"); } catch { /* Privatmodus */ }
            }}
          />
        )}
        {start && (
          <div className="nl-wahl">
            {actions.map((a, i) => (
              <button key={a.label} type="button" style={{ ["--i" as string]: i }} onClick={() => pick(a)} disabled={busy}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/icons3d/${a.icon}.png`} alt="" aria-hidden />
                <span>{a.label}</span>
                {rank[a.min] > rank[tarif] && <em>{a.min === "ultra" ? "Ultra" : "Plus"}</em>}
              </button>
            ))}
            {isAdmin && atts.length === 0 && (
              <button type="button" className="is-breit" style={{ ["--i" as string]: actions.length }} onClick={() => takeOver()}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons3d/dokumente.png" alt="" aria-hidden />
                <span>{t("av.move")}<small>{t("av.takeLine")}</small></span>
              </button>
            )}
          </div>
        )}
        {plan && isAdmin && start && !dock && (
          <p className="nl-tarif">
            {plan.name}: {plan.abilities.join(", ")}.
            {plan.next ? ` Mit ${plan.next.name}: ${plan.next.abilities.join(", ").replace(/^./, (c) => c.toLowerCase())}.` : ""}
          </p>
        )}

        {reply && (
          <div className="nl-log" aria-live="polite">
            {log.map((m, i) => m.role === "user" ? (
              <div key={i} className="nl-ich">
                {m.files?.map((n, k) => <span key={k}>{n}</span>)}
                <p>{m.text}</p>
              </div>
            ) : (
              <div key={i} className="nl-er">
                {head(m) && <Reveal text={head(m)} live={Boolean(m.live) && i === log.length - 1} />}
                {m.show && <NelloShow show={m.show} />}
                {m.did && <ul className="nd" aria-label={t("av.did")}>{m.did.map((d, k) => <li key={k}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>{d}</li>)}</ul>}
                {m.saw && <Looked steps={m.saw} />}
                {!busy && i === log.length - 1 && !pending && <AnswerBar question={log[i - 1]?.role === "user" ? log[i - 1].text : ""} answer={m.text} onAgain={!m.did && log[i - 1]?.role === "user" && !log[i - 1].files?.length ? () => void ask(log[i - 1].text) : undefined} />}
              </div>
            ))}
            {busy && <Thinking />}
          </div>
        )}
        {pending && pending.items.length > 0 && (
          <div className="np" role="group" aria-label={t("av.doQ")}>
            <h3>{t("av.doQ")}</h3>
            <ul>
              {pending.items.map((a, i) => (
                <li key={i}>
                  <i aria-hidden>{i + 1}</i>
                  <span>{a.label}{a.warnings.map((w) => <small key={w}>{w}</small>)}</span>
                </li>
              ))}
            </ul>
            <div>
              <button
                type="button"
                onClick={() => {
                  void fetch("/api/ai/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cancel: true, pendingId: pending.id }) }).catch(() => null);
                  setPending(null);
                }}
                disabled={busy}
              >
                {t("av.doNo")}
              </button>
              <button type="button" className="is-go" onClick={() => void confirm()} disabled={busy}>{t(pending.items.some((a) => a.warnings.length) ? "av.doAnyway" : "av.doYes")}</button>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="nl-fuss">
        {next.length > 0 && (
          <div className="nl-next" data-hscroll>
            {next.map((a) => <button key={a.label} type="button" onClick={() => pick(a)}>{a.label}</button>)}
          </div>
        )}
        {note && <p className="nl-note" role="alert">{note}</p>}
        <div className="nl-feld" onClick={(e) => { if (e.target === e.currentTarget) inputRef.current?.focus(); }}>
          {atts.length > 0 && (
            <div className="nl-atts">
              {atts.map((a) => (
                <span key={a.id} className={a.preview ? "is-img" : ""}>
                  {a.preview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={a.preview} alt={a.name} />
                  ) : (
                    <b>{a.name}</b>
                  )}
                  <button type="button" onClick={() => drop(a.id)} aria-label={t("av.remove", { name: a.name })}>
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
                  </button>
                </span>
              ))}
              {isAdmin && <button type="button" className="nl-take" onClick={() => takeOver(atts.map((a) => a.file))}>{t("av.take")}</button>}
            </div>
          )}
          <textarea
            data-own-grow=""
            ref={inputRef}
            value={text}
            rows={1}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void ask();
              }
            }}
            placeholder={t("av.place")}
            aria-label={t("av.place")}
          />
          <div className="nl-tasten">
            <input ref={pickRef} type="file" multiple accept="image/*,application/pdf,.pdf,.csv,.tsv,.txt,.xlsx,.ics" className="hidden" onChange={(e) => { attach(e.target.files); e.currentTarget.value = ""; }} />
            <button type="button" onClick={() => pickRef.current?.click()} disabled={busy} aria-label={t("av.attach")} title={t("av.attach")}>
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
            </button>
            <i />
            {speech.supported && !busy && (
              <button
                type="button"
                onClick={() => {
                  if (speech.listening) return speech.stop();
                  speechBase.current = text;
                  speech.start();
                }}
                aria-label={speech.listening ? "Aufnahme stoppen" : "Sprechen"}
                aria-pressed={speech.listening}
                className={speech.listening ? "is-on" : ""}
              >
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <rect x="9" y="3" width="6" height="11" rx="3" />
                  <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
                </svg>
              </button>
            )}
            {busy ? (
              <button type="button" className="is-go" onClick={() => haltRef.current?.abort()} disabled={!haltRef.current} aria-label={t("av.stop")} title={t("av.stop")}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden><rect x="4" y="4" width="16" height="16" rx="4" /></svg>
              </button>
            ) : text.trim() || atts.length > 0 || speech.listening ? (
              <button type="button" className="is-go" onClick={() => void ask()} disabled={!text.trim() && !atts.length} aria-label="Senden">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M12 19V5M5 12l7-7 7 7" />
                </svg>
              </button>
            ) : <VoiceButton className="is-go" />}
          </div>
        </div>
      </div>
    </div>
  );
  return page && typeof document !== "undefined" ? (
    createPortal(
      <div className="nl-voll">
        <button type="button" className="nl-zu" onClick={() => { reset(); window.dispatchEvent(new Event("schifta:close-create")); }} aria-label={t("common.close")}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        {view}
      </div>,
      document.body,
    )
  ) : view;
}
