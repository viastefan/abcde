"use client";

import GoogleMap from "./GoogleMap";
import { TaskCard } from "./TasksView";
import { taskProgress, type JobSite, type ScheduleEntry, type Task } from "@/lib/types";

/**
 * Aufgaben-Detailseite (Stefan, 22:59 Uhr): Die Aufgabe bekommt eine
 * GRÖSSERE EIGENE SEITE — Platz für alles zum Projekt, u. a. den
 * GOOGLE-STANDORT (in „Alle Projekte" erkennt man sonst nicht, was
 * das Projekt ist). Zurück läuft über die Kopfzeile (detail-nav) und
 * den ruhigen Zurück-Knopf oben.
 */
export default function TaskDetail({
  task,
  site,
  entry,
  onClose,
  onChanged,
}: {
  task: Task;
  site?: JobSite;
  entry?: ScheduleEntry;
  onClose: () => void;
  onChanged: () => void;
}) {
  const progress = taskProgress(task);
  const objectName = task.siteName || task.title;
  const category = task.planId ? "Reinigung · Putzplan" : "Aufgabe";
  const mapsUrl = site
    ? `https://www.google.com/maps/dir/?api=1&destination=${site.lat},${site.lng}`
    : null;

  return (
    <div>
      <button
        type="button"
        onClick={onClose}
        className="flex items-center gap-1.5 text-[14px] font-semibold text-soft transition hover:text-ink"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M15 5l-7 7 7 7" />
        </svg>
        Zurück
      </button>

      <p className="mt-5 text-[13px] font-semibold tracking-tight text-primary">
        {category} · {progress.complete ? "Erledigt" : "Heute"}
      </p>
      <h2 className="mt-1 text-[30px] font-bold leading-[1.05] tracking-tight">{objectName}</h2>
      {task.siteName && task.title !== task.siteName && (
        <p className="mt-1.5 text-[17px] font-medium text-soft">{task.title}</p>
      )}
      <p className="mt-2 text-[15px] font-medium tabular-nums text-soft">
        {entry
          ? `${entry.startTime}–${entry.endTime} Uhr`
          : task.dueTime
            ? `bis ${task.dueTime} Uhr`
            : "Heute"}
        {progress.total > 0
          ? ` · ${progress.done} von ${progress.total} ${progress.total === 1 ? "Bereich" : "Bereichen"} erledigt`
          : ""}
      </p>

      {/* ── Google-Standort: grosse Karte mit Adresse + Route ── */}
      {site && (
        <section className="mt-6 overflow-hidden rounded-card bg-white card-soft" aria-label={`Standort ${site.name}`}>
          <GoogleMap
            markers={[{ id: site.id, lat: site.lat, lng: site.lng, label: site.name, sub: site.address }]}
            height={230}
          />
          <div className="flex items-center gap-3 px-4 py-3">
            <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden className="shrink-0">
              <path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Z" fill="#EA4335" />
              <circle cx="12" cy="9" r="2.6" fill="#fff" />
            </svg>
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
