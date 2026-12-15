"use client";

/**
 * Marktplatz (Stefan, 15.12.2026): Wer selbstständig arbeitet, sieht auf dem
 * Radar, was in der eigenen Region gerade frei ist, und nimmt mit einem Tipp an,
 * allein oder als Team. Betriebe stellen hier ein und sehen, wer kommt. Alles
 * aktualisiert sich von selbst. Regeln: lib/market.ts. `home`: steht anstelle
 * von „Heute", wenn jemand ohne Firma arbeitet.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { gigMinutes, gigPay, GIG_COLOR, GIG_KINDS, RADII, TEAM_MAX, type BookingView, type GigKind, type GigView, type MarketData } from "@/lib/market-data";
import Avatar from "./Avatar";
import MarketPost from "./MarketPost";
import MarketProfile from "./MarketProfile";
import Sheet from "./Sheet";

type View = "suchen" | "meine" | "vergeben";
export type MarketCall = (body: Record<string, unknown>) => Promise<MarketData | null>;

export const Star = ({ on = true, size = 16 }: { on?: boolean; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className={on ? "mk-star" : "mk-star is-off"}><path fill="currentColor" d="M12 2.6l2.8 5.9 6.5.8-4.8 4.5 1.3 6.4L12 17l-5.8 3.2 1.3-6.4L2.7 9.3l6.5-.8z" /></svg>;

function useGigText() {
  const { t, locale } = useT();
  const eur = (n: number) => n.toLocaleString(locale, { style: "currency", currency: "EUR", maximumFractionDigits: n % 1 ? 2 : 0 });
  const today = new Date().toLocaleDateString("en-CA"), tomorrow = new Date(Date.now() + 864e5).toLocaleDateString("en-CA");
  const day = (d: string) => (d === today ? t("mk.today") : d === tomorrow ? t("mk.tomorrow") : new Date(`${d}T12:00:00`).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" }));
  const kind = (g: { title?: string; kind: GigKind }) => g.title || t(`ctr.s.${g.kind}`);
  const long = (m: number) => `${Math.floor(m / 60)}${m % 60 ? `:${String(m % 60).padStart(2, "0")}` : ""} h`;
  return { t, locale, eur, day, kind, long };
}

/* ── Radar ────────────────────────────────────────────────────────────── */
function Radar({ data, gigs, fresh, onPick, children }: { data: MarketData; gigs: GigView[]; fresh: Set<string>; onPick: (g: GigView) => void; children: React.ReactNode }) {
  const { eur, kind, day } = useGigText();
  const { here } = data;
  const max = here.radiusKm;
  // Lage aus Himmelsrichtung und Entfernung; wer zu nah aneinander liegt, rückt ab.
  const dots = useMemo(() => {
    const out = gigs.slice(0, 24).map((g) => {
      const dx = (g.lng - here.lng) * Math.cos((here.lat * Math.PI) / 180), dy = g.lat - here.lat;
      const a = Math.atan2(dy, dx), r = 17 + 29 * Math.sqrt(Math.min(1, (g.km || 1) / max));
      return { g, x: 50 + Math.cos(a) * r, y: 50 - Math.sin(a) * r };
    });
    for (let n = 0; n < 40; n++) for (const p of out) {
      const cx = p.x - 50, cy = p.y - 50, c = Math.hypot(cx, cy) || 1;
      if (c < 17) { p.x = 50 + (cx / c) * 17; p.y = 50 + (cy / c) * 17; }
      for (const q of out) {
        if (p === q) continue;
        const dx = p.x - q.x || 0.1, dy = (p.y - q.y || 0.1) * 1.7;
        const d = Math.hypot(dx, dy);
        if (d < 17) { p.x += (dx / d) * 0.7; p.y += (dy / d) * 0.45; }
      }
      p.x = Math.max(10, Math.min(90, p.x));
      p.y = Math.max(6, Math.min(94, p.y));
    }
    return out;
  }, [gigs, here, max]);
  return (
    <div className="mk-radar">
      <div className="mk-sky">
        {[1, 0.66, 0.33].map((s) => <i key={s} style={{ inset: `${(1 - s) * 46 + 4}%` }} />)}
        <span className="mk-sweep" aria-hidden />
        <span className="mk-me"><Avatar name={data.myName} email={data.myEmail} avatarUrl={data.me?.avatarUrl} size={56} noMenu /></span>
        {dots.map(({ g, x, y }, i) => (
          <button key={g.id} type="button" className={fresh.has(g.id) ? "is-new" : ""} style={{ left: `${x}%`, top: `${y}%`, ["--c" as string]: GIG_COLOR[g.kind], animationDelay: `${i * 60}ms` }} onClick={() => onPick(g)} aria-label={`${kind(g)}, ${g.city}, ${day(g.date)}, ${eur(gigPay(g))}`}>{eur(Math.round(gigPay(g)))}</button>
        ))}
      </div>
      {children}
    </div>
  );
}

