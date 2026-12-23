/**
 * Anbieter-Daten — ENTWURF (12.12.2026): mit den Daten aus dem forma.si-Impressum vorbefüllt (gleiche
 * Person/gleicher Inhaber), damit Stefan nur noch bestätigen muss. Bis zu seiner Bestätigung gilt die Position
 * als „wartet auf Bestätigung", NICHT als abgeschlossen. Werte hier an EINER Stelle pflegen: Impressum und
 * Datenschutzerklärung lesen beide von hier.
 */
export const PROVIDER = {
  name: "Stefan Dirnberger",
  brand: "Forma SI",
  street: "Lindenstraße 15",
  zipCity: "84036 Kumhausen",
  email: "stefandirnberger@viawen.com",
  phone: "0163 7044875",
} as const;
