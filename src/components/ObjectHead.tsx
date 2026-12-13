"use client";

import { useEffect, useState } from "react";
import ObjectIcon from "./ObjectIcon";

/**
 * Objekt-Kopf (Stefan, 13.12.2026): Schichten, Plan-Einträge und
 * nächste Einsätze stehen immer IM Container ihres Objekts — groß das
 * Foto des Objekts, sonst sein Zeichen, daneben Name und Adresse. So
 * weiß man bei jeder Schicht sofort, wo sie ist.
 *
 * Die Objekt-Fotos kommen einmal je Sitzung aus /api/sites und werden
 * über den Namen zugeordnet (gleiche Normalisierung wie lib/sites).
 */
type SiteInfo = { imageUrl?: string; address?: string };

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

let cache: Map<string, SiteInfo> | null = null;
let inflight: Promise<Map<string, SiteInfo>> | null = null;

function loadSites(): Promise<Map<string, SiteInfo>> {
  if (cache) return Promise.resolve(cache);
  if (!inflight) {
    inflight = fetch("/api/sites", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { sites: [] }))
      .then((d: { sites?: { name: string; imageUrl?: string; address?: string }[] }) => {
        const m = new Map<string, SiteInfo>();
        for (const s of d.sites || []) m.set(norm(s.name), { imageUrl: s.imageUrl, address: s.address });
        cache = m;
        return m;
      })
      .catch(() => new Map<string, SiteInfo>())
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

/** Foto und Adresse eines Objekts (über den Namen), sobald geladen. */
export function useSiteInfo(name?: string): SiteInfo {
  const key = name ? norm(name) : "";
  const [info, setInfo] = useState<SiteInfo>(() => (key && cache?.get(key)) || {});
  useEffect(() => {
    if (!key) return;
    let live = true;
    loadSites().then((m) => {
      if (live) setInfo(m.get(key) || {});
    });
    return () => {
      live = false;
    };
  }, [key]);
  return info;
}

export default function ObjectHead({
  name,
  title,
  sub,
  alt,
  address,
  size = 52,
  fallback,
  right,
  titleClass = "text-[19px]",
}: {
  /** Objekt-Name; leer = Einsatz ohne Objekt. */
  name?: string;
  /** Angezeigter Titel (Standard: der Objekt-Name). */
  title?: string;
  /** Zweite Zeile, falls das Objekt keine Adresse hat. */
  alt?: string;
  /** Zweite Zeile; ohne Angabe steht die Adresse des Objekts. */
  sub?: React.ReactNode;
  /** Bekannte Adresse (sonst aus /api/sites). */
  address?: string;
  size?: number;
  /** Zeichen, wenn es kein Objekt gibt. */
  fallback?: React.ReactNode;
  right?: React.ReactNode;
  titleClass?: string;
}) {
  const info = useSiteInfo(name);
  const shown = title ?? name;
  const addrRaw = address || info.address || alt;
  const addr = addrRaw && addrRaw !== shown ? addrRaw : undefined;
  return (
    <span className="flex min-w-0 items-center gap-3.5">
      {name ? (
        <ObjectIcon name={name} imageUrl={info.imageUrl} size={size} className={info.imageUrl ? "" : "obj-head-ic"} />
      ) : (
        fallback
      )}
      <span className="min-w-0 flex-1">
        <span className={`block truncate font-bold leading-[1.12] tracking-tight ${titleClass}`}>{shown}</span>
        {(sub ?? addr) ? (
          <span className="mt-1 block truncate text-[14px] font-medium text-soft">{sub ?? addr}</span>
        ) : null}
      </span>
      {right}
    </span>
  );
}
