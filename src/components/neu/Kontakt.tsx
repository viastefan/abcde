"use client";

import { useEffect, useState, type FormEvent } from "react";
import SiteIcon from "@/components/site/SiteIcon";
import { captureSource } from "@/lib/source";
import { KONTAKT_MAIL, WHATSAPP_NUMMER } from "@/lib/kontakt";
import { useT } from "@/lib/i18n/client";
import Gesicht, { LEUTE, TEAM, useDa } from "./Gesicht";
import d from "./docs.module.css";
import s from "./kontakt.module.css";

const THEMEN = ["erstgespraech", "wechsel-check", "app-testen", "frage", "support"] as const;
type Thema = (typeof THEMEN)[number];
const erreichbar = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || (/^[\d\s+()/-]+$/.test(v) && v.replace(/\D/g, "").length >= 7);

/** Kontakt (Stefan, 31.12.2026): links die beiden Menschen, klein und jeder für sich (ein Klick öffnet den Chat mit genau dieser Person), dazu die schnellen Wege, rechts das Formular. Die Anfrage geht wie bisher an /api/leads. `?thema=` wählt das Anliegen vor. */
export default function Kontakt() {
  const { t, lang } = useT(), da = useDa();
  const [thema, setThema] = useState<Thema>("erstgespraech");
  const [wert, setWert] = useState({ text: "", name: "", kontakt: "", firma: "" });
  const [stand, setStand] = useState<"" | "sendet" | "fertig">(""), [hinweis, setHinweis] = useState("");
  useEffect(() => { const x = new URLSearchParams(location.search).get("thema"); if (x && (THEMEN as readonly string[]).includes(x)) setThema(x as Thema); }, []);
  const an = (k: keyof typeof wert) => (e: { target: { value: string } }) => { setWert((w) => ({ ...w, [k]: e.target.value })); setHinweis(""); };
  const pflicht = thema === "frage" || thema === "support";
  const senden = async (e: FormEvent) => {
    e.preventDefault();
    if (stand) return;
    if (pflicht && !wert.text.trim()) return setHinweis(t("site.kf.fehltText"));
    if (!wert.name.trim()) return setHinweis(t("site.kf.fehltName"));
    if (!erreichbar(wert.kontakt.trim())) return setHinweis(t("site.chat.badContact"));
    setHinweis(""); setStand("sendet");
    const r = await fetch("/api/leads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ topic: thema, name: wert.name.trim(), contact: wert.kontakt.trim(), page: window.location.pathname, source: captureSource(), lang, booking: { ...(wert.firma.trim() ? { company: wert.firma.trim() } : {}), ...(wert.text.trim() ? { note: wert.text.trim() } : {}) } }) }).catch(() => null);
    if (r?.ok) setStand("fertig"); else { setStand(""); setHinweis(t("site.chat.failed")); }
  };
  const name = (x: Thema) => t(x === "support" ? "site.kf.support" : `site.kontakt.a.${x}.title`);
  return (
    <div className={`${d.docs} ${s.kontakt}`}>
      <div className={s.menschen}>
        <div className={s.zwei}>
          {LEUTE.map((w) => (
            <button key={w} type="button" onClick={() => window.dispatchEvent(new CustomEvent("neu-chat", { detail: { wer: w } }))}>
              <Gesicht wer={w} size={62} punkt={da} />
              <span><b>{TEAM[w].vor} {TEAM[w].nach}</b>{t(`site.kf.r.${w}`)}</span>
              <em>{t("site.kf.schreiben")}</em>
            </button>
          ))}
        </div>
        <div>
          <div className={d.wege}>
            <a href={`https://wa.me/${WHATSAPP_NUMMER}`} target="_blank" rel="noopener noreferrer"><SiteIcon name="geraet" size={34} flach />WhatsApp</a>
            <a href={`mailto:${KONTAKT_MAIL}`}><SiteIcon name="formular" size={34} flach />{KONTAKT_MAIL}</a>
          </div>
        </div>
      </div>
      {stand === "fertig" ? (
        <div className={`${d.form} ${d.fertig}`} role="status">
          <svg viewBox="0 0 48 48" width="56" height="56" fill="none" aria-hidden><circle cx="24" cy="24" r="23" /><path d="m15 24.8 6.2 6.2L33.4 18" /></svg>
          <h3>{t("site.kf.danke")}</h3><p>{t("site.kf.dankeText")}</p>
        </div>
      ) : (
        <form className={d.form} onSubmit={senden} noValidate>
          <fieldset><legend>{t("site.kontakt.anliegenH2")}</legend>{THEMEN.map((x) => <button key={x} type="button" aria-pressed={x === thema} onClick={() => { setThema(x); setHinweis(""); }}>{name(x)}</button>)}</fieldset>
          <p className={s.dazu} key={thema}>{thema === "support" ? t("site.kf.supportP") : t(`site.kontakt.a.${thema}.text`)}</p>
          <label className={d.feld}><textarea rows={4} maxLength={1000} placeholder=" " value={wert.text} onChange={an("text")} /><span>{t(pflicht ? "site.kf.textPflicht" : "site.kf.text")}</span></label>
          <div className={d.zwei}>
            <label className={d.feld}><input autoComplete="name" maxLength={80} placeholder=" " value={wert.name} onChange={an("name")} /><span>{t("site.kf.name")}</span></label>
            <label className={d.feld}><input autoComplete="organization" maxLength={80} placeholder=" " value={wert.firma} onChange={an("firma")} /><span>{t("site.kf.firma")}</span></label>
          </div>
          <label className={d.feld}><input autoComplete="email" inputMode="email" autoCapitalize="none" maxLength={120} placeholder=" " value={wert.kontakt} onChange={an("kontakt")} /><span>{t("site.kf.kontakt")}</span></label>
          <p className={d.hinweis} role="alert">{hinweis}</p>
          <div className={d.unten}><button type="submit" disabled={stand === "sendet"}>{stand === "sendet" ? t("site.kf.sendet") : t("site.kf.senden")}</button><small>{t("site.kf.klein")}</small></div>
        </form>
      )}
    </div>
  );
}
