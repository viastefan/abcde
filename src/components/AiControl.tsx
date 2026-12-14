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
import { useEffect, useRef, useState } from "react";
import { useSpeechInput } from "@/lib/useSpeechInput";
import Iris from "./Iris";

type Pending = { id: string; items: { label: string; warnings: string[] }[] };
type PlanInfo = {
  tarif: "free" | "team" | "ultra";
  name: string;
  abilities: string[];
  dailyLimit: number;
  next: { tarif: string; name: string; abilities: string[] } | null;
};

const EXAMPLES: Record<PlanInfo["tarif"], string[]> = {
  free: ["Wer arbeitet heute?", "Welche Aufgaben sind noch offen?", "Wie viele Stunden hat das Team diesen Monat?"],
  team: [
    "Plane Maria morgen 8 bis 12 Uhr im Büro am Stadtpark ein",
    "Schreib dem Team: Morgen bitte Schlüssel abholen",
    "Mach Plan-Vorschläge für nächste Woche",
  ],
  ultra: ["Teile nächste Woche automatisch ein", "Wer arbeitet heute?", "Plane den Rest des Monats"],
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
  { label: "Plan-Vorschläge", prompt: "Mach Plan-Vorschläge für nächste Woche", icon: "zauber", tone: "sand", min: "team", admin: true },
  { label: "Automatisch einteilen", prompt: "Teile nächste Woche automatisch ein", icon: "freigabe", tone: "blue", min: "ultra", admin: true },
  { label: "Meine nächste Schicht", prompt: "Wann ist meine nächste Schicht?", icon: "sanduhr", tone: "coral", min: "free", worker: true },
];