/* ── Karte in der Liste ───────────────────────────────────────────────── */
function Card({ g, fresh, on, onPick }: { g: GigView; fresh?: boolean; on?: boolean; onPick: () => void }) {
  const { t, eur, day, kind, long } = useGigText();
  const b = g.mine;
  return (
    <li>
      <button type="button" className={`mk-card ${fresh ? "is-new" : ""} ${on ? "is-on" : ""}`} style={{ ["--c" as string]: GIG_COLOR[g.kind] }} onClick={onPick}>
        <span className="mk-k">{kind(g)}{fresh && <em>{t("mk.new")}</em>}{b && b.status !== "zurueck" && <em className={`is-${b.status}`}>{t(g.state === "abgesagt" ? "mk.st.cancelled" : g.state === "vorbei" && b.status === "bestaetigt" ? (b.forLead ? "mk.st.done" : "mk.st.rate") : `mk.st.${b.status}`)}</em>}</span>
        <span className="mk-pay"><b>{eur(gigPay(g))}</b>{g.pay.type === "stunde" ? t("ctr.perH", { n: eur(g.pay.amount) }) : t("mk.fixed")}</span>
        <span className="mk-when"><b>{day(g.date)}, {g.start} {t("absence.until")} {g.end}</b>{g.city}{g.km ? `, ${t("mk.km", { n: g.km })}` : ""}, {long(gigMinutes(g))}</span>
        <span className="mk-who">{g.company.name}{g.company.stars ? <> <Star size={15} />{g.company.stars.toLocaleString()}</> : null}<Spots g={g} /></span>
      </button>
    </li>
  );
}
const Spots = ({ g }: { g: GigView }) => { const { t } = useT(); return <span className="mk-spots" aria-label={t("mk.spots", { a: g.spots - g.taken, b: g.spots })}>{Array.from({ length: Math.min(8, g.spots) }, (_, i) => <i key={i} className={i < g.taken ? "is-on" : ""} />)}</span>; };

/* ── Unterhaltung und Bewertung ───────────────────────────────────────── */
function Talk({ g, b, lead, me, call }: { g: GigView; b: BookingView; lead: boolean; me: string; call: MarketCall }) {
  const { t, locale } = useT();
  const [text, setText] = useState("");
  const [stars, setStars] = useState(0);
  const log = useRef<HTMLUListElement>(null);
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [b.messages.length]);
  const mine = lead ? b.forWorker : b.forLead;
  const can = b.status === "bestaetigt" || b.status === "angefragt";
  return (
    <div className="mk-talk">
      {g.state === "vorbei" && b.status === "bestaetigt" && (
        <div className="mk-rate">
          <p>{mine ? t("mk.rated") : t(lead ? "mk.rateWorker" : "mk.rateLead", { name: lead ? b.person.name.split(" ")[0] : g.company.name })}</p>
          <span>{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" disabled={Boolean(mine)} aria-label={t("mk.stars", { n })} onMouseEnter={() => setStars(n)} onMouseLeave={() => setStars(0)} onClick={() => void call({ action: "rate", id: g.id, email: b.person.email, stars: n })}><Star size={38} on={n <= (mine?.stars || stars)} /></button>)}</span>
        </div>
      )}
      {b.messages.length > 0 && <ul ref={log}>{b.messages.map((m, i) => <li key={i} className={m.by === me ? "is-me" : ""}>{m.text}<time>{new Date(m.at).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}</time></li>)}</ul>}
      {can && g.state !== "abgesagt" && (
        <form onSubmit={async (e) => { e.preventDefault(); const x = text.trim(); if (!x) return; setText(""); if (!(await call({ action: "write", id: g.id, email: b.person.email, text: x }))) setText(x); }}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("mk.write")} aria-label={t("mk.write")} maxLength={600} className="bg-transparent" />
          <button type="submit" disabled={!text.trim()} aria-label={t("inv.send")}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 19V5M6 11l6-6 6 6" /></svg></button>
        </form>
      )}
    </div>
  );
}

