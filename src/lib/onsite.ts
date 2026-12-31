import { createHash, randomUUID } from "crypto";
import { CLOTHS, DEFAULT_CLOTHS, EMPTY_ONSITE, MORE_CLOTHS, RHYTHMS, SERVICES, SUPPLY_TEMPLATES, type ClothColor, type OnSite, type Service, type Supply } from "./onsite-data";
import { storePhoto } from "./photos";
import { getJson, putJson } from "./store";

const path = (companyId: string, siteId: string) => `tmax/onsite/${companyId}/${siteId}.json`;
const text = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");

export async function getOnSite(companyId: string, siteId: string): Promise<OnSite> {
  const o = await getJson<OnSite>(path(companyId, siteId)).catch(() => null);
  return { ...EMPTY_ONSITE, ...(o || {}), cloths: { ...DEFAULT_CLOTHS, ...(o?.cloths || {}) } };
}

export function cleanServices(raw: unknown): Service[] {
  const out: Service[] = [];
  for (const r of Array.isArray(raw) ? raw : []) {
    const hit = SERVICES.find((s) => s.id === (typeof r === "string" ? r : r?.id));
    if (!hit || out.some((x) => x.id === hit.id)) continue;
    const day = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : undefined);
    out.push({ id: hit.id, ...(RHYTHMS.includes(r?.rhythm) ? { rhythm: r.rhythm as string } : {}), ...(day(r?.lastDone) ? { lastDone: day(r.lastDone) } : {}), ...(day(r?.snooze) ? { snooze: day(r.snooze) } : {}) });
  }
  return out;
}

/** Speichert nur die mitgeschickten Teile, der Rest bleibt. */
export async function saveOnSite(companyId: string, siteId: string, raw: Record<string, unknown>, by: string, base?: OnSite): Promise<OnSite> {
  const cur = base || (await getOnSite(companyId, siteId));
  const next: OnSite = { ...cur, updatedAt: new Date().toISOString(), updatedBy: by };
  if ("services" in raw) next.services = cleanServices(raw.services);
  if (raw.cloths && typeof raw.cloths === "object") {
    const c = raw.cloths as Record<string, unknown>;
    const extra = MORE_CLOTHS.flatMap(({ id }) => { const t = text(c[id], 120); return t ? [[id, t] as const] : []; });
    next.cloths = { ...(Object.fromEntries(CLOTHS.map(({ id }) => [id, text(c[id], 120) || DEFAULT_CLOTHS[id]])) as Record<ClothColor, string>), ...Object.fromEntries(extra) };
  }
  if (Array.isArray(raw.supplies)) {
    const list: Supply[] = [];
    for (const r of raw.supplies.slice(0, 40) as Record<string, unknown>[]) {
      const name = text(r?.name, 80);
      if (!name) continue;
      const id = text(r.id, 60) || randomUUID();
      const old = cur.supplies.find((s) => s.id === id);
      const photoUrl = r.photo ? await storePhoto(`tmax/supply-photos/${companyId}`, r.photo) : r.photoUrl === "" ? undefined : old?.photoUrl;
      list.push({
        id,
        name,
        use: text(r.use, 200),
        how: (Array.isArray(r.how) ? r.how : []).map((x) => text(x, 200)).filter(Boolean).slice(0, 8),
        ...(r.ph === "sauer" || r.ph === "neutral" || r.ph === "alkalisch" ? { ph: r.ph } : {}),
        ...(CLOTHS.some((c) => c.id === r.cloth) ? { cloth: r.cloth as ClothColor } : {}),
        ...(text(r.caution, 240) ? { caution: text(r.caution, 240) } : {}),
        ...(text(r.place, 120) ? { place: text(r.place, 120) } : {}),
        ...(photoUrl ? { photoUrl } : {}),
      });
    }
    next.supplies = list;
  }
  await putJson(path(companyId, siteId), next);
  return next;
}

/** Beispiel-Firma: einmal gefüllt, damit man sofort sieht, wie es aussieht. */
export async function loadOnSite(company: { id: string; demo?: boolean }, site: { id: string; name: string }): Promise<OnSite> {
  let cur = await getOnSite(company.id, site.id);
  // Erst am Handy angelegt, später als Objekt der Firma: der Stand kommt mit.
  if (!cur.updatedAt) cur = await getOnSite(company.id, onSiteNameKey(site.name));
  if (!company.demo || cur.updatedAt) return cur;
  const pick = (names: string[], place: string) => SUPPLY_TEMPLATES.filter((s) => names.includes(s.name)).map((s) => ({ ...s, place }));
  const praxis = /praxis|klinik|arzt/i.test(site.name);
  return saveOnSite(company.id, site.id, praxis
    ? { services: [{ id: "praxis", rhythm: "täglich" }, { id: "unterhalt", rhythm: "täglich" }, { id: "fenster", rhythm: "monatlich" }], supplies: pick(["Flächendesinfektion", "Allzweckreiniger", "Sanitärreiniger", "WC-Reiniger"], "Abstellraum links") }
    : { services: [{ id: "unterhalt", rhythm: "mehrmals pro Woche" }, { id: "fenster", rhythm: "jedes Quartal" }], supplies: pick(["Allzweckreiniger", "Glasreiniger", "WC-Reiniger", "Bodenreiniger"], "Putzraum im Keller") }, "Beispiel");
}

/** Schlüssel für Objekte, die nur im Objekt-Verzeichnis stehen. */
export const onSiteNameKey = (name: string) => `name-${createHash("sha1").update(name.trim().toLowerCase()).digest("hex").slice(0, 20)}`;
