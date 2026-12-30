import { KONTAKT_MAIL, WHATSAPP_NUMMER } from "@/lib/kontakt";
import { STAFFEL_AB, TARIFE, einstieg, euro, proKopf, type TarifId } from "@/lib/tarif";

/** Inhalte der Unterseiten im neuen Stil (Entwurf, 30.12.2026). Bewusst wenig: je Seite ein Satz und wenige Punkte.
 *  Alle Texte stammen von den bisherigen Unterseiten. Wo es dort Schlüssel gibt (KI, Marktplatz, Preise, Kontakt, Funktionen), kommen sie in vier Sprachen;
 *  Reinigung, Unternehmen, Konnektoren, Sicherheit und Fragen sind dort nur deutsch geschrieben und stehen darum auch hier deutsch. */
export const UNTER = ["funktionen", "ki", "marktplatz", "reinigung", "preise", "unternehmen", "kontakt", "konnektoren", "sicherheit", "faq"] as const;
export type UnterName = (typeof UNTER)[number];
type T = (k: string, v?: Record<string, string | number>) => string;
type Paar = [string, string];
export type Unterseite = {
  marke: string; beta?: boolean; h1: [string, string?]; satz: string; zweite?: Paar; bild?: "heute" | "plan" | "team" | "objekte";
  titel?: string; punkte: Paar[];
  tarife?: { name: string; preis: string; je: string; text: string; vorn?: boolean }[];
  wege?: [string, string, string][];
  fragenTitel?: string; fragen?: Paar[];
};

export function unterseite(name: UnterName, t: T, lang = "de"): Unterseite {
  const paare = (...k: Paar[]): Paar[] => k.map(([a, b]) => [t(a), t(b)]);
  const plus = euro(proKopf("team") ?? 0), ultra = euro(proKopf("ultra") ?? 0);
  switch (name) {
    case "funktionen": return {
      marke: t("site.nav.funktionen"), h1: [t("site.fs.h")], satz: t("site.fs.plan.p"), bild: "heute", zweite: ["/neu/preise", t("site.nav.preise")],
      punkte: ["plan", "zeiten", "objekte", "kontrolle", "team", "rechnungen"].map((k) => [t(`site.fs.${k}`), t(`site.fs.${k}.p`)]),
    };
    case "ki": return {
      marke: "Nello", h1: [t("site.aven.h1")], satz: t("site.kx.lead"), bild: "plan", zweite: ["/neu/konnektoren", t("site.neu.k3.b")],
      titel: t("site.kq.h2"), punkte: paare(["site.kq.1t", "site.kq.1p"], ["site.kq.2t", "site.kq.2p"], ["site.kq.3t", "site.kq.3p"], ["site.kq.4t", "site.kq.4p"], ["site.kr.b1.h", "site.kr.b1.p"], ["site.kr.b2.h", "site.kr.b2.p"]),
    };
    case "marktplatz": return {
      marke: "Marktplatz", beta: true, h1: [t("site.mp.h"), t("site.mp.hp")], satz: t("site.mp.p"),
      titel: t("site.mp.ab.h"), punkte: [1, 2, 3, 4].map((i) => [t(`site.mp.ab.s${i}`), t(`site.mp.ab.s${i}p`)]),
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
      tarife: (["free", "team", "ultra"] as TarifId[]).map((id) => ({
        name: TARIFE[id].name, preis: euro(proKopf(id) ?? 0), je: id === "free" ? "kostenlos" : "je Mitarbeiter im Monat",
        text: lang === "de" ? TARIFE[id].claim : t(`site.tarif.${id}.claim`), vorn: id === "team",
      })),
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
