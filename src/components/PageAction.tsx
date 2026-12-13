"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { setPageAction, getPageAction } from "@/lib/pageAction";

/**
 * Meldet die Hauptaktion einer Unterseite am „+" im Kopf an (Stefan,
 * 13.12.2026, 23:07 Uhr) — es wird kein eigener Knopf mehr gezeichnet.
 * `children` ist die Beschriftung (für Screenreader und Tooltip).
 */
export const PAGE_ACTION_SLOT = "page-action-slot";

function textOf(n: ReactNode): string {
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(textOf).join("");
  return "";
}

export default function PageAction({
  onClick,
  children,
  label,
  icon = "plus",
}: {
  onClick: () => void;
  children: ReactNode;
  label?: string;
  icon?: "plus" | "upload" | "none";
}) {
  const run = useRef(onClick);
  run.current = onClick;
  const name = label || textOf(children);
  const kind = icon === "upload" ? "upload" : "plus";
  useEffect(() => {
    const def = { label: name, icon: kind, run: () => run.current() } as const;
    setPageAction(def);
    return () => {
      if (getPageAction()?.label === name) setPageAction(null);
    };
  }, [name, kind]);
  return null;
}
