import { getJson, listJson, putJson } from "./store";

/**
 * Objekte/Standorte als eigene Datensätze (Stefan, 15:27 Uhr): Jedes
 * Objekt kann ein Bild und eine Adresse tragen — das Kreis-Bild steht
 * dann überall neben dem Objekt (Home, Schicht, Aufgaben, Kalender).
 * Schlüssel ist der normalisierte Objekt-Name, damit die bestehenden
 * Namens-Referenzen (Pläne, Schichten, Aufgaben) ohne Migration greifen.
 */
export type SiteRecord = {
  name: string;
  slug: string;
  imageUrl?: string;
  address?: string;
  note?: string;
  /** Eigenes Zeichen des Objekts (Symbol-Schlüssel, z. B. "praxis"), damit man bei vielen Objekten sofort unterscheidet. */
  icon?: string;
  /** Objektfarbe als Hex (z. B. "#2F7DE1") — färbt Badge und Heute-Karte. */
  color?: string;
  updatedAt: string;
};

export function siteSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

const prefix = (companyId: string) => `tmax/sites/${companyId}/`;
const path = (companyId: string, slug: string) => `${prefix(companyId)}${slug}.json`;

export async function listSites(companyId: string): Promise<SiteRecord[]> {
  return listJson<SiteRecord>(prefix(companyId));
}

export async function getSite(companyId: string, name: string): Promise<SiteRecord | null> {
  if (!name) return null;
  return getJson<SiteRecord>(path(companyId, siteSlug(name)));
}

export async function upsertSite(
  companyId: string,
  input: { name: string; imageUrl?: string; address?: string; note?: string; icon?: string; color?: string },
): Promise<SiteRecord> {
  const slug = siteSlug(input.name);
  const existing = await getJson<SiteRecord>(path(companyId, slug));
  const record: SiteRecord = {
    name: input.name.trim(),
    slug,
    imageUrl: input.imageUrl !== undefined ? input.imageUrl : existing?.imageUrl,
    address: input.address !== undefined ? input.address.trim() || undefined : existing?.address,
    note: input.note !== undefined ? input.note.trim() || undefined : existing?.note,
    color: input.color !== undefined ? (/^#[0-9a-fA-F]{6}$/.test(input.color.trim()) ? input.color.trim().toUpperCase() : undefined) : existing?.color,
    icon: input.icon !== undefined ? input.icon.trim().slice(0, 40) || undefined : existing?.icon,
    updatedAt: new Date().toISOString(),
  };
  await putJson(path(companyId, slug), record);
  return record;
}
