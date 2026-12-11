"use client";

import { useEffect, useRef, useState } from "react";
import type { SiteRecord } from "@/lib/sites";

/** Reine Namens-Normalisierung (Spiegel von lib/sites.siteSlug —
 *  hier lokal, damit kein Server-Code ins Client-Bundle wandert). */
function siteSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/**
 * Objekt-Marke (Stefan, 15:27 Uhr): Kreis-Bild des Objekts (Foto,
 * sonst Initiale auf Blau-Weich) — überall dieselbe Wiedererkennung.
 * Dazu das ORTS-SCHILD: kleiner Karten-Pin neben dem Namen; Tipp
 * öffnet eine schwebende Karte mit Adresse/Details des Objekts.
 */
export function SiteCircle({
  site,
  name,
  size = 34,
}: {
  site?: SiteRecord | null;
  name: string;
  size?: number;
}) {
  const initial = (name || "?").trim().charAt(0).toUpperCase();
  if (site?.imageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={site.imageUrl}
        alt=""
        width={size}
        height={size}
        className="shrink-0 rounded-full object-cover ring-1 ring-line"
        style={{ width: size, height: size }}
        loading="lazy"
      />
    );
  }
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-full bg-primary-faint font-bold text-primary ring-1 ring-line"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
    >
      {initial}
    </span>
  );
}

export function SitePin({
  site,
  name,
  isAdmin = false,
}: {
  site?: SiteRecord | null;
  name: string;
  isAdmin?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open ]);
  return (
    <span ref={ref} className="relative inline-flex shrink-0">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-label={`Standort von ${name} ansehen`}
        title={`Standort: ${name}`}
        className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-faint text-primary transition hover:bg-primary-soft"
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6a2.5 2.5 0 0 1 0 5.5Z" />
        </svg>
      </button>
      {open && (
        <span className="pop-in absolute left-0 top-8 z-40 block w-60 rounded-2xl bg-white p-4 text-left shadow-pop ring-1 ring-line">
          <span className="flex items-center gap-2.5">
            <SiteCircle site={site} name={name} size={36} />
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-bold tracking-tight text-ink">{name}</span>
              <span className="block text-[12.5px] font-medium text-soft">Objekt</span>
            </span>
          </span>
          <span className="mt-3 block text-[13.5px] font-medium leading-snug text-soft">
            {site?.address || (isAdmin ? "Noch keine Adresse hinterlegt — im Objekt-Bereich der Pläne ergänzen." : "Adresse beim Admin hinterlegt, sobald sie gepflegt ist.")}
          </span>
          {site?.note && <span className="mt-1.5 block text-[13.5px] font-medium leading-snug text-soft">{site.note}</span>}
        </span>
      )}
    </span>
  );
}

/** Bequemer Lookup: Name → Datensatz aus der geladenen Liste. */
export function siteByName(sites: SiteRecord[], name?: string | null): SiteRecord | null {
  if (!name) return null;
  const slug = siteSlug(name);
  return sites.find((s) => s.slug === slug) || null;
}
