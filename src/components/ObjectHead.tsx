"use client";

import { useSiteLook } from "@/lib/site-look";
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
/** Foto und Adresse eines Objekts (über den Namen), sobald geladen. */
export function useSiteInfo(name?: string): { imageUrl?: string; address?: string } {
  return useSiteLook(name);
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
