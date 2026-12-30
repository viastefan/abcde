/**
 * Wissen (Stefan, 15.12.2026): Regeln je Land, Kurse für die Reinigung und
 * Beiträge. EINE Quelle für App (/api/wissen), iPhone und Website (/blog).
 * Zahlen tragen ihren Stand und einen Link zur amtlichen Stelle; es ist eine
 * Orientierung, keine Rechtsberatung. Bei neuen Löhnen: RULE_CARDS anpassen.
 */
import { holidaysOf } from "./holidays";
import { stateName, STATES, type Country, type Region } from "./region";

export const WISSEN_STAND = "15. Dezember 2026";

export type RuleCard = { id: string; icon: string; title: string; value: string; text: string; source: string; url: string };

export const RULE_CARDS: Record<Country, RuleCard[]> = {
  DE: [
    { id: "lohn", icon: "geld", title: "Mindestlohn in der Reinigung", value: "15,00 € bis Jahresende", text: "Lohngruppe 1 mindestens 15,00 €, Glas und Fassade 18,40 €. Beides läuft am 31. Dezember 2026 aus. Einen neuen Tarifvertrag gibt es noch nicht. Ab Januar gilt ohne eigenen Tarifanspruch der gesetzliche Mindestlohn von 14,60 €.", source: "IG BAU", url: "https://igbau.de/Gebaeudereiniger-Handwerk-Dann-muss-die-Arbeit-eben-stillstehen..html" },
    { id: "pause", icon: "sanduhr", title: "Pause", value: "30 Minuten ab 6 Stunden", text: "Wer mehr als 6 Stunden arbeitet, macht 30 Minuten Pause, bei mehr als 9 Stunden 45 Minuten. Teilen geht, jeder Teil dauert mindestens 15 Minuten.", source: "§ 4 ArbZG", url: "https://www.gesetze-im-internet.de/arbzg/__4.html" },
    { id: "ruhe", icon: "uhr", title: "Ruhe zwischen zwei Schichten", value: "11 Stunden", text: "Nach Feierabend liegen 11 Stunden bis zum nächsten Beginn. Stundello warnt, wenn der Plan das verletzt.", source: "§ 5 ArbZG", url: "https://www.gesetze-im-internet.de/arbzg/__5.html" },
    { id: "max", icon: "kalender", title: "Längster Arbeitstag", value: "8, höchstens 10 Stunden", text: "Bis zu 10 Stunden sind erlaubt, wenn der Schnitt über sechs Monate bei 8 Stunden am Werktag bleibt.", source: "§ 3 ArbZG", url: "https://www.gesetze-im-internet.de/arbzg/__3.html" },
    { id: "urlaub", icon: "home", title: "Urlaub", value: "mindestens 4 Wochen", text: "Bei fünf Arbeitstagen sind das 20 Tage. Der Rahmentarif der Gebäudereinigung gibt mehr. Feiertage zählen nie als Urlaubstag, Stundello zieht sie ab.", source: "§ 3 BUrlG", url: "https://www.gesetze-im-internet.de/burlg/__3.html" },
    { id: "zeit", icon: "aufgaben", title: "Zeiten aufschreiben", value: "spätestens nach 7 Tagen", text: "Beginn, Ende und Dauer müssen festgehalten und zwei Jahre aufbewahrt werden. Das macht Stundello bei jedem Start und Ende.", source: "§ 17 MiLoG", url: "https://www.gesetze-im-internet.de/milog/__17.html" },
    { id: "ausweis", icon: "vertrag", title: "Ausweis dabeihaben", value: "bei jedem Einsatz", text: "In der Gebäudereinigung muss jede Person Ausweis oder Pass mitführen und dem Zoll zeigen können.", source: "§ 2a SchwarzArbG", url: "https://www.gesetze-im-internet.de/schwarzarbg_2004/__2a.html" },
  ],
  AT: [
    { id: "lohn", icon: "geld", title: "Lohn laut Kollektivvertrag", value: "ab 12,37 € im Jahr 2026", text: "Der Kollektivvertrag gilt für alle Betriebe der Denkmal-, Fassaden- und Gebäudereinigung. Ab 1. Jänner 2027 steigen die Löhne im Schnitt um 3,6 Prozent. Die genaue Lohngruppe steht in der Lohnordnung.", source: "WKO", url: "https://www.wko.at/gewerbe-handwerk/chemische-gewerbe/denkmal-fassade-gebaeude/kollektivvertrag" },
    { id: "pause", icon: "sanduhr", title: "Pause", value: "30 Minuten ab 6 Stunden", text: "Wer mehr als 6 Stunden arbeitet, macht mindestens eine halbe Stunde Pause.", source: "USP, § 11 AZG", url: "https://www.usp.gv.at/mitarbeiter-und-gesundheit/urlaub-und-arbeitszeit/ruhezeiten.html" },
    { id: "ruhe", icon: "uhr", title: "Ruhe zwischen zwei Schichten", value: "11 Stunden", text: "Die tägliche Ruhezeit beträgt mindestens 11 Stunden. Stundello warnt, wenn der Plan das verletzt.", source: "WKO, § 12 AZG", url: "https://www.wko.at/arbeitszeit/uebersicht" },
    { id: "max", icon: "kalender", title: "Längster Arbeitstag", value: "höchstens 12 Stunden", text: "Üblich sind 8 Stunden am Tag und 40 in der Woche. Mit Überstunden sind 12 und 60 die Grenze, im Schnitt nicht mehr als 48 Stunden in der Woche.", source: "WKO, § 9 AZG", url: "https://www.wko.at/oe/arbeitszeit/uebersicht" },
    { id: "urlaub", icon: "home", title: "Urlaub", value: "5 Wochen", text: "Das sind 25 Arbeitstage bei einer Fünf-Tage-Woche. Feiertage zählen nicht als Urlaubstag, Stundello zieht sie ab.", source: "§ 2 UrlG", url: "https://www.ris.bka.gv.at/GeltendeFassung.wxe?Abfrage=Bundesnormen&Gesetzesnummer=10008376" },
    { id: "zeit", icon: "aufgaben", title: "Zeiten aufschreiben", value: "Beginn, Ende, Pausen", text: "Der Betrieb führt Aufzeichnungen über die geleisteten Stunden und zeigt sie dem Arbeitsinspektorat auf Verlangen.", source: "§ 26 AZG", url: "https://www.ris.bka.gv.at/GeltendeFassung.wxe?Abfrage=Bundesnormen&Gesetzesnummer=10008238" },
    { id: "ausweis", icon: "vertrag", title: "Anmelden vor dem ersten Einsatz", value: "bei der ÖGK", text: "Neue Mitarbeiter müssen vor Arbeitsbeginn bei der Österreichischen Gesundheitskasse angemeldet sein.", source: "ÖGK", url: "https://www.gesundheitskasse.at" },
  ],
  CH: [
    { id: "lohn", icon: "geld", title: "Mindestlohn laut GAV", value: "21.40 CHF", text: "So viel gibt es ab 2026 pro Stunde in der Unterhaltsreinigung der Deutschschweiz, ab 2028 sind es 21.95 CHF. Einzelne Kantone haben eigene Mindestlöhne, dann gilt der höhere.", source: "Unia, GAV Reinigung 2026 bis 2029", url: "https://unia.ch/fileadmin/user_upload/Beruf-Branchen/Reinigung/PB32813_Falzflyer_DE_GAV_Reinigung_def.pdf" },
    { id: "pause", icon: "sanduhr", title: "Pause", value: "15, 30 oder 60 Minuten", text: "Über 5½ Stunden Arbeit 15 Minuten, über 7 Stunden 30 Minuten, über 9 Stunden eine Stunde.", source: "SECO, Art. 15 ArG", url: "https://www.seco.admin.ch/arbeits-ruhezeiten" },
    { id: "ruhe", icon: "uhr", title: "Ruhe zwischen zwei Schichten", value: "11 Stunden", text: "Einmal in der Woche dürfen es 8 Stunden sein, wenn der Schnitt über zwei Wochen stimmt.", source: "Kanton Zürich, Art. 15a ArG", url: "https://www.zh.ch/de/wirtschaft-arbeit/arbeitsbedingungen/arbeitsssicherheit-gesundheitsschutz/arbeits-ruhezeiten.html" },
    { id: "max", icon: "kalender", title: "Höchstarbeitszeit", value: "50 Stunden pro Woche", text: "Für Büros und Industrie sind es 45 Stunden, für die Reinigung in der Regel 50. Der GAV setzt die normale Woche tiefer an.", source: "SECO, Art. 9 ArG", url: "https://www.seco.admin.ch/de/entsendung-arbeitszeitregelung" },
    { id: "urlaub", icon: "home", title: "Ferien", value: "mindestens 4 Wochen", text: "Bis zum 20. Geburtstag sind es 5 Wochen. Feiertage zählen nicht als Ferientag, Stundello zieht sie ab.", source: "Art. 329a OR", url: "https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de#art_329_a" },
    { id: "nacht", icon: "glocke", title: "Nacht und Sonntag", value: "nur mit Bewilligung", text: "Nachtarbeit braucht eine Bewilligung. Für die Arbeit an Sonntagen und gleichgestellten Feiertagen gilt das ebenso.", source: "SECO", url: "https://www.seco.admin.ch/arbeits-ruhezeiten" },
  ],
};

