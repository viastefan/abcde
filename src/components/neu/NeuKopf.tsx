import SiteNav from "@/components/SiteNav";
import { getServerT } from "@/lib/i18n/server";
import s from "./kopf.module.css";

/** Kopf der neuen Startseite: genau das Menü der alten Website, auch das Ausfahren am Handy (Stefan, 30.12.2026). Neu sind nur das einfarbige Logo und das Schild unter dem Logo, das beim Scrollen verschwindet. Am Handy ist es genau die Kopfzeile der Unterseiten. */
export default async function NeuKopf() {
  const { t } = await getServerT();
  return (
    <div className={`${s.kopf} site-scope`} data-neu-kopf>
      <SiteNav neu />
      <span className={s.neu}>{t("site.neu.dach")}</span>
    </div>
  );
}
