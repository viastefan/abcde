"use client";

import { useCallback, useEffect, useState } from "react";
import { ObjectCard } from "./objects/ObjectsView";
import ObjectIcon from "./ObjectIcon";
import { CREATE_PROJECT_EVENT, SITES_CHANGED_EVENT } from "./ProjectCreateSheet";
import { nextLabel, hm, type MyObjectInfo } from "./MyObjects";
import type { ObjectRow } from "./objects/shared";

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

  const month = new Date().toLocaleDateString("de-DE", { month: "long" });
  const count = isLead ? rows?.length ?? 0 : mine.length;
  if (!isLead && !mine.length) return null;
  if (isLead && rows === null) return null;
  const LIMIT = 3;

  return (
    <section className="hob" aria-label="Objekte">
      <div className="hob-head">
        <h2 className="hob-h">
          Objekte{count ? <span> {count}</span> : null}
        </h2>
        {isLead && (
          <button type="button" className="hob-new" onClick={() => window.dispatchEvent(new Event(CREATE_PROJECT_EVENT))} aria-label="Neues Objekt">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          </button>
        )}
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
        ) : (
          <button type="button" className="hob-empty" onClick={() => window.dispatchEvent(new Event(CREATE_PROJECT_EVENT))}>
            <ObjectIcon name="Objekt" size={56} />
            <b>Erstes Objekt anlegen</b>
          </button>
        )
      ) : (
        <ul className="oc2-grid">
          {(all ? mine : mine.slice(0, LIMIT)).map((it) => (
            <li key={it.site.id} className="min-w-0">
              <button type="button" className="obj-card obj-card2 press" onClick={() => onOpenSite(it.site.id)}>
                <span className="oc2-cover" aria-hidden>
                  <ObjectIcon name={it.site.name} size={64} />
                  {it.crewNow > 0 && (
                    <span className="oc2-live">
                      <i /> {it.crewNow} live
                    </span>
                  )}
                </span>
                <span className="oc2-body">
                  <span className="oc2-name">{it.site.name}</span>
                  <span className="oc2-sub">{it.site.address || [it.site.street, it.site.zip, it.site.city].filter(Boolean).join(", ") || "Adresse folgt"}</span>
                  <span className="oc2-facts">
                    <span>
                      <b>{it.next ? nextLabel(it.next) : "–"}</b>
                      <em>Nächster Einsatz</em>
                    </span>
                    <span>
                      <b>{it.monthMs > 0 ? hm(it.monthMs) : "–"}</b>
                      <em>Im {month}</em>
                    </span>
                    <span>
                      <b>{it.crewNow || "–"}</b>
                      <em>Vor Ort</em>
                    </span>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {((isLead ? rows?.length ?? 0 : mine.length) > LIMIT) && (
        <button type="button" className="hob-more" onClick={() => (isLead ? onAll() : setAll((v) => !v))}>
          {isLead ? "Alle Objekte" : all ? "Weniger anzeigen" : "Mehr anzeigen"}
        </button>
      )}
    </section>
  );
}
