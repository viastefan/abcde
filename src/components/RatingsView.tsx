"use client";

import { useCallback, useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { BAD_TAGS, GOOD_TAGS, type RatingTag } from "@/lib/rating-tags";
import type { RatingSummary } from "@/lib/ratings";
import { EmptyState } from "./UiStates";
import s from "./ratings.module.css";

/**
 * Bewertungen (Stefan, 28.12.2026, 14:26). Leitung: wie zufrieden sind die Leute an jedem Objekt, was sagen sie, und was mache ich daraus:
 * Lob weitergeben oder nachbessern lassen. Auftraggeber: das eigene Objekt bewerten. Regeln: lib/ratings.ts.
 */
type Item = { id: string; site: string; room?: string; stars: number; tags: RatingTag[]; text: string; at: string; from?: string; praised?: number | null; followed?: boolean; today?: boolean };
type Lead = RatingSummary & { lead: true; items: Item[] };
type Client = { lead: false; sites: string[]; items: Item[] };
const STERN = "M12 2.6c.5 0 .95.28 1.17.73l2.35 4.76 5.25.76c1.07.16 1.5 1.47.72 2.23l-3.8 3.7.9 5.23c.18 1.07-.94 1.88-1.9 1.38L12 18.92l-4.69 2.47c-.96.5-2.08-.31-1.9-1.38l.9-5.23-3.8-3.7c-.78-.76-.35-2.07.72-2.23l5.25-.76 2.35-4.76c.22-.45.67-.73 1.17-.73z";

/** Fünf Sterne, auch halb gefüllt. */
export function Stars({ n, size = 18 }: { n: number; size?: number }) {
  return <span className={s.stars} aria-hidden style={{ ["--p" as string]: `${Math.max(0, Math.min(100, n * 20))}%`, ["--s" as string]: `${size}px` }}>{[0, 1].map((k) => <span key={k}>{[1, 2, 3, 4, 5].map((i) => <svg key={i} viewBox="0 0 24 24"><path d={STERN} /></svg>)}</span>)}</span>;
}

export default function RatingsView() {
  const { t, locale } = useT();
  const [d, setD] = useState<Lead | Client | null>(null);
  const [failed, setFailed] = useState("");
  const load = useCallback(async () => {
    const r = await fetch("/api/ratings", { cache: "no-store" }).catch(() => null), j = await r?.json().catch(() => null);
    if (r?.ok) { setD(j); setFailed(""); } else setFailed(j?.error || "bw.failed");
    // Ohne `t`: sonst lädt jede neue Anzeige noch einmal.
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (failed && !d) return <p className={s.fail} role="alert">{failed === "bw.failed" ? t(failed) : failed}</p>;
  if (!d) return null;
  return d.lead ? <LeadView d={d} load={load} locale={locale} /> : <ClientView d={d} load={load} locale={locale} />;
}

const num = (n: number, locale: string) => n.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const when = (iso: string, locale: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "Europe/Berlin" });

function LeadView({ d, load, locale }: { d: Lead; load: () => Promise<void>; locale: string }) {
  const { t } = useT();
  const [site, setSite] = useState("");
  const [busy, setBusy] = useState(""), [err, setErr] = useState<{ id: string; text: string } | null>(null), [more, setMore] = useState(12);
  if (!d.items.length) return <EmptyState icon="bewertung" title={t("bw.emptyTitle")} sub={t("bw.emptySub")} actionLabel={t("bw.emptyDo")} onAction={() => { window.location.href = "/app?section=objects"; }} />;
  const act = async (it: Item, body: Record<string, string>) => {
    setBusy(it.id); setErr(null);
    const r = await fetch("/api/ratings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (r?.ok) await load(); else setErr({ id: it.id, text: j?.error || t("bw.failed") });
    setBusy("");
  };
  const top = Math.max(1, ...d.dist), diff = d.avg !== null && d.before !== null ? Math.round((d.avg - d.before) * 10) / 10 : null;
  const items = d.items.filter((i) => !site || i.site === site), chosen = d.sites.find((x) => x.name === site);
  return (
    <section className={s.wrap}>
      <div className={s.head}>
        <div>
          <b className={s.big}>{d.avg === null ? "–" : num(d.avg, locale)}</b>
          <Stars n={d.avg || 0} size={24} />
          <p>{t(d.count === 1 ? "bw.count1" : "bw.count", { n: d.count })}</p>
          {diff !== null && <p className={s.diff} data-up={diff >= 0}>{diff === 0 ? t("bw.same") : t(diff > 0 ? "bw.up" : "bw.down", { n: num(Math.abs(diff), locale) })}</p>}
        </div>
        <ul className={s.dist}>{d.dist.map((n, i) => <li key={i}><span>{5 - i}</span><i><em style={{ width: `${(n / top) * 100}%` }} /></i><span>{n}</span></li>)}</ul>
      </div>
      {d.weeks.filter((w) => w !== null).length > 2 && (
        <div className={s.weeks}>
          <h3>{t("bw.weeks")}</h3>
          <div>{d.weeks.map((w, i) => <i key={i} data-leer={w === null} style={{ height: `${w === null ? 6 : 12 + ((w - 1) / 4) * 88}%` }} title={w === null ? undefined : num(w, locale)} />)}</div>
        </div>
      )}
      <h3>{t("bw.sites")}</h3>
      <ul className={s.sites}>
        {d.sites.map((x) => (
          <li key={x.name} data-an={site === x.name}>
            <button type="button" aria-expanded={site === x.name} onClick={() => { setSite(site === x.name ? "" : x.name); setMore(12); }}>
              <span><b>{x.name}</b><em>{t(x.count === 1 ? "bw.n1" : "bw.n", { n: x.count })}</em></span><Stars n={x.avg} /><strong>{num(x.avg, locale)}</strong>
            </button>
            {site === x.name && x.rooms.length > 0 && <ul>{x.rooms.map((r) => <li key={r.name}><span>{r.name}</span><Stars n={r.avg} size={15} /><strong>{num(r.avg, locale)}</strong></li>)}</ul>}
          </li>
        ))}
      </ul>
      <h3>{chosen ? t("bw.saysAt", { site: chosen.name }) : t("bw.says")}</h3>
      <ul className={s.items}>
        {items.slice(0, more).map((i) => (
          <li key={i.id} data-kurz={!i.text && !i.tags.length}>
            <div className={s.kopf}><Stars n={i.stars} /><em>{[site ? "" : i.site, i.room, i.from].filter(Boolean).join(", ") || i.site}</em><time>{when(i.at, locale)}</time></div>
            {i.text && <p>{i.text}</p>}
            <div className={s.foot}>
              <p className={s.tags}>{i.tags.map((x) => <span key={x}>{t(`rt.${x}`)}</span>)}</p>
              {i.stars >= 4 ? (i.praised ? <small>{t(i.praised === 1 ? "bw.praised1" : "bw.praised", { n: i.praised })}</small> : <button type="button" disabled={busy !== ""} onClick={() => void act(i, { praise: i.id })}>{t("bw.praise")}</button>)
                : i.followed ? <small>{t("bw.followed")}</small> : <button type="button" disabled={busy !== ""} onClick={() => void act(i, { follow: i.id })}>{t("bw.follow")}</button>}
            </div>
            {err?.id === i.id && <p className={s.fail} role="alert">{err.text}</p>}
          </li>
        ))}
      </ul>
      {items.length > more && <button type="button" className={s.more} onClick={() => setMore(more + 24)}>{t("bw.more")}</button>}
    </section>
  );
}

function ClientView({ d, load, locale }: { d: Client; load: () => Promise<void>; locale: string }) {
  const { t } = useT();
  const [site, setSite] = useState(d.sites[0] || ""), [stars, setStars] = useState(0), [tags, setTags] = useState<RatingTag[]>([]), [text, setText] = useState("");
  const [busy, setBusy] = useState(false), [sent, setSent] = useState(false), [err, setErr] = useState("");
  // Heute schon bewertet: dieselbe Bewertung wieder aufschlagen.
  useEffect(() => {
    const now = d.items.find((i) => i.site === site && i.today);
    setStars(now?.stars || 0); setTags(now?.tags || []); setText(now?.text || "");
  }, [site, d.items]);
  if (!d.sites.length) return <EmptyState icon="bewertung" title={t("bw.noSite")} sub={t("bw.noSiteSub")} />;
  async function send() {
    setBusy(true); setErr("");
    const r = await fetch("/api/ratings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ site, stars, tags, text }) }).catch(() => null), j = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok) return setErr(j?.error || t("bw.failed"));
    setSent(true); void load();
  }
  return (
    <section className={s.wrap}>
      <div className={s.form}>
        <h2>{t("bw.ask")}</h2>
        {d.sites.length > 1 && <div className={s.chips} role="radiogroup" aria-label={t("bw.sites")}>{d.sites.map((x) => <button key={x} type="button" role="radio" aria-checked={site === x} onClick={() => { setSite(x); setSent(false); }}>{x}</button>)}</div>}
        {d.sites.length === 1 && <p className={s.one}>{site}</p>}
        <div className={s.pick} role="radiogroup" aria-label={t("bw.ask")}>{[1, 2, 3, 4, 5].map((i) => <button key={i} type="button" role="radio" aria-checked={stars === i} aria-label={t("rs.r.of", { n: i })} data-voll={i <= stars} onClick={() => { if ((i >= 4) !== (stars >= 4)) setTags([]); setStars(i); setSent(false); }}><svg viewBox="0 0 24 24" aria-hidden><path d={STERN} /></svg></button>)}</div>
        {stars > 0 && <>
          <div className={s.chips}>{(stars >= 4 ? GOOD_TAGS : BAD_TAGS).map((x) => <button key={x} type="button" aria-pressed={tags.includes(x)} onClick={() => { setTags(tags.includes(x) ? tags.filter((y) => y !== x) : [...tags, x]); setSent(false); }}>{t(`rt.${x}`)}</button>)}</div>
          <textarea rows={3} maxLength={400} value={text} onChange={(e) => { setText(e.target.value); setSent(false); }} placeholder={t("rs.r.say")} aria-label={t("rs.r.say")} />
        </>}
        {err && <p className={s.fail} role="alert">{err}</p>}
        {sent ? <p className={s.ok} role="status">{t("bw.sent")}</p> : <button type="button" className={s.go} disabled={!stars || busy} onClick={() => void send()}>{t("bw.send")}</button>}
      </div>
      {d.items.length > 0 && <>
        <h3>{t("bw.yours")}</h3>
        <ul className={s.items}>{d.items.map((i) => <li key={i.id}><div className={s.kopf}><Stars n={i.stars} /><em>{i.site}</em><time>{when(i.at, locale)}</time></div>{i.text && <p>{i.text}</p>}{i.tags.length > 0 && <p className={s.tags}>{i.tags.map((x) => <span key={x}>{t(`rt.${x}`)}</span>)}</p>}</li>)}</ul>
      </>}
    </section>
  );
}
