/**
 * Jahresliste für die Meldung nach dem Plattformen-Steuertransparenzgesetz (PStTG, 28.12.2026).
 * Je Auftragnehmer und Quartal: Zahl der Aufträge und vereinbartes Entgelt, dazu die Angaben aus § 14. Frist: 31. Januar des Folgejahres.
 * Die App meldet nichts selbst: Stefan oder sein Steuerbüro reicht die Liste beim Bundeszentralamt für Steuern ein.
 * Gezählt wird, was vereinbart war. Was am Ende wirklich bezahlt wurde, weiß Stundello nicht.
 */
import { listGigs, stateOf } from "./market";
import { allDeals, type Deal } from "./market-pass";

export type TaxRow = { email: string; name: string; firm: string; form: string; country: string; birth: string; address: string; taxNumber: string; taxId: string; vatId: string; quarters: { jobs: number; sum: number }[]; jobs: number; sum: number };
type GigLite = { id: string; done: boolean; people: string[] };

/** Reine Rechnung: nur erledigte Aufträge mit gültiger Zusage zählen. */
export function taxRows(deals: Deal[], gigs: Map<string, GigLite>, year: number): TaxRow[] {
  const rows = new Map<string, TaxRow>();
  for (const d of [...deals].sort((a, b) => a.at.localeCompare(b.at))) {
    const g = gigs.get(d.gigId), key = d.worker.email.toLowerCase();
    if (!g?.done || !g.people.includes(key) || Number(d.work.date.slice(0, 4)) !== year) continue;
    const r = rows.get(key) || { email: key, name: "", firm: "", form: "", country: "", birth: "", address: "", taxNumber: "", taxId: "", vatId: "", quarters: Array.from({ length: 4 }, () => ({ jobs: 0, sum: 0 })), jobs: 0, sum: 0 };
    // Der jüngste Beleg hat die jüngsten Angaben.
    Object.assign(r, { name: d.worker.name, firm: d.worker.firm || "", address: `${d.worker.street}, ${d.worker.zip} ${d.worker.city}`, ...(d.tax ? { form: d.tax.form, country: d.tax.country, birth: d.tax.birth, taxNumber: d.tax.taxNumber, taxId: d.tax.taxId || "", vatId: d.tax.vatId || "" } : {}) });
    const q = r.quarters[Math.floor((Number(d.work.date.slice(5, 7)) - 1) / 3)], add = (x: { jobs: number; sum: number }) => { x.jobs += 1; x.sum = Math.round((x.sum + d.work.sum) * 100) / 100; };
    add(q); add(r);
    rows.set(key, r);
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name, "de"));
}

export async function taxReport(year: number): Promise<TaxRow[]> {
  // Demo-Aufträge liegen auf einer anderen Seite und kommen hier nie vor.
  const gigs = new Map((await listGigs("")).map((g) => [g.id, { id: g.id, done: stateOf(g) === "vorbei", people: g.bookings.filter((b) => b.status === "bestaetigt").map((b) => b.email.toLowerCase()) }]));
  return taxRows(await allDeals(), gigs, year);
}

/** Für Excel: Semikolon, Komma als Dezimalzeichen. Ein führendes =, +, - oder @ wird entschärft. */
export function taxCsv(rows: TaxRow[]): string {
  const cell = (v: string | number) => { const s = typeof v === "number" ? v.toFixed(2).replace(".", ",") : /^[=+\-@\t]/.test(v) ? `'${v}` : v; return `"${s.replace(/"/g, '""')}"`; };
  const head = ["Name", "Firma", "Rechtsform", "Land", "Geburtsdatum", "Anschrift", "Steuernummer", "Steuer-ID", "USt-ID", "E-Mail", ...[1, 2, 3, 4].flatMap((q) => [`Q${q} Aufträge`, `Q${q} vereinbart €`]), "Aufträge", "Vereinbart €", "Gebühren €"];
  return "\ufeff" + [head.map(cell).join(";"), ...rows.map((r) => [r.name, r.firm, r.form, r.country, r.birth, r.address, r.taxNumber, r.taxId, r.vatId, r.email, ...r.quarters.flatMap((q) => [String(q.jobs), q.sum]), String(r.jobs), r.sum, 0].map(cell).join(";"))].join("\r\n");
}
