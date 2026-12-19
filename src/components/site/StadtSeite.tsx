import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import { holidaysOf } from "@/lib/holidays";
import { COUNTRIES, countryName, RULES, stateName } from "@/lib/region";
import { SITE_URL } from "@/lib/siteurl";
import { STAEDTE, stadtBild, stadtSlug, type Stadt } from "@/lib/staedte";

const YEAR = 2027;
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });
const werktag = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay() % 6 !== 0;
const reihe = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} und ${l[l.length - 1]}`);

export function stadtMeta(s: Stadt): Metadata {
  const title = `Reinigungs-App für ${s.name}: Zeiterfassung und Dienstplan | Stundello`;
  const description = `App für Reinigungsfirmen in ${s.name}: Zeiten am Objekt erfassen, Touren planen, Nachweise mit Foto. Mit Feiertagen ${YEAR} und Tipps für ${reihe(s.teile.slice(0, 3))}.`;
  return { title, description, alternates: { canonical: `/blog/${stadtSlug(s)}` }, openGraph: { title, description, images: [stadtBild(s)], type: "article" } };
}

/** Freie Tage in genau dieser Stadt: Bayern regelt Mariä Himmelfahrt je Gemeinde, Augsburg hat das Friedensfest. */
function freieTage(s: Stadt): [string, string][] {
  const out = [...holidaysOf(YEAR, s.region)].filter(([, n]) => !(s.slug === "nuernberg" && n.startsWith("Mariä Himmelfahrt")));
  if (s.slug === "augsburg") out.push([`${YEAR}-08-08`, "Hohes Friedensfest (nur Stadtgebiet)"]);
  return out.sort((x, y) => x[0].localeCompare(y[0]));
}

export default function StadtSeite({ s }: { s: Stadt }) {
  const tage = freieTage(s);
  const werk = tage.filter(([d]) => werktag(d)).length;
  const land = stateName(s.region);
  const regel = RULES[s.region.country];
  const pausen = [...regel.breaks].reverse().map(([ab, min]) => `Mehr als ${String(ab / 60).replace(".", ",")} Stunden Arbeit: ${min} Minuten Pause`);
  const url = `${SITE_URL}/blog/${stadtSlug(s)}`;
  const nah = [...STAEDTE.filter((x) => x !== s && x.region.country === s.region.country && x.region.state === s.region.state), ...STAEDTE.filter((x) => x !== s && x.region.country === s.region.country && x.region.state !== s.region.state)].slice(0, 6);
  const fragen = [
    { q: `Welche App eignet sich für eine Reinigungsfirma in ${s.name}?`, a: `Stundello ist für Reinigungsbetriebe gebaut: Das Team startet die Schicht am Objekt mit einem Tipp, hakt Räume ab und hält das Ergebnis mit Foto fest. Die Leitung plant Touren, gibt Zeiten frei und schickt Berichte an Kunden. Die App läuft auf dem iPhone, auf Android und am Computer.` },
    { q: `Ist Stundello eine Reinigungsfirma in ${s.name}?`, a: `Nein. Stundello ist die Software, mit der Reinigungsfirmen arbeiten. Wer selbst Aufträge annehmen oder vergeben möchte, findet auf dem Marktplatz von Stundello Anfragen nach Ort.` },
    { q: `Wie viele Feiertage gibt es ${YEAR} in ${s.name}?`, a: `${YEAR} sind es ${tage.length} gesetzliche Feiertage, davon fallen ${werk} auf Montag bis Freitag. Stundello trägt die Feiertage für ${land} automatisch in den Dienstplan ein.` },
  ];
  const ld = [
    { "@context": "https://schema.org", "@type": "Article", headline: `Reinigungs-App für ${s.name}`, description: s.eigen, image: `${SITE_URL}${stadtBild(s)}`, datePublished: "2026-12-16", mainEntityOfPage: url, author: { "@type": "Organization", name: "Stundello", url: SITE_URL }, about: { "@type": "City", name: s.name } },
    { "@context": "https://schema.org", "@type": "SoftwareApplication", name: "Stundello", applicationCategory: "BusinessApplication", operatingSystem: "iOS, Android, Web", url: SITE_URL, areaServed: { "@type": "City", name: s.name } },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: fragen.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Wissen", item: `${SITE_URL}/blog` }, { "@type": "ListItem", position: 2, name: s.name, item: url }] },
  ];
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
        <article className="bl">
          <p className="bl-meta"><Link href="/blog">Wissen</Link> {land === s.name ? countryName(s.region.country) : land}</p>
          <h1>Reinigungs-App für {s.name}. <span>Zeiten, Dienstplan und Nachweise an einem Ort.</span></h1>
          <Image src={stadtBild(s)} alt="Reinigung im Objekt, Symbolbild" width={1400} height={760} priority className="bl-img" />
          <p className="st-cut">Stundello ist eine App für Reinigungsfirmen in {s.name}. Das Team erfasst seine Zeit direkt am Objekt, die Leitung plant Touren von {s.teile[0]} bis {s.teile[s.teile.length - 1]} und der Kunde bekommt einen Bericht mit Fotos.</p>
          <div className="bl-body">
            <section><h2>Was {s.name} besonders macht</h2><p>{s.eigen}</p><p className="st-tip"><b>Unser Rat:</b> {s.tipp}</p></section>
            <section><h2>Was hier gereinigt wird</h2><ul>{s.objekte.map((o) => <li key={o}>{o}</li>)}</ul><p>Jedes Objekt bekommt in Stundello Adresse, Räume, Schlüssel und Hinweise. Wer zum ersten Mal hinkommt, weiß sofort, was zu tun ist.</p></section>
            <section>
              <h2>Feiertage {YEAR} in {s.name}</h2>
              <p>{tage.length} gesetzliche Feiertage, {werk} davon fallen auf Montag bis Freitag.</p>
              <ul className="st-days">{tage.map(([d, n]) => <li key={d + n}><b>{n}</b><span>{day(d)}</span></li>)}</ul>
            </section>
            <section><h2>Pausen und Ruhezeit</h2><p>In {COUNTRIES.find((x) => x.id === s.region.country)!.id === "CH" ? "der Schweiz" : countryName(s.region.country)} gilt das {regel.law}. Zwischen zwei Schichten liegen mindestens {regel.restHours} Stunden Ruhe. Stundello warnt, bevor ein Plan dagegen verstößt.</p><ul>{pausen.map((p) => <li key={p}>{p}</li>)}</ul></section>
            <section><h2>Wer vor Ort hilft</h2><p>{s.kammer ? `Für Fragen zu Anmeldung, Ausbildung und Betrieb ist in ${s.name} die ${s.kammer} zuständig.` : `In der Deutschschweiz gilt für viele Betriebe der Gesamtarbeitsvertrag der Reinigungsbranche. Auskunft in ${s.name} geben die Gemeinde und die Ausgleichskasse.`}</p></section>
            {fragen.map((f) => <section key={f.q}><h2>{f.q}</h2><p>{f.a}</p></section>)}
            <div className="st-acts"><Link href="/demo-start">Neu testen</Link><Link href="/preise">Preise ansehen</Link></div>
            <p className="bl-note">Stand 16. Dezember 2026. Das ist eine Orientierung und ersetzt keine Rechtsberatung.</p>
          </div>
          <h2 className="bl-more">Auch in diesen Städten</h2>
          <div className="st-chips">{nah.map((x) => <Link key={x.slug} href={`/blog/${stadtSlug(x)}`}>{x.name}</Link>)}<Link href="/blog#staedte">Alle Städte</Link></div>
        </article>
        <SiteFooter />
      </main>
    </div>
  );
}

/** Alle Städte nach Land, auf der Wissens-Seite. */
export function StadtListe() {
  return (
    <section id="staedte" className="st-list">
      <h2>Stundello in deiner Stadt</h2>
      {COUNTRIES.map((c) => (
        <div key={c.id}>
          <h3>{c.name}</h3>
          <div className="st-chips">{STAEDTE.filter((s) => s.region.country === c.id).sort((x, y) => x.name.localeCompare(y.name, "de")).map((s) => <Link key={s.slug} href={`/blog/${stadtSlug(s)}`}>{s.name}</Link>)}</div>
        </div>
      ))}
    </section>
  );
}