/** Gesetze zum Nachlesen, immer bei der amtlichen Stelle. */
export const LAWS: Record<Country, { title: string; text: string; url: string }[]> = {
  DE: [
    { title: "Arbeitszeitgesetz", text: "Arbeitszeit, Pausen, Ruhe, Sonn- und Feiertage", url: "https://www.gesetze-im-internet.de/arbzg/" },
    { title: "Mindestlohngesetz", text: "Lohnuntergrenze und Aufzeichnung", url: "https://www.gesetze-im-internet.de/milog/" },
    { title: "Bundesurlaubsgesetz", text: "Anspruch, Krankheit im Urlaub", url: "https://www.gesetze-im-internet.de/burlg/" },
    { title: "Entgeltfortzahlungsgesetz", text: "Lohn bei Krankheit und an Feiertagen", url: "https://www.gesetze-im-internet.de/entgfg/" },
    { title: "Gefahrstoffverordnung", text: "Umgang mit Reinigungsmitteln", url: "https://www.gesetze-im-internet.de/gefstoffv_2010/" },
  ],
  AT: [
    { title: "Arbeitszeitgesetz", text: "Arbeitszeit, Pausen, Ruhe", url: "https://www.ris.bka.gv.at/GeltendeFassung.wxe?Abfrage=Bundesnormen&Gesetzesnummer=10008238" },
    { title: "Arbeitsruhegesetz", text: "Wochenende und Feiertage", url: "https://www.ris.bka.gv.at/GeltendeFassung.wxe?Abfrage=Bundesnormen&Gesetzesnummer=10008541" },
    { title: "Kollektivvertrag Reinigung", text: "Löhne, Zuschläge, Kündigung", url: "https://www.wko.at/gewerbe-handwerk/chemische-gewerbe/denkmal-fassade-gebaeude/kollektivvertrag" },
  ],
  CH: [
    { title: "Arbeitsgesetz", text: "Arbeits- und Ruhezeiten, Pausen", url: "https://www.seco.admin.ch/arbeits-ruhezeiten" },
    { title: "GAV Reinigung Deutschschweiz", text: "Löhne, 13. Monatslohn, Ferien", url: "https://unia.ch/fileadmin/user_upload/Beruf-Branchen/Reinigung/gav_broschure_de_web-1763457929.pdf" },
    { title: "Obligationenrecht", text: "Arbeitsvertrag ab Art. 319", url: "https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de" },
  ],
};

/* ── Kurse ─────────────────────────────────────────────────────────── */

export type Lesson = { title: string; points: string[]; tip?: string };
export type Question = { q: string; options: string[]; right: number; why: string };
export type Course = { id: string; title: string; text: string; icon: string; tone: string; lessons: Lesson[]; quiz: Question[] };

