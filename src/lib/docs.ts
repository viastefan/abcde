/**
 * Stundello-Docs (Stefan, 11.12.2026, 20:30 Uhr) — aufgebaut wie die
 * Festag-Docs: Startseite mit Gruppen, eine Seite je Thema, Seiten-
 * navigation links, Weiter/Zurück unten. Kurze, ehrliche Texte —
 * nur, was die App wirklich kann.
 */
import { MARKT_WEBSITE } from "./market-switch";
import { DOCS_MEHR } from "./docs-mehr";

export interface DocBlock {
  heading?: string;
  text?: string;
  list?: string[];
}
export interface DocPage {
  slug: string;
  title: string;
  intro: string;
  blocks: DocBlock[];
  /** Letzte inhaltliche Änderung (ISO). Ohne Angabe gilt DOCS_UPDATED. */
  updated?: string;
  /** Aus docs-mehr.ts: Bild, Kurzfassung und Fragen. */
  bild?: string;
  bildText?: string;
  kurz?: string[];
  fragen?: { q: string; a: string }[];
}
export interface DocGroup {
  id: string;
  title: string;
  /** Ein Satz für die Kollektions-Karte auf der Docs-Startseite. */
  blurb: string;
  pages: DocPage[];
}

export const DOCS_UPDATED = "2026-12-26";

