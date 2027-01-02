/**
 * Mitarbeitersicht (Stefan, 02.01.2027): Wer eine Firma führt, kann sich die App aus der Sicht der Kraft ansehen („Putzkonto").
 * Dann darf nichts über andere Personen mitkommen, auch nicht im Hintergrund der Antwort: Lohn, Urlaub, Fehlzeiten, Lohndaten.
 * Die Apps hängen dafür `?mine=1` an (Löhne kennen seit jeher `scope=mine`). Der Server liefert dann genau das, was eine Kraft bekäme.
 *
 * Das ist keine Rechteprüfung: Rechte entscheidet weiter `adminCompanyOf` bzw. `leadsCompany` (lib/company.ts). Der Schalter nimmt
 * nur weg, er gibt nie etwas frei.
 */
export function selfOnly(req: Request | URL | URLSearchParams): boolean {
  const q = req instanceof URLSearchParams ? req : req instanceof URL ? req.searchParams : new URL(req.url).searchParams;
  const on = (v: string | null) => v === "1" || v === "true";
  return on(q.get("mine")) || q.get("scope") === "mine" || q.get("view") === "me";
}
