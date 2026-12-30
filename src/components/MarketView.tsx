"use client";

/**
 * Marktplatz (Stefan, 15.12.2026): Wer selbstständig arbeitet, sieht auf der
 * Google-Karte, was in der eigenen Region gerade frei ist, und nimmt mit einem Tipp an,
 * allein oder als Team. Betriebe stellen hier ein und sehen, wer kommt. Alles
 * aktualisiert sich von selbst. Regeln: lib/market.ts. `home`: steht anstelle
 * von „Heute", wenn jemand ohne Firma arbeitet.
 */
import { WordLoader } from "@/components/Logo";
import { everyActive } from "@/lib/active";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import ApproveDialog, { type ApproveAsk } from "./ApproveDialog";
import { ALERT_MIN, gigMinutes, gigPay, GIG_COLOR, GIG_KINDS, RADII, TEAM_MAX, type BookingView, type GigKind, type GigView, type MarketData, type Match, type PersonPublic, type Skills } from "@/lib/market-data";
import { BOND } from "@/lib/market-rules";
import Avatar from "./Avatar";
import MarketMap from "./MarketMap";
import MarketPass from "./MarketPass";
import MarketPost from "./MarketPost";
import MarketProfile from "./MarketProfile";
import Sheet from "./Sheet";

type View = "suchen" | "meine" | "vergeben" | "leute";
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

