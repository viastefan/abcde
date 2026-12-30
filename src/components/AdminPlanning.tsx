"use client";

import { useCallback, useEffect, useState } from "react";
import { ABSENCE_LABELS, type Absence, type ShiftTemplate, type SwapRequest } from "@/lib/types";
import { EmptyState } from "./UiStates";
import ExpensesAdmin from "./ExpensesAdmin";
import MoneyOverview from "./MoneyOverview";
import PayrollAdmin from "./PayrollAdmin";
import ProtocolAdmin from "./ProtocolAdmin";
import { DateInput, TimeInput } from "./TimeField";
import ApproveDialog, { absenceAsk, type ApproveAsk } from "./ApproveDialog";
import { useT } from "@/lib/i18n/client";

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
type CoverSuggestion = { email: string; name: string; score: number; reasons: string[] };
type CoverOccurrence = {
  entry: { id: string; date: string; startTime: string; endTime?: string; title: string };
  taskId: string | null;
  planTitle: string | null;
  siteName: string | null;
  suggestions: CoverSuggestion[];
};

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
  const { t: tr, locale } = useT();
  const [ask, setAsk] = useState<ApproveAsk | null>(null);
  const [me, setMe] = useState("");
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
  // Vertretungen (Bündel 8: Vorschläge der Cover-API)
  const [coverByAbsence, setCoverByAbsence] = useState<Record<string, CoverOccurrence[]>>({});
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
      setMe(data.me?.email || "");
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
      setHint(data.error || "Fehlgeschlagen.");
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
      setApplyResult(data.error || "Fehlgeschlagen.");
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

  /** Vertretungs-Vorschläge der Cover-API zu einer Abwesenheit laden. */
  async function loadCover(absence: Absence) {
    const res = await fetch(`/api/admin/cover?absenceId=${absence.id}`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setCoverByAbsence((prev) => ({ ...prev, [absence.id]: data.occurrences || [] }));
    }
  }

  /** Übergabe mit einem Tipp bestätigen (Einsatz + Aufgabe wandern). */
  async function confirmCover(absence: Absence, occ: CoverOccurrence, toEmail: string) {
    if (!toEmail) return;
    setBusy(true);
    setHint("");
    const res = await fetch("/api/admin/cover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ absenceId: absence.id, entryId: occ.entry.id, taskId: occ.taskId || undefined, toEmail }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const data = res ? await res.json().catch(() => ({})) : {};
      setHint(data.error || "Übertragen fehlgeschlagen.");
      return;
    }
    setHint("Vertretung übertragen.");
    void loadCover(absence);
    void load();
  }

  /** Vertretungs-Block zu einer Abwesenheit (Vorschläge + 1-Tipp-Übergabe). */
  function coverBlock(absence: Absence) {
    const occurrences = coverByAbsence[absence.id];
    if (!occurrences) {
      return (
        <button
          type="button"
          onClick={() => void loadCover(absence)}
          className="mt-2 rounded-full bg-white px-4 py-2 text-[14px] font-semibold ring-1 ring-line transition hover:bg-fill"
        >
          Vertretung ansehen
        </button>
      );
    }
    if (occurrences.length === 0) {
      return <p className="mt-1 text-[14px] text-soft">Keine Einsätze im Zeitraum.</p>;
    }
    return (
      <ul className="mt-2 flex flex-col gap-2">
        {occurrences.map((occ) => {
          const pickKey = `${absence.id}:${occ.entry.id}`;
          const pick = coverPick[pickKey] || occ.suggestions[0]?.email || "";
          return (
            <li key={occ.entry.id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-white px-3 py-2.5 ring-1 ring-line">
              <span className="min-w-0 flex-1 text-[14px]">
                <strong>{occ.entry.title}</strong> · {dateLabel(occ.entry.date)} · {occ.entry.startTime}
                {occ.entry.endTime ? `–${occ.entry.endTime}` : ""} Uhr
                {occ.siteName ? ` · ${occ.siteName}` : ""}
              </span>
              {occ.suggestions.length === 0 ? (
                <span className="text-[14px] text-faint">Niemand frei</span>
              ) : (
                <>
                  <select
                    value={pick}
                    onChange={(ev) => setCoverPick((prev) => ({ ...prev, [pickKey]: ev.target.value }))}
                    className={smallInputCls}
                    aria-label="Vertretung wählen"
                  >
                    {occ.suggestions.map((s) => (
                      <option key={s.email} value={s.email}>
                        {s.name} — {s.reasons.join(", ")}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void confirmCover(absence, occ, pick)}
                    className="rounded-full bg-ink px-4 py-2 text-[14px] font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                  >
                    Übernehmen
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  const openAbsences = absences.filter((a) => a.status === "beantragt");
  const approvedUpcoming = absences.filter((a) => a.status === "genehmigt" && a.to >= todayStr());

  return (
    <div>
      <h3 className="mt-12 text-section font-bold tracking-tight">Planung & Team</h3>
      {hint && <p className="mt-2 text-[14px] text-soft">{hint}</p>}

      {/* Offene Anträge — Vertretung VOR der Genehmigung regeln (Bündel 8) */}
      <p className="mt-6 text-[15px] font-semibold">Offene Anträge</p>
      {openAbsences.length === 0 ? (
        <EmptyState icon="freigabe" title="Keine offenen Anträge." />
      ) : (
        <ul className="mt-2 flex flex-col">
          {openAbsences.map((a) => (
            <li key={a.id} className=" py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold">
                    {ABSENCE_LABELS[a.kind]} · {a.userName}
                  </p>
                  <p className="text-[14px] text-faint">
                    {dateLabel(a.from)} – {dateLabel(a.to)}
                    {a.note ? ` · ${a.note}` : ""}
                  </p>
                  {a.kind === "krank" && (
                    a.attachment ? (
                      <a href={a.attachment.url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[14px] font-semibold text-primary">
                        Krankmeldung ansehen
                      </a>
                    ) : (
                      <p className="mt-1 text-[14px] text-soft">Noch keine Krankmeldung hochgeladen.</p>
                    )
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setAsk(absenceAsk(tr, locale, a, me, () => decideAbsence(a.id, "genehmigt")))}
                    className="rounded-full bg-fill px-4 py-2 text-[14px] font-semibold text-ink transition hover:bg-line disabled:opacity-50"
                  >
                    Genehmigen
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => decideAbsence(a.id, "abgelehnt")}
                    className="rounded-full bg-white px-4 py-2 text-[14px] font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
                  >
                    Ablehnen
                  </button>
                </div>
              </div>
              {coverBlock(a)}
            </li>
          ))}
        </ul>
      )}

      <ApproveDialog ask={ask} onClose={() => setAsk(null)} />

      {/* Vertretungen für genehmigte Abwesenheiten (Rest-Einsätze) */}
      {approvedUpcoming.length > 0 && (
        <>
          <p className="mt-8 text-[15px] font-semibold">Vertretungen</p>
          <div className="mt-2 flex flex-col gap-3">
            {approvedUpcoming.map((a) => (
              <div key={a.id} className="rounded-card bg-fill p-4">
                <p className="text-[15px] font-semibold">
                  {a.userName} · {ABSENCE_LABELS[a.kind]} · {dateLabel(a.from)} – {dateLabel(a.to)}
                </p>
                {coverBlock(a)}
              </div>
            ))}
          </div>
        </>
      )}

      {/* Tausch-Anfragen */}
      {openSwaps.length > 0 && (
        <>
          <p className="mt-8 text-[15px] font-semibold">Tausch-Anfragen</p>
          <ul className="mt-2 flex flex-col">
            {openSwaps.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold">„{s.entryTitle}"</p>
                  <p className="text-[14px] text-faint">
                    {dateLabel(s.entryDate)} · {s.entryStartTime} Uhr · {s.fromName} → {s.toName}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setAsk({
                      title: tr("ok.swapTitle"),
                      line: `${s.entryTitle}, ${dateLabel(s.entryDate)}, ${s.entryStartTime}`,
                      rows: [[tr("ok.swapFrom"), s.fromName], [tr("ok.swapTo"), s.toName]],
                      effects: [tr("ok.swapFx", { name: s.toName.split(" ")[0] }), tr("ok.others"), tr("ok.both")],
                      run: () => decideSwap(s.id, "genehmigt"),
                    })}
                    className="rounded-full bg-fill px-4 py-2 text-[14px] font-semibold text-ink transition hover:bg-line disabled:opacity-50"
                  >
                    Freigeben
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => decideSwap(s.id, "abgelehnt")}
                    className="rounded-full bg-white px-4 py-2 text-[14px] font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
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
              <li key={b.email} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold">{b.name}</p>
                  <p className="text-[14px] text-faint">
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
                  <span className="text-[14px] text-faint">Tage</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setVacationDays(b.email)}
                    className="rounded-full bg-white px-4 py-2 text-[14px] font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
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
        <input value={tplTitle} onChange={(e) => setTplTitle(e.target.value)} placeholder="Titel, z. B. Unterhaltsreinigung" className={inputCls} />
        <input value={tplLabel} onChange={(e) => setTplLabel(e.target.value)} placeholder="Objekt / Ort (optional)" className={`${inputCls} mt-2`} />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <TimeInput value={tplStart} onChange={(e) => setTplStart(e.target.value)} className={inputCls} aria-label="Start" />
          <TimeInput value={tplEnd} onChange={(e) => setTplEnd(e.target.value)} className={inputCls} aria-label="Ende" />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {WEEKDAYS.map((label, day) => (
            <button
              key={label}
              type="button"
              onClick={() => setTplDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()))}
              className={`rounded-full px-3.5 py-1.5 text-[14px] font-semibold transition ${
                tplDays.includes(day) ? "sel-on" : "bg-white text-soft ring-1 ring-line hover:text-ink"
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
          Anlegen
        </button>
      </div>

      {templates.length > 0 && (
        <ul className="mt-3 flex flex-col gap-3">
          {templates.map((t) => (
            <li key={t.id} className="rounded-card bg-white p-4 ring-1 ring-line">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold">{t.title}</p>
                  <p className="text-[14px] text-faint">
                    {t.weekdays.map((d) => WEEKDAYS[d]).join(", ")} · {t.startTime}
                    {t.endTime ? `–${t.endTime}` : ""} Uhr
                    {t.label ? ` · ${t.label}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => deleteTemplate(t.id)}
                  className="shrink-0 rounded-full bg-white px-3 py-1.5 text-[14px] font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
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
                <DateInput value={applyFrom} onChange={(e) => setApplyFrom(e.target.value)} className={smallInputCls} aria-label="Anwenden von" />
                <DateInput value={applyTo} onChange={(e) => setApplyTo(e.target.value)} className={smallInputCls} aria-label="Anwenden bis" />
                <button
                  type="button"
                  disabled={busy || members.length === 0}
                  onClick={() => applyTemplate(t)}
                  className="rounded-full bg-ink px-4 py-2 text-[14px] font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                >
                  Anwenden
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {applyResult && <p className="mt-2 text-[14px] text-soft">{applyResult}</p>}

      {/* Auswertung + Lohn (Bündel 8: Export mit Zuschlägen + Geld) */}
      <p className="mt-8 text-[15px] font-semibold">Auswertung & Lohn</p>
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
          className="rounded-full bg-white px-4 py-2 text-[14px] font-semibold ring-1 ring-line transition hover:bg-fill"
        >
          Lohn-CSV (einfach)
        </a>
      </div>
      {report && (
        <ul className="mt-2 flex flex-col">
          {report.rows.map((r) => (
            <li key={r.email} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
              <span className="text-[15px] font-semibold">{r.name}</span>
              <span className="text-[14px] text-soft">
                Ist {hours(r.workedMinutes)} · Soll {hours(r.plannedMinutes)} · Fahrzeit {hours(r.driveMinutes)} · {r.workDays} Tage · Urlaub {r.vacationDays} · Krank {r.sickDays}
              </span>
            </li>
          ))}
        </ul>
      )}
      <PayrollAdmin month={month} />
      <MoneyOverview />
      <ExpensesAdmin month={month} />
      <ProtocolAdmin month={month} />
    </div>
  );
}
