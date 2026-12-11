"use client";

import { useCallback, useEffect, useState } from "react";

const smallInputCls =
  "rounded-xl bg-white px-3 py-2 text-[15px] outline-none ring-1 ring-line focus:ring-2 focus:ring-ink/70";
const DAY_NAMES = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

type Member = { email: string; name: string };
type Terms = {
  validFrom: string;
  weeklyTarget: Record<string, number>;
  vacationDays: number;
};

/**
 * Vertrags-Soll + Monatsabschluss (Integrationsplan Phase 5):
 * Soll-Minuten je Wochentag und Urlaubstage je Mitarbeiter (gültig ab
 * Monatsanfang) und der Monats-Lock, der den Stand einfriert.
 */
export default function PayrollTermsLock({ month, members }: { month: string; members: Member[] }) {
  const [locked, setLocked] = useState(false);
  const [terms, setTerms] = useState<Record<string, Terms>>({});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const loadLock = useCallback(async () => {
    const res = await fetch(`/api/admin/month-lock?month=${month}`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setLocked(Boolean(data.locked));
    }
  }, [month]);

  useEffect(() => {
    void loadLock();
  }, [loadLock]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const out: Record<string, Terms> = {};
      for (const m of members) {
        const res = await fetch(`/api/admin/terms?email=${encodeURIComponent(m.email)}`, { cache: "no-store" }).catch(() => null);
        if (res?.ok) {
          const data = await res.json();
          const list = (data.terms || []) as Terms[];
          const current = [...list].sort((a, b) => (a.validFrom < b.validFrom ? 1 : -1))[0];
          out[m.email] = current || { validFrom: `${month}-01`, weeklyTarget: {}, vacationDays: 30 };
        }
      }
      if (!cancelled) setTerms(out);
    })();
    return () => {
      cancelled = true;
    };
  }, [members, month]);

  async function toggleLock() {
    setBusy(true);
    setNote("");
    const res = await fetch("/api/admin/month-lock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(locked ? { action: "reopen", month } : { month }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) {
      setNote(locked ? "Monat wieder geöffnet — Folgemonate sind mit geöffnet, die Historie bleibt." : "Monat abgeschlossen — der Stand ist eingefroren.");
      void loadLock();
    } else setNote("Aktion ging nicht.");
  }

  async function saveTerms(email: string) {
    const t = terms[email];
    if (!t) return;
    setBusy(true);
    const res = await fetch("/api/admin/terms", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, validFrom: `${month}-01`, weeklyTarget: t.weeklyTarget, vacationDays: t.vacationDays }),
    }).catch(() => null);
    setBusy(false);
    setNote(res?.ok ? "Vertrags-Soll gespeichert (gilt ab diesem Monat)." : "Speichern ging nicht.");
  }

  return (
    <div className="mt-6 rounded-card bg-white p-4 ring-1 ring-line">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-[15px] font-bold tracking-tight">Monatsabschluss &amp; Vertrags-Soll</p>
        <span className={`rounded-full px-2.5 py-1 text-[12px] font-bold ${locked ? "bg-ink text-white" : "bg-live/15 text-live"}`}>
          {locked ? "Monat abgeschlossen" : "Monat offen"}
        </span>
        <button
          type="button"
          onClick={() => void toggleLock()}
          disabled={busy}
          className="ml-auto rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-ink/75 disabled:opacity-50"
        >
          {locked ? "Monat wieder öffnen" : "Monat abschließen"}
        </button>
      </div>
      <p className="mt-1.5 text-[13.5px] font-medium text-soft">
        Abgeschlossen heißt: Zeiten, Nachträge und der Export-Stand für {month} bleiben unverändert.
        Korrekturen laufen danach als Gegenbuchung im Folgemonat.
      </p>
      {note && <p className="mt-2 text-[13px] font-semibold text-soft">{note}</p>}

      <div className="mt-4 flex flex-col gap-3">
        {members.map((m) => {
          const t = terms[m.email];
          if (!t) return null;
          return (
            <div key={m.email} className="rounded-2xl bg-paper p-3.5 ring-1 ring-line">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14.5px] font-bold">{m.name}</span>
                <span className="text-[12.5px] font-medium text-soft">Soll-Stunden je Wochentag</span>
              </div>
              <div className="mt-2.5 flex flex-wrap items-end gap-2">
                {DAY_NAMES.map((label, day) => (
                  <label key={label} className="flex flex-col gap-1 text-[12px] font-semibold text-soft">
                    {label}
                    <input
                      type="number"
                      min={0}
                      max={24}
                      step={0.25}
                      value={((t.weeklyTarget[day] ?? t.weeklyTarget[String(day)] ?? 0) as number) / 60 || ""}
                      placeholder="0"
                      onChange={(e) =>
                        setTerms((prev) => ({
                          ...prev,
                          [m.email]: {
                            ...prev[m.email],
                            weeklyTarget: { ...prev[m.email].weeklyTarget, [day]: Math.round((Number(e.target.value) || 0) * 60) },
                          },
                        }))
                      }
                      className={`${smallInputCls} w-[70px]`}
                    />
                  </label>
                ))}
                <label className="flex flex-col gap-1 text-[12px] font-semibold text-soft">
                  Urlaubstage/Jahr
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={t.vacationDays}
                    onChange={(e) =>
                      setTerms((prev) => ({ ...prev, [m.email]: { ...prev[m.email], vacationDays: Number(e.target.value) || 0 } }))
                    }
                    className={`${smallInputCls} w-[80px]`}
                  />
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void saveTerms(m.email)}
                  className="rounded-full bg-primary px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-primary/85 disabled:opacity-50"
                >
                  Soll speichern
                </button>
              </div>
            </div>
          );
        })}
        {members.length === 0 && <p className="text-[13.5px] font-medium text-soft">Keine Mitarbeiter gefunden.</p>}
      </div>
    </div>
  );
}
