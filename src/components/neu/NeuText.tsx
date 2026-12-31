import { getServerT } from "@/lib/i18n/server";
import s from "./abschnitte.module.css";

/** Für wen Stundello gemacht ist: nur ein großer Satz, mittig, etwa fünf Zeilen (Stefan, 31.12.2026). */
export default async function NeuText() {
  const { t } = await getServerT();
  return <section className={s.satz}><h2>{t("site.neu.fuer.a")} <span>{t("site.neu.fuer.b")}</span></h2></section>;
}
