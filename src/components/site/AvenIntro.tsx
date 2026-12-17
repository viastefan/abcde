"use client";

import { useEffect, useRef, useState } from "react";
import Iris from "@/components/Iris";
import BrandLogo, { type BrandId } from "@/components/BrandLogo";
import { useT } from "@/lib/i18n/client";
import { splitLead } from "@/lib/splitLead";

/**
 * Aven, die KI von Stundello (Stefan, 16.12.2026): ein kleiner Slider wie bei "Ein Tag mit Stundello".
 * Drei Schritte mit je eigener Iris (Hört zu, Denkt nach, Fertig), dazu zwei Container:
 * Konnektoren mit den echten Logos und "Sicher mit Stundello". Text immer linksbündig, kein Kasten
 * hinter den Szenen. Alle Texte kommen aus vorhandenen Schlüsseln.
 */
const KI: { id: BrandId; name: string }[] = [
  { id: "claude", name: "Claude" },
  { id: "openai", name: "ChatGPT" },
  { id: "meta", name: "Muse" },
  { id: "cursor", name: "Cursor" },
  { id: "gemini", name: "Gemini" },
];

const OBJ = [
  { n: "Praxis am Stadtpark", img: "/media/aven/obj-praxis.webp", k: "a" },
  { n: "Hotel Alpenblick", img: "/media/aven/obj-hotel.webp", k: "b" },
  { n: "Grundschule Nord", img: "/media/aven/obj-schule.webp", k: "c" },
];

// Streuung der Punkte beim Zerfall der Logos (x, y, Tiefe)
const PUNKTE: [number, number, number][] = [[-30, -22, 10], [28, -26, -8], [-34, 14, -12], [32, 20, 12], [0, -36, 6], [2, 34, -6], [-18, 0, 16], [20, -2, -14], [-8, 22, 4], [10, -14, -4]];

const Haken = () => (
  <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2.5 6.4l2.3 2.3 4.7-5" /></svg>
);

/** Tippt einen Text Buchstabe für Buchstabe, sobald `on` wahr ist (ruhig: sofort fertig). */
function useTyper(text: string, on: boolean, ruhig: boolean, ms = 30) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!on) { setN(0); return; }
    if (ruhig) { setN(text.length); return; }
    setN(0);
    let i = 0;
    const id = window.setInterval(() => { i += 1; setN(i); if (i >= text.length) window.clearInterval(id); }, ms);
    return () => window.clearInterval(id);
  }, [text, on, ruhig, ms]);
  return text.slice(0, n);
}

/** Zeitplan je Szene: Wartezeit (ms) vor dem nächsten Schritt; die letzte Zeit ist das Halten vor der nächsten Szene. */
const PLAN: number[][] = [
  // 0 Zuhören: 1 tippt im Eingabefeld, 2 gesendet, 3 Aven denkt, 4 Antwort
  [300, 1700, 500, 800, 2600],
  // 1 Objekte: 1 Fotos und Text im Feld, 2 gesendet, 3 prüft, 4 angelegt, 5 Haken
  [300, 1500, 500, 900, 900, 2400],
  [300, 900, 1200, 2400],
  // 3 Konnektoren: läuft als Dauerschleife (Umlauf, Kamerafahrt)
  [250, 8000],
  [250, 600, 600, 600, 2600],
];


/** Eingabefeld unten im Film: hier wird getippt, beim Absenden wandert der Text als Nachricht nach oben. */
function Feld({ text, fotos, platzhalter, mitte = false }: { text: string; fotos: boolean; platzhalter: string; mitte?: boolean }) {
  // Wie in der App: leer und beim Tippen steht das Feld mittig, nach dem Absenden rutscht es nach unten.
  const el = useRef<HTMLDivElement>(null);
  const [dy, setDy] = useState(0);
  useEffect(() => {
    const e = el.current; const par = e?.parentElement;
    if (!e || !par) return;
    const m = () => setDy(Math.max(0, (par.clientHeight - e.offsetHeight) / 2));
    m();
    const ro = new ResizeObserver(m);
    ro.observe(par);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={el} className={`fb-comp${mitte ? " is-mid" : ""}`} style={{ transform: mitte ? `translateY(${-dy}px)` : "translateY(0)" }}>
      <span className="fb-comp-in">
        {fotos && (
          <span className="fb-comp-pics">
            {OBJ.map((o) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={o.n} src={o.img} alt="" width={34} height={34} draggable={false} />
            ))}
          </span>
        )}
        <span className={`fb-comp-t${text ? " is-typing" : ""}`}>
          {text || platzhalter}
          {text ? <b className="fb-cur" /> : null}
        </span>
      </span>
      <span className="fb-comp-mic" aria-hidden>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>
      </span>
      <span className={`fb-comp-send${text ? " is-on" : ""}`} aria-hidden>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" /></svg>
      </span>
    </div>
  );
}