/* ── Ein Auftrag im Ganzen ────────────────────────────────────────────── */
function Detail({ g, data, call, busy, err, won, onProfile }: { g: GigView; data: MarketData; call: MarketCall; busy: boolean; err: string; won: boolean; onProfile: () => void }) {
  const { t, eur, day, kind, long } = useGigText();
  const [asTeam, setAsTeam] = useState(false);
  const [sure, setSure] = useState(false);
  const lead = Boolean(g.bookings), b = g.mine, team = data.team;
  const ownTeam = team && team.owner === data.myEmail && team.people.length > 1 && g.spots - g.taken >= team.people.length;
  const live = g.state === "offen" || g.state === "voll";
  return (
    <div className={`mk-d ${won ? "is-won" : ""}`} style={{ ["--c" as string]: GIG_COLOR[g.kind] }}>
      <header>
        {won && <span className="mk-yes" aria-hidden><svg viewBox="0 0 52 52"><path d="M15 27l8 8 15-17" /></svg></span>}
        <p>{won ? t("mk.won") : kind(g)}</p>
        <b>{eur(gigPay(g))}</b>
        <span>{g.pay.type === "stunde" ? t("mk.perPersonH", { n: eur(g.pay.amount), h: long(gigMinutes(g)) }) : t("mk.perPersonF")}</span>
      </header>
      <dl>
        <div><dt>{t("mk.when")}</dt><dd>{day(g.date)}, {g.start} {t("absence.until")} {g.end}</dd></div>
        <div><dt>{t("mk.where")}</dt><dd>{g.address ? <a href={`https://maps.apple.com/?q=${encodeURIComponent(g.address)}`} target="_blank" rel="noreferrer">{[g.site, g.address].filter(Boolean).join(", ")}</a> : `${g.zip} ${g.city}${g.km && !lead ? `, ${t("mk.km", { n: g.km })}` : ""}`}</dd></div>
        <div><dt>{t("mk.spotsT")}</dt><dd>{t("mk.spots", { a: g.spots - g.taken, b: g.spots })}</dd></div>
        <div><dt>{t("mk.tools")}</dt><dd>{t(g.material ? "mk.toolsYes" : "mk.toolsNo")}</dd></div>
        {!lead && <div><dt>{t("mk.from")}</dt><dd>{g.company.name}{g.company.stars ? <> <Star size={15} />{g.company.stars.toLocaleString()} ({g.company.ratings})</> : null}</dd></div>}
      </dl>
      {g.note && <p className="mk-note">{g.note}</p>}
      {!lead && !b?.status.match(/angefragt|bestaetigt/) && !g.address && <p className="mk-hint">{t("mk.addressLater")}</p>}
      {err && <p className="sd-err" role="alert">{err}</p>}

      {!lead && g.state === "offen" && !b?.status.match(/angefragt|bestaetigt/) && (data.me ? (
        <div className="mk-take">
          {ownTeam && <div className="tsb-seg" role="tablist">{[false, true].map((v) => <button key={String(v)} type="button" role="tab" aria-selected={asTeam === v} onClick={() => setAsTeam(v)}>{v ? `${team.name} (${team.people.length})` : t("mk.alone")}</button>)}</div>}
          <button type="button" className="mk-go" disabled={busy} onClick={() => void call({ action: "take", id: g.id, asTeam: asTeam && ownTeam })}>{t(g.mode === "sofort" ? "mk.take" : "mk.ask")}</button>
          <p>{t(g.mode === "sofort" ? "mk.takeSub" : "mk.askSub", { name: g.company.name })}</p>
        </div>
      ) : <div className="mk-take"><button type="button" className="mk-go" onClick={onProfile}>{t("mk.profileFirst")}</button><p>{t("mk.profileFirstSub")}</p></div>)}

      {b && (b.status === "angefragt" || b.status === "bestaetigt") && (
        <>
          {b.status === "angefragt" && <p className="mk-hint">{t("mk.waiting", { name: g.company.name })}</p>}
          <Talk g={g} b={b} lead={false} me={data.myEmail} call={call} />
          {live && b.person.email === data.myEmail && <button type="button" className="mk-out" disabled={busy} onClick={() => (sure ? void call({ action: "leave", id: g.id }) : setSure(true))}>{t(sure ? "mk.leaveSure" : "mk.leave")}</button>}
        </>
      )}

      {lead && (
        <div className="mk-app">
          {g.bookings!.length === 0 && live && <p className="mk-hint">{t("mk.nobody")}</p>}
          {[...g.bookings!].sort((a, z) => Number(z.status === "angefragt") - Number(a.status === "angefragt")).map((x) => (
            <article key={x.person.email + x.at} className={`is-${x.status}`}>
              <div className="mk-p">
                <Avatar name={x.person.name} email={x.person.email} avatarUrl={x.person.avatarUrl} size={56} noMenu />
                <span><b>{x.team ? x.team.name : x.person.name}</b>{x.person.ratings ? <><Star size={15} /> {x.person.stars!.toLocaleString()}, </> : null}{t(x.person.jobs === 1 ? "mk.jobs1" : "mk.jobsN", { n: x.person.jobs })}{x.person.city ? `, ${x.person.city}` : ""}</span>
                {x.status !== "angefragt" && <em className={`is-${x.status}`}>{t(`mk.stl.${x.status}`)}</em>}
              </div>
              {x.team && <p className="mk-hint">{x.team.people.map((p) => p.name).join(", ")}</p>}
              {x.person.about && <p className="mk-about">{x.person.about}</p>}
              {x.status === "angefragt" && live && <div className="mk-yn"><button type="button" className="is-main" disabled={busy} onClick={() => void call({ action: "decide", id: g.id, email: x.person.email, yes: true })}>{t("mk.yes")}</button><button type="button" disabled={busy} onClick={() => void call({ action: "decide", id: g.id, email: x.person.email, yes: false })}>{t("mk.no")}</button></div>}
              {x.status !== "abgelehnt" && <Talk g={g} b={x} lead me={data.myEmail} call={call} />}
            </article>
          ))}
          {live && <button type="button" className="mk-out" disabled={busy} onClick={() => (sure ? void call({ action: "cancel", id: g.id }) : setSure(true))}>{t(sure ? "mk.cancelSure" : "mk.cancel")}</button>}
        </div>
      )}
    </div>
  );
}

