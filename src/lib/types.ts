import { holidaysOf } from "./holidays";
export type GeoPoint = {
  lat: number;
  lng: number;
  /** gemessene Genauigkeit in Metern (wird mitgespeichert, nichts vorgetäuscht) */
  accuracy?: number;
  /** Das Gerät meldet einen künstlich gesetzten Standort (iPhone). */
  simulated?: boolean;
  at: string; // ISO
};

export type UserRole = "solo" | "lead";

/** Rolle INNERHALB einer Firma: Mitarbeiter, Auftraggeber (Client) oder
 *  Admin (Mitwirkende auf Ebene des Inhabers — nur der Inhaber vergibt sie). */
export type MemberRole = "worker" | "client" | "admin";

/**
 * Herkunft eines Kontos bzw. Beitritts (Lead-Messung, gleiches Muster
 * wie forma-si.de/Myulo): Verweis-Adresse, erste aufgerufene Seite und
 * die Kampagnen-Parameter des ersten Besuchs. Wird bei der Registrierung
 * und beim Einladungs-Beitritt mitgespeichert und ist für den Firmen-
 * Admin je Mitglied sichtbar. Alle Felder dürfen leer sein (direkter
 * Aufruf ohne Verweis/Kampagne) — dann gilt ehrlich „direkt/unbekannt".
 */
export type Source = {
  referrer: string;
  landing: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  /** Website-Seite, deren Knopf in die Registrierung führte (?von=…). */
  cta?: string;
};

/** Ein Arbeitgeber eines Kontos, solange er nicht der gewählte ist. */
export type Workplace = {
  companyId: string;
  /** Eigene Firma (Inhaber). */
  own?: boolean;
  joinedAt: string;
  role?: UserRole;
  memberRole?: MemberRole;
  vacationDays?: number;
  /** Rest aus dem Vorjahr, von der Leitung übernommen (lib/vacation.ts). */
  vacationCarry?: { year: number; days: number };
  qualifications?: string[];
  payroll?: PayrollProfile;
  startDate?: string;
  weeklyHours?: number;
};

/** Die wählbaren Farbwelten der Profilkarte (wie `CardLook` in der iPhone-App). */
export const CARD_LOOKS = ["himmel", "lagune", "flieder", "koralle", "wiese", "abend"] as const;
export type CardLook = (typeof CARD_LOOKS)[number];

export type StoredUser = {
  id: string;
  /** Session-Epoche (Abmelde-Widerruf): wird beim Abmelden erhöht. */
  sessionEpoch?: number;
  /** Vom Betreiber gesperrt (lib/betreiber-daten): keine Sitzung, kein Code, keine KI-Verbindung gilt mehr. */
  blockedAt?: string;
  /** Live-Standort während der Schicht teilen (Opt-in, Standard AUS). */
  liveLocationOptIn?: boolean;
  /** Wer meinen Standort in der Schicht sieht (lib/location-visibility):
   *  „team" | „admin" | „none". Fehlt = Firmen-Voreinstellung. Nur die
   *  Person selbst ändert das (Team-Paket, 13.12.2026). */
  locationVisibility?: "team" | "admin" | "none";
  /** Zeitpunkt der letzten eigenen Änderung der Sichtbarkeit. */
  locationVisibilityAt?: string;
  name: string;
  email: string;
  /** Optional seit dem passwortlosen Zugang (11.12.2026) — Altbestand behält seinen Hash, neue Konten haben keinen. */
  passwordHash?: string;
  role: UserRole;
  /**
   * Profilbild aus dem Social-Login (Google liefert eine Bild-URL;
   * Apple liefert keins). Wird bei der Anmeldung übernommen und im
   * Profil/Mitgliederlisten angezeigt. Fehlt es, gilt der Name.
   */
  avatarUrl?: string;
  /** Selbst gestalteter Avatar (lib/avatar/make), zum Weiterbauen. */
  avatarMake?: Record<string, string>;
  /** Das aktuelle Bild ist der gestaltete Avatar und kein Foto. */
  avatarDrawn?: boolean;
  /** Letzte Änderung des eigenen Namens (ISO), siehe lib/name-wait.ts. */
  nameChangedAt?: string;
  /** Der erste Avatar aus dem Namen wurde schon einmal gesetzt (lib/avatar/byname). Wer sein Bild danach entfernt, bleibt bei Buchstaben. */
  avatarAuto?: boolean;
  /** Anbieter, über den dieses Konto angelegt/angemeldet wurde (Social Login). */
  oauthProvider?: "google" | "apple";
  /** Verweis auf die Apple-Anmeldung der iPhone-App (lib/apple-app), zum Widerrufen beim Löschen. */
  appleKey?: string;
  /**
   * Herkunft bei der Registrierung (siehe Source). Fehlt sie, wird sie
   * beim ersten Einladungs-Beitritt nachgetragen, wenn der Beitritt
   * eine Herkunft mitbringt.
   */
  source?: Source;
  /** Start-Gutschein, mit dem dieses Konto kam (lib/gutschein.ts). Geht beim Anlegen der Firma auf sie über, auch wenn das in der App passiert. */
  gutschein?: { code: string; seit: string };
  /** Hat ein Marktplatz-Profil und braucht keine Firma (lib/market.ts). */
  freelance?: boolean;
  /** Firma, der dieser Nutzer beigetreten ist (Beitritt per Einladungs-Code). */
  companyId?: string;
  /** Weitere Arbeitgeber (lib/employers); der gewählte steht oben am Konto. */
  memberships?: Workplace[];
  /** Erster Arbeitgeber: ihm gehören alte Einsätze und Zeiten ohne companyId. */
  homeCompanyId?: string;
  /** Von wann bis wann Zeiten ohne companyId zum ersten Arbeitgeber gehören. Davor und danach hat die Person für sich gearbeitet. */
  homeSince?: string;
  homeUntil?: string;
  /** Seit wann der gewählte Arbeitsplatz gilt. */
  workplaceSince?: string;
  /** Nur im Speicher: Konto aus Sicht dieser Firma gelesen (wird nie gespeichert). */
  asCompany?: string;
  /**
   * Rolle in der beigetretenen Firma. Fehlt das Feld, gilt „worker".
   * Clients sehen nur ihre Objekte + Kontrollen (eigene Shell).
   */
  memberRole?: MemberRole;
  /** Urlaubsanspruch in Tagen pro Jahr (vom Admin setzbar; Standard 30). */
  vacationDays?: number;
  /** Rest aus dem Vorjahr, von der Leitung übernommen (lib/vacation.ts). */
  vacationCarry?: { year: number; days: number };
  /**
   * Qualifikationen / Bereiche (Bündel 8): Freitext-Schlagworte des
   * Admins (z. B. „Fenster", „Büro", Objekt-Namen) — Grundlage für die
   * Vertretungs-Vorschläge bei Abwesenheit. Fehlt = keine hinterlegt.
   */
  qualifications?: string[];
  /**
   * Lohn-Stammdaten (Bündel 8): reine Datenfelder für den Lohn-Export
   * (Stundenlohn, Beschäftigungsart) — keine Steuer-/Rechtsaussage,
   * die Auswertung macht das Lohnbüro.
   */
  payroll?: PayrollProfile;
  /**
   * Mitarbeiter-Zugang (Bündel 3, Pland-Muster): kurze, menschenlesbare
   * Identifikationsnummer, mit der sich der Mitarbeiter statt der
   * E-Mail einloggen kann. Wird beim Anlegen durch den Admin vergeben.
   */
  loginId?: string;
  /** Hash des vorläufigen Passworts (Einmal-Zugang, vom Admin vergeben). */
  tempPasswordHash?: string;
  /** Ablauf des vorläufigen Passworts (ISO) — danach ist es wertlos. */
  tempPasswordExpiresAt?: string;
  /**
   * true = Konto vom Admin angelegt/zurückgesetzt: Beim nächsten Login
   * muss ein eigenes Passwort vergeben werden, vorher geht nichts.
   */
  mustSetPassword?: boolean;
  /** Letzte erfolgreiche Anmeldung (Code-Login) — Zugangs-Stand. */
  lastLoginAt?: string;
  /** Hat die Person erlaubt, dass Nello ihre Fragen an das Sprachmodell schickt? Zeitpunkt der Zustimmung. */
  aiConsentAt?: string;
  /** Wann die Einladungs-Mail zuletzt rausging (Admin-Anlage). */
  invitedAt?: string;
  /** Objekt, aus dessen Akte die Leitung eingeladen hat, bis zur ersten Anmeldung. */
  invitedSite?: string;
  /** Daten-Übernahme: Telefon, Eintritt, Vertragsstunden (Stammdaten). */
  phone?: string;
  startDate?: string;
  weeklyHours?: number;
  /** Selbst gepflegt im eigenen Profil (15.12.2026): Anschrift und Notfall-Kontakt. */
  street?: string;
  zip?: string;
  city?: string;
  emergencyName?: string;
  emergencyPhone?: string;
  /** Ein Satz über sich, steht auf der Profilkarte (alle in der Firma sehen ihn). */
  about?: string;
  /** Farbwelt der eigenen Karte (CARD_LOOKS), alle in der Firma sehen sie. */
  cardLook?: CardLook;
  /** Eigene Ordnung von „Heute" (lib/home-layout), je Sicht. */
  home?: import("./home-layout").HomeLayouts;
  /** Aus einer Daten-Übernahme angelegt (Charge) — „importiert, noch nicht eingeladen", bis invitedAt gesetzt ist. */
  importBatchId?: string;
  createdAt: string;
};

/**
 * War die Person schon einmal selbst da? Wer sich selbst registriert hat, war es immer: nur wer von der Leitung angelegt oder importiert
 * wurde, wartet auf die erste Anmeldung. Ohne diese Regel standen Registrierte ohne `lastLoginAt` dauerhaft unter „Eingeladen".
 */
export const warDa = (u: Pick<StoredUser, "lastLoginAt" | "invitedAt" | "importBatchId">): boolean =>
  Boolean(u.lastLoginAt) || (!u.invitedAt && !u.importBatchId);

/* ── Firmenbereich ─────────────────────────────────────────────────────── */

/** Ein Einsatzort mit erlaubtem Start-Radius (vom Admin gesetzt). */
export type JobSite = {
  id: string;
  /** Name des Orts — wird gegen das Schicht-Label (Ort/Kunde) abgeglichen. */
  name: string;
  /** Wann angelegt: frische Objekte stehen bei „Heute", auch ohne Schicht. */
  addedAt?: string;
  /** Adresse des Objekts (Bündel 11) — wird an Starten und in der
      Live-Übersicht mit angezeigt. Fehlt = nur Koordinaten. Wird aus
      den strukturierten Teilen (street/zip/city) zusammengesetzt,
      sobald der Admin sie pflegt (Stefan, 12.12.2026, 14:15 Uhr:
      Objekt-Adresse VOLLSTÄNDIG — Straße, PLZ, Ort). */
  address?: string;
  /** Straße + Hausnummer des Objekts (strukturiert, Admin-Pflege). */
  street?: string;
  /** Postleitzahl des Objekts (strukturiert, Admin-Pflege). */
  zip?: string;
  /** Ort des Objekts (strukturiert, Admin-Pflege). */
  city?: string;
  lat: number;
  lng: number;
  /** Punkt von der Leitung am Objekt gesetzt („Hier bin ich"): gilt als genau, auch ohne Straße (lib/startgate). */
  pinned?: boolean;
  /** Radius in Metern, innerhalb dessen ein Start als „am Einsatzort" gilt. */
  radiusM: number;
  /**
   * Auftraggeber (Client) dieses Objekts: Nur dieser Client (und der
   * Admin) sehen die Kontroll-Historie des Objekts.
   */
  clientEmail?: string;
  /** Kunde/Auftraggeber dieses Objekts (Daten-Übernahme, lib/customers). */
  customerId?: string;
  /** Bereiche des Objekts mit ihrer Checkliste (Daten-Übernahme). */
  areas?: { label: string; icon: string; checklist?: string[] }[];
  /** Aus einer Daten-Übernahme angelegt (Charge). */
  importBatchId?: string;
  /** Leitung am Objekt: Adressen von Inhaberin oder Admins, die hier Ansprechperson sind. Nur Zuordnung, kein Recht (lib/site-leads). */
  leads?: string[];
};

/** Standard-Radius für neue Einsatzorte, solange der Admin nichts anderes setzt. */
export const DEFAULT_SITE_RADIUS_M = 200;

