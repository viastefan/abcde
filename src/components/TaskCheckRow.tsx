"use client";

import { useState, type ReactNode } from "react";
import { taskProgress, type Task } from "@/lib/types";
import { checkTask } from "@/lib/taskcheck";
import { useT } from "@/lib/i18n/client";
import { translate } from "@/lib/i18n/core";
import { APP_DE } from "@/lib/i18n/app-de";

type TFn = (key: string, vars?: Record<string, string | number>) => string;
const deT: TFn = (key, vars) => translate({ de: APP_DE, en: {}, pl: {}, ru: {} }, "de", key, vars);

/**
 * Aufgabe als Abhak-Zeile (14.12.2026): links ein Kreis zum Abhaken
 * (Trefferfläche 44 px), daneben der Titel fett und EINE kurze
 * Meta-Zeile aus echten Daten. Erledigt wird die Zeile ruhiger, nie
 * durchgestrichen. Der Rest der Zeile öffnet die Aufgabe (onOpen).
 */
export default function TaskCheckRow({
  task,
  meta,
  onOpen,
  open,
  trailing,
}: {
  task: Task;
  meta: string;
  onOpen: () => void;
  /** Für aufklappende Zeilen: aria-expanded. */
  open?: boolean;
  trailing?: ReactNode;
}) {
  const { t } = useT();
  const p = taskProgress(task);
  const [note, setNote] = useState("");
  const [pop, setPop] = useState(0);
  const canCheck = p.total > 0;

  async function toggle() {
    if (!canCheck) return;
    const next = !p.complete;
    if (next) setPop((n) => n + 1);
    setNote("");
    const r = await checkTask(task, next);
    if (r === "queued") setNote(t("task.savedOffline"));
    if (r === "error") setNote(t("task.checkFailed"));
  }

  return (
    <div className={`tcr ${p.complete ? "is-done" : ""}`}>
      <button
        type="button"
        onClick={toggle}
        disabled={!canCheck}
        role="checkbox"
        aria-checked={p.complete}
        aria-label={t(p.complete ? "task.reopenAria" : "task.checkAria", { title: task.title })}
        className="tcr-hit"
      >
        <span key={pop} className={`tcr-box ${p.complete ? "is-on" : ""}`} aria-hidden>
          {/* Der Kreis zeigt selbst, wie viel geschafft ist, statt „0/2" am Rand (Stefan, 26.12.2026, 23:17), wie auf dem iPhone. */}
          {!p.complete && p.total > 1 && p.done > 0 && (
            <svg className="tcr-ring" width="26" height="26" viewBox="0 0 26 26" fill="none">
              <circle cx="13" cy="13" r="11.8" stroke="var(--haupt, #4b9bf0)" strokeWidth="2.4" strokeLinecap="round" pathLength={100} strokeDasharray={`${(p.done / p.total) * 100} 100`} transform="rotate(-90 13 13)" />
            </svg>
          )}
          {p.complete && (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" className="animate-checkdraw" />
            </svg>
          )}
        </span>
      </button>
      <button type="button" onClick={onOpen} aria-expanded={open} className="tcr-body">
        <span className="min-w-0 flex-1">
          <span className="tcr-title">{task.title}</span>
          {(note || meta) && <span className={`tcr-meta ${note ? "is-note" : ""}`}>{note || meta}</span>}
        </span>
        {trailing}
      </button>
    </div>
  );
}

const first = (name: string) => name.trim().split(/\s+/)[0] || name;
/** Kein Name bekannt: aus der Adresse einen lesbaren Vornamen machen („demo-kerstin.j@…" wird „Kerstin"), nie das Adress-Stück zeigen. */
function nameFromEmail(email: string): string {
  const part = email.split("@")[0].split(/[^\p{L}]+/u).find((x) => x.length > 1 && x.toLowerCase() !== "demo") || "";
  return part ? part[0].toUpperCase() + part.slice(1) : "";
}

export function dayWord(date: string, today: string, t: TFn, locale: string): string {
  const n = Math.round((new Date(`${date}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / 86400000);
  if (n === 0) return t("common.today");
  if (n === 1) return t("common.tomorrow");
  if (n === -1) return t("common.yesterday");
  return new Date(`${date}T12:00:00`).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
}

/** Eine Meta-Zeile aus echten Daten: Objekt, wer, wann, Bereiche. */
export function taskMeta(
  t: Task,
  today: string,
  opts: {
    isLead?: boolean; myEmail?: string; members?: { name: string; email: string }[]; t?: TFn; locale?: string; hideSite?: boolean; noAreas?: boolean;
    /** Steht die Aufgabe in einem als überfällig gekennzeichneten Block: "none" lässt das Wann weg, "day" nennt nur den Tag. */
    overdueAs?: "full" | "day" | "none";
  } = {},
): string {
  const tr = opts.t ?? deT;
  const locale = opts.locale ?? "de-DE";
  const p = taskProgress(t);
  const who = (() => {
    if (!opts.isLead) return "";
    if (opts.myEmail && t.forEmail.toLowerCase() === opts.myEmail.toLowerCase()) return tr("task.you");
    const m = opts.members?.find((x) => x.email.toLowerCase() === t.forEmail.toLowerCase());
    return m?.name ? first(m.name) : nameFromEmail(t.forEmail);
  })();
  const when =
    t.date < today && !p.complete
      ? opts.overdueAs === "none"
        ? ""
        : opts.overdueAs === "day"
          ? dayWord(t.date, today, tr, locale)
          : tr("task.overdueSince", { day: dayWord(t.date, today, tr, locale) })
      : t.date !== today
        ? t.dueTime
          ? tr("task.dayUntil", { day: dayWord(t.date, today, tr, locale), time: t.dueTime })
          : dayWord(t.date, today, tr, locale)
        : t.dueTime
          ? tr("task.until", { time: t.dueTime })
          : "";
  const areas = opts.noAreas ? "" : p.total > 1 && !p.complete ? tr("task.areasOf", { done: p.done, total: p.total }) : p.complete ? tr("task.done") : "";
  return [when, !opts.hideSite && t.siteName && t.siteName !== t.title ? t.siteName : "", who, areas].filter(Boolean).join(", ");
}

export function isOverdue(t: Task, today: string): boolean {
  return t.date < today && !taskProgress(t).complete;
}