export default function AvenIntro({ titel }: { titel?: string } = {}) {
  const { t } = useT();
  const box = useRef<HTMLElement>(null);
  const [sicht, setSicht] = useState(false);
  const [ruhig, setRuhig] = useState(false);
  const [szene, setSzene] = useState(0);
  // Begrüßung (Stefan, 16.12.2026, 23:03): kein Emoji und keine Hand mehr. Das Logo steht groß mittig oben,
  // baut sich auf, zieht sich kurz zusammen und platzt dann kräftig auseinander; danach erscheinen der Satz
  // und darunter das Eingabefeld. 0 wartet, 1 baut auf, 2 lädt, 3 Knall, 4 Satz, 5 Eingabefeld.
  const [hand, setHand] = useState(0);
  const [knall, setKnall] = useState(0);
  const [irisGr, setIrisGr] = useState(250);
  // Logo so groß wie der Bildschirm es zulässt: der Abschnitt (Satz bis Weiter-Punkte) soll immer auf einen Bildschirm passen.
  useEffect(() => {
    const mob = window.matchMedia("(max-width: 699px)").matches;
    const hoch = window.innerHeight;
    setIrisGr(Math.round(Math.max(120, Math.min(mob ? 172 : 250, hoch * (mob ? 0.17 : 0.22)))));
  }, []);
  const gestartet = useRef(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    setRuhig(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setSicht(e.isIntersecting), { threshold: 0.01, rootMargin: "0px 0px 260px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Bilder des Films sofort vorladen, damit die Szenen nicht erst weiß sind.
  useEffect(() => {
    const urls = [...OBJ.map((o) => o.img), "/media/mockups/ki-sagen.webp", "/media/mockups/ki-pruefen.webp", "/media/mockups/ki-fertig.webp"];
    urls.forEach((u) => { const im = new Image(); im.decoding = "async"; im.src = u; });
  }, []);

  useEffect(() => {
    if (!sicht || gestartet.current) return;
    gestartet.current = true;
    if (ruhig) { setHand(5); return; }
    // Timer bewusst nicht aufräumen: sonst bricht ein Neustart des Effekts (z. B. Strict Mode, Sichtwechsel) den Gruß ab.
    window.setTimeout(() => setHand(1), 80);
    window.setTimeout(() => setHand(2), 1500);
    window.setTimeout(() => { setKnall(1); setHand(3); }, 1950);
    window.setTimeout(() => setHand(4), 2700);
    window.setTimeout(() => setHand(5), 3500);
  }, [sicht, ruhig]);

  // Der "Film": Schritt für Schritt, danach die nächste Szene, am Ende wieder von vorn.
  useEffect(() => {
    if (!sicht) return;
    const D = PLAN[szene];
    const id = window.setTimeout(() => {
      if (step < D.length - 1) setStep(step + 1);
      else { setSzene((szene + 1) % PLAN.length); setStep(0); }
    }, ruhig ? 60000 : D[step]);
    return () => window.clearTimeout(id);
  }, [sicht, szene, step, ruhig]);

  const gruss = useTyper(t("site.aven.s.q"), hand >= 5, ruhig, 32);
  const zumFilm = () => {
    const el = box.current?.querySelector<HTMLElement>(".afm");
    if (!el) return;
    setSzene(0); setStep(0); setDir(0);
    el.scrollIntoView({ behavior: ruhig ? "auto" : "smooth", block: "center" });
  };
  const zeige = (n: number) => ruhig || step >= n;
  // Eingabefeld unten: Der Text wird dort getippt, beim Absenden erscheint er oben als Nachricht.
  const tippt = !ruhig && szene === 0 && step === 1;
  const tipptFoto = !ruhig && szene === 1 && step === 1;
  const frage = useTyper(t("site.aven.s.q"), tippt, ruhig, 28);
  const fotoText = useTyper(t("site.aven.s.foto"), tipptFoto, ruhig, 36);
  const antwort = useTyper(t("site.aven.s.r"), szene === 0 && zeige(4), ruhig, 13);
  const feld = szene === 0 ? (tippt ? frage : "") : szene === 1 ? (tipptFoto ? fotoText : "") : "";
  const mitFotos = szene === 1 && !ruhig && step === 1;
  const [dir, setDir] = useState(0);
  const wahl = (i: number) => { setDir(i === szene ? 0 : i > szene ? 1 : -1); setSzene(i); setStep(0); };
  const weiter = (d: number) => wahl((szene + d + PLAN.length) % PLAN.length);
  // Mit Maus ziehen, mit dem Finger wischen oder seitlich am Trackpad scrollen: nächste/vorige Szene.
  const x0 = useRef<number | null>(null);
  const sperre = useRef(0);
  const down = (e: React.PointerEvent) => { x0.current = e.clientX; };
  const up = (e: React.PointerEvent) => {
    if (x0.current === null) return;
    const dx = e.clientX - x0.current; x0.current = null;
    if (Math.abs(dx) > 48) weiter(dx < 0 ? 1 : -1);
  };
  const rad = (e: React.WheelEvent) => {
    if (Math.abs(e.deltaX) < 28 || Math.abs(e.deltaX) < Math.abs(e.deltaY)) return;
    const jetzt = Date.now();
    if (jetzt < sperre.current) return;
    sperre.current = jetzt + 650;
    weiter(e.deltaX > 0 ? 1 : -1);
  };

  return (
    <section ref={box} className={`av${sicht ? " is-sicht" : ""}`} aria-label={titel ? t(titel) : t("site.aven.h1")}>
      <div className="av-in">
        <div className={`av-logo av-p${hand}${knall ? " is-knall" : ""}`} style={{ ["--lg" as string]: `${irisGr}px` }} aria-hidden>
          <span className="av-glow" />
          <span className="av-core"><Iris state="generating" size={irisGr} tone="blau" blast={knall} /></span>
        </div>
        <h2 className="av-h">
          <span className={`av-hallo${hand >= 4 ? " is-da" : ""}`}>{titel ? t(titel) : t("site.aven.h1")}</span>
        </h2>
        <button type="button" className={`av-prompt${hand >= 5 ? " is-da" : ""}`} onClick={zumFilm} aria-label={t("site.aven.s.ph")}>
          <span className={`av-prompt-t${gruss ? " is-typing" : ""}`}>{gruss || t("site.aven.s.ph")}{gruss && gruss.length < t("site.aven.s.q").length ? <b className="fb-cur" /> : null}</span>
          <span className="av-prompt-mic" aria-hidden>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>
          </span>
          <span className={`av-prompt-send${gruss ? " is-on" : ""}`} aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" /></svg>
          </span>
        </button>
      </div>

      <div className="afm">
        <div className={`afm-stage${szene === 0 || szene === 2 ? " has-ph" : ""}${szene === 1 ? " is-col" : ""}${dir ? (dir > 0 ? " from-r" : " from-l") : ""}`} key={`b${szene}`} onPointerDown={down} onPointerUp={up} onPointerCancel={() => { x0.current = null; }} onWheel={rad} aria-hidden>
          {szene === 0 && (
            <>
              <span className={`fb-ph${zeige(2) ? " is-on" : ""}`}><img src="/media/mockups/ki-sagen.webp" alt="" width={300} height={649} draggable={false} /></span>
              <div className="fb-chat">
                <div className="fb-msgs">
                  <div className={`fb fb-me${zeige(2) ? " is-on" : ""}`}>
                    <span className="fb-txt">{t("site.aven.s.q")}</span>
                  </div>
                  <div className={`fb fb-ai${zeige(3) ? " is-on" : ""}`}>
                    <Iris state="idle" size={30} tone="grau" />
                    {step < 4 && !ruhig ? <span className="avs-dots3"><i /><i /><i /></span> : <span className="fb-txt">{antwort}</span>}
                  </div>
                </div>
                <Feld text={feld} fotos={false} platzhalter={t("site.aven.s.ph")} mitte={!ruhig && step < 2} />
              </div>
            </>
          )}
          {szene === 1 && (
            <div className="fb-chat">
              <div className="fb-msgs">
                <div className={`fb fb-me fb-foto${zeige(2) ? " is-on" : ""}`}>
                  <span className="fb-fotos">{OBJ.map((o) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={o.n} src={o.img} alt="" width={64} height={48} draggable={false} />
                  ))}</span>
                  <span className="fb-txt">{t("site.aven.s.foto")}</span>
                </div>
                <div className={`fb fb-ai${zeige(3) ? " is-on" : ""}`}><Iris state="idle" size={30} tone="blau" /><b>{step >= 4 ? t("site.aven.s.angelegt") : t("site.aven.s.chk")}</b>{step < 4 && <span className="avs-spin" />}</div>
                <div className="fb-objs">
                  {OBJ.map((o, n) => (
                    <div key={o.n} className={`fb fb-obj${zeige(4) ? " is-on" : ""}`} style={{ transitionDelay: `${n * 140}ms` }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={o.img} alt="" width={72} height={54} draggable={false} />
                      <span className="fb-obj-t">
                        <b>{o.n}</b>
                        <span className="fb-chips">
                          <em className={step >= 5 || ruhig ? "is-on" : ""} style={{ transitionDelay: `${n * 160}ms` }}><Haken />{t(`site.live.check.${o.k}`)}<i className="fb-lbl" style={{ transitionDelay: `${n * 160 + 420}ms` }}>{o.n}</i></em>
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <Feld text={feld} fotos={mitFotos} platzhalter={t("site.aven.s.ph")} mitte={!ruhig && step < 2} />
            </div>
          )}
          {szene === 2 && (
            <>
              <span className={`fb-ph${zeige(1) ? " is-on" : ""}`}><img src={step >= 3 ? "/media/mockups/ki-fertig.webp" : "/media/mockups/ki-pruefen.webp"} alt="" width={300} height={649} draggable={false} /></span>
              <div className="fb-chat">
                <div className="fb-msgs">
                  <div className={`fb fb-ai fb-wide${zeige(1) ? " is-on" : ""}`}>
                    <Iris state="idle" size={34} tone="violett" />
                    <span className="fb-pl"><b>{t("site.aven.s.pl")}</b><span>{t("site.aven.s.pl2")}</span></span>
                  </div>
                  <div className={`fb fb-btn${zeige(2) ? " is-on" : ""}${step >= 3 ? " is-done" : ""}`}>
                    {step >= 3 ? <><Haken />{t("site.aven.s.done")}</> : t("site.aven.s.ok")}
                  </div>
                </div>
                <Feld text="" fotos={false} platzhalter={t("site.aven.s.ph")} />
              </div>
            </>
          )}
          {szene === 3 && (
            <div className="fb-orb">
              <div className="fb-orb-cam">
                <span className="fb-orb-ai"><Iris flow state="generating" size={170} tone="blau" /></span>
                <div className="fb-orb-ring">
                  {KI.map((k, n) => (
                    <span key={k.id} className="fb-orb-slot" style={{ ["--a" as string]: `${n * 72}deg` }}>
                      <span className="fb-orb-l"><BrandLogo id={k.id} size={38} label={k.name} /></span>
                      {PUNKTE.map((q, d) => <i key={d} className="fb-orb-p" style={{ ["--x" as string]: `${q[0]}px`, ["--y" as string]: `${q[1]}px`, ["--dz" as string]: `${q[2]}px` }} />)}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
          {szene === 4 && (
            <div className="fb-sec4">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className={`fb fb-sc fb-sc${n}${zeige(n) ? " is-on" : ""}`}>
                  <span className="sc-vis" aria-hidden>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/icons3d/bunt/${["freigabe", "rechnung", "team", "wunsch"][n - 1]}.png`} alt="" width={56} height={56} draggable={false} />
                  </span>
                  <b>{t(`site.sec.c${n}.h`)}</b>
                  <span className="sc-p">{t(`site.sec.c${n}.p`)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <p className="afm-cap" key={`c${szene}`}>{splitLead(t(`site.aven.a${szene + 1}p`))}</p>

        <div className="afm-dots" role="tablist" aria-label={t("site.aven.h1")}>
          {[0, 1, 2, 3, 4].map((i) => (
            <button key={i} type="button" role="tab" aria-selected={i === szene} aria-label={t(`site.aven.tab${i + 1}`)} className={i === szene ? "is-on" : ""} onClick={() => wahl(i)} />
          ))}
        </div>
      </div>
    </section>
  );
}
