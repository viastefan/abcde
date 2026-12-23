import SeitenLd from "@/components/site/SeitenLd";
import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";

export const metadata: Metadata = {
  title: `Datenschutz — ${BRAND.name}`,
  description:
    "Wie Stundello mit deinen Daten umgeht: was gespeichert wird, wo es liegt (Frankfurt oder Nürnberg, EU), wofür es genutzt wird und wie du alles einsiehst, herunterlädst oder löschst.",
  alternates: { canonical: "/datenschutz" },
  robots: { index: true, follow: true },
};

/**
 * Stand 16.12.2026, aus dem Code abgeleitet. Kommt ein Dienst oder eine Datenart
 * dazu, hier UND in ios/Stundello/PrivacyInfo.xcprivacy und ios/STORE.md nachziehen.
 * Rechtlich geprüft ist der Text noch nicht.
 */
type Section = { title: string; paragraphs: string[]; list?: [string, string][] };
const sections: Section[] = [
  {
    title: "Wer verantwortlich ist",
    paragraphs: [
      "Für Website, App, Konto und Marktplatz ist der Anbieter verantwortlich. Name, Anschrift und E-Mail stehen im Impressum. Dorthin kannst du jede Frage zum Datenschutz schicken.",
      "Arbeitest du mit Stundello für eine Firma, entscheidet die Firma über deine Arbeitsdaten: Zeiten, Pläne, Aufgaben, Berichte. Wir verarbeiten sie dann in ihrem Auftrag. Wende dich für diese Daten zuerst an deine Firma.",
    ],
  },
  {
    title: "Was gespeichert wird",
    paragraphs: ["Nur das, was du oder dein Team eingebt, und was für den Betrieb nötig ist."],
    list: [
      ["Konto", "Name, E-Mail-Adresse, Profilbild, Rolle, Sprache und angemeldete Geräte."],
      ["Chat", "Nachrichten und Anhänge, wen du blockiert hast und Meldungen mit Wortlaut, Grund und deinem Namen. Eine Meldung sieht deine Leitung. Betrifft sie die einzige Leitung, sieht sie das Stundello-Team."],
      ["Arbeit", "Zeiten, Pausen, Fahrten, Pläne, Aufgaben, Abwesenheiten und Verfügbarkeit. Je nach Firma auch Stundenlohn, Löhne, Verträge und Vertragsänderungen mit deiner Antwort."],
      ["Abwesenheit", "Bei einer Krankmeldung nur, dass und wie lange du fehlst. Trag bitte keine Diagnose ein."],
      ["Standort", "Beim Start und Ende einer Schicht und wenn du ihn selbst teilst."],
      ["Fotos und Dateien", "Aus Rundgängen, Chat, Belegen, Objekten und Formularen, und was du Aven schickst."],
      ["Nachrichten", "Chat im Team, Nachrichten zu Aufträgen und Hinweise der App."],
      ["Firma", "Objekte, Kunden, Ansprechpartner, Geräte, Material, Angebote, Rechnungen und Schlüssel."],
      ["Technik", "IP-Adresse und Zeitpunkt deiner Zugriffe beim Hosting, zum Schutz vor Missbrauch und zur Fehlersuche."],
    ],
  },
  {
    title: "Standort",
    paragraphs: [
      "Stundello erfasst deinen Standort, wenn du eine Schicht startest oder beendest. So steht der Einsatzort bei deiner Arbeitszeit. Im Hintergrund ortet die App nicht, und ohne Erlaubnis funktioniert sie genauso.",
      "Nach jeder Schicht vergleicht Stundello nach festen Regeln Ort, Plan und Zeiten: Entfernung zum Objekt, Abweichung vom Plan, Pausen, Länge, Überschneidungen und ob das iPhone einen künstlichen Standort meldet. Heraus kommt nur ein Hinweis. Du siehst ihn im selben Wortlaut wie deine Leitung und kannst ihn erklären. Er ändert weder Zeit noch Lohn, darüber entscheidet ein Mensch.",
      "Live zeigt die App deinen Standort nur, wenn deine Leitung es freigibt und du selbst zustimmst. Du wählst, wer ihn sieht. Mit dem Schichtende ist er weg. Im Chat teilst du einen Ort nur, wenn du ihn selbst schickst.",
      "Auf dem Marktplatz schätzen wir beim ersten Öffnen deine Stadt aus der IP-Adresse, damit du Aufträge in der Nähe siehst. Gespeichert wird erst der Ort, den du im Profil einträgst.",
    ],
  },
  {
    title: "Aven und künstliche Intelligenz",
    paragraphs: [
      "Aven fragt dich, bevor er ein Sprachmodell nutzt. Erlaubst du es, gehen deine Frage, deine Anhänge und die nötigen Firmendaten über Vercel an Anthropic in den USA. Dazu gehören Namen und E-Mail-Adressen im Team, Objekte, Pläne, Aufgaben und Zeiten. Dasselbe gilt, wenn Aven Belege, Fotos oder Listen für dich liest.",
      "Ohne Erlaubnis antwortet Aven nach festen Regeln auf unserem Server. Du kannst sie in den Einstellungen unter Datenschutz jederzeit zurücknehmen. Aven ändert nichts ohne deine Bestätigung und entscheidet nicht über Menschen.",
      "Sprichst du mit Aven, wandelt am iPhone Apple und im Browser dessen Anbieter deine Worte in Text um. Stundello speichert keine Aufnahme.",
      "Verbindest du eine eigene KI, zum Beispiel Claude, ChatGPT oder Gemini, sieht sie mit deinen Rechten die Daten deiner Firma. Du kannst die Verbindung jederzeit trennen.",
    ],
  },
  {
    title: "Marktplatz",
    paragraphs: [
      "Dein Profil auf dem Marktplatz ist freiwillig: Ort, Umkreis, Arbeiten, Erfahrung, Sprachen, Ausrüstung, freie Tage und Wunschlohn. Firmen sehen es, wenn du dich auf einen Auftrag meldest. Erlaubst du „Betriebe dürfen mich finden“, sehen sie auch beim Suchen deinen Vornamen mit Anfangsbuchstabe, Ort, Entfernung, Arbeiten, Erfahrung, Sprachen und Sterne, aber keine E-Mail, keinen Nachnamen und kein Foto. Das schaltest du im Profil jederzeit ab. Die genaue Adresse eines Auftrags siehst du erst nach der Zusage.",
      "Willst du Aufträge annehmen, fragen wir einmal Name, Geburtsdatum, Anschrift, Steuernummer, Steuer-ID, Versicherung und deine Gewerbeanmeldung ab. Das liegt verschlüsselt bei uns. Firmen sehen davon nur, dass du freigeschaltet bist, und nach einer Zusage Name und Anschrift in der Auftragsbestätigung. Verlangt das Gesetz eine Meldung an die Finanzverwaltung, geben wir die nötigen Angaben und Umsätze weiter.",
      "Zu jeder Zusage speichern wir einen Beleg: wer, was, wann, zu welchem Preis und was beide Seiten bestätigt haben.",
      "Die Prozentzahl zeigt, wie gut Auftrag und Profil zusammenpassen. Sie rechnet mit Entfernung, Arbeit, Zeit, Lohn und Erfahrung. Sie sortiert nur vor, die Entscheidung trifft immer ein Mensch.",
    ],
  },
  {
    title: "Wofür und auf welcher Grundlage",
    paragraphs: ["Wir nutzen deine Daten nicht für Werbung und verkaufen sie nicht."],
    list: [
      ["Vertrag", "Konto, Zeiterfassung, Planung, Chat, Marktplatz und Bezahlung (Art. 6 Abs. 1 b DSGVO)."],
      ["Gesetz", "Aufbewahrung von Arbeitszeiten, Löhnen und Rechnungen (Art. 6 Abs. 1 c DSGVO)."],
      ["Einwilligung", "Sprachmodell für Aven, Live-Standort, Push, Website-Statistik und Newsletter (Art. 6 Abs. 1 a DSGVO). Du kannst sie jederzeit widerrufen."],
      ["Berechtigtes Interesse", "Sicherheit, Schutz vor Missbrauch und Fehlersuche (Art. 6 Abs. 1 f DSGVO)."],
    ],
  },
  {
    title: "Wer Daten für uns verarbeitet",
    paragraphs: [
      "Daten und Dateien liegen in Deutschland: in Frankfurt am Main oder Nürnberg. Einige Dienste sitzen in den USA oder können von dort zugreifen. Grundlage dafür sind der Datenschutzrahmen EU-USA oder die Standardvertragsklauseln der EU.",
    ],
    list: [
      ["Vercel", "Hosting, Speicher, Weiterleitung an das Sprachmodell und, mit deiner Zustimmung, Website-Statistik."],
      ["Anthropic", "Sprachmodell für Aven, nur mit deiner Erlaubnis."],
      ["Resend", "Versand von Anmelde-Codes, Einladungen und Berichten per E-Mail und, mit deiner Einwilligung, des Newsletters."],
      ["Stripe", "Bezahlung der Tarife. Kartendaten gehen direkt an Stripe, wir sehen sie nicht."],
      ["Google", "Karten und Ortssuche, und die Anmeldung, wenn du „Mit Google“ wählst. Beim Laden einer Karte erfährt Google deine IP-Adresse."],
      ["OpenStreetMap und Photon", "Kartenbilder und Adress-Suche."],
      ["Apple und Browser-Anbieter", "Zustellung von Push-Mitteilungen. Dafür speichern wir eine Kennung deines Geräts."],
    ],
  },
  {
    title: "Newsletter",
    paragraphs: [
      "Den Newsletter bekommst du nur, wenn du dich selbst einträgst und deine Adresse über den Link in der Bestätigungs-Mail bestätigst. Wir speichern dafür deine E-Mail-Adresse, den Zeitpunkt von Anmeldung und Bestätigung und die Seite, auf der du dich eingetragen hast. Ohne Bestätigung bekommst du keine weiteren Mails.",
      "Abmelden kannst du dich jederzeit über den Link in jeder Mail. Der Versand läuft über Resend.",
    ],
  },
  {
    title: "Push-Mitteilungen",
    paragraphs: [
      "Push kommt nur, wenn du ihn einschaltest. Du wählst, worüber du etwas hören willst und wann Ruhe ist. Text und Gerätekennung laufen über Apple oder den Anbieter deines Browsers. Meldest du dich ab, kommt auf dem Gerät nichts mehr an.",
    ],
  },
  {
    title: "Wer was sehen kann",
    paragraphs: [
      "Die Leitung sieht die Daten ihrer Firma. Mitarbeiter sehen ihre eigenen Zeiten und Aufgaben, den Plan und den Team-Chat. Auftraggeber sehen nur ihre Objekte mit Kontrollen und Berichten.",
    ],
  },
  {
    title: "Wie lange",
    paragraphs: [
      "Wir speichern deine Daten, solange dein Konto besteht. Löschst du es, sind Konto, Profilbild, Hinweise, Marktplatz-Profil und Push-Kennungen sofort weg. Was du im Team-Chat geschrieben hast, bleibt für die anderen sichtbar.",
      "Arbeitszeiten für eine Firma bleiben bei der Firma, solange das Gesetz es verlangt: nach dem Mindestlohngesetz zwei Jahre, für Steuer und Lohn länger. Löscht ein Inhaber seine Firma, erledigen wir das innerhalb von 30 Tagen. Bis dahin lässt es sich zurücknehmen.",
    ],
  },
  {
    title: "Cookies und Statistik",
    paragraphs: [
      "Für deine Anmeldung setzt Stundello ein notwendiges Cookie. Einstellungen und Einträge ohne Netz liegen auf deinem Gerät. Werbe-Tracker gibt es nicht.",
      "Nur wenn du im Banner zustimmst, zählen wir anonym und ohne Cookies, wie die Website genutzt wird (Vercel Web Analytics). Du änderst das in der Fußzeile unter Cookie-Einstellungen.",
    ],
  },
  {
    title: "Deine Rechte",
    paragraphs: [
      "In den Einstellungen unter Datenschutz siehst du, was gespeichert ist, lädst deine Daten herunter und löschst dein Konto. Außerdem hast du das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung, Übertragbarkeit und Widerspruch.",
      "Bist du nicht einverstanden, kannst du dich bei einer Aufsichtsbehörde beschweren. Für Firmen in Bayern ist das das Bayerische Landesamt für Datenschutzaufsicht in Ansbach.",
    ],
  },
];

