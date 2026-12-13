"use client";

import type { ReactNode } from "react";
import GoogleMap from "./GoogleMap";
import { TaskCard } from "./TasksView";
import { suggestTaskIcon, TaskIcon, taskIconColor, taskIconTint } from "@/lib/taskicons";
import { taskProgress, type JobSite, type ScheduleEntry, type Task } from "@/lib/types";

/**
 * Aufgaben-Detailseite (Stefan, 22:59 Uhr): Die Aufgabe bekommt eine
 * GRÖSSERE EIGENE SEITE — Platz für alles zum Projekt, u. a. den
 * GOOGLE-STANDORT (in „Alle Projekte" erkennt man sonst nicht, was
 * das Projekt ist).
 *
 * Aufräum-Runde (Stefan, 13.12.2026, 04:13 Uhr, Geräte-Screenshot):
 * (1) Das doppelte Zurück ist weg — die „‹ Zurück"-Textzeile stand
 *     unter dem runden Zurück-Knopf der Kopfzeile (detail-nav); hier
 *     bleibt nur der Kopfzeilen-Knopf.
 * (2) Die blaue Kategorie-Zeile („Aufgabe · Heute") über der Headline
 *     ist entfernt — keine Labels über Headlines.
 * (3) Dadurch rückt alles höher; die Meta-Angaben stehen als farbige
 *     Container mit Icon unter der Headline (AreaTag-Sprache) statt
 *     als lose graue Zeilen.
 * (4) Das Objekt trägt SEIN Icon (Icon-Bibliothek, Heuristik wie bei
 *     den Bereichen) in einer farbigen Kachel an der Standort-Zeile —
 *     statt des generischen Pins; die Standort-Zeile ist damit farbig.
 */

/** Farbiger Meta-Container mit Icon (gleiche Sprache wie AreaTag). */
function MetaChip({
  tint,
  color,
  label,
  children,
}: {
  tint: string;
  color: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold text-ink"
      style={{ backgroundColor: tint }}
    >
      <span style={{ color }} className="flex shrink-0" aria-hidden>
        {children}
      </span>
      {label}
    </span>
  );
}

function ChipIcon({ children }: { children: ReactNode }) {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

export default function TaskDetail({
  task,
  site,
  entry,
  onChanged,
}: {
  task: Task;
  site?: JobSite;
  entry?: ScheduleEntry;
  /** Weiterhin verdrahtet (Kopfzeilen-Zurück per detail-nav in der
   *  HomeView) — in dieser Ansicht selbst gibt es keinen zweiten
   *  Zurück-Knopf mehr. */
  onClose: () => void;
  onChanged: () => void;
}) {
  const progress = taskProgress(task);
  const objectName = task.siteName || task.title;
  const showTitle = Boolean(task.siteName && task.title !== task.siteName);
  const mapsUrl = site
    ? `https://www.google.com/maps/dir/?api=1&destination=${site.lat},${site.lng}`
    : null;
  // Objekt-Icon aus der zentralen Bibliothek (dieselbe Heuristik,
  // die auch Bereichs-Icons vergibt) — „Praxis Dr. Sommer" → Praxis.
  const objectIcon = suggestTaskIcon(site?.name || objectName);
  const timeLabel = entry
    ? `${entry.startTime}–${entry.endTime} Uhr`
    : task.dueTime
      ? `bis ${task.dueTime} Uhr`
      : "Heute";
  const progressLabel =
    progress.total > 0
      ? progress.complete
        ? "Alle Bereiche erledigt"
        : `${progress.done} von ${progress.total} ${progress.total === 1 ? "Bereich" : "Bereichen"} erledigt`
      : null;

  return (
    <div>
      <h2 className="text-[30px] font-bold leading-[1.05] tracking-[-0.03em]">{objectName}</h2>

      {/* Meta-Angaben als farbige Container mit Icon statt loser
          grauer Zeilen (Stefan, 13.12.2026). */}
      <div className="mt-4 flex flex-wrap gap-2">
        {showTitle && (
          <MetaChip tint="var(--color-primary-faint)" color="var(--color-primary)" label={task.title}>
            <ChipIcon>
              <rect x="5.5" y="4.5" width="13" height="16" rx="2.5" />
              <path d="M9.5 4.8a2.5 2.5 0 0 1 5 0" />
              <path d="M9 11h6M9 14.5h4" />
            </ChipIcon>
          </MetaChip>
        )}
        <MetaChip tint="var(--color-secondary-soft)" color="var(--color-secondary)" label={timeLabel}>
          <ChipIcon>
            <circle cx="12" cy="12" r="8.5" />
            <path d="M12 7.5V12l3 2" />
          </ChipIcon>
        </MetaChip>
        {progressLabel && (
          <MetaChip tint="#1e9e5a1f" color="var(--color-live)" label={progressLabel}>
            <ChipIcon>
              <circle cx="12" cy="12" r="8.5" />
              <path d="M8.5 12.5l2.5 2.5 4.5-5.5" />
            </ChipIcon>
          </MetaChip>
        )}
      </div>

      {/* ── Google-Standort: grosse Karte mit Adresse + Route ── */}
      {site && (
        <section className="mt-6 overflow-hidden rounded-card bg-white card-soft" aria-label={`Standort ${site.name}`}>
          <GoogleMap
            markers={[{ id: site.id, lat: site.lat, lng: site.lng, label: site.name, sub: site.address }]}
            height={230}
          />
          <div className="flex items-center gap-3 px-4 py-3">
            {/* Objekt mit SEINEM Icon in farbiger Kachel — die
                Standort-Zeile ist damit farbig statt generischem Pin. */}
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
              style={{ backgroundColor: taskIconTint(objectIcon), color: taskIconColor(objectIcon) }}
              aria-hidden
            >
              <TaskIcon icon={objectIcon} size={21} />
            </span>
            <p className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-bold tracking-tight">{site.name}</span>
              {site.address && <span className="block truncate text-[13.5px] font-medium text-soft">{site.address}</span>}
            </p>
            {mapsUrl && (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 rounded-full bg-primary px-4 py-2 text-[13.5px] font-semibold text-white shadow-pop transition hover:bg-primary/85"
              >
                Route
              </a>
            )}
          </div>
        </section>
      )}

      {task.note && (
        <section className="mt-4 rounded-card bg-white p-5 card-soft">
          <h3 className="text-[15px] font-bold tracking-tight">Hinweis</h3>
          <p className="mt-1.5 text-[15px] leading-snug text-soft">{task.note}</p>
        </section>
      )}

      {/* ── Checkliste: dieselbe Karte wie in der Liste, aufgeklappt ── */}
      <div className="mt-6">
        <TaskCard task={task} onChanged={onChanged} defaultOpen />
      </div>
    </div>
  );
}
