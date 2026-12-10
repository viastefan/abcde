"use client";

import { useCallback, useEffect, useState } from "react";
import { ABSENCE_LABELS, type Absence, type ShiftTemplate, type SwapRequest } from "@/lib/types";

const inputCls =
  "w-full rounded-2xl bg-fill px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70";
const smallInputCls =
  "rounded-xl bg-fill px-3 py-2 text-[15px] outline-none focus:ring-2 focus:ring-ink/70";

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

type Balance = { email: string; name: string; entitlement: number; approvedDays: number; pendingDays: number; remaining: number };
type MemberLite = { name: string; email: string };
type ReportRow = {
  email: string;
  name: string;
  plannedMinutes: number;
  workedMinutes: number;
  driveMinutes: number;
  workDays: number;
  vacationDays: number;
  sickDays: number;
  otherDays: number;
};
type CalMember = { name: string; email: string; entries: { id: string; date: string; startTime: string; endTime?: string; title: string }[] };

function dateLabel(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
}
function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function monthStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function hours(minutes: number): string {
  return `${(minutes / 60).toFixed(1).replace(".", ",")} Std.`;
}

/**
 * Planung & Team (PlanD-Lücken): Abwesenheits-Anträge entscheiden,
 * Vertretungen vorschlagen + übertragen, Urlaubskonten pflegen,
 * Tausch-Anfragen freigeben, Schicht-Vorlagen anwenden, Monats-Auswertung
 * + Lohn-Vorbereitung exportieren.
 */
