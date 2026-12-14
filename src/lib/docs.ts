/**
 * Schifta-Docs (Stefan, 11.12.2026, 20:30 Uhr) — aufgebaut wie die
 * Festag-Docs: Startseite mit Gruppen, eine Seite je Thema, Seiten-
 * navigation links, Weiter/Zurück unten. Kurze, ehrliche Texte —
 * nur, was die App wirklich kann.
 */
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
}
export interface DocGroup {
  id: string;
  title: string;
  pages: DocPage[];
}

export const DOC_GROUPS: DocGroup[] = [
  {
    id: "start",
    title: "Start",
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
              "Oben im Kopf auf „Code“ tippen und den Code eintragen, z. B. K7P2QX.",
              "Mit dem Pfeil weiter: Du landest beim Anmelden. Neu bei Schifta? Dann legst du dort dein Konto an.",
              "Nach dem Anmelden steht die Code-Eingabe schon bereit, der Code ist eingetragen.",
              "„Beitreten“ tippen. Ab jetzt siehst du deine Schichten und Aufgaben in diesem Betrieb.",
            ],
          },
          {
            heading: "In der App",
            list: [
              "Wer schon ein Konto hat: Nach dem Anmelden „Als Mitarbeiter“ wählen und den Code eingeben.",
              "Hast du einen Einladungs-Link per E-Mail bekommen, genügt ein Tipp darauf. Ein Code ist dann nicht nötig.",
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
        intro: "Ein Tipp startet die Schicht, ein Tipp beendet sie. Alles andere läuft im Hintergrund.",
        blocks: [
          {
            list: [
              "Auf der Startseite „Start“ tippen — Ort oder Kunde vorher kurz eintragen.",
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
              "Am Schichtstart gleicht Schifta den Standort mit dem Objekt ab: im Bereich oder außerhalb.",
              "Die Karte oben in der Schicht-Ansicht zeigt Start-Standort und Objekt.",
              "Live-Standort während der Schicht gibt es nur, wenn die Person ihn ausdrücklich teilt — und nur während der Schicht.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "alltag",
    title: "Alltag",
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
    pages: [
      {
        slug: "verfuegbarkeiten",
        title: "Verfügbarkeiten & Pensum",
        intro: "Jede Person pflegt selbst, wann sie kann — im Kalender per Antippen, dazu das eigene Pensum.",
        blocks: [
          {
            list: [
              "Wochenregel: Für jeden Wochentag Zeitfenster setzen oder den Tag sperren.",
              "Kalender: Einzelne Tage antippen, an denen es nicht geht — nochmal antippen gibt den Tag wieder frei.",
              "Pensum: Wie viele Einsätze im Monat passen, z. B. 15. Die Planung rechnet damit.",
              "Ausnahmen mit eigener Zeit (z. B. nur vormittags) gehen über das Formular darunter.",
            ],
          },
        ],
      },
      {
        slug: "auto-einteilung",
        title: "Auto-Einteilung (Ultra)",
        intro: "Im Ultra-Plan erstellt Schifta den Einsatzplan von selbst — der Admin muss nichts zusammenstellen.",
        blocks: [
          {
            heading: "So plant die Auto-Einteilung",
            list: [
              "Sie mischt die Verfügbarkeiten aller Mitarbeiter und prüft Abwesenheiten, Ruhezeiten, Wochenstunden und das Pensum.",
              "„Plan automatisch erstellen“ bucht jeden Einsatz direkt bei der Person, die am besten passt — die Person bekommt eine Nachricht in der App.",
              "Wer lieber prüft: „Nur Vorschläge erstellen“ zeigt die Einteilung erst zur Bestätigung.",
              "Im Team- und Free-Plan zeigt die Auto-Einteilung eine Upgrade-Fläche statt der Funktion.",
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
              "Die Krankmeldung wird genehmigt — Schifta sucht sofort den Nächsten, der an dem Tag kann.",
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
    id: "betrieb",
    title: "Betrieb",
    pages: [
      {
        slug: "team-rollen",
        title: "Team & Rollen",
        intro: "Vom Solo-Betrieb bis zum Team mit Auftraggeber-Ansicht.",
        blocks: [
          {
            list: [
              "„Team heute“ zeigt, wer gerade da ist — gezählt wird je Zeitpunkt: Nur laufende Schichten sind „da“.",
              "Die Kopfzeile wechselt per Tipp das Projekt — dann gelten alle Zahlen und Listen nur für dieses Projekt.",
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
              "„Tagesbericht anhören“ liest den Tag vor — der Text läuft live mit, die Iris bewegt sich dazu.",
              "Berichte fassen Schichten, Rundgänge und Momente je Objekt und Tag zusammen.",
              "Versand direkt aus der App an den Auftraggeber oder ins eigene Postfach.",
            ],
          },
        ],
      },
      {
        slug: "lohn-steuer",
        title: "Lohn-Export & Steuer",
        intro: "Schifta bereitet die Lohn- und Steuer-Unterlagen vor — die Abrechnung selbst bleibt beim Lohnbüro und Steuerberater.",
        blocks: [
          {
            list: [
              "Der Lohn-Export (CSV oder PDF) enthält die freigegebenen Zeiten je Mitarbeiter — Nacht-, Sonntags- und Feiertags-Zuschläge nach den Regeln deiner Firma aufgeschlüsselt, Pausen und Fahrzeit abgezogen.",
              "Jeder Export trägt einen Prüfvermerk mit Prüf-ID und ist gegen das fälschungssichere Arbeitsprotokoll nachprüfbar.",
              "Wichtig und ehrlich: Der Export ist eine Vorbereitung für dein Lohnbüro — keine DATEV-zertifizierte Lohnabrechnung und kein DATEV-Originalformat. Schifta gibt keine Steuer-Aussagen und erstellt keine Steuererklärung.",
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
    pages: [
      {
        slug: "claude-mcp",
        title: "Schifta in Claude öffnen",
        intro: "Schifta spricht MCP: Verbinde deinen Claude-Chat und arbeite mit deinen Betriebsdaten im Gespräch.",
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
        intro: "Free, Team und Ultra — die Auto-Einteilung ist Teil von Ultra.",
        blocks: [
          {
            list: [
              "Free: Zeiterfassung, Aufgaben, Rundgänge, Stundenzettel und Chat — kostenlos.",
              "Team: Dazu Verfügbarkeiten, Konnektoren & MCP und die Kunden-Rolle.",
              "Ultra: Dazu die Auto-Einteilung, automatischer Ausfall-Ersatz und Auto-Switch.",
              "Die aktuellen Preise stehen im Preise-Pop-up der App (Seitenleiste) und auf der Preise-Seite. Solange ein Preis nicht feststeht, steht das ehrlich dort — abgebucht wird nichts.",
            ],
          },
        ],
      },
    ],
  },
];

export const ALL_DOC_PAGES: (DocPage & { group: DocGroup })[] = DOC_GROUPS.flatMap(
  (group) => group.pages.map((p) => ({ ...p, group })),
);

export function docPageBySlug(slug: string) {
  return ALL_DOC_PAGES.find((p) => p.slug === slug) || null;
}

/** Lesezeit in Minuten (rund 180 Wörter je Minute, mindestens 1). */
export function readMinutes(p: DocPage): number {
  const text = [p.intro, ...p.blocks.flatMap((b) => [b.heading || "", b.text || "", ...(b.list || [])])].join(" ");
  return Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 180));
}
