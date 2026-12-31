import Spitze from "@/components/site/Spitze";
import Link from "next/link";
import { getServerT } from "@/lib/i18n/server";

/**
 * Vertrauen (Website-Umbau 13.12.2026): vier kurze Antworten, jede aus
 * dem Produkt belegt — Zählung (lib/tarif.ts abrechenbareMitarbeiter),
 * Kunden-Rolle (api/inspections), Prüfsummen-Kette (lib/protocol.ts),
 * Kündigung zum Monatsende ohne Löschen (Einstellungen → Abo).
 */
const PUNKTE = ["site.vertrauen.1", "site.vertrauen.2", "site.vertrauen.3", "site.vertrauen.4"];

export default async function SiteVertrauen() {
  const { t } = await getServerT();
  return (
    <section id="fragen" className="scroll-mt-28 py-20 sm:py-32">
      <h2 className="max-w-3xl">{t("site.vertrauen.h2")}</h2>
      <div className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-2">
        {PUNKTE.map((p) => (
          <div key={p}>
            <h3>{t(`${p}.q`)}</h3>
            <p className="mt-2 text-soft">{t(`${p}.a`)}</p>
          </div>
        ))}
      </div>
      <Link prefetch={false} href="/faq" className="site-link mt-12 inline-block text-[18px] font-bold">
        {t("site.vertrauen.link")}<Spitze />
      </Link>
    </section>
  );
}
