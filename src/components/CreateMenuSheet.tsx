"use client";

/**
 * Erstellen-Menü (Stefan, 12.12.2026, 11:15 Uhr): Das PLUS im Header
 * und in der Sidebar öffnet dieses ruhige Sheet — „Neu erstellen":
 * Projekt, Aufgabe, Schicht planen (Planänderung) und Einladung von
 * EINEM Ort aus. Öffnen per window-Event „schifta:create-menu";
 * die Wahl feuert „schifta:create" (detail = Art) — die AppShell
 * navigiert und öffnet den jeweiligen Ablauf. Nur für Admins
 * sichtbar (die Aufrufer zeigen das Plus nur ihnen).
 */
import { useEffect, useState } from "react";
import Sheet from "./Sheet";

export const CREATE_MENU_EVENT = "schifta:create-menu";
export const CREATE_EVENT = "schifta:create";
export type CreateKind = "project" | "task" | "shift" | "invite";

const ROWS: { kind: CreateKind; label: string; hint: string; icon: React.ReactNode }[] = [
  {
    kind: "project",
    label: "Neues Projekt",
    hint: "Projekt + Objekt in einem Schritt anlegen",
    icon: (
      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 21h18M5 21V8l7-5 7 5v13" />
        <path d="M9.5 21v-6h5v6" />
      </svg>
    ),
  },
  {
    kind: "task",
    label: "Neue Aufgabe",
    hint: "Aufgabe erstellen und zuweisen",
    icon: (
      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="5" y="4" width="14" height="17" rx="2.5" />
        <path d="M9 4.5V3h6v1.5M9 13l2 2 4-4.5" />
      </svg>
    ),
  },
  {
    kind: "shift",
    label: "Schicht planen",
    hint: "Einsatz eintragen oder Plan ändern",
    icon: (
      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="3.5" y="5" width="17" height="16" rx="2.5" />
        <path d="M3.5 10h17M8 3v4M16 3v4M12 13v3.5l2.5 1.5" />
      </svg>
    ),
  },
  {
    kind: "invite",
    label: "Mitglied einladen",
    hint: "Per E-Mail ins Team holen",
    icon: (
      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="10" cy="8" r="3.5" />
        <path d="M4 20c.6-3.2 3-5 6-5 1.5 0 2.9.5 3.9 1.4M18.5 8v6M15.5 11h6" />
      </svg>
    ),
  },
];

export default function CreateMenuSheet() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(CREATE_MENU_EVENT, on);
    return () => window.removeEventListener(CREATE_MENU_EVENT, on);
  }, []);

  function choose(kind: CreateKind) {
    setOpen(false);
    // Erst schliesst das Sheet, dann navigiert die Shell und öffnet
    // den Ziel-Ablauf (kleiner Versatz, damit nichts kollidiert).
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent<CreateKind>(CREATE_EVENT, { detail: kind }));
    }, 90);
  }

  return (
    <Sheet open={open} onClose={() => setOpen(false)} label="Neu erstellen">
      <div className="px-1 pb-2">
        <p className="text-[19px] font-bold tracking-tight">Neu erstellen</p>
        <div className="mt-4 flex flex-col gap-1.5">
          {ROWS.map((r) => (
            <button
              key={r.kind}
              type="button"
              onClick={() => choose(r.kind)}
              className="flex items-center gap-3.5 rounded-2xl bg-fill px-4 py-3.5 text-left transition hover:bg-line active:scale-[0.99]"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-ink shadow-sm">
                {r.icon}
              </span>
              <span className="min-w-0">
                <span className="block text-[15.5px] font-bold tracking-tight">{r.label}</span>
                <span className="block truncate text-[13px] font-medium text-soft">{r.hint}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  );
}
