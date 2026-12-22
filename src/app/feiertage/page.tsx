import SeitenLd from "@/components/site/SeitenLd";
import type { Metadata } from "next";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import { COUNTRIES } from "@/lib/region";
import { holidayTable } from "@/lib/wissen";

export const metadata: Metadata = {
  title: "Feiertage 2027 in Deutschland, Österreich und der Schweiz | Stundello",
  description: "Alle gesetzlichen Feiertage 2027 nach Bundesland und Kanton auf einen Blick.",
  alternates: { canonical: "/feiertage" },
};
const YEAR = 2027;
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

export default function FeiertagePage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <SeitenLd pfad="/feiertage" name="Feiertage" />
        <div className="bl">
          <h1>Feiertage {YEAR}. <span>Nach Bundesland und Kanton, so wie Stundello sie im Dienstplan führt.</span></h1>
          <div className="ft">
            {COUNTRIES.map((c) => (
              <section key={c.id} id={c.id.toLowerCase()}>
                <h2>{c.name}</h2>
                <ul>
                  {holidayTable(c.id, YEAR).map((r) => (
                    <li key={r.date + r.name}><b>{r.name}</b><span>{day(r.date)}</span>{r.states && <small>{r.states.join(", ")}</small>}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <p className="bl-note">Einzelne Gemeinden und Bezirke weichen ab, zum Beispiel beim Augsburger Friedensfest, bei Mariä Himmelfahrt in Bayern oder in den Kantonen Aargau, Freiburg und Solothurn.</p>
        </div>
        <SiteFooter />
      </main>
    </div>
  );
}
