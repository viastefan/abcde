"use client";

import { dayNote } from "@/lib/holidays";
import { useCallback, useEffect, useState } from "react";
import { ABSENCE_LABELS, type Absence, type AbsenceKind } from "@/lib/types";
import { useT } from "@/lib/i18n/client";

type TFn = (key: string, vars?: Record<string, string | number>) => string;

type Vacation = { entitlement: number; approvedDays: number; pendingDays: number; remaining: number };

function dateLabel(iso: string, locale: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short" });
}

function statusChip(status: Absence["status"]) {
  if (status === "genehmigt") return "bg-ink text-paper";
  if (status === "abgelehnt") return "bg-fill text-faint";
  return "bg-fill text-soft";
}

/** Abwesenheiten: Urlaubskonto, Antrag stellen, eigene Anträge verwalten. */
export default function AbsencesView() {
  const { t: tr, locale } = useT();
  const kindLabel = (k: AbsenceKind) => tr(`absence.kind.${k}`);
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
      setHint(data.error || tr("absence.failed"));
      return;
    }
    setFrom("");
    setTo("");
    setNote("");
    setHint(tr("absence.sent"));
    void load();
  }

  async function attach(id: string, file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setHint("");
    try {
      let dataUrl: string = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.onerror = () => rej(new Error("lesen"));
        r.readAsDataURL(file);
      });
      if (file.type.startsWith("image/") && dataUrl.length > 1_500_000) {
        const img = await new Promise<HTMLImageElement>((res, rej) => {
          const i = new Image();
          i.onload = () => res(i);
          i.onerror = () => rej(new Error("bild"));
          i.src = dataUrl;
        });
        const k = Math.min(1, 1800 / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
        dataUrl = c.toDataURL("image/jpeg", 0.82);
      }
      const res = await fetch("/api/absences/attach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, dataUrl, name: file.name }),
      });
      const d = await res.json().catch(() => ({}));
      setHint(res.ok ? "Krankmeldung gespeichert." : d.error || "Der Upload hat nicht geklappt.");
    } catch {
      setHint("Der Upload hat nicht geklappt.");
    }
    setBusy(false);
    void load();
  }

  async function fitAgain(id: string) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    setBusy(true);
    await fetch("/api/absences", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "back", id, lastDay: iso(yesterday) }) }).catch(() => null);
    setBusy(false);
    await load();
    window.dispatchEvent(new Event("schifta:schedule-changed"));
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
  const actionLabel = kind === "urlaub" ? tr("absence.requestVacation") : kind === "krank" ? tr("absence.sendSick") : tr("absence.sendRequest");
  const used = vacation ? vacation.approvedDays : 0;
  const pend = vacation ? vacation.pendingDays : 0;
  const ent = vacation ? Math.max(1, vacation.entitlement) : 1;
  return (
    <div className="ab ab2">
      {vacation && (
        <section className="ab-sum">
          <div className="ab-ring"><svg viewBox="0 0 120 120" aria-hidden>
            <circle cx="60" cy="60" r="50" className="is-track" />
            <circle cx="60" cy="60" r="50" className="is-used" pathLength={100} strokeDasharray={`${Math.min(100, (used / ent) * 100)} 100`} />
            <circle cx="60" cy="60" r="50" className="is-pend" pathLength={100} strokeDasharray={`${Math.min(100, (pend / ent) * 100)} 100`} strokeDashoffset={-Math.min(100, (used / ent) * 100)} />
          </svg>
          <p className="ab-big"><span className="tabular-nums">{vacation.remaining}</span>{tr("absence.days")}</p></div>
          <p className="ab-sub">
            {tr("absence.leftOf", { n: vacation.entitlement })}
            {used > 0 ? `, ${tr("absence.nApproved", { n: used })}` : ""}
            {pend > 0 ? `, ${tr("absence.nOpen", { n: pend })}` : ""}
          </p>
        </section>
      )}

      <section className="ab-card">
        <div className="ab-seg" role="tablist" aria-label={tr("absence.kind")}>
          {(Object.keys(ABSENCE_LABELS) as AbsenceKind[]).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={kind === k}
              onClick={() => setKind(k)}
              className={`ab-seg-b ${kind === k ? "is-on" : ""}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/icons3d/${k === "urlaub" ? "kalender" : k === "krank" ? "glocke" : "sanduhr"}.png`} alt="" aria-hidden />
              {kindLabel(k)}
            </button>
          ))}
        </div>

        <div className="ab-quick">
          {presets(kind, tr).map((p) => (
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
            <span className="ab-date-l">{tr("absence.from")}</span>
            <span className={`ab-date-v ${from ? "" : "is-empty"}`}>{from ? longDate(from, locale) : tr("absence.pickDate")}</span>
            <input
              type="date"
              value={from}
              onChange={(e) => { setFrom(e.target.value); if (to && e.target.value > to) setTo(""); }}
              aria-label={tr("absence.from")}
            />
          </label>
          <label className="ab-date">
            <span className="ab-date-l">{tr("absence.to")}</span>
            <span className={`ab-date-v ${to || from ? "" : "is-empty"}`}>{to ? longDate(to, locale) : from ? longDate(from, locale) : tr("absence.pickDate")}</span>
            <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} aria-label={tr("absence.to")} />
          </label>
        </div>

        {from && (
          <p className="ab-days">
            {days === 1 ? tr("absence.workday1") : tr("absence.workdays", { n: days })}
            {kind === "urlaub" && vacation && days > vacation.remaining ? `, ${tr("absence.moreThanLeft")}` : ""}
          </p>
        )}

        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={tr("absence.notePh")}
          className="ab-note"
        />
        <button
          type="button"
          onClick={submit}
          disabled={busy || !from}
          className="mt-4 h-11 w-full rounded-full bg-ink text-[15px] font-semibold text-paper transition active:scale-[.98] disabled:opacity-40"
        >
          {busy ? tr("absence.sending") : actionLabel}
        </button>
        {hint && <p className="mt-3 text-center text-[14px] font-medium text-soft">{hint}</p>}
      </section>

      {mine.length > 0 && (
        <section className="ab-mine">
          <h3 className="text-section font-bold tracking-tight">{tr("absence.yourRequests")}</h3>
          <ul className="mt-2 flex flex-col">
            {mine.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold">
                    {kindLabel(a.kind)}, {dateLabel(a.from, locale)}{a.to !== a.from ? ` ${tr("absence.until")} ${dateLabel(a.to, locale)}` : ""}
                  </p>
                  {a.note && <p className="truncate text-[14px] font-medium text-soft">{a.note}</p>}
                  {a.kind === "krank" && (
                    a.attachment ? (
                      <a href={a.attachment.url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[14px] font-semibold text-primary">
                        Krankmeldung ansehen
                      </a>
                    ) : (
                      <label className="mt-1 inline-block cursor-pointer text-[14px] font-semibold text-primary">
                        Krankmeldung hochladen
                        <input type="file" accept="image/*,application/pdf" className="sr-only" disabled={busy} onChange={(e) => void attach(a.id, e.target.files?.[0])} />
                      </label>
                    )
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className={`rounded-full px-3 py-1 text-[14px] font-semibold ${statusChip(a.status)}`}>
                    {a.status === "beantragt" ? tr("absence.stOpen") : a.status === "genehmigt" ? tr("absence.stApproved") : tr("absence.stDeclined")}
                  </span>
                  {a.kind === "krank" && a.status !== "abgelehnt" && a.from < iso(new Date()) && a.to >= iso(new Date()) && (
                    <button type="button" onClick={() => void fitAgain(a.id)} disabled={busy} className="rounded-full bg-ink px-3.5 py-1.5 text-[14px] font-semibold text-paper transition disabled:opacity-50">
                      {tr("ap.fit")}
                    </button>
                  )}
                  {a.status === "beantragt" && (
                    <button
                      type="button"
                      onClick={() => cancel(a.id)}
                      disabled={busy}
                      className="rounded-full bg-fill px-3 py-1 text-[14px] font-semibold text-soft transition hover:text-ink disabled:opacity-50"
                    >
                      {tr("absence.withdraw")}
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

function longDate(v: string, locale: string): string {
  return new Date(`${v}T12:00:00`).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
}

/** Werktage (Mo bis Fr) zwischen zwei Daten, beide eingeschlossen. */
function workdays(a: string, b: string): number {
  if (!a) return 0;
  const s = new Date(`${a}T12:00:00`);
  const e = new Date(`${b || a}T12:00:00`);
  let n = 0;
  for (const d = new Date(s); d <= e && n < 400; d.setDate(d.getDate() + 1)) {
    const w = d.getDay();
    if (w !== 0 && w !== 6 && !dayNote(iso(d))?.holiday) n++;
  }
  return n;
}

function presets(kind: AbsenceKind, tr: TFn): { label: string; from: string; to: string }[] {
  const t = new Date();
  const add = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const tomorrow = add(t, 1);
  const toMon = ((8 - t.getDay()) % 7) || 7;
  const mon = add(t, toMon);
  const fri = add(mon, 4);
  if (kind === "krank") {
    return [
      { label: tr("common.today"), from: iso(t), to: iso(t) },
      { label: tr("absence.todayTomorrow"), from: iso(t), to: iso(tomorrow) },
      { label: tr("absence.untilFriday"), from: iso(t), to: iso(add(t, Math.max(0, 5 - t.getDay()))) },
    ];
  }
  return [
    { label: tr("common.tomorrow"), from: iso(tomorrow), to: iso(tomorrow) },
    { label: tr("absence.nextWeek"), from: iso(mon), to: iso(fri) },
    { label: tr("absence.twoWeeks"), from: iso(mon), to: iso(add(fri, 7)) },
  ];
}
