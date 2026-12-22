"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useT } from "@/lib/i18n/client";
import Iris from "./Iris";
import { prefersReducedMotion, useInView } from "./site/useInView";

/**
 * Umzug aus der alten App (Stefan, 15.12.2026): „echt fett erklären, wie
 * das funktioniert, mit Motion Design." Vier Schritte laufen als ein
 * Film ab: Reinwerfen → Lesen → Prüfen → Fertig. Die Vorlagen lösen sich
 * in Punkte auf, die Punkte fließen in die Iris und kommen rechts als
 * fertige Einträge heraus.
 *
 * Alles hier gibt es in der App (ImportWizard.tsx, action „read"): Bilder,
 * PDF, Excel und Text lesen, Lücken nachfragen, erst nach der Bestätigung
 * speichern, rückgängig machen. Beispieldaten; die Vorlagen sind eigene
 * Zeichnungen, keine fremde App. Läuft nur, solange der Abschnitt zu sehen
 * ist; bei „weniger Bewegung" steht das fertige Bild.
 */
const LENGTH = [2300, 3400, 4600, 4000];
const TOTALS = [6, 4, 14];
const ICONS = ["team", "home", "kalender"];

type Row = { icon: string; a: string; b: string; gap?: boolean };
const ROWS: Row[] = [
  { icon: "team", a: "Ana Kovač", b: "ana@beispiel.de" },
  { icon: "team", a: "Jonas Weber", b: "jonas@beispiel.de", gap: true },
  { icon: "home", a: "Praxis am Stadtpark", b: "Parkstraße 4, 80331 München" },
  { icon: "home", a: "Kita Sonnenhof", b: "Am Hang 3, 80469 München" },
  { icon: "kalender", a: "Mo 06:00–09:30", b: "Ana, Praxis am Stadtpark" },
];

type Dot = { x0: number; y0: number; x1: number; y1: number; bend: number; born: number; life: number; r: number; warm: boolean };

