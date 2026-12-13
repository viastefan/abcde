"use client";

import { useCallback, useEffect, useState } from "react";
import { DateInput } from "./TimeField";

/**
 * Kunden-Berichte (11.12.2026): pro Objekt + Zeitraum einen Bericht
 * erzeugen und an den Auftraggeber bringen — PDF per Mail-Queue plus
 * Ablage im Kunden-Login (Dokumente). Darunter das Versand-Protokoll.
 * Ohne Mail-Schlüssel bleibt der Versand ehrlich „vorgemerkt".
 */
type ReportInfo = {
  id: string;
  siteName: string;
  clientEmail: string;
  from: string;
  to: string;
  createdAt: string;
  mailStatus: "queued" | "sent";
  shiftCount: number;
};
type SiteLite = { id: string; name: string; clientEmail?: string };

function monthStart(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}
function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function dateLabel(key: string): string {
  return new Date(`${key}T12:00:00`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export default function ClientReports({ sites }: { sites: SiteLite[] }) {
  const withMail = sites.filter((s) => s.clientEmail);
  const [siteId, setSiteId] = useState("");
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(todayStr());
  const [reports, setReports] = useState<ReportInfo[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/reports", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setReports((await res.json()).reports || []);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!siteId && withMail.length) setSiteId(withMail[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sites]);

  async function send() {
    if (!siteId || busy) return;
    setBusy(true);
    setNote("");
    const res = await fetch("/api/admin/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ siteId, from, to }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (res?.ok) {
      setNote(
        data.report?.mailStatus === "sent"
          ? "Bericht gesendet."
          : "Bericht erstellt — Versand vorgemerkt (Mail-Schlüssel fehlt). Er liegt schon im Kunden-Login bereit.",
      );
      void load();
    } else {
      setNote(data.error || "Hat nicht geklappt.");
    }
    setBusy(false);
  }

  return (
    <div className="mt-6 rounded-card p-5 ring-1 ring-line">
      <h3 className="text-base font-semibold tracking-tight">Kunden-Berichte</h3>
      {withMail.length === 0 ? (
        <p className="mt-2 text-sm text-faint">Kein Objekt mit Kunden-Mail.</p>
      ) : (
        <>
          <div className="mt-4 flex flex-col gap-2">
            <select
              value={siteId}
              onChange={(e) => setSiteId(e.target.value)}
              aria-label="Objekt"
              className="w-full rounded-2xl bg-fill px-4 py-3 text-base outline-none focus:ring-2 focus:ring-ink/70"
            >
              {withMail.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.clientEmail}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <DateInput
                
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                aria-label="Von"
                className="min-w-0 flex-1 rounded-2xl bg-fill px-4 py-3 text-base outline-none focus:ring-2 focus:ring-ink/70"
              />
              <DateInput
                
                value={to}
                onChange={(e) => setTo(e.target.value)}
                aria-label="Bis"
                className="min-w-0 flex-1 rounded-2xl bg-fill px-4 py-3 text-base outline-none focus:ring-2 focus:ring-ink/70"
              />
            </div>
            <button
              onClick={send}
              disabled={busy || !siteId}
              className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
            >
              {busy ? "Wird erstellt …" : "An Kunden senden"}
            </button>
            {note && <p className="text-[14px] text-soft">{note}</p>}
          </div>
          {reports.length > 0 && (
            <ul className="mt-5 flex flex-col">
              {reports.map((r) => (
                <li key={r.id} className=" py-3 first:border-0">
                  <p className="text-[15px] font-medium">
                    {r.siteName} · {dateLabel(r.from)} – {dateLabel(r.to)}
                  </p>
                  <p className="mt-0.5 text-[14px] text-faint">
                    An {r.clientEmail} ·{" "}
                    {new Date(r.createdAt).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })},{" "}
                    {new Date(r.createdAt).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr ·{" "}
                    {r.mailStatus === "sent" ? "gesendet" : "Versand vorgemerkt"} · {r.shiftCount} Schichten
                  </p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
