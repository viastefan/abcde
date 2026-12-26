"use client";

import { mapsDest } from "@/lib/geo";
import { useRef, useState, type ReactNode } from "react";
import GoogleMap from "./GoogleMap";
import ObjectIcon from "./ObjectIcon";
import { TaskCard } from "./TasksView";
import AreaSheet from "./AreaSheet";
import { TaskIcon, taskIconColor, taskIconTint } from "@/lib/taskicons";
import { useT } from "@/lib/i18n/client";
import { taskProgress, type JobSite, type ScheduleEntry, type Shift, type Task } from "@/lib/types";

/**
 * Aufgaben-Detailseite.
 *
 * Runde 13.12.2026 (Stefan, Geräte-Screenshot „Praxis Dr. Sommer"):
 * - kein zweites Zurück, keine blaue Zeile über der Headline — alles höher;
 * - das Objekt trägt sein Zeichen (ObjectIcon, dieselbe Wahl wie auf der
 *   Startseite) direkt an der Headline;
 * - kleine Angaben stehen als farbige Container mit Icon (mind. 14 px);
 * - der Standort ist farbig (Pin-Kachel), „Route" ist ein dezent getönter
 *   Pfeil-Kreis statt einer großen Taste;
 * - Logik dahinter: „Schicht hier starten" führt mit dem Objekt in die
 *   Schicht-Ansicht, „Problem melden" geht an die Gegenseite
 *   (PATCH /api/tasks action issue → Benachrichtigung), der Verlauf zeigt,
 *   wer wann welchen Bereich abgehakt hat.
 */

const PIN_TINT = "rgba(229,72,77,.14)";
const PIN_COLOR = "#e5484d";
const LIVE_TINT = "rgba(79, 117, 163,.14)";

type Tone = "green" | "blue" | "violet" | "red" | "teal" | "grey";
function Chip({ tone, label, children }: { tone: Tone; label: string; children: ReactNode }) {
  return (
    <span className={`tg tg-${tone} inline-flex h-9 items-center gap-2 rounded-full pl-2.5 pr-3.5 text-[14.5px] font-semibold tabular-nums`}>
      <span className="tg-ic flex shrink-0" aria-hidden>
        {children}
      </span>
      {label}
    </span>
  );
}

function Ico({ children, size = 17 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}

const WARN = (
  <>
    <path d="M12 9v4M12 17h.01" />
    <path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
  </>
);

type TFn = (key: string, vars?: Record<string, string | number>) => string;

function fmtTime(iso: string, tr: TFn, locale: string): string {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  const t = tr("time.clock", { time: d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: false }) });
  return today ? t : `${d.toLocaleDateString(locale, { day: "numeric", month: "short" })}, ${t}`;
}

const first = (name: string) => name.split(" ")[0] || name;

type Step = { at: string; text: string; tone: "ink" | "live" | "pin" | "soft" };

