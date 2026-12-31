"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { WhatsApp } from "./Zeichen";
import Iphone from "@/components/site/Iphone";
import SiteIcon from "@/components/site/SiteIcon";
import { useT } from "@/lib/i18n/client";
import { captureSource } from "@/lib/source";
import { KONTAKT_MAIL, WHATSAPP_NUMMER } from "@/lib/kontakt";
import NelloSeide from "./NelloSeide";
import seite from "./seite.module.css";
import s from "./docs.module.css";

/**
 * Docs-Start im Entwurf /neu (Stefan, 31.12.2026: „wie stundello.com/docs, nur moderner", nachts: „ausbauen"): Frage als Überschrift, ein weißes Suchfeld, das sofort filtert, darunter häufige Wörter;
 * die Kollektionen als weiße Karten auf Grau mit ihren Artikeln zum direkten Anklicken; drei oft gelesene Artikel mit dem passenden Bildschirm der App; am Ende die Support-Anfrage. Inhalt und Ziele sind die der bestehenden Docs (lib/docs.ts); die Artikel selbst bleiben die alten Seiten.
 * Die Anfrage geht an dieselbe Stelle wie Chat und Kontaktformular (/api/leads, Anliegen „support").
 */
export type DocsGruppe = { id: string; titel: string; satz: string; seiten: { slug: string; titel: string; satz: string; /** ganzer Text, klein geschrieben, für die Suche */ text: string }[] };
const ICO: Record<string, string> = { start: "home", umzug: "dokumente", alltag: "aufgaben", planung: "kalender", marktplatz: "objekte", betrieb: "team", technik: "schluessel", hilfe: "glocke" };
const OFT: [string, string][] = [["erste-schritte", "heute"], ["schicht-starten", "schicht"], ["plaene-mit-aven", "nello"]];
const WORTE = ["Schicht", "Standort", "Code", "Stundenzettel", "Excel"];
const THEMEN = ["Anmeldung", "Schicht und Standort", "Plan und Team", "Rechnung und Tarif", "Etwas anderes"];
const erreichbar = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || (/^[\d\s+()/-]+$/.test(v) && v.replace(/\D/g, "").length >= 7);

