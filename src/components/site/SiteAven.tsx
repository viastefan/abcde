"use client";

import AvenHoeren from "./AvenHoeren";
import AgentKopieren from "./AgentKopieren";
import Link from "next/link";
import Iris from "@/components/Iris";
import { useT } from "@/lib/i18n/client";
import { useInView } from "./useInView";

/**
 * Nello auf der Startseite (Stefan, 21.12.2026): Überschrift mittig, Nello schaut rechts über den Rand des
 * großen Kastens. Im Kasten drei Fenster aus der App (Plan, Gespräch, Stundenzettel), darüber die KIs,
 * die sich verbinden lassen. Darunter drei Spalten. Beispieldaten.
 */
const KI = [
  { n: "Claude", src: "/connectors/claude-glyph.png" },
  { n: "ChatGPT", src: "/connectors/chatgpt.svg" },
  { n: "Gemini", src: "/connectors/gemini.svg" },
];
const PLAN: [string, string, string][] = [
  ["06:00", "Praxis Dr. Sommer", "Lena"],
  ["08:00", "Büro am Stadtpark", "Marco"],
  ["14:00", "Kita Sonnenhof", "Kerstin"],
];

export default function SiteAven() {
  const { t } = useT();
  const { ref, visible } = useInView<HTMLElement>(0.15);
  return (
    <section ref={ref} className="av2" aria-label={t("site.aven.h1")}>
      <div className="av2-kopf">
        <h2 className="av2-h">{t("site.aven.h1")}</h2>
        <p className="av2-sub">{t("site.av2.sub")}</p>
        <AvenHoeren />
      </div>

      <div className="av2-gross">
        <div className="av2-gt">
          <h3>{t("site.av2.g.t")}</h3>
          <p>{t("site.av2.g.p")}</p>
        </div>
        <div className="av2-buehne" aria-hidden>
          <div className="av2-kis">
            {KI.map((k, n) => (
              // eslint-disable-next-line @next/next/no-img-element
              <span key={k.n} className="av2-ki" style={{ ["--n" as string]: n }}><img src={k.src} alt="" width={28} height={28} draggable={false} /></span>
            ))}
          </div>
          <div className="av2-fenster">
            <div className="av2-f av2-plan">
              <b>{t("site.hb.plan")}</b>
              {PLAN.map(([z, o, p]) => (
                <div key={z} className="av2-zeile"><time>{z}</time><span><strong>{o}</strong><small>{p}</small></span></div>
              ))}
            </div>
            <div className="av2-f av2-chat">
              <div className="av2-ck"><Iris size={26} tone="grau" /><b>Nello</b></div>
              <p className="av2-b av2-ich">{t("site.bt.a.q")}</p>
              <p className="av2-b">{t("site.bt.a.a")}</p>
              <p className="av2-ok"><i />{t("site.av2.ok")}</p>
              <p className="av2-denkt"><i /><i /><i />{t("site.bt.a.think")}</p>
            </div>
            <div className="av2-f av2-zettel">
              <small>{t("site.av2.zettel")}</small>
              <b>142,5 h</b>
              <span>{t("site.av2.bereit")}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="av2-drei">
        <article className="av2-sp">
          <h3>{t("site.av2.s1.t")}</h3>
          <p>{t("site.av2.s1.p")}</p>
          <div className="av2-g av2-g1" aria-hidden>
            <span className="av2-feld"><Iris size={22} tone="blau" state={visible ? "reasoning" : "idle"} /><em>{t("site.av2.s1.ex")}</em><u /></span>
          </div>
        </article>
        <article className="av2-sp">
          <h3>{t("site.av2.s2.t")}</h3>
          <p>{t("site.av2.s2.p")}</p>
          <div className="av2-g av2-g2" aria-hidden>
            {[...KI, { n: "Meta", src: "/connectors/meta.svg" }].map((k) => (
              // eslint-disable-next-line @next/next/no-img-element
              <span key={k.n} className="av2-ki"><img src={k.src} alt="" width={28} height={28} draggable={false} /></span>
            ))}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <span className="av2-ki av2-ki-s"><img src="/icons/icon-192.png?v=101" alt="" width={56} height={56} draggable={false} /></span>
          </div>
        </article>
        <article className="av2-sp">
          <h3>{t("site.av2.s3.t")}</h3>
          <p>{t("site.av2.s3.p")}</p>
          <div className="av2-g av2-g3" aria-hidden>
            <div className="av2-frage">
              <b>{t("site.av2.s3.q")}</b>
              <small>Büro am Stadtpark · 06:00–10:00</small>
              <span><em className="is-ja">{t("site.av2.s3.ja")}</em><em>{t("site.av2.s3.nein")}</em></span>
            </div>
          </div>
        </article>
      </div>
      <p className="av2-mehr"><AgentKopieren /><Link prefetch={false} href="/ki">{t("site.bt.a.link")}<svg width="6" height="10" viewBox="0 0 6 10" fill="none" aria-hidden><path d="M1 1l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></Link></p>
    </section>
  );
}
