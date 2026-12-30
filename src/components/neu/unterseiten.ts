import { KONTAKT_MAIL, WHATSAPP_NUMMER } from "@/lib/kontakt";
import { GARANTIE_EUR, JAHR_BEZAHLTE_MONATE, STAFFEL_AB, TARIFE, einstieg, euro, jahresProMonat, proKopf, type TarifId } from "@/lib/tarif";
import type { Tarif } from "./NeuTarife";
import { GARANTIE_TEXT } from "@/lib/garantie-text";
import { ARTICLES } from "@/lib/wissen";
import { DOC_GROUPS } from "@/lib/docs";

/** Inhalte der Unterseiten im neuen Stil (Entwurf, 30.12.2026). Bewusst wenig: je Seite ein Satz und wenige Punkte.
 *  Alle Texte stammen von den bisherigen Unterseiten. Wo es dort Schlüssel gibt (KI, Marktplatz, Preise, Kontakt, Funktionen), kommen sie in vier Sprachen;
 *  Reinigung, Unternehmen, Konnektoren, Sicherheit und Fragen sind dort nur deutsch geschrieben und stehen darum auch hier deutsch. */
export const UNTER = ["funktionen", "ki", "marktplatz", "reinigung", "preise", "unternehmen", "kontakt", "konnektoren", "sicherheit", "faq", "vergleich", "wechsel", "garantie", "gebaeudereinigung", "berufe", "ablauf", "daten", "download", "blog", "docs", "login"] as const;
export type UnterName = (typeof UNTER)[number];
type T = (k: string, v?: Record<string, string | number>) => string;
type Paar = [string, string];
/** Titel, Satz, Zeichen (Name aus SiteIcon) */
type Punkt = [string, string, string?];
export type Unterseite = {
  marke: string; beta?: boolean; h1: [string, string?]; satz: string; zweite?: Paar; bild?: "heute" | "plan" | "team" | "objekte";
  titel?: string; punkte: Punkt[];
  /** Tabelle wie auf der Vergleichsseite: Thema, bisher, mit Stundello */
  tabelle?: [string, string, string][];
  /** Verweise als Zeilen: Titel, Satz, Ziel */
  liste?: [string, string, string][];
  mehr?: Paar[];
  tarife?: Tarif[]; tarifHinweis?: string; tarifWahl?: [string, string];
  wege?: [string, string, string][];
  fragenTitel?: string; fragen?: Paar[];
};

