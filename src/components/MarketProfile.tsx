"use client";

/** Profil für den Marktplatz: Ort, Umkreis, Arbeiten, kurzer Satz, dazu das Team. */
import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { GIG_COLOR, GIG_KINDS, RADII, type GigKind, type MarketData } from "@/lib/market-data";
import Avatar from "./Avatar";
import MarketPlace, { type PlacePick } from "./MarketPlace";
import { Star, type MarketCall } from "./MarketView";

export default function MarketProfile({ data, call, busy, err, teamMax, onDone }: { data: MarketData; call: MarketCall; busy: boolean; err: string; teamMax: number; onDone: () => void }) {
  const { t } = useT();
  const me = data.me;
  const [place, setPlace] = useState<PlacePick | null>(me ? { zip: me.zip, city: me.city } : null);
  const [radiusKm, setRadius] = useState(me?.radiusKm || 25);
  const [kinds, setKinds] = useState<GigKind[]>(me?.kinds || []);
  const [about, setAbout] = useState(me?.about || "");
  const [active, setActive] = useState(me?.active ?? true);
  const [business, setBusiness] = useState(false);
  const [team, setTeam] = useState("");
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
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

      <h3>{t("mk.pf.where")}</h3>
      <MarketPlace value={place} onPick={setPlace} />
      <div className="mk-chips is-fill" role="radiogroup" aria-label={t("mk.radius")}>{RADII.map((r) => <button key={r} type="button" role="radio" aria-checked={radiusKm === r} aria-pressed={radiusKm === r} onClick={() => setRadius(r)}>{r} km</button>)}</div>

      <h3>{t("mk.pf.what")}</h3>
      <div className="mk-chips">{GIG_KINDS.map((k) => <button key={k} type="button" aria-pressed={kinds.includes(k)} style={{ ["--c" as string]: GIG_COLOR[k] }} onClick={() => setKinds(kinds.includes(k) ? kinds.filter((x) => x !== k) : [...kinds, k])}><i />{t(`ctr.s.${k}`)}</button>)}</div>
      <textarea value={about} onChange={(e) => setAbout(e.target.value)} rows={2} maxLength={300} placeholder={t("mk.pf.about")} aria-label={t("mk.pf.about")} />

      {me ? (
        <button type="button" role="switch" aria-checked={active} className="ko-follow" onClick={() => setActive(!active)}><span><b>{t("mk.pf.notify")}</b>{t("mk.pf.notifySub")}</span><i aria-hidden /></button>
      ) : (
        <button type="button" role="switch" aria-checked={business} className="ko-follow" onClick={() => setBusiness(!business)}><span><b>{t("mk.pf.business")}</b>{t("mk.pf.businessSub")}</span><i aria-hidden /></button>
      )}
      {err && <p className="sd-err" role="alert">{err}</p>}
      <button type="button" className="mk-go" disabled={busy || !place || (!me && !business)} onClick={async () => { if (await call({ action: "profile", place, radiusKm, kinds, about, active, business })) onDone(); }}>{t(me ? "ctr.save" : "mk.profileMake")}</button>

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