export type Company = {
  id: string;
  name: string;
  /** E-Mail des Admins, der die Firma angelegt hat (Inhaber). */
  ownerEmail: string;
  /** Einladungs-Code zum Teilen — Beitritt ordnet der Firma zu. */
  inviteCode: string;
  /** Eigene Namen für Chat-Gruppen (room:… → Name), z. B. je Projekt. */
  roomNames?: Record<string, string>;
  /**
   * Arbeitstage der Firma (0 = Montag … 6 = Sonntag), vom Admin gesetzt.
   * Fehlt das Feld, gelten Mo–Fr als Arbeitstage.
   */
  workdays?: number[];
  /** Krankenschein verlangt ab dem N-ten Krankheitstag (1 = immer, 0 oder fehlt = nie). Setzt die Leitung. */
  sickNoteFromDay?: number;
  /** Einsatzorte mit Start-Radius (Standort-Alarm), vom Admin gepflegt. */
  sites?: JobSite[];
  /** Planungs-Einstellungen (Integrationsplan): Ruhezeit, Wochen-Cap, Fehlzeiten-Modus, Rundung. */
  planning?: PlanningSettings;
  /** Land und Bundesland oder Kanton: Feiertage, Pausen, Regeln (lib/region.ts). */
  region?: import("./region").Region;
  /** Branche aus dem Anlege-Ablauf (Typeform-Sheet, 11.12.2026) — optional. */
  demo?: boolean;
  /** Standort beim Schichtstart für Angestellte verlangen. Fehlt der Wert, gilt die Pflicht (Stefan, 22.12.2026). */
  locationRequired?: boolean;
  /** „Start erst nach Unterschrift" (J4, lib/anstellung `startSperre`). Fehlt = aus. */
  startNachUnterschrift?: boolean;
  /** Wo eine Schicht starten darf: nur am Objekt, bis 1 km (Standard) oder überall (lib/startgate, Stefan 29.12.2026). */
  startRule?: "objekt" | "km";
  /** Angestellte dürfen auch ohne geplanten Einsatz starten. Standard: nein, nur was die Leitung geplant hat (Stefan, 02.01.2027). */
  startFree?: boolean;
  industry?: string;
  /** Teamgröße aus dem Anlege-Ablauf — optional. */
  teamSize?: string;
  /** Firmen-Logo (Data-URL, kleingerechnet) — Header-Kreis + Berichte. */
  logoUrl?: string;
  /** Automationen der Firma (Masterplan Phase E) — Fehlen = Standardwerte. */
  automations?: AutomationSettings;
  /** Zuschlags-Regeln für den Lohn-Export (Bündel 8) — Fehlen = Standardwerte. */
  payroll?: PayrollSettings;
  /**
   * E-Mails, die als Client (Auftraggeber) eingeladen wurden: Tritt eine
   * dieser Adressen der Firma bei, bekommt sie die Client-Rolle.
   */
  clientEmails?: string[];
  /**
   * Adressen, deren Zugang die Leitung beendet hat (Konten-Prüfung, 22.12.2026): Mit dem Firmen-Code
   * oder einem offenen Link kommen sie nicht zurück, erst mit einer neuen Einladung an genau ihre Adresse.
   */
  removedEmails?: string[];
  /**
   * Rangliste der Gamification sichtbar? Firmen-Einstellung (Admin),
   * Standard AUS — Fortschritt ist persönlich, kein Zwangs-Ranking
   * (positiver Ton, Stefan 11.12.2026).
   */
  leaderboardEnabled?: boolean;
  /** Voreinstellung der Standort-Sichtbarkeit für Mitglieder ohne eigene
   *  Wahl (Team-Paket, 13.12.2026) — die persönliche Wahl geht vor. */
  defaultLocationVisibility?: "team" | "admin" | "none";
  /** Zeitpunkt des letzten vollständigen Demo-Seeds (nur Demo-Firma) —
      Schnellpfad in lib/demo.ts, damit der Demo-Start nicht bei jedem
      Aufruf den ganzen Seed-Scan bezahlt. */
  demoSeededAt?: string;
  /** Aktiver Tarif der Firma (lib/tarif.ts) — Fehlen = Free. */
  tarif?: "free" | "team" | "ultra";
  /** Seit wann der aktuelle Tarif läuft (ISO). */
  tarifSeit?: string;
  /** Hatte die Firma schon einmal Ultra? (Neukunden-Aktion nur beim ersten Mal) */
  ultraJemals?: boolean;
  /** Beim ersten Ultra-Wechsel gesicherter Neukunden-Rabatt in Prozent. */
  ultraRabattProzent?: number;
  /** Start-Gutschein (lib/tarif.ts, START_GUTSCHEIN): gemerkt, bis er mit dem ersten Abo eingelöst ist. */
  gutschein?: { code: string; seit: string; eingeloest?: string };
  /** Wunsch-Garantie (lib/garantie.ts): freiwillig, einmalig bezahlt, endet von selbst. `belege` sind verbuchte Kassen-Vorgänge. */
  garantie?: { seit: string; bis: string; belege?: string[]; hinweisAm?: string };
  /** Stripe-Abo (lib/billing.ts). Fehlt, solange nichts über Stripe gebucht ist. */
  billing?: { customerId?: string; subscriptionId?: string; status?: string; seats?: number; interval?: "month" | "year"; endsAt?: string };
  /** Abo über den App Store (lib/appstore.ts). `ended` heißt: abgelaufen, erstattet oder widerrufen. */
  appstore?: { originalTransactionId: string; productId: string; interval: "month" | "year"; seats: number; expiresAt: string; environment: string; updatedAt: string; ended?: string };
  /** Kündigung des Abos (Recht/Lebenszyklus, 11.12.2026): Zeitpunkt der
      Kündigung in der App + Wirksamkeitsdatum (Frist: Monatsende).
      Gesetzt = gekündigt; die Daten bleiben erhalten (Aufbewahrung). */
  cancelledAt?: string;
  cancelEffectiveAt?: string;
  createdAt: string;
};

/**
 * Automationen (Phase E): Erinnerungen und Auto-Berichte als Schalter.
 * Alles bleibt ehrlich: „shiftReminder" zeigt den Hinweis in der App
 * (kein Push), „weeklyReport" erlaubt den Freitags-Wochenbericht,
 * „invoiceReminder" zeigt dem Admin offene Rechnungen als Hinweis —
 * an Kunden geht nie etwas ohne ausdrückliche Freigabe raus.
 */
export type AutomationSettings = {
  /** Hinweis, wenn ein geplanter Start >10 Min. vorbei ist und niemand im Einsatz hat. */
  shiftReminder: boolean;
  /** Wochenbericht (freitags) per Mail an Mitarbeiter + Admin. */
  weeklyReport: boolean;
  /** Hinweis an den Admin bei lange offenen Rechnungen (nie automatisch an Kunden). */
  invoiceReminder: boolean;
  /** Nachträge prüft die KI; passt alles zum Plan, gibt sie selbst frei. */
  correctionAutoCheck: boolean;
  /** Ausfall durch Krankheit: aus, Ersatz vorschlagen (ab Plus), selbst umplanen (Ultra). */
  sickMode: SickMode;
  /** Donnerstags die nächste Woche von selbst planen (Ultra). */
  weekPlan: boolean;
};
export type SickMode = "aus" | "vorschlag" | "auto";

/** Standardwerte, solange der Admin nichts anderes eingestellt hat. */
export const DEFAULT_AUTOMATIONS: AutomationSettings = {
  shiftReminder: true,
  weeklyReport: true,
  invoiceReminder: false,
  correctionAutoCheck: true,
  // Vorschlagen bucht nichts. Automatisch gibt es nur, wenn die Leitung es ausdrücklich wählt.
  sickMode: "vorschlag",
  weekPlan: false,
};

/** Wirksame Automationen einer Firma (mit Standards aufgefüllt). */
export function companyAutomations(
  company: { automations?: AutomationSettings } | null | undefined,
): AutomationSettings {
  const a = company?.automations;
  return {
    shiftReminder: typeof a?.shiftReminder === "boolean" ? a.shiftReminder : DEFAULT_AUTOMATIONS.shiftReminder,
    weeklyReport: typeof a?.weeklyReport === "boolean" ? a.weeklyReport : DEFAULT_AUTOMATIONS.weeklyReport,
    invoiceReminder:
      typeof a?.invoiceReminder === "boolean" ? a.invoiceReminder : DEFAULT_AUTOMATIONS.invoiceReminder,
    correctionAutoCheck:
      typeof a?.correctionAutoCheck === "boolean" ? a.correctionAutoCheck : DEFAULT_AUTOMATIONS.correctionAutoCheck,
    sickMode: a?.sickMode === "aus" || a?.sickMode === "auto" || a?.sickMode === "vorschlag" ? a.sickMode : DEFAULT_AUTOMATIONS.sickMode,
    weekPlan: a?.weekPlan === true,
  };
}

/** Rolle, die ein Einladungslink verleiht: Mitarbeiter, Client (Auftraggeber)
 *  oder Admin. Admin-Einladungen sind immer an GENAU eine E-Mail gebunden
 *  und nur einmal einlösbar (siehe lib/invites.ts). */
export type InviteRole = "worker" | "client" | "admin";

/* ── Bündel 8: Lohn-Export mit Zuschlägen ─────────────────────────────── */

/**
 * Lohn-Stammdaten je Mitarbeiter — nur Datenfelder für den Export ans
 * Lohnbüro (Stundenlohn in €, Beschäftigungsart als Freitext wie
 * „geringfügig" / „sozialversicherungspflichtig"). Keine Berechnung
 * von Steuern/Abgaben in der App.
 */
export type PayrollProfile = {
  hourlyRate?: number;
  /** Frühere und künftige Sätze mit Datum (lib/wage-terms.ts). Fehlt = immer hourlyRate. */
  rates?: { from: string; rate: number }[];
  employmentKind?: string;
  note?: string;
};

/**
 * Zuschlags-Regeln je Firma (Bündel 8): Prozentsätze für Nacht-,
 * Sonntags- und Feiertagsarbeit + das Nacht-Zeitfenster. Die Regeln
 * sind reine Firmen-Einstellung; ob ein Zuschlag rechtlich geschuldet
 * ist, prüft das Lohnbüro — die App schlüsselt nur die Zeiten auf.
 */
export type PayrollSettings = {
  nightPct: number;
  sundayPct: number;
  holidayPct: number;
  /** Nacht-Fenster als „HH:MM" (lokale Zeit), darf über Mitternacht laufen. */
  nightFrom: string;
  nightTo: string;
  /**
   * Frühschicht-Zuschlag (Stefan, 30.12.2026, 14:19). 0 = aus. Im Früh-Fenster zählt nur dieser Zuschlag,
   * nicht zusätzlich der Nachtzuschlag: eine Minute wird nie doppelt als Nacht und Früh gerechnet.
   */
  earlyPct: number;
  earlyFrom: string;
  earlyTo: string;
};

/** Standard-Zuschläge, solange die Firma nichts anderes eingestellt hat. */
export const DEFAULT_PAYROLL: PayrollSettings = {
  nightPct: 25,
  sundayPct: 50,
  holidayPct: 100,
  nightFrom: "20:00",
  nightTo: "06:00",
  earlyPct: 0,
  earlyFrom: "04:00",
  earlyTo: "06:00",
};

/** Wirksame Zuschlags-Regeln einer Firma (mit Standards aufgefüllt). */
export function companyPayroll(
  company: { payroll?: PayrollSettings } | null | undefined,
): PayrollSettings {
  const p = company?.payroll;
  const pct = (v: unknown, fallback: number) =>
    typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1000 ? v : fallback;
  const time = (v: unknown, fallback: string) =>
    typeof v === "string" && /^\d{2}:\d{2}$/.test(v) ? v : fallback;
  return {
    nightPct: pct(p?.nightPct, DEFAULT_PAYROLL.nightPct),
    sundayPct: pct(p?.sundayPct, DEFAULT_PAYROLL.sundayPct),
    holidayPct: pct(p?.holidayPct, DEFAULT_PAYROLL.holidayPct),
    nightFrom: time(p?.nightFrom, DEFAULT_PAYROLL.nightFrom),
    nightTo: time(p?.nightTo, DEFAULT_PAYROLL.nightTo),
    earlyPct: pct(p?.earlyPct, DEFAULT_PAYROLL.earlyPct),
    earlyFrom: time(p?.earlyFrom, DEFAULT_PAYROLL.earlyFrom),
    earlyTo: time(p?.earlyTo, DEFAULT_PAYROLL.earlyTo),
  };
}

