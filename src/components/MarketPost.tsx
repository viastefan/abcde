"use client";

/** Auftrag einstellen: Ort, Arbeit, Zeit, Leute, Geld. Unten steht immer, was es kostet. */
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { GIG_COLOR, GIG_KINDS, gigMinutes, gigPay, POST_KEYS, type GigKind, type PersonPublic } from "@/lib/market-data";
import { NEAR_WAGE, noteHints, noteStops, RESULT_MIN } from "@/lib/market-rules";
import type { JobSite } from "@/lib/types";
import MarketPlace, { type PlacePick } from "./MarketPlace";
import type { MarketCall } from "./MarketView";
import ObjectIcon from "./ObjectIcon";
import { DateInput, TimeInput } from "./TimeField";

const iso = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString("en-CA");

/** Vorgabe beim Ausfall: Objekt und Zeit stehen schon fest. */
export type CoverNeed = { site: string; date: string; start: string; end: string; event: string; move: string };

export default function MarketPost({ call, busy, err, onDone, ask = [], cover }: { ask?: PersonPublic[]; cover?: CoverNeed; call: MarketCall; busy: boolean; err: string; onDone: () => void }) {
  const { t, locale } = useT();
  const [sites, setSites] = useState<JobSite[]>([]);
  const [siteId, setSiteId] = useState("");
  const [place, setPlace] = useState<PlacePick | null>(null);
  const [kind, setKind] = useState<GigKind>("unterhalt");
  const [date, setDate] = useState(cover?.date || iso(1));
  const [start, setStart] = useState(cover?.start || "17:00");
  const [end, setEnd] = useState(cover?.end || "20:00");
  const [spots, setSpots] = useState(1);
  const [type, setType] = useState<"stunde" | "fest">("fest");
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<"sofort" | "auswahl">("auswahl");
  const [material, setMaterial] = useState(false);
  const [note, setNote] = useState("");
  const [agreed, setAgreed] = useState<string[]>([]);
  useEffect(() => {
    void fetch("/api/company", { cache: "no-store" }).then((r) => r.json()).then((d) => { const l = (d.company?.sites || []) as JobSite[]; setSites(l); setSiteId((s) => s || (cover && l.find((x) => x.name.trim().toLowerCase() === cover.site.trim().toLowerCase())?.id) || l[0]?.id || ""); }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const n = Number(amount.replace(",", ".")) || 0;
  const g = { start, end, pay: { type, amount: n } };
  const each = gigPay(g), eur = (x: number) => x.toLocaleString(locale, { style: "currency", currency: "EUR", maximumFractionDigits: x % 1 ? 2 : 0 });
  const perHour = each / (gigMinutes(g) / 60), low = n > 0 && perHour < 15;
  const stop = noteStops(note), done = note.trim().length >= RESULT_MIN && !stop;
  // Was eher nach Anstellung aussieht, steht offen da. Sperren tun nur die Punkte darunter.
  const risks = [type === "stunde" ? "hour" : "", n > 0 && !low && perHour < NEAR_WAGE ? "near" : "", noteHints(note) ? "words" : ""].filter(Boolean);
  return (
    <div className="mk-form">
      <h2>{t("mk.post")}</h2>
      {cover && <p className="mk-lead">{t("mk.po.cover")}</p>}
      {ask.length > 0 && <p className="mk-lead">{t("mk.pp.for", { names: ask.map((p) => p.name).join(", ") })}</p>}
      <h3>{t("mk.where")}</h3>
      <div className="mk-sites">
        {sites.map((s) => <button key={s.id} type="button" aria-pressed={siteId === s.id} onClick={() => { setSiteId(s.id); setPlace(null); }}><ObjectIcon name={s.name} size={38} /><b>{s.name}</b></button>)}
        <button type="button" aria-pressed={!siteId} onClick={() => setSiteId("")}><i aria-hidden>+</i><b>{t("mk.po.other")}</b></button>
      </div>
      {!siteId && <MarketPlace value={place} onPick={setPlace} />}

      <h3>{t("mk.pf.what")}</h3>
      <div className="mk-chips">{GIG_KINDS.map((k) => <button key={k} type="button" aria-pressed={kind === k} style={{ ["--c" as string]: GIG_COLOR[k] }} onClick={() => setKind(k)}><i />{t(`ctr.s.${k}`)}</button>)}</div>

      <h3>{t("mk.when")}</h3>
      <div className="mk-chips is-fill">{[0, 1, 2].map((d) => <button key={d} type="button" aria-pressed={date === iso(d)} onClick={() => setDate(iso(d))}>{d === 0 ? t("mk.today") : d === 1 ? t("mk.tomorrow") : new Date(Date.now() + 2 * 864e5).toLocaleDateString(locale, { weekday: "long" })}</button>)}</div>
      <div className="mk-three">
        <DateInput className="inv-date" value={date} onChange={(e) => setDate(e.target.value)} aria-label={t("mk.when")} />
        <TimeInput className="inv-date" value={start} onChange={(e) => setStart(e.target.value)} aria-label={t("inv.from")} />
        <TimeInput className="inv-date" value={end} onChange={(e) => setEnd(e.target.value)} aria-label={t("inv.to")} />
      </div>

      <h3>{t("mk.po.result")}</h3>
      <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={600} placeholder={t("mk.po.note")} aria-label={t("mk.po.result")} />

      <div className="mk-step"><span><b>{t("mk.po.people")}</b></span><button type="button" onClick={() => setSpots(Math.max(1, spots - 1))} disabled={spots < 2} aria-label={t("mk.po.less")}>−</button><output>{spots}</output><button type="button" onClick={() => setSpots(Math.min(20, spots + 1))} aria-label={t("mk.po.more")}>+</button></div>

      <h3>{t("mk.po.pay")}</h3>
      <div className="mk-money">
        <label><input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))} inputMode="decimal" aria-label={t("mk.po.pay")} className="bg-transparent" style={{ width: `${Math.max(2, amount.length)}ch` }} /><span>€</span></label>
        <div className="tsb-seg" role="tablist">{(["fest", "stunde"] as const).map((x) => <button key={x} type="button" role="tab" aria-selected={type === x} onClick={() => setType(x)}>{t(`mk.po.${x}`)}</button>)}</div>
      </div>

      <div className="mk-modes" role="radiogroup" aria-label={t("mk.po.mode")}>{(["auswahl", "sofort"] as const).map((m) => <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)}><b>{t(`mk.po.${m}`)}</b>{t(`mk.po.${m}Sub`)}</button>)}</div>
      <button type="button" role="switch" aria-checked={material} className="ko-follow" onClick={() => setMaterial(!material)}><span><b>{t("mk.po.material")}</b>{t(material ? "mk.toolsYes" : "mk.toolsNo")}</span><i aria-hidden /></button>

      {risks.length > 0 && <div className="mk-risk" role="status"><b>{t("mk.po.risk")}</b>{risks.map((r) => <p key={r}>{t(`mk.po.risk.${r}`, { n: NEAR_WAGE })}</p>)}</div>}
      {(err || low || stop) && <p className="sd-err" role="alert">{err || t(stop ? "mk.po.stop" : "mk.po.low")}</p>}
      <div className="mk-cost"><span>{t(spots === 1 ? "mk.po.sum1" : "mk.po.sumN", { n: spots, each: eur(each) })}</span><b>{eur(each * spots)}</b></div>
      <h3>{t("mk.po.agree")}</h3>
      <ul className="mk-ticks">{POST_KEYS.map((k) => <li key={k}><button type="button" role="checkbox" aria-checked={agreed.includes(k)} onClick={() => setAgreed((a) => (a.includes(k) ? a.filter((y) => y !== k) : [...a, k]))}>{t(`mk.po.a.${k}`)}</button></li>)}</ul>
      <button type="button" className="mk-go" disabled={busy || low || !n || !done || agreed.length < POST_KEYS.length || (!siteId && !place)} onClick={async () => { if (await call({ action: "post", siteId: siteId || undefined, place, kind, date, start, end, spots, pay: { type, amount: n }, mode, material, note, agree: true, agreed, ...(ask.length ? { ask: ask.map((p) => p.key) } : {}), ...(cover ? { cover: { event: cover.event, move: cover.move } } : {}) })) onDone(); }}>{t("mk.po.go")}</button>
    </div>
  );
}
