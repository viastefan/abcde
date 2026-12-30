import SiteNav from "@/components/SiteNav";
import { getServerT } from "@/lib/i18n/server";
import s from "./kopf.module.css";

/** Kopf der neuen Startseite: genau das Menü der alten Website, auch das Ausfahren am Handy (Stefan, 30.12.2026). Neu sind nur das einfarbige Logo, am Handy die Start-Taste neben den zwei Strichen, und das Schild (am Rechner unter dem Logo, am Handy kurz daneben), das beim Scrollen verschwindet. */
export default async function NeuKopf() {
  const { t } = await getServerT();
  return (
    <div className={`${s.kopf} site-scope`} data-neu-kopf>
      <SiteNav neu />
      <span className={s.neu}><span>{t("site.neu.dach")}</span><span>{t("site.neu.dach.kurz")}</span></span>
    </div>
  );
}
