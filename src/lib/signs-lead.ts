import { findUser } from "./auth";
import { adminCompanyOf } from "./company";
import { onSiteNameKey } from "./onsite";
import { currentUser } from "./session";
import { getSite } from "./sites";
import { tarifIdOf } from "./tarif";
import type { Company, StoredUser } from "./types";

/** Objekt der eigenen Firma, nur für die Leitung. Gleiche Kennung wie bei den Räumen (api/rooms). */
export async function signSite(q: string): Promise<{ error: string; status: number } | { me: StoredUser; company: Company; site: { id: string; name: string }; free: boolean }> {
  const session = await currentUser(), me = session ? await findUser(session.email) : null;
  if (!me) return { error: "Bitte melde dich neu an.", status: 401 };
  const company = await adminCompanyOf(me);
  if (!company) return { error: "Raum-Schilder richtet die Leitung ein.", status: 403 };
  const low = q.trim().toLowerCase();
  const hit = low ? company.sites?.find((s) => s.id === q || s.name.trim().toLowerCase() === low) : undefined;
  const rec = hit || !low ? null : await getSite(company.id, q).catch(() => null);
  const site = hit ? { id: hit.id, name: hit.name } : rec ? { id: onSiteNameKey(rec.name), name: rec.name } : null;
  return site ? { me, company, site, free: tarifIdOf(company) === "free" } : { error: "Objekt nicht gefunden.", status: 404 };
}
