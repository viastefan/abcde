"use client";

import { useCallback, useEffect, useState } from "react";
import { ABSENCE_LABELS, type Absence, type AbsenceKind } from "@/lib/types";

type Vacation = { entitlement: number; approvedDays: number; pendingDays: number; remaining: number };

function dateLabel(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "short" });
}

function statusChip(status: Absence["status"]) {
  if (status === "genehmigt") return "bg-ink text-paper";
  if (status === "abgelehnt") return "bg-fill text-faint";
  return "bg-fill text-soft";
}

/** Abwesenheiten: Urlaubskonto, Antrag stellen, eigene Anträge verwalten. */
export default function AbsencesView() {
  const [hasCompany, setHasCompany] = useState<boolean | null>(null);
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [vacation, setVacation] = useState<Vacation | null>(null);
  const [kind, setKind] = useState<AbsenceKind>("urlaub");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/absences", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = await res.json();
    setHasCompany(Boolean(data.company));
    setVacation(data.vacation || null);
    // Die API liefert Admins alle Anträge der Firma — hier nur die eigenen
    // (die Firmen-Ansicht mit Entscheidungen steht im Admin-Bereich).
    const myEmail = String(data.me?.email || "").toLowerCase();
    const all: Absence[] = Array.isArray(data.absences) ? data.absences : [];
    setAbsences(all.filter((a) => a.userEmail.toLowerCase() === myEmail));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Nach Composer-Anträgen (unten im Eingabefeld) die Liste auffrischen.
  useEffect(() => {
    const refresh = () => void load();
    window.addEventListener("schifta:absences-changed", refresh);
    return () => window.removeEventListener("schifta:absences-changed", refresh);
  }, [load]);

  if (hasCompany === null || !hasCompany) return null;

  async function submit() {
    if (!from) return;
    setBusy(true);
    setHint("");
    const res = await fetch("/api/absences", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, from, to: to || from, note: note.trim() || undefined }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const data = res ? await res.json().catch(() => ({})) : {};
      setHint(data.error || "Fehlgeschlagen.");
      return;
    }
    setFrom("");
    setTo("");
    setNote("");
    setHint("Antrag gesendet.");
    void load();
  }

  async function cancel(id: string) {
    setBusy(true);
    await fetch("/api/absences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel", id }),
    }).catch(() => null);
    setBusy(false);
    void load();
  }

  const mine = absences;
  const days = workdays(from, to || from);
  const actionLabel = kind === "urlaub" ? "Urlaub beantragen" : kind === "krank" ? "Krankmeldung senden" : "Antrag senden";
  const used = vacation ? vacation.approvedDays : 0;
  const pend = vacation ? vacation.pendingDays : 0;
  const ent = vacation ? Math.max(1, vacation.entitlement) : 1;
  return (
    <div className="ab mt-6">
      {vacation && (
        <section className="ab-sum">
          <p className="ab-big">
            <span className="tabular-nums">{vacation.remaining}</span> Tage
          </p>
          <p className="ab-sub">
            Urlaub übrig von {vacation.entitlement}
            {used > 0 ? `, ${used} genehmigt` : ""}
            {pend > 0 ? `, ${pend} offen` : ""}
          </p>
          <div className="ab-bar" aria-hidden>
            <span className="ab-bar-used" style={{ width: `${Math.min(100, (used / ent) * 100)}%` }} />
            <span className="ab-bar-pend" style={{ width: `${Math.min(100, (pend / ent) * 100)}%` }} />
          </div>
        </section>
      )}

      <section className="ab-card">
        <div className="ab-seg" role="tablist" aria-label="Art">
          {(Object.keys(ABSENCE_LABELS) as AbsenceKind[]).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={kind === k}
              onClick={() => setKind(k)}
              className={`ab-seg-b ${kind === k ? "is-on" : ""}`}
            >
              {ABSENCE_LABELS[k]}
            </button>
          ))}
        </div>

        <div className="ab-quick">
          {presets(kind).map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => { setFrom(p.from); setTo(p.to); }}
              className={`ab-chip ${from === p.from && (to || from) === p.to ? "is-on" : ""}`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="ab-dates">
          <label className="ab-date">
            <span className="ab-date-l">Von</span>
            <span className={`ab-date-v ${from ? "" : "is-empty"}`}>{from ? longDate(from) : "Datum wählen"}</span>
            <input
              type="date"
              value={from}
              onChange={(e) => { setFrom(e.target.value); if (to && e.target.value > to) setTo(""); }}
              aria-label="Von"
            />
          </label>
          <label className="ab-date">
            <span className="ab-date-l">Bis</span>
            <span className={`ab-date-v ${to || from ? "" : "is-empty"}`}>{to ? longDate(to) : from ? longDate(from) : "Datum wählen"}</span>
            <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} aria-label="Bis" />
          </label>
        </div>

        {from && (
          <p className="ab-days">
            {days === 1 ? "1 Arbeitstag" : `${days} Arbeitstage`}
            {kind === "urlaub" && vacation && days > vacation.remaining ? ", mehr als übrig" : ""}
          </p>
        )}

        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Notiz, optional"
          className="ab-note"
        />
        <button
          type="button"
          onClick={submit}
          disabled={busy || !from}
          className="mt-4 h-11 w-full rounded-full bg-ink text-[15px] font-semibold text-paper transition active:scale-[.98] disabled:opacity-40"
        >
          {busy ? "Wird gesendet …" : actionLabel}
        </button>
        {hint && <p className="mt-3 text-center text-[14px] font-medium text-soft">{hint}</p>}
      </section>

      {mine.length > 0 && (
        <section className="mt-8">
          <h3 className="text-section font-bold tracking-tight">Deine Anträge</h3>
          <ul className="mt-2 flex flex-col">
            {mine.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold">
                    {ABSENCE_LABELS[a.kind]}, {dateLabel(a.from)}{a.to !== a.from ? ` bis ${dateLabel(a.to)}` : ""}
                  </p>
                  {a.note && <p className="truncate text-[14px] font-medium text-soft">{a.note}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className={`rounded-full px-3 py-1 text-[14px] font-semibold ${statusChip(a.status)}`}>
                    {a.status === "beantragt" ? "Offen" : a.status === "genehmigt" ? "Genehmigt" : "Abgelehnt"}
                  </span>
                  {a.status === "beantragt" && (
                    <button
                      type="button"
                      onClick={() => cancel(a.id)}
                      disabled={busy}
                      className="rounded-full bg-fill px-3 py-1 text-[14px] font-semibold text-soft transition hover:text-ink disabled:opacity-50"
                    >
                      Zurückziehen
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function iso(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function longDate(v: string): string {
  return new Date(`${v}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
}

/** Werktage (Mo bis Fr) zwischen zwei Daten, beide eingeschlossen. */
function workdays(a: string, b: string): number {
  if (!a) return 0;
  const s = new Date(`${a}T12:00:00`);
  const e = new Date(`${b || a}T12:00:00`);
  let n = 0;
  for (const d = new Date(s); d <= e && n < 400; d.setDate(d.getDate() + 1)) {
    const w = d.getDay();
    if (w !== 0 && w !== 6) n++;
  }
  return n;
}

function presets(kind: AbsenceKind): { label: string; from: string; to: string }[] {
  const t = new Date();
  const add = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const tomorrow = add(t, 1);
  const toMon = ((8 - t.getDay()) % 7) || 7;
  const mon = add(t, toMon);
  const fri = add(mon, 4);
  if (kind === "krank") {
    return [
      { label: "Heute", from: iso(t), to: iso(t) },
      { label: "Heute und morgen", from: iso(t), to: iso(tomorrow) },
      { label: "Bis Freitag", from: iso(t), to: iso(add(t, Math.max(0, 5 - t.getDay()))) },
    ];
  }
  return [
    { label: "Morgen", from: iso(tomorrow), to: iso(tomorrow) },
    { label: "Nächste Woche", from: iso(mon), to: iso(fri) },
    { label: "Zwei Wochen", from: iso(mon), to: iso(add(fri, 7)) },
  ];
}
