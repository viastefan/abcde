import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { getServerT } from "@/lib/i18n/server";
import Gesicht from "@/components/neu/Gesicht";
import Iphone from "@/components/site/Iphone";
import { Kopf, Seite, Teil } from "@/components/neu/Seite";
import k from "@/components/neu/kontakt.module.css";
import Link from "next/link";
import NewsletterForm from "@/components/site/NewsletterForm";
import SeitenLd from "@/components/site/SeitenLd";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getServerT();
  return { title: `${t("site.nl.h")} — ${BRAND.name}`, description: t("site.nl.p"), alternates: { canonical: "/newsletter" } };
}

const STAND = ["ok", "ab", "ungueltig", "spaeter"] as const;

const THEMEN = [["t1", "", ""], ["t2", "/photos/gross/glas-reinigung-1.webp", "60% 40%"], ["t3", "/photos/gross/kueche-reinigung-1.webp", "50% 40%"]] as const;

/** Newsletter im neuen Stil (31.12.2026): Anmeldung auf ruhigem Grau, drei Themen, drei Schritte. Nach Bestätigung oder Abmeldung steht nur die Meldung da. */
export default async function NewsletterPage({ searchParams }: { searchParams: Promise<{ stand?: string }> }) {
  const { t } = await getServerT();
  const x = (await searchParams).stand, stand = STAND.find((y) => y === x), fertig = stand === "ok" || stand === "ab";
  /* eslint-disable @next/next/no-img-element */
  return (
    <Seite schluss={!fertig}>
      <SeitenLd pfad="/newsletter" name="Newsletter" />
      <Kopf h1={stand ? t(`site.nl.s.${stand}.h`) : t("site.nl.h")} satz={stand ? t(`site.nl.s.${stand}.p`) : t("site.nl.p")} tasten={fertig ? [["/", t("site.nl.heim")]] : undefined}
        mehr={fertig ? undefined : <Link prefetch={false} href="/unternehmen#team" className={k.leute}><span aria-hidden><Gesicht wer="stefan" size={42} /><Gesicht wer="ramon" size={42} /></span><span><b>Stefan &amp; Ramon</b>{t("site.nl.leute")}</span></Link>}>
        {!fertig && <div className={k.brief}><NewsletterForm neu /></div>}
      </Kopf>
      {!fertig && (
        <>
          <Teil h={t("site.nl.drin")} grau><ul className={k.drei}>{THEMEN.map(([y, bild, lage]) => <li key={y}><div><h3>{t(`site.nl.${y}`)}</h3><p>{t(`site.nl.${y}d`)}</p></div>{bild ? <img src={bild} alt="" loading="lazy" style={{ objectPosition: lage }} /> : <span aria-hidden><Iphone src="/media/neu/app/handy-heute.webp?v=6" /></span>}</li>)}</ul></Teil>
          <Teil h={t("site.nl.a.h")}><ol className={k.drei}>{["a1", "a2", "a3"].map((y, i) => <li key={y}><div><h3>{t(`site.nl.${y}`)}</h3><p>{t(`site.nl.${y}d`)}</p></div><b aria-hidden>{i + 1}</b></li>)}</ol></Teil>
        </>
      )}
    </Seite>
  );
}
