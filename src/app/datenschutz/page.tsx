import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { PROVIDER } from "@/lib/anbieter";
import { Kopf, Mehr, Seite, seite as s, Teil } from "@/components/neu/Seite";
import Lupe from "@/components/neu/Lupe";
import Mosaik from "@/components/neu/Motive";
import { anker, Lesen } from "@/components/neu/Lesen";
import SeitenLd from "@/components/site/SeitenLd";

export const metadata: Metadata = {
  title: `Datenschutz — ${BRAND.name}`,
  description:
    "Wie Stundello mit deinen Daten umgeht: was gespeichert wird, wo es liegt (Frankfurt, EU), wofür es genutzt wird und wie du deine Daten herunterlädst oder löschst.",
  alternates: { canonical: "/datenschutz" },
  robots: { index: true, follow: true },
};

/**
 * Stand 26.12.2026, aus dem Code abgeleitet. Kommt ein Dienst oder eine Datenart
 * dazu, hier UND in ios/Stundello/PrivacyInfo.xcprivacy und ios/STORE.md nachziehen.
 * Rechtlich geprüft ist der Text noch nicht. Am 31.12.2026 gegen die App berichtigt: Standort, Krankenschein, Automationen, Kunden-Berichte, Löschen.
 *
 * Ergänzt am 23.12.2026 (Stefan: „alles rein, was ich brauche"): Verantwortlicher mit Anschrift, Website und
 * Kontakt (Chat, Formular, WhatsApp, Herkunft des Besuchs), Anmeldung mit Google und Apple, Nellos Stimme
 * (ElevenLabs), Bezahlung im Einzelnen, Länder der Dienstleister, Sicherheit, Widerruf und Widerspruch,
 * Änderungen. Speicher: Datensätze bei Supabase, Dateien bei Vercel Blob, beides Frankfurt; gilt erst mit SCHIFTA_DATA_BACKEND=postgres (Stefan, 28.12.2026: bei Enjyn in Nürnberg läuft nichts).
 */
