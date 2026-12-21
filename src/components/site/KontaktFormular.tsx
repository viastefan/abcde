"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { captureSource } from "@/lib/source";

const THEMEN = ["erstgespraech", "frage", "wechsel-check", "team-firma", "app-testen"] as const;
const TEAM = ["1-5", "6-20", "21-50", "50+"] as const;
const gueltig = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || v.replace(/[^\d]/g, "").length >= 7;

/**
 * Kontaktformular (Stefan, 19.12.2026): ruhig und modern wie bei Forma SI. Geht an dieselbe
 * Stelle wie der Chat (/api/leads), Bestätigung ohne Kreis um den Haken.
 * Felder seit 21.12.2026: Beschriftung steht im Feld und wandert beim Tippen klein nach oben
 * (Stefan: nie mehr Label über dem Feld), Felder breit und hoch, Fokus in Stundello-Blau.
 */
export default function KontaktFormular() {
  const { t } = useT();
  const [thema, setThema] = useState<(typeof THEMEN)[number]>("erstgespraech");
  const [team, setTeam] = useState("");
  const [name, setName] = useState("");
  const [firma, setFirma] = useState("");
  const [kontakt, setKontakt] = useState("");
  const [text, setText] = useState("");
  const [stand, setStand] = useState<"" | "sendet" | "fertig" | "fehler">("");
  const [hinweis, setHinweis] = useState("");

  const senden = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setHinweis(t("site.kf.fehltName"));
    if (!gueltig(kontakt.trim())) return setHinweis(t("site.chat.badContact"));
    setHinweis(""); setStand("sendet");
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: thema, name: name.trim(), contact: kontakt.trim(), page: window.location.pathname, source: captureSource(), booking: { company: firma.trim(), team, note: text.trim() } }),
      });
      if (!res.ok) throw new Error("lead");
      setStand("fertig");
    } catch { setStand("fehler"); }
  };

  if (stand === "fertig") {
    return (
      <div className="kf kf-fertig" role="status">
        <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4.5 12.5l5 5 10-11" /></svg>
        <h2>{t("site.kf.danke")}</h2>
        <p>{t("site.kf.dankeText")}</p>
      </div>
    );
  }
  return (
    <form className="kf" onSubmit={senden} noValidate>
      <h2>{t("site.kf.h2")}</h2>
      <fieldset className="kf-wahl">
        <legend>{t("site.kontakt.anliegenH2")}</legend>
        <div>{THEMEN.map((id) => <button key={id} type="button" aria-pressed={thema === id} onClick={() => setThema(id)}>{t(`site.chat.topic.${id}`)}</button>)}</div>
      </fieldset>
      <div className="kf-zwei">
        <label className="kf-feld"><input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} placeholder=" " aria-label={t("site.kf.name")} /><span className="kf-label">{t("site.kf.name")}</span></label>
        <label className="kf-feld"><input value={firma} onChange={(e) => setFirma(e.target.value)} autoComplete="organization" maxLength={80} placeholder=" " aria-label={t("site.kf.firma")} /><span className="kf-label">{t("site.kf.firma")}</span></label>
      </div>
      <label className="kf-feld"><input value={kontakt} onChange={(e) => setKontakt(e.target.value)} autoComplete="email" inputMode="email" maxLength={120} placeholder=" " aria-label={t("site.kf.kontakt")} /><span className="kf-label">{t("site.kf.kontakt")}</span></label>
      <fieldset className="kf-wahl">
        <legend>{t("site.kf.team")}</legend>
        <div>{TEAM.map((id) => <button key={id} type="button" aria-pressed={team === id} onClick={() => setTeam(team === id ? "" : id)}>{id}</button>)}</div>
      </fieldset>
      <label className="kf-feld kf-feld--text"><textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={1200} placeholder=" " aria-label={t("site.kf.text")} /><span className="kf-label">{t("site.kf.text")}</span></label>
      {(hinweis || stand === "fehler") && <p className="kf-hinweis" role="alert">{hinweis || t("site.chat.failed")}</p>}
      <div className="kf-fuss">
        <button type="submit" className="kf-senden" disabled={stand === "sendet"}>{stand === "sendet" ? t("site.kf.sendet") : t("site.kf.senden")}</button>
        <small>{t("site.kf.klein")}</small>
      </div>
    </form>
  );
}
