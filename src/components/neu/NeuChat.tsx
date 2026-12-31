"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { captureSource } from "@/lib/source";
import { useT } from "@/lib/i18n/client";
import { NelloBild, NelloDenkt, NelloFigur } from "./NelloFigur";
import NelloSeide from "./NelloSeide";
import { faqNeu, nelloAntwort } from "./nello-wissen";
import s from "./chat.module.css";

/**
 * Chat mit Nello auf den Entwurfsseiten /neu (Stefan, 30.12.2026, 23 Uhr). Ersetzt dort den bisherigen Website-Chat mit den Gesichtern.
 * Ein Klick auf Nello unten rechts lässt eine schwebende Karte aufsteigen. Am Handy steht sie unten, wächst mit dem Gespräch und sitzt beim Tippen genau über der Tastatur (Stefan, 31.12.2026). Bis zu fünf Fragen beantwortet Nello aus den Angaben der Website
 * (nello-wissen.ts, feste Antworten, kein Sprachmodell). Danach, oder wenn er nichts Passendes hat, übernimmt der Support:
 * Name und Kontakt gehen wie bisher an /api/leads. Kostenlos starten, Demo und Erstgespräch sind jederzeit erreichbar.
 */
const GRENZE = 5;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const kontaktOk = (v: string) => EMAIL_RE.test(v.trim()) || v.replace(/\D/g, "").length >= 6;

const TEXTE = {
  de: { hallo: "Hallo, ich bin Nello.", feld: "Frag Nello", sucht: "Schaut nach", rest: "Noch {n} von 5 Fragen", nichts: "Dazu habe ich keine fertige Antwort. Ich gebe deine Frage gern an den Support weiter.", voll: "Ab hier übernimmt der Support persönlich.", support: "Mit dem Support sprechen", termin: "Erstgespräch buchen", demo: "Demo ansehen" },
  en: { hallo: "Hi, I'm Nello.", feld: "Ask Nello", sucht: "Looking it up", rest: "{n} of 5 questions left", nichts: "I don't have a ready answer for that. I'm happy to pass your question on to support.", voll: "From here, support takes over in person.", support: "Talk to support", termin: "Book a first call", demo: "View the demo" },
  pl: { hallo: "Cześć, jestem Nello.", feld: "Zapytaj Nello", sucht: "Sprawdza", rest: "Zostało {n} z 5 pytań", nichts: "Nie mam na to gotowej odpowiedzi. Chętnie przekażę pytanie do wsparcia.", voll: "Dalej zajmie się tym osobiście wsparcie.", support: "Porozmawiaj ze wsparciem", termin: "Umów pierwszą rozmowę", demo: "Zobacz demo" },
  ru: { hallo: "Привет, я Nello.", feld: "Спроси Nello", sucht: "Смотрит", rest: "Осталось {n} из 5 вопросов", nichts: "У меня нет готового ответа. С радостью передам вопрос в поддержку.", voll: "Дальше лично подключится поддержка.", support: "Написать в поддержку", termin: "Записаться на первый разговор", demo: "Посмотреть демо" },
} as const;

type Blase = { id: number; von: "nello" | "du"; text: string };
type Schritt = "fragen" | "name" | "kontakt" | "senden" | "fertig";
type Thema = "frage" | "support" | "erstgespraech";

const Pfeil = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" /></svg>;

/** Nellos Antwort kommt Wort für Wort, ruhig und ohne Kasten. Vorlesegeräte bekommen den ganzen Satz auf einmal. */
const Worte = ({ text }: { text: string }) => <><span className={s.still}>{text}</span><span aria-hidden>{text.replace(/(\d) (?=[€%])/g, "$1\u00a0").split(" ").map((w, i) => <i key={i} style={{ animationDelay: `${i * 34}ms` }}>{w} </i>)}</span></>;

