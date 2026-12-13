"use client";

/**
 * „Plan mit KI erstellen" (Stefan, 13.12.2026) — wiederverwendbare Taste.
 *
 *   <PlanWithAi />                       Startseite: Objekte ohne Plan
 *   <PlanWithAi siteId={site.id} />      Objekt-Akte: genau dieses Objekt
 *   <PlanWithAi variant="card" />        großer Anfangs-Container
 *
 * Plus/Ultra (Admin): Zeitraum wählen → Entwurf (Server rechnet aus
 * Objekten, Team, Verfügbarkeiten, Abwesenheiten, Arbeitstagen; die KI
 * wählt unter geprüften Kandidaten) → Vorschau mit Person je Einsatz →
 * „Übernehmen" legt echte Einsätze an → „An das Team senden" verteilt.
 * Free: dieselbe Taste zeigt ehrlich „ab Plus" und öffnet die Preise.
 * Mitarbeitende sehen die Taste nicht.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import Iris from "./Iris";
import PreiseSheet from "./PreiseSheet";
import Sheet from "./Sheet";
import { TimeInput } from "./TimeField";

type Candidate = { email: string; name: string; score: number; reasons: string[] };
type Slot = {
  id: string;
  siteId?: string;
  siteName: string;
  date: string;
  startTime: string;
  endTime: string;
  source: "bedarf" | "verlauf" | "vorgabe";
  email?: string;
  name?: string;
  why?: string;
  candidates: Candidate[];
};
type Draft = { id: string; from: string; to: string; slots: Slot[]; summary: string; mode: "ki" | "regeln" };
type Status = {
  isAdmin: boolean;
  eligible: boolean;
  tarifName: string;
  needs: { tarif: string; name: string } | null;
  model: boolean;
  sites: { id: string; name: string }[];
  withoutPlan: { id: string; name: string }[];
  workdays: number[];
};

const WD = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const WD_LONG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function weekday(date: string) {
  return (new Date(`${date}T12:00:00`).getDay() + 6) % 7;
}
function dayLabel(date: string) {
  const [, m, d] = date.split("-");
  return `${WD_LONG[weekday(date)]}, ${Number(d)}.${Number(m)}.`;
}
function short(date: string) {
  const [, m, d] = date.split("-");
  return `${Number(d)}.${Number(m)}.`;
}

export const PLAN_CHANGED_EVENT = "schifta:plan-changed";

export default function PlanWithAi({
  siteId,
  variant = "button",
  className = "",
}: {
  /** Nur dieses Objekt planen (Objekt-Akte). Ohne: Objekte ohne Plan. */
  siteId?: string;
  /** „card" = großer Anfangs-Container der Startseite, „button" = Taste. */
  variant?: "card" | "button";
  className?: string;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [open, setOpen] = useState(false);
  const [preise, setPreise] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/ai/plan", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setStatus(await res.json());
  }, []);
  useEffect(() => {
    void load();
    const on = () => void load();
    window.addEventListener("schifta:company-changed", on);
    window.addEventListener(PLAN_CHANGED_EVENT, on);
    return () => {
      window.removeEventListener("schifta:company-changed", on);
      window.removeEventListener(PLAN_CHANGED_EVENT, on);
    };
  }, [load]);

  if (!status?.isAdmin) return null;
  if (!status.sites.length && variant === "card") return null;
  const site = siteId ? status.sites.find((s) => s.id === siteId) : null;
  if (siteId && !site) return null;

  const tap = () => (status.eligible ? setOpen(true) : setPreise(true));
  const button = (
    <button
      type="button"
      onClick={tap}
      className={`inline-flex h-10 items-center gap-2 rounded-full pl-2 pr-4 text-[14.5px] font-bold transition active:scale-[.97] ${
        variant === "card" ? "bg-ink text-paper hover:opacity-90" : "bg-fill text-ink hover:bg-line/70"
      } ${variant === "button" ? className : ""}`}
    >
      <Iris size={24} tone="grau" />
      Plan mit KI erstellen
      {!status.eligible && (
        <span className={`ml-0.5 rounded-full px-2 py-0.5 text-[12.5px] font-bold ${variant === "card" ? "bg-paper/20" : "bg-primary-faint text-ink"}`}>
          {status.needs?.name || "Plus"}
        </span>
      )}
    </button>
  );

  const sheets = (
    <>
      {status.eligible && (
        <PlanSheet
          open={open}
          onClose={() => setOpen(false)}
          status={status}
          siteId={siteId}
        />
      )}
      <PreiseSheet open={preise} onClose={() => setPreise(false)} />
    </>
  );

  if (variant === "button") {
    return (
      <>
        {button}
        {sheets}
      </>
    );
  }

  const without = status.withoutPlan;
  const names = without.map((s) => s.name);
  const sentence = without.length
    ? `${without.length === 1 ? names[0] : `${without.length} Objekte`} noch ohne Plan.`
    : "Die nächste Woche mit KI planen.";
  // Klein und niedrig (Stefan, 13.12.2026: „2 Objekte ist gut der
  // Hinweis, viel kleiner, niedriger, nur ein Satz und der Pfeil,
  // leicht gelb"): eine Zeile, ein Satz, rechts der runde Pfeil.
  return (
    <section className={className} aria-label="Plan mit KI erstellen">
      <button type="button" onClick={tap} className="plan-hint" title={names.join(", ")}>
        <span className="min-w-0 flex-1 truncate">{sentence}</span>
        {!status.eligible && <span className="plan-hint-tag">{status.needs?.name || "Plus"}</span>}
        <span className="plan-hint-go" aria-hidden>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
        </span>
      </button>
      {sheets}
    </section>
  );
}

