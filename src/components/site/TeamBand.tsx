import { Fragment } from "react";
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
  const titel = t("site.mp.team.h");
  const teile = titel.split(", ");
  return (
    <section className="tb" aria-label={t("site.mp.team.h")}>
      <i className="tb-raster" aria-hidden />
      <div className="tb-gruppen" aria-hidden>
        {[2, 3, 4].map((n, g) => (
          <Fragment key={n}>
            {g > 0 && <i className="tb-plus"><svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M5 1v8M1 5h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg></i>}
            <span className="tb-gruppe" style={{ ["--g" as string]: g }}>
              {KOEPFE.slice(0, n).map((src, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={src} src={src} alt="" width={56} height={56} loading="lazy" style={{ ["--i" as string]: i }} />
              ))}
            </span>
          </Fragment>
        ))}
      </div>
      {/* Drei Satzteile, drei Gruppen: jeweils ein Teil der Überschrift und seine Gruppe treten zusammen hervor. */}
      <h2>{teile.length === 3 ? teile.map((x, i) => <span key={i} className="tb-wort" style={{ ["--g" as string]: i }}>{x}{i < 2 ? ", " : ""}</span>) : titel}</h2>
      <p>{t("site.mp.team.p")}</p>
      <Link prefetch={false} href={href} className="site-btn inline-flex h-12 items-center px-5 text-[15px] font-semibold">{t(knopf ?? "site.mp.join")}</Link>
    </section>
  );
}
