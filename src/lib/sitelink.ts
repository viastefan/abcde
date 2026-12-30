/**
 * Jedes Objekt gehört in die Firma (16.12.2026). Bild, Zeichen und Hinweis
 * liegen als eigener Datensatz (lib/sites), Plan, Standort und „Schicht starten"
 * lesen `company.sites`. Wer ein Objekt anlegt, egal ob am iPhone, mit Nello oder
 * über Claude, trägt es hier in beides ein. Vorher fehlte es in der Firma, und
 * die App zeigte weiter „Noch kein Objekt".
 * Ohne genaue Adresse steht lat/lng auf 0: kein Ort bekannt, keine Orts-Prüfung.
 */
import { randomUUID } from "crypto";
import { companyById, mergeCompany } from "./company";
import { geocode } from "./geocode";
import { listSites } from "./sites";
import { listPaths } from "./store";
import { DEFAULT_SITE_RADIUS_M, type Company, type JobSite } from "./types";

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Aus der Suche gewählter Ort: schon geprüft, keine zweite Abfrage nötig. */
export type Spot = { lat: number; lng: number; street?: string; zip?: string; city?: string; /** Von der Leitung am Objekt gesetzt: genau, auch ohne Straße. */ pinned?: boolean };

export async function linkSite(companyId: string, input: { name: string; address?: string; spot?: Spot; old?: boolean }): Promise<void> {
  const name = input.name.trim().slice(0, 80);
  const address = (input.address || "").trim().slice(0, 160);
  const before = await companyById(companyId);
  if (!before || !name) return;
  const known = (before.sites || []).find((s) => same(s.name, name));
  if (known && !input.spot && (!address || (known.address && same(known.address, address)))) return;
  const spot = input.spot || (address ? await geocode(address) : null);
  // Frisch lesen: während der Adress-Suche kann sich die Firma geändert haben.
  const company = (await companyById(companyId)) || before;
  const place = {
    ...(address ? { address } : {}),
    street: spot?.street,
    zip: spot?.zip,
    city: spot?.city,
    lat: spot?.lat ?? 0,
    lng: spot?.lng ?? 0,
    ...((spot as Spot | null)?.pinned ? { pinned: true } : {}),
  };
  const sites: JobSite[] = (company.sites || []).some((s) => same(s.name, name))
    ? (company.sites || []).map((s) => (same(s.name, name) ? { ...s, pinned: undefined, ...place } : s))
    : [...(company.sites || []), { id: randomUUID(), name, ...(input.old ? {} : { addedAt: new Date().toISOString() }), ...place, radiusM: DEFAULT_SITE_RADIUS_M }];
  await mergeCompany(company, { ...company, sites });
}

/** Einmalig nachholen: Objekte, die früher nur als Datensatz entstanden sind. Gelöschtes kommt nicht zurück. */
export async function healSites(company: Company): Promise<Company> {
  if (company.sites?.length) return company;
  const records = await listSites(company.id);
  if (!records.length || (await listPaths(`tmax/archive/sites/${company.id}/`)).length) return company;
  for (const r of records.slice(0, 50)) await linkSite(company.id, { name: r.name, address: r.address, old: true });
  return (await companyById(company.id)) || company;
}
