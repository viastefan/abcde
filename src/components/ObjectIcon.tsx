"use client";
import { createElement, useEffect, useState } from "react";

/**
 * Objekt-Zeichen (Stefan, 13.12.2026): Linien-Icon aus Tabler Icons
 * (MIT), passend zur Objekt-Bezeichnung des Admins. Die Wahl trifft der
 * Server (/api/object-icon); hier wird nur gezeichnet. Bis das Icon da
 * ist, steht das neutrale Gebäude — nie eine leere Kachel.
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
}: {
  name: string;
  size?: number;
  className?: string;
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
  const glyph = Math.round(size * 0.5);
  return (
    <span
      aria-hidden
      className={`object-icon inline-flex shrink-0 items-center justify-center rounded-[14px] text-ink ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={glyph}
        height={glyph}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.7}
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