/**
 * Teilbarer Einladungslink (Token in der URL): Der Admin erstellt ihn,
 * die eingeladene Person öffnet `/einladung/<token>` und tritt damit
 * direkt der richtigen Firma in der richtigen Rolle bei — ohne Code
 * einzutippen oder eine Firma zu suchen. Links laufen ab (Standard
 * 14 Tage) und lassen sich jederzeit widerrufen; Mehrfachnutzung ist
 * möglich (Team-Link), jeder Beitritt wird in `usedBy` festgehalten.
 */
/* ── Anstellung beim Einladen (J1, 30.12.2026) ─────────────────────────
   Lohn- und Vertragsinhalt: nie an ein Sprachmodell. */
export type AnstellungArt = "minijob" | "teilzeit" | "vollzeit" | "werkstudent" | "selbststaendig";
export type Anstellung = {
  art: AnstellungArt;
  stundenJeWoche?: number;
  stundenlohn?: number;
  /** YYYY-MM-DD */
  beginn?: string;
  befristet: boolean;
  befristetBis?: string;
  /** Unterlagen, die die Leitung verlangt (frei benannt). */
  unterlagen: string[];
  vonEmail: string;
  vonName: string;
  at: string;
};

export type CompanyInvite = {
  id: string;
  companyId: string;
  /** Das geheime Token aus der URL (base64url, 32 Zeichen). */
  token: string;
  role: InviteRole;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  expiresAt: string;
  revokedAt?: string;
  /** Adresse, an die die Einladung ging (nur bei Einladung per E-Mail).
   *  Damit findet die App offene Einladungen eines Kontos von selbst. */
  invitedEmail?: string;
  /** Objekt, in dem die Einladung verschickt wurde. */
  site?: string;
  /** Letzter Versuch, die Einladung per Mail zu schicken (Team-Paket). */
  lastSentAt?: string;
  /** Ging die letzte Einladungs-Mail wirklich raus? */
  mailSent?: boolean;
  usedBy: { email: string; name: string; at: string; source?: Source }[];
};

/** Lebenszustand eines Einladungslinks. */
export type InviteStatus = "ok" | "notfound" | "expired" | "revoked";

export function inviteStatus(invite: CompanyInvite | null | undefined, now = Date.now()): InviteStatus {
  if (!invite) return "notfound";
  if (invite.revokedAt) return "revoked";
  if (new Date(invite.expiresAt).getTime() <= now) return "expired";
  return "ok";
}

/** Standard-Arbeitstage, solange der Admin nichts anderes gesetzt hat. */
export const DEFAULT_WORKDAYS = [0, 1, 2, 3, 4];

