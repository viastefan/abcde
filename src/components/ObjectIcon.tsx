"use client";
import { createElement, useEffect, useState } from "react";
import { KIND_WORD, useSiteLook } from "@/lib/site-look";

/**
 * Objekt-Zeichen, gleich wie in der App (Stefan, 15.12.2026): Hat das Objekt
 * ein Foto, steht das Foto. Sonst eine Kachel in der Farbe des Objekts mit
 * weißem Motiv (Tabler Icons, MIT, Wahl über /api/object-icon). `onColor`:
 * auf farbiger Fläche weiße Kachel, Motiv in Objektfarbe. `bare`: nur das
 * Motiv in der Schriftfarbe, füllt die ganze Größe.
 */
type Node = [string, Record<string, string>][];
const cache = new Map<string, Node>();
const pending = new Map<string, Promise<Node | null>>();

const BUILDING: Node = [
  ["path", { d: "M3 21l18 0" }],
  ["path", { d: "M9 8l1 0" }],
  ["path", { d: "M9 12l1 0" }],
  ["path", { d: "M9 16l1 0" }],
  ["path", { d: "M14 8l1 0" }],
  ["path", { d: "M14 12l1 0" }],
  ["path", { d: "M14 16l1 0" }],
  ["path", { d: "M5 21v-16a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v16" }],
];

function fetchIcon(name: string): Promise<Node | null> {
  const key = name.trim().toLowerCase();
  if (cache.has(key)) return Promise.resolve(cache.get(key)!);
  if (!pending.has(key)) {
    pending.set(
      key,
      fetch(`/api/object-icon?name=${encodeURIComponent(key)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          const n = (j?.nodes as Node) || null;
          if (n) cache.set(key, n);
          return n;
        })
        .catch(() => null)
        .finally(() => pending.delete(key)),
    );
  }
  return pending.get(key)!;
}

export default function ObjectIcon({
  name,
  size = 44,
  className = "",
  imageUrl,
  bare,
  onColor,
  plain,
  mark,
  kind,
  color,
}: {
  /** Vorschau beim Bearbeiten: dieses Zeichen und diese Farbe statt der gespeicherten. */
  kind?: string;
  color?: string;
  /** Bei einem Foto steht das Zeichen klein daneben (wie bei den Objekten). */
  mark?: boolean;
  /** Motiv füllt die ganze Größe (für Listen, die selbst skalieren). */
  bare?: boolean;
  onColor?: boolean;
  /** Nur Zeichen, kein Foto. */
  plain?: boolean;
  name: string;
  size?: number;
  className?: string;
  imageUrl?: string;
}) {
  const look = useSiteLook(name || undefined);
  // Ein gewähltes Zeichen gilt überall, auch im Web. Vorher zählte hier nur der Name.
  const chosen = kind || look.icon;
  const key = (chosen && chosen !== "sonst" && KIND_WORD[chosen]) || name.trim().toLowerCase();
  const [nodes, setNodes] = useState<Node>(() => cache.get(key) || BUILDING);
  useEffect(() => {
    let live = true;
    if (!key) return;
    fetchIcon(key).then((n) => {
      if (live && n) setNodes(n);
    });
    return () => {
      live = false;
    };
  }, [key]);
  const photo = plain ? undefined : imageUrl || look.imageUrl;
  const radius = Math.round(size * 0.32);
  if (photo && !bare) {
    const picture = (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={photo} alt="" aria-hidden className={`oi-in shrink-0 object-cover ${className}`} style={{ width: size, height: size, borderRadius: radius, boxShadow: onColor ? "0 0 0 2px rgb(255 255 255 / .85)" : undefined }} />
    );
    if (!mark) return picture;
    const s = Math.round(size * 0.46);
    return (
      <span className="relative inline-block shrink-0" style={{ width: size + Math.round(s * 0.42), height: size }}>
        {picture}
        <ObjectIcon name={name} size={s} plain onColor={onColor} className="oi-mark" />
      </span>
    );
  }
  const draw = (px: number, extra = "") => (
    <svg width={px} height={px} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={bare ? 1.7 : 2.1} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={extra}>
      {nodes.map(([tag, attrs], i) => {
        const { key: _k, ...rest } = attrs as Record<string, string>;
        return createElement(tag, { key: i, ...rest });
      })}
    </svg>
  );
  const tint = color || look.color;
  if (bare) return draw(size, `shrink-0 text-primary ${className}`);
  return (
    <span
      aria-hidden
      className={`inline-grid shrink-0 place-items-center ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        color: onColor ? tint : "#fff",
        background: onColor ? "#fff" : `linear-gradient(135deg, color-mix(in srgb, ${tint} 80%, #fff), ${tint})`,
      }}
    >
      {draw(Math.round(size * 0.56))}
    </span>
  );
}

/** Nur das Motiv zu einer Kennung, in der Schriftfarbe (Auswahl im Objekt-Fenster). */
export function KindIcon({ kind, size = 26 }: { kind: string; size?: number }) {
  return <ObjectIcon name="" kind={kind} size={size} bare plain />;
}
