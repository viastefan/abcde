import { serifLast } from "@/lib/splitLead";
import Link from "next/link";
import { getServerT } from "@/lib/i18n/server";

/**
 * Abschluss (Website-Umbau 13.12.2026): ein Satz, eine Taste.
 */
export default async function FinaleBand() {
  const { t } = await getServerT();
  return (
    <section className="finale py-28 text-center sm:py-48">
      <h2 className="finale-h mx-auto">{serifLast(t("site.finale.h2"))}</h2>
      <Link
        href="/register?von=finale"
        className="site-btn mt-12 inline-flex h-12 items-center rounded-full px-7 text-[16px] font-bold transition"
      >
        {t("site.cta.start")}
      </Link>
    </section>
  );
}
