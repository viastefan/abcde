"use client";

import { useEffect, useState } from "react";
import { everyActive } from "@/lib/active";
import EmptyState from "./EmptyState";
import Avatar from "./Avatar";
import LightMap, { siteColor, type LightMapMarker } from "./LightMap";
import GoogleMap from "./GoogleMap";
import LiveDot from "./LiveDot";
import { coordsText, osmPointUrl } from "@/lib/geo";
import { roleBadgeLabel } from "@/lib/rolebadge";
import { formatDuration } from "@/lib/types";
import RoleBadge from "./RoleBadge";
import InfoChip, { ChipIcon } from "./InfoChip";

/**
 * Admin-Live-Übersicht (Bündel 11): Wer ist gerade im Einsatz — an
 * welchem Objekt, seit wann, mit welchem Start-Standort. Karte
 * (helle LightMap im Apple-Stil, CARTO/OSM) + Liste mit Entfernung
 * und Bereich je Person. Gezeigt werden Start-Punkte — Standort
 * gibt es in Stundello nur im Moment des Schichtstarts, nie als Verlauf.
 * Daten: /api/admin/live, Aktualisierung alle 30 Sekunden.
 */

type LiveEntry = {
  name: string;
  email: string;
  avatarUrl?: string;
  memberRole?: string;
  isOwner?: boolean;
  status: "running" | "paused";
  startAt: string;
  label?: string;
  startGeo?: { lat: number; lng: number; accuracy?: number; at: string };
  site?: { name: string; address?: string; distanceM: number; radiusM: number; within: boolean };
  breakStartedAt?: string;
  breakMinutes?: number;
  livePos?: { lat: number; lng: number; at: string; label?: string; distanceM?: number; within?: boolean; awaySince?: string };
  liveWhy?: "consent" | "asked" | "optin" | "hidden" | "stale";
};
type LiveSite = { id: string; name: string; address?: string; lat: number; lng: number; radiusM: number };
type HourSum = {
  name: string;
  email: string;
  memberRole?: string;
  isOwner?: boolean;
  todayMinutes: number;
  weekMinutes: number;
  monthMinutes: number;
};
type LiveData = {
  company: { id: string; name: string; industry?: string; ownerEmail?: string } | null;
  sites: LiveSite[];
  live: LiveEntry[];
  hours: HourSum[];
};

function hoursText(min: number): string {
  if (min <= 0) return "0 h";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${String(m).padStart(2, "0")} min` : `${h} h`;
}

/** Kurz und gleich breit: „33:15“, „0:00“ (Stunden:Minuten). */
function hm(min: number): string {
  const v = Math.max(0, Math.round(min));
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`;
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}
function distanceText(m: number): string {
  if (m < 1000) return `${m} m`;
  return `${(m / 1000).toLocaleString("de-DE", { maximumFractionDigits: 1 })} km`;
}

