"use client";

import { useCallback, useEffect, useState } from "react";
import { ObjectCard } from "./objects/ObjectsView";
import ObjectIcon from "./ObjectIcon";
import { useSiteLook } from "@/lib/site-look";
import PlaceCover from "./PlaceCover";
import { useT } from "@/lib/i18n/client";
import { SITES_CHANGED_EVENT } from "./ProjectCreateSheet";
import { nextLabel, type MyObjectInfo } from "./MyObjects";
import type { ObjectRow } from "./objects/shared";

function Pic({ site }: { site: MyObjectInfo["site"] }) {
  const look = useSiteLook(site.name);
  const address = site.address || [site.street, [site.zip, site.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return (
    <span className="hob-pic">
      {look.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={look.imageUrl} alt="" loading="lazy" />
      ) : (
        <PlaceCover place={{ name: site.name, address, lat: site.lat, lng: site.lng }} pin={0} empty={72} />
      )}
      <i><ObjectIcon name={site.name} size={28} /></i>
    </span>
  );
}

/**
 * Objekte im Dashboard (Stefan, 14.12.2026, 14:12 Uhr): statt Projektwechsler
 * oben stehen die Objekte direkt auf der Startseite — große Container mit
 * Bild, wer vor Ort ist und den Zahlen. Admin: die echten Objekt-Container
 * mit Akte. Mitarbeiter: derselbe Container aus den eigenen Einsätzen.
 */
export default function HomeObjects({
  isLead,
  mine,
  onOpenSite,
  onAll,
}: {
  isLead: boolean;
  mine: MyObjectInfo[];
  onOpenSite: (id: string) => void;
  onAll: () => void;
}) {
  const { t } = useT();
  const [rows, setRows] = useState<ObjectRow[] | null>(null);
  const [all, setAll] = useState(false);

  const load = useCallback(async () => {
    if (!isLead) return;
    const res = await fetch("/api/objects", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return setRows([]);
    const d = await res.json();
    setRows(d.objects || []);
  }, [isLead]);

  useEffect(() => {
    void load();
    const on = () => void load();
    window.addEventListener(SITES_CHANGED_EVENT, on);
    window.addEventListener("schifta:objects-changed", on);
    return () => {
      window.removeEventListener(SITES_CHANGED_EVENT, on);
      window.removeEventListener("schifta:objects-changed", on);
    };
  }, [load]);

  const count = isLead ? rows?.length ?? 0 : mine.length;
  if (!isLead && !mine.length) return null;
  if (isLead && !rows?.length) return null;
  const LIMIT = 3;

  return (
    <section className="hob" aria-label={t("section.objects")}>
      <div className="hob-head">
        <h2 className="hob-h">
          {t("section.objects")}{count ? <span> {count}</span> : null}
        </h2>
      </div>

      {isLead ? (
        rows && rows.length > 0 ? (
          <ul className="oc2-grid">
            {(all ? rows : rows.slice(0, LIMIT)).map((o) => (
              <li key={o.id} className="min-w-0">
                <ObjectCard row={o} onOpen={() => onOpenSite(o.id)} />
              </li>
            ))}
          </ul>
        ) : null
      ) : (
        <ul className="hob-list">
          {(all ? mine : mine.slice(0, LIMIT)).map((it) => (
            <li key={it.site.id}>
              <button type="button" className="hob-row press" onClick={() => onOpenSite(it.site.id)}>
                <Pic site={it.site} />
                <span className="hob-row-t">
                  <b>{it.site.name}</b>
                  <span>
                    {it.crewNow > 0 ? `${it.crewNow} live, ` : ""}
                    {it.next ? nextLabel(it.next) : it.site.address || [it.site.street, it.site.zip, it.site.city].filter(Boolean).join(", ") || t("home.objects.none")}
                  </span>
                </span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m9 6 6 6-6 6" /></svg>
              </button>
            </li>
          ))}
        </ul>
      )}

      {((isLead ? rows?.length ?? 0 : mine.length) > LIMIT) && (
        <button type="button" className="hob-more" onClick={() => (isLead ? onAll() : setAll((v) => !v))}>
          {isLead ? t("home.objects.more") : all ? t("tasks.less") : t("tasks.more")}
        </button>
      )}
    </section>
  );
}
