import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";

export const metadata: Metadata = {
  title: `Datenschutz — ${BRAND.name}`,
  description:
    "Wie Schifta mit deinen Daten umgeht: was gespeichert wird, wo es liegt (Frankfurt, EU), wofür es genutzt wird — und wie du alles einsehen, herunterladen oder löschen kannst.",
  alternates: { canonical: "/datenschutz" },
  robots: { index: true, follow: true },
};

const sections: { title: string; paragraphs: string[] }[] = [
  {
    title: "Wer verantwortlich ist",
    paragraphs: [
      "Verantwortlich für die Datenverarbeitung in Schifta ist der Anbieter — Name und Anschrift stehen im Impressum. Diese Seite erklärt in verständlicher Sprache, was die App mit deinen Daten tut. Sie beschreibt den echten Stand des Produkts.",
    ],
  },
  {
    title: "Was gespeichert wird",
    paragraphs: [
      "Konto: Name und E-Mail-Adresse, mit denen du dich registrierst — plus deine Rolle (Admin, Mitarbeiter oder Auftraggeber).",
      "Arbeitsdaten: Arbeitszeiten mit dem Standort im Moment des Schichtstarts, Pausen und Fahrzeiten, Schichten und Pläne, Aufgaben, Abwesenheiten.",
      "Dokumentation: Fotos und Notizen aus Rundgängen und der Session-Story, Berichte, Verträge, Formulare, Material-Bestellungen und Ausgaben-Belege, die du oder dein Team erfassen.",
      "Kommunikation: Nachrichten im Team-Chat und Hinweise der App.",
    ],
  },
  {
    title: "Standort — nur beim Schichtstart",
    paragraphs: [
      "Dein Standort wird ausschließlich in dem Moment erfasst, in dem du deine Schicht startest oder beendest — als Nachweis, dass du am Einsatzort warst. Es gibt kein laufendes Tracking.",
      "Eine Ausnahme bestimmst du selbst: Du kannst deinen Live-Standort für eine laufende Schicht freigeben. Er läuft nur, solange deine Schicht läuft, und endet mit dem Schichtende.",
    ],
  },
  {
    title: "Wofür die Daten genutzt werden",
    paragraphs: [
      "Ausschließlich dafür, wofür Schifta da ist: Zeiten erfassen und nachweisen, Einsätze planen, Berichte für Auftraggeber erstellen, Rechnungen und Lohn-Unterlagen vorbereiten. Keine Werbung, kein Verkauf von Daten, keine Weitergabe an Dritte zu fremden Zwecken.",
      "Jeder Eintrag im Arbeitsprotokoll ist über eine Prüfsummen-Kette gesichert: Nachträgliche Änderungen bleiben sichtbar. Wie das funktioniert, steht auf der Seite zur Prüfsicherheit.",
    ],
  },
  {
    title: "Wo die Daten liegen",
    paragraphs: [
      "Dateien und Exporte werden in Frankfurt am Main gespeichert — also in der EU, unter der DSGVO. Die App selbst läuft bei unserem Hosting-Partner Vercel; der E-Mail-Versand (Einladungen, Berichte) läuft über den Versanddienst Resend.",
      "Verbunden werden nur Dienste, die für den Betrieb nötig sind. Schifta setzt keine Werbe- oder Tracking-Cookies; die Besucher-Messung der Website läuft cookielos. Für deine Anmeldung nutzt die App technisch notwendige Sitzungs-Cookies.",
    ],
  },
  {
    title: "KI-Verbindungen — nur auf deinen Wunsch",
    paragraphs: [
      "Der eingebaute Assistent arbeitet innerhalb von Schifta. Eine Verbindung zu einer eigenen KI (zum Beispiel Claude, ChatGPT oder Muse) entsteht nur, wenn du sie selbst einrichtest: Du erzeugst ein Zugriffs-Token für deine Firma, kannst es jederzeit widerrufen, und jede Aktion läuft mit deinen Rechten. Ein eigener hinterlegter KI-Schlüssel wird serverseitig verwahrt und nie im Klartext angezeigt.",
    ],
  },
  {
    title: "Wer was sehen kann",
    paragraphs: [
      "Der Zugriff folgt den Rollen: Admins sehen die Daten ihrer Firma, Mitarbeiter ihre eigenen Schichten und Aufgaben, Auftraggeber ausschließlich ihre eigenen Objekte und deren Kontrollen und Berichte — keine Zeiten und keine Team-Daten anderer.",
    ],
  },
  {
    title: "Website-Statistik nur mit deiner Zustimmung",
    paragraphs: [
      "Diese Website läuft ohne Werbe-Tracker und ohne US-Tracking-Dienste. Nur wenn du im Cookie-Banner zustimmst, messen wir anonym und cookiefrei, wie die Website genutzt wird (Vercel Web Analytics) — ohne Profile, ohne Weitergabe an Werbenetzwerke. Ohne Zustimmung läuft nur, was für den Betrieb nötig ist.",
      "Deine Auswahl wird auf deinem Gerät gespeichert. Du kannst sie jederzeit über den Punkt Cookie-Einstellungen in der Fußzeile ändern oder widerrufen.",
    ],
  },
  {
    title: "Deine Rechte",
    paragraphs: [
      "Du kannst in den Einstellungen der App jederzeit sehen, was über dich gespeichert ist, deine Daten als Datei herunterladen und dein Konto löschen. Darüber hinaus hast du die gesetzlichen Rechte auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch — und das Recht, dich bei einer Datenschutz-Aufsichtsbehörde zu beschweren.",
      "Firmen-Inhaber können ihr Konto erst löschen, wenn die Firma aufgelöst ist — die App sagt dir das an dieser Stelle ehrlich, statt still zu scheitern.",
    ],
  },
];

export default function DatenschutzPage() {
  return (
    <div className={siteScopeClass}>
    <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
      <SiteHeader />

      <PageHero
        title="Datenschutz."
        text="Was Schifta speichert, wo es liegt und wofür es genutzt wird — kurz und ehrlich. Stand: Dezember 2026."
      />

      <section className="mt-14 max-w-3xl sm:mt-16">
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
        <p className="mt-4 text-[15px] leading-[1.6] text-soft">
          Mehr zur Prüfsicherheit:{" "}
          <Link href="/sicherheit" className="font-semibold text-primary transition hover:text-primary/75">
            So bleibt dein Nachweis fälschungssicher →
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