export default function NeuChat() {
  const { t, lang } = useT();
  const x = TEXTE[(lang as keyof typeof TEXTE)] ?? TEXTE.de;
  const [offen, setOffen] = useState(false);
  useEffect(() => { const auf = () => setOffen(true); window.addEventListener("neu-chat", auf); return () => window.removeEventListener("neu-chat", auf); }, []); // andere Stellen der Seite öffnen den Chat (Docs)
  const [blasen, setBlasen] = useState<Blase[]>([]);
  const [denkt, setDenkt] = useState(false);
  const [schritt, setSchritt] = useState<Schritt>("fragen");
  const [thema, setThema] = useState<Thema>("frage");
  const [entwurf, setEntwurf] = useState("");
  const [name, setName] = useState("");
  const [hinweis, setHinweis] = useState("");
  const nr = useRef(0), feld = useRef<HTMLInputElement>(null), karte = useRef<HTMLElement>(null), lauf = useRef<HTMLDivElement>(null), uhr = useRef(0);
  const fragen = blasen.filter((b) => b.von === "du" && b.id < 1000).length; // nur echte Fragen zählen, nicht Name und Kontakt
  const dazu = (von: Blase["von"], text: string, zaehlt = true) => setBlasen((b) => [...b, { id: zaehlt ? ++nr.current : 1000 + ++nr.current, von, text }]);

  // Mit der Maus steht der Strich gleich im Feld. Am Handy geht die Tastatur erst auf, wenn man selbst ins Feld tippt oder schon im Gespräch ist.
  useEffect(() => { if (offen && (schritt !== "fragen" || window.matchMedia("(pointer: fine)").matches)) feld.current?.focus({ preventScroll: true }); }, [offen, schritt]);
  useEffect(() => { lauf.current?.scrollTo({ top: lauf.current.scrollHeight, behavior: "smooth" }); }, [blasen, denkt, schritt]);
  useEffect(() => {
    if (!offen) return;
    const taste = (e: KeyboardEvent) => { if (e.key === "Escape") setOffen(false); };
    window.addEventListener("keydown", taste);
    return () => window.removeEventListener("keydown", taste);
  }, [offen]);
  // Am Handy steht die Karte im sichtbaren Bereich: geht die Tastatur auf, rückt die Eingabezeile mit nach oben und bleibt direkt darüber.
  useEffect(() => {
    const v = window.visualViewport, el = karte.current;
    if (!offen || !v || !el) return;
    // In einem Rahmen (Vorschau) meldet das iPhone die Tastatur nicht. Dann gilt beim Tippen ihre übliche Höhe.
    const imRahmen = window.self !== window.top && window.matchMedia("(pointer: coarse)").matches;
    let spaeter = 0;
    const mass = () => {
      const tippt = document.activeElement === feld.current, gemeldet = Math.max(0, window.innerHeight - v.height - v.offsetTop);
      const unten = gemeldet > 80 ? gemeldet : tippt && imRahmen ? Math.round(window.screen.height * 0.36) : 0;
      el.style.setProperty("--unten", `${unten}px`);
      el.style.setProperty("--hoch", `${gemeldet > 80 ? v.height : window.innerHeight - unten}px`);
      el.toggleAttribute("data-tippt", tippt && unten > 0);
      lauf.current?.scrollTo({ top: lauf.current.scrollHeight });
    };
    const gleich = () => { window.clearTimeout(spaeter); spaeter = window.setTimeout(mass, 60); };
    mass(); v.addEventListener("resize", mass); v.addEventListener("scroll", mass); el.addEventListener("focusin", gleich); el.addEventListener("focusout", gleich);
    return () => { window.clearTimeout(spaeter); v.removeEventListener("resize", mass); v.removeEventListener("scroll", mass); el.removeEventListener("focusin", gleich); el.removeEventListener("focusout", gleich); };
  }, [offen]);
  useEffect(() => () => window.clearTimeout(uhr.current), []);
  // Nello antwortet: solange seine Worte erscheinen, steht oben neben ihm die blaue Welle. Beim Öffnen winkt er einmal.
  const [antwortet, setAntwortet] = useState(false), [winkt, setWinkt] = useState(false), letzte = blasen.at(-1);
  useEffect(() => {
    if (!letzte || letzte.von !== "nello") { setAntwortet(false); return; }
    setAntwortet(true); const id = window.setTimeout(() => setAntwortet(false), letzte.text.split(" ").length * 34 + 700);
    return () => window.clearTimeout(id);
  }, [letzte]);
  useEffect(() => {
    if (!offen) return;
    let id = window.setTimeout(() => { setWinkt(true); id = window.setTimeout(() => setWinkt(false), 2600); }, 450);
    return () => { window.clearTimeout(id); setWinkt(false); };
  }, [offen]);

  const zumSupport = (th: Thema, satz?: string) => {
    setThema(th); setSchritt("name"); setHinweis(""); setEntwurf("");
    dazu("nello", `${satz ? satz + " " : ""}${t("site.chat.askName")}`, false);
  };
  const frage = (text: string) => {
    dazu("du", text); setEntwurf(""); setDenkt(true);
    const letzte = fragen + 1 >= GRENZE;
    uhr.current = window.setTimeout(() => {
      setDenkt(false);
      const a = nelloAntwort(text);
      dazu("nello", a ?? x.nichts, false);
      if (letzte) uhr.current = window.setTimeout(() => zumSupport("frage", x.voll), 900);
    }, 850);
  };
  const absenden = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = entwurf.trim();
    if (!v || denkt || schritt === "senden") return;
    if (schritt === "fragen") return frage(v);
    if (schritt === "name") { setName(v.slice(0, 80)); dazu("du", v, false); setEntwurf(""); setSchritt("kontakt"); dazu("nello", t("site.chat.askContact", { name: v.split(" ")[0] }), false); return; }
    if (!kontaktOk(v)) { setHinweis(t("site.chat.badContact")); return; }
    setHinweis(""); dazu("du", v, false); setEntwurf(""); setSchritt("senden");
    const notiz = blasen.filter((b) => b.von === "du" && b.id < 1000).map((b) => b.text).join(" / ").slice(0, 900);
    try {
      const res = await fetch("/api/leads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ topic: thema, name, contact: v, page: window.location.pathname, source: captureSource(), lang, ...(notiz ? { booking: { note: notiz } } : {}) }) });
      if (!res.ok) throw new Error("lead");
      setSchritt("fertig"); dazu("nello", t("site.chat.done"), false);
    } catch { dazu("nello", t("site.chat.failed"), false); setSchritt("kontakt"); }
  };

  // Vorschläge: was noch nicht gefragt wurde, höchstens zwei. Sie stehen im Gespräch links, als hätte Nello sie geschrieben (Stefan, 31.12.2026).
  const gefragt = new Set(blasen.map((b) => b.text)), leer = blasen.length === 0;
  const vorschlaege = faqNeu().filter(([f, a]) => !gefragt.has(f) && !gefragt.has(a)).slice(0, 2).map(([f]) => f);
  const ratlos = schritt === "fragen" && !denkt && blasen.at(-1)?.text === x.nichts;
  const platz = schritt === "name" ? t("site.chat.name") : schritt === "kontakt" || schritt === "senden" ? t("site.chat.contact") : x.feld;
  return (
    <>
      {!offen && <button type="button" className={s.nello} onClick={() => setOffen(true)} aria-label={t("site.chat.open")} aria-haspopup="dialog"><NelloSeide size={60} /></button>}
      {offen && <button type="button" className={s.schleier} onClick={() => setOffen(false)} aria-hidden tabIndex={-1} />}
      {offen && (
        <section ref={karte} className={s.karte} role="dialog" aria-label="Nello" data-leer={leer || undefined}>
          <div className={s.kopf}>
            {!leer && <span className={s.ich} data-spricht={antwortet || undefined}><NelloBild size={44} /><span><NelloSeide size={30} rede={blasen.length} dauer={antwortet ? 60_000 : 0} /></span></span>}
            <button type="button" onClick={() => setOffen(false)} aria-label={t("site.chat.close")}><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button>
          </div>
          <div className={s.lauf} ref={lauf} aria-live="polite">
            {leer && <div className={s.start}><span className={s.gruss}><NelloFigur hoehe={112} winkt={winkt} /><span data-an={winkt || undefined}><NelloSeide size={52} rede={winkt ? 1 : 0} dauer={winkt ? 2400 : 0} /></span></span><h2>{x.hallo}</h2></div>}
            {blasen.map((b) => <p key={b.id} className={b.von === "du" ? s.du : s.er}>{b.von === "du" ? b.text : <Worte text={b.text} />}</p>)}
            {denkt && <div className={s.denkt}><NelloDenkt text={x.sucht} /></div>}
            {((schritt === "fragen" && !denkt) || schritt === "fertig") && (
              <div className={s.vor}>
                {ratlos && <button type="button" onClick={() => zumSupport("frage")}>{x.support}</button>}
                {schritt === "fragen" && vorschlaege.map((f) => <button key={f} type="button" onClick={() => frage(f)}>{f}</button>)}
                {(leer || schritt === "fertig") && <Link prefetch={false} href="/register?von=chat">{t("site.cta.start")}</Link>}
                {(leer || schritt === "fertig") && <Link prefetch={false} href="/demo-start">{x.demo}</Link>}
                {leer && <button type="button" onClick={() => zumSupport("erstgespraech")}>{x.termin}</button>}
              </div>
            )}
          </div>
          <div className={s.fuss}>
            {hinweis ? <small className={s.fehler}>{hinweis}</small> : schritt === "fragen" ? GRENZE - fragen < 2 && <small>{x.rest.replace("{n}", String(GRENZE - fragen))}</small> : schritt !== "fertig" ? <small>{t("site.chat.privacy")}</small> : null}
            {schritt !== "fertig" && (
              <form onSubmit={absenden}>
                <input ref={feld} value={entwurf} onChange={(e) => { setEntwurf(e.target.value); setHinweis(""); }} placeholder={platz} aria-label={platz} maxLength={400} disabled={schritt === "senden"} enterKeyHint="send" autoComplete={schritt === "name" ? "name" : schritt === "kontakt" ? "email" : "off"} />
                <button type="submit" aria-label={t("site.chat.send")} disabled={!entwurf.trim() || denkt || schritt === "senden"}><Pfeil /></button>
              </form>
            )}
          </div>
        </section>
      )}
    </>
  );
}
