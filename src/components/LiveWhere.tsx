"use client";

import { useEffect, useState } from "react";
import { everyActive } from "@/lib/active";
import { useT } from "@/lib/i18n/client";
import Avatar from "./Avatar";

/**
 * Standort im Einsatz (Stefan, 22.12.2026): Die Leitung sieht je laufender Schicht, ob die Person am Objekt ist.
 * Wer daheim startet oder das Objekt verlässt, fällt hier auf, und nach fünf Minuten kommt ein Hinweis.
 * Live gibt es nur mit der Vereinbarung von beiden Seiten: Leitung gibt frei, die Person stimmt in ihrer App zu.
 * Fehlt etwas, steht hier, was. Daten: /api/admin/live. Steht nur da, wenn gerade jemand arbeitet.
 */
type Row = {
  name: string;
  email: string;
  avatarUrl?: string;
  status: "running" | "paused";
  startAt: string;
  label?: string;
  startGeo?: unknown;
  site?: { name: string; distanceM: number; radiusM: number; within: boolean };
  livePos?: { at: string; distanceM?: number; within?: boolean; awaySince?: string };
  liveWhy?: "consent" | "asked" | "optin" | "hidden" | "stale";
};

export default function LiveWhere() {
  const { t, locale } = useT();
  const [rows, setRows] = useState<Row[]>([]);
  const [done, setDone] = useState<string[]>([]);
  useEffect(() => {
    let off = false;
    const load = () => void fetch("/api/admin/live", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (!off && j) setRows(j.live || []); }).catch(() => undefined);
    load();
    const id = everyActive(load, 30_000, true);
    window.addEventListener("schifta:live-tick", load);
    return () => { off = true; window.clearInterval(id); window.removeEventListener("schifta:live-tick", load); };
  }, []);
  if (!rows.length) return null;
  const time = (iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const far = (m: number) => (m >= 1000 ? `${(m / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} km` : `${Math.round(m)} m`);
  const allow = (email: string) => {
    setDone((a) => [...a, email]);
    void fetch("/api/location-consent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "decide", approve: true, email }) })
      .then((r) => { if (!r.ok) setDone((a) => a.filter((x) => x !== email)); })
      .catch(() => setDone((a) => a.filter((x) => x !== email)));
  };
  return (
    <section className="lw">
      <h3 className="tp-title">{t("lw.title")}</h3>
      <ul className="lw-list">
        {rows.map((e) => {
          const p = e.livePos;
          const away = p && p.within === false && e.status === "running";
          const why = !p ? (done.includes(e.email) && e.liveWhy === "asked" ? "optin" : e.liveWhy) : undefined;
          return (
            <li key={e.email} className="lw-row">
              <div className="lw-head">
                <Avatar name={e.name} email={e.email} avatarUrl={e.avatarUrl} size={40} />
                <div className="lw-who">
                  <b>{e.name}</b>
                  <span>{[e.site?.name || e.label, e.status === "paused" ? t("lw.paused") : t("lw.since", { time: time(e.startAt) })].filter(Boolean).join(" · ")}</span>
                </div>
                {p && !away && <span className="lw-ok">{p.within ? t("lw.here") : t("lw.on")}</span>}
              </div>
              {away && <p className="lv-away"><b>{t("lw.away")}</b><span>{t("lw.far", { far: far(p.distanceM || 0) })}{p.awaySince ? `, ${t("lw.sinceShort", { time: time(p.awaySince) })}` : ""}</span></p>}
              {!p && e.site && !e.site.within && <p className="lv-away"><b>{t("lw.startAway")}</b><span>{t("lw.far", { far: far(e.site.distanceM) })}</span></p>}
              {why && (
                <p className="lw-why">
                  <span>{t(`lw.why.${why}`)}</span>
                  {why === "asked" && <button type="button" className="lv-ask" onClick={() => allow(e.email)}>{t("lw.allow")}</button>}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
