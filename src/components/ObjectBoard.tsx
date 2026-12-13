"use client";

import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import ObjectIcon from "./ObjectIcon";
import Avatar from "./Avatar";
import { getActiveSite, setActiveSite, SITE_EVENT } from "@/lib/site-context";
import type { ObjectRow } from "./objects/shared";
import { formatDuration } from "@/lib/types";

/**
 * Objekte im Dashboard (Desktop, 13.12.2026 — Stefan: „am Desktop sind
 * alle Objekte im Dashboard angezeigt; klickt man drauf, wird der
 * Dashboard-Screen smooth zu den Stats des Projekts animiert, damit es
 * nicht zu viele Unterseiten werden").
 *
 * Ohne gewähltes Projekt: alle Objekte als Karten mit Woche, Aufgaben
 * heute und wer gerade vor Ort ist. Ein Klick setzt den Projekt-Filter
 * der ganzen App (derselbe wie oben im Kopf) und die Karte wächst in die
 * Kennzahlen-Ansicht — per View Transition, sonst als weiches Einblenden.
 * Alles darunter im Dashboard filtert sich mit.
 */
export const OPEN_OBJECT_EVENT = "schifta:open-object";

function swap(fn: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (doc.startViewTransition && !reduce) doc.startViewTransition(() => flushSync(fn));
  else fn();
}

