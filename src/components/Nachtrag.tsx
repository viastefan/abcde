"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TimeCorrection } from "@/lib/types";
import Sheet from "./Sheet";

/**
 * Zeit nachtragen (13.12.2026, Stefan: „prominenter machen, das macht man
 * öfters"). Steht oben im Stundenzettel als eigene Karte:
 *  - Einsätze aus dem Plan ohne erfasste Zeit stehen gleich als Vorschlag
 *    darin — ein Tipp füllt alles aus.
 *  - Das Formular geht mit Tipp-Wahlen: Tag, Pause und Grund als Kapseln,
 *    nur Uhrzeiten und Objekt werden getippt.
 *  - Nach dem Einreichen sagt die Karte, was passiert ist: von der KI
 *    freigegeben (passt zum Plan, steht im Stundenzettel) oder bei der
 *    Leitung, mit dem Grund in einem Satz.
 */

type Suggestion = { date: string; startTime: string; endTime?: string; label: string };
type Outcome = { kind: "freigegeben" | "pruefung"; text: string };

const REASONS = ["Start vergessen", "Ende vergessen", "Handy leer", "Kein Netz", "Spontan eingesprungen"];
const PAUSES = [0, 15, 30, 45, 60];

function berlinDate(offsetDays = 0): string {
  const d = new Date(Date.now() - offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(d);
}

function dayWord(date: string): string {
  if (date === berlinDate(0)) return "Heute";
  if (date === berlinDate(1)) return "Gestern";
  if (date === berlinDate(2)) return "Vorgestern";
  return new Date(`${date}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
}

export default function Nachtrag({ className = "" }: { className?: string }) {
  const [corrections, setCorrections] = useState<TimeCorrection[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [myEmail, setMyEmail] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [form, setForm] = useState({ date: berlinDate(1), label: "", startTime: "08:00", endTime: "12:00", breakMinutes: 0, reason: "" });
  const rootRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/corrections", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = await res.json();
    setMyEmail(data.me?.email || "");
    setCorrections(data.corrections || []);
    setSuggestions(data.suggestions || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Einstieg von anderswo (Startseite, Schicht-Detail): Formular auf und in den Blick.
  useEffect(() => {
    const go = () => {
      setOpen(true);
      setOutcome(null);
    };
    window.addEventListener("schifta:open-nachtrag", go);
    return () => window.removeEventListener("schifta:open-nachtrag", go);
  }, []);

  function take(s: Suggestion) {
    setForm((f) => ({ ...f, date: s.date, startTime: s.startTime, endTime: s.endTime || f.endTime, label: s.label }));
    setOutcome(null);
    setOpen(true);
  }

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await fetch("/api/corrections", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, label: form.label.trim() || undefined, reason: form.reason.trim() }),
    }).catch(() => null);
    setBusy(false);
    const data = res ? await res.json().catch(() => null) : null;
    if (!res?.ok) {
      setError(data?.error || "Einreichen ging gerade nicht.");
      return;
    }
    const c: TimeCorrection | undefined = data?.correction;
    if (data?.outcome === "freigegeben") {
      setOutcome({
        kind: "freigegeben",
        text: `Die KI hat geprüft und freigegeben. ${c?.check?.planned ? `Passt zum Plan (${c.check.planned}). ` : ""}Die Zeit steht im Stundenzettel.`,
      });
      window.dispatchEvent(new CustomEvent("schifta:shifts-changed"));
    } else {
      setOutcome({
        kind: "pruefung",
        text: `Liegt bei der Leitung zur Freigabe.${c?.check?.reasons?.[0] ? ` ${c.check.reasons[0]}` : ""}`,
      });
    }
    setOpen(false);
    setForm((f) => ({ ...f, reason: "", label: "" }));
    await load();
  }

  const mine = corrections.filter((c) => !myEmail || c.userEmail.toLowerCase() === myEmail.toLowerCase()).slice(0, 4);
  const canSend = form.reason.trim().length > 0 && form.startTime && form.endTime;
  const spanText = (() => {
    const [h1, m1] = form.startTime.split(":").map(Number);
    const [h2, m2] = form.endTime.split(":").map(Number);
    if ([h1, m1, h2, m2].some((n) => !Number.isFinite(n))) return "";
    let min = h2 * 60 + m2 - (h1 * 60 + m1);
    if (min <= 0) min += 24 * 60;
    min -= form.breakMinutes;
    if (min <= 0) return "";
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m ? `${h} Std. ${m} Min.` : `${h} Std.`;
  })();

  return (
    <div ref={rootRef} className={`nt mom-card rounded-[26px] p-4 sm:p-5 ${className}`}>
      <div className="flex items-center gap-3.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons3d/sanduhr.png" alt="" className="h-11 w-11 shrink-0 object-contain" />
        <div className="min-w-0 flex-1">
          <p className="text-[19px] font-extrabold tracking-[-0.03em] whitespace-nowrap">Zeit nachtragen</p>
          <p className="text-[14px] font-semibold text-soft">Vergessen? Die KI prüft gleich mit.</p>
        </div>
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setOutcome(null);
            }}
            aria-label="Nachtragen"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-paper transition active:scale-95 sm:h-auto sm:w-auto sm:px-4 sm:py-2.5"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 sm:hidden" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
            <span className="hidden text-[15px] font-bold sm:inline">Nachtragen</span>
          </button>
      </div>

      {outcome && (
        <div className={`nt-in mt-4 flex items-start gap-2.5 rounded-2xl px-4 py-3 ${outcome.kind === "freigegeben" ? "tg tg-green" : "bg-fill/70"}`}>
          {outcome.kind === "freigegeben" ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0" aria-hidden>
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className="mt-0.5 shrink-0 text-soft" aria-hidden>
              <circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" />
            </svg>
          )}
          <p className="text-[15px] font-semibold leading-snug">{outcome.text}</p>
        </div>
      )}

      {suggestions.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2">
          {suggestions.map((s) => (
            <li key={`${s.date}-${s.startTime}`}>
              <button
                type="button"
                onClick={() => take(s)}
                className="flex w-full items-center gap-3 rounded-2xl bg-fill/60 px-4 py-3 text-left transition active:scale-[0.99]"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-bold tracking-tight">
                    {dayWord(s.date)} {s.startTime}
                    {s.endTime ? `–${s.endTime}` : ""} Uhr ohne Zeit
                  </span>
                  <span className="block truncate text-[14px] font-semibold text-soft">{s.label}, aus deinem Plan</span>
                </span>
                <span className="shrink-0 text-[15px] font-bold">Übernehmen</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} label="Zeit nachtragen">
        <div className="nts">
          <div className="nts-head">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons3d/sanduhr.png" alt="" className="nts-icon" />
            <h2 className="nts-title">Zeit nachtragen</h2>
            <p className="nts-sum">
              {dayWord(form.date)}, {form.startTime} bis {form.endTime} Uhr
              {spanText ? `, ${spanText}` : ""}
            </p>
          </div>
          <div className="nts-body flex flex-col gap-3.5">
          <div className="flex flex-wrap gap-1.5">
            {[0, 1, 2].map((d) => {
              const v = berlinDate(d);
              return (
                <button key={d} type="button" onClick={() => setForm({ ...form, date: v })} className={`nt-chip ${form.date === v ? "sel-on" : ""}`}>
                  {dayWord(v)}
                </button>
              );
            })}
            <label className={`nt-chip relative ${[0, 1, 2].every((d) => berlinDate(d) !== form.date) ? "sel-on" : ""}`}>
              {[0, 1, 2].every((d) => berlinDate(d) !== form.date) ? dayWord(form.date) : "Anderer Tag"}
              <input
                type="date"
                value={form.date}
                max={berlinDate(0)}
                onChange={(e) => e.target.value && setForm({ ...form, date: e.target.value })}
                className="absolute inset-0 cursor-pointer opacity-0"
                aria-label="Anderer Tag"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="nt-field">
              <span className="text-[14px] font-semibold text-soft">Von</span>
              <input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className="w-full bg-transparent text-[20px] font-extrabold tabular-nums outline-none" />
            </label>
            <label className="nt-field">
              <span className="text-[14px] font-semibold text-soft">Bis</span>
              <input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} className="w-full bg-transparent text-[20px] font-extrabold tabular-nums outline-none" />
            </label>
          </div>

          <input
            value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })}
            placeholder="Objekt, z. B. Praxis Dr. Sommer"
            aria-label="Objekt"
            className="w-full rounded-2xl bg-fill/70 px-4 py-3 text-[16px] font-medium outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/30"
          />

          <div className="flex flex-wrap items-center gap-1.5">
            {PAUSES.map((p) => (
              <button key={p} type="button" onClick={() => setForm({ ...form, breakMinutes: p })} className={`nt-chip ${form.breakMinutes === p ? "sel-on" : ""}`}>
                {p === 0 ? "Ohne Pause" : `${p} Min. Pause`}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {REASONS.map((r) => (
              <button key={r} type="button" onClick={() => setForm({ ...form, reason: r })} className={`nt-chip ${form.reason === r ? "sel-on" : ""}`}>
                {r}
              </button>
            ))}
          </div>
          <input
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
            placeholder="Oder eigener Grund"
            aria-label="Grund"
            maxLength={200}
            className="w-full rounded-2xl bg-fill/70 px-4 py-3 text-[16px] font-medium outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/30"
          />

          {error && <p className="text-[14px] font-semibold text-danger">{error}</p>}

          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy || !canSend}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-ink py-3 text-[16px] font-bold text-paper transition active:scale-[0.98] disabled:opacity-40"
          >
            {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
            {busy ? "Die KI prüft …" : "Nachtrag einreichen"}
          </button>
          </div>
        </div>
      </Sheet>

      {mine.length > 0 && (
        <ul className="mt-4 flex flex-col gap-1">
          {mine.map((c) => {
            const byKi = c.decidedBy === "ki@schifta";
            const chip =
              c.status === "freigegeben"
                ? { cls: "tg tg-green", text: byKi ? "Von der KI frei" : "Freigegeben" }
                : c.status === "abgelehnt"
                  ? { cls: "tg tg-red", text: "Abgelehnt" }
                  : { cls: "bg-fill", text: "Bei der Leitung" };
            return (
              <li key={c.id} className="flex items-center gap-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold tracking-tight">
                    {dayWord(c.date)} {c.startTime}–{c.endTime} Uhr
                  </span>
                  <span className="block truncate text-[14px] font-medium text-soft">
                    {c.status === "abgelehnt" && c.decisionNote ? `„${c.decisionNote}"` : c.label || c.reason}
                  </span>
                </span>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-[14px] font-bold ${chip.cls}`}>{chip.text}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