const GROUPS: DocGroup[] = [
  {
    id: "start",
    title: "Start",
    blurb: "Konto, Team, erste Schicht und Standort.",
    pages: [
      {
        slug: "erste-schritte",
        title: "Erste Schritte",
        intro: "Konto anlegen, Firma einrichten, Team einladen — in wenigen Minuten startklar.",
        blocks: [
          {
            heading: "So geht's",
            list: [
              "Registrieren und einloggen — auf Wunsch direkt mit Google oder Apple.",
              "Firma anlegen: Name genügt für den Start, Objekte (Einsatzorte) legst du danach an.",
              "Team einladen: Link teilen oder per Code — jede Person bekommt ihr eigenes Konto.",
              "Die Demo zeigt dir alles mit Beispieldaten, ohne dass du etwas einrichten musst.",
            ],
          },
          {
            heading: "Rollen",
            text: "Admins sehen den ganzen Betrieb, Mitarbeiter nur ihre Schichten und Aufgaben. Auftraggeber bekommen auf Einladung eine eigene Kontroll-Ansicht.",
          },
        ],
      },
      {
        slug: "mit-code-beitreten",
        title: "Mit Code beitreten",
        intro: "Dein Admin gibt dir einen Einladungs-Code. Damit bist du in einer Minute im Team.",
        blocks: [
          {
            heading: "Auf der Website",
            list: [
              "Oben im Kopf auf „Code“ klicken und den Code eintragen, z. B. K7P2QX.",
              "Mit dem Pfeil weiter: Du landest beim Anmelden. Neu bei Stundello? Dann legst du dort dein Konto an.",
              "Nach dem Anmelden steht die Code-Eingabe schon bereit, der Code ist eingetragen.",
              "„Beitreten“ klicken. Ab jetzt siehst du deine Schichten und Aufgaben in diesem Betrieb.",
            ],
          },
          {
            heading: "In der App",
            list: [
              "Wer schon ein Konto hat: Nach dem Anmelden „Als Mitarbeiter“ wählen und den Code eingeben.",
              "Hast du einen Einladungs-Link per E-Mail bekommen, genügt ein Klick darauf. Ein Code ist dann nicht nötig.",
            ],
          },
          {
            heading: "Einladung per E-Mail",
            list: [
              "In der Einladung steht ein 6-stelliger Code, nur für dich.",
              "Auf „Einladung annehmen“ klicken, deinen Namen und den Code eingeben.",
              "Dein Konto ist damit angelegt und du bist im Team. Ein Passwort brauchst du nicht.",
              "Hast du schon ein Konto, schicken wir dir danach einen kurzen Anmelde-Code. Der Code aus der Einladung gilt so lange wie der Link.",
            ],
          },
          {
            heading: "Code passt nicht?",
            text: "Codes gehören immer zu genau einem Betrieb. Steht „Dieser Code gehört zu keiner Firma“, frag deinen Admin nach dem aktuellen Code. Er steht in seiner App unter Team.",
          },
        ],
      },
      {
        slug: "schicht-starten",
        title: "Schicht starten & beenden",
        intro: "Ein Klick startet die Schicht, ein Klick beendet sie. Alles andere läuft im Hintergrund.",
        blocks: [
          {
            list: [
              "Auf der Startseite „Schicht starten“ klicken — Ort oder Kunde vorher kurz eintragen.",
              "Der Standort wird nur am Start erfasst (und nur, wenn du es erlaubst).",
              "Während der Schicht: Pause und Fahrzeit direkt an der Uhr.",
              "„Schicht beenden“ — danach ein kurzer Abschluss: Wie war es? Fertig.",
            ],
          },
          {
            heading: "Offline?",
            text: "Starts ohne Netz werden auf dem Gerät vorgemerkt und später automatisch synchronisiert — nichts geht verloren.",
          },
        ],
      },
      {
        slug: "standort",
        title: "Standort & Objekte",
        intro: "Objekte sind deine Einsatzorte — mit Adresse und Radius. So sieht jeder sofort, ob ein Start am richtigen Ort war.",
        blocks: [
          {
            list: [
              "Admins legen Objekte mit Adresse und Radius an (Verwaltung → Objekte).",
              "Am Schichtstart gleicht Stundello den Standort mit dem Objekt ab: im Bereich oder außerhalb.",
              "Die Karte oben in der Schicht-Ansicht zeigt Start-Standort und Objekt.",
              "Live-Standort während der Schicht gibt es nur, wenn die Person ihn ausdrücklich teilt — und nur während der Schicht.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "aven",
    title: "Nello",
    blurb: "Die KI in Stundello: Nello hört zu, prüft mit, und du bestätigst.",
    pages: [
      {
        slug: "was-ist-aven",
        title: "Was ist Nello?",
        intro: "Nello ist die KI in Stundello. Du sprichst oder schreibst, Nello prüft mit, und nichts passiert ohne dein Ja.",
        blocks: [
          {
            heading: "Was Nello macht",
            list: [
              "Zuhören: Du sagst es so, wie du es einem Kollegen sagen würdest, zum Beispiel „Plane Lena am Freitag 17–19 Uhr ins Büro am Stadtpark.“",
              "Mitdenken: Nello achtet auf Konflikte, Pausen und Urlaub, bevor etwas im Plan landet.",
              "Bestätigen: Du siehst den Vorschlag und sagst Ja. Erst dann ist er gespeichert, und alle im Team sehen den Plan.",
            ],
          },
          {
            heading: "Was Nello nicht macht",
            text: "Nello ändert nichts im Hintergrund. Pläne und Daten ändern sich erst, wenn du bestätigst, und jeder Schritt bleibt im Protokoll nachvollziehbar.",
          },
          {
            heading: "Mit deiner eigenen KI",
            text: "Du kannst Claude, ChatGPT und andere KI-Programme per MCP mit Stundello verbinden. Wie das geht, steht unter „Stundello in Claude öffnen“.",
          },
        ],
      },
      {
        slug: "plaene-mit-aven",
        title: "Pläne mit Nello erstellen",
        intro: "Einen Einsatz einteilen, indem du ihn einfach sagst.",
        blocks: [
          {
            heading: "So geht's",
            list: [
              "Schreib oder sprich, was du brauchst, zum Beispiel „Plane Lena am Freitag 17–19 Uhr ins Büro am Stadtpark.“",
              "Nello prüft, ob alles passt: keine Konflikte, Pausen passen, Urlaub beachtet.",
              "Du siehst den Vorschlag, etwa „Fr 18.12. · Büro am Stadtpark, 17:00 Lena“, und klickst auf „Bestätigen“.",
              "Danach steht der Plan, und alle im Team sehen ihn.",
            ],
          },
          {
            heading: "Ganze Wochen von selbst",
            text: "Im Ultra-Plan plant die Auto-Einteilung ganze Wochen auf einmal. Mehr dazu unter „Auto-Einteilung (Ultra)“.",
          },
        ],
      },
    ],
  },
  {
    id: "umzug",
    title: "Umzug",
    blurb: "Von einer anderen App oder aus Excel zu Stundello.",
    pages: [
      {
        slug: "von-anderer-app",
        title: "Von einer anderen App umziehen",
        intro: "Wirf rein, was du hast. Stundello liest es ab und fragt nach, was fehlt.",
        blocks: [
          {
            heading: "So läuft der Umzug",
            list: [
              "Reinwerfen: Screenshots, Fotos, PDF, Excel oder ein kopierter Text.",
              "Lesen: Nello liest Team, Objekte, Pläne und Zeiten ab.",
              "Prüfen: Was fehlt oder doppelt ist, fragt Stundello kurz nach, zum Beispiel eine fehlende E-Mail-Adresse.",
              "Fertig: Erst dein Ja speichert. Und alles lässt sich zurücknehmen.",
            ],
          },
          {
            heading: "Gut zu wissen",
            text: "Neue Mitarbeiter werden erst eingeladen, wenn du es willst. Den Umzug startest du auf der Seite „Wechsel“ der Website.",
          },
        ],
      },
      {
        slug: "import-quellen",
        title: "Was sich übernehmen lässt",
        intro: "Woher deine Daten kommen können und was dafür nötig ist.",
        blocks: [
          {
            heading: "Das geht sofort",
            list: [
              "Screenshots, Fotos und PDF: Alles, was lesbar ist. Bildschirmfoto machen, hineinziehen, kurz prüfen.",
              "Excel oder CSV: Listen exportieren und hochladen, oder Screenshots schicken. Das gilt zum Beispiel für Pland.",
              "Kalender (Google, Outlook, Apple): Die private iCal-Adresse einfügen oder die .ics-Datei hochladen. Aus Terminen werden Einsätze.",
              "Deine KI per MCP: Sie spielt Listen über das Werkzeug „schifta_import“ ein, mit derselben Prüfung wie im Umzug.",
            ],
          },
          {
            heading: "Hier braucht es noch Zugang",
            text: "Für shyftplan, Papershift, Crewmeister, Clockodo, ZEP, Toggl, DATEV, Lexoffice, sevDesk und Personio ist der Weg ein Export als CSV oder Excel. Ein direkter Anschluss braucht Zugangsdaten oder eine Freigabe des jeweiligen Anbieters und ist noch nicht freigeschaltet. Stundello ist weder mit diesen Anbietern verbunden noch von ihnen empfohlen.",
          },
        ],
      },
    ],
  },
  {
    id: "alltag",
    title: "Alltag",
    blurb: "Aufgaben, Rundgänge und Stundenzettel.",
    pages: [
      {
        slug: "aufgaben-rundgaenge",
        title: "Aufgaben & Rundgänge",
        intro: "Aufgaben haben Bereiche zum Abhaken, Rundgänge dokumentieren jeden Raum mit Foto und Notiz.",
        blocks: [
          {
            list: [
              "Aufgabe öffnen, Bereiche der Reihe nach erledigen und abhaken.",
              "Rundgang: je Raum ein Foto, eine kurze Notiz, ein Zustand (gut / auffällig / Problem).",
              "Die KI fasst den Rundgang zu einem sauberen Bericht zusammen.",
              "Momente während der Schicht (Foto, Notiz, Standort) landen in der Session-Story und im Bericht.",
            ],
          },
        ],
      },
      {
        slug: "stundenzettel",
        title: "Stundenzettel & Freigaben",
        intro: "Aus den Schichten entsteht der Stundenzettel — als PDF, zum Versenden und Unterschreiben.",
        blocks: [
          {
            list: [
              "Stundenzettel je Monat ansehen, als PDF laden oder direkt versenden.",
              "Unterschrift direkt auf dem Gerät — von der Person und auf Wunsch vom Auftraggeber.",
              "Admins geben Zeiten frei oder fordern eine Korrektur an; jede Änderung bleibt sichtbar.",
              "Abweichungen (fehlender Start, Geo-Hinweis) stehen offen im Protokoll — nicht versteckt.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "planung",
    title: "Planung",
    blurb: "Verfügbarkeiten, Auto-Einteilung und Ersatz bei Ausfall.",
    pages: [
      {
        slug: "verfuegbarkeiten",
        title: "Verfügbarkeiten & Pensum",
        intro: "Jede Person pflegt selbst, wann sie kann — im Kalender per Klick, dazu das eigene Pensum.",
        blocks: [
          {
            list: [
              "Wochenregel: Für jeden Wochentag Zeitfenster setzen oder den Tag sperren.",
              "Kalender: Einzelne Tage anklicken, an denen es nicht geht. Ein zweiter Klick gibt den Tag wieder frei.",
              "Pensum: Wie viele Einsätze im Monat passen, z. B. 15. Die Planung rechnet damit.",
              "Ausnahmen mit eigener Zeit (z. B. nur vormittags) gehen über das Formular darunter.",
            ],
          },
        ],
      },
      {
        slug: "auto-einteilung",
        title: "Auto-Einteilung (Ultra)",
        intro: "Im Ultra-Plan erstellt Stundello den Einsatzplan von selbst — der Admin muss nichts zusammenstellen.",
        blocks: [
          {
            heading: "So plant die Auto-Einteilung",
            list: [
              "Sie mischt die Verfügbarkeiten aller Mitarbeiter und prüft Abwesenheiten, Ruhezeiten, Wochenstunden und das Pensum.",
              "„Plan automatisch erstellen“ bucht jeden Einsatz direkt bei der Person, die am besten passt — die Person bekommt eine Nachricht in der App.",
              "Wer lieber prüft: „Nur Vorschläge erstellen“ zeigt die Einteilung erst zur Bestätigung.",
              "In Plus und Free zeigt die Auto-Einteilung eine Upgrade-Fläche statt der Funktion.",
            ],
          },
        ],
      },
      {
        slug: "ausfall-ersatz",
        title: "Ausfall & Ersatz",
        intro: "Jemand fällt krank aus? Im Ultra-Plan wird der Ersatz automatisch nachgeschoben.",
        blocks: [
          {
            list: [
              "Die Krankmeldung wird genehmigt — Stundello sucht sofort den Nächsten, der an dem Tag kann.",
              "Der Ersatz wird automatisch eingeteilt und bekommt die Aufgabe als Nachricht in der App.",
              "Der Admin erhält eine Meldung im Admin-Bereich: Wer wurde ersetzt, durch wen.",
              "Ohne Ultra liegt der Ersatz als Vorschlag in der Auto-Einteilung bereit.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "marktplatz",
    title: "Marktplatz",
    blurb: "Aufträge in der Nähe annehmen oder selbst einstellen.",
    pages: [
      {
        slug: "marktplatz-auftraege",
        title: "Aufträge im Marktplatz",
        intro: "Betriebe vergeben einzelne Aufträge, Selbstständige aus der Region übernehmen sie.",
        blocks: [
          {
            heading: "Wenn du selbstständig arbeitest",
            list: [
              "Sag, wo du arbeitest: Ort, Umkreis und welche Reinigung du machst.",
              "Nimm an, was passt. Du siehst vorher Preis, Zeitraum und Betrieb. Ablehnen hat keine Nachteile.",
              "Nach dem Auftrag bewertet ihr euch gegenseitig.",
              "Zu zweit, zu dritt oder zu viert: Schließt euch als Team zusammen und nehmt auch große Aufträge an. Jede Person braucht dafür ihr eigenes Gewerbe.",
            ],
          },
          {
            heading: "Wenn du einen Auftrag vergibst",
            list: [
              "Stell den Auftrag ein: Objekt, Zeitraum, Festpreis und was am Ende fertig sein soll.",
              "Selbstständige in der Nähe, zu denen der Auftrag passt, bekommen sofort eine Mitteilung.",
              "Du wählst aus: Profil und Sterne ansehen und zusagen, oder sofort an den Ersten vergeben.",
            ],
          },
          {
            heading: "Gut zu wissen",
            list: [
              "Aufträge annehmen darf, wer selbstständig ist und ein Gewerbe angemeldet hat. Das bestätigst du beim Anlegen deines Profils. Rechnung, Steuer und Versicherung machst du selbst.",
              "Bezahlt wird direkt vom Betrieb, auf deine Rechnung. Stundello nimmt kein Geld entgegen.",
              "Unter 15 € je Stunde lässt sich kein Auftrag einstellen, auch nicht als Festpreis.",
              "Vorher steht nur der Ort da. Die genaue Adresse und den Kontakt sieht nur, wer eine Zusage hat.",
              "Bist du angestellt, geht das trotzdem, wenn du daneben ein Gewerbe hast. Die Aufträge deines eigenen Arbeitgebers siehst du nicht, zusätzliche Zeit dort gehört in den Dienstplan. Sprich eine Nebentätigkeit vorher mit ihm ab.",
            ],
          },
          {
            heading: "Auftrag oder Anstellung?",
            list: [
              "Der Marktplatz ist für einzelne Aufträge. Er ersetzt kein Personal und keinen Dienstplan.",
              "Gib nur das Ergebnis vor. Wie die Arbeit gemacht wird, entscheidet, wer sie übernimmt, am besten mit eigenem Werkzeug.",
              "Ein Gewerbeschein allein reicht nicht. Arbeitet jemand wie Angestellte, zahlt der Betrieb Beiträge nach.",
              "Ab dem vierten Tag in 90 Tagen beim selben Betrieb zeigen wir einen Hinweis, nach acht Tagen ist Schluss. Es zählen nur Aufträge aus dem Marktplatz, normale Schichten von Angestellten nie. Auch eine GmbH mit nur einer Person schützt nicht. Diese Grenze ist unsere, das Gesetz nennt keine Zahl.",
              "Im Zweifel klärt die Deutsche Rentenversicherung den Status, auf Antrag schon vor dem Start.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "betrieb",
    title: "Betrieb",
    blurb: "Team, Berichte und der Lohn-Export.",
    pages: [
      {
        slug: "team-rollen",
        title: "Team & Rollen",
        intro: "Vom Solo-Betrieb bis zum Team mit Auftraggeber-Ansicht.",
        blocks: [
          {
            list: [
              "„Team heute“ zeigt, wer gerade da ist — gezählt wird je Zeitpunkt: Nur laufende Schichten sind „da“.",
              "Die Kopfzeile wechselt per Klick das Projekt — dann gelten alle Zahlen und Listen nur für dieses Projekt.",
              "Mit Auto-Switch wechselt die Anzeige automatisch ins Projekt, sobald dort ein Einsatz beginnt.",
              "Auftraggeber sehen auf Einladung Kontrollen und Abnahmen ihrer Objekte — keine internen Daten.",
            ],
          },
        ],
      },
      {
        slug: "berichte",
        title: "Berichte & Tagesbericht",
        intro: "Alles Dokumentierte wird zum Bericht — lesbar, hörbar und teilbar.",
        blocks: [
          {
            list: [
              "„Tagesbericht anhören“ liest den Tag vor — der Text läuft live mit, Nello bewegt sich dazu.",
              "Berichte fassen Schichten, Rundgänge und Momente je Objekt und Tag zusammen.",
              "Versand direkt aus der App an den Auftraggeber oder ins eigene Postfach.",
            ],
          },
        ],
      },
      {
        slug: "lohn-steuer",
        title: "Lohn-Export & Steuer",
        intro: "Stundello bereitet die Lohn- und Steuer-Unterlagen vor — die Abrechnung selbst bleibt beim Lohnbüro und Steuerberater.",
        blocks: [
          {
            list: [
              "Der Lohn-Export (CSV oder PDF) enthält die freigegebenen Zeiten je Mitarbeiter — Nacht-, Sonntags- und Feiertags-Zuschläge nach den Regeln deiner Firma aufgeschlüsselt, Pausen und Fahrzeit abgezogen.",
              "Jeder Export trägt einen Prüfvermerk mit Prüf-ID und ist gegen das fälschungssichere Arbeitsprotokoll nachprüfbar.",
              "Wichtig und ehrlich: Der Export ist eine Vorbereitung für dein Lohnbüro — keine DATEV-zertifizierte Lohnabrechnung und kein DATEV-Originalformat. Stundello gibt keine Steuer-Aussagen und erstellt keine Steuererklärung.",
              "Die eigentliche Lohnabrechnung, alle Meldungen und die Steuer macht dein Lohnbüro bzw. Steuerberater aus dieser Vorbereitung — dort liegt auch die Verantwortung für Fristen und Richtigkeit.",
              "Die Steuer-Datei aus den Einstellungen ist ebenfalls eine Vorbereitung für den Steuerberater, keine Steuererklärung.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "technik",
    title: "Technik & Vertrauen",
    blurb: "Claude per MCP, Sicherheit und Preise.",
    pages: [
      {
        slug: "claude-mcp",
        title: "Stundello in Claude öffnen",
        intro: "Stundello spricht MCP: Verbinde deinen Claude-Chat und arbeite mit deinen Betriebsdaten im Gespräch.",
        blocks: [
          {
            list: [
              "In den Einstellungen unter „Konnektoren & MCP“ einen persönlichen Zugang erstellen.",
              "Den Zugang in Claude hinterlegen — danach liest Claude auf Wunsch Schichten, Berichte und Pläne.",
              "Ändernde Aktionen führt Claude nie direkt aus: Sie kommen als Vorschlag zurück und werden erst nach deiner Bestätigung in der App wirksam.",
              "Eigener Claude-Schlüssel (BYOK) möglich — dann läuft die KI über dein eigenes Konto.",
            ],
          },
        ],
      },
      {
        slug: "sicherheit-garantie",
        title: "Sicherheit & Garantie",
        intro: "Dein Arbeitsprotokoll ist fälschungssicher: Jede nachträgliche Änderung bleibt für immer sichtbar.",
        blocks: [
          {
            list: [
              "Jeder Eintrag hängt an einer Hash-Kette — nachträgliche Änderungen fallen sofort auf.",
              "Verarbeitung in Deutschland, keine US-Tracker.",
              "Die Garantie im Wortlaut (§ 1 bis § 4) steht auf der Sicherheits-Seite der Website.",
              "Lohn-Exporte tragen einen Prüfvermerk mit Prüf-ID — sie sind bewusst nicht als DATEV-zertifiziert ausgewiesen.",
            ],
          },
        ],
      },
      {
        slug: "preise",
        title: "Preise & Pläne",
        intro: "Free, Plus und Ultra. Die Auto-Einteilung ist Teil von Ultra.",
        blocks: [
          {
            list: [
              "Free: Zeiterfassung, Aufgaben, Rundgänge, Stundenzettel und Chat — kostenlos.",
              "Plus: Dazu Nello, Verfügbarkeiten, Konnektoren & MCP und die Kunden-Rolle.",
              "Ultra: Dazu die Auto-Einteilung, automatischer Ausfall-Ersatz und Auto-Switch.",
              "Die aktuellen Preise stehen im Preise-Pop-up der App (Seitenleiste) und auf der Preise-Seite. Solange ein Preis nicht feststeht, steht das ehrlich dort — abgebucht wird nichts.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "hilfe",
    title: "Hilfe bei Problemen",
    blurb: "Wenn Standort, Netz oder Konto nicht so wollen wie du.",
    pages: [
      {
        slug: "standort-nicht-erkannt",
        title: "Der Standort wird nicht erkannt",
        intro: "Der Start meldet „außerhalb“ oder es kommt gar kein Standort an.",
        blocks: [
          {
            heading: "Das hilft",
            list: [
              "Prüfe in den Einstellungen deines Geräts, ob Stundello den Standort nutzen darf. Erfasst wird er nur am Schichtstart, und nur, wenn du es erlaubst.",
              "Steh beim Start am Objekt. Stundello gleicht deinen Standort mit dem Objekt ab: im Bereich oder außerhalb.",
              "Das Objekt braucht eine Adresse und einen Radius. Admins prüfen das unter Verwaltung → Objekte.",
            ],
          },
          {
            heading: "Und wenn es trotzdem abweicht?",
            text: "Eine Abweichung steht offen im Protokoll, sie wird nicht versteckt. Dein Admin kann sie ansehen und klären.",
          },
        ],
      },
      {
        slug: "schicht-ohne-netz",
        title: "Schicht ohne Netz",
        intro: "Kein Empfang im Keller? Die Schicht geht trotzdem.",
        blocks: [
          {
            list: [
              "Starts ohne Netz werden auf dem Gerät vorgemerkt und später automatisch synchronisiert. Nichts geht verloren.",
              "Sobald dein Gerät wieder Netz hat, landet der Start im Protokoll.",
              "Fehlt ein Start trotzdem, steht das offen im Protokoll. Dein Admin fordert eine Korrektur an, und jede Änderung bleibt sichtbar.",
            ],
          },
        ],
      },
      {
        slug: "konto-loeschen",
        title: "Konto löschen",
        intro: "Du kannst dein Konto jederzeit selbst löschen, in der App oder per Nachricht.",
        blocks: [
          {
            heading: "So geht's",
            list: [
              "In der App: Einstellungen, dann Datenschutz, dann „Konto löschen“. Zur Bestätigung gibst du deine E-Mail-Adresse ein.",
              "Kommst du nicht mehr in dein Konto, schreib uns von der Adresse, mit der du angemeldet bist. Wir löschen innerhalb von 30 Tagen und bestätigen es dir.",
            ],
          },
          {
            heading: "Was bleiben muss",
            text: "Arbeitest du für eine Firma, sind deine Arbeitszeiten deren Unterlagen. Sie bleiben bei der Firma, solange das Gesetz es verlangt, und werden danach gelöscht. Löschst du als Inhaber, wird auch die Firma mit ihren Daten gelöscht. Alle Einzelheiten stehen auf der Seite „Konto löschen“.",
          },
        ],
      },
    ],
  },
];

/** Solange der Marktplatz aus ist, gibt es seine Anleitung nicht. */
export const DOC_GROUPS = GROUPS.filter((g) => MARKT_WEBSITE || g.id !== "marktplatz");

export const ALL_DOC_PAGES: (DocPage & { group: DocGroup })[] = DOC_GROUPS.flatMap(
  (group) => group.pages.map((p) => {
    const m = DOCS_MEHR[p.slug];
    return m ? { ...p, bild: m.bild, bildText: m.bildText, kurz: m.kurz, fragen: m.fragen, blocks: [...p.blocks.map((b, i) => (i === 0 && !b.heading ? { ...b, heading: "So geht es" } : b)), ...m.blocks], group } : { ...p, group };
  }),
);

export function docPageBySlug(slug: string) {
  return ALL_DOC_PAGES.find((p) => p.slug === slug) || null;
}

/** Lesezeit in Minuten (rund 180 Wörter je Minute, mindestens 1). */
export function readMinutes(p: DocPage): number {
  const text = [p.intro, ...p.blocks.flatMap((b) => [b.heading || "", b.text || "", ...(b.list || [])]), ...(p.fragen || []).flatMap((f) => [f.q, f.a])].join(" ");
  return Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 180));
}

/** „16. Dezember 2026“ — immer gleich, auf Server und Client. */
export function docDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** Die Seite als Markdown (zum Kopieren für eine KI und für die Suche). */
export function pageMarkdown(p: DocPage, groupTitle: string): string {
  const out = [`# ${p.title}`, `_${groupTitle} · Aktualisiert am ${docDate(p.updated || DOCS_UPDATED)}_`, "", p.intro];
  for (const b of p.blocks) {
    out.push("");
    if (b.heading) out.push(`## ${b.heading}`, "");
    if (b.text) out.push(b.text);
    if (b.list) out.push(...b.list.map((i) => `- ${i}`));
  }
  if (p.fragen?.length) {
    out.push("", "## Häufige Fragen");
    for (const f of p.fragen) out.push("", `### ${f.q}`, "", f.a);
  }
  return out.join("\n");
}

/** Suchtext einer Seite (klein geschrieben, ohne Sonderzeichen-Unterschiede). */
export function pageSearchText(p: DocPage): string {
  return [p.title, p.intro, ...p.blocks.flatMap((b) => [b.heading || "", b.text || "", ...(b.list || [])]), ...(p.fragen || []).flatMap((f) => [f.q, f.a])].join(" ").toLowerCase();
}