export default function MarketView({ home = false }: { home?: boolean }) {
  const { t } = useT();
  const [data, setData] = useState<MarketData | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [kind, setKind] = useState<GigKind | "">("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [won, setWon] = useState("");
  const [panel, setPanel] = useState<"" | "profile" | "post">("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const seen = useRef<Set<string> | null>(null);

  const take = useCallback((d: MarketData) => {
    // Was seit dem Öffnen neu dazukam, leuchtet auf.
    const ids = d.gigs.map((g) => g.id);
    if (seen.current) { const neu = ids.filter((i) => !seen.current!.has(i)); if (neu.length) setFresh((f) => new Set([...f, ...neu])); }
    seen.current = new Set([...(seen.current || []), ...ids]);
    setData(d);
    setView((v) => v || (d.posted && !d.me ? "vergeben" : "suchen"));
  }, []);
  const load = useCallback(async () => {
    if (document.hidden) return;
    const r = await fetch("/api/market", { cache: "no-store" }).catch(() => null);
    if (r?.ok) take(await r.json());
  }, [take]);
  useEffect(() => {
    void load();
    const i = window.setInterval(() => void load(), 12_000);
    const on = () => void load();
    document.addEventListener("visibilitychange", on);
    return () => { window.clearInterval(i); document.removeEventListener("visibilitychange", on); };
  }, [load]);

  const call: MarketCall = useCallback(async (body) => {
    setBusy(true);
    setErr("");
    const r = await fetch("/api/market", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = r ? await r.json().catch(() => null) : null;
    setBusy(false);
    if (!r?.ok) { setErr(d?.error || t("ko.failed")); void load(); return null; }
    seen.current = null;
    take(d);
    if (body.action === "take" && (d as MarketData).mine.find((g) => g.id === body.id)?.mine?.status === "bestaetigt") { setWon(String(body.id)); navigator.vibrate?.([12, 40, 24]); }
    if (body.action === "leave" || body.action === "cancel") setOpenId(null);
    return d;
  }, [load, take, t]);

  if (!data || !view) return <div className="mk-wait" />;
  const all = [...data.gigs, ...data.mine, ...(data.posted || [])];
  const open = all.find((g) => g.id === openId) || null;
  const gigs = data.gigs.filter((g) => !kind || g.kind === kind);
  const kinds = GIG_KINDS.filter((k) => data.gigs.some((g) => g.kind === k));
  const asks = (data.posted || []).reduce((a, g) => a + (g.state === "offen" ? g.bookings!.filter((b) => b.status === "angefragt").length : 0), 0);
  const pick = (g: GigView) => { setErr(""); setWon(""); setOpenId(g.id); };
  const views: View[] = [...(data.posted ? (["vergeben"] as View[]) : []), "suchen", "meine"];
  const upcoming = data.mine.filter((g) => g.state !== "vorbei" && g.state !== "abgesagt").reverse(), past = data.mine.filter((g) => g.state === "vorbei" || g.state === "abgesagt");
  const earned = past.filter((g) => g.state === "vorbei" && g.mine?.status === "bestaetigt").reduce((a, g) => a + gigPay(g), 0);

  return (
    <div className="mk">
      <header className="mk-top">
        {home && <h2 className="page-title">{t("section.market")}</h2>}
        <div className="tsb-seg" role="tablist">
          {views.map((v) => <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}>{t(`mk.v.${v}`)}{v === "vergeben" && asks > 0 ? <b>{asks}</b> : v === "meine" && upcoming.length ? <b>{upcoming.length}</b> : null}</button>)}
        </div>
        <button type="button" className="mk-prof" onClick={() => setPanel("profile")}>{data.me ? <><Avatar name={data.me.name} email={data.me.email} avatarUrl={data.me.avatarUrl} size={36} noMenu />{data.me.ratings ? <><Star />{data.me.stars!.toLocaleString()}</> : <span>{t("mk.profile")}</span>}</> : t("mk.profile")}</button>
      </header>

      {view === "suchen" && (
        <div className="mk-find">
          <Radar data={data} gigs={gigs} fresh={fresh} onPick={pick}>
            <div className="mk-count">
              <b key={gigs.length}>{gigs.length}</b>
              <p>{t(gigs.length === 1 ? "mk.count1" : "mk.countN")}<span>{t("mk.around", { km: data.here.radiusKm, city: data.here.city })}</span></p>
            </div>
            <div className="mk-km" role="radiogroup" aria-label={t("mk.radius")}>{RADII.map((r) => <button key={r} type="button" role="radio" aria-checked={data.here.radiusKm === r} onClick={() => (data.me ? void call({ action: "profile", radiusKm: r }) : setPanel("profile"))}>{r} km</button>)}</div>
          </Radar>
          <div className="mk-list">
            {kinds.length > 1 && <div className="mk-chips"><button type="button" aria-pressed={!kind} onClick={() => setKind("")}>{t("mk.all")}</button>{kinds.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(kind === k ? "" : k)} style={{ ["--c" as string]: GIG_COLOR[k] }}><i />{t(`ctr.s.${k}`)}</button>)}</div>}
            {gigs.length ? <ul>{gigs.map((g) => <Card key={g.id} g={g} fresh={fresh.has(g.id)} on={openId === g.id} onPick={() => pick(g)} />)}</ul> : (
              <div className="mk-none"><h3>{t("mk.none")}</h3><p>{t(data.me ? "mk.noneSub" : "mk.noneSubNew")}</p>{!data.me && <button type="button" onClick={() => setPanel("profile")}>{t("mk.profileMake")}</button>}</div>
            )}
          </div>
        </div>
      )}

      {view === "meine" && (data.mine.length ? (
        <>
          {earned > 0 && <p className="mk-earned"><b>{earned.toLocaleString(undefined, { style: "currency", currency: "EUR", maximumFractionDigits: 0 })}</b>{t("mk.earned", { n: past.length })}</p>}
          {upcoming.length > 0 && <ul className="mk-grid">{upcoming.map((g) => <Card key={g.id} g={g} on={openId === g.id} onPick={() => pick(g)} />)}</ul>}
          {past.length > 0 && <><h3 className="mk-h">{t("mk.past")}</h3><ul className="mk-grid is-past">{past.map((g) => <Card key={g.id} g={g} onPick={() => pick(g)} />)}</ul></>}
        </>
      ) : <div className="mk-none is-big"><h3>{t("mk.noMine")}</h3><p>{t("mk.noMineSub")}</p><button type="button" onClick={() => setView("suchen")}>{t("mk.v.suchen")}</button></div>)}

      {view === "vergeben" && data.posted && (
        <>
          <section className="mk-hero"><div><h3>{t("mk.heroT")}</h3><p>{t("mk.heroP")}</p></div><button type="button" onClick={() => setPanel("post")}>{t("mk.post")}</button></section>
          {data.posted.length > 0 && <ul className="mk-grid">{data.posted.map((g) => {
            const n = g.bookings!.filter((b) => b.status === "angefragt").length;
            return <PostedCard key={g.id} g={g} asks={n} onPick={() => pick(g)} />;
          })}</ul>}
        </>
      )}

      <Sheet open={Boolean(open)} onClose={() => setOpenId(null)} label={open ? t(`ctr.s.${open.kind}`) : t("section.market")}>{open && <Detail key={open.id} g={open} data={data} call={call} busy={busy} err={err} won={won === open.id} onProfile={() => { setOpenId(null); setPanel("profile"); }} />}</Sheet>
      <Sheet open={panel === "profile"} onClose={() => { setErr(""); setPanel(""); }} label={t("mk.profile")}>{panel === "profile" && <MarketProfile data={data} call={call} busy={busy} err={err} teamMax={TEAM_MAX} onDone={() => setPanel("")} />}</Sheet>
      <Sheet open={panel === "post"} onClose={() => { setErr(""); setPanel(""); }} label={t("mk.post")}>{panel === "post" && <MarketPost call={call} busy={busy} err={err} onDone={() => { setPanel(""); setView("vergeben"); }} />}</Sheet>
    </div>
  );
}