/* ── Sheet: Zeitraum → Entwurf → Übernehmen → Verteilen ─────────────── */

function PlanSheet({ open, onClose, status, siteId }: { open: boolean; onClose: () => void; status: Status; siteId?: string }) {
  type Step = "setup" | "busy" | "preview" | "done" | "sent";
  const [step, setStep] = useState<Step>("setup");
  const [scope, setScope] = useState<"woche" | "monat">("woche");
  const [next, setNext] = useState(false);
  const [sites, setSites] = useState<string[]>([]);
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("11:00");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [choices, setChoices] = useState<Record<string, string | null>>({});
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ created: number; skipped: string[] } | null>(null);
  const [message, setMessage] = useState("");
  const [mail, setMail] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState(0);

  useEffect(() => {
    if (!open) return;
    setStep("setup");
    setNext(true);
    setError("");
    setDraft(null);
    setChoices({});
    setResult(null);
    setSites(siteId ? [siteId] : status.withoutPlan.length ? status.withoutPlan.map((s) => s.id) : status.sites.map((s) => s.id));
  }, [open, siteId, status]);

  const start = useMemo(() => {
    const d = new Date();
    if (scope === "woche" && next) d.setDate(d.getDate() + 7);
    if (scope === "monat" && next) {
      d.setDate(1);
      d.setMonth(d.getMonth() + 1);
    }
    return iso(d);
  }, [scope, next]);

  async function makeDraft() {
    if (!sites.length) {
      setError("Bitte mindestens ein Objekt wählen.");
      return;
    }
    setError("");
    setStep("busy");
    const res = await fetch("/api/ai/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "draft", scope, start, siteIds: sites, startTime, endTime }),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => null) : null;
    if (!res?.ok || !d?.draft) {
      setError(d?.error || "Das hat nicht geklappt — bitte noch einmal.");
      setStep("setup");
      return;
    }
    setDraft(d.draft);
    setChoices({});
    setStep("preview");
  }

  const chosen = (s: Slot) => (Object.prototype.hasOwnProperty.call(choices, s.id) ? choices[s.id] : s.email || null);
  const count = draft ? draft.slots.filter((s) => chosen(s)).length : 0;

  async function confirm() {
    if (!draft) return;
    setStep("busy");
    const res = await fetch("/api/ai/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "confirm", id: draft.id, choices }),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => null) : null;
    if (!res?.ok) {
      setError(d?.error || "Das hat nicht geklappt — bitte noch einmal.");
      setStep("preview");
      return;
    }
    setResult({ created: d.created, skipped: d.skipped || [] });
    setStep("done");
    window.dispatchEvent(new Event("schifta:shifts-changed"));
    window.dispatchEvent(new Event(PLAN_CHANGED_EVENT));
  }

  async function discard(stay = false) {
    if (draft) {
      await fetch("/api/ai/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "discard", id: draft.id }),
      }).catch(() => null);
    }
    if (stay) {
      setDraft(null);
      setStep("setup");
      return;
    }
    onClose();
  }

  async function send() {
    if (!draft) return;
    setSending(true);
    setError("");
    const res = await fetch("/api/plan-release", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "send", from: draft.from, to: draft.to, message, mail }),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => null) : null;
    setSending(false);
    if (!res?.ok) {
      setError(d?.error || "Das hat nicht geklappt — bitte noch einmal.");
      return;
    }
    setSentTo(d.release?.people?.length || 0);
    setStep("sent");
    window.dispatchEvent(new Event(PLAN_CHANGED_EVENT));
  }

  const byDay = useMemo(() => {
    const m = new Map<string, Slot[]>();
    for (const s of draft?.slots || []) m.set(s.date, [...(m.get(s.date) || []), s]);
    return [...m.entries()];
  }, [draft]);

  const needsTime = true;
  const chip = (on: boolean) =>
    `h-10 rounded-full px-4 text-[14.5px] font-bold transition active:scale-[.97] ${on ? "bg-ink text-paper" : "bg-fill text-ink hover:bg-line/70"}`;

  return (
    <Sheet open={open} onClose={onClose} label="Plan mit KI" title="Plan mit KI" size="lg">
      <div className="flex flex-col gap-5 pb-2">
        {step !== "sent" && (
          <h2 className="pr-12 text-[24px] font-extrabold leading-[1.08] tracking-tight text-ink">{step === "done" ? "Plan steht" : "Plan mit KI erstellen"}</h2>
        )}
        {(step === "setup" || step === "busy") && !draft && (
          <>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={chip(scope === "woche" && !next)} onClick={() => { setScope("woche"); setNext(false); }}>Diese Woche</button>
              <button type="button" className={chip(scope === "woche" && next)} onClick={() => { setScope("woche"); setNext(true); }}>Nächste Woche</button>
              <button type="button" className={chip(scope === "monat" && !next)} onClick={() => { setScope("monat"); setNext(false); }}>Dieser Monat</button>
              <button type="button" className={chip(scope === "monat" && next)} onClick={() => { setScope("monat"); setNext(true); }}>Nächster Monat</button>
            </div>

            {!siteId && status.sites.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {status.sites.map((s) => {
                  const on = sites.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setSites((cur) => (on ? cur.filter((x) => x !== s.id) : [...cur, s.id]))}
                      className={`h-10 rounded-full px-4 text-[14.5px] font-semibold transition ${on ? "bg-primary-faint font-bold text-ink" : "bg-fill text-soft"}`}
                    >
                      {s.name}
                    </button>
                  );
                })}
              </div>
            )}

            {needsTime && (
              <div className="rounded-2xl bg-fill px-4 py-3.5">
                <p className="text-[15px] font-semibold leading-snug">Wo noch nichts hinterlegt ist, plant Iris an den Arbeitstagen</p>
                <div className="mt-3 flex items-center gap-2 text-[15px] font-bold">
                  <TimeInput value={startTime} onChange={(e) => setStartTime(e.target.value)} aria-label="Beginn" className="h-10 rounded-xl bg-white px-3 outline-none dark:bg-paper" />
                  <span>bis</span>
                  <TimeInput value={endTime} onChange={(e) => setEndTime(e.target.value)} aria-label="Ende" className="h-10 rounded-xl bg-white px-3 outline-none dark:bg-paper" />
                  <span className="ml-1 truncate text-soft">{status.workdays.map((d) => WD[d]).join(" ")}</span>
                </div>
              </div>
            )}

            {step === "busy" ? (
              <div className="flex items-center gap-3 py-2">
                <Iris size={34} tone="farben" state="thinking" />
                <span className="text-[15px] font-semibold text-soft">Iris plant …</span>
              </div>
            ) : (
              <button type="button" onClick={() => void makeDraft()} className="h-11 self-start rounded-full bg-ink px-6 text-[15px] font-bold text-paper transition hover:opacity-90 active:scale-[.97]">
                Entwurf erstellen
              </button>
            )}
          </>
        )}

        {draft && (step === "preview" || step === "busy") && (
          <>
            <div className="flex items-start gap-3">
              <button
                type="button"
                aria-label="Zeitraum ändern"
                onClick={() => { setDraft(null); setStep("setup"); }}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-fill transition hover:bg-line/70"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M15 18l-6-6 6-6" />
                </svg>
              </button>
              <div className="min-w-0">
                <p className="text-[16px] font-bold leading-snug">{draft.from === draft.to ? short(draft.from) : `${short(draft.from)} bis ${short(draft.to)}`}</p>
                <p className="mt-0.5 text-[15px] font-medium leading-snug text-soft">{draft.summary}</p>
                {draft.mode === "regeln" && (
                  <p className="mt-1 text-[14px] font-semibold text-soft">{status.model ? "Nach festen Regeln geplant." : "Nach festen Regeln geplant — ohne Sprachmodell."}</p>
                )}
              </div>
            </div>

            {byDay.length === 0 ? null : (
              <div className="flex flex-col gap-4">
                {byDay.map(([date, list]) => (
                  <div key={date}>
                    <p className="mb-1.5 text-[15px] font-bold">{dayLabel(date)}</p>
                    <ul className="flex flex-col gap-1.5">
                      {list.map((s) => {
                        const who = chosen(s);
                        return (
                          <li key={s.id} className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 ${who ? "bg-fill" : "bg-primary-faint"}`}>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[15px] font-bold">{s.siteName}</p>
                              <p className="truncate text-[14px] font-semibold text-soft">
                                {s.startTime}–{s.endTime}
                                {who && s.why && who === s.email ? ` · ${s.why}` : ""}
                              </p>
                            </div>
                            <select
                              value={who || ""}
                              onChange={(e) => setChoices((c) => ({ ...c, [s.id]: e.target.value || null }))}
                              aria-label={`Person für ${s.siteName} am ${dayLabel(s.date)}`}
                              className="h-10 max-w-[44%] shrink-0 rounded-full bg-white px-3 text-[14.5px] font-bold outline-none dark:bg-paper"
                            >
                              <option value="">Offen lassen</option>
                              {s.candidates.map((c) => (
                                <option key={c.email} value={c.email.toLowerCase()}>
                                  {c.name.split(" ")[0]}
                                </option>
                              ))}
                            </select>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}

            {step === "busy" ? (
              <div className="flex items-center gap-3 py-2">
                <Iris size={34} tone="farben" state="generating" />
                <span className="text-[15px] font-semibold text-soft">Einsätze werden angelegt …</span>
              </div>
            ) : !draft.slots.length ? (
              <button type="button" onClick={() => void discard(true)} className="h-11 self-start rounded-full bg-ink px-6 text-[15px] font-bold text-paper transition hover:opacity-90 active:scale-[.97]">
                Anderen Zeitraum wählen
              </button>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!count}
                  onClick={() => void confirm()}
                  className="h-11 rounded-full bg-ink px-6 text-[15px] font-bold text-paper transition hover:opacity-90 active:scale-[.97] disabled:opacity-40"
                >
                  {count ? `${count} ${count === 1 ? "Einsatz" : "Einsätze"} übernehmen` : "Alle offen gelassen"}
                </button>
                <button type="button" onClick={() => void discard()} className="h-11 rounded-full bg-fill px-5 text-[15px] font-bold transition hover:bg-line/70">
                  Verwerfen
                </button>
              </div>
            )}
          </>
        )}

        {step === "done" && result && draft && (
          <>
            <div className="flex items-center gap-3">
              <Iris size={40} tone="grau" state="complete" />
              <p className="text-[17px] font-bold leading-snug">
                {result.created} {result.created === 1 ? "Einsatz steht" : "Einsätze stehen"} im Plan.
              </p>
            </div>
            {result.skipped.length > 0 && (
              <ul className="flex flex-col gap-1 rounded-2xl bg-primary-faint px-4 py-3">
                {result.skipped.slice(0, 5).map((s) => (
                  <li key={s} className="text-[14.5px] font-semibold leading-snug">{s}</li>
                ))}
              </ul>
            )}
            <div className="rounded-2xl bg-fill p-4">
              <p className="text-[16px] font-bold">{short(draft.from)} bis {short(draft.to)} an das Team senden</p>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={2}
                maxLength={400}
                placeholder="Nachricht dazu (optional)"
                className="mt-3 block w-full resize-none rounded-xl bg-white px-3 py-2.5 text-[15px] font-medium outline-none placeholder:text-faint dark:bg-paper"
              />
              <label className="mt-3 flex items-center gap-2.5 text-[15px] font-semibold">
                <input type="checkbox" checked={mail} onChange={(e) => setMail(e.target.checked)} className="h-5 w-5 accent-[var(--color-ink)]" />
                Zusätzlich per E-Mail
              </label>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" disabled={sending} onClick={() => void send()} className="h-11 rounded-full bg-ink px-6 text-[15px] font-bold text-paper transition hover:opacity-90 active:scale-[.97] disabled:opacity-50">
                  {sending ? "Wird gesendet …" : "An das Team senden"}
                </button>
                <button type="button" onClick={onClose} className="h-11 rounded-full px-4 text-[15px] font-bold text-soft transition hover:text-ink">
                  Später
                </button>
              </div>
            </div>
          </>
        )}

        {step === "sent" && (
          <div className="flex items-center gap-3">
            <Iris size={40} tone="grau" state="complete" />
            <p className="text-[17px] font-bold leading-snug">
              Gesendet an {sentTo} {sentTo === 1 ? "Person" : "Personen"}. Zusagen und Wünsche siehst du auf der Startseite.
            </p>
          </div>
        )}

        {error && <p role="alert" className="text-[14.5px] font-semibold text-danger">{error}</p>}
      </div>
    </Sheet>
  );
}