export default function DatenschutzPage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
    <main className="legal-main mx-auto w-full max-w-3xl px-4 sm:px-6">
        <SeitenLd pfad="/datenschutz" name="Datenschutz" />

      <PageHero
        title="Datenschutz"
        text="Was Stundello speichert, wo es liegt und wofür es genutzt wird. Stand: 23. Dezember 2026."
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
            {s.list && (
              <dl className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-[11rem_1fr]">
                {s.list.map(([k, v]) => (
                  <div key={k} className="sm:contents">
                    <dt className="text-[16px] font-bold leading-[1.65]">{k}</dt>
                    <dd className="text-[16px] leading-[1.65] text-soft">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </article>
        ))}
        <p className="mt-4 text-[15px] leading-[1.6] text-soft">
          Mehr zur Prüfsicherheit:{" "}
          <Link href="/sicherheit" className="font-semibold text-primary transition hover:text-primary/75">
            So bleibt dein Nachweis fälschungssicher →
          </Link>
          <br />
          Konto loswerden:{" "}
          <Link href="/konto-loeschen" className="font-semibold text-primary transition hover:text-primary/75">
            So löschst du dein Konto →
          </Link>
        </p>
      </section>

      <div className="mt-20">
        <SiteFooter />
      </div>
    </main>
    <SiteChat />
    </div>
  );
}