export default function TaskDetail({
  task,
  site,
  entry,
  shifts = [],
  isLead = false,
  myEmail = "",
  onChanged,
}: {
  task: Task;
  site?: JobSite;
  entry?: ScheduleEntry;
  shifts?: Shift[];
  isLead?: boolean;
  myEmail?: string;
  /** Zurück läuft über den runden Kopfzeilen-Knopf (detail-nav). */
  onClose: () => void;
  onChanged: () => void;
}) {
  const { t, locale } = useT();
  const progress = taskProgress(task);
  const objectName = task.siteName || task.title;
  const mapsUrl = site ? `https://www.google.com/maps/dir/?api=1&destination=${mapsDest(site)}` : null;
  const timeLabel = entry
    ? t("time.clock", { time: `${entry.startTime}${entry.endTime ? `–${entry.endTime}` : ""}` })
    : task.dueTime
      ? t("task.until", { time: t("time.clock", { time: task.dueTime }) })
      : t("common.today");

  const active = shifts.find((s) => s.status === "running" || s.status === "paused");
  const activeHere = Boolean(active && (active.label || "").trim().toLowerCase() === objectName.trim().toLowerCase());
  const me = myEmail.toLowerCase();
  const isMine = Boolean(me) && task.forEmail === me;
  const canStart = isMine && !active && !progress.complete;

  const issues = task.issues || [];
  const openIssues = issues.filter((i) => !i.resolvedAt);

  const [reporting, setReporting] = useState(false);
  const [issueText, setIssueText] = useState("");
  const [issueArea, setIssueArea] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [sheet, setSheet] = useState<{ areaId: string; issueId?: string } | null>(null);
  const viewer = { email: myEmail.toLowerCase(), isLead };
  const lastSheetArea = useRef<string | null>(null);
  if (sheet) lastSheetArea.current = sheet.areaId;
  const sheetArea = task.areas.find((a) => a.id === lastSheetArea.current);

  async function send(body: Record<string, unknown>) {
    setBusy(true);
    setMsg("");
    const res = await fetch("/api/tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: task.id, ...body }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const d = res ? await res.json().catch(() => ({})) : {};
      setMsg((d as { error?: string }).error || t("task.checkFailed"));
      return false;
    }
    onChanged();
    return true;
  }

  const [just, setJust] = useState(false);
  const [told, setTold] = useState(false);
  async function finish() {
    setBusy(true);
    setMsg("");
    const res = await fetch("/api/tasks", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: task.id, action: "finish" }) }).catch(() => null);
    const d = (await res?.json().catch(() => null)) as { error?: string; told?: number } | null;
    setBusy(false);
    if (!res?.ok) return setMsg(d?.error || t("task.checkFailed"));
    setJust(true);
    setTold(Boolean(d?.told));
    onChanged();
  }

  async function report() {
    const ok = await send({ action: "issue", text: issueText, areaId: issueArea || undefined });
    if (ok) {
      setIssueText("");
      setIssueArea("");
      setReporting(false);
      setMsg(isMine ? t("task.reportedAdmin") : t("task.reportedWorker"));
    }
  }

  // Verlauf: aus den Daten der Aufgabe, nie erfunden.
  const steps: Step[] = [
    { at: task.createdAt, text: t("task.created"), tone: "soft" as const },
    ...task.areas
      .filter((a) => a.done && a.doneAt)
      .map((a) => ({ at: a.doneAt as string, text: a.doneBy ? t("task.areaDoneBy", { area: a.label, name: first(a.doneBy) }) : t("task.areaDone", { area: a.label }), tone: "ink" as const })),
    ...issues.map((i) => ({ at: i.at, text: t("task.reports", { name: first(i.by), text: i.text }), tone: "pin" as const })),
    ...issues
      .filter((i) => i.resolvedAt)
      .map((i) => ({
        at: i.resolvedAt as string,
        text: `${i.resolvedBy ? t("task.issueResolvedBy", { name: first(i.resolvedBy), text: i.text }) : t("task.issueResolved", { text: i.text })}${i.resolvedPhotoUrl ? t("task.withPhoto") : ""}`,
        tone: "live" as const,
      })),
    ...(task.completedAt ? [{ at: task.completedAt, text: t("task.allAreasDone"), tone: "live" as const }] : []),
  ]
    .filter((s) => Boolean(s.at))
    .sort((a, b) => a.at.localeCompare(b.at));

  return (
    <div className="task-detail lg:max-w-[760px]">
      {/* Kopf: Objekt-Zeichen + Name, darunter was zu tun ist. Zurück
          führt die Seitenleiste (kein eigener Knopf). */}
      <div className="flex items-center gap-3.5">
        <ObjectIcon name={objectName} size={56} />
        <div className="min-w-0 flex-1">
          <h2 className="text-[28px] font-bold leading-[1.08] tracking-[-0.03em]">{objectName}</h2>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {activeHere && (
          <Chip tone="green" label={active?.status === "paused" ? t("task.pauseHere") : t("task.shiftHere")}>
            <span className="shift-dot block h-2.5 w-2.5 rounded-full bg-current" />
          </Chip>
        )}
        <Chip tone="violet" label={timeLabel}>
          <Ico>
            <circle cx="12" cy="12" r="8.5" />
            <path d="M12 7.5V12l3 2" />
          </Ico>
        </Chip>
        {progress.total > 0 && (
          <Chip
            tone={progress.complete ? "green" : "blue"}
            label={progress.complete ? t("task.allDone") : t("task.nOfDone", { done: progress.done, total: progress.total })}
          >
            <Ico>
              <circle cx="12" cy="12" r="8.5" />
              <path d="M8.5 12.5l2.5 2.5 4.5-5.5" />
            </Ico>
          </Chip>
        )}
        {openIssues.length > 0 && (
          <Chip tone="red" label={openIssues.length === 1 ? t("task.oneIssueOpen") : t("task.issuesOpen", { n: openIssues.length })}>
            <Ico>{WARN}</Ico>
          </Chip>
        )}
      </div>

      {/* Standort: Karte, farbiger Pin, Route als dezenter Pfeil-Kreis. */}
      {site && (
        <section className="detail-glass mt-5 overflow-hidden rounded-[30px]" aria-label={t("task.location", { name: site.name })}>
          <div className="m-2 mb-0 overflow-hidden rounded-[24px]">
            <GoogleMap markers={[{ id: site.id, lat: site.lat, lng: site.lng, label: site.name, sub: site.address }]} height={200} />
          </div>
          <div className="flex items-center gap-3 px-4 py-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: PIN_TINT, color: PIN_COLOR }} aria-hidden>
              <Ico size={20}>
                <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
                <circle cx="12" cy="10" r="2.4" />
              </Ico>
            </span>
            <p className="min-w-0 flex-1">
              <span className="block truncate text-[16px] font-bold tracking-tight">{site.address || site.name}</span>
              {site.address && <span className="block truncate text-[14.5px] font-medium text-soft">{site.name}</span>}
            </p>
            {mapsUrl && (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noreferrer"
                aria-label={t("task.routeTo", { name: site.name })}
                className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition"
                style={{ backgroundColor: "var(--color-primary-faint)", color: "var(--color-primary)" }}
              >
                <Ico size={19}>
                  <path d="M3.5 11.2 20 4l-7.2 16.5-2.1-7.2-7.2-2.1Z" />
                </Ico>
              </a>
            )}
          </div>
        </section>
      )}

      {/* Die eine Hauptaktion: mit diesem Objekt in die Schicht. */}
      {canStart && (
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent("schifta:start-at", { detail: { name: objectName } }))}
          className="press mt-4 flex h-11 items-center gap-2.5 rounded-full bg-ink pl-4 pr-6 text-[16px] font-semibold text-paper transition"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
          </svg>
          {t("task.startShiftHere")}
        </button>
      )}

      {task.note && (
        <section className="detail-glass mt-4 flex gap-3 rounded-[26px] p-4">
          <span className="tg tg-teal flex h-10 w-10 shrink-0 items-center justify-center rounded-full" aria-hidden>
            <Ico size={19}>
              <path d="M9 18h6M10 21h4" />
              <path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 2h5c.1-.8.5-1.5 1.1-2A6 6 0 0 0 12 3Z" />
            </Ico>
          </span>
          <p className="min-w-0 flex-1 self-center text-[16px] font-medium leading-snug">{task.note}</p>
        </section>
      )}

      {/* Checkliste: dieselbe Karte wie in der Liste, aufgeklappt. */}
      <div className="mt-5">
        <TaskCard task={task} onChanged={onChanged} defaultOpen viewer={viewer} />
      </div>

      {(isMine || isLead) && progress.total > 0 && (
        task.finishedAt ? (
          <div className="td-done" role="status" data-new={just || undefined}>
            <i aria-hidden><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5.5 12.6 4.3 4.3 8.7-9.4" /></svg></i>
            <span><b>{t(just ? "fin.great" : "fin.title")}</b>{just && !told ? t("fin.saved") : t("fin.sub", { name: first(task.finishedBy || ""), time: fmtTime(task.finishedAt, t, locale) })}</span>
          </div>
        ) : (
          <button type="button" className="td-finish press" disabled={busy} onClick={() => void finish()}>
            {busy ? t("task.sending") : progress.complete ? t("fin.give") : t("fin.all", { n: progress.total - progress.done })}
          </button>
        )
      )}

      {/* Offene Probleme: lösbar vom Admin oder von der meldenden Person. */}
      {openIssues.length > 0 && (
        <ul className="detail-glass mt-4 flex flex-col gap-1 rounded-[26px] p-2">
          {openIssues.map((i) => {
            const area = i.areaId ? task.areas.find((a) => a.id === i.areaId) : undefined;
            const canResolve = isLead || isMine || i.byEmail === me;
            return (
              <li key={i.id} className="flex items-center gap-3 rounded-[20px] px-2.5 py-2.5">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                  style={area ? { backgroundColor: taskIconTint(area.icon), color: taskIconColor(area.icon) } : { backgroundColor: PIN_TINT, color: PIN_COLOR }}
                  aria-hidden
                >
                  {area ? <TaskIcon icon={area.icon} size={19} /> : <Ico size={19}>{WARN}</Ico>}
                </span>
                <p className="min-w-0 flex-1">
                  <span className="block text-[16px] font-semibold leading-snug">{i.text}</span>
                  <span className="block text-[14.5px] font-medium text-soft">
                    {first(i.by)}, {fmtTime(i.at, t, locale)}
                  </span>
                </p>
                {canResolve && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      // Mit Bereich: belegen im Bereichs-Sheet (Foto + Notiz).
                      area ? setSheet({ areaId: area.id, issueId: i.id }) : void send({ action: "resolveIssue", issueId: i.id })
                    }
                    className="press shrink-0 rounded-full px-3.5 py-2 text-[14.5px] font-semibold transition disabled:opacity-50"
                    style={{ backgroundColor: LIVE_TINT, color: "var(--color-live)" }}
                  >
                    {t("task.done")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Problem melden: inline, kein zweites Fenster. */}
      {(isMine || isLead) && (
        <div className="mt-4">
          {reporting ? (
            <div className="detail-glass rounded-[26px] p-4">
              <textarea
                autoFocus
                value={issueText}
                onChange={(e) => setIssueText(e.target.value)}
                maxLength={300}
                rows={3}
                placeholder={t("task.issuePlaceholder")}
                className="shift-input w-full resize-none rounded-[18px] px-4 py-3 text-[16px] font-medium leading-snug outline-none"
              />
              {task.areas.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {task.areas.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setIssueArea(issueArea === a.id ? "" : a.id)}
                      className={`shift-chip inline-flex h-9 items-center gap-1.5 rounded-full pl-2 pr-3.5 text-[14.5px] font-semibold ${issueArea === a.id ? "is-on" : ""}`}
                    >
                      <span style={{ color: taskIconColor(a.icon) }} className="flex">
                        <TaskIcon icon={a.icon} size={17} />
                      </span>
                      {a.label}
                    </button>
                  ))}
                </div>
              )}
              <div className="mt-4 flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy || !issueText.trim()}
                  onClick={() => void report()}
                  className="press h-11 rounded-full bg-primary px-5 text-[15px] font-semibold text-white transition disabled:opacity-40"
                >
                  {busy ? t("task.sending") : isMine ? t("task.reportToAdmin") : t("task.reportToWorker")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReporting(false);
                    setIssueText("");
                  }}
                  className="h-11 rounded-full px-4 text-[15px] font-semibold text-soft"
                >
                  {t("common.cancel")}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setReporting(true);
                setMsg("");
              }}
              className="press detail-glass flex w-full items-center gap-3 rounded-[26px] px-4 py-3.5 text-left"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: PIN_TINT, color: PIN_COLOR }} aria-hidden>
                <Ico size={19}>
                  <path d="M5 21V4.5M5 4.5h11l-2 4 2 4H5" />
                </Ico>
              </span>
              <span className="min-w-0 flex-1 text-[16px] font-semibold">{t("task.reportIssue")}</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-fill text-soft" aria-hidden>
                <Ico size={16}>
                  <path d="M9 6l6 6-6 6" />
                </Ico>
              </span>
            </button>
          )}
          {msg && <p className="mt-2.5 px-2 text-[15px] font-medium text-soft">{msg}</p>}
        </div>
      )}

      {/* Verlauf: wer hat wann was getan. */}
      {steps.length > 1 && (
        <section className="detail-glass mt-4 rounded-[26px] px-5 py-4" aria-label={t("task.history")}>
          <h3 className="text-[17px] font-bold tracking-tight">{t("task.history")}</h3>
          <ol className="shift-tl mt-3 flex flex-col gap-3">
            {steps.map((s, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <span
                  className="mt-[7px] block h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{
                    backgroundColor:
                      s.tone === "live" ? "var(--color-live)" : s.tone === "pin" ? PIN_COLOR : s.tone === "ink" ? "var(--color-ink)" : "var(--color-faint)",
                  }}
                />
                <p className="min-w-0 flex-1">
                  <span className="block text-[15.5px] font-semibold leading-snug">{s.text}</span>
                  <span className="block text-[14px] font-medium tabular-nums text-soft">{fmtTime(s.at, t, locale)}</span>
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {sheetArea && (
        <AreaSheet
          open={Boolean(sheet)}
          onClose={() => setSheet(null)}
          task={task}
          area={sheetArea}
          viewer={viewer}
          startIssueId={sheet?.issueId}
          onChanged={onChanged}
        />
      )}
    </div>
  );
}
