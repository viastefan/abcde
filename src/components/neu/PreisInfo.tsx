"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { createPortal } from "react-dom";
import Gleiter from "@/components/site/Gleiter";
import { PREIS_INFO } from "@/lib/preis-info-texte";
import { PREIS_TX, type PreisSprache } from "@/lib/preis-texte";
import { GARANTIE_EUR, JAHR_BEZAHLTE_MONATE, NEUSTART, STAFFEL_AB, START_GUTSCHEIN, TARIFE, TEAM_STAFFEL_EUR, ULTRA_STAFFEL_EUR, euro, istStartGutschein, monatspreis, neustartOffen } from "@/lib/tarif";
import { Marke } from "./Preise";
import SchleierLeiste from "./SchleierLeiste";
import UltraGrund from "./UltraGrund";
import Ziffern from "./Ziffern";
import s from "./preisinfo.module.css";

/**
 * Fenster „So zahlst du" auf /preise: links Tarif, Teamgröße, Zahlweise und Rabattcode, rechts der echte Preis mit zwölf Monaten als Säulen.
 * Gerechnet wird wie an der Kasse (lib/billing.ts, abzug): GLASKLAR zieht bei monatlicher Zahlung drei Monate lang ab, für Ultra gilt bis zum Stichtag statt dessen der höhere Neustarter-Rabatt, jährlich gibt es zwei Monate gratis.
 * Mit GLASKLAR führt die Taste über /gutschein/GLASKLAR: So steht der Code an der Firma und Stripe zieht ihn von selbst ab.
 */
type Bezahlt = "team" | "ultra";
const rund = (v: number) => Math.round(v * 100) / 100;

