import SeitenLd from "@/components/site/SeitenLd";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import { COUNTRIES } from "@/lib/region";
import { holidayTable } from "@/lib/wissen";

export const metadata: Metadata = {
  title: "Feiertage 2027 in Deutschland, Österreich und der Schweiz | Stundello",
  description: "Alle gesetzlichen Feiertage 2027 nach Bundesland und Kanton auf einen Blick.",
  alternates: { canonical: "/feiertage" },
};
const YEAR = 2027;
const MON = ["Jan", "Feb", "März", "Apr", "Mai", "Juni", "Juli", "Aug", "Sep", "Okt", "Nov", "Dez"];
const datum = (d: string) => new Date(`${d}T12:00:00Z`);
const wochentag = (d: string) => datum(d).toLocaleDateString("de-DE", { weekday: "long", timeZone: "UTC" });
const ganz = (d: string) => datum(d).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const amWochenende = (d: string) => [0, 6].includes(datum(d).getUTCDay());

/**
 * Feiertage (Stefan, 23.12.2026): ruhige Nachschlage-Seite im Aufbau der Wissens-Beiträge (`bga`). Links die drei
 * Länder zum Springen, rechts je Land eine Karte: Datum als kleine Kalender-Kachel, Name, Wochentag und wo der
 * Tag gilt. Nichts ist eingeklappt, alle Tage stehen offen da. Stil: `fg` am Ende von site-head.css.
 */
export default function FeiertagePage() {
  const laender = COUNTRIES.map((c) => {
    const tage = holidayTable(c.id, YEAR);
    return { ...c, tage, ueberall: tage.filter((r) => !r.states).length, we: tage.filter((r) => amWochenende(r.date)).length };
  });
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <SeitenLd pfad="/feiertage" name="Feiertage" />
        <article className="bga fg">
          <header className="bga-kopf">
            <p className="bga-meta"><span className="bga-tag">Nachschlagen</span><span>Deutschland, Österreich und Schweiz</span></p>
            <h1>Feiertage {YEAR}.</h1>
            <p className="bga-lead">Nach Bundesland und Kanton, so wie Stundello sie im Dienstplan führt.</p>
          </header>
          <div className="bga-raster">
            <nav className="bga-inhalt" aria-label="Auf dieser Seite">
              <b>Auf dieser Seite</b>
              <ol>
                {laender.map((c) => <li key={c.id}><a href={`#${c.id.toLowerCase()}`}>{c.name}</a></li>)}
                <li><a href="#abweichungen">Abweichungen vor Ort</a></li>
              </ol>
            </nav>
            <div className="fg-spalte">
              {laender.map((c) => (
                <section key={c.id} id={c.id.toLowerCase()} className="fg-land">
                  <h2>{c.name}</h2>
                  <p className="fg-zahl">
                    <span><b>{c.tage.length}</b> Feiertage</span>
                    <span><b>{c.ueberall}</b> {c.stateWord === "Kanton" ? "in allen Kantonen" : "im ganzen Land"}</span>
                    <span><b>{c.we}</b> am Wochenende</span>
                  </p>
                  <ul className="fg-liste">
                    {c.tage.map((r) => {
                      const d = datum(r.date);
                      return (
                        <li key={r.date + r.name} className={amWochenende(r.date) ? "ist-we" : undefined}>
                          <time dateTime={r.date} className="fg-tag" aria-label={ganz(r.date)}>
                            <b aria-hidden>{d.getUTCDate()}</b>
                            <span aria-hidden>{MON[d.getUTCMonth()]}</span>
                          </time>
                          <div className="fg-tx">
                            <b>{r.name}{amWochenende(r.date) && <i className="fg-we">Wochenende</i>}</b>
                            <span>{wochentag(r.date)}{r.states ? "" : c.stateWord === "Kanton" ? " · alle Kantone" : " · bundesweit"}</span>
                            {r.states && <small>{r.states.join(", ")}</small>}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
              <p id="abweichungen" className="fg-note">Einzelne Gemeinden und Bezirke weichen ab, zum Beispiel beim Augsburger Friedensfest, bei Mariä Himmelfahrt in Bayern oder in den Kantonen Aargau, Freiburg und Solothurn.</p>
            </div>
          </div>
          <section className="bga-los">
            <div>
              <h2>Feiertage im Dienstplan</h2>
              <p>Stundello führt die Feiertage deines Bundeslands oder Kantons im Dienstplan.</p>
            </div>
            <div className="bga-los-acts">
              <Link prefetch={false} href="/register?von=feiertage" className="site-btn inline-flex h-12 items-center px-5 text-[15px] font-semibold">Kostenlos starten</Link>
              <Link prefetch={false} href="/funktionen" className="bga-zweit">Funktionen ansehen</Link>
            </div>
          </section>
        </article>
        <SiteFooter />
      </main>
    </div>
  );
}