export default function AdminPlanning() {
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [members, setMembers] = useState<MemberLite[]>([]);
  const [openSwaps, setOpenSwaps] = useState<SwapRequest[]>([]);
  const [templates, setTemplates] = useState<ShiftTemplate[]>([]);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");

  // Urlaubsanspruch setzen
  const [daysDraft, setDaysDraft] = useState<Record<string, string>>({});
  // Vorlage anlegen
  const [tplTitle, setTplTitle] = useState("");
  const [tplLabel, setTplLabel] = useState("");
  const [tplStart, setTplStart] = useState("08:00");
  const [tplEnd, setTplEnd] = useState("16:00");
  const [tplDays, setTplDays] = useState<number[]>([0, 1, 2, 3, 4]);
  // Vorlage anwenden
  const [applyFor, setApplyFor] = useState<Record<string, string>>({});
  const [applyFrom, setApplyFrom] = useState(todayStr());
  const [applyTo, setApplyTo] = useState(todayStr());
  const [applyResult, setApplyResult] = useState("");
  // Vertretungen
  const [calByAbsence, setCalByAbsence] = useState<Record<string, CalMember[]>>({});
  const [coverPick, setCoverPick] = useState<Record<string, string>>({});
  // Auswertung
  const [month, setMonth] = useState(monthStr());
  const [report, setReport] = useState<{ rows: ReportRow[]; invoices: { openCount: number; openSum: number; paidCount: number; paidSum: number } } | null>(null);

  const load = useCallback(async () => {
    const [absRes, swapRes, tplRes, ovRes] = await Promise.all([
      fetch("/api/absences", { cache: "no-store" }).catch(() => null),
      fetch("/api/swaps", { cache: "no-store" }).catch(() => null),
      fetch("/api/admin/templates", { cache: "no-store" }).catch(() => null),
      fetch("/api/admin/overview", { cache: "no-store" }).catch(() => null),
    ]);
    if (absRes?.ok) {
      const data = await absRes.json();
      setAbsences(Array.isArray(data.absences) ? data.absences : []);
      setBalances(Array.isArray(data.balances) ? data.balances : []);
    }
    if (swapRes?.ok) {
      const data = await swapRes.json();
      setOpenSwaps(Array.isArray(data.openRequests) ? data.openRequests : []);
    }
    if (tplRes?.ok) {
      const data = await tplRes.json();
      setTemplates(Array.isArray(data.templates) ? data.templates : []);
    }
    if (ovRes?.ok) {
      const data = await ovRes.json();
      const list: MemberLite[] = (data.members || []).map((m: MemberLite) => ({ name: m.name, email: m.email }));
      if (data.me?.email) list.unshift({ name: data.me.name || "Ich", email: data.me.email });
      setMembers(list);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Composer-Aktionen (Abwesenheit beantragen/entscheiden) frisch einlesen.
  useEffect(() => {
    const refresh = () => void load();
    window.addEventListener("schifta:absences-changed", refresh);
    return () => window.removeEventListener("schifta:absences-changed", refresh);
  }, [load]);

  const loadReport = useCallback(async (m: string) => {
    const res = await fetch(`/api/admin/report?month=${m}`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) setReport(await res.json());
  }, []);

  useEffect(() => {
    void loadReport(month);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function decideAbsence(id: string, decision: "genehmigt" | "abgelehnt") {
    setBusy(true);
    await fetch("/api/absences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "decide", id, decision }),
    }).catch(() => null);
    setBusy(false);
    void load();
  }

  async function setVacationDays(email: string) {
    const days = Number(daysDraft[email]);
    if (!Number.isFinite(days)) return;
    setBusy(true);
    await fetch("/api/absences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "vacationDays", email, days }),
    }).catch(() => null);
    setBusy(false);
    void load();
  }

  async function decideSwap(id: string, decision: "genehmigt" | "abgelehnt") {
    setBusy(true);
    setHint("");
    const res = await fetch("/api/swaps", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "decide", requestId: id, decision }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const data = res ? await res.json().catch(() => ({})) : {};
      setHint(data.error || "Das hat nicht geklappt.");
      return;
    }
    void load();
  }

  async function createTemplate() {
    if (!tplTitle.trim() || tplDays.length === 0) return;
    setBusy(true);
    const res = await fetch("/api/admin/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: tplTitle.trim(), label: tplLabel.trim() || undefined, startTime: tplStart, endTime: tplEnd || undefined, weekdays: tplDays }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) {
      setTplTitle("");
      setTplLabel("");
      void load();
    }
  }

  async function applyTemplate(t: ShiftTemplate) {
    const forEmail = applyFor[t.id] || members[0]?.email;
    if (!forEmail) return;
    setBusy(true);
    setApplyResult("");
    const res = await fetch("/api/admin/templates", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "apply", templateId: t.id, forEmail, from: applyFrom, to: applyTo }),
    }).catch(() => null);
    setBusy(false);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok) {
      setApplyResult(data.error || "Das hat nicht geklappt.");
      return;
    }
    setApplyResult(
      `${data.created} Einsätze geplant.${data.warnings?.length ? ` Achtung: ${data.warnings.join(" ")}` : ""}`,
    );
    void load();
  }

  async function deleteTemplate(id: string) {
    setBusy(true);
    await fetch("/api/admin/templates", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", templateId: id }),
    }).catch(() => null);
    setBusy(false);
    void load();
  }

  async function loadCover(absence: Absence) {
    const from = absence.from;
    const end = new Date(`${absence.to}T12:00:00`);
    const start = new Date(`${absence.from}T12:00:00`);
    const clipped = new Date(start);
    clipped.setDate(clipped.getDate() + 61);
    const to = (end < clipped ? absence.to : `${clipped.getFullYear()}-${String(clipped.getMonth() + 1).padStart(2, "0")}-${String(clipped.getDate()).padStart(2, "0")}`);
    const res = await fetch(`/api/admin/calendar?from=${from}&to=${to}`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setCalByAbsence((prev) => ({ ...prev, [absence.id]: data.members || [] }));
    }
  }

  function freeColleagues(absence: Absence, date: string): CalMember[] {
    const cal = calByAbsence[absence.id] || [];
    return cal.filter((m) => {
      if (m.email.toLowerCase() === absence.userEmail.toLowerCase()) return false;
      if (m.entries.some((e) => e.date === date)) return false;
      const absent = absences.some(
        (a) => a.userEmail.toLowerCase() === m.email.toLowerCase() && a.status === "genehmigt" && a.from <= date && date <= a.to,
      );
      return !absent;
    });
  }

  async function reassign(entryId: string, fromEmail: string, toEmail: string) {
    if (!toEmail) return;
    setBusy(true);
    setHint("");
    const res = await fetch("/api/admin/reassign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entryId, fromEmail, toEmail }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const data = res ? await res.json().catch(() => ({})) : {};
      setHint(data.error || "Übertragen hat nicht geklappt.");
      return;
    }
    setHint("Einsatz übertragen.");
    // Betroffene Abwesenheits-Kalender neu laden
    setCalByAbsence({});
    void load();
  }

  const openAbsences = absences.filter((a) => a.status === "beantragt");
  const approvedUpcoming = absences.filter((a) => a.status === "genehmigt" && a.to >= todayStr());

  return (
    <div>
      <h3 className="mt-12 text-section font-bold tracking-tight">Planung & Team</h3>
      {hint && <p className="mt-2 text-[13px] text-soft">{hint}</p>}

      {/* Offene Anträge */}
      <p className="mt-6 text-[15px] font-semibold">Offene Anträge</p>
      {openAbsences.length === 0 ? (
        <p className="mt-2 text-[15px] text-faint">Keine offenen Anträge.</p>
      ) : (
        <ul className="mt-2 flex flex-col">
          {openAbsences.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-divider py-3.5">
              <div className="min-w-0">
                <p className="text-[15px] font-semibold">
                  {ABSENCE_LABELS[a.kind]} · {a.userName}
                </p>
                <p className="text-[13px] text-faint">
                  {dateLabel(a.from)} – {dateLabel(a.to)}
                  {a.note ? ` · ${a.note}` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => decideAbsence(a.id, "genehmigt")}
                  className="rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                >
                  Genehmigen
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => decideAbsence(a.id, "abgelehnt")}
                  className="rounded-full bg-white px-4 py-2 text-[13px] font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
                >
                  Ablehnen
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Vertretungen */}
      {approvedUpcoming.length > 0 && (
        <>
          <p className="mt-8 text-[15px] font-semibold">Vertretungen für genehmigte Abwesenheiten</p>
          <div className="mt-2 flex flex-col gap-3">
            {approvedUpcoming.map((a) => {
              const cal = calByAbsence[a.id];
              const absentMember = cal?.find((m) => m.email.toLowerCase() === a.userEmail.toLowerCase());
              const affected = (absentMember?.entries || []).filter((e) => e.date >= a.from && e.date <= a.to);
              return (
                <div key={a.id} className="rounded-card bg-fill p-4">
                  <p className="text-[15px] font-semibold">
                    {a.userName} · {ABSENCE_LABELS[a.kind]} · {dateLabel(a.from)} – {dateLabel(a.to)}
                  </p>
                  {!cal ? (
                    <button
                      type="button"
                      onClick={() => loadCover(a)}
                      className="mt-2 rounded-full bg-white px-4 py-2 text-[13px] font-semibold ring-1 ring-line transition hover:bg-fill"
                    >
                      Betroffene Einsätze + freie Kollegen anzeigen
                    </button>
                  ) : affected.length === 0 ? (
                    <p className="mt-1 text-[13px] text-soft">Keine Einsätze in diesem Zeitraum — keine Vertretung nötig.</p>
                  ) : (
                    <ul className="mt-2 flex flex-col gap-2">
                      {affected.map((e) => {
                        const free = freeColleagues(a, e.date);
                        const pickKey = `${a.id}:${e.id}`;
                        return (
                          <li key={e.id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-white px-3 py-2.5 ring-1 ring-line">
                            <span className="min-w-0 flex-1 text-[14px]">
                              <strong>{e.title}</strong> · {dateLabel(e.date)} · {e.startTime}
                              {e.endTime ? `–${e.endTime}` : ""} Uhr
                            </span>
                            {free.length === 0 ? (
                              <span className="text-[13px] text-faint">Niemand frei an dem Tag</span>
                            ) : (
                              <>
                                <select
                                  value={coverPick[pickKey] || free[0].email}
                                  onChange={(ev) => setCoverPick((prev) => ({ ...prev, [pickKey]: ev.target.value }))}
                                  className={smallInputCls}
                                  aria-label="Vertretung wählen"
                                >
                                  {free.map((m) => (
                                    <option key={m.email} value={m.email}>
                                      {m.name}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => reassign(e.id, a.userEmail, coverPick[pickKey] || free[0].email)}
                                  className="rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                                >
                                  Übertragen
                                </button>
                              </>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Tausch-Anfragen */}
      {openSwaps.length > 0 && (
        <>
          <p className="mt-8 text-[15px] font-semibold">Tausch-Anfragen</p>
          <ul className="mt-2 flex flex-col">
            {openSwaps.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-divider py-3.5">
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold">„{s.entryTitle}"</p>
                  <p className="text-[13px] text-faint">
                    {dateLabel(s.entryDate)} · {s.entryStartTime} Uhr · {s.fromName} → {s.toName}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => decideSwap(s.id, "genehmigt")}
                    className="rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                  >
                    Freigeben
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => decideSwap(s.id, "abgelehnt")}
                    className="rounded-full bg-white px-4 py-2 text-[13px] font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
                  >
                    Ablehnen
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Urlaubskonten */}
      {balances.length > 0 && (
        <>
          <p className="mt-8 text-[15px] font-semibold">Urlaubskonten</p>
          <ul className="mt-2 flex flex-col">
            {balances.map((b) => (
              <li key={b.email} className="flex flex-wrap items-center justify-between gap-3 border-b border-divider py-3.5">
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold">{b.name}</p>
                  <p className="text-[13px] text-faint">
                    {b.approvedDays} genehmigt · {b.pendingDays} offen · {b.remaining} übrig
                  </p>
                </div>
                <span className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={366}
                    value={daysDraft[b.email] ?? String(b.entitlement)}
                    onChange={(e) => setDaysDraft((prev) => ({ ...prev, [b.email]: e.target.value }))}
                    className={`${smallInputCls} w-20`}
                    aria-label={`Urlaubsanspruch für ${b.name}`}
                  />
                  <span className="text-[13px] text-faint">Tage</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setVacationDays(b.email)}
                    className="rounded-full bg-white px-4 py-2 text-[13px] font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
                  >
                    Setzen
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Schicht-Vorlagen */}
      <p className="mt-8 text-[15px] font-semibold">Schicht-Vorlagen</p>
      <div className="mt-2 rounded-card bg-fill p-4">
        <input value={tplTitle} onChange={(e) => setTplTitle(e.target.value)} placeholder="Titel — z. B. Unterhaltsreinigung Büro Nord" className={inputCls} />
        <input value={tplLabel} onChange={(e) => setTplLabel(e.target.value)} placeholder="Objekt / Ort (optional)" className={`${inputCls} mt-2`} />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <input type="time" value={tplStart} onChange={(e) => setTplStart(e.target.value)} className={inputCls} aria-label="Start" />
          <input type="time" value={tplEnd} onChange={(e) => setTplEnd(e.target.value)} className={inputCls} aria-label="Ende" />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {WEEKDAYS.map((label, day) => (
            <button
              key={label}
              type="button"
              onClick={() => setTplDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()))}
              className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition ${
                tplDays.includes(day) ? "bg-ink text-white" : "bg-white text-soft ring-1 ring-line hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={busy || !tplTitle.trim() || tplDays.length === 0}
          onClick={createTemplate}
          className="mt-3 rounded-full bg-ink px-6 py-3 text-base font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
        >
          Vorlage anlegen
        </button>
      </div>

      {templates.length > 0 && (
        <ul className="mt-3 flex flex-col gap-3">
          {templates.map((t) => (
            <li key={t.id} className="rounded-card bg-white p-4 ring-1 ring-line">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold">{t.title}</p>
                  <p className="text-[13px] text-faint">
                    {t.weekdays.map((d) => WEEKDAYS[d]).join(", ")} · {t.startTime}
                    {t.endTime ? `–${t.endTime}` : ""} Uhr
                    {t.label ? ` · ${t.label}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => deleteTemplate(t.id)}
                  className="shrink-0 rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
                >
                  Löschen
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <select
                  value={applyFor[t.id] || members[0]?.email || ""}
                  onChange={(e) => setApplyFor((prev) => ({ ...prev, [t.id]: e.target.value }))}
                  className={smallInputCls}
                  aria-label="Mitarbeiter für Vorlage"
                >
                  {members.map((m) => (
                    <option key={m.email} value={m.email}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <input type="date" value={applyFrom} onChange={(e) => setApplyFrom(e.target.value)} className={smallInputCls} aria-label="Anwenden von" />
                <input type="date" value={applyTo} onChange={(e) => setApplyTo(e.target.value)} className={smallInputCls} aria-label="Anwenden bis" />
                <button
                  type="button"
                  disabled={busy || members.length === 0}
                  onClick={() => applyTemplate(t)}
                  className="rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                >
                  Anwenden
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {applyResult && <p className="mt-2 text-[13px] text-soft">{applyResult}</p>}

      {/* Auswertung + Lohn */}
      <p className="mt-8 text-[15px] font-semibold">Auswertung & Lohn-Vorbereitung</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          type="month"
          value={month}
          onChange={(e) => {
            setMonth(e.target.value);
            void loadReport(e.target.value);
          }}
          className={smallInputCls}
          aria-label="Monat"
        />
        <a
          href={`/api/admin/payroll?month=${month}`}
          className="rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-ink/70"
        >
          Lohn-CSV herunterladen
        </a>
      </div>
      {report && (
        <>
          <ul className="mt-2 flex flex-col">
            {report.rows.map((r) => (
              <li key={r.email} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-divider py-3">
                <span className="text-[15px] font-semibold">{r.name}</span>
                <span className="text-[13px] text-soft">
                  Ist {hours(r.workedMinutes)} · Soll {hours(r.plannedMinutes)} · Fahrzeit {hours(r.driveMinutes)} · {r.workDays} Tage · Urlaub {r.vacationDays} · Krank {r.sickDays}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[13px] text-faint">
            Rechnungen: {report.invoices.openCount} offen ({report.invoices.openSum.toFixed(2).replace(".", ",")} €) ·{" "}
            {report.invoices.paidCount} bezahlt ({report.invoices.paidSum.toFixed(2).replace(".", ",")} €)
          </p>
        </>
      )}
    </div>
  );
}
