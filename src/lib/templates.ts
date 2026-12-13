/**
 * Vorlagen für Verträge und Angebote (13.12.2026, Stefan: „Verträge sogar
 * selbst Vorlagen anbieten, auch Angebote. Bearbeitbare Vorlagen mit der
 * AI."). Reine Logik ohne Speicher und ohne Modell: Texte mit Platzhaltern
 * ({{firma}}, {{kunde}} …), die Felder dazu und das Einsetzen.
 *
 * Jede Vorlage ist ein Ausgangspunkt, keine Rechtsberatung. Das steht in
 * `notice` und wird in der Oberfläche über dem Text gezeigt. Gesetzliche
 * Zahlen (Mindestlohn, Minijob-Grenze) stehen bewusst nicht fest im Text,
 * weil sie sich ändern.
 */

export type TemplateKind = "arbeitsvertrag" | "kundenvertrag" | "angebot";

export type TemplateField = {
  key: string;
  label: string;
  type: "text" | "date" | "money" | "number";
  placeholder?: string;
};

export type DocTemplate = {
  id: string;
  title: string;
  /** Kurzer Satz, wofür die Vorlage gedacht ist. */
  summary: string;
  kind: TemplateKind;
  /** Leistung, wenn daraus ein Kundenvertrag-Entwurf entstehen kann. */
  service?: "unterhalt" | "grund";
  fields: TemplateField[];
  body: string;
  notice: string;
};

export const TEMPLATE_NOTICE =
  "Diese Vorlage ist ein Ausgangspunkt und keine Rechtsberatung. Prüfe den Text vor der Verwendung, im Zweifel mit einer Fachperson (Steuerberatung, Lohnbüro oder Anwalt).";

const F = {
  firma: { key: "firma", label: "Firma", type: "text", placeholder: "Name deiner Firma" },
  firmaAdresse: { key: "firma_adresse", label: "Anschrift der Firma", type: "text", placeholder: "Straße, PLZ Ort" },
  mitarbeiter: { key: "mitarbeiter", label: "Mitarbeiter", type: "text", placeholder: "Vor- und Nachname" },
  mitarbeiterAdresse: { key: "mitarbeiter_adresse", label: "Anschrift Mitarbeiter", type: "text", placeholder: "Straße, PLZ Ort" },
  start: { key: "start", label: "Beginn", type: "date" },
  stundenlohn: { key: "stundenlohn", label: "Stundenlohn in Euro", type: "money", placeholder: "14,00" },
  stundenWoche: { key: "stunden_woche", label: "Stunden je Woche", type: "number", placeholder: "10" },
  objekt: { key: "objekt", label: "Objekt", type: "text", placeholder: "z. B. Praxis Dr. Sommer" },
  objektAdresse: { key: "objekt_adresse", label: "Anschrift des Objekts", type: "text", placeholder: "Straße, PLZ Ort" },
  urlaub: { key: "urlaub", label: "Urlaubstage im Jahr", type: "number", placeholder: "20" },
  kunde: { key: "kunde", label: "Kunde", type: "text", placeholder: "Name des Kunden" },
  kundeAdresse: { key: "kunde_adresse", label: "Anschrift des Kunden", type: "text", placeholder: "Straße, PLZ Ort" },
  turnus: { key: "turnus", label: "Turnus", type: "text", placeholder: "Mo bis Fr" },
  preis: { key: "preis", label: "Preis in Euro (netto)", type: "money", placeholder: "1.200,00" },
  kuendigung: { key: "kuendigung", label: "Kündigungsfrist in Monaten", type: "number", placeholder: "3" },
  flaeche: { key: "flaeche", label: "Fläche in m²", type: "number", placeholder: "350" },
  gueltig: { key: "gueltig_bis", label: "Angebot gültig bis", type: "date" },
  termin: { key: "termin", label: "Wunschtermin", type: "date" },
  datum: { key: "datum", label: "Datum", type: "date" },
} satisfies Record<string, TemplateField>;

const SIGN_EMPLOY = `


________________________________
Ort, Datum, {{firma}}


________________________________
Ort, Datum, {{mitarbeiter}}`;

