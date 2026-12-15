"use client";

/**
 * „Wann war die letzte Fensterreinigung?" (Stefan, 15.12.2026): Wird an einem
 * Objekt etwas Wiederkehrendes fällig, sagt es die App der Leitung beim Öffnen.
 * Einplanen, als erledigt eintragen oder später. `list`: alle Objekte als Übersicht.
 */
import { useCallback, useEffect, useState } from "react";
import type { SiteDue } from "@/lib/service-scan";
import ObjectIcon from "./ObjectIcon";
import { QUICK_TASK_EVENT } from "./QuickTask";
import Sheet from "./Sheet";
import { DateInput } from "./TimeField";

const de = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
const ago = (n: number) => (n === 0 ? "heute" : n === 1 ? "gestern" : n < 60 ? `vor ${n} Tagen` : `vor ${Math.round(n / 30)} Monaten`);

export function DueList({ site, onlyDue = false, onEmpty }: { site?: string; onlyDue?: boolean; onEmpty?: () => void }) {
  const [due, setDue] = useState<SiteDue[] | null>(null);
  const [today, setToday] = useState("");
  const [pick, setPick] = useState("");
  const [day, setDay] = useState("");
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    const r = await fetch("/api/services", { cache: "no-store" }).catch(() => null);
    if (!r?.ok) return setDue([]);
    const j = await r.json();
    setDue(j.due);
    setToday(j.today);
  }, []);
  useEffect(() => {
    void load();
    const on = () => void load();
    window.addEventListener("schifta:onsite", on);
    return () => window.removeEventListener("schifta:onsite", on);
  }, [load]);
  const list = (due || []).filter((d) => (!site || d.siteName === site) && (!onlyDue || (!d.snoozed && (d.state === "bald" || d.state === "ueberfaellig"))));
  useEffect(() => { if (due && !list.length) onEmpty?.(); });
  async function send(d: SiteDue, body: Record<string, unknown>) {
    setErr("");
    const r = await fetch("/api/services", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ site: d.siteId, service: d.service, ...body }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) return setErr(j?.error || "Das hat nicht geklappt.");
    setPick("");
    setDue(j.due);
  }
  if (!list.length) return null;
  return (
    <ul className="du">
      {list.map((d) => {
        const key = `${d.siteId}:${d.service}`;
        const since = d.last ? Math.round((Date.parse(today) - Date.parse(d.last)) / 86_400_000) : null;
        return (
          <li key={key} className={`is-${d.state}`}>
            <div className="du-top">
              {!site && <ObjectIcon name={d.siteName} size={50} />}
              <p className="min-w-0 flex-1"><b>{site ? d.name : `${d.name}, ${d.siteName}`}</b>{d.last ? `Zuletzt ${since !== null ? ago(since) : ""}, am ${de(d.last)}. ` : "Noch nie eingetragen. "}{d.next ? (d.state === "ueberfaellig" ? `War fällig am ${de(d.next)}.` : `Wieder am ${de(d.next)}.`) : `Geplant ist ${d.rhythm}.`}</p>
            </div>
            {pick === key ? (
              <div className="du-day"><DateInput value={day} max={today} onChange={(e) => setDay(e.target.value)} /><button type="button" className="is-main" disabled={!day} onClick={() => void send(d, { action: "done", date: day })}>Eintragen</button></div>
            ) : (
              <div className="du-do">
                <button type="button" className={d.state === "ok" ? "" : "is-main"} onClick={() => window.dispatchEvent(new CustomEvent(QUICK_TASK_EVENT, { detail: { siteName: d.siteName, title: d.name } }))}>Einplanen</button>
                <button type="button" onClick={() => { setPick(key); setDay(today); }}>{d.last ? "War schon" : "Letztes Mal eintragen"}</button>
                {onlyDue && <button type="button" onClick={() => void send(d, { action: "later", days: 7 })}>In einer Woche</button>}
              </div>
            )}
          </li>
        );
      })}
      {err && <li className="sd-err" role="alert">{err}</li>}
    </ul>
  );
}

/** Beim Öffnen der App, höchstens einmal am Tag. */
export default function DuePopup() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const key = `schifta:due-seen:${new Date().toISOString().slice(0, 10)}`;
    try { if (localStorage.getItem(key)) return; } catch { return; }
    const timer = window.setTimeout(async () => {
      const j = await fetch("/api/services", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const hit = ((j?.due || []) as SiteDue[]).some((d) => !d.snoozed && (d.state === "bald" || d.state === "ueberfaellig"));
      // Nie über einem anderen Fenster.
      if (!hit || document.querySelector("[role=dialog]")) return;
      try { localStorage.setItem(key, "1"); } catch { /* egal */ }
      setOpen(true);
    }, 4000);
    // „Einplanen" öffnet das Aufgaben-Fenster, dieses geht zu.
    const off = () => setOpen(false);
    window.addEventListener(QUICK_TASK_EVENT, off);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(QUICK_TASK_EVENT, off);
    };
  }, []);
  return (
    <Sheet open={open} onClose={() => setOpen(false)} label="Wieder dran" size="lg">
      <h2 className="os-t">Das ist wieder dran</h2>
      {open && <DueList onlyDue onEmpty={() => setOpen(false)} />}
    </Sheet>
  );
}
