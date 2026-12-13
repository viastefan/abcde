"use client";
import { createElement, useEffect, useState } from "react";

/**
 * Objekt-Zeichen (Stefan, 13.12.2026): Das passende Motiv zur Objekt-
 * Bezeichnung kommt aus Tabler Icons (MIT, Wahl auf dem Server über
 * /api/object-icon). Gezeichnet wird es NICHT mehr als graue Linie,
 * sondern als farbige Clay-Kachel im Stil der 3D-Icons der Seitenleiste:
 * satte Farbe je Objekt (fest aus dem Namen abgeleitet, überall gleich),
 * weißes kräftiges Motiv, weiche Wölbung über Licht- und Schattenkante.
 * Hat das Objekt ein Foto (imageUrl), steht das Foto. Bis das Motiv da
 * ist, steht das Gebäude — nie eine leere Kachel.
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

/** Warme, satte Objekt-Farben (keine Verläufe, kein Blaugrau). */
const TONES = ["#EE8A63", "#E7A93B", "#a2998e", "#776e63", "#bdb5ab", "#b0ada9", "#E07D9E", "#C9744F"];

export function objectTone(name: string): string {
  let h = 0;
  for (const ch of name.trim().toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
}

export default function ObjectIcon({
  name,
  size = 44,
  className = "",
  imageUrl,
  bare,
  tile,
}: {
  /** Motiv füllt die ganze Größe (für Listen, die selbst skalieren). */
  bare?: boolean;
  /** Alte farbige Clay-Kachel (nur noch auf ausdrücklichen Wunsch). */
  tile?: boolean;
  name: string;
  size?: number;
  className?: string;
  imageUrl?: string;
}) {
  const key = name.trim().toLowerCase();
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
  const glyph = Math.round(size * 0.54);
  const radius = Math.round(size * 0.32);
  if (imageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={imageUrl}
        alt=""
        aria-hidden
        className={`shrink-0 object-cover ${className}`}
        style={{ width: size, height: size, borderRadius: radius }}
      />
    );
  }
  // Ohne Container (Stefan, 14.12.2026): Standard ist das freie Motiv
  // in der Primärfarbe; ohne `bare` sitzt es mittig in derselben Box,
  // damit bestehende Layouts ihre Maße behalten.
  if (!tile && !bare) {
    const g = Math.round(size * 0.74);
    return (
      <span aria-hidden className={`inline-grid shrink-0 place-items-center ${className}`} style={{ width: size, height: size }}>
        <svg width={g} height={g} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="text-primary">
          {nodes.map(([tag, attrs], i) => {
            const { key: _k, ...rest } = attrs as Record<string, string>;
            return createElement(tag, { key: i, ...rest });
          })}
        </svg>
      </span>
    );
  }
  if (bare) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 text-primary ${className}`}>
        {nodes.map(([tag, attrs], i) => {
          const { key: _k, ...rest } = attrs as Record<string, string>;
          return createElement(tag, { key: i, ...rest });
        })}
      </svg>
    );
  }
  const tone = objectTone(name || "Objekt");
  const edge = Math.max(1.5, size / 22);
  return (
    <span
      aria-hidden
      className={`object-mark inline-flex shrink-0 items-center justify-center text-white ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: tone,
        boxShadow: `inset 0 ${edge}px 0 rgba(255,255,255,.34), inset 0 -${edge * 1.6}px 0 rgba(0,0,0,.14), 0 ${edge}px ${edge * 3}px -${edge}px color-mix(in srgb, ${tone} 70%, transparent)`,
      }}
    >
      <svg
        width={glyph}
        height={glyph}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={size >= 40 ? 2.1 : 2.3}
        style={{ filter: "drop-shadow(0 1px 0 rgba(0,0,0,.12))" }}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {nodes.map(([tag, attrs], i) => {
          // Tabler-Knoten tragen einen eigenen „key"; React-Key setzen wir selbst.
          const { key: _k, ...rest } = attrs as Record<string, string>;
          return createElement(tag, { key: i, ...rest });
        })}
      </svg>
    </span>
  );
}
