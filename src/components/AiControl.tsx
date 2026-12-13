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

type PendingAction = { tool: string; input: Record<string, unknown> };
type PlanInfo = {
  tarif: "free" | "team" | "ultra";
  name: string;
  abilities: string[];
  dailyLimit: number;
  next: { tarif: string; name: string; abilities: string[] } | null;
};

const TOOL_LABEL: Record<string, string> = {
  schifta_schedule_create: "Einsatz anlegen",
  schifta_task_create: "Aufgabe anlegen",
  schifta_chat_send: "Nachricht senden",
  schifta_report_create: "Bericht erstellen",
  schifta_plan_propose: "Plan-Vorschläge erstellen",
  schifta_plan_auto: "Plan automatisch einteilen",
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

function describeAction(a: PendingAction): string {
  const label = TOOL_LABEL[a.tool] || a.tool.replace(/^schifta_/, "").replaceAll("_", " ");
  const inp = a.input || {};
  const bits: string[] = [];
  for (const key of ["title", "forEmail", "date", "startTime", "from", "to", "text", "message"]) {
    const v = inp[key];
    if (typeof v === "string" && v.trim()) bits.push(v.length > 42 ? `${v.slice(0, 42)}…` : v);
  }
  return bits.length ? `${label}: ${bits.join(", ")}` : label;
}

export default function AiControl({ isAdmin, initial }: { isAdmin: boolean; /** Satz aus dem Eingabefeld unten — wird gleich gefragt. */ initial?: string }) {
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [model, setModel] = useState<boolean | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState("");
  const [pending, setPending] = useState<PendingAction[] | null>(null);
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
    if (model) void ask(initial);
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
    if (data.mode === "regeln") {
      setModel(false);
      return;
    }
    setReply(typeof data.reply === "string" ? data.reply : "");
    if (Array.isArray(data.pendingActions) && data.pendingActions.length) setPending(data.pendingActions);
    else setText("");
  }

  async function confirm() {
    if (!pending || busy) return;
    setBusy(true);
    const res = await fetch("/api/ai/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: true, pendingActions: pending }),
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
  const examples = (isAdmin ? EXAMPLES[tarif] : EXAMPLES.free).slice(0, 3);

  if (model === false) {
    return (
      <div className="rounded-2xl bg-fill px-4 py-4">
        <p className="text-[15.5px] font-bold tracking-tight">KI noch nicht verbunden</p>
        <p className="mt-1 text-[14px] font-medium leading-snug text-soft">
          {isAdmin
            ? "Hinterlege in den Einstellungen unter „Verbinde deine KI“ einen Schlüssel — dann steuerst du hier Plan, Aufgaben und Team in einfachen Sätzen."
            : "Sobald deine Firma die KI verbunden hat, kannst du hier in einfachen Sätzen fragen."}
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="rounded-[22px] bg-fill p-2 pl-4 focus-within:ring-1 focus-within:ring-ink/25">
        <textarea
          ref={inputRef}
          value={text}
          rows={2}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void ask();
            }
          }}
          placeholder="Was soll passieren?"
          aria-label="KI fragen oder steuern"
          className="block w-full resize-none bg-transparent pr-2 pt-1.5 text-base font-medium leading-snug outline-none placeholder:text-faint"
        />
        <div className="mt-1 flex items-center justify-end gap-1.5">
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
              className={`grid h-9 w-9 place-items-center rounded-full transition ${
                speech.listening ? "bg-danger text-white" : "text-soft hover:bg-white/70 hover:text-ink"
              }`}
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
              </svg>
            </button>
          )}
          <button
            type="button"
            onClick={() => void ask()}
            disabled={busy || !text.trim()}
            aria-label="Senden"
            className="grid h-9 w-9 place-items-center rounded-full bg-ink text-paper transition hover:opacity-85 disabled:opacity-30"
          >
            {busy ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-paper/30 border-t-paper" aria-hidden />
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12 19V5M5 12l7-7 7 7" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {!reply && !pending && (
        <div className="mt-3 flex flex-col gap-1.5">
          {examples.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => {
                setText(ex);
                inputRef.current?.focus();
              }}
              className="rounded-2xl px-4 py-2.5 text-left text-[14px] font-medium text-soft transition hover:bg-fill hover:text-ink"
            >
              {ex}
            </button>
          ))}
        </div>
      )}

      {reply && (
        <p className="mt-3 whitespace-pre-wrap rounded-2xl bg-fill px-4 py-3 text-[15px] font-medium leading-[1.5]">{reply}</p>
      )}

      {pending && pending.length > 0 && (
        <div className="mt-3 rounded-2xl bg-fill px-4 py-3.5">
          <ul className="flex flex-col gap-1">
            {pending.map((a, i) => (
              <li key={i} className="text-[14.5px] font-semibold leading-snug">
                {describeAction(a)}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => void confirm()}
              disabled={busy}
              className="h-10 rounded-full bg-ink px-5 text-[14px] font-bold text-paper transition hover:opacity-85 disabled:opacity-50"
            >
              Ausführen
            </button>
            <button
              type="button"
              onClick={() => setPending(null)}
              disabled={busy}
              className="h-10 rounded-full px-4 text-[14px] font-semibold text-soft transition hover:text-ink disabled:opacity-50"
            >
              Abbrechen
            </button>
          </div>
        </div>
      )}

      {note && <p className="mt-3 text-[13.5px] font-semibold text-danger">{note}</p>}

      {plan && isAdmin && (
        <p className="mt-5 text-[13px] font-medium leading-snug text-faint">
          {plan.name}: {plan.abilities.join(", ")}.
          {plan.next ? ` Mit ${plan.next.name}: ${plan.next.abilities.join(", ").replace(/^./, (c) => c.toLowerCase())}.` : ""}
        </p>
      )}
    </div>
  );
}
