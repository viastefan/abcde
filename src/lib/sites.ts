import { storePhoto } from "./photos";
import { streetViewDataUrl } from "./remoteImage";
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
  /** Objektfarbe als Hex (z. B. "#495f77") — färbt Badge und Heute-Karte. */
  color?: string;
  /** Straßenansicht zur Adresse, solange es kein eigenes Foto gibt; `autoImageFor` merkt die geprüfte Adresse. */
  autoImageUrl?: string;
  autoImageFor?: string;
  updatedAt: string;
};

/** Bilder, die Nello nach Branche zuordnet (public/photos, Beispielbilder). Dieselbe Liste in ios SiteCover.swift. */
export const STOCK_IMAGES = new Set([
  "praxis-raum-1", "schule-raum-1", "gym-schifta", "studio-putzfee", "handy-arbeit", "hotel-reinigung-1", "hotel-reinigung-2",
  "restaurant-reinigung-1", "restaurant-reinigung-2", "gastro-kueche", "reinigung-treppenhaus", "boden-reinigung-1", "boden-reinigung-2",
  "objekt-bad", "buero-raum-1", "glas-reinigung-2", "team-buero", "fenster-reinigung-1", "reinigungswagen-1", "boden-saugen-1",
]);

/**
 * Nello ordnet ein passendes Beispielbild nach Branche zu, wenn die Adresse da ist, aber Google
 * kein Straßenbild hat (oder noch keins geholt wurde). Nur Namen-Stichworte, nichts erfunden.
 */
/**
 * Beispielbilder nur noch von echten Räumen ohne Menschen (Stefan, 22.12.2026). Passt keins, zeigt das Objekt
 * das Bild seiner Adresse oder sein Zeichen. Dieselbe Liste in SiteCover.swift und SiteLook.kt.
 */
export const STOCK_NO_PEOPLE = new Set(["praxis-raum-1", "schule-raum-1", "gastro-kueche", "objekt-bad", "buero-raum-1"]);
const STOCK_CALM: [RegExp, string][] = [
  [/praxis|arzt|zahn|klinik|therap|apotheke/i, "praxis-raum-1"],
  [/schule|kita|kindergarten|uni|hort/i, "schule-raum-1"],
  [/restaurant|gasth|cafe|café|bistro|kueche|küche|kantine/i, "gastro-kueche"],
  [/hotel|pension|hostel|wohn|bad\b|sanit/i, "objekt-bad"],
  // Büro ohne Menschen (Ausschnitt aus team-buero-neu, 22.12.2026): so hat jedes der drei Demo-Objekte ein eigenes Bild.
  [/b[üu]ro|buero|office|kanzlei|agentur|verwaltung|bank\b/i, "buero-raum-1"],
];
export function stockFor(name: string): string | undefined {
  const calm = STOCK_CALM.find(([re]) => re.test(name));
  return calm ? `/photos/${calm[1]}.jpg` : undefined;
}
/** Das Bild, das ein Objekt zeigt: eigenes Foto, sonst Straßenbild, sonst Nellos Zuordnung (nur mit Adresse). */
export function shownImage(s: SiteRecord, hasAddress = false): string | undefined {
  if (s.imageUrl === "") return undefined;
  // hasAddress: die Adresse steht oft nur beim Objekt der Firma, nicht in diesem Datensatz (Farbe oder Zeichen
  // gewählt legt ihn an). Ohne das verlor so ein Objekt sein Bild (Demo „Büro am Stadtpark", 22.12.2026).
  // Ein Beispielbild einer anderen Branche (z. B. das Praxis-Bild beim „Büro am Stadtpark") ist nie gewollt:
  // sagt der Name klar, was es ist, gilt das Bild dazu (26.12.2026). Eigene Fotos bleiben unberührt.
  const calm = stockFor(s.name);
  if (calm && s.imageUrl !== calm && [...STOCK_NO_PEOPLE].some((n) => s.imageUrl === `/photos/${n}.jpg`)) return calm;
  return s.imageUrl || s.autoImageUrl || (s.address || hasAddress ? stockFor(s.name) : undefined);
}