/* ── Match-Score ──────────────────────────────────────────────────────── */
export const Ring = ({ n, size = 64 }: { n: number; size?: number }) => {
  const r = size / 2 - 4, c = 2 * Math.PI * r;
  return <span className={`mk-ring ${n >= 75 ? "is-good" : n >= 50 ? "is-ok" : ""}`} style={{ width: size, height: size }}><svg width={size} height={size} aria-hidden><circle cx={size / 2} cy={size / 2} r={r} /><circle cx={size / 2} cy={size / 2} r={r} strokeDasharray={`${(c * n) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} /></svg><b style={{ fontSize: size * 0.32 }}>{n}</b></span>;
};
const Fit = ({ n }: { n: number }) => { const { t } = useT(); return <em className={`mk-fit ${n >= 75 ? "is-good" : n >= 50 ? "is-ok" : ""}`}>{t("mk.fit", { n })}</em>; };
/** Der Score mit seinen Gründen, jeder in einer kurzen Zeile. */
function Why({ m }: { m: Match }) {
  const { t, locale } = useT();
  return (
    <section className="mk-why">
      <Ring n={m.score} size={84} />
      <div><h3>{t("mk.fitT")}</h3><ul>{m.parts.map((p) => { const q = p.got / p.max; return <li key={p.key} className={q >= 0.75 ? "is-good" : q >= 0.4 ? "is-ok" : "is-low"}>{t(`mk.mt.${p.note}`, { n: p.n === undefined ? "" : p.n.toLocaleString(locale) })}</li>; })}</ul></div>
    </section>
  );
}
/** Profil-Angaben als kurze Kapseln, wie der Betrieb sie sieht. */
export function SkillTags({ p }: { p: Skills }) {
  const { t, locale } = useT();
  const names = new Intl.DisplayNames([locale], { type: "language" });
  const list = [p.years !== undefined ? t(p.years === 1 ? "mk.pf.year1" : "mk.pf.years", { n: p.years }) : "", ...(p.gear || []).map((g) => t(`mk.g.${g}`)), ...(p.langs || []).map((l) => names.of(l) || l), p.insured ? t("mk.pf.insuredSelf") : ""].filter(Boolean);
  return list.length ? <p className="mk-tags">{list.map((x) => <span key={x}>{x}</span>)}</p> : null;
}

/* ── Karte in der Liste ───────────────────────────────────────────────── */
function Card({ g, fresh, on, onPick }: { g: GigView; fresh?: boolean; on?: boolean; onPick: () => void }) {
  const { t, eur, day, kind, long } = useGigText();
  const b = g.mine;
  return (
    <li>
      <button type="button" className={`mk-card ${fresh ? "is-new" : ""} ${on ? "is-on" : ""}`} style={{ ["--c" as string]: GIG_COLOR[g.kind] }} onClick={onPick}>
        <span className="mk-k">{kind(g)}{g.match && !b?.status.match(/angefragt|bestaetigt/) && <Fit n={g.match.score} />}{g.asked && !b ? <em className="is-bestaetigt">{t("mk.askedYou")}</em> : fresh && <em>{t("mk.new")}</em>}{b && b.status !== "zurueck" && <em className={`is-${b.status}`}>{t(g.state === "abgesagt" ? "mk.st.cancelled" : g.state === "vorbei" && b.status === "bestaetigt" ? (b.forLead ? "mk.st.done" : "mk.st.rate") : `mk.st.${b.status}`)}</em>}</span>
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

/* ── Melden und blockieren ─────────────────────────────────────────────── */
function Safety({ g, email, name, call, busy }: { g: GigView; email?: string; name: string; call: MarketCall; busy: boolean }) {
  const { t } = useT();
  const [step, setStep] = useState<"" | "reason" | "block" | "done">("");
  if (step === "done") return <p className="mk-hint" role="status">{t("mk.sf.thanks")}</p>;
  if (step === "reason")
    return (
      <div className="mk-safe" role="group" aria-label={t("mk.sf.report")}>
        <b>{t("mk.sf.why")}</b>
        {(["beleidigung", "belaestigung", "bedrohung", "unpassend", "schwarzarbeit", "scheinselbst", "anderes"] as const).map((r) => <button key={r} type="button" disabled={busy} onClick={async () => { if (await call({ action: "report", id: g.id, email, reason: r })) setStep("done"); }}>{t(`cs.r.${r}`)}</button>)}
        <button type="button" className="is-quiet" onClick={() => setStep("")}>{t("fin.cancel")}</button>
      </div>
    );
  if (step === "block")
    return (
      <div className="mk-safe" role="alertdialog" aria-label={t("mk.sf.blockAsk", { name })}>
        <b>{t("mk.sf.blockAsk", { name })}</b><p>{t("mk.sf.blockText")}</p>
        <button type="button" disabled={busy} onClick={() => void call({ action: "block", id: g.id, email })}>{t("mk.sf.block")}</button>
        <button type="button" className="is-quiet" onClick={() => setStep("")}>{t("fin.cancel")}</button>
      </div>
    );
  return <div className="mk-safe is-row"><button type="button" className="is-quiet" onClick={() => setStep("reason")}>{t("mk.sf.report")}</button><button type="button" className="is-quiet" onClick={() => setStep("block")}>{t("mk.sf.block")}</button></div>;
}

/* ── Ein Auftrag im Ganzen ────────────────────────────────────────────── */
function Detail({ g, data, call, busy, err, won, onProfile, onPass }: { g: GigView; data: MarketData; call: MarketCall; busy: boolean; err: string; won: boolean; onProfile: () => void; onPass: () => void }) {
  const { t, eur, day, kind, long } = useGigText();
  const [ask, setAsk] = useState<ApproveAsk | null>(null);
  const [asTeam, setAsTeam] = useState(false);
  const [sure, setSure] = useState(false);
  const [confirm, setConfirm] = useState(false);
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
      {g.match && g.state === "offen" && !b?.status.match(/angefragt|bestaetigt/) && <Why m={g.match} />}
      {g.note && <p className="mk-note">{g.note}</p>}
      {!lead && !b?.status.match(/angefragt|bestaetigt/) && !g.address && <p className="mk-hint">{t("mk.addressLater")}</p>}
      {!lead && g.bond && g.state === "offen" && <div className="mk-risk" role="status"><b>{t("mk.bond.t", { n: g.bond, d: BOND.days })}</b><p>{t("mk.bond.me")}</p></div>}
      {err && <p className="sd-err" role="alert">{err}</p>}

      {!lead && g.state === "offen" && !b?.status.match(/angefragt|bestaetigt/) && (data.me ? (
        <div className="mk-take">
          {ownTeam && <div className="tsb-seg" role="tablist">{[false, true].map((v) => <button key={String(v)} type="button" role="tab" aria-selected={asTeam === v} onClick={() => setAsTeam(v)}>{v ? `${team.name} (${team.people.length})` : t("mk.alone")}</button>)}</div>}
          {!data.pass.ok ? <><button type="button" className="mk-go" onClick={onPass}>{t("mk.ps.need")}</button><p>{t("mk.ps.needSub")}</p></> : confirm ? (
            <div className="mk-confirm" ref={(el) => el?.scrollIntoView({ block: "end", behavior: "smooth" })}>
              <h3>{t("mk.dl.title")}</h3>
              <ul className="mk-ticks"><li>{t("mk.dl.p1")}</li><li>{t("mk.dl.p2")}</li><li>{t("mk.dl.p3")}</li></ul>
              <button type="button" className="mk-go" disabled={busy} onClick={() => void call({ action: "take", id: g.id, asTeam: asTeam && ownTeam, agree: true })}>{t(g.mode === "sofort" ? "mk.dl.go" : "mk.dl.goAsk")}</button>
              <button type="button" className="mk-out" onClick={() => setConfirm(false)}>{t("mk.dl.back")}</button>
            </div>
          ) : <><button type="button" className="mk-go" disabled={busy} onClick={() => setConfirm(true)}>{t(g.mode === "sofort" ? "mk.take" : "mk.ask")}</button><p>{t(g.mode === "sofort" ? "mk.takeSub" : "mk.askSub", { name: g.company.name })}</p></>}
        </div>
      ) : <div className="mk-take"><button type="button" className="mk-go" onClick={onProfile}>{t("mk.profileFirst")}</button><p>{t("mk.profileFirstSub")}</p></div>)}

      {b && (b.status === "angefragt" || b.status === "bestaetigt") && (
        <>
          {b.status === "angefragt" && <p className="mk-hint">{t("mk.waiting", { name: g.company.name })}</p>}
          {b.deal && <a className="mk-pdf" href={`/api/market?deal=${g.id}`} download>{t("mk.dl.pdf")}</a>}
          <Talk g={g} b={b} lead={false} me={data.myEmail} call={call} />
          {live && b.person.email === data.myEmail && <button type="button" className="mk-out" disabled={busy} onClick={() => (sure ? void call({ action: "leave", id: g.id }) : setSure(true))}>{t(sure ? "mk.leaveSure" : "mk.leave")}</button>}
        </>
      )}

      {!lead && <Safety g={g} name={g.company.name} call={call} busy={busy} />}

      {lead && (
        <div className="mk-app">
          {g.bookings!.length === 0 && live && <p className="mk-hint">{t("mk.nobody")}</p>}
          {[...g.bookings!].sort((a, z) => Number(z.status === "angefragt") - Number(a.status === "angefragt") || (z.match?.score || 0) - (a.match?.score || 0)).map((x) => (
            <article key={x.person.email + x.at} className={`is-${x.status}`}>
              <div className="mk-p">
                <Avatar name={x.person.name} email={x.person.email} avatarUrl={x.person.avatarUrl} size={56} noMenu />
                <span><b>{x.team ? x.team.name : x.person.name}</b>{x.person.ratings ? <><Star size={15} /> {x.person.stars!.toLocaleString()}, </> : null}{t(x.person.jobs === 1 ? "mk.jobs1" : "mk.jobsN", { n: x.person.jobs })}{x.person.city ? `, ${x.person.city}` : ""}</span>
                {x.status !== "angefragt" && <em className={`is-${x.status}`}>{t(`mk.stl.${x.status}`)}</em>}
              </div>
              {x.team && <p className="mk-hint">{x.team.people.map((p) => p.name).join(", ")}</p>}
              {x.status === "angefragt" && x.match && <Why m={x.match} />}
              {x.bond && live && <div className="mk-risk" role="status"><b>{t("mk.bond.t", { n: x.bond, d: BOND.days })}</b><p>{t("mk.bond.lead", { n: BOND.stop })}</p></div>}
              {x.person.checked && <p className="mk-checked">{t("mk.ps.badge")}</p>}
              {x.deal && <a className="mk-pdf" href={`/api/market?deal=${g.id}&email=${encodeURIComponent(x.person.email)}`} download>{t("mk.dl.pdf")}</a>}
              <SkillTags p={x.person} />
              {x.person.about && <p className="mk-about">{x.person.about}</p>}
              {x.status === "angefragt" && live && <div className="mk-yn"><button type="button" className="is-main" disabled={busy} onClick={() => setAsk({ title: t("ok.gig"), name: x.person.name, email: x.person.email, line: x.team?.name, rows: [[t("ok.when"), `${day(g.date)}, ${g.start}–${g.end}`], [t("ok.price"), eur(gigPay(g))]], effects: [t("ok.told", { name: x.person.name.split(" ")[0] }), t("ok.addr"), t("ok.receipt")], button: t("mk.yes"), run: () => call({ action: "decide", id: g.id, email: x.person.email, yes: true }) })}>{t("mk.yes")}</button><button type="button" disabled={busy} onClick={() => void call({ action: "decide", id: g.id, email: x.person.email, yes: false })}>{t("mk.no")}</button></div>}
              {x.status !== "abgelehnt" && <Talk g={g} b={x} lead me={data.myEmail} call={call} />}
              <Safety g={g} email={x.person.email} name={x.person.name} call={call} busy={busy} />
            </article>
          ))}
          {live && <button type="button" className="mk-out" disabled={busy} onClick={() => (sure ? void call({ action: "cancel", id: g.id }) : setSure(true))}>{t(sure ? "mk.cancelSure" : "mk.cancel")}</button>}
        </div>
      )}
      <ApproveDialog ask={ask} onClose={() => setAsk(null)} />
    </div>
  );
}

export default function MarketView({ home = false }: { home?: boolean }) {
  const { t, eur, day, kind: kindName } = useGigText();
  const [data, setData] = useState<MarketData | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [kind, setKind] = useState<GigKind | "">("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [won, setWon] = useState("");
  const [panel, setPanel] = useState<"" | "profile" | "post" | "pass" | "which">("")
  // „Meine Karte" in den Einstellungen führt direkt hierher in das Profil.
  useEffect(() => {
    const open = () => { try { if (sessionStorage.getItem("schifta:market-card")) { sessionStorage.removeItem("schifta:market-card"); setPanel("profile"); } } catch { /* ignorieren */ } };
    open();
    window.addEventListener("schifta:market-card", open);
    return () => window.removeEventListener("schifta:market-card", open);
  }, []);
  const [askFor, setAskFor] = useState<PersonPublic | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [km, setKm] = useState(50);
  /** Auftrag, für den gerade Profil oder Freischaltung ausgefüllt wird: danach geht es dort weiter. */
  const [back, setBack] = useState("");
  /** Aus welchem Fenster das jetzige aufging: dorthin führt der Pfeil. */
  const [from, setFrom] = useState<"" | "profile" | "which">("");
  useEffect(() => { if (!panel) setFrom(""); }, [panel]);
  const toDetail = () => { setErr(""); setPanel(""); setOpenId(back); setBack(""); };
  const goOn = (d: MarketData) => { if (!d.pass.ok && d.me && back) { setPanel("pass"); return; } setPanel(""); if (back) { setOpenId(back); setBack(""); } };
  const seen = useRef<Set<string> | null>(null);

  const take = useCallback((d: MarketData) => {
    // Was seit dem Öffnen neu dazukam, leuchtet auf.
    const ids = d.gigs.map((g) => g.id);
    if (seen.current) { const neu = ids.filter((i) => !seen.current!.has(i)); if (neu.length) setFresh((f) => new Set([...f, ...neu])); }
    seen.current = new Set([...(seen.current || []), ...ids]);
    setData(d);
    setView((v) => v || (d.posted ? "vergeben" : "suchen"));
  }, []);
  const load = useCallback(async () => {
    if (document.hidden) return;
    const r = await fetch(`/api/market?km=${km}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) take(await r.json());
  }, [take, km]);
  useEffect(() => {
    void load();
    const i = everyActive(() => void load(), 30_000);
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

  if (!data || !view) return <div className="mk-wait"><WordLoader /></div>;
  const all = [...data.gigs, ...data.mine, ...(data.posted || [])];
  const open = all.find((g) => g.id === openId) || null;
  const gigs = data.gigs.filter((g) => !kind || g.kind === kind);
  const kinds = GIG_KINDS.filter((k) => data.gigs.some((g) => g.kind === k));
  const asks = (data.posted || []).reduce((a, g) => a + (g.state === "offen" ? g.bookings!.filter((b) => b.status === "angefragt").length : 0), 0);
  const pick = (g: GigView) => { setErr(""); setWon(""); setOpenId(g.id); };
  // Zwei Seiten: Betriebe vergeben und finden Leute, Selbstständige finden Aufträge.
  const views: View[] = data.posted ? ["vergeben", "leute", ...(data.mine.length ? (["meine"] as View[]) : [])] : ["suchen", "meine"];
  const upcoming = data.mine.filter((g) => g.state !== "vorbei" && g.state !== "abgesagt").reverse(), past = data.mine.filter((g) => g.state === "vorbei" || g.state === "abgesagt");
  const earned = past.filter((g) => g.state === "vorbei" && g.mine?.status === "bestaetigt").reduce((a, g) => a + gigPay(g), 0);

  return (
    <div className="mk">
      <p className="mk-beta"><b>{t("mk.beta")}</b>{t("mk.beta.sub")}</p>
      <header className="mk-top">
        {home && <h2 className="page-title">{t("section.market")}</h2>}
        <div className="tsb-seg" role="tablist">
          {views.map((v) => <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}>{t(`mk.v.${v}`)}{v === "vergeben" && asks > 0 ? <b>{asks}</b> : v === "meine" && upcoming.length ? <b>{upcoming.length}</b> : null}</button>)}
        </div>
        {!data.posted && <button type="button" className="mk-prof" onClick={() => setPanel("profile")}>{data.me ? <><Avatar name={data.me.name} email={data.me.email} avatarUrl={data.me.avatarUrl} size={36} noMenu />{data.me.ratings ? <><Star />{data.me.stars!.toLocaleString()}</> : <span>{t("mk.profile")}</span>}</> : t("mk.profile")}</button>}
      </header>

      {view === "suchen" && (
        <div className="mk-find">
          <div className="mk-mapcard">
            <MarketMap lat={data.here.lat} lng={data.here.lng} km={data.here.radiusKm} avatar={data.me?.avatarUrl} initials={data.myName.split(" ").map((x) => x[0]).slice(0, 2).join("")} onPick={(id) => { const g = data.gigs.find((x) => x.id === id); if (g) pick(g); }}
              pins={gigs.slice(0, 40).map((g) => ({ id: g.id, lat: g.lat, lng: g.lng, label: eur(Math.round(gigPay(g))), title: `${kindName(g)}, ${g.city}, ${day(g.date)}`, color: GIG_COLOR[g.kind], top: (g.match?.score || 0) >= 75, fresh: fresh.has(g.id) }))} />
            <div className="mk-mapfoot">
              <p><b key={gigs.length}>{gigs.length}</b>{t(gigs.length === 1 ? "mk.count1" : "mk.countN")}<span>{t("mk.around", { km: data.here.radiusKm, city: data.here.city })}</span>{data.me && gigs.filter((g) => (g.match?.score || 0) >= Math.max(60, ALERT_MIN[data.me!.alert || "gut"])).length > 0 && <em className="mk-foryou">{t("mk.foryou", { n: gigs.filter((g) => (g.match?.score || 0) >= Math.max(60, ALERT_MIN[data.me!.alert || "gut"])).length })}</em>}</p>
              <div className="mk-km" role="radiogroup" aria-label={t("mk.radius")}>{RADII.map((r) => <button key={r} type="button" role="radio" aria-checked={data.here.radiusKm === r} onClick={() => (data.me ? void call({ action: "profile", radiusKm: r }) : setKm(r))}>{r} km</button>)}</div>
            </div>
          </div>
          <div className="mk-list">
            {kinds.length > 1 && <div className="mk-chips"><button type="button" aria-pressed={!kind} onClick={() => setKind("")}>{t("mk.all")}</button>{kinds.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(kind === k ? "" : k)} style={{ ["--c" as string]: GIG_COLOR[k] }}><i />{t(`ctr.s.${k}`)}</button>)}</div>}
            {!data.me && gigs.length > 0 && <button type="button" className="mk-teaser" onClick={() => setPanel("profile")}><Ring n={92} size={46} /><span>{t("mk.fitNone")}</span></button>}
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

      {view === "leute" && data.people && (
        <>
          <div className="mk-pphead"><h3>{t("mk.pp.title")}</h3><p>{t("mk.pp.sub")}</p></div>
          {data.people.length ? <ul className="mk-people">{data.people.map((p) => <PersonRow key={p.key} p={p} asked={(data.posted || []).some((g) => g.state === "offen" && g.askedKeys?.includes(p.key))} onAsk={() => { setErr(""); setAskFor(p); if ((data.posted || []).some((g) => g.state === "offen")) setPanel("which"); else setPanel("post"); }} />)}</ul>
            : <div className="mk-none is-big"><h3>{t("mk.pp.none")}</h3><p>{t("mk.pp.noneSub")}</p><button type="button" onClick={() => { setAskFor(null); setPanel("post"); }}>{t("mk.post")}</button></div>}
        </>
      )}

      {view === "vergeben" && data.posted && (
        <>
          <section className="mk-hero"><div><h3>{t("mk.heroT")}</h3><p>{t("mk.heroP")}</p></div><button type="button" onClick={() => { setAskFor(null); setPanel("post"); }}>{t("mk.post")}</button></section>
          {data.posted.length > 0 && <ul className="mk-grid">{data.posted.map((g) => {
            const n = g.bookings!.filter((b) => b.status === "angefragt").length;
            return <PostedCard key={g.id} g={g} asks={n} onPick={() => pick(g)} />;
          })}</ul>}
        </>
      )}

      <Sheet open={Boolean(open)} onClose={() => setOpenId(null)} label={open ? t(`ctr.s.${open.kind}`) : t("section.market")}>{open && <Detail key={open.id} g={open} data={data} call={call} busy={busy} err={err} won={won === open.id} onProfile={() => { setBack(open.id); setFrom(""); setOpenId(null); setPanel("profile"); }} onPass={() => { setBack(open.id); setFrom(""); setOpenId(null); setPanel("pass"); }} />}</Sheet>
      <Sheet open={panel === "profile"} onClose={() => { setErr(""); setPanel(""); }} label={t("mk.profile")} onBack={back ? toDetail : undefined}>{panel === "profile" && <MarketProfile data={data} call={call} busy={busy} err={err} teamMax={TEAM_MAX} onPass={() => { setFrom("profile"); setPanel("pass"); }} onSaved={goOn} />}</Sheet>
      <Sheet open={panel === "pass"} onClose={() => { setErr(""); setPanel(""); setBack(""); }} label={t("mk.ps.title")} onBack={from === "profile" ? () => { setErr(""); setFrom(""); setPanel("profile"); } : back ? toDetail : undefined}>{panel === "pass" && <MarketPass data={data} call={call} busy={busy} err={err} onDone={goOn} />}</Sheet>
      <Sheet open={panel === "post"} onClose={() => { setErr(""); setPanel(""); }} label={t("mk.post")} onBack={from === "which" ? () => { setErr(""); setFrom(""); setPanel("which"); } : undefined}>{panel === "post" && <MarketPost ask={askFor ? [askFor] : []} call={call} busy={busy} err={err} onDone={() => { setPanel(""); setView("vergeben"); }} />}</Sheet>
      <Sheet open={panel === "which"} onClose={() => setPanel("")} label={t("mk.pp.which")}>{panel === "which" && askFor && (
        <div className="mk-form"><h2>{t("mk.pp.which")}</h2>
          <div className="mk-which">
            {(data.posted || []).filter((g) => g.state === "offen").map((g) => <button key={g.id} type="button" disabled={busy || g.askedKeys?.includes(askFor.key)} onClick={async () => { if (await call({ action: "ask", id: g.id, people: [askFor.key] })) { setPanel(""); } }}><b>{g.site || g.city}</b><span>{day(g.date)}, {g.start} {t("absence.until")} {g.end}</span>{g.askedKeys?.includes(askFor.key) && <em>{t("mk.pp.asked")}</em>}</button>)}
            <button type="button" className="is-new" onClick={() => { setFrom("which"); setPanel("post"); }}><b>{t("mk.pp.new")}</b></button>
          </div>
          {err && <p className="sd-err" role="alert">{err}</p>}
        </div>)}</Sheet>
    </div>
  );
}

/** Eine Person, wie ein Betrieb sie vor der Anfrage sieht: kein Nachname, kein Foto. */
export function PersonRow({ p, asked, onAsk, small = false }: { p: PersonPublic; asked?: boolean; onAsk?: () => void; small?: boolean }) {
  const { t } = useT();
  return (
    <li className={small ? "is-small" : ""}>
      <Ring n={p.score} size={small ? 44 : 56} />
      <span className="mk-pn"><b>{p.name}</b>{p.ratings ? <><Star size={15} /> {p.stars!.toLocaleString()}, </> : null}{p.city}, {t("mk.km", { n: p.km })}{!small && p.about ? <i>{p.about}</i> : null}</span>
      {!small && <SkillTags p={p} />}
      {onAsk && <button type="button" className={asked ? "is-asked" : ""} onClick={onAsk}>{t(asked ? "mk.pp.asked" : "mk.pp.ask")}</button>}
    </li>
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
