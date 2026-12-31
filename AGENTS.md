# Stundello — Regeln für jede KI, die hier baut

Stundello ist Zeiterfassung und Dienstplanung für Reinigungsfirmen (DACH).
Die App heißt **Stundello**; bis 17.12.2026 hieß sie „Schifta" (technische Kennungen, Domain und Bundle-ID bleiben vorerst so). Sprache der Oberfläche:
Deutsch, dazu Englisch, Polnisch, Russisch (siehe unten). Wer hier Code
schreibt — Claude, Muse, ein Agent —, hält sich an diese Seite. Sie fasst
zusammen, was Stefan über viele Runden festgelegt hat.

## Arbeitsweise

- Jede Runde: `rm -rf .next/types; npx tsc --noEmit -p .` und
  `NODE_OPTIONS=--max-old-space-size=3072 npm run build` grün, Screenshots
  (hell und dunkel, Handy 390 px und Desktop), kurzer deutscher Bericht.
- Service-Worker-Version in `public/sw.js` (`schifta-vNNN`) je Auslieferung +1.
- Push auf `main` geht NICHT automatisch live, siehe „Vercel“ am Ende (www.stundello.de; das Vercel-Projekt heißt seit 22.12.2026 `stundello`, vorher `cleum`). Vorher
  `git fetch origin main && git merge origin/main` — es arbeiten mehrere KIs.
- Neue Dateien mit `git add -A` aufnehmen, sonst bricht der Deploy.
- Nichts erfinden: keine Zahlen, Kunden, Logos, Bewertungen.

## Das UI in einem Satz

Ruhig, warm, groß, eine Sache pro Bildschirm — Form und Bewegung statt
Kleintext.

## Feste Regeln

