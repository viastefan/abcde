import SeitenLd from "@/components/site/SeitenLd";
import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";

export const metadata: Metadata = {
  title: `AGB — ${BRAND.name}`,
  description:
    "Allgemeine Geschäftsbedingungen für Stundello: Geltungsbereich, Leistungen, Tarife, Laufzeit und Kündigung, Haftung und Schlussbestimmungen.",
  alternates: { canonical: "/agb" },
  robots: { index: true, follow: true },
};

/**
 * AGB (21.12.2026, neu angelegt — vorher gab es keine AGB-Seite):
 * exakt gleich aufgebaut wie Datenschutz und Impressum (gleiche Vorlage,
 * gleiche zentrierte Spalte). Anbieter-Daten stehen im Impressum.
 * Rechtlich geprüft ist der Text noch nicht.
 */
type Section = { title: string; paragraphs: string[] };
const sections: Section[] = [
  {
    title: "Geltungsbereich",
    paragraphs: [
      "Diese Allgemeinen Geschäftsbedingungen gelten für die Nutzung von Stundello durch Unternehmen und deren Beschäftigte. Anbieter von Stundello ist die im Impressum genannte Person. Abweichende Bedingungen der Kunden gelten nur, wenn wir ihnen ausdrücklich schriftlich zustimmen.",
      "Stundello richtet sich an Betriebe, nicht an Verbraucher. Mit der Registrierung erkennt die registrierende Person diese Bedingungen für ihre Firma an.",
    ],
  },
  {
    title: "Leistungsbeschreibung",
    paragraphs: [
      "Stundello ist eine Software für Dienstplanung, Arbeitszeiten und Teamorganisation in Betrieben. Sie läuft als Web-Anwendung und als App. Dazu gehören je nach Tarif unter anderem Schichtpläne, Arbeitszeiten, Abwesenheiten, Aufgaben, Team-Chat und Berichte.",
      "Der Assistent Nello ist Teil der Software und unterstützt bei Planung und Auswertung. Vorschläge von Nello werden erst wirksam, wenn ein Mensch sie bestätigt.",
      "Wir entwickeln Stundello laufend weiter. Funktionen können sich ändern, dazukommen oder entfallen, solange der vereinbarte Zweck für bestehende Kunden im Kern erhalten bleibt.",
    ],
  },
  {
    title: "Vertragsschluss und Konto",
    paragraphs: [
      "Der Vertrag kommt mit der Registrierung eines Firmenkontos zustande. Die Person, die das Konto anlegt, verwaltet die Firma in Stundello und lädt ihr Team ein.",
      "Die Angaben bei der Registrierung müssen stimmen. Zugangsdaten sind vertraulich zu behandeln. Was über ein Konto geschieht, verantwortet die Firma, bis sie uns einen Missbrauch meldet.",
    ],
  },
  {
    title: "Tarife und Zahlung",
    paragraphs: [
      "Stundello gibt es in einem kostenlosen und in kostenpflichtigen Tarifen. Es gelten die Preise, die auf der Seite Preise stehen. Kostenpflichtige Tarife werden je Beschäftigten und Monat abgerechnet, die Abrechnung erfolgt über den dort genannten Zahlungsdienstleister.",
      "Ein Tarifwechsel wirkt ab dem nächsten Abrechnungszeitraum, wenn im Tarif nichts anderes steht. Die kostenlose Nutzung kann jederzeit ohne Angabe von Gründen beendet werden, von beiden Seiten.",
      "Zu einem kostenpflichtigen Tarif kann die Wunsch-Garantie dazugebucht werden. Sie wird einmalig bezahlt, gilt zwölf Monate ab Zahlung und verlängert sich nicht. In dieser Zeit bauen wir Änderungswünsche der Firma in Stundello ein, wenn sie in den Rahmen passen, der auf der Seite Wunsch-Garantie beschrieben ist. Angenommene Wünsche setzen wir auch nach Ablauf noch um. Ein fester Termin ist damit nicht zugesagt. Eingebaute Funktionen können allen Kunden zur Verfügung stehen. Gesetzliche Rechte bleiben unberührt.",
    ],
  },
  {
    title: "Laufzeit und Kündigung",
    paragraphs: [
      "Kostenpflichtige Tarife laufen auf unbestimmte Zeit und können von beiden Seiten jederzeit zum Ende des laufenden Abrechnungszeitraums gekündigt werden, im Konto oder per E-Mail an uns.",
      "Nach der Kündigung bleibt das Konto bis zum Ende des bezahlten Zeitraums nutzbar. Die Firma kann ihre Daten vorher exportieren. Wie ein Konto gelöscht wird, steht auf der Seite Konto löschen.",
    ],
  },
  {
    title: "Pflichten der Kunden",
    paragraphs: [
      "Die Firma nutzt Stundello nur für ihre eigenen betrieblichen Zwecke. Sie trägt dafür Sorge, dass ihre Beschäftigten die Software ordnungsgemäß nutzen und dass die eingegebenen Daten stimmen.",
      "Untersagt sind insbesondere der Versuch, fremde Konten zu übernehmen, die Software zu kopieren oder zu verkaufen und Inhalte einzustellen, die gegen geltendes Recht verstoßen.",
    ],
  },
  {
    title: "Verfügbarkeit",
    paragraphs: [
      "Wir bemühen uns um einen stabilen Betrieb, schulden aber keine ununterbrochene Verfügbarkeit. Wartungen und Störungen können die Nutzung vorübergehend einschränken. Wichtige Wartungen kündigen wir nach Möglichkeit vorher an.",
    ],
  },
  {
    title: "Haftung",
    paragraphs: [
      "Wir haften nach den gesetzlichen Vorschriften. Bei einfacher Fahrlässigkeit haften wir nur für Schäden aus der Verletzung wesentlicher Vertragspflichten und begrenzt auf den vertragstypisch vorhersehbaren Schaden. Die Haftung für Vorsatz, grobe Fahrlässigkeit und für Schäden an Leben, Körper und Gesundheit bleibt unberührt.",
      "Für Entscheidungen, die eine Firma auf Grundlage von Plänen, Zeiten oder Auswertungen in Stundello trifft, bleibt die Firma verantwortlich. Nello bereitet vor, ein Mensch entscheidet.",
    ],
  },
  {
    title: "Datenschutz",
    paragraphs: [
      "Wie Stundello mit Daten umgeht, steht in der Datenschutzerklärung. Verarbeiten wir Daten im Auftrag einer Firma, gilt ergänzend der Auftragsverarbeitungsvertrag, den wir auf Anfrage bereitstellen.",
    ],
  },
  {
    title: "Änderungen dieser Bedingungen",
    paragraphs: [
      "Ändern sich diese Bedingungen wesentlich, weisen wir registrierte Firmen vorher per E-Mail oder in der App darauf hin. Widerspricht eine Firma nicht innerhalb von vier Wochen nach dem Hinweis, gilt die Änderung als angenommen. Auf diese Folge weisen wir im Hinweis ausdrücklich hin.",
    ],
  },
  {
    title: "Schlussbestimmungen",
    paragraphs: [
      "Es gilt deutsches Recht. Sollten einzelne Bestimmungen unwirksam sein, bleibt der Rest wirksam. Stand: 21. Dezember 2026.",
    ],
  },
];

export default function AgbPage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
    <main className="legal-main mx-auto w-full max-w-3xl px-4 sm:px-6">
        <SeitenLd pfad="/agb" name="AGB" />

      <PageHero
        title="AGB"
        text="Die Bedingungen für die Nutzung von Stundello — kurz und in klaren Worten. Stand: 21. Dezember 2026."
      />

      <section className="mt-10 w-full sm:mt-14">
        {sections.map((s) => (
          <article key={s.title} className="border-t border-divider py-9 first:border-t-0 first:pt-0">
            <h2 className="text-2xl font-bold tracking-tight">{s.title}</h2>
            {s.paragraphs.map((p, i) => (
              <p key={i} className="mt-3 text-[16px] leading-[1.65] text-soft">
                {p}
              </p>
            ))}
          </article>
        ))}
      </section>

      <div className="mt-20">
        <SiteFooter />
      </div>
    </main>
    <SiteChat />
    </div>
  );
}
