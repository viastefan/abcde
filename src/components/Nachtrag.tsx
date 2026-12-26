"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TimeCorrection } from "@/lib/types";
import Sheet from "./Sheet";
import { TimeInput } from "./TimeField";
import { useT } from "@/lib/i18n/client";
import NelloFill, { str } from "./NelloFill";

type TFn = (key: string, vars?: Record<string, string | number>) => string;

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

const REASONS = ["forgotStart", "forgotEnd", "phoneDead", "noSignal", "jumpedIn"];
const PAUSES = [0, 15, 30, 45, 60];
const PICK_WORD: Record<string, string> = { de: "Wählen", en: "Choose", pl: "Wybierz", ru: "Выбрать" };
const DAY_WORD: Record<string, string> = { de: "Tag", en: "Day", pl: "Dzień", ru: "День" };

function Chev() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden className="ntr-chev">
      <path d="M4 5.5 7 8.5 10 5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function berlinDate(offsetDays = 0): string {
  const d = new Date(Date.now() - offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(d);
}

function dayWord(date: string, tr: TFn, locale: string): string {
  if (date === berlinDate(0)) return tr("common.today");
  if (date === berlinDate(1)) return tr("common.yesterday");
  if (date === berlinDate(2)) return tr("common.dayBefore");
  return new Date(`${date}T12:00:00`).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
}

