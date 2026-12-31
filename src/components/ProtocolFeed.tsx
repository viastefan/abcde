"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AvatarFace } from "./Avatar";
import { WordLoader } from "./Logo";
import { useT } from "@/lib/i18n/client";

/**
 * Protokoll der Firma als Verlauf (Stefan, 15.12.2026). Gleiches Bild wie
 * ProtocolView.swift: Siegel, Suche, Bereiche, Personen, Tage mit Faden.
 * Daten: GET /api/admin/protocol/feed.
 */
type Item = { id: string; at: string; area: string; text: string; name: string; email: string; no?: number; seal?: string };
type Feed = { chain: { valid: boolean; count: number; since: string | null; brokenSeq?: number; brokenAt?: string }; counts: Record<string, number>; people: { email: string; name: string; n: number }[]; items: Item[]; next: string | null };

const P = (d: ReactNode) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
const AREAS: { id: string; color: string; icon: ReactNode }[] = [
  { id: "zeiten", color: "#4c9bf0", icon: P(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>) },
  { id: "plan", color: "#7a5ae0", icon: P(<><rect x="4" y="5.5" width="16" height="15" rx="3" /><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4" /></>) },
  { id: "geld", color: "#48463f", icon: P(<path d="M17 7a6.5 6.5 0 1 0 0 10M4 10.5h8M4 13.5h8" />) },
  { id: "team", color: "#d9577e", icon: P(<><circle cx="9" cy="9" r="3.4" /><path d="M3.5 19c.6-3.2 2.8-4.8 5.5-4.8s4.9 1.6 5.5 4.8M16 6a3.3 3.3 0 0 1 0 6.2M17.8 14.8c1.6.7 2.4 2.2 2.7 4.2" /></>) },
  { id: "objekte", color: "#4d4b43", icon: P(<path d="M5 20.5V5.5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v15M16 10h2a2 2 0 0 1 2 2v8.5M3 20.5h18M9 8h3M9 12h3M9 16h3" />) },
  { id: "system", color: "#7b7f87", icon: P(<><circle cx="12" cy="12" r="3" /><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.1 2.1M15.9 15.9 18 18M18 6l-2.1 2.1M8.1 15.9 6 18" /></>) },
];
const LOC: Record<string, string> = { de: "de-DE", en: "en-GB", pl: "pl-PL", ru: "ru-RU" };

export default function ProtocolFeed() {
  const { t, lang } = useT();
  const loc = LOC[lang] || "de-DE";
  const [feed, setFeed] = useState<Feed | null>(null);
  const [failed, setFailed] = useState(false);
  const [area, setArea] = useState("");
  const [person, setPerson] = useState("");
  const [word, setWord] = useState("");
  const run = useRef(0);
  const busy = useRef(false);
  const end = useRef<HTMLDivElement | null>(null);

  const get = useCallback(async (before = "") => {
    const r = await fetch(`/api/admin/protocol/feed?${new URLSearchParams({ area, person, q: word, before })}`, { cache: "no-store" }).catch(() => null);
    return r?.ok ? ((await r.json()) as Feed) : null;
  }, [area, person, word]);

  useEffect(() => {
    const me = ++run.current;
    const timer = window.setTimeout(async () => {
      const d = await get();
      if (me !== run.current) return;
      setFailed(!d);
      if (d) setFeed(d);
    }, word ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [get, word]);

  const next = feed?.next;
  useEffect(() => {
    if (!next || !end.current) return;
    const io = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting || busy.current) return;
      busy.current = true;
      const me = run.current;
      const d = await get(next);
      busy.current = false;
      if (me !== run.current) return;
      setFeed((f) => (f ? { ...f, next: d?.next ?? null, items: [...f.items, ...(d?.items || []).filter((i) => !f.items.some((x) => x.id === i.id))] } : f));
    }, { rootMargin: "400px" });
    io.observe(end.current);
    return () => io.disconnect();
  }, [next, get]);

  if (!feed) return failed ? <p className="py-10 text-center text-[16px] font-semibold text-soft">{t("pr.failed")}</p> : <WordLoader className="py-16" />;

  const key = (iso: string) => new Date(iso).toLocaleDateString("en-CA");
  const dayName = (k: string) => {
    const now = new Date(), y = new Date(now.getTime() - 86_400_000);
    if (k === now.toLocaleDateString("en-CA")) return t("pr.today");
    if (k === y.toLocaleDateString("en-CA")) return t("pr.yesterday");
    return new Date(`${k}T12:00:00`).toLocaleDateString(loc, { weekday: "long", day: "numeric", month: "long" });
  };
  const days: { k: string; items: Item[] }[] = [];
  for (const i of feed.items) {
    const k = key(i.at);
    if (days[days.length - 1]?.k === k) days[days.length - 1].items.push(i);
    else days.push({ k, items: [i] });
  }
  const ok = feed.chain.valid;

  return (
    <div className="prf">
      <div className={`prf-seal ${ok ? "" : "is-bad"}`}>
        <span className="prf-shield">{P(<><path d="M12 3l7.5 3v5.2c0 4.6-3.2 8.1-7.5 9.8-4.3-1.7-7.5-5.2-7.5-9.8V6z" /><path d={ok ? "m8.6 12 2.4 2.4 4.6-4.8" : "M12 8v4.5M12 15.8v.1"} /></>)}</span>
        <div>
          <h3>{t(ok ? "pr.ok" : "pr.bad")}</h3>
          <p>{t("pr.count", { n: feed.chain.count })}{feed.chain.since ? `, ${t("pr.since", { d: new Date(feed.chain.since).toLocaleDateString(loc, { day: "numeric", month: "long", year: "numeric" }) })}` : ""}</p>
        </div>
        <p className="prf-why">{t(ok ? "pr.why" : "pr.whyBad")}{!ok && feed.chain.brokenSeq ? ` ${t("pr.from", { n: feed.chain.brokenSeq, d: feed.chain.brokenAt ? new Date(feed.chain.brokenAt).toLocaleString(loc, { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "" })}.` : ""}</p>
      </div>

      <div className="prf-bar">
        <input type="search" value={word} onChange={(e) => setWord(e.target.value)} placeholder={t("pr.search")} aria-label={t("pr.search")} />
        <div className="prf-chips">
          <button type="button" aria-pressed={!area} onClick={() => setArea("")}>{t("pr.all")}</button>
          {AREAS.filter((a) => feed.counts[a.id]).map((a) => (
            <button key={a.id} type="button" aria-pressed={area === a.id} onClick={() => setArea(area === a.id ? "" : a.id)}><i style={{ color: a.color }}>{a.icon}</i>{t(`pr.a.${a.id}`)}</button>
          ))}
        </div>
        {feed.people.length > 1 && (
          <div className="prf-people">
            {feed.people.map((p) => (
              <button key={p.email} type="button" aria-pressed={person === p.email} className={person && person !== p.email ? "is-off" : ""} onClick={() => setPerson(person === p.email ? "" : p.email)}>
                <AvatarFace name={p.name} email={p.email} size={50} />
                <span>{p.name.split(" ")[0]}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {feed.items.length === 0 && <p className="py-10 text-center text-[16px] font-semibold text-soft">{t("pr.empty")}</p>}
      {days.map((d) => (
        <section key={d.k}>
          <h3 className="prf-day">{dayName(d.k)}</h3>
          <ol className="prf-list">
            {d.items.map((e) => {
              const a = AREAS.find((x) => x.id === e.area) || AREAS[5];
              return (
                <li key={e.id}>
                  <span className="prf-dot" style={{ background: a.color }}>{a.icon}</span>
                  <div>
                    <p className="prf-text">{e.text}</p>
                    <p className="prf-sub">{e.name}, {new Date(e.at).toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" })}</p>
                  </div>
                  {e.no && <span className="prf-no">Nr. {e.no}<b>{e.seal?.slice(0, 6)}</b></span>}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      <div ref={end} />
      {next && <WordLoader geduld />}
    </div>
  );
}
