"use client";

import { useEffect, useRef, useState } from "react";
import Iris from "@/components/Iris";
import BrandLogo, { type BrandId } from "@/components/BrandLogo";
import { useT } from "@/lib/i18n/client";

/**
 * Aven, die KI von Schifta (Stefan, 16.12.2026): ein kleiner Slider wie bei "Ein Tag mit Schifta".
 * Drei Schritte mit je eigener Iris (Hört zu, Denkt nach, Fertig), dazu zwei Container:
 * Konnektoren mit den echten Logos und "Sicher mit Schifta". Text immer linksbündig, kein Kasten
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
function Feld({ text, fotos, platzhalter }: { text: string; fotos: boolean; platzhalter: string }) {
  return (
    <div className="fb-comp">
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

export default function AvenIntro() {
  const { t } = useT();
  const box = useRef<HTMLElement>(null);
  const [sicht, setSicht] = useState(false);
  const [ruhig, setRuhig] = useState(false);
  const [szene, setSzene] = useState(0);
  // Begrüßung: erst die Kugel, dann formen die Punkte eine Hand, dann wird daraus das Emoji.
  const [hand, setHand] = useState(0);
  const gestartet = useRef(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    setRuhig(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setSicht(e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!sicht || gestartet.current) return;
    gestartet.current = true;
    if (ruhig) { setHand(2); return; }
    const a = window.setTimeout(() => setHand(1), 350);
    const b = window.setTimeout(() => setHand(2), 3200);
    return () => { window.clearTimeout(a); window.clearTimeout(b); };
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
    <section ref={box} className={`av${sicht ? " is-sicht" : ""}`} aria-label={t("site.aven.h1")}>
      <div className="av-in">
        <h2 className="av-h">
          <span className="av-ico" aria-hidden>
            <span className={`av-ico-cv${hand >= 2 ? " is-weg" : ""}`}><Iris state="idle" size={112} tone="grau" calm spell={hand === 1 ? "icon:hand" : null} /></span>
            <span className={`av-hand${hand >= 2 ? " is-da" : ""}`}>👋</span>
          </span>
          {t("site.aven.h1")}
        </h2>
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
                <Feld text={feld} fotos={false} platzhalter={t("site.aven.s.ph")} />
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
              <Feld text={feld} fotos={mitFotos} platzhalter={t("site.aven.s.ph")} />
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
                    {n === 1 && <><Iris state="idle" size={34} tone="blau" /><em className="sc-pill">{t("site.aven.s.ok")}</em></>}
                    {n === 2 && <>{[0, 1, 2].map((i) => <span key={i} className="sc-blk" style={{ ["--i" as string]: i }}><Haken /></span>)}</>}
                    {n === 3 && <>{[6, 2].map((lit, r) => <span key={r} className="sc-row">{[0, 1, 2, 3, 4, 5].map((d) => <i key={d} className={d < lit ? "is-on" : ""} />)}</span>)}</>}
                    {n === 4 && (
                      <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1.1 1.3 1.1 2.2h5c0-.9.5-1.7 1.1-2.2A6 6 0 0 0 12 3z" /></svg>
                    )}
                  </span>
                  <b>{t(`site.sec.c${n}.h`)}</b>
                  <span className="sc-p">{t(`site.sec.c${n}.p`)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <p className="afm-cap" key={`c${szene}`}>{t(`site.aven.a${szene + 1}p`)}</p>

        <div className="afm-dots" role="tablist" aria-label={t("site.aven.h1")}>
          {[0, 1, 2, 3, 4].map((i) => (
            <button key={i} type="button" role="tab" aria-selected={i === szene} aria-label={t(`site.aven.tab${i + 1}`)} className={i === szene ? "is-on" : ""} onClick={() => wahl(i)} />
          ))}
        </div>
      </div>
    </section>
  );
}
