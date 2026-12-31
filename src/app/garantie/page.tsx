import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { Fragen, Karten, Kopf, Mehr, Seite, Teil } from "@/components/neu/Seite";
import Wunsch from "@/components/neu/Wunsch";
import { Haken } from "@/components/neu/Szenen";
import s from "@/components/neu/preise.module.css";
import { faqLd } from "@/components/site/SeitenTeile";
import { GARANTIE_EUR, euro } from "@/lib/tarif";
import { GARANTIE_TEXT } from "@/lib/garantie-text";
import { getServerT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await getServerT();
  const x = GARANTIE_TEXT[lang] ?? GARANTIE_TEXT.de;
  return { title: `${x.name} | ${BRAND.name}`, description: x.meta, alternates: { canonical: "/garantie" } };
}

/** Wunsch-Garantie im neuen Stil (Stefan, 31.12.2026): Versprechen, Szene, Weg, Rahmen im Klartext, Fragen. Der Rahmen gilt auch für die KI-Prüfung. */
export default async function GarantiePage() {
  const { t, lang } = await getServerT();
  const x = GARANTIE_TEXT[lang] ?? GARANTIE_TEXT.de, [h, hell] = x.h.split(/(?<=\?) /), [r, r2] = x.rahmenH.split(/(?<=,) /), Z = ["wunsch", "freigabe", "kontrolle", "glocke"];
  return (
    <Seite ld={faqLd(x.f)}>
      <Kopf h1={h} grau={hell} satz={x.p} tasten={[["/register?von=garantie", x.knopf], ["/preise", t("site.mpn.l2")]]}><Wunsch /></Kopf>
      <Teil h={`${euro(GARANTIE_EUR)}`} hell={`${x.einmal}. ${x.rund}`} grau><Karten spalten={4} karten={x.plus.map((p, i) => ({ z: ["aufgaben", "zauber", "pokal", "glocke"][i], h: p, p: "" }))} /></Teil>
      <Teil h={x.wegH}><Karten spalten={4} karten={x.weg.map(([a, b], i) => ({ z: Z[i], h: a, p: b }))} /></Teil>
      <Teil h={r} hell={r2} grau>
        <div className={s.zwei}>
          <article><h3>{x.drinH}</h3><ul>{x.drin.map((l) => <li key={l}><Haken /><span>{l}</span></li>)}</ul></article>
          <article><h3>{x.nichtH}</h3><ul>{x.nicht.map((l) => <li key={l}><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden><path d="M3 6h6" /></svg><span>{l}</span></li>)}</ul><p className={s.dazu}>{x.nichtP}</p></article>
        </div>
      </Teil>
      <Fragen h={x.fH} fragen={x.f} />
      <Mehr links={[["/preise", t("site.mpn.l2")], ["/funktionen", t("site.nav.funktionen")]]} />
    </Seite>
  );
}