export default function AiControl({ isAdmin, initial }: { isAdmin: boolean; /** Satz aus dem Eingabefeld unten — wird gleich gefragt. */ initial?: string }) {
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [model, setModel] = useState<boolean | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [note, setNote] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    fetch("/api/ai/ask", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.plan) setPlan(d.plan);
        setModel(Boolean(d?.model));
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

  async function ask(value = text.trim()) {
    if (!value || busy) return;
    setBusy(true);
    setNote("");
    setPending(null);
    setReply("");
    const res = await fetch("/api/ai/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: value }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    if (data?.plan) setPlan(data.plan);
    if (!res?.ok || !data) {
      setNote(data?.error || "Das hat nicht geklappt — bitte noch einmal.");
      return;
    }
    if (data.mode === "regeln") setModel(false);
    setReply(typeof data.reply === "string" ? data.reply : "");
    if (typeof data.pendingId === "string" && Array.isArray(data.pending) && data.pending.length) {
      setPending({ id: data.pendingId, items: data.pending });
    } else setText("");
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
    if (!res?.ok) setNote(data?.error || "Das hat nicht geklappt — bitte noch einmal.");
    else {
      setReply(data?.reply || "Ausgeführt.");
      window.dispatchEvent(new Event("schifta:shifts-changed"));
    }
  }

  const tarif = plan?.tarif || "free";
  const rank = { free: 0, team: 1, ultra: 2 } as const;
  const actions = ACTIONS.filter((a) => (isAdmin ? !a.worker : !a.admin));
  const examples = (isAdmin ? EXAMPLES[tarif] : ["Wann ist meine nächste Schicht?", "Welche Aufgaben habe ich heute?", "Wie viele Stunden habe ich diese Woche gearbeitet?"]).slice(0, 3);

  return (
    <div className="aik">
      {/* KI-Space (Stefan, 13.12.2026): alles, was Iris kann, an einem
          Ort — farbige Kacheln mit echten Icons, ein Feld, klare Tasten. */}
      <div className="aik-hero">
        <Iris size={reply ? 56 : 84} tone="farben" state={busy ? "thinking" : "idle"} />
        {plan && <span className={`aik-plan aik-plan-${tarif}`}>{plan.name}</span>}
      </div>
      <h2 className="aik-h2">
        {busy ? "Iris denkt …" : "Was soll Iris tun?"}{" "}
        <span className="aik-h2-dim">{model === false ? "Kurze, klare Befehle." : "Fragen, planen, schreiben."}</span>
      </h2>

      {!reply && !pending && (
        <div className="aik-grid">
          {actions.map((a, i) => {
            const locked = rank[a.min] > rank[tarif];
            return (
              <button
                key={a.label}
                type="button"
                style={{ ["--i" as string]: i }}
                onClick={() => {
                  if (a.fill) {
                    setText(a.prompt);
                    requestAnimationFrame(() => {
                      const el = inputRef.current;
                      if (el) { el.focus(); el.setSelectionRange(a.prompt.length, a.prompt.length); }
                    });
                  } else void ask(a.prompt);
                }}
                disabled={busy}
                className={`aik-tile aik-${a.tone}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/icons3d/${a.icon}.png`} alt="" aria-hidden className="aik-ic" />
                <span className="aik-tl">{a.label}</span>
                {locked && <span className="aik-lock">{a.min === "ultra" ? "Ultra" : "Plus"}</span>}
              </button>
            );
          })}
        </div>
      )}

      <div className={`aik-box ${text.trim() ? "has-text" : ""}`}>
        <textarea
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
          placeholder={examples[0] ? examples[0] : "Was soll passieren?"}
          aria-label="KI fragen oder steuern"
          className="aik-ta"
        />
        <div className="aik-keys">
          {speech.supported && (
            <button
              type="button"
              onClick={() => {
                if (speech.listening) return speech.stop();
                speechBase.current = text;
                speech.start();
              }}
              aria-label={speech.listening ? "Aufnahme stoppen" : "Sprechen"}
              aria-pressed={speech.listening}
              className={`aik-mic ${speech.listening ? "is-on" : ""}`}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
              </svg>
            </button>
          )}
          <button type="button" onClick={() => void ask()} disabled={busy || !text.trim()} aria-label="Senden" className="aik-send">
            {busy ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12 19V5M5 12l7-7 7 7" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {reply && (
        <div className="aik-reply">
          <Iris size={26} tone="farben" state="idle" />
          <p className="min-w-0 flex-1 whitespace-pre-wrap">{reply}</p>
          <button type="button" onClick={() => { setReply(""); setText(""); }} className="aik-again">Neu fragen</button>
        </div>
      )}

      {pending && pending.items.length > 0 && (
        <div className="aik-pend">
          <ul className="flex flex-col gap-1.5">
            {pending.items.map((a, i) => (
              <li key={i} className="text-[14.5px] font-semibold leading-snug">
                {a.label}
                {a.warnings.map((w) => (
                  <span key={w} className="mt-1 block rounded-xl bg-primary-faint px-2.5 py-1.5 text-[14px] font-semibold text-ink">
                    {w}
                  </span>
                ))}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => void confirm()}
              disabled={busy}
              className="h-11 rounded-full bg-ink px-6 text-[15px] font-bold text-paper transition active:scale-95 disabled:opacity-50"
            >
              Ausführen
            </button>
            <button
              type="button"
              onClick={() => {
                void fetch("/api/ai/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cancel: true, pendingId: pending.id }) }).catch(() => null);
                setPending(null);
              }}
              disabled={busy}
              className="h-11 rounded-full px-4 text-[15px] font-semibold text-soft transition hover:text-ink disabled:opacity-50"
            >
              Abbrechen
            </button>
          </div>
        </div>
      )}

      {note && <p className="mt-3 text-[14px] font-semibold text-danger">{note}</p>}

      {plan && isAdmin && !reply && !pending && (
        <p className="aik-foot">
          {plan.name}: {plan.abilities.join(", ")}.
          {plan.next ? ` Mit ${plan.next.name}: ${plan.next.abilities.join(", ").replace(/^./, (c) => c.toLowerCase())}.` : ""}
        </p>
      )}
    </div>
  );
}
