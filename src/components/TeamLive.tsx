"use client";

import { useEffect, useMemo, useState } from "react";
import { everyActive } from "@/lib/active";
import { useT } from "@/lib/i18n/client";
import Avatar from "./Avatar";
import ObjectIcon from "./ObjectIcon";
import GoogleMap from "./GoogleMap";
import InfoChip, { ChipIcon } from "./InfoChip";
import Sheet from "./Sheet";
import type { LightMapMarker } from "./LightMap";

/**
 * Team-Live-Tafel (Team-Paket, 13.12.2026 — Master-Prompt „Team-Container
 * + Standort"). Ersetzt den alten Team-Container mit seinen Kleinst-Zeilen:
 *
 *  - zu: Profilbild-Cluster, „Team" groß und EINE klare Aussage
 *    („2 von 3 gerade im Einsatz");
 *  - auf: je Person eine ruhige Zeile — Bild, Name, genau EIN Status
 *    („Live · Praxis Dr. Sommer" + seit wann / „Startet 14:00 Uhr" /
 *    „Heute frei"), Objektname ungekürzt (bricht um statt abzuschneiden);
 *  - Antippen öffnet das Personen-Detail mit Karte (nur wo der Server
 *    einen Standort liefert — die Sichtbarkeit prüft /api/projects/today
 *    je Betrachter, die Oberfläche zeigt nur, was ankommt).
 *
 * Fremde Profilbilder stehen im Dashboard nur hier (Avatar-Regel).
 * Ohne `people` lädt die Tafel selbst (Team-Unterseite) und aktualisiert
 * sich ruhig jede Minute — kein Sekunden-Flackern.
 */

export type TeamPerson = {
  name: string;
  email: string;
  avatarUrl?: string;
  memberRole?: string;
  isOwner?: boolean;
  live?: boolean;
  paused?: boolean;
  since?: string;
  site?: string;
  geo?: { lat: number; lng: number; kind: "live" | "start" | "site"; at?: string };
  nextStart?: string;
  plannedToday?: boolean;
};

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
}

/** „2:14 Std." bzw. „35 Min." seit einem Zeitpunkt. */
export function runLabel(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (min < 60) return `${min} Min.`;
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")} Std.`;
}

function agoLabel(iso?: string): string {
  if (!iso) return "";
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return "gerade eben";
  if (min < 60) return `vor ${min} Min.`;
  return `vor ${Math.floor(min / 60)} Std.`;
}

function firstName(name: string): string {
  return name.split(" ")[0] || name;
}

export function liveSummary(people: TeamPerson[]): string {
  const live = people.filter((p) => p.live).length;
  if (people.length === 0) return "";
  if (live === 0) return "Niemand im Einsatz";
  if (live === people.length) return people.length === 1 ? "Gerade im Einsatz" : `Alle ${live} im Einsatz`;
  return `${live} von ${people.length} im Einsatz`;
}

/** Der eine Status-Satz je Person. */
function statusText(p: TeamPerson): string {
  if (p.live) return `${p.paused ? "Pause" : "Live"} · ${p.site || "im Einsatz"}`;
  if (p.nextStart) return `Startet ${p.nextStart} Uhr`;
  if (p.plannedToday) return "Heute eingeplant";
  return "Heute frei";
}

function LiveMark({ paused }: { paused?: boolean }) {
  return (
    <span
      aria-hidden
      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
      style={{ background: paused ? "var(--color-pause)" : "var(--color-live)" }}
    />
  );
}

