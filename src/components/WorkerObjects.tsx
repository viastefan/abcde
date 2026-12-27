"use client";

/**
 * Deine Objekte (Mitarbeit, Stefan 15.12.2026): eigener Menüpunkt statt auf
 * „Heute". Nur Orte, an denen man wirklich arbeitet, mit Bild, nächstem Einsatz
 * und den eigenen Stunden. Ein Tipp öffnet alles dazu: Weg, kommende Einsätze,
 * PDF mit den eigenen Zeiten dort.
 */
import { WordLoader } from "@/components/Logo";
import { mapsDest } from "@/lib/geo";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { useSiteLook } from "@/lib/site-look";
import type { JobSite, ScheduleEntry, Shift } from "@/lib/types";
import GoogleMap from "./GoogleMap";
import { hm, myObjects, nextLabel, type MyObjectInfo } from "./MyObjects";
import ObjectIcon from "./ObjectIcon";
import PlaceCover from "./PlaceCover";
import OnSite from "./OnSite";
import { StartHere } from "./objects/ObjectFile";
import RoomsPanel from "./RoomsPanel";
import Sheet from "./Sheet";

const addressOf = (s: JobSite) => s.address || [s.street, [s.zip, s.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");

function Cover({ name, live, site }: { name: string; live: number; site?: JobSite }) {
  const { t } = useT();
  const look = useSiteLook(name);
  return (
    <span className="wo-cover" style={{ ["--obj" as string]: look.color }}>
      {look.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={look.imageUrl} alt="" />
      ) : (
        <PlaceCover place={{ name, address: site && addressOf(site), lat: site?.lat, lng: site?.lng }} empty={72} />
      )}
      {live > 0 && <span className="wo-live"><i />{t("obj.crewNow", { n: live })}</span>}
    </span>
  );
}

export default function WorkerObjects({ userEmail }: { userEmail?: string }) {
  const { t, locale } = useT();
  const [sites, setSites] = useState<JobSite[] | null>(null);
  const [plan, setPlan] = useState<ScheduleEntry[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [taskSites, setTaskSites] = useState<string[]>([]);
  const [crew, setCrew] = useState<string[]>([]);
  const [open, setOpen] = useState<MyObjectInfo | null>(null);

  const load = useCallback(async () => {
    const get = async (u: string) => (await fetch(u, { cache: "no-store" }).catch(() => null))?.json().catch(() => null);
    const [c, p, s, k, live] = await Promise.all([get("/api/company"), get("/api/schedule"), get("/api/shifts"), get("/api/tasks"), get("/api/projects/today")]);
    setPlan(p?.entries || []);
    setShifts(s?.shifts || []);
    setTaskSites(((k?.tasks || []) as { siteName?: string }[]).map((x) => x.siteName || "").filter(Boolean));
    setCrew(((live?.team || []) as { live?: boolean; site?: string }[]).filter((x) => x.live).map((x) => x.site || "").filter(Boolean));
    setSites(c?.company?.sites || []);
  }, []);
  useEffect(() => {
    void load();
    window.addEventListener("schifta:schedule-changed", load);
    return () => window.removeEventListener("schifta:schedule-changed", load);
  }, [load]);

  const list = useMemo(() => myObjects({ sites: sites || [], plan, shifts, taskSites, userEmail, crewSites: crew }), [sites, plan, shifts, taskSites, userEmail, crew]);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
  const coming = open ? plan.filter((e) => e.date >= today && (e.label || e.title) === open.site.name).sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`)).slice(0, 8) : [];

  return (
    <section>
      <h2 className="page-title">{t("obj.mine")}</h2>
      {!sites && <WordLoader />}
      {sites && list.length === 0 && <p className="mt-6 text-[17px] font-semibold text-soft">{t("obj.none")}</p>}
      <ul className="wo-grid">
        {list.map((it) => (
          <li key={it.site.id}>
            <button type="button" className="wo-card" onClick={() => setOpen(it)}>
              <Cover name={it.site.name} live={it.crewNow} site={it.site} />
              <span className="wo-body">
                <span className="wo-name"><ObjectIcon name={it.site.name} size={28} plain />{it.site.name}</span>
                <span>{addressOf(it.site)}</span>
                <span className="wo-facts">
                  <span><b>{it.next ? nextLabel(it.next).replace(/ Uhr$/, "") : t("obj.noNext")}</b>{t("obj.next")}</span>
                  <span><b>{hm(it.monthMs)}</b>{t("obj.hoursMonth")}</span>
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <Sheet open={open !== null} onClose={() => setOpen(null)} label={open?.site.name || t("obj.mine")} title={open?.site.name}>
        {open && (
          <div className="sd">
            <Cover name={open.site.name} live={open.crewNow} site={open.site} />
            <div className="sd-facts"><p><b>{open.site.name}</b>{addressOf(open.site)}</p></div>
            <StartHere name={open.site.name} />
            <RoomsPanel site={open.site.name} />
            <OnSite site={open.site.name} />
            {coming.length > 0 && (
              <section className="sd-sec-b">
                <h3>{t("obj.coming")}</h3>
                <div className="wo-list">
                  {coming.map((e) => (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => {
                        setOpen(null);
                        window.setTimeout(() => window.dispatchEvent(new CustomEvent("schifta:shift-detail", { detail: { id: e.id } })), 260);
                      }}
                    >
                      {new Date(`${e.date}T12:00:00`).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "long" })}
                      <span>{e.startTime}{e.endTime ? `–${e.endTime}` : ""}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}
            {open.site.lat && open.site.lng ? (
              <section className="sd-sec-b">
                <h3>{t("sd.where")}</h3>
                <div className="sd-map"><GoogleMap markers={[{ id: open.site.id, lat: open.site.lat, lng: open.site.lng, label: open.site.name, sub: addressOf(open.site) }]} height={180} plain /></div>
                <div className="sd-addr">
                  <p className="min-w-0 flex-1">{addressOf(open.site)}</p>
                  <a href={`https://www.google.com/maps/dir/?api=1&destination=${mapsDest(open.site)}`} target="_blank" rel="noreferrer">{t("home.route")}</a>
                </div>
              </section>
            ) : null}
            <a className="sd-sec" href={`/api/export/pdf?kind=object&name=${encodeURIComponent(open.site.name)}`} download>{t("obj.pdf")}</a>
          </div>
        )}
      </Sheet>
    </section>
  );
}
