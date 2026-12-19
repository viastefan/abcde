"use client";

/** Profil für den Marktplatz: Ort, Umkreis, Arbeiten, kurzer Satz, dazu das Team. */
import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { ALERTS, GEAR, GIG_COLOR, GIG_KINDS, LANGS, profileComplete, RADII, SLOTS, type Alert, type Gear, type GigKind, type Lang, type MarketData, type Slot } from "@/lib/market-data";
import Avatar from "./Avatar";
import MarketPlace, { type PlacePick } from "./MarketPlace";
import { Star, type MarketCall } from "./MarketView";

const flip = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

/** Eine Zeile mit ihrem Wert. Sie geht beim Antippen auf, die anderen schließen sich. */
const Row = ({ title, value, missing, open, children }: { title: string; value: string; missing?: boolean; open?: boolean; children: React.ReactNode }) => (
  <details name="mk-pf" open={open}><summary><b>{title}</b><span className={missing ? "is-missing" : ""}>{value}</span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg></summary><div>{children}</div></details>
);
const Step = ({ label, sub, value, down, up }: { label: string; sub?: string; value: string; down: () => void; up: () => void }) => (
  <div className="mk-step"><span>{label}{sub && <small>{sub}</small>}</span><button type="button" onClick={down} aria-label={`${label} −`}>−</button><b>{value}</b><button type="button" onClick={up} aria-label={`${label} +`}>+</button></div>
);

