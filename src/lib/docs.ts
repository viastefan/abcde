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

export const DOCS_UPDATED = "2026-12-31";

const GROUPS: DocGroup[] = [
  {
    id: "start",
    title: "Start",
    blurb: "Konto, Team, erste Schicht und Standort.",
    pages: [
      {
        slug: "erste-schritte",
        title: "Erste Schritte",
        intro: "Konto anlegen, Firma einrichten, Team einladen. In wenigen Minuten bist du startklar.",
        blocks: [
          {
            heading: "So geht's",
            list: [
              "Registrieren: E-Mail-Adresse eingeben, Code aus der Mail eintippen, fertig.",
              "Firma anlegen: Land, Name und Branche genügen. Objekte (Einsatzorte) legst du danach an.",
              "Team einladen: per E-Mail, mit einem Link oder mit dem Code deiner Firma. Jede Person bekommt ihr eigenes Konto.",
            ],
          },
          {
            heading: "Rollen",
            text: "Admins sehen den ganzen Betrieb, Mitarbeiter ihre eigenen Schichten und Aufgaben. Auftraggeber bekommen auf Einladung eine eigene Ansicht.",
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
              "Oben auf den Schlüssel klicken und den Code eintragen, z. B. K7P2QX.",
              "Stimmt der Code, geht es von selbst weiter zum Konto anlegen. Hast du schon eins, klick dort auf „Ich habe schon ein Konto“.",
              "Nach dem Anmelden steht die Code-Eingabe schon bereit, der Code ist eingetragen.",
              "„Beitreten“ klicken. Ab jetzt siehst du deine Schichten und Aufgaben in diesem Betrieb.",
            ],
          },
          {
            heading: "Schon angemeldet?",
            text: "Hast du ein Konto, aber noch keinen Betrieb, wähl nach dem Anmelden „Als Mitarbeiter“ und gib den Code ein.",
          },
          {
            heading: "Einladung per E-Mail",
            list: [
              "In der Einladung steht ein eigener 6-stelliger Code, nur für dich. Den Code des Betriebs brauchst du dann nicht.",
              "Auf den Link in der Mail klicken und deinen Namen eingeben. Der Code ist schon eingetragen.",
              "Dein Konto ist damit angelegt und du bist im Team. Ein Passwort brauchst du nicht.",
              "Hast du schon ein Konto, schicken wir dir danach einen kurzen Anmelde-Code.",
            ],
          },
          {
            heading: "Code passt nicht?",
            text: "Codes gehören immer zu genau einem Betrieb. Steht „Dieser Code gehört zu keiner Firma“, frag deinen Admin nach dem aktuellen Code. Er findet ihn unter „Team“ im Reiter „Firma“.",
          },
        ],
      },
      {
        slug: "schicht-starten",
        title: "Schicht starten & beenden",
        intro: "Schicht starten, kurz bestätigen, fertig. Beenden geht genauso schnell.",
        blocks: [
          {
            list: [
              "Auf der Startseite „Schicht starten“ klicken und bestätigen. Steht nichts im Plan, wählst du vorher das Objekt.",
              "Beim Start und am Ende prüft Stundello, ob du am Objekt bist.",
              "Während der Schicht: Pause direkt an der Uhr.",
              "„Schicht beenden“, danach ein kurzer Abschluss: Wie war es? Fertig.",
            ],
          },
          {
            heading: "Kein Netz?",
            text: "Startest du im Browser ohne Netz, merkt sich dein Gerät den Start und sendet ihn später von selbst.",
          },
        ],
      },
      {
        slug: "standort",
        title: "Standort & Objekte",
        intro: "Objekte sind deine Einsatzorte, mit Adresse und Radius. So startet jede Schicht am richtigen Ort.",
        blocks: [
          {
            heading: "Objekt und Standort",
            list: [
              "Admins legen Objekte mit Adresse und Radius unter „Objekte“ an.",
              "Beim Start und am Ende prüft Stundello, ob du am Objekt bist. Ab Werk darfst du beim Start höchstens 1 km entfernt sein.",
              "Die Karte in der laufenden Schicht zeigt Start-Standort und Objekt.",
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
        intro: "Nello ist die KI in Stundello. Du sprichst oder schreibst, Nello prüft mit, und du entscheidest.",
        blocks: [
          {
            heading: "Was Nello macht",
            list: [
              "Zuhören: Du sagst es so, wie du es einem Kollegen sagen würdest, zum Beispiel „Plane Lena am Freitag 17–19 Uhr ins Büro am Stadtpark.“",
              "Mitdenken: Nello achtet auf Konflikte, Ruhezeit und Urlaub, bevor etwas im Plan landet.",
              "Warten: Du siehst den Vorschlag und sagst Ja. Erst dann ist er gespeichert.",
            ],
          },
          {
            heading: "Was von selbst läuft",
            text: "Zeit-Nachträge, die zum Plan passen, gibt die KI von selbst frei. Das kannst du abschalten. In Ultra teilt Nello auch selbst ein, aber nur, wenn du es einschaltest.",
          },
          {
            heading: "Mit deiner eigenen KI",
            text: "Du kannst Claude, ChatGPT und andere KI-Programme mit Stundello verbinden. Wie das geht, steht unter „Stundello in Claude öffnen“.",
          },
        ],
      },
      {
        slug: "plaene-mit-aven",
        title: "Pläne mit Nello erstellen",
        intro: "Einen Einsatz einteilen, indem du ihn einfach sagst. Das geht ab Plus.",
        blocks: [
          {
            heading: "So geht's",
            list: [
              "Schreib oder sprich, was du brauchst, zum Beispiel „Plane Lena am Freitag 17–19 Uhr ins Büro am Stadtpark.“",
              "Nello prüft, ob alles passt: keine Konflikte, Ruhezeit eingehalten, Urlaub beachtet.",
              "Du siehst den Vorschlag, etwa „Fr 18.12. · Büro am Stadtpark, 17:00 Lena“, und klickst auf „Ausführen“.",
              "Danach steht der Einsatz im Plan, und Lena bekommt Bescheid.",
            ],
          },
          {
            heading: "Ganze Wochen von selbst",
            text: "In Ultra plant die Auto-Einteilung ganze Wochen auf einmal. Mehr dazu unter „Auto-Einteilung (Ultra)“.",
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
              "Öffnen: In den Einstellungen „Daten übernehmen“ wählen. Das sieht nur der Inhaber.",
              "Reinwerfen: Screenshots, Fotos, PDF, Excel oder ein kopierter Text.",
              "Lesen: Nello liest Team, Objekte, Pläne und Zeiten ab.",
              "Prüfen: Was fehlt oder doppelt ist, fragt Stundello kurz nach, zum Beispiel eine fehlende E-Mail-Adresse.",
              "Speichern: Erst dein Ja speichert. Was neu angelegt wurde, kannst du wieder entfernen.",
            ],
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
              "Deine eigene KI, ab Plus: Sie spielt Listen über das Werkzeug „stundello_import“ ein, mit derselben Prüfung wie im Umzug.",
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
            heading: "Abhaken und dokumentieren",
            list: [
              "Aufgabe: Bereiche der Reihe nach erledigen und abhaken.",
              "Rundgang: je Raum ein Foto, eine kurze Notiz, ein Zustand (In Ordnung, Zu verbessern, Dringend). Am Ende entsteht daraus von selbst ein Bericht, Dringendes steht oben.",
              "Schicht: Fotos und Notizen von unterwegs stehen an der Schicht und im Bericht.",
            ],
          },
        ],
      },
      {
        slug: "stundenzettel",
        title: "Stundenzettel & Freigaben",
        intro: "Aus den Schichten entsteht der Stundenzettel, fertig als PDF.",
        blocks: [
          {
            heading: "Ansehen, laden, freigeben",
            list: [
              "Stundenzettel je Monat ansehen und als PDF laden.",
              "Für jede Schicht gibt es im Browser einen Arbeitsschein, zum Senden und Unterschreiben.",
              "Admins geben Zeiten frei oder schicken sie mit einem Hinweis zurück. Jede spätere Korrektur bleibt sichtbar.",
              "Abweichungen, zum Beispiel ein Start weit weg vom Objekt, stehen offen dabei.",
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
        intro: "Jede Person pflegt selbst, wann sie kann: im Kalender per Klick, dazu das eigene Pensum.",
        blocks: [
          {
            heading: "Das trägst du ein",
            list: [
              "Wochenregel: Für jeden Wochentag Zeitfenster setzen oder den Tag sperren.",
              "Kalender: Einzelne Tage anklicken, an denen es nicht geht. Ein zweiter Klick gibt den Tag wieder frei.",
              "Pensum: Wie viele Einsätze im Monat passen, z. B. 15. Die Planung achtet darauf.",
              "Ausnahmen mit eigener Zeit (z. B. nur vormittags) gehen über das Formular darunter.",
            ],
          },
        ],
      },
      {
        slug: "auto-einteilung",
        title: "Auto-Einteilung (Ultra)",
        intro: "In Ultra erstellt Stundello den Einsatzplan von selbst. Du musst nichts zusammenstellen.",
        blocks: [
          {
            heading: "So plant die Auto-Einteilung",
            list: [
              "Sie nimmt die Verfügbarkeiten aller Mitarbeiter und prüft Abwesenheiten, Ruhezeiten, Wochenstunden und das Pensum.",
              "„Plan automatisch erstellen“ gibt jeden Einsatz der Person, die am besten passt. Sie bekommt eine Nachricht in der App.",
              "Wer lieber prüft: „Nur Vorschläge erstellen“ zeigt die Einteilung erst zur Bestätigung.",
              "Der automatische Wochenplan gehört zu Ultra. Den Ersatz bei Ausfall gibt es im selben Bereich schon ab Plus.",
            ],
          },
        ],
      },
      {
        slug: "ausfall-ersatz",
        title: "Ausfall & Ersatz",
        intro: "Jemand fällt krank aus? Ab Plus sucht Stundello sofort Ersatz, in Ultra auf Wunsch ganz von selbst.",
        blocks: [
          {
            list: [
              "Sobald die Krankmeldung da ist, sucht Stundello, wer an dem Tag kann.",
              "Du bestätigst den Vorschlag. In Ultra kannst du „Selbst umplanen“ einschalten, dann wird direkt eingeteilt.",
              "Der Ersatz bekommt den Einsatz als Nachricht in der App, und du siehst, wer für wen einspringt.",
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
            heading: "Den Betrieb im Blick",
            list: [
              "„Team heute“ zeigt, wer gerade da ist. Es zählen nur laufende Schichten.",
              "Oben wechselst du per Klick das Projekt. Startseite und Objekte zeigen dann nur dieses.",
              "Mit „Automatisch wechseln“ springt die Anzeige mit, sobald deine Schicht an einem anderen Objekt beginnt.",
            ],
          },
        ],
      },
      {
        slug: "berichte",
        title: "Berichte",
        intro: "Alles Dokumentierte wird zum Bericht, lesbar und teilbar.",
        blocks: [
          {
            heading: "Zwei Berichte",
            list: [
              "Kunden-Bericht: Du wählst Objekt und Zeitraum. Er geht an die E-Mail-Adresse des Kunden, die am Objekt steht, und liegt in seinem Zugang.",
              "Rundgang-Bericht: Er entsteht am Ende des Rundgangs. Du liest ihn und sendest ihn, an wen du willst.",
            ],
          },
        ],
      },
      {
        slug: "lohn-steuer",
        title: "Lohn-Export & Steuer",
        intro: "Stundello bereitet die Unterlagen für Lohn und Steuer vor. Die Abrechnung bleibt beim Lohnbüro und Steuerberater.",
        blocks: [
          {
            heading: "Was im Export steht",
            list: [
              "Der Lohn-Export (CSV oder PDF) enthält die freigegebenen Zeiten je Mitarbeiter, Pausen und Fahrzeit sind abgezogen.",
              "Nacht-, Sonntags- und Feiertags-Zuschläge stehen getrennt da, nach den Regeln deiner Firma.",
              "Jeder Export trägt eine Prüf-ID und lässt sich gegen das Protokoll prüfen.",
              "Er ist keine DATEV-zertifizierte Lohnabrechnung und kein DATEV-Originalformat.",
              "Die Steuer-Vorbereitung liegt gleich neben dem Lohn-Export. Sie ist keine Steuererklärung.",
              "Lohnabrechnung, Meldungen und Steuer macht dein Lohnbüro oder Steuerberater. Dort liegt auch die Verantwortung für Fristen und Richtigkeit.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "technik",
    title: "Technik & Vertrauen",
    blurb: "Claude verbinden, Sicherheit und Preise.",
    pages: [
      {
        slug: "claude-mcp",
        title: "Stundello in Claude öffnen",
        intro: "Verbinde Claude mit Stundello und arbeite mit deinen Betriebsdaten im Gespräch.",
        blocks: [
          {
            list: [
              "In Stundello „KI verbinden“ öffnen und die Adresse kopieren. Am Handy steht es in den Einstellungen unter „Konnektoren“.",
              "In Claude in den Einstellungen unter „Connectors“ als eigenen Connector eintragen.",
              "Bei Stundello anmelden und „Erlauben“ klicken.",
            ],
          },
          {
            heading: "Was Claude einträgt",
            text: "Einträge gelten sofort. Willst du vorher prüfen, stell unter „Was deine KI einträgt“ auf „Erst freigeben“.",
          },
        ],
      },
      {
        slug: "sicherheit-garantie",
        title: "Sicherheit & Garantie",
        intro: "Start, Ende und Freigabe jeder Schicht stehen mit Uhrzeit und Person im Protokoll. Jede spätere Korrektur bleibt sichtbar.",
        blocks: [
          {
            heading: "Was dich schützt",
            list: [
              "Diese Einträge hängen in einer Prüfkette. Ändert jemand nachträglich etwas daran, fällt es auf.",
              "Daten und Dateien liegen in Frankfurt am Main. Werbe-Tracker gibt es nicht.",
              "Die Garantie im Wortlaut (§ 1 bis § 4) steht auf der Seite „Sicherheit“.",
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
            heading: "Die drei Tarife",
            list: [
              "Free: Zeiterfassung, Aufgaben, Rundgänge, Stundenzettel und Chat, kostenlos. Nello beantwortet deine Fragen.",
              "Plus: Nello plant mit und spricht live mit dir. Deine eigene KI darf planen und schreiben.",
              "Ultra: Dazu die Auto-Einteilung und auf Wunsch automatischer Ersatz bei Ausfall.",
              "Die aktuellen Preise stehen auf der Seite „Preise“ und in der App unter „Tarife“.",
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
        intro: "Die Schicht startet nicht, weil kein Standort ankommt oder du zu weit weg bist.",
        blocks: [
          {
            heading: "Das hilft",
            list: [
              "Prüfe in den Einstellungen deines Geräts und im Browser, ob Stundello den Standort nutzen darf.",
              "Steh beim Start am Objekt. Ab Werk darfst du höchstens 1 km entfernt sein.",
              "Das Objekt braucht eine genaue Adresse und einen Radius. Admins prüfen das unter „Objekte“.",
            ],
          },
          {
            heading: "Und wenn du zu weit weg bist?",
            text: "Dann startet die Schicht nicht. Wähl im Fenster den Grund. Deine Leitung gibt den Start einmal frei oder setzt den Punkt richtig.",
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
              "Startest du im Browser ohne Netz, merkt sich dein Gerät den Start.",
              "Sobald du wieder Netz hast, sendet es den Start von selbst.",
              "Fehlt ein Start trotzdem, trag die Zeit nach.",
            ],
          },
        ],
      },
      {
        slug: "konto-loeschen",
        title: "Konto löschen",
        intro: "Du kannst dein Konto jederzeit selbst löschen, in den Einstellungen oder per Nachricht an uns.",
        blocks: [
          {
            heading: "Zwei Wege",
            list: [
              "Im Browser: In den Einstellungen „Datenschutz“ öffnen, dann „Konto löschen“. Zur Bestätigung gibst du deine E-Mail-Adresse ein.",
              "Kommst du nicht mehr in dein Konto, schreib uns von der Adresse, mit der du angemeldet bist. Wir löschen innerhalb von 30 Tagen und bestätigen es dir.",
            ],
          },
          {
            heading: "Was bleiben muss",
            text: "Arbeitest du für eine Firma, sind deine Arbeitszeiten deren Unterlagen. Sie bleiben bei der Firma, solange das Gesetz es verlangt. Löschst du als Inhaber, löschen wir auch die Firma, innerhalb von 30 Tagen. Die Arbeitszeiten deiner Mitarbeiter bleiben, solange das Gesetz es verlangt. Alle Einzelheiten stehen auf der Seite „Konto löschen“.",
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
