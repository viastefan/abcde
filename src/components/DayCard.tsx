"use client";

/**
 * „Heute" wie in der App (Stefan, 15.12.2026, TodayContainer.swift): ein weißer
 * Container mit Tag und Kalender-Taste, darin die große Karte in der Farbe des
 * Objekts (startet, läuft, pausiert) und darunter die weiteren Einsätze des Tages
 * als Zeilen. Die Logik (Start, Pause, Ende, Standort, Offline) bleibt in Clock.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n/client";
import { useSiteColors, useSiteLook } from "@/lib/site-look";
import type { ScheduleEntry, Shift } from "@/lib/types";
import Avatar from "./Avatar";
import { SetupRows, type FreshData } from "./FreshSite";
import ObjectIcon from "./ObjectIcon";
import { WordLoader } from "./Logo";
import PlaceCover, { type Place } from "./PlaceCover";
import { KeyClock } from "./StartClock";
import { useWide } from "@/lib/use-wide";

export type DayCrew = { name: string; email: string; avatarUrl?: string; me?: boolean; paused?: boolean };

const CalIcon = (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3.5" y="5" width="17" height="15.5" rx="4" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </svg>
);

/** Ruhige Wellen durch die Karte; bei „Bewegung reduzieren" stehen sie still. */
function Waves({ calm }: { calm: boolean }) {
  const d = "M0 60 C 130 0 270 0 400 60 S 670 120 800 60 V 420 H 0 Z";
  return (
    <span className={`dc-waves ${calm ? "is-calm" : ""}`} aria-hidden>
      {[0, 1, 2].map((i) => (
        <svg key={i} viewBox="0 0 800 420" preserveAspectRatio="none">
          <path d={d} fill={`url(#dcw${i})`} />
          <defs>
            <linearGradient id={`dcw${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity={[0.12, 0.09, 0.07][i]} />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
      ))}
    </span>
  );
}

export function StatusPill({ paused }: { paused: boolean }) {
  const { t } = useT();
  return (
    <span className="dc-pill">
      {paused ? (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden><rect x="5" y="4" width="5" height="16" rx="1.6" /><rect x="14" y="4" width="5" height="16" rx="1.6" /></svg>
      ) : (
        <span className="dc-bars" aria-hidden><i /><i /><i /><i /></span>
      )}
      {paused ? t("shift.pause") : t("day.running")}
    </span>
  );
}

export default function DayCard({
  loaded,
  shift,
  entries,
  doneIds,
  ended,
  current,
  objectName,
  clock,
  pauseClock,
  breakText,
  startedAt,
  pausedAt,
  crew,
  map,
  place,
  busy,
  rowRef,
  onSelect,
  onStartEntry,
  onOpen,
  onCalendar,
  onStart,
  onPlace,
  isAdmin,
  firstSite,
  onPause,
  onResume,
  onEnd,
  fresh: added,
  freshMap,
  onStartSite,
  after,
}: {
  /** Der nächste eigene Einsatz nach heute: steht grau unter dem Container. Tasten kommen dort nie hin (Stefan, 31.12.2026, 23:10). */
  after?: ScheduleEntry;
  /** Neu angelegte Objekte ohne Schicht (nur Leitung). */
  fresh: FreshData;
  freshMap: ReactNode;
  onStartSite: (name: string) => void;
  /** Der Plan ist da. Vorher wird nichts behauptet, auch nicht „Heute ist nichts geplant". */
  loaded: boolean;
  shift: Shift | null;
  /** Alle eigenen Einsätze von heute. */
  entries: ScheduleEntry[];
  /** Einsätze von heute, die schon gearbeitet sind (Ids). */
  doneIds: Set<string>;
  /** Heute beendete Schichten; jede bleibt fünf Minuten als kleine Zeile stehen. */
  ended: { id: string; name: string; startAt: string; endAt: string }[];
  /** Der Einsatz, der in der großen Karte steht. */
  current: ScheduleEntry | null;
  objectName: string;
  clock: string;
  pauseClock: string;
  breakText: string;
  startedAt: string;
  pausedAt: string;
  crew: DayCrew[];
  map: ReactNode;
  /** Das Objekt der großen Karte, für das Titelbild am breiten Rechner. */
  place?: Place | null;
  busy: boolean;
  rowRef: React.Ref<HTMLDivElement>;
  onSelect: (e: ScheduleEntry) => void;
  /** Startet genau diesen Einsatz, ohne Umweg über die große Karte. */
  onStartEntry: (e: ScheduleEntry) => void;
  onOpen: (e: ScheduleEntry | null) => void;
  onCalendar: () => void;
  onStart: () => void;
  /** Objekt wählen oder bei laufender Schicht ändern. */
  onPlace?: () => void;
  /** Die Leitung teilt sich selbst nicht ein: eigener Text im leeren Tag. */
  isAdmin?: boolean;
  /** Firma ohne ein einziges Objekt: erst anlegen, dann starten. */
  firstSite?: boolean;
  onPause: () => void;
  onResume: () => void;
  onEnd: () => void;
}) {
  const { t, locale } = useT();
  const isNew = (e: ScheduleEntry) => Boolean(e.assignedBy) && e.assignedBy!.toLowerCase() !== e.userEmail.toLowerCase() && now - Date.parse(e.createdAt) < 6 * 3600_000;
  /** Gerade dran: Beginn erreicht, Ende noch nicht (gleich wie `isNow` in der iPhone-App). */
  const isNow = (e: ScheduleEntry) => {
    const h = new Date(now);
    const c = `${String(h.getHours()).padStart(2, "0")}:${String(h.getMinutes()).padStart(2, "0")}`;
    return Boolean(e.startTime) && e.startTime <= c && (!e.endTime || e.endTime <= e.startTime || c < e.endTime);
  };
  /** Eine andere Schicht antippen: sie rückt nach oben in die große Karte, der Rest darunter. */
  const box = useRef<HTMLElement>(null);
  const lift = (e: ScheduleEntry) => {
    onSelect(e);
    requestAnimationFrame(() => box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  };
  const look = useSiteLook(objectName || undefined);
  // Breiter Rechner: Foto des Objekts als Titelbild, ein Tipp wechselt zur Karte (Stefan, 28.12.2026, 11:38).
  const wide = useWide();
  const [showMap, setShowMap] = useState(false);
  const colorOf = useSiteColors();
  const paused = shift?.status === "paused";
  const nameOf = (e: ScheduleEntry) => (e.label || e.title || "").trim();
  const range = (e: ScheduleEntry) => (e.endTime ? `${e.startTime}–${e.endTime}` : e.startTime);
  const done = entries.filter((e) => doneIds.has(e.id)).length;
  const allDone = !shift && entries.length > 0 && done === entries.length;
  // Ist alles fertig, stehen alle Einsätze des Tages als Zeilen darunter.
  // Fertiges wandert nach fünf Minuten in die Zeiten (Stefan, 15.12.2026).
  const others = entries.filter((e) => e.id !== current?.id && !doneIds.has(e.id));
  const [now, setNow] = useState(() => Date.now());
  /** Nur die Taste, die man gedrückt hat, zeigt den Wartetext. */
  const [ending, setEnding] = useState(false);
  useEffect(() => {
    setNow(Date.now());
    const i = window.setInterval(() => setNow(Date.now()), 10_000);
    return () => window.clearInterval(i);
  }, [ended.length]);
  const fresh = ended.filter((s) => now - Date.parse(s.endAt) < 5 * 60_000).sort((a, b) => b.endAt.localeCompare(a.endAt));
  const hm = (iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  // Steht sonst nichts an, bekommt das neueste Objekt die große Karte, weitere eine Zeile.
  const big = !shift && !current && !objectName && entries.length === 0 && ended.length === 0 ? added.sites[0] : undefined;
  const extra = shift ? [] : added.sites.filter((s) => s !== big && s.name.toLowerCase() !== objectName.toLowerCase()).slice(0, 3);
  const day = new Date().toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });

  const coming = after && new Date(`${after.date}T12:00:00`);
  return (
    <>
    <section className="dc" ref={box} aria-label={t("common.today")}>
      <header className="dc-head">
        <div className="min-w-0">
          <h2>{t("common.today")}{wide && <span> {new Date().toLocaleDateString(locale, { day: "numeric", month: "long" })}</span>}</h2>
          <p>{day}</p>
        </div>
        {entries.length > 1 && <span className="dc-count" aria-label={t("day.doneCount", { done, total: entries.length })}><span>{t("day.doneCount", { done, total: entries.length })}</span><b>{done}/{entries.length}</b></span>}
        <button type="button" onClick={onCalendar} aria-label={t("day.calendar")} title={t("day.calendar")} className="dc-cal">
          {CalIcon}
        </button>
      </header>

      {fresh.map((s) => (
        <button key={s.id} type="button" className="dc-ended" style={{ ["--obj" as string]: colorOf(s.name) }} onClick={() => onOpen(null)}>
          <i aria-hidden><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="m5.5 12.6 4.3 4.3 8.7-9.4" /></svg></i>
          <span><b>{s.name || t("shift.shift")}</b>{t("day.rowDone")}<em className="dc-zeit">, {hm(s.startAt)} {t("absence.until")} {hm(s.endAt)}</em></span>
          <time>{hm(s.startAt)} {t("absence.until")} {hm(s.endAt)}</time>
        </button>
      ))}

      {!loaded && !shift && entries.length === 0 ? (
        <div className="dc-none is-load"><WordLoader size={24} text={t("day.loading")} /></div>
      ) : allDone ? (
        <>
        <button type="button" className="dc-alldone" onClick={() => onOpen(null)}>
          <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden><path d="m5 12.8 4.6 4.6L19 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span><b>{t("day.allDone")}</b>{t("day.allDoneSub")}</span>
        </button>
        </>
      ) : big ? (
        <div className="dc-card is-idle" style={{ ["--obj" as string]: colorOf(big.name) }}>
          <Waves calm />
          <div className="dc-top">
            <div className="dc-obj"><ObjectIcon name={big.name} size={64} onColor mark /><span className="min-w-0"><b>{big.name}</b><span>{t("fs.new")}</span></span></div>
          </div>
          <SetupRows site={big.name} data={added} />
          <div className="dc-start"><button type="button" onClick={() => onStartSite(big.name)} disabled={busy} className="dc-go">{busy ? <span className="shift-start-spin" aria-hidden /> : <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 4.9v14.2a1 1 0 0 0 1.53.85l11.2-7.1a1 1 0 0 0 0-1.7L9.53 4.05A1 1 0 0 0 8 4.9z" /></svg>}{t("plus.shift")}<KeyClock /></button></div>
          {freshMap && <div className="dc-map">{freshMap}</div>}
        </div>
      ) : !shift && !current && !objectName ? (
        /* Wo heute gearbeitet wird, legt die Leitung im Plan fest: ohne Einsatz keine Suche. */
        <div className="dc-none">
          <div className="min-w-0 flex-1"><h3>{t(firstSite ? "day.firstTitle" : isAdmin ? "day.selfTitle" : "day.noneTitle")}</h3><p>{t(firstSite ? "day.firstSub" : isAdmin ? "day.selfSub" : "day.noneSub")}</p></div>
          <button type="button" onClick={firstSite ? () => window.dispatchEvent(new CustomEvent("schifta:go", { detail: { section: "objects" } })) : onStart} disabled={busy}>{firstSite ? t("day.firstGo") : busy ? <span className="shift-start-spin" aria-hidden /> : t(isAdmin ? "plus.shift" : "day.startAnyway")}</button>
        </div>
      ) : (
        <div key={current?.id || shift?.id || "frei"} className={`dc-card ${shift ? (paused ? "is-paused" : "is-running") : "is-idle"}`} style={{ ["--obj" as string]: objectName ? look.color : "#1e1f20" }}>
          <Waves calm={!shift || paused} />
          {wide && objectName && (
            <div className="dc-foto">
              {showMap && map ? <div className="dc-ort">{map}</div> : look.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={look.imageUrl} alt="" />
              ) : <PlaceCover place={place || { name: objectName }} pin={0} empty={96} />}
              {shift && <StatusPill paused={paused} />}
            </div>
          )}
          <div className="dc-top">
            <button type="button" className="dc-obj" onClick={() => onOpen(current)} disabled={!current && !shift}>
              {wide && objectName ? null : <ObjectIcon name={objectName || "Schicht"} size={64} onColor mark />}
              <span className="min-w-0">
                <b style={{ ["--n" as string]: Math.max(8, (objectName || t("shift.ready")).length) }}>{objectName || (shift ? t("shift.shift") : t("shift.ready"))}</b>
                <span>
                  {!shift && current && (isNow(current) ? <i className="dc-new is-now">{t("day.now")}</i> : isNew(current) && <i className="dc-new">{t("day.new")}</i>)}
                  {shift ? t("day.since", { time: startedAt }) : current ? `${range(current)} ${t("day.clock")}` : t("day.noPlan")}
                </span>
              </span>
            </button>
            {shift && !(wide && objectName) && <StatusPill paused={paused} />}
          </div>

          {shift ? (
            <div className="dc-body">
              <div className="min-w-0">
                <p className="dc-cap">{paused ? t("day.workHeld") : t("day.work")}</p>
                <p className="dc-time" role="timer">{clock}</p>
                {paused ? (
                  <p className="dc-break"><b>{pauseClock}</b>{t("day.pauseSince", { time: pausedAt })}</p>
                ) : (
                  breakText && <p className="dc-note">{t("day.pauseSoFar", { time: breakText })}</p>
                )}
              </div>
              <div className="dc-btns" ref={rowRef}>
                <button type="button" onClick={() => { setEnding(false); (paused ? onResume : onPause)(); }} disabled={busy} className={paused ? "is-main" : ""}>
                  {paused ? t("day.resume") : t("shift.pause")}
                </button>
                <button type="button" onClick={() => { setEnding(true); onEnd(); }} disabled={busy} className="is-stop">
                  {busy && ending ? t("shift.ending") : t("shift.end")}
                </button>
              </div>
            </div>
          ) : (
            <div className="dc-start">
              <button type="button" onClick={onStart} disabled={busy} className="dc-go">
                {busy ? (
                  <span className="shift-start-spin" aria-hidden />
                ) : (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 4.9v14.2a1 1 0 0 0 1.53.85l11.2-7.1a1 1 0 0 0 0-1.7L9.53 4.05A1 1 0 0 0 8 4.9z" /></svg>
                )}
                {t("plus.shift")}
                <KeyClock />
              </button>
            </div>
          )}

          {!wide && onPlace && (
            <button type="button" className="dc-move" onClick={onPlace}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 21s7-6.1 7-11.5A7 7 0 0 0 5 9.5C5 14.9 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.4" /></svg>
              {t(!shift ? "wo.else" : shift.label ? "wo.change" : "wo.set")}
            </button>
          )}

          {crew.length > 0 && (
            <div className="dc-crew">
              <span className="dc-faces">
                {crew.slice(0, 5).map((m) => (
                  <span key={m.email} className={m.paused ? "is-paused" : ""} title={m.me ? t("home.you") : m.name}>
                    <Avatar name={m.name} email={m.email} avatarUrl={m.avatarUrl} size={40} />
                  </span>
                ))}
              </span>
              <b>
                {t("day.onSite")} {crew.slice(0, 3).map((m) => (m.me ? t("home.you") : m.name.split(" ")[0])).join(", ")}
                {crew.length > 3 ? ` +${crew.length - 3}` : ""}
              </b>
            </div>
          )}
          {wide && (onPlace || (map && objectName)) && (
            <div className="dc-leiste">
              {onPlace && <button type="button" onClick={onPlace}>{t(!shift ? "wo.else" : shift.label ? "wo.change" : "wo.set")}</button>}
              {map && objectName && <button type="button" onClick={() => setShowMap((v) => !v)}>{t(showMap ? "td.photo" : "td.map")}</button>}
            </div>
          )}
          {map && !(wide && objectName) && <div className="dc-map">{map}</div>}
        </div>
      )}

      {others.length > 0 && (
        <ul className="dc-rows">
          {others.map((e) => {
            const n = nameOf(e);
            const isDone = doneIds.has(e.id);
            return (
              <li key={e.id} style={{ ["--obj" as string]: colorOf(n) }} className={isDone ? "is-done" : ""}>
                <button type="button" className="dc-row" onClick={() => (shift || isDone ? onOpen(e) : lift(e))}>
                  <span className="dc-ic">
                    <ObjectIcon name={n} size={50} mark />
                  </span>
                  <span className="min-w-0 flex-1">
                    <b>{n}</b>
                    <span>{isNow(e) ? <i className="dc-new is-now">{t("day.now")}</i> : isNew(e) && <i className="dc-new">{t("day.new")}</i>}<em>{range(e)}</em>{isDone ? `, ${t("day.rowDone")}` : e.title !== n ? `, ${e.title}` : ""}</span>
                  </span>
                </button>
                {!isDone && !shift && (
                  <button type="button" className="dc-play" disabled={busy} onClick={() => onStartEntry(e)} aria-label={t("day.startName", { name: n })}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M7 4.5v15l13-7.5z" /></svg>
                    <span>{t("day.startShort")}</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {extra.length > 0 && (
        <ul className="dc-rows">
          {extra.map((s) => (
            <li key={s.name} style={{ ["--obj" as string]: colorOf(s.name) }}>
              <div className="dc-row"><span className="dc-ic"><ObjectIcon name={s.name} size={50} /></span><span className="min-w-0 flex-1"><b>{s.name}</b><span>{t("fs.none")}</span></span></div>
              <button type="button" className="dc-play" disabled={busy} onClick={() => onStartSite(s.name)} aria-label={t("day.startName", { name: s.name })}><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M7 4.5v15l13-7.5z" /></svg><span>{t("day.startShort")}</span></button>
            </li>
          ))}
        </ul>
      )}
    </section>
    {after && coming && (
      <button type="button" className="dc-after press" onClick={() => onOpen(after)}>
        <i>{coming.toLocaleDateString(locale, { weekday: "short" }).replace(".", "")}<b>{coming.getDate()}</b></i>
        <span><b>{nameOf(after) || t("dw.noSite")}</b>{range(after)}</span>
      </button>
    )}
    </>
  );
}