export default function Nachtrag({ className = "" }: { className?: string }) {
  const { t: tr, locale, lang } = useT();
  const [reasonKey, setReasonKey] = useState("");
  const dw = (d: string) => dayWord(d, tr, locale);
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
      setError(data?.error || tr("nachtrag.submitFailed"));
      return;
    }
    const c: TimeCorrection | undefined = data?.correction;
    if (data?.outcome === "freigegeben") {
      setOutcome({
        kind: "freigegeben",
        text: `${tr("nachtrag.aiApproved")} ${c?.check?.planned ? `${tr("nachtrag.matchesPlan", { plan: c.check.planned })} ` : ""}${tr("nachtrag.inTimesheet")}`,
      });
      window.dispatchEvent(new CustomEvent("schifta:shifts-changed"));
    } else {
      setOutcome({
        kind: "pruefung",
        text: `${tr("nachtrag.withLead")}${c?.check?.reasons?.[0] ? ` ${c.check.reasons[0]}` : ""}`,
      });
    }
    setOpen(false);
    setForm((f) => ({ ...f, reason: "", label: "" }));
    setReasonKey("");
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
    return m ? tr("nachtrag.hm", { h, m }) : tr("nachtrag.h", { h });
  })();

  return (
    <div ref={rootRef} className={`nt mom-card rounded-[26px] p-4 sm:p-5 ${className}`}>
      <div className="flex items-center gap-3.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons3d/sanduhr.png" alt="" className="h-11 w-11 shrink-0 object-contain" />
        <div className="min-w-0 flex-1">
          <p className="text-[19px] font-extrabold tracking-[-0.03em] whitespace-nowrap">{tr("home.qNachtrag")}</p>
        </div>
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setOutcome(null);
            }}
            aria-label={tr("home.qs.nachtrag")}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-paper transition active:scale-95 sm:h-auto sm:w-auto sm:px-4 sm:py-2.5"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 sm:hidden" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
            <span className="hidden text-[15px] font-bold sm:inline">{tr("home.qs.nachtrag")}</span>
          </button>
      </div>

      {outcome && (
        <div className={`nt-in mt-4 flex items-start gap-2.5 rounded-2xl px-4 py-3 ${outcome.kind === "freigegeben" ? "tg tg-blue" : "bg-fill/70"}`}>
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
                    {dw(s.date)} {s.startTime}
                    {s.endTime ? `–${s.endTime}` : ""} {tr("nachtrag.noTime")}
                  </span>
                  <span className="block truncate text-[14px] font-semibold text-soft">{tr("nachtrag.fromPlan", { label: s.label })}</span>
                </span>
                <span className="shrink-0 text-[15px] font-bold">{tr("nachtrag.take")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} label={tr("home.qNachtrag")}>
        <div className="nts">
          <div className="nts-head">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons3d/sanduhr.png" alt="" className="nts-icon" />
            <h2 className="nts-title">{tr("home.qNachtrag")}</h2>
            <p className="nts-sum">
              {dw(form.date)}, {form.startTime} {tr("absence.until")} {tr("shift.clock", { time: form.endTime })}
              {spanText ? `, ${spanText}` : ""}
            </p>
          </div>
          <div className="nts-body flex flex-col gap-3.5">
          <NelloFill topic="nachtrag" example={tr("nf.exTime")} known={form.label.trim() ? { siteName: form.label.trim() } : undefined}
            onFields={(f) => {
              const why = str(f, "reason");
              setForm((x) => ({ ...x, date: str(f, "date") || x.date, startTime: str(f, "startTime") || x.startTime, endTime: str(f, "endTime") || x.endTime, breakMinutes: typeof f.breakMinutes === "number" ? f.breakMinutes : x.breakMinutes, label: str(f, "siteName") || x.label, reason: why || x.reason }));
              if (why) setReasonKey(REASONS.find((r) => tr(`nachtrag.r.${r}`) === why) || "own");
            }} />
          {/* Stefan, 13.12.2026: „nicht so viele Tags, wenn dann Dropdown
              nativ von iOS". Eine ruhige Zeilen-Gruppe; jede Wahl öffnet
              das Auswahlrad bzw. Menü des Geräts. */}
          <div className="ntr">
            <label className="ntr-row">
              <span className="ntr-k">{DAY_WORD[lang] || "Tag"}</span>
              <span className="ntr-v">{dw(form.date)}</span>
              <Chev />
              <select className="ntr-sel" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} aria-label={DAY_WORD[lang] || "Tag"}>
                {[...new Set([...Array.from({ length: 14 }, (_, d) => berlinDate(d)), form.date])].map((v) => (
                  <option key={v} value={v}>{dw(v)}</option>
                ))}
              </select>
            </label>
            <div className="ntr-row">
              <span className="ntr-k">{tr("absence.from")}</span>
              <TimeInput value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className="ntr-time" aria-label={tr("absence.from")} />
              <span className="ntr-dash">{tr("absence.to")}</span>
              <TimeInput value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} className="ntr-time" aria-label={tr("absence.to")} />
            </div>
            <label className="ntr-row">
              <span className="ntr-k">{tr("shift.pause")}</span>
              <span className="ntr-v">{form.breakMinutes === 0 ? tr("nachtrag.noBreak") : `${form.breakMinutes} Min.`}</span>
              <Chev />
              <select className="ntr-sel" value={form.breakMinutes} onChange={(e) => setForm({ ...form, breakMinutes: Number(e.target.value) })} aria-label={tr("shift.pause")}>
                {[...new Set([...PAUSES, form.breakMinutes])].sort((a, b) => a - b).map((p) => (
                  <option key={p} value={p}>{p === 0 ? tr("nachtrag.noBreak") : tr("nachtrag.minBreak", { n: p })}</option>
                ))}
              </select>
            </label>
            <label className="ntr-row">
              <span className="ntr-k">{tr("nachtrag.reason")}</span>
              <span className={`ntr-v ${reasonKey ? "" : "is-ph"}`}>{reasonKey && reasonKey !== "own" ? tr(`nachtrag.r.${reasonKey}`) : reasonKey === "own" ? tr("nachtrag.ownReason") : PICK_WORD[lang] || "Wählen"}</span>
              <Chev />
              <select
                className="ntr-sel"
                value={reasonKey}
                onChange={(e) => {
                  const k = e.target.value;
                  setReasonKey(k);
                  setForm({ ...form, reason: k && k !== "own" ? tr(`nachtrag.r.${k}`) : "" });
                }}
                aria-label={tr("nachtrag.reason")}
              >
                <option value="" disabled>{tr("nachtrag.reason")}</option>
                {REASONS.map((r) => (
                  <option key={r} value={r}>{tr(`nachtrag.r.${r}`)}</option>
                ))}
                <option value="own">{tr("nachtrag.ownReason")}</option>
              </select>
            </label>
          </div>

          {reasonKey === "own" && (
            <input
              autoFocus
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder={tr("nachtrag.ownReason")}
              aria-label={tr("nachtrag.reason")}
              maxLength={200}
              className="nt-in w-full rounded-2xl bg-fill px-4 py-3 text-[16px] font-medium outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/30"
            />
          )}

          <input
            value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })}
            placeholder={tr("nachtrag.sitePh")}
            aria-label={tr("nachtrag.site")}
            className="w-full rounded-2xl bg-fill px-4 py-3 text-[16px] font-medium outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/30"
          />

          {error && <p className="text-[14px] font-semibold text-danger">{error}</p>}

          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy || !canSend}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-ink py-3 text-[16px] font-bold text-paper transition active:scale-[0.98] disabled:opacity-40"
          >
            {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
            {busy ? tr("nachtrag.aiChecking") : tr("nachtrag.submit")}
          </button>
          </div>
        </div>
      </Sheet>

      {mine.length > 0 && (
        <ul className="nt-list mt-3">
          {mine.map((c) => {
            const byKi = c.decidedBy === "ki@schifta";
            const chip =
              c.status === "freigegeben"
                ? { cls: "tg tg-blue", text: byKi ? tr("nachtrag.aiFree") : tr("nachtrag.approved") }
                : c.status === "abgelehnt"
                  ? { cls: "tg tg-red", text: tr("absence.stDeclined") }
                  : { cls: "bg-fill", text: tr("nachtrag.atLead") };
            return (
              <li key={c.id} className="nt-li">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold tracking-tight">
                    {dw(c.date)} {tr("shift.clock", { time: `${c.startTime}–${c.endTime}` })}
                  </span>
                  <span className="block truncate text-[14px] font-medium text-soft">
                    {c.status === "abgelehnt" && c.decisionNote ? `„${c.decisionNote}"` : c.label || c.reason}
                  </span>
                </span>
                <span className={`nt-st ${chip.cls}`}><i aria-hidden />{chip.text}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
