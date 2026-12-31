import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { MARKET_ON } from "@/lib/market-switch";
import { redirect } from "next/navigation";
import { getServerT } from "@/lib/i18n/server";
import { Fragen, Kopf, Mehr, Seite, Teil, seite as s } from "@/components/neu/Seite";
import Film from "@/components/neu/Film";
import { Benachrichtigen, Bewerten, Einstellen, Zusagen } from "@/components/neu/MarktSzenen";
import MarktAnsicht from "@/components/neu/MarktAnsicht";
import { faqLd } from "@/components/site/SeitenTeile";
import Link from "next/link";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getServerT();
  return { title: `${t("site.mp.metaTitle")} | ${BRAND.name}`, description: t("site.mp.metaDesc"), alternates: { canonical: "/marktplatz" } };
}

const BILD = ["quelle", "fluegel", "morgen", "seide"];

/**
 * Marktplatz im neuen Stil (Stefan, 31.12.2026): die vier Schritte als Film (keine klebende Kamerafahrt mehr, das Scrollen bleibt frei), eine Ansicht zum Anklicken, beide Seiten nebeneinander, Team, Fragen.
 */
export default async function MarktplatzPage() {
  if (!MARKET_ON) redirect("/funktionen");
  const { t } = await getServerT();
  const fragen = [1, 2, 3, 4, 5].map((n) => [t(`site.mp.q${n}`), t(`site.mp.a${n}`)] as [string, string]);
  /* eslint-disable @next/next/no-img-element */
  return (
    <Seite ld={faqLd(fragen)}>
      <Kopf h1={t("site.mp.h")} grau={t("site.mp.hp")} satz={<>{t("site.mp.p")} <b>{t("site.mp.beta")}.</b></>} tasten={[["/register?von=marktplatz", t("site.mp.join")], ["/demo-start?as=free", t("site.mp.try")]]}>
        <Film name={t("site.mp.ab.h")} teile={[1, 2, 3, 4].map((n) => ({ k: `s${n}`, h: t(`site.mp.ab.s${n}`), p: t(`site.mp.ab.s${n}p`), bild: BILD[n - 1], szene: [<Einstellen key="1" />, <Benachrichtigen key="2" />, <Zusagen key="3" />, <Bewerten key="4" />][n - 1] }))} />
      </Kopf>
      <Teil h={t("site.mp.example")} grau id="marktplatz"><MarktAnsicht /></Teil>
      <Teil>
        <div className={s.paar}>
          {([["frei", "glas-reinigung-1", "/register?von=marktplatz", "58% 30%"], ["firma", "team-einsatz-fenster", "/register?von=marktplatz-betrieb", "50% 40%"]] as const).map(([k, b, href, lage]) => (
            <article key={k}>
              <div><img src={`/photos/gross/${b}.webp`} alt="" loading="lazy" decoding="async" style={{ objectPosition: lage }} /></div>
              <h2>{t(`site.mp.${k}.h`)}</h2>
              <ol>{[1, 2, 3].map((n) => <li key={n}><b>{t(`site.mp.${k}.${n}`)}</b><span>{t(`site.mp.${k}.${n}p`)}</span></li>)}</ol>
              <Link prefetch={false} href={href} className={k === "frei" ? s.start : s.zweite}>{t(`site.mp.${k}.cta`)}</Link>
            </article>
          ))}
        </div>
      </Teil>
      <Teil h={t("site.mp.team.h")} p={t("site.mp.team.p")} grau>
        <div className={s.gruppen} aria-hidden>{[2, 3, 4].map((n) => <span key={n}>{[1, 2, 3, 4].slice(0, n).map((i) => <img key={i} src={`/kugel/mp-team-${i}.webp`} alt="" loading="lazy" />)}</span>)}</div>
        <Mehr links={[["/berufe", t("site.mpn.l1")], ["/preise", t("site.mpn.l2")], ["/ablauf", t("site.hero.more")]]} />
      </Teil>
      <Fragen h={t("site.mp.faq")} fragen={fragen} />
    </Seite>
  );
}
