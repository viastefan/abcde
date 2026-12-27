"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Video-Reihe (Stefan, 16.12.2026): links oben die Überschrift, darüber die Bühne mit dem
 * gewählten Video, darunter vier dezente Karten als Auswahl. Der Timer läuft ab, danach
 * folgt das nächste. Alle fünf Videos sind echt; die ersten drei (Zeit, Stundenzettel, Aufgaben) ohne den Anmelde-Bildschirm geschnitten.
 */
type Vid = { id: number; tx?: number; m: "desktop" | "app"; dur: number; real?: string; poster?: string; exts?: readonly string[]; shot?: string };
// Quellen: public/media/serie (Desktop 1920x1080, Handy 1080x1350). MP4 zuerst, WebM als zweite Quelle.
const D = "/media/serie/desktop/";
const H = "/media/serie/handy/";
const VQ = 8;  // Version der Videodateien (Cache)
const PQ = 10;  // Version der Poster
const VIDS: readonly Vid[] = [
  // 19.12.2026: neues Desktop-Video, echte App im gezeichneten Laptop (vorher anmelden-schicht-ablauf-hd).
  { id: 5, m: "desktop", dur: 10, real: `${D}schicht-desktop-neu`, poster: `${D}schicht-desktop-neu-poster.jpg?v=${PQ}`, exts: ["mp4"] },
  { id: 4, m: "desktop", dur: 14, real: `${D}objekte-aufgaben-hd`, poster: `${D}objekte-aufgaben-hd-poster.jpg?v=${PQ}`, exts: ["mp4", "webm"] },
  { id: 3, m: "desktop", dur: 10, real: `${D}stundenzettel`, poster: `${D}stundenzettel-poster.jpg?v=${PQ}`, exts: ["mp4", "webm"] },
  { id: 0, m: "desktop", dur: 18, real: `${D}alles-im-blick`, poster: `${D}alles-im-blick-poster.jpg?v=${PQ}`, exts: ["mp4", "webm"] },
  { id: 1, m: "desktop", dur: 15, real: `${D}konnektoren`, poster: `${D}konnektoren-poster.jpg?v=${PQ}`, exts: ["mp4", "webm"] },
  // Mobil: gleiche Reihenfolge und Texte wie am Desktop. Stundenzettel und Konnektoren haben keine eigene Handy-Fassung, dort läuft die Desktop-Datei.
  { id: 6, m: "app", dur: 14, real: `${H}app-start-169-hd`, poster: `${H}app-start-169-hd-poster.jpg?v=${PQ}`, exts: ["mp4", "webm"] },
  { id: 14, tx: 4, m: "app", dur: 17, real: `${H}aufgaben-erledigt-169-hd2`, poster: `${H}aufgaben-erledigt-169-hd2-poster.jpg?v=${PQ}`, exts: ["mp4", "webm"] },
  { id: 17, tx: 5, m: "app", dur: 14, real: `${H}schicht-starten-169-hd`, poster: `${H}schicht-starten-169-hd-poster.jpg?v=${PQ}`, exts: ["mp4", "webm"] },
  { id: 13, tx: 3, m: "app", dur: 10, real: `${D}stundenzettel`, poster: `${D}stundenzettel-poster.jpg?v=${PQ}`, exts: ["mp4", "webm"] },
  { id: 16, tx: 0, m: "app", dur: 12, real: `${H}objekt-anlegen`, poster: `${H}objekt-anlegen-poster.jpg?v=${PQ}`, exts: ["mp4", "webm"] },
  { id: 11, tx: 1, m: "app", dur: 15, real: `${D}konnektoren`, poster: `${D}konnektoren-poster.jpg?v=${PQ}`, exts: ["mp4", "webm"] },
];

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default function VideoReihe({ hero = false }: { hero?: boolean } = {}) {
  const { t } = useT();
  const box = useRef<HTMLElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const [sel, setSel] = useState(0);
  const [modus, setModus] = useState<"desktop" | "app">("desktop");
  const stage = useRef<HTMLDivElement>(null);
  // Handy (bis 860 px): beim Laden direkt die App-Fassung, sonst Desktop.
  // Beim Ankommen immer Desktop zeigen, auch mobil (Stefan, 16.12.2026, 22:46).
  const [play, setPlay] = useState(true);
  const [sicht, setSicht] = useState(false);
  const [weg, setWeg] = useState(false);
  // Schmale Bildschirme laden eine leichte 720p-Fassung (unter 1 MB statt bis zu 8 MB). Bis die Breite bekannt ist,
  // hängt am Video noch keine Quelle, damit das Handy nie kurz die grosse Datei anfordert.
  const [klein, setKlein] = useState<boolean | null>(null);
  useEffect(() => { setKlein(window.matchMedia("(max-width: 860px)").matches); }, []);
  const [zeit, setZeit] = useState(0);
  // Mobil: Steuerung blendet nach 5 s ohne Antippen der Fläche aus.
  const [ctl, setCtl] = useState(true);
  const ctlT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const zeigen = () => {
    setCtl(true);
    if (ctlT.current) clearTimeout(ctlT.current);
    ctlT.current = setTimeout(() => setCtl(false), 5000);
  };
  useEffect(() => { zeigen(); return () => { if (ctlT.current) clearTimeout(ctlT.current); }; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const LISTE = VIDS.filter((v) => v.m === modus);
  const cur = LISTE[Math.min(sel, LISTE.length - 1)];
  const dur = cur.dur;
  const echt = !!cur.real;
  // Wechsel ohne Farbfläche (Stefan, 20.12.2026): Das vorige Video bleibt als Standbild liegen,
  // bis das neue wirklich abspielen kann. Vorher sprang beim Umschalten (Desktop/App und von Karte
  // zu Karte) kurz die nackte Bühnenfläche durch — im App-Modus rosa (#ad7e83) —, weil das neue
  // Video noch lud und die Einblendung bei Opacity 0 startet.
  const [alt, setAlt] = useState<Vid | null>(null);
  const [bereit, setBereit] = useState(-1);
  const altRef = useRef<Vid>(cur);
  useEffect(() => {
    if (altRef.current.id !== cur.id) {
      setAlt(altRef.current);
      altRef.current = cur;
      if (!cur.real) setBereit(cur.id);
    }
  }, [cur]);
  const altBreit = !!alt?.real && (alt.real.startsWith(D) || alt.real.includes("-169-"));

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let raf = 0;
    let lastWeg = false;
    let lastSicht = false;
    const calc = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      if (!hero) {
        const g = Math.max(0, Math.min(1, (-r.top + vh * 0.15) / (vh * 0.7)));
        el.style.setProperty("--g", g.toFixed(4));
      }
      // Hero (Stefan, 16.12.2026): kein Live-Beschnitt mehr (das hat gewackelt). Ab ca. 20 % Hochscrollen
      // pausiert das Video von selbst (kein Ausblenden mehr); es laeuft weiter, sobald man zurueckscrollt.
      const st = stage.current;
      // Hero: Rand und Eckenradius wachsen beim Scrollen von Rand auf volle Breite (--hg 0 bis 1), beim Hochscrollen kommt der Rand zurueck.
      if (hero) {
        // Stefan, 19.12.2026: Video ohne Scrolleffekt, es waechst nicht mehr auf volle Breite.
        el.style.setProperty("--hg", "0");
      }
      if (hero && st) {
        const h = st.offsetHeight || vh * 0.8;
        // Kopfzeile ~56px; sobald das Video ~20 % seiner Hoehe darueber hinaus ist, faehrt es raus (mit Hysterese zurueck).
        const weg = r.top < 56 - h * (lastWeg ? 0.04 : 0.2);
        if (weg !== lastWeg) { lastWeg = weg; setWeg(weg); }
      }
      const s = r.bottom > 0 && r.top < vh;
      if (s !== lastSicht) { lastSicht = s; setSicht(s); }
    };
    const onResize = () => on();
    const on = () => { if (!raf) raf = requestAnimationFrame(calc); };
    calc();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", onResize);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", onResize); if (raf) cancelAnimationFrame(raf); };
  }, [hero]);

  const weiter = () => { setSel((i) => (i + 1) % LISTE.length); setZeit(0); };
  // Springen über den Balken an der Unterkante (Stefan, 21.12.2026): Klicken und Ziehen setzen die
  // Abspielposition direkt; bei Platzhaltern ohne echtes Video läuft dieselbe Position über den Timer.
  const seekRef = useRef<HTMLDivElement>(null);
  const seekGuard = useRef(0);
  const seekZu = (clientX: number) => {
    const el = seekRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const anteil = Math.max(0, Math.min(1, (clientX - r.left) / Math.max(1, r.width)));
    const v = vid.current;
    const d = v && Number.isFinite(v.duration) && v.duration > 0 ? v.duration : dur;
    const ziel = anteil * d;
    if (v) { try { v.currentTime = ziel; } catch { /* Video noch nicht bereit */ } }
    setZeit(ziel);
  };
  const seekDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    seekGuard.current = Date.now();
    seekZu(e.clientX);
    const move = (ev: PointerEvent) => { seekGuard.current = Date.now(); seekZu(ev.clientX); };
    const up = () => { seekGuard.current = Date.now(); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const seekKeys = (e: React.KeyboardEvent) => {
    const v = vid.current;
    const d = v && Number.isFinite(v.duration) && v.duration > 0 ? v.duration : dur;
    let ziel: number | null = null;
    if (e.key === "ArrowRight") ziel = Math.min(d, zeit + 5);
    else if (e.key === "ArrowLeft") ziel = Math.max(0, zeit - 5);
    else if (e.key === "Home") ziel = 0;
    else if (e.key === "End") ziel = d;
    if (ziel === null) return;
    e.preventDefault();
    if (v) { try { v.currentTime = ziel; } catch { /* Video noch nicht bereit */ } }
    setZeit(ziel);
  };
  const umschalten = (m: "desktop" | "app") => { if (m === modus) return; setModus(m); setSel(0); setZeit(0); setPlay(true); };
  const wahl = (i: number) => { setSel(i); setZeit(0); setPlay(true); };

  // Platzhalter: Timer läuft selbst
  useEffect(() => {
    if (echt || !play || !sicht || weg) return;
    const id = window.setInterval(() => {
      setZeit((z) => {
        if (z + 0.1 >= dur) { window.setTimeout(weiter, 0); return dur; }
        return z + 0.1;
      });
    }, 100);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, play, sicht, weg, echt, dur]);

  // Echtes Video folgt Play/Pause und Sichtbarkeit
  useEffect(() => {
    const v = vid.current;
    if (!v) return;
    // iOS spielt nur stumm automatisch ab: muted als Eigenschaft setzen, nicht nur als Attribut.
    v.muted = true;
    v.defaultMuted = true;
    if (play && sicht && !weg) void v.play().catch(() => undefined);
    else v.pause();
    // cur.id/modus: nach einem Wechsel ist es ein neues Video-Element, das wieder gestartet werden muss.
  }, [play, sicht, weg, sel, modus, cur.id, klein]);

  const p = Math.min(1, zeit / dur);

  return (
    <section ref={box} className={`vr${hero ? " vr--hero" : ""}`} aria-label={t("site.vid.h2a")}>
      <div className="vr-pin">
        {!hero && <h2 className="vr-h">{t("site.vid.h2a")}<span>{t("site.vid.h2b")}</span></h2>}

        {/* Befund 21.12.2026: Der Desktop/App-Umschalter lag als Overlay auf dem
            Video und verdeckte den oberen Teil des App-Bilds. Er steht jetzt mit
            Abstand UEBER der Buehne statt darauf. */}
        {hero && (
          <div className="vr-modus-row">
            <div className="vr-modus" role="tablist" aria-label="Ansicht">
              <button type="button" role="tab" aria-selected={modus === "desktop"} className={modus === "desktop" ? "is-on" : ""} onClick={() => umschalten("desktop")}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></svg>
                Desktop
              </button>
              <button type="button" role="tab" aria-selected={modus === "app"} className={modus === "app" ? "is-on" : ""} onClick={() => umschalten("app")}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></svg>
                App
              </button>
            </div>
          </div>
        )}
        <div ref={stage} className={`vr-stage${ctl ? "" : " ctl-aus"}`} data-modus={modus} data-breit={cur.real && (cur.real.startsWith(D) || cur.real.includes("-169-")) ? "1" : undefined} onClick={(e) => {
          const mobil = typeof window !== "undefined" && window.matchMedia("(max-width: 860px)").matches;
          if ((e.target as HTMLElement).closest(".vr-ctl, .vr-seek")) { if (mobil) zeigen(); return; }
          if (mobil && !ctl) { zeigen(); return; }
          if (mobil) zeigen();
          // Nach einem Ziehen auf dem Seek-Balken endet der Klick evtl. über dem Video — nicht als Play/Pause werten.
          if (Date.now() - seekGuard.current < 300) return;
          setPlay((x) => !x);
        }}>
          {alt && bereit !== cur.id && (
            <div className="vr-media vr-media--alt" aria-hidden style={{ background: alt.m === "app" && !altBreit ? "#ad7e83" : undefined }}>
              <img src={alt.poster ?? alt.shot} alt="" draggable={false} style={{ objectFit: altBreit ? "cover" : "contain" }} />
            </div>
          )}
          <div className="vr-media" key={cur.id}>
            {cur.real ? (
              <video ref={vid} poster={cur.poster} muted playsInline preload="auto"
                onCanPlay={() => setBereit(cur.id)} onPlaying={() => setBereit(cur.id)}
                onTimeUpdate={(e) => setZeit(e.currentTarget.currentTime)} onEnded={weiter}>
                {klein === null ? null
                  : klein && cur.real.startsWith(D)
                    ? <source src={`${cur.real}-m.mp4?v=${VQ}`} type="video/mp4" />
                    : (cur.exts ?? []).map((x) => <source key={x} src={`${cur.real}.${x}?v=${VQ}`} type={`video/${x}`} />)}
              </video>
            ) : (
              <div className="vr-ph">
                <img src={cur.shot} alt="" draggable={false} />
                <span className="vr-soon">{t("site.vid.soon")}</span>
              </div>
            )}
          </div>
          <button type="button" className={`vr-center${play ? "" : " is-paused"}`} onClick={(e) => { e.stopPropagation(); setPlay((x) => !x); }} aria-label={play ? "Pause" : "Play"}>
            <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>
          </button>
          <div className="vr-ctl">
            <button type="button" className="vr-play" onClick={() => setPlay((x) => !x)} aria-label={play ? "Pause" : "Play"}>
              {play
                ? <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden><rect x="6" y="5" width="4.2" height="14" rx="1.2" /><rect x="13.8" y="5" width="4.2" height="14" rx="1.2" /></svg>
                : <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>}
            </button>
            <span className="vr-time">{fmt(zeit)}</span>
          </div>
          <div ref={seekRef} className="vr-seek" role="slider" tabIndex={0} aria-label="Position im Video"
            aria-valuemin={0} aria-valuemax={Math.round(dur)} aria-valuenow={Math.round(zeit)}
            onPointerDown={seekDown} onKeyDown={seekKeys}>
            <span className="vr-seek-track" aria-hidden><b style={{ transform: `scaleX(${p})` }} /></span>
          </div>
        </div>

        <div className="vr-strip">
          <div className="vr-tabs" role="tablist">
            {LISTE.map((v, i) => (
              <button key={v.id} type="button" role="tab" aria-selected={i === sel} className={`vr-card${i === sel ? " is-on" : ""}`} onClick={() => wahl(i)}>
                <span className="vr-thumb">
                  <img src={v.poster ?? v.shot} alt="" loading="lazy" draggable={false} />
                  {/* Ladebalken an jedem Vorschaubild (Stefan, 20.12.2026, Story-Muster): schon gelaufene voll,
                      das aktive füllt sich mit der echten Abspielzeit (zeit aus onTimeUpdate), kommende leer.
                      Am Ende wechselt onEnded weiter, der nächste Balken startet bei null. */}
                  <span className="vr-tbar" aria-hidden><b style={{ transform: `scaleX(${i < sel ? 1 : i === sel ? p : 0})` }} /></span>
                </span>
                <span className="vr-tx">
                  <strong>{t(`site.vid.${v.tx ?? v.id}.h`)}</strong>
                  <span className="vr-t">{t(`site.vid.${v.tx ?? v.id}.t`)}</span>
                  <em>{fmt(v.dur)}</em>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
