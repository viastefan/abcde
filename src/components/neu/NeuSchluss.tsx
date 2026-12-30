import type { CSSProperties } from "react";
import Link from "next/link";
import AgentKopieren from "@/components/site/AgentKopieren";
import { getServerT } from "@/lib/i18n/server";
import { TARIFE, TEAM_PREIS_EUR_PRO_PERSON, ULTRA_PREIS_EUR_PRO_PERSON, euro } from "@/lib/tarif";
import type { SignQr } from "@/lib/signs-qr";
import s from "./abschnitte.module.css";

/** Breite von „Probier's einfach." je Sprache in em (Manrope 500, Laufweite -.06em): daraus ergibt sich die Schriftgröße, mit der das Wort genau über die volle Breite läuft. */
const BREIT: Record<string, number> = { de: 7.0, en: 3.95, ru: 7.73, pl: 7.47 };

/**
 * Schluss der neuen Startseite: der Satz „für wen", Start und „Agent verbinden", darunter die drei Preise als Kartenfächer (Stefan, 31.12.2026: „den Preis drunter, irgendwie geil gemacht").
 * Ganz unten liegt „Probier's einfach." über die volle Breite, in den Grund geprägt, Weiß zu Silber; die untere Hälfte versinkt im Fuß.
 * Das Türschild steht seit 30.12.2026 (Stefan: "auf Unterseite, nicht auf Startseite") auf /neu/funktionen.
 */
export default async function NeuSchluss(_: { qr?: SignQr }) {
  const { t, locale } = await getServerT();
  const preise: [string, string, number, string][] = [["free", TARIFE.free.name, 0, t("site.bt.g.immer")], ["plus", TARIFE.team.name, TEAM_PREIS_EUR_PRO_PERSON ?? 0, t("site.bt.g.per")], ["ultra", TARIFE.ultra.name, ULTRA_PREIS_EUR_PRO_PERSON ?? 0, t("site.bt.g.per")]];
  return (
    <section className={s.schluss} aria-labelledby="neu-schluss">
      <h2 id="neu-schluss">{t("site.neu.fuer.a")} <span>{t("site.neu.fuer.b")}</span></h2>
      <div className={s.tasten}>
        <Link prefetch={false} href="/register?von=schluss" className={s.start}>{t("site.cta.start")}</Link>
        {/* eslint-disable @next/next/no-img-element */}
        <AgentKopieren className={`${s.zweite} ${s.agent}`} vorn={<span aria-hidden>{["claude-glyph.png", "chatgpt.svg", "gemini.svg"].map((n) => <img key={n} src={`/connectors/${n}`} alt="" />)}</span>} />
      </div>
      <Link prefetch={false} href="/preise" className={s.facher} data-facher>
        {preise.map(([k, name, p, je]) => <span key={k} data-k={k}><b>{name}</b><strong>{euro(p)}</strong><small>{je}</small></span>)}
      </Link>
      <Link prefetch={false} href="/register?von=probier" className={s.wort} style={{ "--em": BREIT[locale] ?? BREIT.de } as CSSProperties}><span>{t("site.neu.probier")}</span></Link>
    </section>
  );
}
