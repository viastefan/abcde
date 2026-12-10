"use client";

import { useCallback, useEffect, useState } from "react";
import { ABSENCE_LABELS, type Absence, type AbsenceKind } from "@/lib/types";

const inputCls =
  "w-full rounded-2xl bg-white px-4 py-3 text-base outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-ink/70";

type Vacation = { entitlement: number; approvedDays: number; pendingDays: number; remaining: number };

function dateLabel(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "short" });
}

function statusChip(status: Absence["status"]) {
  if (status === "genehmigt") return "bg-ink text-white";
  if (status === "abgelehnt") return "bg-white text-faint ring-1 ring-line";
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
      setHint(data.error || "Das hat nicht geklappt.");
      return;
    }
    setFrom("");
    setTo("");
    setNote("");
    setHint("Antrag ist raus — dein Admin entscheidet darüber.");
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
  return (
    <div className="mt-14">
      <h2 className="text-section font-bold tracking-tight">Abwesenheiten</h2>

      {vacation && (
        <div className="mt-4 grid grid-cols-4 gap-2">
          {[
            { label: "Anspruch", value: vacation.entitlement },
            { label: "Genehmigt", value: vacation.approvedDays },
            { label: "Offen", value: vacation.pendingDays },
            { label: "Übrig", value: vacation.remaining },
          ].map((cell) => (
            <div key={cell.label} className="rounded-card bg-white p-3.5 ring-1 ring-line">
              <p className="text-[24px] font-bold leading-none tracking-tight">{cell.value}</p>
              <p className="mt-1.5 text-[12px] leading-tight text-faint">{cell.label}</p>
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 rounded-card bg-white p-5 ring-1 ring-line">
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(ABSENCE_LABELS) as AbsenceKind[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={`rounded-full px-3 py-2.5 text-[15px] font-semibold transition ${
                kind === k ? "bg-ink text-white" : "bg-fill text-soft hover:text-ink"
              }`}
            >
              {ABSENCE_LABELS[k]}
            </button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputCls} aria-label="Von" />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputCls} aria-label="Bis" />
        </div>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Notiz (optional)"
          className={`${inputCls} mt-2`}
        />
        <button
          type="button"
          onClick={submit}
          disabled={busy || !from}
          className="mt-3 rounded-full bg-ink px-6 py-3 text-base font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
        >
          Antrag senden
        </button>
        {hint && <p className="mt-3 text-[13px] text-soft">{hint}</p>}
      </div>

      {mine.length > 0 && (
        <ul className="mt-4 flex flex-col">
          {mine.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 border-b border-divider py-3.5">
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold">
                  {ABSENCE_LABELS[a.kind]} · {dateLabel(a.from)} – {dateLabel(a.to)}
                </p>
                {a.note && <p className="truncate text-[13px] text-faint">{a.note}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className={`rounded-full px-3 py-1 text-[13px] font-semibold ${statusChip(a.status)}`}>
                  {a.status === "beantragt" ? "Offen" : a.status === "genehmigt" ? "Genehmigt" : "Abgelehnt"}
                </span>
                {a.status === "beantragt" && (
                  <button
                    type="button"
                    onClick={() => cancel(a.id)}
                    disabled={busy}
                    className="rounded-full bg-white px-3 py-1 text-[13px] font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
                  >
                    Zurückziehen
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