export default function ObjectBoard({ className = "" }: { className?: string }) {
  const [rows, setRows] = useState<ObjectRow[] | null>(null);
  const [site, setSite] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/objects", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return setRows([]);
    const d = await res.json().catch(() => null);
    setRows(Array.isArray(d?.objects) ? d.objects : []);
  }, []);

  useEffect(() => {
    setSite(getActiveSite());
    void load();
    const onSite = (e: Event) => {
      const next = String((e as CustomEvent<string>).detail || "");
      swap(() => setSite(next));
    };
    const onTick = () => void load();
    window.addEventListener(SITE_EVENT, onSite);
    window.addEventListener("schifta:live-tick", onTick);
    window.addEventListener("schifta:objects-changed", onTick);
    window.addEventListener("schifta:tasks-changed", onTick);
    return () => {
      window.removeEventListener(SITE_EVENT, onSite);
      window.removeEventListener("schifta:live-tick", onTick);
      window.removeEventListener("schifta:objects-changed", onTick);
      window.removeEventListener("schifta:tasks-changed", onTick);
    };
  }, [load]);

  if (!rows || rows.length === 0) return null;
  const current = site ? rows.find((r) => r.name === site) : undefined;

  if (current) return <ObjectStats row={current} className={className} />;

  const liveTotal = rows.reduce((n, r) => n + (r.live?.length || 0), 0);
  return (
    <section className={`ob ${className}`} aria-label="Deine Objekte">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-section font-bold">Objekte</h2>
        <p className="text-[14px] font-semibold text-soft">
          {rows.length} {rows.length === 1 ? "Objekt" : "Objekte"}
          {liveTotal > 0 ? `, ${liveTotal} gerade im Einsatz` : ""}
        </p>
      </div>
      <div className="ob-grid mt-4">
        {rows.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => setActiveSite(r.name)}
            className="ob-card"
            style={{ viewTransitionName: `ob-${r.id}` }}
            aria-label={`${r.name}: Kennzahlen ansehen`}
          >
            <span className="flex items-center gap-3">
              {r.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.imageUrl} alt="" aria-hidden className="h-11 w-11 shrink-0 rounded-2xl object-cover" />
              ) : (
                <ObjectIcon name={r.name} size={30} bare />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[17px] font-bold tracking-tight">{r.name}</span>
                <span className="block truncate text-[14px] font-medium text-soft">{r.city || r.customer || " "}</span>
              </span>
            </span>
            <span className="mt-5 flex items-end justify-between gap-3">
              <span>
                <span className="block text-[26px] font-extrabold leading-none tabular-nums tracking-[-0.04em]">
                  {r.weekMs ? formatDuration(r.weekMs) : "0 min"}
                </span>
                <span className="mt-1 block text-[14px] font-semibold text-soft">diese Woche</span>
              </span>
              {(r.todayTasks || 0) > 0 && (
                <span className="text-right">
                  <span className="block text-[17px] font-bold tabular-nums">
                    {r.todayDone || 0}/{r.todayTasks}
                  </span>
                  <span className="block text-[14px] font-semibold text-soft">Aufgaben heute</span>
                </span>
              )}
            </span>
            <span className="mt-4 flex min-h-[28px] flex-wrap gap-1.5">
              {(r.live?.length || 0) > 0 ? (
                <span className="ob-chip is-live">
                  <span className="ob-dot" aria-hidden />
                  {r.live!.length === 1 ? `${r.live![0]} vor Ort` : `${r.live!.length} vor Ort`}
                </span>
              ) : (
                <span className="ob-chip">Niemand vor Ort</span>
              )}
              {r.openTasks > 0 && <span className="ob-chip">{r.openTasks} offen</span>}
              {(r.crew?.length || 0) > 0 && (
                <span className="ob-crew ml-auto" aria-label={`Team: ${r.crew!.map((c) => c.name).join(", ")}`}>
                  {r.crew!.slice(0, 4).map((c) => (
                    <span key={c.email} className="ob-crew-av" title={c.name}>
                      <Avatar name={c.name} email={c.email} avatarUrl={c.avatarUrl} size={28} noMenu />
                    </span>
                  ))}
                  {r.crew!.length > 4 && <span className="ob-crew-more">+{r.crew!.length - 4}</span>}
                </span>
              )}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

function ObjectStats({ row, className }: { row: ObjectRow; className: string }) {
  const done = row.todayDone || 0;
  const total = row.todayTasks || 0;
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <section className={`ob-stats ${className}`} style={{ viewTransitionName: `ob-${row.id}` }} aria-label={`Kennzahlen ${row.name}`}>
      <div className="flex items-start gap-4">
        {row.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={row.imageUrl} alt="" aria-hidden className="h-16 w-16 shrink-0 rounded-[20px] object-cover" />
        ) : (
          <ObjectIcon name={row.name} size={44} bare />
        )}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[30px] font-extrabold leading-[1.05]">{row.name}</h2>
          <p className="mt-1 truncate text-[15px] font-semibold text-soft">
            {[row.address || row.city, row.customer].filter(Boolean).join(", ") || " "}
          </p>
        </div>
        <button type="button" onClick={() => setActiveSite("")} className="ob-back">
          Alle Objekte
        </button>
      </div>

      <div className="ob-tiles mt-6">
        <div className="ob-tile">
          <p className="ob-num">{row.weekMs ? formatDuration(row.weekMs) : "0 min"}</p>
          <p className="ob-lab">Arbeitszeit diese Woche</p>
        </div>
        <div className={`ob-tile ${(row.live?.length || 0) > 0 ? "is-live" : ""}`}>
          <p className="ob-num">{row.live?.length || 0}</p>
          <p className="ob-lab">{(row.live?.length || 0) > 0 ? `vor Ort: ${row.live!.join(", ")}` : "gerade vor Ort"}</p>
        </div>
        <div className="ob-tile">
          <div className="flex items-center gap-3">
            <span className="ob-ring" style={{ ["--p" as string]: `${pct}%` }} aria-hidden />
            <p className="ob-num">
              {done}
              <span className="text-[0.6em] text-soft">/{total}</span>
            </p>
          </div>
          <p className="ob-lab">Aufgaben heute erledigt</p>
        </div>
        <div className="ob-tile">
          <p className="ob-num">{row.team}</p>
          <p className="ob-lab">{row.absent > 0 ? `im Team, ${row.absent} bald abwesend` : "im Team"}</p>
        </div>
      </div>

      {row.summary.length > 0 && (
        <div className="mt-5 flex flex-col gap-1">
          {row.summary.map((line) => (
            <p key={line} className="text-[16px] font-semibold leading-snug">
              {line}
            </p>
          ))}
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent(OPEN_OBJECT_EVENT, { detail: row.id }))}
          className="inline-flex h-11 items-center rounded-full bg-ink px-6 text-[15px] font-bold text-paper transition hover:opacity-90"
        >
          Akte öffnen
        </button>
        {row.openTasks > 0 && <span className="ob-chip self-center">{row.openTasks} offene Aufgaben</span>}
        {row.deadline && <span className="ob-chip self-center">Frist am Vertrag</span>}
      </div>
    </section>
  );
}
