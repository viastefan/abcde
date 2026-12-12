"use client";

/**
 * GEPARKT (Stefan, 12.12.2026, 11:15 Uhr): Das KI-Eingabefeld am
 * unteren Rand der Einstellungen ist entfernt — diese Komponente
 * wird nirgends mehr gerendert und bleibt nur als geparkte Strecke
 * im Code (wie der AiComposer). /api/ai/ask bleibt bestehen.
 *
 * KI-Eingabe in den Einstellungen (Stefan, 11.12.2026, 19:26 Uhr):
 * Das Eingabefeld sitzt jetzt HIER — ganz flach, alles sauber in
 * einer Zeile (Feld + Senden), unten in den Einstellungen. Es nutzt
 * dieselbe echte KI-Strecke wie der frühere Composer (/api/ai/ask):
 * Fragen werden mit echten Daten beantwortet; verändernde Aktionen
 * laufen NIE direkt, sondern kommen als Vorschlag zurück und werden
 * erst nach „Ausführen" wirksam (Bestätigungslogik, Festag-Muster).
 * Ohne hinterlegten Schlüssel antwortet die Strecke ehrlich mit dem
 * Regeln-Modus.
 */
import { useRef, useState } from "react";
import { useSpeechInput } from "@/lib/useSpeechInput";

type PendingAction = { tool: string; input: Record<string, unknown> };

const TOOL_LABEL: Record<string, string> = {
  schifta_schedule_create: "Einsatz anlegen",
  schifta_task_create: "Aufgabe anlegen",
  schifta_chat_send: "Chat-Nachricht senden",
  schifta_report_create: "Bericht erstellen",
};

function describeAction(a: PendingAction): string {
  const label = TOOL_LABEL[a.tool] || a.tool.replace(/^schifta_/, "").replaceAll("_", " ");
  const bits: string[] = [];
  const inp = a.input || {};
  for (const key of ["title", "date", "startTime", "userEmail", "email", "message", "text"]) {
    const v = inp[key];
    if (typeof v === "string" && v.trim()) bits.push(v.length > 42 ? `${v.slice(0, 42)}…` : v);
  }
  return bits.length ? `${label}: ${bits.join(" · ")}` : label;
}

export default function SettingsAiInput() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState("");
  const [pending, setPending] = useState<PendingAction[] | null>(null);
  const [note, setNote] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Spracheingabe Ende-zu-Ende (#128): Das Transkript läuft live ins
  // Feld (Zwischenergebnisse) und bleibt als Text stehen — Senden
  // läuft danach wie gehabt über den Pfeil oder Enter. Basis ist der
  // Feldinhalt beim Start, damit Diktat an vorhandenen Text anhängt.
  const speechBase = useRef("");
  const joinSpeech = (base: string, add: string) =>
    base.trim() ? `${base.replace(/\s+$/, "")} ${add}` : add;
  const speech = useSpeechInput({
    onInterim: (t) => setText(joinSpeech(speechBase.current, t)),
    onFinal: (t) => {
      const next = joinSpeech(speechBase.current, t);
      speechBase.current = next;
      setText(next);
      inputRef.current?.focus();
    },
  });

  function toggleSpeech() {
    if (speech.listening) {
      speech.stop();
      return;
    }
    setNote("");
    speechBase.current = text;
    speech.start();
  }

  async function ask() {
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    setNote("");
    setPending(null);
    const res = await fetch("/api/ai/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: value }),
    }).catch(() => null);
    const data = res?.ok ? await res.json().catch(() => null) : null;
    setBusy(false);
    if (!data) {
      setNote("Das hat nicht geklappt — bitte noch einmal.");
      return;
    }
    if (data.mode === "regeln") {
      setReply("");
      setNote("Für die KI-Steuerung fehlt ein hinterlegter Schlüssel — oben unter „Verbinde deine KI“ eintragen.");
      return;
    }
    setReply(typeof data.reply === "string" ? data.reply : "");
    if (Array.isArray(data.pendingActions) && data.pendingActions.length) {
      setPending(data.pendingActions as PendingAction[]);
    } else {
      setText("");
    }
  }

  async function confirm() {
    if (!pending || busy) return;
    setBusy(true);
    const res = await fetch("/api/ai/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: true, pendingActions: pending }),
    }).catch(() => null);
    const data = res?.ok ? await res.json().catch(() => null) : null;
    setBusy(false);
    setPending(null);
    setText("");
    setReply(data?.reply || "Ausgeführt.");
  }

  return (
    <section className="mt-8" aria-label="Claude fragen">
      <div className="flex items-center gap-2 rounded-full bg-fill p-1.5 pl-4">
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void ask();
          }}
          placeholder="Claude fragen oder steuern …"
          aria-label="Claude fragen oder steuern"
          className="min-w-0 flex-1 bg-transparent text-[15px] font-medium outline-none placeholder:text-faint"
        />
        <button
          type="button"
          onClick={toggleSpeech}
          aria-label={speech.listening ? "Aufnahme stoppen" : "Spracheingabe"}
          title={speech.listening ? "Aufnahme stoppen" : "Sprechen statt tippen"}
          aria-pressed={speech.listening}
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full transition ${
            speech.listening
              ? "animate-pulse bg-danger text-white"
              : "bg-white/70 text-soft hover:bg-white hover:text-ink"
          }`}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
          </svg>
        </button>
        <button
          type="button"
          onClick={() => void ask()}
          disabled={busy || !text.trim()}
          aria-label="Senden"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary text-white transition hover:bg-primary/85 disabled:opacity-40"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
        </button>
      </div>
      {reply && (
        <p className="mt-3 whitespace-pre-wrap rounded-panel bg-fill px-4 py-3 text-[14.5px] font-medium leading-[1.5]">{reply}</p>
      )}
      {pending && pending.length > 0 && (
        <div className="mt-3 rounded-panel bg-primary-faint px-4 py-3">
          <p className="text-[13px] font-bold text-primary">Vorschlag — erst nach deiner Bestätigung:</p>
          <ul className="mt-1.5 flex flex-col gap-1">
            {pending.map((a, i) => (
              <li key={i} className="text-[14px] font-semibold">
                {describeAction(a)}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => void confirm()}
              disabled={busy}
              className="rounded-full bg-primary px-5 py-2 text-[13.5px] font-bold text-white transition hover:bg-primary/85 disabled:opacity-50"
            >
              Ausführen
            </button>
            <button
              type="button"
              onClick={() => setPending(null)}
              disabled={busy}
              className="rounded-full bg-white/70 px-5 py-2 text-[13.5px] font-semibold transition hover:bg-white disabled:opacity-50"
            >
              Abbrechen
            </button>
          </div>
        </div>
      )}
      {speech.listening && (
        <p className="mt-2.5 text-[13.5px] font-semibold text-danger">Ich höre zu — sprich jetzt, tippe zum Stoppen noch einmal aufs Mikrofon.</p>
      )}
      {speech.error && <p className="mt-2.5 text-[13.5px] font-semibold text-warn">{speech.error}</p>}
      {note && <p className="mt-2.5 text-[13.5px] font-semibold text-warn">{note}</p>}
    </section>
  );
}
