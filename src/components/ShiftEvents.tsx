"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { ShiftEvent } from "@/lib/timesheet";
import { useSiteLook } from "@/lib/site-look";
import { useT } from "@/lib/i18n/client";

/**
 * Verlauf einer Schicht als ein Band (App: `ShiftEventsList`): Arbeit in der Farbe des
 * Objekts, Pausen hell dazwischen, Fotos und Erledigtes als Punkte darauf. Darunter nur,
 * was das Band nicht schon zeigt.
 */
type Kind = ShiftEvent["kind"];
const TONE: Partial<Record<Kind, string>> = { weiter: "#48463f", fahrt: "#5590b5", foto: "#8a6fc0", unterschrift: "#5590b5", freigabe: "#48463f", zurueck: "#d4462b", kulanz: "#4f75a3", hinweis: "#d4462b" };
const svg = (d: ReactNode) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
const CHECK = svg(<path d="m5.5 12.6 4.3 4.3 8.7-9.4" />);
const ICON: Partial<Record<Kind, ReactNode>> = {
  foto: svg(<><path d="M4 8h3.2l1.6-2.4h6.4L16.8 8H20a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13.2" r="3.4" /></>),
  fahrt: svg(<><path d="M4 15.5v-3l2-5h12l2 5v3zM4 12.5h16" /><circle cx="7.5" cy="17" r="1.6" /><circle cx="16.5" cy="17" r="1.6" /></>),
  unterschrift: svg(<path d="M4 17c4-1 6-9 8.5-9s-2 8 .5 8 2.500-3 4-3 1.500 2 3 2" />),
  zurueck: svg(<path d="M9 6 4 11l5 5M4 11h10a5 5 0 0 1 0 10h-2" />),
  hinweis: svg(<><path d="M12 21s7-6.600 7-11.500a7 7 0 0 0-14 0C5 14.400 12 21 12 21z" /><circle cx="12" cy="9.500" r="2.300" /></>),
  start: svg(<path d="M8 5v14l11-7z" />),
  ende: svg(<path d="M5 5h14v10H10l-5 4z" />),
};
const tone = (k: Kind) => TONE[k] || "var(--color-live)";
const short = (m: number) => (m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")} h`);

export default function ShiftEvents({ id, email, label }: { id: string; email?: string; label?: string }) {
  const { t, locale } = useT();
  const look = useSiteLook(label || undefined);
  const [ev, setEv] = useState<ShiftEvent[] | null>(null);
  useEffect(() => {
    let on = true;
    void fetch(`/api/timesheet?shift=${encodeURIComponent(id)}${email ? `&email=${encodeURIComponent(email)}` : ""}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => on && setEv(j?.events || []))
      .catch(() => on && setEv([]));
    return () => { on = false; };
  }, [id, email]);
  if (!ev) return <div className="zb-wait" aria-label={t("common.loading")} />;

  const hm = (ms: number | string) => new Date(ms).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const start = Date.parse(ev.find((e) => e.kind === "start")?.at || "");
  const last = ev.filter((e) => e.kind === "ende").pop();
  const until = last ? Date.parse(last.at) : Date.now();
  const parts: { from: number; to: number; pause: boolean }[] = [];
  if (start) {
    let at = start;
    let resting = false;
    for (const e of ev) {
      if (e.kind !== "pause" && e.kind !== "weiter") continue;
      const x = Date.parse(e.at);
      if (x > at) parts.push({ from: at, to: x, pause: resting });
      at = Math.max(at, x);
      resting = e.kind === "pause";
    }
    if (until > at) parts.push({ from: at, to: until, pause: resting });
  }
  const min = (p: { from: number; to: number }) => Math.max(1, Math.floor((p.to - p.from) / 60000));
  const rested = parts.filter((p) => p.pause).reduce((a, p) => a + min(p), 0);
  const marks = ev.filter((e) => e.kind === "foto" || e.kind === "aufgabe" || e.kind === "raum" || e.kind === "fahrt");
  const rest = ev.filter((e) => !["start", "pause", "weiter", "ende"].includes(e.kind) || (e.text && e.kind !== "pause"));

  return (
    <div className="zb" style={{ ["--obj" as string]: label ? look.color : "#48463f" }}>
      {parts.length > 0 && (
        <div className="zb-top" role="img" aria-label={`${hm(start)} ${t("absence.until")} ${last ? hm(until) : t("dw.now")}`}>
          <div className={`zb-band ${marks.length ? "has-marks" : ""}`}>
            {parts.map((p, i) => (
              <span key={i} className={p.pause ? "is-pause" : ""} style={{ flexGrow: p.to - p.from, ["--i" as string]: i }} title={`${hm(p.from)} ${t("absence.until")} ${hm(p.to)}`}><b>{short(min(p))}</b></span>
            ))}
            {marks.map((m, i) => (
              <i key={i} style={{ left: `clamp(13px, ${((Date.parse(m.at) - start) / Math.max(1, until - start)) * 100}%, calc(100% - 13px))`, color: tone(m.kind) }} title={`${hm(m.at)} ${m.title}`}>{ICON[m.kind] || CHECK}</i>
            ))}
          </div>
          <p><b>{hm(start)}</b>{rested > 0 && <span>{t("zb.break", { time: short(rested) })}</span>}<b>{last ? hm(until) : t("dw.now")}</b></p>
        </div>
      )}
      {rest.length > 0 && (
        <ul>
          {rest.map((e, i) => (
            <li key={i}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {e.photo ? <img src={e.photo} alt="" loading="lazy" /> : <i style={{ color: tone(e.kind) }}>{ICON[e.kind] || CHECK}</i>}
              <p><b>{e.title}</b>{e.text}</p>
              <time>{hm(e.at)}</time>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