- **Verbotene Wörter:** „Stempel" (auch in Zusammensetzungen), „Macher".
- **Keine Trennlinien.** Gruppen trennt Abstand oder Fläche. Einzige Linie: die Haarlinie `#EBEBEB` um weiße Karten auf dem hellen Grund (siehe „Neuer heller Look").
- **Keine Kicker-Labels** (kleine Wörter über Überschriften) und **keine
  kleinen Unterzeilen unter Seiten-Überschriften** (Stefan, 13.12.2026:
  „tausendmal gesagt"). Braucht ein Pop-up eine Erklärung, steht sie groß
  in der Überschrift-Schrift, höchstens drei Zeilen, ein Teil davon grau —
  und bricht vor dem runden X um.
- **Eine Hauptaktion pro Bildschirm:** `bg-ink text-paper rounded-full`.
  Keine toten Tasten — was keine Wirkung hat, fliegt raus.
- **Schrift mindestens 14 px, nie dünn.** Manrope variabel; Grundgewicht
  530, Stufen 560/650/740/800 (Tokens in `@theme`, `globals.css`).
  h1, h2 und €-Beträge kräftig (800).
- **Farben (seit 14.12.2026, 00:00 Uhr — Schwarz + Kupfer):** Knöpfe,
  Auswahl und Primär schwarz `#1A1916` (dunkel: Creme `#F1ECE3`). Kupfer-
  Orange `#C2581F` (dunkel `#F08A4B`) NUR für Live/Laufend und kleine
  Akzente. Dunkler Grund warmes Schwarz `#121110`.
  **Hell wie bei Apple (seit 15.12.2026, `styles/light.css`):** Grund reines
  Weiß, Karten flach `#F5F5F7` ohne Schatten, darin weiße Zeilen, Tasten
  `#E9E9EE`, Schrift `#1D1D1F`/`#626267`. Neue Karten in die Liste dort
  eintragen, keine eigenen hellen Farben. Kein Sand, kein Creme mehr.
- **Stundenzettel ab 1000 px** ist `Timesheet.tsx` (Team mal Tage, eigene
  Woche als Zeitbild, rechts der gewählte Tag), am Handy `WeekView`.
- **Listenseiten am Desktop** (Verträge, Rechnungen, Kontrolle): oben die eine
  große Zahl, links die Liste, rechts ab 1180 px das Gewählte (`.ctr-*`),
  am Handy dasselbe im `Sheet`. Neue Seiten so bauen.
- **Rechnung nach Stunden** zählt die fertigen Schichten des ganzen Teams am
  Objekt des Vertrags, nie Schichten anderer Objekte.
- **Acht Bereiche, nicht mehr** (Stefan, 15.12.2026: „über 20 Unterseiten
  überfordern"): `hubs` in `AppShell.tsx`. Neue Seiten kommen als Punkt in die
  Leiste eines Bereichs (`HubTabs`), nie als eigener Eintrag in die
  Seitenleiste. Die Suche findet weiter jede Seite.
- **Marktplatz** (`lib/market.ts`, `MarketView`): genaue Adresse erst nach der
  Zusage, Angestellte sehen Aufträge des eigenen Betriebs nicht, Stundello nimmt
  kein Geld an, mindestens 15 € je Stunde. Einstieg in den Einstellungen; ohne
  Firma ist er die Startseite (`user.freelance`).
- **Farben, weiter:**
  Die Zeichen sind **Linien-Icons** (seit 22.12.2026, siehe „Farbsystem“ unten) und
  dieselben wie in der iPhone-App (`i3d-*`): klein in `public/icons3d/`, groß in
  `public/icons3d/bunt/`; ändert sich eins, alle Orte tauschen. **Objekte haben eine eigene Farbe** (seit 15.12.2026):
  gewählt oder aus dem Namen, überall gleich über `src/lib/site-look.ts`
  bzw. `SiteIcons.swift`. Sonst wenige Farben, immer dezent.
- **Icons ohne Container dahinter** (Ausnahme: runde Kopf-Tasten).
  3D-Icons liegen in `public/icons3d/`.
- **Objekte zeigen immer ein echtes Bild:** eigenes Foto, sonst das Luftbild am
  Standort (`PlaceCover.tsx`, App: `PlaceImage` und `PlaceMapThumb`). Nie nur ein Zeichen,
  außer die Adresse fehlt.
- **Ausprobieren** (`/probieren`, `/demo-start?as=lead|worker|free`): jeder Besucher
  bekommt einen eigenen Raum (`lib/demo-room.ts`, `lib/demo.ts`, Inhalt in `lib/demo-week.ts`).
  Die Bilder der Website kommen aus diesen Räumen.
- **Website: Mockups statt Videos** (Stefan, 15.12.2026): `site/Mockup.tsx` (`MockPhone`, `MockMac`),
  Bilder in `public/media/mockups` (webp, mit Manrope aufgenommen). Alle stehen auf derselben dezenten
  Sand-Fläche `.flaeche`; keine blauen, violetten, grünen Materialien, keine Play-Knöpfe.
- **Tarif-Farben:** Free ruhig, Plus golden, Ultra blau, überall gleich (`.sb-tarif`, `.plan-card`,
  `.tarif-tag`, App: `TarifTag`). Krank ist das 3D-Gesicht `krank`, nie die Glocke.
- **Anmelden ist immer hell** (`lib/theme.ts`, `AUTH_PATHS`), sonst stehen dort helle Links auf Weiß.
- **Kopf der App:** Ganz oben liegt nie etwas über der Überschrift, das Glas kommt erst
  beim Scrollen und endet an der Kopfzeile (`SoftScrollEdges`).
- **Keine Zurück-Tasten.** Sheets schließen über den Griff oder das runde X.
- **Zeiten deutsch, 24 Stunden** („08:00", „Heute, 14:05 Uhr"), nie AM/PM.
  Zeit- und Datumsfelder: `TimeInput` / `DateInput` aus
  `src/components/TimeField.tsx`, nie ein nacktes `<input type="time">`.
- **Auswahl statt Kapsel-Wüste:** Mehr als 3–4 Optionen → native Auswahl
  des Geräts (`<select>` unsichtbar über einer Zeile, siehe `.ntr` in
  `Nachtrag.tsx`).
- **Tasten erscheinen erst, wenn sie wirken:** Senden erst bei Eingabe.
- **Bewegung:** Kurve `cubic-bezier(.32,.72,0,1)`, 300–600 ms, Dinge
  setzen sich aus leichtem Versatz; immer `prefers-reduced-motion` beachten.
- **Darkmode** über die Klasse `.dark` am `<html>`; jede neue Fläche hell
  und dunkel prüfen.
- Private Daten (E-Mail des Nutzers) nie in Anfragen an fremde Dienste.

## Bausteine (wiederverwenden, nicht neu erfinden)

| Was | Wo |
|---|---|
| Plus-Blatt | `src/components/PlusHub.tsx` |
| Heute-Karte | `src/components/DayCard.tsx` |
| Schicht im Detail (Event `schifta:shift-detail`) | `src/components/ShiftDetail.tsx`, `/api/schedule/detail`, `/api/schedule/request` |
| Überschrift jeder Seite | `.page-title` in `styles/pages.css`: überall 38 px am Desktop, dieselbe Stelle wie „Guten Tag". Nie eigene Größen setzen |
| Mit Aven sprechen | `AvenVoice.tsx` (Ereignis `schifta:voice`), Server `api/ai/ask` mit `voice: true`, ab Plus |
| Gruppen-Chat | `lib/chat.ts` (`room:team`, `room:<Objekt>`), steht in derselben Liste wie Personen |
| Land und Region | `lib/region.ts` (Regeln, aktive Region im Browser), `lib/region-server.ts` (`regionOf`), `lib/holidays.ts`. Feiertage nie anderswo rechnen |
| Wissen, Kurse, Beiträge | `lib/wissen.ts`: eine Quelle für App, iPhone und `/blog`. Löhne und Gesetze tragen Stand und Quelle |
| Vor Ort am Objekt | `lib/onsite*.ts`, `OnSite.tsx`: Reinigungsart (Pflicht beim Anlegen), Putzmittel, Tuchfarben |
| Autopilot bei Ausfall | `lib/autopilot.ts`, `AutopilotPanel.tsx`, `api/autopilot`; Stufe in `automations.sickMode` (nie ungefragt auf „auto" stellen). Krank aus einer Nachricht erkennt `lib/sick-detect.ts` |
| Urlaubskonto | `lib/vacation.ts` (je Jahr, Teilzeit, Eintritt, Vorjahr); nie anderswo rechnen. Zeitraum wählen: `RangeCalendar.tsx` |
| Räume A bis F | `lib/rooms*.ts`, `RoomsPanel.tsx`, `RoomsModel3D.tsx`, `api/rooms`; die Reihenfolge ist die Priorität. `RoomsToday` klein in den Aufgaben |
| Wieder dran | `lib/service-due.ts`, `service-scan.ts`, `DuePopup.tsx`, `api/services`: Fenster, Grundreinigung usw. nach Rhythmus |
| Tag in Stunden und Geld | `lib/timesheet.ts`, `DayWages.tsx`, `ShiftEvents.tsx`, `api/timesheet`. Aufrunden ist Kulanz (`shift.goodwill`): die Arbeitszeit bleibt unverändert, nur der Lohn steigt |
| Geräte | `DevicesView.tsx`, `lib/device-guides.ts`, Zeichnungen in `public/geraete`; Defekt mit Schätzung über `api/devices/ai` |
| Kopfkarte einer Seite | `PageHero.tsx`, auch für den leeren Zustand |
| Beitritt und Willkommen | `lib/join-news.ts` meldet an beide Seiten, `JoinOverlay.tsx` zeigt es |
| PDF-Berichte | `PdfTiles.tsx`, Server `api/export/pdf` (`times`, `plan`, `history`, `object`, `all`) |
| Dein Profil (Event `schifta:profile`) | `src/components/ProfileSheet.tsx` (App: `ProfilePanel.swift`) |
| Aufgaben auf „Heute" mit „Heute erledigt" | `src/components/TasksBoard.tsx` (App: `TasksCard`) |
| Mehrere Arbeitgeber, Daten je Firma | `src/lib/employers.ts`, `src/lib/workdata.ts` (nie Einsätze oder Schichten anderer direkt lesen) |
| Zeichen aus Punkten | `src/components/DotsIcon.tsx` (App: `DotArt.swift`) |
| Sheet / Pop-up mit Griff und X | `src/components/Sheet.tsx` |
| Eingabefeld unten | `src/components/AppComposer.tsx` |
| KI-Bereich (Kacheln, Feld, Antwort) | `src/components/AiControl.tsx` |
| Iris (die KI als Kugel) | `src/components/Iris.tsx` |
| Einladen | `src/components/InviteSheet.tsx` (`schifta:invite`) |
| Zeit / Datum | `src/components/TimeField.tsx` |
| Sortieren per langem Drücken | `src/lib/useReorder.ts` |
| Tarife und Preise (eine Stelle) | `src/lib/tarif.ts` |
| PDF | `pdf-lib`, Muster in `src/app/api/invoices/pdf/route.ts` |

## Was die KI in der App braucht

- **Ein Ort:** „Aven" (`AiControl`) — Kacheln für das Häufige,
  ein Feld für alles andere, Antwort als Karte. Neue KI-Fähigkeiten werden
  dort eine Kachel, kein neuer Bildschirm.
- **Server entscheidet**, was der Tarif erlaubt (`src/lib/ai/plan.ts`).
  Verändernde Schritte laufen nie direkt: erst Vorschlag, dann „Ausführen".
- **Gemessen wird jeder Aufruf** (KI-Nutzung); ohne Schlüssel antwortet die
  KI ruhig mit einfachen Regeln, nie mit einem Fehler.
- Externe KIs (Claude, ChatGPT, Gemini, Muse) verbinden sich per MCP. Claude, ChatGPT und Gemini melden die Person über Stundello an (OAuth 2.1 mit PKCE: `lib/mcp/oauth.ts`, `/verbinden`, `/api/oauth/*`, `/.well-known/*`); Muse und Cursor nehmen ein Zugriffs-Token;
  Master-Prompt in `docs/master-prompt.md` und
  `src/lib/ai/external-master-prompt.ts` — nur gemeinsam ändern.

## Sprachen

`src/lib/i18n/` — `core.ts` (Sprachen, Übersetzen), `client.ts` (`useT()`),
`server.ts` (`getServerT()`), `app.ts` (App-Texte), `site.ts` (Website).
Neue Texte bekommen einen Schlüssel in **allen vier** Sprachen; Deutsch ist
die Quelle, Polnisch und Russisch duzen wie das Deutsche.

## CSS

Globale Regeln in `src/app/globals.css` (Tailwind 4; späte Regeln gewinnen).
Jeder Ordner in `src/app` braucht ein `layout.tsx` mit `import "../globals.css"` (App) oder `import "../website.css"` (Website, automatisch gekürzt); geprüft von `scripts/stil-check.mjs` vor jedem Bauen.
Eigene Blöcke großer Bereiche in `src/app/styles/*.css` (oben importiert),
damit parallel arbeitende KIs sich nicht in die Quere kommen.

## Header & Dashboard (Stefan, 14.12.2026, 00:40 Uhr)
- Mobiler Header: NUR Liquid Glass (Unschärfe), KEINE Farbe. Oben voll, ab ca. drei Viertel der Header-Höhe auslaufend, unten 0 %. Statusleiste (theme-color) = Seitengrund des aktiven Themes.
- **Die iPhone-App ist die Vorlage** (Stefan, 15.12.2026): Web, Desktop und mobile Seite sehen gleich aus und verhalten sich gleich.
- Plus: am Desktop fest ganz rechts oben im Inhaltsbereich (56 px), am Handy rechts im Kopf. Öffnet überall `PlusHub` (Aven fragen + Kacheln); die Reihenfolge hängt an der Seite (`hubOrder`, gleich wie `HeaderPlus.swift`).
- Dashboard-Reihenfolge: Begrüßung → Erste Schritte (solange offen) → Heute (`DayCard`) → Aufgaben → Schnellzugriff → Team → Objekte.
- Kein KI-Eingabefeld im Dashboard; KI nur dort, wo sie gebraucht wird (Plus-Menü, Kalender).
- Rollen-Abzeichen: leicht eingefärbte Fläche, Schrift in derselben Farbe, flach.

## Website-Typo & Schriften (14.12.2026, 01:29 Uhr)
- Überschriften kleiner, mehr Zeilen; zweiter Satz grau in derselben Schrift (`splitLead`, `.lead-soft`).
- Serif-Akzent sparsam: einzelne Worte in großen Website-Überschriften als Instrument-Serif-Kursive (`serifLast`, `.serif-i`). Nicht in der App-Oberfläche.
- Website-Dunkelmodus fast schwarz (#0b0b0a), feine Kanten, Kupfer-Schimmer im Hero.
- Scroll-Sperre immer am Wurzelelement (document.documentElement), nie am body (sonst springt der klebende Kopf).
- Preise: Monat/Jahr-Schalter; Jahrespreis = 12 Monate nutzen, JAHR_BEZAHLTE_MONATE (lib/tarif.ts) bezahlen.

## Heute, Kopf und Leiste (Stefan, 15.12.2026, abends)
- „Heute" am Desktop folgt der App: Heute, Aufgaben, Schnellzugriff, Heute gearbeitet, Team, Objekte mit echtem Bild. Keine Summen-Kästchen und kein eigenes Plus an „Aufgaben".
- Eine beendete Schicht hakt genau EINEN Einsatz ab. Was die Leitung danach neu einteilt, steht frisch mit „Neu" da und lässt sich direkt starten (`Clock.tsx`, `TodayContainer.swift`).
- Seitenleiste: oben Heute, Nachrichten, Plan, Zeiten, darunter „Bereiche" (Objekte, Aufgaben, Team, Büro, Wissen).
- Tasten oben rechts: überall dasselbe Glas in derselben Größe. iOS `HeadIcon` (Leiste) und `HeadDisc` (eigene Köpfe), nie Text, nie ein eigener Kreis. Web: `.top-plus`.
- Verlauf einer Schicht ist ein Band (`ShiftEvents.tsx`, `ShiftEventsList`), keine Liste mit Punkten.
- Aufrunden gibt es nicht mehr, nur das Zurücknehmen alter Fälle.
- Marke (Stefan, 17.12.2026, Branding-Plan Fassung 2, gilt vor allem Älteren): App-Icon = blaues S auf reinem Weiß (13:41 Uhr, endgültig), Favicon dasselbe S ohne Grund. Logo = S und „stundello“ klein (`Logo.tsx`): blaues S auf hell, flach weiß auf dunkel und auf dem Verlauf. Der Verlauf ist DER Hintergrund der Website, des Starts und der Anmeldung (`styles/verlauf.css`, `Verlauf.swift`, `Verlauf.kt`, gleiche Werte); kein Abschnitt bringt eine eigene Grundfarbe mit. Bilder aus `scripts/logo` mit `scripts/gen-icons.py`. Die Iris ist nur noch Aven, nie das Logo und nie das Laden (Laden = das S, `LogoLoader`). Die Adresse ist nur noch www.stundello.de, schifta.de bleibt aus. Blau und Türkis sind erlaubt, die alte Regel „Logo nie blau“ ist aufgehoben.

- **Pop-ups am Desktop (15.12.2026):** Pfeil links, X rechts, beide oben in den Ecken; die Überschrift des Inhalts steht auf derselben Linie und ist 30 px groß (`Sheet.tsx` setzt `.sheet-title-up`). Pause/Weiter warten höchstens 0,4 s auf den Standort. Ein Tipp auf einen Kalendertag öffnet ihn für alle Konten (Leitung: einteilen, Mitarbeiter: eigener Tag mit Urlaub/Krank).
- Marke (16.12.2026): das Logo ist Aven, die weich verformte Iris aus Festag, schwarz und grau, NIE eine glatte runde Kugel und nie orange. Startbild, Laden (`WordLoader`) und Aven zeigen überall genau sie (`Iris.tsx`, iOS `AvenIris`, Bilder aus `scripts/gen-aven.py`, gleiche Formel an drei Stellen). Der Zauberstab (`zauber`) steht nirgends mehr. Icons: `scripts/gen-icons.py`.
- Preise: 48 € / 69 € je Mitarbeiter, Mindestpreis 148 / 699, Einrichtung 0 €, Wunsch-Garantie einmalig 899 € für 12 Monate, freiwillig (beide Tarife, Stefan 26.12.2026); alles in `lib/tarif.ts`.

## Logos im Fließtext (Stefan, 15.12.2026)
- Logos, die mitten im Text stehen (z. B. Claude, ChatGPT, Meta), sitzen IMMER exakt auf der optischen Mitte der Textzeile und sind optisch gleich groß. Kein Logo darf den Text darum herum nach oben oder unten verschieben; die Grundlinie bleibt gerade. Nach jeder Änderung prüfen.

## Zweige (Stefan, 15.12.2026, 21:54 Uhr)
- ALLES kommt auf `main`: Web, iPhone (`ios/`), Android, Desktop. Kein eigener iOS-Zweig mehr.

## Kein KI-Zeichen (Stefan, 16.12.2026)
- Nie Funkeln, Zauberstab oder ein anderes KI-Symbol, auch nicht bei „Mit Aven": dort steht nur Text. „Mit Aven" und „Importieren" im Objekt-Formular haben kein Zeichen.
- Aussprache (Stefan, 22.12.2026): „Aven" wird deutsch mit langem a gesprochen („Ahwen"), nie englisch „Äiwen". Für Sprachausgaben (ElevenLabs) deshalb im Sprechtext „Ahwen" schreiben; angezeigt wird immer „Aven". „Stundello" wird „Stun-dello" gesprochen, ruhig.
- „Importieren" statt „Übernehmen", wenn Daten von woanders kommen.
- Zeilen im Objekt-Formular tragen 3D-Zeichen (`FormRowLabel` nimmt `i3d-…`): Reinigungsart = Putzmittel, Anhänge = Dokumente, Hinweis = Schlüssel.
- Kacheln in Menüs (Plus, Aktionen an der Schicht) sind alle gleich hellgrau. Farbe bringt nur das 3D-Zeichen mit.
- Mehrzeilige Felder am iPhone: `lineLimit(1...n)`, nie mit höherer Untergrenze, sonst steht der Cursor über dem Beispieltext.
- Neue Objekte sind graphit (`NEW_SITE_COLOR`, iOS `SiteIconStore.palette[0]`).

## Weg vom Orange (Stefan, 16.12.2026, 13:46 Uhr)
- Kein Zeichen, keine Fläche und kein Logo in Orange. `live` ist in der App Tinte. Kupfer gibt es nur noch an Links und winzigen Punkten: iOS `Palette.link`, Web `--color-link` / `.text-link`.
- 3D-Zeichen ohne Orange: `scripts/icons3d-ohne-orange.py`, Web und iPhone zeigen dieselben Bilder. Neue Zeichen vorher durch das Skript schicken.
- Startbild und Aven: dieselbe verformte Iris. Start am iPhone: klein (84 Punkt), stark verformt, fließt ruhig und löst sich am Ende auf, kein Auseinanderspringen (`LaunchView`, im Web `Iris flow`).

## Mit Aven sprechen statt tippen (Stefan, 16.12.2026, 14:23 Uhr)
- Wo Aven neben einem Feld steht, startet ein Tipp auf sie das Diktieren: `AvenTalkBox` (iOS `AvenDictation.swift`). Aven schwingt mit der Stimme, die Worte erscheinen live, „abschicken" am Satzende schickt ab.
- Neue Objekte und Import nutzen dasselbe Feld. Import erklärt Aven mit `AvenImportArt`. Ohne Sprachmodell lesen feste Regeln Team und Objekte (`lib/import/spoken.ts`).
- Objekt ohne Bild im Formular: hellgrauer Grund, darauf das Hochhaus aus Avens Punkten (`DotHouse`), keine farbige Fläche.

## Durchgang Verwaltung (Stefan, 16.12.2026, 14:42 Uhr)
- **Vorschau-Zeilen tragen nur den Namen**, keinen zweiten erklärenden Satz. Eine zweite Zeile gibt es nur für echte Daten (Uhrzeit, Betrag, Person, Status).
- **Nie einen Fehler schlucken.** Ein Tipp, der scheitert, sagt es: `state.notice = state.handle(error)`; im Fenster zeigt `schiftaSheet()` dieselbe Meldung. Wer eine Seite verlässt, bekommt keine Fehlermeldung (`CancellationError`).
- **Nie „Noch keine …" zeigen, wenn das Laden scheiterte**: `AreaShell(failed:)` / `LoadFailed` mit „Noch einmal".
- **Nichts Wichtiges beim ersten Tipp**: Löschen, Widerrufen, Schlüssel umbuchen fragen vorher.
- In der iPhone-App gibt es keine eingebetteten Web-Seiten mehr (16.12.2026): Geräte `DevicesNative.swift`, Formulare `FormsNative.swift`, Wissen `LearnNative.swift`, Firma `CompanyNative.swift`. `WebSectionView` ist gelöscht, neue Bereiche werden nativ gebaut. `JobSite.id` ist in der App nur der Name: wer dem Server eine `siteId` schickt, liest die Objekte als `SiteRef` aus der Antwort. Systemdiagnose gibt es nur im Web.
- Weiß auf `Palette.ink`/`live`/`action` gibt es nicht, im Dunkeln wäre es unsichtbar: `Palette.startGlyph`.
- API: Antworten an Mitarbeitende enthalten nie `clientEmail` der Objekte.
- Gruppenbild im Chat: `TeamSwarm` (iOS und Web), allein groß, ab fünf strömt es aus der Mitte.

## Adresse und Städte (16.12.2026)
- Öffentliche Adresse ist **stundello.de** (`lib/siteurl.ts`): Sitemap, robots, Canonical. `NEXT_PUBLIC_APP_URL` ist nur für Anmeldung, Mails und Konnektor.
- Stadtseiten: `lib/staedte.ts`, Aufruf `/blog/reinigungs-app-<stadt>`. Jede Stadt braucht eigenen, geprüften Text. Keine erfundenen Kunden, kein Büro vor Ort behaupten. Neue Stadt auch in `public/llms.txt`.

## Native Menüs, Plan, Website-Bausteine (Stefan, 16.12.2026, 15:06 Uhr)
- Das Plus oben rechts öffnet auf JEDER Seite das Menü des Systems (`PlusMenu`), nie ein Blatt mit Griff. Vor Aven steht dort ihre echte Iris (`AvenMenu`, aus `gen-aven.py`), kein Symbol und kein leerer Platz.
- Zum Plan führt immer `state.openPlan()` (eigener Reiter), nie eine Plan-Seite innerhalb von „Heute".
- Personen-Auswahl: Gesicht oder Initialen mit weißem Rand, keine farbigen Ringe.
- Website, Abschnitt „Für Admins" und „Für unsere Putzfeen": nur einzelne Elemente der App (`BuehneApp.tsx`), nie ganze Bildschirme, nie rote Flächen.

## Objekt-Fenster im Web (16.12.2026)
- Bild, Zeichen, Farbe und Anhänge: immer `SiteLookFields` + `saveSiteLook` (Anlegen, Bearbeiten, Akte). Kennungen und Farben in `lib/site-look.ts` gleich halten wie `SiteIcons.swift`.
- Ein gewähltes Zeichen (`icon`) gilt vor dem Namen, `ObjectIcon` macht das selbst. Beim Umbenennen nimmt `renameSite` Bild und Zeichen mit.
- `npm audit` bleibt bei 0: feste Versionen in `overrides` (package.json), kein "latest".

## 16.12.2026, Nachmittag
- **Kein Orange**, nirgends. Links überall `--color-link` / `Palette.link` (#0A60E8, dunkel #6CA8FF). Einzige Ausnahme: das Claude-Logo.
- **Heute ist modular**: ein Abschnitt steht nur da, wenn er etwas zu zeigen hat (Aufgaben, Heute gearbeitet, Team nur wenn jemand live ist). Ohne Objekt kein Lob, keine Punkte, keine Belohnung.
- **Begrüßung**: Abend ab 17 Uhr, `fitsMoment` in `lib/greetings.ts` prüft Uhrzeit, Wochentag, offene Aufgaben und ob gearbeitet wurde.
- **Plus-Menü** je Seite nur mit dem, was dazugehört (`PlusPlace` in iOS, `hubOrder` im Web, beide gleich halten).
- **Umschalter** mit `SoftSwitch` (weiches Überblenden, nichts rutscht), nie Ansichten austauschen.
- `DotHouse(forms:)`: vier Gebäude im Wechsel, `.calendar` für leere Pläne.
- Initialen: gewählte Farbe der App, sonst grau, auf grauen Karten weiß (`\.onCard`). Haupttasten `Palette.action`.
- Website-Bilder neu aufnehmen: aus der echten App, nie umfärben.

## Marktplatz: Freischaltung (16.12.2026)
- Anschauen darf jeder, annehmen nur mit Freischaltung (`lib/market-pass.ts`, `MarketPass.tsx`, `MarketPassSheet.swift`). Der Server prüft, nicht nur die Oberfläche, auch jede Person im Team und beim Zusagen.
- Reinigung ist ein **Gewerbe**, kein freier Beruf: nie „Freiberufler" schreiben.
- Steuer- und Gewerbedaten nur verschlüsselt (`lib/secretbox.ts`), zur Person nur die letzten Stellen. `AUTH_SECRET` nie wechseln, sonst sind sie unlesbar.
- Erklärungen: deutscher Wortlaut in `PASS_POINTS`/`DEAL_POINTS` gilt. Text geändert → `PASS_VERSION` hochzählen.
- **Schalter (28.12.2026, `lib/market-switch.ts`):** Der Marktplatz ist an. `NEXT_PUBLIC_MARKTPLATZ=aus` beim Bauen schaltet ihn überall ab, auch in der Demo, die Apps lesen `market` aus `GET /api/company`. Neue Stellen, die ihn zeigen oder bewerben, hängen am selben Schalter.
- **Leitplanken (28.12.2026, `lib/market-rules.ts`, Begründung in `docs/recht/marktplatz.md`):** Der Marktplatz vergibt Aufträge, er ersetzt kein Personal; nie mit „Ersatz für Mitarbeiter“ werben. Ergebnis ist Pflicht, Festpreis und eigenes Material sind vorgewählt, der Betrieb hakt drei Punkte einzeln ab (`POST_KEYS`).
  Hinweis ab 4 Einsatztagen in 90 Tagen beim selben Betrieb, Stopp nach 8, auch bei GmbH und UG. Die Freischaltung gilt ein Jahr. Wer hier annimmt, bekommt nie einen Eintrag im Dienstplan und keine Zeiterfassung.
  Meldungen, Entfernen mit Begründung und die Steuerliste nach dem PStTG: `api/market/betreiber` (nur mit `CRON_SECRET`), Rechnung in `lib/market-tax.ts`, Prüfung `scripts/markt-check.mjs`.
- Beleg je Zusage (`recordDeal`) wird einmal geschrieben, PDF über `/api/market?deal=`. Texte sind noch nicht anwaltlich geprüft.
- **App-Dunkel = Website-Dunkel** (16.12.2026): Grund `#0b0b0a`, Karten `#151413`/`#161514`, nächste Stufe `#1e1c1a`, Linien `#262421`. Kein warmes Braungrau (`#161513`, `#262420`) mehr als Fläche. Hell = `styles/light.css` (Weiß, `#f5f5f7`).
- iOS zieht mit: `Palette.paper` dunkel `0x0B0B0A`, `surface` `0x161514`, `fill` `0x22201E`, `lift` `0x2B2926`.
- `UIUserInterfaceStyle` steht auf Automatic, sonst bleibt „System" immer hell. Startbild bleibt weiß, weil die App ab Werk hell ist.
- **Adresssuche**: iOS `Core/AddressFinder.swift` (Apple Karten + `/api/places`), Server `findAddresses` in `lib/geocode.ts` (Google mit Schlüssel, sonst Photon; Ort wird aus der Eingabe getrennt). Gewählter Punkt geht als `spot` an `POST /api/sites`. Keine heruntergeladene Adress-Datenbank.
- **Neues Objekt**: `JobSite.addedAt` (nur frisch angelegte). „Heute" zeigt es der Leitung bis zu 14 Tage auch ohne Schicht (`TodayContainer.fresh`, `SiteSetupRows`), danach oder mit der ersten Schicht die normale Karte. Einladungen aus dem Objekt tragen `site`.
- **Grüner Punkt am Profilbild** heißt: laufende Schicht (`state.working`, `GET /api/live?who=1`, nur Leitung; man selbst über `activeShift`). Keine Anzeige, wer die App offen hat.
- Objekt-Bilder auf iOS immer über `SitePicture`/`PictureStore`; das Zeichen nur, wenn es kein Bild gibt.
- **Marktplatz, zwei Seiten** (16.12.2026): Betriebe (`own`) sehen „Vergeben" und „Leute", nie fremde Aufträge, und können nichts annehmen. Selbstständige sehen „Finden" und „Meine". Leute erscheinen nur mit `findable`, Freischaltung und ohne E-Mail, Nachname, Foto (`lib/market-people.ts`).
- **Ausfall → Marktplatz**: Einsatz ohne Ersatz im Team (`offen`) zeigt sofort passende Leute (`GET /api/market?cover=1`), sonst per Taste. Auftrag und Einsatz hängen über `Gig.cover` zusammen (`coverState`, Zustand `markt`).
- Objekt im Fenster „Wo bist du gerade?" wählen startet keine Zeit. Nur „Schicht starten" startet.
- **Frische Objekte** kommen für Web und iOS aus `GET /api/sites/fresh` (nur der Server kennt den Plan aller). Web: `FreshSite.tsx`, `DayCard`, `TeamNow` in `TeamLive.tsx`.
- **Lohn ist festgeschrieben** (16.12.2026): Niemand überschreibt `payroll.hourlyRate` oder einen gültigen `Employment`, nicht per Objekt, Einstellung, Import oder API. Änderung nur über `lib/amendments.ts` (Vorschlag der Leitung, Zustimmung der Person mit Namen). Neue Wege zum Lohn müssen dort durch. Satz je Tag immer mit `rateOn()` aus `lib/wage-terms.ts` lesen, nie `hourlyRate` direkt. Weniger Lohn nie rückwirkend.
- **Niemand entscheidet über sich selbst** (`ownCase`): eingeladene Admins geben weder eigene Zeiten noch eigenen Lohn frei, nur die Inhaberin.
- **Prüfung von Ort und Zeit** (`lib/shift-check.ts`): feste Regeln, nur Hinweise (Art. 22 DSGVO), keine Kürzung, keine Sperre. Person und Leitung sehen denselben Wortlaut. Nie Koordinaten ausgeben, nur die Entfernung. Kein Standort zwischen Anfang und Ende.
- Ansicht: Web `Protection.tsx` (unter Löhne/Verdienst), iOS `ProtectionView.swift`, beide aus `GET /api/protection`.
- **Beide Seiten bestätigen** (16.12.2026): Korrigiert die Leitung eine freigegebene Zeit, antwortet die Person (`Shift.fixAnswer`); „ausgezahlt" bestätigt sie selbst (`WageRecord.receipt`). Widerspruch ändert nichts still, er steht daneben, im Protokoll und bei der Leitung.
- **Freigaben**: Web `TimeApprovals.tsx`, iOS `ApprovalsView.swift`. Hinweise werden nie mit „Alle freigeben" durchgewunken. Keine Koordinaten oder Kartenlinks anzeigen.
- **Zeichen im Kopf des Objekts** (iOS): Tippen öffnet `SiteLookSheet`. Die Wahl gilt sofort, gespeichert wird beim Schließen, bei Fehler zurück auf den alten Stand.
- **Desktop-Maße** (22.12.2026): Inhalt höchstens 80rem breit, 3,5rem Rand links und rechts, Reiter und Inhalt
  beginnen bei 3rem auf einer Linie mit dem Plus (`pages.css`, Abschnitt „Desktop-Feinschliff"). Der Aven-Knopf unten
  rechts ist nur die Kugel, ohne Fläche. Der Kopf der Seitenleiste passt sich der Breite an (`.sb-headbox`,
  Container-Abfrage): erst weicht die Lampe, dann der Zurück-Knopf.
- **Markenstimme** (Stefan, 22.12.2026: „Stimme muss sich durchziehen, von Website über Instagram-Werbung bis App"):
  überall „Leon – Friendly German Creator" von ElevenLabs, Stimm-ID `KJGvwDt0zADAAvDmMQEN`, Modell `eleven_v4`,
  ohne eigene Stimm-Einstellungen. Eine Quelle: `src/lib/voice.ts`. Gilt für Aven in der App (`api/aven/speak`,
  nur mit `ELEVENLABS_API_KEY`), für Erklärvideos auf der Website und für Werbeclips. Keine andere Stimme,
  auch nicht Stefans geklonte, ohne dass er es sagt.
- **Tarif-Farben** (22.12.2026): Plus ruhig blau (`#1a66e8`), Ultra im Marken-Verlauf (`--st-dark`), wie auf der
  Website. Neustarter-Rabatt: `NEUSTART` in `lib/tarif.ts` (15 %, bis 31.01.2027, Code an der Stripe-Kasse).
  Die Kasse gibt es nur mit `STRIPE_SECRET_KEY`; ohne ihn wird der Tarif nur gemerkt, nichts abgerechnet.
- **Demo-Räume** (22.12.2026): Nach `wipeRoom` wird ohne Nachsehen neu angelegt (`justWiped`), weil die Ablage
  Gelöschtes noch Sekunden ausliefert. Der Schnellpfad gilt nur, wenn die Mitarbeiterin zur Firma des Raums gehört.
- **Chat-Ausbau** (22.12.2026, Web und Server; Apps offen, siehe UEBERGABE.md): Antworten auf einzelne Nachrichten
  (Zitat wird beim Senden festgehalten, nur aus demselben Gespräch), Sprachnachrichten (antippen, senden oder verwerfen;
  höchstens 5 Minuten; Dauer `secs` an der Datei), Ansagen der Leitung mit Lesebestätigung (`lib/announcements.ts`:
  jede Bestätigung ein eigener Eintrag mit Zeitpunkt im Dateinamen, nichts wird überschrieben). Ansagen stehen als
  erste Zeile der Chat-Liste, kein zweiter Reiter. Der Erfolgs-Haken steht frei, nie im Kreis.
- **Chat sicher** (16.12.2026, `lib/chat-safety.ts`, `ChatSafety.tsx`, `ChatSafety.swift`): Regeln, Melden, Blockieren, Entfernen. Jeder neue Weg, eine Direktnachricht zu schicken, ruft vorher `talkStop`. Wer gemeldet wurde, sieht die Meldung nie.
- **Adresse der Apps ist `https://www.stundello.de`** (mit www, die Adresse ohne leitet weiter und verliert Sitzung und POST). iOS und Desktop nehmen die alte Anmeldung von cleum.vercel.app einmal mit.

## Je Plattform richtig (Stefan, 16.12.2026)
Eine Logik, ein Server, aber jede App verhält sich wie ihr Gerät es erwartet.
- **Prüfstand:** `.github/workflows/ios.yml` baut die iPhone-App mit Xcode 26, `android.yml` baut Android, prüft mit Lint und lässt `RundgangTest.kt` die App auf Android 8, 11, 14 und 16 wirklich bedienen. Bilder davon: Zweig `pruefstand`. Nichts gilt als fertig, bevor beide grün sind.
- **iPhone:** alles nativ, kein Web-Fenster. **Android:** tägliche Dinge nativ, der Rest eingebettet über `ui/web/WebArea.kt` (`/app?embed=1&thema=…`). Ein neuer Bereich kommt in `Areas.kt` und `SECTION_TITLES`. **Mac/Windows:** die Web-App im Fenster (`desktop/`).
- **Android:** Zurück geht erst in der Seite zurück, dann schließt es sie. Keine Kamera-, Medien- oder Hintergrund-Rechte. Ziel-API 36 ist Pflicht. Handys ohne Google-Dienste bekommen den Standort vom Gerät selbst.
- **Standort:** Fake-GPS geht auf beiden Handys gekennzeichnet mit (`simulated`).
- **Abmelden:** eine einzelne 401 meldet niemanden ab, erst eine zweite Nachfrage bestätigt es (iOS `confirmSignedOut`, Android `confirmLost`).
- **Speicher (`lib/store.ts`):** „gibt es nicht" (null) und „gerade nicht lesbar" (Fehler nach drei Versuchen) sind zweierlei. Nie einen Lesefehler zu null machen, sonst überschreibt die nächste Änderung echte Daten.
- Tarife und Preise zeigt keine Handy-App, beide Stores verlangen das.

## Verträge, Objekte, Stundenzettel (16.12.2026)

- Verträge zum Unterschreiben: `lib/agreements.ts`, `/api/agreements`, Web `Agreements.tsx`, iOS `AgreementsNative.swift`. Jede Textänderung ist eine neue Fassung, Unterschriften hängen an der Prüfsumme der Fassung. Solange Lücken (`____`) im Text sind, wird nicht unterschrieben. Befristung, Kündigung und Aufhebung brauchen Papier: den Hinweis aus `paperNote` nie weglassen.
- Keine Schicht und keine Bestellung ohne Objekt, sobald es Objekte gibt. Ausnahme: offline Erfasstes wird immer angenommen, die Leitung darf Material für alle Objekte bestellen.
- Stundenzettel filtern nur über `/api/export` (Tage, Uhrzeit, Objekte, Personen). `count=1` liefert dieselbe Auswahl als Zahl.
- Dunkel ist überall Schwarzblau (`#03060f` Grund). Gelb gibt es nur als Licht in Fenstern der Punkthäuser.
- Zeichen und Farben (Stefan, 17.12.2026, 14:16 Uhr, gilt vor allem Älteren): EIN Zeichen-Satz für Web, iPhone, Android und Desktop, Quelle `scripts/zeichen/zeichen.mjs` (Form im Markenblau, davor Milchglas, Detail weiß; nur Navy, Blau, Cyan, Eisblau, Weiß, nie Gelb, Grün, Violett). Neues Zeichen dort anlegen, dann `gen.mjs` und `verteilen.py`. `scripts/icons3d-ohne-orange.py` ist erledigt. Punkte-Zeichen (DotIcon, DotHouse, DotSeal …) gibt es nicht mehr: leere Seiten, Köpfe und Einführung zeigen `Zeichen`, Erfolg ist überall dasselbe Siegel (`SuccessSeal` / `SealCheck`), Laden und Marke ist das S. Die Iris steht NUR, wo Aven spricht, denkt oder etwas vorschlägt, in Navy und Eisblau. Grundfarben hell überall gleich: Schrift und Haupttaste `#0d1742`, Nebentext `#56607d`, Karte `#f5f6f8`, Fläche `#eaedf2` (19.12.2026), läuft/erledigt `#0a60e8`; keine warmen Grautöne. Objekte behalten ihre eigene Farbe.
- Profile (Stefan, 17.12.2026, 14:52 Uhr): jedes Profil, Mitarbeit wie Leitung, ist die große Fotokarte: Foto füllt die Karte, unten darauf Name (Leitung mit blauem Haken), Rolle und Firma, drei Kennzahlen des Monats (Stunden, Schichten, dabei seit), darunter Tasten auf Glas (Nachricht, Anruf; im eigenen Profil „Foto ändern“). Ohne Foto Markenverlauf mit Anfangsbuchstaben. Web `ProfilKarte.tsx`, iPhone `ProfileCard`, Android `ProfileCard`, Daten `/api/profile/card` (nie Anschrift, Notfall-Kontakt oder Lohn). Kein kleines rundes Bild mit Textzeilen mehr als Profilkopf.
- Start der App (Stefan, 17.12.2026, 16:02 Uhr): Grund ist der Grund der App (hell weiß, dunkel Schwarzblau), kein Verlauf. (Ersetzt, siehe 17:36 und 19:37 Uhr: das S malt sich nicht mehr, es steht ruhig.) Unten „STUNDELLO" in 10 pt, fast im Grund (hell `#c9ced9`, dunkel `#27325a`). Im Web setzt das Skript in `layout.tsx` dafür `is-welcome`; fehlt das, erscheint der Start nie.
- Website (Stefan, 16:08 Uhr): gestaltet er selbst, sie ist fertig. Änderungen am App-Design dürfen `.site-scope`, `public/icons3d/bunt` und `public/icons3d/site` nicht anfassen; die Iris bleibt dort grau.
- Meine Karte (Stefan, 16:09 Uhr): die Profilkarte ist die persönliche Karte. Angelegt und gepflegt wird sie im Marktplatz-Profil, erreichbar über „Meine Karte" in den Einstellungen. Satz und Bewertung von dort stehen auf der Karte, die alle in der Firma sehen, wenn sie auf das Profil tippen.
- Farben der Objekte (Stefan, 17.12.2026, 16:32 Uhr): kein Rot als Objektfarbe. Praxis ist Markenblau `#0A60E8`, Klinik Navy `#16307A` (Web `site-look.ts`, iPhone `SiteIcons.swift`, Android `SiteLook.kt`). Rot bleibt allein Dringendem und Löschen. Kein Nikolaus: vor der Begrüßung steht die blaue winkende Hand. Hinweise oben auf „Heute" sind ruhige Zeilen mit getöntem Feld in Markentönen, ohne Rahmen.
- Profil (16:33 Uhr): „Meine Karte" liegt im Profil selbst. Oben die Karte als Vorschau, darunter Name und ein Satz über sich (`about` am Konto, `/api/profile`), die Karte lädt nach jedem Speichern neu. Das ausführliche Marktplatz-Profil erreicht man über die Taste „Marktplatz" auf der Karte.
- Avens Punkte kommen leise zurück (Stefan, 17.12.2026, 16:47 Uhr, ersetzt „Punkte-Zeichen gibt es nicht mehr"): leere Seiten, Seitenköpfe und Objekte ohne Bild bauen ihr Zeichen wieder aus Punkten (iPhone `DotHouse`, Web `DotShape`/`DotsIcon mono`, Android `DotIcon`), aber mit weniger Punkten, gedecktem Blau und Weiß je nach Modus, 80 % Deckung, ohne Gelb. Eher im Grund als davor. Einführung, Zeilen und Navigation zeigen weiter die festen Zeichen.
- Die winkende Hand vor der Begrüßung ist gelb und das einzige Gelb der App (Stefan, 17.12.2026, 17:00 Uhr); alle Zeichen bleiben blau.
- Start (Stefan, 17.12.2026, 17:36 Uhr, ersetzt die gemalte Linie): das S steht beim Start ruhig, ohne Bewegung. iPhone: das Standbild des Systems zeigt es schon (`UILaunchScreen` mit `LaunchLogo`, 85×112 pt), `LaunchView` zeigt dasselbe Bild an derselben Stelle und blendet in 0,38 s weich in die App. Web und Android ebenso still. `LogoLoader` zeigt das S beim Laden innerhalb der App ebenfalls ruhig, ohne Malen und ohne Licht (Stefan, 17.12.2026, 19:37 Uhr: „nicht gezeichnet“); Web, iPhone und Android gleich.
- Android hat das eigene Profil nativ: Karte, Name und Satz über sich in den Einstellungen (`ProfileEdit`), gespeichert über `/api/profile`.
- `scripts/e2e-core-flow.mjs` braucht `SCHIFTA_RATELIMIT_MULTIPLIER=1000` und ein frisches Datenverzeichnis; Stand 17.12.2026: alle 356 Schritte grün (inkl. Unfallmeldung).
- `scripts/personas.mjs` (17.12.2026, 19:37 Uhr): 20 Verhaltensprofile (Hektiker, Vergesslicher, Pausenkönig, Dichter, Foto-Chaot, Standort-Lügner, Offline-Mensch, Doppelt-Anmelder, Schreibfehler, Firmen-Gründer, Beitritt, Wechsler, Neugieriger, Ausgeloggter, Zahlenmensch, Planer, Marktplatz-Stöberer, Unfall-Melder, Dauerklicker, Aussteiger) gegen die echte API, gleiche Server-Umgebung wie der E2E-Test; Stand: 23/23 grün. Neue Routen bekommen hier ein Profil dazu.
- Android „Zurück" im Web-Bereich (17.12.2026, Marktplatz-Meldung): `BACK_JS` in `WebArea.kt` schließt zuerst das oberste offene Blatt (Auftrag, Profil, Gewerbe), danach `.embed-back`, erst dann den Bereich. Alle Marktplatz-Ansichten sind Blätter.
- iPhone Heute (17.12.2026, 21:41 Uhr): höchstens vier Nachrichten-Zeilen (Chat-Zeile plus Streifen); gibt es mehr, bleiben die ersten und die vierte Zeile heißt „Alle anzeigen“ und öffnet den Eingang (`HomeExtras.swift`).
- Haken (Stefan, 17.12.2026, 21:44 Uhr, „ultra wichtig"): Erfolgs-Haken (`SealCheck` iPhone, `SuccessSeal` Web) ist nur der Haken im Markenverlauf, nie in einem Kreis und ohne Wellen; er zeichnet sich in einem weichen Zug. Der Name „Stundello“ wird nirgends gezeichnet oder animiert, nur das S-Zeichen. Code-Eingabe: kurze Überschrift, Adresse klein darunter, Felder in zwei Dreiergruppen.
- Marktplatz-Matching (Stefan, 17.12.2026, 19:37 Uhr: „damit die die Jobs nicht selber suchen müssen“): Wer ein aktives Profil hat, bekommt passende Aufträge von selbst. `announce` (lib/market.ts) bewertet jede Person mit `matchFor` (Arbeit, Nähe, Tage/Zeiten, Mindestlohn, Ausrüstung), stört nie Belegte und hält die gewählte Stufe ein (`alert`: alle / gut ab 60 % / top ab 80 %, Standard gut, Profilzeile „Hinweise“). Titel „Passt zu 87 %: Auftrag in …“. Beim Anlegen/Einschalten des Profils oder bei mehr Hinweisen kommt einmal eine Sammel-Nachricht (`suggestNow`). Im Feed steht „Für dich: n“. Web, iPhone (MarketSheets) und Android (Web-Bereich) gleich; Schritte 21 bis 25 in `scripts/personas.mjs`.
- Unfall melden (Stefan, 17.12.2026, 18:29 Uhr): Verletzung, Wegeunfall oder Beinahe-Unfall mit bis zu 4 Fotos, Versorgung, Zeugen und Krankenkasse/BG. `/api/incidents` (Meldung, Stand, Notiz), `/api/incidents/report?id=` ist der druckbare Bericht für die Versicherung (nur Web/Android). Die ganze Leitung bekommt sofort `incident.new` (bei Arzt, Krankenhaus, Arbeitsunfähigkeit oder nicht leicht mit „Wichtig:"), die Person bekommt `incident.status`. Stand: neu → in Prüfung → bei Versicherung gemeldet → abgeschlossen; Meldungen werden nie gelöscht. Web `IncidentsView.tsx`, iPhone `IncidentsNative.swift`, Android über die Web-Bereiche (`Area.INCIDENTS`). Die App dokumentiert nur: keine Rechtsauskunft, keine Behauptung, was gemeldet werden muss.
- Kein grüner Live-Punkt am eigenen Profilbild im Kopf (Stefan, 17.12.2026): `Avatar(live: false)`; der Punkt „arbeitet gerade" bleibt nur im Team („Heute").

## Defekt mit Video melden (17.12.2026, Stefans Wunsch)
- Wer vor Ort ein kaputtes Gerät hat (Staubsauger wackelt), filmt es (höchstens 30 s) und schickt es mit einem Satz direkt an die Leitung: Geräte → Gerät → „Defekt melden" oder „Anderes Gerät melden" (Gerät steht noch nicht in der Liste, legt es als „Sonstiges" an).
- Backend: `POST /api/devices/video` (Upload in Stücken über `chat-files.ts`, Marke `device`, nur Team), `GET /api/devices/video?id=` (nur Team der Firma, mit Range, sonst spielt Safari/iPhone es nicht ab); Defekt trägt `video`, Leitung bekommt `note.damage` „… ist defekt (mit Video)".
- Web `DevicesView.tsx` (ReportForm), iOS `DevicesNative.swift` (`DeviceDefectSheet`, `DefectVideoPick`, `DefectVideoCard`); Android über die Web-Ansicht. E2E: Schritte „Defekt-Video: …".
- **Farbsystem (Stefan, 19.12.2026, 15:45 Uhr, gilt vor allem Älteren; Web, iPhone, Android und Desktop immer gleichzeitig):** „Zu viel Blau“ ist vorbei. Vorbild: ruhige Apps mit weißem Grund und dezent grauen Boxen.
  1. **Grund und Boxen (hell):** Grund weiß, Karte `#f5f6f8`, Fläche/Feld `#eaedf2` (Web `--color-fill #f3f4f7`), neutral statt bläulich. **Keine Linien:** keine Rahmen um Karten, keine Trennstriche zwischen Zeilen; Abstand und Flächenstufe trennen. Dunkel bleibt, wie es ist.
  2. **Linien-Zeichen** (22.12.2026, ersetzt die Glas-Zeichen in der Blau-Familie, die wirkten zu verspielt): ruhige Strich-Icons wie in seriösen Dashboards, hell in Tinte `#0d1742`, dunkel weiß, ohne Verlauf, Glas oder Fläche. Quelle `scripts/zeichen/linie/linie.mjs` (Formen: Lucide, ISC), erzeugt mit `gen.mjs` und verteilt mit `verteilen.py` auf Web (`public/icons3d/`, dunkel per `zeichen.css`), iPhone (`i3d-*`) und Android (`i3d_*`) zugleich. Nie von Hand umfärben, nie nur eine Plattform ändern. Die Namen `i3d`/`icons3d` bleiben aus technischen Gründen.
  3. **Farbe nur mit Bedeutung, vier feste Familien, sonst nichts:**
     - **Rolle:** Betrieb blau, angestellt violett, eigene Rechnung grün. Farbige Zeichen `rolle-betrieb`, `rolle-team`, `rolle-frei` (Web `/icons3d/rolle-*.png`, iPhone `i3d-rolle-*`, Android `i3d_rolle_*`). Nur dort, wo es um die Rolle geht (Wahl am Anfang, Rollen-Abzeichen).
     - **Status:** läuft/erledigt/ungelesen blau `#0a60e8`, Fehler/Löschen rot. Kein Orange, kein Gelb.
     - **Objekt:** jedes Objekt seine eigene Farbe (Balken, Punkt, Zeichen des Objekts).
     - **Gewählte App-Farbe** (Einstellung in „Mehr“): Haupttaste und „läuft“, sonst nichts.
  4. **Höchstens eine farbige Sache je Bildschirm-Abschnitt.** Kacheln, Chips und Menüs sind grau; getönte Karten gibt es nicht mehr.
  5. Website (`.site-scope`, `public/icons3d/bunt`, `public/icons3d/site`) bleibt davon unberührt.

- Start und Ladebild (Stefan, 19.12.2026, 20:49 Uhr, ersetzt „immer weiß“ von 16:19 Uhr): hell = weiß mit blauem S, dunkel = Schwarzblau mit weißem S. **Nie zwei verschiedene Bilder nacheinander.** iPhone: das Standbild von iOS folgt immer dem Gerät, deshalb zeigt `LaunchView` genau dasselbe (`LaunchView.systemDark`) und blendet erst danach in die Darstellung der App. Web folgt der gespeicherten Wahl, Android und Desktop dem System.
- Ruhige Objektkarte (Stefan, 19.12.2026, 16:27 Uhr, ersetzt „die Karte nimmt die Objektfarbe an“): Karten von Schicht und Objekt werden **nie ganz in der Objektfarbe gefüllt** (wirkt kindisch). Fläche hell/grau mit Tinte, Haupttaste in Tinte. Die Objektfarbe ist nur Signal: weicher Schein oben rechts (15 %, laufend 24 %), das Zeichen des Objekts und bei laufender Schicht ein 2-Punkt-Rand in der Farbe (Pause blasser). Web `.dc-card` (Ende von `day.css`), iPhone `ShiftCard.calm` in `HomeView.swift`, Android `ColorCard` in `ShiftCards.kt`. Neue Karten genauso bauen.
- Stille Wache (Stefan, 19.12.2026): `src/lib/silent-watch.ts`, läuft alle 15 Minuten mit den Hintergrund-Aufgaben. Meldet je einmal: Einsatz nicht angetreten (20 bis 90 Minuten nach Beginn, an die Leitung) und Ausstempeln vergessen (30 Minuten nach geplantem Ende, an die Person). Beendet nie selbst eine Schicht: gestempelt wird nur von Menschen, auch nicht per KI oder MCP. Beispiel-Firmen bleiben still. Prüfung: `npx tsx scripts/test-silent-watch.ts`.


## Eine Reiter-Reihe (Stefan, 21.12.2026)

- Nie zwei Reiter- oder Kapsel-Reihen untereinander. Oben steht die Leiste der Seite (`HubTabs`), jede weitere Auswahl der Seite (Objekt, Ansicht, Monat, Status) läuft über `SubFilter` (`src/components/SubFilter.tsx`): Sie sitzt im gewählten Reiter („Geräte · Praxis Dr. Sommer ⌄") und fächert sich beim Antippen darunter auf.
- Ohne Leiste darüber zeigt `SubFilter` eine einzelne Kapsel in derselben Zeile (`.fold-row`) oder den bisherigen Umschalter (`fallback`). Pro Seite höchstens ein `SubFilter`.
- Unter der Leiste beginnt der Inhalt nach 28 px. Ein leerer Seitenkopf fällt am Desktop weg.

## Laden und Fehler (Stefan, 21.12.2026)

- Geladen wird überall gleich: `WordLoader` (Kreis und Wort, `Loader.tsx`). Kein „Lädt …" als blanker Text, kein Logo als Ladebild; das Logo steht nur beim Start. Die Anzeige erscheint erst nach einem Augenblick, schnelle Seiten zeigen nichts.
- Fehlermeldungen stehen in einem ruhigen Kasten in 10 % Rot mit Zeichen: `<p className="… text-danger">` oder `ErrorNote` reicht, der Kasten kommt aus `globals.css`. Rote Schrift, die kein Fehler ist, bekommt `is-plain`.
- Blätter am Desktop: Kopf zweizeilig (Titel, darunter der Satz in `pcs-h2`), nie Titel und Satz in einer Zeile.
- Aven am Desktop: fest rechts unten (`.top-aven`), nicht im Kopf. In den Apps bleibt es beim starken Hochwischen.

## Standort beim Schichtstart (Stefan, 22.12.2026)

- Die Firma verlangt den Standort beim Schichtstart von Angestellten: `Company.locationRequired` (fehlt der Wert, gilt die Pflicht). `/api/company` liefert `locationRequired` (Regel der Firma) und `mustLocate` (gilt für mich: nicht für die Leitung, nicht in der Beispiel-Firma).
- Durchgesetzt wird im Gerät, auf allen Plattformen gleich: Web `Clock.tsx` (`mustLocateForStart`), iPhone `AppState.startShift` + `locationBlockAlert`, Android `LocationGate.runForStart`. Ohne erlaubten Standort kein Start, stattdessen ein Hinweis mit Weg in die Einstellungen. Ist er erlaubt und kommt nur kein Punkt (Keller), startet die Schicht trotzdem.
- Die Leitung schaltet die Pflicht in den Einstellungen ab (Web: Standort, „Standort beim Schichtstart verlangen"). Der Server sperrt bewusst nicht, sonst stehen ältere App-Stände ohne GPS-Punkt vor verschlossener Tür.
- Beispielbilder für Objekte zeigen nur echte Räume ohne Menschen (`STOCK_NO_PEOPLE` in `lib/sites.ts`, `SiteCover.swift`, `SiteLook.kt`). Passt keins: eigenes Foto, sonst Bild der Adresse, sonst Zeichen. Demo-Porträts stehen vor hellem, ruhigem Hintergrund.
- Zeichen-Stil: Linie ist Standard, 3D wählbar unter Erscheinungsbild/Darstellung (Web `lib/icon-style.ts` + `zeichen-glas.css`, iPhone `IconStyle.swift`, Android `IconStyle.kt`). Neue Zeichen immer in beiden Sätzen anlegen (`i3d` und `g3d`).

## Konten, Rollen, Rechte (Prüfung 22.12.2026)

- Rollen: Inhaberin (`Company.ownerEmail`), eingeladener Admin (`role: "lead"` mit `memberRole: "admin"`), Mitarbeiterin (`worker`), Auftraggeber (`client`). Ob jemand die Firma führt, entscheiden `adminCompanyOf` bzw. `leadsCompany` (lib/company.ts), nie nur `role === "lead"` und nie nur `ownerEmail`. Inhaber-Sachen (Tarif, Kündigung, Übergabe, Admin einladen oder entfernen, Löschantrag) bleiben bei `companyOfOwner`.
- Auftraggeber sehen nur ihre Objekte, Kontrollen und für Kunden freigegebene Dokumente. Das sperrt der Server (`lib/client-gate.ts`): neue Team-Routen rufen `clientStop`, Antworten mit Objekten filtern mit `ownSites`, Chat läuft über `chatContext`.
- Entfernt heißt entfernt: `member.remove` setzt `Company.removedEmails`, zieht offene Einladungen an die Adresse zurück und beendet ihre KI-Zugänge. Firmen-Code und offene Links gelten für sie nicht mehr, erst eine neue Einladung an genau diese Adresse. Wer selbst austritt, darf per Code wiederkommen.
- Ein Beitritt ändert an bestehenden Mitgliedern nichts: Code und offene Links lassen Rolle, Lohn und Urlaub der Stelle, wie sie sind (`prepareJoin`, `acceptInvite`). Nur eine Einladung an genau die Adresse setzt die Rolle. Admins stuft niemand um, man entfernt sie.
- Eine Adresse, eine gültige Einladung (`revokeOpenInvitesTo`). Admin-Einladungen erstellt und verlängert nur die Inhaberin.
- Code in der Einladungs-Mail (26.12.2026, `lib/invite-code.ts`, `api/invite/[token]/code`): Die Mail an eine Adresse nennt einen 6-stelligen Code, der Knopf trägt ihn hinter der Raute mit. Auf `/einladung/<token>` Name + Code eingeben: Konto anlegen, beitreten, angemeldet. Der Code legt nur NEUE Konten an; bei bestehendem Konto geht ein normaler Anmelde-Code raus. Gespeichert ist nur der Hash in einem eigenen Datensatz, keine Schnittstelle gibt den Code aus (die Leitung kennt den Link, nie den Code). 6 Eingaben je Code, 12 am Tag je Adresse. Jede neue Mail bringt einen neuen Code. Wer `sendInviteLinkMail` ruft, gibt `code: await issueInviteCode(invite)` mit.
- Die Konnektor-Adresse `/api/mcp` ist für Abrufdienste freigegeben (`robots.ts`) und führt Browser und KI-Chats, die sie nur öffnen, zu `/konnektoren`.
- Neu ausgestellte Sitzungs-Cookies behalten `sid` und `demo` der alten Sitzung.

## Neues Markensystem in Web-App und Website (26.12.2026, Hellblau, Sand, Marine)

- Haupttasten der Web-App: Hellblau `#7ac3ff` mit weißer Schrift, auf jeder Breite, hell und dunkel. Kommt aus `scripts/desk-hell.py` (erzeugt `styles/desk-hell.css`), nie von Hand in der erzeugten Datei. Gewähltes (Reiter, Kapseln) bleibt Marine mit heller Schrift, wie die Reiter der Website. Am Rechner sandheller Grund, weiße Karten.
- Keine Verläufe in Flächen: Schichtkarte (`.dc-card`) einfarbig, Mockup-Flächen, Seitengrund, Footer und Anmeldung der Website nur noch mit einem Hauch (`styles/site-ruhig.css`, `verlauf.css`).
- Website-Tasten sind niedrig (46 px am Handy, nie über 48 px), nie gestreckt; Schrift auf blauen Tasten weiß (`site-ruhig.css`).
- Kein Grün, auch nicht angehaucht: grünstichige Grautöne sind auf Marine-Grau umgerechnet, App-Symbole, Favicons, Mail-Logos und Vorschaubilder sind blau. Neue Farben nie mit Grünstich. iPhone-App seit 26.12. im selben System (`Theme.swift`, `Accent.swift`: Marine, Sandkarten auf Weiß, `Palette.action` Hellblau mit weißer Schrift). App-Symbol überall: sandheller Grund, hellblaues Zeichen (iPhone, Android, Desktop, Web). Android trägt in der Oberfläche noch die alten Farben.

## Schrift in der Web-App: eine Staffel (26.12.2026)

- Stärken: Die leichteren Stufen (`--w-N`, Tailwind-Stufen in `html:has(.sb-page)`, globals.css) gelten auf jeder Breite, am Handy wie am Rechner. Überschriften 660, Betontes 560 bis 620, Text 500. `b`/`strong` ist die oberste Stufe, nie „fetter als die Umgebung".
- Laufweite: `styles/laufweite.css` wird von `scripts/laufweite.py` erzeugt und hängt nur an der Schriftgröße (ab 26 px -.03em, 20 bis 25 px -.025em, 16 bis 19 px -.015em, 13.5 bis 15 px -.01em, darunter 0). Nach Änderungen an Schriftgrößen oder Laufweiten neu laufen lassen. Eine kleinere Zeile in einer großen Überschrift bekommt eine eigene Laufweite, sonst erbt sie die feste Länge der großen.
- Überfällige Aufgaben stehen in einem gekennzeichneten Block (`.tb2-late`, `TasksBoard`, `SiteTaskRows` in `TasksView`): „Überfällig seit …" einmal im Kopf, nie in jeder Zeile. Namen kommen aus dem Team, sonst als Vorname aus der Adresse (`nameFromEmail`), nie als Adress-Stück.
- Prüfung: Abschnitt 75 in `scripts/e2e-core-flow.mjs`. Eine neue Route mit Firmendaten bekommt dort einen Abruf in `fremdGets` (fremde Firma) und, wenn sie der Leitung gehört, in `leadGets`.

## Nichts streichen, Standort im Einsatz (22.12.2026)

- **Nie Inhalt streichen, nur verbessern** (Stefan, ausdrücklich). Was auf einem Bildschirm steht, bleibt erreichbar; ein Bauteil darf nicht in einem Zustand ganz verschwinden. „Woanders starten" steht auf „Heute" immer da, sobald es Objekte gibt. „Zuerst dran" (Räume nach Priorität) kommt auch ohne Einsatz heute: laufende Schicht, gezeigtes Objekt (`/api/rooms?today=1&at=`), sonst der nächste Einsatz. Schnellzugriff steht auf „Heute" und im Mehr-Reiter.
- **Objektbilder:** Büro hat ein eigenes Bild ohne Menschen (`buero-raum-1`). `shownImage(record, hasAddress)`: die Adresse steht oft nur beim Objekt der Firma, nicht im Datensatz.
- **Standort im Einsatz:** `LiveWhere` auf der Team-Seite der Leitung zeigt je laufender Schicht „Am Objekt", „Nicht am Objekt" (10 % Rot) oder warum es keinen Live-Standort gibt, mit „Live-Standort freigeben". `/api/shifts/livepos` rechnet den Abstand zum Objekt aus; nach 5 Minuten durchgehend außerhalb (Radius + 100 m, nicht in der Pause) geht EIN Hinweis „Nicht am Objekt" an die Leitung. Live gibt es weiter nur mit Freigabe der Leitung UND Zustimmung der Person, und nur während der Schicht.

## Beanstandungen (23.12.2026)

- Was: etwas ist an einem Objekt nicht in Ordnung. Die Leitung legt es an und gibt es jemandem zum Nachbessern, oder das Team meldet es der Leitung. Stand: offen → in Arbeit → erledigt, mit Rückmeldung und bis zu 3 Fotos.
- Server: `lib/complaints.ts`, `app/api/complaints` (GET Liste und `?id=` mit Fotos, POST, PATCH). Sehen: Leitung alles, sonst selbst Gemeldetes und Zugeteiltes. Stand setzen: Leitung immer, Zuständige auf „In Arbeit"/„Erledigt"; wieder öffnen und zuteilen nur die Leitung. Auftraggeber nie (`clientStop`). Hinweise laufen über die Art `report`.
- Web: `ComplaintsView.tsx`, Bereich Objekte (`s:complaints`). iPhone: `ComplaintsNative.swift`, im Schnellzugriff und in der Leitungs-Übersicht. Android: Bereich `COMPLAINTS` (eingebettete Web-Ansicht), im Schnellzugriff.
- Eigenes Zeichen `beanstandung` (Sprechblase mit Ausrufezeichen), nie das von „Kontrolle".
- „Standort im Einsatz" gibt es jetzt auch auf dem iPhone (`LiveWhere.swift` in „Team live").
- Demo: `healDemoMember` hängt einen Beispiel-Mitarbeiter ohne Firma beim Abruf von `/api/company` wieder an die Firma seines Raums.

## Neuer heller Look (26.12.2026, 11:15 bis 12:33, Stefan: „Jetzt sieht es krass aus") – geht allen älteren Farbangaben vor

- **Hell, überall gleich (iPhone `Theme.swift`, Android `Theme.kt`, Web-App `scripts/app-farben.py` und `desk-hell.py`):** Grund `#F7F7F7`,
  weiße Karten mit Haarlinie `#EBEBEB`, Fläche in der Karte `#F2F2F2`, Schrift `#141414`, leise `#666666`, blass `#8A8A8A`, Tasten weiter
  Hellblau `#4B9BF0` mit weißer Schrift. In Fenstern umgekehrt: Grund weiß, Karten `#F5F5F5` ohne Linie. Kein Sand, kein Creme, kein Marine als Schrift.
  Dunkel bleibt, wie es war. Die Website behält ihr eigenes Farbsystem.
- **Karte:** immer `.cardGround()` (iPhone) oder `Modifier.cardGround()` (Android), nie Fläche und Linie einzeln.
- **Überschrift über einem Abschnitt:** klein (17), grau, nicht fett: `.sectionHead()` / `SectionTitle`. Titel in Fenstern: `.sheetTitle()`.
- **Eine linke Kante (Stefan, 28.12.2026, 13:33: „beides immer gleiche linke Achse"):** Titel, Unterzeile, Hinweise, Fehler, Reiter, Felder und Karten beginnen auf derselben linken Linie. Freier Text bekommt nie einen eigenen Einzug (`.padding(.leading, 4)` und Ähnliches), auf iPhone, Android und Web. Nur Text IN einer Karte oder Taste hat Innenabstand.
- **Kacheln** (Schnellzugriff, Plus): zwei nebeneinander, oben ein farbiges Strichzeichen (`Spark`), darunter ein Wort. Farbe haben nur diese Zeichen.
- **Plus oben rechts:** ein Feld mit Nello als breiter Taste und Kacheln darunter (`PlusPanel` / `PlusMenu`), nie eine Systemliste. Je Seite nur, was dort hingehört.
  Android öffnet zum Anlegen die Web-Seite mit `?neu=project|task|shift|import` (`AppShell.tsx`).
- **Große blaue Karten** (Team, eigene Karte in „Mehr"): `TileGlow`, Gesichter ohne weißen Rand. Tageskarte: `DoneGlow` mit eingelassenem Haken (`SunkCheck`), keine Münze.
- **Untere Leiste:** eine helle Glas-Kapsel folgt dem Finger, die Seite wechselt erst beim Loslassen.
- **Plan:** ein Kopf, der Monat ist zugleich das Menü für die Ansicht. Keine zweite Reiterzeile.
- **3D-Figuren** ohne Podest, gedeckte Farben. Das Logo beim Laden ist flach und hellgrau in den Grund eingelassen.
- **Sperrbildschirm:** iPhone als Live-Anzeige (`StundelloWidget`, `Core/LockScreen.swift`), Android als Mitteilung mit laufender Uhr (`core/Countdown.kt`, in „Mehr" einzuschalten).
  „Starten" öffnet die App, gestartet wird immer durch einen Menschen.
- Nichts steht auf einer Seite doppelt. Zurück-Pfeil links, Schließen rechts.

## Farbe, Live, Avatar, Symbol (26.12.2026, 13:12 bis 14:00) – geht dem Abschnitt darüber vor

- **Verlaufs-Kopf im Ton des Zeichens:** Seiten mit einem Hauptgegenstand haben oben eine Karte im Verlauf ihrer Farbe (`PageTone`, iPhone
  `GlowHead`, Android `DoneGlow(tone)`), das Zeichen groß darin eingelassen (`SunkIcon`). Karten eines Objekts tragen dessen Farbe.
- **Live ist immer Apple-Grün** (`Palette.on` / `LiveGreen`), der Punkt mit einem zarten Schein (`LiveDot`). Keine Ringe um Gesichter.
- **Anfangsbuchstaben immer auf hellgrauem Kreis** (`#E9EBEE`, dunkel `#2A3650`), Personen zum Antippen überall als `FaceChip`.
- **Fenster von unten:** keine Kante unter dem Griff, der Inhalt läuft weich aus (`schiftaSheet`).
- **Haarlinie um Karten:** hell `#F0F0F0`, im Web `rgb(0 0 0 / .035)`. Fliesenmuster (`TileGlow`) nur ein Hauch.
- **Tarif** steht als Wort in der Zeile („Inhaber, Ultra"), ohne Marke und ohne Funken.
- **Team auf „Heute" ist eine Karte** (`DayWagesCard(home:team:)`): Summe, wer arbeitet oder fertig ist, darunter der Rest.
- **Plan:** Monat und Blättern stehen im Kalender selbst, „Heute" nur, wenn ein anderer Tag gewählt ist.
- **Wunsch-Garantie (26.12.2026, 17:08):** freiwillig, 899 € netto einmalig, 12 Monate, endet von selbst. Einrichtung kostet 0 €. Nie Termine zusagen, nie „sofort umgesetzt“ schreiben. Fertige Wünsche mit Nummer in `src/lib/wuensche-live.ts` eintragen.
- **Ein Blau überall (Stefan, 27.12.2026, 00:12: „Hellblau überall"):** `#4B9BF0` (dunkel `#4B93E2`, als Schrift `#2F83DA`, dunkel `#7DB9F7`) auf Website, Web-App, iPhone, Android und Mac. Stahlblau `#3F6FAE`, Graublau `#5D7A98` und Marine gibt es nicht mehr. Nach jedem Zusammenführen `python3 scripts/web-hellblau.py src` (mehrfach ausführbar, nach den erzeugten CSS-Dateien zuletzt); neue Bilder und Filme mit altem Blau einmal durch `scripts/hellblau-bilder.py`. Avatar-Listen bleiben, gespeicherte Avatare verweisen auf ihre Werte.
- **Flächen und Muster der Website:** nur `src/app/styles/hellblau.css` (letzte Datei). `--voll` (kräftig, weiße Schrift), `--himmel` und `--himmel-tief` (hell, dunkle Schrift), dazu genau fünf Muster aus der Arbeit der Kunden (`scripts/muster.py`): Wischbahn, Fensterlicht, Zeitkranz, Wasser, Fliesen. Nie dasselbe Muster nebeneinander, nie ein Muster hinter kleiner Schrift, kein Punktraster.
- **Umschalter und Auswahl-Kapseln:** Liquid Glass, volle Rundung, gewählt weiß mit Lichtkante (Stefan, 26.12.2026, 23:51: „alle Tab buttons immer Liquid Glass").
- **App-Symbol „Leuchtender Verlauf" (Stefan, 28.12.2026, 13:25: „noch geiler machen und weniger so stark 3d"):** ersetzt „Himmel". Flaches weißes S mit zartem hellblauem Schimmer unten rechts, 70 % der Höhe, **keine Wölbung und nie eine harte Kante im S**. Dahinter leuchtendes Blau: hell oben links, Cyan unten links, Azur rechts. Dunkler Modus: dasselbe S auf Abendblau, nie blau auf Schwarz (12:25 Uhr: „Darkmode Logo find ich scheiße"). Auf hellen Flächen (Website, Browser-Tab, Mails) dasselbe S mit dem Verlauf gefüllt, Logo mit Schriftzug auf dunklem Grund ganz weiß. Für iPhone dazu eine getönte Fassung. Profilbild: `scripts/logo/profilbild-instagram.png`. Lade- und Anmeldezeichen bleiben weiß eingelassen. Nur über `scripts/app-symbol.py` erzeugen, danach `?v=` in layout.tsx und manifest.ts erhöhen. Das Vorschaubild für geteilte Links kommt aus `scripts/logo/vorschaubild.html` (Hellblau, weißes S).
- **Start (Stefan, 27.12.2026, 00:25: „Ladescreen ist zu langsam"):** nie künstlich warten. Der Startbildschirm geht weg, sobald die App da ist.
- **Avatar statt Foto:** Merkmale in `src/lib/avatar/lists.ts` (danach `npx tsx scripts/avatar-listen.ts` für die Apps), gezeichnet mit DiceBear (MIT),
  Stil „Jonna" (CC0), Bild unter `/api/avatar`, gespeichert mit `PATCH /api/profile { avatarMake }`. „Avatar aus dem Foto" liest Farben nur auf dem Gerät.
- **Ansage mit Nello:** ein Satz → `POST /api/ai/announce` (Regeln in `src/lib/ansage-draft.ts`, Prüfung `scripts/ansage-check.ts`). Krankheit und Unfall gehen nie
  an das Sprachmodell. Nello und verbundene KIs schicken Ansagen über `schifta_announcement_create`, immer mit Bestätigung.

## Farben hell und dunkel (26.12.2026, von Stefan freigegeben: „passen, so umsetzen")

- **Tasten unten angeheftet (26.12.2026, 17:12):** In Fenstern stehen die Haupttasten immer fest unten, egal wie kurz oder lang der Inhalt ist. iPhone: `FootScroll { Inhalt } foot: { Tasten }`, Web: klebende Leiste auf Fenstergrund (`.rn-foot`).
- **Schichtkarte (26.12.2026, 17:10):** Zeiten und Zähler in einer Zeile („19:00 – 22:30 … in 1:28:27"), kein Balken, kein eigener Kasten. Räume nur als Marken, ohne „Zuerst dran" und ohne „Alle 5 Räume".
- **Nachrichten (26.12.2026, 17:13):** „Alle gelesen" fragt immer nativ nach. `lib/notify-level.ts` bestimmt „Dringend" und „Wichtig"; von Hand geht „Als wichtig markieren".
- **Kein „Alle … ansehen" (26.12.2026, 20:16):** Statt einer Taste unter einer Liste trägt die Überschrift Zahl und Pfeil und öffnet alles. Bei Neuigkeiten auf „Heute" liegt der Rest als Stapel hinter der letzten Karte („+4").
- **Schichtkarte (26.12.2026, 20:16):** Name 25, darunter in einer Zeile links Zeit und Dauer oder Zähler (20/17), nichts allein am rechten Rand; ist die Zeit um, steht „vorbei". Räume als eine Zeile in Tastenbreite: erster Raum mit Namen, die anderen als kleine Marken.
- **Kacheln (26.12.2026, 20:17):** alle gleich breit; Zeichen dezent geprägt (`SunkIcon` `.soft`), ganz in der Karte, nie angeschnitten.
- **Ziffern (26.12.2026, 20:18):** nie `monospacedDigit()` bei stehenden Zahlen, das wirkt gesperrt. Nur laufende Timer. Vor € ein schmales Leerzeichen (`Fmt.euro`).
- **Rechner (26.12.2026, 20:08):** Kopf der Leiste nur Name und zwei leise Zeichen, Suche 30 hoch, Tarif unten neben „Wunsch einreichen". Schnellzugriff als kleine Kästen in einer Reihe, Aufgaben in einem Kasten.
- **Erster Bildschirm (26.12.2026, 20:08):** ganz klein das S über „Anmelden", unten „Fortfahren".
- **Problem-Pop-up (26.12.2026, 18:56):** Startet, pausiert oder endet eine Schicht nicht, geht es von selbst auf: rote Meldung mit „Nochmal", Textfeld, „Nello fragen" und „An uns senden". Schütteln öffnet es überall in den Apps (nicht beim Tippen). `POST /api/problems` legt es als `art: "problem"` in die Wunschliste (ganz vorn) und schickt eine Mail; ohne Netz wartet die Nachricht auf dem Gerät. Der Text geht nie von selbst an ein Sprachmodell. Dateien: `ProblemSheet.swift`, `ProblemSheet.kt`, `ProblemHost.tsx`.
- **Räume mit Nello (26.12.2026, 17:14):** Ein Satz ordnet, ergänzt, benennt um, entfernt und setzt Hinweise (`lib/rooms-draft.ts`, `api/rooms` Aktion `tell`). Gespeichert wird erst nach „Übernehmen". Regeln prüfen: `scripts/rooms-check.ts`.
- **Objektnamen (26.12.2026, 08:02):** Der Name eines Objekts steht in Karten und Zeilen immer in einer Zeile, nie umgebrochen. Wird es eng, weichen Abstände und Bildgröße. Die Schrift schrumpft nie einzeln (kein `minimumScaleFactor` in Listen und Kacheln): Einträge in Karten haben überall 15 pt semibold.
- **Aufgaben (26.12.2026, 08:05):** Aufgabentitel auf „Heute" immer einzeilig in 15 pt; auf der Aufgaben-Seite groß in 17 pt, bis zu zwei Zeilen, Bereiche direkt abhakbar (08:33). Auf „Heute" so groß wie der Schnellzugriff. Aufgaben am selben Objekt liegen in einem Kasten, Bild und Name des Objekts stehen nur einmal oben.
- **Kopf-Tasten (26.12.2026, 08:04):** ganz oben ohne Kreis, der Grund blendet erst beim Scrollen weich ein (`HeadIcon`, `HeadItem`).
- **Schriftskala iPhone (26.12.2026, 08:09):** nur diese Stufen: 14 Nebenzeile, 15 Eintrag, 17 Text und Taste, 20 Abschnitt, 22 Kartentitel, 28 Seitentitel, 34 Begrüßung, ab 37 große Zahlen. Drei Stärken: Fließtext medium, Einträge und Tasten semibold, Überschriften ab 20 heavy. `.pt()` rundet jede Angabe darauf; nie `.system(size:)` für Text.
- **Haupttaste (26.12.2026, 08:41):** überall dieselbe: gefüllt im Hellblau `#4B9BF0` (`Palette.key` = `Palette.action`), weiße Schrift, 48 hoch. Keine schwarze und keine weiße Taste, Auswahl-Kapseln ebenfalls im Hellblau. Der Zurück-Pfeil ist der eigene (`pageTitle`, `headBack`), nie der weiße Systemkreis.
- **Aufgaben: Abgabe und Abnahme (26.12.2026, 08:56):** Stände `offen`, `bereit`, `wartet`, `abgenommen`, `zurueck` (`taskStage` in `lib/types.ts`, `SchiftaTask.stage` auf dem iPhone). Abhaken fragt immer nativ nach. Die Leitung nimmt mit 1 bis 5 Sternen ab (Punkte nach `STAR_SHARE` in `lib/game.ts`, nie Abzug) oder gibt mit Grund zurück. Nichts wird durchgestrichen, der Stand steht als Zeile darunter.
- **Neues auf „Heute" (26.12.2026, 08:57):** Termine als Karte mit Tag im Verlauf (`PlanNews`), Chat mit Gesicht und Anhang-Vorschau (`ChatNews`). Hinweise tragen dafür `plan` und `files`.
- **3D-Figuren (26.12.2026, 09:57):** Haus, Schlüssel, Chat, Kalender und Aufgaben stehen als 3D-Figur (ohne Podest), hell und dunkel, überall gleich (`figur-*`, Quelle `scripts/figuren`, bauen mit `bauen.mjs`). Keine Punkte-Grafiken mehr, Punkte nur bei Nello. Das drehbare Haus beim Rundgang hat dieselben Maße (`HouseScene`).
- **Wandernder Titel (26.12.2026, 09:58):** In Blättern und auf der Objektseite geht der große Titel beim Scrollen klein nach oben links in den Kopf, mit Zeit oder Adresse darunter (`foldingHead`).
- **Nello füllt jede Eingabe (26.12.2026, 10:13):** Wo man etwas einträgt (Unfall, Nachtrag, Abwesenheit, Beanstandung, Material, Formular), kann man es Nello erzählen. Er liest die Felder heraus und fragt nur, was fehlt (`lib/nello-form.ts`, `api/ai/fill`, iPhone `NelloFill.swift`, Web `NelloFill.tsx`). Gelesen wird mit Regeln auf dem Server, nicht mit einem Sprachmodell; abgeschickt wird immer von einem Menschen.
- **Eigene KI, sofort oder mit Freigabe (26.12.2026, 10:13):** Dieselben Wege gehen über den Konnektor (`lib/mcp/tools.ts`, gemeinsame Prüfung in `lib/submit/*`). Einstellung je Person oder für die ganze Firma (`lib/ki-freigabe.ts`); mit Freigabe wartet der Eintrag auf „Heute" (`KiWishes`). Krankmeldung und Unfall gehen nie über den Konnektor.
- **Heute-Karte (26.12.2026, 10:14):** Eine angetippte Schicht rückt nach oben in die große Karte und lässt sich wieder einklappen, der Rest steht darunter. Eine Haupttaste je Karte. „Jetzt" steht nur an der Schicht, die gerade dran ist; was die Taste schon sagt („Geplant", „Als Nächstes"), steht nicht noch einmal da. Solange der Plan lädt, wird nichts behauptet.
- **Prioritäten (26.12.2026, 23:23):** eine Farbe, abgestuft: A volles Hellblau `#4B9BF0` mit weißem Buchstaben, danach `#A9D0F9`, `#CBE2FB`, `#E0EDFC`, `#EAF1F9`, `#EFF1F4` mit Tinte. Kein Rot, kein Orange. Gleich in Web (`rooms-data.ts`), iPhone (`RoomPriority`) und Android (`PRIO`).
- **Überschriften leichter (26.12.2026, 10:23):** Titel wie „Inbox" in Stefans Vorbild, nicht fett. Die Werte stehen in `Theme.swift` und `Theme.kt`, nie einzeln setzen.
- **Erster Bildschirm (26.12.2026, 10:23):** klein das S, zwei Zeilen, unten „Weiter", darunter leise „Demo ansehen" und die Rechtstexte. iPhone `WelcomeView`, Android `WelcomeScreen`.
- **Fenster am Rechner (26.12.2026, 10:36):** alle gleich und schlank: höchstens 460 breit (groß 600), Ecken 20 außen und 12 innen, Titel 19, Text 14,5, Felder und Tasten 42 hoch, Schließen 32. Plus-Menü 300 breit. Maße stehen gesammelt in `desk-kompakt.css`, nicht einzeln setzen.
- **Schrift Web-App (26.12.2026, 10:26):** Laufweite eng (Staffel in `scripts/laufweite.py`), Begrüßung 32 px, Texte kräftiger. Kein Braun oder Steingrau mehr, dafür Graublau.
- **Zustände ansehen (26.12.2026, 10:17):** `Szenen.swift` (nur Entwicklungs-Fassung) zeigt jeden Zustand der Heute-Karte mit Beispieldaten, in der App unter Mehr → „Zustände von Heute", im Prüfstand als Bilder auf dem Zweig `pruefstand-iphone`. Neue Zustände dort ergänzen.
- **Kleine Tasten in Karten (26.12.2026, 08:45):** neben Text in weißen Karten immer leise grau (`Palette.smallKey`, Schrift in Tinte), nie weiß und nie gefüllt.
- **Ecken iPhone (26.12.2026, 08:41):** 14 klein, 16 Kachel, 22 Karte in Listen, 26 Karte, 30 großes Blatt. Keine Zwischenwerte.
- **Schatten (26.12.2026, 08:01):** Tasten und Kapseln haben nie einen weichen, sichtbaren Schatten. Höchstens eine hauchfeine Kante; schwebende Flächen höchstens 6 % Schwarz, Radius 5.

- Hell (überholt, siehe „Neuer heller Look"): Grund `#F7F4EE` (sandhell, nie reines Weiß), Karten `#FFFFFF`, Fläche und Feld `#F1EEE8`, Schrift `#0A132A`, leise `#56607D`, Akzent Hellblau `#4B9BF0`, Tönung `#E4ECF5`. Auf Blättern (Sheets) umgekehrt: Grund weiß, Karten `#F7F4EE`.
- Dunkel: immer Blau-Schwarz, nie neutrales Grau oder Schwarz. Grund `#03060E`, Karten `#121B2E`, angehoben `#1C2742`, Fläche `#18223A`, Blätter eine Stufe heller (`#101828`, Karten darin `#1E2940`), Schrift `#F1F3F8`, leise `#B3BACC`, Akzent hell `#9DB4CC`. Keine System-Materialien (`.regularMaterial`) für Fenster, Suchfeld oder Blätter: die werden im Dunkeln grau.
- Logo bleibt im Markenblau `#7AC3FF`; das App-Symbol siehe oben. Gefüllte Karten: Verlauf `#74B7FA` → `#4B9BF0` → `#3585DE`.
- Keine schwarzen Tasten, nirgends. In gefüllten blauen Flächen immer weiße Schrift. Rot nur für Löschen und Abmelden.

## Weiß, ohne Farbe (Stefan, 26.12.2026, 22:12 bis 22:30; gilt vor allem Älteren darüber)
- **Kopfkarten schlicht weiß** mit der feinen Kante aller Karten: kein Schatten, nicht eingelassen, kein Verlauf, kein Ton (iOS/Android `SunkGround`, Web `.phero`).
- **Zeichen nie farbig und nie auf farbiger Kachel.** Große Zeichen weiß geprägt wie das Logo beim Laden (iOS `SunkIcon`/`Pressed`, Android `SunkIcon`),
  oben rechts größer und zu 20 % über den Rand hinaus abgeschnitten (iOS `cutMark`, Android `SunkMark`). Kleine Zeichen in Listen: Tinte auf Grau (`GlowIcon`).
- **Leere Seiten:** Zeichen groß und weiß geprägt in der Mitte (`EmptyHead`), die Taste unten angeheftet.
- **Plus oben rechts** ist das Menü des Systems (`Menu`, `DropdownMenu`), nie ein eigenes Feld mit Kacheln.
- **Schichtkarte:** Bild, Name, Tag; darunter die Uhrzeit groß in einer eigenen Zeile. Ort, Kalender, Schließen im Menü.
- **Objekte** zeigen in Liste und Seite direkt, wer gerade vor Ort ist (`HereNow`).
- **Räume und Aufgaben gehören zusammen** (`lib/task-rooms`): der Server erkennt den Raum in Aufgabe und Bereich, sortiert danach und hakt den Raum mit ab.
  Räume stehen immer in der Karte ihres Objekts, klein, mit `PrioTag`, ohne Verlauf.
- **Stunden im Monat** als Punkte-Diagramm (`DotDays`): antippen ein Tag, ziehen ein Zeitraum.
- Meldungskarten haben alle denselben Bau: Zeichen 44, Titel und Text je 15, das X immer oben rechts an derselben Stelle.
- Jeder Zugriff nach außen (Speicher, Mail, Stimme, Zahlung) hat ein Zeitlimit. Beim Blob-Speicher mit eigenem `AbortController`, weil der
  Baustein `AbortSignal.timeout()` nicht als Abbruch erkennt.

## Weiß, Hellblau, ein Hauch Sand (Stefan, 26.12.2026, 22:36 bis 23:38; gilt in den Apps und in der Web-App vor allem Älteren; seit 27.12.2026 auch auf der Website)
- **Leitsatz (23:26):** so clean, einfach und übersichtlich wie möglich, obwohl viel dahintersteckt. Nichts streichen, sondern eine Ebene tiefer legen: zu sieht man nur
  das Nötigste, ein Tipp zeigt den Rest. In einer Spalte steht immer dieselbe Art Wert (nie mal Euro, mal Minuten), jede Zahl hat eine Beschriftung, jeder Mensch und jedes
  Objekt steht nur einmal.
- **Farbe:** Haupttasten, Auswahl, Zähler und Haken `#4B9BF0` (dunkel `#4B93E2`), in der Web-App `var(--haupt)`. Das alte Stahlblau `#3F6FAE` und Graphit `#5B6068` kommen in der App nicht mehr vor.
- **Dunkel:** neutral und sehr dunkel (`#050607`, Karten `#131518`, angehoben `#1C1F23`), kein Marine. Ersetzt die alte Regel „immer Blau-Schwarz".
- **Nello-Kugel (Stefan, 27.12.2026, 00:02: „komplett Liquid Glass"):** durchsichtiges Glas, der Grund scheint durch. Innen hellblaue Schleier und ein Hauch Sand, zum Rand hin gebrochen; blauer Saum unten, Lichtkante oben links und unten rechts, weiche Sichel statt hartem Glanzfleck. Steht immer frei, nie in einem Kreis oder Kasten. Vorlage ist `src/lib/orb.ts`; `NelloOrb.swift` und `NelloOrb.kt` müssen dieselbe Rechnung noch übernehmen. Erfolg: die Kugel fließt in einen hellblauen Haken (`morph`), senkrecht mittig.
- **Nello als Figur (Stefan, 31.12.2026, 02:09):** das weiche S aus Stoff mit zwei Augen, Bilder `nello-*` (deckungsgleich, darum übereinanderlegbar), Baustein `NelloFigure` (`Design/NelloFigure.swift`): atmet, blinzelt, winkt, zeigt den Daumen (`cheer` hochzählen). Sie steht nur dort, wo sonst viel Erklärtext stünde (zuerst „Nello und Sprachmodell"), immer frei, nie in Kreis oder Kasten. Im Gespräch und überall sonst bleibt die Kugel Nellos Zeichen. Neue Haltungen: Quelle freistellen, mit demselben Ausschnitt zuschneiden, sonst springt die Figur beim Wechsel.
- **Figuren als Profilbild (Stefan, 31.12.2026, 02:39):** `Design/Figures.swift`, Bilder `fig-*` in `Assets.xcassets/Figuren`. Ohne eigenes Bild zeigt `Avatar` die Figur zur Rolle (Mitarbeit: Reinigung, Leitung: Büro; die Adresse entscheidet, welche), frei ohne Kreis. Wählt jemand eine Figur, geht sie als normales Profilbild auf den Server. Der eine echte Nello ist der weiße. Eigene Karte: `FigureGround` (weißes Liquid, Figur weiß eingelassen).
- **Schichtprotokoll mit Zertifikat (31.12.2026, 02:39):** `lib/shift-protocol.ts`, `GET api/shifts/protocol`, Test `scripts/protokoll-check.ts`; iPhone `ShiftProtocols` im Stundenzettel unter „Protokolle". Feste Regeln, kein Sprachmodell, keine Koordinaten. Nie „beglaubigt" schreiben, nie das Wort mit „St…pel": es heißt Prüfzeichen.
- **Marktplatz ist aus den Apps heraus (Stefan, 31.12.2026, 03:33: „gehört raus, aber speichern"):** kein Einstieg mehr auf iPhone und Android. Der Code bleibt vollständig. Wieder an: `AppConfig.marketInApp` (iPhone) und `Area.MARKET_IN_APP` (Android) auf true. Nichts davon löschen.
- **Ein Umschalter, nie zwei (Stefan, 31.12.2026, 03:50):** `SegmentBar` (iPhone, `AdminHubView.swift`): niedrig, Liquid Glass, gleich breite Teile. Braucht eine Seite unter einem Umschalter noch eine Wahl, kommt sie als weiterer Teil in dieselbe Reihe (Beispiel „Zeiten": Freigeben, Team, Meine, Protokolle).
- **Titel auf Unterseiten immer gleich groß (Stefan, 31.12.2026, 03:51):** neben dem Zurück-Pfeil steht jeder Titel mit 22, egal wie lang (`PageTitleText`). Nie wieder nach Länge staffeln.
- **Leere Seiten ohne blaue Taste (31.12.2026, 03:49):** wo Nello mithilft, steht `NelloKey` (Kugel, ein Wort, Zeichen rechts), sonst eine ruhige graue Taste. Das Plus oben bleibt.
- **Vorschläge von Nello** liegen in weißen Karten, ohne Farbton.
- **Nello-Ansicht (Stefan, 28.12.2026, 13:21):** Die Kugel wirft ihr Licht auf die Seite (`.nl-licht`, `NelloGlow`), es wandert nur, solange er denkt. Sonst ruhig: weiße Kacheln mit Haarlinie, Blau nur für die eigene Frage und die eine Haupttaste. Antworten stehen frei auf der Seite. Web in `styles/nello.css`, Klassen `nl-*`. Was er liest, läuft ohne Rückfrage; neue Lese-Werkzeuge in `READ_ONLY_TOOLS` eintragen. Krankheit geht nie an ein Sprachmodell (`withoutHealth`).
- **Zeichen:** in Listen und Benachrichtigungen frei, ohne Kachel dahinter, feine Linie. In Kacheln groß, weiß geprägt, zu einem Viertel über den Rand hinaus; Kacheln einer Reihe gleich hoch.
- **Schichtkarte:** Bild, Objekt, darunter Uhrzeit und Dauer. Die Taste trägt links die Tageskachel, rechts das freie Zeichen; Uhrzeit steht nicht noch einmal darin.
  Darunter der erste Raum und leise „und 4 weitere", kein Pfeil. Unter der Karte die Adresse und die Entfernung, auf der Karte liegt nichts.
- **Kartennadel:** immer `GlassPin` (Web `pinIcon`), klarer Glastropfen mit hellblauer Perle, nie die Nadel des Systems. Das Objekt sitzt in der Mitte der kleinen Karte.
- **Aufgaben:** der Kreis zum Abhaken ist zugleich die Fortschrittsanzeige (Ring). Keine Balken, kein „0/2".
- **Team heute:** eine Zeile je Person (alle Schichten zusammen), rechts immer die Arbeitszeit, am Schluss „Lohnkosten heute". Kosten je Schicht nach dem Antippen. Die Überschrift führt ins Team.
- **Tageskarten auf „Heute" (27.12.2026, 12:09):** alle im selben Bau wie „5:28 Std. gearbeitet": leise Zeile, große Zahl mit Wort, oben rechts das geprägte Zeichen,
  darunter graue Flächen mit gleichen Zeilen (Bild 40, Name 15, Nebenzeile 14, rechts der Wert). iPhone und Android `DayCard`. „Heute geplant" zeigt den Tag vom ganzen Team (`PlannedDayCard`).
- **Marktplatz ist Beta (27.12.2026, 12:09):** `BetaTag` auf der Karte in „Mehr" und oben auf der Seite, auch im Web (`.mk-beta`). Der Marktstand ist fast weiß mit feinen Teilen (`fein.html`, `markt()`).
- **Grafiken im Dunkeln sind dunkel (27.12.2026, 14:27: „eingebettet und dunkel"):** Gebäude und Marktstand haben eine eigene Nachtfassung aus Graphit mit klarem Blau,
  nur Fenster und Lichterkette leuchten warm (`fein.html`, `C` und `m2`). Nie eine helle Figur auf dunkler Karte. Angeschnittene Figuren laufen im Dunkeln weich in die Karte aus.
- **Versicherung und Lohndaten (27.12.2026, 15:20):** `lib/staff.ts`, `lib/staff-data.ts`, `/api/staff`, `StaffView.tsx`, `StaffNative.swift`, Android über `section=staff`.
  Jede Person füllt einmal selbst aus (Anschrift, Krankenkasse, Versicherungsnummer, Steuer-ID, IBAN …), die Leitung sieht nur, was fehlt, erinnert, vermerkt die Sofortmeldung und lädt
  die Tabelle fürs Lohnbüro. Dazu die Versicherungen der Firma mit Erinnerung 30 Tage vor dem Ende (`policyDue` in jobs.ts). Verschlüsselt (secretbox „personal"), nur Person und Leitung,
  jedes Öffnen und jede Ausgabe im Protokoll ohne Werte, nie an ein Sprachmodell oder über den Konnektor, am iPhone nie zwischengespeichert. Die App meldet selbst nichts an Behörden.
  Konfession, Steuerklasse und Kinder werden bewusst nicht gefragt (kommt über ELStAM). Land der Firma bestimmt die Felder (DE, AT, CH).
- **Maßstab für die Schrift (28.12.2026, 10:09: „perfekte Schrift weight"):** die Anmeldung am iPhone, „Willkommen bei Stundello" mit grauer Zeile darunter. Diese leichten Stärken (`Font.pt`, `tone` in
  Theme.swift) gelten überall und werden nicht mehr kräftiger gemacht.
- **Kartennadel klein (28.12.2026, 10:01: „Pin zu groß"):** `GlassPin` 30 pt, mit Gesicht 46 pt. Schwarze Logos (ChatGPT, Cursor) nehmen überall die Schriftfarbe an, im Dunkeln also hell.
  Adressen enden nie mit „…": passt sie nicht in eine Zeile, stehen Straße und Ort untereinander.
- **Foto-Pflicht:** `needsPhoto` an der Aufgabe, geprüft in `lib/task-photo.ts` und in den Apps (`photoMissing`). Ohne Foto nimmt der Server die Abgabe nicht an (409).
- **Antworten:** jede Benachrichtigung mit `replyTo` lässt sich beantworten (iPhone `NoteReplySheet`, Web `NoteReply`, Android `NoteReply`), auf Wunsch mit Wirkung (`wumms`, `laut`, `sanft`, `konfetti`).
- **3D-Figuren:** Gebäude und Marktstand ausführlich (`scripts/figuren/fein.html`), Schlüssel, Chat, Kalender und Aufgaben schlicht (`szene.html`). Weiß, Hellblau, Sand, kein Podest, kein Dunkelblau.
- **Pfeile:** keine Pfeile am Ende von Zeilen und Karten (`RowArrow` ist leer). Nur Vor und Zurück bei Monaten und Wochen sowie Auf- und Zuklappen behalten ihre Spitze.
- **Live-Standort:** bei jedem Schichtstart gefragt (`LiveShare`), nie von selbst an, nur während der Schicht, bei offener App, nicht in der Pause und erst nach Freigabe der Leitung.
- **Schichtende:** steht der Stundenlohn fest, zählt der Bruttoverdienst hoch. Der Haken wird weiß geprägt (`SealMark`).
- **Team-Seite:** jeder Mensch einmal, erst wer arbeitet. Gruppen stehen nur im Chat.
- **Neues Objekt:** `BuildHouse` setzt das passende Gebäude aus Teilen zusammen, sobald die Art erkannt ist.
- **Objektkarten:** alle gleich hoch (156), Straße und Ort untereinander, darunter mit Luft wer da ist und was offen ist.
- **Ultra ist himmelblau:** `TarifTag` und `SkyLight`, im Web `.is-ultra`. Kein Dunkelblau mehr.
- **Profilkarte (`IdentityCard`) und Archiv:** Kontonummer je Konto, Abrufcode nur nach Einschalten, nie gespeichert, sondern gerechnet (`lib/archiv.ts`). `/archiv` öffnet nur das eigene
  Konto, nie Daten des Teams. PDFs werden beim Abruf frisch gebaut. Mit dem Konto verschwindet auch der Zugang.
- **Kopfzeile:** Bild und Plus werden über `HeadPin` an fester Stelle gehalten, damit sie beim Wechseln nicht springen.
- **Kein Text abgeschnitten:** Titel in Listen höchstens zwei Zeilen; Objektnamen bleiben einzeilig.

## Start nur am Objekt (Stefan, 28. und 29.12.2026)
- Regel und Rechnung: `src/lib/startgate.ts`. Die Firma wählt „Am Objekt" (Radius des Objekts), „Bis 1 km" (Standard) oder „Überall" (nur markieren). Der **Server** lehnt den Start ab (409 mit `reason`: `too-far`, `need-location`, `not-today`), die Apps zeigen dann das Blatt „Nicht am Objekt" (Web `FarStart.tsx`, iPhone `FarStartSheet.swift`, Android `FarStart.kt`).
- Gesperrt wird nur gegen einen **genauen Punkt** (`sitePrecise`: Straße, Hausnummer im Adresstext oder `pinned`). Ein Objekt, das nur den Ort kennt, sperrt niemanden aus und gibt keine Koordinaten heraus (`needsPin`). Die Ortsmitte ist nie ein Punkt: daher kam „am Parkplatz und 2,3 km entfernt".
- Zu weit weg: nichts startet. Fertige Antworten, je Antwort ein Weg. Angestellte bitten die Leitung um eine **einmalige** Freigabe (`/api/shifts/release`, gilt 12 Stunden, nur für dieses Objekt). Wer die Firma führt, gibt sich mit Grund selbst frei. Beides steht an der Schicht (`farStart`) und im Verlauf.
- „Der Punkt stimmt nicht": die Leitung setzt ihn auf ihren Standort oder übernimmt den der Person. Nur bei höchstens 150 m Messfehler.
- Der Messfehler des Handys zählt zugunsten der Person, höchstens 250 m. Vor dem Blatt misst die App einmal frisch und fragt noch einmal.
- Beispiel-Firmen bleiben frei. Offline Erfasstes geht nie verloren und wird nur markiert.
- **Der Start bleibt ein Tipp eines Menschen.** Auch bei der Ankunft startet nichts von selbst: die App meldet sich, die Person tippt.
- Ein geplanter Einsatz startet an seinem Tag. Wer das Objekt selbst wählt, arbeitet heute außer Plan dort.
- Prüfung: `node scripts/startgate-check.mjs` gegen einen Server mit frischem Datenordner (45 Schritte).

## Anfragen an den Server sparen (Stefan, 30.12.2026: 13 Millionen Anfragen, 85 € Nachzahlung)
- Jede Anfrage an Vercel zählt, auch Bilder, Programmteile und vorab geladene Seiten. Ziel: höchstens 20 $ im Monat.
- **Wiederkehrende Abrufe nur über `everyActive` (`src/lib/active.ts`)**, nie `setInterval` mit `fetch`. Normale Abrufe laufen höchstens alle 90 Sekunden und ruhen nach 60 Sekunden ohne Berührung. `live` (dritter Wert `true`) nur, wo das Zusehen der Zweck ist: Team live, offener Chat, wartende Freigabe.
- Gemessen am 30.12. (lokal, Leitung): vorher 28 Anfragen je Minute im unbenutzten Fenster, jetzt 0. Bei Benutzung 13 je Minute. Nachmessen: `node scripts/anfragen-messen.mjs`.
- **Links laden nichts vorab: jedes `<Link>` trägt `prefetch={false}`.** Die Startseite lud pro Besuch 27 Seiten vorab.
- iPhone und Android: „Heute" fragt einmal je Minute, nie schneller. Keine Schleife unter 30 Sekunden außer im offenen Chat und bei einer wartenden Freigabe.
- Die App wird nie in die Website eingebettet (kein iframe mit `/demo-start`): jedes eingebettete Fenster fragt wie eine offene App.
- **Getestet wird lokal** (`/tmp/prod.sh`, Port 3415). Die Live-Seite nur ansehen, wenn Stefan es verlangt, und dann einzelne Seiten, keine Durchgänge.

## Vercel: nichts geht automatisch live (Stefan, 27.12.2026, Kosten)

- Ein Push löst **keinen** Build aus (`git.deploymentEnabled: false` in `vercel.json`). Diese Zeile nie ändern und nichts anderes einbauen, das Builds startet.
- Weiter normal committen und auf `main` pushen, App und Web. Web-Änderungen sammeln sich dort.
- Live nur, wenn Stefan ausdrücklich „live“ sagt: einmal `bash scripts/live.sh`. Das macht genau einen Build. Reine App-Änderungen (iOS, Android, Desktop) brauchen das nie.
- Ältere Sätze wie „Push auf main geht live“ gelten nicht mehr.
- **Kein Sekunden-Puls** (Stefan, 27.12.2026: „stell das unbedingt aus“): Der Puls (`/api/live` ohne `who`) ist in Web und iPhone weg und kommt nicht wieder. Aktuell wird beim Öffnen, beim Zurückkehren, nach eigenen Aktionen und in den langsameren Takten einzelner Ansichten. Keine neuen Abfragen im Sekundentakt bauen.

## Laden, Desktop-Bilder, gebaute Szenen (Stefan, 27.12.2026, 15:08 bis 15:34, gilt vor Älterem)
- **Laden im Web:** durch das S läuft das flüssige Licht (`ShaderLogo.tsx`, Shader von Paper). Nicht wieder ruhigstellen.
- **Rechner-Ansicht am Handy:** das Fenster beginnt links ganz (mit Rand) und darf nur nach rechts hinauslaufen. Nie links anschneiden.
- **App-Bilder auf der Website** zeigen immer den aktuellen Stand der App. Ändert sich die App sichtbar, Bilder und Filme neu aufnehmen und `?v=` erhöhen.
- **Gebaute Szenen** (Marktplatz, Wunsch-Garantie): eine Familie, Weiß, Hellblau, ein Hauch Sand, Licht von links oben. Werkzeug in `scripts/viertel.py`, neue Szenen holen es sich dort.
- **Abstände am Handy:** zwischen zwei Abschnitten höchstens 72 px, keine leere Farbfläche am Ende eines Kastens.

## Gemalte Hintergründe statt Muster (Stefan, 28.12.2026, 10:51 und 11:08, gilt vor allem Älteren zu Mustern und Linien)
- **Keine Linienmuster mehr auf der Website:** keine Bögen, Wellen, Streifen, Ringe, Raster, auch nicht im Fuß. Stattdessen gemalte Seidenschwünge in unseren Farben, nach dem Vorbild großer Produktseiten.
- Bilder in `public/media/gemalt`, gerechnet mit `scripts/malen.c` und `scripts/malen.py`. Vier Reihen: kräftig (hinter App-Fenstern), hell (dunkle Schrift), tief (durchgehend blau, für weiße Schrift), rose (nur die eine Kachel „Wechsel ohne Neuanfang").
- Zuweisung über `--bild` je Kasten in `reise.css`, Schalter am Ende der Datei. Nie zweimal dasselbe Bild nebeneinander. Weiße Schrift nur auf `meer`, `strom`, `tinte` oder mit blauem Verlauf darunter.
- **App am Rechner immer im Fenster mit Tab-Leiste** (`FensterLeiste.tsx`), drei neutrale Punkte, links so breit wie die Seitenleiste der App.
- **Gebaute Szenen sind gemalt** (12:17: „den ruhigen Notion-Stil in die Grafiken einbauen"): dieselben Pinselstriche wie in den Hintergründen liegen auf Dächern und Boden, wenig Kleinkram, keine Ballon-Bäume, keine Mittelstreifen. Werkzeug und Farben in `scripts/viertel.py`, auch für `scripts/wunsch.py`. Nach neuem Rechnen `?v=` erhöhen.
- **Umschalter auf der Website** (14:01: „noch cleaner"): zartgraue Bahn, darauf gleitet eine flache weiße Fläche (`Gleiter.tsx`, Regeln in `hellblau.css`). 34 px hoch, 12 außen, 9 innen. Kein Glanz, kein 3D, kein Balken. Löst Liquid Glass auf der Website ab.
- **Menü im Kopf:** alle Wörter 13 px und auf einer Linie (`.nav-haupt` in `reise.css`), auch neben „Beta".
- **Überschriften:** Gewicht 512 (h1, h2) und 572 (kleine h3), Regel in `reise.css`. Nicht einzeln anders setzen.
- **Wunsch-Garantie** liegt auf gemaltem Sand (14:33: „kannst hier auch mal anders als blau nehmen"), dunkle Schrift, weiße Kacheln. Nur dieser Bereich ist sandfarben. Am Rechner lädt der Kran aus `media/wunsch/gross` (1200 px).
- **Startseite:** zehn Abschnitte sind das Höchste, zwei sind am 28.12. raus (`SiteNutzen`, `TeamBand`). Neues ersetzt etwas, es kommt nicht dazu.
- **App und Website teilen sich nie eine CSS-Klasse.** Nellos `.nz` und `.nl` haben am 28.12. einen Abschnitt und den Fuß zerlegt, live. Vor jedem Push mit neuem CSS: `python3 scripts/css-doppelt.py` (leer heißt gut).
- **Auf der Website nie:** Text am Kastenrand, Fragen als Linienliste (immer Karten), schwarze Balken, Punkte oder Schatten, Pfeile als Zeichen (immer `Spitze`), schwarze Verläufe über Fotos (immer unser Blau). Der Abstand vor dem Fuß ist überall gleich.
- **Beta** auf dem Marktplatz steht als kleines weißes Schild über der Überschrift. Kein Siegel, kein Glas-Schild.
- **Marktplatz-Bühne:** ein Programmfenster, die Reiter in der Leiste sind die zwei Ansichten (`MarktBuehne.tsx`), rechts die gemalte Karte (`viertel.py k0`).
- **Nello zum Anhören:** kein mitlaufender Text, nirgends. Auf der Startseite steckt die Kugel zu einem Viertel hinter dem Kasten darunter.

## Desktop und Prüfliste (Stefan, 28.12.2026, 10:58 und 11:10)
- **Rechner-Ansicht:** Regeln in `styles/desk-neu.css` (steht als letzte in `globals.css`). „Heute" steht in `styles/desk-tag.css`, siehe nächster Punkt.
- **„Heute" am breiten Rechner (28.12.2026, 11:32: „wie würde es Notion machen", 11:38: „Container cleaner"), ab 1260 px (`useWide`, `.heute-w`):** Schnellzugriff als eine Zeile, der Rest unter „Alle anzeigen". Eigene Schicht als EINE Fläche mit dem Foto des Objekts oben, nie Kasten im Kasten; Landkarte erst nach „Karte zeigen". Daneben der Tag des Teams als Zeitleiste (`TeamDay.tsx`), jeder Mensch einmal, mit Jetzt-Linie. Aufgaben mit Ansichten Liste, Nach Objekt, Nach Person (`TasksBoard wide`), die Wahl bleibt gemerkt. Darunter und am Handy gilt die alte Reihenfolge.
- **Reiter** sind ruhig (helle Fläche auf Grau), nie eine blaue Pille. Karten außen 16 px Radius, innen 12.
- **KI verbinden:** `ConnectorWelcomeSheet` kommt einmal nach der Einführung und jederzeit über „KI verbinden" unten in der Leiste. Kein Takt im Hintergrund, geprüft wird beim Zurückkehren.
- **Vor jeder Oberfläche fragen:** Was sieht man zuerst (genau eine blaue Haupttaste)? Gibt es das Teil schon, und sieht Gleiches gleich aus? Kommt der Daumen hin, ist es in der Sonne lesbar? Ist das Wahrscheinliche schon gewählt? Was passiert nach dem Tippen?

## Raum-Schild (Stefan, 28.12.2026, 11:30: „QR-Code … die App muss Probleme lösen und vereinfachen")
- **Was:** ein QR-Code je Tür. Kunden sehen ohne Anmeldung den Tag der letzten Reinigung und melden mit Foto, das Team sieht Priorität und Aufgaben genau dieses Raums, die Leitung druckt, tauscht und sperrt. Ab Plus, wie die Räume.
- **Wo:** `lib/signs.ts` (Regeln und Codes), `signs-team.ts`, `signs-pdf.ts` (A6 oder Aufkleber 105 × 74 mm), `api/signs` (Leitung), `api/signs/[code]` (offen), Seite `app/r/[code]`, `RoomSigns.tsx`, iPhone `RoomSigns.swift` („Raum scannen" im Schnellzugriff), Android öffnet die Seite in der App (`stundello://raum/CODE`).
- **Nie:** Namen, Uhrzeiten, Fotos oder Adressen auf der offenen Seite. Kein Schichtstart durch den Scan, kein Nachweis (ein Code lässt sich abfotografieren). Neues Schild oder Abschalten macht alte Codes sofort ungültig.
- **Meldung:** wird eine Beanstandung (`source: "schild"`, ohne Absender). Arbeitet gerade genau eine Person am Objekt, ist sie zuständig, die Leitung kann es ändern. Dieselbe Meldung am selben Tag zählt nur hoch (`again`). Fotos werden neu gespeichert, Ort und Gerät fallen weg. Bremsen je Anschluss, Raum und Firma.
- **Aussehen (28.12.2026, 12:26: „viel moderner"):** Schild himmelblau mit „Alles sauber?" und dem Code auf weißer Karte, Aufkleber weiß. Code nur aus `lib/signs-qr.ts`: weiche Punkte, S in der Mitte, Korrektur H, die Augen außen **nie runder als 0,85** (sonst lesen ältere Geräte ihn nicht). Änderungen daran immer mit zwei Lesern prüfen. Seite nach dem Scan: blauer Kopf, weißes Blatt, eine Frage nach der anderen, Haupttaste fest unten. iPhone: `SignSky`, `SignQR`, `SignPreview`.
- Den Stand sieht, wer gemeldet hat, beim nächsten Scan (Zettel im Browser, kein Name, keine Adresse).

## Anfragen und Support (Stefan, 28.12.2026, 14:25: „kunden nachrichten automatisieren, Push aufs Handy, total easy")
- **Ein Weg für alles:** Website (`Anfrage.tsx`, Chat, Buchung → `api/leads`) und App (`ProblemHost`, „Hilfe holen" in den Einstellungen → `api/problems`). Danach in `lib/anfragen.ts`: Push ans Team, Bestätigung an die Person, Kopie an `KONTAKT_MAIL`.
- **Drei Schritte, nicht mehr:** Thema, Nachricht, Name und Kontakt. Keine weiteren Pflichtfelder.
- **Antworten gehen nie von selbst raus.** `/anfragen` legt einen fertigen Text vor, abgeschickt wird mit einem Tipp, Absender info@stundello.com.
- **„Stefan von Stundello schreibt mit dir"** (Stefan, 28.12.2026, 15:23): Foto mit kleinem S (`public/brand/mail-stefan.png`), Absendername und dieser Satz stehen nur über Antworten, die er selbst abschickt (`mailLayout({ foto })`, Hinweis `team.reply` in der App). Automatische Mails kommen immer von „Stundello", ohne Gesicht.
- **Im Push nie Name, Kontakt oder Wortlaut.** In der Bestätigung nie eingetippter Text (die Adresse kann jemand anderem gehören).
- **Bremsen:** 40 automatische Mails am Tag, zwei Bestätigungen je Adresse am Tag, 30 Push je Stunde. Resend ist gratis (100 am Tag) und muss für Anmelde-Codes reichen. Gespeichert wird immer.
- **Team** (`lib/team.ts`): `KONTAKT_MAIL` immer, weitere über `SCHIFTA_LEADS_TO`. Mails ans Team immer an `KONTAKT_MAIL`.
- Prüfung: `scripts/anfragen-check.mjs`.

## Plus und Ultra bucht nur die Firma (28.12.2026)

- Die Inhaberin bucht im Web, das ganze Team ist automatisch dabei. Niemand bucht für sich allein, ein eigenes Plus gibt es nicht mehr. Es gilt überall `tarifIdOf(company)`. Grund ist auch Apples Regel 3.1.3(c): Die iPhone-App darf einen im Web gekauften Tarif nur freischalten, wenn er an Firmen für ihre Beschäftigten verkauft wird.
- Freigeschaltet wird nur nach einer Zahlung (`applySubscription` in `lib/billing.ts`). Ohne `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` und eine Steuer-Angabe (`docs/stripe.md`) lässt sich nichts buchen, und es gibt dann auch keine Buchen-Taste. Ausnahmen: Beispiel-Firma und Inhaber aus `SCHIFTA_TARIF_FREI`.
- Prüfung: `npx tsx scripts/abrechnung-check.ts` (Attrappe, kein Netz).

## Betreiber-Bereich (Stefan, 28.12.2026, 14:26: „alle Neuanmeldungen … ultra ultra sicher")
- **Wo:** `/betreiber`, `lib/betreiber.ts` (Zugang, Regeln), `lib/betreiber-daten.ts` (was gezeigt wird), `lib/totp.ts`, `api/betreiber`, `components/betreiber/*`. Prüfung: `npx tsx scripts/betreiber-check.ts http://localhost:3415` (36 Angriffe und Wege, muss vor jeder Änderung hier grün sein).
- **Wer:** nur `info@stundello.com` und `BETREIBER_EMAILS`. Das übrige Team (`SCHIFTA_LEADS_TO`) kommt nur nach `/anfragen`. Alle anderen bekommen 404 oder die normale Anmeldung, nie einen Grund.
- **Wie:** Anmeldung per Mail-Code UND Code aus der Authenticator-App. Eigene Sitzung, 30 Minuten ohne Tun, höchstens 4 Stunden, an genau dieses Gerät gebunden, immer nur eine. Export, Sperren und Abmelden anderer verlangen einen frischen Code. Fünf falsche Codes: 15 Minuten zu, Mail an den Betreiber.
- **Nie zeigen:** Passwörter (gibt es nicht im Klartext), Codes, Schlüssel, IBAN, Lohn, Krankheit, Standort, Chats, Mail-Inhalte. Neue Felder nur einzeln in `kontoZeile`, nie ein ganzer Datensatz.
- **Alles steht im Protokoll**, auch der Blick in ein Konto. Gesperrte Konten (`StoredUser.blockedAt`) kommen nirgends hinein: Sitzung, Code, KI-Verbindung.

## Bewertungen (Stefan, 28.12.2026, 14:26)
- **Regeln in `lib/ratings.ts`:** bewertet wird ein Raum oder Objekt, nie eine Person. Keine Rangliste, kein öffentlicher Schnitt. Lob und Punkte gibt nur die Leitung weiter, von selbst passiert nichts (sonst bewertet sich jemand am eigenen Schild selbst). Nach 13 Monaten weg.
- **Quellen:** Sterne nach dem Scannen (`app/r/[code]/Sterne.tsx`, ein Tipp ist schon gespeichert) und Auftraggeber in ihrer Ansicht. **Leitung:** `RatingsView.tsx`, iPhone `RatingsNative.swift`, Android `Area.RATINGS`. Gerechnet wird nur am Server (`ratingSummary`), damit alle dasselbe zeigen.
- **Nach dem Scannen fürs Team:** offene Meldungen mit „Behoben", Zettel für die Nächsten, der nächste offene Raum. Kunden sehen davon nichts.
- **Muster für die Website:** `/r/muster` (`probe`) speichert nichts. Abschnitt `components/site/SiteSchild.tsx`, Startseite und Gebäudereinigung, mit echtem Code.

## Nie zwei blaue Tasten (Stefan, 30.12.2026, 03:04)
„Niemals zwei blaue Buttons auf einer Unterseite in der App verwenden, immer nur den Main-Button." Gilt für jede Seite und jedes Blatt auf iPhone, Android und Web, auch in Listen: stehen mehrere gleiche Zeilen untereinander (z. B. mehrere Anträge mit „Zustimmen"), ist nur die Taste der ersten Zeile blau, alle anderen grau. Hat eine Seite mehrere mögliche Haupthandlungen, ist die blau, die gerade am meisten zählt (Vorbild `mainAct` in `DevicesNative.swift`). Vor jeder Abgabe die Seite darauf ansehen.

## Wenig Text (Stefan, 30.12.2026, 03:36)
„Ab und zu zu viel Text, unübersichtlich." Auf jedem Bildschirm und Blatt gilt: ein Titel, höchstens ein kurzer Satz darunter, sonst Zeilen aus zwei bis fünf Wörtern. Keine Absätze, keine Erklärung, die das Bild schon gibt. In Listen „Das passiert danach" höchstens drei Zeilen. Wer mehr sagen will, legt es hinter ein „Mehr" oder lässt es weg. Vor jeder Abgabe jeden neuen Text einmal halbieren.

## Schreibfelder wachsen mit (Stefan, 30.12.2026, 03:37)
Jedes Feld, in das man frei schreibt (Notiz, Meldung, „was fehlt", Nachricht, Grund), ist von Anfang an zwei Zeilen hoch und wächst beim Schreiben mit, bis etwa acht Zeilen, dann scrollt es. iPhone: `TextField(…, axis: .vertical).lineLimit(2...8)`. Web: Textfeld mit automatischer Höhe. Android: `minLines = 2, maxLines = 8`. Einzeilig bleiben nur Name, E-Mail, Zahl, Suche.

## Aus jedem Fenster zurück (Stefan, 30.12.2026, 03:58)
Öffnet ein Fenster ein zweites (Tag → Einsatz, Liste → Eintrag), hat das zweite oben links den runden Pfeil zurück (`Sheet onBack`, am iPhone der Zurück-Pfeil). Das X schließt alles, der Pfeil nur eine Ebene. Fenster am Rechner sind breit: 520 px, groß 680 px (`Sheet size="lg"`).
- **Profilbilder nie mit weißem Rand** (Stefan, 30.12.2026, 14:24: „in gesamter app profilbilder nie mit weisen Rand machen immer ohne Rand"). Kein Ring, kein heller Kreis dahinter, auch nicht bei gestapelten Gesichtern. Tiefe nur über Schatten.
- **Live-Standort** (Stefan, 30.12.2026, 14:21): Niemand schaltet ihn für andere an, auch die Leitung nicht. Die Kraft bittet in ihrer App als Ausnahme darum, die Leitung bekommt eine Push-Nachricht und bestätigt (`api/location-consent`: `request` nur für sich selbst, `decide approve` nur auf eine offene Bitte).
- **Marktplatz** (Stefan, 30.12.2026, 14:12): in der App erst einmal draußen. In „Mehr" eine Zeile „Marktplatz ansehen" ohne Zeichen, dahinter die Einführung; einschalten nur mit bezahltem Tarif (`AppState.marketOn`, `marketChosen`).
- **Sprachen der iPhone-App:** de, en, pl, ru, ar, sq (seit 30.12.2026). Neue Texte mit `scripts/ios_l10n.py` in allen sechs eintragen (Tupel: en, pl, ru, ar, sq); fehlen ar/sq, steht dort vorerst Englisch. Arabisch läuft von rechts nach links (`L10n.rightToLeft`, gesetzt in `RootView`).
- **Blatt-Höhe immer nach Inhalt** (Stefan, 30.12.2026, 20:04, mehrfach): kein kurzes Blatt in voller Höhe. `presentationDetents` passend zum Inhalt setzen, Griff sichtbar.
- **Gewählter Zustand:** Kapseln und Gesichter leise getönt (`Palette.picked`, dunkle Schrift). Volle blaue Fläche (`Palette.calm`) nur mit weißer Schrift und weißer Marke. Nie dunkle Schrift oder schwarze Marke auf Blau (Fehler vom 30.12.2026, 20:27).

- Leere Zustände (ein Zeichen, ein Satz) stehen immer senkrecht mittig im sichtbaren Bereich, wenn sonst nichts dort steht; überall gleich (iPhone: `.midScreen()`, steckt in `EmptyState` und `EmptyHead`). Nie oben kleben lassen.

## Regeln vom 31.12.2026, früh
- **Blau der Marke:** #1F7AF0 (im Dunkeln #3D8BF2), wie auf stundello.com. Das alte Hellblau #4B9BF0 kommt nicht mehr vor.
- **Figuren stehen frei:** Eine Figur als Profilbild steht nie in einem Kreis und nie auf einer Scheibe. Keine große Figur als Grund einer Karte.
- **Kamera fragt vorher:** Jede Kamera öffnet sich erst nach der eigenen Seite „Kamera öffnen?" (`CameraGate`), die sagt, was mit dem Bild geschieht. Neue Kamera-Wege gehen immer durch `CameraView`, `LiveScanView`, `DocumentScanner`, `SignScanner` oder `RoomScanFlow`.
- **Umschalter:** immer `SegmentBar` (Liquid Glass, schiebbar), nie ein eigener.
- **Gleiches zusammenfassen:** Gleiches Objekt zur gleichen Zeit ist eine Zeile mit mehreren Gesichtern, nie zwei Zeilen.
- **Leere Angaben:** kein „Noch nichts eingetragen"; ein kleiner Kreis zeigt den Füllstand.
- **Minimal:** weniger Inhalt ist meist besser, aber sauber verpackt.
- **Prüfstand:** Neue oder geänderte Seiten bekommen eine Nummer in `Views/SzenenSeiten.swift` und stehen in `ios/pruefstand.txt`; die Bilder liegen danach im Zweig `pruefstand-iphone`. Erst ansehen, dann als fertig melden.
