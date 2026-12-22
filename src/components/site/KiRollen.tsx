"use client";

import { useEffect, useState } from "react";
import Iris from "@/components/Iris";
import MapArt from "./MapArt";
import { useT } from "@/lib/i18n/client";

/**
 * KI-Seite (Stefan, 22.12.2026): Aven getrennt nach Rolle. Links eine nummerierte Leiste, die mitläuft,
 * rechts je Rolle ein großer Kasten mit zwei Flächen. Beispieldaten; die Aussagen stehen so auch sonst auf der Website.
 */
const Haken = () => (
  <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2.5 6.4l2.3 2.3 4.7-5" /></svg>
);
const IDS = ["admin", "team", "ja"] as const;

export default function KiRollen() {
  const { t } = useT();
  const [an, setAn] = useState(0);
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const els = IDS.map((id) => document.getElementById(`kr-${id}`)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => { if (e.isIntersecting) setAn(els.indexOf(e.target as HTMLElement)); });
    }, { rootMargin: "-40% 0px -50% 0px" });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
  return (
    <section className="kr" aria-label={t("site.kr.h2")}>
      <h2 className="kr-h">{t("site.kr.h2")}</h2>
      <div className="kr-in">
        <nav className="kr-nav" aria-label={t("site.kr.h2")}>
          {IDS.map((id, n) => (
            <a key={id} href={`#kr-${id}`} className={n === an ? "is-on" : ""}><span>0{n + 1}</span>{t(`site.kr.n${n + 1}`)}</a>
          ))}
        </nav>
        <div className="kr-liste">
          <article id="kr-admin" className="kr-box">
            <p className="kr-l">{t("site.kr.n1")}</p>
            <h3>{t("site.kr.b1.h")}</h3>
            <p className="kr-p">{t("site.kr.b1.p")}</p>
            <div className="kr-zwei">
              <div className="kr-k">
                <div className="kr-f"><i className="mu mu-himmel" aria-hidden /><span className="av2-feld"><Iris size={22} tone="blau" /><em>{t("site.av2.s1.ex")}</em><u /></span></div>
                <b>{t("site.kr.b1.a.t")}</b><p>{t("site.kr.b1.a.p")}</p>
              </div>
              <div className="kr-k">
                <div className="kr-f"><i className="mu mu-sand" aria-hidden /><div className="kr-chat"><p className="av2-b av2-ich">{t("site.bt.a.q")}</p><p className="av2-b">{t("site.bt.a.a")}</p></div></div>
                <b>{t("site.kr.b1.b.t")}</b><p>{t("site.kr.b1.b.p")}</p>
              </div>
            </div>
          </article>
          <article id="kr-team" className="kr-box">
            <p className="kr-l">{t("site.kr.n2")}</p>
            <h3>{t("site.kr.b2.h")}</h3>
            <p className="kr-p">{t("site.kr.b2.p")}</p>
            <div className="kr-zwei">
              <div className="kr-k">
                <div className="kr-f kr-f-karte"><MapArt mode="geo" /><span className="kr-chip"><i><Haken /></i><span><strong>Büro am Stadtpark</strong><small>{t("site.schutz.g.ok")} · 12 m</small></span></span></div>
                <b>{t("site.kr.b2.a.t")}</b><p>{t("site.schutz.s1p")}</p>
              </div>
              <div className="kr-k">
                <div className="kr-f"><i className="mu mu-wiese" aria-hidden />
                  <ol className="kr-log">{[["06:02", "start"], ["09:30", "pause"], ["14:02", "ende"]].map(([z, k]) => <li key={z}><time>{z}</time><strong>{t(`site.schutz.g.${k}`)}</strong></li>)}</ol>
                </div>
                <b>{t("site.schutz.s2t")}</b><p>{t("site.schutz.s2p")}</p>
              </div>
            </div>
          </article>
          <article id="kr-ja" className="kr-box">
            <p className="kr-l">{t("site.kr.n3")}</p>
            <h3>{t("site.kr.b3.h")}</h3>
            <p className="kr-p">{t("site.kr.b3.p")}</p>
            <div className="kr-zwei">
              <div className="kr-k">
                <div className="kr-f"><i className="mu mu-nacht" aria-hidden /><div className="av2-frage"><b>{t("site.av2.s3.q")}</b><small>Büro am Stadtpark · 06:00–10:00</small><span><em className="is-ja">{t("site.av2.s3.ja")}</em><em>{t("site.av2.s3.nein")}</em></span></div></div>
                <b>{t("site.av2.s3.t")}</b><p>{t("site.av2.s3.p")}</p>
              </div>
              <div className="kr-k">
                <div className="kr-f"><i className="mu mu-sand" aria-hidden />
                  <div className="kr-kis">{["claude-glyph.png", "chatgpt.svg", "gemini.svg"].map((s) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <span key={s} className="av2-ki"><img src={`/connectors/${s}`} alt="" width={28} height={28} draggable={false} /></span>
                  ))}</div>
                </div>
                <b>{t("site.av2.s2.t")}</b><p>{t("site.av2.s2.p")}</p>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