export default function LiveOverview({ hoursOnly = false }: { hoursOnly?: boolean } = {}) {
  const [data, setData] = useState<LiveData | null>(null);
  // Vereinbarung zum Live-Standort: die Leitung gibt frei, die Person stimmt in ihrer App einmal zu. Erst beides zusammen zeigt den Standort.
  const [asked, setAsked] = useState<string[]>([]);
  const ask = (email: string) => {
    setAsked((a) => [...a, email]);
    void fetch("/api/location-consent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "decide", approve: true, email }) })
      .then((r) => { if (!r.ok) setAsked((a) => a.filter((x) => x !== email)); })
      .catch(() => setAsked((a) => a.filter((x) => x !== email)));
  };
  const [, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const res = await fetch("/api/admin/live", { cache: "no-store" }).catch(() => null);
      if (alive && res?.ok) setData(await res.json());
    };
    void load();
    const t = everyActive(() => {
      void load();
      setTick((x) => x + 1);
    }, 30000, true);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  if (!data?.company) return null;
  const { live, sites } = data;
  if (hoursOnly) {
    // Team-Unterseite (Team-Paket): nur die Stunden je Person, im Stil der
    // Live-Tafel — die Live-Liste selbst zeigt TeamLive darüber.
    if (!data.hours?.length) return null;
    return (
      <section className="hrs mt-6" aria-label="Stunden">
        <div className="hrs-head">
          <h3 className="hrs-title">Stunden</h3>
          <span className="hrs-col">Heute</span>
          <span className="hrs-col">Woche</span>
          <span className="hrs-col">Monat</span>
        </div>
        <ul className="hrs-list">
          {data.hours.map((h) => {
            const isLive = live.some((e) => e.email === h.email);
            return (
              <li key={h.email} className="hrs-row">
                <span className="hrs-name">
                  <span className="relative shrink-0">
                    <Avatar name={h.name} email={h.email} size={32} />
                    {isLive && <span aria-label="im Einsatz" className="hrs-live" />}
                  </span>
                  <span className="truncate">{h.name}</span>
                </span>
                <span className={`hrs-n ${isLive ? "is-live" : ""}`}>{hm(h.todayMinutes)}</span>
                <span className="hrs-n is-strong">{hm(h.weekMinutes)}</span>
                <span className="hrs-n">{hm(h.monthMinutes)}</span>
              </li>
            );
          })}
        </ul>
      </section>
    );
  }
  // Helle Karte (Apple-Stil, LightMap): Personen-Marker mit dickem
  // Live-Puls + Objekt-Pins in Objektfarben; Tipp öffnet die kleine
  // Detail-Karte am Marker. Standort nur im bestehenden Rahmen
  // (Start-Standort bzw. Live-Position bei Opt-in).
  const mapMarkers: LightMapMarker[] = [
    ...live
      .filter((e) => e.livePos || e.startGeo)
      .map((e) => {
        const p = e.livePos || e.startGeo!;
        return {
          id: `person-${e.email}`,
          lat: p.lat,
          lng: p.lng,
          label: e.name,
          sub: e.site
            ? `${e.site.name}${e.site.address ? ` · ${e.site.address}` : ""}`
            : e.label || "Im Einsatz",
          live: e.status !== "paused",
          paused: e.status === "paused",
          href: osmPointUrl(p.lat, p.lng),
          avatar: <Avatar name={e.name} email={e.email} avatarUrl={e.avatarUrl} size={34} />,
        } satisfies LightMapMarker;
      }),
    ...sites.map((s2) => ({
      id: `site-${s2.id}`,
      lat: s2.lat,
      lng: s2.lng,
      label: s2.name,
      sub: s2.address,
      color: siteColor(s2.name),
      href: osmPointUrl(s2.lat, s2.lng),
    })),
  ];

  return (
    <div className="mt-6 rounded-card p-5 ring-1 ring-line">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-base font-semibold tracking-tight">Live — wer ist da</h3>
        <span className="shrink-0 text-[14px] font-semibold text-soft">
          {live.length} {live.length === 1 ? "Person" : "Personen"} im Einsatz
        </span>
      </div>

      {live.length === 0 ? (
        <EmptyState icon="uhr" title="Gleich geht's los." sub="Sobald jemand die Schicht startet, siehst du es hier live." />
      ) : (
        <>
          {mapMarkers.length > 0 && (
            <div className="mt-4">
              <GoogleMap markers={mapMarkers} height={264} />
            </div>
          )}
          <div className="mt-4 flex flex-col gap-3">
            {live.map((e, i) => {
              const runningMs = Date.now() - new Date(e.startAt).getTime();
              return (
                <article
                  key={e.email}
                  className="person-card rounded-card bg-white p-4 ring-1 ring-line"
                  style={{ animationDelay: `${Math.min(i, 6) * 70}ms` }}
                >
                  <div className="flex items-center gap-2.5">
                    {e.status === "paused" ? (
                      <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-pause" />
                    ) : (
                      <LiveDot />
                    )}
                    <span className="min-w-0 flex-1 truncate text-[16px] font-bold tracking-tight">{e.name}</span>
                    <RoleBadge
                      label={roleBadgeLabel({
                        isOwner: Boolean(e.isOwner),
                        memberRole: e.memberRole,
                        industry: data.company?.industry,
                      })}
                    />
                    <span className="shrink-0 text-[14px] font-semibold tabular-nums text-soft">
                      {formatDuration(runningMs)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-soft">
                    {e.status === "paused"
                      ? `In Pause${e.breakStartedAt ? ` seit ${timeLabel(e.breakStartedAt)} Uhr` : ""}`
                      : `Arbeitet seit ${timeLabel(e.startAt)} Uhr`}
                    {e.site ? ` · ${e.site.name}` : e.label ? ` · ${e.label}` : ""}
                    {e.site?.address ? ` · ${e.site.address}` : ""}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[14px]">
                    {e.startGeo ? (
                      <>
                        <span className={e.site && !e.site.within ? "font-semibold text-warn" : "text-faint"}>
                          Start: {coordsText(e.startGeo)}
                          {e.site
                            ? ` · ${distanceText(e.site.distanceM)} vom Objekt · ${e.site.within ? "im Bereich" : `außerhalb (Radius ${e.site.radiusM} m)`}`
                            : ""}
                        </span>
                        <a
                          href={osmPointUrl(e.startGeo.lat, e.startGeo.lng)}
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-link underline decoration-current/30 underline-offset-2 transition "
                        >
                          Karte
                        </a>
                      </>
                    ) : (
                      <span className="text-faint">Start ohne Standort</span>
                    )}
                  </p>
                  {e.livePos && e.livePos.within === false && e.status === "running" && (
                    <p className="lv-away">
                      Nicht am Objekt: {distanceText(e.livePos.distanceM || 0)} entfernt{e.livePos.awaySince ? `, seit ${timeLabel(e.livePos.awaySince)} Uhr` : ""}
                    </p>
                  )}
                  {!e.livePos && e.liveWhy && (
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[14px] text-faint">
                      <span>
                        {e.liveWhy === "consent" ? "Kein Live-Standort. Die Person kann in ihrer App darum bitten."
                          : e.liveWhy === "asked" ? "Bittet um den Live-Standort für die Schicht."
                          : e.liveWhy === "optin" ? "Kein Live-Standort: Die Person hat in ihrer App noch nicht zugestimmt."
                          : e.liveWhy === "hidden" ? "Kein Live-Standort: Sichtbarkeit steht auf „Niemand“."
                          : "Live-Standort: seit über 5 Minuten kein Signal."}
                      </span>
                      {e.liveWhy === "asked" && (
                        <button type="button" className="lv-ask" disabled={asked.includes(e.email)} onClick={() => ask(e.email)}>
                          {asked.includes(e.email) ? "Bestätigt" : "Bestätigen"}
                        </button>
                      )}
                    </p>
                  )}
                  {e.livePos && (
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[14px]">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-live">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-live" />
                        {e.livePos.within ? `Am Objekt · ${timeLabel(e.livePos.at)} Uhr` : `Live-Standort ${coordsText(e.livePos)} · ${timeLabel(e.livePos.at)} Uhr`}
                      </span>
                      <a
                        href={osmPointUrl(e.livePos.lat, e.livePos.lng)}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-link underline decoration-current/30 underline-offset-2 transition "
                      >
                        Karte
                      </a>
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}

      {/* Stunden-Summen je Mitarbeiter — live aus denselben Daten wie
          Stundenzettel/Lohn (heute / Woche / Monat, Berliner Tag). */}
      {data.hours && data.hours.length > 0 && (
        <div className="mt-6 pt-4">
          <h4 className="text-[14px] font-semibold uppercase tracking-[0.02em] text-faint">Stunden · live</h4>
          <div className="mt-3 flex flex-col gap-2.5">
            {data.hours.map((h, i) => {
              const isLive = live.some((e) => e.email === h.email);
              return (
                <article
                  key={h.email}
                  className="person-card rounded-card bg-white px-4 py-3 ring-1 ring-line"
                  style={{ animationDelay: `${Math.min(i, 6) * 70}ms` }}
                >
                  <div className="flex items-center gap-2.5">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${isLive ? "bg-live" : "bg-line"}`} aria-hidden />
                    <span className="min-w-0 truncate text-[15px] font-semibold tracking-tight">{h.name}</span>
                    <RoleBadge
                      label={roleBadgeLabel({
                        isOwner: Boolean(h.isOwner),
                        memberRole: h.memberRole,
                        industry: data.company?.industry,
                      })}
                    />
                  </div>
                  <p className="mt-1 text-[14px] tabular-nums text-soft">
                    Heute <strong className="font-semibold text-ink">{hoursText(h.todayMinutes)}</strong>
                    {" · "}Woche <strong className="font-semibold text-ink">{hoursText(h.weekMinutes)}</strong>
                    {" · "}Monat <strong className="font-semibold text-ink">{hoursText(h.monthMinutes)}</strong>
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
