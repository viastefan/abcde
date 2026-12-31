"use client";

/**
 * Admin-Protokoll (Bündel 13, Prüfsicherheit): Ketten-Status
 * (nachgerechnet), Firmen-Garantie, die letzten Protokoll-Einträge
 * und je Schicht die Nachweis-Fakten (Start-Zeiten und -Orte,
 * Datensatz-Version, Inhalts-Prüfsumme, Freigabe, Unterschriften).
 * Ehrlich: eine Prüfsummen-Kette — kein Siegel, keine Blockchain.
 */
import { useCallback, useEffect, useState } from "react";
import AccountDownloads from "./PdfShare";

const GARANTIE_LINE =
  "Unsere Garantie: Dein Arbeitsprotokoll ist fälschungssicher — jede nachträgliche Änderung bleibt für immer sichtbar.";

type Chain = {
  valid: boolean;
  count: number;
  since: string | null;
  brokenSeq?: number;
  reason?: string;
};
type Entry = {
  seq: number;
  at: string;
  kind: string;
  actorName: string;
  summary: string;
  checksum: string;
};
type ShiftRow = {
  id: string;
  userName: string;
  label: string;
  status: string;
  startAt: string;
  endAt?: string;
  startGeo?: { label?: string; lat?: number; lng?: number };
  endGeo?: { label?: string; lat?: number; lng?: number };
  version: number;
  digest: string;
  lateEntry: boolean;
  approval: { status: string; byName: string; at: string } | null;
  employeeSignedAt: string | null;
  customerSignedAt: string | null;
};

const KIND_LABEL: Record<string, string> = {
  "shift.start": "Start",
  "shift.stop": "Ende",
  "shift.sign": "Kunden-Unterschrift",
  "shift.signEmployee": "Arbeitsschein",
  "shift.edit": "Änderung",
  "shift.late": "Nachgereicht",
  "shift.delete": "Löschung",
  "shift.pause": "Pause",
  "shift.resume": "Pause beendet",
  "shift.drive": "Fahrzeit",
  "shift.note": "Foto oder Notiz",
  "shift.closeout": "Abschluss",
  "shift.check": "Prüfung",
  "export.times": "Zeiten-Export",
  "export.staff": "Lohndaten-Export",
  "time.decide": "Freigabe",
  "mcp.call": "KI-Aktion",
  "report.create": "Bericht",
  "export.tax": "Steuer-Export",
  "export.payroll": "Lohn-Export",
  "expense.create": "Ausgabe",
  "expense.update": "Ausgabe geändert",
  "expense.delete": "Ausgabe gelöscht",
  "expense.scan": "Bon-Scan",
  "connector.token.create": "Token erzeugt",
  "connector.token.revoke": "Token widerrufen",
  "connector.byok.set": "Schlüssel hinterlegt",
  "connector.byok.delete": "Schlüssel gelöscht",
};

const fmt = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    : "—";
const geoText = (g?: { label?: string; lat?: number; lng?: number }) =>
  !g ? "ohne Ort" : g.label || (g.lat !== undefined ? `${g.lat.toFixed(4)}, ${g.lng?.toFixed(4)}` : "Ort erfasst");

export default function ProtocolAdmin({ month }: { month: string }) {
  const [chain, setChain] = useState<Chain | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [shifts, setShifts] = useState<ShiftRow[]>([]);

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/protocol?month=${month}`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setChain(data.chain);
      setEntries(data.entries);
      setShifts(data.shifts);
    }
  }, [month]);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="mt-8">
      <div className="flex items-start gap-3">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0 text-primary" aria-hidden>
          <path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
        <div className="min-w-0">
          <h3 className="text-section font-bold tracking-tight">Protokoll</h3>
          <p className="mt-1 text-[14px] font-semibold leading-[1.5]">{GARANTIE_LINE}</p>
          {chain &&
            (chain.valid ? (
              <p className="mt-1 text-[14px] font-semibold text-primary">
                Kette geprüft ✓ — lückenlos{chain.since ? ` seit ${new Date(chain.since).toLocaleDateString("de-DE")}` : ""} · {chain.count} Einträge
              </p>
            ) : (
              <p className="mt-1 text-[14px] font-semibold text-danger is-plain">
                Kette gebrochen bei Eintrag Nr. {chain.brokenSeq}
                {chain.reason ? ` — ${chain.reason}` : ""}. Eine nachträgliche Änderung ist damit nachweisbar.
              </p>
            ))}
          <p className="mt-1 text-[14px] leading-[1.5] text-faint">
            Prüfsummen-Kette (SHA-256): Jeder Eintrag enthält die Prüfsumme des vorherigen. Das beweist
            Änderungen — es ist kein amtliches Siegel und keine Blockchain.
          </p>
        </div>
      </div>

      <ul className="mt-3 flex flex-col">
        {shifts.map((s) => (
          <li key={s.id} className=" py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-[15px] font-semibold tracking-tight">
                {s.userName} · {s.label || "Ohne Objekt"}
              </span>
              <span className="text-[14px] tabular-nums text-faint">
                v{s.version} · Prüfsumme {s.digest}
              </span>
            </div>
            <p className="mt-0.5 text-[14px] leading-[1.5] text-soft">
              {fmt(s.startAt)} ({geoText(s.startGeo)}) → {fmt(s.endAt)} ({geoText(s.endGeo)})
              {s.lateEntry ? " · Nachtrag" : ""}
              {s.approval ? ` · ${s.approval.status === "approved" ? "freigegeben" : "abgelehnt"} von ${s.approval.byName}` : " · ohne Freigabe"}
              {s.employeeSignedAt ? " · Arbeitsschein unterschrieben" : ""}
              {s.customerSignedAt ? " · Kunde unterschrieben" : ""}
            </p>
          </li>
        ))}
        {!shifts.length && <li className="py-3 text-sm text-faint">Keine Schichten in diesem Monat.</li>}
      </ul>

      <h4 className="mt-5 text-[14px] font-bold tracking-tight">Letzte Protokoll-Einträge</h4>
      <ul className="mt-1 flex flex-col">
        {entries.map((e) => (
          <li key={e.seq} className="flex items-baseline gap-3 py-2.5">
            <span className="shrink-0 text-[14px] tabular-nums text-faint">#{e.seq}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold tracking-tight">
                {KIND_LABEL[e.kind] || e.kind} · {e.actorName}
              </span>
              <span className="block truncate text-[14px] text-faint">{e.summary}</span>
            </span>
            <span className="shrink-0 text-[14px] tabular-nums text-faint">
              {fmt(e.at)} · {e.checksum.slice(0, 8)}
            </span>
          </li>
        ))}
        {!entries.length && <li className="py-3 text-sm text-faint">Noch keine Einträge — die Kette startet mit der ersten Aktion.</li>}
      </ul>
      <AccountDownloads only={["protocol"]} className="mt-4" />
    </section>
  );
}