/** Support-Anfrage: links Nello und die schnellen Wege, rechts das weiße Formular, beides auf einer grauen Karte. */
function Support({ gesucht }: { gesucht: string }) {
  const { t } = useT();
  const [thema, setThema] = useState(THEMEN[0]);
  const [name, setName] = useState("");
  const [kontakt, setKontakt] = useState("");
  const [text, setText] = useState("");
  const [stand, setStand] = useState<"" | "sendet" | "fertig">("");
  const [hinweis, setHinweis] = useState("");
  const senden = async (e: FormEvent) => {
    e.preventDefault();
    if (stand) return;
    if (!text.trim()) return setHinweis("Schreib kurz, was los ist.");
    if (!name.trim()) return setHinweis(t("site.kf.fehltName"));
    if (!erreichbar(kontakt.trim())) return setHinweis(t("site.chat.badContact"));
    setHinweis(""); setStand("sendet");
    const note = `${thema}: ${text.trim()}${gesucht ? `\nGesucht: ${gesucht}` : ""}`;
    const r = await fetch("/api/leads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ topic: "support", name: name.trim(), contact: kontakt.trim(), page: window.location.pathname, source: captureSource(), booking: { note } }) }).catch(() => null);
    if (r?.ok) setStand("fertig"); else { setStand(""); setHinweis(t("site.chat.failed")); }
  };
  return (
    <section className={s.support} id="support" aria-labelledby="docs-support">
      <div className={s.frage}>
        <span className={s.nello} aria-hidden><NelloSeide size={92} /></span>
        <div>
          <h2 id="docs-support">Nichts gefunden? Schreib uns.</h2>
          <p>Deine Anfrage liest ein Mensch. Nello hilft dir in der Zwischenzeit weiter.</p>
        </div>
        <div className={s.wege}>
          <button type="button" onClick={() => window.dispatchEvent(new Event("neu-chat"))}><SiteIcon name="chat" size={34} flach />Nello fragen</button>
          <a href={`https://wa.me/${WHATSAPP_NUMMER}`} target="_blank" rel="noopener noreferrer"><WhatsApp size={24} />&nbsp;WhatsApp</a>
          <a href={`mailto:${KONTAKT_MAIL}`}><SiteIcon name="formular" size={34} flach />{KONTAKT_MAIL}</a>
        </div>
      </div>
      {stand === "fertig" ? (
        <div className={`${s.form} ${s.fertig}`} role="status">
          <svg viewBox="0 0 48 48" width="56" height="56" fill="none" aria-hidden><circle cx="24" cy="24" r="23" /><path d="m15 24.8 6.2 6.2L33.4 18" /></svg>
          <h3>{t("site.kf.danke")}</h3>
          <p>{t("site.kf.dankeText")}</p>
        </div>
      ) : (
        <form className={s.form} onSubmit={senden} noValidate>
          <fieldset><legend>Worum geht es?</legend>{THEMEN.map((x) => <button key={x} type="button" aria-pressed={x === thema} onClick={() => setThema(x)}>{x}</button>)}</fieldset>
          <label className={s.feld}><textarea rows={4} maxLength={1000} placeholder=" " value={text} onChange={(e) => { setText(e.target.value); setHinweis(""); }} /><span>Was ist los?</span></label>
          <div className={s.zwei}>
            <label className={s.feld}><input autoComplete="name" maxLength={80} placeholder=" " value={name} onChange={(e) => { setName(e.target.value); setHinweis(""); }} /><span>{t("site.kf.name")}</span></label>
            <label className={s.feld}><input autoComplete="email" inputMode="email" autoCapitalize="none" maxLength={120} placeholder=" " value={kontakt} onChange={(e) => { setKontakt(e.target.value); setHinweis(""); }} /><span>{t("site.kf.kontakt")}</span></label>
          </div>
          <p className={s.hinweis} role="alert">{hinweis}</p>
          <div className={s.unten}><button type="submit" disabled={stand === "sendet"}>{stand === "sendet" ? t("site.kf.sendet") : t("site.kf.senden")}</button><small>{t("site.kf.klein")}</small></div>
        </form>
      )}
    </section>
  );
}

/** Die Support-Anfrage allein, für das Ende von Artikeln und Kollektionen. */
export function Hilfe() {
  return <section className={`${s.docs} ${s.nur}`}><div className={s.innen}><Support gesucht="" /></div></section>;
}

export default function NeuDocs({ gruppen }: { gruppen: DocsGruppe[] }) {
  const [q, setQ] = useState("");
  const alle = useMemo(() => gruppen.flatMap((g) => g.seiten.map((p) => ({ ...p, gruppe: g.titel }))), [gruppen]);
  const wort = q.trim().toLowerCase();
  const treffer = wort ? alle.filter((p) => `${p.titel} ${p.satz} ${p.gruppe} ${p.text}`.toLowerCase().includes(wort)).slice(0, 12) : [];
  const oft = OFT.flatMap(([x, bild]) => { const p = alle.find((a) => a.slug === x); return p ? [{ ...p, bild }] : []; });
  return (
    <section className={s.docs}>
      <div className={s.kopf}>
        <h1>Wie können wir helfen?</h1>
        <p>{alle.length} Artikel in {gruppen.length} Kollektionen</p>
        <label className={s.suche}>
          <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden><circle cx="9" cy="9" r="5.5" /><path d="m13.2 13.2 3.3 3.3" /></svg>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nach Artikeln suchen" aria-label="Nach Artikeln suchen" autoComplete="off" />
        </label>
        <div className={s.worte}>{WORTE.map((w) => <button key={w} type="button" aria-pressed={wort === w.toLowerCase()} onClick={() => setQ(wort === w.toLowerCase() ? "" : w)}>{w}</button>)}</div>
      </div>
      {wort ? (
        <div className={s.grau}><div className={s.innen}>
          <h2>{treffer.length === 0 ? "Dazu gibt es noch keinen Artikel" : treffer.length === 1 ? "1 Artikel" : `${treffer.length} Artikel`}</h2>
          {treffer.length > 0 ? (
            <div className={s.zeilen}>{treffer.map((p) => <Link key={p.slug} prefetch={false} href={`/docs/${p.slug}`}><span><b>{p.titel}</b><small>{p.satz}</small></span><em>{p.gruppe}</em></Link>)}</div>
          ) : <p className={s.leer}>Versuch ein anderes Wort oder schreib uns direkt hier drunter.</p>}
        </div></div>
      ) : (
        <>
          <div className={s.grau}><div className={s.innen}>
            <h2>Alle Kollektionen</h2>
            <div className={s.karten}>
              {gruppen.map((g) => (
                <article key={g.id}>
                  <Link prefetch={false} href={`/docs/kollektion/${g.id}`} className={s.titel}>
                    <h3>{g.titel}</h3>
                    <i className={seite.zeichen} aria-hidden>{ICO[g.id] ? <SiteIcon name={ICO[g.id]} size={30} flach /> : <NelloSeide size={30} />}</i>
                    <p>{g.satz}</p>
                  </Link>
                  <ul>{g.seiten.slice(0, 4).map((p) => <li key={p.slug}><Link prefetch={false} href={`/docs/${p.slug}`}>{p.titel}</Link></li>)}</ul>
                </article>
              ))}
            </div>
          </div></div>
          <div className={s.innen}>
            <h2>Oft gelesen</h2>
            <div className={s.oft}>
              {oft.map((p) => (
                <Link key={p.slug} prefetch={false} href={`/docs/${p.slug}`}>
                  <h3>{p.titel}</h3>
                  <p>{p.satz}</p>
                  <div aria-hidden><Iphone src={`/media/neu/app/handy-${p.bild}.webp?v=5`} /></div>
                </Link>
              ))}
            </div>
          </div>
        </>
      )}
      <div className={s.innen}><Support gesucht={wort ? q.trim() : ""} /></div>
    </section>
  );
}