export function unterseite(name: UnterName, t: T, lang = "de"): Unterseite {
  const paare = (...k: Paar[]): Punkt[] => k.map(([a, b]) => [t(a), t(b)]);
  const plus = euro(proKopf("team") ?? 0), ultra = euro(proKopf("ultra") ?? 0);
  switch (name) {
    case "funktionen": return {
      marke: t("site.nav.funktionen"), h1: [t("site.fs.h")], satz: t("site.fs.plan.p"), bild: "heute", zweite: ["/neu/preise", t("site.nav.preise")],
      punkte: ([["plan", "kalender"], ["zeiten", "uhr"], ["objekte", "objekte"], ["kontrolle", "kontrolle"], ["team", "team"], ["rechnungen", "rechnung"]] as const).map(([k, z]) => [t(`site.fs.${k}`), t(`site.fs.${k}.p`), z]),
    };
    case "ki": return {
      marke: "Nello", h1: [t("site.aven.h1")], satz: t("site.kx.lead"), bild: "plan", zweite: ["/neu/konnektoren", t("site.neu.k3.b")],
      titel: t("site.kq.h2"), punkte: paare(["site.kq.1t", "site.kq.1p"], ["site.kq.2t", "site.kq.2p"], ["site.kq.3t", "site.kq.3p"], ["site.kq.4t", "site.kq.4p"], ["site.kr.b1.h", "site.kr.b1.p"], ["site.kr.b2.h", "site.kr.b2.p"]),
    };
    case "marktplatz": return {
      marke: "Marktplatz", beta: true, h1: [t("site.mp.h"), t("site.mp.hp")], satz: t("site.mp.p"),
      titel: t("site.mp.ab.h"), punkte: [1, 2, 3, 4].map((i) => [t(`site.mp.ab.s${i}`), t(`site.mp.ab.s${i}p`), ["formular", "glocke", "freigabe", "pokal"][i - 1]]),
      fragenTitel: t("site.mp.faq"), fragen: [1, 2, 3].map((i) => [t(`site.mp.q${i}`), t(`site.mp.a${i}`)]),
    };
    case "reinigung": return {
      marke: t("site.nav.reinigung"), h1: ["Geplant. Gestartet.", "Nachgewiesen."], satz: "Putzpläne, Rundgänge und Zeiten: eine App für deinen ganzen Betrieb, vom ersten Objekt bis zum Stundenzettel.", bild: "objekte", zweite: ["/wechsel", "Wechsel-Check"],
      titel: "Gebaut für den Reinigungs-Alltag.", punkte: [
        ["Putzpläne je Objekt", "Einmal anlegen, was wann wo geputzt wird. Die Einsätze und Aufgaben entstehen von selbst, Woche für Woche."],
        ["Rundgang mit Foto-Bericht", "Objekt ablaufen, Bereiche abhaken, Fotos dazu. Der fertige Bericht geht an dich und auf Wunsch an den Kunden."],
        ["Auftraggeber kontrollieren mit", "Deine Kunden sehen ihre Objekte und dokumentieren eigene Kontrollen."],
        ["Stundenzettel und Lohn-Export", "Zeiten stehen automatisch im Stundenzettel. Der Lohn-Export mit Zuschlägen bereitet alles fürs Lohnbüro vor."],
      ],
    };
    case "preise": return {
      marke: t("site.nav.preise"), h1: [t("site.price.h2", { p: proKopf("team") ?? "" })], satz: t("site.preise.heroText"),
      tarifWahl: [t("site.preise.monthly"), t("site.preise.yearly")], tarifHinweis: `${t("site.preise.yearly")}: ${t("site.preise.free2", { n: 12 - JAHR_BEZAHLTE_MONATE })}.`,
      tarife: (["free", "team", "ultra"] as TarifId[]).map((id) => {
        const p = proKopf(id);
        // Merkmale wie auf der bisherigen Preisseite: deutsch aus TARIFE, sonst die Schlüssel f0, f1 … bis einer fehlt.
        const merkmale: string[] = [];
        if (lang === "de") merkmale.push(...TARIFE[id].features);
        else for (let i = 0; i < 12; i++) { const k = `site.tarif.${id}.f${i}`, w = t(k); if (w === k) break; merkmale.push(w); }
        return {
          name: TARIFE[id].name, text: lang === "de" ? TARIFE[id].claim : t(`site.tarif.${id}.claim`), monat: euro(p ?? 0), jahr: p ? euro(jahresProMonat(p)) : undefined,
          je: p ? "je Mitarbeiter im Monat" : "im Monat", merkmale, vorn: id === "team", ziel: `/register?von=neu-preise${id === "free" ? "" : `&tarif=${id}`}`,
        };
      }),
      titel: "So rechnen wir.", punkte: [
        ["Nur wer im Einsatz arbeitet", "Inhaber, Disposition und eingeladene Kunden zählen nie. Stundello zählt selbst, du meldest nichts."],
        [`Günstiger ab dem ${STAFFEL_AB}.`, `Ab dem ${STAFFEL_AB}. Mitarbeiter wird es je Mitarbeiter günstiger.`],
        ["Ein klarer Mindestpreis", `Plus ab ${euro(einstieg("team"))}, Ultra ab ${euro(einstieg("ultra"))} im Monat. Alle Preise netto, Einrichtung 0 €.`],
      ],
    };
    case "unternehmen": return {
      marke: t("site.nav.unternehmen"), h1: ["Das Unternehmen hinter Stundello.", "Aus Bayern."], satz: "Stundello ist die Software für Schichtplanung, Zeiterfassung und Kontrolle in der Gebäudereinigung. Entwickelt und betreut von einem festen Team in Bayern.", zweite: ["/neu/kontakt", t("site.kontakt.h1")],
      titel: "Wie wir arbeiten.", punkte: [
        ["Persönliche Betreuung", "Anfragen landen nicht im Callcenter, sondern direkt bei den Verantwortlichen."],
        ["Nichts ohne dein Ja", "Nello schlägt vor, prüft Konflikte und wartet. Erst deine Freigabe macht einen Plan gültig."],
        ["Daten in Deutschland", "Gehostet in Frankfurt, verarbeitet nach DSGVO. Löschen geht jederzeit."],
        ["Kostenlos anfangen", "Der Einstieg ist kostenlos und ohne Demo-Termin möglich. Berechnet wird nur, wer im Einsatz arbeitet."],
      ],
    };
    case "kontakt": return {
      marke: t("site.nav.kontakt"), h1: [t("site.kontakt.h1")], satz: t("site.kontakt.text"),
      wege: [["E-Mail", KONTAKT_MAIL, `mailto:${KONTAKT_MAIL}`], ["WhatsApp", "Nachricht schreiben", `https://wa.me/${WHATSAPP_NUMMER}`], ["Fragen", "Kurz beantwortet", "/neu/faq"]],
      punkte: paare(["site.kontakt.f1.title", "site.kontakt.f1.text"], ["site.kontakt.f2.title", "site.kontakt.f2.text"], ["site.kontakt.f3.title", "site.kontakt.f3.text"]),
    };
    case "konnektoren": return {
      marke: t("site.nav.konnektoren"), h1: ["Deine KI. Deine Firma.", "Verbunden."], satz: "Stundello spricht MCP, den offenen Standard, mit dem Claude, ChatGPT, Gemini und Muse sicher mit deinen Firmendaten arbeiten. Du verbindest einmal, danach steuerst du Stundello aus deiner KI.", zweite: ["/neu/ki", "Nello"],
      titel: "Einrichten in drei Schritten.", punkte: [
        ["Adresse kopieren", "Die Adresse steht in der App unter „KI verbinden“."],
        ["In deiner KI eintragen", "Als eigenen Konnektor in Claude oder ChatGPT."],
        ["Anmelden und erlauben", "Stundello öffnet sich, du meldest dich an und klickst auf Erlauben. Jede Aktion läuft mit deinen Rechten und steht im Protokoll."],
      ],
    };
    case "sicherheit": return {
      marke: "Sicherheit", h1: ["Nachweis, der hält.", "Auch später noch."], satz: "Ein Stundenzettel lässt sich nachträglich ändern, das Stundello-Protokoll nicht unbemerkt. Jeder Eintrag ist in eine Prüfkette eingehängt, die jede Veränderung verrät.",
      punkte: [
        ["Jeder Eintrag zählt", "Start, Pause, Foto, Bericht: jeder Eintrag im Protokoll bekommt eine eigene Prüfsumme."],
        ["Die Kette schließt sich", "Jede Prüfsumme enthält die des vorherigen Eintrags. Wer einen Eintrag verändert, bricht alle folgenden."],
        ["Standort nur bei Start und Ende", "Der Ort wird beim Anfangen und Beenden erfasst, als Nachweis."],
        ["Deine Daten gehören dir", "In den Einstellungen siehst du, was gespeichert ist, lädst alles als Datei herunter oder löschst dein Konto."],
        ["Zugriff nach Rollen", "Admins sehen ihre Firma, Kräfte ihre Schichten, Auftraggeber nur ihre Objekte."],
        ["Daten in Deutschland", "Gehostet in Frankfurt, verarbeitet nach DSGVO."],
      ],
    };
    case "vergleich": return {
      marke: "Vergleich", h1: ["Besser als Zettel,", "Excel und Chatgruppe."], satz: "Für die Leitung im Reinigungsbetrieb: was im Alltag bisher hakt und wie Stundello es löst.", zweite: ["/neu/wechsel", t("site.nav.wechsel")],
      tabelle: [
        ["Arbeitszeit", "Wird abends aus dem Kopf nachgetragen.", "Startet am Objekt, mit Standort bei Start und Ende."],
        ["Nachweis", "Ein Stundenzettel lässt sich nachträglich ändern.", "Jeder Eintrag hängt in einer Prüfkette. Jede Änderung bleibt sichtbar."],
        ["Dienstplan", "Liegt in einer Tabelle. Änderungen laufen über Anrufe und Chatgruppen.", "Ein Satz an Nello, du gibst frei. Das Team sieht den Plan in der App."],
        ["Ausfall", "Du telefonierst die Liste ab.", "Nello schlägt Ersatz vor und wartet auf dein Ja."],
        ["Monatsende", "Du suchst Stundenzettel zusammen und tippst sie ab.", "Stundenzettel und Lohn-Export sind vorbereitet, als PDF oder CSV."],
      ],
      titel: "Gründe für die Leitung.", punkte: [
        ["Zeiten, die stimmen", "Die Zeit startet am Objekt. Freigegebene Zeiten lassen sich nicht still ändern.", "uhr"],
        ["Planen in einem Satz", "Nello legt Schichten an, prüft Konflikte und wartet. Erst deine Freigabe macht einen Plan gültig.", "zauber"],
        ["Lohn ohne Abtippen", "Der Lohn-Export entsteht aus freigegebenen Zeiten, mit Zuschlägen, als PDF oder CSV fürs Lohnbüro.", "geld"],
      ],
      mehr: [["/neu/sicherheit", "Sicherheit"], ["/neu/daten", "Wo deine Daten liegen"], ["/neu/preise", t("site.nav.preise")]],
      fragenTitel: "Häufige Fragen zum Vergleich.", fragen: [
        ["Was macht Stundello besser als Stundenzettel auf Papier?", "Die Zeit startet am Objekt, mit Standort bei Start und Ende. Jeder Eintrag hängt in einer Prüfkette, sodass jede nachträgliche Änderung sichtbar bleibt."],
        ["Reicht nicht eine Excel-Tabelle für den Dienstplan?", "Eine Tabelle zeigt den Plan, verteilt ihn aber nicht. In Stundello sagst du Nello in einem Satz, was sich ändert, gibst frei, und das Team sieht den Plan in der App."],
        ["Was unterscheidet Stundello von einer reinen Zeiterfassung?", "Stundello verbindet Zeiterfassung mit Dienstplan, Aufgaben, Rundgängen, Chat und Lohn-Export. Nello plant mit, ändert aber nichts ohne deine Bestätigung."],
      ],
    };
    case "wechsel": return {
      marke: t("site.nav.wechsel"), h1: [t("site.wx.h1")], satz: t("site.wx.lead"), zweite: ["/neu/kontakt", t("site.wx.cta")],
      titel: t("site.wx.steps.h2"), punkte: [[t("site.wx.steps.1.h"), t("site.wx.steps.1.p"), "chat"], [t("site.wx.steps.2.h"), t("site.wx.steps.2.p"), "wechsel"], [t("site.wx.steps.3.h"), t("site.wx.steps.3.p"), "team"]],
      fragenTitel: t("site.wx.moves.h2"), fragen: ["employees", "sites", "schedule", "customers"].map((k) => [t(`site.wx.moves.${k}.h`), t(`site.wx.moves.${k}.p`)]),
      mehr: [["/neu/vergleich", "Vergleich"], ["/neu/faq", t("site.nav.faq")]],
    };
    case "garantie": { const g = GARANTIE_TEXT[lang] ?? GARANTIE_TEXT.de; return {
      marke: g.name, h1: [g.h], satz: g.p,
      tarife: [{ name: g.name, text: g.rund, monat: euro(GARANTIE_EUR), je: g.einmal, merkmale: g.plus, vorn: true, ziel: "/register?von=neu-garantie" }],
      titel: g.wegH, punkte: g.weg.map(([a, b], i) => [a, b, ["wunsch", "chat", "sanduhr", "freigabe"][i]]),
      mehr: [["/neu/preise", t("site.nav.preise")]],
    }; }
    case "gebaeudereinigung": return {
      marke: "Gebäudereinigung", h1: [t("site.gr.h1")], satz: t("site.gr.lead"), bild: "objekte",
      titel: t("site.gr.blocks.h2"), punkte: [1, 2, 3, 4, 5].map((i) => [t(`site.gr.b${i}.h`), t(`site.gr.b${i}.p`), ["objekte", "kalender", "rundgang", "kontrolle", "geld"][i - 1]]),
      mehr: [["/neu/reinigung", t("site.nav.reinigung")], ["/neu/berufe", "Alle Berufe"]],
    };
    case "berufe": return {
      marke: "Berufe", h1: ["Für jeden Beruf gemacht.", "Schwerpunkt Reinigung."], satz: "Überall, wo Teams an wechselnden Orten arbeiten. Am tiefsten ausgebaut ist Stundello für Reinigungsbetriebe.", zweite: ["/neu/reinigung", t("site.nav.reinigung")],
      titel: "Weitere Berufe. Gleiche App.", punkte: [
        ["Handwerk", "Baustellen und Kundentermine planen, Zeiten je Auftrag festhalten."],
        ["Pflege", "Touren und Schichten im Blick, Zeiten ohne Zettel."],
        ["Bau", "Kolonnen einteilen, Start und Ende am Einsatzort."],
        ["Garten & Landschaft", "Wechselnde Objekte, feste Teams, klare Wochenpläne."],
        ["Gastronomie", "Schichten planen, Pausen getrennt erfasst."],
        ["Hausmeister", "Rundgänge je Objekt, Aufgaben mit Foto abhaken."],
      ],
    };
    case "ablauf": return {
      marke: "Ablauf", h1: ["So funktioniert es."], satz: "Drei Schritte: vom ersten Klick am Einsatzort bis zur Rechnung aus den Stunden.", bild: "heute",
      punkte: [
        ["Schicht starten", "Ein Klick am Einsatzort, und Zeit und Standort sind erfasst.", "standort"],
        ["Arbeiten", "Pausen, Momente und Aufgaben laufen in derselben Schicht mit.", "aufgaben"],
        ["Fertig", "Dokumentiert und versandbereit. Aus den Stunden wird die Rechnung.", "rechnung"],
      ],
      mehr: [["/neu/funktionen", t("site.nav.funktionen")], ["/neu/preise", t("site.nav.preise")]],
    };
    case "daten": return {
      marke: "Daten", h1: ["Wo deine Daten liegen."], satz: "Offen gelegt: Speicherort, Dienstleister, was die KI erhält und wie du alles als PDF herunterlädst.",
      punkte: [
        ["Speicher in Frankfurt", "Daten und Dateien liegen in Frankfurt.", "daten"],
        ["Wer Daten für uns verarbeitet", "Jeder Dienstleister hat eine klare Aufgabe. Einige sitzen in den USA oder können von dort zugreifen. Grundlage sind der Datenschutzrahmen EU-USA oder die Standardvertragsklauseln der EU.", "schloss"],
        ["Sprachmodell nur mit Erlaubnis", "Nello fragt, bevor ein Sprachmodell genutzt wird. Ohne Erlaubnis antwortet Nello nach festen Regeln auf unserem Server.", "zauber"],
        ["Alles als PDF. Jederzeit.", "Deine Unterlagen gehören dir. Jede Person lädt ihre eigenen, die Leitung die ihrer Firma.", "dokumente"],
        ["Löschen", "Du löschst dein Konto selbst. Arbeitszeiten für eine Firma bleiben bei der Firma, solange das Gesetz es verlangt.", "schluessel"],
      ],
      mehr: [["/neu/sicherheit", "Sicherheit"], ["/datenschutz", "Datenschutz"]],
    };
    case "download": return {
      marke: "Download", h1: ["Stundello laden."], satz: "Eine App, überall derselbe Stand: am Rechner und in der Hosentasche.",
      punkte: [
        ["Mac und Windows", "Stundello läuft als eigene App im Dock und in der Taskleiste, ohne Browser-Leiste.", "geraet"],
        ["iPhone und Android", "Die Apps für App Store und Google Play kommen bald. Bis dahin liegt Stundello über den Browser als App auf dem Home-Bildschirm.", "home"],
        ["Ein Konto", "Was du am Rechner planst, sieht dein Team sofort auf dem Handy.", "team"],
      ],
    };
    case "blog": return {
      marke: "Blog", h1: ["Wissen & Anleitungen."], satz: "Was Inhaber und Disponenten in der Gebäudereinigung wissen sollten: Lohn, Recht, Planung und Qualität.", punkte: [],
      liste: ARTICLES.slice(0, 6).map((a) => [a.title, a.text, `/blog/${a.slug}`]),
    };
    case "docs": return {
      marke: "Docs", h1: ["Wie können wir helfen?"], satz: `${DOC_GROUPS.reduce((n, g) => n + g.pages.length, 0)} Artikel in ${DOC_GROUPS.length} Kollektionen.`, zweite: ["/neu/faq", t("site.nav.faq")], punkte: [],
      liste: DOC_GROUPS.map((g) => [g.title, g.blurb, `/docs/kollektion/${g.id}`]),
    };
    case "login": return { marke: "", h1: [""], satz: "", punkte: [] };
    case "faq": return {
      marke: t("site.nav.faq"), h1: ["Fragen,", "kurz beantwortet."], satz: "Installation, Kosten, Nachweis und der Wechsel von einem anderen Tool.", zweite: ["/neu/kontakt", t("site.kontakt.h1")], punkte: [],
      fragen: [
        ["Was kostet Stundello?", `Der Start ist kostenlos. Plus kostet ${plus} je Mitarbeiter im Monat, Ultra ${ultra}. Die Einrichtung kostet nichts. Alle Preise netto.`],
        ["Wer zählt als Mitarbeiter?", "Nur wer im Einsatz arbeitet. Inhaber, Disposition und eingeladene Kunden zählen nie mit."],
        ["Muss ich erst eine Demo buchen?", "Nein. Du registrierst dich, legst deine Firma an und dein erster Einsatz läuft, ganz ohne Verkaufsgespräch."],
        ["Wie installiere ich die App?", "Du öffnest Stundello im Browser und legst sie auf den Startbildschirm. Die Versionen für App Store und Google Play sind in Vorbereitung."],
        ["Wird mein Standort dauerhaft überwacht?", "Nein. Der Standort wird nur in dem Moment erfasst, in dem du deine Schicht startest oder beendest."],
        ["Wo liegen meine Daten?", "Dateien und Exporte werden in Frankfurt am Main gespeichert, in der EU, unter DSGVO."],
        ["Ich nutze schon ein anderes Tool. Wie wechsle ich?", "Im Wechsel-Check schickst du uns deinen heutigen Plan, wir zeigen dir, wie er in Stundello aussieht, und richten die ersten Objekte mit dir ein. Kostenlos."],
      ],
    };
  }
}
