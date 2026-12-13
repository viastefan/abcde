"use client";

import ObjectIcon from "./ObjectIcon";
import InfoChip, { ChipIcon } from "./InfoChip";
import { matchSite } from "@/lib/geo";
import { netMs, type JobSite, type ScheduleEntry, type Shift } from "@/lib/types";

/**
 * „Deine Objekte" (Stefan, 14.12.2026): Auch im Team-Modus sieht man,
 * an welchen Objekten man arbeitet — fast wie der Admin, nur für sich.
 * Ein waagerechter Slider: je Objekt Zeichen, Name, Adresse, der
 * nächste eigene Einsatz und die eigenen Stunden dort im Monat. Ein
 * Tipp öffnet die Projekt-Details. Welche Objekte „deine" sind,
 * kommt aus dem eigenen Plan, den eigenen Schichten (60 Tage) und den
 * Aufgaben; ohne jede Spur stehen alle Objekte der Firma.
 */
export type MyObjectInfo = {
  site: JobSite;
  next?: ScheduleEntry;
  monthMs: number;
  lastAt?: string;
  crewNow: number;
};

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function myObjects({
  sites,
  plan,
  shifts,
  taskSites,
  userEmail,
  crewSites,
}: {
  sites: JobSite[];
  plan: ScheduleEntry[];
  shifts: Shift[];
  taskSites: string[];
  userEmail?: string;
  crewSites: string[];
}): MyObjectInfo[] {
  if (!sites.length) return [];
  const me = (userEmail || "").toLowerCase();
  const today = ymd(new Date());
  const now = new Date();
  const since = Date.now() - 60 * 24 * 3600 * 1000;
  const map = new Map<string, MyObjectInfo & { score: number }>();
  const get = (site: JobSite) => {
    let v = map.get(site.id);
    if (!v) {
      v = { site, monthMs: 0, crewNow: 0, score: 0 };
      map.set(site.id, v);
    }
    return v;
  };
  for (const e of plan) {
    if (me && e.userEmail?.toLowerCase() !== me) continue;
    const site = matchSite(sites, e.label || e.title);
    if (!site) continue;
    const v = get(site);
    v.score += 2;
    if (e.date >= today && (!v.next || `${e.date} ${e.startTime}` < `${v.next.date} ${v.next.startTime}`)) v.next = e;
  }
  for (const s of shifts) {
    const t = new Date(s.startAt);
    if (t.getTime() < since) continue;
    const site = matchSite(sites, s.label);
    if (!site) continue;
    const v = get(site);
    v.score += 1;
    if (t.getMonth() === now.getMonth() && t.getFullYear() === now.getFullYear()) v.monthMs += netMs(s);
    if (!v.lastAt || s.startAt > v.lastAt) v.lastAt = s.startAt;
  }
  for (const n of taskSites) {
    const site = matchSite(sites, n);
    if (site) get(site).score += 1;
  }
  let list = [...map.values()];
  if (!list.length) list = sites.slice(0, 8).map((site) => ({ site, monthMs: 0, crewNow: 0, score: 0 }));
  for (const v of list) v.crewNow = crewSites.filter((c) => matchSite([v.site], c)).length;
  return list
    .sort((a, b) => {
      const an = a.next ? `${a.next.date} ${a.next.startTime}` : "9";
      const bn = b.next ? `${b.next.date} ${b.next.startTime}` : "9";
      return an.localeCompare(bn) || b.score - a.score || a.site.name.localeCompare(b.site.name);
    })
    .slice(0, 10);
}

export function nextLabel(e: ScheduleEntry): string {
  const today = ymd(new Date());
  const tomorrow = ymd(new Date(Date.now() + 24 * 3600 * 1000));
  const day =
    e.date === today
      ? "Heute"
      : e.date === tomorrow
        ? "Morgen"
        : new Date(`${e.date}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
  return `${day}, ${e.startTime} Uhr`;
}

export function hm(ms: number): string {
  const m = Math.round(ms / 60000);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")} h`;
}

export default function MyObjects({ items, onOpen }: { items: MyObjectInfo[]; onOpen: (site: JobSite) => void }) {
  if (!items.length) return null;
  const month = new Date().toLocaleDateString("de-DE", { month: "long" });
  return (
    <section className="mt-10" aria-label="Deine Objekte">
      <h3 className="text-section font-bold tracking-tight">
        Deine Objekte <span className="text-soft">{items.length}</span>
      </h3>
      <div className="-mx-6 mt-3 flex snap-x snap-mandatory scroll-px-6 gap-3 overflow-x-auto px-6 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:mx-0 lg:scroll-px-0 lg:px-0">
        {items.map((it) => (
          <button
            key={it.site.id}
            type="button"
            onClick={() => onOpen(it.site)}
            className="press flex w-[78%] min-w-[78%] snap-start flex-col rounded-card bg-white p-5 text-left card-soft transition active:scale-[0.99] sm:w-[340px] sm:min-w-[340px]"
          >
            <span className="flex items-center gap-3">
              <ObjectIcon name={it.site.name} size={32} bare />
              <span className="min-w-0 flex-1 truncate text-[19px] font-bold tracking-tight">{it.site.name}</span>
            </span>
            <span className="mt-1.5 block truncate text-[14px] font-medium text-soft">
              {it.site.address || [it.site.street, it.site.zip, it.site.city].filter(Boolean).join(", ") || "Adresse folgt"}
            </span>
            <span className="mt-4 flex flex-wrap gap-1.5">
              <InfoChip tone="primary" icon={ChipIcon.clock}>
                {it.next ? nextLabel(it.next) : "Kein Einsatz geplant"}
              </InfoChip>
              {it.monthMs > 0 && <InfoChip tone="neutral">{`${hm(it.monthMs)} im ${month}`}</InfoChip>}
              {it.crewNow > 0 && <InfoChip tone="neutral">{`${it.crewNow} vor Ort`}</InfoChip>}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
