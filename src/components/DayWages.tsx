"use client";

/**
 * Der Tag in Stunden und Geld, für die Leitung (Stefan, 15.12.2026): wer war wo,
 * wie lange, wer war früher fertig, was kostet es. „Aufrunden" schenkt den Rest
 * bis zur vollen Stunde. Ein Tipp auf die Zeile zeigt den Verlauf.
 * `home`: kleine Karte auf „Heute", nur wenn heute schon jemand gearbeitet hat.
 */
import { useCallback, useEffect, useState } from "react";
import type { DayRow } from "@/lib/timesheet";
import { useT } from "@/lib/i18n/client";
import Avatar from "./Avatar";
import ObjectIcon from "./ObjectIcon";
import ShiftEvents from "./ShiftEvents";

const key = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(d);
const hm = (iso: string) => new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });

/** `side`: neben der Woche, Tag und Person kommen von dort. `mine`: nur die eigenen Zeiten. */
export default function DayWages({ home = false, side = false, day: fixed, only, mine = false }: { home?: boolean; side?: boolean; day?: string; only?: string; mine?: boolean }) {
  const { t, locale } = useT();
  const [day, setDay] = useState(() => fixed || key(new Date()));
  const [d, setD] = useState<{ day: string; rows: DayRow[]; lead: boolean; total: number } | null>(null);
  const [open, setOpen] = useState("");
  // Nur eine Schicht gewählt: der Verlauf ist gleich offen.
  useEffect(() => {
    if (!side || !d) return;
    const l = d.rows.filter((r) => (r.minutes > 0 || r.status !== "done") && (!only || r.email === only));
    if (l.length === 1) setOpen(l[0].id);
  }, [side, d, only]);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const eur = (n: number) => n.toLocaleString(locale, { style: "currency", currency: "EUR" });
  const dur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`);
  const load = useCallback(async () => {
    const r = await fetch(`/api/timesheet?day=${day}${mine ? "&mine=1" : ""}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setD(await r.json());
  }, [day, mine]);
  useEffect(() => {
    void load();
    const on = () => void load();
    window.addEventListener("schifta:live-tick", on);
    return () => window.removeEventListener("schifta:live-tick", on);
  }, [load]);
  async function round(r: DayRow, action: "round" | "unround") {
    setBusy(r.id);
    setErr("");
    const x = await fetch("/api/timesheet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, shift: r.id, email: r.email }) }).catch(() => null);
    if (!x?.ok) setErr((await x?.json().catch(() => null))?.error || t("sd.failed"));
    await load();
    setBusy("");
    window.dispatchEvent(new Event("schifta:goodwill"));
  }
  if (!d || (!d.lead && !side)) return side ? <section className="dw" /> : null;
  // Versehentlich gestartete Schichten unter einer Minute stören nur.
  const rows = d.rows.filter((r) => (r.minutes > 0 || r.status !== "done") && (!only || r.email === only));
  const total = rows.reduce((a, r) => a + (r.wage || 0), 0);
  if (home && !rows.some((r) => r.status === "done")) return null;
  const step = (n: number) => { const x = new Date(`${day}T12:00:00`); x.setDate(x.getDate() + n); setOpen(""); setDay(key(x)); };
  const today = key(new Date());
  const missing = rows.some((r) => !r.rate);
  return (
    <section className={`dw ${home ? "is-home mt-10" : side ? "is-side" : ""}`}>
      <header>
        <div className="min-w-0 flex-1">
          <h3 className={home ? "home-h" : ""}>{home ? t("dw.title") : day === today ? t("common.today") : new Date(`${day}T12:00:00`).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}</h3>
          <p>{rows.length ? `${dur(rows.reduce((a, r) => a + r.minutes + (r.goodwill?.minutes || 0), 0))}, ${t("dw.people", { n: new Set(rows.map((r) => r.email)).size })}` : t("dw.none")}</p>
        </div>
        {total > 0 && <strong>{eur(total)}</strong>}
        {!home && !side && (
          <span className="dw-nav">
            <button type="button" onClick={() => step(-1)} aria-label={t("dw.prev")}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7" /></svg></button>
            <button type="button" onClick={() => step(1)} disabled={day >= today} aria-label={t("dw.next")}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg></button>
          </span>
        )}
      </header>
      <ul>
        {rows.map((r) => (
          <li key={r.id}>
            <div className="dw-row">
              <button type="button" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? "" : r.id)}>
                <span className="dw-face"><Avatar name={r.name} email={r.email} avatarUrl={r.avatarUrl} size={48} noMenu />{r.label && <ObjectIcon name={r.label} size={24} />}</span>
                <span className="min-w-0 flex-1">
                  <b>{r.name.split(" ")[0]}{r.early ? <em>{t("dw.early", { n: r.early })}</em> : r.status !== "done" ? <em className="is-live">{t("day.running")}</em> : null}</b>
                  {side && r.label && <span className="block truncate">{r.label}</span>}
                  {[side ? "" : r.label, `${hm(r.startAt)} ${t("absence.until")} ${r.endAt ? hm(r.endAt) : t("dw.now")}`].filter(Boolean).join(", ")}
                </span>
                <span className="dw-sum"><b>{r.wage !== undefined ? eur(r.wage) : dur(r.minutes)}</b>{r.wage !== undefined ? dur(r.minutes) : ""}{r.goodwill ? ` + ${r.goodwill.minutes} min` : ""}</span>
              </button>
              {!d.lead ? null : !r.locked && r.roundTo ? <button type="button" className="dw-up" disabled={busy === r.id} onClick={() => void round(r, "round")}>{t("dw.round", { n: r.roundTo })}</button> : !r.locked && r.goodwill ? <button type="button" className="dw-up is-on" disabled={busy === r.id} onClick={() => void round(r, "unround")}>{t("dw.rounded")}</button> : null}
            </div>
            {open === r.id && <ShiftEvents key={`${r.id}${r.goodwill?.minutes || 0}`} id={r.id} email={r.email} />}
          </li>
        ))}
      </ul>
      {missing && rows.length > 0 && !home && d.lead && <button type="button" className="dw-miss" onClick={() => window.dispatchEvent(new CustomEvent("schifta:go", { detail: { section: "earnings" } }))}>{t("dw.noRate")}</button>}
      {err && <p className="sd-err" role="alert">{err}</p>}
    </section>
  );
}
