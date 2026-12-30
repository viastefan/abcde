"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { captureSource } from "@/lib/source";
import { useT } from "@/lib/i18n/client";
import NelloSeide from "./NelloSeide";
import { faqNeu, nelloAntwort } from "./nello-wissen";
import s from "./chat.module.css";

/**
 * Chat mit Nello auf den Entwurfsseiten /neu (Stefan, 30.12.2026, 23 Uhr). Ersetzt dort den bisherigen Website-Chat mit den Gesichtern.
 * Ein Klick auf Nello unten rechts lässt eine schwebende Karte aufsteigen. Bis zu fünf Fragen beantwortet Nello aus den Angaben der Website
 * (nello-wissen.ts, feste Antworten, kein Sprachmodell). Danach, oder wenn er nichts Passendes hat, übernimmt der Support:
 * Name und Kontakt gehen wie bisher an /api/leads. Kostenlos starten, Demo und Erstgespräch sind jederzeit erreichbar.
 */
const GRENZE = 5;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const kontaktOk = (v: string) => EMAIL_RE.test(v.trim()) || v.replace(/\D/g, "").length >= 6;

const TEXTE = {
  de: { unter: "Antwortet aus den Angaben dieser Website", hallo: "Hallo, ich bin Nello. Frag mich etwas zu Stundello.", feld: "Deine Frage", rest: "Noch {n} von 5 Fragen", nichts: "Dazu habe ich keine fertige Antwort. Ich gebe deine Frage gern an den Support weiter.", voll: "Ab hier übernimmt der Support persönlich.", support: "Mit dem Support sprechen", termin: "Erstgespräch buchen", demo: "Demo ansehen" },
  en: { unter: "Answers from what this website says", hallo: "Hi, I'm Nello. Ask me something about Stundello.", feld: "Your question", rest: "{n} of 5 questions left", nichts: "I don't have a ready answer for that. I'm happy to pass your question on to support.", voll: "From here, support takes over in person.", support: "Talk to support", termin: "Book a first call", demo: "View the demo" },
  pl: { unter: "Odpowiada na podstawie treści tej strony", hallo: "Cześć, jestem Nello. Zapytaj mnie o Stundello.", feld: "Twoje pytanie", rest: "Zostało {n} z 5 pytań", nichts: "Nie mam na to gotowej odpowiedzi. Chętnie przekażę pytanie do wsparcia.", voll: "Dalej zajmie się tym osobiście wsparcie.", support: "Porozmawiaj ze wsparciem", termin: "Umów pierwszą rozmowę", demo: "Zobacz demo" },
  ru: { unter: "Отвечает по материалам этого сайта", hallo: "Привет, я Nello. Спроси меня о Stundello.", feld: "Твой вопрос", rest: "Осталось {n} из 5 вопросов", nichts: "У меня нет готового ответа. С радостью передам вопрос в поддержку.", voll: "Дальше лично подключится поддержка.", support: "Написать в поддержку", termin: "Записаться на первый разговор", demo: "Посмотреть демо" },
} as const;

type Blase = { id: number; von: "nello" | "du"; text: string };
type Schritt = "fragen" | "name" | "kontakt" | "senden" | "fertig";
type Thema = "frage" | "support" | "erstgespraech";

const Pfeil = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" /></svg>;

export default function NeuChat() {
  const { t, lang } = useT();
  const x = TEXTE[(lang as keyof typeof TEXTE)] ?? TEXTE.de;
  const [offen, setOffen] = useState(false);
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

  useEffect(() => { if (offen) feld.current?.focus({ preventScroll: true }); }, [offen, schritt]);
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
    const mass = () => { el.style.setProperty("--vh", `${v.height}px`); el.style.setProperty("--vtop", `${v.offsetTop}px`); lauf.current?.scrollTo({ top: lauf.current.scrollHeight }); };
    mass(); v.addEventListener("resize", mass); v.addEventListener("scroll", mass);
    return () => { v.removeEventListener("resize", mass); v.removeEventListener("scroll", mass); };
  }, [offen]);
  useEffect(() => () => window.clearTimeout(uhr.current), []);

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

  const vorschlaege = faqNeu().slice(0, 3).map(([f]) => f);
  const platz = schritt === "name" ? t("site.chat.name") : schritt === "kontakt" || schritt === "senden" ? t("site.chat.contact") : x.feld;
  return (
    <>
      {!offen && <button type="button" className={s.nello} onClick={() => setOffen(true)} aria-label={t("site.chat.open")} aria-haspopup="dialog"><NelloSeide size={60} /></button>}
      {offen && (
        <section ref={karte} className={s.karte} role="dialog" aria-label="Nello">
          <div className={s.kopf}>
            <NelloSeide size={40} />
            <p><b>Nello</b><small>{x.unter}</small></p>
            <button type="button" onClick={() => setOffen(false)} aria-label={t("site.chat.close")}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button>
          </div>
          <div className={s.lauf} ref={lauf} aria-live="polite">
            <p className={s.er}>{x.hallo}</p>
            {blasen.length === 0 && <div className={s.vor}>{vorschlaege.map((f) => <button key={f} type="button" onClick={() => frage(f)}>{f}</button>)}</div>}
            {(blasen.length === 0 || schritt === "fertig") && (
              <div className={s.wege}>
                <Link prefetch={false} href="/neu/login" className={s.start}>{t("site.cta.start")}</Link>
                <Link prefetch={false} href="/demo-start">{x.demo}</Link>
                {schritt === "fragen" && <button type="button" onClick={() => zumSupport("erstgespraech")}>{x.termin}</button>}
              </div>
            )}
            {blasen.map((b) => <p key={b.id} className={b.von === "du" ? s.du : s.er}>{b.text}</p>)}
            {denkt && <div className={s.denkt} aria-label="…"><NelloSeide size={24} /><i /><i /><i /></div>}
            {schritt === "fragen" && !denkt && blasen.length > 0 && blasen[blasen.length - 1].text === x.nichts && <div className={s.vor}><button type="button" onClick={() => zumSupport("frage")}>{x.support}</button></div>}
          </div>
          <div className={s.fuss}>
            {schritt !== "fertig" && (
              <form onSubmit={absenden}>
                <input ref={feld} value={entwurf} onChange={(e) => { setEntwurf(e.target.value); setHinweis(""); }} placeholder={platz} aria-label={platz} maxLength={400} disabled={schritt === "senden"} autoComplete={schritt === "name" ? "name" : schritt === "kontakt" ? "email" : "off"} />
                <button type="submit" aria-label={t("site.chat.send")} disabled={!entwurf.trim() || denkt || schritt === "senden"}><Pfeil /></button>
              </form>
            )}
            {hinweis ? <small className={s.fehler}>{hinweis}</small> : schritt === "fragen" ? <small>{x.rest.replace("{n}", String(GRENZE - fragen))}</small> : schritt !== "fertig" ? <small>{t("site.chat.privacy")}</small> : null}
          </div>
        </section>
      )}
    </>
  );
}
