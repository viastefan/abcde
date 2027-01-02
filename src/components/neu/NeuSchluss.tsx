import type { CSSProperties } from "react";
import Link from "next/link";
import AgentKopieren from "@/components/site/AgentKopieren";
import { getServerT } from "@/lib/i18n/server";
import { TARIFE, TEAM_PREIS_EUR_PRO_PERSON, ULTRA_PREIS_EUR_PRO_PERSON, einstieg, euro } from "@/lib/tarif";
import type { SignQr } from "@/lib/signs-qr";
import Korn from "./Korn";
import s from "./abschnitte.module.css";

/**
 * „Probier's einfach." je Sprache, gemessen am sichtbaren oberen Teil (Manrope 500, Laufweite -.06em): linke Kante des ersten und rechte Kante des letzten Buchstabens in em.
 * Daraus folgt die Schriftgröße, mit der beide Kanten gleich weit angeschnitten sind (Stefan, 31.12.2026). Der Punkt liegt außerhalb, zu sehen wäre er im Fuß ohnehin nicht.
 */
const KANTEN: Record<string, [number, number]> = { de: [0.07, 6.78], en: [0.305, 3.755], ru: [0.07, 7.5], pl: [0.07, 7.24] };

/**
 * Schluss der neuen Startseite: der Satz „für wen", Start und „Agent verbinden", darunter die drei Preise als Kartenfächer (Stefan, 31.12.2026: „den Preis drunter, irgendwie geil gemacht").
 * Ganz unten liegt „Probier's einfach." über die volle Breite, in den Grund geprägt, Weiß zu Silber; die untere Hälfte versinkt im Fuß.
 * Das Türschild steht seit 30.12.2026 (Stefan: "auf Unterseite, nicht auf Startseite") auf /gebaeudereinigung.
 */
export default async function NeuSchluss(_: { qr?: SignQr }) {
  const { t, lang } = await getServerT();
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
        {preise.map(([k, name, p, je]) => <span key={k} data-k={k}>{k === "ultra" ? <Korn art="ultra" /> : null}<b>{name}</b><strong>{euro(p)}</strong><small>{je}</small></span>)}
      </Link>
      <p className={s.netto}>{t("site.bt.g.netto", { plus: euro(einstieg("team")), ultra: euro(einstieg("ultra")) }).replaceAll(" €", "\u00a0€")}</p>
      <Link prefetch={false} href="/register?von=probier" className={s.wort} style={{ "--l": (KANTEN[lang] ?? KANTEN.de)[0], "--r": (KANTEN[lang] ?? KANTEN.de)[1] } as CSSProperties}><span>{t("site.neu.probier")}</span></Link>
    </section>
  );
}
