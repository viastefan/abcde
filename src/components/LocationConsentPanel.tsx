"use client";

/**
 * Standort-Freigabe (Admin-Genehmigung): Zeigt den eigenen Stand und —
 * für Admins — alle Mitglieder mit Freigabe-Stand und Entscheidungen.
 * Live-Standort läuft nur mit Freigabe (hier) + eigenem Opt-in
 * (Schalter in den Einstellungen). Anfragen benachrichtigen die andere
 * Seite direkt (App-Center + Push).
 */
import { useCallback, useEffect, useState } from "react";
import type { LocationConsent, LocationConsentStatus } from "@/lib/location-consent";

type MemberRow = LocationConsent & { name: string };
type Stand = { solo: boolean; own: LocationConsent | null; members: MemberRow[]; isAdmin?: boolean };

const STATUS_LABEL: Record<LocationConsentStatus, string> = {
  none: "Nicht angefragt",
  pending: "Angefragt — Entscheidung offen",
  approved: "Freigegeben",
  declined: "Abgelehnt",
};

const STATUS_CLS: Record<LocationConsentStatus, string> = {
  none: "bg-fill text-soft",
  pending: "bg-warn/15 text-warn",
  approved: "bg-live/10 text-live",
  declined: "bg-danger/10 text-danger",
};

export default function LocationConsentPanel({ userEmail }: { userEmail: string }) {
  const [stand, setStand] = useState<Stand | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/location-consent", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setStand(await res.json());
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    setNote("");
    const res = await fetch("/api/location-consent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extra }),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    if (res?.ok) {
      setNote(
        action === "request"
          ? "Anfrage ist raus — die andere Seite wurde benachrichtigt."
          : "Gespeichert.",
      );
      void load();
    } else {
      setNote(d?.error || "Das hat nicht geklappt.");
    }
  }

  if (!stand) return <p className="py-8 text-center text-sm font-medium text-soft">Einen Moment …</p>;

  if (stand.solo) {
    return (
      <p className="mt-4 text-[15px] leading-[1.55] text-soft">
        Du arbeitest ohne Firma — du bist dein eigener Admin. Für dich zählt nur dein eigenes
        Opt-in am Schalter „Live-Standort während der Schicht". Eine extra Freigabe gibt es nicht.
      </p>
    );
  }

  const own = stand.own;
  return (
    <div className="mt-5">
      {/* Eigener Stand */}
      <section className="rounded-card bg-white p-5 card-soft">
        <div className="flex items-center justify-between gap-3">
          <h4 className="text-[15.5px] font-bold tracking-tight">Deine Freigabe</h4>
          {own && (
            <span className={`rounded-full px-2.5 py-1 text-[12px] font-bold ${STATUS_CLS[own.status]}`}>
              {STATUS_LABEL[own.status]}
            </span>
          )}
        </div>
        <p className="mt-2 text-[14px] leading-[1.55] text-soft">
          Live-Standort läuft nur mit beidem: Freigabe deines Admins <strong>und</strong> deinem
          eigenen Opt-in — und nur, solange deine Schicht läuft.
        </p>
        {own && (own.status === "none" || own.status === "declined") && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void act("request")}
            className="mt-3.5 rounded-full bg-primary px-5 py-2.5 text-[14px] font-bold text-white transition hover:bg-primary/85 disabled:opacity-50"
          >
            Freigabe beim Admin anfragen
          </button>
        )}
        {own?.status === "pending" && (
          <p className="mt-3 text-[13.5px] font-medium text-soft">
            Angefragt am{" "}
            {own.requestedAt
              ? new Date(own.requestedAt).toLocaleDateString("de-DE", { day: "numeric", month: "long" })
              : "—"}{" "}
            — dein Admin wurde benachrichtigt.
          </p>
        )}
      </section>

      {/* Admin: alle Mitglieder */}
      {stand.isAdmin && (
        <section className="mt-4 rounded-card bg-white p-5 card-soft">
          <h4 className="text-[15.5px] font-bold tracking-tight">Team-Freigaben</h4>
          <p className="mt-1.5 text-[13.5px] leading-[1.5] text-soft">
            Du entscheidest, für wen der Live-Standort laufen darf. Ohne deine Freigabe wird
            nichts geteilt — das Opt-in der Person bleibt zusätzlich nötig.
          </p>
          <ul className="mt-4 flex flex-col gap-2.5">
            {stand.members.map((m) => (
              <li key={m.email} className="rounded-2xl bg-fill px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-semibold">{m.name}</span>
                    <span className="block truncate text-[12.5px] text-faint">{m.email}</span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold ${STATUS_CLS[m.status]}`}>
                    {STATUS_LABEL[m.status]}
                  </span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {m.status === "pending" && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void act("decide", { email: m.email, approve: true })}
                        className="rounded-full bg-live px-4 py-2 text-[13px] font-bold text-white transition hover:opacity-85 disabled:opacity-50"
                      >
                        Genehmigen
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void act("decide", { email: m.email, approve: false })}
                        className="rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-danger ring-1 ring-line transition hover:bg-danger/10 disabled:opacity-50"
                      >
                        Ablehnen
                      </button>
                    </>
                  )}
                  {m.status === "approved" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void act("revoke", { email: m.email })}
                      className="rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-danger ring-1 ring-line transition hover:bg-danger/10 disabled:opacity-50"
                    >
                      Freigabe zurücknehmen
                    </button>
                  )}
                  {(m.status === "none" || m.status === "declined") && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void act("request", { email: m.email })}
                      className="rounded-full bg-white px-4 py-2 text-[13px] font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
                    >
                      Für {m.name.split(" ")[0]} anfragen
                    </button>
                  )}
                </div>
              </li>
            ))}
            {stand.members.length === 0 && (
              <li className="text-sm font-medium text-soft">Noch keine Team-Mitglieder.</li>
            )}
          </ul>
        </section>
      )}
      {note && <p className="mt-3 rounded-2xl bg-secondary-soft px-4 py-3 text-[14px] font-medium">{note}</p>}
      <p className="mt-3 text-[12.5px] font-medium text-faint">
        Angemeldet als {userEmail}. Entscheidungen werden der anderen Seite sofort mitgeteilt.
      </p>
    </div>
  );
}
