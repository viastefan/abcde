"use client";

import { TaskIcon, taskIconColor, taskIconTint } from "@/lib/taskicons";

/**
 * Bereichs-Tag (Icon-Bibliothek, Stefan 11.12.2026): Inhalte wie
 * Bereiche („Wartezimmer", „Empfang") werden als dezente Tags MIT
 * Icon in Containern dargestellt — in Aufgaben, Rundgang und
 * Objekten überall dieselbe Sprache. Der Tag trägt die helle Tönung
 * der Bereichsfarbe (auf hellen UND dunklen Flächen lesbar), das
 * Icon in der Bereichsfarbe, der Text in Tinte mit ordentlichem
 * Gewicht (Lesbarkeits-Regel). Erledigte Bereiche zeigen ein Häkchen.
 */
export default function AreaTag({
  icon,
  label,
  done = false,
  size = "md",
}: {
  icon: string;
  label: string;
  done?: boolean;
  size?: "sm" | "md";
}) {
  const color = taskIconColor(icon);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold text-ink ${
        size === "sm" ? "px-2.5 py-1 text-[12.5px]" : "px-3 py-1.5 text-[13px]"
      }`}
      style={{ backgroundColor: taskIconTint(icon) }}
    >
      <span style={{ color }} className="flex shrink-0">
        <TaskIcon icon={icon} size={size === "sm" ? 14 : 15} />
      </span>
      <span className={done ? "text-soft line-through decoration-ink/30" : ""}>{label}</span>
      {done && (
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-live">
          <path d="M4 12.5l5 5L20 6.5" />
        </svg>
      )}
    </span>
  );
}