export function companyWorkdays(company: { workdays?: number[] } | null | undefined): number[] {
  const days = (company?.workdays || []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  return days.length ? [...new Set(days)].sort((a, b) => a - b) : [...DEFAULT_WORKDAYS];
}

/* ── Aufgaben mit Bereichen ────────────────────────────────────────────── */

/** Raum aus „Räume nach Priorität": index 0 ist A. */
export type TaskRoom = { id: string; name: string; index: number };

export type TaskArea = {
  id: string;
  label: string;
  /** Schlüssel aus der kuratierten Icon-Auswahl (lib/taskicons.tsx). */
  icon: string;
  done: boolean;
  doneAt?: string;
  /** Optionales Foto zum Bereich (Blob-URL oder Data-URL im Vorschau-Modus). */
  photoUrl?: string;
  note?: string;
  /** Wer den Bereich abgehakt hat (Anzeigename, serverseitig gesetzt). */
  doneBy?: string;
  /** Priorität des Bereichs (Stefan, 15.12.2026): „hoch" = zuerst, z. B. Toiletten vor dem Boden. */
  priority?: "hoch" | "normal";
  /** Anweisung der Leitung zu diesem Bereich, z. B. „Hinten rechts besonders gründlich". */
  hint?: string;
  /** Alle Fotos zu diesem Bereich (Bereichs-Sheet, 13.12.2026), neueste zuletzt. */
  photos?: AreaPhoto[];
  /** Notizen zu diesem Bereich, neueste zuletzt. */
  notes?: AreaNote[];
  /** Erkannter Raum mit seiner Priorität, wird beim Lesen ergänzt (lib/task-rooms), nie gespeichert. */
  room?: TaskRoom;
};

/** Foto an einem Bereich: wer, wann, wozu. Serverseitig gespeichert. */
export type AreaPhoto = {
  id: string;
  url: string;
  /** kontrolle = während der Arbeit · nachweis = beim Erledigen · schaden = mit Meldung · soll = Soll-Zustand vom Admin */
  kind: "kontrolle" | "nachweis" | "schaden" | "soll";
  by: string;
  byEmail: string;
  at: string;
  note?: string;
  /** Offline erfasst: `at` ist die Geräte-Zeit. */
  offline?: boolean;
};

export type AreaNoteKind = "hinweis" | "schaden" | "uebergabe" | "frage";

export type AreaNote = {
  id: string;
  kind: AreaNoteKind;
  text: string;
  photoUrl?: string;
  by: string;
  byEmail: string;
  at: string;
  editedAt?: string;
  offline?: boolean;
};

/** Gemeldetes Problem an einer Aufgabe (Stefan, 13.12.2026): „Seife
 *  leer“, „Raum abgeschlossen“ — geht als Benachrichtigung an die
 *  andere Seite und steht im Verlauf der Aufgabe. */
export type TaskIssue = {
  id: string;
  text: string;
  /** Optional: der betroffene Bereich. */
  areaId?: string;
  by: string;
  byEmail: string;
  at: string;
  resolvedAt?: string;
  resolvedBy?: string;
  /** Nachweis beim Erledigen. */
  resolvedPhotoUrl?: string;
  resolvedNote?: string;
  /** Vom Admin wieder geöffnet, mit Begründung. */
  reopenedAt?: string;
  reopenedBy?: string;
  reopenReason?: string;
};

export type Task = {
  id: string;
  companyId: string;
  title: string;
  /** E-Mail des Mitarbeiters, der die Aufgabe erledigt. */
  forEmail: string;
  createdBy: string;
  /**
   * Gesetzt, wenn diese Aufgabe automatisch aus einem Putzplan erzeugt
   * wurde (CleaningPlan.id) — macht die Erzeugung idempotent und die
   * Herkunft in der Heute-Ansicht nachvollziehbar.
   */
  planId?: string;
  /** Objekt-Name als Momentaufnahme (nur bei Plan-Aufgaben gesetzt). */
  siteName?: string;
  /** YYYY-MM-DD — der Tag, an dem die Aufgabe ansteht. */
  date: string;
  /** Optionale Fälligkeits-Uhrzeit "HH:MM". */
  dueTime?: string;
  note?: string;
  /** Priorität der ganzen Aufgabe (nur Leitung setzt sie). */
  priority?: "hoch" | "normal";
  /** Die Leitung verlangt ein Foto: ohne lässt sich die Aufgabe nicht abgeben (lib/task-photo). */
  needsPhoto?: boolean;
  /** Wichtigster offener Raum dieser Aufgabe, beim Lesen ergänzt (lib/task-rooms), nie gespeichert. */
  room?: TaskRoom;
  areas: TaskArea[];
  /** Über die eigene KI angelegt (Konnektor), z. B. „claude". */
  via?: string;
  createdAt: string;
  /** Gesetzt, sobald alle Bereiche abgehakt sind. */
  completedAt?: string;
  /** Ausdrücklich abgeschlossen und an die Leitung weitergegeben. */
  finishedAt?: string;
  finishedBy?: string;
  /** Die Leitung hat die abgegebene Aufgabe geöffnet: „Gesehen von …". */
  seenAt?: string;
  seenBy?: string;
  /** Entscheidung der Leitung zur letzten Abgabe (26.12.2026). */
  review?: TaskReview;
  /** Gemeldete Probleme (neueste zuletzt, höchstens 20). */
  issues?: TaskIssue[];
};

/** Abnahme durch die Leitung: abgenommen (mit Sternen, die Punkte bringen) oder zurückgegeben (mit Grund). */
export type TaskReview = {
  state: "abgenommen" | "zurueck";
  at: string;
  by: string;
  byEmail: string;
  /** 1 bis 5, nur bei „abgenommen". */
  stars?: number;
  /** Rückmeldung an die Person; beim Zurückgeben Pflicht. */
  text?: string;
  /** Punkte, die es dafür gab. */
  points?: number;
};

/** Wo eine Aufgabe steht: offen, fertig zum Abgeben, wartet auf Abnahme, abgenommen oder zurückgegeben. */
export type TaskStage = "offen" | "bereit" | "wartet" | "abgenommen" | "zurueck";
export function taskStage(task: Task): TaskStage {
  if (task.review?.state === "abgenommen") return "abgenommen";
  if (task.finishedAt) return "wartet";
  if (task.review?.state === "zurueck" && !taskProgress(task).complete) return "zurueck";
  return taskProgress(task).complete ? "bereit" : "offen";
}

/** Fortschritt einer Aufgabe: erledigte von allen Bereichen. */
export function taskProgress(task: Task): { done: number; total: number; complete: boolean } {
  const total = task.areas.length;
  const done = task.areas.filter((a) => a.done).length;
  return { done, total, complete: total > 0 && done === total };
}

export type SessionUser = { id: string; email: string; name: string; role: UserRole; /** Session-Epoche: Abmelden erhöht sie serverseitig — alte Tokens werden ungültig. */ epoch?: number; /** Demo-Sitzung (Beispiel-Daten, keine echten Aktionen). */ demo?: boolean; /** Geräte-Sitzungs-ID (lib/sessions) — Widerruf je Gerät. */ sid?: string };

export type BreakPeriod = {
  id: string;
  startAt: string;
  endAt?: string;
  /**
   * Start-Standorte der Pause (Bündel 11): Auch der Pausen-Start
   * (Start + Ende) hält seinen Standort fest — wie Start/Stopp der
   * Schicht. Fehlt = ohne Standort erfasst (ältere Daten / keine
   * Freigabe). Standort gibt es NUR an Starten, nie als Verlauf.
   */
  startGeo?: GeoPoint;
  endGeo?: GeoPoint;
};

/** Fahrzeit-Abschnitt innerhalb einer Schicht — eigene Kategorie neben Arbeitszeit und Pause. */
export type DrivePeriod = {
  id: string;
  startAt: string;
  endAt?: string;
};

/**
 * Standort-Markierung: Ein Start (Start oder Stopp) lag außerhalb des
 * Radius des zugeordneten Einsatzorts. Nur eine Kennzeichnung — die
 * Schicht läuft normal weiter, der Admin sieht den Hinweis.
 */
export type GeoFlag = {
  siteName: string;
  /** Gemessene Entfernung zum Einsatzort in Metern (gerundet). */
  distanceM: number;
  /** Erlaubter Radius in Metern. */
  radiusM: number;
  /** Welcher Start auffällig war. */
  at: "start" | "stop";
  flaggedAt: string;
};

/** Kundenunterschrift auf dem Session-Bericht (PlanD-Kernfunktion). */
export type ReportSignature = {
  /** Name des Unterzeichners in Klarschrift (Kunde / Gegenseite). */
  name: string;
  /** Unterschrifts-Bild: Blob-URL (produktiv) oder Data-URL (Vorschau-Modus). */
  imageUrl: string;
  signedAt: string;
};

export type ShiftStatus = "running" | "paused" | "done";

/**
 * Zeit-Freigabe (Masterplan Phase B / Masterprompt 9.4): Der Admin gibt
 * erfasste Zeiten frei oder schickt sie mit einem Kommentar zurück.
 * Fehlt das Feld, ist die Schicht „offen" (noch nicht entschieden).
 * Freigegebene Zeiten sind die Grundlage für Rechnungen und die
 * Lohn-Vorbereitung. Seit der Sicherheits-Runde (13.12.2026) ist eine
 * freigegebene Schicht GESPERRT (lib/approval): Korrekturen nur als
 * neuer, verweisender Datensatz (Shift.correctsShiftId).
 */
export type ShiftApproval = {
  status: "freigegeben" | "zurueck";
  /** E-Mail + Name des entscheidenden Admins. */
  by: string;
  byName?: string;
  /** Server-Zeit der Entscheidung. */
  at: string;
  /** Kurzer Kommentar — Pflicht beim Zurückschicken, sonst optional. */
  comment?: string;
  /** Prüfsumme der freigegebenen Werte (lib/approval.shiftTimeDigest). */
  digest?: string;
  /** Die exakt freigegebenen Werte (lesbarer Schnappschuss). */
  snapshot?: {
    startAt: string;
    endAt: string | null;
    netMinutes: number;
    breakMinutes: number;
    driveMinutes: number;
  };
};

/** Ein festgehaltener Moment der Session-Story (Foto/Notiz, Standort + Zeit automatisch). */
export type StoryMoment = {
  id: string;
  /** Kurze Notiz des Nutzers (optional, wenn ein Foto da ist) */
  note?: string;
  /** Blob-URL (produktiv) oder Data-URL (Vorschau-Modus ohne Blob-Store) */
  photoUrl?: string;
  /** Standort zum Zeitpunkt des Moments — nur wenn das Gerät ihn freigegeben hat. */
  geo?: GeoPoint;
  at: string; // ISO
  /** Prüfsumme des Fotos im Moment der Aufnahme: ein später getauschtes Bild fällt auf. */
  photoSha?: string;
};

/** Eine spätere Änderung an Ort oder Notiz: der alte Wert bleibt lesbar. */
export type ShiftFieldEdit = { at: string; by: string; field: "label" | "note"; from: string; to: string };
export type ShiftStamp = { id: string; kind: "start" | "pause" | "resume" | "stop"; at: string; late?: string };
/** Stand einer zurückgeschickten Zeit vor der Korrektur durch die Person, mit ihrem Grund und dem Hinweis der Leitung. */
export type TimeFix = {
  at: string;
  startAt: string;
  endAt: string;
  breakMinutes: number;
  label?: string;
  reason: string;
  /** Falsch: die Person hat die Zeit bestätigt, statt sie zu ändern. */
  changed: boolean;
  /** Was die Leitung beim Zurückschicken geschrieben hat. */
  asked?: string;
};

export type Shift = {
  edits?: ShiftFieldEdit[];
  id: string;
  userEmail: string;
  /** Arbeitgeber dieser Schicht; fehlt = erster Arbeitgeber der Person. */
  companyId?: string;
  status: ShiftStatus;
  startAt: string;
  endAt?: string;
  startGeo?: GeoPoint;
  endGeo?: GeoPoint;
  breaks: BreakPeriod[];
  /** Fahrzeit-Abschnitte dieser Schicht (eigene Kategorie, getrennt ausgewiesen). */
  drives?: DrivePeriod[];
  /** Ort oder Kunde, optional */
  label?: string;
  note?: string;
  /** Standort-Markierung, wenn ein Start außerhalb des Orts-Radius lag. */
  geoFlag?: GeoFlag;
  /** Start weiter weg als erlaubt, mit Grund und Freigabe (lib/startgate). Steht für die Leitung an der Schicht. */
  farStart?: { distanceM?: number; limitM: number; why: string; note?: string; by: string; byName?: string; self?: boolean };
  /** Session-Story: während der Session festgehaltene Momente, dauerhaft gespeichert. */
  story?: StoryMoment[];
  /** Versand-Status des Session-Berichts (PDF aus der Session-Story) an die Gegenseite. */
  storyReport?: { sentTo: string; sentAt: string };
  /** Kundenunterschrift auf dem Session-Bericht (Canvas in der App). */
  signature?: ReportSignature;
  /**
   * Unterschrift der Arbeitskraft selbst (Bündel 8, Arbeitsschein):
   * am Schichtende auf dem Gerät geleistet, steht mit Zeitstempel im
   * PDF-Bericht; der Admin sieht den Status „unterschrieben".
   */
  employeeSignature?: ReportSignature;
  /** Erklärung der Person zu einem Hinweis der Prüfung (lib/shift-check.ts). */
  checkNote?: { text: string; at: string };
  /** Zeit-Freigabe des Admins (9.4) — fehlt = offen. */
  approval?: ShiftApproval;
  /** Zurückgeschickt und von der Person korrigiert: je Vorgang der Stand davor (lib/time-fix.ts). */
  timeFixes?: TimeFix[];
  /** Kulanz: bezahlte Minuten zusätzlich zur Arbeitszeit, von der Leitung (lib/timesheet.ts). */
  goodwill?: { minutes: number; by: string; byName: string; at: string };
  /**
   * Pausen-Minuten als feste Größe (Bündel 10, Zeit-Nachtrag): Beim
   * Nachtragen kennt die Kraft nur die Pausen-Dauer, keine ehrlichen
   * Von–Bis-Zeiten — statt Zeiten zu erfinden, steht die Dauer als
   * eigene Größe im Datensatz und zählt in breakMsTotal mit.
   */
  breakMinutesFixed?: number;
  /**
   * Nachtrag-Markierung (Bündel 10): Diese Schicht entstand aus einem
   * freigegebenen Zeit-Nachtrag — im Stundenzettel und im Bericht als
   * „nachgetragen" erkennbar. correctionId verweist auf den Antrag.
   */
  lateEntry?: boolean;
  correctionId?: string;
  /**
   * Offline erfasst (Phase H): Der Start entstand ohne Verbindung auf
   * dem Gerät (Geräte-Zeit) und wurde später synchronisiert. Wird offen
   * angezeigt, nie versteckt.
   */
  offline?: boolean;
  /**
   * Tipps mit eigener Kennung vom Gerät (lib/shift-offline): derselbe Tipp zählt nie zweimal, auch wenn die
   * Antwort verloren ging. `late` = Zeitpunkt, zu dem er nachgereicht wurde.
   */
  stamps?: ShiftStamp[];
  /** Schicht-Abschluss der Arbeitskraft (Zustand + optionaler Kurztext). */
  closeout?: ShiftCloseout;
  /** Grund, wenn die Schicht viel früher als geplant endete: fertig | abgebrochen | abgeloest | anderes. */
  earlyReason?: string;
  /**
   * Korrektur-Vorgang (Sicherheits-Runde): Diese Schicht ersetzt für
   * Lohn und Export die freigegebene Schicht mit dieser ID. Das Original
   * bleibt unverändert lesbar.
   */
  correctsShiftId?: string;
  /** Pflicht-Begründung der Korrektur. */
  correctionReason?: string;
  /** Wer die Korrektur angelegt hat (E-Mail). */
  correctedBy?: string;
  /** Antwort der Person auf eine Korrektur der Leitung (lib/protection.ts). */
  fixAnswer?: { ok: boolean; text?: string; at: string };
  /** Herkunft aus einer Daten-Übernahme (Import-Charge) — Archiv-Zeit. */
  importBatchId?: string;
  createdAt: string;
};

/* ── Bündel 10: Zeit-Nachtrag ─────────────────────────────────────────── */

export type CorrectionStatus = "ausstehend" | "freigegeben" | "abgelehnt";

export const CORRECTION_STATUS_LABELS: Record<CorrectionStatus, string> = {
  ausstehend: "Ausstehend",
  freigegeben: "Freigegeben",
  abgelehnt: "Abgelehnt",
};

/**
 * Zeit-Nachtrag (Bündel 10, Pland-Durchgang): Eine Arbeitskraft reicht
 * eine vergessene Zeit nachträglich ein. Der Antrag steht als
 * „Nachtrag" ausstehend in der Admin-Freigabe; erst die Freigabe
 * erzeugt die Schicht (Shift.lateEntry) im Stundenzettel. Ablehnung
 * trägt einen kurzen Hinweis an die Kraft (decisionNote).
 */
/** Prüfung eines Nachtrags: Regeln gerechnet, die KI liest nur den Grund. */
export type CorrectionCheck = {
  verdict: "passt" | "pruefen";
  /** Von der KI selbst freigegeben (nur wenn jede Regel passt). */
  auto: boolean;
  /** Was gepasst hat bzw. was ein Mensch ansehen sollte, in Sätzen. */
  reasons: string[];
  /** Geplanter Einsatz, zu dem der Nachtrag passt („09:00–12:00 Uhr, Praxis Dr. Sommer"). */
  planned?: string;
  /** Kurze Einschätzung der KI zum Grund, wenn sie gefragt wurde. */
  ai?: string;
  checkedAt: string;
};

export type TimeCorrection = {
  /** Prüfung durch Regeln und KI beim Einreichen. */
  check?: CorrectionCheck;
  id: string;
  companyId: string;
  userEmail: string;
  userName: string;
  /** YYYY-MM-DD — der Tag, an dem die Zeit gearbeitet wurde. */
  date: string;
  /** Objekt / Einsatz (Freitext, wie das Schicht-Label). */
  label?: string;
  /** "HH:MM" lokale Zeit. */
  startTime: string;
  endTime: string;
  /** Pausen-Dauer in Minuten (keine Von–Bis-Zeiten — ehrlich als Größe). */
  breakMinutes: number;
  /** Kurzer Grund der Kraft, z. B. „Schichtstart vergessen". */
  reason: string;
  status: CorrectionStatus;
  decidedBy?: string;
  decidedByName?: string;
  decidedAt?: string;
  /** Hinweis des Admins — Pflicht bei Ablehnung, sonst optional. */
  decisionNote?: string;
  /** Bei Freigabe: die erzeugte Schicht. */
  shiftId?: string;
  /**
   * Korrektur einer FREIGEGEBENEN Schicht (Sicherheits-Runde): Der
   * Nachtrag ersetzt bei Freigabe diese Schicht für Lohn und Export;
   * das Original bleibt unverändert lesbar.
   */
  correctsShiftId?: string;
  createdAt: string;
};

/* ── Bündel 10: Geräte ────────────────────────────────────────────────── */

/**
 * Gerät der Firma (Bündel 10): vom Admin gepflegt (Name, Art, Objekt,
 * Wartungs-/Prüf-Termin). Kräfte sehen die Geräte ihrer Objekte.
 * Fällige Wartung erzeugt einen Hinweis an den Admin (Job + Heute).
 */
/** Kosten-Schätzung von Nello zu einem Defekt, immer mit Quellen. */
export type DeviceEstimate = {
  cause: string;
  repairFrom?: number;
  repairTo?: number;
  newFrom?: number;
  newTo?: number;
  currency: "EUR" | "CHF";
  advice: "reparieren" | "ersetzen";
  why: string;
  sources: { title: string; url: string }[];
  at: string;
};

/** Gerät ist gerade woanders: wo, wie lange, wie es zurückkommt. */
export type DeviceLoan = {
  id: string;
  siteId?: string;
  siteName: string;
  /** YYYY-MM-DD */
  from: string;
  until: string;
  back: "abholen" | "bringen" | "fahrer";
  /** Wo genau es steht, wo man es abholt, wer es hat. */
  note?: string;
  byEmail: string;
  byName: string;
  at: string;
  returnedAt?: string;
};
export const LOAN_BACK: Record<DeviceLoan["back"], string> = { abholen: "Dort abholen", bringen: "Wird zurückgebracht", fahrer: "Fahrer nimmt es mit" };

export type DeviceDefect = {
  id: string;
  text: string;
  photoUrl?: string;
  /** Kurzes Video vom Defekt (Stefan, 17.12.2026): Abspielen über /api/devices/video?id=. */
  video?: { id: string; name: string; type: string; size: number };
  byEmail: string;
  byName: string;
  at: string;
  doneAt?: string;
  doneByName?: string;
  estimate?: DeviceEstimate;
};

export type Device = {
  id: string;
  companyId: string;
  name: string;
  /** Art als Freitext-Auswahl, z. B. „Reinigungsmaschine". */
  kind: string;
  /** Objekt-Zuordnung (JobSite.id) — fehlt = nicht zugeordnet. */
  siteId?: string;
  /** Objekt-Name als Momentaufnahme. */
  siteName?: string;
  /** Nächste Wartung/Prüfung (YYYY-MM-DD). */
  maintenanceDate?: string;
  note?: string;
  /** Wie viele davon es dort gibt (fehlt = 1). */
  count?: number;
  brand?: string;
  model?: string;
  photoUrl?: string;
  /** So wird es bedient: Schritte, Pflege, eine Warnung, Link zur Hersteller-Anleitung. */
  steps?: string[];
  care?: string[];
  safety?: string;
  manualUrl?: string;
  /** Gemeldete Defekte, neuester zuerst. */
  defects?: DeviceDefect[];
  loan?: DeviceLoan;
  /** Frühere Ausleihen, neueste zuerst. */
  loans?: DeviceLoan[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  /** Letzter Wartungs-Hinweis an den Admin (Job-Dedupe, ISO). */
  lastDueNotifiedAt?: string;
};

/** Wartungs-Zustand eines Geräts: ok | bald (≤ 14 Tage) | faellig (überfällig/heute). */
export type DeviceDueState = "ok" | "bald" | "faellig";

export function deviceDueState(device: { maintenanceDate?: string }, todayStr: string): DeviceDueState {
  if (!device.maintenanceDate) return "ok";
  if (device.maintenanceDate <= todayStr) return "faellig";
  const soon = new Date(`${todayStr}T12:00:00`);
  soon.setDate(soon.getDate() + 14);
  const soonStr = `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, "0")}-${String(soon.getDate()).padStart(2, "0")}`;
  return device.maintenanceDate <= soonStr ? "bald" : "ok";
}

/* ── Bündel 10: Dokumente ─────────────────────────────────────────────── */

/** Wer ein Dokument sehen darf: nur die Leitung, nur Team, nur Auftraggeber oder alle. */
export type DocumentVisibility = "lead" | "team" | "clients" | "all";

export const DOCUMENT_VISIBILITY_LABELS: Record<DocumentVisibility, string> = {
  lead: "Nur Leitung",
  team: "Team",
  clients: "Auftraggeber",
  all: "Alle",
};

/**
 * Dokument der Firma (Bündel 10): vom Admin hochgeladen (Verträge,
 * Nachweise, Anleitungen) und je Objekt abgelegt. Die Datei liegt über
 * die Speicher-Schicht (Bündel 7) — fileUrl ist die Blob-/Datei-URL
 * oder im Vorschau-Modus die Data-URL. Verträge als Stammdaten
 * (Contract, Sätze für Rechnungen) bleiben ein eigener Bereich;
 * Dokumente sind der Datei-Bereich daneben.
 */
export type CompanyDocument = {
  id: string;
  companyId: string;
  title: string;
  fileName: string;
  /** Blob-/Datei-URL (produktiv) oder Data-URL (Vorschau-Modus). */
  fileUrl: string;
  /** In Stücken hochgeladen (bis 25 MB, jede Art): Ablage in lib/chat-files, Ausgabe über /api/documents/file. */
  fileId?: string;
  contentType: string;
  sizeBytes: number;
  siteId?: string;
  siteName?: string;
  /** Persönliches Dokument (z. B. abgelegter Arbeitsvertrag): sichtbar nur für diese Person und die Leitung. */
  ownerEmail?: string;
  visibility: DocumentVisibility;
  uploadedBy: string;
  uploadedByName: string;
  createdAt: string;
};

/**
 * Kunden-Bericht (11.12.2026): pro Objekt + Zeitraum erzeugter Bericht
 * (Zeiten, Rundgang-Doku, Abnahmen) mit Versand-Protokoll. mailStatus
 * ist ehrlich: „queued" heißt vorgemerkt in der Mail-Queue (ohne
 * RESEND_API_KEY bleibt der Versand dort stehen — kein Fake-Versand).
 */
export type ClientReport = {
  id: string;
  companyId: string;
  siteId: string;
  siteName: string;
  clientEmail: string;
  /** Zeitraum als Datums-Strings (YYYY-MM-DD, Berliner Tag). */
  from: string;
  to: string;
  createdAt: string;
  createdByName: string;
  mailStatus: "queued" | "sent";
  shiftCount: number;
  /** Dokument-Ablage für den Kunden-Login (Dokumente-Bereich). */
  documentId?: string;
};

/** Zustands-Skala (Reinigung): wie wurde der Bereich/die Schicht vorgefunden bzw. hinterlassen? */
export type ConditionLevel = "leicht" | "normal" | "stark";

export const CONDITION_LABELS: Record<ConditionLevel, string> = {
  leicht: "Leicht verschmutzt",
  normal: "Normal",
  stark: "Stark verschmutzt",
};

/** Schicht-Abschluss: Die Arbeitskraft hält beim Schicht beenden fest, wie es war. */
export type ShiftCloseout = {
  condition: ConditionLevel;
  note?: string;
  byEmail: string;
  byName: string;
  at: string;
};

/** Ein kontrollierter Bereich innerhalb einer Kontrolle/eines Rundgangs. */
export type InspectionArea = {
  label: string;
  done: boolean;
  condition?: ConditionLevel;
};

/**
 * Kontrolle / Rundgang / Abnahme: Admin (Rundgang) oder Client
 * (Auftraggeber-Kontrolle) bewerten ein Objekt Bereich für Bereich.
 * Die Historie je Objekt ist für Admin + zuständigen Client sichtbar.
 */
export type Inspection = {
  id: string;
  companyId: string;
  byEmail: string;
  byName: string;
  byRole: "admin" | "client";
  /** Objekt/Einsatzort (Name, wie in den Einsatzorten der Firma). */
  site: string;
  at: string;
  areas: InspectionArea[];
  note?: string;
  /** Foto als Data-URL (komprimiert), wie bei den Story-Momenten. */
  photo?: string;
};

/** Summe einer Periodenliste in Millisekunden (offene Perioden bis „jetzt"). */
function periodsMs(periods: { startAt: string; endAt?: string }[] | undefined, now: number): number {
  return (periods || []).reduce((sum, p) => {
    const end = p.endAt ? new Date(p.endAt).getTime() : now;
    return sum + Math.max(0, end - new Date(p.startAt).getTime());
  }, 0);
}

/** Pausenzeit einer Schicht in Millisekunden (Perioden + feste Nachtrag-Minuten). */
export function breakMsTotal(shift: Shift, now = Date.now()): number {
  const fixed = typeof shift.breakMinutesFixed === "number" && shift.breakMinutesFixed > 0
    ? shift.breakMinutesFixed * 60000
    : 0;
  return periodsMs(shift.breaks, now) + fixed;
}

/** Fahrzeit einer Schicht in Millisekunden — eigene Kategorie, getrennt von der Arbeitszeit. */
export function driveMsTotal(shift: Shift, now = Date.now()): number {
  return periodsMs(shift.drives, now);
}

/**
 * Netto-Arbeitszeit in Millisekunden: Brutto minus Pausen minus Fahrzeit.
 * So sind Arbeitszeit, Pause und Fahrzeit drei sauber getrennte Kategorien,
 * die sich zur Gesamtzeit der Schicht addieren.
 */
export function netMs(shift: Shift, now = Date.now()): number {
  const end = shift.endAt ? new Date(shift.endAt).getTime() : now;
  const gross = end - new Date(shift.startAt).getTime();
  return Math.max(0, gross - breakMsTotal(shift, now) - driveMsTotal(shift, now));
}

/* ── Zeit je Kalendertag (Stefan, 13.12.2026: „33 h an einem Tag") ──
   Eine Schicht über Mitternacht zählt anteilig auf beide Tage, und
   überlappende Schichten derselben Person zählen nur einmal. So kann
   ein Tag nie mehr als 24 Stunden haben — auch wenn eine Schicht über
   Nacht offen geblieben ist. */
type Span = [number, number];
function mergeSpans(list: Span[]): Span[] {
  const s = list.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  const out: Span[] = [];
  for (const [a, b] of s) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}
function subtractSpans(base: Span[], cut: Span[]): Span[] {
  let cur = base;
  for (const [ca, cb] of mergeSpans(cut)) {
    const next: Span[] = [];
    for (const [a, b] of cur) {
      if (cb <= a || ca >= b) next.push([a, b]);
      else {
        if (ca > a) next.push([a, ca]);
        if (cb < b) next.push([cb, b]);
      }
    }
    cur = next;
  }
  return cur;
}
const spanOf = (p: { startAt: string; endAt?: string }, now: number): Span => [
  new Date(p.startAt).getTime(),
  p.endAt ? new Date(p.endAt).getTime() : now,
];
function clipSum(spans: Span[], from: number, to: number): number {
  return spans.reduce((t, [a, b]) => t + Math.max(0, Math.min(b, to) - Math.max(a, from)), 0);
}
/** Netto-Arbeitszeit und Pause mehrerer Schichten innerhalb [from, to). */
export function rangeTimes(shifts: Shift[], from: number, to: number, now = Date.now()): { net: number; pause: number } {
  const work = mergeSpans(shifts.map((s) => spanOf({ startAt: s.startAt, endAt: s.endAt }, now)));
  const pauses = mergeSpans(shifts.flatMap((s) => (s.breaks || []).map((b) => spanOf(b, now))));
  const drives = mergeSpans(shifts.flatMap((s) => (s.drives || []).map((d) => spanOf(d, now))));
  const net = clipSum(subtractSpans(subtractSpans(work, pauses), drives), from, to);
  // Feste Nachtrag-Minuten zählen am Starttag der Schicht.
  const fixed = shifts.reduce((t, s) => {
    const st = new Date(s.startAt).getTime();
    return st >= from && st < to && typeof s.breakMinutesFixed === "number" && s.breakMinutesFixed > 0 ? t + s.breakMinutesFixed * 60000 : t;
  }, 0);
  return { net: Math.max(0, net - fixed), pause: clipSum(pauses, from, to) + fixed };
}
/** Schicht läuft auffällig lange (vermutlich vergessen zu beenden). */
export function isOverlong(shift: Shift, now = Date.now(), hours = 14): boolean {
  return !shift.endAt && now - new Date(shift.startAt).getTime() > hours * 3600000;
}

/** „7 h 23 min" / „42 min" — ruhige, lesbare Dauer. */
export function formatDuration(ms: number): string {
  const min = Math.round(ms / 60000);
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h <= 0) return `${m} min`;
  return `${h} h ${String(m).padStart(2, "0")} min`;
}

/** „1.234,56 €" — deutsches Geldformat. */
export function formatEuro(value: number): string {
  return `${value.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

/* ── Putzpläne (Betreiber-Modus) ──────────────────────────────────────── */

/** Ein Bereich der Checkliste eines Putzplans (ohne Erledigt-Zustand). */
export type CleaningPlanArea = {
  label: string;
  /** Schlüssel aus der kuratierten Icon-Auswahl (lib/taskicons.tsx). */
  icon: string;
};

/**
 * Wiederkehrender Reinigungsplan je Objekt: Der Betreiber (Admin) legt
 * einmal fest, an welchen Wochentagen ein Objekt mit welcher Checkliste,
 * in welchem Zeitfenster und von wem gereinigt wird. Daraus entstehen
 * automatisch die kommenden Einsätze (ScheduleEntry) und Aufgaben
 * (Task mit frischer Checkliste) in der Heute-Ansicht der Arbeitskraft
 * — siehe lib/plans.ts (Materialisierung, rollierender Horizont).
 */
export type CleaningPlan = {
  id: string;
  companyId: string;
  /** Einsatzort aus den Objekten der Firma (JobSite.id). */
  siteId: string;
  /** Objekt-Name als Momentaufnahme (Anzeige bleibt stabil). */
  siteName: string;
  title: string;
  /** Wochentage im Firmen-Raster (0 = Mo … 6 = So), an denen gereinigt wird. */
  weekdays: number[];
  /** Zeitfenster-Beginn "HH:MM". */
  startTime: string;
  /** Zeitfenster-Ende "HH:MM" (optional). */
  endTime?: string;
  /** Verantwortliche Arbeitskraft (Mitglied oder der Betreiber selbst). */
  assigneeEmail: string;
  /** Name der Arbeitskraft als Momentaufnahme. */
  assigneeName: string;
  areas: CleaningPlanArea[];
  note?: string;
  /** Pausierte Pläne erzeugen keine neuen Einsätze. */
  active: boolean;
  /** Erster gültiger Tag (YYYY-MM-DD). */
  startsOn: string;
  /** Letzter gültiger Tag (YYYY-MM-DD), falls befristet. */
  endsOn?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

/** Wochentag-Kurzlabels im Firmen-Raster (0 = Montag … 6 = Sonntag). */
export const WEEKDAY_SHORT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

/** „Mo, Mi, Fr" — kompakte Tagesangabe eines Plans. */
export function planDaysLabel(weekdays: number[]): string {
  return [...weekdays]
    .sort((a, b) => a - b)
    .map((d) => WEEKDAY_SHORT[d] || "")
    .filter(Boolean)
    .join(", ");
}

/* ── Stufe 3: Arbeits-Kalender ─────────────────────────────────────────── */

/** Anfrage zu einem Einsatz (Stefan, 15.12.2026): absagen oder verschieben. */
export type ShiftRequest = {
  id: string;
  kind: "absage" | "verschieben";
  note?: string;
  /** Wunsch beim Verschieben. */
  date?: string;
  startTime?: string;
  endTime?: string;
  status: "offen" | "genehmigt" | "abgelehnt";
  createdAt: string;
  decidedBy?: string;
  decidedAt?: string;
  answer?: string;
};

export type ScheduleEntry = {
  id: string;
  userEmail: string;
  /** Arbeitgeber dieses Einsatzes; fehlt = erster Arbeitgeber der Person. */
  companyId?: string;
  /** Offene oder entschiedene Anfrage der Person zu diesem Einsatz. */
  request?: ShiftRequest;
  /** YYYY-MM-DD */
  date: string;
  /** "HH:MM" */
  startTime: string;
  endTime?: string;
  /** Was / wo — z. B. „Fitnessstudio putzen" */
  title: string;
  label?: string;
  /** Besonderheiten für die Person (Schlüssel, Zugang, Grund) — max. 500 Zeichen. */
  note?: string;
  /** Gesetzt, wenn ein Admin diesen Einsatz für den Nutzer geplant hat. */
  assignedBy?: string;
  /** Gesetzt, wenn der Einsatz automatisch aus einem Putzplan erzeugt wurde. */
  planId?: string;
  /** Gesetzt, solange der Einsatz in der Tausch-Börse angeboten wird. */
  swapOffer?: { offeredAt: string; note?: string };
  /** Herkunft aus einem Bedarf (Auto-Einteilung, Integrationsplan). */
  demandId?: string;
  /** Serien-Semantik auf materialisierten Einträgen (Plan Baustein 2):
      Einträge einer wiederkehrenden Serie teilen sich die seriesId;
      originalDate ist das Soll-Datum der Instanz (für „ab hier"/„Serie"). */
  seriesId?: string;
  originalDate?: string;
  /** Aus einer Daten-Übernahme (Charge); historic = lag beim Import in der Vergangenheit. */
  importBatchId?: string;
  historic?: boolean;
  /** Eingesprungen für diese Person (Name) — per Vertretung oder Tausch. */
  coverFrom?: string;
  /** Seit wann diese Person einspringt (ISO): wer nach Beginn gerufen wird, braucht den Weg (lib/ausfall.ts). */
  coverAt?: string;
  /** Von Nello umgeplant: damit kann die Person „Geht nicht" sagen (lib/autopilot.ts). */
  autopilot?: { event: string; move: string };
  /** Über die eigene KI geplant (Konnektor): welche es war, z. B. „claude". Steht als Nachweis an Einsatz und Aufgabe. */
  via?: string;
  createdAt: string;
};

/* ── PlanD-Lücken: Abwesenheiten, Verfügbarkeiten, Vorlagen, Tausch ───── */

export type AbsenceKind = "urlaub" | "krank" | "sonstiges";
export type AbsenceStatus = "beantragt" | "genehmigt" | "abgelehnt";

export const ABSENCE_LABELS: Record<AbsenceKind, string> = {
  urlaub: "Urlaub",
  krank: "Krank",
  sonstiges: "Sonstiges",
};

/** Gesetzlicher Mindesturlaub bei fünf Arbeitstagen, solange nichts anderes festgelegt ist. Genau gerechnet wird in lib/vacation. */
export const DEFAULT_VACATION_DAYS = 20;

export function vacationEntitlement(user: { vacationDays?: number } | null | undefined): number {
  const v = user?.vacationDays;
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 366 ? Math.round(v) : DEFAULT_VACATION_DAYS;
}

export type Absence = {
  id: string;
  companyId: string;
  userEmail: string;
  userName: string;
  kind: AbsenceKind;
  /** YYYY-MM-DD */
  from: string;
  /** YYYY-MM-DD */
  to: string;
  note?: string;
  /** Krankmeldung (Foto oder PDF), von der Person hochgeladen. */
  attachment?: { url: string; name: string; mime: string; uploadedAt: string };
  status: AbsenceStatus;
  decidedBy?: string;
  decidedAt?: string;
  createdAt: string;
};

/** Wochentag eines Datums im Firmen-Raster: 0 = Montag … 6 = Sonntag. */
export function weekdayOf(dateStr: string): number {
  return (new Date(`${dateStr}T12:00:00`).getDay() + 6) % 7;
}

/** Alle Tage eines Zeitraums als YYYY-MM-DD (aufsteigend, max. 370). */
export function eachDate(from: string, to: string): string[] {
  const out: string[] = [];
  const d = new Date(`${from}T12:00:00`);
  const end = new Date(`${to}T12:00:00`);
  while (d <= end && out.length < 370) {
    out.push(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
    );
    d.setDate(d.getDate() + 1);
  }
  return out;
}

/** Abwesenheitstage, die auf Firmen-Arbeitstage fallen (so zählt das Urlaubskonto). */
export function absenceWorkdays(absence: { from: string; to: string }, workdays: number[], region?: import("./region").Region): number {
  // Mit Region: Feiertage kosten keinen Urlaubstag.
  return eachDate(absence.from, absence.to).filter((d) => workdays.includes(weekdayOf(d)) && !(region && holidaysOf(Number(d.slice(0, 4)), region).has(d))).length;
}

/** Wochen-Verfügbarkeit eines Mitarbeiters: je Wochentag ein Zeitfenster oder „off" (nicht verfügbar). Fehlt der Tag, ist nichts hinterlegt. */
export type AvailabilityWindow = { from: string; to: string };
export type Availability = {
  userEmail: string;
  weekly: Partial<Record<number, AvailabilityWindow | "off">>;
  updatedAt: string;
};

/** Wiederkehrendes Schicht-Muster eines Admins (Vorlage). */
export type ShiftTemplate = {
  id: string;
  companyId: string;
  title: string;
  label?: string;
  /** "HH:MM" */
  startTime: string;
  endTime?: string;
  /** Wochentage im Firmen-Raster (0 = Mo … 6 = So), an denen die Vorlage läuft. */
  weekdays: number[];
  /** Serien-ID: Alle aus dieser Vorlage erzeugten Einträge tragen sie. */
  seriesId?: string;
  /** Gültig bis (YYYY-MM-DD) — beim „Ab hier"-Schnitt wird die alte Serie hier geschlossen. */
  validTo?: string;
  createdBy: string;
  createdAt: string;
};

export type SwapStatus = "offen" | "genehmigt" | "abgelehnt";

/** Übernahme-Anfrage zu einem angebotenen Einsatz aus der Tausch-Börse. */
export type SwapRequest = {
  id: string;
  companyId: string;
  entryId: string;
  /** Aktueller Besitzer des Einsatzes. */
  fromEmail: string;
  fromName: string;
  /** Kollege, der übernehmen will. */
  toEmail: string;
  toName: string;
  /** Momentaufnahme des Einsatzes (für die Anzeige, auch wenn er sich ändert). */
  entryTitle: string;
  entryDate: string;
  entryStartTime: string;
  entryEndTime?: string;
  status: SwapStatus;
  decidedBy?: string;
  decidedAt?: string;
  createdAt: string;
};

/* ── Stufe 4/5: Verträge + Rechnungen ──────────────────────────────────── */

export type Contract = {
  id: string;
  userEmail: string;
  client: string;
  /** Stundensatz in Euro */
  hourlyRate: number;
  startDate?: string;
  endDate?: string;
  note?: string;
  /** Gesetzt, wenn ein Admin diesen Vertrag für den Nutzer angelegt hat. */
  assignedBy?: string;
  createdAt: string;
  /* Ausbau 13.12.2026 — alles optional, alte Verträge bleiben gültig. */
  /** Objekt, für das der Vertrag gilt (Name aus company.sites). */
  site?: string;
  /** Leistung, z. B. „Unterhaltsreinigung". */
  service?: ContractService;
  /** Abrechnung: nach Stunden (Standard) oder als Monatspauschale. */
  billing?: "stunden" | "pauschal";
  /** Monatspauschale in Euro (bei billing = pauschal). */
  monthlyFee?: number;
  /** Geplante Stunden je Monat (für den Monatswert bei Stundenabrechnung). */
  hoursPerMonth?: number;
  /** Turnus in Worten, z. B. „Mo bis Fr" oder „wöchentlich". */
  rhythm?: string;
  /** Kündigungsfrist in Monaten. */
  noticeMonths?: number;
  /** Ansprechpartner beim Kunden. */
  contactName?: string;
  contactEmail?: string;
  status?: ContractStatus;
  /** Datum der Kündigung (YYYY-MM-DD). */
  cancelledAt?: string;
  updatedAt?: string;
};

export type ContractService = "unterhalt" | "glas" | "grund" | "bau" | "treppenhaus" | "sonder";
export const CONTRACT_SERVICES: Record<ContractService, string> = {
  unterhalt: "Unterhaltsreinigung",
  glas: "Glasreinigung",
  grund: "Grundreinigung",
  bau: "Bauendreinigung",
  treppenhaus: "Treppenhaus",
  sonder: "Sonderreinigung",
};
export type ContractStatus = "entwurf" | "aktiv" | "gekuendigt" | "beendet";
export const CONTRACT_STATUS: Record<ContractStatus, string> = {
  entwurf: "Entwurf",
  aktiv: "Aktiv",
  gekuendigt: "Gekündigt",
  beendet: "Beendet",
};

/* ── Festag-Anbindung: offene Entscheidungen (Anzeige + Verlinkung) ────── */

export type FestagDecision = {
  id: string;
  title: string;
  project: string;
  context?: string;
  /** z. B. „fällig heute" */
  dueLabel?: string;
  /** Tiefen-Link in Festag — dort wird entschieden (System of Record). */
  url: string;
};

export type InvoiceItem = {
  description: string;
  hours: number;
  rate: number;
  amount: number;
};

export type InvoiceStatus = "draft" | "open" | "paid";

export type Invoice = {
  id: string;
  userEmail: string;
  /** z. B. „RE-2026-001" */
  number: string;
  client: string;
  contractId?: string;
  /** YYYY-MM-DD */
  periodFrom: string;
  periodTo: string;
  items: InvoiceItem[];
  totalNet: number;
  vatRate: number;
  totalVat: number;
  totalGross: number;
  status: InvoiceStatus;
  createdAt: string;
  /** Zahlungsziel (YYYY-MM-DD, Bündel 8) — Grundlage für „überfällig" in der Geld-Übersicht. Fehlt = kein Ziel gesetzt. */
  dueDate?: string;
  sentAt?: string;
  sentTo?: string;
};

/* ── Stufe 6/7: Rundgang + Bericht ─────────────────────────────────────── */

export type WalkCategory = "ok" | "mangel" | "dringend";

export type WalkEntry = {
  id: string;
  note: string;
  category: WalkCategory;
  /** Blob-URL (produktiv) oder Data-URL (Vorschau-Modus ohne Blob-Store) */
  photoUrl?: string;
  geo?: GeoPoint;
  at: string;
  /** Raum aus „Räume nach Priorität" und seine Stufe (0 = A … 5 = F), wenn der Punkt dort aufgenommen wurde. */
  room?: string;
  prio?: number;
};

export type WalkReport = {
  /** Strukturierte Zusammenfassung (automatisch erstellt) */
  summary: string;
  counts: { ok: number; mangel: number; dringend: number };
  createdAt: string;
  sentTo?: string;
  sentAt?: string;
};

/* ── Benachrichtigungen (In-App-Center) ────────────────────────────────── */

export type NotificationKind =
  | "assignment" // neue/geänderte Schicht oder Zuweisung
  | "absence.request" // Abwesenheits-Antrag eingegangen (an den Admin)
  | "absence.decision" // Abwesenheit entschieden (an den Mitarbeiter)
  | "swap.request" // Tausch-Anfrage (an Admin + Einsatz-Besitzer)
  | "swap.decision" // Tausch freigegeben/abgelehnt (an beide Seiten)
  | "report" // neuer Bericht (Rundgang fertig / Session-Bericht gesendet)
  | "invite" // Einladung erhalten / neues Mitglied beigetreten
  | "task.new" // neue Aufgabe für dich (an die Person)
  | "task.done" // Aufgabe abgegeben, wartet auf Abnahme (an die Leitung)
  | "task.review" // Aufgabe abgenommen oder zurückgegeben (an die Person)
  | "agreement" // Vertrag zum Unterschreiben, Änderung, fertig unterschrieben
  | "wage.change" // Vertragsänderung: Vorschlag, Zustimmung, Ablehnung
  | "wage.paid" // Lohn ist ausgezahlt (an den Mitarbeiter)
  | "time.decision" // Zeiten freigegeben / zurückgeschickt (an den Mitarbeiter)
  | "inspection" // neue Kontrolle/Rundgang zu einem Objekt
  | "geo.flag" // Start außerhalb des Orts-Radius (an den Admin)
  | "chat.report" // Nachricht gemeldet (an die Leitung) oder geprüft (an die Person)
  | "chat.message" // neue Chat-Nachricht (an den Empfänger)
  | "material.request" // neue Materialbestellung (an den Admin)
  | "material.status" // Status einer Materialbestellung geändert (an den Besteller)
  | "cover.assigned" // Vertretung übernommen (Bündel 8, an die Vertretung)
  | "form.submitted" // neues Formular eingereicht (an den Admin)
  | "correction.request" // Zeit-Nachtrag eingegangen (Bündel 10, an den Admin)
  | "correction.decision" // Zeit-Nachtrag entschieden (Bündel 10, an die Kraft)
  | "room.done" // Raum mit hoher Priorität erledigt (an die Leitung)
  | "service.due" // Wiederkehrende Reinigung fällig (an die Leitung)
  | "device.due" // Geräte-Wartung fällig (Bündel 10, an den Admin)
  | "location.request" // Standort-Freigabe angefragt (an den Admin bzw. das Mitglied)
  | "location.decision" // Standort-Freigabe entschieden (an den Mitarbeiter)
  | "shift.reminder" // Schicht-Erinnerung (an den Mitarbeiter)
  | "game.reward" // Coins/Prämien-Ereignis (an den Mitarbeiter)
  | "contract.deadline" // Kündigungsfrist am Objekt naht (Objekt-Akte, an den Admin)
  | "plan.wish" // Mitarbeiter wünscht sich Plus für die Firma (an die Leitung)
  | "team.reply" // Persönliche Antwort von Stefan auf eine Meldung (mit seinem Foto)
  | "wish.status" // Antwort oder neuer Stand zu einem Wunsch an Stundello (an die Person)
  | "plan.release" // Plan für einen Zeitraum verteilt (an die Mitarbeitenden)
  | "plan.response" // Zusage/Änderungswunsch zum Plan (an den Admin)
  | "shift.start" // Schicht gestartet (an den Admin, 14.12.2026)
  | "shift.done" // Schicht beendet (an die Person selbst und den Admin, 13.12.2026)
  | "handover.note" // Übergabe-Notiz am Objekt (an die Kolleginnen und Kollegen)
  | "shift.request" // Person möchte einen Einsatz absagen oder verschieben (an die Leitung)
  | "shift.decision" // Leitung hat darüber entschieden (an die Person)
  | "ki.wartet" // Die eigene KI möchte etwas eintragen und wartet auf die Freigabe (an die Person)
  | "market.new" // Neuer Auftrag in der Nähe (Marktplatz, an Selbstständige)
  | "market.booked" // Jemand nimmt an, fragt an oder springt ab (an den Betrieb, im Team an alle)
  | "market.decision" // Zusage, Absage, Auftrag abgesagt (an Selbstständige)
  | "market.message" // Nachricht zu einem Auftrag
  | "note.damage" // Schaden/Mangel gemeldet (an den Admin) bzw. behoben (an den Melder)
  | "staff.data" // Lohndaten: bitte ergänzen, oder die Leitung hat etwas eingetragen (an die Person, 27.12.2026)
  | "insurance.due" // Versicherung der Firma läuft bald ab (an die Leitung)
  | "team.request" // Neue Anfrage oder Supportmeldung (nur Push ans Stundello-Team, /anfragen)
  | "incident.new" // Unfall/Verletzung gemeldet (an die Leitung, 17.12.2026)
  | "incident.status"; // Leitung hat die Unfallmeldung bearbeitet (an die Person)

export type NotificationPlan = { date: string; startTime: string; endTime?: string; place?: string; title?: string; change: "neu" | "geaendert" | "gestrichen"; count?: number };

export type AppNotification = {
  id: string;
  /** Empfänger (E-Mail, kleingeschrieben). */
  userEmail: string;
  companyId?: string;
  kind: NotificationKind;
  title: string;
  body: string;
  createdAt: string;
  readAt?: string;
  /** Worum es geht: öffnet aus der Nachricht heraus gleich das Richtige. */
  ref?:
    | { type: "shift"; id: string; email: string }
    /** Jemand ist dazugekommen: an die Leitung (mine: false) und an die Person selbst. */
    | { type: "join"; id: string; email: string; mine?: boolean; company?: string; site?: string; by?: string; byName?: string; name?: string }
    | { type: "welcome"; id: string; email: string }
    /** Antrag, den die Leitung direkt aus der Nachricht heraus freigeben kann (iPhone: nach rechts wischen). */
    | { type: "time" | "absence" | "swap"; id: string; email: string }
    /** Umplanung nach einem Ausfall, öffnet die Übersicht der Leitung. */
    | { type: "autopilot"; id: string; email: string }
    /** Wiederkehrende Reinigung ist fällig. */
    | { type: "service"; id: string; email: string }
    /** Raum mit Priorität erledigt. */
    | { type: "rooms"; id: string; email: string }
    /** Vertrag zum Lesen und Unterschreiben. */
    | { type: "agreement"; id: string; email: string }
    /** Anstellung: an die Person das Angebot, an die Leitung die Unterschrift dieser Person. */
    | { type: "employment"; id: string; email: string }
    /** Aufgabe: abgegeben, abgenommen oder zurückgegeben. */
    | { type: "task"; id: string; email: string }
    /** Ansage der Leitung: öffnet die Ansagen, `email` ist, wer sie geschrieben hat. */
    | { type: "announcement"; id: string; email: string }
    /** Beanstandung, Rundgang oder Bewertung: öffnet die Seite dazu statt der Dokumente. */
    | { type: "complaint" | "walk" | "rating"; id: string; email: string }
    /** Gespräch, aus dem die Nachricht kommt. */
    | { type: "chat"; id: string; email: string }
    /** Material gemeldet oder weiter: die App hebt genau diese Meldung hervor. */
    | { type: "material"; id: string; email: string };
  /** Der Einsatz, um den es geht: „Heute" zeigt daraus Tag, Zeit und Objekt groß an. */
  plan?: NotificationPlan;
  /** Wer es ausgelöst hat: an diese Person geht eine Antwort. Fehlt bei allem, was von selbst passiert (Fristen, Erinnerungen). */
  from?: string;
  /** Hierauf wurde schon geantwortet. */
  repliedAt?: string;
  /** Anhänge der Chat-Nachricht für die kleine Vorschau. */
  files?: ChatFile[];
  /** Von der Person selbst als wichtig markiert (true) oder die Marke entfernt (false); sonst gilt lib/notify-level. */
  important?: boolean;
  /** Nur in der Antwort der Schnittstelle, nie gespeichert. */
  level?: "dringend" | "wichtig";
  /** Ebenso: an wen eine Antwort geht (Gespräch oder auslösende Person); fehlt bei allem, was von selbst passiert. */
  replyTo?: string;
  /** Archiviert (Stefan, 13.12.2026): aus dem Eingang genommen, bleibt
   *  gespeichert und jederzeit unter „Archiv" abrufbar. */
  archivedAt?: string;
  /** Gelöscht = Papierkorb, nie endgültig: bleibt gespeichert, jederzeit
   *  unter „Gelöscht" abrufbar und wiederherstellbar. */
  deletedAt?: string;
};

/** Ablage einer Nachricht: Eingang, Archiv oder Papierkorb. */
export type NotificationBox = "inbox" | "archive" | "trash";

export type WalkStatus = "running" | "done";

export type Walkthrough = {
  id: string;
  userEmail: string;
  /** Objekt, z. B. „Fitnessstudio Landshut" */
  title: string;
  /** Objekt der Firma, dem der Rundgang gehört. */
  siteId?: string;
  status: WalkStatus;
  startedAt: string;
  endedAt?: string;
  entries: WalkEntry[];
  report?: WalkReport;
  /** Unterschrift der Arbeitskraft am Rundgang-Ende (Bündel 8, Arbeitsschein). */
  signature?: ReportSignature;
  /** Unterschrift des Kunden vor Ort, nach dem Beenden auf dem Gerät der Arbeitskraft. */
  clientSignature?: ReportSignature;
  /** Firma, für die gegangen wurde. Fehlt bei Rundgängen vor dem 31.12.2026. */
  companyId?: string;
  createdAt: string;
};

/* ── Bündel 3: Team-Chat, Materialbestellungen, Formulare ─────────────── */

/**
 * Team-Chat: schlanke 1:1-Nachrichten zwischen zwei Mitgliedern
 * derselben Firma (Arbeitskraft ↔ Arbeitskraft, Arbeitskraft ↔ Admin).
 * Eine Konversation ist das Paar aus beiden E-Mails (convoKey).
 */
/** Persönliche Notiz aus dem Plus-Menü (Stefan, 12.12.2026, 14:14 Uhr):
    Der Nutzer hält eine Notiz fest — gespeichert je Nutzer, im selben
    Menü wieder sichtbar und löschbar. */
export type UserNote = {
  id: string;
  userEmail: string;
  text: string;
  createdAt: string;
};

/** Anhang; geladen über /api/chat/file?id=… */
/** `secs`: Dauer einer Sprachnachricht in Sekunden (nur bei Audio, vom Gerät gemeldet). */
export type ChatFile = { id: string; name: string; type: string; size: number; secs?: number };

export type ChatMessage = {
  id: string;
  companyId: string;
  /** Sortierte, kodierte Paar-Kennung der beiden Teilnehmer. */
  convoKey: string;
  fromEmail: string;
  fromName: string;
  toEmail: string;
  /** Darf leer sein, wenn Anhänge oder ein Standort dabei sind. */
  body: string;
  files?: ChatFile[];
  place?: { lat: number; lng: number };
  createdAt: string;
  /** Gesetzt, sobald der Empfänger die Konversation geöffnet hat. */
  readAt?: string;
  /** Nach einer Meldung von der Leitung entfernt (lib/chat-safety.ts). */
  removedAt?: string;
  /** Antwort auf eine Nachricht desselben Gesprächs: festgehaltener Ausschnitt, damit das Zitat auch später stimmt. */
  replyTo?: { id: string; fromName: string; text: string };
  /** Mit Effekt gesendet: spielt beim ersten Ansehen einmal ab. */
  effect?: ChatEffect;
  /** Von der Person selbst nachträglich geändert (Stefan, 02.01.2027): die App zeigt klein „bearbeitet". */
  editedAt?: string;
  /** Von der Person selbst zurückgezogen: Text, Anhänge und Standort sind weg, die Blase sagt „Nachricht zurückgezogen". */
  retractedAt?: string;
  /** Kleine Marke an der Nachricht. „termin": es geht um einen geänderten Einsatz (feste Regeln in lib/chat-mark.ts, kein Sprachmodell). */
  mark?: "termin";
};
/** wumms knallt auf die Seite, laut wächst, sanft blendet ein, konfetti fällt über das ganze Gespräch. */
export type ChatEffect = "wumms" | "laut" | "sanft" | "konfetti";

/** Ansage der Leitung an das ganze Team, mit Lesebestätigung je Person (lib/announcements.ts). */
export type Announcement = {
  id: string; companyId: string; fromEmail: string; fromName: string; body: string; createdAt: string; to: string[];
  title?: string;
  /** Rot hervorgehoben gibt es nicht; „wichtig" steht oben und erinnert nach einem Tag einmal von selbst. */
  important?: boolean;
  /** Nur für diese Objekte (Namen) oder Personen (E-Mails). Beides leer: an alle. */
  sites?: string[]; people?: string[];
  /** Später senden: bis dahin sieht sie nur die Leitung. */
  publishAt?: string; sentAt?: string;
  /** Gültig bis einschließlich (JJJJ-MM-TT). */
  until?: string;
  /** Frage mit zwei bis vier Antworten zum Antippen. */
  options?: string[];
  remindedAt?: string; autoRemindedAt?: string;
};

/** Materialbestellung: Positionen als Freitext (Artikel + Menge). */
export type MaterialItem = {
  label: string;
  qty: string;
  /** Welche genau („die blauen, 60 l"): gehört zu diesem Posten und ist nie ein eigener (Stefan, 02.01.2027). */
  note?: string;
};

/** Bestell-Kategorie (Bündel 10, Pland-Durchgang): Material, Geräte, Dokumente oder Sonstiges. */
export type MaterialCategory = "material" | "geraete" | "dokumente" | "sonstiges";

export const MATERIAL_CATEGORY_LABELS: Record<MaterialCategory, string> = {
  material: "Material",
  geraete: "Geräte",
  dokumente: "Dokumente",
  sonstiges: "Sonstiges",
};

export const MATERIAL_CATEGORIES = Object.keys(MATERIAL_CATEGORY_LABELS) as MaterialCategory[];

export type MaterialStatus = "offen" | "bestellt" | "erledigt";

export const MATERIAL_STATUS_LABELS: Record<MaterialStatus, string> = {
  offen: "Offen",
  bestellt: "Bestellt",
  erledigt: "Erledigt",
};

export type MaterialOrder = {
  id: string;
  companyId: string;
  userEmail: string;
  userName: string;
  /** Kategorie der Bestellung (Bündel 10) — fehlt bei Alt-Bestellungen = „Material". */
  category?: MaterialCategory;
  items: MaterialItem[];
  note?: string;
  /** Für welches Objekt der Bedarf gemeldet wurde (Name aus company.sites). */
  siteName?: string;
  /** Dringend: wird heute noch gebraucht. */
  urgent?: boolean;
  status: MaterialStatus;
  statusBy?: string;
  statusAt?: string;
  /** Wann und von wem bestellt bzw. als da gemeldet: bleibt stehen, auch wenn der Stand weiterläuft. */
  orderedAt?: string;
  orderedBy?: string;
  doneAt?: string;
  doneBy?: string;
  createdAt: string;
};

/**
 * Unfallmeldung (Stefan, 17.12.2026: „Arbeitsunfall … wegen der Versicherung … riesiges Thema für den Admin, mit Foto").
 * Die App dokumentiert nur — ob und wie ein Fall bei BG/Versicherung gemeldet wird, entscheidet die Leitung mit dem Versicherer.
 */
export const INCIDENT_KINDS = ["unfall", "wegeunfall", "beinahe"] as const;
export type IncidentKind = (typeof INCIDENT_KINDS)[number];
export const INCIDENT_KIND_LABELS: Record<IncidentKind, string> = {
  unfall: "Arbeitsunfall",
  wegeunfall: "Wegeunfall",
  beinahe: "Beinahe-Unfall",
};
export const INCIDENT_SEVERITIES = ["leicht", "mittel", "schwer"] as const;
export type IncidentSeverity = (typeof INCIDENT_SEVERITIES)[number];
export const INCIDENT_CARE = ["keine", "erstehilfe", "arzt", "krankenhaus"] as const;
export type IncidentCare = (typeof INCIDENT_CARE)[number];
export const INCIDENT_STATUS = ["neu", "pruefung", "versicherung", "abgeschlossen"] as const;
export type IncidentStatus = (typeof INCIDENT_STATUS)[number];
export const INCIDENT_STATUS_LABELS: Record<IncidentStatus, string> = {
  neu: "Neu",
  pruefung: "In Prüfung",
  versicherung: "Bei Versicherung gemeldet",
  abgeschlossen: "Abgeschlossen",
};

export type Incident = {
  id: string;
  companyId: string;
  userEmail: string;
  userName: string;
  kind: IncidentKind;
  /** Wann es passiert ist (ISO). */
  occurredAt: string;
  siteName?: string;
  /** Ort genauer (Raum, Treppe, Straße …). */
  place?: string;
  /** Was ist passiert? */
  description: string;
  /** Welche Verletzung (Körperteil, Art). */
  injury?: string;
  severity: IncidentSeverity;
  care: IncidentCare;
  /** Arzt-/Klinikname, falls behandelt. */
  careName?: string;
  /** Arbeitsunfähig seit dem Vorfall. */
  unfit?: boolean;
  witnesses?: string;
  /** Krankenkasse / Berufsgenossenschaft, falls bekannt. */
  insurance?: string;
  /** Fotos als data:image/… (höchstens 4). */
  photos?: string[];
  status: IncidentStatus;
  /** Notiz der Leitung (z. B. Aktenzeichen der Versicherung). */
  adminNote?: string;
  statusBy?: string;
  statusAt?: string;
  createdAt: string;
};

/** Ein Feld einer Formular-Vorlage. */
export type FormFieldType = "text" | "textarea" | "number" | "checkbox" | "select";

export type FormField = {
  id: string;
  label: string;
  type: FormFieldType;
  /** Auswahl-Werte (nur bei type "select", kommasepariert gepflegt). */
  options?: string[];
  required?: boolean;
};

/**
 * Formular-Vorlage: vom Admin angelegt (oder aus den mitgelieferten
 * Reinigungs-Start-Vorlagen übernommen). `builtinKey` markiert die
 * Herkunft aus dem Start-Katalog, solange die Vorlage nicht kopiert ist.
 */
export type FormTemplate = {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  fields: FormField[];
  active: boolean;
  builtinKey?: string;
  createdBy: string;
  createdAt: string;
};

/** Eine ausgefüllte Formular-Einreichung einer Arbeitskraft. */
export type FormSubmission = {
  id: string;
  companyId: string;
  templateId: string;
  /** Name der Vorlage als Momentaufnahme (bleibt lesbar, auch wenn die Vorlage weg ist). */
  templateName: string;
  byEmail: string;
  byName: string;
  /** Objekt/Einsatzort, auf den sich die Einreichung bezieht (Freitext). */
  site?: string;
  /** Feld-ID → Antwort (Text oder „Ja"/„Nein" bei Checkboxen). */
  values: Record<string, string>;
  createdAt: string;
};

/** Live-Position eines im Einsatzen Mitarbeiters (nur mit Opt-in). */
export type LivePosition = {
  lat: number; lng: number; at: string; label?: string;
  /** Abstand zum Objekt der laufenden Schicht und ob das im Bereich liegt (22.12.2026). */
  distanceM?: number; within?: boolean;
  /** Seit wann außerhalb des Bereichs; ob die Leitung dazu schon einen Hinweis bekam. */
  awaySince?: string; awayNotified?: boolean;
};

/* ── Integrationsplan 11.12.2026: Verfügbarkeit v2, Bedarf,
      Auto-Einteilung, Vertrags-Soll, Monats-Lock ─────────────────── */

/** Verfügbarkeit v2 (Plan Phase 1): firmen-scoped, Mehrfenster je
    Wochentag, weiche Wünsche. Ersetzt Availability (Migration lazy). */
export type AvailabilityV2 = {
  companyId: string;
  userEmail: string;
  weekly: Partial<Record<number, AvailabilityWindow[] | "off">>;
  /** „Lieber nicht"-Wochentage — weiches Scoring, kein hartes Filter. */
  undesiredWeekdays?: number[];
  /** Pensum: gewünschte Einsätze pro Monat (Auto-Einteilung, Ultra). */
  monthlyTarget?: number;
  updatedAt: string;
};

/** Datums-Ausnahme zur Verfügbarkeit (einzelne Tage). */
export type AvailabilityException = {
  id: string;
  companyId: string;
  userEmail: string;
  /** YYYY-MM-DD */
  date: string;
  kind: "off" | "window";
  windows?: AvailabilityWindow[];
  note?: string;
  createdAt: string;
};

/** Bedarf (Plan Phase 2): Ein Objekt braucht an Wochentagen Kräfte. */
export type StaffingDemand = {
  id: string;
  companyId: string;
  siteName: string;
  planId?: string;
  qualification?: string;
  /** 0 = Mo … 6 = So */
  weekdays: number[];
  validFrom: string;
  validTo?: string;
  startTime: string;
  endTime: string;
  headcount: number;
  active: boolean;
  createdBy: string;
  createdAt: string;
};

/** Einteilungs-Lauf (Plan Phase 3): Vorschläge, keine Direkt-Buchung. */
export type AssignmentProposal = {
  id: string;
  demandId?: string;
  entryId?: string;
  date: string;
  startTime: string;
  endTime?: string;
  siteName?: string;
  candidates: { email: string; name: string; score: number; reasons: string[] }[];
  chosenEmail?: string;
  status: "vorgeschlagen" | "bestaetigt" | "abgelehnt" | "offen-geblieben";
  decidedBy?: string;
  decidedAt?: string;
};

export type AssignmentRun = {
  id: string;
  companyId: string;
  from: string;
  to: string;
  trigger: "manual" | "absence" | "demand-change";
  absenceId?: string;
  status: "offen" | "teilweise-bestaetigt" | "abgeschlossen" | "verworfen";
  proposals: AssignmentProposal[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

/** Planungs-Einstellungen der Firma (Plan: DE-Standards, einstellbar). */
export type PlanningSettings = {
  /** Ruhezeit zwischen Schichtende und nächstem Beginn (ArbZG §5). */
  restHours: number;
  /** Wochenstunden-Cap für harte Filter (Standard 48). */
  weeklyCapHours: number;
  /** Fehlzeiten-Anrechnung im Stundenzettel (Kimai-Modi, Clean-Room). */
  absenceMode: "reduzieren" | "kompensieren";
  /** Rundung der Dauer in Minuten (0 = aus). */
  roundingDurationMinutes: number;
  /** Land der Firma für die gesetzliche Pause (aus der Region, nie gespeichert). */
  country?: import("./region").Country;
};

export const DEFAULT_PLANNING: PlanningSettings = {
  restHours: 11,
  weeklyCapHours: 48,
  absenceMode: "reduzieren",
  roundingDurationMinutes: 5,
};

/** Vertrags-Soll je Mitarbeiter (Plan Phase 5, Kimai-Modell). */
export type EmployeeTerms = {
  companyId: string;
  userEmail: string;
  /** YYYY-MM-01 — Änderungen nur zum Monatsanfang (effective-dated). */
  validFrom: string;
  /** Soll-Minuten je Wochentag (0 = Mo … 6 = So). */
  weeklyTarget: Partial<Record<number, number>>;
  vacationDays: number;
};

/** Bewerteter Arbeitstag (Plan Phase 5): ArbZG-Pausen-Engine. */
export type WorkdayEval = {
  date: string;
  userEmail: string;
  grossMinutes: number;
  stampedBreakMinutes: number;
  requiredBreakMinutes: number;
  appliedBreakMinutes: number;
  netMinutes: number;
  targetMinutes: number;
  balanceMinutes: number;
  flags: ("break-too-short" | "over-10h" | "rest-under-11h" | "core-time")[];
};

/** Monatsabschluss (Plan Phase 5): eingefrorener Stand je Monat. */
export type MonthLock = {
  id: string;
  companyId: string;
  /** YYYY-MM */
  month: string;
  lockedBy: string;
  lockedAt: string;
  frozen: Record<
    string,
    {
      targetMinutes: number;
      netMinutes: number;
      balanceMinutes: number;
      absenceMinutes: Partial<Record<AbsenceKind, number>>;
      supplementMinutes: { night: number; sunday: number; holiday: number };
    }
  >;
  reopenedBy?: string;
  reopenedAt?: string;
  reopenReason?: string;
};

/**
 * Beanstandung (Stefan, 22.12.2026): etwas ist an einem Objekt nicht in Ordnung. Die Leitung meldet sie und
 * gibt sie jemandem zum Nachbessern, oder jemand aus dem Team meldet sie der Leitung. Stand: offen → in Arbeit → erledigt.
 */
export const COMPLAINT_STATUS = ["offen", "in_arbeit", "erledigt"] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUS)[number];
export const COMPLAINT_STATUS_LABELS: Record<ComplaintStatus, string> = { offen: "Offen", in_arbeit: "In Arbeit", erledigt: "Erledigt" };
export type Complaint = {
  id: string;
  companyId: string;
  fromEmail: string;
  fromName: string;
  /** Über das Raum-Schild gemeldet, ohne Konto (fromEmail ist dann leer). */
  source?: "schild";
  kind?: string;
  /** So oft kam dieselbe Meldung am selben Tag noch einmal. */
  again?: number;
  /** Von der Leitung gemeldet (sonst aus dem Team). */
  fromLead: boolean;
  siteName?: string;
  room?: string;
  text: string;
  photos?: string[];
  assigneeEmail?: string;
  assigneeName?: string;
  status: ComplaintStatus;
  /** Rückmeldung zum Stand (z. B. „Fugen nachgereinigt"). */
  note?: string;
  statusBy?: string;
  statusByName?: string;
  statusAt?: string;
  createdAt: string;
};