export default function MarketProfile({ data, call, busy, err, teamMax, onPass, onSaved }: { data: MarketData; call: MarketCall; busy: boolean; err: string; teamMax: number; onPass: () => void; onSaved: (d: MarketData) => void }) {
  const { t, locale } = useT();
  const me = data.me;
  const [days, setDays] = useState<number[]>(me?.days || []);
  const [slots, setSlots] = useState<Slot[]>(me?.slots || []);
  const [gear, setGear] = useState<Gear[]>(me?.gear || []);
  const [langs, setLangs] = useState<Lang[]>(me?.langs || []);
  const [insured, setInsured] = useState(Boolean(me?.insured));
  const [years, setYears] = useState<number | null>(me?.years ?? null);
  const [alert, setAlert] = useState<Alert>(me?.alert || "gut");
  const [rate, setRate] = useState<number | null>(me?.minRate ?? null);
  const names = new Intl.DisplayNames([locale], { type: "language" });
  const dayName = (d: number) => new Date(Date.UTC(2024, 0, 1 + d, 12)).toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" }).replace(".", "");
  const [place, setPlace] = useState<PlacePick | null>(me ? { zip: me.zip, city: me.city } : null);
  const [radiusKm, setRadius] = useState(me?.radiusKm || 25);
  const [kinds, setKinds] = useState<GigKind[]>(me?.kinds || []);
  const [about, setAbout] = useState(me?.about || "");
  const [active, setActive] = useState(me?.active ?? true);
  const [business, setBusiness] = useState(false);
  const [team, setTeam] = useState("");
  const [findable, setFindable] = useState(me ? me.findable : true);
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const full = profileComplete({ avatarUrl: me?.avatarUrl, kinds, about, years: years ?? undefined, gear, langs, days, slots, minRate: rate ?? undefined });
  return (
    <div className="mk-form">
      <h2>{me ? me.name : t("mk.pf.title")}</h2>
      {me ? (
        <ul className="mk-facts">
          <li><b>{me.ratings ? <>{me.stars!.toLocaleString()}<Star size={22} /></> : t("mk.pf.newbie")}</b>{t("mk.pf.ratings", { n: me.ratings })}</li>
          <li><b>{me.jobs}</b>{t("mk.pf.jobs")}</li>
          <li><b>{me.kept} %</b>{t("mk.pf.kept")}</li>
        </ul>
      ) : <p className="mk-lead">{t("mk.pf.sub")}</p>}

      {me && <div className="mk-complete"><span><b>{t("mk.pf.complete", { n: full })}</b>{full < 100 && t("mk.pf.completeSub")}</span><i aria-hidden><u style={{ width: `${full}%` }} /></i></div>}

      <div className="mk-rows">
        <Row title={t("mk.pf.region")} value={place ? `${place.city}, ${radiusKm} km` : t("mk.pf.open")} missing={!place} open={!me}>
          <MarketPlace value={place} onPick={setPlace} />
          <div className="mk-chips is-fill" role="radiogroup" aria-label={t("mk.radius")}>{RADII.map((r) => <button key={r} type="button" role="radio" aria-checked={radiusKm === r} aria-pressed={radiusKm === r} onClick={() => setRadius(r)}>{r} km</button>)}</div>
        </Row>
        <Row title={t("mk.pf.workT")} value={kinds.length ? kinds.map((k) => t(`ctr.s.${k}`)).join(", ") : t("mk.all")}>
          <div className="mk-chips">{GIG_KINDS.map((k) => <button key={k} type="button" aria-pressed={kinds.includes(k)} style={{ ["--c" as string]: GIG_COLOR[k] }} onClick={() => setKinds(flip(kinds, k))}><i />{t(`ctr.s.${k}`)}</button>)}</div>
        </Row>
        <Row title={t("mk.pf.when")} value={[days.length && days.length < 7 ? [...days].sort().map(dayName).join(", ") : "", ...SLOTS.filter((s) => slots.includes(s)).map((s) => t(`mk.sl.${s}`))].filter(Boolean).join(", ") || t("mk.pf.always")}>
          <div className="mk-chips is-days">{[0, 1, 2, 3, 4, 5, 6].map((d) => <button key={d} type="button" aria-pressed={days.includes(d)} onClick={() => setDays(flip(days, d))}>{dayName(d)}</button>)}</div>
          <div className="mk-chips">{SLOTS.map((s) => <button key={s} type="button" aria-pressed={slots.includes(s)} onClick={() => setSlots(flip(slots, s))}>{t(`mk.sl.${s}`)}</button>)}</div>
        </Row>
        <Row title={t("mk.pf.exp")} value={[years === null ? "" : t(years === 1 ? "mk.pf.year1" : "mk.pf.years", { n: years }), rate ? `${rate} €/h` : ""].filter(Boolean).join(", ") || t("mk.pf.open")}>
          <Step label={t("mk.pf.exp")} value={years === null ? "–" : t(years === 1 ? "mk.pf.year1" : "mk.pf.years", { n: years })} down={() => setYears((y) => (y ? y - 1 : null))} up={() => setYears((y) => (y === null ? 1 : Math.min(60, y + 1)))} />
          <Step label={t("mk.pf.rate")} sub={t("mk.pf.rateSub")} value={rate ? `${rate} €` : "–"} down={() => setRate((r) => (r && r > 15 ? r - 1 : null))} up={() => setRate((r) => (r ? Math.min(200, r + 1) : 22))} />
        </Row>
        <Row title={t("mk.pf.gear")} value={gear.map((g) => t(`mk.g.${g}`)).join(", ") || t("mk.pf.open")}>
          <div className="mk-chips">{GEAR.map((g) => <button key={g} type="button" aria-pressed={gear.includes(g)} onClick={() => setGear(flip(gear, g))}>{t(`mk.g.${g}`)}</button>)}<button type="button" aria-pressed={insured} onClick={() => setInsured(!insured)}>{t("mk.pf.insured")}</button></div>
        </Row>
        <Row title={t("mk.pf.langs")} value={langs.map((l) => names.of(l)).join(", ") || t("mk.pf.open")}>
          <div className="mk-chips">{LANGS.map((l) => <button key={l} type="button" aria-pressed={langs.includes(l)} onClick={() => setLangs(flip(langs, l))}>{names.of(l)}</button>)}</div>
        </Row>
        <Row title={t("mk.pf.aboutT")} value={about || t("mk.pf.open")}>
          <textarea value={about} onChange={(e) => setAbout(e.target.value)} rows={2} maxLength={300} placeholder={t("mk.pf.about")} aria-label={t("mk.pf.about")} />
        </Row>
      </div>

      {me ? (
        <button type="button" role="switch" aria-checked={active} className="ko-follow" onClick={() => setActive(!active)}><span><b>{t("mk.pf.notify")}</b>{t("mk.pf.notifySub")}</span><i aria-hidden /></button>
      ) : (
        <button type="button" role="switch" aria-checked={business} className="ko-follow" onClick={() => setBusiness(!business)}><span><b>{t("mk.pf.business")}</b>{t("mk.pf.businessSub")}</span><i aria-hidden /></button>
      )}
      {me && active && (
        <div className="mk-alert">
          <b>{t("mk.pf.alert")}</b><small>{t("mk.pf.alertSub")}</small>
          <div className="mk-chips is-fill" role="radiogroup" aria-label={t("mk.pf.alert")}>{ALERTS.map((a) => <button key={a} type="button" role="radio" aria-checked={alert === a} aria-pressed={alert === a} onClick={() => setAlert(a)}>{t(`mk.al.${a}`)}</button>)}</div>
        </div>
      )}
      <button type="button" role="switch" aria-checked={findable} className="ko-follow" onClick={() => setFindable(!findable)}><span><b>{t("mk.pf.find")}</b>{t("mk.pf.findSub")}</span><i aria-hidden /></button>
      {me && <button type="button" className="mk-passrow" onClick={onPass}>{t("mk.ps.biz")}<span>{t(data.pass.ok ? "mk.ps.ok" : "mk.ps.open")}</span></button>}
      {err && <p className="sd-err" role="alert">{err}</p>}
      <button type="button" className="mk-go" disabled={busy || !place || (!me && !business)} onClick={async () => { const d = await call({ action: "profile", place, radiusKm, kinds, about, active, findable, business, days, slots, gear, langs, insured, years, minRate: rate, alert }); if (d) onSaved(d); }}>{t(me ? "ctr.save" : "mk.profileMake")}</button>

      {me && (
        <section className="mk-team">
          <h3>{t("mk.team")}</h3>
          {data.team ? (
            <>
              <div className="mk-slots">{data.team.people.map((p) => <span key={p.email}><Avatar name={p.name} email={p.email} avatarUrl={p.avatarUrl} size={60} noMenu />{p.name.split(" ")[0]}</span>)}{Array.from({ length: teamMax - data.team.people.length }, (_, i) => <span key={i} className="is-free"><i />{t("mk.team.free")}</span>)}</div>
              {data.team.people.length < teamMax && data.team.owner === data.myEmail && <button type="button" className="mk-code" onClick={() => void navigator.clipboard?.writeText(data.team!.code).then(() => setCopied(true))}><span>{t(copied ? "mk.team.copied" : "mk.team.code")}</span><b>{data.team.code}</b></button>}
              <button type="button" className="mk-out" disabled={busy} onClick={() => void call({ action: "team.leave" })}>{t(data.team.owner === data.myEmail ? "mk.team.end" : "mk.team.leave")}</button>
            </>
          ) : (
            <>
              <p className="mk-lead">{t("mk.team.sub")}</p>
              <div className="mk-two"><input value={team} onChange={(e) => setTeam(e.target.value)} placeholder={t("mk.team.name")} aria-label={t("mk.team.name")} maxLength={40} /><button type="button" disabled={busy || !team.trim()} onClick={() => void call({ action: "team.make", name: team })}>{t("mk.team.make")}</button></div>
              <div className="mk-two"><input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder={t("mk.team.enter")} aria-label={t("mk.team.enter")} maxLength={6} /><button type="button" disabled={busy || code.length < 6} onClick={() => void call({ action: "team.join", code })}>{t("mk.team.join")}</button></div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
