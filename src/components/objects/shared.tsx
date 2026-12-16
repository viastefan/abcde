"use client";

import type { ReactNode } from "react";
import type { Absence, CleaningPlan, Inspection, JobSite, ScheduleEntry, Task } from "@/lib/types";
import type { Deadline } from "@/lib/objectdeadline";
import type { ObjectBilling, ObjectFile } from "@/lib/objectfile";

/** Eine Zeile der Objekt-Liste (GET /api/objects). */
export type ObjectRow = {
  id: string;
  name: string;
  city?: string;
  address?: string;
  lat?: number;
  lng?: number;
  imageUrl?: string;
  customer: string | null;
  summary: string[];
  areas: number;
  openTasks: number;
  team: number;
  /** Wer am Objekt mitarbeitet (eingeteilt oder zuletzt dort). */
  crew?: { name: string; email: string; avatarUrl?: string }[];
  absent: number;
  deadline: Deadline | null;
  hasContract: boolean;
  lastActivity: string | null;
  /** Netto-Arbeitszeit dieser Woche am Objekt (ms). */
  weekMs?: number;
  /** Vornamen, die gerade vor Ort arbeiten. */
  live?: string[];
  /** Wer gerade vor Ort ist, mit Startzeit. */
  liveNow?: { name: string; email: string; avatarUrl?: string; startAt: string; paused: boolean }[];
  todayTasks?: number;
  todayDone?: number;
};

/** Die komplette Akte (GET /api/objects?id=). */
export type ObjectDetail = {
  site: JobSite;
  imageUrl?: string;
  city?: string;
  file: ObjectFile | null;
  billingLabels: Record<ObjectBilling, string>;
  deadline: Deadline | null;
  summary: string[];
  areas: string[];
  plans: CleaningPlan[];
  entries: ScheduleEntry[];
  absences: Absence[];
  people: { email: string; name: string; avatarUrl?: string; hourlyRate: number | null; assigned: boolean; owner?: boolean }[];
  tasks: (Task & { progress: { done: number; total: number; complete: boolean } })[];
  inspections: (Omit<Inspection, "photo"> & { photo?: boolean })[];
  reports: { id: string; from: string; to: string; createdAt: string; shiftCount: number }[];
  documents: { id: string; title: string; fileName: string; fileUrl: string | null; contentType: string; createdAt: string }[];
  client: { email: string | null; name: string | null; state: "none" | "invited" | "active" };
  numbers: { shifts: number; hours: number; since: string };
};

export const OBJECT_SELECT_EVENT = "schifta:object-select";

export function fmtDate(d?: string | null): string {
  if (!d) return "";
  const [y, m, day] = d.slice(0, 10).split("-");
  return `${day}.${m}.${y}`;
}

export function fmtDay(d: string): string {
  return new Date(`${d}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
}

export function euro(v: number): string {
  return `${v.toLocaleString("de-DE", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;
}

export function mapsRoute(site: { address?: string; lat: number; lng: number; name: string }): string {
  const dest = site.address ? `${site.name}, ${site.address}` : `${site.lat},${site.lng}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}

/** Tag: immer einzeilig, 14 px, Ton statt Linie. */
export function Tag({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "warn" | "ok" | "info" }) {
  return <span className={`obj-tag obj-tag-${tone}`}>{children}</span>;
}

/** Runder, dezenter Bearbeiten-Knopf (nur Admin). */
export function EditButton({ onClick, label = "Bearbeiten", size = 40 }: { onClick: () => void; label?: string; size?: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="obj-round press grid shrink-0 place-items-center rounded-full"
      style={{ width: size, height: size }}
    >
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" />
        <path d="m13.5 6.5 4 4" />
      </svg>
    </button>
  );
}

/** Ebene zurück im Sheet: nur der runde Pfeil oben links. */
export function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Eine Ebene zurück" className="obj-round press grid h-10 w-10 shrink-0 place-items-center rounded-full">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M15 5l-7 7 7 7" />
      </svg>
    </button>
  );
}

export function Chevron() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 opacity-50">
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}

/** 3D-Icon aus der Seitenleisten-Familie (public/icons3d). */
export function Icon3d({ name, size = 30 }: { name: string; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/icons3d/${name}.png`} alt="" aria-hidden className="shrink-0 object-contain" style={{ width: size, height: size }} />;
}

/** Abschnitts-Karte der Akte: 3D-Icon + Überschrift, Inhalt darunter. */
export function Section({
  icon,
  iconNode,
  title,
  action,
  children,
}: {
  icon: string;
  iconNode?: ReactNode;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="task-card obj-section rounded-[24px] p-4 sm:p-5">
      <div className="flex items-center gap-2.5">
        {iconNode ?? <Icon3d name={icon} size={24} />}
        <h3 className="min-w-0 flex-1 truncate text-[18px] font-extrabold tracking-tight">{title}</h3>
        {action}
      </div>
      <div className="mt-3.5">{children}</div>
    </section>
  );
}

/** Ruhige Leer-Zeile in einer Akten-Karte (kein Fehler, kein Grau-Kleintext). */
export function Calm({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="obj-calm flex flex-wrap items-center justify-between gap-3 rounded-[18px] px-4 py-3.5">
      <span className="text-[15px] font-semibold">{children}</span>
      {action}
    </div>
  );
}

/** Kleine getönte Nebentaste. */
export function SoftButton({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="obj-soft press h-10 shrink-0 rounded-full px-4 text-[14.5px] font-bold disabled:opacity-50">
      {children}
    </button>
  );
}