export default function SiteUmzug({ cta = true, box = false }: { cta?: boolean; box?: boolean }) {
  const { t } = useT();
  const { ref, visible } = useInView<HTMLElement>(0.3);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef(0);
  const [phase, setPhase] = useState(0);
  const [round, setRound] = useState(0);
  const [still, setStill] = useState(false);
  const [mail, setMail] = useState("");
  const [count, setCount] = useState([0, 0, 0]);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setStill(true);
      setPhase(3);
      setCount(TOTALS);
      setMail("jonas@beispiel.de");
    }
  }, []);
  phaseRef.current = phase;

  // Der Film: Schritt für Schritt, danach von vorn.
  useEffect(() => {
    if (!visible || still) return;
    const id = window.setTimeout(() => {
      if (phase === 3) setRound((n) => n + 1);
      setPhase((p) => (p + 1) % 4);
    }, LENGTH[phase]);
    return () => window.clearTimeout(id);
  }, [visible, phase, still]);

  // Prüfen: Die fehlende E-Mail wird nachgetragen, Buchstabe für Buchstabe.
  useEffect(() => {
    if (still) return;
    if (phase < 2) {
      setMail("");
      setCount([0, 0, 0]);
      return;
    }
    if (phase === 3) {
      setMail("jonas@beispiel.de");
      const t0 = performance.now();
      let raf = 0;
      const tick = (now: number) => {
        const k = Math.min(1, (now - t0) / 1100);
        const e = 1 - Math.pow(1 - k, 3);
        setCount(TOTALS.map((n) => Math.round(n * e)));
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(raf);
    }
    const full = "jonas@beispiel.de";
    let i = 0;
    let type = 0;
    const wait = window.setTimeout(() => {
      type = window.setInterval(() => {
        i += 1;
        setMail(full.slice(0, i));
        if (i >= full.length) window.clearInterval(type);
      }, 62);
    }, 2300);
    return () => {
      window.clearTimeout(wait);
      window.clearInterval(type);
    };
  }, [phase, still]);

  // Punkte: von den Vorlagen in die Iris, von der Iris in die Einträge.
  const paint = useCallback(() => {
    const box = stage.current;
    const c = canvas.current;
    const g = c?.getContext("2d");
    if (!box || !c || !g) return () => undefined;
    const dots: Dot[] = [];
    let raf = 0;
    let last = performance.now();
    let since = 0;
    let seen = phaseRef.current;
    let w = 0;
    let h = 0;
    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = box.clientWidth;
      h = box.clientHeight;
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    const rect = (el: Element) => {
      const a = el.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height };
    };
    const frame = (now: number) => {
      const dt = Math.min(48, now - last);
      last = now;
      const p = phaseRef.current;
      if (p !== seen) {
        seen = p;
        since = 0;
      }
      since += dt;
      const iris = box.querySelector(".uz-iris");
      if (iris && (p === 1 || (p === 2 && since < 2300)) && dots.length < 620) {
        const mid = rect(iris);
        const cx = mid.x + mid.w / 2;
        const cy = mid.y + mid.h / 2;
        const list = p === 1 ? [...box.querySelectorAll(".uz-card")] : [...box.querySelectorAll<HTMLElement>(".uz-row")].filter((x) => x.offsetParent);
        // Vorlage für Vorlage, Zeile für Zeile.
        const span = p === 1 ? 760 : 430;
        const at = Math.min(list.length - 1, Math.floor(since / span));
        const el = list[at];
        if (el && !(p === 1 && since > span * list.length)) {
          const r = rect(el);
          const n = Math.round(dt * (p === 1 ? 0.3 : 0.16));
          for (let i = 0; i < n; i++) {
            const sx = r.x + r.w * (p === 1 ? Math.random() : 0.03 + Math.random() * 0.5);
            const sy = r.y + r.h * Math.random();
            const a = Math.random() * Math.PI * 2;
            const ix = cx + Math.cos(a) * mid.w * 0.3 * Math.random();
            const iy = cy + Math.sin(a) * mid.w * 0.3 * Math.random();
            const into = p === 1;
            dots.push({
              x0: into ? sx : ix,
              y0: into ? sy : iy,
              x1: into ? ix : sx,
              y1: into ? iy : sy,
              bend: (Math.random() - 0.5) * 130,
              born: now,
              life: 780 + Math.random() * 620,
              r: 0.9 + Math.random() * 1.5,
              warm: Math.random() < 0.34,
            });
          }
        }
      }
      g.clearRect(0, 0, w, h);
      const dark = document.documentElement.classList.contains("dark");
      for (let i = dots.length - 1; i >= 0; i--) {
        const d = dots[i];
        const k = (now - d.born) / d.life;
        if (k >= 1) {
          dots.splice(i, 1);
          continue;
        }
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        const dx = d.x1 - d.x0;
        const dy = d.y1 - d.y0;
        const len = Math.hypot(dx, dy) || 1;
        const off = Math.sin(e * Math.PI) * d.bend;
        const x = d.x0 + dx * e - (dy / len) * off;
        const y = d.y0 + dy * e + (dx / len) * off;
        g.globalAlpha = Math.min(1, k * 7) * Math.min(1, (1 - k) * 5) * 0.9;
        g.fillStyle = d.warm ? (dark ? "#6ca8ff" : "#0a60e8") : dark ? "#eef0f6" : "#1a1916";
        g.beginPath();
        g.arc(x, y, d.r, 0, 6.2832);
        g.fill();
      }
      g.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      g.clearRect(0, 0, w, h);
    };
  }, []);
  useEffect(() => (visible && !still ? paint() : undefined), [visible, still, paint]);

  const full = mail.length >= 17;

  return (
    <section ref={ref} id="wechsel" className={`uz site-keep scroll-mt-28${box ? " is-box" : ""}`} aria-labelledby="uz-h">
      <div className="uz-in">
        <h2 id="uz-h" className="uz-h">
          {t("site.uz.h2a")} <span className="uz-soft">{t("site.uz.h2b")}</span>
        </h2>

        <div ref={stage} className="uz-stage" data-phase={phase} data-still={still || undefined} aria-hidden>
          <div key={round} className="uz-cards">
            <div className="uz-card is-app">
              <div className="uz-c">
                <b>{t("site.uz.card.plan")}</b>
                {[62, 84, 48, 72].map((x, i) => (
                  <span key={i} className="uz-bar">
                    <i />
                    <em style={{ width: `${x}%` }} />
                  </span>
                ))}
              </div>
            </div>
            <div className="uz-card is-sheet">
              <div className="uz-c">
                <b className="uz-lab">{t("site.uz.src.sheet")}</b>
                {["A. Kovač", "J. Weber", "M. Nowak", "I. Berisha", "L. Brandt"].map((n, i) => (
                  <span key={n} className="uz-cell">
                    <em>{n}</em>
                    <em>{["20 h", "32 h", "15 h", "40 h", "12 h"][i]}</em>
                  </span>
                ))}
              </div>
            </div>
            <div className="uz-card is-note">
              <div className="uz-c serif-i">
                <b className="uz-lab">{t("site.uz.src.note")}</b>
                Ana Mo–Fr
                <br />
                6 – 9:30
                <br />
                Stadtpark
              </div>
            </div>
            <div className="uz-card is-chat">
              <div className="uz-c"><b className="uz-lab">{t("site.uz.src.chat")}</b>{t("site.uz.card.chat")}</div>
            </div>
          </div>

          <div className="uz-iris">
            <i className="uz-ring" />
            <i className="uz-ring is-2" />
            <Iris state={phase === 1 || phase === 2 ? "generating" : "idle"} tone="farben" size={150} />
          </div>

          <div className="uz-app">
            <div className="uz-sum">
              {ICONS.map((ic, i) => (
                <span key={ic}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/icons3d/${ic}.png`} alt="" />
                  <b>{count[i]}</b>
                </span>
              ))}
            </div>
            <ul key={round}>
              {ROWS.map((r, i) => (
                <li key={r.a} className={`uz-row ${r.gap ? (full ? "is-filled" : "is-gap") : ""}`} style={{ "--i": i } as CSSProperties}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/icons3d/${r.icon}.png`} alt="" />
                  <span>
                    <b>{r.a}</b>
                    <em>{r.gap && !full ? mail || t("site.uz.gap") : r.b}</em>
                  </span>
                  <i className="uz-tick">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m5 12.5 4.5 4.5L19 7.5" />
                    </svg>
                  </i>
                </li>
              ))}
            </ul>
            <p className="uz-done">
              <b>{t("site.uz.done")}</b>
              <span>{t("site.uz.undo")}</span>
            </p>
          </div>
          <i className="uz-raster" />
          <canvas ref={canvas} className="uz-dots" />
        </div>

        <ol className="uz-steps">
          {[1, 2, 3, 4].map((n, i) => (
            <li key={n} className={phase === i ? "is-on" : phase > i ? "is-past" : ""}>
              <button type="button" onClick={() => !still && setPhase(i)} aria-current={phase === i ? "step" : undefined}>
                <i key={`${round}-${phase === i}`} style={{ "--t": `${LENGTH[i]}ms` } as CSSProperties} data-run={visible && !still ? "" : undefined} />
                <b>{t(`site.uz.s${n}.h`)}</b>
                <span>{t(`site.uz.s${n}.p`)}</span>
              </button>
            </li>
          ))}
        </ol>

        {cta && (
          <div className="uz-cta">
            <Link href="/register?von=umzug" className="site-btn inline-flex h-12 items-center rounded-full px-6 text-[16px] font-bold transition">
              {t("site.uz.btn")}
            </Link>
            <Link href="/wechsel" className="site-arrow-link">
              {t("site.uz.more")} <span aria-hidden>→</span>
            </Link>
          </div>
        )}
        <p className="uz-note">{t("site.uz.note")}</p>
      </div>
    </section>
  );
}