export const COURSES: Course[] = [
  {
    id: "grundlagen", title: "Sauber von Anfang an", text: "Die Reihenfolge, die jede Reinigung leichter macht.", icon: "aufgaben", tone: "#3a91ee",
    lessons: [
      { title: "Erst schauen, dann putzen", points: ["Geh einmal durch den Raum, bevor du anfängst.", "Lüften, Licht an, Schäden merken und in Stundello melden.", "Persönliche Dinge auf Schreibtischen bleiben liegen, wo sie sind."], tip: "Ein Foto vorher erspart dir später Diskussionen." },
      { title: "Die drei Richtungen", points: ["Von oben nach unten, damit Staub nicht auf Sauberes fällt.", "Von sauber nach schmutzig, damit du nichts verteilst.", "Von hinten zur Tür, damit du nicht über den nassen Boden gehst."] },
      { title: "Vier Farben, vier Bereiche", points: ["Rot: Toilette und Urinal.", "Gelb: Waschbecken, Fliesen und Armaturen.", "Blau: Tische, Türen und andere Oberflächen.", "Grün: Küche, in Praxen oft auch der Patientenbereich."], tip: "Manche Häuser haben eigene Farben. Dann gilt der Plan vor Ort." },
      { title: "Das Tuch richtig falten", points: ["Zweimal falten ergibt acht saubere Flächen.", "Für jede neue Stelle eine frische Seite nehmen.", "Ein benutztes Tuch kommt nie zurück in den sauberen Eimer."] },
    ],
    quiz: [
      { q: "Womit fängst du im Büro an?", options: ["Mit dem Boden", "Mit den Flächen oben", "Mit dem Papierkorb am Ausgang"], right: 1, why: "Staub fällt nach unten. Der Boden kommt zum Schluss." },
      { q: "Wofür steht das rote Tuch?", options: ["Küche", "Schreibtisch", "Toilette und Urinal"], right: 2, why: "Rot bleibt in der Toilette und kommt nirgendwo anders hin." },
      { q: "Wie oft lässt sich ein zweimal gefaltetes Tuch nutzen?", options: ["Zweimal", "Achtmal", "So oft man will"], right: 1, why: "Gefaltet hat es acht Flächen. Danach ist ein frisches dran." },
    ],
  },
  {
    id: "sanitaer", title: "Bad und WC", text: "Hygienisch sauber, ohne Keime zu verteilen.", icon: "freigabe", tone: "#2887ed",
    lessons: [
      { title: "Einwirken lassen", points: ["WC-Reiniger zuerst unter den Rand geben.", "Während er wirkt, kümmerst du dich um Spiegel und Becken.", "Die Zeit auf der Flasche ist kein Vorschlag: vorher löst sich der Kalk nicht."] },
      { title: "Die richtige Reihenfolge", points: ["Spiegel und Ablagen, dann Waschbecken und Armaturen.", "Danach Spender auffüllen und Griffe abwischen.", "Das WC kommt zuletzt, der Boden ganz am Ende."] },
      { title: "Was oft vergessen wird", points: ["Türklinke, Lichtschalter und Spültaste fasst jeder an.", "Die Unterseite der Brille und die Scharniere.", "Der Sockel hinter der Toilette."], tip: "Riecht es trotz sauberem Becken, liegt es meist am Bodenablauf. Etwas Wasser hineingeben." },
      { title: "Schutz für dich", points: ["Handschuhe tragen und nach dem WC wechseln.", "Hände waschen, auch wenn du Handschuhe anhattest.", "Saure und chlorhaltige Reiniger nie zusammen verwenden."] },
    ],
    quiz: [
      { q: "Was kommt zuletzt?", options: ["Waschbecken", "Spiegel", "Boden"], right: 2, why: "Erst alles oben, dann das WC, der Boden zum Schluss." },
      { q: "Warum wirkt der WC-Reiniger erst ein?", options: ["Damit es gut riecht", "Damit sich Kalk und Urinstein lösen", "Damit er trocknet"], right: 1, why: "Die Säure braucht Zeit. Danach reicht wenig Kraft." },
      { q: "Du trägst Handschuhe. Musst du dir danach die Hände waschen?", options: ["Ja", "Nein"], right: 0, why: "Beim Ausziehen berührst du fast immer die Außenseite." },
    ],
  },
  {
    id: "chemie", title: "Mittel sicher einsetzen", text: "Was sauer, neutral und alkalisch heißt und was nie zusammenkommt.", icon: "preise", tone: "#3790ee",
    lessons: [
      { title: "Sauer, neutral, alkalisch", points: ["Sauer (pH unter 7) löst Kalk, Rost und Urinstein.", "Neutral (um 7) ist richtig für fast jede tägliche Fläche.", "Alkalisch (über 7) löst Fett und alten Schmutz."], tip: "Marmor und andere Kalksteine vertragen keine Säure, auch keinen Essig." },
      { title: "Niemals mischen", points: ["Chlorreiniger und Säure ergeben giftiges Chlorgas.", "Auch im Eimer gilt: erst ausspülen, dann das nächste Mittel.", "Ist es doch passiert: raus, lüften, Notruf 112, in der Schweiz 144."] },
      { title: "Richtig dosieren", points: ["Erst das kalte Wasser, dann das Mittel.", "Dosierhilfe benutzen, nicht nach Gefühl schütten.", "Mehr Mittel macht nicht sauberer, es hinterlässt Streifen und Kleber für neuen Schmutz."] },
      { title: "Was auf der Flasche steht", points: ["Das rote Viereck mit Zeichen warnt vor der Gefahr.", "Zu jedem Gefahrstoff gibt es eine Betriebsanweisung vom Betrieb.", "Nie in Trinkflaschen umfüllen und jede Sprühflasche beschriften."] },
    ],
    quiz: [
      { q: "Womit löst du Kalk am Wasserhahn?", options: ["Saurer Reiniger", "Fettlöser", "Glasreiniger"], right: 0, why: "Kalk löst sich in Säure. Danach gut mit Wasser nachwischen." },
      { q: "Was entsteht aus Chlorreiniger und WC-Säure?", options: ["Ein besserer Reiniger", "Giftiges Gas", "Nichts"], right: 1, why: "Chlorgas greift die Lunge an. Nie mischen, auch nicht nacheinander ohne Spülen." },
      { q: "Welcher Reiniger darf auf Marmor?", options: ["Essigreiniger", "Neutralreiniger", "Entkalker"], right: 1, why: "Säure frisst sich in Kalkstein und macht ihn stumpf." },
    ],
  },
  {
    id: "glas", title: "Fenster ohne Streifen", text: "Einwaschen, abziehen, fertig.", icon: "objekte", tone: "#3690ee",
    lessons: [
      { title: "Das Werkzeug", points: ["Einwascher, Abzieher mit frischem Gummi, zwei Tücher.", "Lauwarmes Wasser mit wenigen Tropfen Glasreiniger.", "Ein kleiner Riss im Gummi zieht bei jedem Zug einen Streifen."] },
      { title: "Einwaschen und abziehen", points: ["Rahmen zuerst, sonst läuft später Schmutz aufs Glas.", "Glas gleichmäßig einwaschen, bis in die Ecken.", "Oben waagerecht ansetzen, Bahn für Bahn, jede überlappt die vorige ein Stück.", "Nach jedem Zug das Gummi am Tuch abwischen."], tip: "Nicht in praller Sonne: das Wasser trocknet schneller, als du ziehst." },
      { title: "Aufkleber und Farbe", points: ["Der Glashobel gleitet nur auf nassem Glas und nur in eine Richtung.", "Auf Einscheiben-Sicherheitsglas kann er Kratzer ziehen: vorher den Stempel in der Ecke suchen und nachfragen."] },
      { title: "Hoch oben", points: ["Eine Leiter ist für kurze Arbeiten da, mit zwei Händen frei arbeitest du nicht.", "Nicht auf die obersten Sprossen steigen.", "Ist es dir zu hoch, sag es. Das ist richtig und kein Problem."] },
    ],
    quiz: [
      { q: "Es bleiben immer Streifen an derselben Stelle. Woran liegt das?", options: ["Zu viel Wasser", "Das Gummi hat einen Riss", "Falsches Fenster"], right: 1, why: "Gummi umdrehen oder wechseln, dann ist der Streifen weg." },
      { q: "Was putzt du zuerst?", options: ["Das Glas", "Den Rahmen", "Die Fensterbank"], right: 1, why: "Sonst läuft Schmutzwasser vom Rahmen über das fertige Glas." },
    ],
  },
  {
    id: "maschinen", title: "Böden und Maschinen", text: "Sauger, Einscheibe und Scheuersaugmaschine sicher bedienen.", icon: "geraet", tone: "#3e94ef",
    lessons: [
      { title: "Vor dem Start", points: ["Kabel und Stecker ansehen: was beschädigt ist, bleibt aus.", "Warnschild aufstellen, bevor der Boden nass wird.", "Kleine Dinge vom Boden nehmen, große umfahren."], tip: "Ist etwas kaputt, melde es in Stundello unter Geräte. Mit Foto geht die Reparatur schneller." },
      { title: "Feucht wischen", points: ["In Achten rückwärts zur Tür arbeiten.", "Bezug wechseln, sobald er Schmutz verteilt.", "Holz und Laminat nur nebelfeucht."] },
      { title: "Scheuersaugmaschine", points: ["Frischwasser füllen, Mittel mit wenig Schaum dosieren.", "Bürste und Saugfuß absenken, dann langsam geradeaus.", "Bahnen eine Handbreit überlappen, in Kurven auf Wasserreste achten.", "Nach der Arbeit Schmutzwasser leeren, Tank offen trocknen lassen, Akku laden."] },
      { title: "Der richtige Boden", points: ["PVC und Linoleum: neutral, Linoleum nie stark alkalisch.", "Feinsteinzeug: viel Wasser, gut absaugen.", "Teppich: bürstsaugen, Flecken tupfen, nicht reiben."] },
    ],
    quiz: [
      { q: "Das Kabel vom Sauger ist eingerissen. Was tust du?", options: ["Abkleben und weitermachen", "Nicht benutzen und melden", "Vorsichtig benutzen"], right: 1, why: "Ein beschädigtes Kabel kann einen Stromschlag geben." },
      { q: "Wie bewegst du dich beim Wischen?", options: ["Rückwärts zur Tür", "Vorwärts von der Tür weg", "Im Kreis"], right: 0, why: "So läufst du nicht über die nasse Fläche." },
    ],
  },
  {
    id: "firma", title: "Dein eigener Betrieb", text: "Vom ersten Auftrag bis zum Team.", icon: "vertrag", tone: "#3a91ee",
    lessons: [
      { title: "Anmelden", points: ["Deutschland: Gewerbe anmelden und in das Verzeichnis der Handwerkskammer eintragen. Ein Meisterbrief ist nicht nötig. Dazu die Berufsgenossenschaft BG BAU.", "Österreich: Denkmal-, Fassaden- und Gebäudereinigung ist ein reglementiertes Gewerbe mit Befähigungsnachweis. Was ohne geht, sagt dir die Wirtschaftskammer.", "Schweiz: als selbstständig bei der Ausgleichskasse anmelden, ab 100 000 CHF Umsatz ins Handelsregister."] },
      { title: "Deinen Stundensatz finden", points: ["Lohn plus Nebenkosten plus Urlaub, Krankheit und Feiertage ergibt die echten Kosten pro Stunde.", "Dazu Material, Fahrt, Versicherung und Verwaltung.", "Erst dann kommt der Gewinn. Wer ihn vergisst, arbeitet umsonst."], tip: "Zähl nach: von 260 Arbeitstagen bleiben nach Urlaub, Feiertagen und Krankheit oft rund 210." },
      { title: "Das erste Angebot", points: ["Immer vor Ort ansehen, Räume messen, Fotos machen.", "Schreib auf, was drin ist und was nicht.", "Turnus, Uhrzeit, Schlüssel und Ansprechpartner gehören in den Vertrag."] },
      { title: "Der erste Mitarbeiter", points: ["Vor dem ersten Tag anmelden und den Vertrag unterschreiben.", "Einweisen: Räume, Mittel, Geräte, Alarmanlage.", "Zeiten von Anfang an sauber erfassen."] },
    ],
    quiz: [
      { q: "Was gehört in den Stundensatz?", options: ["Nur der Lohn", "Lohn und Material", "Lohn, Nebenkosten, Ausfalltage, Material, Fahrt und Gewinn"], right: 2, why: "Alles, was du bezahlst, muss der Auftrag tragen." },
      { q: "Wann schaust du dir das Objekt an?", options: ["Vor dem Angebot", "Am ersten Arbeitstag", "Wenn es Beschwerden gibt"], right: 0, why: "Ohne Besichtigung rätst du beim Preis." },
    ],
  },
];