export default function TeamLive({
  people: given,
  isAdmin: givenAdmin,
  variant = "home",
  myEmail,
}: {
  people?: TeamPerson[];
  isAdmin?: boolean;
  /** home = Dashboard-Container (klappt auf) · page = Team-Unterseite (offen, mit Karte). */
  variant?: "home" | "page";
  myEmail?: string;
}) {
  const [loaded, setLoaded] = useState<{ team: TeamPerson[]; isAdmin: boolean } | null>(null);
  // Gesamtübersicht ohne Extra-Tipp (Auftraggeber-Feedback 15.12.2026): bei kleinem
  // Team steht „wer ist wo" am Handy direkt offen im Dashboard.
  const [open, setOpen] = useState(variant === "page" || (given ? given.length > 0 && given.length <= 6 : false));
  const [detail, setDetail] = useState<TeamPerson | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (given) return;
    let alive = true;
    const load = async () => {
      const res = await fetch("/api/projects/today", { cache: "no-store" }).catch(() => null);
      if (!alive || !res?.ok) return;
      const d = await res.json().catch(() => null);
      if (d && Array.isArray(d.team)) setLoaded({ team: d.team, isAdmin: Boolean(d.isAdmin) });
    };
    void load();
    const t = everyActive(() => void load(), 60_000, true);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [given]);

  // Laufende Zeiten ruhig minütlich neu zeichnen.
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 60_000);
    return () => clearInterval(t);
  }, []);

  const isAdmin = givenAdmin ?? loaded?.isAdmin ?? false;
  const people = useMemo(() => {
    const list = (given ?? loaded?.team ?? []).filter((p) => p.memberRole !== "client");
    const me = (myEmail || "").toLowerCase();
    // Live zuerst (längste Schicht oben), dann wer heute noch startet, dann der Rest.
    return [...list].sort(
      (a, b) =>
        Number(Boolean(b.live)) - Number(Boolean(a.live)) ||
        (a.live && b.live ? (a.since || "").localeCompare(b.since || "") : 0) ||
        Number(Boolean(b.nextStart)) - Number(Boolean(a.nextStart)) ||
        (a.nextStart || "").localeCompare(b.nextStart || "") ||
        Number(b.email.toLowerCase() === me) - Number(a.email.toLowerCase() === me) ||
        a.name.localeCompare(b.name),
    );
  }, [given, loaded, myEmail]);

  if (people.length === 0) return null;
  const summary = liveSummary(people);

  const mapMarkers: LightMapMarker[] = people
    .filter((p) => p.live && p.geo)
    .map((p) => ({
      id: p.email,
      lat: p.geo!.lat,
      lng: p.geo!.lng,
      label: p.name,
      sub: p.site,
      live: !p.paused,
      paused: p.paused,
    }));

  const rows = (
    <ul className={`${variant === "page" ? "mt-4" : "mt-5"} flex flex-col gap-1`}>
      {people.map((p) => (
        <li key={p.email}>
          <button
            type="button"
            onClick={() => setDetail(p)}
            className="team-row flex w-full items-center gap-3.5 rounded-[20px] px-2 py-2.5 text-left transition active:scale-[0.99]"
            aria-label={`${p.name}: ${statusText(p)}`}
          >
            <span className="relative shrink-0">
              <Avatar name={p.name} email={p.email} avatarUrl={p.avatarUrl} size={46} />
              {p.live && (
                <span
                  aria-hidden
                  className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full ring-[2.5px] ring-[var(--team-ring,#fff)]"
                  style={{ background: p.paused ? "var(--color-pause)" : "var(--color-live)" }}
                />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16.5px] font-bold tracking-tight">{p.name}</span>
              <span className="mt-0.5 flex items-start gap-2 text-[15px] font-semibold leading-snug text-ink">
                {p.live && <span className="mt-[6px]"><LiveMark paused={p.paused} /></span>}
                <span className={`line-clamp-2 ${p.live ? "" : "text-soft"}`}>{statusText(p)}</span>
              </span>
            </span>
            {p.live && p.since && (
              <span className="shrink-0 text-right text-[15px] font-bold tabular-nums tracking-tight">
                {runLabel(p.since)}
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );

  const liveCount = people.filter((p) => p.live).length;
  const sheet = (
    <Sheet open={detail !== null} onClose={() => setDetail(null)} label={detail?.name || "Person"}>
      {detail && <PersonDetail p={detail} isAdmin={isAdmin} />}
    </Sheet>
  );

  /* ── Dashboard (Neubau Stefan, 13.12.2026, 07:50 Uhr): kein Auf-
     klappen mehr. Oben „Team" und eine grüne Live-Kapsel mit Zahl,
     darunter die Gesichter-Leiste (live mit grünem, atmendem Ring,
     Pause violett, frei leise), darunter je Person im Einsatz eine
     kräftige Zeile: Name, Objekt, Laufzeit groß in Grün. ── */
  if (variant === "home") {
    const live = people.filter((p) => p.live);
    const off = people.filter((p) => !p.live);
    return (
      <section className="team-live mt-10" aria-label="Team">
        <div className="flex items-center justify-between gap-3">
          <h2 className="home-h">Team</h2>
          <span className={`tm-cap inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[15px] font-bold ${liveCount ? "is-on" : ""}`}>
            {liveCount > 0 && <span className="tm-ping" aria-hidden />}
            {liveCount > 0 ? `${liveCount} von ${people.length} live` : "Niemand live"}
          </span>
        </div>

        <div className="tm-card mt-4 rounded-[30px] p-4">
        {/* Wie in der App: alle Gesichter in einer Reihe, wer arbeitet steht vorn
            mit Ring. Ein Tipp zeigt, wo und seit wann. */}
        {people.length > 0 && (
          <div data-hscroll className="-mx-4 flex gap-4 overflow-x-auto px-4 py-1 [scrollbar-width:none]">
            {[...live, ...off].map((p) => (
              <button
                key={p.email}
                type="button"
                onClick={() => setDetail(p)}
                aria-label={`${p.name}: ${statusText(p)}`}
                className="tm-person flex w-[72px] shrink-0 flex-col items-center gap-1.5 transition active:scale-95"
              >
                <span className={`tm-face rounded-full ${p.live ? (p.paused ? "is-paused" : "is-live") : ""}`}>
                  <Avatar name={p.name} email={p.email} avatarUrl={p.avatarUrl} size={56} />
                </span>
                <span className="w-full truncate text-center text-[15px] font-semibold text-soft">{firstName(p.name)}</span>
              </button>
            ))}
          </div>
        )}
        </div>
        {sheet}
      </section>
    );
  }

  return (
    <>
    {isAdmin && <TeamNow people={people} onPick={setDetail} />}
    <section className="team-live tp-card mt-6" aria-label="Team">
      <div className="tp-head">
        <h3 className="tp-title">Team</h3>
        <span className="tp-caps">
          {isAdmin && mapMarkers.length > 0 && (
            <button type="button" onClick={() => setMapOpen((v) => !v)} className={`tp-cap ${mapOpen ? "is-on" : ""}`} aria-pressed={mapOpen}>
              Karte
            </button>
          )}
          <span className={`tp-cap ${liveCount ? "is-live" : ""}`}>
            {liveCount > 0 && <i aria-hidden />}
            {liveCount > 0 ? `${liveCount} live` : "Niemand live"}
          </span>
        </span>
      </div>

      {isAdmin && mapOpen && mapMarkers.length > 0 && (
        <div className="tp-map">
          <GoogleMap markers={mapMarkers} height={200} plain />
        </div>
      )}

      <ul className="tp-list">
        {people.map((p) => (
          <li key={p.email}>
            <button type="button" onClick={() => setDetail(p)} className="tp-row" aria-label={`${p.name}: ${statusText(p)}`}>
              <span className={`tp-face ${p.live ? (p.paused ? "is-paused" : "is-live") : ""}`}>
                <Avatar name={p.name} email={p.email} avatarUrl={p.avatarUrl} size={44} noMenu />
              </span>
              <span className="tp-text">
                <span className="tp-name">{p.name}</span>
                <span className={`tp-sub ${p.live ? "is-live" : ""}`}>
                  {p.live ? (p.paused ? "Pause" : p.site || "Im Einsatz") : p.nextStart ? `Startet ${p.nextStart}` : p.plannedToday ? "Heute eingeplant" : "Heute frei"}
                </span>
              </span>
              {p.live && p.since && <span className="tp-time">{runLabel(p.since)}</span>}
            </button>
          </li>
        ))}
      </ul>
      {sheet}
    </section>
    </>
  );
}

/** „Jetzt vor Ort": je Gebäude eine Karte mit allen, die dort gerade arbeiten. Arbeitet niemand, fehlt der Abschnitt. */
function TeamNow({ people, onPick }: { people: TeamPerson[]; onPick: (p: TeamPerson) => void }) {
  const { t } = useT();
  const places = new Map<string, TeamPerson[]>();
  for (const p of people) if (p.live) places.set((p.site || "").trim(), [...(places.get((p.site || "").trim()) || []), p]);
  if (!places.size) return null;
  return (
    <section className="tn" aria-label={t("tn.title")}>
      <h3 className="tp-title">{t("tn.title")}</h3>
      <div className="tn-grid">
        {[...places].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([site, list]) => (
          <article key={site || "-"}>
            <header><ObjectIcon name={site || "Schicht"} size={56} /><b>{site || t("tn.noSite")}</b></header>
            {list.map((p) => (
              <button key={p.email} type="button" onClick={() => onPick(p)}>
                <span className="tn-face"><Avatar name={p.name} email={p.email} avatarUrl={p.avatarUrl} size={42} noMenu /></span>
                <b>{p.name}</b>
                <em>{p.paused ? t("tn.break") : p.since ? t("tn.since", { t: clock(p.since) }) : ""}</em>
              </button>
            ))}
          </article>
        ))}
      </div>
    </section>
  );
}

export function PersonDetail({ p, isAdmin }: { p: TeamPerson; isAdmin: boolean }) {
  const geo = p.live ? p.geo : undefined;
  const route = geo ? `https://www.google.com/maps/dir/?api=1&destination=${geo.lat},${geo.lng}` : "";
  return (
    <div className="pb-2">
      <div className="flex items-center gap-4">
        <span className="relative shrink-0">
          <Avatar name={p.name} email={p.email} avatarUrl={p.avatarUrl} size={64} />
        </span>
        <span className="min-w-0">
          <span className="block text-[24px] font-bold leading-tight tracking-tight">{p.name}</span>
          <span className="mt-1 flex items-center gap-2 text-[15.5px] font-semibold">
            {p.live && <LiveMark paused={p.paused} />}
            {p.live ? (p.paused ? "In der Pause" : "Live im Einsatz") : statusText(p)}
          </span>
        </span>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        {p.live && p.site && (
          <InfoChip tone="primary" icon={ChipIcon.building}>
            {p.site}
          </InfoChip>
        )}
        {p.live && p.since && (
          <InfoChip tone="live" icon={ChipIcon.play}>
            Beginn {clock(p.since)} Uhr
          </InfoChip>
        )}
        {p.live && p.since && (
          <InfoChip tone="neutral" icon={ChipIcon.clock}>
            seit {runLabel(p.since)}
          </InfoChip>
        )}
        {p.live && p.paused && (
          <InfoChip tone="pause" icon={ChipIcon.pause}>
            Pause läuft
          </InfoChip>
        )}
        {!p.live && p.nextStart && (
          <InfoChip tone="primary" icon={ChipIcon.calendar}>
            Startet {p.nextStart} Uhr
          </InfoChip>
        )}
        {!p.live && !p.nextStart && (
          <InfoChip tone="neutral" icon={ChipIcon.moon}>
            {p.plannedToday ? "Heute eingeplant" : "Heute frei"}
          </InfoChip>
        )}
        {!p.live && p.site && (
          <InfoChip tone="primary" icon={ChipIcon.building}>
            {p.site}
          </InfoChip>
        )}
      </div>

      {geo && (
        <div className="mt-5">
          <div className="overflow-hidden rounded-[24px]">
            <GoogleMap
              markers={[{ id: p.email, lat: geo.lat, lng: geo.lng, label: p.name, sub: p.site, live: geo.kind === "live" && !p.paused, paused: p.paused }]}
              height={240}
              plain
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <InfoChip tone={geo.kind === "live" ? "live" : "neutral"} icon={ChipIcon.pin}>
              {geo.kind === "live"
                ? `Live-Standort${geo.at ? `, ${agoLabel(geo.at)}` : ""}`
                : geo.kind === "start"
                  ? `Start-Ort${geo.at ? `, ${clock(geo.at)} Uhr` : ""}`
                  : "Adresse des Objekts"}
            </InfoChip>
            <a
              href={route}
              target="_blank"
              rel="noreferrer"
              className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[14.5px] font-bold text-primary transition active:scale-95"
              style={{ background: "color-mix(in srgb, var(--color-primary) 12%, transparent)" }}
            >
              Route
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </a>
          </div>
        </div>
      )}

      {/* Ohne freigegebenen Standort: sachlich, ohne Warnfarbe — die
          Person hat entschieden, was sie teilt. */}
      {p.live && !geo && isAdmin && (
        <p className="mt-5 text-[15px] font-semibold leading-snug text-soft">
          {firstName(p.name)} teilt während der Schicht keinen Standort.
        </p>
      )}
    </div>
  );
}