/** Holt das Außenbild sofort (statt erst beim nächsten Laden der Liste), höchstens `ms` lang. */
export async function autoImageNow(companyId: string, name: string, address: string | undefined, ms = 5000): Promise<void> {
  if (!address?.trim() || !(process.env.GOOGLE_MAPS_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY)) return;
  await Promise.race([
    fillStreetImages(companyId, [{ name, address }]).catch(() => undefined),
    new Promise((r) => setTimeout(r, ms)),
  ]);
}

/** Neue Objekte starten in Graphit, bis jemand eine andere Farbe wählt (Stefan, 16.12.2026). */
export const NEW_SITE_COLOR = "#3A4A5C";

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

/**
 * Objekte ohne Foto bekommen das Straßenbild ihrer Adresse (Stefan, 15.12.2026:
 * „mach das überall, statt dem Icon"). Je Adresse wird genau einmal gefragt.
 */
export async function fillStreetImages(companyId: string, known: { name: string; address?: string; street?: string; zip?: string; city?: string }[]): Promise<void> {
  const records = new Map((await listSites(companyId)).map((s) => [s.slug, s]));
  let left = 6;
  for (const k of known) {
    const slug = siteSlug(k.name);
    const rec = records.get(slug);
    const address = (k.address || [k.street, [k.zip, k.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") || rec?.address || "").trim();
    // "" heißt: die Leitung hat das Bild bewusst entfernt.
    if (!address || rec?.imageUrl || rec?.imageUrl === "" || rec?.autoImageFor === address || left-- <= 0) continue;
    const dataUrl = await streetViewDataUrl(address).catch(() => null);
    const url = dataUrl ? await storePhoto(`tmax/sites/${companyId}`, dataUrl).catch(() => undefined) : undefined;
    const fresh = await getJson<SiteRecord>(path(companyId, slug));
    await putJson(path(companyId, slug), { ...(fresh || { name: k.name.trim(), slug, address, updatedAt: new Date().toISOString() }), autoImageFor: address, ...(url ? { autoImageUrl: url } : { autoImageUrl: undefined }) });
  }
}

export async function getSite(companyId: string, name: string): Promise<SiteRecord | null> {
  if (!name) return null;
  return getJson<SiteRecord>(path(companyId, siteSlug(name)));
}

/** Objekt umbenannt: Bild, Zeichen und Farbe gehen mit, der Schlüssel ist ja der Name. */
export async function renameSite(companyId: string, from: string, to: string): Promise<void> {
  const slug = siteSlug(to);
  if (!slug || slug === siteSlug(from) || (await getJson(path(companyId, slug)))) return;
  const old = await getSite(companyId, from);
  if (old) await putJson(path(companyId, slug), { ...old, name: to.trim(), slug, updatedAt: new Date().toISOString() });
}

export async function upsertSite(
  companyId: string,
  input: { name: string; imageUrl?: string | null; address?: string; note?: string; icon?: string; color?: string },
): Promise<SiteRecord> {
  const slug = siteSlug(input.name);
  const existing = await getJson<SiteRecord>(path(companyId, slug));
  const record: SiteRecord = {
    name: input.name.trim(),
    slug,
    // null = wieder automatisch, "" = bewusst ohne Bild.
    imageUrl: input.imageUrl === null ? undefined : input.imageUrl !== undefined ? input.imageUrl : existing?.imageUrl,
    address: input.address !== undefined ? input.address.trim() || undefined : existing?.address,
    note: input.note !== undefined ? input.note.trim() || undefined : existing?.note,
    color: input.color !== undefined ? (/^#[0-9a-fA-F]{6}$/.test(input.color.trim()) ? input.color.trim().toUpperCase() : undefined) : existing?.color,
    ...(existing?.autoImageFor ? { autoImageUrl: existing.autoImageUrl, autoImageFor: existing.autoImageFor } : {}),
    icon: input.icon !== undefined ? input.icon.trim().slice(0, 40) || undefined : existing?.icon,
    updatedAt: new Date().toISOString(),
  };
  await putJson(path(companyId, slug), record);
  return record;
}