type Section = { title: string; paragraphs: string[]; list?: [string, string][] };
const sections: Section[] = [
  {
    title: "Wer verantwortlich ist",
    paragraphs: [
      `Verantwortlich für Website, App, Konto und Marktplatz ist ${PROVIDER.name}, ${PROVIDER.brand}, ${PROVIDER.street}, ${PROVIDER.zipCity}. E-Mail: ${PROVIDER.email}. Dorthin kannst du jede Frage zum Datenschutz schicken. Die vollständigen Angaben stehen im Impressum.`,
      "Arbeitest du mit Stundello für eine Firma, entscheidet die Firma über deine Arbeitsdaten: Zeiten, Pläne, Aufgaben, Berichte. Wir verarbeiten sie dann in ihrem Auftrag. Wende dich für diese Daten zuerst an deine Firma. Den Vertrag zur Auftragsverarbeitung bekommt deine Firma von uns auf Anfrage.",
    ],
  },
  {
    title: "Was gespeichert wird",
    paragraphs: ["Nur das, was du oder dein Team eingebt, und was für den Betrieb nötig ist."],
    list: [
      ["Konto", "Name, E-Mail-Adresse, Profilbild, Rolle, Sprache und angemeldete Geräte."],
      ["Anmeldung", "Per Code an deine E-Mail-Adresse oder mit Google oder Apple. Von Google und Apple bekommen wir dabei deine E-Mail-Adresse und, wenn du ihn freigibst, deinen Namen. Dein Passwort dort sehen wir nie."],
      ["Chat", "Nachrichten und Anhänge, wen du blockiert hast und Meldungen mit Wortlaut, Grund und deinem Namen. Eine Meldung sieht deine Leitung. Betrifft sie die einzige Leitung, sieht sie das Stundello-Team."],
      ["Arbeit", "Zeiten, Pausen, Fahrten, Pläne, Aufgaben, Abwesenheiten und Verfügbarkeit. Je nach Firma auch Stundenlohn, Löhne, Verträge und Vertragsänderungen mit deiner Antwort."],
      ["Lohndaten", "Nutzt deine Firma das: Geburtsdatum, Anschrift, Krankenkasse, Sozialversicherungsnummer, Steuer-ID, IBAN, ob du noch woanders arbeitest und deine Bestätigung zum Ausweis. Das liegt verschlüsselt. Sehen können es nur du und deine Leitung, und jedes Öffnen durch die Leitung steht im Protokoll. Deine Firma gibt es an ihr Lohnbüro. An ein Sprachmodell oder eine verbundene KI geht davon nichts. Verlässt du die Firma, löscht sie es, sobald sie es nicht mehr aufbewahren muss."],
      ["Abwesenheit", "Bei einer Krankmeldung, dass und wie lange du fehlst, deine Notiz und, wenn du ihn hochlädst, der Krankenschein. Trag bitte keine Diagnose ein."],
      ["Unfall", "Meldest du einen Unfall: Zeit, Ort, Hergang, Verletzung, Versorgung, Zeugen und Fotos. Das sehen nur du und deine Leitung."],
      ["Standort", "Bei Start, Pause und Ende einer Schicht, bei Fotos und Notizen, im Rundgang und wenn du ihn selbst teilst."],
      ["Fotos und Dateien", "Aus Rundgängen, Chat, Belegen, Objekten und Formularen, und was du Nello schickst."],
      ["Nachrichten", "Chat im Team mit Sprachnachrichten, Nachrichten zu Aufträgen und Hinweise der App."],
      ["Abnahme", "Wer eine Aufgabe abgegeben und wer sie abgenommen hat, mit Sternen, Rückmeldung und Punkten."],
      ["Firma", "Objekte, Kunden, Ansprechpartner, Geräte, Material, Angebote, Rechnungen und Schlüssel."],
      ["Technik", "IP-Adresse und Zeitpunkt deiner Zugriffe beim Hosting, zum Schutz vor Missbrauch und zur Fehlersuche."],
    ],
  },
  {
    title: "Raum-Schild gescannt",
    paragraphs: [
      "An manchen Türen hängt ein Schild mit einem QR-Code. Scannst du es, siehst du den Raum, die Reinigungsfirma und, wenn sie das eingeschaltet hat, den Tag der letzten Reinigung. Namen und Uhrzeiten zeigt die Seite nicht. Dafür brauchst du kein Konto.",
      "Meldest du etwas, speichern wir die Art der Meldung, deinen Text und dein Foto für die Reinigungsfirma. Ort und Gerätedaten entfernen wir aus dem Foto. Deinen Namen fragen wir nicht. Verantwortlich ist die Reinigungsfirma, wir verarbeiten die Meldung in ihrem Auftrag. Bitte fotografiere keine Personen.",
      "Gibst du Sterne, speichern wir die Zahl, deine Auswahl und deinen Satz zu diesem Raum, ohne Namen und höchstens 13 Monate. Bewertet wird der Raum, keine Person. Nur die Reinigungsfirma sieht das.",
      "Damit niemand das Schild missbraucht, zählen wir Meldungen und Bewertungen je Anschluss für höchstens einen Tag, gespeichert nur als Prüfwert statt der IP-Adresse. Den Stand deiner letzten Meldung merkt sich dein Browser, nicht wir.",
    ],
  },
  {
    title: "Website und Kontakt",
    paragraphs: [
      "Die Website liest du ohne Konto. Dabei fallen beim Hosting nur IP-Adresse und Zeitpunkt des Zugriffs an.",
      "Schreibst du uns über den Chat auf der Website oder das Kontaktformular, speichern wir, was du einträgst: Anliegen, Name, Firma, E-Mail-Adresse oder Telefonnummer, deine Nachricht und die Seite, von der du schreibst. Die Anfrage geht per E-Mail an uns. Wir nutzen sie nur, um dir zu antworten.",
      "Der Verweis auf WhatsApp öffnet WhatsApp. Erst wenn du dort schreibst, bekommen wir deine Nummer und deine Nachricht. Für WhatsApp selbst gilt die Datenschutzerklärung von WhatsApp.",
      "Beim ersten Laden merkt sich die Seite, von welcher Adresse du kommst, welche Seite du zuerst geöffnet hast und welche Kampagnen-Angaben im Link stehen. Das liegt nur im Arbeitsspeicher deines Browsers, ohne Cookie. Gespeichert wird es erst, wenn du dich registrierst, einer Einladung folgst oder uns schreibst.",
      "Die Stundenzettel-Vorlage läuft nur in deinem Browser. Was du dort einträgst, wird nicht an uns übertragen.",
    ],
  },
  {
    title: "Standort",
    paragraphs: [
      "Stundello erfasst deinen Standort nur in einzelnen Momenten: bei Start, Pause und Ende der Schicht, bei Fotos und Notizen und im Rundgang. So steht der Einsatzort bei deiner Arbeitszeit. Im Hintergrund ortet die App nicht. Ob du ohne Standort starten kannst, legt deine Firma fest.",
      "Nach jeder Schicht vergleicht Stundello nach festen Regeln Ort, Plan und Zeiten: Entfernung zum Objekt, Abweichung vom Plan, Pausen, Länge, Überschneidungen und ob das iPhone einen künstlichen Standort meldet. Heraus kommt nur ein Hinweis. Du siehst ihn im selben Wortlaut wie deine Leitung und kannst ihn erklären. Er ändert weder Zeit noch Lohn, darüber entscheidet ein Mensch.",
      "Live zeigt die App deinen Standort nur, wenn deine Leitung es freigibt und du selbst zustimmst. Du wählst, wer ihn sieht. Mit dem Schichtende ist er weg. Im Chat teilst du einen Ort nur, wenn du ihn selbst schickst.",
      "Auf dem Marktplatz schätzen wir beim ersten Öffnen deine Stadt aus der IP-Adresse, damit du Aufträge in der Nähe siehst. Gespeichert wird erst der Ort, den du im Profil einträgst.",
    ],
  },
  {
    title: "Nello und künstliche Intelligenz",
    paragraphs: [
      "Nello fragt dich, bevor ein Sprachmodell genutzt wird. Erlaubst du es, gehen deine Frage, deine Anhänge und die nötigen Firmendaten über Vercel an Anthropic in den USA. Dazu gehören Namen und E-Mail-Adressen im Team, Objekte, Pläne, Aufgaben und Zeiten. Dasselbe gilt, wenn Nello Belege, Fotos oder Listen für dich liest.",
      "Ohne Erlaubnis antwortet Nello nach festen Regeln auf unserem Server. Du kannst sie in den Einstellungen unter Datenschutz jederzeit zurücknehmen. Nello ändert nichts ohne deine Bestätigung. Ausgenommen sind Automationen, die deine Firma ein- und ausschalten kann: Sie geben eindeutige Zeit-Nachträge frei, buchen Ersatz bei Krankheit oder teilen die Woche ein.",
      "Erzählst du Nello, was in ein Formular soll, liest unser Server deinen Satz nach festen Regeln und füllt die Felder aus. Dabei ist nie ein Sprachmodell beteiligt, auch nicht bei Unfällen und Krankmeldungen. Gespeichert wird erst, was du abschickst.",
      "Sprichst du mit Nello, wandelt am iPhone Apple, im Browser dessen Anbieter und auf Android der Sprachdienst deines Geräts deine Worte in Text um. Stundello speichert keine Aufnahme.",
      "Lässt du dir Nellos Antworten vorlesen und ist Nellos eigene Stimme eingerichtet, geht der vorgelesene Text an ElevenLabs in den USA und kommt als Ton zurück. Das sind höchstens 700 Zeichen je Antwort. Sonst spricht die Stimme deines Geräts, und nichts verlässt es.",
      "Verbindest du eine eigene KI, zum Beispiel Claude oder ChatGPT, sieht sie mit deinen Rechten die Daten deiner Firma. Was sie eintragen möchte, gilt sofort oder erst, wenn du es freigibst, das stellst du selbst ein. Du kannst die Verbindung jederzeit trennen.",
    ],
  },
  {
    title: "Marktplatz",
    paragraphs: [
      "Dein Profil auf dem Marktplatz ist freiwillig: Ort, Umkreis, Arbeiten, Erfahrung, Sprachen, Ausrüstung, freie Tage und Wunschlohn. Firmen sehen es, wenn du dich auf einen Auftrag meldest. Erlaubst du „Betriebe dürfen mich finden“, sehen sie auch beim Suchen deinen Vornamen mit Anfangsbuchstabe, Ort, Entfernung, Arbeiten, Erfahrung, Sprachen und Sterne, aber keine E-Mail, keinen Nachnamen und kein Foto. Das schaltest du im Profil jederzeit ab. Die genaue Adresse eines Auftrags siehst du erst nach der Zusage.",
      "Willst du Aufträge annehmen, fragen wir einmal Name, Geburtsdatum, Anschrift, Steuernummer, Steuer-ID, Versicherung und deine Gewerbeanmeldung ab. Das liegt verschlüsselt bei uns. Firmen sehen davon nur, dass du freigeschaltet bist, und nach einer Zusage Name und Anschrift in der Auftragsbestätigung. Die Freischaltung gilt ein Jahr, danach bestätigst du deine Angaben neu. Verlangt das Plattformen-Steuertransparenzgesetz eine Meldung, geben wir Name, Anschrift, Geburtsdatum, Steuernummern sowie Zahl und Summe deiner Aufträge je Quartal an das Bundeszentralamt für Steuern. Du bekommst vorher Bescheid.",
      "Zu jeder Zusage speichern wir einen Beleg: wer, was, wann, zu welchem Preis und was beide Seiten bestätigt haben. Deine Steuerangaben liegen verschlüsselt dabei, der Betrieb sieht sie nicht. Wir zählen auch, an wie vielen Tagen du in 90 Tagen für denselben Betrieb arbeitest. Werden es viele, warnen wir euch beide, danach stoppen wir weitere Zusagen.",
      "Du kannst Aufträge und Personen melden und blockieren. Eine Meldung mit Grund, den letzten Nachrichten und deinem Namen geht an das Stundello-Team, nicht an die gemeldete Seite.",
      "Die Prozentzahl zeigt, wie gut Auftrag und Profil zusammenpassen. Sie rechnet mit Entfernung, Arbeit, Zeit, Lohn und Erfahrung. Sie sortiert nur vor, die Entscheidung trifft immer ein Mensch.",
    ],
  },
  {
    title: "Wofür und auf welcher Grundlage",
    paragraphs: ["Wir nutzen deine Daten nicht für Werbung und verkaufen sie nicht."],
    list: [
      ["Vertrag", "Konto, Anmeldung, Zeiterfassung, Planung, Chat, Marktplatz, Bezahlung und Antworten auf deine Anfragen (Art. 6 Abs. 1 b DSGVO)."],
      ["Gesetz", "Aufbewahrung von Arbeitszeiten, Löhnen und Rechnungen, steuerliche Meldung zum Marktplatz (Art. 6 Abs. 1 c DSGVO)."],
      ["Einwilligung", "Sprachmodell für Nello, Live-Standort, Push, Website-Statistik und Newsletter (Art. 6 Abs. 1 a DSGVO). Du kannst sie jederzeit widerrufen."],
      ["Berechtigtes Interesse", "Sicherheit, Schutz vor Missbrauch, Fehlersuche und die Frage, über welchen Weg Anmeldungen und Anfragen zu uns kommen (Art. 6 Abs. 1 f DSGVO). Dem kannst du widersprechen."],
    ],
  },
  {
    title: "Wer Daten für uns verarbeitet",
    paragraphs: [
      "Daten und Dateien liegen in Frankfurt am Main: die Daten bei Supabase, Fotos und Dokumente bei Vercel. Supabase sitzt in Singapur und den USA, Vercel in den USA. Beide können von dort zugreifen. Auch andere Dienste sitzen in den USA oder können von dort zugreifen. Grundlage dafür sind der Datenschutzrahmen EU-USA oder die Standardvertragsklauseln der EU.",
    ],
    list: [
      ["Supabase (Singapur, USA)", "Datenbank in Frankfurt am Main."],
      ["Vercel (USA)", "Hosting, Speicher für Fotos und Dokumente in Frankfurt am Main, Weiterleitung an das Sprachmodell und, mit deiner Zustimmung, Website-Statistik."],
      ["Anthropic (USA)", "Sprachmodell für Nello, nur mit deiner Erlaubnis."],
      ["ElevenLabs (USA)", "Nellos Stimme beim Vorlesen, wenn sie eingerichtet ist. Übertragen wird nur der Text, der vorgelesen wird."],
      ["Resend (USA)", "Versand von Anmelde-Codes, Einladungen, Berichten, deinen Anfragen an uns, unserer Bestätigung und Antwort per E-Mail und, mit deiner Einwilligung, des Newsletters."],
      ["IONOS (Deutschland)", "Unser E-Mail-Postfach. Schreibst du uns eine Mail, liegt sie dort."],
      ["Stripe (Irland, USA)", "Bezahlung der Tarife. Stripe bekommt Firmenname, E-Mail-Adresse, Tarif und die Rechnungsanschrift, die du dort einträgst. Kartendaten gehen direkt an Stripe, wir sehen sie nicht."],
      ["Google (Irland, USA)", "Karten und Ortssuche, und die Anmeldung, wenn du „Mit Google“ wählst. Beim Laden einer Karte erfährt Google deine IP-Adresse. Auf der Website lädt keine Google-Karte."],
      ["OpenStreetMap und Photon", "Kartenbilder und Adress-Suche."],
      ["Apple (Irland, USA)", "Die Anmeldung, wenn du „Mit Apple“ wählst, die Spracheingabe am iPhone und die Zustellung von Push-Mitteilungen."],
      ["Browser-Anbieter", "Zustellung von Push-Mitteilungen im Browser. Dafür speichern wir eine Kennung deines Geräts."],
    ],
  },
  {
    title: "Newsletter",
    paragraphs: [
      "Den Newsletter bekommst du nur, wenn du dich selbst einträgst und deine Adresse über den Link in der Bestätigungs-Mail bestätigst. Wir speichern dafür deine E-Mail-Adresse, den Zeitpunkt von Anmeldung und Bestätigung und die Seite, auf der du dich eingetragen hast. Ohne Bestätigung bekommst du keine weiteren Mails.",
      "Abmelden kannst du dich jederzeit über den Link in jeder Mail. Danach merken wir uns nur deine Adresse und den Zeitpunkt der Abmeldung, damit du keine weiteren Mails bekommst. Auf Wunsch löschen wir auch das. Der Versand läuft über Resend.",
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
      "Die Leitung sieht die Daten ihrer Firma. Mitarbeiter sehen ihre eigenen Zeiten und Aufgaben, den Plan und den Team-Chat. Auftraggeber sehen nur ihre Objekte mit Kontrollen und die Berichte, die deine Firma ihnen schickt. In einem Kunden-Bericht stehen Namen, Einsatzzeiten und der Standort bei Start und Ende.",
    ],
  },
  {
    title: "Wie lange",
    paragraphs: [
      "Wir speichern deine Daten, solange dein Konto besteht. Löschst du es, sind Konto, Hinweise, Marktplatz-Profil und Push-Kennungen sofort weg. Weitere Daten, etwa Bilder und Dateien, löschen wir auf Anfrage. Was du im Team-Chat geschrieben hast, bleibt für die anderen sichtbar.",
      "Belege zu Marktplatz-Aufträgen mit den Steuerangaben bleiben zehn Jahre, soweit das Gesetz es verlangt, auch wenn du dein Konto löschst.",
      "Arbeitest du für eine Firma, bleiben deine Arbeitszeiten bei ihr, solange das Gesetz es verlangt: nach dem Mindestlohngesetz zwei Jahre, für Steuer und Lohn länger. Löscht ein Inhaber seine Firma, erledigen wir das innerhalb von 30 Tagen. Bis dahin lässt es sich zurücknehmen.",
      "Anfragen über Chat, Formular oder WhatsApp behalten wir, solange wir sie für die Antwort und das weitere Gespräch brauchen. Du kannst jederzeit verlangen, dass wir sie löschen.",
      "Gelöschtes bleibt noch etwa 30 Tage in unserer Sicherung. Sie ist verschlüsselt und dient nur dazu, Daten nach einem Ausfall wiederherzustellen. Danach verschwindet es auch dort.",
    ],
  },
  {
    title: "Cookies und Statistik",
    paragraphs: [
      "Für deine Anmeldung setzt Stundello ein notwendiges Cookie. Ein zweites merkt sich deine Sprache, ein drittes gilt nur kurz, während du dich mit Google oder Apple anmeldest. Zwei weitere merken sich, dass du am Handy im Browser weitermachst oder gerade eine KI verbindest. Sicherst du dir einen Gutschein, merkt sich ein weiteres den Code für 90 Tage, damit wir ihn beim Buchen abziehen können. Einstellungen wie helles oder dunkles Design, deine Antwort im Cookie-Banner und Einträge ohne Netz liegen auf deinem Gerät. Werbe-Tracker gibt es nicht.",
      "Nur wenn du im Banner zustimmst, zählen wir anonym und ohne Cookies, wie die Website genutzt wird (Vercel Web Analytics). Du änderst das in der Fußzeile unter Cookie-Einstellungen.",
    ],
  },
  {
    title: "Sicherheit",
    paragraphs: [
      "Die Verbindung zu Stundello ist immer verschlüsselt. Wer was sieht, regeln Rollen. Die Angaben für den Marktplatz liegen zusätzlich verschlüsselt bei uns. Das Arbeitsprotokoll ist gegen unbemerkte Änderungen gesichert, wie auf der Seite Sicherheit beschrieben.",
      "Damit bei einem Ausfall nichts verloren geht, sichern wir Daten und Dateien täglich. Die Kopie liegt verschlüsselt auf einem Gerät des Verantwortlichen, getrennt von Supabase und Vercel.",
      "Als Betreiber sehen wir, welche Konten und Firmen es gibt, wann sie angelegt wurden und ob unsere Mails rausgehen. Dieser Bereich öffnet sich nur mit einem zweiten Schutz, und jeder Blick hinein wird protokolliert. Passwörter, Codes, Lohn- und Gesundheitsdaten zeigt er nicht.",
    ],
  },
  {
    title: "Deine Rechte",
    paragraphs: [
      "In den Einstellungen lädst du deine Daten herunter und löschst dein Konto. Außerdem hast du das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung, Übertragbarkeit und Widerspruch.",
      "Eine Einwilligung kannst du jederzeit widerrufen: das Sprachmodell und den Live-Standort in der App, Push am Gerät, die Website-Statistik unter Cookie-Einstellungen in der Fußzeile und den Newsletter über den Link in jeder Mail. Was bis dahin geschehen ist, bleibt rechtmäßig.",
      "Wo wir uns auf ein berechtigtes Interesse stützen, kannst du widersprechen. Schreib uns dafür an die Adresse oben.",
      "Ohne Name und E-Mail-Adresse kannst du kein Konto anlegen. Alles andere gibst du freiwillig an. Hinweise und Prozentzahlen bereiten nur vor, darüber entscheidet ein Mensch. Allein entscheidet das Programm nur, wenn deine Firma eine Automation nutzt: Es gibt dann eindeutige Zeit-Nachträge frei, nimmt Krankmeldungen an oder teilt Einsätze ein.",
      "Bist du nicht einverstanden, kannst du dich bei einer Aufsichtsbehörde beschweren. Für Firmen in Bayern ist das das Bayerische Landesamt für Datenschutzaufsicht in Ansbach.",
    ],
  },
  {
    title: "Änderungen",
    paragraphs: [
      "Kommt ein Dienst oder eine Datenart dazu, passen wir diese Seite an. Oben steht immer, von wann der Stand ist.",
    ],
  },
];

