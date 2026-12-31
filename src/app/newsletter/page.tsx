import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { getServerT } from "@/lib/i18n/server";
import { Buehne, Karten, Kopf, Seite, Teil } from "@/components/neu/Seite";
import k from "@/components/neu/kontakt.module.css";
import Link from "next/link";
import NewsletterForm from "@/components/site/NewsletterForm";
import SeitenLd from "@/components/site/SeitenLd";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getServerT();
  return { title: `${t("site.nl.h")} — ${BRAND.name}`, description: t("site.nl.p"), alternates: { canonical: "/newsletter" } };
}

const STAND = ["ok", "ab", "ungueltig", "spaeter"] as const;

const THEMEN = [["t1", "/media/neu/app/plan.webp?v=3", "0% 0%"], ["t2", "/photos/gross/glas-reinigung-1.webp", "60% 40%"], ["t3", "/photos/gross/kueche-reinigung-1.webp", "50% 40%"]] as const;

/** Newsletter im neuen Stil (31.12.2026): Anmeldung auf der Bühne, drei Themen, drei Schritte. Nach Bestätigung oder Abmeldung steht nur die Meldung da. */
export default async function NewsletterPage({ searchParams }: { searchParams: Promise<{ stand?: string }> }) {
  const { t } = await getServerT();
  const x = (await searchParams).stand, stand = STAND.find((y) => y === x), fertig = stand === "ok" || stand === "ab";
  /* eslint-disable @next/next/no-img-element */
  return (
    <Seite schluss={!fertig}>
      <SeitenLd pfad="/newsletter" name="Newsletter" />
      <Kopf h1={stand ? t(`site.nl.s.${stand}.h`) : t("site.nl.h")} satz={stand ? t(`site.nl.s.${stand}.p`) : t("site.nl.p")} tasten={fertig ? [["/", t("site.nl.heim")]] : undefined}
        mehr={fertig ? undefined : <Link prefetch={false} href="/unternehmen#team" className={k.leute}><span aria-hidden><img src="/images/stefan-480w.webp" alt="" width={42} height={42} /><img src="/images/ramon-960w.webp" alt="" width={42} height={42} /></span><span><b>Stefan &amp; Ramon</b>{t("site.nl.leute")}</span></Link>}>
        {!fertig && <Buehne bild="morgen"><div className={k.brief}><NewsletterForm neu /></div></Buehne>}
      </Kopf>
      {!fertig && (
        <>
          <Teil h={t("site.nl.drin")} grau><Karten karten={THEMEN.map(([y, bild, lage]) => ({ h: t(`site.nl.${y}`), p: t(`site.nl.${y}d`), bild: <img src={bild} alt="" loading="lazy" style={{ objectPosition: lage }} /> }))} /></Teil>
          <Teil h={t("site.nl.a.h")}><Karten karten={[["a1", "formular"], ["a2", "freigabe"], ["a3", "einstellungen"]].map(([y, z]) => ({ z, h: t(`site.nl.${y}`), p: t(`site.nl.${y}d`) }))} /></Teil>
        </>
      )}
    </Seite>
  );
}
