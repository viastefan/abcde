"use client";

import Sheet from "./Sheet";
import ObjectIcon from "./ObjectIcon";
import ShiftGlyph, { shiftPart, shiftTitle } from "./ShiftGlyph";
import { breakMsTotal, driveMsTotal, formatDuration, netMs, type Shift } from "@/lib/types";

/**
 * Schicht-Details (Stefan, 14.12.2026): Antippen einer Schicht in
 * „Heute" öffnet dieses Sheet mit Griff — alles, was über die Schicht
 * bekannt ist (Zeiten, Pausen, Fahrten, Standorte, Freigabe, Notiz),
 * und genau EINE Haupttaste: dieselbe Schicht noch einmal starten
 * (läuft sie gerade: beenden).
 */
const t = (iso: string) => new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });

export default function ShiftSheet({
  shift,
  onClose,
  locText,
  activeId,
  busy,
  onStart,
  onStop,
}: {
  shift: Shift | null;
  onClose: () => void;
  locText: (s: Shift, geo: Shift["startGeo"]) => string;
  activeId?: string;
  busy?: boolean;
  onStart: (label?: string) => void;
  onStop: () => void;
}) {
  const s = shift;
  const title = s ? shiftTitle(s) : "Schicht";
  const now = Date.now();
  const running = !!s && s.status !== "done";
  const isActive = !!s && s.id === activeId;
  const otherRunning = !!activeId && !isActive;

  const events: { key: string; title: string; meta?: string }[] = [];
  if (s) {
    events.push({ key: "start", title: `Start um ${t(s.startAt)} Uhr`, meta: locText(s, s.startGeo) });
    for (const b of s.breaks || []) {
      events.push({
        key: `b${b.id}`,
        title: `Pause ${t(b.startAt)} bis ${b.endAt ? `${t(b.endAt)} Uhr` : "jetzt"}`,
        meta: b.endAt ? formatDuration(new Date(b.endAt).getTime() - new Date(b.startAt).getTime()) : "läuft",
      });
    }
    for (const d of s.drives || []) {
      events.push({
        key: `d${d.id}`,
        title: `Fahrt ${t(d.startAt)} bis ${d.endAt ? `${t(d.endAt)} Uhr` : "jetzt"}`,
      });
    }
    if (s.endAt) events.push({ key: "stop", title: `Ende um ${t(s.endAt)} Uhr`, meta: locText(s, s.endGeo) });
  }
  const pauseMs = s ? breakMsTotal(s, now) : 0;
  const driveMs = s ? driveMsTotal(s, now) : 0;
  const t0 = s ? new Date(s.startAt).getTime() : 0;
  const t1 = s?.endAt ? new Date(s.endAt).getTime() : now;
  const span = Math.max(1, t1 - t0);
  const pct = (x: number) => (Math.min(Math.max(x - t0, 0), span) / span) * 100;

  return (
    <Sheet open={!!s} onClose={onClose} label={title}>
      {s && (
        <div className="pb-2">
          <div className="flex items-center gap-3.5">
            {s.label ? <ObjectIcon name={s.label} size={40} bare /> : <ShiftGlyph part={shiftPart(s.startAt)} size={44} />}
            <div className="min-w-0">
              <h3 className="truncate text-[22px] font-bold tracking-[-0.02em]">{title}</h3>
              <p className="text-[15px] font-medium text-soft">
                {new Date(s.startAt).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}
              </p>
            </div>
          </div>

          <p className="mt-6 text-[44px] font-bold leading-none tracking-[-0.03em] tabular-nums">{formatDuration(netMs(s, now))}</p>
          <p className="mt-1.5 text-[15px] font-medium text-soft">{running ? "gearbeitet, läuft noch" : "gearbeitet, ohne Pausen"}</p>

          <div className="mt-5">
            <div className={`tl-bar ${running ? "is-running" : ""}`}>
              {(s.breaks || []).map((br) => {
                const bs = new Date(br.startAt).getTime();
                const be = br.endAt ? new Date(br.endAt).getTime() : t1;
                return <span key={br.id} className="tl-pause" style={{ left: `${pct(bs)}%`, width: `${pct(be) - pct(bs)}%` }} />;
              })}
            </div>
            <div className="mt-2 flex justify-between text-[14px] font-semibold tabular-nums text-soft">
              <span>{t(s.startAt)}</span>
              <span>{s.endAt ? t(s.endAt) : "jetzt"}</span>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2">
            {[
              ["Pausen", pauseMs ? formatDuration(pauseMs) : "keine"],
              ["Fahrzeit", driveMs ? formatDuration(driveMs) : "keine"],
              [
                "Freigabe",
                s.approval?.status === "freigegeben" ? "erteilt" : s.approval?.status === "zurueck" ? "zurück" : running ? "noch nicht" : "offen",
              ],
            ].map(([k, v]) => (
              <div key={k} className="rounded-[20px] bg-fill px-3.5 py-3">
                <p className="text-[14px] font-medium text-soft">{k}</p>
                <p className="mt-0.5 text-[16px] font-bold tabular-nums">{v}</p>
              </div>
            ))}
          </div>

          <ol className="mt-6 flex flex-col gap-4">
            {events.map((e) => (
              <li key={e.key} className="flex gap-3">
                <span className="mt-[7px] h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden />
                <span className="min-w-0">
                  <span className="block text-[16px] font-semibold tabular-nums">{e.title}</span>
                  {e.meta && <span className="block text-[14px] font-medium text-soft">{e.meta}</span>}
                </span>
              </li>
            ))}
          </ol>

          {s.approval?.comment && (
            <p className="mt-5 rounded-[20px] bg-fill px-4 py-3 text-[15px] font-medium">
              {s.approval.byName || "Admin"}: {s.approval.comment}
            </p>
          )}
          {s.note && <p className="mt-5 rounded-[20px] bg-fill px-4 py-3 text-[15px] font-medium">{s.note}</p>}

          {isActive ? (
            <button type="button" disabled={busy} onClick={onStop} className="mt-7 h-11 w-full rounded-full bg-ink text-[16px] font-semibold text-paper transition hover:opacity-90 active:scale-[0.99] disabled:opacity-50">
              Schicht beenden
            </button>
          ) : otherRunning ? (
            <p className="mt-7 text-center text-[15px] font-medium text-soft">Es läuft gerade eine andere Schicht. Beende sie oben, dann kannst du diese neu starten.</p>
          ) : (
            <>
            <button type="button" onClick={() => { onClose(); window.dispatchEvent(new Event("schifta:open-nachtrag")); }} className="mt-7 h-11 w-full rounded-full bg-fill text-[16px] font-semibold transition active:scale-[0.99]">
              Änderung anfragen
            </button>
            <button type="button" disabled={busy} onClick={() => onStart(s.label)} className="mt-2.5 h-11 w-full rounded-full bg-ink text-[16px] font-semibold text-paper transition hover:opacity-90 active:scale-[0.99] disabled:opacity-50">
              {s.label ? `${s.label} jetzt starten` : "Neue Schicht starten"}
            </button>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}