/* ── Beiträge ──────────────────────────────────────────────────────── */

export type Block = { h?: string; p?: string; list?: string[]; link?: { label: string; url: string } };
export type Article = { slug: string; title: string; text: string; img: string; tag: string; date: string; iso: string; countries?: Country[]; body: Block[] };

export const ARTICLES: Article[] = [
  {
    slug: "objekt-oder-zugang-beenden", title: "Objekt oder Zugang beenden: Erst sehen, was noch im Plan steht", text: "Ein Kunde kündigt, eine Kollegin geht. In der iPhone-App zeigt Stundello jetzt vor dem Ende, wie viele geplante Einsätze daran hängen. Du sagst sie ab oder verlegst sie.", img: "/screens/kalender.png", tag: "Neu in Stundello", date: "30. Dezember 2026", iso: "2026-12-30",
    body: [
      { p: "Ein Kunde kündigt den Reinigungsvertrag. Oder eine Kollegin verlässt die Firma. Im Plan stehen aber noch Einsätze für die nächsten Wochen. Bisher blieben sie dort stehen, und niemand bekam Bescheid. In der iPhone-App zeigt Stundello jetzt vor dem Ende, was noch daran hängt." },
      { h: "Erst die Vorschau", p: "Die Leitung öffnet das Objekt und wählt im Plus-Menü „Objekt beenden“. Bei einer Person geht es über die Team-Liste: lange auf die Person drücken, dann „Zugang beenden“. Bevor etwas endet, zeigt ein Blatt:", list: ["wie viele geplante Einsätze ab heute daran hängen", "beim Objekt: wer aus dem Team betroffen ist", "ob gerade eine Schicht läuft. Dann geht es erst weiter, wenn sie beendet ist."] },
      { h: "Absagen oder verlegen", p: "Für die geplanten Einsätze gibt es zwei Wege. „Absagen“ nimmt sie ab heute aus dem Plan. „Verlegen“ gibt sie weiter: beim Objekt an ein anderes Objekt, die Zeiten bleiben gleich. Bei einer Person an eine Kollegin oder einen Kollegen. Überschneidet sich dabei ein Einsatz mit dem Plan der Person, die übernimmt, geht er nicht mit. Schau danach kurz in den Plan." },
      { h: "Wer Bescheid bekommt", list: ["Endet ein Objekt, bekommt jede betroffene Person einen Hinweis: abgesagt oder an welches Objekt verlegt.", "Ist am Objekt ein Auftraggeber hinterlegt, erfährt auch er vom Ende.", "Wer Einsätze einer anderen Person übernimmt, bekommt einen Hinweis mit der Anzahl.", "Die Person, deren Zugang endet, bekommt den Hinweis „Zugang beendet“."] },
      { h: "Was bleibt", p: "Gearbeitete Zeiten und Protokolle bleiben bei der Firma. Das steht auch im Blatt. Ein beendetes Objekt verschwindet aus den aktiven Listen, gelöscht wird es nicht. Angefasst wird nur der Plan ab heute." },
      { h: "Zugang beenden ist keine Kündigung", p: "Das Blatt beendet nur den Zugang zur App. Am Arbeitsvertrag ändert es nichts. In Deutschland braucht die Kündigung eines Arbeitsverhältnisses die Schriftform, also ein Blatt Papier mit eigenhändiger Unterschrift. Eine E-Mail oder SMS reicht dafür nicht. So erklärt es die IHK zu § 623 BGB. Stundello weist beim Beenden darauf hin und kündigt nichts von selbst." },
      { p: "In Stundello planst du die Einsätze je Objekt, und die Putzfeen sehen sie in der App. Endet ein Objekt oder geht jemand, ist der Plan danach in einem Schritt aufgeräumt. Die Vorschau gibt es zuerst in der iPhone-App." },
      { link: { label: "IHK Konstanz: Schriftform bei Kündigung und Aufhebungsvertrag", url: "https://www.ihk.de/konstanz/recht-und-steuern/arbeitsrecht/beendigung-von-arbeitsverhaeltnissen/schriftform-1671704" } },
    ],
  },
  {
    slug: "einladung-mit-code", title: "Einladung mit Code: Das Konto entsteht in einem Schritt", text: "In der Einladungs-Mail steht jetzt ein 6-stelliger Code. Name und Code eingeben, und die neue Person ist im Team. Eine zweite Mail braucht es dafür nicht mehr.", img: "/screens/heute.png", tag: "Neu in Stundello", date: "26. Dezember 2026", iso: "2026-12-26",
    body: [
      { p: "Eine neue Kollegin fängt an, und sie soll ihre Schichten am ersten Tag in der App sehen. Bisher lief das so: Einladung öffnen, mit der E-Mail-Adresse anmelden, auf eine zweite Mail mit dem Anmelde-Code warten. Genau an dieser Stelle blieben manche hängen. Jetzt steht der Code gleich in der Einladung." },
      { h: "So läuft es für die eingeladene Person", list: ["In der Mail steht ein 6-stelliger Code. Ein Klick auf „Einladung annehmen“ öffnet die Seite, der Code ist dort schon eingetragen.", "Den eigenen Namen eingeben und auf „Konto anlegen und beitreten“ klicken.", "Das Konto ist angelegt, die Person ist im Team und gleich angemeldet. Ein Passwort braucht sie nicht."] },
      { h: "Was sich für dich als Leitung ändert", p: "Am Einladen ändert sich nichts. Du gibst wie bisher die E-Mail-Adresse ein und wählst die Rolle. Den Code selbst siehst du nie, er steht nur in der Mail an die eingeladene Adresse. Nimmt die Person an, bekommst du den Hinweis „Neues Mitglied in deiner Firma“. Mit „Erneut senden“ geht eine neue Mail mit einem neuen Code raus, der alte gilt dann nicht mehr. Ein Link, den du selbst weitergibst, zum Beispiel in WhatsApp, hat keinen Code. Dort meldet sich die Person weiter mit ihrer E-Mail-Adresse an." },
      { h: "Wie der Code geschützt ist", list: ["Der Code gehört zu genau einer Einladung und zu der Adresse, an die sie ging. Ohne den Einladungs-Link gilt er nicht.", "Stundello speichert den Code nicht im Klartext und gibt ihn an keiner Stelle wieder aus.", "Je Code sind höchstens sechs Eingaben möglich, je Adresse höchstens zwölf am Tag.", "Der Code gilt so lange wie die Einladung: 14 Tage, bei einer Admin-Einladung 7 Tage. Er lässt sich nur einmal einlösen."] },
      { h: "Wenn es zur Adresse schon ein Konto gibt", p: "Der Code aus der Einladung legt nur neue Konten an. Gibt es zur Adresse schon ein Konto, meldet er dort niemanden an. Stattdessen geht ein normaler Anmelde-Code raus, der 5 Minuten gilt. Erst damit tritt die Person bei. So öffnet ein Code, der tagelang im Postfach liegt, kein bestehendes Konto." },
      { h: "Wenn der Code nicht zur Hand ist", p: "Unter dem Feld steht „Kein Code zur Hand? Code per Mail“. Darüber meldet sich die Person mit ihrer E-Mail-Adresse an, so wie bisher. Wurde der Code zu oft falsch eingegeben, gilt er nicht mehr. Dann hilft derselbe Weg, oder du sendest die Einladung erneut." },
      { p: "In Stundello lädst du dein Team per E-Mail oder per Link ein. Nach dem Beitritt sehen die Putzfeen ihre Schichten und Aufgaben in der App und starten ihre Schicht am Objekt." },
      { link: { label: "Hilfe: Mit Code beitreten", url: "https://www.stundello.de/docs/mit-code-beitreten" } },
    ],
  },
  {
    slug: "minijob-grenze-2027", title: "Minijob 2027: Die Grenze steigt auf 633 Euro", text: "Ab dem 1. Januar 2027 steigt der gesetzliche Mindestlohn und mit ihm die Verdienstgrenze im Minijob. Was das für Stunden, Verträge und Vertretungen heißt.", img: "/photos/boden-reinigung-1.jpg", tag: "Lohn", date: "25. Dezember 2026", iso: "2026-12-25", countries: ["DE"],
    body: [
      { p: "In vielen Reinigungsfirmen arbeitet ein Teil des Teams im Minijob. Zum Jahreswechsel ändern sich dafür zwei Zahlen: Der gesetzliche Mindestlohn steigt am 1. Januar 2027 von 13,90 € auf 14,60 €. Die Verdienstgrenze im Minijob steigt von 603 € auf 633 € im Monat. Aufs Jahr gerechnet sind das 7.596 €." },
      { h: "Warum die Grenze mitsteigt", p: "Die Grenze ist an den Mindestlohn gekoppelt. Sie soll zehn Stunden Arbeit in der Woche zum Mindestlohn möglich machen. Das Gesetz rechnet so: Mindestlohn mal 130, geteilt durch drei, aufgerundet auf volle Euro. Steigt der Mindestlohn, steigt die Grenze also von selbst." },
      { h: "Wie viele Stunden noch passen", p: "Entscheidend ist der Stundenlohn im Vertrag. Die Rechnung ist einfach: Grenze geteilt durch Stundenlohn.", list: ["Bei 14,60 € sind es gut 43 Stunden im Monat.", "Bei 15,00 € sind es rund 42 Stunden.", "Bei 18,00 € sind es rund 35 Stunden."] },
      { h: "Wenn es einmal mehr wird", p: "Jemand fällt aus, und die Kollegin im Minijob übernimmt zusätzliche Einsätze. Das ist erlaubt, aber nur in engen Grenzen. Die Mehrarbeit muss unvorhersehbar sein, etwa bei einer Krankheitsvertretung. Sie darf in höchstens zwei Kalendermonaten innerhalb eines Zeitjahres vorkommen. Und in diesen Monaten darf der Verdienst höchstens das Doppelte der Grenze erreichen, 2027 also 1.266 €. Eine Vertretung, die schon im Plan steht, ist nicht unvorhersehbar." },
      { h: "Was du jetzt prüfen kannst", list: ["Verträge mit festen Stunden: Stunden mal neuer Stundenlohn muss im Jahresdurchschnitt unter 633 € bleiben.", "Verträge mit festem Monatsbetrag: Reicht der Betrag bei den vereinbarten Stunden noch für 14,60 € je Stunde?", "Mehrere Minijobs einer Person werden zusammengerechnet. Frag neue Leute nach weiteren Beschäftigungen.", "Über der Grenze beginnt der Midijob. Er reicht 2027 von 633,01 € bis 2.000 € im Monat. Sprich das früh mit dem Lohnbüro ab.", "Notiere bei jeder Vertretung kurz den Anlass. So lässt sich später zeigen, dass sie nicht geplant war."] },
      { p: "In Stundello steht im Vertrag jeder Person die Art der Anstellung, zum Beispiel Minijob, und der Stundenlohn. Die Putzfeen starten und beenden ihre Schicht in der App. Im Stundenzettel siehst du, wie viele Stunden im Monat zusammengekommen sind, und gibst sie mit dem Lohn-Export ans Lohnbüro weiter." },
      { link: { label: "Bundesregierung: Mindestlohn und Minijob-Grenze 2027", url: "https://www.bundesregierung.de/breg-de/aktuelles/mindestlohn-steigt-2391010" } },
      { link: { label: "§ 8 SGB IV im Wortlaut", url: "https://www.gesetze-im-internet.de/sgb_4/__8.html" } },
    ],
  },
  {
    slug: "beanstandungen-melden-und-nachbessern", title: "Beanstandungen: Melden, zuteilen, nachbessern", text: "Etwas ist am Objekt nicht in Ordnung? In Stundello gibt es dafür jetzt einen eigenen Bereich. Mit Foto, einer zuständigen Person und einem Stand von offen bis erledigt.", img: "/screens/aufgaben.png", tag: "Neu in Stundello", date: "24. Dezember 2026", iso: "2026-12-24",
    body: [
      { p: "Der Spiegel im zweiten Stock hat Streifen. Der Kunde ruft an, die Leitung schreibt eine Nachricht, und zwei Tage später weiß niemand mehr, ob es erledigt ist. Für solche Fälle gibt es in Stundello jetzt einen eigenen Bereich: „Beanstandungen“." },
      { h: "Was eine Beanstandung enthält", p: "Eine Beanstandung ist kurz. Pflicht ist nur die Beschreibung, alles andere hilft beim Finden:", list: ["Das Objekt, aus der Liste deiner Objekte gewählt", "Raum oder Stelle, zum Beispiel „WC Herren, 2. Stock“", "Ein kurzer Text, was nicht passt", "Bis zu drei Fotos"] },
      { h: "Zwei Wege: von der Leitung oder aus dem Team", p: "Die Leitung legt eine Beanstandung an und wählt unter „Wer bessert nach?“ gleich eine Person aus dem Team. Diese Person bekommt einen Hinweis mit dem Titel „Beanstandung für dich“. Soll die Frage noch offen bleiben, bleibt es bei „Noch offen“, und die Zuteilung kommt später. Der zweite Weg geht in die andere Richtung: Jede Person im Team kann selbst etwas melden, mit „An die Leitung melden“. Dann bekommt die Leitung den Hinweis. Das passt, wenn jemand beim Rundgang etwas sieht, das er nicht selbst beheben kann." },
      { h: "Der Stand: offen, in Arbeit, erledigt", p: "Jede Beanstandung hat einen Stand. Wer zuständig ist, setzt ihn auf „In Arbeit“ oder „Erledigt“ und kann eine Rückmeldung dazuschreiben, etwa was gemacht wurde. Bei jedem Wechsel bekommt die Person, die gemeldet hat, einen Hinweis. Setzt jemand aus dem Team den Stand, erfährt es auch die Leitung. Reicht der Leitung das Ergebnis nicht, stellt sie die Beanstandung wieder auf „Offen“. Das kann nur die Leitung, ebenso das Zuteilen an eine andere Person." },
      { h: "Wer was sieht", list: ["Die Leitung sieht alle Beanstandungen der Firma.", "Alle anderen sehen nur, was sie selbst gemeldet haben und was ihnen zugeteilt ist.", "Auftraggeber sehen den Bereich nicht.", "Offene stehen oben, darunter die neuesten. Über der Liste steht, wie viele noch offen sind."] },
      { h: "Wo du den Bereich findest", p: "Im Browser steht „Beanstandungen“ im Bereich Objekte. In der iPhone-App liegt der Bereich im Schnellzugriff und in der Übersicht der Leitung, in der Android-App ebenfalls im Schnellzugriff. Alle drei greifen auf dieselbe Liste zu. Was am Handy gemeldet wird, steht auch am Desktop." },
      { h: "Was du deinem Team sagen kannst", list: ["Eine Beanstandung ist kein Vorwurf. Sie hält fest, was nachzubessern ist, damit es nicht untergeht.", "Ein Foto spart die Rückfrage. In die Rückmeldung gehört kurz, was gemacht wurde.", "Erst auf „Erledigt“ stellen, wenn es wirklich erledigt ist. Die Leitung sieht den Wechsel."] },
      { p: "In Stundello haben die Putzfeen ihre Objekte und Aufgaben in der App. Mit den Beanstandungen steht jetzt auch dort, was nachzubessern ist, wer es übernimmt und wann es erledigt wurde." },
      { link: { label: "Objekte, Aufgaben und Kontrolle: alle Funktionen im Überblick", url: "https://www.stundello.de/funktionen" } },
    ],
  },
  {
    slug: "standort-im-einsatz", title: "Standort im Einsatz: Die Leitung sieht, wer am Objekt ist", text: "Auf der Team-Seite steht jetzt je laufender Schicht, ob die Person am Objekt ist. Wer länger weg ist, fällt mit einem Hinweis auf. Live geht das nur, wenn beide Seiten zustimmen.", img: "/screens/inbox.png", tag: "Neu in Stundello", date: "23. Dezember 2026", iso: "2026-12-23",
    body: [
      { p: "Eine Schicht startet am Objekt, das zeigt der Standort beim Start. Was danach passiert, stand bisher nirgends. Auf der Team-Seite gibt es dafür jetzt einen eigenen Abschnitt: „Standort im Einsatz“. Er erscheint nur, solange gerade jemand arbeitet." },
      { h: "Was du auf der Team-Seite siehst", p: "Jede laufende Schicht hat eine Zeile mit Name, Objekt und Beginn. Dahinter steht der Stand:", list: ["„Am Objekt“: Die Person ist dort, wo sie eingeplant ist.", "„Nicht am Objekt“: mit der Entfernung und der Uhrzeit, seit der das so ist.", "„Start nicht am Objekt“: Die Schicht hat außerhalb des Objekts begonnen. Diese Zeile kommt aus dem Standort beim Start und braucht keinen Live-Standort.", "„in Pause“: Die Person macht gerade Pause."] },
      { h: "Der Hinweis nach fünf Minuten", p: "Ist jemand während der Schicht fünf Minuten am Stück nicht am Objekt, bekommt die Leitung eine Nachricht mit dem Titel „Nicht am Objekt“. Darin stehen der Name, die Entfernung und das Objekt. Die Schicht läuft weiter, an der Zeit ändert sich nichts. Es bleibt bei einem Hinweis. Wer zurück ist, steht wieder ruhig in der Liste. Pausen zählen nicht mit: In der Pause darf man das Objekt verlassen. Und weil der Empfang am Handy springt, gilt um das Objekt herum etwas Spielraum." },
      { h: "Live nur mit Zustimmung von beiden Seiten", p: "Den Live-Standort gibt es nicht von allein. Zwei Dinge müssen zusammenkommen:", list: ["Die Leitung gibt den Live-Standort für die Person frei. Das geht jetzt direkt in der Zeile, mit einem Klick auf „Live-Standort freigeben“.", "Die Person schaltet in ihren Einstellungen „Live-Standort in der Schicht“ selbst ein.", "Wer seine Sichtbarkeit auf „Niemand“ stellt, zeigt keinen Live-Standort. Dann bleibt es beim Standort zum Schichtstart."] },
      { h: "Wenn etwas fehlt, steht da, was", p: "Bisher blieb die Zeile leer, wenn kein Live-Standort kam. Jetzt nennt Stundello den Grund: noch nicht freigegeben, Zustimmung in der App fehlt, die Person zeigt ihren Standort niemandem, oder seit über fünf Minuten kam kein Signal. So weißt du, ob du etwas tun kannst oder nur der Empfang fehlt." },
      { h: "Was gleich bleibt", list: ["Der Live-Standort läuft nur während der Schicht. Mit dem Beenden wird er gelöscht.", "Gespeichert ist immer nur die letzte Position, kein Verlauf.", "Übertragen wird er derzeit, solange Stundello im Browser geöffnet ist.", "Ohne Zustimmung bleibt es bei einem Punkt beim Start und einem beim Ende."] },
      { h: "Was du deinem Team sagen kannst", list: ["Der Live-Standort ist freiwillig und lässt sich jederzeit wieder ausschalten.", "Er zeigt der Leitung, ob du am Objekt bist, und endet mit der Schicht.", "Musst du während der Schicht weg, etwa zum Lager: kurz Bescheid geben. Dann erklärt sich der Hinweis von selbst."] },
      { p: "In Stundello starten und beenden die Putzfeen ihre Schicht mit einem Klick am Einsatzort. Die Leitung sieht auf der Team-Seite, wer gerade arbeitet und in welchem Objekt, und die Zeiten stehen danach im Stundenzettel." },
      { link: { label: "Start, Standort und Zeiten: alle Funktionen im Überblick", url: "https://www.stundello.de/funktionen" } },
    ],
  },
  {
    slug: "standort-pflicht-beim-schichtstart", title: "Standort beim Schichtstart: Die Firma legt jetzt fest, ob er Pflicht ist", text: "Ohne erlaubten Standort startet keine Schicht mehr, wenn die Firma das so will. Erfasst wird weiter nur ein Punkt beim Start und einer beim Ende.", img: "/screens/admin-heute.png", tag: "Neu in Stundello", date: "22. Dezember 2026", iso: "2026-12-22",
    body: [
      { p: "Der Standort beim Start zeigt, dass eine Schicht am Objekt begonnen hat. Bisher konnte jede Person ihn am Handy ablehnen. Die Schicht lief dann trotzdem, im Protokoll stand „Ohne Standort erfasst“. Jetzt entscheidet die Firma, ob das so bleiben soll." },
      { h: "Was sich geändert hat", p: "In den Einstellungen gibt es einen neuen Schalter: „Standort beim Schichtstart verlangen“. Ist er an, starten Angestellte eine Schicht nur, wenn sie den Standort auf ihrem Gerät erlaubt haben. Fehlt die Erlaubnis, startet die Schicht nicht. Stattdessen erscheint ein Hinweis mit dem Satz „Ohne Standort startet keine Schicht“ und dem Weg in die Einstellungen des Geräts." },
      { h: "Für wen die Pflicht gilt", list: ["Für Angestellte der Firma, auf dem iPhone, auf Android und im Browser gleich", "Nicht für die Leitung", "Nicht in der Beispiel-Firma zum Ausprobieren", "Der Schalter ist von Anfang an eingeschaltet. Wer die Pflicht nicht möchte, schaltet sie aus."] },
      { h: "Wo du den Schalter findest", p: "Im Browser steht er in den Einstellungen unter „Standort“. In der iPhone-App und in der Android-App sieht ihn die Leitung ebenfalls in den Einstellungen beim Standort. Ein Klick genügt, die Regel gilt danach für die ganze Firma." },
      { h: "Was im Keller passiert", p: "Verlangt wird die Erlaubnis, nicht ein perfekter Empfang. Hat jemand den Standort erlaubt, und das Gerät findet in der Tiefgarage oder im Keller gerade keinen Punkt, startet die Schicht trotzdem. Niemand steht vor einem Objekt und kann nicht anfangen, nur weil das Signal fehlt." },
      { h: "Was gleich bleibt", list: ["Erfasst wird ein Punkt beim Start und einer beim Ende, kein Verlauf.", "Dazwischen, in Pausen und nach Feierabend zählt der Standort nicht.", "Die Prüfung nennt nur die Entfernung zum Objekt.", "Vor dem Start fragt Stundello weiter kurz nach, für welches Objekt die Zeit läuft."] },
      { h: "Was du deinem Team sagen kannst", list: ["Stundello braucht den Standort nur in dem Moment, in dem die Schicht startet oder endet.", "Wer ihn abgelehnt hat, erlaubt ihn einmal in den Einstellungen des Handys.", "Wer unsicher ist, liest den Hinweis in der App. Dort steht, was erfasst wird und was nicht."] },
      { p: "In Stundello starten und beenden die Putzfeen ihre Schicht mit einem Klick am Einsatzort. Zeit und Standort stehen danach im Protokoll und im Stundenzettel, und du siehst am selben Tag, wer wann in welchem Objekt war." },
      { link: { label: "Start, Standort und Zeiten: alle Funktionen im Überblick", url: "https://www.stundello.de/funktionen" } },
    ],
  },
  {
    slug: "schicht-starten-mit-nachfrage", title: "Schicht starten: Stundello fragt jetzt kurz nach", text: "Ein Klick zu viel, und die Zeit läuft. Vor jedem Start erscheint jetzt ein kleines Pop-up mit dem Namen des Objekts.", img: "/screens/heute.png", tag: "Neu in Stundello", date: "19. Dezember 2026", iso: "2026-12-19",
    body: [
      { p: "Das Handy kommt aus der Jackentasche, der Daumen landet auf der großen Taste, und die Zeit läuft. Das passiert im Treppenhaus genauso wie in der Straßenbahn. Stundello fragt deshalb jetzt vor jedem Start einmal kurz nach." },
      { h: "Was sich geändert hat", p: "Ein Klick auf „Schicht starten“ öffnet ein kleines Pop-up in der Mitte des Bildschirms. Oben steht „Schicht starten?“, darunter der Name des Objekts und der Satz „Deine Zeit läuft ab jetzt.“ Erst der Klick auf „Starten“ beginnt die Schicht. „Abbrechen“ schließt das Pop-up, und es ist nichts passiert." },
      { h: "Wo die Nachfrage erscheint", list: ["In der iPhone-App: auf der Startseite und in der Schicht im Detail", "In der Android-App: auf der Heute-Seite", "Im Browser, am Handy und am Desktop: an jeder Stelle, an der eine Schicht startet", "In den Apps auch auf Englisch, Polnisch und Russisch"] },
      { p: "Das Pop-up sieht so aus, wie man es vom eigenen Gerät kennt. Auf dem iPhone ist es der gewohnte Hinweis des Systems, auf Android der dort übliche Dialog. Niemand muss etwas Neues lernen. Der Start dauert dadurch einen Klick länger, mehr nicht." },
      { h: "Warum das für die Leitung zählt", p: "Ein Start aus Versehen ist kein Drama. Er macht aber Arbeit: Die Zeit stimmt nicht, jemand fragt nach, jemand korrigiert. Dazu kommt der Ort. Stundello hält Zeit und Standort im Moment des Starts fest. Wer unterwegs versehentlich startet, hinterlässt einen Ort, der nicht zum Objekt passt. Die Nachfrage fängt beides ab, bevor es im Stundenzettel steht. Beim Beenden fragt Stundello schon länger nach. Jetzt gilt für Anfang und Ende dasselbe." },
      { h: "Was gleich bleibt", list: ["Der Standort wird nur im Moment des Starts erfasst, nicht dauerhaft.", "„Woanders starten“ bleibt für den Fall, dass heute ein anderes Objekt dran ist.", "Wer den Start vergessen hat, trägt die Zeit nach. Passt sie zum Plan, steht sie im Stundenzettel. Weicht sie ab, entscheidet die Leitung."] },
      { h: "Was du deinem Team sagen kannst", list: ["Erst am Objekt ankommen, dann starten.", "Den Namen im Pop-up lesen. Er zeigt, für welches Objekt die Zeit läuft.", "Stimmt das Objekt nicht: abbrechen und „Woanders starten“ wählen."] },
      { p: "In Stundello starten und beenden die Putzfeen ihre Schicht mit einem Klick am Einsatzort. Pausen stehen als eigene Zeile im Stundenzettel, und du siehst am selben Tag, wer wann in welchem Objekt war." },
      { link: { label: "Start und Zeiten: alle Funktionen im Überblick", url: "https://www.stundello.de/funktionen" } },
    ],
  },
  {
    slug: "arbeitszeitnachweis-gebaeudereinigung", title: "Arbeitszeitnachweis in der Gebäudereinigung: was aufgezeichnet werden muss", text: "Beginn, Ende und Dauer, innerhalb von sieben Tagen, zwei Jahre aufbewahren. So bleibt der Nachweis bei einer Prüfung vollständig.", img: "/photos/reinigung-einsatz.jpg", tag: "Recht", date: "19. Dezember 2026", iso: "2026-12-19", countries: ["DE"],
    body: [
      { p: "Die Gebäudereinigung gehört zu den Branchen, für die das Mindestlohngesetz eine eigene Aufzeichnungspflicht vorsieht. Sie gilt für alle Beschäftigten im Betrieb, nicht nur für Minijobs. Geprüft wird sie von der Finanzkontrolle Schwarzarbeit beim Zoll." },
      { h: "Was aufgezeichnet werden muss", list: ["Beginn der täglichen Arbeitszeit", "Ende der täglichen Arbeitszeit", "Dauer der täglichen Arbeitszeit, also ohne Pausen"] },
      { h: "Bis wann und wie lange", p: "Die Aufzeichnung muss spätestens am siebten Kalendertag nach dem Arbeitstag vorliegen. Aufbewahrt wird sie mindestens zwei Jahre. Eine bestimmte Form schreibt das Gesetz nicht vor: Papier, Tabelle oder Zeiterfassung sind möglich. Die Verantwortung bleibt beim Arbeitgeber, auch wenn die Beschäftigten ihre Zeiten selbst eintragen." },
      { h: "Wo es in der Praxis hakt", list: ["Zeiten werden am Monatsende aus dem Gedächtnis nachgetragen. Dann ist die Sieben-Tage-Frist schon vorbei.", "Auf dem Zettel steht nur die Stundenzahl. Beginn und Ende fehlen.", "Zettel aus den Objekten kommen nicht im Büro an oder sind nach einem Jahr nicht mehr auffindbar.", "Vertretungen arbeiten in einem fremden Objekt und stehen auf keiner Liste."] },
      { h: "So bleibt der Nachweis vollständig", p: "Am einfachsten ist es, wenn die Zeit dort entsteht, wo gearbeitet wird: Start und Ende im Objekt, am selben Tag, je Person. Wer weiter mit Papier arbeitet, sammelt die Zettel wöchentlich ein und prüft sie auf Beginn, Ende und Dauer." },
      { p: "In Stundello starten und beenden die Putzfeen ihre Schicht in der App. Beginn, Ende, Pause und Dauer stehen danach mit Uhrzeit und Person im Protokoll und im Stundenzettel, den du als PDF oder Tabelle ausgibst." },
      { link: { label: "§ 17 Mindestlohngesetz im Wortlaut", url: "https://www.gesetze-im-internet.de/milog/__17.html" } },
    ],
  },
  {
    slug: "mindestlohn-gebaeudereinigung-2027", title: "Mindestlohn 2027: Was ohne neuen Tarifvertrag gilt", text: "Die Verhandlungen sind gescheitert. Das heißt es ab Januar für Betriebe und Teams.", img: "/photos/team-einsatz-1.jpg", tag: "Lohn", date: "15. Dezember 2026", iso: "2026-12-15", countries: ["DE"],
    body: [
      { p: "Am 8. Dezember 2026 endete die vierte Tarifrunde zwischen der IG BAU und dem Bundesinnungsverband ohne Einigung. Der Mindestlohn-Tarifvertrag mit 15,00 € in Lohngruppe 1 und 18,40 € in Lohngruppe 6 läuft am 31. Dezember aus." },
      { h: "Was ab Januar gilt", p: "Wer keinen eigenen Anspruch aus einem Tarifvertrag hat, bekommt ab dem 1. Januar 2027 mindestens den gesetzlichen Mindestlohn von 14,60 €. Bestehende Arbeitsverträge, in denen ein höherer Lohn steht, gelten weiter. In tarifgebundenen Betrieben wirken die Löhne von 2026 für bestehende Arbeitsverhältnisse nach." },
      { h: "Was du jetzt tun kannst", list: ["Verträge durchsehen: Steht dort ein fester Betrag oder nur „Tariflohn“?", "Mit dem Team offen reden. Wer den Lohn hält, hält auch die Leute.", "Angebote für 2027 mit Luft rechnen. Zuletzt standen 15,47 € ab Mai im Raum.", "Warnstreiks sind möglich. Plane für wichtige Objekte eine Vertretung ein."] },
      { p: "Stundello rechnet mit dem Stundenlohn aus dem Vertrag. Ändert sich der Tarif, schickst du eine Vertragsänderung. Sie gilt ab dem gewählten Tag, sobald die Person zustimmt." },
      { link: { label: "Mitteilung der IG BAU", url: "https://igbau.de/Gebaeudereiniger-Handwerk-Dann-muss-die-Arbeit-eben-stillstehen..html" } },
    ],
  },
  {
    slug: "pausen-und-ruhezeiten", title: "Pausen und Ruhezeiten in drei Ländern", text: "Deutschland, Österreich und die Schweiz im Vergleich.", img: "/photos/buero-kunde-1.jpg", tag: "Recht", date: "15. Dezember 2026", iso: "2026-12-15",
    body: [
      { p: "Elf Stunden Ruhe zwischen zwei Schichten gelten in allen drei Ländern. Bei der Pause gehen sie auseinander." },
      { h: "Deutschland", list: ["Mehr als 6 Stunden: 30 Minuten", "Mehr als 9 Stunden: 45 Minuten", "Höchstens 10 Stunden am Tag, im Schnitt 8"] },
      { h: "Österreich", list: ["Mehr als 6 Stunden: 30 Minuten", "Höchstens 12 Stunden am Tag und 60 in der Woche, im Schnitt 48"] },
      { h: "Schweiz", list: ["Mehr als 5½ Stunden: 15 Minuten", "Mehr als 7 Stunden: 30 Minuten", "Mehr als 9 Stunden: 60 Minuten", "Höchstens 50 Stunden in der Woche, in Büros und Industrie 45"] },
      { h: "Typische Falle", p: "Abends bis 22 Uhr in der Schule, morgens um 6 Uhr in der Praxis: Das sind nur acht Stunden Ruhe. Stundello kennt die Regeln deines Landes und warnt vor dem Speichern." },
    ],
  },
  {
    slug: "reinigungsfirma-gruenden", title: "Reinigungsfirma gründen: die ersten zehn Schritte", text: "Von der Anmeldung bis zum ersten Auftrag, ohne Umwege.", img: "/photos/reinigungswagen-1.jpg", tag: "Gründen", date: "15. Dezember 2026", iso: "2026-12-15",
    body: [
      { p: "Die Reinigung ist einer der schnellsten Wege in die Selbstständigkeit. Geld verdient aber nur, wer von Anfang an richtig rechnet." },
      { h: "Anmelden", list: ["In Deutschland: Gewerbeamt, Handwerkskammer (zulassungsfreies Handwerk), Finanzamt und BG BAU", "In Österreich: Gewerbebehörde, vorher bei der Wirtschaftskammer klären, welches Gewerbe passt", "In der Schweiz: Ausgleichskasse, bei mehr als 100 000 CHF Umsatz Handelsregister"] },
      { h: "Absichern", list: ["Betriebshaftpflicht mit Schlüsselverlust", "Bearbeitungsschäden einschließen: der Kratzer im Glas ist der häufigste Fall"] },
      { h: "Rechnen", p: "Ein Lohn von 15 € kostet den Betrieb mit Nebenkosten, Urlaub, Feiertagen und Krankheit deutlich über 20 € je geleisteter Stunde. Dazu kommen Material, Fahrt und Verwaltung. Erst danach beginnt der Gewinn." },
      { h: "Die ersten Aufträge", list: ["Praxen, Kanzleien und kleine Büros in deiner Nähe ansprechen", "Besichtigung anbieten und das Angebot am selben Tag schicken", "Nach vier Wochen gemeinsam durchgehen und den Bericht dalassen"] },
      { p: "Im Kurs „Dein eigener Betrieb“ in der App gehst du das Schritt für Schritt durch." },
    ],
  },
  {
    slug: "vier-farben-system", title: "Rot, Gelb, Blau, Grün: warum Tücher Farben haben", text: "Das einfachste Mittel gegen Keime am falschen Ort.", img: "/photos/material-1.jpg", tag: "Reinigung", date: "15. Dezember 2026", iso: "2026-12-15",
    body: [
      { p: "Wer mit demselben Tuch erst das WC und dann die Teeküche wischt, verteilt Keime. Farben verhindern das ohne viele Worte und in jeder Sprache." },
      { h: "So ist es üblich", list: ["Rot: Toilette und Urinal", "Gelb: Waschbecken, Fliesen, Armaturen", "Blau: Tische, Regale, Türen", "Grün: Küche, in Praxen oft der Patientenbereich"] },
      { h: "So klappt es im Team", list: ["Eimer und Tücher in derselben Farbe", "Ein Aushang im Putzraum und der Hinweis im Objekt in Stundello", "Benutzte Tücher sofort in den Wäschesack"] },
    ],
  },
  {
    slug: "rundgang-der-den-kunden-haelt", title: "Der Rundgang, der den Kunden hält", text: "Zehn Minuten im Monat, die mehr bringen als jeder Rabatt.", img: "/photos/reinigung-einsatz.jpg", tag: "Qualität", date: "15. Dezember 2026", iso: "2026-12-15",
    body: [
      { p: "Die meisten Verträge enden nicht wegen einer schlechten Reinigung. Sie enden, weil niemand zugehört hat. Ein kurzer Rundgang ändert das." },
      { h: "So läuft er ab", list: ["Einmal im Monat, immer mit Ansprechpartner", "Gutes zuerst zeigen, dann die offenen Punkte", "Jeden Punkt mit Foto und einem Satz festhalten", "Bericht noch am selben Tag schicken"] },
      { h: "Was in den Bericht gehört", p: "Drei Stufen reichen: in Ordnung, zu verbessern, dringend. Zu jedem dringenden Punkt ein Name und ein Datum. Beim nächsten Rundgang fängst du genau dort an." },
    ],
  },
];