const SIGN_CLIENT = `


________________________________
Ort, Datum, {{firma}}


________________________________
Ort, Datum, {{kunde}}`;

export const TEMPLATES: DocTemplate[] = [
  {
    id: "minijob",
    title: "Arbeitsvertrag Minijob",
    summary: "Geringfügige Beschäftigung in der Gebäudereinigung.",
    kind: "arbeitsvertrag",
    fields: [F.firma, F.firmaAdresse, F.mitarbeiter, F.mitarbeiterAdresse, F.start, F.stundenlohn, F.stundenWoche, F.objekt, F.urlaub],
    notice: TEMPLATE_NOTICE,
    body: `Zwischen {{firma}}, {{firma_adresse}} (Arbeitgeber)
und {{mitarbeiter}}, {{mitarbeiter_adresse}} (Arbeitnehmer)
wird folgender Arbeitsvertrag für eine geringfügige Beschäftigung (Minijob) geschlossen.

§ 1 Beginn und Tätigkeit
Das Arbeitsverhältnis beginnt am {{start}}. Der Arbeitnehmer wird als Reinigungskraft eingestellt, vorwiegend im Objekt {{objekt}}. Der Arbeitgeber kann ihm im Rahmen des Zumutbaren auch andere Objekte und gleichwertige Tätigkeiten zuweisen.

§ 2 Arbeitszeit
Die regelmäßige Arbeitszeit beträgt {{stunden_woche}} Stunden je Woche. Lage und Verteilung richten sich nach dem Einsatzplan des Arbeitgebers. Die Arbeitszeit wird in der App des Arbeitgebers erfasst.

§ 3 Vergütung
Der Arbeitnehmer erhält einen Stundenlohn von {{stundenlohn}} Euro brutto, mindestens jedoch den jeweils geltenden gesetzlichen Mindestlohn bzw. Branchenmindestlohn. Die Vergütung ist so bemessen, dass die jeweils geltende Verdienstgrenze für geringfügige Beschäftigungen nicht überschritten wird. Die Auszahlung erfolgt bis zum Ende des Folgemonats.

§ 4 Weitere Beschäftigungen
Der Arbeitnehmer versichert, dass er keine weiteren geringfügigen Beschäftigungen ausübt, und meldet jede weitere Beschäftigung unverzüglich, da sie die sozialversicherungsrechtliche Beurteilung ändern kann.

§ 5 Rentenversicherung
Der Arbeitnehmer wurde darauf hingewiesen, dass er sich von der Rentenversicherungspflicht befreien lassen kann. Ein Befreiungsantrag ist schriftlich beim Arbeitgeber zu stellen.

§ 6 Urlaub
Der Arbeitnehmer hat Anspruch auf {{urlaub}} Arbeitstage bezahlten Erholungsurlaub im Kalenderjahr, mindestens jedoch auf den gesetzlichen Mindesturlaub, anteilig nach seinen Arbeitstagen.

§ 7 Arbeitsunfähigkeit
Eine Arbeitsunfähigkeit ist dem Arbeitgeber unverzüglich mitzuteilen. Die Entgeltfortzahlung richtet sich nach dem Gesetz.

§ 8 Probezeit und Kündigung
Die ersten sechs Monate gelten als Probezeit mit einer Kündigungsfrist von zwei Wochen. Danach gelten die gesetzlichen Kündigungsfristen. Die Kündigung bedarf der Schriftform.

§ 9 Schlussbestimmungen
Änderungen und Ergänzungen dieses Vertrages bedürfen der Schriftform. Sollte eine Bestimmung unwirksam sein, bleibt der übrige Vertrag wirksam.${SIGN_EMPLOY}`,
  },
  {
    id: "teilzeit",
    title: "Arbeitsvertrag Teilzeit",
    summary: "Sozialversicherungspflichtige Teilzeit in der Gebäudereinigung.",
    kind: "arbeitsvertrag",
    fields: [F.firma, F.firmaAdresse, F.mitarbeiter, F.mitarbeiterAdresse, F.start, F.stundenlohn, F.stundenWoche, F.objekt, F.urlaub],
    notice: TEMPLATE_NOTICE,
    body: `Zwischen {{firma}}, {{firma_adresse}} (Arbeitgeber)
und {{mitarbeiter}}, {{mitarbeiter_adresse}} (Arbeitnehmer)
wird folgender Arbeitsvertrag in Teilzeit geschlossen.

§ 1 Beginn und Tätigkeit
Das Arbeitsverhältnis beginnt am {{start}} und wird auf unbestimmte Zeit geschlossen. Der Arbeitnehmer wird als Reinigungskraft eingestellt, vorwiegend im Objekt {{objekt}}. Der Arbeitgeber kann ihm im Rahmen des Zumutbaren auch andere Objekte und gleichwertige Tätigkeiten zuweisen.

§ 2 Arbeitszeit
Die regelmäßige wöchentliche Arbeitszeit beträgt {{stunden_woche}} Stunden. Lage und Verteilung richten sich nach dem Einsatzplan des Arbeitgebers, der rechtzeitig bekannt gegeben wird. Die Arbeitszeit wird in der App des Arbeitgebers erfasst.

§ 3 Vergütung
Der Arbeitnehmer erhält einen Stundenlohn von {{stundenlohn}} Euro brutto, mindestens jedoch den jeweils geltenden gesetzlichen Mindestlohn bzw. Branchenmindestlohn. Zuschläge für Nacht-, Sonn- und Feiertagsarbeit richten sich nach den Regelungen des Arbeitgebers bzw. dem anwendbaren Tarifvertrag. Die Auszahlung erfolgt bis zum Ende des Folgemonats auf ein vom Arbeitnehmer benanntes Konto.

§ 4 Urlaub
Der Arbeitnehmer hat Anspruch auf {{urlaub}} Arbeitstage bezahlten Erholungsurlaub im Kalenderjahr, mindestens jedoch auf den gesetzlichen Mindesturlaub, anteilig nach seinen Arbeitstagen.

§ 5 Arbeitsunfähigkeit
Eine Arbeitsunfähigkeit ist dem Arbeitgeber unverzüglich mitzuteilen. Die Entgeltfortzahlung richtet sich nach dem Gesetz.

§ 6 Verschwiegenheit und Schlüssel
Der Arbeitnehmer behandelt alles, was er in den Objekten der Kunden erfährt, vertraulich. Überlassene Schlüssel und Zugangsmittel sind sorgfältig aufzubewahren und bei Verlust sofort zu melden.

§ 7 Probezeit und Kündigung
Die ersten sechs Monate gelten als Probezeit mit einer Kündigungsfrist von zwei Wochen. Danach gelten die gesetzlichen Kündigungsfristen. Die Kündigung bedarf der Schriftform.

§ 8 Schlussbestimmungen
Änderungen und Ergänzungen dieses Vertrages bedürfen der Schriftform. Sollte eine Bestimmung unwirksam sein, bleibt der übrige Vertrag wirksam.${SIGN_EMPLOY}`,
  },
  {
    id: "reinigungsvertrag",
    title: "Reinigungsvertrag mit Kunde",
    summary: "Unterhaltsreinigung eines Objekts, monatlicher Festpreis.",
    kind: "kundenvertrag",
    service: "unterhalt",
    fields: [F.firma, F.firmaAdresse, F.kunde, F.kundeAdresse, F.objekt, F.objektAdresse, F.turnus, F.preis, F.start, F.kuendigung],
    notice: TEMPLATE_NOTICE,
    body: `Zwischen {{kunde}}, {{kunde_adresse}} (Auftraggeber)
und {{firma}}, {{firma_adresse}} (Auftragnehmer)
wird folgender Vertrag über die Unterhaltsreinigung geschlossen.

§ 1 Gegenstand
Der Auftragnehmer übernimmt die Unterhaltsreinigung des Objekts {{objekt}}, {{objekt_adresse}}. Umfang und Häufigkeit der Arbeiten ergeben sich aus dem Leistungsverzeichnis in der Anlage.

§ 2 Turnus und Ausführung
Die Reinigung erfolgt {{turnus}}. Der Auftragnehmer setzt geschultes Personal ein und stellt Reinigungsmittel und Geräte, soweit nichts anderes vereinbart ist. Strom und Wasser stellt der Auftraggeber.

§ 3 Vergütung
Die Vergütung beträgt {{preis}} Euro netto im Monat zuzüglich der gesetzlichen Umsatzsteuer. Die Rechnung wird monatlich gestellt und ist innerhalb von 14 Tagen ohne Abzug fällig. Zusätzliche Leistungen werden gesondert vereinbart und abgerechnet.

§ 4 Qualität und Beanstandungen
Beanstandungen teilt der Auftraggeber innerhalb von 24 Stunden mit. Der Auftragnehmer bessert berechtigte Mängel unverzüglich und kostenfrei nach.

§ 5 Schlüssel und Zugang
Überlassene Schlüssel werden in einer Liste quittiert. Der Auftragnehmer verwahrt sie sorgfältig und meldet einen Verlust sofort.

§ 6 Haftung und Versicherung
Der Auftragnehmer unterhält eine Betriebshaftpflichtversicherung. Schäden sind unverzüglich anzuzeigen.

§ 7 Laufzeit und Kündigung
Der Vertrag beginnt am {{start}} und läuft auf unbestimmte Zeit. Er kann von beiden Seiten mit einer Frist von {{kuendigung}} Monaten zum Monatsende gekündigt werden. Die Kündigung bedarf der Schriftform.

§ 8 Schlussbestimmungen
Änderungen und Ergänzungen bedürfen der Schriftform. Sollte eine Bestimmung unwirksam sein, bleibt der übrige Vertrag wirksam.${SIGN_CLIENT}`,
  },
  {
    id: "angebot-unterhalt",
    title: "Angebot Unterhaltsreinigung",
    summary: "Laufende Reinigung, Preis im Monat.",
    kind: "angebot",
    service: "unterhalt",
    fields: [F.firma, F.firmaAdresse, F.kunde, F.kundeAdresse, F.objekt, F.objektAdresse, F.flaeche, F.turnus, F.preis, F.start, F.gueltig, F.datum],
    notice: TEMPLATE_NOTICE,
    body: `{{firma}}, {{firma_adresse}}

An {{kunde}}, {{kunde_adresse}}

Datum: {{datum}}

Angebot Unterhaltsreinigung für {{objekt}}

Sehr geehrte Damen und Herren,

vielen Dank für Ihre Anfrage. Gern bieten wir Ihnen die regelmäßige Reinigung Ihres Objekts an.

1. Objekt
{{objekt}}, {{objekt_adresse}}, rund {{flaeche}} m² Reinigungsfläche.

2. Leistungen
Reinigung der Böden, Oberflächen, Sanitärbereiche und Küchen nach Leistungsverzeichnis, Leeren der Abfallbehälter, Auffüllen von Verbrauchsmaterial nach Absprache.

3. Turnus
{{turnus}}, Beginn ab {{start}} möglich.

4. Preis
{{preis}} Euro netto im Monat zuzüglich der gesetzlichen Umsatzsteuer. Reinigungsmittel und Geräte sind enthalten.

5. Gültigkeit
Dieses Angebot gilt bis {{gueltig_bis}}.

Wir freuen uns auf Ihre Rückmeldung und stehen für eine Besichtigung gern zur Verfügung.

Mit freundlichen Grüßen
{{firma}}`,
  },
  {
    id: "angebot-grund",
    title: "Angebot Grundreinigung",
    summary: "Einmalige, gründliche Reinigung zum Festpreis.",
    kind: "angebot",
    service: "grund",
    fields: [F.firma, F.firmaAdresse, F.kunde, F.kundeAdresse, F.objekt, F.objektAdresse, F.flaeche, F.termin, F.preis, F.gueltig, F.datum],
    notice: TEMPLATE_NOTICE,
    body: `{{firma}}, {{firma_adresse}}

An {{kunde}}, {{kunde_adresse}}

Datum: {{datum}}

Angebot Grundreinigung für {{objekt}}

Sehr geehrte Damen und Herren,

vielen Dank für Ihre Anfrage. Gern bieten wir Ihnen die einmalige Grundreinigung Ihres Objekts an.

1. Objekt
{{objekt}}, {{objekt_adresse}}, rund {{flaeche}} m².

2. Leistungen
Gründliche Reinigung aller Böden mit Entfernung alter Pflegefilme und anschließender Neubeschichtung, wo nötig, Reinigung von Heizkörpern, Türen, Zargen, Lichtschaltern und Fensterbänken, Sanitärbereiche mit Entkalkung.

3. Termin
Ausführung am {{termin}} oder nach Absprache.

4. Preis
{{preis}} Euro netto als Festpreis zuzüglich der gesetzlichen Umsatzsteuer. Reinigungsmittel, Maschinen und Anfahrt sind enthalten. Die Rechnung wird nach Abnahme gestellt.

5. Gültigkeit
Dieses Angebot gilt bis {{gueltig_bis}}.

Wir freuen uns auf Ihre Rückmeldung.

Mit freundlichen Grüßen
{{firma}}`,
  },
];

