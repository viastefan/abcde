"use client";

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type HTMLAttributes } from "react";
import { captureSource } from "@/lib/source";
import { KONTAKT_MAIL, WHATSAPP_NUMMER } from "@/lib/kontakt";
import { useT } from "@/lib/i18n/client";
import Gesicht, { LEUTE, TEAM, useDa } from "./Gesicht";
import { Brief, WhatsApp } from "./Zeichen";
import Ziffern from "./Ziffern";
import s from "./gruss.module.css";

const THEMEN = ["erstgespraech", "wechsel-check", "app-testen", "frage", "support"] as const;
type Thema = (typeof THEMEN)[number];
type Wert = { text: string; name: string; kontakt: string; firma: string };
const useSicher = typeof window === "undefined" ? useEffect : useLayoutEffect;
/** E-Mail oder Nummer; die Regel für Nummern ist dieselbe wie auf dem Server (lib/leads.ts). */
const erreichbar = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || (/^[+(\s]*\d[\d\s()./-]{4,}$/.test(v) && /^.{6,15}$/.test(v.replace(/\D/g, "")));
/** Der Satz zum Ausfüllen: Stücke um die Felder herum. */
const SATZ: Record<string, [string, string, string, string]> = {
  de: ["Hallo, ich bin", "von", "Ihr erreicht mich unter", "Uhrzeit bei uns in Bayern"],
  en: ["Hello, I'm", "from", "You can reach me at", "Our time in Bavaria"],
  ru: ["Здравствуйте, меня зовут", "из", "Со мной можно связаться:", "Время у нас в Баварии"],
  pl: ["Cześć, jestem", "z firmy", "Kontakt do mnie:", "Godzina u nas w Bawarii"],
};
const zeit = () => new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(new Date());

/** Feld mitten im Satz: wächst mit dem Text; der Hinweis rutscht beim Schreiben klein nach oben links. */
function Luecke({ v, h, setzen, ...rest }: { v: string; h: string; setzen: (v: string) => void } & Omit<HTMLAttributes<HTMLInputElement>, "onChange"> & { autoComplete?: string; maxLength?: number; type?: string }) {
  return <label className={s.luecke} data-voll={v ? true : undefined}><i aria-hidden>{v || h}</i><input {...rest} size={1} placeholder=" " value={v} onChange={(e) => setzen(e.target.value)} /><span>{h}</span></label>;
}

/**
 * Kontakt (Stefan, 31.12.2026: „ultra modern, sodass man nur noch wow denkt"): die Uhr bei uns, groß auf ruhigem Grau, daneben die zwei Menschen klein und jeder für sich; darunter ein Brief, den man als Satz ausfüllt.
 * Beim Senden faltet er sich und fliegt los. Die Anfrage geht wie bisher an /api/leads. `?thema=` wählt das Anliegen vor.
 */
export default function Kontakt() {
  const { t, lang } = useT(), da = useDa(), satz = SATZ[lang] ?? SATZ.de;
  const [uhr, setUhr] = useState("06:02");
  const [thema, setThema] = useState<Thema>("erstgespraech");
  const [wert, setWert] = useState<Wert>({ text: "", name: "", kontakt: "", firma: "" });
  const [stand, setStand] = useState<"" | "sendet" | "fertig">(""), [hinweis, setHinweis] = useState("");
  useEffect(() => { const x = new URLSearchParams(location.search).get("thema"); if (x && (THEMEN as readonly string[]).includes(x)) setThema(x as Thema); const a = setTimeout(() => setUhr(zeit()), 500), w = setInterval(() => setUhr(zeit()), 5000); return () => { clearTimeout(a); clearInterval(w); }; }, []);
  const an = (k: keyof Wert) => (v: string) => { setWert((w) => ({ ...w, [k]: v })); setHinweis(""); };
  const pflicht = thema === "frage" || thema === "support";
  const senden = async (e: FormEvent) => {
    e.preventDefault();
    if (stand) return;
    if (!wert.name.trim()) return setHinweis(t("site.kf.fehltName"));
    if (!erreichbar(wert.kontakt.trim())) return setHinweis(t("site.chat.badContact"));
    if (pflicht && !wert.text.trim()) return setHinweis(t("site.kf.fehltText"));
    setHinweis(""); setStand("sendet");
    const r = await fetch("/api/leads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ topic: thema, name: wert.name.trim(), contact: wert.kontakt.trim(), page: window.location.pathname, source: captureSource(), lang, booking: { ...(wert.firma.trim() ? { company: wert.firma.trim() } : {}), ...(wert.text.trim() ? { note: wert.text.trim() } : {}) } }) }).catch(() => null);
    if (r?.ok) setStand("fertig"); else { setStand(""); setHinweis(t("site.chat.failed")); }
  };
  // Der blaue Tropfen gleitet zum gewählten Anliegen.
  const wahl = useRef<HTMLDivElement>(null), tropfen = useRef<HTMLElement>(null);
  useSicher(() => {
    const f = wahl.current, u = tropfen.current;
    if (!f || !u) return;
    const setzen = () => { const b = f.querySelector<HTMLElement>("[aria-pressed=true]"); if (b) Object.assign(u.style, { width: `${b.offsetWidth}px`, height: `${b.offsetHeight}px`, transform: `translate(${b.offsetLeft}px, ${b.offsetTop}px)`, opacity: "1" }); };
    // am Handy stehen die Anliegen in einer Zeile: das gewählte rückt in die Mitte
    const b = f.querySelector<HTMLElement>("[aria-pressed=true]"); if (b && f.scrollWidth > f.clientWidth) f.scrollTo({ left: b.offsetLeft - (f.clientWidth - b.offsetWidth) / 2, behavior: "smooth" });
    setzen(); const o = new ResizeObserver(setzen); o.observe(f); return () => o.disconnect();
  }, [thema, lang, stand]);
  const name = (x: Thema) => t(x === "support" ? "site.kf.support" : `site.kontakt.a.${x}.title`), fertig = stand === "fertig";
  return (
    <div className={s.buehne} data-fertig={fertig || undefined}>
      <div className={s.uhr}><Ziffern wert={uhr} /><small>{satz[3]}</small></div>
      <div className={s.wege}>
        {LEUTE.map((w) => (
          <button key={w} type="button" title={t("site.kf.schreiben")} onClick={() => window.dispatchEvent(new CustomEvent("neu-chat", { detail: { wer: w } }))}><Gesicht wer={w} size={44} punkt={da} /><span><b>{TEAM[w].vor}</b>{t(`site.kf.r.${w}`)}</span></button>
        ))}
        <a href={`https://wa.me/${WHATSAPP_NUMMER}`} target="_blank" rel="noopener noreferrer"><i><WhatsApp /></i><span><b>WhatsApp</b>{t("site.kf.schreiben")}</span></a>
        <a href={`mailto:${KONTAKT_MAIL}`}><i><Brief /></i><span><b>E-Mail</b>{KONTAKT_MAIL}</span></a>
      </div>
      <div className={s.danke} role="status" aria-hidden={!fertig}>{fertig && <><h3>{t("site.kf.danke")}</h3><p>{t("site.kf.dankeText")}</p></>}</div>
      <form className={s.brief} onSubmit={senden} noValidate inert={fertig}>
        <fieldset><legend className="sr-only">{t("site.kontakt.anliegenH2")}</legend><div ref={wahl}><i ref={tropfen} aria-hidden />{THEMEN.map((x) => <button key={x} type="button" aria-pressed={x === thema} onClick={() => { setThema(x); setHinweis(""); }}>{name(x)}</button>)}</div></fieldset>
        <div className={s.satz}>
          {satz[0]} <Luecke v={wert.name} h={t("site.kf.name")} setzen={an("name")} autoComplete="name" maxLength={80} /> {satz[1]} <span className={s.paar}><Luecke v={wert.firma} h={t("site.kf.firma")} setzen={an("firma")} autoComplete="organization" maxLength={80} />.</span>{" "}
          {satz[2]} <span className={s.paar}><Luecke v={wert.kontakt} h={t("site.kf.kontakt")} setzen={an("kontakt")} autoComplete="email" inputMode="email" autoCapitalize="none" maxLength={120} />.</span>
        </div>
        <div className={s.unten}>
          <label className={s.text}><textarea rows={2} maxLength={1000} placeholder=" " value={wert.text} onChange={(e) => an("text")(e.target.value)} /><span>{t(pflicht ? "site.kf.textPflicht" : "site.kf.text")}</span></label>
          <button type="submit" disabled={stand === "sendet"}>{stand === "sendet" ? t("site.kf.sendet") : t("site.kf.senden")}<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" /></svg></button>
        </div>
        <p className={s.hinweis} role="alert" data-fehler={hinweis ? true : undefined}>{hinweis || (thema === "support" ? t("site.kf.supportP") : t(`site.kontakt.a.${thema}.text`))} {!hinweis && t("site.kf.klein")}</p>
      </form>
    </div>
  );
}