function PostedCard({ g, asks, onPick }: { g: GigView; asks: number; onPick: () => void }) {
  const { t, eur, day, kind } = useGigText();
  const people = g.bookings!.filter((b) => b.status === "bestaetigt").flatMap((b) => b.team?.people || [b.person]);
  return (
    <li>
      <button type="button" className={`mk-card is-lead ${g.state === "vorbei" || g.state === "abgesagt" ? "is-old" : ""}`} style={{ ["--c" as string]: GIG_COLOR[g.kind] }} onClick={onPick}>
        <span className="mk-k">{kind(g)}{asks > 0 && g.state === "offen" ? <em className="is-ask">{t(asks === 1 ? "mk.asks1" : "mk.asksN", { n: asks })}</em> : <em className={g.state === "voll" ? "is-bestaetigt" : ""}>{t(`mk.gs.${g.state}`)}</em>}</span>
        <span className="mk-pay"><b>{g.taken}/{g.spots}</b>{t("mk.filled")}</span>
        <span className="mk-when"><b>{day(g.date)}, {g.start} {t("absence.until")} {g.end}</b>{g.site || g.city}, {g.pay.type === "stunde" ? t("ctr.perH", { n: eur(g.pay.amount) }) : t("ctr.flat", { n: eur(g.pay.amount) })}</span>
        <span className="mk-who"><span className="mk-faces">{people.slice(0, 5).map((p) => <Avatar key={p.email} name={p.name} email={p.email} avatarUrl={p.avatarUrl} size={34} noMenu />)}{Array.from({ length: Math.max(0, Math.min(5, g.spots) - people.length) }, (_, i) => <i key={i} />)}</span></span>
      </button>
    </li>
  );
}