export default function PreisInfo({ start, n: n0, jahr: j0, lang, zu }: { start: Bezahlt; n: number; jahr: boolean; lang: PreisSprache; zu: () => void }) {
  const x = PREIS_INFO[lang] ?? PREIS_INFO.de, fuell = (t: string, v: Record<string, string | number>) => Object.entries(v).reduce((a, [b, c]) => a.split(`{${b}}`).join(String(c)), t);
  const [tarif, setTarif] = useState<Bezahlt>(start), [n, setN] = useState(n0), [jahr, setJahr] = useState(j0), [eingabe, setEingabe] = useState(""), [code, setCode] = useState(""), [geht, setGeht] = useState(false);
  const ref = useRef<HTMLDialogElement>(null), ende = useRef(zu); ende.current = zu;
  const schliessen = () => { setGeht(true); window.setTimeout(() => ende.current(), 240); };

  // Echtes Dialogfenster: Der Browser hält den Fokus darin, Escape schließt. Dahinter rollt nichts und die Seite verschiebt sich nicht.
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (!d.open) d.showModal();
    const halt = (e: Event) => { const r = (e.target as Element).closest?.("[data-rollt]"); if (!r || r.scrollHeight <= r.clientHeight + 1) e.preventDefault(); };
    d.addEventListener("wheel", halt, { passive: false }); d.addEventListener("touchmove", (e) => { if (!(e.target as Element).matches("input[type=range]")) halt(e); }, { passive: false });
    return () => d.removeEventListener("wheel", halt);
  }, []);

  const voll = monatspreis(tarif, n), gratis = 12 - JAHR_BEZAHLTE_MONATE, neu = neustartOffen(), istStart = istStartGutschein(code), istNeu = code === NEUSTART.code;
  const tag = new Date(`${NEUSTART.bis}T12:00:00+01:00`).toLocaleDateString(lang, { day: "numeric", month: "long" });
  // Was der Code hier wirklich bringt: Prozent und wie viele Monate (Infinity: solange das Abo läuft).
  const rabatt = istStart && !jahr ? (tarif === "ultra" && neu ? { p: NEUSTART.prozent, m: Infinity } : { p: START_GUTSCHEIN.prozent, m: START_GUTSCHEIN.monate }) : istNeu && neu && tarif === "ultra" ? { p: NEUSTART.prozent, m: Infinity } : null;
  const satz = !code ? "" : istStart ? (jahr ? fuell(x.codeJahr, { m: gratis }) : tarif === "ultra" && neu ? fuell(x.codeUltra, { d: tag, p: NEUSTART.prozent }) : fuell(x.codeStart, { p: START_GUTSCHEIN.prozent, m: START_GUTSCHEIN.monate })) : istNeu ? (!neu ? x.codeAus : tarif !== "ultra" ? x.codeNurUltra : `${fuell(x.codeNeu, { p: NEUSTART.prozent })} ${x.kasse}`) : x.codeFalsch;
  const klein = rabatt ? rund(voll * (100 - rabatt.p) / 100) : voll, jahrVoll = voll * JAHR_BEZAHLTE_MONATE, jahrPreis = rabatt ? rund(jahrVoll * (100 - rabatt.p) / 100) : jahrVoll;
  const mitRabatt = rabatt ? Math.min(12, rabatt.m) : 0, erstes = jahr ? jahrPreis : rund(klein * mitRabatt + voll * (12 - mitRabatt)), spart = rund(voll * 12 - erstes);
  const zeilen: [string, string][] = jahr
    ? [[fuell(x.bezahlt, { m: JAHR_BEZAHLTE_MONATE }), euro(jahrPreis)], [fuell(x.gratis, { m: gratis }), euro(0)]]
    : rabatt && rabatt.m < 12 ? [[fuell(x.bis, { m: rabatt.m }), euro(klein)], [fuell(x.ab, { m: rabatt.m + 1 }), euro(voll)]] : [[x.jeden, euro(klein)]];
  const einloesen = (e: FormEvent) => { e.preventDefault(); setCode(eingabe.trim().toUpperCase()); };
  const ziel = istStart && !jahr ? `/gutschein/${START_GUTSCHEIN.code}?tarif=${tarif}` : `/register?von=preise&tarif=${tarif}${jahr ? "&zahlung=jahr" : ""}`, taste = fuell(PREIS_TX.waehle[lang] ?? PREIS_TX.waehle.de, { n: TARIFE[tarif].name });
  const zahlweise = (j: boolean, h: string, p: string, r: string, dazu?: string) => <button type="button" role="radio" aria-checked={jahr === j} onClick={() => setJahr(j)}><Marke /><span><b>{h}</b><small>{p}</small></span><em>{r}{dazu && <small>{dazu}</small>}</em></button>;

  return createPortal(
    <dialog ref={ref} className={s.dialog} data-geht={geht || undefined} aria-label={x.auf} onCancel={(e) => { e.preventDefault(); schliessen(); }} onClick={(e) => { if (e.target === e.currentTarget) schliessen(); }}>
      <SchleierLeiste deckt={0.3} farbe={[14, 20, 44]} bisUnten />
      <div className={s.karte} data-rollt>
        <button type="button" className={s.zu} onClick={schliessen} aria-label={x.zu}><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button>
        <div className={s.wahl}>
          <h2>{x.h}</h2>
          <p>{x.p}</p>
          <div className={s.tarife} role="radiogroup" aria-label={x.auf}><Gleiter />{(["team", "ultra"] as const).map((t) => <button key={t} type="button" role="radio" aria-checked={tarif === t} className={tarif === t ? "is-on" : ""} onClick={() => setTarif(t)}>{TARIFE[t].name}</button>)}</div>
          <div className={s.team}>
            <span id="pi-wer">{x.wer}</span>
            <button type="button" onClick={() => setN((v) => Math.max(1, v - 1))} aria-label={x.weniger} disabled={n <= 1}><svg viewBox="0 0 24 24" aria-hidden><path d="M6 12h12" /></svg></button>
            <b aria-live="polite">{n}</b>
            <button type="button" onClick={() => setN((v) => Math.min(120, v + 1))} aria-label={x.mehr} disabled={n >= 120}><svg viewBox="0 0 24 24" aria-hidden><path d="M6 12h12M12 6v12" /></svg></button>
            <input type="range" min={1} max={120} value={n} onChange={(e) => setN(Number(e.target.value))} aria-labelledby="pi-wer" style={{ "--p": `${((n - 1) / 119) * 100}%` } as CSSProperties} />
          </div>
          <div className={s.zahlen} role="radiogroup" aria-label={x.h}>
            {zahlweise(false, x.monatlich, x.monatlichP, euro(voll))}
            {zahlweise(true, x.jaehrlich, fuell(x.jaehrlichP, { m: JAHR_BEZAHLTE_MONATE }), euro(rund(jahrVoll / 12)), `−${euro(voll * gratis)}`)}
          </div>
          <form className={s.code} onSubmit={einloesen} data-gilt={rabatt ? "" : undefined}>
            <label><input value={eingabe} placeholder=" " maxLength={24} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" onChange={(e) => { setEingabe(e.target.value.toUpperCase()); setCode(""); }} /><span>{x.code}</span></label>
            {code ? <button type="button" onClick={() => { setCode(""); setEingabe(""); }}>{x.weg}</button> : <button type="submit" disabled={!eingabe.trim()} data-bereit={eingabe.trim() ? "" : undefined}>{x.anwenden}</button>}
          </form>
          <div className={s.hinweis} role="status">{satz ? <p key={satz} data-gut={rabatt ? "" : undefined}>{satz}</p> : !jahr && <button type="button" onClick={() => { setEingabe(START_GUTSCHEIN.code); setCode(START_GUTSCHEIN.code); }}><b>{START_GUTSCHEIN.code}</b>{fuell(x.vorschlag, { p: START_GUTSCHEIN.prozent, m: START_GUTSCHEIN.monate })}</button>}</div>
        </div>
        <div className={s.preis} data-tarif={tarif}>
          {tarif === "ultra" && <UltraGrund />}
          <h3>Stundello {TARIFE[tarif].name}</h3>
          <p className={s.zahl} aria-live="polite"><Ziffern wert={euro(jahr ? jahrPreis : klein)} /></p>
          <p className={s.unter}>{jahr ? x.jahr : x.monat}, {x.netto}{(rabatt || jahr) && <>. {jahr ? fuell(x.je, { a: euro(rund(jahrPreis / 12)) }) : fuell(x.dauer, { a: euro(voll) })}</>}</p>
          <div className={s.monate} aria-hidden>{Array.from({ length: 12 }, (_, i) => <i key={i} data-gratis={(jahr && i >= JAHR_BEZAHLTE_MONATE) || undefined} style={{ "--i": i, "--h": `${jahr && i >= JAHR_BEZAHLTE_MONATE ? 0 : rabatt && (jahr || i < rabatt.m) ? 100 - rabatt.p : 100}%` } as CSSProperties}><u /><small>{i + 1}</small></i>)}</div>
          <dl>{zeilen.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}<div data-summe><dt>{x.erstes}</dt><dd>{euro(erstes)}{spart > 0 && <small>{fuell(x.spart, { a: euro(spart) })}</small>}</dd></div></dl>
          {ziel.startsWith("/gutschein") ? <a href={ziel} rel="nofollow">{taste}</a> : <Link prefetch={false} href={ziel}>{taste}</Link>}
          <p className={s.stripe}>{x.stripe}</p>
        </div>
        <div className={s.wissen}>
          <h3>{x.gut}</h3>
          <ul>{x.liste.map(([h, p]) => <li key={h}><b>{fuell(h, { n: STAFFEL_AB })}</b><span>{fuell(p, { a: euro(TEAM_STAFFEL_EUR), b: euro(ULTRA_STAFFEL_EUR), g: euro(GARANTIE_EUR) })}</span></li>)}</ul>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
