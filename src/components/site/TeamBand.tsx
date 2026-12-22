import Link from "next/link";
import { getServerT } from "@/lib/i18n/server";

/**
 * „Zu zweit, zu dritt, zu viert." groß herausgestellt (Stefan, 22.12.2026): drei Gruppen aus
 * Symbolbildern (public/kugel, Nachweis dort in CREDITS.md) wachsen von zwei auf vier Köpfe.
 * Auf dem Marktplatz groß, auf der Startseite als Hinweis mit Link dorthin. `knopf` ist ein Text-Schlüssel.
 */
const KOEPFE = ["/kugel/mp-team-1.webp", "/kugel/mp-team-2.webp", "/kugel/mp-team-3.webp", "/kugel/mp-team-4.webp"];

export default async function TeamBand({ href = "/register?von=marktplatz", knopf }: { href?: string; knopf?: string }) {
  const { t } = await getServerT();
  return (
    <section className="tb" aria-label={t("site.mp.team.h")}>
      <i className="tb-raster" aria-hidden />
      <div className="tb-gruppen" aria-hidden>
        {[2, 3, 4].map((n, g) => (
          <span key={n} className="tb-gruppe" style={{ ["--g" as string]: g }}>
            {KOEPFE.slice(0, n).map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={src} src={src} alt="" width={56} height={56} loading="lazy" style={{ ["--i" as string]: i }} />
            ))}
          </span>
        ))}
      </div>
      <h2>{t("site.mp.team.h")}</h2>
      <p>{t("site.mp.team.p")}</p>
      <Link href={href} className="site-btn inline-flex h-12 items-center px-5 text-[15px] font-semibold">{t(knopf ?? "site.mp.join")}</Link>
    </section>
  );
}