/** Lesezeit in Minuten aus der Wortzahl (200 Wörter je Minute, mindestens 2). */
export const leseMinuten = (a: Article) => Math.max(2, Math.round(a.body.map((b) => [b.h, b.p, ...(b.list || [])].filter(Boolean).join(" ")).join(" ").split(/\s+/).length / 200));
export const articleOf = (slug: string) => ARTICLES.find((a) => a.slug === slug) || null;

/** Die nächsten Feiertage einer Region ab einem Tag. */
export function nextHolidays(region: Region, from: string, n = 4): { date: string; name: string }[] {
  const y = Number(from.slice(0, 4));
  return [...holidaysOf(y, region), ...holidaysOf(y + 1, region)].filter(([d]) => d >= from).slice(0, n).map(([date, name]) => ({ date, name }));
}

/** Alle Feiertage eines Jahres mit den Regionen, in denen sie gelten (Website). */
export function holidayTable(country: Country, year: number): { date: string; name: string; states: string[] | null }[] {
  const all = STATES[country].map(([id]) => id);
  const rows = new Map<string, { date: string; name: string; states: string[] }>();
  for (const state of all)
    for (const [date, name] of holidaysOf(year, { country, state })) {
      const row = rows.get(date + name) || { date, name, states: [] };
      row.states.push(stateName({ country, state }));
      rows.set(date + name, row);
    }
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date)).map((r) => ({ ...r, states: r.states.length === all.length ? null : r.states }));
}