export function templateById(id: string): DocTemplate | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

/** ISO-Datum (YYYY-MM-DD) als deutsches Datum, sonst unverändert. */
export function dateWord(v: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim());
  return m ? `${m[3]}.${m[2]}.${m[1]}` : v.trim();
}

/** Platzhalter einsetzen; leere Felder bleiben als Lücke zum Ausfüllen. */
export function fillTemplate(body: string, values: Record<string, string>, fields: TemplateField[] = []): string {
  const types = new Map(fields.map((f) => [f.key, f.type]));
  return body.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, key: string) => {
    const raw = (values[key] || "").trim();
    if (!raw) return "________";
    return types.get(key) === "date" ? dateWord(raw) : raw;
  });
}

/** Werte, die aus Firma und Objekt schon bekannt sind. */
export function prefillValues(
  t: DocTemplate,
  ctx: { company?: string; site?: { name: string; address?: string } | null; today?: string },
): Record<string, string> {
  const today = ctx.today || new Date().toISOString().slice(0, 10);
  const in30 = new Date(Date.parse(`${today}T12:00:00Z`) + 30 * 86_400_000).toISOString().slice(0, 10);
  const out: Record<string, string> = {};
  for (const f of t.fields) {
    if (f.key === "firma" && ctx.company) out.firma = ctx.company;
    if (f.key === "objekt" && ctx.site?.name) out.objekt = ctx.site.name;
    if (f.key === "objekt_adresse" && ctx.site?.address) out.objekt_adresse = ctx.site.address;
    if (f.key === "datum") out.datum = today;
    if (f.key === "gueltig_bis") out.gueltig_bis = in30;
    if (f.key === "kuendigung") out.kuendigung = "3";
    if (f.key === "turnus") out.turnus = "Mo bis Fr";
    if (f.key === "urlaub") out.urlaub = "20";
  }
  return out;
}

/** Deutschen Betrag („1.200,50", „1200.5 €") als Zahl lesen. */
export function parseEuro(v: string | undefined): number | undefined {
  if (!v) return undefined;
  let s = v.replace(/[^\d.,]/g, "");
  if (!s) return undefined;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : undefined;
}

/** Dateiname ohne Sonderzeichen. */
export function fileSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/ä/g, "ae")
      .replace(/ö/g, "oe")
      .replace(/ü/g, "ue")
      .replace(/ß/g, "ss")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "dokument"
  );
}

/** Gespeichertes Dokument aus einer Vorlage (je Konto). */
export type SavedDoc = {
  id: string;
  userEmail: string;
  templateId: string;
  title: string;
  text: string;
  values: Record<string, string>;
  /** Entwurf eines Kundenvertrags, der beim Speichern mit angelegt wurde. */
  contractId?: string;
  createdAt: string;
  updatedAt?: string;
};
