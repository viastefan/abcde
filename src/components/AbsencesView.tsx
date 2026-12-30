"use client";

import { useCallback, useEffect, useState } from "react";
import { ABSENCE_LABELS, type Absence, type AbsenceKind } from "@/lib/types";
import { useT } from "@/lib/i18n/client";
import ApproveDialog, { absenceAsk, type ApproveAsk } from "./ApproveDialog";
import type { Vacation } from "@/lib/vacation";
import Avatar from "./Avatar";
import RangeCalendar from "./RangeCalendar";
import NelloFill, { str } from "./NelloFill";

type TFn = (key: string, vars?: Record<string, string | number>) => string;

type Person = Vacation & { email: string; name: string; avatarUrl?: string };
type Preview = { days: number; holidays: string[]; left?: number; shifts: number; othersOff: number; overlap: boolean };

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
  const [ask, setAsk] = useState<ApproveAsk | null>(null);
  const kindLabel = (k: AbsenceKind) => tr(`absence.kind.${k}`);
  const [hasCompany, setHasCompany] = useState<boolean | null>(null);
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [vacation, setVacation] = useState<Vacation | null>(null);
  const [kind, setKind] = useState<AbsenceKind>("urlaub");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [open, setOpen] = useState<Absence[]>([]);
  const [info, setInfo] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");
  const [mail, setMail] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/absences", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = await res.json();
    setHasCompany(Boolean(data.company));
    setVacation(data.vacation || null);
    // Die API liefert Admins alle Anträge der Firma — hier nur die eigenen
    // (die Firmen-Ansicht mit Entscheidungen steht im Admin-Bereich).
    const myEmail = String(data.me?.email || "").toLowerCase();
    setMail(myEmail);
    const all: Absence[] = Array.isArray(data.absences) ? data.absences : [];
    setAbsences(all.filter((a) => a.userEmail.toLowerCase() === myEmail));
    setPeople(Array.isArray(data.balances) ? data.balances : []);
    setOpen(data.me?.role === "lead" ? all.filter((a) => a.status === "beantragt") : []);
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

  // Was kostet der Zeitraum, was bleibt, was fällt hinein? Der Server rechnet.
  useEffect(() => {
    if (!from) return setInfo(null);
    let alive = true;
    void fetch(`/api/absences?kind=${kind}&from=${from}&to=${to || from}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && setInfo(d?.preview || null))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [kind, from, to]);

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

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    const res = await fetch("/api/absences", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    if (!res?.ok) setHint((await res?.json().catch(() => null))?.error || tr("absence.failed"));
    await load();
    setBusy(false);
    window.dispatchEvent(new Event("schifta:schedule-changed"));
  }

  const mine = absences;
  const num = (n: number) => (n === 1 ? tr("ab.day1") : tr("ab.days", { n }));
  const actionLabel = kind === "urlaub" ? tr("absence.requestVacation") : kind === "krank" ? tr("absence.sendSick") : tr("absence.sendRequest");
  const dots = vacation ? Math.min(60, vacation.entitlement + vacation.carry) : 0;
  const span = (a: { from: string; to: string }) => `${dateLabel(a.from, locale)}${a.to !== a.from ? ` ${tr("absence.until")} ${dateLabel(a.to, locale)}` : ""}`;
  return (
    <div className="ab3">
      {vacation && (
        <section className="ab-acc">
          <p className="ab-left"><b>{vacation.remaining}</b><span>{tr("ab.leftIn", { year: vacation.year })}</span></p>
          <div className="ab-dots" aria-hidden>
            {Array.from({ length: dots }, (_, i) => (
              <i key={i} style={{ ["--i" as string]: i }} className={i < vacation.taken ? "is-used" : i < vacation.approvedDays ? "is-plan" : i < vacation.approvedDays + vacation.pendingDays ? "is-open" : ""} />
            ))}
          </div>
          {vacation.taken + vacation.planned + vacation.pendingDays > 0 && <ul className="ab-leg">
            {vacation.taken > 0 && <li className="is-used"><b>{vacation.taken}</b>{tr("ab.taken")}</li>}
            {vacation.planned > 0 && <li className="is-plan"><b>{vacation.planned}</b>{tr("ab.planned")}</li>}
            {vacation.pendingDays > 0 && <li className="is-open"><b>{vacation.pendingDays}</b>{tr("ab.asked")}</li>}
          </ul>}
          {vacation.carry > 0 && <p className="ab-carry">{tr("ab.carry", { n: num(vacation.carry), date: vacation.carryUntil ? dateLabel(vacation.carryUntil, locale) : "" })}</p>}
          <details className="ab-how">
            <summary>{tr("ab.how")}</summary>
            <ul>{vacation.rules.map((r) => <li key={r}>{r}</li>)}</ul>
          </details>
        </section>
      )}

      <section className="ab-new">
        <NelloFill topic="abwesenheit" example={tr("nf.exAbsence")}
          onFields={(f) => {
            if (["urlaub", "krank", "sonstiges"].includes(str(f, "kind"))) setKind(str(f, "kind") as AbsenceKind);
            if (str(f, "from")) { setFrom(str(f, "from")); setTo(str(f, "to") || str(f, "from")); }
            if (str(f, "note")) setNote(str(f, "note"));
          }} />
        <div className="ab-kinds" role="radiogroup" aria-label={tr("absence.kind")}>
          {(Object.keys(ABSENCE_LABELS) as AbsenceKind[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/icons3d/${k === "urlaub" ? "kalender" : k === "krank" ? "krank" : "sanduhr"}.png`} alt="" aria-hidden />
              {kindLabel(k)}
            </button>
          ))}
        </div>

        <div className="ab-quick">
          {presets(kind, tr).map((p) => (
            <button key={p.label} type="button" onClick={() => { setFrom(p.from); setTo(p.to); }} className={`ab-chip ${from === p.from && (to || from) === p.to ? "is-on" : ""}`}>
              {p.label}
            </button>
          ))}
        </div>
        <RangeCalendar key={from.slice(0, 7)} from={from} to={to} busy={mine.filter((a) => a.status !== "abgelehnt")} onChange={(a, b) => { setFrom(a); setTo(b); }} />

        {from && (
          <div className="ab-pre" role="status">
            <b>{span({ from, to: to || from })}</b>
            {info && (
              <p>
                {info.overlap ? `${tr("ab.overlap")} ` : ""}
                {kind === "urlaub" ? `${tr("ab.costs", { n: num(info.days) })} ` : `${info.days === 1 ? tr("absence.workday1") : tr("absence.workdays", { n: info.days })}. `}
                {info.holidays.length > 0 && kind === "urlaub" ? `${tr("ab.free", { names: info.holidays.join(", ") })} ` : ""}
                {info.left !== undefined ? (info.left < 0 ? `${tr("ab.tooMany", { n: num(-info.left) })} ` : `${tr("ab.after", { n: num(info.left) })} `) : ""}
                {info.shifts > 0 ? `${info.shifts === 1 ? tr("ab.shift1") : tr("ab.shifts", { n: info.shifts })} ` : ""}
                {info.othersOff > 0 && kind === "urlaub" ? (info.othersOff === 1 ? tr("ab.off1") : tr("ab.offN", { n: info.othersOff })) : ""}
              </p>
            )}
          </div>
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
          className="ab-send"
        >
          {busy ? tr("absence.sending") : actionLabel}
        </button>
        {hint && <p className="mt-3 text-center text-[14px] font-medium text-soft">{hint}</p>}
      </section>

      <ApproveDialog ask={ask} onClose={() => setAsk(null)} />

      {open.length > 0 && (
        <section className="ab-list">
          <h3>{tr("ab.waiting")}</h3>
          <ul>
            {open.map((a) => (
              <li key={a.id}>
                <Avatar name={a.userName} email={a.userEmail} avatarUrl={people.find((p) => p.email.toLowerCase() === a.userEmail.toLowerCase())?.avatarUrl} size={48} />
                <p className="min-w-0 flex-1"><b>{a.userEmail.toLowerCase() === mail ? tr("absence.me") : a.userName}</b>{kindLabel(a.kind)}, {span(a)}{a.note ? `. „${a.note}"` : ""}</p>
                <span className="ab-act">
                  <button type="button" disabled={busy} onClick={() => setAsk(absenceAsk(tr, locale, a, mail, () => patch({ action: "decide", id: a.id, decision: "genehmigt" })))}>{tr("sd.approve")}</button>
                  <button type="button" disabled={busy} onClick={() => void patch({ action: "decide", id: a.id, decision: "abgelehnt" })}>{tr("sd.decline")}</button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {mine.length > 0 && (
        <section className="ab-list">
          <h3>{tr("absence.yourRequests")}</h3>
          <ul>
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
                    <button type="button" onClick={() => void fitAgain(a.id)} disabled={busy} className="rounded-full bg-fill px-3.5 py-1.5 text-[14px] font-semibold text-ink transition disabled:opacity-50">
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

      {people.length > 1 && (
        <section className="ab-list">
          <h3>{tr("ab.team")}</h3>
          <ul>
            {[...people].sort((a, b) => a.name.localeCompare(b.name)).map((p) => {
              const all = Math.max(1, p.entitlement + p.carry);
              return (
                <li key={p.email} className="ab-p">
                  <Avatar name={p.name} email={p.email} avatarUrl={p.avatarUrl} size={48} />
                  <div className="min-w-0 flex-1">
                    <p><b>{p.name}</b>{tr("ab.leftOf", { n: p.remaining, all: p.entitlement + p.carry })}{p.planned ? `, ${tr("ab.nPlanned", { n: p.planned })}` : ""}{p.pendingDays ? `, ${tr("ab.nAsked", { n: p.pendingDays })}` : ""}</p>
                    <span className="ab-bar2" aria-hidden><i style={{ width: `${(p.taken / all) * 100}%` }} /><i className="is-plan" style={{ width: `${(p.planned / all) * 100}%` }} /></span>
                    {p.lastYearLeft ? <button type="button" className="ab-take" disabled={busy} onClick={() => void patch({ action: "vacationDays", carry: true, email: p.email, days: p.lastYearLeft })}>{tr("ab.takeCarry", { n: num(p.lastYearLeft), year: p.year - 1 })}</button> : null}
                  </div>
                  <label className="ab-year">
                    <input type="number" inputMode="numeric" min={0} max={60} defaultValue={p.full} key={p.full} aria-label={tr("ab.perYear")} onBlur={(e) => Number(e.target.value) !== p.full && e.target.value !== "" && void patch({ action: "vacationDays", email: p.email, days: Number(e.target.value) })} />
                    {tr("ab.perYear")}
                  </label>
                </li>
              );
            })}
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