export default function DatenschutzPage() {
  return (
    <Seite schluss={false}>
      <SeitenLd pfad="/datenschutz" name="Datenschutz" />
      <Kopf h1="Datenschutz" satz="Was Stundello speichert, wo es liegt und wofür es genutzt wird. Stand: 31. Dezember 2026.">
        <Lupe worte={["Zeiten,", "Standort,", "Fotos,", "Lohn,", "Nachrichten,", "Pläne,", "Schlüssel."]} satz="Wer was sieht, regeln Rollen." />
      </Kopf>
      <Teil h="Kurz gesagt." hell="Den ganzen Text findest du darunter." grau>
        <Mosaik lang="de" steine={[
          { m: "frankfurt", b: 3, h: "Es liegt in Frankfurt.", p: "Datensätze und Dateien bleiben in der EU, die Verbindung ist immer verschlüsselt." },
          { m: "standort", b: 3, h: "Standort nur in einzelnen Momenten.", p: "Im Hintergrund ortet die App nicht." },
          { m: "frage", b: 3, h: "Nello fragt vorher.", p: "Ohne deine Erlaubnis geht nichts an ein Sprachmodell." },
          { m: "loeschen", b: 3, h: "Du kannst jederzeit gehen.", p: "In den Einstellungen lädst du deine Daten herunter und löschst dein Konto." },
        ]} />
      </Teil>
      <section className={s.text}>
        <Lesen gross kapitel={sections.map((x) => ({ id: anker(x.title), h: x.title }))}>
          {sections.map((x) => (
            <section key={x.title} id={anker(x.title)}>
              {x.title.startsWith("Raum-Schild") && <span id="raum-schild" className={s.sprung} />}<h2>{x.title}</h2>
              {x.paragraphs.map((p) => <p key={p}>{p}</p>)}
              {x.list && <dl>{x.list.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
            </section>
          ))}
          <Mehr links={[["/sicherheit", "Sicherheit"], ["/konto-loeschen", "Konto löschen"]]} />
        </Lesen>
      </section>
    </Seite>
  );
}
